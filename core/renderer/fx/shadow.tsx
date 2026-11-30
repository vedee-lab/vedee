import React from "react";
import { C } from "../theme";
import { castShadow, longShadow } from "./motion";

/** A flat shadow under a thing `height` px above the floor: lower and darker near, smaller and paler high (fill-opacity, no blur). */
export const CastShadow: React.FC<{ x: number; height: number; maxHeight: number; width: number; sun: number; floorY: number }> = ({ x, height, maxHeight, width, sun, floorY }) => {
  const s = castShadow(x, height, maxHeight, width, sun, floorY);
  return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={C.ink} fillOpacity={s.opacity} />;
};

/** The long shadow of something standing on the floor, from `left` to `right`: a flat polygon leaning with the sun. */
export const LongShadow: React.FC<{ left: number; right: number; floorY: number; length: number; drop: number; sun: number; opacity?: number }> = ({ left, right, floorY, length, drop, sun, opacity = 0.22 }) => (
  <path d={`M${longShadow(left, right, floorY, length, drop, sun).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")} Z`} fill={C.ink} fillOpacity={opacity} />
);
