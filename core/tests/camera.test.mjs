/* global process */
// core/renderer/camera.ts, boundView (law L-008, 29/11/2026): whatever the camera is asked for, every box a
// scene names stays inside the safe area. The scenes' real `boxes` are used, bundled from the renderer, so a scene that stops
// naming its title or pictures turns this red. Reviewer's round on #151: when the scale was cut exactly to `fit`, rounding put
// min above max by 1e-14 and the view did not move at all.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { build } = require("esbuild");

const dir = path.join(ROOT, "node_modules", ".cache", "vedee-camera");
fs.mkdirSync(dir, { recursive: true });
const entry = path.join(dir, `entry-${process.pid}.ts`);
const out = path.join(dir, `camera-${process.pid}.mjs`);
fs.writeFileSync(
  entry,
  `export { coreScenes } from ${JSON.stringify(path.join(ROOT, "core/renderer/scenes/core.tsx"))};\nexport { boundView, SAFE } from ${JSON.stringify(path.join(ROOT, "core/renderer/camera.ts"))};\nexport { foldFocus } from ${JSON.stringify(path.join(ROOT, "core/renderer/Video.tsx"))};\n`,
);
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json", ".png": "dataurl", ".ttf": "dataurl", ".svg": "text", ".wav": "dataurl" }, logLevel: "silent" });
const { coreScenes, boundView, foldFocus, SAFE } = await import(pathToFileURL(out).href);

const side = (art) => ({ art, tag: "Xưa", note: "ghi chú" });
const SCENES = {
  "versus": { title: "Nước mắm", subtitle: "truyền thống", tagline: "Một năm trong thùng", left: side("field"), right: side("field") },
  "spot": { art: "field", word: "gạo Gò Cát" },
  "callouts": { art: "field", callouts: [{ text: "một" }] },
  "balance": { title: "Nước mắm nguyên chất hay pha", left: side("field"), right: side("field") },
  "lineup 2": { title: "Ba món", items: [{}, {}] },
  "lineup 3": { title: "Ba món", items: [{}, {}, {}] },
  "lineup 4": { items: [{}, {}, {}, {}] },
};
const KEY = (name) => name.split(" ")[0];
const EPS = 0.5;
const put = (p, o, s, t) => o + s * (p - o) + t;

test("after boundView every box of every scene is inside the safe area, over the whole focus sweep", () => {
  let checked = 0;
  for (const [name, props] of Object.entries(SCENES)) {
    const boxes = coreScenes[KEY(name)].boxes(props);
    assert.ok(boxes.length >= 1, `${name}: names no box`);
    for (let ox = 0; ox <= 1080; ox += 25) {
      for (const oy of [470, 780, 806, 840, 860, 1000]) {
        for (let s = 1; s <= 2.0001; s += 0.05) {
          const v = boundView({ s, ox, oy, tx: 0, ty: 0 }, boxes);
          for (const b of boxes) {
            const l = put(b.left, v.ox, v.s, v.tx), r = put(b.right, v.ox, v.s, v.tx);
            const t = put(b.top, v.oy, v.s, v.ty), bt = put(b.bottom, v.oy, v.s, v.ty);
            const here = `${name}: ox ${ox}, oy ${oy}, s ${s.toFixed(2)} gives ${[l, t, r, bt].map(Math.round)}`;
            // A scene whose boxes overflow the safe area at rest is not shrunk (see boundView); only what could fit must.
            assert.ok(l >= SAFE.left - EPS && r <= SAFE.right + EPS, `${here}: leaves the sides`);
            assert.ok(t >= SAFE.top - EPS && bt <= SAFE.bottom + EPS, `${here}: leaves the top or the captions`);
            checked++;
          }
        }
      }
    }
  }
  assert.ok(checked > 1000);
});

test("the exact-fit case moves the view instead of leaving it (the reviewer's reproduction)", () => {
  const boxes = coreScenes.versus.boxes(SCENES.versus);
  for (const ox of [100, 250, 400, 600, 800, 900]) {
    const v = boundView({ s: 1.4, ox, oy: 860, tx: 0, ty: 0 }, boxes);
    for (const b of boxes) {
      assert.ok(put(b.left, v.ox, v.s, v.tx) >= SAFE.left - EPS, `ox ${ox}: left edge out`);
      assert.ok(put(b.right, v.ox, v.s, v.tx) <= SAFE.right + EPS, `ox ${ox}: right edge out`);
    }
  }
});

test("a view that already keeps the boxes inside comes back unchanged, and no boxes means no bound", () => {
  const want = { s: 1, ox: 540, oy: 780, tx: 0, ty: 0 };
  assert.deepEqual(boundView(want, undefined), want);
  assert.deepEqual(boundView(want, []), want);
});

// #152: where a focus's shift is folded into its point (Video.tsx, foldFocus), a point of the scene is drawn where the
// unfolded view draws it, on both sides of s = 1 and at it: the picture never jumps as the scale passes 1.
test("a focus draws every point where its view does, around s = 1 and with a shift", () => {
  const draw = (v, p) => [put(p[0], v.ox, v.s, v.tx), put(p[1], v.oy, v.s, v.ty)];
  const points = [[60, 200], [540, 806], [1020, 1180], [300, 900]];
  for (const t of [-74, -3, 0.4, 12, 74]) {
    let before = null;
    for (const s of [1 - 1e-2, 1 - 1e-3, 1 - 1e-4, 1 - 1e-5, 1, 1 + 1e-5, 1 + 1e-4, 1 + 1e-3, 1 + 1e-2]) {
      const view = { s, ox: 700, oy: 860, tx: t, ty: -t / 2 };
      const folded = foldFocus(view);
      assert.ok(Number.isFinite(folded.ox) && Number.isFinite(folded.oy), `s ${s}: the point stays finite`);
      const at = points.map((p) => draw(folded, p));
      points.forEach((p, i) => {
        const want = draw(view, p);
        assert.ok(Math.hypot(at[i][0] - want[0], at[i][1] - want[1]) < 1e-3, `t ${t}, s ${s}: point ${p} drawn at ${at[i]}, not ${want}`);
      });
      // From one scale to the next (at most 1e-2 apart) no point moves more than a step of the scale itself can.
      if (before) at.forEach((q, i) => assert.ok(Math.hypot(q[0] - before[i][0], q[1] - before[i][1]) < 25, `t ${t}, s ${s}: a jump`));
      before = at;
    }
  }
});

test("at rest every box of every test scene lies inside the safe area, so a focus starts with no shift", () => {
  for (const [name, props] of Object.entries(SCENES)) {
    for (const b of coreScenes[KEY(name)].boxes(props)) {
      assert.ok(b.left >= SAFE.left && b.right <= SAFE.right && b.top >= SAFE.top && b.bottom <= SAFE.bottom, `${name}: box ${[b.left, b.top, b.right, b.bottom].map(Math.round)} is outside ${JSON.stringify(SAFE)}`);
    }
    const v = boundView({ s: 1, ox: 540, oy: 806, tx: 0, ty: 0 }, coreScenes[KEY(name)].boxes(props));
    assert.deepEqual([v.tx, v.ty], [0, 0], `${name}: the bounds shift the view at rest`);
  }
});
