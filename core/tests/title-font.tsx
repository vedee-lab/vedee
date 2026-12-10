// A project's own title font (Extension.titleFont): titles and stamp words are measured and drawn in it, the rest of the
// text keeps the channel font. Lexend stands in under another family name, so the test needs no second font file.
import React, { useState } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { applyTitleFont, useFontReady } from "../renderer/theme";
import { Title } from "../renderer/scenes/parts";
import fontUrl from "../workspace/template/channels/example/fonts/Lexend.ttf";
import { FxStage } from "./fx-common";

export const TitleFontTest: React.FC = () => {
  // The font is applied before the first hook that reads whether fonts are loaded, so nothing is measured early.
  useState(() => applyTitleFont({ family: "TitleTest", url: fontUrl }));
  const ready = useFontReady();
  const frame = useCurrentFrame();
  if (!ready) return null;
  const p = Math.min(1, frame / 12);
  return (
    <AbsoluteFill>
      <FxStage>{null}</FxStage>
      <Title y={300} size={120} p={p} weight={800}>
        Phở gánh Hà Nội
      </Title>
      <Title y={700} size={84} p={p} weight={600}>
        Một tô phở: ngỗ ngược, ấm áp
      </Title>
    </AbsoluteFill>
  );
};
