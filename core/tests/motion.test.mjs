/* global process */
// The motion library's pure math (core/renderer/fx/motion.ts, stage D 29/11/2026): the numbers L-008 sets hold for every
// input, and what is seeded repeats exactly. The module is bundled from the renderer, so a change to it is what is tested.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { build } = require("esbuild");
const laws = JSON.parse(fs.readFileSync(path.join(ROOT, "core/laws.json"), "utf8"));
const tol = laws.laws.find((l) => l.group === "calm-motion").tolerance;

const dir = path.join(ROOT, "node_modules", ".cache", "vedee-motion");
fs.mkdirSync(dir, { recursive: true });
const entry = path.join(dir, `entry-${process.pid}.ts`);
const out = path.join(dir, `motion-${process.pid}.mjs`);
fs.writeFileSync(entry, `export * from ${JSON.stringify(path.join(ROOT, "core/renderer/fx/motion.ts"))};\nexport { MOTION_PRESETS } from ${JSON.stringify(path.join(ROOT, "core/renderer/fx/index.ts"))};\n`);
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json" }, logLevel: "silent" });
const m = await import(pathToFileURL(out).href);

const samples = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

test("the numbers come from L-008's tolerance", () => {
  assert.equal(m.OVERSHOOT, tol.overshoot);
  assert.equal(m.CAMERA_SHARE, tol.cameraScale);
});

test("follow-through: never past 1 + overshoot, past the end at most once, ends at rest", () => {
  let max = 0;
  let crossings = 0;
  let prev = m.followThrough(0);
  for (const p of samples(20000)) {
    const v = m.followThrough(p);
    max = Math.max(max, v);
    if (prev <= 1 && v > 1) crossings++;
    prev = v;
  }
  assert.ok(max <= 1 + tol.overshoot + 1e-12, `max ${max}`);
  assert.ok(max > 1, "it does go past");
  assert.equal(crossings, 1);
  assert.equal(m.followThrough(1), 1);
  assert.equal(m.followThrough(1.7), 1, "no repeat after the end");
  assert.equal(m.followThrough(-0.3), 0);
  assert.ok(m.followThrough(0.45) < 1 && m.followThrough(0.45) > 0);
});

test("parallax: no layer moves more than cameraScale of the frame, whatever the camera", () => {
  const W = 1080;
  const H = 1920;
  for (let t = 0; t <= 20; t += 0.05) {
    for (const cam of [m.parallaxCamera(t, 10), { x: 9, y: -9, zoom: 9 }]) {
      for (const depth of [0, 0.25, 0.6, 1, 1.9, -1]) {
        const v = m.parallaxView(cam, depth);
        assert.ok(Math.abs(v.tx) <= tol.cameraScale * W + 1e-9, `tx ${v.tx}`);
        assert.ok(Math.abs(v.ty) <= tol.cameraScale * H + 1e-9, `ty ${v.ty}`);
        assert.ok(Math.abs(v.scale - 1) <= tol.cameraScale + 1e-12, `scale ${v.scale}`);
      }
    }
  }
  assert.deepEqual(m.parallaxView({ x: 1, y: 1, zoom: 1 }, 0), { tx: 0, ty: 0, scale: 1 }, "the far backdrop stays");
  assert.ok(Math.abs(m.parallaxView({ x: 1, y: 0, zoom: 0 }, 1).tx) > Math.abs(m.parallaxView({ x: 1, y: 0, zoom: 0 }, 0.3).tx), "near moves more than far");
});

test("seeded functions repeat exactly and differ by seed", () => {
  for (const t of [0, 1.3, 7.77]) {
    assert.deepEqual(m.steamWisp(t, 4242, 1, 3), m.steamWisp(t, 4242, 1, 3));
    assert.equal(m.sparkleSize(t, 99), m.sparkleSize(t, 99));
    assert.deepEqual(m.impactPuff(0.3, 17), m.impactPuff(0.3, 17));
  }
  assert.notDeepEqual(m.impactPuff(0.3, 17), m.impactPuff(0.3, 18));
  assert.equal(m.rnd(5), m.rnd(5));
  for (const s of samples(50)) assert.ok(m.rnd(s * 1000) >= 0 && m.rnd(s * 1000) < 1);
});

test("depth tint: the colour itself at 0, the paper at 1, smaller when far", () => {
  const paper = "#EFE5CC";
  assert.equal(m.depthTint("#D6412A", paper, 0), "rgb(214,65,42)");
  assert.equal(m.depthTint("#D6412A", paper, 1), "rgb(239,229,204)");
  assert.equal(m.depthTint("#D6412A", paper, 5), "rgb(239,229,204)", "cut to 1");
  assert.equal(m.depthScale(0), 1);
  assert.ok(m.depthScale(1) < m.depthScale(0.5));
});

test("anticipation draws back by 2% once; squash and stretch stay within their numbers", () => {
  let min = 0;
  let dips = 0;
  let prev = 0;
  for (const p of samples(4000)) {
    const v = m.anticipate(p);
    min = Math.min(min, v);
    if (prev >= 0 && v < 0) dips++;
    prev = v;
  }
  assert.ok(min >= -m.ANTICIPATION - 1e-12 && min < 0);
  assert.equal(dips, 1);
  assert.equal(m.anticipate(1), 1);
  for (let d = -0.2; d < 2; d += 0.01) {
    const s = m.dropAndLand(d, 0.75);
    assert.ok(s.sy <= 1 + m.STRETCH + 1e-12 && s.sy >= 1 - m.SQUASH - 1e-12, `sy ${s.sy}`);
    assert.ok(s.y >= 0 && s.y <= 1);
  }
  assert.deepEqual(m.dropAndLand(5, 0.75), { y: 1, sx: 1, sy: 1 }, "settled back to its own shape");
});

test("the puff lives PUFF_SECONDS and then there is none; trail beads sit on the leader's past", () => {
  assert.equal(m.impactPuff(-0.1, 3).length, 0);
  assert.equal(m.impactPuff(m.PUFF_SECONDS + 0.01, 3).length, 0);
  assert.equal(m.impactPuff(0.4, 3).length, m.PUFF_DISCS);
  const lead = (t) => ({ x: 100 * t, y: 50 * Math.sin(t) });
  const beads = m.trailBeads(lead, 5, 4, 0.2);
  assert.deepEqual([beads[0].x, beads[0].y], [500, 50 * Math.sin(5)]);
  assert.deepEqual([beads[2].x, beads[2].y], [100 * 4.6, 50 * Math.sin(4.6)]);
  assert.ok(beads[0].head > beads[3].head);
});

test("water reflection: mirrored about the waterline, fainter down the bands", () => {
  assert.equal(m.mirrorTransform(1100), "translate(0 2200) scale(1 -1)");
  assert.ok(m.reflectionAlpha(0, 9) > m.reflectionAlpha(8, 9));
  assert.equal(m.rippleShift(3, 2), m.rippleShift(3, 2));
});

test("the registry lists every preset with what it reads, and each read is a real tolerance field", () => {
  assert.equal(Object.keys(m.MOTION_PRESETS).length, 9);
  for (const [name, p] of Object.entries(m.MOTION_PRESETS)) {
    assert.ok(p.does.length > 10, name);
    for (const r of p.reads) assert.ok(r in tol, `${name} reads ${r}`);
    for (const e of p.exports) assert.ok(e in m || /^[A-Z]/.test(e) || e === "useDepthTint", `${name}: ${e}`);
  }
});
