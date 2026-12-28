import React from "react";
import { AbsoluteFill } from "remotion";
import { ease } from "./timing";

// Cinematic light (ADR 0033): a direction's optional `motion.light`. Plain alpha gradients and transforms, every value a
// pure function of the absolute frame, so it draws in one compositor layer. Nothing here touches the caption band (L-004).

export type Light = "none" | "warm" | "cool" | "arc";

const TONES = { warm: [255, 176, 82], cool: [112, 156, 255] } as const;

// The same band the stage leaves clear for the question pill and the captions (stage.tsx).
const BAND = "linear-gradient(to bottom, #000 0px, #000 1040px, transparent 1190px, transparent 1610px, #000 1720px, #000 1920px)";
const clear: React.CSSProperties = { maskImage: BAND, WebkitMaskImage: BAND, pointerEvents: "none" };

/** The key light's colour: "arc" starts cool and ends warm, so the video travels from night to morning. */
const tone = (light: Exclude<Light, "none">, progress: number): string => {
  if (light !== "arc") return TONES[light].join(",");
  return TONES.cool.map((c, i) => Math.round(c + (TONES.warm[i] - c) * Math.min(1, Math.max(0, progress)))).join(",");
};

/**
 * Between the backdrop and the pictures: a haze that pushes the scenery back (aerial perspective), then a pool of light
 * behind the subject that sways slowly and swells as each chapter arrives.
 */
export const KeyLight: React.FC<{ light: Light; frame: number; total: number; chapterFrame: number; paper: string }> = ({ light, frame, total, chapterFrame, paper }) => {
  if (light === "none") return null;
  const rgb = tone(light, frame / Math.max(1, total));
  const swell = 1 - ease(chapterFrame, 0, 36);
  const alpha = (0.2 + 0.12 * swell * swell).toFixed(3);
  const x = (540 + 110 * Math.sin(frame / 190)).toFixed(1);
  return (
    <>
      <AbsoluteFill style={{ background: paper, opacity: 0.22 }} />
      <AbsoluteFill style={{ ...clear, background: `radial-gradient(ellipse 640px 760px at ${x}px 700px, rgba(${rgb},${alpha}) 0%, rgba(${rgb},0) 100%)` }} />
    </>
  );
};

/** Over the pictures, under the texts of the chrome: dark corners that hold the eye, and lights that come up at the start. */
export const Vignette: React.FC<{ light: Light; frame: number }> = ({ light, frame }) => {
  if (light === "none") return null;
  const dark = 1 - ease(frame, 0, 30);
  return (
    <>
      <AbsoluteFill style={{ ...clear, background: "radial-gradient(ellipse 820px 1240px at 540px 760px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.42) 100%)" }} />
      {dark > 0 ? <AbsoluteFill style={{ ...clear, background: "#000", opacity: Number((0.5 * dark * dark).toFixed(3)) }} /> : null}
    </>
  );
};
