// Contract test (brief X1): pins what is true on main about core/schemas and the model-answer fixtures
// (core/pipeline/test-fixtures), so that a later change to either is deliberate. If a pin here fails, the change
// that broke it must update this file in the same pull request, with the reason.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { criteriaFor, CRITERIA_ROLE, ROLE_CRITERIA, ROLES } from "../pipeline/phases.mjs";
import { SCHEMA_OF } from "../cli/context.mjs";
import { CALL_ROLES } from "../pipeline/providers/route-ask.mjs";
import Ajv2019 from "ajv/dist/2019.js";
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
  "angles", "art", "art-brief", "art-manifest", "brief", "channel", "direction", "image-requests", "laws",
  "music", "next", "project", "research", "review-art", "review-file", "review-script", "review-video", "script", "sfx", "sound",
  "storyboard", "storyboard-draft", "submission", "tools", "verification", "work-order",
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

test("the 6-art-brief.json files in the synthetic test fixtures match art-brief", () => {
  const validate = validatorOf("art-brief");
  const studio = path.join(ROOT, "core/tests/fixtures/synthetic");
  const files = fs.readdirSync(studio).map((d) => path.join(studio, d, "6-art-brief.json")).filter((f) => fs.existsSync(f));
  assert.ok(files.length > 0);
  for (const f of files) assert.ok(validate(readJson(f)), `${f}: ${JSON.stringify(validate.errors)}`);
});

// core/roles.json (brief P5, docs/contracts-plan.md §3.7): the one table of who makes and who accepts what.
const AGENTS = {
  strategist: { lead: "editor", acceptance: [] },
  researcher: { lead: "editor", acceptance: [] },
  editor: { lead: null, acceptance: [] },
  scriptwriter: { lead: "editor", acceptance: [] },
  director: { lead: null, acceptance: ["video"] },
  "scene-designer": { lead: "director", acceptance: ["storyboard"] },
  illustrator: { lead: "director", acceptance: ["art"] },
  "sound-designer": { lead: "director", acceptance: ["music", "sound"] },
};

test("roles.json: the agents are those of §3.7, and every call has one of them as its agent", () => {
  assert.deepEqual(ROLES.agents, AGENTS);
  for (const [call, c] of Object.entries(ROLES.calls)) {
    assert.ok(c.agent in ROLES.agents, `call ${call} has no agent in roles.json`);
    assert.ok(["maker", "reviewer"].includes(c.role), `call ${call}: role`);
  }
  for (const agent of Object.keys(AGENTS)) assert.ok(Object.values(ROLES.calls).some((c) => c.agent === agent), `agent ${agent} makes or accepts no call`);
});

test("roles.json: the calls are the 15 frozen names, with the answer schema of the table", () => {
  assert.deepEqual(Object.keys(ROLES.calls).sort(), Object.keys(CALL_ANSWER_SCHEMA).sort());
  for (const [call, id] of Object.entries(CALL_ANSWER_SCHEMA)) assert.equal(ROLES.calls[call].schema, id, `call ${call}: answer schema`);
});

test("the tables that read roles.json hold what the code held before it", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(PHASE_INFO).map(([phase, p]) => [phase, p.maker])),
    { brief: "strategist", angle: "strategist", research: "researcher", verify: "editor", script: "scriptwriter", direction: "director", storyboard: "scene-designer", art: "illustrator", sound: "sound-designer", voice: "code", render: "code", review: "director" },
  );
  assert.deepEqual(CRITERIA_ROLE, { research: "research", script: "script", storyboard: "storyboard", art: "art", sound: "sound", review: "video" });
  const before = {
    research: { role: "maker", item: "research" }, "research.notes": { role: "maker", item: "research" }, "verify.notes": { role: "reviewer", item: "research" },
    verification: { role: "reviewer", item: "research" }, script: { role: "maker", item: "script" }, "review-script": { role: "reviewer", item: "script" },
    storyboard: { role: "maker", item: "video" }, art: { role: "maker", item: "art" }, "review-art": { role: "reviewer", item: "art" }, "review-video": { role: "reviewer", item: "video" },
  };
  for (const [call, v] of Object.entries(before)) assert.deepEqual(CALL_ROLES[call], v, `CALL_ROLES.${call}`);
  // A call that had no entry was a maker whose item is its own name; it still is.
  for (const call of ["brief", "angle", "angle.notes", "direction", "sound"]) assert.deepEqual(CALL_ROLES[call], { role: "maker", item: call });
});

test("the schema of each phase's file, from roles.json, is what PHASE_INFO and SCHEMA_OF held before", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(PHASE_INFO).map(([phase, p]) => [phase, p.schema])), {
    brief: "brief", angle: "angles", research: "research", verify: "verification", script: "script", direction: "direction", storyboard: "storyboard",
    art: null, sound: "music", voice: null, render: null, review: null,
  });
  // sound is not validated after it runs (music.json is checked by `vedee check`), so it stays out of SCHEMA_OF.
  assert.deepEqual(SCHEMA_OF, { brief: "brief", angle: "angles", research: "research", verify: "verification", script: "script", direction: "direction", storyboard: "storyboard" });
});

// work-order v1 (brief X6, docs/contracts-plan.md 3.2 and 3.3). The envelope is never sent to a model, so it uses
// minContains and maxContains, which need a draft 2019-09 validator.
const orderValidator = () => {
  const schema = readJson(path.join(SCHEMAS, "work-order.schema.json"));
  delete schema.$id;
  return new Ajv2019({ allErrors: true, strict: false }).compile(schema);
};
// The example of docs/contracts-plan.md 3.3: a vector picture returned by the director and edited from its old version.
const ORDER = () => ({
  version: 1,
  id: "art-3f9c1e0a7b21",
  project: "2026-12-nuoc-mam",
  phase: "art",
  call: "art",
  agent: "illustrator",
  lead: "director",
  role: "maker",
  item: "art/rice-bowl-front",
  round: 2,
  previous: { target: "art/rice-bowl-front", ok: false, severity: "blocker", fix: "art", note: "Vành bát lệch so với rice-bowl-back; giữ nguyên dáng bát." },
  deliverable: "minh hoạ SVG theo đơn hàng",
  criteria: ["Recognisable at the size it is used.", "Nothing touches or leaves the edge of its box."],
  laws: [{ id: "L-001", rule: "…", why: "…", check: "no-illustrated-maps, no-map-libraries" }],
  inputs: [{ path: "6-art-brief.json", sha256: "9d1c" }, { path: "5-direction.json", sha256: "41ab" }],
  needs: { output: "svg", vision: false, search: 0, effort: "high" },
  reply: { schema: "art", expects: "JSON that matches `schema`" },
  asset: {
    kind: "container-front",
    medium: "vector",
    operation: "edit",
    images: [
      { role: "source", item: "art/rice-bowl-front", sha256: "c0ff", instruction: "Chỉ sửa vành bát." },
      { role: "reference", item: "art/rice-bowl-back", sha256: "be11", instruction: "Khớp màu men và độ dày nét." },
    ],
    preserve: ["dáng bát", "bảng màu"],
    composition: null,
    output: { aspect: "square", minSide: 400 },
    usedIn: ["scene/c03-s1"],
  },
  instructions: { system: "…", user: "WORK ORDER from the director of this video\nRole: art\n…" },
  fingerprint: "3f9c1e0a7b21d4",
  handIn: { via: "answer", ticket: "art-3f9c1e0a7b21" },
});
const changed = (edit) => {
  const o = ORDER();
  edit(o);
  return o;
};

test("work-order: the example of contracts-plan 3.3 passes, and so does a text order with no asset", () => {
  const validate = orderValidator();
  assert.ok(validate(ORDER()), JSON.stringify(validate.errors));
  const text = changed((o) => {
    delete o.asset;
    Object.assign(o, { call: "script", agent: "scriptwriter", item: "script", previous: null, reply: { schema: "script", expects: "JSON" }, needs: { output: "json", vision: false, search: 0, effort: "high" } });
  });
  assert.ok(validate(text), JSON.stringify(validate.errors));
});

test("work-order: an edit needs exactly one source image; a generate order needs none", () => {
  const validate = orderValidator();
  assert.ok(!validate(changed((o) => (o.asset.images = o.asset.images.filter((i) => i.role !== "source")))), "an edit with no source passed");
  assert.ok(!validate(changed((o) => o.asset.images.push({ ...o.asset.images[0] }))), "an edit with two sources passed");
  assert.ok(validate(changed((o) => Object.assign(o.asset, { operation: "generate", images: [] }))), "a generate order with no images was refused");
});

test("work-order: aspect is square or tall, role is maker or reviewer, version is 1", () => {
  const validate = orderValidator();
  assert.ok(!validate(changed((o) => (o.asset.output.aspect = "wide"))), "aspect wide passed");
  assert.ok(validate(changed((o) => (o.asset.output.aspect = "tall"))), "aspect tall was refused");
  assert.ok(!validate(changed((o) => (o.role = "author"))), "role author passed");
  assert.ok(validate(changed((o) => (o.role = "reviewer"))), "role reviewer was refused");
  assert.ok(!validate(changed((o) => (o.version = 2))), "version 2 passed");
});

test("work-order: `call` is exactly the 15 frozen names, in the same order as CALL_ANSWER_SCHEMA", () => {
  const schema = readJson(path.join(SCHEMAS, "work-order.schema.json"));
  assert.deepEqual(schema.properties.call.enum, Object.keys(CALL_ANSWER_SCHEMA));
  const validate = orderValidator();
  assert.ok(!validate(changed((o) => (o.call = "paint"))), "an unknown call passed");
});

test("roles.json is the only place that says who makes a call: phases.mjs writes no agent, role, phase or item of its own", () => {
  // phases.mjs and every module it was split into (core/pipeline/phases/*.mjs)
  const files = ["core/pipeline/phases.mjs", ...fs.readdirSync(path.join(ROOT, "core/pipeline/phases")).filter((f) => f.endsWith(".mjs")).map((f) => `core/pipeline/phases/${f}`)];
  assert.ok(files.length > 5, "the phase modules were not found");
  const source = files.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  assert.doesNotMatch(source, /\bagent: "/, "a call site names its agent");
  assert.doesNotMatch(source, /\bitem: "/, "a call site names its item");
  assert.doesNotMatch(source, /schemas", "(brief|angles|research|verification|script|review-script|storyboard-draft|direction|art|sound|review-art|review-video)\.schema/, "a schema of an answer is read by name");
});

test("every criteria key of roles.json has criteria in the work order", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-roles-"));
  for (const key of new Set(Object.values(ROLES.calls).map((c) => c.criteria).filter(Boolean))) assert.ok(criteriaFor(dir, key).length > 0, `no criteria for ${key}`);
});

test("ROLE_CRITERIA and roles.json name the same criteria keys: a key in one and not the other fails", () => {
  const named = [...new Set(Object.values(ROLES.calls).map((c) => c.criteria).filter(Boolean))].sort();
  assert.deepEqual(Object.keys(ROLE_CRITERIA).sort(), named);
  for (const [key, list] of Object.entries(ROLE_CRITERIA)) assert.ok(Array.isArray(list) && list.length > 0 && list.every((c) => typeof c === "string"), `criteria of ${key}`);
});
