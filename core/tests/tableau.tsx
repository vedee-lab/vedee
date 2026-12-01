// Test compositions for `npm run test:render`: a tableau (scenes/tableau.tsx) that pops four pieces from a heap, slides
// them apart, lets one vanish and brings a solo in as the rest leave, with a ground actor, a jar that holds tokens and
// labels; and a crowd of 40 tokens. Each in a scene context of its own, cued on words of its own.
import React from "react";
import { AbsoluteFill } from "remotion";
import { norm } from "../renderer/schedule.mjs";
import { registerSvgArt } from "../renderer/registry";
import { Tableau } from "../renderer/scenes/tableau";
import { SceneContext, type SceneSlot } from "../renderer/timing";

// Drawings about 100 across in their 400 box, like the pieces the plan sizes them for (`size: 100`).
const block = (fill: string) => `<path d="M150 250 L150 180 L200 150 L250 180 L250 250 Z" fill="${fill}" stroke="#3B2A1D" stroke-width="6"/>`;
registerSvgArt({
  "tb-seg-a": { viewBox: "0 0 400 400", inner: block("#D6412A") },
  "tb-seg-b": { viewBox: "0 0 400 400", inner: block("#3E7B4C") },
  "tb-seg-c": { viewBox: "0 0 400 400", inner: block("#3F6FAE") },
  "tb-seg-d": { viewBox: "0 0 400 400", inner: block("#D9BC83") },
  "tb-whole": { viewBox: "0 0 400 400", inner: block("#3B2A1D") },
  "tb-plate": { viewBox: "0 0 400 400", inner: '<ellipse cx="200" cy="260" rx="50" ry="14" fill="#FBF6E9" stroke="#3B2A1D" stroke-width="5"/>' },
  "tb-jar-back": { viewBox: "0 0 400 400", inner: '<ellipse cx="200" cy="170" rx="50" ry="12" fill="#9C3322" stroke="#3B2A1D" stroke-width="5"/>' },
  "tb-jar-front": { viewBox: "0 0 400 400", inner: '<path d="M150 170 L160 260 Q200 275 240 260 L250 170 Q200 195 150 170 Z" fill="#D6412A" stroke="#3B2A1D" stroke-width="5"/>' },
});

const words = (list: [string, number][]): SceneSlot["words"] => list.map(([w, start]) => ({ w, norm: norm(w), start, end: start + 8, highlight: false }));
const slot = (props: object, list: [string, number][]): SceneSlot => ({ spec: { id: "test-tableau", type: "tableau", beats: [], props } as SceneSlot["spec"], from: 0, duration: 260, words: words(list) });
const Scene: React.FC<{ slot: SceneSlot }> = ({ slot: s }) => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <SceneContext.Provider value={s}>
      <Tableau {...(s.spec.props as object)} />
    </SceneContext.Provider>
  </AbsoluteFill>
);

const segs = ["seg-a", "seg-b", "seg-c", "seg-d"];
// One label is 52 characters long (issue #170): it shrinks to fit, and its sibling must shrink with it.
const props = {
  title: "Một đĩa",
  cast: [
    { name: "plate", art: "tb-plate", size: 100, ground: true },
    ...segs.map((n) => ({ name: n, art: `tb-${n}`, size: 100 })),
    { name: "jar", art: "tb-jar", size: 100, container: true },
    { name: "grain", token: "pellet", count: 5 },
    { name: "whole", art: "tb-whole", size: 100 },
  ],
  steps: [
    { at: "đĩa", who: ["plate"], pose: { x: 540, y: 1060, s: 0.9 }, move: "fade" },
    { at: "đĩa", who: segs, layout: "hero", move: "pop", labels: ["Hạt mẫu"] },
    { at: "hạt", who: segs, layout: "row", move: "slide", labels: ["Bốn đoạn", "Bốn đoạn xếp thành một hàng dài ngay ngắn ở trên bàn"] },
    { at: "mảnh", who: segs, layout: "row", move: "vanish", accent: { count: 1 } },
    { at: "lọ", who: ["jar"], pose: { x: 540, y: 560, s: 0.8 }, move: "pop" },
    { at: "lọ", who: ["grain"], layout: "pile", in: "jar", move: "drop", stagger: true },
    { at: "một", who: ["whole"], layout: "hero", scale: 0.85, move: "fade", delay: 4, frames: 10, out: [...segs.slice(0, 3), "grain", "jar"] },
  ],
};
const cues: [string, number][] = [["đĩa", 10], ["hạt", 70], ["mảnh", 120], ["lọ", 170], ["một", 230]];
const tableau = slot(props, cues);
export const TableauTest: React.FC = () => <Scene slot={tableau} />;

const crowd = slot(
  {
    title: "Bốn mươi",
    cast: [{ name: "dot", token: "dot", count: 40 }],
    steps: [
      { at: "đĩa", who: ["dot"], layout: "grid", move: "pop", stagger: true },
      { at: "hạt", who: ["dot"], layout: "rows", split: 14, move: "slide", accent: { count: 8 } },
    ],
  },
  [["đĩa", 10], ["hạt", 100]],
);
export const TableauCrowdTest: React.FC = () => <Scene slot={crowd} />;

// #173 (b): a large pan with an opaque, dark body (400 across), and a batter (260) then a filling (170) put in it. Each
// must still be seen once it has come to rest: the front of the pan covered them both and the pan looked empty.
registerSvgArt({
  "tb-pan-back": { viewBox: "0 0 400 400", inner: '<ellipse cx="200" cy="170" rx="190" ry="40" fill="#2A1E15"/>' },
  "tb-pan-front": { viewBox: "0 0 400 400", inner: '<path d="M10 170 Q200 230 390 170 L360 380 L40 380 Z" fill="#3B2A1D"/>' },
  "tb-batter": { viewBox: "0 0 400 400", inner: '<rect x="0" y="0" width="400" height="400" fill="#F2C230"/>' },
  "tb-filling": { viewBox: "0 0 400 400", inner: '<rect x="0" y="0" width="400" height="400" fill="#2FA84F"/>' },
});
const pan = slot(
  {
    cast: [
      { name: "pan", art: "tb-pan", size: 400, container: true },
      { name: "batter", art: "tb-batter", size: 260 },
      { name: "filling", art: "tb-filling", size: 170 },
    ],
    steps: [
      { at: "chảo", who: ["pan"], pose: { x: 540, y: 760, s: 1 }, move: "pop" },
      { at: "bột", who: ["batter"], in: "pan", layout: "hero", move: "drop" },
      { at: "nhân", who: ["filling"], in: "pan", layout: "hero", move: "drop" },
    ],
  },
  [["chảo", 10], ["bột", 60], ["nhân", 120]],
);
export const TableauPanTest: React.FC = () => <Scene slot={pan} />;
