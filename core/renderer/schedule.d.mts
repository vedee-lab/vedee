import type { ChannelConfig, SceneSpec, Script, ScriptChapter, Storyboard, Timeline } from "./types";

export type SWord = { w: string; norm: string; start: number; end: number; highlight: boolean };
export type SceneSlot = {
  spec: SceneSpec;
  from: number;
  duration: number;
  words: SWord[];
  /** Frames of silence the script holds this scene for after its last word (the chapter's `hold`); absent when none. */
  hold?: number;
  /** The cue moved to OPEN_BY because this scene opens a chapter and would draw its first picture late. */
  opener?: string;
};
export type ChapterSlot = {
  spec: ScriptChapter;
  from: number;
  duration: number;
  scenes: SceneSlot[];
  /** The chapter's narration take; `from` is relative to the chapter. */
  audio: { file: string; from: number; duration: number };
};

/** A word reduced to lowercase letters and digits, for matching a cue against the captions. */
export function norm(w: string): string;
/**
 * Join the four layers into an absolute frame schedule.
 * Chapters and their order come from the script; a chapter's narration is one continuous take;
 * the storyboard's scenes are cut to its words and add no silence; a chapter's `hold` does.
 */
export function buildSchedule(
  script: Script,
  sb: Storyboard,
  tl: Timeline,
  fps: number,
  pacing: ChannelConfig["pacing"],
): { chapters: ChapterSlot[]; durationInFrames: number };
/** The frame by which a chapter's first picture is on its way. */
export const OPEN_BY: number;
/** Frame (relative to the scene) of a cue: where its phrase starts being spoken ("tô#2" = 2nd match), or OPEN_BY for the slot's `opener`. */
export function findCue(slot: SceneSlot, at: string): number;
/** Frames a scene waits before it arrives, so that it does not open on an empty middle. */
export function waitFrames(slot: SceneSlot, opens: { at?: string; fallback: number }[] | null, effects: number[], arrival: number): number;
