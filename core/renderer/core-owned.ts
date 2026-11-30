// Scene names core draws itself and no channel or project may register under (the tableau, G3, 30/11/2026): a later
// registration would replace core's scene, and a channel's own scene of that name would be checked against core's
// props. This is not the map's list (vietnam/owned.json, law L-001). The pipeline reads the same list (core-owned.json).
import owned from "./core-owned.json";

/** The names in `scenes` that core owns, as readable labels. */
export const coreSceneClashes = (scenes: string[]) => scenes.filter((n) => owned.scenes.includes(n)).map((n) => `scene "${n}"`);
