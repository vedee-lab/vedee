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
