// Test composition for `npm run test:render`: a chip arriving on the curve of each feel (gsap/feel.ts).
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Chip } from "../renderer/chrome";
import { FEELS, feelOf } from "../renderer/gsap/feel";

export const FeelsTest: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#FBF6E9" }}>
      {FEELS.map((f, i) => {
        const { ease, frames } = feelOf(f);
        const p = interpolate(frame, [4, 4 + frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        return (
          <Chip key={f} x={540} y={240 + i * 330} p={p} size={64}>
            {f}
          </Chip>
        );
      })}
    </AbsoluteFill>
  );
};
