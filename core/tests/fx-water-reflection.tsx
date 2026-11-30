// Water-reflection preset: cups slide and bob above a waterline; under it they are mirrored, in rippling bands.
import React from "react";
import { useCurrentFrame } from "remotion";
import { inOut, lerp, Reflection } from "../renderer/fx";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const WATER = 1100;

export const FxWaterReflection: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  const cups = [0, 1, 2].map((i) => ({ x: lerp(-100, 1180, inOut((t - 0.1 - i * 0.2) / 2.6)), y: WATER - 70 - 60 * Math.abs(Math.sin(t * 4 + i * 2)) - i * 12, s: 0.8 + i * 0.12 }));
  return (
    <FxStage>
      <Reflection id="wr" waterline={WATER} t={t}>
        {(alpha) => cups.map((c, i) => <Cup key={i} x={c.x} y={c.y} s={c.s} alpha={alpha} />)}
      </Reflection>
      {cups.map((c, i) => (
        <Cup key={i} x={c.x} y={c.y} s={c.s} />
      ))}
    </FxStage>
  );
};
