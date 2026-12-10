// Parts of an illustration that move by themselves (data-move): a lamp that bobs and steam that drifts. Not part of any video.
import React from "react";
import { Art, registerSvgArt } from "../renderer/registry";
import { FxStage } from "./fx-common";

registerSvgArt({
  "moves-lamp": {
    viewBox: "0 0 400 400",
    inner:
      '<g data-move="bob"><path d="M150 140 L250 140 L275 220 L125 220 Z" fill="#D8B26E" stroke="#22303C" stroke-width="8" stroke-linejoin="round"/></g>' +
      '<path d="M200 40 L200 140" fill="none" stroke="#22303C" stroke-width="6"/>' +
      '<g data-move="drift"><path d="M170 300 Q150 270 175 245 Q195 225 175 200" fill="none" stroke="#9AA7B0" stroke-width="7" stroke-linecap="round"/></g>' +
      '<g data-move="sway" data-pivot="330 120"><path d="M330 120 L330 190" stroke="#22303C" stroke-width="6"/><circle cx="330" cy="205" r="22" fill="#C8553D" stroke="#22303C" stroke-width="6"/></g>' +
      '<g data-move="pulse" data-pivot="200 340"><circle cx="200" cy="340" r="14" fill="#D8B26E" stroke="#22303C" stroke-width="5"/></g>' +
      '<g data-flip="0.5"><g><circle cx="90" cy="330" r="10" fill="#C8553D" stroke="#22303C" stroke-width="5"/></g><g><circle cx="90" cy="330" r="16" fill="#C8553D" stroke="#22303C" stroke-width="5"/></g><g><circle cx="90" cy="330" r="22" fill="#C8553D" stroke="#22303C" stroke-width="5"/></g></g>' +
      '<rect x="110" y="320" width="180" height="40" rx="10" fill="#C8553D" stroke="#22303C" stroke-width="8"/>',
  },
});

export const MovesTest: React.FC = () => (
  <FxStage>
    <Art name="moves-lamp" x={540} y={800} scale={2} />
  </FxStage>
);
