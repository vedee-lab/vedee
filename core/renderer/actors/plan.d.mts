export type Area = { left: number; top: number; right: number; bottom: number };
export type Layout = "hero" | "row" | "rows" | "grid" | "pile" | "stack";
export type Move = "pop" | "slide" | "drop" | "fade" | "recolor" | "vanish";
export type Slot = { x: number; y: number; s: number };
export type State = Slot & { o: number };

export type CastEntry = { name: string; art?: string; token?: string; count?: number; tally?: number; claim?: string; container?: boolean; ground?: boolean; size?: number };
export type StepSpec = {
  at?: string;
  who: string[];
  layout?: Layout;
  move?: Move;
  in?: string;
  split?: number;
  accent?: { count: number; claim?: string };
  labels?: string[];
  scale?: number;
  pose?: Slot;
  frames?: number;
  delay?: number;
  stagger?: boolean | number;
  out?: string[];
};
export type Anchor = { heroY?: number; labelY?: number; scale?: number; gap?: number; closeGap?: number; heap?: { y: number; s: number } };
export type TableauProps = { title?: string; cast?: CastEntry[]; steps?: StepSpec[] };

export type Track = { step: number; move: Move | "out"; fadeFrames: number; start: number; end: number; from: State; to: State; in?: string; accent?: true };
export type Actor = { key: string; name: string; index: number; cast: number; layer: "ground" | "free"; container?: true; art?: string; token?: string; size: number; tracks: Track[] };
export type PlanStep = { at: number; move: Move; layout?: Layout; who: string[]; end: number; sound: string; labels?: string[] };
export type Ghost = { step: number; start: number; fadeFrames: number; x: number; y: number; w: number; h: number; out?: { start: number; frames: number } };
export type LabelTrack = { step: number; labels: string[]; y: number; tone: "ink" | "red"; start: number; inFrames: number; outStart: number | null; outFrames: number };
export type Plan = { actors: Actor[]; steps: PlanStep[]; ghosts: Ghost[]; labels: LabelTrack[]; settled: number[] };
export type PlacedBox = { key: string; name: string; layer: "ground" | "free"; art?: string; token?: string; x: number; y: number; s: number; o: number; w: number; h: number; moving: boolean; t: number; container?: true; in?: string; accent?: true };

/** The safe area of the frame (frame.ts SAFE_AREA). */
export const SAFE: Area;
/** Most actors on screen at once in a tableau. */
export const MAX_ON_SCREEN: number;
/** Most actors a layout holds. */
export const LAYOUT_MAX: Record<Layout, number>;
/** The moves: frames a move takes and the sound it ends on. */
export const MOVES: Record<Move, { frames: number; fade?: number; sound: string }>;
/** Where `n` actors stand in a layout, inside `area`. Throws for an n the layout does not hold. */
export function layoutSlots(layout: Layout, n: number, options?: { area?: Area; size?: number; split?: number; cy?: number; scale?: number; gap?: number }): Slot[];
/** The plan of a scene: `cues[i]` is the frame, relative to the scene, at which step i begins. */
export function planTableau(props: TableauProps, cues: number[], options?: { area?: Area; inner?: Record<string, Area>; fps?: number; anchor?: Anchor }): Plan;
/** The frames at which a step has finished moving: where the layout check measures. */
export function settledFrames(plan: Plan): number[];
/** Every actor on screen at `frame`, with its centre, scale, opacity and box. */
export function boxesAt(plan: Plan, frame: number, ease?: (t: number) => number): PlacedBox[];
/** The dashed slots vanished actors left, with their opacity at `frame`. */
export function ghostsAt(plan: Plan, frame: number): { x: number; y: number; w: number; h: number; o: number }[];
/** The labels shown at `frame`. */
export function labelsAt(plan: Plan, frame: number): { step: number; labels: string[]; y: number; tone: "ink" | "red"; o: number }[];
/** The edges of a placed box. */
export function edges(b: PlacedBox): Area;
/** One sound per step, at the frame it has settled, within the limits of sound.tsx. */
export function soundEvents(plan: Plan, options?: { max?: number; gap?: number; length?: number }): { frame: number; sound: string }[];
/** Where a tableau's hero row, labels and heap sit unless the scene's `anchor` says otherwise. */
export const DEFAULT_ANCHOR: Required<Anchor>;
/** Where actors may start when the scene has a title. */
export const BELOW_TITLE: number;
/** The area actors stand in for a scene's props. */
export function areaOf(props: { title?: string }): Area;
/** A tableau's sounds as played (G4): soundEvents with the move's sound if the kit has it, else `fallback`. */
export function stepSounds(plan: Plan, kit: Set<string>, fallback: string | null | undefined, opts?: { max?: number; gap?: number; length?: number }): { frame: number; sound: string }[];
/** The plan of a tableau scene in the video, cued on the words of its scheduled slot (renderer and `vedee check` share it). */
export function planOfScene(slot: import("../schedule.mjs").SceneSlot): Plan;
/** One frame per step of a tableau, relative to its scene: the frame the step has settled, kept inside the scene. */
export function stepFrames(plan: Plan, duration: number): number[];
