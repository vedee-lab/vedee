import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Chip } from "../chrome";
import { Art } from "../registry";
import { Svg } from "../scenes/parts";
import { C, fontFamily } from "../theme";
import { ease, pop, tween, useScene } from "../timing";
import { makeProjection, riverPath, VietnamShape, type MapView } from "./VietnamMap";
import { ARCHIPELAGOS, archipelagoLabel } from "./geometry";
import { chipBox, placeMarkerLabels, type Box } from "./labels";


type Marker = { name: string; lon: number; lat: number; at?: string };

export const MapScene: React.FC<{
  view: MapView;
  markers?: Marker[];
  river?: { label: string; at?: string };
  icons?: { art: string; lon: number; lat: number; at?: string }[];
  route?: { from: number; to: number; at?: string; until?: string; art?: string };
}> = ({ view, markers = [], river, icons = [], route }) => {
  const frame = useCurrentFrame();
  const { cue, slot } = useScene();
  const proj = makeProjection(view, { x: 90, y: 230, w: 900, h: 960 });
  const land = ease(frame, 0, 14);
  const framed = view !== "vietnam";
  const riverAt = river ? cue(river.at) : 0;
  // Where each marker's name goes: the old place, unless it would cover the river's name, an archipelago, an icon or
  // another name (labels.ts).
  const pins = markers.map((m) => {
    const [x, y] = proj(m.lon, m.lat);
    return { x, y, text: m.name };
  });
  const obstacles: Box[] = [
    ...ARCHIPELAGOS.flatMap((a) => {
      const dots = a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy));
      const lab = archipelagoLabel(a, proj, 5, 30);
      const lw = 30 * 0.62 * a.name.length;
      return [
        ...dots.map(([x, y]): Box => ({ x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 })),
        { x0: lab.x - lw / 2, y0: lab.y - 26, x1: lab.x + lw / 2, y1: lab.y + 9 },
      ];
    }),
    ...(river ? [chipBox(...proj(104.75, 21.75), river.label, 38)] : []),
    ...icons.map((ic): Box => {
      const [x, y] = proj(ic.lon, ic.lat);
      return { x0: x - 55, y0: y - 55, x1: x + 55, y1: y + 55 };
    }),
  ];
  const labelAt = placeMarkerLabels(pins, 40, obstacles);
  let routeEl: React.ReactNode = null;
  if (route) {
    const [ax, ay] = proj(markers[route.from].lon, markers[route.from].lat);
    const [bx, by] = proj(markers[route.to].lon, markers[route.to].lat);
    // The route reaches its marker by the scene's last spoken word, so a route cued late is drawn faster rather
    // than cut off by the next scene half way to where it is going.
    const lastWord = slot.words.length ? slot.words[slot.words.length - 1].end : slot.duration;
    const end = Math.min(cue(route.until, cue(route.at) + 30), Math.max(lastWord, cue(route.at) + 12));
    const start = Math.min(cue(route.at), end - 12);
    const t = tween(frame, [start, end], [0, 1], {
      motion: true,
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const d = `M${ax},${ay} Q${(ax + bx) / 2 + 300},${(ay + by) / 2} ${bx},${by}`;
    // Point on the quadratic curve at t, for the travelling bowl.
    const cx = (ax + bx) / 2 + 300;
    const cy = (ay + by) / 2;
    const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx;
    const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by;
    routeEl = (
      <g>
        <path d={d} fill="none" stroke={C.red} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray={`${t} 1`} />
        {t > 0 && route.art ? <Art name={route.art} x={px} y={py - 20} scale={0.28} /> : null}
      </g>
    );
  }
  return (
    <AbsoluteFill>
      <Svg opacity={land}>
        <clipPath id="map-frame">
          <rect x={80} y={230} width={920} height={960} rx={28} />
        </clipPath>
        {framed ? <rect x={80} y={230} width={920} height={960} rx={28} fill={`${C.blue}2E`} /> : null}
        <g clipPath={framed ? "url(#map-frame)" : undefined}>
          {/* Law L-001: the country is always drawn through VietnamShape, which includes Hoàng Sa and Trường Sa. */}
          <VietnamShape proj={proj} fill={C.tan} stroke={C.ink} labels={{ fontFamily, fontSize: 30, fill: C.ink }} />
          {river ? (
            <path
              d={riverPath(proj)}
              fill="none"
              stroke={C.blue}
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray={`${ease(frame, riverAt - 8, 30)} 1`}
              strokeDashoffset={-(1 - ease(frame, riverAt - 8, 30))}
            />
          ) : null}
          {icons.map((ic, i) => {
            const [x, y] = clearOfMarkers(proj(ic.lon, ic.lat), markers.map((m) => proj(m.lon, m.lat)));
            const s = pop(frame, cue(ic.at) + (i % 3) * 3);
            if (s <= 0) return null;
            // Art fills a 400×400 box at scale 1; a map icon is about 110px.
            return <Art key={i} name={ic.art} x={x} y={y} scale={s * 0.42} />;
          })}
          {routeEl}
          {markers.map((m, i) => {
            const [x, y] = proj(m.lon, m.lat);
            const s = pop(frame, cue(m.at, 10));
            return <circle key={i} cx={x} cy={y} r={15 * s} fill={C.red} stroke={C.card} strokeWidth={6} />;
          })}
          {/* A name moved off the usual place keeps a line to its pin. */}
          {markers.map((m, i) => {
            const l = labelAt[i];
            if (!l.moved) return null;
            const [x, y] = proj(m.lon, m.lat);
            const b = chipBox(l.x, l.y, m.name, 40);
            const ex = Math.min(b.x1 - 8, Math.max(b.x0 + 8, x));
            const ey = Math.min(b.y1 - 12, Math.max(b.y0 + 12, y));
            return <line key={`l${i}`} x1={x} y1={y} x2={ex} y2={ey} stroke={C.ink} strokeWidth={4} strokeLinecap="round" strokeOpacity={pop(frame, cue(m.at, 10) + 3)} />;
          })}
        </g>
        {framed ? <rect x={80} y={230} width={920} height={960} rx={28} fill="none" stroke={C.ink} strokeWidth={5} /> : null}
      </Svg>
      {river ? (
        <Chip {...at(proj(104.75, 21.75))} p={pop(frame, riverAt)} tone="paper" rotate={-4} size={38}>
          {river.label}
        </Chip>
      ) : null}
      {markers.map((m, i) => {
        return (
          <Chip key={i} x={labelAt[i].x} y={labelAt[i].y} p={pop(frame, cue(m.at, 10) + 3)} size={40} path={`markers.${i}.name`}>
            {m.name}
          </Chip>
        );
      })}
    </AbsoluteFill>
  );
};

const at = ([x, y]: [number, number]) => ({ x, y });

// A map icon is about 110px across; a marker is a pin with its name on a chip to its left (x - 150 … x + 20,
// y - 25 … y + 60). An icon placed on that is moved below and to the right of the marker: the name is on the left
// and a route arrives from the upper right (its curve bows east), so that corner is the one left free.
const ICON = 55;
export const clearOfMarkers = ([x, y]: [number, number], markers: [number, number][]): [number, number] => {
  for (const [mx, my] of markers) {
    const overlaps = x + ICON > mx - 170 && x - ICON < mx + 30 && y + ICON > my - 35 && y - ICON < my + 70;
    if (overlaps) return [mx + 30 + ICON, my + 70 + ICON];
  }
  return [x, y];
};

