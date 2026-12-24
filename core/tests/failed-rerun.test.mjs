/* global process */
// P-FAILED-RERUN (part A, phases.mjs): a storyboard redone after the director's review that still fails the check does not
// replace the storyboard that was reviewed; the attempt is kept in work/storyboard-rejected.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { returnStoryboardScenes } from "../cli/returns.mjs";
import { storyboard } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

const project = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-rerun-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  for (const [file, name] of [["1-brief.json", "brief"], ["3-research.json", "research"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  return { ws, dir };
};

/** Runs the storyboard phase under the host, answering each ask in turn with the next of `answers`. */
const drive = async (ws, dir, notes, answers) => {
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  const run = () => storyboard({ workspace: ws, dir, channel, validateProps: () => [], notes });
  try {
    return await hostScope(work, async () => {
      for (const data of answers) {
        await assert.rejects(run(), HostWaiting);
        writeAnswer(work, pendingTickets(work)[0].id, { data, provider: "t", model: "t" });
      }
      return run();
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};

test("a redo that still fails the check keeps the storyboard that was reviewed and writes the attempt aside; a good redo clears it", async () => {
  const { ws, dir } = project();
  const draft = fixture("storyboard");
  const first = await drive(ws, dir, [], [draft]);
  assert.deepEqual(first.problems, []);
  const written = fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8");
  const brief = fs.readFileSync(path.join(dir, "6-art-brief.json"), "utf8");
  const target = draft.scenes[0].id;
  // Three different answers that all fail (first draft and two redos), each naming a beat the script does not have.
  const bad = (n) => ({ ...draft, scenes: draft.scenes.map((sc) => (sc.id === target ? { ...sc, beats: [`no-such-beat-${n}`] } : sc)) });
  const failed = await drive(ws, dir, [`${target}: change the chip`], [bad(1), bad(2), bad(3)]);
  assert.ok(failed.problems.length > 0);
  assert.equal(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"), written, "the storyboard that was reviewed is untouched");
  assert.equal(fs.readFileSync(path.join(dir, "6-art-brief.json"), "utf8"), brief, "and so is its art brief");
  const rejected = JSON.parse(fs.readFileSync(path.join(dir, "work", "storyboard-rejected.json"), "utf8"));
  assert.deepEqual(rejected.notes, [`${target}: change the chip`]);
  assert.ok(rejected.problems.length > 0 && rejected.storyboard.scenes.length > 0);
  // A later redo that passes replaces the storyboard and clears the rejected attempt.
  const good = { ...draft, scenes: draft.scenes.map((sc) => (sc.id === target ? { ...sc, propsJson: sc.propsJson.replace("kiểm tra", "đã đổi") } : sc)) };
  const ok = await drive(ws, dir, [`${target}: change the chip, again`], [good]);
  assert.deepEqual(ok.problems, []);
  assert.notEqual(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"), written);
  assert.equal(fs.existsSync(path.join(dir, "work", "storyboard-rejected.json")), false);
});

test("a first storyboard that fails the check is still written, so a person can mend it by hand", async () => {
  const { ws, dir } = project();
  const draft = fixture("storyboard");
  const bad = (n) => ({ ...draft, scenes: draft.scenes.map((sc, i) => (i === 0 ? { ...sc, beats: [`no-such-beat-${n}`] } : sc)) });
  const r = await drive(ws, dir, [], [bad(1), bad(2), bad(3)]);
  assert.ok(r.problems.length > 0);
  assert.ok(fs.existsSync(path.join(dir, "6-storyboard.json")), "written as before");
  assert.equal(fs.existsSync(path.join(dir, "work", "storyboard-rejected.json")), false);
});

// The wiring in the command line: a project whose storyboard failed to apply the director's notes.
const failedProject = async () => {
  const { spawnSync } = await import("node:child_process");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-rerun-cli-"));
  const ws = path.join(tmp, "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
  delete env.VEDEE_LLM_FIXTURES;
  delete env.VEDEE_LOCK_TOKEN;
  const vedee = (...args) => spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
  assert.equal(vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").status, 0);
  assert.equal(vedee("new", "thử nghiệm", "--form", "catalog").status, 0);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  const pj = JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8"));
  for (const p of ["brief", "angle", "research", "verify", "script", "direction"]) pj.phases[p] = { status: "done" };
  pj.phases.storyboard = { status: "failed", note: "the scene designer could not apply the director's notes" };
  pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(pj, null, 2));
  const draft = fixture("storyboard");
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify({ scenes: draft.scenes.map((s) => ({ id: s.id, type: s.type, beats: s.beats, props: JSON.parse(s.propsJson), ...(s.motion ? { motion: s.motion } : {}) })) }, null, 2));
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: draft.newArt }));
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  const note = `${draft.scenes[0].id}: change the chip`;
  fs.writeFileSync(path.join(dir, "work", "storyboard-notes.json"), JSON.stringify([note]));
  fs.writeFileSync(path.join(dir, "work", "storyboard-rejected.json"), JSON.stringify({ notes: [note], problems: ["x"] }));
  return { vedee, id, dir, draft, note };
};

test("vedee run applies the saved notes to a failed storyboard, and vedee redo storyboard starts it again from scratch", async () => {
  const { vedee, id, dir, note } = await failedProject();
  const askedStoryboard = () => {
    const asks = path.join(dir, "work", "asks");
    const f = fs.existsSync(asks) ? fs.readdirSync(asks).filter((x) => x.startsWith("storyboard-")) : [];
    return f.map((x) => JSON.parse(fs.readFileSync(path.join(asks, x), "utf8")));
  };
  // vedee run: the storyboard is asked again with the director's notes and the storyboard that was reviewed.
  vedee("run", id);
  const [again] = askedStoryboard();
  assert.ok(again, "the storyboard was asked");
  assert.match(again.user, /The director reviewed the finished video and returned these scenes/);
  assert.ok(again.user.includes(note), "the saved note is in the ask");
  // A plain wait for the host is not a failure: no advice to mend by hand.
  // vedee redo storyboard: the saved notes are dropped and the next run is a first draft.
  fs.rmSync(path.join(dir, "work", "asks"), { recursive: true, force: true });
  assert.equal(vedee("redo", id, "storyboard").status, 0);
  assert.equal(fs.existsSync(path.join(dir, "work", "storyboard-notes.json")), false, "the saved notes are dropped");
  vedee("run", id);
  const [scratch] = askedStoryboard();
  assert.ok(scratch, "the storyboard was asked");
  assert.doesNotMatch(scratch.user, /The director reviewed the finished video/);
});

test("the director's notes are saved before the storyboard is asked to apply them, so a failure leaves them for the next run", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-notes-"));
  const notes = ["c01-s1: the chip is cut off", "c03-s2: too many labels"];
  let seen;
  const ok = await returnStoryboardScenes(dir, notes, async (given) => {
    // At the moment the redo runs, the notes are already on disk (an interruption now would still leave them).
    seen = JSON.parse(fs.readFileSync(path.join(dir, "work", "storyboard-notes.json"), "utf8"));
    assert.deepEqual(given, notes);
    return false;
  });
  assert.equal(ok, false, "what the redo returns is what comes back");
  assert.deepEqual(seen, notes);
});

test("vedee resolve confirms a storyboard mended by hand: the checks pass, the saved notes are dropped, the phase is done, and vedee run does not apply the notes again", async () => {
  const { vedee, id, dir } = await failedProject();
  // A storyboard that breaks the checks is not resolved, and nothing is dropped.
  const mended = JSON.parse(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"));
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify({ scenes: [{ ...mended.scenes[0], beats: ["no-such-beat"] }, ...mended.scenes.slice(1)] }));
  const refused = vedee("resolve", id, "storyboard");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /still has \d+ problem/);
  assert.ok(fs.existsSync(path.join(dir, "work", "storyboard-notes.json")), "the notes are kept while the storyboard is not right");
  // A hand mend that names a picture nobody drew (not shared, not in 6-art-brief.json) is refused too: "Unknown art" would
  // only show at render time.
  const unknown = JSON.parse(JSON.stringify(mended));
  const withArt = unknown.scenes.find((sc) => JSON.stringify(sc.props).includes('"art"'));
  assert.ok(withArt, "the fixture has a scene with a picture");
  withArt.props = JSON.parse(JSON.stringify(withArt.props).replace(/"art":"[^"]+"/, '"art":"no-such-picture"'));
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify(unknown));
  const strange = vedee("resolve", id, "storyboard");
  assert.notEqual(strange.status, 0);
  assert.match(strange.stderr, /art "no-such-picture" does not exist and is not listed in newArt/);
  assert.ok(fs.existsSync(path.join(dir, "work", "storyboard-notes.json")), "and the notes are kept");
  // Mended: it is resolved.
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify(mended));
  const resolved = vedee("resolve", id, "storyboard");
  assert.equal(resolved.status, 0, resolved.stderr);
  assert.match(resolved.stdout, /storyboard resolved \(1 saved note\(s\) of the director dropped\)/);
  for (const f of ["storyboard-notes.json", "storyboard-rejected.json"]) assert.equal(fs.existsSync(path.join(dir, "work", f)), false, `${f} is dropped`);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8")).phases.storyboard.status, "done");
  // The lock records the storyboard as it stands, so it is not reported as older than its inputs.
  const lock = JSON.parse(fs.readFileSync(path.join(dir, "project.lock.json"), "utf8"));
  assert.ok(lock.phases.storyboard, "the lock holds the storyboard phase");
  assert.match(lock.phases.storyboard.output, /^[0-9a-f]{8,}/);
  assert.ok(lock.phases.storyboard.inputs && Object.keys(lock.phases.storyboard.inputs).length > 0);
  const next = JSON.parse(vedee("next", id, "--json").stdout);
  assert.equal(next.items.some((it) => it.phase === "storyboard" && /out-of-date|pending|failed/.test(it.state)), false, "next does not call the storyboard out of date");
  // And the mended file was not touched, and a run no longer asks the storyboard to apply notes over it.
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8")), mended);
  vedee("run", id);
  const asks = path.join(dir, "work", "asks");
  const storyboardAsks = fs.existsSync(asks) ? fs.readdirSync(asks).filter((x) => x.startsWith("storyboard-")) : [];
  assert.deepEqual(storyboardAsks, [], "the storyboard was not asked again");
});

test("a retry with the saved notes that still fails keeps the reviewed storyboard and names the command that confirms a hand mend", async () => {
  const { vedee, id, dir, draft, note } = await failedProject();
  const before = fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8");
  const target = draft.scenes[0].id;
  // The host answers each ask with a draft that fails the check (a beat the script does not have), a different one each time.
  const bad = (n) => ({ ...draft, scenes: draft.scenes.map((sc) => (sc.id === target ? { ...sc, beats: [`no-such-beat-${n}`] } : sc)) });
  const asks = path.join(dir, "work", "asks");
  let out = "";
  for (let n = 1; n <= 4; n++) {
    const r = vedee("run", id);
    out = r.stdout + r.stderr;
    const open = fs.existsSync(asks) ? fs.readdirSync(asks).filter((f) => f.startsWith("storyboard-")) : [];
    const unanswered = open.map((f) => f.replace(/\.json$/, "")).filter((tid) => !fs.existsSync(path.join(dir, "work", "answers", `${tid}.json`)));
    if (!unanswered.length) break;
    const file = path.join(dir, `answer-${n}.json`);
    fs.writeFileSync(file, JSON.stringify(bad(n)));
    assert.equal(vedee("answer", id, unanswered[0], file, "--provider", "t", "--model", "t").status, 0);
  }
  assert.match(out, new RegExp(`vedee resolve ${id} storyboard`), "the advice names the command that confirms a hand mend");
  assert.equal(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"), before, "the storyboard that was reviewed is kept");
  assert.ok(fs.existsSync(path.join(dir, "work", "storyboard-rejected.json")));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "work", "storyboard-notes.json"), "utf8")), [note], "the notes stay for the next try");
});
