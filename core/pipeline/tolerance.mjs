// The numbers the machine checks read: one source, the `tolerance` of a base law in core/laws.json (docs/laws-v2.md).
// A check never types its own threshold; it asks for the group's tolerance. `{}` is zero tolerance: nothing may be
// off. The renderer's drawing constants do not live here; a number no check reads yet (L-008's cameraScale, overshoot) is kept for the director.
import fs from "node:fs";
import { corePath } from "./paths.mjs";

let cached;
const baseLaws = () => (cached ??= JSON.parse(fs.readFileSync(corePath("laws.json"), "utf8")).laws);

/**
 * The tolerance of the base law of `group` ("layout", "readable"…), as written in core/laws.json. A law may carry
 * `profiles.<name>`: numbers that replace the base ones for a channel of that video profile (ADR 0017); no profile,
 * or one the law does not list, reads the base numbers.
 */
export const tolerance = (group, profile) => {
  const law = baseLaws().find((l) => l.group === group);
  if (!law) throw new Error(`no base law of group "${group}" in core/laws.json`);
  return { ...(law.tolerance ?? {}), ...((profile && law.profiles?.[profile]) || {}) };
};
