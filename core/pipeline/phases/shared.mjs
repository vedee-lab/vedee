// Shared by every phase: the files of a phase, roles, kinds of art, how a project file is read and written. (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import path from "node:path";
import { corePath } from "../paths.mjs";


const FILES = { brief: "1-brief.json", angle: "2-angles.json", research: "3-research.json", verify: "3-verification.json", script: "4-script.json" };
/** core/roles.json: who makes and who accepts each call, its answer schema and its criteria key (docs/archive/contracts-plan.md §3.7). */
export const ROLES = JSON.parse(fs.readFileSync(corePath("roles.json"), "utf8"));
/** core/kinds.json (docs/archive/contracts-plan.md 3.8): the kinds of illustration, their names and canvases, and the fixed texts of the backdrop and the tile. */
export const KINDS = JSON.parse(fs.readFileSync(corePath("kinds.json"), "utf8")).kinds;
/** The fixed description of a kind with the video's own words and colours filled into its {placeholders}. */
export const fillKind = (kind, values) => KINDS[kind].description.replace(/\{(\w+)\}/g, (_, key) => values[key]);
/** What a call is asked with, from core/roles.json: the agent, its role (maker or reviewer), the phase and the item. */
export const callOf = (call) => {
  const c = ROLES.calls[call];
  return { call, agent: c.agent, role: c.role, phase: c.phase, item: c.item };
};

export const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
export const schemaOf = (call) => {
  // Structured outputs take the bare schema; "$id" is only for our own validator.
  const schema = read(corePath("schemas", `${ROLES.calls[call].schema}.schema.json`));
  delete schema.$id;
  return schema;
};
export const addUsage = (a, b) => ({ input: a.input + b.input, output: a.output + b.output, searches: a.searches + b.searches });

export const artifactPath = (dir, phase) => path.join(dir, FILES[phase]);
export const hasArtifact = (dir, phase) => fs.existsSync(artifactPath(dir, phase));
export const need = (dir, phase) => {
  if (!hasArtifact(dir, phase)) throw new Error(`${FILES[phase]} is missing: run the "${phase}" phase first`);
  return read(artifactPath(dir, phase));
};

// ------------------------------------------------------------------ creative direction
//
// What makes one video look and sound unlike the last one. The channel fixes the brand (voice, format,
// structure, legibility, its rules); everything else is decided here, per project, from the topic itself.

export const DIRECTION_FILE = "5-direction.json";
export const readDirection = (dir) => (fs.existsSync(path.join(dir, DIRECTION_FILE)) ? read(path.join(dir, DIRECTION_FILE)) : null);
