import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT, corePath } from "./paths.mjs";
import { fingerprintBytes } from "./bytes.mjs";

// The core version is part of every project's render fingerprint (project.lock.json): it is how a frozen video
// learns that the renderer drawing it has changed. That only works if the version goes up whenever what the
// renderer draws can change. core/renderer.stamp.json records which renderer the current version names; npm test
// fails when the renderer changed and the version did not, and `vedee stamp` records a new version.
//
// Not every new version changes the picture. The stamp also records `picture`: the last version whose videos come
// out differently (the renderer changed, or `vedee stamp --picture` said so for a change outside core/renderer,
// such as how the CLI builds a video's settings). A video recorded at that version or later is up to date; a
// version raised for anything else (a check, a phase, the docs) leaves finished videos alone.

export const STAMP_FILE = corePath("renderer.stamp.json");

// While Vedee is in trial and build, not production (owner's decision 30/11/2026, ADR 0013), all of the above is
// suspended by one flag in core/production.json: `"enforceVersioning": false`. Then npm test does not require a new
// core/VERSION or stamp for a renderer change, and a change of core does not make a rendered video out of date (no
// `vedee lock` after an upgrade). Turning it back on is one line: set it to true. A missing file means on.
export const PRODUCTION_FILE = corePath("production.json");
export const enforceVersioning = (file = PRODUCTION_FILE) => !fs.existsSync(file) || JSON.parse(fs.readFileSync(file, "utf8")).enforceVersioning !== false;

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
 * config (concurrency, colour space) and the exact versions of the packages that draw (drawsPicture). `root` is
 * Vedee's own folder; a test passes a copy. What each scene is for (core/pipeline/scene-catalog.json) is not part
 * of it: rewording a description does not change a picture (O6).
 */
export const rendererFingerprint = (root = CORE_ROOT) => {
  const hash = crypto.createHash("sha1");
  for (const file of filesUnder(path.join(root, "core", "renderer"))) {
    hash.update(path.relative(root, file).split(path.sep).join("/"));
    hash.update(fingerprintBytes(file));
  }
  hash.update(fingerprintBytes(path.join(root, "remotion.config.ts")));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  hash.update(JSON.stringify(Object.entries(pkg.dependencies ?? {}).filter(([name]) => drawsPicture(name)).sort()));
  return hash.digest("hex").slice(0, 16);
};

export const coreVersion = () => fs.readFileSync(corePath("VERSION"), "utf8").trim();
export const readStamp = () => (fs.existsSync(STAMP_FILE) ? JSON.parse(fs.readFileSync(STAMP_FILE, "utf8")) : null);

/** Compare two versions "a.b.c": negative when a is older than b. */
export const compareVersions = (a, b) => {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
};

/**
 * The stamp to record for `version` with the renderer as `fingerprint` now. The picture version moves to `version`
 * when the renderer changed or when `picture` is asked for; otherwise it stays where it was.
 */
export const nextStamp = (stamp, version, fingerprint, picture = false, keep = false) => {
  if (picture && keep) throw new Error("--picture and --keep-picture contradict each other");
  // `keep`: the author says this renderer change draws the same pixels (test:render is green), so finished videos stay
  // current. `keptPicture` marks the stamp so a reviewer sees the claim; the next stamp does not carry it over.
  if (keep) {
    if (!stamp?.picture) throw new Error("there is no earlier picture version to keep");
    return { version, fingerprint, picture: stamp.picture, keptPicture: true };
  }
  return { version, fingerprint, picture: picture || !stamp?.picture || stamp.fingerprint !== fingerprint ? version : stamp.picture };
};

/** Whether a render recorded under core `recorded` would come out the same under the current stamp. */
export const renderStillCurrent = (recorded, stamp) => Boolean(recorded && stamp?.picture) && compareVersions(recorded, stamp.picture) >= 0;

/** What is wrong with a stamp, given the current version and renderer fingerprint; null when they agree. */
export const judgeStamp = (stamp, version, now) => {
  if (!stamp) return "core/renderer.stamp.json is missing: run `npm run vedee -- stamp`";
  if (!stamp.picture || compareVersions(stamp.picture, stamp.version) > 0)
    return "core/renderer.stamp.json has no valid picture version: run `npm run vedee -- stamp`";
  if (stamp.fingerprint !== now && stamp.version === version)
    return `the renderer changed but core/VERSION is still ${version}: raise core/VERSION, then run \`npm run vedee -- stamp\``;
  if (stamp.fingerprint !== now || stamp.version !== version) return `core/renderer.stamp.json is out of date: run \`npm run vedee -- stamp\``;
  return null;
};

/** What is wrong with the recorded stamp, or null when the current version names the current renderer. */
export const stampProblem = () => judgeStamp(readStamp(), coreVersion(), rendererFingerprint());

/** stampProblem() when versioning is enforced (core/production.json), else null: what npm test holds the repository to. */
export const versioningProblem = (enforced = enforceVersioning()) => (enforced ? stampProblem() : null);
