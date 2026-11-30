// Ambient presets: steam from cups, smoke from a chimney, sparkles on a pane and a faint breath, all seeded.
import React from "react";
import { useCurrentFrame } from "remotion";
import { breathe, Smoke, Sparkle, Steam } from "../renderer/fx";
import { seedOf } from "../renderer/marks";
import { C } from "../renderer/theme";
import { Cup, FX_FPS, FxStage } from "./fx-common";

export const FxAmbient: React.FC = () => {
  const t = useCurrentFrame() / FX_FPS;
  const k = seedOf("fx-ambient");
  return (
    <FxStage>
      <rect x={60} y={1200} width={960} height={40} rx={10} fill={C.tan} stroke={C.ink} strokeWidth={6} />
      <rect x={110} y={620} width={400} height={300} fill={C.card} stroke={C.ink} strokeWidth={6} />
      <path d="M80,620 L310,470 L540,620 Z" fill={C.red} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      <rect x={400} y={430} width={50} height={110} fill={C.ink} fillOpacity={0.85} />
      <Smoke x={425} y={430} t={t + 2} />
      <rect x={640} y={520} width={300} height={300} rx={16} fill={C.blue} fillOpacity={0.3} stroke={C.ink} strokeWidth={6} />
      {[0, 1, 2, 3].map((i) => (
        <Sparkle key={i} x={690 + ((k + i * 37) % 200)} y={570 + ((k + i * 53) % 200)} t={t + 1} seed={k + i * 11} />
      ))}
      <Cup x={260} y={1150} s={0.9} />
      <Steam x={260} y={1090} t={t + 1} seed={k + 1} />
      <Cup x={540} y={1150} s={0.9} />
      <Steam x={540} y={1090} t={t + 1} seed={k + 2} />
      <circle cx={900} cy={380} r={38 * breathe(t)} fill={C.tan} stroke={C.ink} strokeWidth={5} />
    </FxStage>
  );
};
