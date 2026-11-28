// since.json: a field the schema began to require later is forgiven only to a project made before. node --test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareCore, schemaProblems } from "../cli/since.mjs";
import { splitBySince } from "../pipeline/phases.mjs";

test("core versions compare as numbers", () => {
  assert.ok(compareCore("0.2.5", "0.2.11") < 0);
  assert.ok(compareCore("0.2.11", "0.2.11") === 0);
  assert.ok(compareCore("0.3.0", "0.2.36") > 0);
});

// A direction as old videos have it: every required field but `voice`.
const direction = (project, without) => {
  const d = JSON.parse(JSON.stringify(project));
  delete d[without];
  return d;
};
const dirValid = {
  concept: "c", differs: "d", palette: {}, background: {}, backdrops: [], artStyle: {}, motion: {}, music: {}, sound: {}, voice: {}, acceptance: {},
};
const missing = (problems, field) => problems.some((m) => m.includes(`required property '${field}'`));

test("a project made before voice was required is not told it is missing; a newer one is", () => {
  const d = direction(dirValid, "voice");
  assert.equal(missing(schemaProblems("direction", d, "0.2.5"), "voice"), false);
  assert.equal(missing(schemaProblems("direction", d, "0.2.11"), "voice"), true);
  assert.equal(missing(schemaProblems("direction", d, "0.2.36"), "voice"), true);
});

test("a field not in since.json is never forgiven, whatever the project's core", () => {
  const d = direction(dirValid, "concept");
  assert.equal(missing(schemaProblems("direction", d, "0.2.0"), "concept"), true);
});

test("a file's schema fault warns a project created before the check came in, and blocks a newer one", () => {
  const problem = "1-brief.json: brief: must have required property 'keyword' [check file-schema]";
  assert.deepEqual(splitBySince([problem], "2026-11-28").warnings, [problem]);
  assert.deepEqual(splitBySince([problem], "2026-11-28").problems, []);
  assert.deepEqual(splitBySince([problem], "2026-11-29").problems, [problem]);
});
