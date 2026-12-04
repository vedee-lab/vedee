/* global process, Buffer */
// Machine checks for a raster illustration, whoever painted it: an image tool Vedee runs (push) or a satellite
// that hands it in with `vedee submit` (pull). docs/plan/providers.md, stage 2.
//
// The picture is read with the ffmpeg that comes with Remotion, not the system's, so the same file gives the same
// verdict on every machine. That ffmpeg reads PNG and JPEG (not WebP) and writes no raw pixels, so the picture is
// shrunk to a 64×64 PNG and that PNG is decoded here.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const remotionCli = () => path.join(path.dirname(require.resolve("@remotion/cli/package.json")), "remotion-cli.js");
const tool = (name, args) => spawnSync(process.execPath, [remotionCli(), name, ...args], { encoding: "buffer", timeout: 60000 });

/** The size a picture is shrunk to before its colours are measured. */
export const SAMPLE = 64;
/** What a raster illustration must meet. */
export const RASTER_RULES = {
  minSide: 1024,
  // Width over height, and how far from it a picture may be.
  aspects: { square: 1, tall: 9 / 16 },
  aspectTolerance: 0.02,
  // The band around the edge that must be the page colour, in sample pixels (3 of 64: about 5% of each side).
  border: 3,
  // Mean colour difference (CIE76 ΔE) allowed between that band and the page colour.
  maxBorderDeltaE: 8,
  // A picture whose middle barely varies in brightness shows nothing.
  minCentreSpread: 4,
};

const ACCEPTED = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8] };
/** "png", "jpg" or null, from the file's first bytes (the name may lie). */
export const imageFormat = (file) => {
  if (!fs.existsSync(file)) return null;
  const head = fs.readFileSync(file).subarray(0, 4);
  return Object.entries(ACCEPTED).find(([, sig]) => sig.every((b, i) => head[i] === b))?.[0] ?? null;
};

/** Decodes an 8-bit RGB, non-interlaced PNG (what ffmpeg writes with -pix_fmt rgb24) into its pixel bytes. */
export function decodeRgbPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let pos = 8;
  let width = 0;
  let height = 0;
  const data = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 2 || body[12] !== 0) throw new Error("only 8-bit RGB non-interlaced PNG is read here");
    } else if (type === "IDAT") data.push(body);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * 3;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= 3 ? out[y * stride + x - 3] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= 3 && y > 0 ? out[(y - 1) * stride + x - 3] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, pixels: out };
}

/** Width, height and a 64×64 RGB sample of a PNG or JPEG file, or { error }. */
export function readImage(file) {
  const format = imageFormat(file);
  if (!format) return { error: "not a PNG or JPEG file (WebP and other formats are not accepted)" };
  const probe = tool("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]);
  const [width, height] = probe.stdout.toString().trim().split(",").map(Number);
  if (probe.status !== 0 || !width || !height) return { error: "the picture could not be read" };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-raster-"));
  try {
    const small = path.join(tmp, "sample.png");
    const r = tool("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", `scale=${SAMPLE}:${SAMPLE}:flags=area`, "-pix_fmt", "rgb24", "-frames:v", "1", small]);
    if (r.status !== 0 || !fs.existsSync(small)) return { error: "the picture could not be read" };
    return { format, width, height, pixels: decodeRgbPng(fs.readFileSync(small)).pixels };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const hexRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`not a colour: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
};
/** sRGB (0–255) to CIE L*a*b* (D65). */
const lab = ([r, g, b]) => {
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const deltaE = (p, q) => Math.hypot(...lab(p).map((v, i) => v - lab(q)[i]));

/**
 * The checks on a picture already read: { width, height, pixels } with pixels a SAMPLE×SAMPLE RGB sample.
 * Returns the problems, in words an agent can act on; none means it passes.
 */
export function checkRasterPixels(name, img, { aspect = "square", paper }, rules = RASTER_RULES) {
  const problems = [];
  const { width, height, pixels } = img;
  if (Math.min(width, height) < rules.minSide) problems.push(`art "${name}": ${width}×${height} is too small; the shorter side must be at least ${rules.minSide} px`);
  const want = rules.aspects[aspect];
  if (Math.abs(width / height - want) / want > rules.aspectTolerance) problems.push(`art "${name}": ${width}×${height} is not ${aspect === "square" ? "square" : "9:16"}`);
  const at = (x, y) => [0, 1, 2].map((c) => pixels[(y * SAMPLE + x) * 3 + c]);
  const edge = [];
  const centre = [];
  for (let y = 0; y < SAMPLE; y++)
    for (let x = 0; x < SAMPLE; x++) {
      const b = rules.border;
      if (x < b || y < b || x >= SAMPLE - b || y >= SAMPLE - b) edge.push(at(x, y));
      if (x >= SAMPLE / 4 && x < (3 * SAMPLE) / 4 && y >= SAMPLE / 4 && y < (3 * SAMPLE) / 4) centre.push(at(x, y));
    }
  const mean = [0, 1, 2].map((c) => edge.reduce((s, p) => s + p[c], 0) / edge.length);
  const dE = deltaE(mean, hexRgb(paper));
  if (dE > rules.maxBorderDeltaE) problems.push(`art "${name}": the background at the edges is not the page colour ${paper} (difference ${dE.toFixed(1)}, at most ${rules.maxBorderDeltaE}); paint the subject on a plain flat ${paper} background with margin around it`);
  const luma = centre.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
  const avg = luma.reduce((s, v) => s + v, 0) / luma.length;
  const spread = Math.sqrt(luma.reduce((s, v) => s + (v - avg) ** 2, 0) / luma.length);
  // Empty: the middle is as flat as a blank page and of the page's colour. A subject of one flat colour is not.
  const centreMean = [0, 1, 2].map((c) => centre.reduce((s, p) => s + p[c], 0) / centre.length);
  if (spread < rules.minCentreSpread && deltaE(centreMean, hexRgb(paper)) <= rules.maxBorderDeltaE) problems.push(`art "${name}": the picture is empty: its middle is only the page colour`);
  return problems;
}

/** Reads a picture file and checks it. */
export function checkRasterImage(name, file, opts) {
  const img = readImage(file);
  if (img.error) return [`art "${name}": ${img.error}`];
  return checkRasterPixels(name, img, opts);
}
