// core/cli/bump.mjs (`npm run bump`): the next core version is counted from origin/main, and it is written the same
// into core/VERSION, package.json and package-lock.json.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { branchMovedPicture, mainVersion, nextVersion, stampFlags, withLockVersion, withPackageVersion, writeVersion } from "../cli/bump.mjs";
import { nextStamp } from "../pipeline/stamp.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-bump-"));
const git = (cwd, ...args) => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "init.defaultBranch=main", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

test("the next version adds one to the last number", () => {
  assert.equal(nextVersion("0.2.29"), "0.2.30");
  assert.equal(nextVersion("0.2.9\n"), "0.2.10");
  assert.equal(nextVersion("1.0.99"), "1.0.100");
  assert.throws(() => nextVersion("0.2"), /not a version/);
  assert.throws(() => nextVersion("v0.2.3"), /not a version/);
});

test("package.json keeps its layout; only its own version changes", () => {
  const text = '{\n  "name": "vedee",\n  "version": "0.2.29",\n  "dependencies": {\n    "x": "1.0.0"\n  },\n  "devDependencies": { "y": "2.0.0" }\n}\n';
  const out = withPackageVersion(text, "0.2.30");
  assert.equal(out, text.replace('"version": "0.2.29"', '"version": "0.2.30"'));
  assert.throws(() => withPackageVersion('{ "name": "x" }', "1.0.0"), /no version/);
});

test("package-lock.json gets the version at the top and on the root package only", () => {
  const lock = { name: "vedee", version: "0.2.29", lockfileVersion: 3, packages: { "": { name: "vedee", version: "0.2.29" }, "node_modules/a": { version: "0.2.29" } } };
  const out = JSON.parse(withLockVersion(JSON.stringify(lock, null, 2) + "\n", "0.2.30"));
  assert.equal(out.version, "0.2.30");
  assert.equal(out.packages[""].version, "0.2.30");
  assert.equal(out.packages["node_modules/a"].version, "0.2.29");
});

test("the version is written to all three files", () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, "core"));
  fs.writeFileSync(path.join(root, "core/VERSION"), "0.2.29\n");
  fs.writeFileSync(path.join(root, "package.json"), '{\n  "name": "vedee",\n  "version": "0.2.29"\n}\n');
  fs.writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({ name: "vedee", version: "0.2.29", packages: { "": { version: "0.2.29" } } }, null, 2) + "\n");
  writeVersion(root, "0.2.30");
  assert.equal(fs.readFileSync(path.join(root, "core/VERSION"), "utf8"), "0.2.30\n");
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version, "0.2.30");
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
  assert.equal(lock.version, "0.2.30");
  assert.equal(lock.packages[""].version, "0.2.30");
});

test("the base is origin/main as fetched now, not the branch's own version", () => {
  const origin = tmp();
  git(origin, "init", "-q");
  fs.mkdirSync(path.join(origin, "core"));
  fs.writeFileSync(path.join(origin, "core/VERSION"), "0.2.21\n");
  git(origin, "add", ".");
  git(origin, "commit", "-qm", "a");
  const clone = path.join(tmp(), "clone");
  git(path.dirname(clone), "clone", "-q", origin, clone);
  // The branch raised its version from an older main; meanwhile another lane merged 0.2.22.
  fs.writeFileSync(path.join(clone, "core/VERSION"), "0.2.22\n");
  fs.writeFileSync(path.join(origin, "core/VERSION"), "0.2.22\n");
  git(origin, "commit", "-qam", "b");
  assert.equal(nextVersion(mainVersion(clone)), "0.2.23");
});

test("a bump run again after a rebase keeps the picture change the branch recorded", () => {
  const main = { version: "0.2.22", fingerprint: "a", picture: "0.2.20" };
  assert.ok(branchMovedPicture({ version: "0.2.22", fingerprint: "a", picture: "0.2.22" }, { version: "0.2.21", fingerprint: "a", picture: "0.2.20" }));
  assert.ok(branchMovedPicture({ version: "0.2.23", fingerprint: "a", picture: "0.2.23" }, main));
  assert.ok(!branchMovedPicture({ version: "0.2.23", fingerprint: "a", picture: "0.2.20" }, main));
  // The stamp is main's own (nothing bumped on the branch yet): main's picture move is not the branch's.
  assert.ok(!branchMovedPicture({ version: "0.2.22", fingerprint: "a", picture: "0.2.22" }, { version: "0.2.22", fingerprint: "a", picture: "0.2.22" }));
  assert.ok(!branchMovedPicture(null, main));
});

test("bump takes --picture or --keep-picture, not both, and nothing else", () => {
  assert.deepEqual(stampFlags([], null, null), []);
  assert.deepEqual(stampFlags(["--picture"], null, null), ["--picture"]);
  assert.deepEqual(stampFlags(["--keep-picture"], null, null), ["--keep-picture"]);
  assert.throws(() => stampFlags(["--picture", "--keep-picture"], null, null), /contradict/);
  assert.throws(() => stampFlags(["--keep-picture", "--picture"], null, null), /contradict/);
  assert.throws(() => stampFlags(["--keep"], null, null), /unknown argument --keep/);
});

test("bump --keep-picture keeps main's picture, even after a bump that moved it on the branch", () => {
  const main = { version: "0.2.53", fingerprint: "a", picture: "0.2.52" };
  // An earlier `npm run bump` on this branch (renderer comments changed) stamped 0.2.54 and moved the picture with it.
  const branch = { version: "0.2.54", fingerprint: "b", picture: "0.2.54" };
  assert.deepEqual(stampFlags([], branch, main), ["--picture"]);
  const flags = stampFlags(["--keep-picture"], branch, main);
  assert.deepEqual(flags, ["--keep-picture"]);
  // bump stamps from main's stamp: the picture stays main's and the stamp says so.
  assert.deepEqual(nextStamp(main, "0.2.54", "b", flags.includes("--picture"), flags.includes("--keep-picture")), {
    version: "0.2.54",
    fingerprint: "b",
    picture: "0.2.52",
    keptPicture: true,
  });
});
