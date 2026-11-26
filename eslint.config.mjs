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

// GSAP is used in one place only (core/renderer/gsap/), behind Vedee's own timing: everything else animates with
// Remotion's interpolate() and the voice cues. Keeping it there keeps one animation system to read and lets GSAP
// be removed in one place if its terms or Remotion's support change.
const GSAP_MESSAGE = "GSAP chỉ được dùng trong core/renderer/gsap/; nơi khác dùng interpolate() và mốc lời của Vedee.";
const mapRestrictions = (gsapToo) => ({
  paths: [...MAP_PACKAGES.map((name) => ({ name, message: MAP_MESSAGE })), ...(gsapToo ? ["gsap", "@remotion/gsap"].map((name) => ({ name, message: GSAP_MESSAGE })) : [])],
  patterns: [
    { group: MAP_PACKAGES.map((name) => `${name}/*`), message: MAP_MESSAGE },
    { group: MAP_SCOPES, message: MAP_MESSAGE },
    ...(gsapToo ? [{ group: ["gsap/*"], message: GSAP_MESSAGE }] : []),
  ],
});

export default [
  ...config,
  {
    // Name of this rule in laws.json: "no-map-libraries".
    files: ["core/**", "channels/**", "projects/**"],
    rules: { "no-restricted-imports": ["error", mapRestrictions(true)] },
  },
  {
    // The one place GSAP may be imported. Map libraries stay forbidden here too.
    files: ["core/renderer/gsap/**"],
    rules: { "no-restricted-imports": ["error", mapRestrictions(false)] },
  },
];
