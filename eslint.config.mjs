import { config } from "@remotion/eslint-config-flat";

// Laws L-001 and L-002: the country is drawn only through VietnamShape, from the channel's own data, which
// always includes the Hoàng Sa and Trường Sa archipelagos. Map libraries, tile services and generic world
// datasets draw borders and islands their own way, so none of them may be used anywhere in the renderer.
const MAP_MESSAGE = "Bản đồ chỉ được vẽ qua VietnamShape của kênh (luật L-001, L-002). Không dùng thư viện bản đồ hay dữ liệu bản đồ bên ngoài.";
const MAP_PACKAGES = [
  "maplibre-gl",
  "mapbox-gl",
  "react-map-gl",
  "leaflet",
  "react-leaflet",
  "ol",
  "cesium",
  "resium",
  "d3-geo",
  "topojson-client",
  "world-atlas",
  "@turf/turf",
];
const MAP_SCOPES = ["@mapbox/*", "@maptiler/*", "@deck.gl/*", "@turf/*", "@vis.gl/*"];

export default [
  ...config,
  {
    // Name of this rule in laws.json: "no-map-libraries".
    files: ["core/**", "channels/**", "projects/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: MAP_PACKAGES.map((name) => ({ name, message: MAP_MESSAGE })),
          patterns: [
            { group: MAP_PACKAGES.map((name) => `${name}/*`), message: MAP_MESSAGE },
            { group: MAP_SCOPES, message: MAP_MESSAGE },
          ],
        },
      ],
    },
  },
];
