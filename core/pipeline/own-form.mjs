// A video's own form (ADR 0032): a new video is staged in a world proposed for it alone, drawn by its own code
// (defineWorld, ADR 0030); core's ready-made scenes are the second choice. The storyboard proposes the world (name,
// idea, look, camera, parts); Vedee declares it as a scene of the project (catalog.json, 6-world.json); the code is
// written by whoever runs the project. project.json "form": "own" turns this on (`vedee new` writes it); a project
// without it, or with "catalog", is staged from the ready-made scenes as before.
import fs from "node:fs";
import path from "node:path";
import { NAME, projectsPath } from "./paths.mjs";

export const WORLD_FILE = "6-world.json";
/** At least this share of an own-form video's scenes are scenes of its world (check "own-form"). */
export const WORLD_SHARE_MIN = 0.5;
const PART_ID = /^[a-z]+(-[a-z]+)*$/; // no digits: a part id is a string prop, and a number in one reads as a figure

const read = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null);
const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n");

export const readWorld = (dir) => read(path.join(dir, WORLD_FILE));

/** Whether the project's code holds the world: its scene file exists and index.tsx imports it. */
export const worldBuilt = (dir, name) => {
  const index = path.join(dir, "index.tsx");
  return fs.existsSync(path.join(dir, "scenes", `${name}.tsx`)) && fs.existsSync(index) && fs.readFileSync(index, "utf8").includes(`./scenes/${name}`);
};

/** A world is proposed for a project of form "own", unless it already has scenes made by hand. */
export const wantsWorld = (dir) => {
  if (read(path.join(dir, "project.json"))?.form !== "own") return false;
  const world = readWorld(dir);
  return Object.keys(read(path.join(dir, "catalog.json"))?.scenes ?? {}).every((n) => n === world?.name);
};

/** What the storyboard model is asked to fill in, added to the draft schema of an own-form video only. */
export const WORLD_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "idea", "look", "camera", "parts"],
  properties: {
    name: { type: "string", description: "English kebab-case name of this video's world, also its scene type" },
    idea: { type: "string", description: "the one idea of its form, and where in the topic it comes from" },
    look: { type: "string", description: "what is in the world: things, materials, light, colour" },
    camera: { type: "string", description: "how the camera and the things move as the story goes" },
    parts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "does"],
        properties: { id: { type: "string" }, does: { type: "string" } },
      },
    },
  },
};

/** The catalog entry of a video's world: the same props for every world, so the checks read its texts and cues. */
export const worldEntry = (world) => ({
  use: `This video's own 3D world: ${world.idea} Parts: ${world.parts.map((p) => `${p.id} (${p.does})`).join("; ")}`,
  props: {
    type: "object",
    additionalProperties: false,
    required: ["part"],
    properties: {
      part: { type: "string", enum: [...new Set(world.parts.map((p) => p.id))] },
      title: { type: "string", maxLength: 14 },
      labels: {
        type: "array",
        maxItems: 3,
        items: { type: "object", additionalProperties: false, required: ["text"], properties: { text: { type: "string", maxLength: 24 }, at: { type: "string" }, claim: { type: "string" } } },
      },
      moves: {
        type: "array",
        items: { type: "object", additionalProperties: false, required: ["at", "to"], properties: { at: { type: "string" }, to: { type: "number" } } },
      },
    },
  },
});

/** The worlds of the channel's other videos, so this one is unlike them. */
export const earlierWorlds = (workspace, channelId, projectId) => {
  const root = workspace ? projectsPath(workspace, "") : null;
  if (!root || !fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .sort()
    .filter((id) => id !== projectId && read(path.join(root, id, "project.json"))?.channel === channelId)
    .flatMap((id) => {
      const w = readWorld(path.join(root, id));
      return w ? [{ id, name: w.name, idea: w.idea }] : [];
    });
};

/**
 * Check "own-form": the video has a world of its own (a new name for the channel, parts that are all used), and at
 * least half of its scenes are staged in it.
 * @param {object} o.taken   scene and art names core and the channel already use
 * @param {object[]} o.earlier  earlierWorlds
 * @param {boolean} o.built  the world's code is written: its name and parts are settled, and a part may go unused
 */
export const checkOwnForm = (world, scenes, { taken = new Set(), earlier = [], built = false } = {}) => {
  const tag = "[check own-form]";
  if (!world) return [`the video has no world of its own ${tag}; describe it in "world"`];
  const problems = [];
  if (!NAME.test(world.name)) problems.push(`world name "${world.name}" must be English kebab-case ${tag}`);
  if (taken.has(world.name)) problems.push(`world name "${world.name}" is already a scene or art of core or the channel ${tag}; choose another`);
  const same = earlier.find((w) => w.name === world.name);
  if (same) problems.push(`world "${world.name}" is the one of ${same.id} ${tag}; each video has its own`);
  const ids = world.parts.map((p) => p.id);
  if (!ids.length) problems.push(`world "${world.name}" has no parts ${tag}`);
  for (const id of ids.filter((x, i) => !PART_ID.test(x) || ids.indexOf(x) !== i)) problems.push(`world part "${id}" must be a kebab-case name without digits, used once ${tag}`);
  const own = scenes.filter((sc) => sc.type === world.name);
  const needed = Math.ceil(scenes.length * WORLD_SHARE_MIN);
  if (own.length < needed) problems.push(`${own.length} of ${scenes.length} scenes are staged in the video's world "${world.name}"; at least ${needed} are ${tag}; the ready-made scenes are the second choice`);
  const used = new Set(own.map((sc) => sc.props?.part));
  for (const id of ids) if (!built && !used.has(id)) problems.push(`world part "${id}" is in no scene ${tag}; use it or leave it out`);
  return problems;
};

/** Declares the world as a scene of the project: 6-world.json, and its entry in the project's catalog.json. */
export const writeWorld = (dir, world) => {
  const file = path.join(dir, "catalog.json");
  const catalog = read(file) ?? {};
  const scenes = { ...catalog.scenes };
  const before = readWorld(dir);
  if (before && before.name !== world.name) delete scenes[before.name];
  // A written world keeps the entry it was built against, which whoever wrote it may have widened.
  if (!(scenes[world.name] && worldBuilt(dir, world.name))) scenes[world.name] = worldEntry(world);
  write(file, { ...catalog, scenes });
  write(path.join(dir, WORLD_FILE), world);
};

/** Check "form-built": a video whose world has no code yet cannot be rendered. */
export const worldNotBuilt = (dir) => {
  const world = readWorld(dir);
  if (!world || worldBuilt(dir, world.name)) return [];
  const where = `projects/${path.basename(dir)}`;
  return [`the video's world "${world.name}" is not written yet [check form-built]: write ${where}/scenes/${world.name}.tsx with defineWorld from the brief in ${where}/${WORLD_FILE}, and register it in ${where}/index.tsx (import it from "./scenes/${world.name}"); how: Vedee's docs/guide/world.md`];
};

/** What the storyboard model is told about the video's own form. */
export const worldAsk = ({ earlier = [], fixed = null }) => `The video's own form (this comes before the scene types below):
- ${fixed
  ? `Its world is already written in code: return it in "world" unchanged, and use only its parts.\n${JSON.stringify(fixed, null, 2)}`
  : `Propose one 3D world for this video alone and return it in "world": a form that comes from this topic and could not serve
  another. Not a slideshow of cards, not a generic room. It is drawn by code written for this video (three.js): solid
  shapes, materials, light and a camera; no photos and no people's faces; never a map (maps only through the map scene).
  Keep it cheap to draw: one setting, few moving things. Cut it into "parts", one per moment the picture changes.`}
- At least half of the scenes use the world: "type" is the world's name, "motion" is "none", and propsJson is
  {"part": id, "title"?: up to 14 characters, "labels"?: up to 3 of {"text", "at"?, "claim"?}, "moves"?: [{"at": phrase,
  "to": seconds into the world's own animation}]}. Every word the viewer reads is in title or labels, never only in the
  3D drawing. The same rules of cues, figures and titles hold as for any scene.
- Use the ready-made scene types below only where the world cannot make the point (a map, a figure that needs a chart).
${earlier.length ? `- Worlds of the channel's other videos, to be unlike:\n${earlier.map((w) => `  - ${w.name}: ${w.idea}`).join("\n")}\n` : ""}`;
