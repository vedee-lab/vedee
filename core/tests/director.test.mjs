// Gói Đạo diễn (roadmap, làn P): what the director is told and what goes back to the makers. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { checkLayout } from "../pipeline/layout.mjs";
import { labelGroup, unevenSiblings } from "../renderer/siblings.mjs";
import { CHECK_SINCE, checkMusic, classifyReview, MELODY_NOTES, metricsNote } from "../pipeline/phases.mjs";

const note = (id, severity, fix, text = `${id} note`) => ({ id, ok: severity === "none", severity, fix, note: text });

describe("classifyReview: minor staging notes ride along with a redo", () => {
  test("a returned storyboard blocker takes the minor storyboard notes with it, marked minor", () => {
    const r = classifyReview([note("s1", "blocker", "storyboard"), note("s2", "minor", "storyboard", "nhãn hơi dài"), note("s3", "minor", "art")]);
    assert.deepEqual(r.returned.map((x) => x.id), ["s1", "s2"]);
    assert.match(r.returned[1].note, /^\(minor, fix it if the scene changes anyway\) nhãn hơi dài$/);
    assert.deepEqual(r.open.map((x) => x.id), ["s1"], "a minor note never keeps the video open");
  });
  test("minor notes alone start no round, and an art-only round does not redo the storyboard for them", () => {
    assert.deepEqual(classifyReview([note("s1", "minor", "storyboard")]).returned, []);
    assert.deepEqual(classifyReview([note("s1", "blocker", "art"), note("s2", "minor", "storyboard")]).returned.map((x) => x.id), ["s1"]);
  });
});

describe("metricsNote: the director sees what vedee metrics measured", () => {
  const dirWith = (metrics) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-metrics-"));
    if (metrics) {
      fs.mkdirSync(path.join(dir, "work"));
      fs.writeFileSync(path.join(dir, "work", "metrics.json"), JSON.stringify(metrics));
    }
    return dir;
  };
  test("the longest quiet stretch, its scene, the events a minute and the scene types are told", () => {
    const m = { seconds: 61.2, scenes: 14, events: 40, eventsPerMinute: 39.2, longestQuiet: { seconds: 6.1, after: "c05-s1" }, motions: 2, sceneTypes: { spot: { count: 4, share: 29 }, stamp: { count: 3, share: 21 } } };
    const text = metricsNote(dirWith(m));
    assert.match(text, /longest stretch with nothing new on screen is 6\.1 s, after an event in c05-s1/);
    assert.match(text, /39\.2 a minute/);
    assert.match(text, /spot 4 \(29%\), stamp 3 \(21%\)/);
    assert.match(text, /over 3\.5 s/);
  });
  test("nothing measured, nothing said", () => {
    assert.equal(metricsNote(dirWith(null)), "");
  });
  test("measurements older than the voice or the video are left out", () => {
    const m = { seconds: 61.2, scenes: 14, events: 40, eventsPerMinute: 39.2, longestQuiet: { seconds: 6.1, after: "c05-s1" }, sceneTypes: {} };
    for (const later of ["timeline.json", path.join("out", "p.mp4")]) {
      const dir = dirWith(m);
      const old = new Date(Date.now() - 60_000);
      fs.utimesSync(path.join(dir, "work", "metrics.json"), old, old);
      fs.mkdirSync(path.join(dir, "out"), { recursive: true });
      fs.writeFileSync(path.join(dir, later.replace("p.mp4", `${path.basename(dir)}.mp4`)), "x");
      assert.equal(metricsNote(dir), "", later);
    }
  });
  test("a broken or partial file says nothing it does not know", () => {
    const broken = dirWith(null);
    fs.mkdirSync(path.join(broken, "work"));
    fs.writeFileSync(path.join(broken, "work", "metrics.json"), "{ not json");
    assert.equal(metricsNote(broken), "");
    const partial = metricsNote(dirWith({ seconds: 50, scenes: 12 }));
    assert.match(partial, /50 s, 12 scenes/);
    assert.doesNotMatch(partial, /undefined|longest stretch/);
  });
});

describe("the music brief asks only for what the synthesiser plays", () => {
  test("a melody needs MELODY_NOTES notes", () => {
    const bar = (n) => Array.from({ length: 8 }, (_, i) => (i < n ? i % 5 : -1));
    const music = (perBar) => ({ tempo: 90, rootMidi: 50, chords: [0, 3, 4, 0].map((degree) => ({ degree })), melody: Array.from({ length: 8 }, (_, i) => bar(perBar[i])) });
    assert.equal(MELODY_NOTES, 14);
    assert.match(checkMusic(music([2, 2, 2, 2, 2, 2, 1, 0])).join(), /only 13 notes; it needs at least 14/);
    assert.deepEqual(checkMusic(music([2, 2, 2, 2, 2, 2, 2, 0])), []);
  });
});

describe("sibling labels in one size (renderer guarantee; was check label-size-even)", () => {
  // ADR 0013 item 3 (owner, 30/11/2026): scenes size sibling chips together (siblingSize, core/renderer/chrome.tsx), and
  // npm run test:render reads the drawn font sizes of every test composition through the rule tested here.
  const label = (path, text, size) => ({ path, text, size });
  test("sibling labels in different sizes are found, naming the smaller and the larger", () => {
    const u = unevenSiblings([label("items.0.label", "Nhà gỗ", 60), label("items.1.label", "Mái ngói đỏ ven sông", 48)]);
    assert.equal(u.length, 1);
    assert.equal(u[0].group, "items.label");
    assert.equal(u[0].small.text, "Mái ngói đỏ ven sông");
    assert.equal(u[0].big.text, "Nhà gỗ");
  });
  test("one size, a lone label and a label with no path pass", () => {
    assert.deepEqual(unevenSiblings([label("items.0.label", "Nhà gỗ", 48), label("items.1.label", "Mái ngói đỏ ven sông", 48)]), []);
    assert.deepEqual(unevenSiblings([label("items.0.label", "Nhà gỗ", 60)]), []);
    assert.deepEqual(unevenSiblings([label(null, "VS", 83), label(undefined, "năm ngoái", 26)]), [], "fixed decorations keep sizes of their own");
    assert.deepEqual(unevenSiblings([label("a.0.label", "x", 48), label("a.1.label", "y", 48.3)]), [], "half a pixel is rounding");
  });
  test("only siblings are compared: tags with tags, notes with notes, and never a fixed chip such as \"VS\"", () => {
    const tag = (side, t, h) => label(`${side}.tag`, t, h);
    const note = (side, t, h) => label(`${side}.note`, t, h);
    assert.deepEqual(unevenSiblings([tag("left", "tấm", 55), tag("right", "gỗ", 55), note("left", "rẻ", 42), note("right", "đắt", 42), label(null, "VS", 83)]), []);
    assert.deepEqual(unevenSiblings([tag("left", "tấm", 40), tag("right", "gỗ", 40), note("left", "rẻ", 60), note("right", "đắt", 60)]), [], "tags and notes may differ by design");
    const u = unevenSiblings([tag("left", "tấm", 55), tag("right", "một cái tên rất dài", 40), label(null, "VS", 83)]);
    assert.equal(u.length, 1);
    assert.equal(u[0].small.text, "một cái tên rất dài");
    // A journey's two end labels (from.label, to.label) are siblings too.
    const end = (side, t, h) => label(`${side}.label`, t, h);
    assert.equal(labelGroup("from.label"), labelGroup("to.label"));
    assert.deepEqual(unevenSiblings([end("from", "Hà Nội", 46), end("to", "Huế", 46)]), []);
    assert.equal(unevenSiblings([end("from", "Hà Nội", 46), end("to", "Thành phố Hồ Chí Minh", 30)]).length, 1);
    assert.equal(unevenSiblings([note("left", "a", 60), note("right", "b", 40)]).length, 1);
  });
  test("the layout check leaves sibling sizes to the renderer: it no longer reports them", () => {
    const box = (path, t, h, i) => ({ kind: "text", role: "label", path, text: t, x: 100, y: 300 + i * 200, w: 300, h, ink: { x: 100, y: 300 + i * 200, w: 300, h }, lines: 1, opacity: 1, order: i });
    const scene = { id: "s1", duration: 100, late: [], checkpoints: [{ frame: 60, boxes: [box("items.0.label", "Nhà gỗ", 60, 0), box("items.1.label", "Mái ngói", 30, 1)] }] };
    assert.deepEqual(checkLayout([scene]).filter((p) => /size/.test(p)), []);
    assert.equal(CHECK_SINCE["label-size-even"], undefined);
  });
});

