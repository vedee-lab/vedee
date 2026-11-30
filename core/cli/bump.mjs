#!/usr/bin/env node
/* global console, process */
// `npm run bump [-- --picture | --keep-picture]`: raise the core version to one past the version on origin/main, in
// core/VERSION, package.json and package-lock.json, then record it with `vedee stamp` (the flag is passed on). Run it
// just before the pull request goes into the merge queue: two branches that each raised the version from their own
// base took the same number once (0.2.22); counting from origin/main then cannot. `--keep-picture` is for a renderer
// change that draws the same pixels (vedee-lab/vedee#155 had to restore main's stamp by hand to keep the picture).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareVersions } from "../pipeline/stamp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const VERSION_RE = /^\d+\.\d+\.\d+$/;

/** The version after `version`: its last number plus one. */
export const nextVersion = (version) => {
  const v = String(version).trim();
  if (!VERSION_RE.test(v)) throw new Error(`not a version: "${v}"`);
  const parts = v.split(".").map(Number);
  parts[2] += 1;
  return parts.join(".");
};

/** package.json's text with its own version (the first top-level "version") set to `version`, all else as it was. */
export const withPackageVersion = (text, version) => {
  const data = JSON.parse(text);
  if (typeof data.version !== "string") throw new Error("package.json has no version");
  const out = text.replace(/^(\s*"version"\s*:\s*")[^"]*(")/m, `$1${version}$2`);
  if (JSON.parse(out).version !== version) throw new Error("could not set the version in package.json");
  return out;
};

/** package-lock.json's text with the root package's version set to `version`, in npm's own layout. */
export const withLockVersion = (text, version) => {
  const lock = JSON.parse(text);
  lock.version = version;
  if (lock.packages?.[""]) lock.packages[""].version = version;
  return JSON.stringify(lock, null, 2) + "\n";
};

/** Write `version` into core/VERSION, package.json and package-lock.json under `root`. */
export const writeVersion = (root, version) => {
  fs.writeFileSync(path.join(root, "core/VERSION"), version + "\n");
  const pkg = path.join(root, "package.json");
  fs.writeFileSync(pkg, withPackageVersion(fs.readFileSync(pkg, "utf8"), version));
  const lock = path.join(root, "package-lock.json");
  if (fs.existsSync(lock)) fs.writeFileSync(lock, withLockVersion(fs.readFileSync(lock, "utf8"), version));
};

const git = (root, args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });

const showOn = (root, ref, file) => {
  const show = git(root, ["show", `${ref}:${file}`]);
  if (show.status !== 0) throw new Error(`cannot read ${file} on ${ref}: ${(show.stderr || "").trim()}`);
  return show.stdout;
};

/** core/VERSION as it is on origin/main, fetched first so the number is the one that will be merged onto. */
export const mainVersion = (root, ref = "origin/main") => {
  const fetch = git(root, ["fetch", "--quiet", "origin", "main"]);
  if (fetch.status !== 0) console.warn(`bump: could not fetch origin/main (${(fetch.stderr || "").trim()}); using the last fetched ${ref}`);
  return showOn(root, ref, "core/VERSION").trim();
};

/**
 * Whether this branch already moved the picture: its stamp names a version newer than main's and says videos
 * change with it. A bump run again (after another rebase) then keeps `--picture` without being told.
 */
export const branchMovedPicture = (branchStamp, mainStamp) =>
  Boolean(branchStamp?.version && branchStamp.picture === branchStamp.version && (!mainStamp?.version || compareVersions(branchStamp.version, mainStamp.version) > 0));

/** Whether this branch already said its renderer change keeps the picture: its stamp is newer than main's and kept it. */
export const branchKeptPicture = (branchStamp, mainStamp) =>
  Boolean(branchStamp?.version && branchStamp.keptPicture && (!mainStamp?.version || compareVersions(branchStamp.version, mainStamp.version) > 0));

const FLAGS = ["--picture", "--keep-picture"];

/**
 * The flags `vedee stamp` gets: the ones given, or, when none is, the one an earlier bump on this branch used, so a
 * bump run again after main moved on says the same thing about the picture without being told.
 */
export const stampFlags = (args, branchStamp, mainStamp) => {
  const unknown = args.filter((a) => !FLAGS.includes(a));
  if (unknown.length) throw new Error(`unknown argument ${unknown.join(" ")}; usage: npm run bump [-- --picture | --keep-picture]`);
  if (args.includes("--picture") && args.includes("--keep-picture")) throw new Error("--picture and --keep-picture contradict each other");
  if (args.length) return [...new Set(args)];
  if (branchMovedPicture(branchStamp, mainStamp)) return ["--picture"];
  if (branchKeptPicture(branchStamp, mainStamp)) return ["--keep-picture"];
  return [];
};

const main = (args) => {
  stampFlags(args, null, null); // refuse a bad argument before anything is fetched or written
  const version = nextVersion(mainVersion(ROOT));
  // Stamp from main's stamp, as if the branch had not stamped yet: an earlier bump on this branch (before a rebase)
  // named a version main may have taken since. What it said about the picture (changed or kept) is kept.
  const stampFile = path.join(ROOT, "core/renderer.stamp.json");
  const mainStampText = showOn(ROOT, "origin/main", "core/renderer.stamp.json");
  let branchStamp = null;
  try {
    branchStamp = JSON.parse(fs.readFileSync(stampFile, "utf8"));
  } catch {
    // missing, or left with conflict markers by a rebase: main's stamp replaces it below
  }
  const flags = stampFlags(args, branchStamp, JSON.parse(mainStampText));
  if (!args.length && flags.length) {
    const what = flags[0] === "--picture" ? "videos change" : "the picture stays";
    console.log(`bump: this branch already said ${what} (core ${branchStamp.version}); keeping ${flags[0]}`);
  }
  writeVersion(ROOT, version);
  fs.writeFileSync(stampFile, mainStampText);
  const stamp = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "stamp", ...flags], { cwd: ROOT, stdio: "inherit" });
  if (stamp.status !== 0) throw new Error("`vedee stamp` refused; core/VERSION, package.json and package-lock.json are already raised");
  console.log(version);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`bump: ${e.message}`);
    process.exit(1);
  }
}
