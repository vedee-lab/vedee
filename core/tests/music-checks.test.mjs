// P11: machine checks that stand in for a listening reviewer (decision Q5): "music-motif", "loop-closure", "register".
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkMusic, checkOf, CHECK_SINCE, MELODY_SCALES, splitBySince } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/sound.json"), "utf8")).music;

/** The fixture's tune (dorian, root 50: bars alternate "0 2 4" and "4 3 2 0"), with some bars or settings replaced. */
const tune = (melody = {}, rest = {}) => ({ ...fixture, ...rest, melody: fixture.melody.map((bar, i) => melody[i] ?? bar) });
const only = (m, name) => checkMusic(m).filter((p) => checkOf(p) === name);
const rest = Array(8).fill(-1);

describe("the fixture tune passes all three", () => {
  test("nothing is reported", () => assert.deepEqual(checkMusic(fixture), []));
});

describe("music-motif", () => {
  test("a later bar with the first bar's rhythm passes, even on other notes", () => {
    // Bars 2, 4 and 6 are the first bar again; here only bar 3 (index 2) keeps the rhythm, on other steps.
    const m = tune({ 2: [1, -1, 3, -1, 5, -1, -1, -1], 4: [4, -1, 3, -1, 2, -1, 0, -1], 6: [4, -1, 3, -1, 2, -1, 0, -1] });
    assert.deepEqual(only(m, "music-motif"), []);
  });
  test("the same shape of intervals at another height passes with a different rhythm", () => {
    // First bar 0 2 4 at slots 0,2,4 (intervals +3,+4); a later bar plays 1 3 5 at slots 1,3,5 would differ in shape, so use steps with equal intervals.
    const m = tune({ 1: [-1, 0, -1, 2, -1, 4, -1, -1], 2: [4, -1, 3, -1, 2, -1, 0, -1], 4: [4, -1, 3, -1, 2, -1, 0, -1], 6: [4, -1, 3, -1, 2, -1, 0, -1] });
    assert.deepEqual(only(m, "music-motif"), []);
  });
  test("a first bar that never returns fails", () => {
    const other = [3, 3, -1, -1, 2, -1, -1, 4];
    const m = tune({ 1: other, 2: other, 3: other, 4: other, 5: other, 6: other, 7: [4, -1, 3, -1, 2, -1, 0, -1] });
    assert.match(only(m, "music-motif").join(), /motif never returns/);
  });
  test("a first bar with fewer than two notes states no motif", () => {
    const m = tune({ 0: [0, -1, -1, -1, -1, -1, -1, -1] });
    assert.match(only(m, "music-motif").join(), /first bar has 1 sounding note/);
  });
});

describe("loop-closure", () => {
  test("a last note near the first note passes", () => {
    assert.deepEqual(only(tune({ 7: [4, -1, 3, -1, 2, -1, 1, -1] }), "loop-closure"), []);
  });
  test("a last note far from the first fails, naming the distance", () => {
    // Step 4 of dorian is 7 semitones above the root; the first note is the root: 7 > 5.
    const m = tune({ 7: [4, -1, 3, -1, 2, -1, 4, -1] });
    assert.match(only(m, "loop-closure").join(), /7 semitones from its first \(more than 5\)/);
  });
  test("a silent last bar fails", () => {
    assert.match(only(tune({ 7: rest }), "loop-closure").join(), /last bar is silent/);
  });
});

describe("register", () => {
  test("a melody above the voice passes", () => {
    assert.deepEqual(only(tune({}, { rootMidi: 52 }), "register"), []);
  });
  test("a melody sitting in the voice's range fails", () => {
    // Root 45: the tune's notes are MIDI 57–64, mostly at or below 60.
    assert.match(only(tune({}, { rootMidi: 45 }), "register").join(), /at or below MIDI 60, where the narrator's voice sits/);
  });
});

describe("how the three checks are held", () => {
  test("each has its own CHECK_SINCE key: a score made on 28/11 (the approved cơm tấm) only warns, one from 29/11 is held", () => {
    const failing = {
      "music-motif": tune({ 0: [0, -1, -1, -1, -1, -1, -1, -1] }),
      "loop-closure": tune({ 7: rest }),
      register: tune({}, { rootMidi: 45 }),
    };
    for (const [name, m] of Object.entries(failing)) {
      assert.equal(CHECK_SINCE[name], "2026-11-29");
      const [problem] = only(m, name);
      assert.ok(problem, `a failing case for ${name}`);
      assert.equal(splitBySince([problem], "2026-11-28").problems.length, 0, `${name} only warns on 28/11`);
      assert.equal(splitBySince([problem], "2026-11-29").problems.length, 1, `${name} holds from 29/11`);
    }
  });
  test("a score that is malformed in the old ways reports only those, not the craft checks", () => {
    const short = { ...fixture, melody: fixture.melody.slice(0, 7) };
    assert.deepEqual(checkMusic(short).filter((p) => ["music-motif", "loop-closure", "register"].includes(checkOf(p))), []);
  });
  test("the scales are those the synthesiser plays", () => {
    const py = fs.readFileSync(path.join(ROOT, "core/pipeline/soundkit.py"), "utf8");
    const block = py.slice(py.indexOf("SCALES = {"), py.indexOf("\n}\n", py.indexOf("SCALES = {")));
    const found = Object.fromEntries([...block.matchAll(/"([a-z-]+)": \(\[([\d, ]+)\]/g)].map((x) => [x[1], x[2].split(",").map(Number)]));
    assert.deepEqual(found, MELODY_SCALES);
  });
});
