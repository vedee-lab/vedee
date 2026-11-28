// P0b (core/cli/frames.mjs): the frames along each motion a scene's layout report records, for the director.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MOTION_STEPS, motionSteps } from "../cli/frames.mjs";

test("a motion is seen at its start, its end and evenly between", () => {
  const [m] = motionSteps({ duration: 200, arrive: 10, spans: [{ start: 30, end: 90, motion: true }] });
  assert.equal(MOTION_STEPS, 4);
  assert.deepEqual(m, { start: 30, end: 90, frames: [30, 50, 70, 90] });
});

test("only motions are shown, each once, in order", () => {
  const spans = [
    { start: 100, end: 160, motion: true },
    { start: 0, end: 20, motion: false },
    { start: 40, end: 70, motion: true },
    { start: 40, end: 70, motion: true },
  ];
  assert.deepEqual(motionSteps({ duration: 200, arrive: 0, spans }).map((m) => [m.start, m.end]), [[40, 70], [100, 160]]);
});

test("a motion is cut to where its scene is alone on screen", () => {
  const spans = [
    { start: 0, end: 60, motion: true }, // starts during the arrival
    { start: 150, end: 260, motion: true }, // runs past the cut
    { start: 210, end: 240, motion: true }, // the exit, under the next scene's arrival
    { start: 195, end: 220, motion: true }, // too little of it left before the cut
  ];
  assert.deepEqual(motionSteps({ duration: 200, arrive: 12, spans }).map((m) => [m.start, m.end]), [[12, 60], [150, 199]]);
});

test("a scene with no spans has no motions", () => {
  assert.deepEqual(motionSteps({ duration: 100 }), []);
});
