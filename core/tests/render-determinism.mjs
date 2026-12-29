/* global Buffer, console, process, setTimeout, URL, window */
// `npm run test:render`: what GSAP animates (titles, journeys) must render the same frame identically every time,
// whether a frame is rendered on its own or inside a parallel render, and must actually move. Remotion does not
// officially support GSAP plugins (SplitText, MotionPath, MorphSVG...), so run this after every upgrade of remotion,
// @remotion/gsap or gsap.
//
// Nothing may be drawn on a compositor layer of its own, either. Chrome promotes an element to its own layer for a 3D
// transform (GSAP writes one mid-tween unless force3D is off) or for an SVG opacity inside another one, and a frame
// drawn from several layers does not always come out the same: a channel video's last chapter differed from
// one render to the next only when the machine was busy (27/11/2026), which a test cannot count on. The layers are
// counted instead, through Chrome's DevTools protocol, which finds the cause on every run.
import crypto from "node:crypto";
import { unevenSiblings } from "../renderer/siblings.mjs";
import zlib from "node:zlib";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bundle } from "@remotion/bundler";
import http from "node:http";
import { openBrowser, renderFrames, renderStill, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-render-test-"));
// Frames are compared at the size videos are rendered. At half size Chrome scales images and shadows down, and does
// so a little differently for the first frame a page draws than for the next ones: the whole-video case below
// differed only at half size (Q+4, 28/11/2026), which says nothing about a real video.
const SCALE = 1;
const md5 = (file) => crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex");
const problems = [];

// The whole-video case (full-video.tsx) plays a narration take: a second of silence, written here as a WAV.
const publicDir = path.join(tmp, "public");
fs.mkdirSync(path.join(publicDir, "test"), { recursive: true });
const silence = (seconds, rate = 16000) => {
  const data = rate * seconds * 2;
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data, 40);
  return Buffer.concat([h, Buffer.alloc(data)]);
};
fs.writeFileSync(path.join(publicDir, "test", "silence.wav"), silence(5));

const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "core/tests/title-styles.tsx"),
  rootDir: ROOT,
  publicDir,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@vedee/core": path.join(ROOT, "core/renderer/kit.ts") } } }),
});
// The map's land as numbers (core/renderer/vietnam/place.ts, transpiled for node): the same outline the picture is drawn from.
const loadMapTerrain = async () => {
  const ts = (await import("typescript")).default;
  const dir = path.join(ROOT, "core/renderer/vietnam");
  const out = path.join(tmp, "map-place");
  fs.mkdirSync(out, { recursive: true });
  for (const f of ["geometry", "labels", "place", "vietnam-geo", "islets-geo"]) {
    const { outputText } = ts.transpileModule(fs.readFileSync(path.join(dir, `${f}.ts`), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    fs.writeFileSync(path.join(out, `${f}.mjs`), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
  }
  const geo = await import(pathToFileURL(path.join(out, "geometry.mjs")).href);
  const place = await import(pathToFileURL(path.join(out, "place.mjs")).href);
  const proj = geo.makeProjection("vietnam", { x: 90, y: 230, w: 900, h: 960 });
  const pins = [[103.96, 10.22], [106.93, 20.8], [108.88, 11.34], [108.1, 10.93]].map(([lon, lat]) => proj(lon, lat));
  const geoMod = await import(pathToFileURL(path.join(out, "vietnam-geo.mjs")).href);
  const pts = geoMod.VIETNAM_POLYGONS.flatMap((p) => p.map(([lon, lat]) => proj(lon, lat)));
  const expect = { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) };
  return { terrain: place.makeTerrain(proj), layoutMap: place.layoutMap, proj, pins, expect };
};
// The camera (a slow push or drift, core/renderer/vfx.tsx) moves the whole scene, the land with the icons, so a box measured
// in the page must be compared with the land as the page draws it. The camera is read back from the page itself: the
// outline's box on the page against its box in the picture's own numbers, then every measured box is put back in the
// picture's own numbers. Nothing is allowed for: a box is measured whole.
const OUTLINE_ON_PAGE = `(() => { const r = [...document.querySelectorAll("svg path")].map((p) => p.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`;
const toScene = (outline, expect, rects) => {
  const page = { outline, expect };
  const polys = page.outline;
  const sx = (polys.x1 - polys.x0) / (page.expect.x1 - page.expect.x0);
  const sy = (polys.y1 - polys.y0) / (page.expect.y1 - page.expect.y0);
  const back = (b) => ({ x0: (b.x0 - polys.x0) / sx + page.expect.x0, x1: (b.x1 - polys.x0) / sx + page.expect.x0, y0: (b.y0 - polys.y0) / sy + page.expect.y0, y1: (b.y1 - polys.y0) / sy + page.expect.y0 });
  return rects.map(back);
};
// Each composition: the frames compared, and three of them that must all differ because things move.
const CASES = [
  { id: "TitleStyles", frames: [5, 9, 14, 20, 45], moving: [5, 14, 45], what: "the titles (GSAP SplitText)" },
  { id: "Journey", frames: [5, 30, 57, 80, 110], moving: [5, 57, 110], what: "the journey (GSAP MotionPath)" },
  { id: "Feels", frames: [3, 8, 12, 18, 30], moving: [3, 8, 18], what: "the feels (GSAP CustomEase, CustomBounce)" },
  { id: "Units", frames: [4, 14, 24, 45, 80], moving: [4, 24, 80], what: "the unit chart (GSAP utils.distribute)" },
  { id: "Morph", frames: [10, 30, 45, 62, 85], moving: [10, 45, 85], what: "the morph (GSAP MorphSVG)" },
  { id: "Focus", frames: [5, 18, 30, 46, 58], moving: [5, 30, 58], what: "the focus move (GSAP ExpoScaleEase)" },
  { id: "Outro", frames: [3, 8, 12, 17, 24, 40], moving: [3, 12, 40], what: "the poll fading in under a rising title" },
  // R-MINOR: an illustration that spills over the whole frame stays out of the title's box and of the caption band.
  // 9/12/2026: a long question stays on one line between its margins, and a stamp's card is not drawn before its word.
  { id: "Pill", frames: [3, 40], moving: [3, 40], what: "the question pill on one line, the stamp card with its word", pill: true },
  { id: "ArtKeepOut", frames: [20, 60], moving: [20, 60], what: "the title over a spilling illustration", keepOut: true },
  // R-MINOR: the edge of the clearing fades softly: a long dark line of the backdrop does not step at it.
  { id: "ClearingSoft", frames: [40, 70], moving: [40, 70], what: "the clearing's soft edge over a long line", soft: true },
  // R-MINOR (review, law L-001): the illustration clip never touches core's picture of the country, whose Trường Sa
  // lies inside the caption band on these scenes.
  { id: "VietnamSpot", frames: [30, 70], moving: [30, 70], what: "the country's picture in a spot scene", vietnam: true },
  { id: "VietnamCallouts", frames: [30, 70], moving: [30, 70], what: "the country's picture in a callouts scene", vietnam: true },
  // A callouts label stands next to the named part of the picture, with a line to it.
  { id: "CalloutParts", frames: [40, 85], moving: [40, 85], what: "labels beside the parts they name", calloutParts: true },
  // The names of pins close together on the map of the country stay clear of one another and of the frame's edge.
  { id: "MapLabels", frames: [20, 60], moving: [20, 60], what: "the map's marker names", mapLabels: true },
  // 29/11/2026: no name over an island or a pin, icons on the sea, as drawn (core/renderer/vietnam/place.ts).
  { id: "MapIslands", frames: [20, 60], moving: [20, 60], what: "the map's names and icons against the islands", mapIslands: true },
  // Issue #154: close pins on the south coast: no two names overlap and no line from a pin to its name crosses another name.
  { id: "MapClose", frames: [20, 60], moving: [20, 60], what: "close map pins, their names and lines", mapClose: true },
  // Issue #154 (L-001): no pixel of the chapter's backdrop (solid green here) lands in the map's box, over the land or the islands.
  { id: "MapBackdrop", frames: [40, 70], moving: [40, 70], what: "a map scene over a busy backdrop", mapBackdrop: true },
  // Icons the sea has no room for are left out and reported, never drawn on land.
  { id: "MapCrowded", frames: [20, 60], moving: [20, 60], what: "forty crowded map icons: left out and noted", mapCrowded: true },
  // A circled note keeps inside its own column and the frame, under a title of two lines.
  { id: "BalanceRing", frames: [30, 80], moving: [30, 80], what: "a circled note in a balance", balanceRing: true },
  // The labels of a picture the focus move carries out of the frame stay inside it, and the ring stays apart.
  { id: "FocusLabels", frames: [30, 85], moving: [30, 85], what: "labels and pictures under a focus move", balanceRing: true, labels: true },
  // 30/11/2026: under a focus at 1.5 on the centre the picture of a spot scene stays apart from its title.
  { id: "FocusSpot", frames: [30, 85], moving: [30, 85], what: "a spot scene's picture and title under a focus move", focusSpot: true },
  // Everything cued near the end of a scene has finished appearing at its last frame.
  { id: "CueSettles", frames: [20, 40], moving: [20, 40], what: "a chip cued on the last words of a scene", cueSettles: true, last: true },
  // R-MINOR: the ring around a callout label stays clear of the frame's edge.
  { id: "RingEdge", frames: [20, 100], moving: [20, 100], what: "the ring around a callout label", ring: true },
  // R-MINOR: the old label of a morph is gone before the new one shows, even when the narration names the new one early.
  { id: "MorphEarly", frames: [10, 30, 45, 62, 85], moving: [10, 45, 85], what: "the morph's labels", labels: true },
  // R-MINOR: the clearing behind a title shows the video's own paper, lined up with the frame while the camera drifts.
  { id: "Clearing", frames: [15, 40, 70], moving: [15, 40, 70], what: "the camera drifting behind a title's clearing", clearing: true },
  // #173 (a): the scene's own picture behind a title (a mountain range) is not covered by paper around the letters,
  // with the camera still (a tableau's "none") and drifting.
  // #173 (b): a highlight's band lies on its label's words, a long label and a short one.
  { id: "Highlight", frames: [20, 30, 45, 70], moving: [20, 30, 45], what: "highlight strokes on two labels", highlight: true },
  // #173 (c): a spot scene's shadow stands at the foot of its picture, a small one (80 px) and a large one.
  { id: "ShadowSmall", frames: [30, 70], moving: [30, 70], what: "the shadow of a small picture", shadow: true },
  { id: "ShadowLarge", frames: [30, 70], moving: [30, 70], what: "the shadow of a large picture", shadow: true },
  // #173 (a): a word that comes in mid-scene over a chapter's mountain range takes the range away only behind its letters and halo.
  { id: "ClearingWord", frames: [30, 75], moving: [30, 75], what: "a word coming in over a chapter backdrop", clearingWord: true },
  { id: "ClearingPicture", frames: [40, 70], moving: [40, 70], what: "a picture behind a title, camera still", picture: true },
  { id: "ClearingPictureDrift", frames: [40, 70], moving: [40, 70], what: "a picture behind a title, camera drifting", picture: true },
  // Not GSAP, but clipped and faded digits and dashed ghosts are drawn on every frame and must stay in one layer too.
  { id: "Odometer", frames: [8, 14, 21, 30, 50], moving: [8, 14, 30], what: "the odometer's digits" },
  { id: "Ghost", frames: [12, 20, 28, 40, 70], moving: [12, 28, 70], what: "the bars growing past their ghosts" },
  // G3: the tableau: pop from a heap, slide, vanish with a ghost, a jar between its two halves, a solo as the rest leave;
  // and 40 tokens at once. Everything is a 2D move and an <svg> opacity, so none of it may leave the one layer.
  { id: "Tableau", frames: [20, 40, 90, 135, 190, 215, 250], moving: [20, 90, 190], what: "the tableau's actors, ghost and labels" },
  // #173 (b): a batter and a filling put into a pan with an opaque front are seen once they have come to rest.
  { id: "TableauPan", frames: [50, 100, 160, 190], moving: [50, 100, 160], what: "things put into a container with an opaque front", inside: true },
  { id: "TableauCrowd", frames: [20, 50, 90, 140], moving: [20, 50, 110], what: "forty tokens in a grid and in rows" },
  // ADR 0035: the open stage: things in one another's boxes, turning, bending and wiped in, matter, and its own camera.
  { id: "OpenStage", frames: [5, 30, 50, 75, 110, 140], moving: [5, 50, 110], what: "the open stage's actors, matter and camera" },
  // The viral profile's glitch, drawn in one layer and the same on every render.
  { id: "FxGlitch", frames: [0, 2, 4, 6], moving: [0, 2, 4], what: "the viral glitch strips" },
  // A project's own title font: titles measured and drawn in it, the same on every render.
  { id: "TitleFont", frames: [2, 6, 20], moving: [2, 6], what: "titles in a project's own title font" },
  // Parts that move by themselves (data-move): a lamp bobbing, steam drifting, in the one layer and the same on every render.
  { id: "Moves", frames: [5, 25, 50, 80], moving: [5, 25, 50], what: "illustration parts that bob and drift" },
  // The misprint finish (core/renderer/misprint.ts): fills and outlines are two 2D layers, drawn on, one compositor layer.
  { id: "Misprint", frames: [3, 12, 30], moving: [3, 12], what: "an illustration printed with its fills off the outlines" },
  // A scene that is one take (registry.tsx getSceneFill): the video opens on it whole, and it runs on across a chapter.
  { id: "Take", frames: [0, 20, 60, 63, 90], moving: [0, 60, 63], what: "a picture that goes on from one chapter to the next", take: true },
  // Q+4: a whole video. Scene s2 arrives by push-left over s1 at frame 58 (58–68), the camera closes in on s2 from
  // frame 73 to 109, and chapter b's scene arrives by wipe at frame 130 (130–140).
  { id: "FullVideo", frames: [20, 61, 66, 90, 133, 138, 200], moving: [61, 90, 133], what: "a whole video: two scenes overlapping in a transition, the camera moving", cost: 2 },
];

// RENDER_SHARD=k/n (CI runs the parts side by side) runs only part k of n. The cases are dealt out by their expected
// time, longest first, each to the lightest part so far, the same way on every machine, so the parts together run
// every case exactly once; the raster check goes to the lightest part. Without RENDER_SHARD everything runs.
// A case takes about 8 s plus 0.1 s per frame up to its last compared one; `cost` weighs a heavier composition
// (measured 28/11/2026: FullVideo 53 s, the others 8 to 19 s). Each case prints its time, to keep these true.
const shard = process.env.RENDER_SHARD ?? "1/1";
const [part, parts] = shard.split("/").map(Number);
if (!/^\d+\/\d+$/.test(shard) || part < 1 || part > parts) {
  console.error(`RENDER_SHARD must be k/n with 1 ≤ k ≤ n, not "${shard}"`);
  process.exit(1);
}
const cost = (c) => (c.cost ?? 1) * (80 + Math.max(...c.frames) + 1);
const loads = Array(parts).fill(0);
const partOf = new Map();
for (const c of [...CASES].sort((a, b) => cost(b) - cost(a) || a.id.localeCompare(b.id))) {
  const lightest = loads.indexOf(Math.min(...loads));
  loads[lightest] += cost(c);
  partOf.set(c.id, lightest + 1);
}
const mine = CASES.filter((c) => partOf.get(c.id) === part && (!process.env.RENDER_ONLY || process.env.RENDER_ONLY === c.id));
const rasterHere = loads.indexOf(Math.min(...loads)) + 1 === part;
if (parts > 1) console.log(`part ${part} of ${parts}: ${mine.map((c) => c.id).join(", ") || "no composition"}${rasterHere ? ", BrokenRaster" : ""}`);

// The page Remotion renders in, opened in Remotion's own browser and driven frame by frame over the DevTools
// protocol, to see which layers Chrome composites each frame from.
const server = http.createServer((req, res) => {
  const file = path.join(serveUrl, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(serveUrl) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await openBrowser("chrome");
const page = await browser.newPage({ context: () => null, logLevel: "error", indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {} });
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
const client = page._client();
// Remotion's DevTools session wraps each reply: { value, size }.
const cdp = { send: async (method, params) => (await client.send(method, params)).value, on: (event, fn) => client.on(event, fn) };
const evaluate = async (expression) => {
  const { result, exceptionDetails } = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(`in the test page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
};
const waitUntil = async (expression) => {
  for (let i = 0; i < 600; i++) {
    if (await evaluate(expression)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for ${expression}`);
};
await page.evaluateOnNewDocument(() => {
  Object.assign(window, { remotion_isMainTab: true, remotion_inputProps: "{}", remotion_initialFrame: 0, remotion_attempt: 1, remotion_audioEnabled: false, remotion_videoEnabled: true, remotion_logLevel: "error" });
  window.process = { env: { NODE_ENV: "production" } };
});
await page.goto({ url: `http://127.0.0.1:${server.address().port}/index.html`, timeout: 60000 });
await waitUntil("typeof window.remotion_setBundleMode === 'function'");
let layers = [];
cdp.on("LayerTree.layerTreeDidChange", (e) => {
  if (e.layers) layers = e.layers;
});
await cdp.send("LayerTree.enable");
await cdp.send("DOM.enable");
/** Elements Chrome draws on a layer of their own at a frame of a composition (the document itself not counted). */
const compositedAt = async (composition, frame) => {
  await evaluate(`window.remotion_setFrame(${frame}, ${JSON.stringify(composition.id)}, 1)`);
  await waitUntil("window.remotion_renderReady === true");
  await cdp.send("Page.captureScreenshot", { format: "png" });
  const found = [];
  for (const l of layers.filter((x) => x.drawsContent && x.backendNodeId)) {
    const { node } = await cdp.send("DOM.describeNode", { backendNodeId: l.backendNodeId });
    if (node.nodeName !== "#document") found.push(`<${node.nodeName.toLowerCase()} ${(node.attributes ?? []).join(" ").slice(0, 80)}>`);
  }
  return found;
};

const bundleMode = (composition) =>
  evaluate(`window.remotion_setBundleMode({ type: "composition", compositionName: ${JSON.stringify(composition.id)}, serializedResolvedPropsWithSchema: "{}", compositionDurationInFrames: ${composition.durationInFrames}, compositionFps: ${composition.fps}, compositionHeight: ${composition.height}, compositionWidth: ${composition.width}, compositionDefaultCodec: "h264", compositionDefaultOutName: "test", compositionDefaultVideoImageFormat: "png", compositionDefaultPixelFormat: "yuv420p", compositionDefaultProResProfile: null, compositionDefaultSampleRate: 48000 })`);
/** An 8-bit RGB(A) PNG, not interlaced, as Chrome writes its screenshots: { width, height, at(x, y) → [r, g, b] }. */
const decodePng = (buf) => {
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const channels = buf[25] === 6 ? 4 : 3;
  const chunks = [];
  for (let o = 8; o < buf.length; ) {
    const len = buf.readUInt32BE(o);
    if (buf.toString("latin1", o + 4, o + 8) === "IDAT") chunks.push(buf.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= channels ? out[y * stride + i - channels] : 0;
      const b = y ? out[(y - 1) * stride + i] : 0;
      const cc = y && i >= channels ? out[(y - 1) * stride + i - channels] : 0;
      const pa = Math.abs(b - cc), pb = Math.abs(a - cc), pc = Math.abs(a + b - 2 * cc);
      out[y * stride + i] = (x + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : cc)) & 255;
    }
  }
  return { width, height, at: (x, y) => [out[y * stride + x * channels], out[y * stride + x * channels + 1], out[y * stride + x * channels + 2]] };
};
/** A frame of a composition as the page draws it: its pixels, and the boxes of the clearings (data-clearing). */
const shot = async (composition, frame) => {
  await bundleMode(composition);
  await waitUntil("window.remotion_renderReady === true");
  await evaluate(`window.remotion_setFrame(${frame}, ${JSON.stringify(composition.id)}, 1)`);
  await waitUntil("window.remotion_renderReady === true");
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  if (process.env.RENDER_DUMP) fs.writeFileSync(path.join(process.env.RENDER_DUMP, `${composition.id}-${frame}.png`), Buffer.from(data, "base64"));
  const boxes = await evaluate(`[...document.querySelectorAll("[data-clearing]")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })`);
  return { png: decodePng(Buffer.from(data, "base64")), boxes };
};
// R-MINOR: in the middle of a clearing the chapter's backdrop (solid green) must be gone, and what is drawn must be
// the video's background itself: its stripes are vertical, so a row of the frame outside the backdrop's band
// (y 1230, where the backdrop is masked out for the captions) shows where they should be in every column.
const checkClearing = async (composition, frames) => {
  const sample = await shot(composition, frames[0]);
  for (const f of frames) {
    const { png, boxes } = f === frames[0] ? sample : await shot(composition, f);
    if (!boxes.length) {
      problems.push(`Clearing: frame ${f} has no clearing behind the title`);
      continue;
    }
    // The largest clearing (the title's). Its top strip, above the letters and their halo, still in the solid part:
    // each column of it must be a stripe where the same column of the frame's clean row is one, and paper where it is paper.
    const [bx, by, bw, bh] = boxes.reduce((m, x) => (x[2] * x[3] > m[2] * m[3] ? x : m));
    let green = 0, agree = 0, total = 0;
    const lum = ([r, g, b]) => (r + g + b) / 3;
    for (let x = Math.round(bx + bw * 0.44); x < bx + bw * 0.56; x++) {
      let dark = 0, rows = 0;
      for (let y = Math.round(by + bh * 0.19); y < by + bh * 0.24; y++) {
        const [r, g, b] = png.at(x, y);
        if (g > 200 && r < 80 && b < 80) green++;
        if (lum([r, g, b]) < 190) dark++;
        rows++;
      }
      total++;
      if (dark > rows / 2 === lum(png.at(x, 1230)) < 190) agree++;
    }
    if (green) problems.push(`Clearing: frame ${f}: ${green} pixels of the chapter's backdrop show through behind the title`);
    if (agree / total < 0.9) problems.push(`Clearing: frame ${f}: the clearing's paper is out of line with the frame (its stripes agree with the frame's in ${Math.round((100 * agree) / total)}% of the columns; box ${bx.toFixed(0)},${by.toFixed(0)} ${bw.toFixed(0)}x${bh.toFixed(0)})`);
  }
  let outside = 0;
  const [bx, by, bw] = sample.boxes[0] ?? [0, 0, 0];
  for (let x = 0; x < 1080; x += 4) {
    const [r, g, b] = sample.png.at(x, Math.max(0, Math.round(by) - 140));
    if (g > 200 && r < 80 && b < 80) outside++;
  }
  if (!outside) problems.push(`Clearing: the test backdrop is not drawn outside the clearing (box at ${Math.round(bx)}, ${Math.round(by)}, ${Math.round(bw)} wide), so the check above proves nothing`);
};

// #173 (a): around a title, between the letters' box with their halo's stroke (0.15 of the size each side, the box the
// illustrations are cut for) and 50 px further out, the scene's picture (blue) is drawn: no pixel there is the paper or
// its stripes. Paper and stripes have no more blue than red; the picture under the halo's glow still has.
const checkPictureBehindTitle = async (composition, frames) => {
  for (const f of frames) {
    const { png } = await shot(composition, f);
    const box = await evaluate(`(() => { const e = document.querySelector('[data-role="title"]'); if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, parseFloat(getComputedStyle(e).fontSize)]; })()`);
    if (!box) {
      problems.push(`${composition.id}: frame ${f}: no title on the page`);
      continue;
    }
    const [l, t, r, b, size] = box;
    const pad = size * 0.15 + 4;
    let paper = 0, seen = 0;
    for (let y = Math.round(t - pad - 50); y < b + pad + 50; y += 2)
      for (let x = Math.round(l - pad - 50); x < r + pad + 50; x += 2) {
        if (x >= l - pad && x <= r + pad && y >= t - pad && y <= b + pad) continue;
        if (x < 0 || x >= 1080 || y < 0) continue;
        seen++;
        const [pr, , pb] = png.at(x, y);
        if (pb <= pr + 5) paper++;
      }
    if (!seen) problems.push(`${composition.id}: frame ${f}: nothing measured around the title`);
    if (paper) problems.push(`${composition.id}: frame ${f}: the picture behind the title is covered by paper around the letters (${paper} of ${seen} sampled pixels)`);
  }
};

// #173 (b): the band of every highlight drawn on a frame against the box of its text (the span it is drawn behind): the
// band is its line (a path, measured as drawn) widened by its stroke on each side. Within 2 px on every side.
const checkHighlights = async (composition, frames) => {
  let seen = 0;
  for (const f of frames) {
    await shot(composition, f);
    const found = await evaluate(`[...document.querySelectorAll('[data-box="mark"][data-name="highlight"]')].flatMap((m) => {
      const text = m.querySelector(":scope > span > span");
      const paths = [...m.querySelectorAll(":scope > span > svg path")];
      if (!text || !paths.length) return [];
      const t = text.getBoundingClientRect();
      return paths.map((p) => { const r = p.getBoundingClientRect(); const half = (parseFloat(p.getAttribute("stroke-width")) * p.getScreenCTM().d) / 2; return { name: m.dataset.for, text: [t.left, t.top, t.right, t.bottom], band: [r.left, r.top - half, r.right, r.bottom + half] }; });
    })`);
    for (const h of found) {
      seen++;
      const off = Math.max(...h.text.map((v, i) => Math.abs(v - h.band[i])));
      if (off > 2) problems.push(`${composition.id}: frame ${f}: the highlight on ${h.name} stands ${off.toFixed(1)} px off its text (text ${h.text.map(Math.round).join(",")}, band ${h.band.map(Math.round).join(",")})`);
    }
  }
  if (!seen) problems.push(`${composition.id}: no highlight was measured`);
};

// #173 (c): the centre of the shadow is under the picture as drawn (its painted box, not its square): no further below
// its bottom than half its height, and within its width.
const checkShadow = async (composition, frames) => {
  for (const f of frames) {
    await shot(composition, f);
    const m = await evaluate(`(() => { const s = document.querySelector("[data-shadow]"); const a = document.querySelector('[data-box="art"]'); if (!s || !a) return null; const r = s.getBoundingClientRect(); const b = a.getBoundingClientRect(); return { shadow: [(r.left + r.right) / 2, (r.top + r.bottom) / 2], art: [b.left, b.top, b.right, b.bottom] }; })()`);
    if (!m) {
      problems.push(`${composition.id}: frame ${f}: no shadow or no picture on the page`);
      continue;
    }
    const [cx, cy] = m.shadow;
    const [l, t, r, b] = m.art;
    const h = b - t;
    if (Math.abs(cy - b) > h / 2 || cx < l || cx > r) problems.push(`${composition.id}: frame ${f}: the shadow's centre (${cx.toFixed(0)}, ${cy.toFixed(0)}) is not at the foot of the picture (${[l, t, r, b].map(Math.round).join(",")}, ${Math.round(h)} px high)`);
  }
};

// #173 (b): at the frame each has come to rest in the pan, at least half of the batter (yellow) and of the filling
// (green) shows: their pixels counted inside the box each draws (both fill their whole square). The filling then lies
// over the batter, as it does in a pan; the front of the pan must not hide either.
const checkInside = async (composition, atRest) => {
  const colours = { "tb-batter": ([r, g, b]) => r > 220 && g > 170 && g < 215 && b < 90, "tb-filling": ([r, g, b]) => r < 80 && g > 140 && b < 110 };
  for (const [f, name] of Object.entries(atRest)) {
    const { png } = await shot(composition, Number(f));
    const boxes = await evaluate(`Object.fromEntries([...document.querySelectorAll('[data-box="art"]')].map((e) => [e.dataset.name, (({ left, top, right, bottom }) => [left, top, right, bottom])(e.getBoundingClientRect())]))`);
    const is = colours[name];
    {
      const b = boxes[name];
      if (!b) {
        problems.push(`${composition.id}: frame ${f}: ${name} is not on the page`);
        continue;
      }
      let seen = 0, all = 0;
      for (let y = Math.ceil(b[1]) + 1; y < b[3] - 1; y += 2) for (let x = Math.ceil(b[0]) + 1; x < b[2] - 1; x += 2) {
        if (x < 0 || x >= 1080 || y < 0 || y >= 1920) continue;
        all++;
        if (is(png.at(x, y))) seen++;
      }
      if (!all || seen / all < 0.5) problems.push(`${composition.id}: frame ${f}: only ${Math.round((100 * seen) / Math.max(all, 1))}% of ${name} shows; the container's front hides it`);
      else console.log(`${composition.id}: frame ${f}: ${Math.round((100 * seen) / all)}% of ${name} shows`);
    }
  }
};

// #173 (a): the chapter's backdrop (a green band across the frame) outside the word's letters and halo (its box and
// TITLE_HALO = 1 font size around it, and 4 px) is the same before the word comes in and after: no pixel of the band
// there turns to paper. Inside, behind the letters, the clearing still takes it away (the case "Clearing" holds that).
const checkClearingWord = async (composition, before, after) => {
  const green = ([r, g, b]) => g > 200 && r < 90 && b < 90;
  const late = await shot(composition, after);
  const box = await evaluate(`(() => { const e = document.querySelector('[data-role="title"]'); if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, parseFloat(getComputedStyle(e).fontSize)]; })()`);
  if (!box) return problems.push(`${composition.id}: frame ${after}: no word on the page`);
  if (!late.boxes.length) problems.push(`${composition.id}: frame ${after}: no clearing behind the word`);
  const early = await shot(composition, before);
  if (early.boxes.length) problems.push(`${composition.id}: frame ${before}: a clearing before the word has come in`);
  const [l, t, r, b, size] = box;
  const pad = size + 4;
  let was = 0, lost = 0;
  for (let y = 200; y < 560; y += 2)
    for (let x = 0; x < 1080; x += 2) {
      if (x >= l - pad && x <= r + pad && y >= t - pad && y <= b + pad) continue;
      if (!green(early.png.at(x, y))) continue;
      was++;
      if (!green(late.png.at(x, y))) lost++;
    }
  if (!was) problems.push(`${composition.id}: the test backdrop is not drawn outside the word, so this check proves nothing`);
  if (lost) problems.push(`${composition.id}: ${lost} of ${was} sampled pixels of the backdrop outside the word and its halo were taken away when the word came in (frame ${before} to ${after})`);
};

for (const c of mine) {
  const started = Date.now();
  // inputProps is required from Remotion 5.0; these compositions take none.
  const composition = await selectComposition({ serveUrl, id: c.id, inputProps: {} });
  const still = async (frame, name) => {
    const output = path.join(tmp, `${c.id}-${name}-${frame}.png`);
    await renderStill({ serveUrl, composition, frame, output, scale: SCALE });
    if (process.env.RENDER_DUMP) fs.copyFileSync(output, path.join(process.env.RENDER_DUMP, `still-${name}-${c.id}-${frame}.png`));
    return md5(output);
  };
  const first = {};
  for (const f of c.frames) {
    first[f] = await still(f, "a");
    if ((await still(f, "b")) !== first[f]) problems.push(`${c.id}: frame ${f} differs between two renders of it`);
  }
  // The frames, rendered together by 4 browser tabs that each take frames out of order.
  const seqDir = path.join(tmp, `${c.id}-seq`);
  // At most the machine's cores: Remotion refuses more (the GitHub runner has 2).
  await renderFrames({ serveUrl, composition, outputDir: seqDir, imageFormat: "png", frameRange: [0, Math.max(...c.frames)], concurrency: Math.min(4, os.cpus().length), scale: SCALE, onStart: () => {}, onFrameUpdate: () => {} });
  const seq = Object.fromEntries(fs.readdirSync(seqDir).map((f) => [Number(f.match(/(\d+)\.png$/)?.[1]), path.join(seqDir, f)]));
  if (process.env.RENDER_DUMP) for (const f of c.frames) if (seq[f]) fs.copyFileSync(seq[f], path.join(process.env.RENDER_DUMP, `seq-${c.id}-${f}.png`));
  for (const f of c.frames) if (!seq[f] || md5(seq[f]) !== first[f]) problems.push(`${c.id}: frame ${f} differs between a single render and a parallel render`);
  if (new Set(c.moving.map((f) => first[f])).size !== c.moving.length) problems.push(`${c.id}: ${c.what} do not move: GSAP or one of its plugins may have stopped working`);
  // Every frame from the first to the last one compared, drawn in one layer.
  await bundleMode(composition);
  await waitUntil("window.remotion_renderReady === true");
  for (let f = 0; f <= Math.max(...c.frames); f++) {
    const found = await compositedAt(composition, f);
    if (found.length) {
      problems.push(`${c.id}: frame ${f} is drawn from several compositor layers, which can differ between renders: ${found.slice(0, 3).join(", ")}`);
      break;
    }
  }
  // Sibling labels in one size (ADR 0013; was check label-size-even): at every frame the case compares, the labels the
  // renderer drew, grouped by core/renderer/siblings.mjs, must share one font size. Every frame, not the last only: a
  // tableau's labels come and go with its steps, and none is on screen at its last frame (issue #170).
  for (const f of c.frames) {
    await evaluate(`window.remotion_setFrame(${f}, ${JSON.stringify(composition.id)}, 1)`);
    await waitUntil("window.remotion_renderReady === true");
    const drawn = await evaluate(`[...document.querySelectorAll('[data-role="label"][data-path]')].map((e) => ({ path: e.getAttribute("data-path"), text: e.textContent, size: parseFloat(getComputedStyle(e).fontSize) }))`);
    const uneven = unevenSiblings(drawn);
    for (const { small, big } of uneven) problems.push(`${c.id}: frame ${f}: sibling labels in two sizes: "${small.text}" (${small.path}) at ${small.size}px beside "${big.text}" (${big.path}) at ${big.size}px`);
    if (uneven.length) break;
  }
  if (c.labels) {
    for (let f = 0; f <= Math.max(...c.frames); f++) {
      await evaluate(`window.remotion_setFrame(${f}, ${JSON.stringify(composition.id)}, 1)`);
      await waitUntil("window.remotion_renderReady === true");
      const seen = await evaluate(`["from.label", "to.label"].map((p) => { const e = document.querySelector('[data-path="' + p + '"]'); return e ? Number(getComputedStyle(e).opacity) : 0; })`);
      if (seen[0] > 0.02 && seen[1] > 0.02) {
        problems.push(`${c.id}: frame ${f}: both labels of the morph are on screen (opacity ${seen[0].toFixed(2)} and ${seen[1].toFixed(2)})`);
        break;
      }
    }
  }
  if (c.cueSettles) {
    const last = composition.durationInFrames - 1;
    await shot(composition, last);
    const chips = await evaluate(`[...document.querySelectorAll('[data-role="label"]')].map((e) => { const st = getComputedStyle(e); return [e.getAttribute("data-path"), Number(st.opacity), Number(st.scale === "none" || st.scale === "" ? 1 : st.scale.split(" ")[0])]; })`);
    if (chips.length < 3) problems.push(`${c.id}: only ${chips.length} chips on the page at the scene's last frame`);
    for (const [name, opacity, scale] of chips) if (opacity < 0.999 || scale < 0.999) problems.push(`${c.id}: the chip ${name} is still appearing at the scene's last frame ${last} (opacity ${opacity.toFixed(2)}, scale ${scale.toFixed(3)})`);
  }
  if (c.pill) {
    await shot(composition, 40);
    const pill = await evaluate(`(() => { const e = document.querySelector('[data-pill="question"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height }; })()`);
    if (!pill) problems.push(`${c.id}: no question pill on the page`);
    else {
      // One line: the pill is about one line (54 px icon, 14 px padding twice and the border) high, not two lines of text.
      if (pill.height > 54 + 28 + 8 + 12) problems.push(`${c.id}: the question pill is ${Math.round(pill.height)} px high: its text wrapped onto a second line`);
      if (pill.left < 40 || pill.right > 1040) problems.push(`${c.id}: the question pill runs from ${Math.round(pill.left)} to ${Math.round(pill.right)}, inside 40 px of the frame's edge`);
      if (Math.abs((pill.left + pill.right) / 2 - 540) > 2) problems.push(`${c.id}: the question pill is not centred (${Math.round(pill.left)} to ${Math.round(pill.right)})`);
    }
    const card = await evaluate(`(() => { const e = document.querySelector('[data-card="stamp"]'); return e ? Number(getComputedStyle(e).opacity) : null; })()`);
    if (card === null || card < 0.99) problems.push(`${c.id}: the stamp's card is not whole at frame 40 (opacity ${card}), the check proves nothing`);
    await shot(composition, 3);
    const early = await evaluate(`(() => { const e = document.querySelector('[data-card="stamp"]'); return e ? Number(getComputedStyle(e).opacity) : null; })()`);
    if (early !== null && early > 0.02) problems.push(`${c.id}: the stamp's card is drawn (opacity ${early}) at frame 3, before its word (frame 8): a card with nothing on it`);
  }
  if (c.take) {
    const seen = `(() => { const e = document.querySelector('[data-take="picture"]'); const r = e.getBoundingClientRect(); let o = 1; for (let n = e; n instanceof Element; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), o }; })()`;
    await shot(composition, 0);
    const open = await evaluate(seen);
    if (open.o < 0.999) problems.push(`${c.id}: the video opens on its take at opacity ${open.o.toFixed(2)}, not whole`);
    if (open.box.join() !== "0,0,1080,1920") problems.push(`${c.id}: the take fills ${open.box.join(" ")} on the first frame, not the frame itself: the opening zoom is still on it`);
    await shot(composition, 30);
    const laid = await evaluate(`(() => { const word = [...document.querySelectorAll("span")].find((e) => e.textContent.trim() === "Một"); return { pill: Boolean(document.querySelector('[data-pill="question"]')), caption: word ? word.getBoundingClientRect().top : null }; })()`);
    if (laid.pill) problems.push(`${c.id}: a question pill lies on a picture that fills the frame`);
    if (laid.caption === null || laid.caption < 1475) problems.push(`${c.id}: the caption stands at ${laid.caption}, not low on the picture`);
  }
  if (c.balanceRing) {
    await shot(composition, c.frames.at(-1));
    const items = await evaluate(`(() => {
      const rect = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const ring = [...document.querySelectorAll('[data-box="mark"] path')].map((p) => p.getBoundingClientRect());
      const ringBox = ring.length ? [Math.min(...ring.map((r) => r.left)), Math.min(...ring.map((r) => r.top)), Math.max(...ring.map((r) => r.right)), Math.max(...ring.map((r) => r.bottom))] : null;
      const get = (p) => { const e = document.querySelector('[data-path="' + p + '"]'); return e ? rect(e) : null; };
      return { left: get("left.note"), right: get("right.note"), title: get("title"), ring: ringBox };
    })()`);
    const inside = (b) => b[0] >= 20 && b[2] <= 1060;
    if (c.labels) {
      // Camera bounds (camera.ts, L-008): under the focus move no picture is cut by the frame's edge or reaches the captions.
      const pictures = await evaluate(`[...document.querySelectorAll('[data-box="art"]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })`);
      if (pictures.length < 2) problems.push(`${c.id}: only ${pictures.length} pictures on the page, the camera check proves nothing`);
      for (const [l, t, r, b] of pictures) if (l < 0 || r > 1080 || t < 0 || b > 1190) problems.push(`${c.id}: a picture is cut by the camera (${[l, t, r, b].map(Math.round)}): it must stay whole inside the frame above the captions`);
      const all = await evaluate(`[...document.querySelectorAll('[data-role="label"]')].map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute("data-path"), r.left, r.top, r.right, r.bottom]; })`);
      for (const [name, l, , r, b] of all) {
        if (l < 20 || r > 1060) problems.push(`${c.id}: the label ${name} is outside the frame (${Math.round(l)} to ${Math.round(r)})`);
        if (b > 1190) problems.push(`${c.id}: the label ${name} reaches into the caption band (bottom ${Math.round(b)})`);
      }
    }
    for (const k of ["left", "right", "ring"]) if (!items[k]) problems.push(`${c.id}: no ${k} on the page`);
    else if (!inside(items[k])) problems.push(`${c.id}: the ${k} box ${items[k].map(Math.round)} is not inside the frame with a 20 px margin`);
    if (items.left && items.ring && items.left[0] < items.ring[2] && items.left[2] > items.ring[0] && items.left[1] < items.ring[3] && items.left[3] > items.ring[1]) problems.push(`${c.id}: the ring of the right note covers the left note (${items.ring.map(Math.round)} over ${items.left.map(Math.round)})`);
  }
  if (c.focusSpot) {
    for (const f of c.frames) {
      await shot(composition, f);
      const found = await evaluate(`(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const title = document.querySelector('[data-path="word"]');
        return { title: title ? box(title) : null, pictures: [...document.querySelectorAll('[data-box="art"]')].map(box) };
      })()`);
      if (!found.title || !found.pictures.length) { problems.push(`${c.id}: frame ${f}: no title or no picture on the page, the check proves nothing`); continue; }
      for (const [l, t, r, b] of found.pictures) {
        const [tl, tt, tr, tb] = found.title;
        // A clear gap, not mere contact: a picture's drawing reaches its box, and hu tiếu's strip (738 wide) sat on the title.
        if (l < tr && r > tl && t < tb + 40 && b > tt) problems.push(`${c.id}: frame ${f}: the picture ${[l, t, r, b].map(Math.round)} is less than 40 px below the title ${found.title.map(Math.round)}`);
      }
    }
  }
  if (c.calloutParts) {
    await shot(composition, c.frames.at(-1));
    const found = await evaluate(`(() => {
      const box = (r) => [r.left, r.top, r.right, r.bottom];
      const labels = [...document.querySelectorAll('[data-role="label"]')].map((e) => [e.getAttribute("data-path"), box(e.getBoundingClientRect())]);
      const parts = Object.fromEntries(["staves", "rattan", "fish", "pin"].map((n) => { const r = document.querySelector('[data-part="' + n + '"]').getBoundingClientRect(); return [n, box(r)]; }));
      const lines = document.querySelectorAll("svg line").length;
      return { labels, parts, lines };
    })()`);
    const near = ["staves", "rattan", "fish", "pin"];
    const gap = (a, b) => Math.hypot(Math.max(a[0] - b[2], 0, b[0] - a[2]), Math.max(a[1] - b[3], 0, b[1] - a[3]));
    const MAX_GAP = 200;
    if (found.labels.length !== 4) problems.push(`${c.id}: ${found.labels.length} labels on the page, expected 4`);
    for (const [i, [name, b]] of found.labels.entries()) {
      const g = gap(b, found.parts[near[i]]);
      if (g > MAX_GAP) problems.push(`${c.id}: the label ${name} stands ${Math.round(g)} px from its part "${near[i]}" (at most ${MAX_GAP})`);
      if (b[0] < 20 || b[2] > 1060 || b[3] > 1190) problems.push(`${c.id}: the label ${name} is outside the safe area (${b.map(Math.round)})`);
      for (const [other, o] of found.labels.slice(i + 1)) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) problems.push(`${c.id}: ${name} and ${other} cover one another`);
    }
    if (found.lines < 4) problems.push(`${c.id}: ${found.lines} lines drawn to the parts, expected 4`);
  }
  if (c.mapCrowded) {
    await shot(composition, c.frames.at(-1));
    const { terrain, layoutMap, proj, expect } = await loadMapTerrain();
    const icons = Array.from({ length: 40 }, (_, i) => ({ lon: 111 + (i % 3) * 0.5, lat: 12 + Math.floor(i / 3) * 0.5 }));
    const want = layoutMap(proj, [], icons).icons.filter((ic) => !ic.shrink).length;
    const seen = await evaluate(`({ notes: document.querySelectorAll("[data-note]").length, art: [...document.querySelectorAll('[data-box="art"][data-name="sun-jar"]')].map((e) => { const b = e.getBoundingClientRect(); return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; }) })`);
    if (want < 10) problems.push(`${c.id}: the test is too easy, only ${want} icons are left out`);
    if (seen.notes !== want) problems.push(`${c.id}: ${seen.notes} notes on the page for ${want} icons left out`);
    if (seen.art.length !== 40 - want) problems.push(`${c.id}: ${seen.art.length} icons drawn, ${40 - want} wanted`);
    // Whole boxes, in the picture's own numbers (the camera read back from the page: see toScene).
    const outline = await evaluate(OUTLINE_ON_PAGE);
    const scene = toScene(outline, expect, seen.art);
    // The mapping is right when every icon drawn is where the layout put it (within 3 px).
    const placed = layoutMap(proj, [], icons).icons.filter((ic) => ic.shrink);
    for (const b of scene) if (!placed.some((ic) => Math.hypot((b.x0 + b.x1) / 2 - ic.x, (b.y0 + b.y1) / 2 - ic.y) < 3)) problems.push(`${c.id}: an icon is drawn at ${Math.round((b.x0 + b.x1) / 2)},${Math.round((b.y0 + b.y1) / 2)}, where the layout put none`);
    for (const b of scene) if (terrain.land(b)) problems.push(`${c.id}: an icon stands on land (${[b.x0, b.y0, b.x1, b.y1].map(Math.round)})`);
  }
  if (c.mapBackdrop) {
    for (const f of c.frames) {
      const { png } = await shot(composition, f);
      let green = 0;
      for (let y = 230; y < 1190; y += 2) for (let x = 80; x < 1000; x += 2) {
        const [r, g, b] = png.at(x, y);
        if (g > 200 && r < 80 && b < 80) green++;
      }
      if (green) problems.push(`${c.id}: frame ${f}: ${green} pixels of the chapter's backdrop are drawn over the map's box`);
    }
  }
  if (c.mapIslands) {
    await shot(composition, c.frames.at(-1));
    const rects = await evaluate(`(() => {
      const r = (e) => { const b = e.getBoundingClientRect(); return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; };
      return {
        names: [...document.querySelectorAll('[data-path^="markers."]')].map((e) => [e.getAttribute("data-path"), r(e)]),
        icons: [...document.querySelectorAll('[data-box="art"]')].filter((e) => ["wooden-barrel", "sun-jar"].includes(e.getAttribute("data-name"))).map((e) => [e.getAttribute("data-name"), r(e)]),
      };
    })()`);
    const { terrain, proj, pins, expect } = await loadMapTerrain();
    const outline = await evaluate(OUTLINE_ON_PAGE);
    const sceneBox = (r) => toScene(outline, expect, [r])[0];
    const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    // Sovereignty: the sea's name, and a dot for each far island and each entity of both archipelagos, are drawn.
    const drawn = await evaluate(`({ sea: [...document.querySelectorAll("text")].some((t) => t.textContent === "Biển Đông"), dots: document.querySelectorAll("svg circle").length })`);
    if (!drawn.sea) problems.push(`${c.id}: the sea's name "Biển Đông" is not drawn`);
    if (drawn.dots < 7 + 18 + 20) problems.push(`${c.id}: only ${drawn.dots} circles drawn: the far islands and the entities of Hoàng Sa and Trường Sa are not all there`);
    if (rects.names.length !== 4) problems.push(`${c.id}: ${rects.names.length} marker names on the page, 4 wanted`);
    if (rects.icons.length !== 2) problems.push(`${c.id}: ${rects.icons.length} icons on the page, 2 wanted`);
    for (const [n, page] of rects.names) {
      const b = sceneBox(page);
      if (terrain.island(b)) problems.push(`${c.id}: the name ${n} covers an island`);
      for (const [x, y] of pins) if (hit(b, { x0: x - 15, y0: y - 15, x1: x + 15, y1: y + 15 })) problems.push(`${c.id}: the name ${n} covers a pin`);
    }
    for (const [n, b] of rects.icons.map(([n, r]) => [n, sceneBox(r)])) if (terrain.land(b)) problems.push(`${c.id}: the icon ${n} stands on land (${[b.x0, b.y0, b.x1, b.y1].map(Math.round)})`);
    void proj;
  }
  if (c.mapClose) {
    await shot(composition, c.frames.at(-1));
    const drawn = await evaluate(`(() => {
      const names = [...document.querySelectorAll('[data-path^="markers."]')].map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute("data-path"), r.left, r.top, r.right, r.bottom]; });
      // The lines of moved names are the <line> elements with a 4 px stroke inside the map (the icons' tethers are 3 px).
      const lines = [...document.querySelectorAll("svg line")].filter((l) => l.getAttribute("stroke-width") === "4").map((l) => {
        const m = l.getScreenCTM();
        const pt = (x, y) => { const q = new DOMPoint(x, y).matrixTransform(m); return [q.x, q.y]; };
        return [...pt(+l.getAttribute("x1"), +l.getAttribute("y1")), ...pt(+l.getAttribute("x2"), +l.getAttribute("y2"))];
      });
      return { names, lines };
    })()`);
    if (drawn.names.length !== 3) problems.push(`${c.id}: ${drawn.names.length} marker names on the page, 3 wanted`);
    if (!drawn.lines.length) problems.push(`${c.id}: no line is drawn from a moved name to its pin, so the check proves nothing`);
    const hitsBox = ([x1, y1, x2, y2], [, l, t, r, b]) => {
      let t0 = 0, t1 = 1;
      for (const [p, q] of [[x1 - x2, x1 - l], [x2 - x1, r - x1], [y1 - y2, y1 - t], [y2 - y1, b - y1]]) {
        if (p === 0) { if (q < 0) return false; } else { const k = q / p; if (p < 0) t0 = Math.max(t0, k); else t1 = Math.min(t1, k); if (t0 > t1) return false; }
      }
      return true;
    };
    for (const [i, a] of drawn.names.entries()) {
      for (const b of drawn.names.slice(i + 1)) if (a[1] < b[3] && a[3] > b[1] && a[2] < b[4] && a[4] > b[2]) problems.push(`${c.id}: ${a[0]} and ${b[0]} cover one another`);
    }
    // A line ends inside its own name's box; it must touch no other name's box.
    for (const ln of drawn.lines) for (const n of drawn.names) {
      const own = ln[2] >= n[1] - 1 && ln[2] <= n[3] + 1 && ln[3] >= n[2] - 1 && ln[3] <= n[4] + 1;
      if (!own && hitsBox(ln, n)) problems.push(`${c.id}: a line from a pin crosses the name ${n[0]}`);
    }
  }
  if (c.mapLabels) {
    await shot(composition, c.frames.at(-1));
    const boxes = await evaluate(`[...document.querySelectorAll('[data-path^="markers."]')].map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute("data-path"), r.left, r.top, r.right, r.bottom]; })`);
    if (boxes.length < 3) problems.push(`${c.id}: only ${boxes.length} marker names on the page`);
    for (const [i, a] of boxes.entries()) {
      if (a[1] < 0 || a[3] > 1080 || a[2] < 0 || a[4] > 1920) problems.push(`${c.id}: ${a[0]} leaves the frame`);
      for (const b of boxes.slice(i + 1)) if (a[1] < b[3] && a[3] > b[1] && a[2] < b[4] && a[4] > b[2]) problems.push(`${c.id}: ${a[0]} and ${b[0]} cover one another`);
    }
  }
  if (c.ring) {
    const { png } = await shot(composition, c.frames.at(-1));
    void png;
    const ring = await evaluate(`(() => { const r = [...document.querySelectorAll('[data-box="mark"] path')].map((p) => p.getBoundingClientRect()); return r.length ? [Math.min(...r.map((x) => x.left)), Math.max(...r.map((x) => x.right))] : null; })()`);
    console.log(`ring extents ${JSON.stringify(ring)}`);
    if (!ring) problems.push(`${c.id}: no ring is drawn around the label`);
    else if (ring[0] < 60 || ring[1] > 1020) problems.push(`${c.id}: the ring reaches x ${Math.round(ring[0])} to ${Math.round(ring[1])}, outside the safe area 60 to 1020 (core/renderer/frame.ts)`);
  }
  if (c.soft) {
    for (const f of c.frames) {
      const { png } = await shot(composition, f);
      const lum = (x) => png.at(x, 90).reduce((a, v) => a + v, 0) / 3;
      let step = 0, left = 0, right = 0;
      for (let x = 1; x < 1080; x++) {
        step = Math.max(step, Math.abs(lum(x) - lum(x - 1)));
        if (lum(x) > 70 && lum(x) < 200) {
          if (x < 540) left++;
          else right++;
        }
      }
      if (lum(20) > 90) problems.push(`${c.id}: frame ${f}: the test line is not drawn outside the clearing, so the check proves nothing`);
      if (lum(540) < 200) problems.push(`${c.id}: frame ${f}: the line still shows in the middle of the clearing`);
      if (step > 16) problems.push(`${c.id}: frame ${f}: the line steps by ${Math.round(step)} levels between two pixels at the clearing's edge`);
      if (Math.min(left, right) < 80) problems.push(`${c.id}: frame ${f}: the line fades out over only ${Math.min(left, right)} px at the clearing's edge (at least 80 wanted)`);
    }
  }
  if (c.vietnam) {
    for (const f of c.frames) {
      const { png } = await shot(composition, f);
      const clip = await evaluate(`[...document.querySelectorAll('[data-box="art"][data-name="vietnam"]')].map((e) => e.getAttribute("clip-path"))`);
      if (!clip.length) problems.push(`${c.id}: frame ${f}: the picture of the country is not drawn`);
      if (clip.some(Boolean)) problems.push(`${c.id}: frame ${f}: the picture of the country is drawn through a clip (${clip.find(Boolean)}), which can cut off Hoàng Sa or Trường Sa (L-001)`);
      // Ink (the labels and dots of the archipelagos) in the first rows of the caption band, above the caption itself.
      let ink = 0;
      for (let y = 1195; y < 1290; y++) for (let x = 0; x < 1080; x++) if (png.at(x, y).every((v) => v < 110)) ink++;
      if (ink < 100) problems.push(`${c.id}: frame ${f}: nothing of the country's picture is drawn in the caption band (${ink} dark pixels), where Trường Sa lies`);
    }
  }
  if (c.keepOut) {
    const magenta = ([r, g, b]) => r > 200 && g < 60 && b > 200;
    let sawSteam = false;
    for (const f of c.frames) {
      const { png } = await shot(composition, f);
      const count = (x0, x1, y0, y1) => {
        let n = 0;
        for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (magenta(png.at(x, y))) n++;
        return n;
      };
      const white = (x0, x1, y0, y1) => {
        let n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (png.at(x, y).every((v) => v > 253)) n++;
        return n;
      };
      let pink = 0;
      for (let y = 430; y < 515; y++) for (let x = 300; x < 780; x++) {
        const [r, g, b] = png.at(x, y);
        if (r > 240 && b > 240 && g > 60 && g < 200) pink++;
      }
      sawSteam ||= pink > 0;
      const label = white(300, 780, 522, 588);
      if (label) problems.push(`${c.id}: frame ${f}: the steam reaches the label (${label} sampled pixels)`);
      // A label is a card that hides what is under it: the illustration is not cut away around it (a hole there cut the
      // border of a speech bubble next to a label).
      const card = await evaluate(`(() => { const e = document.querySelector('[data-path="test.label"]'); const r = e?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height] : null; })()`);
      if (!card) problems.push(`${c.id}: frame ${f}: the test label is not on the page`);
      else if (!magenta(png.at(Math.round(card[0] - 8), Math.round(card[1] + card[3] / 2)))) problems.push(`${c.id}: frame ${f}: the illustration is cut away around the label's card (no illustration 8 px from its edge)`);
      const band = count(0, 1080, 1230, 1570);
      const title = count(420, 660, 290, 380);
      if (band) problems.push(`${c.id}: frame ${f}: the illustration reaches into the caption band (${band} sampled pixels)`);
      if (title) problems.push(`${c.id}: frame ${f}: the illustration reaches into the title's box (${title} sampled pixels)`);
      if (f === c.frames.at(-1) && !sawSteam) problems.push(`${c.id}: the test steam is never drawn above the label, so the check proves nothing`);
      if (!count(0, 1080, 1000, 1180) || !count(0, 1080, 1630, 1740)) problems.push(`${c.id}: frame ${f}: the test illustration is not drawn around the band, so the check proves nothing`);
    }
  }
  if (c.clearing) await checkClearing(composition, c.frames);
  if (c.picture) await checkPictureBehindTitle(composition, c.frames);
  if (c.highlight) await checkHighlights(composition, c.frames);
  if (c.shadow) await checkShadow(composition, c.frames);
  if (c.clearingWord) await checkClearingWord(composition, 30, 75);
  if (c.inside) await checkInside(composition, { 100: "tb-batter", 190: "tb-filling" });
  console.log(`${c.id}: ${Math.round((Date.now() - started) / 1000)} s`);
}
await browser.close({ silent: true });
server.close();

// Q8: a raster illustration that cannot be loaded stops the render, naming the picture (broken-raster.tsx).
if (rasterHere) {
const brokenUrl = await bundle({ entryPoint: path.join(ROOT, "core/tests/broken-raster.tsx"), rootDir: ROOT });
const broken = await selectComposition({ serveUrl: brokenUrl, id: "BrokenRaster", inputProps: {} }).catch((e) => ({ error: e }));
const brokenError = broken.error ?? (await renderStill({ serveUrl: brokenUrl, composition: broken, frame: 0, output: path.join(tmp, "broken.png"), scale: 0.25 }).then(() => null, (e) => e));
if (!brokenError) problems.push("BrokenRaster: a raster illustration that could not be loaded rendered anyway, as an empty card");
else if (!String(brokenError.message ?? brokenError).includes('Illustration "missing-painting" could not be loaded')) problems.push(`BrokenRaster: the render stopped, but not with the picture's name: ${String(brokenError.message ?? brokenError).split("\n")[0]}`);

// The same video must come out as the same mp4 bytes whatever the number of tabs (and so of CPU threads): `vedee
// approve` fingerprints the file, so a file rendered on another machine must be the same file. Rendered through the
// command line on purpose, because remotion.config.ts (shared-memory capture off, one x264 thread) is what holds it.
const bytes = [1, 2].map((concurrency) => {
  const out = path.join(tmp, `bytes-${concurrency}.mp4`);
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(ROOT, "node_modules/@remotion/cli/remotion-cli.js"), "render", path.join(ROOT, "core/tests/title-styles.tsx"), "FullVideo", out, `--public-dir=${publicDir}`, `--concurrency=${concurrency}`, "--log=error"], { cwd: ROOT, encoding: "utf8" });
  console.log(`FullVideo as an mp4 with concurrency ${concurrency}: ${Math.round((Date.now() - started) / 1000)} s`);
  if (r.status !== 0) {
    problems.push(`mp4 bytes: the render with concurrency ${concurrency} failed: ${(r.stderr || r.stdout || "").split("\n").slice(-3).join(" ")}`);
    return null;
  }
  return crypto.createHash("sha256").update(fs.readFileSync(out)).digest("hex");
});
if (bytes.every(Boolean)) {
  console.log(`mp4 sha256: ${bytes.join(" and ")}`);
  if (bytes[0] !== bytes[1]) problems.push(`mp4 bytes: one render with concurrency 1 and one with concurrency 2 gave different files (${bytes[0].slice(0, 12)} and ${bytes[1].slice(0, 12)}); check remotion.config.ts`);
}
}

fs.rmSync(tmp, { recursive: true, force: true });
if (problems.length) {
  console.error(`render test failed:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
console.log(`render test passed${parts > 1 ? ` (part ${part} of ${parts})` : ""}: ${mine.map((c) => c.id).join(", ") || "no composition"}: every frame identical on repeat and in a parallel render, drawn in one layer, and everything moves${rasterHere ? "; a missing raster picture stops the render with its name, and the same mp4 comes out at any concurrency" : ""}`);
