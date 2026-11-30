// Parallax preset: four layers, each moved by its own share of a slow camera that never moves a layer past L-008's bound.
import React from "react";
import { useCurrentFrame } from "remotion";
import { DepthTint, ParallaxLayer, parallaxCamera } from "../renderer/fx";
import { C } from "../renderer/theme";
import { Cup, FX_FPS, FxStage } from "./fx-common";

const Hills: React.FC<{ y: number; opacity: number }> = ({ y, opacity }) => (
  <path d={`M-100,${y + 300} L-100,${y + 60} C100,${y - 80} 300,${y - 20} 460,${y + 40} C680,${y + 100} 820,${y - 60} 1060,${y} L1180,${y + 40} L1180,${y + 300} Z`} fill={C.green} fillOpacity={opacity} />
);

export const FxParallax: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  const cam = parallaxCamera(t, 3);
  return (
    <FxStage>
      <ParallaxLayer camera={cam} depth={0.1}>
        <Hills y={640} opacity={0.25} />
      </ParallaxLayer>
      <ParallaxLayer camera={cam} depth={0.35}>
        <Hills y={800} opacity={0.5} />
        <DepthTint depth={0.5} x={540} y={900}>
          {[-60, 400, 860].map((x) => (
            <rect key={x} x={x} y={860} width={260} height={200} fill={C.card} stroke={C.ink} strokeWidth={5} />
          ))}
        </DepthTint>
      </ParallaxLayer>
      <ParallaxLayer camera={cam} depth={0.7}>
        <rect x={-100} y={1100} width={1300} height={30} fill={C.tan} stroke={C.ink} strokeWidth={6} />
        {[200, 520, 840].map((x) => (
          <Cup key={x} x={x} y={1050} s={0.85} />
        ))}
      </ParallaxLayer>
      <ParallaxLayer camera={cam} depth={1}>
        {[-20, 1010].map((x) => (
          <rect key={x} x={x} y={280} width={76} height={1500} fill={C.ink} />
        ))}
      </ParallaxLayer>
    </FxStage>
  );
};
