/* global console, process */
// `npm run test:render`: what GSAP animates (titles, journeys) must render the same frame identically every time,
// whether a frame is rendered on its own or inside a parallel render, and must actually move. Remotion does not
// officially support GSAP plugins (SplitText, MotionPath, MorphSVG...), so run this after every upgrade of remotion,
// @remotion/gsap or gsap.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderFrames, renderStill, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-render-test-"));
const md5 = (file) => crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex");
const problems = [];

const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "core/tests/title-styles.tsx"),
  rootDir: ROOT,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@vedee/core": path.join(ROOT, "core/renderer/kit.ts") } } }),
});
// Each composition: the frames compared, and three of them that must all differ because things move.
const CASES = [
  { id: "TitleStyles", frames: [5, 9, 14, 20, 45], moving: [5, 14, 45], what: "the titles (GSAP SplitText)" },
  { id: "Journey", frames: [5, 30, 57, 80, 110], moving: [5, 57, 110], what: "the journey (GSAP MotionPath)" },
  { id: "Feels", frames: [3, 8, 12, 18, 30], moving: [3, 8, 18], what: "the feels (GSAP CustomEase, CustomBounce)" },
  { id: "Units", frames: [4, 14, 24, 45, 80], moving: [4, 24, 80], what: "the unit chart (GSAP utils.distribute)" },
  { id: "Morph", frames: [10, 30, 45, 62, 85], moving: [10, 45, 85], what: "the morph (GSAP MorphSVG)" },
  { id: "Focus", frames: [5, 18, 30, 46, 58], moving: [5, 30, 58], what: "the focus move (GSAP ExpoScaleEase)" },
];

for (const c of CASES) {
  // inputProps is required from Remotion 5.0; these compositions take none.
  const composition = await selectComposition({ serveUrl, id: c.id, inputProps: {} });
  const still = async (frame, name) => {
    const output = path.join(tmp, `${c.id}-${name}-${frame}.png`);
    await renderStill({ serveUrl, composition, frame, output, scale: 0.5 });
    return md5(output);
  };
  const first = {};
  for (const f of c.frames) {
    first[f] = await still(f, "a");
    if ((await still(f, "b")) !== first[f]) problems.push(`${c.id}: frame ${f} differs between two renders of it`);
  }
  // The frames, rendered together by 4 browser tabs that each take frames out of order.
  const seqDir = path.join(tmp, `${c.id}-seq`);
  await renderFrames({ serveUrl, composition, outputDir: seqDir, imageFormat: "png", frameRange: [0, Math.max(...c.frames)], concurrency: 4, scale: 0.5, onStart: () => {}, onFrameUpdate: () => {} });
  const seq = Object.fromEntries(fs.readdirSync(seqDir).map((f) => [Number(f.match(/(\d+)\.png$/)?.[1]), path.join(seqDir, f)]));
  for (const f of c.frames) if (!seq[f] || md5(seq[f]) !== first[f]) problems.push(`${c.id}: frame ${f} differs between a single render and a parallel render`);
  if (new Set(c.moving.map((f) => first[f])).size !== c.moving.length) problems.push(`${c.id}: ${c.what} do not move: GSAP or one of its plugins may have stopped working`);
}

fs.rmSync(tmp, { recursive: true, force: true });
if (problems.length) {
  console.error(`render test failed:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
console.log(`render test passed: ${CASES.map((c) => c.id).join(", ")}: every frame identical on repeat and in a parallel render, and everything moves`);
