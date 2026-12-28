// The plan of an open stage (core/renderer/actors/open.mjs, ADR 0035): what moves, when, and where it is at a frame.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { stripFrames } from "../cli/frames.mjs";
import { artLimit } from "../pipeline/phases/storyboard.mjs";
import { boxOf, cameraAt, EASES, FLOOR, piecesAt, placeOf, placesAt, planOpen, posesAt, seenAt } from "../renderer/actors/open.mjs";

const cues = { one: 30, two: 90 };
const plan = (props) => planOpen({ places: [{ art: "place-a" }], actors: [{ name: "a", art: "x" }], ...props }, (at) => cues[at]);
const at = (p, f, name = "a") => posesAt(p, f).get(name);

test("a storyboard with an open stage may ask for more illustrations: each layer is one", () => {
  assert.equal(artLimit([{ type: "spot" }]), 12);
  assert.equal(artLimit([{ type: "spot" }, { type: "open-stage" }]), 30);
});

describe("open stage plan", () => {
  test("a move starts on its cue, ends after its frames and stays there", () => {
    const p = plan({ moves: [{ at: "one", who: ["a"], x: 800, frames: 10 }] });
    assert.equal(at(p, 30).x, 540);
    assert.ok(at(p, 35).x > 540 && at(p, 35).x < 800);
    assert.equal(at(p, 40).x, 800);
    assert.equal(at(p, 400).x, 800);
  });
  test("a move that starts while another runs takes over from where the thing is: no jump", () => {
    const p = plan({ moves: [{ at: "one", who: ["a"], x: 900, frames: 40, ease: "linear" }, { at: "one", delay: 20, who: ["a"], x: 200, frames: 40, ease: "linear" }] });
    for (let f = 1; f < 120; f++) assert.ok(Math.abs(at(p, f).x - at(p, f - 1).x) <= 13, `frame ${f}`);
    assert.equal(at(p, 100).x, 200);
  });
  test("a bend leaves the straight way and still arrives", () => {
    const p = plan({ moves: [{ who: ["a"], x: 940, bend: 100, frames: 20, ease: "linear" }] });
    assert.equal(Math.round(at(p, 10).y), 730);
    assert.deepEqual([at(p, 20).x, Math.round(at(p, 20).y)], [940, 830]);
  });
  test("every ease starts at 0 and ends at 1; settle passes its end by at most 3% (law L-008)", () => {
    for (const [name, e] of Object.entries(EASES)) {
      assert.ok(Math.abs(e(0)) < 1e-9 && Math.abs(e(1) - 1) < 1e-9, name);
      for (let t = 0; t <= 1; t += 0.01) assert.ok(e(t) <= 1.0301, `${name} at ${t}`);
    }
  });
  test("what stands on another thing goes where it goes, fades with it and takes its size", () => {
    const p = plan({ actors: [{ name: "a", art: "x", s: 2, o: 0.5 }, { name: "b", art: "y", on: "a", x: 50 }], moves: [{ who: ["a"], x: 640, frames: 1 }] });
    assert.equal(placeOf(p, posesAt(p, 5), "b").o, 0.5);
    const b = boxOf(p, 5, "b");
    assert.deepEqual([(b.left + b.right) / 2, b.right - b.left], [740, 800]);
  });
  test("the camera goes in on its point: what is there lands at the middle of the stage", () => {
    const p = plan({ actors: [{ name: "a", art: "x", x: 300, y: 900 }], camera: [{ at: "two", x: 300, y: 900, zoom: 3, frames: 20 }] });
    assert.equal(cameraAt(p, 90).zoom, 1);
    const b = boxOf(p, 110, "a");
    assert.deepEqual([(b.left + b.right) / 2, (b.top + b.bottom) / 2], [540, 830]);
  });
  test("the place covers the whole frame wherever the camera is asked to look", () => {
    const p = plan({ camera: [{ x: -400, y: 1900, zoom: 0.6, frames: 1 }, { at: "one", x: 1500, y: -300, zoom: 2, frames: 30 }, { at: "two", x: 0, y: 1900, zoom: 1.3, frames: 30 }] });
    for (let f = 0; f <= 150; f++) {
      const c = cameraAt(p, f);
      const on = (v, centre, look) => centre + (v - look) * c.zoom;
      assert.ok(c.zoom >= 1 && on(0, 540, c.x) <= 1e-6 && on(1080, 540, c.x) >= 1080 - 1e-6, `x at ${f}`);
      assert.ok(on(0, 830, c.y) <= 1e-6 && on(1920, 830, c.y) >= 1920 - 1e-6, `y at ${f}`);
    }
  });
  test("a place turns into the next one on its cue, over the one before it, which is then left out", () => {
    const p = plan({ places: [{ art: "place-a" }, { art: "place-b", at: "one", frames: 20 }, { art: "place-a", at: "two" }] });
    assert.deepEqual(placesAt(p, 30).map((x) => x.art), ["place-a"]);
    assert.deepEqual(placesAt(p, 40).map((x) => [x.art, x.o]), [["place-a", 1], ["place-b", 0.5]]);
    assert.deepEqual(placesAt(p, 50).map((x) => x.i), [1]);
    assert.deepEqual(placesAt(p, 300).map((x) => x.i), [2]);
  });
  test("a life starts from the thing's own place and leaves it there when it ends", () => {
    const p = plan({ life: [{ who: ["a"], kind: "tremble", at: "one", until: "two" }] });
    assert.equal(at(p, 30).x, 540);
    assert.ok([40, 41, 42, 43].some((f) => at(p, f).x !== 540));
    assert.equal(at(p, 98).x, 540);
  });
  test("matter is the same on every call and lives only between its frames", () => {
    const [e] = plan({ emit: [{ kind: "crumb", at: "one", x: 100, y: 100, count: 20, spread: 50 }] }).emit;
    assert.deepEqual(piecesAt(e, 29), []);
    assert.ok(piecesAt(e, 40).length > 10);
    assert.deepEqual(piecesAt(e, 40), piecesAt(e, 40));
    assert.deepEqual(piecesAt(e, 80), []);
  });
  test("a thing under the captions, faded out or out of the frame is not seen", () => {
    const p = plan({ actors: [{ name: "a", art: "x" }, { name: "low", art: "x", y: FLOOR + 300 }, { name: "faint", art: "x", o: 0.1 }, { name: "out", art: "x", x: 1500 }] });
    assert.deepEqual(["a", "low", "faint", "out"].map((n) => seenAt(p, 0, n)), [true, false, false, false]);
  });
  test("the director's strip runs through the whole scene, not only its end", () => {
    const checkpoints = Array.from({ length: 22 }, (_, i) => ({ frame: i * 10 }));
    assert.deepEqual(stripFrames({ checkpoints }, { spec: { type: "open-stage" }, duration: 220 }), [0, 30, 60, 90, 120, 150, 180, 210]);
  });
  test("a move that names nobody on the stage is refused", () => {
    assert.throws(() => plan({ moves: [{ who: ["b"], x: 1 }] }), /"b", which is not one of the actors/);
  });
});
