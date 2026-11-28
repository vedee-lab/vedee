/* global process */
// P-SCOPED-REDO: when the director returns some scenes of the storyboard, only those are redone; every other scene,
// a hand-made tableau included, stays exactly as it was (found on P1 cơm tấm: c01-s1, c03-s2, c06-s1 and c02-s1 were
// rewritten without being returned).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { returnedScenes, scopeToReturned, storyboard } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

const script = { chapters: [{ id: "c1", beats: [{ id: "b1" }, { id: "b2" }, { id: "b3" }, { id: "b4" }] }] };
const scene = (id, beats, props = {}, extra = {}) => ({ id, type: "spot", beats, props, ...extra });
const tableau = scene("s3", ["b3"], { cast: [{ name: "jar", art: "jar", container: true }], steps: [] }, { type: "tableau", motion: "none" });
const previous = { scenes: [scene("s1", ["b1"], { art: "bowl" }), scene("s2", ["b2"], { art: "spoon" }), tableau, scene("s4", ["b4"], { art: "cup" })] };
const previousArt = ["bowl", "spoon", "jar-back", "jar-front", "cup"].map((name) => ({ name, description: `old ${name}` }));
const json = (x) => JSON.stringify(x);

test("the ids a note returns, in the shapes a director writes", () => {
  const ids = ["c01-s1", "c02-s1", "c03-s2", "s1", "s1a"];
  assert.deepEqual(returnedScenes(["c01-s1: the chip is cut off"], ids), ["c01-s1"]);
  assert.deepEqual(returnedScenes(["c01-s1 và c03-s2: both labels are too long"], ids), ["c01-s1", "c03-s2"]);
  assert.deepEqual(returnedScenes(["[storyboard] c02-s1 — the label repeats the caption"], ids), ["c02-s1"]);
  assert.deepEqual(returnedScenes(["  C03-S2 :  shout in capitals and spaces"], ids), ["c03-s2"]);
  assert.deepEqual(returnedScenes(["c01-s1: first", "c03-s2: second", "c01-s1: again"], ids), ["c01-s1", "c03-s2"]);
  // Ids are matched whole: s1 is not s1a, and an id inside the note's body is not what the note is about.
  assert.deepEqual(returnedScenes(["s1a: the cup"], ids), ["s1a"]);
  assert.deepEqual(returnedScenes(["s1: like c03-s2 but smaller"], ids), ["s1"]);
});

test("a note that names no scene makes nothing narrower: no scene is left out by mistake", () => {
  const ids = ["c01-s1", "c02-s1"];
  assert.deepEqual(returnedScenes(["the whole video feels slow"], ids), []);
  // One unreadable note among readable ones: unsure, so none.
  assert.deepEqual(returnedScenes(["c01-s1: fine", "somewhere in the middle: too busy"], ids), []);
  assert.deepEqual(returnedScenes([], ids), []);
});

test("scopeToReturned with notes in those shapes returns the right scenes, or leaves the model's storyboard whole", () => {
  const model = { scenes: previous.scenes.map((sc) => ({ ...sc, props: { rewritten: sc.id } })) };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [], notes: ["[storyboard] S2 — too long", "S1 và S4: both wrong"], script });
  assert.deepEqual(out.returned, ["s1", "s2", "s4"]);
  assert.equal(json(out.sb.scenes.find((s) => s.id === "s3")), json(tableau));
  const unsure = scopeToReturned({ previous, previousArt, sb: model, newArt: [], notes: ["s2: ok", "the pacing is off"], script });
  assert.equal(unsure.sb, model, "an unreadable note leaves the model's storyboard whole");
});

test("only the returned scene is taken from the model; every other scene, the tableau included, is byte for byte as it was", () => {
  // The model rewrites every scene, and the tableau into something else.
  const model = { scenes: previous.scenes.map((sc) => ({ ...sc, props: { rewritten: sc.id } })) };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [{ name: "bowl", description: "new bowl" }], notes: ["s2: the spoon is cut off"], script });
  assert.deepEqual(out.returned, ["s2"]);
  assert.equal(json(out.sb.scenes.find((s) => s.id === "s1")), json(previous.scenes[0]));
  assert.equal(json(out.sb.scenes.find((s) => s.id === "s3")), json(tableau), "the hand-made tableau is untouched");
  assert.equal(json(out.sb.scenes.find((s) => s.id === "s4")), json(previous.scenes[3]));
  assert.equal(json(out.sb.scenes.find((s) => s.id === "s2")), json(model.scenes[1]), "the returned scene is the model's");
  assert.deepEqual(out.sb.scenes.map((s) => s.id), ["s1", "s2", "s3", "s4"]);
});

test("a returned scene split into two stands in the place of the one it replaces", () => {
  const split = [scene("s2a", ["b2"], { art: "spoon" }), scene("s2b", ["b2"], { art: "spoon" })];
  const model = { scenes: [previous.scenes[0], ...split, tableau, previous.scenes[3]] };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [], notes: ["s2: too long, split it"], script });
  assert.deepEqual(out.sb.scenes.map((s) => s.id), ["s1", "s2a", "s2b", "s3", "s4"]);
});

test("the art brief keeps what the kept scenes use, takes the model's new description, and drops what nothing uses", () => {
  const model = { scenes: [scene("s2", ["b2"], { art: "ladle" })] };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [{ name: "ladle", description: "a ladle" }], notes: ["s2: wrong picture"], script });
  assert.deepEqual(out.art.map((a) => a.name).sort(), ["bowl", "cup", "jar-back", "jar-front", "ladle"], "spoon was only in the returned scene; the container's two halves stay");
  assert.equal(out.art.find((a) => a.name === "bowl").description, "old bowl");
});

test("a picture a kept scene also uses keeps its old description; the model's new words reach only a picture of the redone scenes", () => {
  // The model re-describes the bowl (kept scene s1 uses it) and the ladle (only the redone s2 uses it).
  const model = { scenes: [scene("s2", ["b2"], { art: "bowl", extra: { art: "ladle" } })] };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [{ name: "bowl", description: "a different bowl" }, { name: "ladle", description: "a ladle" }], notes: ["s2: wrong picture"], script });
  assert.equal(out.art.find((a) => a.name === "bowl").description, "old bowl", "s1 was not returned, so its bowl is not redrawn");
  assert.equal(out.art.find((a) => a.name === "ladle").description, "a ladle");
  // And a picture only the returned scene used may be redescribed.
  const spoon = scopeToReturned({ previous, previousArt, sb: { scenes: [scene("s2", ["b2"], { art: "spoon" })] }, newArt: [{ name: "spoon", description: "a longer spoon" }], notes: ["s2: too short"], script });
  assert.equal(spoon.art.find((a) => a.name === "spoon").description, "a longer spoon");
});

test("a scene with no beats is not taken for one the director returned", () => {
  const empty = scene("ghost", [], { art: "bowl" });
  const model = { scenes: [empty, scene("s2", ["b2"], { art: "spoon" })] };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [], notes: ["s2: x"], script });
  assert.equal(out.sb.scenes.some((s) => s.id === "ghost"), false);
});

test("notes that name no scene of the storyboard scope nothing: the model's storyboard stands", () => {
  const model = { scenes: previous.scenes.map((sc) => ({ ...sc, props: { rewritten: sc.id } })) };
  const out = scopeToReturned({ previous, previousArt, sb: model, newArt: [{ name: "x", description: "x" }], notes: ["no-such-scene: note"], script });
  assert.deepEqual(out.returned, []);
  assert.equal(out.sb, model);
});

test("the storyboard phase, redone with one returned scene, leaves the other scenes of the file as they were", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-scoped-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  for (const [file, name] of [["1-brief.json", "brief"], ["3-research.json", "research"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  const draft = fixture("storyboard");
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  const run = (notes) => storyboard({ workspace: ws, dir, channel, validateProps: () => [], notes });
  const answerOnce = async (notes, data) => {
    await assert.rejects(run(notes), HostWaiting);
    writeAnswer(work, pendingTickets(work)[0].id, { data, provider: "t", model: "t" });
    return run(notes);
  };
  try {
    await hostScope(work, async () => {
      const first = await answerOnce([], draft);
      assert.deepEqual(first.problems, [], "the fixture storyboard is accepted");
      const written = fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8");
      const target = draft.scenes[0].id;
      // The model rewrites the returned scene, and also (against the instruction) every other one.
      const redone = { ...draft, scenes: draft.scenes.map((sc) => ({ ...sc, propsJson: sc.id === target ? sc.propsJson.replace("kiểm tra", "đổi rồi") : sc.propsJson.replace("giả lập", "GIẢ LẬP") })) };
      await answerOnce([`${target}: change the chip`], redone);
      const after = JSON.parse(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"));
      const was = JSON.parse(written);
      for (const sc of was.scenes.filter((x) => x.id !== target)) assert.equal(json(after.scenes.find((x) => x.id === sc.id)), json(sc), `scene ${sc.id} was not returned and must not change`);
      assert.notEqual(json(after.scenes.find((x) => x.id === target)), json(was.scenes.find((x) => x.id === target)), "the returned scene was redone");
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
});
