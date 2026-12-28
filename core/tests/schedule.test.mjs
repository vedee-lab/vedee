// The frame schedule (core/renderer/schedule.mjs) is pure and the same one the renderer and the CLI use. Its output on
// Vedee's own test fixtures (core/pipeline/test-fixtures) is frozen in golden/schedule/fixture.json, recorded from the
// schedule when it moved out of timing.ts (G1; checked equal to the old one on studio timelines then). Goldens come only from fixtures, never from a
// studio project: studio data is private and must not enter this public repository.
// Record again, after a change that is meant to move the schedule: VEDEE_RECORD=1 npm test.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { describe, test } from "node:test";
import { buildSchedule, findCue, norm, OPEN_BY, waitFrames } from "../renderer/schedule.mjs";

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const fixtures = join(import.meta.dirname, "..", "pipeline", "test-fixtures");
const golden = join(import.meta.dirname, "golden", "schedule");
const pacing = { lead: 12, gap: 18, tail: 45 };

/** A voice timeline made from a script alone: every word 0.3 s, chapters back to back, so the same on every run. */
const timelineOf = (script) => {
  const clips = {};
  const beats = {};
  for (const ch of script.chapters) {
    let t = 0;
    for (const b of ch.beats) {
      const words = b.text.split(/\s+/).filter(Boolean).map((w, i) => ({ w, start: +(t + i * 0.3).toFixed(2), end: +(t + i * 0.3 + 0.28).toFixed(2) }));
      beats[b.id] = { chapter: ch.id, start: words[0].start, end: words.at(-1).end, words };
      t += words.length * 0.3 + 0.4;
    }
    clips[ch.id] = { file: `voice/${ch.id}.wav`, duration: +t.toFixed(2), match: 1 };
  }
  return { voice: "test", clips, beats };
};

/** The schedule's numbers without the specs (which are the inputs, not the result). */
const summary = (schedule) => ({
  durationInFrames: schedule.durationInFrames,
  chapters: schedule.chapters.map((c) => ({
    id: c.spec.id, from: c.from, duration: c.duration, audio: c.audio,
    scenes: c.scenes.map((s) => ({ id: s.spec.id, from: s.from, duration: s.duration, words: s.words })),
  })),
});

describe("schedule", () => {
  for (const id of ["fixture"]) {
    test(`${id}: the schedule matches the one recorded`, () => {
      const script = read(join(fixtures, "script.json"));
      const storyboard = read(join(fixtures, "storyboard.json"));
      const got = summary(buildSchedule(script, storyboard, timelineOf(script), 30, pacing));
      const file = join(golden, `${id}.json`);
      if (process.env.VEDEE_RECORD) writeFileSync(file, JSON.stringify(got, null, 1) + "\n");
      assert.deepEqual(got, read(file));
      assert.deepEqual(summary(buildSchedule(script, storyboard, timelineOf(script), 30, pacing)), got, "a second run differs");
    });
  }

  test("scenes tile each chapter and chapters tile the video", () => {
    const script = read(join(fixtures, "script.json"));
    const storyboard = read(join(fixtures, "storyboard.json"));
    const { chapters, durationInFrames } = buildSchedule(script, storyboard, timelineOf(script), 30, pacing);
    let t = 0;
    for (const c of chapters) {
      assert.equal(c.from, t);
      let s = c.from;
      for (const sc of c.scenes) { assert.equal(sc.from, s); s += sc.duration; }
      assert.equal(s, c.from + c.duration);
      t += c.duration;
    }
    assert.equal(t, durationInFrames);
  });

  test("a chapter's hold lengthens its last scene only, moves what follows, and leaves words and voice where they were", () => {
    const script = read(join(fixtures, "script.json"));
    const storyboard = read(join(fixtures, "storyboard.json"));
    const tl = timelineOf(script);
    const plain = buildSchedule(script, storyboard, tl, 30, pacing);
    const held = buildSchedule({ ...script, chapters: script.chapters.map((c, i) => (i === 1 ? { ...c, hold: 2.5 } : c)) }, storyboard, tl, 30, pacing);
    assert.equal(held.durationInFrames, plain.durationInFrames + 75);
    held.chapters.forEach((c, i) => {
      const was = plain.chapters[i];
      assert.equal(c.from, was.from + (i > 1 ? 75 : 0));
      assert.deepEqual(c.audio, was.audio);
      c.scenes.forEach((sc, k) => {
        const longer = i === 1 && k === c.scenes.length - 1;
        assert.equal(sc.duration, was.scenes[k].duration + (longer ? 75 : 0));
        assert.equal(sc.hold, longer ? 75 : undefined);
        assert.deepEqual(sc.words, was.scenes[k].words);
      });
    });
  });

  test("findCue finds a phrase, counts matches, ignores accents' case and punctuation, and names the scene when absent", () => {
    const words = ["Tô", "phở,", "tô", "bún"].map((w, i) => ({ w, norm: norm(w), start: i * 10, end: i * 10 + 8, highlight: false }));
    const slot = { spec: { id: "s1" }, from: 0, duration: 50, words };
    assert.equal(findCue(slot, "tô"), 0);
    assert.equal(findCue(slot, "tô#2"), 20);
    assert.equal(findCue(slot, "Phở TÔ"), 10);
    assert.throws(() => findCue(slot, "cơm"), /Scene "s1": cue "cơm"/);
    assert.equal(norm("Phở,"), "phở");
  });

  test("a beat without a voice is an error that names the command", () => {
    const script = read(join(fixtures, "script.json"));
    const storyboard = read(join(fixtures, "storyboard.json"));
    const tl = timelineOf(script);
    delete tl.clips[script.chapters[0].id];
    assert.throws(() => buildSchedule(script, storyboard, tl, 30, pacing), /vedee voice/);
  });
});

// A scene that draws nothing until a late cue used to open on an empty middle: a lineup without a title, its two
// pictures cued well into its sentence.
describe("a scene waits for its first picture", () => {
  const slot = { spec: { id: "s" }, duration: 150, words: ["chuyên", "gia", "nói", "từ", "xương"].map((w, i) => ({ w, norm: norm(w), start: 6 + i * 18 })) };
  test("until the arrival is halfway as the first cue lands", () => {
    assert.equal(waitFrames(slot, [{ at: "từ xương", fallback: 8 }, { fallback: 90 }], [], 9), 56);
  });
  test("not at all when something is drawn from the first frame, or early", () => {
    assert.equal(waitFrames(slot, null, [], 9), 0);
    assert.equal(waitFrames(slot, [{ fallback: 4 }], [], 9), 0);
  });
  test("an effect that starts earlier ends the wait", () => {
    assert.equal(waitFrames(slot, [{ at: "xương", fallback: 8 }], [30], 9), 26);
  });
  test("never past the point where the picture could settle before the cut", () => {
    assert.equal(waitFrames({ ...slot, duration: 80 }, [{ at: "xương", fallback: 8 }], [], 0), 40);
  });
});

// A chapter's first scene has no scene of its chapter before it to wait on, so its first picture comes forward instead
// (a chapter opened on two seconds of empty paper, 28/12/2026).
describe("a chapter opens on its first picture", () => {
  const said = "người ta hay kể rằng tô phở này có xương và quế rồi thêm chanh".split(" ");
  const scheduleOf = (...props) => {
    const beats = props.map((_, i) => ({ id: `b${i}`, text: said.join(" "), highlights: [] }));
    const len = said.length * 0.4;
    const words = (i) => said.map((w, k) => ({ w, start: i * len + k * 0.4, end: i * len + k * 0.4 + 0.3 }));
    const tl = { clips: { c: { file: "c.wav", duration: len * props.length } }, beats: Object.fromEntries(beats.map((b, i) => [b.id, { chapter: "c", start: i * len, end: (i + 1) * len - 0.1, words: words(i) }])) };
    const scenes = props.map(([type, p], i) => ({ id: `s${i}`, type, beats: [`b${i}`], props: p }));
    return buildSchedule({ chapters: [{ id: "c", beats }] }, { scenes }, tl, 30, pacing).chapters[0].scenes;
  };
  const late = ["lineup", { title: "Tô phở", items: [{ at: "xương" }, { at: "quế" }] }];
  test("the late first item comes forward, the next stays on its word", () => {
    const [slot] = scheduleOf(late);
    assert.equal(findCue(slot, "xương"), OPEN_BY);
    assert.equal(findCue(slot, "quế"), slot.words[said.indexOf("quế")].start);
  });
  test("so do a tableau's first step and a stamp's first card, whichever of its word and chips is first", () => {
    assert.equal(findCue(scheduleOf(["tableau", { steps: [{ at: "tô phở" }, { at: "quế" }] }])[0], "tô phở"), OPEN_BY);
    const [slot] = scheduleOf(["stamp", { word: "Phở", at: "chanh", chips: [{ at: "xương" }] }]);
    assert.equal(findCue(slot, "xương"), OPEN_BY);
    assert.ok(findCue(slot, "chanh") > OPEN_BY);
  });
  test("a later scene of the chapter, a scene with its picture up already, and an uncued first item are left alone", () => {
    const [, second] = scheduleOf(late, late);
    assert.equal(second.opener, undefined);
    assert.ok(findCue(second, "xương") > OPEN_BY);
    assert.equal(scheduleOf(["spot", { art: "a", word: "Phở", at: "xương" }])[0].opener, undefined);
    assert.equal(scheduleOf(["lineup", { items: [{}, { at: "quế" }] }])[0].opener, undefined);
  });
  test("a cue that is not in the captions is still the error that names it", () => {
    const [slot] = scheduleOf(["lineup", { items: [{ at: "cơm" }, { at: "quế" }] }]);
    assert.throws(() => findCue(slot, "cơm"), /cue "cơm" is not in its captions/);
  });
});
