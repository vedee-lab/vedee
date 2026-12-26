import React, { useContext } from "react";
import { Easing, interpolate } from "remotion";
import { findCue, type SceneSlot } from "./schedule.mjs";
import { feelOf, type Feel } from "./gsap/feel";

export { buildSchedule, findCue, norm, waitFrames } from "./schedule.mjs";
export type { ChapterSlot, SceneSlot, SWord } from "./schedule.mjs";

export const SceneContext = React.createContext<SceneSlot | null>(null);

/**
 * The focus move a scene is under: the whole scene is scaled by `scale` about (x, y). Titles read it to stay where
 * they are: a title spans the frame, so any zoom would push it past both edges and into the chapter label.
 */
export const CameraContext = React.createContext({ scale: 1, x: 540, y: 806 });

/** Whether the video shows captions (`captions.mode`): a world leaves out the ground behind them when it does not. */
export const CaptionsContext = React.createContext(true);

/** Frames the last caption stays after its last word when its chapter holds a silence (schedule.mjs `hold`). */
export const HELD_CAPTION = 20;

/** Frames kept free before the cut, after an element has settled. */
const SETTLE_PAD = 2;
/** The longest a cued element takes to settle: a pop of the feel (plus the 3 frames some labels start after their cue) or a mark drawing (18). */
const settleFrames = () => Math.max(feelOf(feel).frames + 3, 18);

export const useScene = () => {
  const slot = useContext(SceneContext);
  if (!slot) throw new Error("useScene outside a scene");
  return {
    slot,
    /**
     * Cue frame; elements without `at` appear at `fallback`. A cue so near the end of the scene that what appears at it
     * (a pop of the video's feel, a mark's 18 frames of drawing) would still be arriving at the cut is moved earlier, to the
     * latest frame at which it settles two frames before the cut, but never before the scene's first frame: an element is
     * always whole when its scene ends, whatever the storyboard cued (29/11/2026: a chip cued on the last word).
     */
    cue: (at?: string, fallback = 4) => {
      const raw = at ? findCue(slot, at) : fallback;
      return Math.min(raw, Math.max(0, slot.duration - settleFrames() - SETTLE_PAD));
    },
  };
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * A stretch of frames, relative to its scene, over which something animates (ADR 0006). An appearing span ends
 * when its element has settled; a motion span (`motion`) moves something across the frame from start to end.
 * The layout check (Q1) measures each scene where its spans end, and along its motion spans.
 */
export type Span = { start: number; end: number; motion: boolean };
let spans: Span[] | null = null;

/** Starts collecting the spans that animations report, for the layout probe. What is drawn does not change. */
export const collectSpans = () => {
  spans = [];
};

/** The spans reported since collectSpans, sorted and without repeats; collecting stops. */
export const takeSpans = (): Span[] => {
  const seen = new Map((spans ?? []).map((s) => [`${s.start}:${s.end}:${s.motion}`, s]));
  spans = null;
  return [...seen.values()].sort((a, b) => a.start - b.start || a.end - b.end);
};

/** Reports a span that has no value of its own to compute (a GSAP timeline, a swing that dies down). */
export const span = (start: number, end: number, motion = false) => {
  spans?.push({ start, end, motion });
};

type TweenOptions = Parameters<typeof interpolate>[3] & { motion?: boolean };

/**
 * Remotion's interpolate over a scene's frames that also reports its span (first to last input frame). Scenes
 * animate only through this, pop, ease and drawIn (eslint enforces it), so every animation has a checkpoint.
 */
export const tween = (frame: number, input: readonly number[], output: readonly number[], options: TweenOptions = {}) => {
  const { motion = false, ...rest } = options;
  span(input[0], input[input.length - 1], motion);
  return interpolate(frame, input, output, rest);
};

// The video's feel (its direction's motion.feel), set once when the composition is built, like the theme.
let feel: Feel = "smooth";
export const applyFeel = (f: Feel | undefined) => {
  feel = f ?? "smooth";
};

/**
 * `tween` on the curve of the video's feel (gsap/feel.ts), for anything that moves or changes between two states (a
 * slide, a recolour): the same frames, eased the way the video's labels and stamps arrive. Reports its span like
 * tween. A curve that overshoots (smooth, bouncy) passes the end value briefly; clamp the output if it must not.
 */
export const glide = (frame: number, input: readonly number[], output: readonly number[], options: TweenOptions = {}) =>
  tween(frame, input, output, { ...clamp, easing: feelOf(feel).ease, ...options });

/**
 * 0→1 for things that pop in, on the curve of the video's feel (gsap/feel.ts). `dur` is the length for the
 * "smooth" feel; other feels stretch or shorten it in proportion.
 */
export const pop = (frame: number, at: number, dur = 12) => {
  const { ease: curve, frames } = feelOf(feel);
  return tween(frame, [at, at + Math.max(2, Math.round((dur * frames) / 12))], [0, 1], { ...clamp, easing: curve });
};

/** How far an illustration has been drawn on, from the frame it starts appearing: 0→1 over 24 frames. */
export const drawIn = (frame: number, at: number) =>
  tween(frame, [at, at + 24], [0, 1], { ...clamp, easing: Easing.bezier(0.45, 0, 0.25, 1) });

/** 0→1 smooth ease-out. */
export const ease = (frame: number, at: number, dur = 14) =>
  tween(frame, [at, at + dur], [0, 1], {
    ...clamp,
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

/**
 * The curve of the video's feel for a move between two slots (the tableau's actors): the feel's own ease, held between
 * 0 and 1 so that nothing passes the slot it is going to.
 */
export const feelEase = (t: number) => Math.min(1, Math.max(0, feelOf(feel).ease(t)));
