// Laws L-001 and L-002 (check "core-map"): the scene and the art that draw the country belong to core. No channel,
// project or illustration may register under these names, because a later registration would replace the map that
// always includes the Hoàng Sa and Trường Sa archipelagos. The pipeline reads the same list (owned.json).
import owned from "./owned.json";

/** The names in `scenes` and `art` that would replace core's map, as readable labels. */
export const mapNameClashes = (scenes: string[], art: string[]) => [
  ...scenes.filter((n) => owned.scenes.includes(n)).map((n) => `scene "${n}"`),
  ...art.filter((n) => owned.art.includes(n)).map((n) => `art "${n}"`),
];
