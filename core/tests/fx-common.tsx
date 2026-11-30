// Shared by the motion library's test compositions (fx-*.tsx): not part of any video. The effects themselves come from the
// presets in core/renderer/fx; this file holds only the stage and a cup to draw them on.
import React from "react";
import { AbsoluteFill } from "remotion";
import defaults from "../channel-defaults.json";
import { Background } from "../renderer/stage";
import { useDepthTint } from "../renderer/fx";
import { applyTheme, C } from "../renderer/theme";
import fontUrl from "../workspace/template/channels/example/fonts/Lexend.ttf";
import type { ChannelConfig } from "../renderer/types";

applyTheme((defaults as unknown as ChannelConfig).theme, fontUrl);

export const FX_FPS = 30;
export const FX_FRAMES = 90;

/** The theme's paper behind an SVG the size of the frame. */
export const FxStage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill>
    <Background />
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      {children}
    </svg>
  </AbsoluteFill>
);

/** A cup with its saucer at (x, y), scale s; `alpha` thins every shape's fill and stroke (a reflection): never opacity on the group. */
export const Cup: React.FC<{ x: number; y: number; s: number; alpha?: number }> = ({ x, y, s, alpha = 1 }) => {
  const c = useDepthTint();
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s})`}>
      <ellipse cx={0} cy={52} rx={58} ry={9} fill={c(C.tan)} fillOpacity={alpha} stroke={c(C.ink)} strokeOpacity={alpha} strokeWidth={5} />
      <path d="M42,-28 C84,-30 84,18 40,16" fill="none" stroke={c(C.ink)} strokeOpacity={alpha} strokeWidth={8} strokeLinecap="round" />
      <path d="M-44,-46 L44,-46 L34,38 Q32,50 18,50 L-18,50 Q-32,50 -34,38 Z" fill={c(C.card)} fillOpacity={alpha} stroke={c(C.ink)} strokeOpacity={alpha} strokeWidth={6} strokeLinejoin="round" />
      <ellipse cx={0} cy={-46} rx={44} ry={8} fill={c(C.ink)} fillOpacity={0.18 * alpha} stroke={c(C.ink)} strokeOpacity={alpha} strokeWidth={4} />
    </g>
  );
};
