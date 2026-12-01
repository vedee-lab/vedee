import laws from "../../laws.json";
import { FRAME } from "../frame";

// The motion library (stage D, owner approved the eight effects 29/11/2026): pure math, one function per effect.
// Every value is a function of its inputs (a frame's time, a seed), only 2D translation and scaling, no rotation, no
// blur. The numbers a law sets are read from L-008's `tolerance` and nothing else decides them; the rest are drawing
// constants, named here. The components that draw with these are in this folder (`*.tsx`).

/** One number of law L-008 (`calm-motion`): no fallback, a missing field is a broken law file. */
const calm = (key: string): number => {
  const law = laws.laws.find((l) => l.group === "calm-motion");
  const v = (law?.tolerance as Record<string, unknown> | undefined)?.[key];
  if (typeof v !== "number") throw new Error(`law calm-motion (L-008): tolerance.${key} is missing`);
  return v;
};

/** Follow-through may go past where a thing stops by this share of its way (L-008 `overshoot`), once. */
export const OVERSHOOT = calm("overshoot");
/** The camera, and so parallax, moves a scene by at most this share of the frame (L-008 `cameraScale`). */
export const CAMERA_SHARE = calm("cameraScale");

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const inOut = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
/** A random number in [0, 1) from a seed: the same on every render. */
export const rnd = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---- follow-through ------------------------------------------------------------------------------------------------

/** The share of the move after which a thing has arrived and only its overshoot is left. */
export const FOLLOW_ARRIVES = 0.9;

/**
 * Follow-through: 0 to 1 along a move, p = 0 to 1. A thing eases to its end by FOLLOW_ARRIVES of the way, goes past
 * it by at most OVERSHOOT of the distance and comes back to rest at p = 1: once, no repeat. Not a bounce (owner, 28/11/2026).
 */
export const followThrough = (p: number): number => {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  if (p <= FOLLOW_ARRIVES) return inOut(p / FOLLOW_ARRIVES);
  return 1 + OVERSHOOT * Math.sin(Math.PI * ((p - FOLLOW_ARRIVES) / (1 - FOLLOW_ARRIVES)));
};

/** A coordinate moved from `a` to `b` by follow-through. */
export const followThroughTo = (a: number, b: number, p: number) => a + (b - a) * followThrough(p);

// ---- depth tint ----------------------------------------------------------------------------------------------------

/** How small the farthest thing (depth 1) is drawn, next to the nearest (depth 0). */
export const DEPTH_FAR_SCALE = 0.4;

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** A colour a share `t` of the way from `a` to `b`, both "#rrggbb" (from the theme), as "rgb(r,g,b)". */
export const mixColor = (a: string, b: string, t: number): string => {
  const [x, y] = [hex(a), hex(b)];
  return `rgb(${Math.round(lerp(x[0], y[0], t))},${Math.round(lerp(x[1], y[1], t))},${Math.round(lerp(x[2], y[2], t))})`;
};
/** A colour as it looks at `depth` (0 near, 1 far): at 0 itself, at 1 the paper; far things pale toward the paper. */
export const depthTint = (color: string, paper: string, depth: number): string => mixColor(color, paper, clamp01(depth));
/** The scale of a thing at `depth`: 1 near, DEPTH_FAR_SCALE far. */
export const depthScale = (depth: number) => lerp(1, DEPTH_FAR_SCALE, clamp01(depth));

// ---- parallax ------------------------------------------------------------------------------------------------------

/** The camera of a parallax scene: each part from -1 to 1, a share of the largest move the camera may make. */
export type ParallaxCamera = { x: number; y: number; zoom: number };
/** A slow camera that glides one way and back every `period` seconds, with a little height and breath. */
export const parallaxCamera = (t: number, period: number, phase = 0): ParallaxCamera => {
  const a = (2 * Math.PI * t) / period + phase;
  return { x: -Math.sin(a), y: 0.45 * Math.sin(a + 1), zoom: 0.25 * Math.sin(a - 1.2) };
};
export type LayerView = { tx: number; ty: number; scale: number };
/**
 * Where a layer at `depth` (0 = the far backdrop, which hardly moves; 1 = the nearest, which moves most) is put by
 * `camera`: a translation about the frame's centre and a scale. No part of it is more than L-008's `cameraScale` of
 * the frame (the camera of a scene may not move further): the camera's parts are cut to ±1 first, so a wrong value cannot get past.
 */
export const parallaxView = (camera: ParallaxCamera, depth: number): LayerView => {
  const k = clamp01(depth);
  const c = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    tx: c(camera.x) * k * CAMERA_SHARE * FRAME.width,
    ty: c(camera.y) * k * CAMERA_SHARE * FRAME.height,
    scale: 1 + c(camera.zoom) * k * CAMERA_SHARE,
  };
};
/** The SVG transform of a layer's view: scale about the frame's centre, then the move. */
export const layerTransform = (v: LayerView) =>
  `translate(${(FRAME.width / 2 + v.tx).toFixed(2)} ${(FRAME.height / 2 + v.ty).toFixed(2)}) scale(${v.scale.toFixed(4)}) translate(${-FRAME.width / 2} ${-FRAME.height / 2})`;

// ---- ambient -------------------------------------------------------------------------------------------------------

/** Where a thing is in its cycle, 0 to 1: its own period and a seeded offset, so two of a kind are never in step. */
export const cycle = (t: number, period: number, seed: number) => (((t / period + rnd(seed)) % 1) + 1) % 1;

export type Wisp = { dx: number; dy: number; scale: number; opacity: number };
/** The `i`-th of a thread of steam rising 150·scale px in 2.4–4 s, swaying a little, widening, fading in and out. */
export const steamWisp = (t: number, seed: number, i: number, n: number, scale = 0.9): Wisp => {
  const phase = cycle(t, 2.4 + rnd(seed * 3 + i) * 1.6, seed * 7 + i);
  return {
    dx: (i - (n - 1) / 2) * 26 * scale + Math.sin((t * 1.2 + i) * 1.7 + seed) * 9,
    dy: -phase * 150 * scale,
    scale: scale * (0.8 + phase * 0.6),
    opacity: 0.9 * Math.sin(Math.PI * phase),
  };
};
export type Puffy = { dx: number; dy: number; r: number; opacity: number };
/** The `i`-th of `n` smoke discs, one cycle in 5 s: rises 330 px, drifts sideways, grows from 14 to 52 px, fades in and out. */
export const smokeDisc = (t: number, i: number, n: number): Puffy => {
  const phase = (((t / 5 + i / n) % 1) + 1) % 1;
  return { dx: Math.sin(phase * 5 + i) * 26 + phase * 60, dy: -phase * 330, r: lerp(14, 52, phase), opacity: 0.5 * Math.sin(Math.PI * phase) };
};
/** A sparkle: its size 0 to 1.7 over a short flash at the start of a 3–5 s cycle, then nothing. */
export const sparkleSize = (t: number, seed: number): number => {
  const phase = cycle(t, 3 + rnd(seed) * 2, seed + 5);
  return phase < 0.3 ? Math.sin((phase / 0.3) * Math.PI) * (0.9 + rnd(seed + 9) * 0.8) : 0;
};
/** A breath: a size that swells and falls by `amount` (≤ 4% is faint enough to feel and not to see). */
export const breathe = (t: number, amount = 0.04, rate = 1.6) => 1 + amount * Math.sin(t * rate);

// ---- cast shadow ---------------------------------------------------------------------------------------------------

/** Which way the light leans, -1 to 1, drifting slowly (the sun moves across about 11 s). */
export const sunLean = (t: number) => 0.8 * Math.sin(t * 0.55 - 0.6);
/** The ellipse of the shadow of a thing `height` px above the floor (of at most `maxHeight`), on a floor line `floorY`. */
export const castShadow = (x: number, height: number, maxHeight: number, width: number, sun: number, floorY: number) => {
  const near = 1 - clamp01(height / maxHeight); // 1 on the floor, 0 at the top of a hop
  return { cx: x + sun * height * 0.9, cy: floorY + 12, rx: width * (0.55 + 0.45 * near), ry: width * 0.16 * (0.6 + 0.4 * near), opacity: 0.12 + 0.2 * near };
};
/**
 * The flat shadow under a picture standing still, from the box it draws (not the square it is drawn in): centred under
 * it, its centre at most a quarter of the picture's height below the picture's bottom (10 px for most), as wide as half
 * the picture. A spot scene's shadow at a fixed place stood far below a small dipping bowl drawn in the middle of its
 * square (#173); from the drawn box it stays at the picture's foot whatever its size.
 */
export const groundShadow = (box: { left: number; top: number; right: number; bottom: number }) => {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const rx = Math.max(6, w * 0.5);
  return { cx: (box.left + box.right) / 2, cy: box.bottom + Math.min(10, h * 0.25), rx, ry: Math.max(3, rx * 0.075) };
};
/** A long shadow of something standing on the floor: a four-point polygon, foot fixed, tip leaning with the sun. */
export const longShadow = (left: number, right: number, floorY: number, length: number, drop: number, sun: number): [number, number][] => [
  [left, floorY + 12],
  [right, floorY + 12],
  [right + sun * length, floorY + 12 + drop],
  [left + sun * length, floorY + 12 + drop],
];

// ---- anticipation and squash-stretch -------------------------------------------------------------------------------

/** How far a thing draws back before it goes, as a share of its way. */
export const ANTICIPATION = 0.02;
/** How much a falling thing stretches along its fall, and squashes on landing, about its base. */
export const STRETCH = 0.06;
export const SQUASH = 0.04;
/** A glide that first draws back by ANTICIPATION of its way, once, then eases to the end (0 to 1 for p = 0 to 1). */
export const anticipate = (p: number): number => {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  if (p < 0.18) return -ANTICIPATION * Math.sin((p / 0.18) * Math.PI * 0.5);
  if (p < 0.3) return -ANTICIPATION * Math.cos(((p - 0.18) / 0.12) * Math.PI * 0.5);
  return inOut((p - 0.3) / 0.7);
};
export type Scale2 = { sx: number; sy: number };
/** The stretch of a thing `d` seconds into a fall of `fall` seconds (grows to STRETCH as it speeds up), 1 at rest. */
export const fallStretch = (d: number, fall: number): Scale2 => {
  const q = clamp01(d / fall);
  const v = Math.sin(Math.PI * q) * 0.5 + q * q * 0.5;
  return { sx: 1 - (STRETCH / 2) * v, sy: 1 + STRETCH * v };
};
/** The squash `r` (0 to 1) of the way through the settle after landing: down by SQUASH and back to shape, once. */
export const landSquash = (r: number): Scale2 => {
  const x = clamp01(r);
  const k = Math.sin(Math.PI * x) * (1 - x * 0.2);
  return { sx: 1 + SQUASH * k, sy: 1 - SQUASH * k };
};
/** A falling thing: y share (0 start, 1 landed) and its scale, `d` seconds after it was let go; falls for `fall` s, settles for `settle` s. */
export const dropAndLand = (d: number, fall: number, settle = 0.55): { y: number } & Scale2 => {
  if (d <= 0) return { y: 0, sx: 1, sy: 1 };
  if (d < fall) return { y: (d / fall) ** 2, ...fallStretch(d, fall) };
  return { y: 1, ...landSquash((d - fall) / settle) };
};

// ---- impact puff ---------------------------------------------------------------------------------------------------

/** How long a puff of dust lasts, in seconds, and how many discs leave the contact point. */
export const PUFF_SECONDS = 0.9;
export const PUFF_DISCS = 6;
export type PuffDisc = { dx: number; dy: number; rx: number; ry: number; fill: number; stroke: number };
/** The discs of a puff `s` seconds after the impact (none before it or after PUFF_SECONDS); positions from the seed. */
export const impactPuff = (s: number, seed: number, n = PUFF_DISCS): PuffDisc[] => {
  if (s < 0 || s > PUFF_SECONDS) return [];
  const p = s / PUFF_SECONDS;
  return Array.from({ length: n }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const reach = 40 + rnd(seed + i * 3) * 70;
    const r = lerp(9, 22 + rnd(seed + i) * 12, p);
    return { dx: side * reach * (0.3 + p * 0.7), dy: -8 - p * (12 + rnd(seed + i * 5) * 20), rx: r, ry: r * 0.7, fill: 0.9 * (1 - p) ** 1.4, stroke: 0.4 * (1 - p) };
  });
};

// ---- trail follow --------------------------------------------------------------------------------------------------

export type Point = { x: number; y: number };
export type Bead = Point & { k: number; head: number };
/**
 * A chain of `n` beads following a leader: bead k is where the leader was `k·delay` seconds ago, so the chain bends
 * along the leader's own path. `head` is 1 at the leader and falls toward 0 at the tail (size and colour follow it).
 */
export const trailBeads = (lead: (t: number) => Point, t: number, n: number, delay: number): Bead[] =>
  Array.from({ length: n }, (_, k) => ({ ...lead(t - k * delay), k, head: 1 - k / n }));
/** The leader's path over the last `span` seconds, `n` points, for a faint guide line. */
export const trailPath = (lead: (t: number) => Point, t: number, span: number, n = 60): Point[] => Array.from({ length: n }, (_, i) => lead(t - span + (i / (n - 1)) * span));

// ---- water reflection ----------------------------------------------------------------------------------------------

export const REFLECT_BANDS = 9;
export const REFLECT_BAND_HEIGHT = 60;
/** Sideways shift of band `b` of the reflection at time `t`: a small sine that grows with depth below the waterline. */
export const rippleShift = (t: number, b: number) => Math.sin(t * 2.2 + b * 0.9) * (3 + b * 1.2);
/** How strong band `b` of `bands` of a reflection is, from a share `alpha` at the waterline fading to 60% of it at the bottom. */
export const reflectionAlpha = (b: number, bands: number, alpha = 0.32) => alpha * (1 - (b / bands) * 0.6);
/** The SVG transform that mirrors drawing about the waterline `y` (a flip: a negative vertical scale, no rotation). */
export const mirrorTransform = (y: number) => `translate(0 ${2 * y}) scale(1 -1)`;
