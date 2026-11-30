import React from "react";

/** Draws its children stretched or squashed by (sx, sy) about their base point (x, y): a 2D scale, no rotation. */
export const SquashStretch: React.FC<{ x: number; y: number; sx: number; sy: number; children: React.ReactNode }> = ({ x, y, sx, sy, children }) => (
  <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${-x} ${-y})`}>{children}</g>
);
