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

/** A word reduced to lowercase letters and digits, for matching a cue against the captions. */
export function norm(w: string): string;
/**
 * Join the four layers into an absolute frame schedule.
 * Chapters and their order come from the script; a chapter's narration is one continuous take;
 * the storyboard's scenes are cut to its words and add no silence.
 */
export function buildSchedule(
  script: Script,
  sb: Storyboard,
  tl: Timeline,
  fps: number,
  pacing: ChannelConfig["pacing"],
): { chapters: ChapterSlot[]; durationInFrames: number };
/** Frame (relative to the scene) at which a phrase starts being spoken. "tô#2" = 2nd match. */
export function findCue(slot: SceneSlot, at: string): number;
