import React from "react";
import { AbsoluteFill, Solid } from "remotion";
import { paper } from "@remotion/effects/paper";
import catalog from "./scenes/catalog.json";

// A paper texture over the whole frame (layer 7, finish), drawn by a WebGL shader from @remotion/effects. It is
// multiplied over the picture: white leaves it as it is, the warm shade darkens it where the paper has fibres,
// crumples and folds. The pattern is fixed by the seed, so every frame and every render is the same.
// Rendering needs WebGL: `vedee render` passes --gl (VEDEE_GL, default "swangle", which runs on the CPU).

/** Paper kinds (also listed in scenes/catalog.json, with what each looks like). */
export const PAPERS = ["none", "paper", "crumpled"] as const;
export type PaperKind = (typeof PAPERS)[number];

/** The colour the texture darkens towards ("paperShade" in the catalog, where the direction check reads it). */
const PAPER_SHADE = catalog.paperShade;

const LOOK = {
  paper: { contrast: 0.3, roughness: 0.4, fiber: 0.35, fiberSize: 0.2, crumples: 0.15, crumpleSize: 0.35, folds: 0.25, foldCount: 3, drops: 0.1 },
  crumpled: { contrast: 0.35, roughness: 0.4, fiber: 0.25, fiberSize: 0.2, crumples: 0.55, crumpleSize: 0.4, folds: 0.7, foldCount: 7, drops: 0.15 },
} as const;

export const PaperFinish: React.FC<{ kind?: PaperKind; amount?: number; seed?: number }> = ({ kind = "none", amount = 0, seed = 6 }) => {
  if (kind === "none" || amount <= 0) return null;
  return (
    <AbsoluteFill style={{ mixBlendMode: "multiply", opacity: amount, pointerEvents: "none" }}>
      <Solid width={1080} height={1920} color="#ffffff" effects={[paper({ amount: 1, colorFront: "#ffffff", colorBack: PAPER_SHADE, seed, scale: 0.8, ...LOOK[kind] })]} />
    </AbsoluteFill>
  );
};
