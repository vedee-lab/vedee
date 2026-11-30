import React, { useContext } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Chip, siblingSize } from "../chrome";
import { Art } from "../registry";
import { Svg } from "../scenes/parts";
import { C, fontFamily } from "../theme";
import { ease, pop, tween, useScene } from "../timing";
import { makeProjection, riverPath, VietnamShape, type MapView } from "./VietnamMap";
import { chipBox, leaderSegment } from "./labels";
import { DOT_RADIUS } from "./geometry";
import { ClearingsContext } from "../zones";
import { droppedIcons, ICON_SCALE, layoutMap, routeBow } from "./place";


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
  // Structural guarantee (L-001, issue #154): nothing of the chapter's backdrop is drawn over the land or the
  // islands. The scene asks for a clearing over the whole map box, which Video.tsx draws as the video's own paper
  // under the scene's pictures; it follows the camera with the scene, so it covers the map however the camera moves.
  // An ellipse is solid out to 0.9 of its radius, so its solid part is made to hold the box's corners (the √2 factor).
  const clearings = useContext(ClearingsContext);
  const SOLID = 0.9;
  const cw = Math.round((940 * Math.SQRT2 * 1.02) / SOLID);
  const ch = Math.round((980 * Math.SQRT2 * 1.02) / SOLID);
  clearings?.push({ left: Math.round(540 - cw / 2), top: Math.round(710 - ch / 2), width: cw, height: ch, solid: SOLID, shown: land });
  const riverAt = river ? cue(river.at) : 0;
  // Where things stand (place.ts): icons first, moved off land to the nearest free sea, then each marker's name on
  // the first free place that covers no pin, island, archipelago, icon or other name.
  // Marker names are siblings: one size, the size at which the longest fits (ADR 0013; was check label-size-even).
  // Placement, leader lines and chips all use it.
  const nameSize = siblingSize(markers.map((m) => m.name), 40);
  const layout = layoutMap(
    proj,
    markers,
    icons,
    river ? [chipBox(...proj(104.75, 21.75), river.label, 38)] : [],
    nameSize,
  );
  const labelAt = layout.labels;
  // An icon the sea has no room for is not drawn; the layout probe reads these notes and `vedee layout` warns of each.
  const dropped = droppedIcons(icons, layout.icons);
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
    // The curve bows east by 300 px unless that would run over an island or the archipelagos (place.ts).
    const bow = routeBow([ax, ay], [bx, by], layout.terrain, layout.bans);
    const d = `M${ax},${ay} Q${(ax + bx) / 2 + bow},${(ay + by) / 2} ${bx},${by}`;
    // Point on the quadratic curve at t, for the travelling bowl.
    const cx = (ax + bx) / 2 + bow;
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
      {dropped.map((note) => (
        <span key={note} data-note={note} />
      ))}
      <Svg opacity={land}>
        <clipPath id="map-frame">
          <rect x={80} y={230} width={920} height={960} rx={28} />
        </clipPath>
        {framed ? <rect x={80} y={230} width={920} height={960} rx={28} fill={`${C.blue}2E`} /> : null}
        <g clipPath={framed ? "url(#map-frame)" : undefined}>
          {/* Law L-001: the country is always drawn through VietnamShape, which includes Hoàng Sa and Trường Sa. */}
          <VietnamShape proj={proj} fill={C.tan} stroke={C.ink} labels={{ fontFamily, fontSize: 30, fill: C.ink }} dotRadius={DOT_RADIUS} />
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
            const { x, y, at: from, tether, shrink } = layout.icons[i];
            const s = pop(frame, cue(ic.at) + (i % 3) * 3);
            if (s <= 0 || !shrink) return null;
            // Art fills a 400×400 box at scale 1, drawn at ICON_SCALE (place.ts, which keeps that box off land). An icon moved far off its coordinates
            // keeps a thin line to them.
            return (
              <g key={i}>
                {tether ? (
                  <g>
                    <line x1={from[0]} y1={from[1]} x2={x} y2={y} stroke={C.ink} strokeWidth={3} strokeLinecap="round" strokeOpacity={s} />
                    <circle cx={from[0]} cy={from[1]} r={6} fill={C.ink} fillOpacity={s} />
                  </g>
                ) : null}
                <Art name={ic.art} x={x} y={y} scale={s * ICON_SCALE * shrink} />
              </g>
            );
          })}
          {routeEl}
          {markers.map((m, i) => {
            const [x, y] = proj(m.lon, m.lat);
            const s = pop(frame, cue(m.at, 10));
            return <circle key={i} cx={x} cy={y} r={15 * s} fill={C.red} stroke={C.card} strokeWidth={6} />;
          })}
          {/* A name moved off the usual place keeps a line to its pin. */}
          {markers.map((m, i) => {
            const [x, y] = proj(m.lon, m.lat);
            const seg = leaderSegment({ x, y }, labelAt[i], m.name, nameSize);
            if (!seg) return null;
            return <line key={`l${i}`} x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke={C.ink} strokeWidth={4} strokeLinecap="round" strokeOpacity={pop(frame, cue(m.at, 10) + 3)} />;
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
          <Chip key={i} x={labelAt[i].x} y={labelAt[i].y} p={pop(frame, cue(m.at, 10) + 3)} size={nameSize} path={`markers.${i}.name`}>
            {m.name}
          </Chip>
        );
      })}
    </AbsoluteFill>
  );
};

const at = ([x, y]: [number, number]) => ({ x, y });
