// The core version must go up whenever the renderer changes: it is how a frozen video's render fingerprint
// (project.lock.json) notices that the picture would come out differently. See core/pipeline/stamp.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadCatalog } from "../pipeline/phases.mjs";
import { inputHolds } from "../cli/lock.mjs";
import { compareVersions, enforceVersioning, judgeStamp, nextStamp, rendererFingerprint, renderStillCurrent, stampProblem, versioningProblem } from "../pipeline/stamp.mjs";

// The version machinery is suspended while Vedee is in trial and build (core/production.json, ADR 0013). This test
// holds the repository to the stamp exactly when the flag is on; the tests below keep the machinery itself working.
test("the core version names the current renderer, when versioning is enforced", () => {
  assert.equal(versioningProblem(), null);
  assert.equal(versioningProblem(true), stampProblem(), "on, it is the stamp check itself");
  assert.equal(versioningProblem(false), null, "off, a renderer change needs no new version");
});

test("core/production.json holds one switch, and a missing file means versioning is on", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const flag = JSON.parse(fs.readFileSync(path.join(root, "core/production.json"), "utf8"));
  assert.equal(typeof flag.enforceVersioning, "boolean");
  assert.equal(enforceVersioning(), flag.enforceVersioning);
  assert.equal(enforceVersioning(path.join(os.tmpdir(), "vedee-no-such-production.json")), true);
});

test("while versioning is suspended, a new core leaves a rendered video current", () => {
  assert.ok(inputHolds("core", "0.1.0", "0.2.99", false));
  assert.ok(!inputHolds("core", "0.1.0", "0.2.99", true), "on, a render from long ago is out of date");
  assert.ok(!inputHolds("script", "aaaa", "bbbb", false), "only the core version is waived");
});

test("a renderer change without a new version is caught", () => {
  const stamp = { version: "0.2.12", fingerprint: "aaaa", picture: "0.2.12" };
  assert.equal(judgeStamp(stamp, "0.2.12", "aaaa"), null);
  assert.match(judgeStamp(stamp, "0.2.12", "bbbb"), /raise core\/VERSION/);
  assert.match(judgeStamp(stamp, "0.2.13", "bbbb"), /out of date/);
  assert.match(judgeStamp(stamp, "0.2.13", "aaaa"), /out of date/);
  assert.match(judgeStamp(null, "0.2.12", "aaaa"), /missing/);
  assert.match(judgeStamp({ version: "0.2.12", fingerprint: "aaaa" }, "0.2.12", "aaaa"), /picture/);
  assert.match(judgeStamp({ version: "0.2.12", fingerprint: "aaaa", picture: "0.2.13" }, "0.2.12", "aaaa"), /picture/);
});

test("versions compare by number, not as text", () => {
  assert.ok(compareVersions("0.2.9", "0.2.10") < 0);
  assert.ok(compareVersions("0.10.0", "0.9.9") > 0);
  assert.equal(compareVersions("0.2.16", "0.2.16"), 0);
});

test("the picture version moves only when videos would come out differently", () => {
  const stamp = { version: "0.2.16", fingerprint: "aaaa", picture: "0.2.16" };
  assert.deepEqual(nextStamp(stamp, "0.2.17", "aaaa"), { version: "0.2.17", fingerprint: "aaaa", picture: "0.2.16" });
  assert.equal(nextStamp(stamp, "0.2.17", "bbbb").picture, "0.2.17");
  assert.equal(nextStamp(stamp, "0.2.17", "aaaa", true).picture, "0.2.17");
  // --keep-picture: the renderer changed but the picture version stays, and the stamp says it was kept on the author's word
  assert.deepEqual(nextStamp(stamp, "0.2.17", "bbbb", false, true), { version: "0.2.17", fingerprint: "bbbb", picture: "0.2.16", keptPicture: true });
  assert.throws(() => nextStamp(stamp, "0.2.17", "bbbb", true, true), /contradict/);
  assert.throws(() => nextStamp(null, "0.2.17", "bbbb", false, true), /no earlier picture/);
  assert.equal(judgeStamp(nextStamp(stamp, "0.2.17", "bbbb", false, true), "0.2.17", "bbbb"), null);
  assert.equal(nextStamp({ ...stamp, keptPicture: true }, "0.2.18", "aaaa").keptPicture, undefined, "the next ordinary stamp does not carry the claim over");
  assert.equal(nextStamp({ version: "0.2.16", fingerprint: "aaaa" }, "0.2.17", "aaaa").picture, "0.2.17");
});

test("a render recorded under an older core is current unless a later version changed the picture", () => {
  const stamp = { version: "0.2.18", fingerprint: "aaaa", picture: "0.2.16" };
  assert.ok(renderStillCurrent("0.2.17", stamp));
  assert.ok(renderStillCurrent("0.2.16", stamp));
  assert.ok(!renderStillCurrent("0.2.15", stamp));
  assert.ok(!renderStillCurrent(undefined, stamp));
  assert.ok(!renderStillCurrent("0.2.17", { version: "0.2.18", fingerprint: "aaaa" }));
});

test("the package version is the core version", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const version = fs.readFileSync(path.join(root, "core/VERSION"), "utf8").trim();
  assert.equal(pkg.version, version, "package.json version and core/VERSION must be the same");
});

// O6: what each scene is for (the prompt's catalog) lives in core/pipeline/, so rewording it leaves finished videos
// current; the two values the renderer draws with (core/renderer/shared.json) still change the fingerprint.
test("rewording a scene's description does not change the renderer fingerprint; a transition's length does", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-o6-"));
  try {
    fs.cpSync(path.join(root, "core", "renderer"), path.join(copy, "core", "renderer"), { recursive: true });
    fs.cpSync(path.join(root, "core", "pipeline", "scene-catalog.json"), path.join(copy, "core", "pipeline", "scene-catalog.json"));
    for (const f of ["remotion.config.ts", "package.json"]) fs.copyFileSync(path.join(root, f), path.join(copy, f));
    const before = rendererFingerprint(copy);
    assert.equal(before, rendererFingerprint(), "the copy fingerprints like Vedee itself");

    const catalogFile = path.join(copy, "core", "pipeline", "scene-catalog.json");
    const catalog = JSON.parse(fs.readFileSync(catalogFile, "utf8"));
    const [name] = Object.keys(catalog.scenes);
    catalog.scenes[name].use += " Reworded.";
    catalog.conventions += " Reworded.";
    fs.writeFileSync(catalogFile, JSON.stringify(catalog, null, 2));
    assert.equal(rendererFingerprint(copy), before);

    const sharedFile = path.join(copy, "core", "renderer", "shared.json");
    const shared = JSON.parse(fs.readFileSync(sharedFile, "utf8"));
    shared.transitionFrames.fade += 1;
    fs.writeFileSync(sharedFile, JSON.stringify(shared, null, 2));
    assert.notEqual(rendererFingerprint(copy), before);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test("the pipeline reads scene descriptions from core/pipeline/ and the renderer's two values from core/renderer/", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const read = (...p) => JSON.parse(fs.readFileSync(path.join(root, "core", ...p), "utf8"));
  const descriptions = read("pipeline", "scene-catalog.json");
  const shared = read("renderer", "shared.json");
  assert.deepEqual(Object.keys(shared).sort(), ["paperShade", "transitionFrames"]);
  const underRenderer = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? underRenderer(path.join(dir, e.name)) : [e.name]));
  assert.deepEqual(underRenderer(path.join(root, "core", "renderer")).filter((n) => /catalog/i.test(n)), [], "no scene catalog under core/renderer/");
  assert.ok(!("transitionFrames" in descriptions) && !("paperShade" in descriptions), "each value has one home");
  const catalog = loadCatalog(path.join(root, "core", "workspace", "template"), "example");
  assert.deepEqual(catalog.transitionFrames, shared.transitionFrames);
  assert.equal(catalog.paperShade, shared.paperShade);
  assert.equal(catalog.conventions, descriptions.conventions);
  assert.deepEqual(catalog.scenes.versus, descriptions.scenes.versus);
});
