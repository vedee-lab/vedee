// The viral glitch (renderer/vfx.tsx): tinted strips for eight frames, seeded, drawn in one layer.
import React from "react";
import { Glitch } from "../renderer/vfx";
import { C } from "../renderer/theme";
import { FxStage } from "./fx-common";

export const FxGlitch: React.FC = () => (
  <FxStage>
    <rect x={140} y={500} width={800} height={600} rx={24} fill={C.card} stroke={C.ink} strokeWidth={6} />
    <Glitch from={0} seed="fx-glitch" />
  </FxStage>
);
