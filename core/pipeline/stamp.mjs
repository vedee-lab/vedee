import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT, corePath } from "./paths.mjs";

// The core version is part of every project's render fingerprint (project.lock.json): it is how a frozen video
// learns that the renderer drawing it has changed. That only works if the version goes up whenever what the
// renderer draws can change. core/renderer.stamp.json records which renderer the current version names; npm test
// fails when the renderer changed and the version did not, and `vedee stamp` records a new version.

export const STAMP_FILE = corePath("renderer.stamp.json");

const filesUnder = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : [path.join(dir, e.name)]))
    .sort();

// The packages that take part in drawing a frame: Remotion and its packages, React, GSAP. Tools the pipeline only
// runs around the render (ESLint, TypeScript, the Claude SDK, Ajv) do not change a picture.
const drawsPicture = (name) => name === "remotion" || name === "gsap" || name === "react" || name === "react-dom" || (name.startsWith("@remotion/") && name !== "@remotion/eslint-config-flat");

/**
 * A fingerprint of everything that decides what the renderer draws: every file under core/renderer/, the Remotion
 * config (concurrency, colour space) and the exact versions of the packages that draw (drawsPicture).
 */
export const rendererFingerprint = () => {
  const hash = crypto.createHash("sha1");
  for (const file of filesUnder(corePath("renderer"))) {
    hash.update(path.relative(CORE_ROOT, file).split(path.sep).join("/"));
    hash.update(fs.readFileSync(file));
  }
  hash.update(fs.readFileSync(path.join(CORE_ROOT, "remotion.config.ts")));
  const pkg = JSON.parse(fs.readFileSync(path.join(CORE_ROOT, "package.json"), "utf8"));
  hash.update(JSON.stringify(Object.entries(pkg.dependencies ?? {}).filter(([name]) => drawsPicture(name)).sort()));
  return hash.digest("hex").slice(0, 16);
};

export const coreVersion = () => fs.readFileSync(corePath("VERSION"), "utf8").trim();
export const readStamp = () => (fs.existsSync(STAMP_FILE) ? JSON.parse(fs.readFileSync(STAMP_FILE, "utf8")) : null);

/** What is wrong with a stamp, given the current version and renderer fingerprint; null when they agree. */
export const judgeStamp = (stamp, version, now) => {
  if (!stamp) return "core/renderer.stamp.json is missing: run `npm run vedee -- stamp`";
  if (stamp.fingerprint !== now && stamp.version === version)
    return `the renderer changed but core/VERSION is still ${version}: raise core/VERSION, then run \`npm run vedee -- stamp\``;
  if (stamp.fingerprint !== now || stamp.version !== version) return `core/renderer.stamp.json is out of date: run \`npm run vedee -- stamp\``;
  return null;
};

/** What is wrong with the recorded stamp, or null when the current version names the current renderer. */
export const stampProblem = () => judgeStamp(readStamp(), coreVersion(), rendererFingerprint());
