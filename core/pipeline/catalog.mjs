import fs from "node:fs";
import { channelPath, corePath, projectsPath } from "./paths.mjs";

// The scene catalog the storyboard phase picks from and the checks validate against. What each scene is for, its
// props schema and the names of marks, feels, papers... live here with the pipeline (scene-catalog.json), so
// rewording a description does not change the renderer or make a finished video out of date (O6). The two values
// the renderer itself draws with, transitionFrames and paperShade, stay in core/renderer/shared.json and are
// merged in, so the checks read the same numbers the renderer draws.

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const CORE_MAP = read(corePath("renderer", "vietnam", "owned.json"));
// Scene names core draws itself besides the map's (the tableau, G3): no channel or project scene may take them.
const CORE_OWNED = read(corePath("renderer", "core-owned.json")).scenes;

const pick = (obj, names) => Object.fromEntries(names.filter((n) => n in obj).map((n) => [n, obj[n]]));

const coreCatalog = () => ({ ...read(corePath("pipeline", "scene-catalog.json")), ...read(corePath("renderer", "shared.json")) });
const channelCatalog = (workspace, channelId) => {
  const chPath = channelPath(workspace, channelId, "catalog.json");
  return fs.existsSync(chPath) ? read(chPath) : { scenes: {}, art: {} };
};
/** A project's own catalog (P0): the scenes and art one video adds, e.g. a tableau it pilots before the channel has it. */
const projectCatalog = (workspace, projectId) => {
  const file = projectId ? projectsPath(workspace, projectId, "catalog.json") : null;
  return file && fs.existsSync(file) ? read(file) : { scenes: {}, art: {} };
};

/** What a channel's catalog (`channels/<id>/catalog.json`) may not hold: a scene under a name core owns. */
export function channelCatalogProblems(workspace, channelId) {
  return Object.keys(channelCatalog(workspace, channelId).scenes ?? {})
    .filter((n) => CORE_OWNED.includes(n))
    .map((n) => `channel catalog: scene "${n}" is core's (core draws it itself now); rename the channel's own scene`);
}

/**
 * The names a project's catalog may not take, each with why: core's and the channel's names stay theirs, so a project
 * adds scenes and art but never redefines one; the map's names are core's under law L-001 (check
 * "core-map"). loadCatalog leaves such entries out; `vedee check` reports them.
 */
export function projectCatalogProblems(workspace, channelId, projectId) {
  const core = coreCatalog();
  const ch = channelCatalog(workspace, channelId);
  const own = projectCatalog(workspace, projectId);
  const problems = [];
  for (const kind of ["scenes", "art"]) {
    const what = kind === "scenes" ? "scene" : "art";
    for (const name of Object.keys(own[kind] ?? {})) {
      // check "core-map"
      if (CORE_MAP[kind].includes(name)) problems.push(`project catalog: ${what} "${name}" would replace core's map of Vietnam [law L-001] [check core-map]; rename it`);
      else if (name in (core[kind] ?? {})) problems.push(`project catalog: ${what} "${name}" is core's; a project adds new names and never redefines one: rename it${CORE_OWNED.includes(name) ? " (core's own now does what yours did)" : ""}`);
      else if (name in (ch[kind] ?? {})) problems.push(`project catalog: ${what} "${name}" is the channel's; a project adds new names and never redefines one: rename it`);
    }
  }
  return problems;
}

/**
 * Scenes and ready-made art a project may use: core + its channel + the project's own (`projects/<id>/catalog.json`),
 * when a project id is given. A project only adds names core and the channel do not use (projectCatalogProblems).
 */
export function loadCatalog(workspace, channelId, projectId = null) {
  const core = coreCatalog();
  const ch = channelCatalog(workspace, channelId);
  const own = projectCatalog(workspace, projectId);
  const fresh = (kind) => Object.fromEntries(Object.entries(own[kind] ?? {}).filter(([n]) => !(n in (core[kind] ?? {})) && !(n in (ch[kind] ?? {})) && !CORE_MAP[kind].includes(n)));
  return {
    // The scene names this project adds itself.
    ownScenes: Object.keys(fresh("scenes")),
    conventions: core.conventions,
    // Core's map entries come last, so a channel's catalog cannot redefine them (check "core-map").
    scenes: { ...core.scenes, ...ch.scenes, ...fresh("scenes"), ...pick(core.scenes, [...CORE_MAP.scenes, ...CORE_OWNED]) },
    art: { ...core.art, ...ch.art, ...fresh("art"), ...pick(core.art, CORE_MAP.art) },
    sounds: ch.sounds ?? {},
    transitions: core.transitions,
    transitionFrames: core.transitionFrames,
    specialTransitions: core.specialTransitions ?? [],
    focus: core.focus,
    tableauLayouts: core.tableauLayouts,
    tableauMoves: core.tableauMoves,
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
    finishes: core.finishes,
  };
}
