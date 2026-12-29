/* global process */
// `vedee doctor` and `vedee next` (docs/plan/providers.md): what the machine offers, and the work a project waits for,
// read without changing anything.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2019 from "ajv/dist/2019.js";

import { submissionProblems } from "../pipeline/providers/ledger.mjs";
import { PHASE_INFO, probeEnvironment } from "../pipeline/satellites.mjs";
import { subjectOn } from "./make-png.mjs";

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
  const env = probeEnvironment({ workspace: ws, coreRoot: ROOT, probe: { llm: null, image: null, python: null, vieneu: false, ffmpeg: true, missingModels: ["Systran/faster-whisper-small"], freeGb: 1 } });
  const by = Object.fromEntries(env.map((c) => [c.key, c]));
  assert.ok(by.workspace.ok);
  assert.ok(!by.llm.ok && by.llm.neededBy.includes("script") && by.llm.fallback === null);
  // No image tool is not fatal: raster illustrations are drawn as vector.
  assert.ok(!by["image-tool"].ok && by["image-tool"].fallback);
  assert.deepEqual(by["image-tool"].neededBy, ["art"]);
  assert.ok(!by.python.ok && by.python.neededBy.includes("voice"));
  assert.ok(by.ffmpeg.ok);
  // Models not downloaded yet are not fatal: the first voice run fetches them. Too little disk is.
  assert.ok(!by["voice-models"].ok && by["voice-models"].fallback && by["voice-models"].found.includes("faster-whisper-small"));
  assert.ok(!by.disk.ok && by.disk.fallback === null);
  for (const c of env) assert.ok(c.fix, c.key);
});

test("doctor --json reports the machine and fails only without a workspace", () => {
  const { vedee } = workspace();
  const r = vedee("doctor", "--json");
  assert.ok(r.ok, r.err);
  const report = JSON.parse(r.out);
  assert.deepEqual(report.capabilities.map((c) => c.key), ["workspace", "llm", "image-tool", "python", "ffmpeg", "voice-models", "disk"]);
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
  // The guide a satellite follows ships with Vedee, and next points to it.
  assert.ok(fs.existsSync(path.resolve(ws, n.guide)), n.guide);
  assert.ok(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).files.includes("docs/"));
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
  assert.ok(art.laws.some((l) => l.id === "L-001"));
  assert.ok(art.criteria.length > 0);
  assert.ok(art.missing.some((m) => m.key === "image-tool" && m.fallback));
  // Sound is accepted by the machine's measurements; the owner's ear is at the video gate (decision Q5).
  assert.equal(n.items[1].acceptor, "machine");
});

test("next says when nothing is left", () => {
  const { vedee, id, phases, setPhases } = workspace();
  setPhases(Object.fromEntries(phases.map((p) => [p, "skipped"])));
  const n = JSON.parse(vedee("next", id, "--json").out);
  assert.equal(n.finished, true);
  assert.deepEqual(n.items, []);
});

// ------------------------------------------------------------------ stage 2: raster pictures from a satellite

const PAPER = "#F2EEE4"; // the template channel's page colour

/** A project at the art phase, with a satellite declared and one raster illustration in its art brief. */
const atArt = ({ waitMinutes = 30, name = "old-street" } = {}) => {
  const w = workspace();
  fs.writeFileSync(path.join(w.ws, "vedee.tools.json"), JSON.stringify({ image: [{ name: "muse", satellite: true, waitMinutes }] }));
  const dir = path.join(w.ws, "projects", w.id);
  write(path.join(dir, "6-art-brief.json"), { art: [{ name, description: "A street of old tube houses in morning mist, watercolour.", medium: "raster" }] });
  w.setPhases({ brief: "done", angle: "done", research: "done", verify: "done", script: "done", direction: "skipped", voice: "done", storyboard: "done" });
  const picture = (file, opts) => subjectOn(path.join(w.ws, file), PAPER, opts);
  return { ...w, dir, name, picture };
};

const orderValidator = () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "core/schemas/work-order.schema.json"), "utf8"));
  delete schema.$id;
  return new Ajv2019({ allErrors: true, strict: false }).compile(schema);
};

test("next lists what a satellite should paint, as work orders that follow their schema", () => {
  const { vedee, id, name } = atArt();
  const n = JSON.parse(vedee("next", id, "--json").out);
  const art = n.items.find((i) => i.phase === "art");
  assert.equal(art.satellite, "raster");
  assert.equal(art.requests, undefined, "v1 carried the requests in the items; v2 lists them as orders");
  const painting = n.orders.filter((o) => o.handIn.via === "submit");
  assert.equal(painting.length, 1);
  assert.deepEqual([painting[0].call, painting[0].handIn.item], ["art", `art/${name}`]);
  assert.equal(painting[0].request, undefined, "the image-request v1 is gone");
  const o = painting[0].order;
  const validate = orderValidator();
  assert.ok(validate(o), JSON.stringify(validate.errors));
  assert.equal(o.item, `art/${name}`);
  assert.deepEqual([o.asset.kind, o.asset.medium, o.asset.operation, o.asset.images], ["subject", "raster", "generate", []]);
  assert.deepEqual(o.asset.output, { aspect: "square", minSide: 1024 });
  assert.match(o.instructions.user, new RegExp(`colour ${PAPER}`));
  assert.match(o.instructions.user, /no map, no outline of a country/);
  assert.ok(o.laws.some((l) => l.id === "L-001"));
  assert.match(painting[0].command, new RegExp(`^vedee submit ${id} art/${name} `));
});

test("vedee next, in words, names the picture to paint (and, for an edit, the note) from the work order", () => {
  const { vedee, id, dir, name, picture } = atArt();
  const fresh = vedee("next", id);
  assert.ok(fresh.ok, fresh.err);
  assert.match(fresh.out, new RegExp(`ảnh cần vẽ:  ${name}\\s*$`, "m"));
  assert.ok(vedee("submit", id, `art/${name}`, picture("good.png"), "--provider", "muse", "--model", "muse-image").ok);
  const lockFile = path.join(dir, "project.lock.json");
  const lock = read(lockFile);
  const fingerprint = lock.art[name];
  delete lock.art[name];
  fs.writeFileSync(lockFile, JSON.stringify(lock, null, 2));
  fs.writeFileSync(path.join(dir, "work", "image-requests.json"), JSON.stringify({ [name]: { fingerprint, askedAt: new Date().toISOString(), note: "The rim is cut off", returns: 1 } }));
  const edit = vedee("next", id);
  assert.ok(edit.ok, edit.err);
  assert.match(edit.out, new RegExp(`ảnh cần vẽ:  ${name} \\(sửa hình đã có\\), đạo diễn trả lại: The rim is cut off`));
});

test("a picture the director returned is ordered as an edit of that picture, with the note as its instruction", () => {
  const { vedee, id, dir, name, picture } = atArt();
  assert.ok(vedee("submit", id, `art/${name}`, picture("good.png"), "--provider", "muse", "--model", "muse-image").ok);
  // The director returns it: its fingerprint leaves the lock and the note is kept with the request.
  const lockFile = path.join(dir, "project.lock.json");
  const lock = read(lockFile);
  const fingerprint = lock.art[name];
  delete lock.art[name];
  fs.writeFileSync(lockFile, JSON.stringify(lock, null, 2));
  fs.writeFileSync(path.join(dir, "work", "image-requests.json"), JSON.stringify({ [name]: { fingerprint, askedAt: new Date().toISOString(), note: "The rim is cut off", returns: 1 } }));
  const [o] = JSON.parse(vedee("next", id, "--json").out).orders.filter((x) => x.handIn.via === "submit").map((x) => x.order);
  const validate = orderValidator();
  assert.ok(validate(o), JSON.stringify(validate.errors));
  assert.equal(o.asset.operation, "edit");
  const sha = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, "art", `${name}.png`))).digest("hex");
  assert.deepEqual(o.asset.images, [{ role: "source", item: `art/${name}`, sha256: sha, instruction: "The rim is cut off" }]);
  assert.deepEqual([o.round, o.previous.note, o.previous.fix], [2, "The rim is cut off", "art"]);
});

test("submit refuses a picture that fails the checks, and writes nothing", () => {
  const { vedee, id, dir, name, picture } = atArt();
  const wrongPage = subjectOn(path.join(dir, "..", "wrong.png"), "#202020");
  const r = vedee("submit", id, `art/${name}`, wrongPage, "--provider", "muse", "--model", "muse-image");
  assert.ok(!r.ok);
  assert.match(r.err, /page colour/);
  const small = vedee("submit", id, `art/${name}`, picture("small.png", { width: 512, height: 512 }), "--provider", "muse", "--model", "muse-image");
  assert.match(small.err, /too small/);
  assert.deepEqual(fs.readdirSync(path.join(dir, "art")), []);
  // Who painted it must be said, and only raster items of the art brief are taken.
  assert.ok(!vedee("submit", id, `art/${name}`, picture("a.png")).ok);
  assert.match(vedee("submit", id, "art/not-asked", picture("b.png"), "--provider", "muse", "--model", "m").err, /no raster illustration/);
});

test("submit takes a good picture, fingerprints it and keeps who painted it; the same item twice is refused", () => {
  const { vedee, id, dir, name, picture } = atArt();
  const orderId = JSON.parse(vedee("next", id, "--json").out).orders.find((x) => x.handIn.via === "submit").order.id;
  assert.match(orderId, /^art-[0-9a-f]{12}$/);
  const r = vedee("submit", id, `art/${name}`, picture("good.png"), "--provider", "muse", "--model", "muse-image", "--snapshot", "snap-1");
  assert.ok(r.ok, r.err);
  assert.ok(fs.existsSync(path.join(dir, "art", `${name}.png`)));
  const lock = read(path.join(dir, "project.lock.json"));
  const manifest = read(path.join(dir, "art", "manifest.json"));
  assert.equal(lock.art[name], manifest.art[name]);
  assert.deepEqual([manifest.provenance[name].provider, manifest.provenance[name].model, manifest.provenance[name].snapshotId], ["muse", "muse-image", "snap-1"]);
  // The ledger: the hand-in is a valid submission v1 naming the file and who painted it.
  const [sub] = JSON.parse(fs.readFileSync(path.join(dir, "work", "asks.json"), "utf8")).asks;
  assert.deepEqual(submissionProblems(sub), []);
  assert.deepEqual([sub.via, sub.item, sub.by.provider, sub.by.model, sub.files.map((f) => f.path)], ["submit", `art/${name}`, "muse", "muse-image", [`art/${name}.png`]]);
  assert.match(sub.files[0].sha256, /^[0-9a-f]{64}$/);
  // N3: the hand-in names the work order it answers (the id `vedee next` gave), and its check is the real one.
  assert.equal(sub.order, orderId);
  assert.deepEqual(sub.check, { ok: true, problems: [] });
  // Nothing left to paint, and a second picture for the same description is refused.
  assert.equal(JSON.parse(vedee("next", id, "--json").out).orders.filter((o) => o.handIn.via === "submit").length, 0);
  assert.match(vedee("submit", id, `art/${name}`, picture("again.png"), "--provider", "muse", "--model", "muse-image").err, /already painted/);
});

test("the art phase waits for the satellite instead of failing, and finishes once the picture is in", () => {
  const { vedee, id, dir, name, picture } = atArt();
  const first = vedee("art", id);
  assert.ok(first.ok, first.err);
  assert.equal(read(path.join(dir, "project.json")).phases.art.status, "waiting");
  assert.match(vedee("status").out, /…/);
  const art = JSON.parse(vedee("next", id, "--json").out).items.find((i) => i.phase === "art");
  assert.equal(art.state, "waiting-for-satellite");
  assert.equal(art.who, "satellite");
  const [waiting] = JSON.parse(vedee("next", id, "--json").out).orders.filter((o) => o.handIn.via === "submit");
  assert.equal(waiting.order.asset.operation, "generate");
  assert.ok(vedee("submit", id, `art/${name}`, picture("good.png"), "--provider", "muse", "--model", "muse-image").ok);
  assert.ok(vedee("art", id).ok);
  assert.equal(read(path.join(dir, "project.json")).phases.art.status, "done");
  assert.equal(read(path.join(dir, "art", "manifest.json")).provenance[name].provider, "muse");
});

test("past waitMinutes the art phase draws what is missing as vector", () => {
  // The fixture illustrator draws "test-box", so the fallback can run without Claude.
  const { ws, id, dir } = atArt({ waitMinutes: 0, name: "test-box" });
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "art", id], { cwd: ROOT, env: { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM_FIXTURES: path.join(ROOT, "core/pipeline/test-fixtures") }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /handed in nothing within 0 minutes/);
  assert.equal(read(path.join(dir, "project.json")).phases.art.status, "done");
  assert.ok(fs.existsSync(path.join(dir, "art", "test-box.svg")));
});

test("a picture handed in after the art phase finished opens that phase again, and only it", () => {
  const { vedee, id, dir, name, picture, setPhases } = atArt();
  setPhases({ art: "done", sound: "done", voice: "done" });
  assert.ok(vedee("submit", id, `art/${name}`, picture("late.png"), "--provider", "muse", "--model", "muse-image").ok);
  const phases = read(path.join(dir, "project.json")).phases;
  assert.equal(phases.art.status, "pending");
  assert.equal(phases.voice.status, "done");
  assert.equal(phases.sound.status, "done");
});

test("a picture from an image tool Vedee runs passes the same checks, and is traced to that tool", () => {
  const fixtures = path.join(ROOT, "core/pipeline/test-fixtures");
  for (const [page, painted] of [[PAPER, true], ["#202020", false]]) {
    const { ws, id, dir } = atArt({ name: "test-box" });
    const made = subjectOn(path.join(ws, "made.png"), page);
    // A command line image tool that "paints" by copying a ready picture to {out}.
    const copy = `require("fs").copyFileSync(${JSON.stringify(made)}, process.argv[1])`;
    fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ image: [{ name: "fake-painter", detect: [process.execPath, "--version"], run: [process.execPath, "-e", copy, "{out}"] }] }));
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "art", id], { cwd: ROOT, env: { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM_FIXTURES: fixtures }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const manifest = read(path.join(dir, "art", "manifest.json"));
    if (painted) {
      assert.ok(fs.existsSync(path.join(dir, "art", "test-box.png")));
      assert.equal(manifest.provenance["test-box"].provider, "fake-painter");
    } else {
      // Refused by the checks: drawn as vector instead, and nothing claims a painter.
      assert.match(r.stdout, /page colour/);
      assert.ok(fs.existsSync(path.join(dir, "art", "test-box.svg")) && !fs.existsSync(path.join(dir, "art", "test-box.png")));
      assert.equal(manifest.provenance, undefined);
    }
  }
});
