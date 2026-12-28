// What a new video is made with (ADR 0036): five of core's scene types and two transitions, no effects. The other scene
// types, transitions and effects stay in the catalog, so an approved video still checks and renders as it was; they are
// only no longer offered to, or accepted from, the agents that write a new storyboard or direction.
import { coreCatalog } from "./catalog.mjs";

export const SCENES = ["open-stage", "stat", "compare", "units", "map"];
export const TRANSITIONS = ["cut", "fade"];

const keep = (all, wanted) => Object.fromEntries(Object.entries(all ?? {}).filter(([name]) => wanted(name)));

/**
 * The catalog an agent works from: core's short list plus every scene the channel or the project wrote itself.
 * @param {object} catalog  what loadCatalog returns
 * @param {{ scenes: object[] }|null} previous  the storyboard being redone: what it already uses stays allowed, so that a
 *   returned scene of an older video can be mended without restaging the others
 */
export const repertoire = (catalog, previous = null) => {
  const core = coreCatalog();
  const scenes = previous?.scenes ?? [];
  const has = (pick) => new Set(scenes.flatMap(pick));
  const types = has((sc) => [sc.type]);
  const transitions = has((sc) => (sc.transition ? [sc.transition] : []));
  const effects = has((sc) => (sc.effects ?? []).map((e) => e.type));
  return {
    ...catalog,
    scenes: keep(catalog.scenes, (t) => SCENES.includes(t) || !(t in core.scenes) || types.has(t)),
    transitions: keep(catalog.transitions, (t) => TRANSITIONS.includes(t) || transitions.has(t)),
    specialTransitions: catalog.specialTransitions.filter((t) => transitions.has(t)),
    effects: keep(catalog.effects, (t) => effects.has(t)),
  };
};
