// Follow-through and depth-tint presets: three rows of cups slide in out of step, far row first, small and pale, and stop
// with a small overshoot; the near row is full colour and big.
import React from "react";
import { useCurrentFrame } from "remotion";
import { DepthTint, followThroughTo } from "../renderer/fx";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const ROWS = [
  { y: 760, depth: 0.62, sp: 190 },
  { y: 1070, depth: 0.3, sp: 270 },
  { y: 1450, depth: 0, sp: 360 },
];

export const FxFollowDepth: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  return (
    <FxStage>
      {ROWS.map((row, r) => (
        <DepthTint key={r} depth={row.depth} x={540} y={row.y}>
          {[0, 1, 2, 3].map((i) => {
            const slot = 540 + (i - 1.5) * row.sp;
            const p = (t - (0.1 + r * 0.25 + i * 0.12)) / 1.4;
            return <Cup key={i} x={followThroughTo(-220, slot, p)} y={row.y} s={1.05} />;
          })}
        </DepthTint>
      ))}
    </FxStage>
  );
};
