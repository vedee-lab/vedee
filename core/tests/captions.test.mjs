// The .srt (core/pipeline/captions.mjs videoSrt) follows the renderer's schedule, and refuses what the video refuses:
// a chapter or a beat without a voice, a chapter without a scene (review of #162, 30/11/2026: made explicit).
import assert from "node:assert/strict";
import { test } from "node:test";
import { videoSrt } from "../pipeline/captions.mjs";

const channel = { format: { fps: 30 }, pacing: { lead: 12, gap: 18, tail: 45 } };
const script = { chapters: [{ id: "c1", beats: [{ id: "b1", text: "Một hai ba.", highlights: [] }] }, { id: "c2", beats: [{ id: "b2", text: "Bốn năm.", highlights: [] }] }] };
const scenes = [{ id: "s1", type: "stamp", beats: ["b1"] }, { id: "s2", type: "stamp", beats: ["b2"] }];
const words = (ws) => ws.map((w, i) => ({ w, start: i * 0.4, end: i * 0.4 + 0.3 }));
const timeline = () => ({
  clips: { c1: { file: "c1.wav", duration: 1.5 }, c2: { file: "c2.wav", duration: 1 } },
  beats: { b1: { chapter: "c1", start: 0, end: 1.1, words: words(["Một", "hai", "ba."]) }, b2: { chapter: "c2", start: 0, end: 0.7, words: words(["Bốn", "năm."]) } },
});

test("the .srt times each chapter where the video starts it", () => {
  const srt = videoSrt(script, scenes, timeline(), channel);
  // Chapter 2 starts after chapter 1: 12 + ceil(1.5 × 30) + 18 = 75 frames, then its lead of 12: frame 87 = 2900 ms.
  assert.match(srt, /00:00:00,400 --> /);
  assert.match(srt, /00:00:02,900 --> /);
  assert.match(srt, /Bốn năm\./);
});

test("a beat without a voice is an error naming the command, not a silent gap", () => {
  const tl = timeline();
  delete tl.beats.b2;
  assert.throws(() => videoSrt(script, scenes, tl, channel), /No voice for beat b2\. Run: vedee voice/);
});

test("a chapter without a voice is an error naming the command", () => {
  const tl = timeline();
  delete tl.clips.c1;
  assert.throws(() => videoSrt(script, scenes, tl, channel), /No voice for chapter c1\. Run: vedee voice/);
});

test("a chapter without a scene is an error", () => {
  assert.throws(() => videoSrt(script, [scenes[0]], timeline(), channel), /Chapter c2 has no scene in the storyboard/);
});
