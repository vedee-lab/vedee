// The plan of a `tableau` scene (docs/plan/animation.md): where each actor stands in each step, when it moves, what it
// sounds like. Plain JavaScript with no React or Remotion so that Node (checks, tests) and the Remotion bundle run the
// same code; types are in plan.d.mts. Everything here is a pure function of its arguments: no randomness, no clock, so
// the same props and cues give the same plan on every run, and a frame is a function of its number.
//
// Coordinates are the frame's (1080 x 1920). A slot is the centre of an actor and its scale; an actor drawn at its
// nominal `size` (a square, 260 for an illustration) times `s` stays whole inside the area it was laid out in.

import { findCue } from "../schedule.mjs";
/** The safe area of the frame (frame.ts SAFE_AREA; actors.test.mjs checks they are the same). */
export const SAFE = { left: 60, top: 200, right: 1020, bottom: 1180 };

/**
 * Where a tableau's hero row, labels and heap sit unless the scene's props say otherwise (`anchor`): the rhythm and
 * the places of the tableau approved on 28/11/2026. One place for these numbers; a scene changes them per scene, not here.
 */
export const DEFAULT_ANCHOR = { heroY: 760, labelY: 905, scale: 1.7, gap: 30, closeGap: 15, heap: { y: 975, s: 0.12 } };


/** Where actors may start when the scene has a title (y 230, 110 across) above them. */
export const BELOW_TITLE = 400;

/** The area actors stand in for a scene's props: the safe area, below the title when there is one. */
export const areaOf = (props) => (props.title ? { ...SAFE, top: BELOW_TITLE } : SAFE);

/** Most actors on screen at once in a tableau (the check and the renderer's budget). */
export const MAX_ON_SCREEN = 40;

/** Most actors a layout holds (hero is 5; the doc's 3 was settled after S1). `rows` is up to 3 rows of 14. */
export const LAYOUT_MAX = { hero: 5, row: 14, rows: 42, grid: 40, pile: 24, stack: 20 };

/**
 * The moves: frames a move takes (at 30 fps, before the video's feel stretches it), the frames its opacity takes when
 * that is shorter, and the sound it ends on. The rhythm is the approved tableau's (28/11/2026): fade 8, vanish 10, slide 14,
 * and a pop that grows for 20 frames while its opacity comes in over the first 4. Nothing overshoots or bounces.
 */
export const MOVES = {
  pop: { frames: 20, fade: 4, sound: "pop" },
  slide: { frames: 14, sound: "whoosh" },
  drop: { frames: 20, sound: "tick" },
  fade: { frames: 8, sound: "tick" },
  recolor: { frames: 14, sound: "ding" },
  vanish: { frames: 10, sound: "whoosh" },
};

/** Frames after a vanish begins at which the rest of the row closes up, and a ghost's slot starts to show. */
const CLOSE_DELAY = 8;
const GHOST_DELAY = 4;
/** Frames a step's labels take to come in, and to go out when the next step begins. */
const LABEL_IN = 10;
const LABEL_OUT = 6;
/** Frames the actors named by a step's `out` take to leave. */
const OUT_FRAMES = 8;

const MAX_STAGGER = 6;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const NOMINAL = 260;
const round = (v) => Math.round(v * 100) / 100;
// A scale is rounded down, so that rounding never pushes an actor past the edge of its cell.
const floorScale = (v) => Math.floor(v * 1000) / 1000;

const need = (cond, msg) => {
  if (!cond) throw new RangeError(msg);
};

/**
 * Where `n` actors stand in a layout, inside `area`: an array of { x, y, s }, the centre of each actor and its scale.
 * `size` is the side of an actor's square at scale 1; `s` shrinks an actor until it fits its cell, and never exceeds 1.
 * `split` is how many actors a row of `rows` holds (default: two rows). An n above the layout's maximum throws.
 */
export const layoutSlots = (layout, n, { area = SAFE, size = NOMINAL, split, cy: rowY, scale, gap = 0 } = {}) => {
  const max = LAYOUT_MAX[layout];
  need(max !== undefined, `unknown layout "${layout}"`);
  need(Number.isInteger(n) && n >= 1 && n <= max, `layout "${layout}" holds 1 to ${max} actors, not ${n}`);
  const w = area.right - area.left;
  const h = area.bottom - area.top;
  const cx = (area.left + area.right) / 2;
  const cy = rowY ?? (area.top + area.bottom) / 2;
  const fit = (cellW, cellH) => floorScale(Math.min(1, cellW / size, cellH / size));
  const slot = (x, y, s) => ({ x: round(x), y: round(y), s });

  if (layout === "hero" || layout === "row") {
    // One row, centred; a hero is the same row with room for one to three large actors. With `scale` the actors are
    // that large (and `gap` apart) as far as the area allows, and the row stays centred on x.
    if (scale !== undefined) {
      const cell = Math.min(size * Math.min(scale, 4) + gap, w / n);
      const s = floorScale(Math.min(scale, (cell - gap) / size, (layout === "hero" ? h * 0.6 : h) / size));
      const y = Math.min(Math.max(cy, area.top + (size * s) / 2), area.bottom - (size * s) / 2);
      return Array.from({ length: n }, (_, i) => slot(cx + (i - (n - 1) / 2) * cell, y, s));
    }
    const cell = w / n;
    const s = fit(cell, layout === "hero" ? h * 0.6 : h);
    const y = Math.min(Math.max(cy, area.top + (size * s) / 2), area.bottom - (size * s) / 2);
    return Array.from({ length: n }, (_, i) => slot(area.left + cell * (i + 0.5), y, s));
  }
  if (layout === "rows") {
    const per = Math.max(1, Math.min(split ?? Math.ceil(n / 2), 14));
    const rows = Math.ceil(n / per);
    need(rows <= 3, `layout "rows" holds 3 rows of ${per}, not ${n} actors`);
    const cellW = w / per;
    const cellH = h / rows;
    const s = fit(cellW, cellH);
    return Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / per);
      const inRow = Math.min(per, n - r * per);
      const x = cx + (i - r * per - (inRow - 1) / 2) * cellW;
      return slot(x, area.top + cellH * (r + 0.5), s);
    });
  }
  if (layout === "grid") {
    // The column count that leaves the largest cells.
    let best = { cols: 1, s: -1 };
    for (let cols = 1; cols <= n; cols++) {
      const s = fit(w / cols, h / Math.ceil(n / cols));
      if (s > best.s + 1e-9) best = { cols, s };
    }
    const { cols } = best;
    const rows = Math.ceil(n / cols);
    const cellW = w / cols;
    const cellH = h / rows;
    return Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols);
      const inRow = Math.min(cols, n - r * cols);
      return slot(cx + (i - r * cols - (inRow - 1) / 2) * cellW, area.top + cellH * (r + 0.5), best.s);
    });
  }
  if (layout === "pile") {
    // A heap: a base row as wide as needed, each row above one fewer, filled from the bottom, the last row centred.
    let base = 1;
    while ((base * (base + 1)) / 2 < n) base++;
    const cellW = w / base;
    const cellH = h / base;
    const s = fit(cellW, cellH);
    const out = [];
    for (let r = 0; out.length < n; r++) {
      const inRow = Math.min(base - r, n - out.length);
      const y = area.bottom - cellH * (r + 0.5);
      for (let k = 0; k < inRow; k++) out.push(slot(cx + (k - (inRow - 1) / 2) * cellW, y, s));
    }
    return out;
  }
  // stack: one column, the first actor at the bottom.
  const cellH = h / n;
  const s = fit(w, cellH);
  return Array.from({ length: n }, (_, i) => slot(cx, area.bottom - cellH * (i + 0.5), s));
};

/** Nominal size of a cast entry: its own `size`, else illustrations are 260 across and drawn tokens 84. */
const sizeOf = (entry) => entry.size ?? (entry.art ? NOMINAL : 84);

/** The actors of a cast: one per `count` or `tally` of an entry (at least one), in cast order. */
const actorsOf = (cast) =>
  cast.flatMap((entry, c) => {
    const n = Math.max(1, entry.tally ?? entry.count ?? 1);
    return Array.from({ length: n }, (_, i) => ({
      key: `${entry.name}#${i}`,
      name: entry.name,
      index: i,
      cast: c,
      layer: entry.ground ? "ground" : "free",
      ...(entry.container ? { container: true } : {}),
      ...(entry.art ? { art: entry.art } : {}),
      ...(entry.token ? { token: entry.token } : {}),
      size: sizeOf(entry),
    }));
  });

/** Frames between the starts of the actors of one step: 0 unless the step asks (`stagger: true` spreads ~24 frames). */
const staggerOf = (step, n) => (step.stagger === true ? (n <= 1 ? 0 : Math.max(1, Math.min(MAX_STAGGER, Math.floor(24 / (n - 1))))) : Math.max(0, step.stagger ?? 0));

/**
 * The plan of a scene. `props` is the scene's props ({ cast, steps }); `cues[i]` is the frame, relative to the scene, at
 * which step i begins (the caller resolves each step's `at` with findCue). Options:
 *  - area: where actors stand (default the safe area); inner[name]: the area inside a container (a step with `in`),
 *    else derived from where the container stands: the lower part of its box, 70% as wide;
 *  - anchor: { heroY, labelY, scale, gap, closeGap, heap: { y, s } } for a channel that fixes where hero and row sit:
 *    heroY is the y of a hero or row, scale the size of its actors (a step's own `scale` wins), gap the space between
 *    actors of a `row` (`closeGap` after a vanish closes the row up), heap where a first pop grows from (at scale heap.s).
 *    Without an anchor a layout fills the area and shrinks its actors to fit.
 *
 * A step: { who, layout?, move?, in?, split?, scale?, pose?, frames?, delay?, stagger?, out?, accent?, labels? }.
 *  - `pose` ({x, y, s}) puts the actors of the step there instead of in a layout (a ground actor);
 *  - `frames` and `delay` replace the move's length and start (a solo that comes in four frames after the rest leaves);
 *  - `out` names actors that fade out when the step begins (the ghosts of a vanish go with them);
 *  - on a vanish, `accent.count` is how many of `who` (the last ones) vanish: they leave a ghost, the rest close up.
 *
 * Returns { actors, steps, ghosts, labels, settled }:
 *  - actors: [{ key, name, index, layer, art?, token?, size, tracks }]; a track is one move of the actor:
 *    { step, move, start, end, fadeFrames, from, to, in?, accent? }. Before its first track an actor is not on screen;
 *    after the last it stays at `to`. `layer` is "ground" (drawn under the rest) or "free".
 *  - steps: [{ at, move, layout?, who: [key], end, sound, labels? }];
 *  - ghosts: [{ step, start, fadeFrames, x, y, w, h, out? }]: the dashed slot a vanished actor leaves;
 *  - labels: [{ step, labels, y, tone, start, inFrames, outStart, outFrames }];
 *  - settled: the frames at which a step has finished, for the layout probe (see settledFrames).
 */
export const planTableau = (props, cues, { area = SAFE, inner = {}, fps = 30, anchor } = {}) => {
  const cast = props.cast ?? [];
  const steps = props.steps ?? [];
  need(cues.length === steps.length, `${steps.length} steps need ${steps.length} cues, not ${cues.length}`);
  for (let i = 1; i < cues.length; i++) need(cues[i] >= cues[i - 1], `step ${i} begins at frame ${cues[i]}, before step ${i - 1} at ${cues[i - 1]}`);

  const actors = actorsOf(cast).map((a) => ({ ...a, tracks: [] }));
  const names = new Set(cast.map((c) => c.name));
  const position = new Map(); // key -> the actor's latest { x, y, s, o }
  const ghosts = [];
  const labels = [];
  const scaleTime = fps / 30;
  const cx = (area.left + area.right) / 2;
  const cy = (area.top + area.bottom) / 2;
  const lengthOf = (move, step) => Math.max(2, Math.round((step.frames ?? MOVES[move].frames) * scaleTime));
  let heapUsed = false;
  // Without an area given for a container, what sits in it stands in the lower part of its box, as wide as its body.
  const innerOf = (name) => {
    const c = actors.find((a) => a.name === name && a.container);
    const at = c && position.get(c.key);
    if (!at) return null;
    const half = (c.size * at.s) / 2;
    return { left: at.x - half * 0.7, right: at.x + half * 0.7, top: at.y - half * 0.1, bottom: at.y + half * 0.8 };
  };

  const planSteps = steps.map((step, i) => {
    need(step.who?.length > 0 && step.who.every((n) => names.has(n)), `step ${i}: "who" names an actor that is not in the cast`);
    for (const n of step.out ?? []) need(names.has(n), `step ${i}: "out" names "${n}", which is not in the cast`);
    const move = MOVES[step.move] ? step.move : "pop";
    const frames = lengthOf(move, step);
    const group = actors.filter((a) => step.who.includes(a.name));
    const size = Math.max(...group.map((a) => a.size));
    const where = (step.in && (inner[step.in] ?? innerOf(step.in))) || area;
    const cue = cues[i];
    let end = cue;
    const put = (a, from, to, start, length, fadeFrames, extra = {}) => {
      const track = { step: i, move, start, end: start + length, fadeFrames, from, to, ...(step.in ? { in: step.in } : {}), ...extra };
      a.tracks.push(track);
      position.set(a.key, to);
      end = Math.max(end, track.end);
    };
    const layoutFor = (layout, list, gap) =>
      layoutSlots(layout, list.length, {
        area: where, size: Math.max(...list.map((a) => a.size)), split: step.split,
        ...(anchor?.heroY !== undefined ? { cy: anchor.heroY } : {}),
        ...(anchor?.scale !== undefined || step.scale !== undefined ? { scale: step.scale ?? anchor.scale, gap } : {}),
      });

    // Actors named by `out` leave first; the ghosts of earlier vanishes go with them.
    if (step.out?.length) {
      for (const a of actors.filter((x) => step.out.includes(x.name))) {
        const prev = position.get(a.key);
        if (prev && prev.o > 0) put(a, { ...prev }, { ...prev, o: 0 }, cue, OUT_FRAMES, OUT_FRAMES, { move: "out" });
      }
      for (const g of ghosts) g.out ??= { start: cue, frames: OUT_FRAMES };
    }

    const gone = move === "vanish" && step.accent?.count > 0 ? group.slice(-step.accent.count) : move === "vanish" ? group : [];
    const rest = group.filter((a) => !gone.includes(a));
    const accent = move !== "vanish" && step.accent?.count ? new Set(group.slice(-step.accent.count).map((a) => a.key)) : null;

    if (move === "vanish") {
      // The vanished fade where they stand and leave a ghost slot; the rest close up, a little later.
      for (const a of gone) {
        const prev = position.get(a.key);
        if (!prev) continue;
        put(a, { ...prev }, { ...prev, o: 0 }, cue, frames, frames);
        ghosts.push({ step: i, start: cue + GHOST_DELAY, fadeFrames: frames, x: prev.x, y: prev.y, w: round(a.size * prev.s), h: round(a.size * prev.s) });
        end = Math.max(end, cue + GHOST_DELAY + frames);
      }
      if (rest.length && (step.layout || step.pose)) {
        const slots = step.pose ? rest.map(() => ({ ...step.pose })) : layoutFor(step.layout, rest, anchor?.closeGap ?? anchor?.gap ?? 0);
        rest.forEach((a, k) => {
          const prev = position.get(a.key);
          if (prev) put(a, { ...prev }, { ...slots[k], o: prev.o }, cue + CLOSE_DELAY, lengthOf("slide", {}), lengthOf("slide", {}), { move: "slide" });
        });
      }
    } else {
      const slots = step.pose
        ? group.map(() => ({ ...step.pose }))
        : step.layout
          ? layoutFor(step.layout, group, step.layout === "hero" ? 0 : (anchor?.gap ?? 0))
          : group.map((a) => ({ ...(position.get(a.key) ?? { x: cx, y: cy, s: 1 }) }));
      const stagger = staggerOf(step, group.length);
      const fadeFrames = MOVES[move].fade ?? frames;
      group.forEach((a, k) => {
        const to = { ...slots[k], o: 1 };
        const prev = position.get(a.key);
        const start = cue + (step.delay ?? 0) + k * stagger;
        let from;
        if (prev) from = { ...prev };
        else if (move === "pop" && anchor?.heap && !heapUsed) from = { x: round(cx + ((to.x - cx) * anchor.heap.s) / to.s), y: anchor.heap.y, s: anchor.heap.s, o: 0 };
        else if (move === "drop") from = { x: to.x, y: Math.max(-200, area.top - size), s: to.s, o: 0 };
        else if (move === "slide") from = { x: to.x < cx ? area.left - size : area.right + size, y: to.y, s: to.s, o: 0 };
        else if (move === "pop") from = { ...to, s: floorScale(to.s * 0.6), o: 0 };
        else from = { ...to, o: 0 };
        put(a, from, to, start, frames, prev ? frames : fadeFrames, accent?.has(a.key) ? { accent: true } : {});
      });
      if (move === "pop" && anchor?.heap) heapUsed = true;
    }

    if (step.labels?.length) {
      const first = move === "pop" && anchor?.heap && heapUsed && !labels.some((l) => l.heap);
      labels.push({
        step: i, labels: step.labels, y: anchor?.labelY ?? round(area.bottom - 60), tone: move === "recolor" ? "red" : "ink",
        start: cue + (first ? frames + 4 : 0), inFrames: LABEL_IN, outStart: cues[i + 1] ?? null, outFrames: LABEL_OUT, ...(first ? { heap: true } : {}),
      });
      end = Math.max(end, cue + (first ? frames + 4 : 0) + LABEL_IN);
    }
    return { at: cue, move, ...(step.layout ? { layout: step.layout } : {}), who: group.map((a) => a.key), end, sound: MOVES[move].sound, ...(step.labels ? { labels: step.labels } : {}) };
  });

  return { actors, steps: planSteps, ghosts, labels: labels.map((l) => ({ step: l.step, labels: l.labels, y: l.y, tone: l.tone, start: l.start, inFrames: l.inFrames, outStart: l.outStart, outFrames: l.outFrames })), settled: planSteps.map((s) => s.end) };
};

const SAME = 0.5;
const moved = (t) => ["x", "y"].some((k) => Math.abs(t.from[k] - t.to[k]) > SAME) || Math.abs(t.from.s - t.to.s) > 0.001 || Math.abs(t.from.o - t.to.o) > 0.001;
/**
 * Whether step `i` of a plan changes what is on screen: an actor comes in, leaves, or moves to another slot, pose or
 * scale; a vanish leaves a ghost; the step brings labels or marks things (accent). A step that only names things already
 * standing where they stand shows the same picture as the step before (an empty pan for "bột mì", #173), and check
 * "tableau" refuses it. The first step always shows something: it brings the first things in.
 */
export const stepShowsSomething = (plan, i, step = {}) =>
  i === 0 ||
  plan.actors.some((a) => a.tracks.some((t) => t.step === i && moved(t))) ||
  plan.ghosts.some((g) => g.step === i) ||
  plan.labels.some((l) => l.step === i) ||
  (step.accent?.count ?? 0) > 0;

/** The frames, relative to the scene, at which a step has finished moving: where the layout check measures. */
export const settledFrames = (plan) => [...new Set(plan.settled)].sort((a, b) => a - b);

/** Progress 0 to 1 of a move at a frame, on a cubic in-out curve; the renderer passes the video's feel (no overshoot). */
const cubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Every actor on screen at `frame`: { key, name, layer, art?, token?, x, y, s, o, w, h, moving, accent? } where (x, y)
 * is the centre, (w, h) the box at that scale and `moving` says the actor is between two slots. Position and scale follow
 * `ease`; opacity is linear over the track's `fadeFrames`. Actors not yet there, or gone, are left out.
 */
export const boxesAt = (plan, frame, ease = cubic) =>
  plan.actors.flatMap((a) => {
    const track = [...a.tracks].reverse().find((t) => frame >= t.start) ?? null;
    if (!track) return [];
    const t = clamp01((frame - track.start) / (track.end - track.start));
    const p = ease(t);
    const mix = (k, q) => track.from[k] + (track.to[k] - track.from[k]) * q;
    const [x, y] = ["x", "y"].map((k) => round(mix(k, p)));
    const s = floorScale(mix("s", p));
    const o = round(mix("o", clamp01((frame - track.start) / track.fadeFrames)));
    if (o <= 0) return [];
    const full = a.size * s;
    return [{ key: a.key, name: a.name, layer: a.layer, ...(a.art ? { art: a.art } : {}), ...(a.token ? { token: a.token } : {}), x, y, s, o, w: round(full), h: round(full), moving: t > 0 && t < 1, t, ...(a.container ? { container: true } : {}), ...(track.in ? { in: track.in } : {}), ...(track.accent ? { accent: true } : {}) }];
  });

/** The dashed slots vanished actors left, with their opacity at `frame`: [{ x, y, w, h, o }]. */
export const ghostsAt = (plan, frame) =>
  plan.ghosts.flatMap((g) => {
    const o = round(clamp01((frame - g.start) / g.fadeFrames) * (1 - (g.out ? clamp01((frame - g.out.start) / g.out.frames) : 0)));
    return o > 0 ? [{ x: g.x, y: g.y, w: g.w, h: g.h, o }] : [];
  });

/** The labels shown at `frame`: [{ step, labels, y, tone, o }]; they come in over 10 frames and go when the next step begins. */
export const labelsAt = (plan, frame) =>
  plan.labels.flatMap((l) => {
    const o = round(clamp01((frame - l.start) / l.inFrames) * (1 - (l.outStart === null ? 0 : clamp01((frame - l.outStart) / l.outFrames))));
    return o > 0 ? [{ step: l.step, labels: l.labels, y: l.y, tone: l.tone, o }] : [];
  });

/** The edges of a boxesAt entry. */
export const edges = (b) => ({ left: b.x - b.w / 2, top: b.y - b.h / 2, right: b.x + b.w / 2, bottom: b.y + b.h / 2 });

/**
 * One sound per step, at the frame it has settled, within the limits of sound.tsx: at most `max` a scene, `gap` frames
 * apart, inside the scene's `length` (when given). A sound that would break a limit is dropped, the earlier kept.
 */
export const soundEvents = (plan, { max = 8, gap = 5, length } = {}) => {
  const out = [];
  for (const s of plan.steps) {
    const frame = s.end;
    if (out.length >= max) break;
    if (length !== undefined && frame >= length) continue;
    if (out.length && frame - out[out.length - 1].frame < gap) continue;
    out.push({ frame, sound: s.sound });
  }
  return out;
};

/**
 * A tableau's sounds as the scene plays them (G4): one per step at the frame its actors have settled (soundEvents), the
 * move's sound when the channel's kit has it (`kit`, the names it holds), else the channel's cue sound (`fallback`); a
 * step with neither makes no sound.
 */
export const stepSounds = (plan, kit, fallback, opts = {}) =>
  soundEvents(plan, opts).flatMap((e) => {
    const sound = kit.has(e.sound) ? e.sound : fallback;
    return sound ? [{ frame: e.frame, sound }] : [];
  });

/**
 * The plan of a tableau scene in the video: its steps cued on the words of its scheduled slot (findCue), laid out from
 * its props. The renderer (scenes/tableau.tsx, sound.tsx) and the timing check of `vedee check` (G5) share it.
 */
export const planOfScene = (slot) => {
  const props = slot.spec.props ?? {};
  const steps = props.steps ?? [];
  return planTableau(props, steps.map((st) => (st.at ? findCue(slot, st.at) : 4)), { area: areaOf(props), anchor: { ...DEFAULT_ANCHOR, ...props.anchor } });
};

/**
 * The frames, relative to its scene, at which the director sees a tableau step by step (`vedee frames`): one per step,
 * the frame its actors have settled, kept inside the scene. Steps on one phrase that settle together give the same frame.
 */
export const stepFrames = (plan, duration) => plan.steps.map((st) => Math.max(0, Math.min(st.end, duration - 1)));
