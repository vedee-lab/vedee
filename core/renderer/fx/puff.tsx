import React from "react";
import { C } from "../theme";
import { impactPuff, mixColor } from "./motion";

/** Dust where something lands at (x, y): discs leave the contact point, rise, grow and thin out; `s` seconds since the impact (nothing before or after). */
export const Puff: React.FC<{ x: number; y: number; s: number; seed: number }> = ({ x, y, s, seed }) => (
  <g>
    {impactPuff(s, seed).map((d, i) => (
      <ellipse key={i} cx={x + d.dx} cy={y + d.dy} rx={d.rx} ry={d.ry} fill={mixColor(C.tan, C.card, 0.4)} fillOpacity={d.fill} stroke={C.ink} strokeOpacity={d.stroke} strokeWidth={3} />
    ))}
  </g>
);
