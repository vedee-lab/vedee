/* global console, process */
// `npm run test:render`: the GSAP-animated titles must render the same frame identically every time, whether a
// frame is rendered on its own or inside a parallel render, and must actually move. Remotion does not officially
// support GSAP plugins (SplitText), so run this after every upgrade of remotion, @remotion/gsap or gsap.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderFrames, renderStill, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FRAMES = [5, 9, 14, 20, 45];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-render-test-"));
const md5 = (file) => crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex");
const problems = [];

const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "core/tests/title-styles.tsx"),
  rootDir: ROOT,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@vedee/core": path.join(ROOT, "core/renderer/kit.ts") } } }),
});
const composition = await selectComposition({ serveUrl, id: "TitleStyles" });

const still = async (frame, name) => {
  const output = path.join(tmp, `${name}-${frame}.png`);
  await renderStill({ serveUrl, composition, frame, output, scale: 0.5 });
  return md5(output);
};
const first = {};
for (const f of FRAMES) {
  first[f] = await still(f, "a");
  if ((await still(f, "b")) !== first[f]) problems.push(`frame ${f} differs between two renders of it`);
}
// The frames, rendered together by 4 browser tabs that each take frames out of order.
const seqDir = path.join(tmp, "seq");
await renderFrames({ serveUrl, composition, outputDir: seqDir, imageFormat: "png", frameRange: [0, Math.max(...FRAMES)], concurrency: 4, scale: 0.5, onStart: () => {}, onFrameUpdate: () => {} });
const seq = Object.fromEntries(fs.readdirSync(seqDir).map((f) => [Number(f.match(/(\d+)\.png$/)?.[1]), path.join(seqDir, f)]));
for (const f of FRAMES) if (!seq[f] || md5(seq[f]) !== first[f]) problems.push(`frame ${f} differs between a single render and a parallel render`);
// The titles must move: the frame before they start, mid-way and at the end must all differ.
if (new Set([first[5], first[14], first[45]]).size !== 3) problems.push("the titles do not move: GSAP or SplitText may have stopped working");

fs.rmSync(tmp, { recursive: true, force: true });
if (problems.length) {
  console.error(`render test failed:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
console.log(`render test passed: ${FRAMES.length} frames identical on repeat and in a parallel render, and the titles move`);
