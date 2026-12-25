// The frames the director reviews, the cover and the picture metrics follow the renderer's schedule: a chapter's `hold`
// (ADR 0031) moves every later scene, so a timeline counted without it shows one scene under another's name.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { sceneTimes, settledFrames } from "../cli/frames.mjs";

const channel = { format: { fps: 30 }, pacing: { lead: 12, gap: 18, tail: 45 }, vfx: { transition: { scene: "cut", chapter: "fade" } } };
const script = { chapters: [{ id: "a", hold: 4, beats: [{ id: "a1" }] }, { id: "b", beats: [{ id: "b1" }] }] };
const sb = { scenes: [{ id: "a-s1", beats: ["a1"] }, { id: "b-s1", beats: ["b1"] }] };
const beat = { start: 0, end: 2, words: [{ w: "một", start: 0, end: 2 }] };
const tl = { clips: { a: { file: "a.wav", duration: 2 }, b: { file: "b.wav", duration: 2 } }, beats: { a1: { chapter: "a", ...beat }, b1: { chapter: "b", ...beat } } };
// Chapter a: 12 lead + 60 voice + 120 hold + 18 gap.
const SECOND = 210;

describe("frame times after a held silence", () => {
  test("sceneTimes counts the hold", () => {
    assert.deepEqual(
      sceneTimes("no-such-project", channel, script, sb, tl).map((s) => [s.id, s.from, s.duration]),
      [["a-s1", 0, SECOND], ["b-s1", SECOND, 117]],
    );
  });

  test("the settled frame of a later scene falls inside that scene", () => {
    assert.equal(settledFrames(channel, script, sb, tl)["b-s1"], SECOND + 12 + 60 - 3);
  });
});
