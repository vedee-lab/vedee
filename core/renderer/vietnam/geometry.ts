// Where things sit on a picture of Vietnam: the projection, the archipelagos and their names. Pure numbers, no
// drawing and no land outline (that is VietnamShape's alone, law L-001), so a node test can check the layout
// (core/tests/vietnam-labels.test.mjs).

export type MapView = "vietnam" | "north";
type Box = { x: number; y: number; w: number; h: number };
export type Projection = (lon: number, lat: number) => [number, number];

const VIEWS: Record<MapView, { lon: [number, number]; lat: [number, number] }> = {
  vietnam: { lon: [100.6, 116.2], lat: [7.6, 23.9] },
  north: { lon: [103.9, 108.1], lat: [19.4, 22.6] },
};

/** Equirectangular projection (with latitude correction) fitted inside `box`. */
export const makeProjection = (view: MapView, box: Box): Projection => {
  const v = VIEWS[view];
  const k = Math.cos((((v.lat[0] + v.lat[1]) / 2) * Math.PI) / 180);
  const gw = (v.lon[1] - v.lon[0]) * k;
  const gh = v.lat[1] - v.lat[0];
  const s = Math.min(box.w / gw, box.h / gh);
  const ox = box.x + (box.w - gw * s) / 2;
  const oy = box.y + (box.h - gh * s) / 2;
  return (lon, lat) => [ox + (lon - v.lon[0]) * k * s, oy + (v.lat[1] - lat) * s];
};

export type Archipelago = { name: string; lon: number; lat: number; dots: [number, number][]; label: "above" | "below" };

// Archipelagos are too small for the outline data, so they are drawn as labelled dot clusters. Each name sits on
// the open-sea side of its own dots: Hoàng Sa's name below its dots ran into the central coast, where it read as
// a name for the mainland (27/11/2026).
export const ARCHIPELAGOS: Archipelago[] = [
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
    label: "above",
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
    label: "below",
  },
];

/** The centre and baseline of an archipelago's name: just clear of its own dots, on the side it names. */
export const archipelagoLabel = (a: Archipelago, proj: Projection, dotRadius: number, fontSize: number) => {
  const ys = a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy)[1]);
  const [x] = proj(a.lon, a.lat);
  const y = a.label === "above" ? Math.min(...ys) - dotRadius - fontSize * 0.4 : Math.max(...ys) + dotRadius + fontSize * 1.05;
  return { x, y };
};
