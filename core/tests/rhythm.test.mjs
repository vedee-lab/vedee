// Gói Nhịp (roadmap, làn P): check "cue-gap", something new on screen at least every CUE_GAP_SEC seconds, estimated
// from the words before any voice exists. Fed stretches that must fail and staging that must pass. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { CHECK_SINCE, CUE_GAP_SEC, checkOf, checkStoryboard, loadCatalog, wordTimes } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEMPLATE = path.join(ROOT, "core/workspace/template");
const catalog = loadCatalog(TEMPLATE, "example");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(TEMPLATE, "channels/example/channel.json"), "utf8")));
// An even pace makes the cases easy to read: 4 words a second, no pauses, no lead.
const even = { speech: { wordsPerSec: 4, pauses: { comma: 0, other: 0, breath: { none: 0, short: 0, long: 0 } } }, pacing: { lead: 0 }, format: { fps: 30 } };

const beatOf = (id, text, breath = "short") => ({ id, role: "body", text, say: "", highlights: [], breath, claimIds: [], visual: "" });
const story = (...beats) => ({ publish: { title: "t" }, chapters: [{ id: "c1", label: "", question: "?", beats }] });
const words = (n, from = 1) => Array.from({ length: n }, (_, i) => `chữ${from + i}`).join(" ");
const gaps = (scenes, script, pace = even) =>
  checkStoryboard({ scenes }, script, catalog, () => [], { pace }).filter((p) => checkOf(p) === "cue-gap");
const stamp = (beats, props, extra = {}) => ({ id: "s1", type: "stamp", beats, props: { word: "Phở", chips: [], ...props }, ...extra });

test("cue-gap holds new projects only, from the day it came in", () => {
  assert.ok(CHECK_SINCE["cue-gap"]);
  assert.equal(CUE_GAP_SEC, 3.5);
});

describe("wordTimes: when each word is said, from the text alone", () => {
  test("the rate, a comma, a stop, a breath between beats and the chapter's lead all count", () => {
    const pace = { speech: { wordsPerSec: 4, pauses: { comma: 0.1, other: 0.2, breath: { short: 0.5 } } }, pacing: { lead: 15 }, format: { fps: 30 } };
    const { times, end } = wordTimes([beatOf("b1", "một hai, ba."), beatOf("b2", "bốn")], pace, true);
    assert.deepEqual(times.map((t) => Math.round(t * 100) / 100), [0.5, 0.75, 1.1, 2.05]);
    assert.equal(Math.round(end * 100) / 100, 2.3);
  });
});

describe("cue-gap", () => {
  test("a long beat under one picture that appears at once fails", () => {
    // 24 words at 4 a second: 6 s with nothing after the scene starts.
    const p = gaps([stamp(["b1"], {})], story(beatOf("b1", words(24))));
    assert.equal(p.length, 1);
    assert.match(p[0], /scene s1: about 6\.0s with nothing new on screen, while the voice says "chữ1 .* chữ24" \[check cue-gap\]/);
  });
  test("cues spread through the narration pass; the stretch named is the longest one", () => {
    const s = story(beatOf("b1", words(24)));
    assert.deepEqual(gaps([stamp(["b1"], { at: "chữ8", chips: [{ text: "a", at: "chữ16" }] })], s), []);
    assert.match(gaps([stamp(["b1"], { at: "chữ4", chips: [{ text: "a", at: "chữ6" }] })], s).join(), /about 4\.8s .* says "chữ6 .* chữ24"/);
  });
  test("a mark, an effect or a focus move counts as something new", () => {
    const s = story(beatOf("b1", words(24)));
    const base = { at: "chữ8" };
    assert.deepEqual(gaps([stamp(["b1"], base, { marks: [{ target: "word", style: "underline", at: "chữ16" }] })], s), []);
    assert.deepEqual(gaps([stamp(["b1"], base, { effects: [{ type: "sparkle", target: "center", at: "chữ16" }] })], s), []);
    assert.deepEqual(gaps([stamp(["b1"], base, { focus: { target: "center", zoom: 1.4, at: "chữ16" } })], s), []);
  });
  test("a cue that is not in the scene's words adds nothing", () => {
    assert.equal(gaps([stamp(["b1"], { at: "không có" })], story(beatOf("b1", words(24)))).length, 1);
  });
  test("a short scene passes; the breath between beats lengthens a stretch", () => {
    assert.deepEqual(gaps([stamp(["b1"], {})], story(beatOf("b1", words(14)))), []);
    const slow = { ...even, speech: { ...even.speech, pauses: { ...even.speech.pauses, breath: { short: 1 } } } };
    assert.equal(gaps([stamp(["b1", "b2"], {})], story(beatOf("b1", words(7)), beatOf("b2", words(7, 8))), slow).length, 1);
  });
  // #173: a last scene held 4.3 s with no change: the tail after the voice (pacing.tail) is part of its stretch.
  test("the video's last scene counts the tail after the voice", () => {
    const tailed = { ...even, pacing: { lead: 0, tail: 45 } };
    // 12 words at 4 a second: 3 s from the last cue to the end of the voice, then a 1.5 s tail.
    const two = (n) => story(beatOf("b1", words(8)), beatOf("b2", words(n, 9)));
    const scenes = [stamp(["b1"], { at: "chữ1", chips: [{ text: "a", at: "chữ5" }] }), { ...stamp(["b2"], { at: "chữ9" }), id: "s2" }];
    const p = gaps(scenes, two(12), tailed);
    assert.equal(p.length, 1);
    assert.match(p[0], /^scene s2: about 4\.5s with nothing new on screen/);
    assert.deepEqual(gaps(scenes, two(4), tailed), [], "1 s and the tail pass");
    assert.deepEqual(gaps(scenes, two(12), even), [], "without a tail, 3 s pass");
    // The tail belongs to the last scene only: the same 3 s in the first scene pass.
    const first = [{ ...stamp(["b1"], { at: "chữ1" }) }, { ...stamp(["b2"], { at: "chữ13" }), id: "s2" }];
    assert.deepEqual(gaps(first, story(beatOf("b1", words(12)), beatOf("b2", words(4, 13))), tailed), []);
  });
  test("without the channel's pace there is no estimate and no check", () => {
    assert.deepEqual(checkStoryboard({ scenes: [stamp(["b1"], {})] }, story(beatOf("b1", words(40))), catalog, () => [], {}).filter((p) => checkOf(p) === "cue-gap"), []);
  });
});

describe("whole storyboards (synthetic, core/tests/fixtures/synthetic)", () => {
  const studio = (id) => {
    const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "core/tests/fixtures/synthetic", id, f), "utf8"));
    return gaps(read("6-storyboard.json").scenes, read("4-script.json"), channel);
  };
  test("two claims said over one lineup for about five seconds fails", () => {
    assert.match(studio("alpha").join("\n"), /scene c04-s2: about 5\.\ds with nothing new/);
  });
  test("two more long stretches under one stamp fail", () => {
    assert.match(studio("beta").join("\n"), /scene c05-s1: about [5-9]\.\ds with nothing new/);
    assert.match(studio("gamma").join("\n"), /scene c06-s1: about [5-9]\.\ds with nothing new/);
  });
  test("a storyboard with cues spread through its scenes passes", () => {
    assert.deepEqual(studio("delta"), []);
  });
});
