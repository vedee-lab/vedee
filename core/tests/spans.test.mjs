/* global process */
// ADR 0006: every animation in a scene reports its span through core/renderer/timing.ts, so the layout check (Q1)
// knows where to measure. Collecting spans must never change what is drawn.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { build } = require("esbuild");
const { interpolate, Easing } = require("remotion");

// GSAP's custom eases need a browser; these cases use the default "smooth" feel, which is a plain Remotion curve.
const smoothFeelOnly = {
  name: "smooth-feel-only",
  setup(b) {
    b.onResolve({ filter: /\/gsap\/feel$/ }, () => ({ path: "feel", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: 'import { Easing } from "remotion"; export const feelOf = () => ({ ease: Easing.bezier(0.34, 1.56, 0.64, 1), frames: 12 });',
      resolveDir: ROOT,
    }));
  },
};

// timing.ts is TypeScript with extensionless imports, as the renderer's bundler reads it; bundle it for node, inside
// node_modules so that react and remotion resolve.
const out = path.join(ROOT, "node_modules", ".cache", "vedee-spans", `timing-${process.pid}.mjs`);
await build({ entryPoints: [path.join(ROOT, "core/renderer/timing.ts")], bundle: true, platform: "node", format: "esm", outfile: out, external: ["react", "remotion"], logLevel: "silent", plugins: [smoothFeelOnly] });
const t = await import(pathToFileURL(out).href);

test("pop, ease, drawIn and tween report their spans while collecting, and only then", () => {
  t.pop(0, 10);
  assert.deepEqual(t.takeSpans(), [], "nothing is kept when not collecting");
  t.collectSpans();
  t.pop(5, 10);
  t.pop(30, 10);
  t.ease(0, 6, 14);
  t.drawIn(0, 0);
  t.tween(0, [20, 30, 62], [0, 1, 0], { motion: true });
  t.span(0, 84, true);
  assert.deepEqual(t.takeSpans(), [
    { start: 0, end: 24, motion: false },
    { start: 0, end: 84, motion: true },
    { start: 6, end: 20, motion: false },
    { start: 10, end: 22, motion: false },
    { start: 20, end: 62, motion: true },
  ]);
  t.ease(0, 1);
  assert.deepEqual(t.takeSpans(), [], "takeSpans stops collecting");
});

test("collecting spans does not change a single value", () => {
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
  for (const frame of [-3, 0, 7, 12, 19, 40]) {
    const plain = interpolate(frame, [4, 18], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
    assert.equal(t.ease(frame, 4), plain);
    t.collectSpans();
    assert.equal(t.ease(frame, 4), plain);
    assert.equal(t.tween(frame, [4, 18], [0, 1], { ...clamp, motion: true, easing: Easing.bezier(0.16, 1, 0.3, 1) }), plain);
    t.takeSpans();
  }
});
