// since.json: a field the schema began to require later is forgiven only to a project made before. node --test.
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileSchemaProblems, schemaProblems } from "../cli/since.mjs";
import { splitBySince } from "../pipeline/phases.mjs";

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

test("a project created on or before the day voice was required is not told it is missing; a later one is", () => {
  const d = direction(dirValid, "voice");
  assert.equal(missing(schemaProblems("direction", d, "2026-11-26"), "voice"), false);
  assert.equal(missing(schemaProblems("direction", d, "2026-11-27"), "voice"), false);
  assert.equal(missing(schemaProblems("direction", d, "2026-11-28"), "voice"), true);
});

test("raising project.core (vedee lock, vedee migrate) does not make an old project look new: only the creation day counts", () => {
  const d = direction(dirValid, "acceptance");
  // schemaProblems is not given project.core at all.
  assert.equal(missing(schemaProblems("direction", d, "2026-11-26"), "acceptance"), false);
  assert.equal(missing(schemaProblems("direction", d, undefined), "acceptance"), true, "no creation day: held to the field");
});

test("a field not in since.json is never forgiven, whatever the creation day", () => {
  const d = direction(dirValid, "concept");
  assert.equal(missing(schemaProblems("direction", d, "2026-11-26"), "concept"), true);
});

test("a file's schema fault warns a project created before the check came in, and blocks a newer one", () => {
  const problem = "1-brief.json: brief: must have required property 'keyword' [check file-schema]";
  assert.deepEqual(splitBySince([problem], "2026-11-28").warnings, [problem]);
  assert.deepEqual(splitBySince([problem], "2026-11-28").problems, []);
  assert.deepEqual(splitBySince([problem], "2026-11-29").problems, [problem]);
});

test("the two real cases from the studio: phở (created 2026-11-26) lacks acceptance, paper and markRoughness; cà phê trứng (2026-11-27) lacks voice", () => {
  const later = ["acceptance", "paper", "markRoughness", "voice"];
  const told = (problems) => later.filter((f) => missing(problems, f));
  const pho = { ...direction(dirValid, "acceptance"), motion: {}, background: {} };
  assert.deepEqual(told(schemaProblems("direction", pho, "2026-11-26")), [], "phở: nothing of these is reported");
  assert.equal(missing(schemaProblems("direction", direction(dirValid, "voice"), "2026-11-27"), "voice"), false, "cà phê trứng: voice is not reported");
  assert.equal(missing(schemaProblems("direction", direction(dirValid, "voice"), "2026-11-28"), "voice"), true, "a project created the next day is held to it");
});

test("vedee check's file step: a broken 1-brief.json warns a project created 2026-11-28 and blocks one created 2026-11-29", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-since-"));
  fs.writeFileSync(path.join(dir, "1-brief.json"), JSON.stringify({ nonsense: true }));
  for (const [created, blocks] of [["2026-11-28", false], ["2026-11-29", true]]) {
    const { problems, warnings } = splitBySince(fileSchemaProblems(dir, created), created);
    assert.ok((blocks ? problems : warnings).some((m) => m.startsWith("1-brief.json:") && m.includes("[check file-schema]")), created);
    assert.equal((blocks ? warnings : problems).length, 0, created);
  }
  assert.deepEqual(fileSchemaProblems(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-since-")), "2026-11-29"), [], "no files, nothing to report");
});
