// Editorial recipes (ADR 0020): how a video is told. core/recipes.json holds them; an angle picks one, the script and the
// storyboard follow it, and the storyboard check keeps one scene type from taking over a video.
import fs from "node:fs";
import path from "node:path";
import { corePath, projectsPath } from "./paths.mjs";

const file = JSON.parse(fs.readFileSync(corePath("recipes.json"), "utf8"));
export const RECIPES = file.recipes;
export const DEFAULT_RECIPE = file.default;
/** At most this share of a video's scenes are of one type (check "scene-share"). */
export const SCENE_SHARE_MAX = file.sceneShareMax;
const MIN_SCENES = 10;

/** The recipe an angle names; an angle with none (or an unknown one) is told the old way. */
export const recipeOf = (angle) => RECIPES[angle?.recipe] ?? RECIPES[DEFAULT_RECIPE];
export const recipeId = (angle) => (RECIPES[angle?.recipe] ? angle.recipe : DEFAULT_RECIPE);

/** The recipes as the angle prompt offers them. */
export const recipeMenu = () => Object.entries(RECIPES).map(([id, r]) => `- ${id}: ${r.when} (${r.name})`).join("\n");

/** The chosen angle's recipe and the share of scene types in the last videos of the same channel, oldest first. */
export const recentVideos = (workspace, channelId, projectId, n = 3) => {
  if (!workspace) return [];
  const root = projectsPath(workspace, "");
  const out = [];
  for (const id of fs.existsSync(root) ? fs.readdirSync(root).sort() : []) {
    if (id === projectId) continue;
    const dir = path.join(root, id);
    try {
      const project = JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8"));
      if (project.channel !== channelId || id > projectId) continue;
      const angles = JSON.parse(fs.readFileSync(path.join(dir, "2-angles.json"), "utf8"));
      const chosen = angles.angles.find((a) => a.id === project.decisions?.angle);
      const sbFile = path.join(dir, "6-storyboard.json");
      const mix = {};
      if (fs.existsSync(sbFile)) for (const sc of JSON.parse(fs.readFileSync(sbFile, "utf8")).scenes ?? []) mix[sc.type] = (mix[sc.type] ?? 0) + 1;
      out.push({ id, recipe: recipeId(chosen), mix });
    } catch { /* a project without these files is not a finished earlier video */ }
  }
  return out.slice(-n);
};

/** A line for the prompt: what the last videos did, so this one does something else. */
export const recentNote = (recent) =>
  recent.length
    ? recent.map((v) => `- ${v.id}: recipe ${v.recipe}; scenes ${Object.entries(v.mix).sort((a, b) => b[1] - a[1]).map(([t, k]) => `${t} ${k}`).join(", ") || "none yet"}`).join("\n")
    : "";

/** Check "scene-share": no scene type takes more than SCENE_SHARE_MAX of the video (spot has its own check; the video's
 * own scenes are `exempt`: one world may carry the whole video, ADR 0032). */
export const checkSceneShare = (scenes, max = SCENE_SHARE_MAX, exempt = new Set()) => {
  if (scenes.length < MIN_SCENES) return []; // a very short video is not a template
  const count = {};
  for (const sc of scenes) count[sc.type] = (count[sc.type] ?? 0) + 1;
  const allowed = Math.max(2, Math.floor(scenes.length * max));
  // check "scene-share"
  return Object.entries(count).filter(([t, k]) => t !== "spot" && !exempt.has(t) && k > allowed).map(([t, k]) => `${k} of ${scenes.length} scenes are ${t}; at most ${allowed} (${Math.round(max * 100)}%) [check scene-share]; stage some of them with another scene type so the video does not look like one template`);
};
