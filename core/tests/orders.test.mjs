// buildOrder and renderOrder (brief P6): the order carries the prompt as it is, and its fingerprint and id are the ask's own.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2019 from "ajv/dist/2019.js";
import { askFingerprint, askId } from "../pipeline/host/host.mjs";
import { buildOrder, renderOrder } from "../pipeline/orders.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const roles = JSON.parse(fs.readFileSync(path.join(ROOT, "core/roles.json"), "utf8"));
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "core/schemas/work-order.schema.json"), "utf8"));
delete schema.$id;
const validate = new Ajv2019({ allErrors: true, strict: false }).compile(schema);

const request = { system: "S", user: "WORK ORDER from the director\nRole: art\n", schema: { type: "object" }, search: 0, effort: "high", images: [] };
const base = { project: "2026-11-thu", call: "art", roles, request, deliverable: "the illustrations", criteria: ["Recognisable."], laws: [{ id: "L-002", rule: "r", why: "w", check: null }], inputs: [{ path: "6-art-brief.json", sha256: "ab" }] };

test("an order validates, takes its agent from roles.json and its id and fingerprint from the prompt", () => {
  const o = buildOrder(base);
  assert.ok(validate(o), JSON.stringify(validate.errors));
  assert.deepEqual([o.agent, o.lead, o.role, o.phase, o.item], ["illustrator", "director", "maker", "art", "art"]);
  const fp = askFingerprint(request);
  assert.equal(o.fingerprint, fp);
  assert.equal(o.id, askId("art", fp));
  assert.deepEqual(o.needs, { output: "svg", vision: false, search: 0, effort: "high" });
  assert.deepEqual(o.reply.schema, "art");
});

test("renderOrder gives back the prompt byte for byte, and what is not the prompt never changes the fingerprint", () => {
  const o = buildOrder(base);
  assert.deepEqual(renderOrder(o), { system: request.system, user: request.user });
  const other = buildOrder({ ...base, round: 2, criteria: ["x"], laws: [], inputs: [], deliverable: "other" });
  assert.equal(other.fingerprint, o.fingerprint);
  assert.equal(other.id, o.id);
});

test("a text call (no schema) is a text order; a review with a lead of none gets null", () => {
  const o = buildOrder({ ...base, call: "verify.notes", request: { system: "S", user: "U", search: 6 } });
  assert.ok(validate(o), JSON.stringify(validate.errors));
  assert.deepEqual([o.needs.output, o.reply.schema, o.lead], ["text", null, null]);
  assert.match(o.reply.expects, /urls/);
});

test("a call that roles.json does not know is refused", () => {
  assert.throws(() => buildOrder({ ...base, call: "paint" }), /no call "paint"/);
});
