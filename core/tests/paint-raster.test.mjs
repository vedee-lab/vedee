// paintRaster (providers/paint-raster.mjs): a raster picture painted through the router with provider doubles,
// returned by the director, fixed by an edit; the ledger says model, source sha and usage. No network (I13).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { historyOf, readAsks, submissionProblems } from "../pipeline/providers/ledger.mjs";
import { paintRaster } from "../pipeline/providers/paint-raster.mjs";
import { PROBE_RED_PNG } from "../pipeline/providers/request.mjs";

const KEY = "sk-test-secret-123456";
const b64 = PROBE_RED_PNG.toString("base64");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const way = (verified) => ({ id: "openai:api", provider: "openai", access: "api", interface: "http", usable: true, models: {}, capabilities: { verified, declared: [] } });
const TEXT = ["text", "structured-output", "vision", "web-search", "svg-generation"];
const painter = way([...TEXT, "image-generation", "image-edit", "image-reference"]);
const plain = way([...TEXT, "image-generation"]);

/** A project folder with a work/ and art/, and the ctx a phase would pass. */
const setup = (providers, extra = {}) => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-paint-")), "projects", "2026-12-bat-pho");
  const work = path.join(dir, "work");
  fs.mkdirSync(path.join(dir, "art"), { recursive: true });
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ b64_json: b64 }], usage: { input_tokens: 10, output_tokens: 20 } }) };
  };
  const ctx = {
    work,
    prompt: "A bowl of noodle soup.",
    report: { providers },
    config: { routing: {} },
    env: { OPENAI_API_KEY: KEY },
    fetch,
    now: new Date("2026-11-28T10:00:00Z"),
    load: (image) => ({ bytes: fs.readFileSync(path.join(dir, image.item)), mediaType: "image/png" }),
    target: (format) => `art/bowl.${format}`,
    write: (rel, bytes) => fs.writeFileSync(path.join(dir, rel), bytes),
    ...extra,
  };
  return { dir, work, calls, ctx };
};
const order = (asset, id = "art-1") => ({ id, project: "2026-12-bat-pho", item: "art/bowl", agent: "illustrator", asset: { kind: "subject", medium: "raster", operation: "generate", images: [], preserve: [], composition: null, output: { aspect: "square", minSide: 1024 }, usedIn: [], ...asset } });

test("paint, returned by the director, then fixed by an edit: the ledger keeps model, source sha and usage", async () => {
  const { dir, work, calls, ctx } = setup([painter]);
  const first = await paintRaster(order({}), ctx);
  assert.ok(first.painted);
  assert.equal(first.painted.path, "art/bowl.png");
  assert.ok(calls[0].url.endsWith("/v1/images/generations"));
  assert.equal(sha(fs.readFileSync(path.join(dir, "art/bowl.png"))), first.painted.sha256);

  // The director returns it: the next order edits the current picture.
  const source = { role: "source", item: "art/bowl.png", sha256: first.painted.sha256, instruction: "the bowl painted before" };
  const second = await paintRaster(order({ operation: "edit", images: [source], preserve: ["the rim"] }, "art-2"), ctx);
  assert.ok(second.painted);
  assert.ok(calls[1].url.endsWith("/v1/images/edits"));
  assert.equal(calls[1].init.body.getAll("image[]").length, 1);

  const { asks } = readAsks(work);
  assert.equal(asks.length, 2);
  for (const a of asks) assert.deepEqual(submissionProblems(a), []);
  const [a1, a2] = asks;
  assert.equal(a1.by.model, "gpt-image-1");
  assert.deepEqual(a1.images, { sources: [], references: [] });
  assert.deepEqual(a2.images.sources, [{ item: "art/bowl.png", sha256: first.painted.sha256 }]);
  assert.deepEqual([a2.order, a2.item, a2.role, a2.via, a2.by.provider, a2.by.access], ["art-2", "art/bowl", "maker", "ask", "openai", "api"]);
  assert.deepEqual(a2.usage, { input: 10, output: 20, searches: 0, images: 1 });
  assert.equal(a2.files[0].sha256, second.painted.sha256);
  // The budget sees the pictures.
  assert.deepEqual(historyOf(readAsks(work)), { makers: { "art/bowl": "openai" }, apiTokens: 60, apiImages: 2 });
});

test("an edit that no way can do is painted afresh, says so, and sends no source", async () => {
  const { dir, work, calls, ctx } = setup([plain]);
  fs.writeFileSync(path.join(dir, "art/bowl.png"), PROBE_RED_PNG);
  const source = { role: "source", item: "art/bowl.png", sha256: sha(PROBE_RED_PNG), instruction: "x" };
  const r = await paintRaster(order({ operation: "edit", images: [source] }), ctx);
  assert.equal(r.painted.degradedFrom, "image-edit");
  assert.match(r.painted.route, /image-edit not available.*falling back to image-generation/);
  assert.ok(calls[0].url.endsWith("/v1/images/generations"));
  assert.deepEqual(readAsks(work).asks[0].images, { sources: [], references: [] });
});

test("no painter, an exhausted image budget or a way that cannot paint: the illustrator draws vector instead", async () => {
  const text = way(TEXT);
  assert.equal((await paintRaster(order({}), setup([text]).ctx)).fallback, "svg-generation");
  const s = setup([painter], { config: { routing: { budget: { apiImagesPerProject: 1 } } } });
  assert.ok((await paintRaster(order({}), s.ctx)).painted);
  const over = await paintRaster(order({}, "art-2"), s.ctx);
  assert.equal(over.fallback, "svg-generation");
  assert.match(over.reason, /API budget used up/);
  // A way with no adapter of ours (a command line tool) is passed over, not called.
  const cli = { ...way([...TEXT, "image-generation"]), id: "antigravity:subscription", provider: "antigravity", access: "subscription", interface: "cli" };
  const r = await paintRaster(order({}), setup([cli]).ctx);
  assert.equal(r.fallback, "svg-generation");
  assert.match(r.reason, /no painting adapter/);
});

test("a way that fails (quota) is passed over for the next; a refusal of the request is not", async () => {
  const google = { ...way([...TEXT, "image-generation"]), id: "google:api", provider: "google", models: { "image-generation": "gemini-2.5-flash-image" } };
  const s = setup([painter, google], { env: { OPENAI_API_KEY: KEY, GEMINI_API_KEY: "g-test-secret-123456" } });
  const gemini = { candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: b64 } }] } }] };
  s.ctx.fetch = async (url) => (url.includes("openai") ? { ok: false, status: 429, text: async () => "slow down" } : { ok: true, status: 200, text: async () => JSON.stringify(gemini) });
  const r = await paintRaster(order({}), s.ctx);
  assert.equal(r.painted.provider, "google");
  assert.match(r.painted.route, /fell back past openai:api: .*429/);
  const blocked = setup([google], { env: { GEMINI_API_KEY: "g-test-secret-123456" }, fetch: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ finishReason: "IMAGE_SAFETY" }] }) }) });
  await assert.rejects(paintRaster(order({}), blocked.ctx), /declined/);
});

test("a source that is not the picture the order was built for is refused before anything is sent", async () => {
  const { dir, calls, ctx, work } = setup([painter]);
  fs.writeFileSync(path.join(dir, "art/bowl.png"), PROBE_RED_PNG);
  const stale = { role: "source", item: "art/bowl.png", sha256: "0".repeat(64), instruction: "x" };
  await assert.rejects(paintRaster(order({ operation: "edit", images: [stale] }), ctx), /sha256 differs/);
  await assert.rejects(paintRaster({ ...order({}), asset: { ...order({}).asset, medium: "vector" } }, ctx), /raster asset/);
  assert.equal(calls.length, 0);
  assert.deepEqual(readAsks(work).asks, []);
});

test("a picture that fails ctx.check is not written, and the ledger records it as failed, with its usage", async () => {
  const { dir, work, ctx } = setup([painter]);
  const res = await paintRaster(order({}), { ...ctx, check: () => ["art \"bowl\": the picture is not square"] });
  assert.equal(res.fallback, "svg-generation");
  assert.match(res.reason, /failed the checks and was not kept: art "bowl": the picture is not square/);
  assert.deepEqual(fs.readdirSync(path.join(dir, "art")), [], "nothing was written");
  const { asks } = readAsks(work);
  assert.equal(asks.length, 1);
  assert.deepEqual(submissionProblems(asks[0]), []);
  assert.deepEqual([asks[0].check.ok, asks[0].files, asks[0].usage.input], [false, [], 10]);
});
