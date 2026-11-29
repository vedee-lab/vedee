import React, { useContext } from "react";
import { Easing, interpolate } from "remotion";
import { feelOf, type Feel } from "./gsap/feel";
import type { ChannelConfig, SceneSpec, Script, ScriptChapter, Storyboard, Timeline } from "./types";

export type SWord = { w: string; norm: string; start: number; end: number; highlight: boolean };
export type SceneSlot = {
  spec: SceneSpec;
  from: number;
  duration: number;
  words: SWord[];
};
export type ChapterSlot = {
  spec: ScriptChapter;
  from: number;
  duration: number;
  scenes: SceneSlot[];
  /** The chapter's narration take; `from` is relative to the chapter. */
  audio: { file: string; from: number; duration: number };
};

const norm = (w: string) =>
  w
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

// A scene changes this many frames before its first word, so the picture leads the voice slightly.
const CUT_AHEAD = 6;

/** Which word positions of a beat's text fall inside one of its highlight phrases. */
const highlightMask = (words: string[], phrases: string[]) => {
  const mask = words.map(() => false);
  const norms = words.map(norm);
  for (const phrase of phrases) {
    const tokens = phrase.split(/\s+/).map(norm).filter(Boolean);
    for (let i = 0; tokens.length && i + tokens.length <= norms.length; i++) {
      if (tokens.every((tok, k) => norms[i + k] === tok)) tokens.forEach((_, k) => (mask[i + k] = true));
    }
  }
  return mask;
};

/**
 * Join the four layers into an absolute frame schedule.
 * Chapters and their order come from the script; a chapter's narration is one continuous take;
 * the storyboard's scenes are cut to its words and add no silence.
 */
export const buildSchedule = (script: Script, sb: Storyboard, tl: Timeline, fps: number, pacing: ChannelConfig["pacing"]) => {
  const beatInfo = new Map<string, { chapter: string; highlights: string[] }>();
  for (const ch of script.chapters) for (const b of ch.beats) beatInfo.set(b.id, { chapter: ch.id, highlights: b.highlights });
  const timed = (beatId: string) => {
    const beat = tl.beats?.[beatId];
    if (!beat) throw new Error(`No voice for beat ${beatId}. Run: vedee voice <project>`);
    return beat;
  };

  let t = 0;
  const chapters: ChapterSlot[] = script.chapters.map((ch, ci) => {
    const clip = tl.clips?.[ch.id];
    if (!clip) throw new Error(`No voice for chapter ${ch.id}. Run: vedee voice <project>`);
    const specs = sb.scenes.filter((sc) => beatInfo.get(sc.beats[0])?.chapter === ch.id);
    if (specs.length === 0) throw new Error(`Chapter ${ch.id} has no scene in the storyboard`);
    // Frame, relative to the chapter, of a time in the take.
    const f = (sec: number) => pacing.lead + Math.round(sec * fps);
    const duration = pacing.lead + Math.ceil(clip.duration * fps) + (ci === script.chapters.length - 1 ? pacing.tail : pacing.gap);
    // Where each scene starts: just before its first word, but never before the previous scene's last word ends.
    const cuts = specs.map((sc, i) => {
      if (i === 0) return 0;
      const prev = specs[i - 1];
      const prevEnd = f(timed(prev.beats[prev.beats.length - 1]).end);
      return Math.max(prevEnd, f(timed(sc.beats[0]).start) - CUT_AHEAD);
    });
    const scenes = specs.map((spec, i) => {
      const words: SWord[] = spec.beats.flatMap((id) => {
        const ws = timed(id).words;
        const mask = highlightMask(ws.map((w) => w.w), beatInfo.get(id)?.highlights ?? []);
        return ws.map((w, k) => ({
          w: w.w,
          norm: norm(w.w),
          start: f(w.start) - cuts[i],
          end: f(w.end) - cuts[i],
          highlight: mask[k],
        }));
      });
      return { spec, from: t + cuts[i], duration: (cuts[i + 1] ?? duration) - cuts[i], words };
    });
    const slot = { spec: ch, from: t, duration, scenes, audio: { file: clip.file, from: pacing.lead, duration: Math.ceil(clip.duration * fps) } };
    t += duration;
    return slot;
  });
  return { chapters, durationInFrames: t };
};

/** Frame (relative to the scene) at which a phrase starts being spoken. "tô#2" = 2nd match. */
export const findCue = (slot: SceneSlot, at: string): number => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(norm).filter(Boolean);
  let seen = 0;
  for (let i = 0; i + tokens.length <= slot.words.length; i++) {
    if (tokens.every((tok, k) => slot.words[i + k].norm === tok)) {
      seen++;
      if (seen === Number(nth ?? 1)) return slot.words[i].start;
    }
  }
  throw new Error(
    `Scene "${slot.spec.id}": cue "${at}" is not in its captions: ${slot.words.map((w) => w.w).join(" ")}`,
  );
};

export const SceneContext = React.createContext<SceneSlot | null>(null);

/**
 * The focus move a scene is under: the whole scene is scaled by `scale` about (x, y). Titles read it to stay where
 * they are: a title spans the frame, so any zoom would push it past both edges and into the chapter label.
 */
export const CameraContext = React.createContext({ scale: 1, x: 540, y: 806 });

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
     * always whole when its scene ends, whatever the storyboard cued (nước mắm c06-s1, a chip cued on the last word).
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
