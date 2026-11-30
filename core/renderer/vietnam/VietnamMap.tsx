import React from "react";
import { ARCHIPELAGOS, archipelagoLabel, FAR_ISLANDS, makeProjection, seaLabel, SEA_NAME, type MapView, type Projection } from "./geometry";

import { RED_RIVER, VIETNAM_POLYGONS } from "./vietnam-geo";

export { ARCHIPELAGOS, makeProjection, type MapView };

// The only things this component draws: the land outline (one path), a dot for each far island and each entity of the
// archipelagos, and names as text. No other line (no dashed line, no border of the sea): a test reads the markup.

const toPath = (pts: [number, number][], proj: Projection, close: boolean) =>
  pts
    .map(([lon, lat], i) => {
      const [x, y] = proj(lon, lat);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("") + (close ? "Z" : "");

const landPath = (proj: Projection) =>
  VIETNAM_POLYGONS.map((p) => toPath(p, proj, true)).join("");

export const riverPath = (proj: Projection) =>
  RED_RIVER.map((p) => toPath(p, proj, false)).join("");

/**
 * The country, drawn whole. LAW L-001: any picture of the whole of Vietnam includes the Hoàng Sa and
 * Trường Sa archipelagos. This component is the only place the country's shape is drawn, so that a
 * caller cannot leave them out. Do not draw landPath() on its own for a whole-country view.
 */
export const VietnamShape: React.FC<{
  proj: Projection;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  /** Names next to the archipelagos; give a font to show them. */
  labels?: { fontFamily: string; fontSize: number; fill: string };
  /** Radius of each island dot; raise it when the map is shown small, so the islands stay visible. */
  dotRadius?: number;
}> = ({ proj, fill, stroke, strokeWidth = 4, labels, dotRadius = strokeWidth + 1 }) => (
  <g>
    <path d={landPath(proj)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    {FAR_ISLANDS.map((f) => {
      const [x, y] = proj(f.lon, f.lat);
      return <circle key={f.name} cx={x} cy={y} r={dotRadius} fill={fill} stroke={stroke} strokeWidth={Math.max(1.5, strokeWidth * 0.6)} />;
    })}
    {labels ? (
      <text x={seaLabel(proj, labels.fontSize).x} y={seaLabel(proj, labels.fontSize).y} textAnchor="middle" fontFamily={labels.fontFamily} fontSize={labels.fontSize} fontStyle="italic" fontWeight={500} fill={labels.fill} fillOpacity={0.6}>
        {SEA_NAME.text}
      </text>
    ) : null}
    {ARCHIPELAGOS.map((a) => (
      <g key={a.name}>
        {a.dots.map(([dx, dy], i) => {
          const [x, y] = proj(a.lon + dx, a.lat + dy);
          return <circle key={i} cx={x} cy={y} r={dotRadius} fill={fill} stroke={stroke} strokeWidth={Math.max(1.5, strokeWidth * 0.6)} />;
        })}
        {labels ? (
          <text {...archipelagoLabel(a, proj, dotRadius, labels.fontSize)} textAnchor="middle" fontFamily={labels.fontFamily} fontSize={labels.fontSize} fontWeight={600} fill={labels.fill}>
            {a.name}
          </text>
        ) : null}
      </g>
    ))}
  </g>
);
