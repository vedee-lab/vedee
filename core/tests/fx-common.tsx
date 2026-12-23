// Shared by the test compositions that draw on a bare stage: not part of any video.
import React from "react";
import { AbsoluteFill } from "remotion";
import defaults from "../channel-defaults.json";
import { Background } from "../renderer/stage";
import { applyTheme } from "../renderer/theme";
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
