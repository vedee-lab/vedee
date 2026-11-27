import React from "react";
import { RED_RIVER, VIETNAM_POLYGONS } from "./vietnam-geo";

export type MapView = "vietnam" | "north";
type Box = { x: number; y: number; w: number; h: number };

const VIEWS: Record<MapView, { lon: [number, number]; lat: [number, number] }> = {
  vietnam: { lon: [100.6, 116.2], lat: [7.6, 23.9] },
  north: { lon: [103.9, 108.1], lat: [19.4, 22.6] },
};

/** Equirectangular projection (with latitude correction) fitted inside `box`. */
export const makeProjection = (view: MapView, box: Box) => {
  const v = VIEWS[view];
  const k = Math.cos((((v.lat[0] + v.lat[1]) / 2) * Math.PI) / 180);
  const gw = (v.lon[1] - v.lon[0]) * k;
  const gh = v.lat[1] - v.lat[0];
  const s = Math.min(box.w / gw, box.h / gh);
  const ox = box.x + (box.w - gw * s) / 2;
  const oy = box.y + (box.h - gh * s) / 2;
  return (lon: number, lat: number): [number, number] => [
    ox + (lon - v.lon[0]) * k * s,
    oy + (v.lat[1] - lat) * s,
  ];
};

const toPath = (pts: [number, number][], proj: ReturnType<typeof makeProjection>, close: boolean) =>
  pts
    .map(([lon, lat], i) => {
      const [x, y] = proj(lon, lat);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("") + (close ? "Z" : "");

const landPath = (proj: ReturnType<typeof makeProjection>) =>
  VIETNAM_POLYGONS.map((p) => toPath(p, proj, true)).join("");

export const riverPath = (proj: ReturnType<typeof makeProjection>) =>
  RED_RIVER.map((p) => toPath(p, proj, false)).join("");

// Archipelagos are too small for the outline data, so they are drawn as labelled dot clusters.
export const ARCHIPELAGOS = [
  {
    name: "Hoàng Sa",
    lon: 112.0,
    lat: 16.5,
    dots: [
      [-0.35, 0.15],
      [0.1, 0.3],
      [0.4, -0.1],
      [-0.05, -0.2],
    ],
  },
  {
    name: "Trường Sa",
    lon: 114.0,
    lat: 9.9,
    dots: [
      [-0.9, 0.9],
      [-0.2, 0.4],
      [0.5, 0.7],
      [0.2, -0.3],
      [-0.6, -0.6],
      [0.9, -0.9],
    ],
  },
];

/**
 * The country, drawn whole. LAW L-001: any picture of the whole of Vietnam includes the Hoàng Sa and
 * Trường Sa archipelagos. This component is the only place the country's shape is drawn, so that a
 * caller cannot leave them out. Do not draw landPath() on its own for a whole-country view.
 */
export const VietnamShape: React.FC<{
  proj: ReturnType<typeof makeProjection>;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  /** Names next to the archipelagos; give a font to show them. */
  labels?: { fontFamily: string; fontSize: number; fill: string };
  /** Radius of each island dot; raise it when the map is shown small, so the islands stay visible. */
  dotRadius?: number;
  /** How far below an archipelago its name sits, in degrees of latitude; raise it for small maps. */
  labelGap?: number;
}> = ({ proj, fill, stroke, strokeWidth = 4, labels, dotRadius = strokeWidth + 1, labelGap = 1.45 }) => (
  <g>
    <path d={landPath(proj)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    {ARCHIPELAGOS.map((a) => (
      <g key={a.name}>
        {a.dots.map(([dx, dy], i) => {
          const [x, y] = proj(a.lon + dx, a.lat + dy);
          return <circle key={i} cx={x} cy={y} r={dotRadius} fill={fill} stroke={stroke} strokeWidth={Math.max(1.5, strokeWidth * 0.6)} />;
        })}
        {labels ? (
          <text x={proj(a.lon, a.lat)[0]} y={proj(a.lon, a.lat - labelGap)[1]} textAnchor="middle" fontFamily={labels.fontFamily} fontSize={labels.fontSize} fontWeight={600} fill={labels.fill}>
            {a.name}
          </text>
        ) : null}
      </g>
    ))}
  </g>
);
