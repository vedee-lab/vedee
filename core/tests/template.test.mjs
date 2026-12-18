// The template a new workspace starts from (core/workspace/template, `vedee init`) must be a valid channel that
// answers to every base law without clashing with one.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { resolveChannel } from "../pipeline/channel.mjs";
import { loadLaws } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEMPLATE = path.join(ROOT, "core/workspace/template");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const schema = (name) => read(path.join(ROOT, "core/schemas", `${name}.schema.json`));

test("the template channel is valid", () => {
  const ajv = new Ajv({ allErrors: true });
  assert.ok(ajv.validate(schema("channel"), resolveChannel(read(path.join(TEMPLATE, "channels/example/channel.json")))), JSON.stringify(ajv.errors));
  assert.ok(ajv.validate(schema("laws"), read(path.join(TEMPLATE, "channels/example/laws.json"))), JSON.stringify(ajv.errors));
});

test("the template channel has its font and every sound its catalog names", () => {
  const ch = path.join(TEMPLATE, "channels/example");
  assert.ok(fs.existsSync(path.join(ch, "fonts/Lexend.ttf")) && fs.existsSync(path.join(ch, "fonts/OFL.txt")));
  assert.ok(fs.existsSync(path.join(ch, "audio/music/bed.wav")));
  for (const name of Object.keys(read(path.join(ch, "catalog.json")).sounds)) assert.ok(fs.existsSync(path.join(ch, "audio/sfx", `${name}.wav`)), name);
});

test("every sound in the template kit is either synthesised or listed with its CC0 source", () => {
  const dir = path.join(TEMPLATE, "channels/example/audio/sfx");
  const licence = fs.readFileSync(path.join(dir, "LICENSE.md"), "utf8");
  assert.match(licence, /CC0 1\.0/);
  const synthesised = new Set(["pop", "tick", "whoosh", "stamp", "ding"]);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".wav"))) {
    const name = f.slice(0, -4);
    assert.ok(synthesised.has(name) || licence.includes(`\`${f}\``), `${f} has no source in LICENSE.md`);
  }
});

test("the template gives a new workspace its working rules", () => {
  assert.ok(fs.readFileSync(path.join(TEMPLATE, "CLAUDE.md"), "utf8").includes("Hoàng Sa"));
});

test("the template channel answers to the base laws without replacing one", () => {
  const ids = loadLaws(TEMPLATE, "example").map((l) => l.id);
  for (const id of ["L-001", "L-003"]) assert.ok(ids.includes(id), id);
});
