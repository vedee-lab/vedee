// Far islands and the entities of Hoàng Sa and Trường Sa, as points: Natural Earth 10m "land"
// (https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/, public domain). Each point is the centre of
// the bounding box of one Natural Earth land polygon; at the map's scale every one of them is a few pixels, so they are
// drawn as dots (VietnamShape). Selection (a polygon less than 0.6° wide whose centre lies in the window):
//   Hoàng Sa: lon 111.0–112.9, lat 15.5–17.2        Trường Sa: lon 111.4–116.1, lat 7.7–12.1
// Cồn Cỏ, the Trường Sa islands marked "published" below and Louisa Reef are not in Natural Earth: each point is the published
// coordinate of the island (Cồn Cỏ 17.16°N 107.34°E). Phú Quốc,
// Côn Đảo, Cát Bà and the other large islands are outlines in vietnam-geo.ts.
// Names are Vietnamese (they are what a person reads); the rest is data.

export type FarIsland = { name: string; lon: number; lat: number; source: "Natural Earth 10m land" | "published coordinate" };

export const FAR_ISLANDS: FarIsland[] = [
  { name: "Bạch Long Vĩ", lon: 107.737, lat: 20.132, source: "Natural Earth 10m land" },
  { name: "Cô Tô", lon: 107.765, lat: 20.979, source: "Natural Earth 10m land" },
  { name: "Cồn Cỏ", lon: 107.34, lat: 17.16, source: "published coordinate" },
  { name: "Lý Sơn", lon: 109.121, lat: 15.381, source: "Natural Earth 10m land" },
  { name: "Phú Quý", lon: 108.946, lat: 10.527, source: "Natural Earth 10m land" },
  { name: "Thổ Chu", lon: 103.471, lat: 9.294, source: "Natural Earth 10m land" },
  { name: "Hòn Khoai", lon: 104.836, lat: 8.433, source: "Natural Earth 10m land" },
];;

/** Hoàng Sa: one [lon, lat] per Natural Earth land polygon in its window. */
export const HOANG_SA_ENTITIES: [number, number][] = [
  [112.199, 16.974],
  [112.315, 16.953],
  [112.326, 16.943],
  [112.337, 16.928],
  [112.332, 16.831],
  [112.731, 16.664],
  [111.68, 16.58],
  [111.704, 16.574],
  [111.673, 16.571],
  [111.66, 16.545],
  [111.714, 16.545],
  [111.605, 16.529],
  [111.743, 16.459],
  [111.703, 16.452],
  [111.712, 16.449],
  [111.508, 16.443],
  [111.759, 16.046],
  [111.201, 15.782],
];

/** Trường Sa: one [lon, lat] per Natural Earth land polygon in its window. */
export const TRUONG_SA_ENTITIES: [number, number][] = [
  [115.015, 11.113],
  [114.279, 11.046],
  [115.839, 10.828],
  [115.823, 10.728],
  [114.455, 10.393],
  [114.363, 10.373],
  [114.466, 10.373],
  [115.367, 10.238],
  [114.365, 10.181],
  [114.242, 10.178],
  [114.034, 10.016],
  [115.508, 9.93],
  [115.515, 9.928],
  [115.533, 9.928],
  [114.361, 9.769],
  [114.376, 9.686],
  [113.694, 8.97],
  [115.24, 8.371],
  [115.273, 8.371],
  [115.414, 8.345],
  [113.341, 8.265],
  [111.92, 8.645], // Trường Sa Lớn (published coordinate)
  [112.92, 7.87], // An Bang (published coordinate)
  [113.68, 8.85], // Phan Vinh (published coordinate)
  [114.333, 9.885], // Sinh Tồn (published coordinate)
  [114.365, 10.18], // Nam Yết (published coordinate)
  [114.48, 10.38], // Sơn Ca (published coordinate)
  [114.33, 11.425], // Song Tử Tây (published coordinate)
  [113.78, 6.31], // Louisa Reef, the south-most of the group (published coordinate)
];
