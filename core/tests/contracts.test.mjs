// Contract test (brief X1): pins what is true on main about core/schemas and the model-answer fixtures
// (core/pipeline/test-fixtures), so that a later change to either is deliberate. If a pin here fails, the change
// that broke it must update this file in the same pull request, with the reason.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { PHASE_INFO } from "../pipeline/satellites.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCHEMAS = path.join(ROOT, "core/schemas");
const FIXTURES = path.join(ROOT, "core/pipeline/test-fixtures");

// The table "Bảng gốc" of docs/contracts-plan.md §2: call -> answer schema (null: a text answer).
const CALL_ANSWER_SCHEMA = {
  brief: "brief",
  "angle.notes": null,
  angle: "angles",
  "research.notes": null,
  research: "research",
  script: "script",
  "verify.notes": null,
  verification: "verification",
  "review-script": "review-script",
  storyboard: "storyboard-draft",
  direction: "direction",
  art: "art",
  sound: "sound",
  "review-art": "review-art",
  "review-video": "review-video",
};

const SCHEMA_IDS = [
  "angles", "art", "art-brief", "art-manifest", "brief", "channel", "direction", "image-request", "image-requests", "laws",
  "music", "project", "research", "review-art", "review-file", "review-script", "review-video", "script", "sfx", "sound",
  "storyboard", "storyboard-draft", "tools", "verification",
].sort();

// Calls with an answer schema that have no fixture on main. Empty on main; add one with a reason, never a fixture here.
const FIXTURE_EXCEPTIONS = {};

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const schemaFiles = fs.readdirSync(SCHEMAS).filter((f) => f.endsWith(".schema.json")).sort();
const ids = schemaFiles.map((f) => f.replace(/\.schema\.json$/, "")).sort();

// As host.mjs compiles, on a copy without "$id" as schemaOf in phases.mjs does.
const ajv = new Ajv({ allErrors: true, strict: false });
const validatorOf = (id) => {
  const schema = readJson(path.join(SCHEMAS, `${id}.schema.json`));
  delete schema.$id;
  return ajv.compile(schema);
};

test("every schema parses, compiles, and has $id equal to its file name", () => {
  for (const f of schemaFiles) {
    const id = f.replace(/\.schema\.json$/, "");
    const schema = readJson(path.join(SCHEMAS, f));
    assert.equal(schema.$id, id, `${f}: $id`);
    assert.doesNotThrow(() => validatorOf(id), `${f} compiles`);
  }
});

test("the set of schema ids is pinned", () => {
  assert.deepEqual(ids, SCHEMA_IDS);
});

test("CALL_ANSWER_SCHEMA names the 15 frozen calls, and every non-null value is a schema", () => {
  assert.deepEqual(Object.keys(CALL_ANSWER_SCHEMA), [
    "brief", "angle.notes", "angle", "research.notes", "research", "script", "verify.notes", "verification",
    "review-script", "storyboard", "direction", "art", "sound", "review-art", "review-video",
  ]);
  for (const [call, id] of Object.entries(CALL_ANSWER_SCHEMA)) {
    if (id !== null) assert.ok(ids.includes(id), `${call} -> ${id} is not a schema`);
  }
});

test("every non-null PHASE_INFO schema names a schema", () => {
  for (const [phase, info] of Object.entries(PHASE_INFO)) {
    if (info.schema !== null) assert.ok(ids.includes(info.schema), `${phase} -> ${info.schema} is not a schema`);
  }
});

test("every fixture is a call with an answer schema and validates against it; every such call has one", () => {
  const fixtures = fs.readdirSync(FIXTURES).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
  for (const call of fixtures) {
    const id = CALL_ANSWER_SCHEMA[call];
    assert.ok(id, `fixture ${call}.json is not named after a call with an answer schema`);
    const validate = validatorOf(id);
    const ok = validate(readJson(path.join(FIXTURES, `${call}.json`)));
    assert.ok(ok, `fixture ${call}.json does not match ${id}: ${JSON.stringify(validate.errors)}`);
  }
  for (const [call, id] of Object.entries(CALL_ANSWER_SCHEMA)) {
    if (id === null) continue;
    assert.ok(
      fixtures.includes(call) || call in FIXTURE_EXCEPTIONS,
      `call ${call} has no fixture and no entry in FIXTURE_EXCEPTIONS`,
    );
  }
});

// The four schemas for project files that had none (brief X4). Descriptive only: `vedee check` does not use them
// yet. One sample each that must pass, as the code writes the file, and one that must fail.
const FILE_SAMPLES = {
  "art-brief": {
    pass: { art: [{ name: "bowl", description: "A bowl.", medium: "vector" }, { name: "cup", description: "A cup.", parts: ["tay cầm"] }] },
    fail: { art: [{ name: "bowl" }] },
  },
  "art-manifest": {
    pass: {
      style: "ab12cd34",
      art: { bowl: "0123456789ab", cup: null },
      provenance: { cup: { provider: "example-painter", model: null, promptHash: "0123456789ab", references: [], at: "2026-11-28T00:00:00.000Z" } },
    },
    fail: { style: "ab12cd34", art: { bowl: 7 } },
  },
  "image-requests": {
    pass: { cup: { fingerprint: "0123456789ab", askedAt: "2026-11-28T00:00:00.000Z", note: "darker", returns: 1 } },
    fail: { cup: { fingerprint: "0123456789ab" } },
  },
  "review-file": {
    pass: {
      rounds: [{ summary: "ok", scenes: [{ id: "s1", ok: false, severity: "blocker", fix: "art", note: "cut off" }], cover: "s1" }],
      open: [{ id: "s1", ok: false, severity: "blocker", fix: "art", note: "cut off" }],
      cover: "s1",
    },
    fail: { rounds: [{ scenes: [{ id: "s1", ok: false, severity: "terrible" }] }], open: [] },
  },
};

test("each schema for a project file accepts a file as the code writes it and refuses a broken one", () => {
  assert.deepEqual(Object.keys(FILE_SAMPLES).sort(), ["art-brief", "art-manifest", "image-requests", "review-file"]);
  for (const [id, { pass, fail }] of Object.entries(FILE_SAMPLES)) {
    const validate = validatorOf(id);
    assert.ok(validate(pass), `${id}: the passing sample was refused: ${JSON.stringify(validate.errors)}`);
    assert.ok(!validate(fail), `${id}: the failing sample was accepted`);
  }
});

test("the real 6-art-brief.json files in the test fixtures match art-brief", () => {
  const validate = validatorOf("art-brief");
  const studio = path.join(ROOT, "core/tests/fixtures/studio");
  const files = fs.readdirSync(studio).map((d) => path.join(studio, d, "6-art-brief.json")).filter((f) => fs.existsSync(f));
  assert.ok(files.length > 0);
  for (const f of files) assert.ok(validate(readJson(f)), `${f}: ${JSON.stringify(validate.errors)}`);
});
