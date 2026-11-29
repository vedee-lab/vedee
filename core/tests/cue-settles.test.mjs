// N5, check "cue-settles": an element cued on the last words of a scene is still appearing at the cut, and layout
// (law L-015) refuses the render after the voice was made (nước mắm c06-s1, 29/11/2026). The storyboard now fails it
// first, with the pop length of the video's feel. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { CHECK_SINCE, POP_FRAMES, checkOf, checkStoryboard, loadCatalog } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEMPLATE = path.join(ROOT, "core/workspace/template");
const catalog = loadCatalog(TEMPLATE, "example");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/channel.json"), "utf8")));

const TEXT = "Nước mắm đậm cỡ nào, thì nhìn độ đạm trên nhãn: đó là số gam nitơ trong một lít.";
const script = { publish: { title: "t" }, chapters: [{ id: "c06", label: "", question: "?", beats: [{ id: "c06-b1", role: "body", text: TEXT, say: "", highlights: [], breath: "short", claimIds: [], visual: "" }] }] };
// The same stamp scene as nước mắm c06-s1: the word, then three chips, the last on the last words.
const stamp = (extra = {}) => ({
  id: "c06-s1",
  type: "stamp",
  beats: ["c06-b1"],
  props: { word: "Độ đạm", at: "nhìn độ đạm", chips: [{ text: "ghi trên nhãn chai", at: "trên nhãn" }, { text: "số gam nitơ", at: "số gam nitơ" }, { text: "trong một lít", at: "trong một lít" }] },
  ...extra,
});
const settles = (scene, feel) => checkStoryboard({ scenes: [scene] }, script, catalog, () => [], { pace: channel, feel }).filter((p) => checkOf(p) === "cue-settles");

describe("cue-settles", () => {
  test("nước mắm c06-s1: the last chip cued on 'trong một lít' fails in the soft feel, with the estimated words alone", () => {
    const p = settles(stamp(), "soft");
    assert.equal(p.length, 1);
    assert.match(p[0], /scene c06-s1: the element on cue "trong một lít" starts 0\.85s before the end of the scene, .* \(soft feel: 0\.90s needed\) \[check cue-settles\]/);
  });
  test("the same scene in the smooth feel (a shorter pop) passes, and so does it with no feel named", () => {
    assert.deepEqual(settles(stamp(), "smooth"), []);
    assert.deepEqual(settles(stamp(), null), []);
  });
  test("a chip cued earlier in the soft feel passes", () => {
    const early = stamp({ props: { ...stamp().props, chips: [...stamp().props.chips.slice(0, 2), { text: "trong một lít", at: "gam nitơ" }] } });
    assert.deepEqual(settles(early, "soft"), []);
  });
  test("a cue on the very last word fails in every feel but the snappiest", () => {
    const last = stamp({ props: { word: "Lít", at: "lít", chips: [] } });
    for (const feel of ["smooth", "soft", "bouncy"]) assert.equal(settles(last, feel).length, 1, feel);
  });
  test("a mark, an effect or a focus move near the end is not measured by layout, so not by this check", () => {
    const scene = stamp({ props: { word: "Độ đạm", at: "nhìn độ đạm", chips: [] }, marks: [{ target: "word", style: "underline", at: "lít" }], effects: [{ type: "sparkle", target: "center", at: "lít" }], focus: { target: "center", zoom: 1.4, at: "lít" } });
    assert.deepEqual(settles(scene, "bouncy"), []);
  });
  test("without the channel's pace there is no estimate and no check", () => {
    assert.deepEqual(checkStoryboard({ scenes: [stamp()] }, script, catalog, () => [], { feel: "soft" }).filter((p) => checkOf(p) === "cue-settles"), []);
  });
  test("it holds new projects only, from the day it came in", () => {
    assert.equal(CHECK_SINCE["cue-settles"], "2026-11-29");
  });
  test("the pop lengths are the renderer's: POP_FRAMES equals FeelDef.frames in core/renderer/gsap/feel.ts", () => {
    const src = fs.readFileSync(path.join(ROOT, "core/renderer/gsap/feel.ts"), "utf8");
    const fromRenderer = Object.fromEntries([...src.matchAll(/^\s*(\w+): \{ ease: .*?frames: (\d+) \},?\s*$/gm)].map((m) => [m[1], Number(m[2])]));
    assert.deepEqual(POP_FRAMES, fromRenderer);
  });
});

describe("the real storyboards (vedee-studio, core/tests/fixtures/studio) raise nothing", () => {
  for (const id of ["2026-11-banh-mi", "2026-11-ca-phe-trung", "2026-11-hu-tieu", "2026-11-pho"]) {
    test(id, () => {
      const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "core/tests/fixtures/studio", id, f), "utf8"));
      const p = checkStoryboard(read("6-storyboard.json"), read("4-script.json"), catalog, () => [], { pace: channel }).filter((x) => checkOf(x) === "cue-settles");
      assert.deepEqual(p, []);
    });
  }
});
