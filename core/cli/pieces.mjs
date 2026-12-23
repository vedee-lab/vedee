/* global console, process */
// Rendering a video that has a 3D world of its own (core/renderer/world.tsx) in several browsers at once.
//
// Without a graphics card, all the tabs of one Chrome draw WebGL one after another in its single GPU process, so more tabs
// make such a video no faster. Several Chromes do. The video is cut into pieces of PIECE frames, each worker takes the
// next piece, and the pieces are joined without encoding them again. Where the cuts fall depends only on the length of
// the video, never on the machine or the number of workers, so the same project gives the same file (ADR 0030).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { channelPath, projectsPath } from "../pipeline/paths.mjs";
import { coreAliasOverride, coreRequire, fail } from "./context.mjs";

/** Frames in a piece: 5 s. Each piece builds the world again (a second or two), so not shorter. */
export const PIECE = 150;

/** [first, last] frame of each piece of the stretch, on the same grid whatever the stretch. */
export const piecesOf = (first, last) => {
  const pieces = [];
  for (let a = first; a <= last; ) {
    const b = Math.min(last, (Math.floor(a / PIECE) + 1) * PIECE - 1);
    pieces.push([a, b]);
    a = b + 1;
  }
  return pieces;
};

const codeIn = (dir) =>
  !fs.existsSync(dir)
    ? []
    : fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return e.name === "node_modules" || e.name === "work" || e.name === "out" || e.name === "media" ? [] : codeIn(p);
        return /\.[jt]sx?$/.test(e.name) ? [p] : [];
      });

/** Whether a project's own code, or its channel's, makes a 3D world. */
export const usesWorld = (workspace, id, channel) =>
  [projectsPath(workspace, id), channelPath(workspace, channel)].flatMap(codeIn).some((f) => /\bdefineWorld\b/.test(fs.readFileSync(f, "utf8")));

/** A draft draws every second frame, at half size: enough to judge a movement by, in a quarter of the pixels and half the time. */
const DRAFT = { step: 2, scale: 0.5 };

/** `--frames=a-b` from the command line, the only flag of Remotion's a render in pieces takes. */
export const framesFlag = (flags) => {
  let range = null;
  for (const f of flags) {
    const m = f.match(/^--frames=(\d+)-(\d+)$/);
    if (!m || Number(m[2]) < Number(m[1])) fail(`${f}: a project with a 3D world is rendered in pieces, which takes only --draft and --frames=<first>-<last>`);
    range = [Number(m[1]), Number(m[2])];
  }
  return range;
};

/** How many browsers at once: VEDEE_CONCURRENCY, or one for each processor up to four (a browser takes about 1 GB). */
const workersOf = () => Number(process.env.VEDEE_CONCURRENCY) || Math.max(1, Math.min(4, os.cpus().length));

const ffmpeg = (args) => {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error((r.stderr ?? "").trim().split("\n").pop() || `ffmpeg exited with ${r.status}`);
};

/** Renders composition "Video" of an entry file to `out`. Throws when a piece fails; leaves nothing half-made at `out`. */
export async function renderInPieces({ entry, publicDir, out, draft = false, range = null }) {
  const { bundle } = coreRequire("@remotion/bundler");
  const { ensureBrowser, openBrowser, renderFrames, renderMedia, selectComposition } = coreRequire("@remotion/renderer");
  // The Chrome that Remotion brings, unless VEDEE_BROWSER names another: without a graphics card the browser's own software
  // renderer draws the world, and builds of it differ several times in speed (docs/guide/world.md).
  const browserExecutable = process.env.VEDEE_BROWSER || null;
  const chromiumOptions = { gl: process.env.VEDEE_GL ?? null };
  await ensureBrowser({ browserExecutable, logLevel: "error" });
  const open = () => openBrowser("chrome", { browserExecutable, chromiumOptions, logLevel: "error" });
  const serveUrl = await bundle({ entryPoint: entry, publicDir, rspack: true, bundlerOverride: coreAliasOverride });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(path.dirname(out), ".pieces-"));
  const browsers = [];
  try {
    browsers.push(await open());
    const composition = await selectComposition({ serveUrl, id: "Video", inputProps: {}, puppeteerInstance: browsers[0], browserExecutable, chromiumOptions, logLevel: "error" });
    const [first, last] = range ? [draft ? range[0] - (range[0] % DRAFT.step) : range[0], Math.min(range[1], composition.durationInFrames - 1)] : [0, composition.durationInFrames - 1];
    if (first > last) throw new Error(`the video has ${composition.durationInFrames} frames`);
    const common = { serveUrl, composition, inputProps: {}, browserExecutable, chromiumOptions, logLevel: "error", overwrite: true };
    const todo = piecesOf(first, last).map(([a, b], i) => ({ frameRange: [a, b], file: path.join(tmp, `${String(i).padStart(4, "0")}.mp4`) }));
    const files = todo.map((p) => p.file);
    const wav = path.join(tmp, "sound.wav");
    const total = todo.length;
    let done = 0;
    const drawDraft = async (browser, { frameRange, file }) => {
      const dir = `${file}-frames`;
      await renderFrames({ ...common, puppeteerInstance: browser, frameRange, everyNthFrame: DRAFT.step, scale: DRAFT.scale, outputDir: dir, imageFormat: "jpeg", muted: true, concurrency: 1, onStart: () => {}, onFrameUpdate: () => {} });
      const names = fs.readdirSync(dir).filter((f) => f.endsWith(".jpeg")).sort();
      const list = path.join(dir, "list.txt");
      const seconds = DRAFT.step / composition.fps;
      fs.writeFileSync(list, names.map((f) => `file '${f}'\nduration ${seconds}`).join("\n"));
      ffmpeg(["-f", "concat", "-i", list, "-r", String(composition.fps / DRAFT.step), "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-frames:v", String(names.length), file]);
      fs.rmSync(dir, { recursive: true });
    };
    const drawFinal = (browser, { frameRange, file }) =>
      renderMedia({
        ...common,
        puppeteerInstance: browser,
        frameRange,
        outputLocation: file,
        codec: "h264",
        muted: true,
        imageFormat: "jpeg",
        concurrency: 1,
        // As remotion.config.ts sets for a whole render: the same frames give the same bytes on every machine.
        colorSpace: "default",
        disableSharedMemoryCapture: true,
        ffmpegOverride: ({ args }) => {
          const at = args.indexOf("libx264");
          return at < 0 ? args : [...args.slice(0, at + 1), "-threads", "1", ...args.slice(at + 1)];
        },
      });
    const worker = async (browser) => {
      for (let p = todo.shift(); p; p = todo.shift()) {
        await (draft ? drawDraft : drawFinal)(browser, p);
        console.log(`  piece ${++done} of ${total}`);
      }
    };
    const count = Math.min(workersOf(), total);
    while (browsers.length < count) browsers.push(await open());
    // The sound is made once for the whole stretch: joined sound would click at every cut. No picture is drawn for it.
    const sound = renderMedia({ ...common, puppeteerInstance: browsers[0], frameRange: [first, last], outputLocation: wav, codec: "wav", concurrency: 1 });
    // Every worker is waited for, so none is still writing when the folder goes.
    const failed = (await Promise.allSettled([sound, ...browsers.map(worker)])).find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    const list = path.join(tmp, "list.txt");
    fs.writeFileSync(list, files.map((f) => `file '${path.basename(f)}'`).join("\n"));
    const joined = path.join(tmp, "joined.mp4");
    ffmpeg(["-f", "concat", "-i", list, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-threads", "1", "-movflags", "+faststart", joined]);
    fs.renameSync(joined, out);
    return last - first + 1;
  } finally {
    await Promise.allSettled(browsers.map((b) => b.close({ silent: true })));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
