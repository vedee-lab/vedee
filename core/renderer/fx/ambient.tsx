import React from "react";
import { C } from "../theme";
import { mixColor, smokeDisc, sparkleSize, steamWisp } from "./motion";

const STEAM = "M0,0 C-8,-12 8,-22 0,-34 C-7,-44 6,-52 0,-60";
const STAR = "M0,-26 C3,-8 8,-3 26,0 C8,3 3,8 0,26 C-3,8 -8,3 -26,0 C-8,-3 -3,-8 0,-26Z";

/** Steam rising from (x, y): `n` threads, seeded; stroke-opacity only. Keep it clear of text (L-005). */
export const Steam: React.FC<{ x: number; y: number; t: number; seed: number; n?: number; scale?: number }> = ({ x, y, t, seed, n = 3, scale = 0.9 }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const w = steamWisp(t, seed, i, n, scale);
      return <path key={i} d={STEAM} transform={`translate(${(x + w.dx).toFixed(2)} ${(y + w.dy).toFixed(2)}) scale(${w.scale.toFixed(3)})`} fill="none" stroke={C.card} strokeWidth={7} strokeLinecap="round" strokeOpacity={w.opacity} />;
    })}
  </g>
);

/** Smoke rising from (x, y): `n` discs of grey, slow, one cycle in 5 s. */
export const Smoke: React.FC<{ x: number; y: number; t: number; n?: number }> = ({ x, y, t, n = 6 }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const d = smokeDisc(t, i, n);
      return <ellipse key={i} cx={x + d.dx} cy={y + d.dy} rx={d.r} ry={d.r * 0.8} fill={mixColor(C.ink, C.paper, 0.6)} fillOpacity={d.opacity} />;
    })}
  </g>
);

/** A four-point sparkle at (x, y) that swells and goes out in a short flash every 3 to 5 s (its own seed). */
export const Sparkle: React.FC<{ x: number; y: number; t: number; seed: number }> = ({ x, y, t, seed }) => {
  const s = sparkleSize(t, seed);
  return s > 0 ? <path d={STAR} transform={`translate(${x} ${y}) scale(${s.toFixed(3)})`} fill={mixColor(C.card, C.tan, 0.3)} stroke={C.ink} strokeWidth={3} strokeLinejoin="round" /> : null;
};
