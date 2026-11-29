// Where the things on a map scene stand, as pure numbers (no drawing, and no land outline to draw: law L-001's
// VietnamShape is the only place the country is drawn). Nước mắm c07-s1 and outro-s3 were returned twice by the
// director (29/11/2026): a name stood over Phú Quốc, names over the coast, an icon on Cà Mau's cape and another
// afloat far from its dot. So the land itself is a fact the layout knows: the outline in VIETNAM_POLYGONS, projected
// like the picture, is tested against a box. An island (every outline but the mainland) is a hard obstacle for a
// name and for an icon; an icon never stands on land at all; a pin is always left clear.
import { ARCHIPELAGOS, archipelagoLabel, type Projection } from "./geometry";
import { placeMarkerLabels, type Box, type Placed, type Terrain } from "./labels";
import { VIETNAM_POLYGONS } from "./vietnam-geo";

type Pt = [number, number];

const inBox = ([x, y]: Pt, b: Box) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
const inPoly = ([x, y]: Pt, poly: Pt[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
// Liang–Barsky: does the segment a→b cross the box?
const segmentHits = ([ax, ay]: Pt, [bx, by]: Pt, b: Box) => {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  for (const [p, q] of [[-dx, ax - b.x0], [dx, b.x1 - ax], [-dy, ay - b.y0], [dy, b.y1 - ay]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
};
const polyHits = (poly: Pt[], b: Box) =>
  poly.some((p) => inBox(p, b)) ||
  poly.some((p, i) => segmentHits(p, poly[(i + 1) % poly.length], b)) ||
  inPoly([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], poly);
const grow = (b: Box, r: number): Box => ({ x0: b.x0 - r, y0: b.y0 - r, x1: b.x1 + r, y1: b.y1 + r });

/** What is land under a projection: every outline, or every outline but the mainland (the islands). */
export const makeTerrain = (proj: Projection): Terrain => {
  const polys = VIETNAM_POLYGONS.map((p) => p.map(([lon, lat]): Pt => proj(lon, lat)));
  const mainland = polys.reduce((best, p) => (p.length > best.length ? p : best), polys[0]);
  const islands = polys.filter((p) => p !== mainland);
  return {
    land: (b) => polys.some((p) => polyHits(p, b)),
    island: (b) => islands.some((p) => polyHits(p, b)),
    sea: (x, y) => !polys.some((p) => inPoly([x, y], p)),
  };
};

/** What names and icons must keep clear of apart from land: the archipelagos' dots and names, the river's name. */
export const archipelagoBoxes = (proj: Projection): Box[] =>
  ARCHIPELAGOS.flatMap((a) => {
    const dots = a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy));
    const lab = archipelagoLabel(a, proj, 5, 30);
    const lw = 30 * 0.62 * a.name.length;
    return [
      ...dots.map(([x, y]): Box => ({ x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 })),
      { x0: lab.x - lw / 2, y0: lab.y - 26, x1: lab.x + lw / 2, y1: lab.y + 9 },
    ];
  });

/** An icon is drawn at this scale of its 400-unit art box (MapScene.tsx uses it too): up to 168 px across. */
export const ICON_SCALE = 0.42;
/** Half the room an icon at full size is given: all of its art box, so a drawing that fills it still stays off land. */
export const ICON_HALF = (400 * ICON_SCALE) / 2;
/** An icon that finds no free sea at full size is shrunk through these fractions; at none it is left out. */
const SHRINK = [1, 0.75, 0.55, 0.4];
/** An icon farther than this from its coordinates is joined to it by a thin line. */
export const ICON_TETHER = 70;
const PIN = 24;
const SAFE = { x0: 60, y0: 200, x1: 1020, y1: 1180 };
const overlap = (a: Box, b: Box, gap = 0) => a.x0 < b.x1 + gap && a.x1 + gap > b.x0 && a.y0 < b.y1 + gap && a.y1 + gap > b.y0;

export type PlacedIcon = { x: number; y: number; at: Pt; moved: boolean; tether: boolean; /** fraction of full size, 0 when no sea has room (the icon is not drawn) */ shrink: number };

/**
 * A place for each icon: its own coordinates when its box is clear, else the nearest spot on the open sea (the first
 * on rings of growing radius, so the answer is the same every frame) where it touches no land, no pin, no archipelago,
 * no other icon and stays in the safe area. If the sea has no room at full size the icon is shrunk (SHRINK); if there is none even for the smallest, `shrink` is 0 and the icon is not drawn (never left on land); the scene reports that (droppedIcons).
 */
export const placeIcons = (icons: Pt[], pins: Pt[], terrain: Terrain, obstacles: Box[]): PlacedIcon[] => {
  const taken: Box[] = [];
  const pinBoxes = pins.map(([x, y]) => grow({ x0: x, y0: y, x1: x, y1: y }, PIN));
  const clear = (x: number, y: number, h: number) => {
    const b: Box = { x0: x - h, y0: y - h, x1: x + h, y1: y + h };
    return (
      b.x0 >= SAFE.x0 && b.x1 <= SAFE.x1 && b.y0 >= SAFE.y0 && b.y1 <= SAFE.y1 &&
      !terrain.land(grow(b, 4)) &&
      !obstacles.some((o) => overlap(b, o, 4)) &&
      !pinBoxes.some((o) => overlap(b, o, 6)) &&
      !taken.some((o) => overlap(b, o, 10))
    );
  };
  return icons.map(([x, y]) => {
    let pick: Pt | undefined;
    let shrink = 0;
    for (const f of SHRINK) {
      const h = ICON_HALF * f;
      if (clear(x, y, h)) pick = [x, y];
      for (let r = 12; !pick && r <= 900; r += 12) {
        const n = Math.max(8, Math.round((2 * Math.PI * r) / 24));
        for (let k = 0; k < n && !pick; k++) {
          const a = (2 * Math.PI * k) / n;
          const c: Pt = [x + r * Math.cos(a), y + r * Math.sin(a)];
          if (clear(c[0], c[1], h)) pick = c;
        }
      }
      if (pick) {
        shrink = f;
        break;
      }
    }
    // No sea has room even for the smallest: the icon is not drawn rather than left on land.
    if (!pick) return { x, y, at: [x, y], moved: false, tether: false, shrink: 0 };
    const h = ICON_HALF * shrink;
    taken.push({ x0: pick[0] - h, y0: pick[1] - h, x1: pick[0] + h, y1: pick[1] + h });
    const d = Math.hypot(pick[0] - x, pick[1] - y);
    return { x: pick[0], y: pick[1], at: [x, y], moved: d > 0, tether: d > ICON_TETHER, shrink };
  });
};

/** The note for each icon left out, in the order the icons are given; the probe reports them and `vedee layout` warns. */
export const droppedIcons = (icons: { art: string }[], placed: PlacedIcon[]): string[] =>
  icons.flatMap((ic, i) => (placed[i].shrink ? [] : [`icon ${ic.art} has no room on the sea and is left out`]));

export type MapLayout = { labels: Placed[]; icons: PlacedIcon[]; pins: Pt[] };

/** The whole map scene's layout: icons first (they need only the land and the pins), then the names around them. */
export const layoutMap = (
  proj: Projection,
  markers: { name: string; lon: number; lat: number }[],
  icons: { lon: number; lat: number }[],
  extra: Box[] = [],
  size = 40,
): MapLayout => {
  const terrain = makeTerrain(proj);
  const fixed = [...archipelagoBoxes(proj), ...extra];
  const pins = markers.map((m) => proj(m.lon, m.lat));
  const placed = placeIcons(icons.map((ic) => proj(ic.lon, ic.lat)), pins, terrain, fixed);
  const iconBoxes = placed.filter((p) => p.shrink).map((p): Box => ({ x0: p.x - ICON_HALF * p.shrink, y0: p.y - ICON_HALF * p.shrink, x1: p.x + ICON_HALF * p.shrink, y1: p.y + ICON_HALF * p.shrink }));
  const labels = placeMarkerLabels(pins.map(([x, y], i) => ({ x, y, text: markers[i].name })), size, [...fixed, ...iconBoxes], undefined, terrain);
  return { labels, icons: placed, pins };
};
