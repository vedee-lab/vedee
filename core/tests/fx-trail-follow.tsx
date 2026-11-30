// Trail-follow preset: a chain of beads follows a leader (a cup) along a looping path.
import React from "react";
import { useCurrentFrame } from "remotion";
import { Trail } from "../renderer/fx";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const lead = (t: number) => ({ x: 540 + 380 * Math.sin(t * 2.4) * Math.cos(t * 0.8), y: 900 + 330 * Math.sin(t * 1.7 + 1) + 90 * Math.sin(t * 4.5) });

export const FxTrailFollow: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  const head = lead(t);
  return (
    <FxStage>
      <Trail lead={lead} t={t} n={16} delay={0.05} guide={0.9} />
      <Cup x={head.x} y={head.y - 20} s={0.62} />
    </FxStage>
  );
};
