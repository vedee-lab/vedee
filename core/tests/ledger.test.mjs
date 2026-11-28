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
    failed.push(...results.filter((r) => r.status !== 0).map((r) => r.err.trim())); // the whole stderr: the error code is on a line below the first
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

// What Windows does: a file another process has open cannot be deleted, renamed over or created again while its
// deletion is pending, and the call fails at once with EPERM, EBUSY or EACCES. fs is made to fail like that.
const windowsly = (fn) => {
  const real = { openSync: fs.openSync, renameSync: fs.renameSync, rmSync: fs.rmSync, readFileSync: fs.readFileSync };
  const failures = { openSync: 0, renameSync: 0, rmSync: 0, readFileSync: 0 };
  // The call named `name` fails `times` times in a row with `code` when its first argument ends with `ending`.
  const breakIt = (name, code, times, ending) => {
    fs[name] = (...args) => {
      if (String(args[0]).endsWith(ending) && failures[name] < times) {
        failures[name]++;
        throw Object.assign(new Error(`${code}: operation not permitted`), { code });
      }
      return real[name](...args);
    };
  };
  breakIt("openSync", "EPERM", 3, "asks.json.lock");
  breakIt("rmSync", "EPERM", 2, "asks.json.lock");
  breakIt("readFileSync", "EACCES", 2, "asks.json");
  breakIt("renameSync", "EBUSY", 2, ".tmp");
  try {
    return fn(failures);
  } finally {
    Object.assign(fs, real);
  }
};

test("EPERM, EBUSY and EACCES from the file system, as Windows gives them, are tried again: the submission is recorded and nothing else is lost", () => {
  const work = workDir();
  appendSubmission(work, sub(0)); // a ledger already there, so that reading it matters
  windowsly((failures) => {
    appendSubmission(work, sub(1));
    assert.deepEqual(failures, { openSync: 3, renameSync: 2, rmSync: 2, readFileSync: 2 }, "each failure was met and passed");
  });
  assert.deepEqual(readAsks(work).asks.map((a) => a.item), ["art/cup-0", "art/cup-1"]);
  assert.deepEqual(fs.readdirSync(work).sort(), ["asks.json"], "no lock and no temporary file left");
});

test("a ledger that is not a ledger is left as it is and reported, not replaced by an empty one", () => {
  const work = workDir();
  fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, "asks.json"), '{ "asks": "not a list" }');
  assert.throws(() => appendSubmission(work, sub(1)), /not a ledger/);
  assert.equal(fs.readFileSync(path.join(work, "asks.json"), "utf8"), '{ "asks": "not a list" }');
  assert.equal(fs.existsSync(path.join(work, "asks.json.lock")), false);
});

test("a lock that can never be created (a folder that cannot be written) fails with its own label and does not spin the processor", () => {
  const work = workDir();
  fs.mkdirSync(work, { recursive: true });
  const real = fs.openSync;
  let opened = 0;
  fs.openSync = (p, ...rest) => {
    if (String(p).endsWith("asks.json.lock")) {
      opened++;
      throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    }
    return real(p, ...rest);
  };
  const cpu = process.cpuUsage();
  try {
    assert.throws(() => appendSubmission(work, sub(1), { waitMs: 400 }), /ledger lock could not be created \(EACCES/);
  } finally {
    fs.openSync = real;
  }
  const used = process.cpuUsage(cpu);
  assert.ok(opened <= 80, `${opened} tries in 400 ms: it pauses between them`);
  assert.ok((used.user + used.system) / 1000 < 250, `${Math.round((used.user + used.system) / 1000)} ms of processor for a 400 ms wait`);
});

test("the lock is let go even when the temporary file cannot be removed", () => {
  const work = workDir();
  const real = fs.rmSync;
  const warned = [];
  const log = console.error;
  console.error = (m) => warned.push(m);
  fs.rmSync = (p, o) => {
    if (String(p).endsWith(".tmp")) throw Object.assign(new Error("EPERM: busy"), { code: "EPERM" });
    return real(p, o);
  };
  try {
    appendSubmission(work, sub(1));
  } finally {
    fs.rmSync = real;
    console.error = log;
  }
  assert.equal(fs.existsSync(path.join(work, "asks.json.lock")), false, "no lock left");
  assert.equal(readAsks(work).asks.length, 1);
  assert.match(warned.join(""), /temporary ledger .* could not be removed \(EPERM\)/);
});
