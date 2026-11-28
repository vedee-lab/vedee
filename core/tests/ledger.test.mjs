/* global console */
// The ledger's write lock: many processes hand in side by side and none is lost (work/asks.json). node --test.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { appendSubmission, LOCK_DEAD_MS, readAsks, recordSubmission, submissionProblems } from "../pipeline/providers/ledger.mjs";

const LEDGER = path.join(import.meta.dirname, "..", "pipeline", "providers", "ledger.mjs");
const sub = (n) => ({ version: 1, order: null, project: "p", item: `art/cup-${n}`, agent: null, role: "maker", by: { provider: "p", access: null, model: "m", declared: true }, via: "answer", files: [], promptHash: null, usage: { input: 0, output: 0, searches: 0 }, check: { ok: true, problems: [] }, at: "2026-11-28T00:00:00.000Z" });
const workDir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-ledger-")), "p", "work");

const child = (work, n) =>
  new Promise((resolve) => {
    const code = `import(${JSON.stringify(pathToFileURL(LEDGER).href)}).then((m) => m.appendSubmission(${JSON.stringify(work)}, ${JSON.stringify(sub(n))}))`;
    const p = spawn(process.execPath, ["-e", code], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (status) => resolve({ status, err }));
  });

test("30 processes hand in at once, three times over: every submission is in the ledger and no process fails", async () => {
  const work = workDir();
  const failed = [];
  for (let round = 0; round < 3; round++) {
    const results = await Promise.all(Array.from({ length: 30 }, (_, n) => child(work, round * 30 + n)));
    failed.push(...results.filter((r) => r.status !== 0).map((r) => r.err.split("\n")[0]));
  }
  assert.deepEqual(failed, [], "no writer died");
  const asks = readAsks(work).asks;
  assert.equal(asks.length, 90);
  assert.equal(new Set(asks.map((a) => a.item)).size, 90, "each one once");
  assert.ok(asks.every((a) => submissionProblems(a).length === 0));
  assert.equal(fs.existsSync(path.join(work, "asks.json.lock")), false, "the lock is let go");
});

test("a lock left by a dead writer, older than the limit, is cleared and the write goes through", () => {
  const work = workDir();
  fs.mkdirSync(work, { recursive: true });
  const lock = path.join(work, "asks.json.lock");
  fs.writeFileSync(lock, "");
  const old = new Date(Date.now() - LOCK_DEAD_MS - 5000);
  fs.utimesSync(lock, old, old);
  appendSubmission(work, sub(1));
  assert.equal(readAsks(work).asks.length, 1);
  assert.equal(fs.existsSync(lock), false);
});

test("a lock that will turn dead soon is waited for, not given up on: the write goes through once it is clear", () => {
  const work = workDir();
  fs.mkdirSync(work, { recursive: true });
  const lock = path.join(work, "asks.json.lock");
  fs.writeFileSync(lock, "");
  const aged = new Date(Date.now() - 4000); // clears in about 6 s; a writer that gave up after 5 s would have failed
  fs.utimesSync(lock, aged, aged);
  appendSubmission(work, sub(1));
  assert.equal(readAsks(work).asks.length, 1);
});

test("a ledger that cannot be written warns and the answer taken is kept; a broken submission still throws", () => {
  const blocked = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-ledger-")), "p", "work");
  fs.mkdirSync(path.dirname(blocked), { recursive: true });
  fs.writeFileSync(blocked, "a file where the work folder should be");
  const warned = [];
  const original = console.error;
  console.error = (m) => warned.push(m);
  try {
    recordSubmission(blocked, sub(1));
  } finally {
    console.error = original;
  }
  assert.match(warned.join(""), /could not record this answer in work\/asks\.json/);
  assert.throws(() => recordSubmission(blocked, { ...sub(1), version: 2 }), /breaks its schema/);
});
