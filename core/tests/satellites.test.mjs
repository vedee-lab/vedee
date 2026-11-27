/* global process */
// `vedee doctor` and `vedee next` (docs/satellites.md): what the machine offers, and the work a project waits for,
// read without changing anything.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PHASE_INFO, probeEnvironment } from "../pipeline/satellites.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));

const workspace = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-satellites-"));
  // A machine with nothing installed, so the tests do not depend on this one: no Claude, no image tool, no Python.
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "api", ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "", VEDEE_PYTHON: "" };
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, env, encoding: "utf8" });
    return { ok: r.status === 0, out: r.stdout, err: r.stderr };
  };
  assert.ok(vedee("init", ws).ok);
  assert.ok(vedee("new", "thử vệ tinh").ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const file = path.join(ws, "projects", id, "project.json");
  const setPhases = (status) => {
    const p = read(file);
    for (const [k, v] of Object.entries(status)) p.phases[k] = { status: v };
    write(file, p);
  };
  return { ws, vedee, id, setPhases, phases: Object.keys(read(file).phases) };
};

test("PHASE_INFO describes every phase of a project, in order", () => {
  const { phases } = workspace();
  assert.deepEqual(Object.keys(PHASE_INFO), phases);
  for (const [name, p] of Object.entries(PHASE_INFO)) {
    assert.ok(p.maker && p.acceptor && p.deliverable && p.output, name);
    // A maker never accepts its own work.
    assert.notEqual(p.maker, p.acceptor, name);
    if (p.schema) assert.ok(fs.existsSync(path.join(ROOT, "core/schemas", `${p.schema}.schema.json`)), `${name}: ${p.schema}`);
  }
  // What must come out the same every time is never handed to a satellite.
  for (const name of ["voice", "render"]) assert.equal(PHASE_INFO[name].satellite, false);
});

test("probeEnvironment says what each missing thing stops and what Vedee does instead", () => {
  const { ws } = workspace();
  const env = probeEnvironment({ workspace: ws, coreRoot: ROOT, probe: { llm: null, image: null, python: null, vieneu: false, ffmpeg: true } });
  const by = Object.fromEntries(env.map((c) => [c.key, c]));
  assert.ok(by.workspace.ok);
  assert.ok(!by.llm.ok && by.llm.neededBy.includes("script") && by.llm.fallback === null);
  // No image tool is not fatal: raster illustrations are drawn as vector.
  assert.ok(!by["image-tool"].ok && by["image-tool"].fallback);
  assert.deepEqual(by["image-tool"].neededBy, ["art"]);
  assert.ok(!by.python.ok && by.python.neededBy.includes("voice"));
  assert.ok(by.ffmpeg.ok);
  for (const c of env) assert.ok(c.fix, c.key);
});

test("doctor --json reports the machine and fails only without a workspace", () => {
  const { vedee } = workspace();
  const r = vedee("doctor", "--json");
  assert.ok(r.ok, r.err);
  const report = JSON.parse(r.out);
  assert.deepEqual(report.capabilities.map((c) => c.key), ["workspace", "llm", "image-tool", "python", "ffmpeg"]);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-empty-"));
  const bad = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "doctor"], { cwd: ROOT, env: { ...process.env, VEDEE_WORKSPACE: empty }, encoding: "utf8" });
  assert.notEqual(bad.status, 0);
});

test("next on a new project is the brief, made by Vedee, and lists what the machine lacks for it", () => {
  const { vedee, id, ws } = workspace();
  const r = vedee("next", id, "--json");
  assert.ok(r.ok, r.err);
  const n = JSON.parse(r.out);
  assert.equal(n.finished, false);
  assert.equal(n.items.length, 1);
  const [it] = n.items;
  assert.equal(it.phase, "brief");
  assert.equal(it.who, "vedee");
  assert.deepEqual(it.command, [`vedee run ${id}`]);
  assert.equal(it.schema, "core/schemas/brief.schema.json");
  assert.deepEqual(it.missing.map((m) => m.key), ["llm"]);
  // Read-only: the project is as it was.
  assert.equal(read(path.join(ws, "projects", id, "project.json")).phases.brief.status, "pending");
});

test("next at a gate is the owner's, with the approval command", () => {
  const { vedee, id, setPhases } = workspace();
  setPhases({ brief: "done", angle: "awaiting_approval" });
  const [it] = JSON.parse(vedee("next", id, "--json").out).items;
  assert.equal(it.phase, "angle");
  assert.equal(it.who, "owner");
  assert.deepEqual(it.command, [`vedee approve ${id} angle --pick <id>`]);
});

test("next after the direction lists one work order per line of work, with their laws", () => {
  const { vedee, id, setPhases } = workspace();
  setPhases({ brief: "done", angle: "done", research: "done", verify: "done", script: "done", direction: "done", storyboard: "done", voice: "done" });
  const n = JSON.parse(vedee("next", id, "--json").out);
  assert.deepEqual(n.items.map((i) => i.phase), ["art", "sound"]);
  const art = n.items[0];
  assert.ok(art.laws.some((l) => l.id === "L-002"));
  assert.ok(art.criteria.length > 0);
  assert.ok(art.missing.some((m) => m.key === "image-tool" && m.fallback));
});

test("next says when nothing is left", () => {
  const { vedee, id, phases, setPhases } = workspace();
  setPhases(Object.fromEntries(phases.map((p) => [p, "skipped"])));
  const n = JSON.parse(vedee("next", id, "--json").out);
  assert.equal(n.finished, true);
  assert.deepEqual(n.items, []);
});
