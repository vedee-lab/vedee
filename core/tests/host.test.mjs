// Provider `host`: tickets, replay by fingerprint, stale answers, the project lock, and the fake host.
/* global process */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ask } from "../pipeline/llm.mjs";
import { fakeHostAnswer } from "../pipeline/host/fake-host.mjs";
import { AnswerRejected, HostWaiting, ProjectBusy, askFingerprint, hostAsk, lockProject, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "host-fixtures");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-host-"));
const outlineSchema = { type: "object", required: ["points"], properties: { points: { type: "array", items: { type: "string" } } } };
const draftSchema = { type: "object", required: ["title", "lines"], properties: { title: { type: "string" }, lines: { type: "number" } } };

// A two-step "phase": the second ask is built from the first answer, like a real phase.
const phase = async (topic) => {
  const outline = await ask({ call: "outline", system: "s", user: `outline of ${topic}`, schema: outlineSchema });
  return ask({ call: "draft", system: "s", user: `draft from ${JSON.stringify(outline.data)}`, schema: draftSchema });
};
const withHost = async (work, fn) => {
  const before = [process.env.VEDEE_LLM, process.env.VEDEE_HOST_DIR];
  process.env.VEDEE_LLM = "host";
  process.env.VEDEE_HOST_DIR = work;
  try {
    return await fn();
  } finally {
    [process.env.VEDEE_LLM, process.env.VEDEE_HOST_DIR] = before;
    for (const k of ["VEDEE_LLM", "VEDEE_HOST_DIR"]) if (process.env[k] === undefined) delete process.env[k];
  }
};

test("a chain of asks goes through the fake host and replays to the same result", async () => {
  const work = tmp();
  const results = [];
  let waits = 0;
  await withHost(work, async () => {
    for (let guard = 0; guard < 5 && !results.length; guard++) {
      try {
        results.push((await phase("phở")).data);
      } catch (e) {
        if (!(e instanceof HostWaiting)) throw e;
        waits++;
        assert.equal(pendingTickets(work).length, 1, "one ticket waits at a time in a chain");
        fakeHostAnswer(work, FIXTURES);
      }
    }
    assert.equal(waits, 2);
    assert.deepEqual(results[0], { title: "Bản nháp", lines: 2 });
    // Replay: everything is answered already, so no ticket and the same result.
    assert.deepEqual((await phase("phở")).data, results[0]);
    assert.equal(pendingTickets(work).length, 0);
  });
});

test("an answer to an old prompt makes a new ticket, not an error", () => {
  const work = tmp();
  const req = { call: "outline", system: "s", user: "v1", schema: outlineSchema };
  assert.throws(() => hostAsk(req, work), HostWaiting);
  fakeHostAnswer(work, FIXTURES);
  assert.deepEqual(hostAsk(req, work).data, { points: ["một", "hai"] });

  const changed = { ...req, user: "v2" };
  assert.throws(() => hostAsk(changed, work), (e) => e instanceof HostWaiting && e.ticket.user === "v2");
  assert.equal(pendingTickets(work).length, 1);
  // The old answer still serves the old prompt.
  assert.deepEqual(hostAsk(req, work).data, { points: ["một", "hai"] });
});

test("the fingerprint covers system, user, schema, search, effort and the content of images", () => {
  const dir = tmp();
  const a = path.join(dir, "a.png");
  const b = path.join(dir, "b.png");
  fs.writeFileSync(a, "same");
  fs.writeFileSync(b, "same");
  const base = { system: "s", user: "u", schema: outlineSchema };
  const fp = askFingerprint(base);
  for (const change of [{ system: "t" }, { user: "v" }, { schema: draftSchema }, { search: 3 }, { effort: "high" }, { images: [a] }]) {
    assert.notEqual(askFingerprint({ ...base, ...change }), fp, JSON.stringify(change));
  }
  assert.equal(askFingerprint({ ...base, images: [a] }), askFingerprint({ ...base, images: [b] }));
  fs.writeFileSync(b, "other");
  assert.notEqual(askFingerprint({ ...base, images: [a] }), askFingerprint({ ...base, images: [b] }));
});

test("an answer that breaks the ticket's schema is refused and writes nothing", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work), HostWaiting);
  const [t] = pendingTickets(work);
  assert.throws(() => writeAnswer(work, t.id, { data: { points: 3 }, provider: "p", model: "m" }), AnswerRejected);
  assert.throws(() => writeAnswer(work, t.id, { text: "prose", provider: "p", model: "m" }), AnswerRejected);
  assert.throws(() => writeAnswer(work, "nope", { data: {}, provider: "p", model: "m" }), AnswerRejected);
  assert.equal(fs.existsSync(path.join(work, "answers")), false);
  assert.equal(pendingTickets(work).length, 1);
});

test("a free-text ticket takes text, and the answer's provider is recorded as declared", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "research.notes", system: "s", user: "u", search: 5 }, work), HostWaiting);
  const [t] = pendingTickets(work);
  writeAnswer(work, t.id, { text: "notes", urls: ["https://example.com"], provider: "claude-code", model: "m1" });
  const r = hostAsk({ call: "research.notes", system: "s", user: "u", search: 5 }, work);
  assert.deepEqual([r.text, r.urls, r.data], ["notes", ["https://example.com"], null]);
  const saved = JSON.parse(fs.readFileSync(path.join(work, "answers", `${t.id}.json`), "utf8"));
  assert.deepEqual([saved.provider, saved.model, saved.declared], ["claude-code", "m1", true]);
});

test("the project lock stops a second run, and a dead process's lock is taken over", () => {
  const work = tmp();
  const release = lockProject(work, "vedee run a");
  assert.throws(() => lockProject(work, "vedee run b"), (e) => e instanceof ProjectBusy && /vedee run a/.test(e.message));
  release();
  assert.equal(fs.existsSync(path.join(work, ".running")), false);
  lockProject(work, "vedee run c")();

  // A holder that has exited: a short-lived child's pid is dead by the time we look.
  const child = spawnSync(process.execPath, ["-e", ""]);
  fs.writeFileSync(path.join(work, ".running"), JSON.stringify({ pid: child.pid ?? 2 ** 22, host: os.hostname(), command: "old", since: "x" }));
  const r2 = lockProject(work, "vedee run d");
  assert.equal(JSON.parse(fs.readFileSync(path.join(work, ".running"), "utf8")).command, "vedee run d");
  r2();

  // A lock from another machine is never taken over.
  fs.writeFileSync(path.join(work, ".running"), JSON.stringify({ pid: 1, host: "elsewhere", command: "remote", since: "x" }));
  assert.throws(() => lockProject(work, "vedee run e"), ProjectBusy);
});

test("VEDEE_LLM=host without a work folder is an error that says so", async () => {
  const before = process.env.VEDEE_HOST_DIR;
  delete process.env.VEDEE_HOST_DIR;
  process.env.VEDEE_LLM = "host";
  try {
    await assert.rejects(ask({ call: "x", system: "s", user: "u" }), /VEDEE_HOST_DIR/);
  } finally {
    delete process.env.VEDEE_LLM;
    if (before !== undefined) process.env.VEDEE_HOST_DIR = before;
  }
});
