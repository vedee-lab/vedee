// The plan of an `open-stage` scene (ADR 0035): actors that move freely, a camera inside the scene, small matter
// (steam, grains, crumbs) and words, all given as data by the storyboard. Plain JavaScript with no React or Remotion so
// that Node (the checks, the tests) and the Remotion bundle run the same code; types are in open.d.mts. Everything here
// is a pure function of its arguments: a frame is a function of its number.
//
// Coordinates are the frame's (1080 x 1920). An actor is an illustration's 400-unit box, placed by its centre. An actor
// `on` another one is placed in that one's own box, from its centre, and goes wherever it goes.

import { findCue } from "../schedule.mjs";

/** What can change in an actor, and where it stands when the scene does not say. */
export const REST = { x: 540, y: 830, s: 1, r: 0, k: 1, o: 1, show: 1 };
const REST_ON = { ...REST, x: 0, y: 0 };
export const CHANNELS = Object.keys(REST);
/** Where the camera looks when the scene does not say; that point is drawn at the same place of the frame. */
export const VIEW = { x: 540, y: 830, zoom: 1 };
/** Where the caption band begins: a thing below this row is not what the scene shows. */
export const FLOOR = 1340;
/** A place's name begins with this: a picture of the whole frame, not of a 400-unit box. */
export const PLACE_PREFIX = "place-";
/** How long one place takes to turn into the next (another room, the same yard at night), in frames. */
export const PLACE_FRAMES = 30;
/** A move's length when it gives none, in frames. */
export const MOVE_FRAMES = 18;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const BACK = 0.9; // an overshoot of 3%, law L-008's `overshoot`
/** How a move goes from its start to its end. */
export const EASES = {
  /** Leaves at once and settles slowly. */
  soft: (t) => 1 - (1 - t) ** 3,
  /** Starts and stops gently. */
  glide: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  /** Gathers speed and stops dead: something falling, something snatched. */
  fall: (t) => t * t,
  /** Nearly there at once. */
  snap: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  /** Passes its end a little and comes back. */
  settle: (t) => 1 + (BACK + 1) * (t - 1) ** 3 + BACK * (t - 1) ** 2,
  linear: (t) => t,
};

/** What an actor does on its own while it stands: how far (its unit) and how long one round takes, in seconds. */
export const LIVES = {
  tremble: { amount: 3, every: 0.12 },
  float: { amount: 10, every: 3 },
  sway: { amount: 3, every: 2.6 },
  breathe: { amount: 0.03, every: 2.4 },
  hop: { amount: 10, every: 0.5 },
};
const LIFE_IN = 8;

/** Small matter: how big a piece is, how long it lives (frames). */
export const MATTER = {
  puff: { size: 34, frames: 40 },
  bubble: { size: 11, frames: 26 },
  grain: { size: 11, frames: 24 },
  crumb: { size: 13, frames: 26 },
  spark: { size: 6, frames: 24 },
  drop: { size: 13, frames: 22 },
};

/** A number from 0 to 1 that depends only on its arguments. */
const chance = (seed, i, what) => {
  let h = 2166136261 ^ (seed * 374761393 + i * 668265263 + what * 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

const valueOf = (tracks, rest, frame) => {
  let i = tracks.length - 1;
  while (i >= 0 && frame < tracks[i].start) i--;
  if (i < 0) return rest;
  const t = tracks[i];
  const p = clamp01((frame - t.start) / (t.end - t.start));
  const e = p >= 1 ? 1 : EASES[t.ease](p);
  // A scale or a zoom changes by proportion, so a long way in does not rush at its start.
  const v = t.ratio && t.from > 0 && t.to > 0 ? t.from * (t.to / t.from) ** e : t.from + (t.to - t.from) * e;
  return v + (t.bow ? t.bow * 4 * e * (1 - e) : 0);
};

/**
 * The plan of a scene: when everything starts and ends. `cueOf(at)` gives the frame of a cue, relative to the scene.
 * Moves are played in the order they start; a move that starts while another still runs takes over from where it is.
 */
export const planOpen = (props, cueOf) => {
  const when = (m) => Math.max(0, Math.round((m.at ? cueOf(m.at) : 0) + (m.delay ?? 0)));
  const actors = (props.actors ?? []).map((a) => {
    const rest = Object.fromEntries(CHANNELS.map((c) => [c, a[c] ?? (a.on ? REST_ON : REST)[c]]));
    return { ...a, rest, tracks: Object.fromEntries(CHANNELS.map((c) => [c, []])) };
  });
  const byName = new Map(actors.map((a) => [a.name, a]));
  const moves = [];
  for (const m of props.moves ?? [])
    (m.who ?? []).forEach((name, i) => {
      const start = when(m) + i * (m.stagger ?? 0);
      moves.push({ m, name, start, end: start + Math.max(1, m.frames ?? MOVE_FRAMES) });
    });
  moves.sort((a, b) => a.start - b.start);
  for (const { m, name, start, end } of moves) {
    const a = byName.get(name);
    if (!a) throw new RangeError(`open-stage: a move names "${name}", which is not one of the actors`);
    const at = (c) => valueOf(a.tracks[c], a.rest[c], start);
    // A bend bows the way from one place to the next, to the left of it as it goes (px at its middle).
    const from = { x: at("x"), y: at("y") };
    const [dx, dy] = [(m.x ?? from.x) - from.x, (m.y ?? from.y) - from.y];
    const far = Math.hypot(dx, dy);
    const bow = m.bend && far > 0 ? { x: (dy / far) * m.bend, y: (-dx / far) * m.bend } : { x: 0, y: 0 };
    for (const c of CHANNELS) {
      if (m[c] === undefined && !((c === "x" || c === "y") && bow[c])) continue;
      a.tracks[c].push({ start, end, ease: m.ease ?? "glide", from: at(c), to: m[c] ?? from[c], ratio: c === "s", bow: bow[c] ?? 0 });
    }
  }
  const camera = { x: [], y: [], zoom: [] };
  for (const m of [...(props.camera ?? [])].map((c) => ({ c, start: when(c) })).sort((a, b) => a.start - b.start))
    for (const c of ["x", "y", "zoom"])
      if (m.c[c] !== undefined) camera[c].push({ start: m.start, end: m.start + Math.max(1, m.c.frames ?? 30), ease: m.c.ease ?? "glide", from: valueOf(camera[c], VIEW[c], m.start), to: m.c[c], ratio: c === "zoom" });
  const life = (props.life ?? []).map((l) => ({ ...LIVES[l.kind], ...l, start: when(l), end: l.until ? Math.round(cueOf(l.until)) : Infinity }));
  const emit = (props.emit ?? []).map((e, seed) => {
    const start = when(e);
    const d = MATTER[e.kind];
    return { ...d, w: 0, h: 0, dx: 0, dy: 0, spread: 0, gravity: 0, count: 12, ...e, seed: seed + 1, start, end: e.until ? Math.max(start + 1, Math.round(cueOf(e.until))) : start + (e.over ?? 4) };
  });
  const words = (props.words ?? []).map((w) => ({ ...w, start: w.at ? cueOf(w.at) : 0, end: w.until ? cueOf(w.until) : null }));
  const places = (props.places ?? [])
    .map((p) => ({ art: p.art, start: when(p), end: when(p) + (p.frames ?? PLACE_FRAMES) }))
    .sort((a, b) => a.start - b.start);
  return { places, actors, moves: moves.map(({ name, start, end }) => ({ name, start, end })), camera, life, emit, words };
};

/** The plan of a scheduled scene, cued on the words of its slot. */
export const openPlanOf = (slot) => planOpen(slot.spec.props ?? {}, (at) => findCue(slot, at));

/**
 * Where the camera is at `frame`. It never looks past the place it is in: whatever it is asked for, the place covers the
 * whole frame, and moves with the things that stand in it.
 */
export const cameraAt = (plan, frame) => {
  const zoom = Math.max(1, valueOf(plan.camera.zoom, VIEW.zoom, frame));
  const within = (v, centre, size) => Math.min(size - (size - centre) / zoom, Math.max(centre / zoom, v));
  return { x: within(valueOf(plan.camera.x, VIEW.x, frame), VIEW.x, 1080), y: within(valueOf(plan.camera.y, VIEW.y, frame), VIEW.y, 1920), zoom };
};

/** The places to draw at `frame`, back to front, each with how much of it is there. What the last one covers is left out. */
export const placesAt = (plan, frame) => {
  const shown = plan.places.map((p, i) => ({ i, art: p.art, o: i === 0 ? 1 : clamp01((frame - p.start) / (p.end - p.start)) })).filter((p) => p.o > 0);
  return shown.slice(Math.max(0, shown.findLastIndex((p) => p.o >= 1)));
};

/** Every actor's own place at `frame`, by name: its channels with what it does on its own added. */
export const posesAt = (plan, frame, fps = 30) =>
  new Map(
    plan.actors.map((a) => {
      const p = Object.fromEntries(CHANNELS.map((c) => [c, valueOf(a.tracks[c], a.rest[c], frame)]));
      for (const l of plan.life) {
        if (!l.who.includes(a.name) || frame < l.start || frame >= l.end + LIFE_IN) continue;
        const on = clamp01((frame - l.start) / LIFE_IN) * (1 - clamp01((frame - l.end) / LIFE_IN));
        const turn = (2 * Math.PI * (frame - l.start)) / fps / l.every + l.who.indexOf(a.name) * 1.3;
        const v = l.amount * on * Math.sin(turn);
        if (l.kind === "tremble") [p.x, p.y] = [p.x + v, p.y + l.amount * on * 0.6 * Math.sin(turn * 1.7 + 1)];
        else if (l.kind === "float") p.y += v;
        else if (l.kind === "sway") p.r += v;
        else if (l.kind === "breathe") p.s *= 1 + v;
        else if (l.kind === "hop") p.y -= Math.abs(v);
      }
      return [a.name, { ...p, o: clamp01(p.o), show: clamp01(p.show) }];
    }),
  );

const n = (v) => Number(v.toFixed(3));
/** The SVG transform of an actor's own place. `k` stretches it upwards and thins it (or the other way under 1). */
const ownTransform = (p) => `translate(${n(p.x)} ${n(p.y)}) rotate(${n(p.r)}) scale(${n(p.s / Math.sqrt(p.k))} ${n(p.s * Math.sqrt(p.k))})`;

/** An actor's transform and opacity through everything it stands on, without the camera. */
export const placeOf = (plan, poses, name) => {
  const chain = [];
  for (let at = name; at !== undefined && chain.length <= plan.actors.length; at = plan.actors.find((a) => a.name === at)?.on) chain.unshift(at);
  return { transform: chain.map((c) => ownTransform(poses.get(c))).join(" "), o: chain.reduce((o, c) => o * poses.get(c).o, 1) };
};

/** The camera as an SVG transform. */
export const cameraTransform = (c) => `translate(${VIEW.x} ${VIEW.y}) scale(${n(c.zoom)}) translate(${n(-c.x)} ${n(-c.y)})`;

/** The pieces of one source of matter at `frame`: { i, x, y, t (0 to 1 of its life), size, turn }. */
export const piecesAt = (e, frame) => {
  const out = [];
  for (let i = 0; i < e.count; i++) {
    const born = e.start + ((i + chance(e.seed, i, 1) * 0.8) / e.count) * (e.end - e.start);
    const t = (frame - born) / e.frames;
    if (t < 0 || t >= 1) continue;
    const side = (chance(e.seed, i, 2) - 0.5) * 2;
    const lift = (chance(e.seed, i, 3) - 0.5) * 2;
    out.push({
      i,
      x: n(e.x + (chance(e.seed, i, 4) - 0.5) * e.w + (e.dx + side * e.spread) * t),
      y: n(e.y + (chance(e.seed, i, 5) - 0.5) * e.h + (e.dy + lift * e.spread * 0.5) * t + e.gravity * t * t),
      t,
      size: n(e.size * (0.65 + 0.7 * chance(e.seed, i, 6))),
      turn: n(chance(e.seed, i, 7) * 360 + side * 220 * t),
    });
  }
  return out;
};

/** The box an actor takes in the frame at `frame`, camera included (a rotation counts as the circle around it). */
export const boxOf = (plan, frame, name) => {
  const poses = posesAt(plan, frame);
  const chain = [];
  for (let at = name; at !== undefined && chain.length <= plan.actors.length; at = plan.actors.find((a) => a.name === at)?.on) chain.unshift(at);
  let [x, y, s, r] = [0, 0, 1, 0];
  let o = 1;
  for (const c of chain) {
    const p = poses.get(c);
    const a = (r * Math.PI) / 180;
    [x, y] = [x + s * (p.x * Math.cos(a) - p.y * Math.sin(a)), y + s * (p.x * Math.sin(a) + p.y * Math.cos(a))];
    s *= p.s;
    r += p.r;
    o *= p.o;
  }
  const cam = cameraAt(plan, frame);
  const half = 200 * s * cam.zoom;
  const [cx, cy] = [VIEW.x + (x - cam.x) * cam.zoom, VIEW.y + (y - cam.y) * cam.zoom];
  return { left: cx - half, top: cy - half, right: cx + half, bottom: cy + half, o: o * (poses.get(name).show > 0 ? 1 : 0) };
};
/** Whether an actor can be seen at `frame`: not faded out, some of it on the stage above the captions. */
export const seenAt = (plan, frame, name) => {
  const b = boxOf(plan, frame, name);
  return b.o > 0.3 && b.right > 40 && b.left < 1040 && b.bottom > 40 && b.top < FLOOR;
};
