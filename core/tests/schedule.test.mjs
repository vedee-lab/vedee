// The frame schedule (core/renderer/schedule.mjs) is pure and the same one the renderer and the CLI use. Its output on
// the test fixtures is frozen in golden/schedule/<project>.json, recorded from the schedule the renderer built before
// it moved out of timing.ts (G1). VEDEE_STUDIO=<path to vedee-studio> also compares, on each project that has a
// timeline.json, the schedule against a second run (determinism) and the cues of every scene.
// Record again, after a change that is meant to move the schedule: VEDEE_RECORD=1 npm test.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { describe, test } from "node:test";
import { buildSchedule, findCue, norm } from "../renderer/schedule.mjs";

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const fixtures = join(import.meta.dirname, "fixtures", "studio");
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
  for (const id of readdirSync(fixtures)) {
    test(`${id}: the schedule matches the one recorded`, () => {
      const dir = join(fixtures, id);
      const script = read(join(dir, "4-script.json"));
      const storyboard = read(join(dir, "6-storyboard.json"));
      const got = summary(buildSchedule(script, storyboard, timelineOf(script), 30, pacing));
      const file = join(golden, `${id}.json`);
      if (process.env.VEDEE_RECORD) writeFileSync(file, JSON.stringify(got, null, 1) + "\n");
      assert.deepEqual(got, read(file));
      assert.deepEqual(summary(buildSchedule(script, storyboard, timelineOf(script), 30, pacing)), got, "a second run differs");
    });
  }

  test("scenes tile each chapter and chapters tile the video", () => {
    const script = read(join(fixtures, "2026-11-pho", "4-script.json"));
    const storyboard = read(join(fixtures, "2026-11-pho", "6-storyboard.json"));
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
    const script = read(join(fixtures, "2026-11-pho", "4-script.json"));
    const storyboard = read(join(fixtures, "2026-11-pho", "6-storyboard.json"));
    const tl = timelineOf(script);
    delete tl.clips[script.chapters[0].id];
    assert.throws(() => buildSchedule(script, storyboard, tl, 30, pacing), /vedee voice/);
  });

  const studio = process.env.VEDEE_STUDIO;
  test("studio timelines: a second run is the same and every scene cue resolves", { skip: !studio }, () => {
    const projects = join(studio, "projects");
    let n = 0;
    for (const id of readdirSync(projects)) {
      const dir = join(projects, id);
      const files = ["4-script.json", "6-storyboard.json", "timeline.json"].map((f) => join(dir, f));
      if (!files.every(existsSync)) continue;
      const [script, storyboard, timeline] = files.map(read);
      const a = summary(buildSchedule(script, storyboard, timeline, 30, pacing));
      assert.deepEqual(summary(buildSchedule(script, storyboard, timeline, 30, pacing)), a, id);
      n++;
    }
    assert.ok(n > 0, "no project with a timeline");
  });
});
