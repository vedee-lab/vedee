// Where things sit on a picture of Vietnam: the projection, the archipelagos and their names. Pure numbers, no
// drawing and no land outline (that is VietnamShape's alone, law L-001), so a node test can check the layout
// (core/tests/vietnam-labels.test.mjs).

import { FAR_ISLANDS, HOANG_SA_ENTITIES, TRUONG_SA_ENTITIES } from "./islets-geo";

export type MapView = "vietnam" | "north";
type Box = { x: number; y: number; w: number; h: number };
export type Projection = (lon: number, lat: number) => [number, number];

const VIEWS: Record<MapView, { lon: [number, number]; lat: [number, number] }> = {
  // The whole country, with Hoàng Sa and Trường Sa whole: east to 117.8°Đ and south to 5.9°B leave room round every
  // entity drawn (the south-most is Louisa Reef, 6.3°B). It was 116.2°Đ and 7.6°B before the entities were drawn.
  vietnam: { lon: [100.6, 117.8], lat: [5.9, 23.9] },
  north: { lon: [103.9, 108.1], lat: [19.4, 22.6] },
};

/** The longitude and latitude a view shows. */
export const viewBounds = (view: MapView) => VIEWS[view];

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

/** Radius of an island's dot on the map scene, and the one number every layout uses for it (place.ts). */
export const DOT_RADIUS = 5;

// Each archipelago is the entities Natural Earth has for it (islets-geo.ts), one dot each at the real position, so that
// the picture covers the real extent of both. Each name sits on the open-sea side of its own dots: Hoàng Sa's name
// below its dots ran into the central coast, where it read as a name for the mainland (27/11/2026); Trường Sa's is above
// its dots, because the south-most of them is at the bottom of the view. `lon`/`lat` is
// where the name is centred; the dots are stored as offsets from it.
const around = (name: string, lon: number, lat: number, label: "above" | "below", entities: [number, number][]): Archipelago => ({
  name,
  lon,
  lat,
  dots: entities.map(([x, y]): [number, number] => [Number((x - lon).toFixed(3)), Number((y - lat).toFixed(3))]),
  label,
});
export const ARCHIPELAGOS: Archipelago[] = [
  around("Hoàng Sa", 111.7, 16.5, "above", HOANG_SA_ENTITIES),
  around("Trường Sa", 114.0, 9.9, "above", TRUONG_SA_ENTITIES),
];

export { FAR_ISLANDS };

/** The name of the sea, fixed by core (the map of the whole country): where it is centred, in the open sea between the
 *  central coast and the archipelagos. */
export const SEA_NAME = { text: "Biển Đông", lon: 112.6, lat: 13.7 };

/** Where the sea's name is drawn (its baseline's centre) and the room it takes: the layout keeps clear of it. */
export const seaLabel = (proj: Projection, fontSize: number) => {
  const [x, y] = proj(SEA_NAME.lon, SEA_NAME.lat);
  const w = fontSize * 0.6 * SEA_NAME.text.length;
  return { x, y, box: { x0: x - w / 2 - 6, y0: y - fontSize * 0.9, x1: x + w / 2 + 6, y1: y + fontSize * 0.35 } };
};

/** The centre and baseline of an archipelago's name: just clear of its own dots, on the side it names. */
export const archipelagoLabel = (a: Archipelago, proj: Projection, dotRadius: number, fontSize: number) => {
  const ys = a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy)[1]);
  const [x] = proj(a.lon, a.lat);
  const y = a.label === "above" ? Math.min(...ys) - dotRadius - fontSize * 0.4 : Math.max(...ys) + dotRadius + fontSize * 1.05;
  return { x, y };
};
