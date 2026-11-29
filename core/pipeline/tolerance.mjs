// The numbers the machine checks read: one source, the `tolerance` of a base law in core/laws.json (docs/laws-v2.md).
// A check never types its own threshold; it asks for the group's tolerance. `{}` is zero tolerance: nothing may be
// off. Only acceptance thresholds live here; the renderer's drawing constants do not (no number in two places).
import fs from "node:fs";
import { corePath } from "./paths.mjs";

let cached;
const baseLaws = () => (cached ??= JSON.parse(fs.readFileSync(corePath("laws.json"), "utf8")).laws);

/** The tolerance of the base law of `group` ("layout", "readable"…), as written in core/laws.json. */
export const tolerance = (group) => {
  const law = baseLaws().find((l) => l.group === group);
  if (!law) throw new Error(`no base law of group "${group}" in core/laws.json`);
  return law.tolerance ?? {};
};
