// Test composition for `npm run test:render`: a journey scene, so the MotionPath plugin is covered too.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Journey } from "../renderer/gsap/journey";
import { registerSvgArt } from "../renderer/registry";
import { SceneContext, type SceneSlot } from "../renderer/timing";

registerSvgArt({
  "test-traveller": { viewBox: "0 0 400 400", inner: '<circle cx="200" cy="200" r="150" fill="#D6412A" stroke="#3B2A1D" stroke-width="14"/><rect x="120" y="150" width="160" height="100" fill="#FBF6E9"/>' },
});

const props = { art: "test-traveller", path: "wave" as const, from: { label: "Gánh rong" }, to: { label: "Một quán ăn nhỏ nằm ở đầu con hẻm sâu cuối dãy phố cổ ven sông" } };
const slot: SceneSlot = { spec: { id: "test-journey", type: "journey", beats: [], props }, from: 0, duration: 120, words: [] };

export const JourneyTest: React.FC = () => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    <SceneContext.Provider value={slot}>
      <Journey {...props} />
    </SceneContext.Provider>
  </AbsoluteFill>
);
