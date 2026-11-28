import React from "react";
import { AbsoluteFill, Img, Solid, staticFile } from "remotion";
import { paper } from "@remotion/effects/paper";
import shared from "./shared.json";

// A paper texture over the whole frame (layer 7, finish). The texture is drawn by a WebGL shader from
// @remotion/effects, but only once per project: `vedee paper` renders the PaperSheet composition to
// media/paper-<kind>-<seed>.png, which is kept with the project like its voice takes. Every frame of the video
// then multiplies that picture over the picture below it, with no WebGL at all. The paper is still anyway, and
// rendering the shader on every frame with software WebGL (--gl=swangle, all this machine has) was 58% slower and
// did not give the same pixels twice.

/** Paper kinds (also listed in core/pipeline/scene-catalog.json, with what each looks like). */
export const PAPERS = ["none", "paper", "crumpled"] as const;
export type PaperKind = (typeof PAPERS)[number];

/** The colour the texture darkens towards ("paperShade" in the catalog, where the direction check reads it). */
const PAPER_SHADE = shared.paperShade;

const LOOK = {
  paper: { contrast: 0.3, roughness: 0.4, fiber: 0.35, fiberSize: 0.2, crumples: 0.15, crumpleSize: 0.35, folds: 0.25, foldCount: 3, drops: 0.1 },
  crumpled: { contrast: 0.35, roughness: 0.4, fiber: 0.25, fiberSize: 0.2, crumples: 0.55, crumpleSize: 0.4, folds: 0.7, foldCount: 7, drops: 0.15 },
} as const;

/** File name of a project's paper sheet in its media folder. */
export const paperFile = (kind: PaperKind, seed: number) => `paper-${kind}-${seed}.png`;

/** The texture alone, drawn by the WebGL shader: what `vedee paper` renders once to a PNG. */
export const PaperSheet: React.FC<{ kind: PaperKind; seed: number }> = ({ kind, seed }) => (
  <AbsoluteFill style={{ background: "#ffffff" }}>
    {kind === "none" ? null : (
      <Solid width={1080} height={1920} color="#ffffff" effects={[paper({ amount: 1, colorFront: "#ffffff", colorBack: PAPER_SHADE, seed, scale: 0.8, ...LOOK[kind] })]} />
    )}
  </AbsoluteFill>
);

/** The finish in the video: the project's paper sheet, multiplied over everything at the direction's amount. */
export const PaperFinish: React.FC<{ kind?: PaperKind; amount?: number; seed?: number }> = ({ kind = "none", amount = 0, seed = 6 }) => {
  if (kind === "none" || amount <= 0) return null;
  return (
    <AbsoluteFill style={{ mixBlendMode: "multiply", opacity: amount, pointerEvents: "none" }}>
      <Img src={staticFile(paperFile(kind, seed))} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920 }} />
    </AbsoluteFill>
  );
};
