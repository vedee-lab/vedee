/* global process */
import path from "node:path";
import { fileURLToPath } from "node:url";

// Two roots. CORE_ROOT is where Vedee itself is installed: core/ (pipeline, renderer, schemas, the scene catalog,
// VERSION), remotion.config.ts and node_modules. WORKSPACE is where a user's own work lives: channels/, projects/,
// plan/, vedee.tools.json and the .vedee/ build folder. VEDEE_WORKSPACE names it; otherwise it is the folder the
// command runs in when Vedee is installed as a package, and Vedee's own folder in a checkout. Core code reads its
// own files from CORE_ROOT and everything a user made from WORKSPACE.

export const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Installed as a package (inside node_modules), Vedee works in the folder it is run from; run from its own
// checkout, in that checkout.
const INSTALLED = CORE_ROOT.split(path.sep).includes("node_modules");
export const WORKSPACE = process.env.VEDEE_WORKSPACE ? path.resolve(process.env.VEDEE_WORKSPACE) : INSTALLED ? process.cwd() : CORE_ROOT;

/** A file of Vedee itself, e.g. corePath("schemas", "brief.schema.json"). */
export const corePath = (...parts) => path.join(CORE_ROOT, "core", ...parts);
/** A channel's folder in a workspace. */
export const channelPath = (workspace, channelId, ...parts) => path.join(workspace, "channels", channelId, ...parts);
/** The folder holding a workspace's projects. */
export const projectsPath = (workspace, ...parts) => path.join(workspace, "projects", ...parts);

/**
 * R2: names that end up inside generated code and paths (the entry file's imports, channels/<id>/, projects/<id>/)
 * are plain kebab-case, so none can climb out of its folder ("../") or break out of a string in the entry file.
 */
export const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const IMAGE_FILE = /^[a-z0-9]+(-[a-z0-9]+)*\.(png|jpe?g|webp)$/;

/** What is wrong with the names a project's entry file is built from; empty when they are all safe. */
export const entryNameProblems = ({ id, channel, images = [] }) => [
  ...(NAME.test(String(id)) ? [] : [`project id "${id}" must be kebab-case: lower-case letters, digits and hyphens`]),
  ...(NAME.test(String(channel)) ? [] : [`channel id "${channel}" must be kebab-case: lower-case letters, digits and hyphens`]),
  ...images.filter((f) => !IMAGE_FILE.test(f)).map((f) => `illustration file "${f}" must be a kebab-case name ending in .png, .jpg or .webp`),
];
