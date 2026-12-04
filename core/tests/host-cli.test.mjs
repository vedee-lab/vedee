// The command line around provider `host` (docs/plan/host-mode.md 6.3, 6.4.1): a run stops at a ticket without failing,
// `vedee next --json` lists it, `vedee answer` checks and stores the answer, the next run replays it; a second vedee
// on a busy project is refused; `doctor` counts the host as a way to answer.
/* global process */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { submissionProblems } from "../pipeline/providers/ledger.mjs";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURES = path.join(ROOT, "core/pipeline/test-fixtures");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-host-cli-"));

const envFor = (ws, extra = {}) => {
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host", ...extra };
  delete env.VEDEE_LLM_FIXTURES;
  delete env.VEDEE_LOCK_TOKEN;
  return env;
};
const vedee = (ws, args, extra) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env: envFor(ws, extra) });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`, stdout: r.stdout };
};
const workspace = (keyword) => {
  const ws = path.join(tmp(), "ws");
  assert.ok(vedee(ws, ["init", ws]).ok);
  assert.ok(vedee(ws, ["new", keyword]).ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  return { ws, id, dir: path.join(ws, "projects", id) };
};
/** The tickets `vedee next --json` lists (orders handed in with `vedee answer`). */
const answers = (next) => next.orders.filter((o) => o.handIn.via === "answer");
const phases = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8")).phases;
const fixtureFile = (ask) => {
  const file = path.join(tmp(), `${ask.id}.answer`);
  if (ask.needs.schema) fs.copyFileSync(path.join(FIXTURES, `${ask.call}.json`), file);
  // An ask that searched names the pages it opened.
  else fs.writeFileSync(file, ask.needs.search ? JSON.stringify({ text: "(fixture notes)", urls: ["https://example.com/test-source-1"] }) : "(fixture notes)\n");
  return file;
};

test("a host drives a project through the command line to the angle gate", () => {
  const { ws, id, dir } = workspace("phở bò");

  // The first run stops at the first ticket: waiting, not failed, and the command succeeds.
  const first = vedee(ws, ["run", id]);
  assert.ok(first.ok, first.out);
  assert.equal(phases(dir).brief.status, "waiting");
  const next = JSON.parse(vedee(ws, ["next", id, "--json"]).stdout);
  assert.deepEqual(answers(next).map((a) => a.call), ["brief"]);
  assert.equal(next.items[0].who, "host");
  assert.match(next.items[0].command[0], new RegExp(`^vedee answer ${id} ${answers(next)[0].id} `));

  // A wrong answer is refused and nothing is written; the provider is required.
  const bad = path.join(tmp(), "bad.json");
  fs.writeFileSync(bad, '{"nope":1}');
  const refused = vedee(ws, ["answer", id, answers(next)[0].id, bad, "--provider", "fake-host", "--model", "fixtures"]);
  assert.ok(!refused.ok);
  assert.match(refused.out, /was not taken; nothing was written/);
  assert.match(vedee(ws, ["answer", id, answers(next)[0].id, bad]).out, /--provider is required/);
  assert.match(vedee(ws, ["answer", id, "brief-000000000000", bad, "--provider", "p", "--model", "m"]).out, /no ticket "brief-000000000000" waiting/);
  assert.match(answers(next)[0].expects, /JSON/, "the ticket says what shape of answer it takes");
  assert.match(refused.out, /It expects JSON/);

  // Answer every ticket from the fixtures until the run stops at the gate.
  const calls = [];
  for (let round = 0; round < 10; round++) {
    const asks = JSON.parse(vedee(ws, ["next", id, "--json"]).stdout).orders.filter((o) => o.handIn.via === "answer");
    if (!asks.length) break;
    for (const ask of asks) {
      if (ask.needs.search) {
        // Notes without the pages opened are refused, saying what the ticket expects.
        const plain = path.join(tmp(), "plain.txt");
        fs.writeFileSync(plain, "notes\n");
        const r = vedee(ws, ["answer", id, ask.id, plain, "--provider", "fake-host", "--model", "fixtures"]);
        assert.ok(!r.ok);
        assert.match(r.out, /urls/);
      }
      const r = vedee(ws, ["answer", id, ask.id, fixtureFile(ask), "--provider", "fake-host", "--model", "fixtures"]);
      assert.ok(r.ok, r.out);
      calls.push(ask.call);
    }
    assert.ok(vedee(ws, ["run", id]).ok);
  }
  assert.deepEqual(calls, ["brief", "angle.notes", "angle"]);
  // Each answer left a submission v1 in the ledger, the host's provider and model being its own claim.
  const ledger = JSON.parse(fs.readFileSync(path.join(dir, "work", "asks.json"), "utf8")).asks;
  const answered = ledger.filter((a) => a.via === "answer");
  assert.deepEqual(answered.map((a) => a.call), calls);
  for (const a of answered) {
    assert.deepEqual(submissionProblems(a), [], a.call);
    assert.equal("check" in a, false, `${a.call}: an answer is not checked yet, so it claims no check`);
    assert.deepEqual([a.version, a.project, a.by.provider, a.by.access, a.by.model, a.by.declared], [1, id, "fake-host", null, "fixtures", true]);
  }
  assert.equal(phases(dir).brief.status, "done");
  assert.equal(phases(dir).angle.status, "awaiting_approval");
  assert.ok(!fs.existsSync(path.join(dir, "work", ".running")), "the lock is gone once the command ends");
});

test("a second vedee on a project at work is refused, naming who holds it; reading is not", () => {
  const { ws, id, dir } = workspace("bún chả");
  // Another live vedee on this machine (not started by this test's commands) holds the lock.
  const holder = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  try {
    fs.mkdirSync(path.join(dir, "work"), { recursive: true });
    fs.writeFileSync(path.join(dir, "work", ".running"), JSON.stringify({ pid: holder.pid, host: os.hostname(), command: "vedee run (test)", since: "2026-11-28T00:00:00Z", token: "t" }) + "\n");
    const r = vedee(ws, ["run", id]);
    assert.ok(!r.ok);
    assert.match(r.out, new RegExp(`project is busy: \`vedee run \\(test\\)\` \\(pid ${holder.pid}`));
    assert.ok(vedee(ws, ["status"]).ok);
    assert.ok(vedee(ws, ["next", id, "--json"]).ok);
  } finally {
    holder.kill();
  }
});

test("doctor counts provider host as a way to answer asks, without looking for Claude", () => {
  const ws = path.join(tmp(), "ws");
  assert.ok(vedee(ws, ["init", ws]).ok);
  const r = vedee(ws, ["doctor", "--json"], { PATH: "" });
  const llm = JSON.parse(r.stdout).capabilities.find((c) => c.key === "llm");
  assert.equal(llm.ok, true);
  assert.match(llm.found, /chủ nhà/);
});
