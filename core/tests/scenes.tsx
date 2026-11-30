// Test compositions for `npm run test:render`: a unit chart, a morph and a focus move (gsap/units.tsx, morph.tsx,
// focus.ts), and a figure rolling in and bars growing past their ghosts (scenes/data.tsx), each in a scene context
// of its own.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { focusScale } from "../renderer/gsap/focus";
import { Morph } from "../renderer/gsap/morph";
import { Units } from "../renderer/gsap/units";
import { Compare, Stat } from "../renderer/scenes/data";
import { registerSvgArt } from "../renderer/registry";
import { SceneContext, type SceneSlot } from "../renderer/timing";

registerSvgArt({
  "test-cart": { viewBox: "0 0 400 400", inner: '<path d="M60 300 L60 160 L180 160 L180 300 Z M220 300 L220 160 L340 160 L340 300 Z" fill="#3E7B4C"/>' },
  "test-shop": { viewBox: "0 0 400 400", inner: '<path d="M60 340 L60 170 L200 60 L340 170 L340 340 Z" fill="#D6412A"/>' },
});

const slot = (type: string, props: object): SceneSlot => ({ spec: { id: `test-${type}`, type, beats: [], props }, from: 0, duration: 120, words: [] });
const Scene: React.FC<{ type: string; props: object; children: React.ReactNode }> = ({ type, props, children }) => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <SceneContext.Provider value={slot(type, props)}>{children}</SceneContext.Provider>
  </AbsoluteFill>
);

const units = { total: 40, value: 13, shape: "person" as const, unit: "quán", label: "vẫn bán phở gánh", claim: "c1" };
export const UnitsTest: React.FC = () => (
  <Scene type="units" props={units}>
    <Units {...units} />
  </Scene>
);

const morph = { from: { art: "test-cart", label: "Gánh rong" }, to: { art: "test-shop", label: "Quán phở" } };
export const MorphTest: React.FC = () => (
  <Scene type="morph" props={morph}>
    <Morph {...morph} />
  </Scene>
);

// The narration says the new label's word early, while the shape is still changing: the two
// labels share one place and must not both be on screen.
const earlySlot: SceneSlot = { ...slot("morph", morph), words: [{ w: "Quán", norm: "quán", start: 24, end: 30 } as SceneSlot["words"][number]] };
export const MorphEarlyTest: React.FC = () => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <SceneContext.Provider value={earlySlot}>
      <Morph from={morph.from} to={{ ...morph.to, at: "quán" }} />
    </SceneContext.Provider>
  </AbsoluteFill>
);

const stat = { value: 1234.5, from: 980, scale: "tỷ" as const, label: "doanh thu cả năm", claim: "c1" };
export const OdometerTest: React.FC = () => (
  <Scene type="stat" props={stat}>
    <Stat {...stat} />
  </Scene>
);

const compare = {
  title: "Năm nay",
  wasLabel: "năm ngoái",
  bars: [
    { label: "Quán", value: 795, was: 600, change: 32.5, claim: "c1" },
    { label: "Xe gánh bán dạo trên các con phố nhỏ của thành phố", value: 120, was: 150, change: -20, claim: "c1" },
  ],
};
export const GhostTest: React.FC = () => (
  <Scene type="compare" props={compare}>
    <Compare {...compare} />
  </Scene>
);

export const FocusTest: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#FBF6E9", scale: focusScale(frame, 10, 1.8), transformOrigin: "26.9% 43.75%" }}>
      <div style={{ position: "absolute", left: 190, top: 740, width: 200, height: 200, borderRadius: 100, background: "#3F6FAE", border: "8px solid #3B2A1D" }} />
      <div style={{ position: "absolute", left: 640, top: 1100, width: 260, height: 120, background: "#D9BC83", border: "8px solid #3B2A1D" }} />
    </AbsoluteFill>
  );
};
