// The misprint finish: one illustration drawn on, with the fills landing off the outlines. Not part of any video.
import React from "react";
import { useCurrentFrame } from "remotion";
import { Art, DrawContext, FinishContext, registerSvgArt } from "../renderer/registry";
import { drawIn } from "../renderer/timing";
import { FxStage } from "./fx-common";

registerSvgArt({
  "misprint-bowl": {
    viewBox: "0 0 400 400",
    inner:
      '<path d="M60 170 L340 170 Q330 320 200 330 Q70 320 60 170 Z" fill="#C8553D" stroke="#22303C" stroke-width="8" stroke-linejoin="round"/>' +
      '<ellipse cx="200" cy="170" rx="140" ry="26" fill="#D8B26E" stroke="#22303C" stroke-width="8"/>' +
      '<circle cx="160" cy="165" r="16" fill="#4F7C6B" stroke="#22303C" stroke-width="6"/>' +
      '<circle cx="230" cy="172" r="12" fill="#F2EEE4" stroke="#22303C" stroke-width="6"/>' +
      '<path d="M150 120 Q135 90 155 60" fill="none" stroke="#22303C" stroke-width="6" stroke-linecap="round"/>',
  },
});

export const MisprintTest: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <FxStage>
      <DrawContext.Provider value={{ on: true }}>
        <FinishContext.Provider value="misprint">
          <Art name="misprint-bowl" x={540} y={800} scale={2} draw={drawIn(frame, 0)} />
        </FinishContext.Provider>
      </DrawContext.Provider>
    </FxStage>
  );
};
