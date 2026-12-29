// ---- Editorial layer: 4-script.json. What is said, and on what evidence. Approved by a human.
export type Beat = {
  /** The spine: claims, captions, scenes, effects and timings all refer to a beat by this id. */
  id: string;
  role: "hook" | "body" | "cta";
  /** What the caption shows. */
  text: string;
  /** How the voice reads it, when that differs from `text` ("1913" → "một chín một ba"). Empty = same. */
  say: string;
  /** Words or phrases of `text` that the caption emphasises. */
  highlights: string[];
  /** Pause after this beat. */
  breath: "none" | "short" | "long";
  claimIds: string[];
  visual: string;
};

export type ScriptChapter = {
  id: string;
  label: string;
  question: string;
  beats: Beat[];
  /** Seconds the picture goes on without the voice after the chapter's last word (a song, a sound, a silence). */
  hold?: number;
};

export type Script = {
  title: string;
  publish: { title: string; description: string; hashtags: string[] };
  pronunciations: { write: string; say: string }[];
  chapters: ScriptChapter[];
};

// ---- Presentation layer: 6-storyboard.json. What is on screen while each beat is spoken.
export type SceneSpec = {
  id: string;
  /** Name of a scene registered by core, the channel or the project. */
  type: string;
  /** Consecutive beat ids from one chapter. */
  beats: string[];
  /** Extra sound effects for special moments; the routine ones are automatic. */
  sfx?: { sound: string; at?: string }[];
  /** How this scene arrives; default comes from the channel. */
  transition?: string;
  /** Slow camera move across the scene; default comes from the channel. */
  motion?: string;
  /** Hand-drawn marks on the scene's texts, each drawn when its cue is spoken. */
  marks?: { target: string; style: "circle" | "underline" | "highlight" | "strike" | "box"; at?: string }[];
  /** Overlay effects for special moments (steam, sparkle, burst, spotlight, shake). */
  effects?: { type: string; target?: string; at?: string }[];
  /** A focus move: the camera closes in on a point of the scene (an effect target) as the cue is spoken. */
  focus?: { target: string; zoom: number; at?: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: any;
};

export type Storyboard = { scenes: SceneSpec[] };

// ---- Measured layer: timeline.json. Written by the voice step, never by hand.
/** One narration take per chapter. Beat and word times are seconds from the start of the take. */
export type TimelineClip = { file: string; duration: number; match: number };
export type TimelineBeat = {
  chapter: string;
  start: number;
  end: number;
  /** The beat's caption words (from `text`), each with the time it is spoken. */
  words: { w: string; start: number; end: number }[];
};

export type Timeline = {
  voice: string;
  clips: Record<string, TimelineClip>;
  beats: Record<string, TimelineBeat>;
};

// ---- Constants layer: channel.json.
export type ChannelConfig = {
  id: string;
  name: string;
  voice: string;
  format: { width: number; height: number; fps: number; durationSec: [number, number] };
  /** Frames of silence: before a chapter's narration, between chapters, and after the last one. */
  pacing: { lead: number; gap: number; tail: number };
  captions: { mode: "karaoke" | "phrase" | "off" };
  vfx: {
    /** Default transition into a scene inside a chapter, and into the first scene of a chapter. */
    transition: { scene: string; chapter: string };
    /** Default camera move: a motion name, or "auto" to alternate push-in and pull-out. */
    motion: string;
    /** Paper grain strength, 0 to about 0.15. */
    grain: number;
    /** Roughness of hand-drawn marks, 0 to 3; 1.5 when the direction does not say. */
    markRoughness?: number;
    /** How things pop in (gsap/feel.ts); "smooth" when the direction does not say. */
    feel?: "smooth" | "bouncy" | "snappy" | "soft";
    /** How titles come in (gsap/titles.tsx); "pop" when the direction does not say. */
    titleStyle?: "pop" | "rise-words" | "rise-lines";
    /** Illustrations are drawn on, stroke by stroke, as they appear; off when the direction does not say. */
    drawOn?: boolean;
    /** Print finish of the illustrations (misprint.ts); "none" when the direction does not say. */
    finish?: "none" | "misprint";
    /** WebGL paper texture over the whole frame; none when the direction does not say. */
    paper?: { kind: "none" | "paper" | "crumpled"; amount: number; seed: number };
  };
  audio: {
    /** Music volume while the voice speaks, and in the open stretches without voice. */
    music: { volume: number; openVolume: number; tempo?: number; transpose?: number };
    /** Sound played for an element that appears on a cue, and at each chapter change. "" = none. */
    sfx: { volume: number; onCue: string; onChapter: string };
  };
  theme: { font: { family: string }; colors: Record<string, string> };
};

export type VideoProps = {
  script: Script;
  storyboard: Storyboard;
  timeline: Timeline;
  channel: ChannelConfig;
  /** The project's backdrops and ambience, from its creative direction. */
  stage?: { ambience: string; amount: number; backdrops: Record<string, string> };
  /** A cover picture: the scenes without captions, chapter label and question pill. */
  still?: boolean;
};

/** Illustrations are SVG groups placed by their origin. */
export type ArtComponent = React.FC<{ x: number; y: number; scale?: number; draw?: number }>;

/** What a channel or a project may plug into the renderer. */
export type Extension = {
  /**
   * Scene components by type. One that draws the whole frame says so with a static: `Object.assign(Scene, { fills: "stage" })`
   * puts the captions straight on its picture; "take" also opens the video on it whole (registry.tsx `getSceneFill`).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  scenes?: Record<string, React.FC<any> & { fills?: "stage" | "take" }>;
  art?: Record<string, ArtComponent>;
  fontUrl?: string;
  /** A font for the large titles and stamp words only (a project's own, from its own file); the channel font stays for everything else. */
  titleFont?: { family: string; url: string };
  /** URLs of the sound kit: a loopable music bed and named effects. */
  audio?: { music?: string; sfx?: Record<string, string> };
  /** Per scene type: which sound a cue at a given props path makes instead of the default ("" = silent). */
  sceneSfx?: Record<string, Record<string, string>>;
  /** Per scene type: an effect that always fires on one of its cue props, e.g. { stamp: { at: "shake" } }. */
  sceneVfx?: Record<string, Record<string, string>>;
};
