// Test composition for `npm run test:render`: what made the last chapter of a channel's video render differently
// from one run to the next (27/11/2026). A poll fades in two illustrations whose shapes have their own opacity (one
// nested inside a group with opacity, as illustrators draw them), drawn on, under a title rising word by word, with
// the question pill below, steam and fireflies. Chrome put the fading illustrations and the rising words on
// compositor layers of their own, and the pill with them, and then drew the pill's edges differently on repeat.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { QuestionPill } from "../renderer/chrome";
import { TitleStyleContext } from "../renderer/gsap/titles";
import { DrawContext, registerSvgArt } from "../renderer/registry";
import { Poll, StampScene } from "../renderer/scenes/core";
import { Ambience } from "../renderer/stage";
import { SceneContext, type SceneSlot } from "../renderer/timing";
import { Effects } from "../renderer/vfx";

registerSvgArt({
  "test-cup": {
    viewBox: "0 0 400 400",
    inner:
      '<ellipse cx="200" cy="330" rx="150" ry="30" fill="#3B2A1D" opacity="0.25"/>' +
      '<path d="M90 140 L310 140 L280 320 L120 320 Z" fill="#FBF6E9" stroke="#3B2A1D" stroke-width="10"/>' +
      '<g opacity="0.6"><ellipse cx="200" cy="140" rx="110" ry="26" fill="#F2D27A" opacity="0.8"/><path d="M130 200 L270 200" stroke="#3B2A1D" stroke-width="8" opacity="0.5"/></g>',
  },
  "test-slice": {
    viewBox: "0 0 400 400",
    inner:
      '<polygon points="90,152 270,152 300,127 122,127" fill="#5A3A08" opacity="0.8"/>' +
      '<polygon points="270,150 300,125 300,275 270,300" fill="#7A4F0A" opacity="0.8"/>' +
      '<rect x="90" y="150" width="180" height="150" fill="#E9D9A6" stroke="#3B2A1D" stroke-width="8"/>',
  },
});

const props = { title: "Giống tiramisu?", left: { art: "test-cup", label: "Giống lắm" }, right: { art: "test-slice", label: "Khác chứ" } };
const slot: SceneSlot = { spec: { id: "test-poll", type: "poll", beats: [], props }, from: 0, duration: 120, words: [] };

export const OutroTest: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#BCC8CB" }}>
      <Ambience type="fireflies" amount={0.5} absFrame={frame} />
      <SceneContext.Provider value={slot}>
        <TitleStyleContext.Provider value="rise-words">
          <DrawContext.Provider value={{ on: true }}>
            <Poll {...props} />
          </DrawContext.Provider>
        </TitleStyleContext.Provider>
        <Effects slot={slot} effects={[{ type: "steam", target: "center", frame: 4 }]} />
      </SceneContext.Provider>
      <QuestionPill text="Vì sao hay bị ví với tiramisu?" />
    </AbsoluteFill>
  );
};

// 9/12/2026: the question pill of a long question (a channel's, on a banh chung video) wrapped onto two lines and ran to
// the left edge; it stays one line between its margins. Below it, a stamp scene whose word comes in at frame 8: its card
// is not drawn before the word (check "no-empty-card").
const stampSlot: SceneSlot = { spec: { id: "test-stamp", type: "stamp", beats: [], props: { word: "Bánh chưng", chips: [{ text: "Gói lá dong" }] } }, from: 0, duration: 90, words: [] };
export const PillTest: React.FC = () => (
  <AbsoluteFill style={{ background: "#BCC8CB" }}>
    <SceneContext.Provider value={stampSlot}>
      <StampScene word="Bánh chưng" chips={[{ text: "Gói lá dong" }]} />
    </SceneContext.Provider>
    <QuestionPill text="Vì sao bánh chưng phải luộc suốt mười hai tiếng đồng hồ?" />
  </AbsoluteFill>
);
