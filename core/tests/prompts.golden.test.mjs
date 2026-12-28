// Golden prompts (brief X5): what is sent to a model for each of the 15 calls, recorded in core/tests/golden/asks/.
// A change to any prompt, schema, search budget or effort fails here, so a later refactoring can prove that it
// changed no prompt, and a pull request that does change one shows the change as a diff of these files (I2, I5 of
// docs/archive/contracts-plan.md). To accept a deliberate change: UPDATE_GOLDEN=1 npm test, then read the diff.
//
// How: a fixture project in a new workspace (vedee init, vedee new) is taken through every phase in this process
// with provider `host`. Each ask becomes a ticket; the fake host (core/tests/fake-host.mjs) answers it from
// core/pipeline/test-fixtures, and the phase is run again until it needs nothing more. Every ticket is kept, in the
// order it first waited (by ticket id within one round). The two director reviews are called with a small stand-in
// picture and scene list, because the real ones need a render.
//
// normalize() is the one place that makes a run comparable to another; each replacement is listed there.
/* global process */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2019 from "ajv/dist/2019.js";
import { makePng } from "./make-png.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURES = path.join(ROOT, "core/pipeline/test-fixtures");
const GOLDEN = path.join(ROOT, "core/tests/golden/asks");
const CALLS = [
  "brief", "angle.notes", "angle", "research.notes", "research", "script", "verify.notes", "verification", "review-script",
  "storyboard", "direction", "art", "sound", "review-art", "review-video",
];
const UPDATE = Boolean(process.env.UPDATE_GOLDEN);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-golden-"));
const ws = path.join(tmp, "ws");
const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
delete env.VEDEE_LLM_FIXTURES;
delete env.VEDEE_LOCK_TOKEN;
const vedee = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
  assert.equal(r.status, 0, `vedee ${args.join(" ")}:\n${r.stdout}${r.stderr}`);
};
vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử");
vedee("new", "thử nghiệm");
const id = fs.readdirSync(path.join(ws, "projects"))[0];

// The modules read VEDEE_WORKSPACE and VEDEE_LLM when they are loaded.
Object.assign(process.env, { VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" });
delete process.env.VEDEE_LLM_FIXTURES;
const phases = await import("../pipeline/phases.mjs");
const { HostWaiting, hostScope, pendingTickets } = await import("../pipeline/host/host.mjs");
const { load, validateProps } = await import("../cli/context.mjs");
const { fakeHostAnswer } = await import("./fake-host.mjs");

const { dir, channel } = load(id);
const work = path.join(dir, "work");
const sheet = path.join(tmp, "sheet.png");
makePng(sheet, 8, 8, () => "#ffffff");

/**
 * Makes a prompt the same on every run and machine. Replacements, in this order:
 *  1. the temporary workspace path, written with either separator  -> <workspace>
 *  2. the project id (it starts with the date the project was made) -> <project>
 *  3. any ISO timestamp                                               -> <time>
 *  4. CRLF line endings (a Windows checkout)                          -> LF
 */
export const normalize = (text) =>
  text
    .replaceAll(ws, "<workspace>")
    .replaceAll(ws.replaceAll("\\", "/"), "<workspace>")
    .replaceAll(id, "<project>")
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, "<time>")
    .replace(/\r\n/g, "\n");

const seen = new Map(); // ticket id -> ticket, in the order first seen
const collect = () => {
  for (const t of pendingTickets(work).sort((a, b) => a.id.localeCompare(b.id))) if (!seen.has(t.id)) seen.set(t.id, t);
};
/** Runs one phase with the fake host answering whatever it asks, until it returns. */
const drive = async (fn) => {
  for (let round = 0; round < 12; round++) {
    try {
      return await hostScope(work, fn);
    } catch (e) {
      if (!(e instanceof HostWaiting)) throw e;
      collect();
      fakeHostAnswer(work, FIXTURES);
    }
  }
  throw new Error("a phase still waited after 12 rounds of answers");
};

let project = JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8"));
const base = { workspace: ws, dir, project, channel };
await drive(() => phases.brief({ ...base }));
await drive(() => phases.angle({ ...base }));
project = { ...project, decisions: { ...project.decisions, angle: "a1" } };
await drive(() => phases.research({ ...base, project }));
await drive(() => phases.verify({ ...base }));
await drive(() => phases.script({ ...base, project }));
await drive(() => phases.reviewScript({ ...base }));
await drive(() => phases.direction({ ...base, project }));
await drive(() => phases.storyboard({ ...base, validateProps }));
await drive(() => phases.art({ ...base, artHashes: {}, notes: {} }));
await drive(() => phases.sound({ ...base }));
await drive(() => phases.reviewArt({ ...base, sheet }));
const scenes = JSON.parse(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8")).scenes.map((s) => ({ id: s.id, type: s.type }));
await drive(() => phases.reviewVideo({ ...base, sheets: [sheet], scenes }));

const render = (t) => {
  const schema = t.schema ? crypto.createHash("sha256").update(JSON.stringify(t.schema)).digest("hex") : "none";
  return normalize(
    [`call: ${t.call}`, `search: ${t.search}`, `effort: ${t.effort}`, `images: ${t.images.length}`, `schema-sha256: ${schema}`, "--- system ---", t.system, "--- user ---", t.user, ""].join("\n"),
  );
};

// Files by call: the first ask of a call is <call>.txt, the next <call>.2.txt, and so on.
const files = new Map();
const count = {};
for (const t of seen.values()) {
  const n = (count[t.call] = (count[t.call] ?? 0) + 1);
  files.set(`${t.call}${n === 1 ? "" : `.${n}`}.txt`, render(t));
}

test("all 15 calls reached the host", () => {
  assert.deepEqual(
    CALLS.filter((c) => !count[c]),
    [],
    "calls the fixture project did not reach (list each with the reason in the pull request)",
  );
});

test("every prompt sent to a model is as recorded in core/tests/golden/asks", () => {
  if (UPDATE) {
    fs.rmSync(GOLDEN, { recursive: true, force: true });
    fs.mkdirSync(GOLDEN, { recursive: true });
    for (const [name, text] of files) fs.writeFileSync(path.join(GOLDEN, name), text);
    return;
  }
  const recorded = fs.existsSync(GOLDEN) ? fs.readdirSync(GOLDEN).filter((f) => f.endsWith(".txt")).sort() : [];
  assert.deepEqual([...files.keys()].sort(), recorded, "the set of asks changed (UPDATE_GOLDEN=1 rewrites the files)");
  for (const [name, text] of files) {
    const want = fs.readFileSync(path.join(GOLDEN, name), "utf8").replace(/\r\n/g, "\n");
    assert.equal(text, want, `${name} differs from the recorded prompt (UPDATE_GOLDEN=1 rewrites the files)`);
  }
});

test("every ask carries a work order that validates, renders the same prompt and leaves the fingerprint alone (brief P6)", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "core/schemas/work-order.schema.json"), "utf8"));
  delete schema.$id;
  const validate = new Ajv2019({ allErrors: true, strict: false }).compile(schema);
  assert.ok(seen.size >= CALLS.length);
  for (const t of seen.values()) {
    const o = t.order;
    assert.ok(o, `${t.id} carries no work order`);
    assert.ok(validate(o), `${t.id}: ${JSON.stringify(validate.errors)}`);
    assert.equal(o.id, t.id, "the order's id is the ticket's");
    assert.equal(o.fingerprint, t.fingerprint, "the order does not change the fingerprint");
    assert.deepEqual(o.instructions, { system: t.system, user: t.user }, "the order carries the prompt byte for byte");
    assert.deepEqual([o.call, o.agent, o.role, o.phase, o.item], [t.call, t.agent, t.role, t.phase, t.item]);
    assert.equal(o.handIn.ticket, t.id);
  }
});

// #173: the storyboard chose a lineup for a step-by-step process. Since ADR 0036 a new
// video has no lineup; that a process done in one place is one stage, never a card for each step, is held here as well as in the golden file, so removing it from the prompt and
// rewriting the golden (UPDATE_GOLDEN=1) still fails.
test("the storyboard's prompt sends a process of three or more steps in one place to one stage, not to separate cards", () => {
  const ask = files.get("storyboard.txt");
  assert.ok(ask, "the storyboard was asked");
  assert.match(ask, /A process done in one place \(crack the eggs, beat them, pour them into the pan\) is one stage on\s+which the things stay and change from one step to the next, never a card for each step/);
  assert.doesNotMatch(ask, /lineup/, "the old scene types are not offered to a new video");
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/scene-catalog.json"), "utf8"));
  assert.doesNotMatch(catalog.scenes.lineup.use, /steps of a process/, "the lineup does not claim a process's steps");
  assert.match(catalog.scenes.lineup.use, /that is a tableau/);
});
