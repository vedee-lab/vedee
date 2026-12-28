// Test composition for `npm run test:render`: an open stage (scenes/open-stage.tsx) that uses everything it has: a thing
// on another one, a bend, a turn, a stretch, both kinds of wipe, every life and every matter, words and its own camera.
import React from "react";
import { AbsoluteFill } from "remotion";
import type { OpenProps } from "../renderer/actors/open.mjs";
import { registerSvgArt } from "../renderer/registry";
import { norm } from "../renderer/schedule.mjs";
import { Caption } from "../renderer/chrome";
import { OpenStage } from "../renderer/scenes/open-stage";
import { SceneContext, type SceneSlot } from "../renderer/timing";

registerSvgArt({
  "os-box": { viewBox: "0 0 400 400", inner: '<rect x="80" y="140" width="240" height="180" rx="20" fill="#C65A34" stroke="#3B2A1D" stroke-width="6"/><rect x="110" y="170" width="180" height="60" fill="#FFFFFF" opacity="0.4"/>' },
  "os-lid": { viewBox: "0 0 400 400", inner: '<path d="M70 230 Q200 130 330 230 Z" fill="#D6412A" stroke="#3B2A1D" stroke-width="6"/>' },
  // A place is drawn on the whole frame: a wall, a table down to the bottom, a lamp that sways.
  "place-day": { viewBox: "0 0 1080 1920", inner: '<rect width="1080" height="1920" fill="#CFE3D8"/><rect y="960" width="1080" height="960" fill="#B98D55"/><g data-move="sway" data-pivot="200 0"><path d="M200 0V220" stroke="#3B2A1D" stroke-width="6"/><circle cx="200" cy="250" r="40" fill="#F0A93A"/></g><rect x="700" y="1500" width="260" height="300" fill="#C65A34" opacity="0.6"/>' },
  "place-night": { viewBox: "0 0 1080 1920", inner: '<rect width="1080" height="1920" fill="#17403D"/><rect y="960" width="1080" height="960" fill="#5F4530"/><circle cx="800" cy="300" r="70" fill="#FFF1DC"/>' },
  "os-disc": { viewBox: "0 0 400 400", inner: '<circle cx="200" cy="200" r="120" fill="#F0A93A" stroke="#3B2A1D" stroke-width="6"/>' },
});

const props: OpenProps = {
  places: [{ art: "place-day" }, { art: "place-night", at: "mở", frames: 40 }],
  actors: [
    { name: "box", art: "os-box", y: 800, s: 1.4 },
    { name: "fill", art: "os-disc", on: "box", y: 40, s: 0.4, wipe: "up", show: 0 },
    { name: "lid", art: "os-lid", on: "box", y: -30 },
    { name: "disc", art: "os-disc", x: 1300, y: 400, s: 0.8, wipe: "iris", show: 0.6 },
  ],
  moves: [
    { at: "đầy", who: ["fill"], show: 1, frames: 30 },
    { at: "mở", who: ["lid"], x: 200, y: -260, r: 130, bend: -80, frames: 24, ease: "soft" },
    { at: "mở", who: ["disc"], x: 760, y: 640, r: 360, show: 1, frames: 30, ease: "fall" },
    { at: "mở", delay: 30, who: ["disc"], k: 0.7, frames: 4 },
    { at: "mở", delay: 34, who: ["disc"], k: 1, frames: 12, ease: "settle" },
  ],
  camera: [{ at: "gần", x: 540, y: 800, zoom: 2.2, frames: 30 }],
  life: [
    { who: ["box"], kind: "tremble", at: "đầy", until: "mở" },
    { who: ["lid"], kind: "hop", at: "đầy", until: "mở" },
    { who: ["lid"], kind: "sway", at: "gần" },
    { who: ["disc"], kind: "float", at: "gần" },
    { who: ["fill"], kind: "breathe", at: "gần" },
  ],
  emit: [
    { kind: "puff", on: "box", x: 0, y: -80, w: 200, dy: -160, spread: 40, at: "mở", over: 40, count: 20 },
    { kind: "bubble", on: "box", under: "lid", x: 0, y: 60, w: 160, dy: -60, at: "đầy", until: "mở" },
    { kind: "crumb", x: 760, y: 700, spread: 200, gravity: 200, at: "mở", delay: 30 },
    { kind: "grain", x: 540, y: 300, w: 200, dy: 400, at: "đầy", over: 20 },
    { kind: "spark", x: 540, y: 1000, w: 200, dy: -80, at: "gần", over: 40, color: "red" },
    { kind: "drop", x: 300, y: 500, dy: 200, at: "gần", over: 40 },
  ],
  words: [
    { text: "Đang đầy", style: "label", y: 300, at: "đầy", until: "mở" },
    { text: "Mở ra", style: "title", y: 280, at: "mở" },
  ],
};
const cues: [string, number][] = [["đầy", 10], ["mở", 55], ["gần", 105]];
const slot = {
  spec: { id: "test-open-stage", type: "open-stage", beats: [], props },
  from: 0,
  duration: 160,
  words: cues.map(([w, start]) => ({ w, norm: norm(w), start, end: start + 8, highlight: false })),
} as unknown as SceneSlot;

export const OpenStageTest: React.FC = () => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <SceneContext.Provider value={slot}>
      <OpenStage {...props} />
      <Caption plate />
    </SceneContext.Provider>
  </AbsoluteFill>
);
