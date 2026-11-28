// Import rules for code that plugs into the renderer, shared by the repository's eslint.config.mjs and the
// configuration `vedee lint` / `vedee check` apply to a workspace's channels and projects.

// Laws L-001 and L-002: the country is drawn only through VietnamShape (core/renderer/vietnam/), from Vedee's own data, which
// always includes the Hoàng Sa and Trường Sa archipelagos. Map libraries, tile services and generic world
// datasets draw borders and islands their own way, so none of them may be used anywhere in the renderer.
// Name of this rule in laws.json: "no-map-libraries".
export const MAP_MESSAGE = "Bản đồ chỉ được vẽ qua VietnamShape của Vedee (luật L-001, L-002). Không dùng thư viện bản đồ hay dữ liệu bản đồ bên ngoài.";
export const MAP_PACKAGES = [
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
export const MAP_SCOPES = ["@mapbox/*", "@maptiler/*", "@deck.gl/*", "@turf/*", "@vis.gl/*"];

// GSAP is used in one place only (core/renderer/gsap/), behind Vedee's own timing: everything else animates with
// Remotion's interpolate() and the voice cues. Keeping it there keeps one animation system to read and lets GSAP
// be removed in one place if its terms or Remotion's support change.
export const GSAP_MESSAGE = "GSAP chỉ được dùng trong core/renderer/gsap/; nơi khác dùng interpolate() và mốc lời của Vedee.";

// Channels and projects reach the renderer only through "@vedee/core", plus React and Remotion themselves (which
// the renderer's bundler always resolves to its own copy). Anything else would have to be installed in the
// workspace, and could draw outside Vedee's rules.
export const KIT_MESSAGE = 'Kênh và dự án chỉ import "@vedee/core", "react", "remotion" và file của chính mình.';
export const KIT_ONLY = ["*", "!react", "!remotion", "!@vedee", "@vedee/*", "!@vedee/core", "!.*", "!./**", "!../**"];

/** Options for no-restricted-imports: map libraries always; GSAP unless allowed; nothing beyond the kit if asked. */
export const restrictions = ({ gsap = false, kitOnly = false } = {}) => ({
  paths: [...MAP_PACKAGES.map((name) => ({ name, message: MAP_MESSAGE })), ...(gsap ? [] : ["gsap", "@remotion/gsap"].map((name) => ({ name, message: GSAP_MESSAGE })))],
  patterns: [
    { group: MAP_PACKAGES.map((name) => `${name}/*`), message: MAP_MESSAGE },
    { group: MAP_SCOPES, message: MAP_MESSAGE },
    ...(gsap ? [] : [{ group: ["gsap/*"], message: GSAP_MESSAGE }]),
    ...(kitOnly ? [{ group: KIT_ONLY, message: KIT_MESSAGE }] : []),
  ],
});

// ADR 0006: scenes animate through Vedee's timing (tween, pop, ease, drawIn from "@vedee/core" or ../timing),
// which reports each animation's span to the layout check (Q1). A bare Remotion interpolate() would animate
// something no checkpoint looks at. Options for no-restricted-syntax.
export const TWEEN_MESSAGE = "Cảnh chuyển động qua tween(), pop(), ease(), drawIn() của Vedee, không gọi interpolate() của Remotion trực tiếp: kiểm tra bố cục chỉ đo được chuyển động báo qua các hàm này (ADR 0006).";
export const noBareInterpolate = [
  { selector: "ImportSpecifier[imported.name='interpolate']", message: TWEEN_MESSAGE },
  { selector: "MemberExpression[property.name='interpolate'][object.name=/^(Remotion|remotion)$/]", message: TWEEN_MESSAGE },
];
