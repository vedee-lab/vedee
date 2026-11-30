// Anticipation and squash-stretch presets: cups draw back by 2% then glide on; cups fall stretched, squash on landing, settle.
import React from "react";
import { useCurrentFrame } from "remotion";
import { anticipate, dropAndLand, SquashStretch } from "../renderer/fx";
import { C } from "../renderer/theme";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const FLOOR = 1300;

export const FxAnticipationSquash: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  return (
    <FxStage>
      <rect x={0} y={FLOOR} width={1080} height={620} fill={C.tan} fillOpacity={0.4} />
      <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} stroke={C.ink} strokeWidth={5} />
      {[0, 1, 2, 3].map((i) => {
        const p = (t - (0.1 + i * 0.15)) / 1.5;
        return <Cup key={i} x={140 + i * 40 + (420 + i * 80) * anticipate(p)} y={700} s={0.8} />;
      })}
      {[0, 1, 2, 3].map((i) => {
        const d = t - (0.8 + i * 0.3);
        if (d < 0) return null;
        const land = FLOOR - 47;
        const f = dropAndLand(d, 0.5, 0.4);
        const y = 940 + (land - 940) * f.y;
        return (
          <SquashStretch key={i} x={220 + i * 215} y={y + 47} sx={f.sx} sy={f.sy}>
            <Cup x={220 + i * 215} y={y} s={0.9} />
          </SquashStretch>
        );
      })}
    </FxStage>
  );
};
