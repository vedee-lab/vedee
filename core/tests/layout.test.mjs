// ADR 0006: where the layout check measures a scene (core/pipeline/layout.mjs).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkLayout, checkpoints, EDGE, LAYOUT_REPORT, MAX_CHECKPOINTS } from "../pipeline/layout.mjs";
import { splitBySince } from "../pipeline/phases.mjs";
import { tolerance } from "../pipeline/tolerance.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const appear = (start, end) => ({ start, end, motion: false });
const move = (start, end) => ({ start, end, motion: true });

test("an appearing span is measured where it ends; the settled frame is the last end", () => {
  // A spot scene with no cue: the picture draws on over 24 frames, the word pops in at 4.
  assert.deepEqual(checkpoints({ spans: [appear(0, 10), appear(0, 24), appear(4, 16)], duration: 90, arrive: 10 }), { frames: [10, 16, 24], settled: 24, late: [] });
});

test("a motion span is measured at its start, quarters and end", () => {
  const { frames } = checkpoints({ spans: [appear(0, 12), move(20, 60)], duration: 120, arrive: 10 });
  assert.deepEqual(frames, [12, 20, 30, 40, 50, 60]);
});

test("checkpoints closer than 3 frames merge into the later one, but a motion's ends stay", () => {
  assert.deepEqual(checkpoints({ spans: [appear(0, 20), appear(0, 21), appear(0, 22)], duration: 60, arrive: 0 }).frames, [22]);
  assert.deepEqual(checkpoints({ spans: [move(10, 50), appear(0, 51)], duration: 90, arrive: 0 }).frames, [10, 20, 30, 40, 50, 51]);
});

test("checkpoints stay where the scene is alone: after its arrival, before the cut", () => {
  const r = checkpoints({ spans: [appear(0, 4), appear(70, 100)], duration: 80, arrive: 10 });
  assert.deepEqual(r.frames, [10, 79]);
  assert.deepEqual(r.late, [{ start: 70, end: 100 }], "a label still appearing at the cut never settles");
});

test("the scene's exit under the next scene's arrival is not part of its layout", () => {
  assert.deepEqual(checkpoints({ spans: [appear(0, 24), appear(81, 91)], duration: 81, arrive: 10 }), { frames: [24], settled: 24, late: [] });
});

test("at most 12 checkpoints, keeping the settled frame and each motion's ends", () => {
  const spans = [...Array.from({ length: 20 }, (_, i) => appear(0, 10 + i * 4)), move(30, 70)];
  const { frames, settled } = checkpoints({ spans, duration: 200, arrive: 0 });
  assert.equal(frames.length, MAX_CHECKPOINTS);
  for (const f of [settled, 30, 70]) assert.ok(frames.includes(f), `keeps ${f}`);
});

test("the probe and the CLI agree on the report's prefix", () => {
  assert.ok(fs.readFileSync(path.join(ROOT, "core/renderer/layout.tsx"), "utf8").includes(`export const LAYOUT_REPORT = "${LAYOUT_REPORT}"`));
});

// Check "layout" (law L-005) on measured scenes. Bánh mì c02-s2 (27/11/2026): the title wrapped onto two lines and
// the picture covered the second; cà phê trứng c01-s1: steam over the title.
const text = (t, x, y, w, h, extra = {}) => ({ kind: "text", role: "title", text: t, x: 60, y, w: 960, h, ink: { x, y, w, h }, lines: 1, opacity: 1, ...extra });
const art = (name, x, y, w, h, extra = {}) => ({ kind: "art", role: name, x, y, w, h, opacity: 1, ...extra });
const scene = (checkpoints, extra = {}) => ({ id: "s1", duration: 100, late: [], checkpoints, ...extra });
const at = (frame, boxes) => ({ frame, boxes: boxes.map((b, order) => ({ order, ...b })) });

test("a title clear of the picture, on one line, inside the frame passes", () => {
  assert.deepEqual(checkLayout([scene([at(40, [text("Bánh mì", 300, 330, 480, 140), art("loaf", 300, 560, 480, 460)])])]), []);
});

test("bánh mì c02-s2: a picture drawn over a title, and a short title on two lines, fail", () => {
  const p = checkLayout([scene([at(71, [text("Chưa vào mâm", 216, 317, 647, 341, { lines: 2 }), art("long-baguette-on-paper", 305, 574, 476, 456)])])]);
  assert.equal(p.length, 2);
  assert.match(p[0], /scene s1, frame 71: title "Chưa vào mâm" is covered by illustration "long-baguette-on-paper" \(476×84 px\).*\[law L-005\] \[check layout\]/);
  assert.match(p[1], /title "Chưa vào mâm" wraps onto 2 lines/);
});

test("a picture under a label (drawn before it) does not cover it; a decoration over a title does", () => {
  assert.deepEqual(checkLayout([scene([at(40, [art("bowl", 300, 500, 480, 400), { ...text("Nóng", 400, 480, 200, 80), role: "label" }])])]), []);
  assert.match(checkLayout([scene([at(40, [text("Hà Nội", 300, 480, 480, 140), { kind: "decor", role: "steam", x: 500, y: 520, w: 160, h: 120, opacity: 1 }])])])[0], /covered by decoration "steam"/);
});

test("a title and its subtitle of one block touching by 18 px pass (new case, laws v2: accents reach the next line)", () => {
  // The same pair that fails at 58 px below: 18 px of a 148 px line is under a quarter of a line (blockTouch).
  assert.deepEqual(checkLayout([scene([at(40, [text("Trứng + cà phê", 118, 230, 638, 148), text("một món uống lạ", 224, 360, 563, 102)])])]), []);
});

test("two texts overlapping, or letters at the frame's edge, fail; a long title may take two lines, never three", () => {
  assert.match(checkLayout([scene([at(40, [text("Trứng + cà phê", 118, 230, 638, 148), text("một món uống lạ", 224, 320, 563, 102)])])])[0], /title "Trứng \+ cà phê" and title "một món uống lạ" overlap/);
  assert.match(checkLayout([scene([at(40, [{ ...text("Phở Nam Định", 638, 974, 426, 109), role: "label" }])])])[0], /reaches the frame's edge/);
  assert.deepEqual(checkLayout([scene([at(40, [text("Câu chuyện bắt đầu ở một quán nhỏ Hà Nội", 80, 300, 920, 280, { lines: 2 })])])]), []);
  assert.match(checkLayout([scene([at(40, [text("Câu chuyện bắt đầu ở một quán nhỏ Hà Nội", 80, 300, 920, 420, { lines: 3 })])])])[0], /wraps onto 3 lines/);
});

test("what cannot be seen is not judged, and a fault seen only once while things arrive does not count", () => {
  assert.deepEqual(checkLayout([scene([at(40, [text("Hà Nội", 300, 480, 480, 140, { opacity: 0.2 }), art("cup", 300, 500, 480, 400)])])]), []);
  const passing = [at(10, [text("Hà Nội", 300, 480, 480, 140), art("cup", 300, 500, 480, 400)]), at(40, [text("Hà Nội", 300, 300, 480, 140), art("cup", 300, 500, 480, 400)])];
  assert.deepEqual(checkLayout([scene(passing)]), [], "covered at one early checkpoint only");
  const lasting = [at(10, passing[0].boxes), at(20, passing[0].boxes), at(40, passing[1].boxes)];
  assert.equal(checkLayout([scene(lasting)]).length, 1, "covered over two checkpoints");
});

test("an element still appearing at the cut fails", () => {
  assert.match(checkLayout([scene([at(40, [])], { late: [{ start: 70, end: 100 }] })])[0], /starts appearing at frame 70 is still appearing at the cut \(frame 99/);
});

test("a project made before the check came in is only warned", () => {
  const p = checkLayout([scene([at(71, [text("Chưa vào mâm", 216, 317, 647, 341, { lines: 2 })])])]);
  assert.deepEqual(splitBySince(p, "2026-11-27").problems, []);
  assert.deepEqual(splitBySince(p, "2026-11-28").problems, p);
});

// Marks (data-box="mark", data-name the style, data-for the path of the text it marks): a circle round a word overlaps
// that word by design, so a mark is held only to the frame's edges and to the texts that are not its own.
const mark = (name, forPath, x, y, w, h, extra = {}) => ({ kind: "mark", role: name, for: forPath, x, y, w, h, opacity: 1, ...extra });

test("a mark on its own text passes, drawn over it or under it", () => {
  const title = text("Bánh mì", 300, 330, 480, 140, { path: "title", order: 1 });
  assert.deepEqual(checkLayout([scene([at(40, [title, mark("circle", "title", 280, 310, 520, 180, { order: 2 })])])]), []);
  assert.deepEqual(checkLayout([scene([at(40, [mark("highlight", "title", 280, 330, 520, 140, { order: 0 }), title])])]), []);
});

test("a mark that crosses another text fails, whichever is drawn first", () => {
  const title = text("Bánh mì", 300, 330, 480, 140, { path: "title", order: 1 });
  const chip = { ...text("Giòn", 300, 520, 300, 90, { path: "chips.0.text", order: 2 }), role: "label" };
  const p = checkLayout([scene([at(40, [title, chip, mark("circle", "title", 280, 310, 520, 300, { order: 3 })])])]);
  assert.equal(p.length, 1);
  assert.match(p[0], /mark "circle" on title crosses label "Giòn" \(\d+×\d+ px\); a mark stays on its own text \[law L-005\] \[check layout\]/);
});

test("a mark that reaches the frame's edge fails", () => {
  const p = checkLayout([scene([at(40, [text("Phở", 40, 300, 300, 140, { path: "title" }), mark("box", "title", 10, 290, 340, 160)])])]);
  assert.match(p.join(), /mark "box" on title reaches the frame's edge \(10, 290, 340×160\)/);
});

test("a mark is never reported as a cover, and a text without a path is not checked against marks", () => {
  assert.deepEqual(checkLayout([scene([at(40, [text("Bánh mì", 300, 330, 480, 140, { order: 1 }), mark("strike", "title", 300, 380, 480, 40, { order: 2 })])])]), []);
});

test("a box of an unknown kind is not measured", () => {
  const box = { kind: "sticker", role: "star", x: 0, y: 0, w: 1080, h: 1920, opacity: 1, order: 5 };
  assert.deepEqual(checkLayout([scene([at(40, [text("Bánh mì", 300, 330, 480, 140, { path: "title", order: 1 }), box])])]), []);
});

// The thresholds are the `tolerance` of law L-005 (core/laws.json, read through core/pipeline/tolerance.mjs): the cases
// below pin what they mean, and the last one shows that changing the tolerance changes the check.
const tol = tolerance("layout");

test("texts of different components may touch by 4 px, not more", () => {
  const two = (gap) => [scene([at(40, [text("Hà Nội", 300, 300, 480, 140), text("Phố cổ", 300, 440 - gap, 480, 140, { role: "figure" })])])];
  assert.equal(checkLayout(two(tol.textTouch)).length, 0);
  assert.equal(checkLayout(two(10)).length, 1);
});

test("a decoration may cover up to 15% of a text, not more", () => {
  const steam = (w) => [scene([at(40, [text("Hà Nội", 300, 480, 480, 140), { kind: "decor", role: "steam", x: 300, y: 480, w, h: 140, opacity: 1 }])])];
  assert.equal(checkLayout(steam(60)).length, 0, "60/480 = 12.5%");
  assert.equal(checkLayout(steam(100)).length, 1, "100/480 = 21%");
});

test("a title and its subtitle may touch vertically by a quarter of a line (accents), two other texts only by 4 px", () => {
  const pair = (gap, role) => [scene([at(40, [text("Bánh mì", 300, 300, 480, 100), text("Ngày xưa", 300, 400 - gap, 480, 100, { role })])])];
  assert.equal(checkLayout(pair(8, "title")).length, 0, "8 px of a 100 px line");
  assert.equal(checkLayout(pair(30, "title")).length, 1, "30 px is too much even in one block");
  assert.equal(checkLayout(pair(8, "figure")).length, 1, "different components: 4 px");
});

const pill = (t, x, y, w, h, extra = {}) => ({ kind: "text", role: "label", text: t, x, y, w, h, ink: { x: x + 20, y: y + 20, w: 100, h: 30 }, lines: 1, opacity: 1, ...extra });

test("two pills overlapping by 40 px fail even when their letters do not touch (a pill is measured by its box)", () => {
  const p = checkLayout([scene([at(40, [pill("Giòn", 300, 300, 300, 90), pill("Nóng", 300, 350, 300, 90)])])]);
  assert.equal(p.length, 1);
  assert.match(p[0], /label "Giòn" and label "Nóng" overlap/);
});

test("two chips of one list overlapping by 25 px fail: a list is not one title block", () => {
  const p = checkLayout([scene([at(40, [pill("Giòn", 300, 300, 300, 90, { path: "chips.0.text" }), pill("Nóng", 300, 365, 300, 90, { path: "chips.1.text" })])])]);
  assert.equal(p.length, 1);
});

test("a pill touching by 8 px or less passes (an outline touching)", () => {
  assert.deepEqual(checkLayout([scene([at(40, [pill("Giòn", 300, 300, 300, 90), pill("Nóng", 300, 382, 300, 90)])])]), []);
});

test("the numbers come from one place: a stricter tolerance makes the same scene fail", () => {
  const steam = [scene([at(40, [text("Hà Nội", 300, 480, 480, 140), { kind: "decor", role: "steam", x: 300, y: 480, w: 60, h: 140, opacity: 1 }])])];
  assert.equal(checkLayout(steam).length, 0);
  assert.equal(checkLayout(steam, { ...tol, coverShare: 0 }).length, 1);
  assert.equal(EDGE, tol.edge);
});
