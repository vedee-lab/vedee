import fs from "node:fs";
import { channelPath, corePath } from "./paths.mjs";

// The scene catalog the storyboard phase picks from and the checks validate against. What each scene is for, its
// props schema and the names of marks, feels, papers... live here with the pipeline (scene-catalog.json), so
// rewording a description does not change the renderer or make a finished video out of date (O6). The two values
// the renderer itself draws with, transitionFrames and paperShade, stay in core/renderer/shared.json and are
// merged in, so the checks read the same numbers the renderer draws.

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const CORE_MAP = read(corePath("renderer", "vietnam", "owned.json"));

const pick = (obj, names) => Object.fromEntries(names.filter((n) => n in obj).map((n) => [n, obj[n]]));

/** Scenes and ready-made art a project may use: core + its channel. */
export function loadCatalog(workspace, channelId) {
  const core = { ...read(corePath("pipeline", "scene-catalog.json")), ...read(corePath("renderer", "shared.json")) };
  const chPath = channelPath(workspace, channelId, "catalog.json");
  const ch = fs.existsSync(chPath) ? read(chPath) : { scenes: {}, art: {} };
  return {
    conventions: core.conventions,
    // Core's map entries come last, so a channel's catalog cannot redefine them (check "core-map").
    scenes: { ...core.scenes, ...ch.scenes, ...pick(core.scenes, CORE_MAP.scenes) },
    art: { ...core.art, ...ch.art, ...pick(core.art, CORE_MAP.art) },
    sounds: ch.sounds ?? {},
    transitions: core.transitions,
    transitionFrames: core.transitionFrames,
    specialTransitions: core.specialTransitions ?? [],
    focus: core.focus,
    motions: core.motions,
    effects: core.effects,
    effectTargets: core.effectTargets,
    marks: core.marks,
    markKinds: core.markKinds,
    ambience: core.ambience,
    papers: core.papers,
    paperShade: core.paperShade,
    titleStyles: core.titleStyles,
    feels: core.feels,
  };
}
