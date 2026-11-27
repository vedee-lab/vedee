/* global process */
import path from "node:path";
import { fileURLToPath } from "node:url";

// Two roots. CORE_ROOT is where Vedee itself is installed: core/ (pipeline, renderer, schemas, the scene catalog,
// VERSION), remotion.config.ts and node_modules. WORKSPACE is where a user's own work lives: channels/, projects/,
// plan/, vedee.tools.json and the .vedee/ build folder. They are the same folder unless VEDEE_WORKSPACE names
// another one. Core code reads its own files from CORE_ROOT and everything a user made from WORKSPACE.

export const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const WORKSPACE = process.env.VEDEE_WORKSPACE ? path.resolve(process.env.VEDEE_WORKSPACE) : CORE_ROOT;

/** A file of Vedee itself, e.g. corePath("schemas", "brief.schema.json"). */
export const corePath = (...parts) => path.join(CORE_ROOT, "core", ...parts);
/** A channel's folder in a workspace. */
export const channelPath = (workspace, channelId, ...parts) => path.join(workspace, "channels", channelId, ...parts);
/** The folder holding a workspace's projects. */
export const projectsPath = (workspace, ...parts) => path.join(workspace, "projects", ...parts);
