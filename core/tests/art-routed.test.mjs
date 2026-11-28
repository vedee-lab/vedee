/* global process */
// P10: the art phase paints a raster picture through the router, and a picture the director returned is fixed by an edit
// of that picture; the ledger keeps the model, the sha of the source and the usage. Provider doubles; no network (I13).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { art } from "../pipeline/phases.mjs";
import { readAsks, submissionProblems } from "../pipeline/providers/ledger.mjs";
import { subjectOn } from "./make-png.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));
const PAPER = channel.theme.colors.paper;
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const TEXT = ["text", "structured-output", "vision", "web-search", "svg-generation"];
const openai = { id: "openai:api", provider: "openai", access: "api", interface: "http", usable: true, models: { "image-generation": "gpt-image-test" }, capabilities: { verified: [...TEXT, "image-generation", "image-edit", "image-reference"], declared: [] } };

const setup = ({ bad = [] } = {}) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-routed-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  // The workspace turns the router on by naming its provider.
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ providers: [{ provider: "openai", access: "api", models: { "image-generation": "gpt-image-test" } }] }));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "art"), { recursive: true });
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: [{ name: "bowl", description: "A bowl of noodle soup.", medium: "raster" }] }));
  // What the provider "paints": a picture that passes the checks (the page colour, a subject, over 1024 pixels).
  const made = [];
  const picture = (n) => {
    const file = path.join(ws, `painted-${n}.png`);
    // An edit that comes back too small to use, when asked to.
    subjectOn(file, PAPER, { ink: n === 1 ? "#c0392b" : "#2b6cb0", ...(bad.includes(n) ? { width: 512, height: 512 } : {}) });
    return fs.readFileSync(file);
  };
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const bytes = picture(calls.length);
    made.push(bytes);
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ b64_json: bytes.toString("base64") }], usage: { input_tokens: 11, output_tokens: 22 } }) };
  };
  const painting = { report: { providers: [openai] }, env: { OPENAI_API_KEY: "sk-test-secret-123456" }, fetch, now: new Date("2026-11-28T10:00:00Z") };
  return { ws, dir, calls, made, painting };
};

test("a raster picture is painted through the router, returned by the director, and fixed by an edit of that picture", async () => {
  const { ws, dir, calls, made, painting } = setup();
  const artHashes = {};
  const first = await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting });
  assert.deepEqual(first.problems, []);
  assert.match(calls[0].url, /\/v1\/images\/generations$/, "a new picture is a generation");
  const file = fs.readdirSync(path.join(dir, "art")).find((f) => f.startsWith("bowl."));
  assert.ok(file && !file.endsWith(".svg"), "the picture is kept in art/");
  assert.equal(sha(fs.readFileSync(path.join(dir, "art", file))), sha(made[0]));
  assert.ok(artHashes.bowl, "and its fingerprint is current");
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "art", "manifest.json"), "utf8"));
  assert.deepEqual([manifest.provenance.bowl.provider, manifest.provenance.bowl.model], ["openai", "gpt-image-test"]);

  // The director returns it: the same picture is painted again as an edit, with the one it has as the source.
  const second = await art({ workspace: ws, dir, channel, artHashes, notes: { bowl: "The rim is cut off" }, painting });
  assert.deepEqual(second.problems, []);
  assert.match(calls[1].url, /\/v1\/images\/edits$/, "a returned picture is an edit");
  assert.equal(sha(fs.readFileSync(path.join(dir, "art", fs.readdirSync(path.join(dir, "art")).find((f) => f.startsWith("bowl."))))), sha(made[1]), "the edit replaced the picture");

  // The ledger: two submissions; the edit names the sha of its source and both keep model and usage.
  const { asks } = readAsks(path.join(dir, "work"));
  assert.equal(asks.length, 2);
  for (const sub of asks) assert.deepEqual(submissionProblems(sub), []);
  assert.equal(asks[0].by.model, "gpt-image-test", "the model of the generation is the one the workspace named");
  assert.ok(asks[1].by.model, "the edit records the model that did it");
  assert.deepEqual(asks[0].images.sources, []);
  assert.deepEqual(asks[1].images.sources.map((i) => i.sha256), [sha(made[0])], "the source of the edit is the picture the first painting made");
  assert.deepEqual([asks[1].usage.input, asks[1].usage.output], [11, 22]);
});

test("a workspace that has not turned the router on paints nothing through it", async () => {
  const { ws, dir, calls, painting } = setup();
  fs.rmSync(path.join(ws, "vedee.tools.json"));
  // The art phase falls back as it always did (no image tool here, so a vector drawing it cannot make without Claude);
  // what matters is that no provider was called.
  const before = process.env.VEDEE_LLM_FIXTURES;
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-routed-fx-"));
  fs.writeFileSync(path.join(fixtures, "art.json"), JSON.stringify({ art: [] }));
  process.env.VEDEE_LLM_FIXTURES = fixtures;
  try {
    await art({ workspace: ws, dir, channel, artHashes: {}, notes: {}, painting });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM_FIXTURES;
    else process.env.VEDEE_LLM_FIXTURES = before;
  }
  assert.equal(calls.length, 0);
});

test("an edit that comes back unusable leaves the picture file as it was, and the item stays open with the director's note", async () => {
  const { ws, dir, calls, made, painting } = setup({ bad: [2] });
  const artHashes = {};
  assert.deepEqual((await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting })).problems, []);
  const fileOf = () => fs.readdirSync(path.join(dir, "art")).find((f) => f.startsWith("bowl."));
  const before = fs.readFileSync(path.join(dir, "art", fileOf()));
  // The director returns it (the lock still holds its fingerprint: only the note says it is returned); the edit comes back 512 pixels wide, which no picture here may be.
  const notes = { bowl: "The rim is cut off" };
  const second = await art({ workspace: ws, dir, channel, artHashes, notes, painting });
  assert.match(calls[1].url, /\/v1\/images\/edits$/);
  assert.deepEqual(fs.readdirSync(path.join(dir, "art")).filter((f) => f.startsWith("bowl.")), [fileOf()], "one picture, and no vector drawing beside it");
  assert.ok(fileOf() && !fileOf().endsWith(".svg"));
  assert.equal(sha(fs.readFileSync(path.join(dir, "art", fileOf()))), sha(before), "the picture is byte for byte as it was");
  assert.equal(sha(before), sha(made[0]));
  // Not taken for done: no fingerprint, the director's note stands, and the phase says so.
  assert.equal(artHashes.bowl, undefined, "the picture is not marked current: no maker accepts its own work");
  assert.equal(notes.bowl, "The rim is cut off", "the director's note stands");
  assert.equal(second.problems.length, 1);
  assert.match(second.problems[0], /^art bowl: edit rejected \(.+\); the director's note stands$/);
  // The ledger: the painting was paid for, so it is there, as failed, with no file and with its usage.
  const { asks } = readAsks(path.join(dir, "work"));
  assert.equal(asks.length, 2);
  for (const sub of asks) assert.deepEqual(submissionProblems(sub), []);
  assert.equal(asks[1].check.ok, false);
  assert.ok(asks[1].check.problems.length > 0);
  assert.deepEqual(asks[1].files, []);
  assert.deepEqual([asks[1].usage.input, asks[1].usage.output], [11, 22]);
  assert.equal(asks[0].check.ok, true);
  // The note survived the run: it is kept with the item, which is not current. A run that is given no notes (as `vedee run` is
  // after a failure) orders the same edit again; the double's third painting is usable, so that settles the item.
  const kept = JSON.parse(fs.readFileSync(path.join(dir, "work", "image-requests.json"), "utf8")).bowl;
  assert.deepEqual([kept.note, kept.rejected], ["The rim is cut off", 1]);
  const third = await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting });
  assert.match(calls[2].url, /\/v1\/images\/edits$/, "the edit was ordered again without anyone passing the note");
  assert.match(String(calls[2].init.body.get("prompt")), /The rim is cut off/, "with the director's note");
  assert.deepEqual(third.problems, []);
  assert.ok(artHashes.bowl, "now it is current");
  assert.equal(sha(fs.readFileSync(path.join(dir, "art", fileOf()))), sha(made[2]));
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "work", "image-requests.json"), "utf8")).bowl, undefined, "the answered note is not kept");
  const { asks: after } = readAsks(path.join(dir, "work"));
  assert.deepEqual(after[2].images.sources.map((i) => i.sha256), [sha(made[0])], "the retried edit is made from the picture that stands");
});

test("after two edits come back unusable no more are paid for: the item is left open for a person, with the note", async () => {
  const { ws, dir, calls, painting } = setup({ bad: [2, 3] });
  const artHashes = {};
  await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting });
  const first = await art({ workspace: ws, dir, channel, artHashes, notes: { bowl: "The rim is cut off" }, painting });
  const second = await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting });
  assert.equal(calls.length, 3, "the first picture and two edits");
  assert.match(first.problems[0], /edit rejected/);
  assert.match(second.problems[0], /edit rejected/);
  const third = await art({ workspace: ws, dir, channel, artHashes, notes: {}, painting });
  assert.equal(calls.length, 3, "no third edit is paid for");
  assert.match(third.problems[0], /^art bowl: the edit was rejected 2 times; the director.s note stands and the item is left for a person/);
  assert.ok(third.problems[0].includes("vedee submit p art/bowl <file> --provider <name> --model <name>") && third.problems[0].includes("vedee redo p art"), "it names the ways out");
  assert.equal(artHashes.bowl, undefined, "still not current");
  const kept = JSON.parse(fs.readFileSync(path.join(dir, "work", "image-requests.json"), "utf8")).bowl;
  assert.deepEqual([kept.note, kept.rejected], ["The rim is cut off", 2]);
});
