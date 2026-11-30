// Impact-puff preset: cups land one after another and each leaves a puff of dust at the contact point.
import React from "react";
import { useCurrentFrame } from "remotion";
import { dropAndLand, Puff, SquashStretch } from "../renderer/fx";
import { C } from "../renderer/theme";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const FLOOR = 1300;
const FALL = 0.45;

export const FxImpactPuff: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  return (
    <FxStage>
      <rect x={0} y={FLOOR} width={1080} height={620} fill={C.tan} fillOpacity={0.4} />
      <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} stroke={C.ink} strokeWidth={5} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 150 + i * 156;
        const d = t - (0.1 + i * 0.4);
        const f = dropAndLand(d, FALL, 0.3);
        const y = 500 + (FLOOR - 47 - 500) * f.y;
        return (
          <g key={i}>
            <Puff x={x} y={FLOOR} s={d - FALL} seed={i * 17 + 3} />
            {d >= 0 ? (
              <SquashStretch x={x} y={y + 47} sx={f.sx} sy={f.sy}>
                <Cup x={x} y={y} s={0.85} />
              </SquashStretch>
            ) : null}
          </g>
        );
      })}
    </FxStage>
  );
};
