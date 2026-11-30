import React from "react";
import { C } from "../theme";
import { mixColor, trailBeads, trailPath } from "./motion";
import type { Point } from "./motion";

/**
 * A chain of beads following a leader along its own path (each bead where the leader was k·delay s ago), shrinking and
 * paling toward the tail, over a faint dotted guide of the last `guide` seconds of that path. The leader itself is drawn by the caller.
 */
export const Trail: React.FC<{ lead: (t: number) => Point; t: number; n?: number; delay?: number; guide?: number }> = ({ lead, t, n = 16, delay = 0.13, guide = 2.4 }) => {
  const path = trailPath(lead, t, guide);
  return (
    <g>
      <polyline points={path.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={mixColor(C.ink, C.paper, 0.75)} strokeWidth={5} strokeDasharray="4 14" strokeLinecap="round" />
      {[...trailBeads(lead, t, n, delay)].reverse().map((b) => {
        const r = 14 + 34 * b.head;
        return <ellipse key={b.k} cx={b.x} cy={b.y} rx={r} ry={r * 0.75} fill={mixColor(C.red, C.tan, 1 - b.head)} stroke={mixColor(C.ink, C.paper, 0.55 * (1 - b.head))} strokeWidth={4 * b.head + 1.5} />;
      })}
    </g>
  );
};
