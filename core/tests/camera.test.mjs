/* global process */
// core/renderer/camera.ts, boundView (law L-008; nước mắm hook-s1, 29/11/2026): whatever the camera is asked for, every box a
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
  `export { coreScenes } from ${JSON.stringify(path.join(ROOT, "core/renderer/scenes/core.tsx"))};\nexport { boundView, SAFE } from ${JSON.stringify(path.join(ROOT, "core/renderer/camera.ts"))};\n`,
);
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json" }, logLevel: "silent" });
const { coreScenes, boundView, SAFE } = await import(pathToFileURL(out).href);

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
