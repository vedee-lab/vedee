// Check "tableau" once the voice exists (G5, docs/plan/animation.md): every step has settled before the next step's phrase is
// said, and the scene lasts until its last step has settled. On a fake voice timeline: the same storyboard passes when
// the narration leaves time between the phrases and fails when it does not.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { stripFrames } from "../cli/frames.mjs";
import { checkTableauTiming } from "../pipeline/phases/tableau.mjs";
import { planOfScene } from "../renderer/actors/plan.mjs";
import { norm } from "../renderer/schedule.mjs";

const fps = 30;
const pacing = { lead: 12, gap: 18, tail: 45 };

/** A timeline whose words are `step` seconds apart in each beat; beats of a chapter follow one another after `pause` s. */
const timelineOf = (script, step, pause = 0.4) => {
  const clips = {};
  const beats = {};
  for (const ch of script.chapters) {
    let t = 0;
    for (const b of ch.beats) {
      const words = b.text.split(/\s+/).map((w, i) => ({ w, start: +(t + i * step).toFixed(2), end: +(t + i * step + step * 0.9).toFixed(2) }));
      beats[b.id] = { chapter: ch.id, start: words[0].start, end: words.at(-1).end, words };
      t = words.at(-1).end + pause;
    }
    clips[ch.id] = { file: `${ch.id}.wav`, duration: +t.toFixed(2), match: 1 };
  }
  return { voice: "test", clips, beats };
};

const script = {
  chapters: [
    {
      id: "c1",
      beats: [
        { id: "b1", text: "Một nhóm nhỏ xuất hiện rồi tách thành hai hàng ngay ngắn", highlights: [] },
        { id: "b2", text: "Sau đó mọi thứ dừng lại", highlights: [] },
      ],
    },
  ],
};
const tableau = (steps, beats = ["b1"]) => ({ id: "s1", type: "tableau", beats, motion: "none", props: { cast: [{ name: "dots", token: "dot", count: 8 }], steps } });
const board = (scene, rest = [{ id: "s2", type: "stamp", beats: ["b2"], props: { word: "Dừng" } }]) => ({ scenes: [scene, ...rest] });
const twoSteps = [
  { at: "nhóm nhỏ", who: ["dots"], layout: "grid", move: "pop" },
  { at: "hai hàng", who: ["dots"], layout: "rows", split: 4, move: "slide" },
];

describe("check tableau with the voice (G5)", () => {
  test("narration that leaves time between the phrases passes", () => {
    assert.deepEqual(checkTableauTiming(script, board(tableau(twoSteps)), timelineOf(script, 0.5), fps, pacing), []);
  });

  test("a step still moving when the next phrase is said fails, naming both steps and the times", () => {
    const p = checkTableauTiming(script, board(tableau(twoSteps)), timelineOf(script, 0.05), fps, pacing);
    assert.match(p[0], /^scene s1: step 0 \("nhóm nhỏ"\) is still moving at [\d.]+s when step 1 \("hai hàng"\) is said at [\d.]+s; .* \[check tableau\]$/);
    // Spoken this fast, the scene is also over before its last step settles.
    assert.equal(p.length, 2);
  });

  test("a last step that settles after its scene has ended fails", () => {
    // The last phrase is the last word of the beat, the next scene starts right after them, and a pop takes 20 frames.
    const late = [twoSteps[0], { ...twoSteps[1], at: "ngắn", move: "pop" }];
    const p = checkTableauTiming(script, board(tableau(late)), timelineOf(script, 0.5, 0), fps, pacing);
    assert.ok(p.some((m) => /its last step \("ngắn"\) settles at [\d.]+s, after the scene ends at [\d.]+s/.test(m)), p.join("\n"));
  });

  test("steps cued on the same phrase start together and are not compared; other scenes and a cue not said are left alone", () => {
    const together = [twoSteps[0], { ...twoSteps[1], at: "nhóm nhỏ" }];
    assert.deepEqual(checkTableauTiming(script, board(tableau(together), [{ id: "s2", type: "stamp", beats: ["b2"], props: {} }]), timelineOf(script, 0.5), fps, pacing).filter((m) => /still moving/.test(m)), []);
    assert.deepEqual(checkTableauTiming(script, { scenes: [{ id: "s1", type: "stamp", beats: ["b1"], props: {} }, { id: "s2", type: "stamp", beats: ["b2"], props: {} }] }, timelineOf(script, 0.05), fps, pacing), []);
    assert.deepEqual(checkTableauTiming(script, board(tableau([twoSteps[0], { ...twoSteps[1], at: "không có" }])), timelineOf(script, 0.05), fps, pacing), [], "checkTableau names a cue that is not said");
  });

  test("a timeline without the voice of a chapter or a beat is not timed, and does not throw (review of #171)", () => {
    const board1 = board(tableau(twoSteps));
    const noBeat = timelineOf(script, 0.05);
    delete noBeat.beats.b2;
    assert.deepEqual(checkTableauTiming(script, board1, noBeat, fps, pacing), []);
    const noChapter = timelineOf(script, 0.05);
    delete noChapter.clips.c1;
    assert.deepEqual(checkTableauTiming(script, board1, noChapter, fps, pacing), []);
  });

  test("props the plan refuses are left to checkTableau; any other fault is not hidden", () => {
    assert.deepEqual(checkTableauTiming(script, board(tableau([{ ...twoSteps[0], who: ["nobody"] }])), timelineOf(script, 0.5), fps, pacing), [], "not in the cast: a RangeError, named by checkTableau");
    assert.throws(() => checkTableauTiming(script, board(tableau([null])), timelineOf(script, 0.5), fps, pacing), TypeError, "a fault of Vedee itself (here, reading a step that is null) is thrown, not hidden");
  });
});

describe("the director's strip of a tableau (vedee frames, review of #171)", () => {
  // Seven steps, as the test tableau of test:render (core/tests/tableau.tsx), cued on words of their own.
  const segs = ["seg-a", "seg-b", "seg-c", "seg-d"];
  const props = {
    title: "Một đĩa",
    cast: [
      { name: "plate", art: "tb-plate", size: 100, ground: true },
      ...segs.map((n) => ({ name: n, art: `tb-${n}`, size: 100 })),
      { name: "jar", art: "tb-jar", size: 100, container: true },
      { name: "grain", token: "pellet", count: 5 },
      { name: "whole", art: "tb-whole", size: 100 },
    ],
    steps: [
      { at: "đĩa", who: ["plate"], pose: { x: 540, y: 1060, s: 0.9 }, move: "fade" },
      { at: "đĩa", who: segs, layout: "hero", move: "pop", labels: ["Hạt mẫu"] },
      { at: "hạt", who: segs, layout: "row", move: "slide", labels: ["Bốn đoạn", "một hàng"] },
      { at: "mảnh", who: segs, layout: "row", move: "vanish", accent: { count: 1 } },
      { at: "lọ", who: ["jar"], pose: { x: 540, y: 560, s: 0.8 }, move: "pop" },
      { at: "lọ", who: ["grain"], layout: "pile", in: "jar", move: "drop", stagger: true },
      { at: "một", who: ["whole"], layout: "hero", scale: 0.85, move: "fade", delay: 4, frames: 10, out: [...segs.slice(0, 3), "grain", "jar"] },
    ],
  };
  const words = [["đĩa", 10], ["hạt", 70], ["mảnh", 120], ["lọ", 170], ["một", 230]].map(([w, start]) => ({ w, norm: norm(w), start, end: start + 8, highlight: false }));
  const slot = { spec: { id: "t1", type: "tableau", beats: [], props }, from: 0, duration: 260, words };
  // What vedee layout records for it: many checkpoints, of which the last six are all late in the scene.
  const measured = { checkpoints: [18, 44, 84, 142, 190, 194, 196, 202, 208, 214, 244].map((frame) => ({ frame })) };

  test("a 7-step tableau gives 7 frames, one per step, each the frame that step has settled", () => {
    const frames = stripFrames(measured, slot);
    assert.equal(frames.length, 7);
    assert.deepEqual(frames, planOfScene(slot).steps.map((st) => Math.min(st.end, slot.duration - 1)));
    assert.ok(frames[0] < 60 && frames[2] < 120, `the early steps are in the strip: ${frames}`);
  });

  test("any other scene keeps its last six checkpoints", () => {
    assert.deepEqual(stripFrames(measured, { ...slot, spec: { ...slot.spec, type: "stamp" } }), [194, 196, 202, 208, 214, 244]);
    assert.deepEqual(stripFrames(measured, undefined), [194, 196, 202, 208, 214, 244]);
  });
});

// #172: every scene with several steps shows each step in the director's strip, not only its last moments.
describe("vedee frames: a strip by step for lineup, callouts and journey (#172)", () => {
  const said = ["một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín", "mười", "đi", "đến"];
  const words = said.map((w, i) => ({ w, norm: norm(w), start: 10 + i * 20, end: 18 + i * 20, highlight: false }));
  const slot = (type, props) => ({ spec: { id: "x1", type, beats: [], props }, from: 0, duration: 260, words });
  const checks = (frames) => ({ checkpoints: frames.map((frame) => ({ frame })) });

  test("a lineup of 4 cued items and 9 checkpoints gives 4 frames, each where that item has come to rest", () => {
    const items = ["một", "ba", "năm", "bảy"].map((at, i) => ({ art: `a${i}`, label: `m${i}`, at }));
    // Cues at 10, 50, 90, 130; the layout check measured the scene 9 times.
    const measured = checks([22, 30, 62, 70, 102, 110, 142, 150, 240]);
    assert.deepEqual(stripFrames(measured, slot("lineup", { items })), [30, 70, 110, 240]);
  });

  test("a callouts scene with 7 cued labels gives 7 frames", () => {
    const callouts = said.slice(0, 7).map((at, i) => ({ text: `n${i}`, at }));
    const frames = stripFrames(checks([25, 45, 65, 85, 105, 125, 145, 250]), slot("callouts", { art: "x", callouts }));
    assert.equal(frames.length, 7);
    assert.deepEqual(frames, [25, 45, 65, 85, 105, 125, 250]);
  });

  test("a journey with at and until gives the frame it sets off and the frame it arrives", () => {
    // "đi" at 10 + 10 × 20 = 210, "đến" at 230; a journey lasts at least a second (gsap/journey.tsx), so it arrives at 240.
    const frames = stripFrames(checks([5, 100, 200, 210, 220, 230, 240, 250]), slot("journey", { art: "x", at: "đi", until: "đến" }), 30);
    assert.deepEqual(frames, [210, 240]);
    assert.deepEqual(stripFrames(checks([5]), { ...slot("journey", { art: "x", at: "một", until: "mười" }), duration: 300 }, 30), [10, 190]);
  });

  test("a step with no checkpoint before the next is seen a little after its cue; a tableau and other scenes are as before", () => {
    const items = ["một", "hai"].map((at, i) => ({ art: `a${i}`, label: `m${i}`, at }));
    assert.deepEqual(stripFrames(checks([200]), slot("lineup", { items })), [25, 200]);
    const many = checks([18, 44, 84, 142, 190, 194, 196, 202, 208, 214, 244]);
    assert.deepEqual(stripFrames(many, slot("stamp", { word: "x" })), [194, 196, 202, 208, 214, 244]);
  });
});
