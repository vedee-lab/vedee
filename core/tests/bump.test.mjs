// core/cli/bump.mjs (`npm run bump`): the next core version is counted from origin/main, and it is written the same
// into core/VERSION, package.json and package-lock.json.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { branchKeptPicture, branchMovedPicture, mainVersion, nextVersion, stampFlags, withLockVersion, withPackageVersion, writeVersion } from "../cli/bump.mjs";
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

test("--keep-picture is accepted and passed on; with --picture, or anything unknown, it is refused", () => {
  const main = { version: "0.2.52", fingerprint: "a", picture: "0.2.52" };
  assert.deepEqual(stampFlags(["--keep-picture"], null, main), ["--keep-picture"]);
  assert.deepEqual(stampFlags(["--picture"], null, main), ["--picture"]);
  assert.deepEqual(stampFlags([], null, main), []);
  assert.throws(() => stampFlags(["--picture", "--keep-picture"], null, main), /contradict/);
  assert.throws(() => stampFlags(["--keep"], null, main), /unknown argument --keep/);
});

test("a bump run again after main moved on keeps what the branch said about the picture", () => {
  const main = { version: "0.2.53", fingerprint: "a", picture: "0.2.52" };
  const kept = { version: "0.2.53", fingerprint: "b", picture: "0.2.52", keptPicture: true };
  assert.ok(branchKeptPicture(kept, { version: "0.2.52", fingerprint: "a", picture: "0.2.52" }));
  // Main has taken 0.2.53 since; the branch's stamp is no newer, so it is main's own and says nothing for the branch.
  assert.ok(!branchKeptPicture(kept, main));
  assert.ok(!branchKeptPicture({ version: "0.2.54", fingerprint: "b", picture: "0.2.52" }, main));
  assert.deepEqual(stampFlags([], { ...kept, version: "0.2.54" }, main), ["--keep-picture"]);
  assert.deepEqual(stampFlags([], { version: "0.2.54", fingerprint: "b", picture: "0.2.54" }, main), ["--picture"]);
  // A flag given now wins over what an earlier bump said.
  assert.deepEqual(stampFlags(["--picture"], { ...kept, version: "0.2.54" }, main), ["--picture"]);
});

test("stamping with --keep-picture from main's stamp, as bump does, keeps main's picture version", () => {
  const main = { version: "0.2.52", fingerprint: "old", picture: "0.2.52" };
  assert.deepEqual(nextStamp(main, "0.2.53", "new", false, true), { version: "0.2.53", fingerprint: "new", picture: "0.2.52", keptPicture: true });
  // Without the flag a renderer change moves the picture: what bump did before, and why #155 restored main's stamp.
  assert.equal(nextStamp(main, "0.2.53", "new").picture, "0.2.53");
});
