import type { SceneSlot } from "../schedule.mjs";

export type Channel = "x" | "y" | "s" | "r" | "k" | "o" | "show";
export type Pose = Record<Channel, number>;
export type EaseName = "soft" | "glide" | "fall" | "snap" | "settle" | "linear";
export type LifeKind = "tremble" | "float" | "sway" | "breathe" | "hop";
export type MatterKind = "puff" | "bubble" | "grain" | "crumb" | "spark" | "drop";
export type Wipe = "up" | "down" | "left" | "right" | "iris";
export type ActorSpec = Partial<Pose> & { name: string; art: string; on?: string; wipe?: Wipe };
export type MoveSpec = Partial<Pose> & { at?: string; delay?: number; who: string[]; stagger?: number; frames?: number; ease?: EaseName; bend?: number };
export type CameraSpec = { at?: string; delay?: number; x?: number; y?: number; zoom?: number; frames?: number; ease?: EaseName };
export type LifeSpec = { who: string[]; kind: LifeKind; amount?: number; every?: number; at?: string; until?: string; delay?: number };
export type EmitSpec = { kind: MatterKind; x: number; y: number; at?: string; until?: string; delay?: number; over?: number; on?: string; under?: string; w?: number; h?: number; dx?: number; dy?: number; spread?: number; gravity?: number; count?: number; frames?: number; size?: number; color?: string };
export type WordSpec = { text: string; style: "label" | "title"; y: number; x?: number; size?: number; at?: string; until?: string; claim?: string };
export type OpenProps = { actors: ActorSpec[]; moves?: MoveSpec[]; camera?: CameraSpec[]; life?: LifeSpec[]; emit?: EmitSpec[]; words?: WordSpec[] };

export type Track = { start: number; end: number; ease: EaseName; from: number; to: number; ratio: boolean; bow?: number };
export type Matter = Required<Omit<EmitSpec, "at" | "until" | "delay" | "over" | "on" | "under" | "color">> & Pick<EmitSpec, "on" | "under" | "color"> & { seed: number; start: number; end: number };
export type OpenPlan = {
  actors: (ActorSpec & { rest: Pose; tracks: Record<Channel, Track[]> })[];
  moves: { name: string; start: number; end: number }[];
  camera: Record<"x" | "y" | "zoom", Track[]>;
  life: (LifeSpec & { amount: number; every: number; start: number; end: number })[];
  emit: Matter[];
  words: (WordSpec & { start: number; end: number | null })[];
};
export type View = { x: number; y: number; zoom: number };

export const REST: Pose;
export const CHANNELS: Channel[];
export const VIEW: View;
export const FLOOR: { from: number; to: number };
export const MOVE_FRAMES: number;
export const EASES: Record<EaseName, (t: number) => number>;
export const LIVES: Record<LifeKind, { amount: number; every: number }>;
export const MATTER: Record<MatterKind, { size: number; frames: number }>;
export const planOpen: (props: OpenProps, cueOf: (at: string) => number) => OpenPlan;
export const openPlanOf: (slot: SceneSlot) => OpenPlan;
export const cameraAt: (plan: OpenPlan, frame: number) => View;
export const posesAt: (plan: OpenPlan, frame: number, fps?: number) => Map<string, Pose>;
export const placeOf: (plan: OpenPlan, poses: Map<string, Pose>, name: string) => { transform: string; o: number };
export const cameraTransform: (c: View) => string;
export const piecesAt: (e: Matter, frame: number) => { i: number; x: number; y: number; t: number; size: number; turn: number }[];
export const boxOf: (plan: OpenPlan, frame: number, name: string) => { left: number; top: number; right: number; bottom: number; o: number };
export const seenAt: (plan: OpenPlan, frame: number, name: string) => boolean;
