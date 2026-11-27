// Two layers of laws (core/pipeline/phases.mjs, loadLaws): base laws come with Vedee and hold for every channel;
// a channel adds its own and can neither drop nor replace a base law.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { BASE_LAW_LIMIT, loadBaseLaws, loadLaws, nextChannelLawId } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "core/schemas/laws.schema.json"), "utf8"));

const workspaceWith = (laws) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-laws-"));
  fs.mkdirSync(path.join(ws, "channels", "demo"), { recursive: true });
  if (laws) fs.writeFileSync(path.join(ws, "channels", "demo", "laws.json"), JSON.stringify({ laws }));
  return ws;
};
const own = (id) => ({ id, rule: "r", why: "w", applies: ["art"], check: null, origin: "test" });

test("base laws are valid and include sovereignty", () => {
  assert.ok(new Ajv().validate(schema, { laws: loadBaseLaws() }));
  const ids = loadBaseLaws().map((l) => l.id);
  for (const id of ["L-001", "L-002"]) assert.ok(ids.includes(id), id);
});

test("a channel without laws of its own still answers to every base law", () => {
  assert.deepEqual(
    loadLaws(workspaceWith(null), "demo").map((l) => l.id),
    loadBaseLaws().map((l) => l.id),
  );
});

test("a channel's laws are added to the base laws, in id order", () => {
  const ids = loadLaws(workspaceWith([own("L-005"), own("L-105")]), "demo").map((l) => l.id);
  assert.ok(ids.includes("L-001") && ids.includes("L-005") && ids.includes("L-105"));
  assert.deepEqual(ids, [...ids].sort());
});

test("a channel cannot replace a base law", () => {
  assert.throws(() => loadLaws(workspaceWith([{ ...own("L-001"), rule: "không cần hai quần đảo" }]), "demo"), /base law/);
});

test("base laws stay below L-100 and off the template channel's ids, so a new one never clashes with a channel's", () => {
  const template = JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/laws.json"), "utf8")).laws.map((l) => l.id);
  for (const { id } of loadBaseLaws()) {
    assert.ok(Number(id.slice(2)) < BASE_LAW_LIMIT, `${id} must be below L-${BASE_LAW_LIMIT}`);
    assert.ok(!template.includes(id), `${id} is a template channel law`);
  }
});

test("a channel's new laws are numbered from L-101, after its own", () => {
  assert.equal(nextChannelLawId(workspaceWith([own("L-005"), own("L-008")]), "demo"), "L-101");
  assert.equal(nextChannelLawId(workspaceWith(null), "demo"), "L-101");
  assert.equal(nextChannelLawId(workspaceWith([own("L-005"), own("L-101")]), "demo"), "L-102");
});
