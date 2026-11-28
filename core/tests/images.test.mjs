/* global FormData, URL */
// The image adapters (providers/images.mjs): request bodies, replies and error classes, with a fake fetch.
// No network, no real credential (I13).
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import Ajv2019 from "ajv/dist/2019.js";
import { ProviderError, requestMultipart } from "../pipeline/providers/http.mjs";
import { paint } from "../pipeline/providers/images.mjs";
import { registerProbe } from "../pipeline/providers/probe.mjs";
import { PROBE_RED_PNG } from "../pipeline/providers/request.mjs";

const KEY = "sk-test-secret-123456";
const env = { OPENAI_API_KEY: KEY, GEMINI_API_KEY: "g-test-secret-123456" };
const b64 = PROBE_RED_PNG.toString("base64");
const load = (image) => ({ bytes: PROBE_RED_PNG, mediaType: "image/png", item: image.item });
const src = { role: "source", item: "art/bowl", sha256: "x", instruction: "the bowl as it is" };
const ref = (n) => ({ role: "reference", item: `art/ref-${n}`, sha256: "y", instruction: `style ${n}` });
const asset = (o) => ({ kind: "subject", usedIn: [], medium: "raster", operation: "generate", images: [], preserve: [], composition: null, output: { aspect: "square", minSide: 1024 }, ...o });
const entry = (provider, models = {}) => ({ provider, models });

/** A fetch that answers every call with [status, json] and records what it was sent. */
const fakeFetch = (status, json) => {
  const fn = async (url, init) => {
    fn.calls.push({ url, init });
    return { ok: status < 300, status, text: async () => JSON.stringify(json) };
  };
  fn.calls = [];
  return fn;
};
const ok = { data: [{ b64_json: b64 }], usage: { input_tokens: 12, output_tokens: 34 } };
const gemini = { candidates: [{ content: { parts: [{ text: "here" }, { inlineData: { mimeType: "image/png", data: b64 } }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 7 } };

test("openai generate: images/generations with a JSON body; the picture and usage come back", async () => {
  const f = fakeFetch(200, ok);
  const r = await paint(entry("openai"), asset({ composition: "centred" }), { prompt: "A bowl of rice.", load, env, fetch: f });
  const [{ url, init }] = f.calls;
  assert.equal(url, "https://api.openai.com/v1/images/generations");
  const body = JSON.parse(init.body);
  assert.equal(body.model, "gpt-image-1");
  assert.equal(body.size, "1024x1024");
  assert.match(body.prompt, /A bowl of rice\.\nComposition: centred/);
  assert.equal(init.headers.authorization, `Bearer ${KEY}`);
  assert.deepEqual(r.bytes, PROBE_RED_PNG);
  assert.deepEqual([r.format, r.model, r.usage], ["png", "gpt-image-1", { input: 12, output: 34, images: 1 }]);
});

test("openai edit and reference: images/edits as multipart; the source comes first, references follow", async () => {
  const f = fakeFetch(200, ok);
  await paint(entry("openai"), asset({ operation: "edit", images: [ref(1), src], preserve: ["the rim"], output: { aspect: "tall", minSide: 1024 } }), { prompt: "Make it blue.", load, env, fetch: f });
  const [{ url, init }] = f.calls;
  assert.equal(url, "https://api.openai.com/v1/images/edits");
  assert.ok(init.body instanceof FormData);
  assert.equal(init.headers["content-type"], undefined, "fetch adds the boundary");
  assert.equal(init.body.get("size"), "1024x1536");
  assert.match(init.body.get("prompt"), /Source picture: the bowl as it is\nReference picture: style 1\nKeep unchanged: the rim\./);
  assert.equal(init.body.getAll("image[]").length, 2);
  // Painting from references alone also goes to edits, with no source.
  const g = fakeFetch(200, ok);
  await paint(entry("openai"), asset({ images: [ref(1), ref(2)] }), { prompt: "p", load, env, fetch: g });
  assert.ok(g.calls[0].url.endsWith("/v1/images/edits"));
  assert.equal(g.calls[0].init.body.getAll("image[]").length, 2);
});

test("google: generateContent with inline image parts for edit and reference; Imagen only for a plain new picture", async () => {
  const f = fakeFetch(200, gemini);
  const r = await paint(entry("google"), asset({ operation: "edit", images: [src] }), { prompt: "Make it blue.", load, env, fetch: f });
  const [{ url, init }] = f.calls;
  assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent");
  assert.equal(init.headers["x-goog-api-key"], env.GEMINI_API_KEY);
  const body = JSON.parse(init.body);
  assert.equal(body.contents[0].parts[0].inlineData.data, b64);
  assert.match(body.contents[0].parts.at(-1).text, /Make it blue\./);
  assert.deepEqual(body.generationConfig.responseModalities, ["IMAGE"]);
  assert.deepEqual([r.format, r.usage], ["png", { input: 5, output: 7, images: 1 }]);

  const g = fakeFetch(200, { predictions: [{ bytesBase64Encoded: b64, mimeType: "image/png" }] });
  const plain = await paint(entry("google"), asset(), { prompt: "p", load, env, fetch: g });
  assert.ok(g.calls[0].url.endsWith("/models/imagen-4.0-generate-001:predict"));
  assert.deepEqual(plain.bytes, PROBE_RED_PNG);
  // Imagen is never asked to edit, even when a workspace names it.
  await assert.rejects(paint(entry("google", { "image-edit": "imagen-4.0-generate-001" }), asset({ operation: "edit", images: [src] }), { prompt: "p", load, env, fetch: g }), (e) => e.kind === "model" && /cannot image-edit/.test(e.message));
});

test("error classes: 401 credential, 429 quota, 404 model, no picture and a refusal are replies", async () => {
  const run = (provider, status, json) => paint(entry(provider), asset(), { prompt: "p", load, env, fetch: fakeFetch(status, json) });
  for (const provider of ["openai", "google"]) {
    await assert.rejects(run(provider, 401, { error: "bad key" }), (e) => e instanceof ProviderError && e.kind === "credential" && e.status === 401);
    await assert.rejects(run(provider, 429, { error: "slow down" }), (e) => e.kind === "quota");
    await assert.rejects(run(provider, 404, { error: "no model" }), (e) => e.kind === "model");
  }
  await assert.rejects(run("openai", 200, { data: [] }), (e) => e.kind === "reply" && /no picture/.test(e.message));
  const blocked = (reason) => paint(entry("google", { "image-generation": "gemini-2.5-flash-image" }), asset(), { prompt: "p", load, env, fetch: fakeFetch(200, { candidates: [{ finishReason: reason }] }) });
  await assert.rejects(blocked("IMAGE_SAFETY"), (e) => e.kind === "reply" && /declined/.test(e.message));
});

test("no credential appears in an error, even when the provider echoes it; a missing one says what to set", async () => {
  const echo = fakeFetch(401, { error: `Incorrect API key provided: ${KEY}` });
  await assert.rejects(paint(entry("openai"), asset(), { prompt: "p", load, env, fetch: echo }), (e) => !e.message.includes(KEY) && /\[redacted\]/.test(e.message));
  const net = async () => {
    throw new Error(`socket hung up (${KEY})`);
  };
  await assert.rejects(requestMultipart("openai", "/v1/images/edits", { files: [], env, doFetch: net }), (e) => e.kind === "network" && !e.message.includes(KEY));
  await assert.rejects(paint(entry("openai"), asset(), { prompt: "p", load, env: {}, fetch: fakeFetch(200, ok) }), (e) => e.kind === "credential" && /OPENAI_API_KEY/.test(e.message));
});

test("a bad asset is refused before anything is sent", async () => {
  const f = fakeFetch(200, ok);
  const run = (a, o = {}) => paint(entry("openai"), a, { prompt: "p", load, env, fetch: f, ...o });
  await assert.rejects(run(asset({ operation: "edit" })), /exactly one source image, got 0/);
  await assert.rejects(run(asset({ operation: "edit", images: [src, { ...src, item: "art/other" }] })), /exactly one source image, got 2/);
  await assert.rejects(run(asset({ images: [src] })), /belongs to an edit/);
  await assert.rejects(run(asset({ operation: "paint" })), /operation must be generate or edit/);
  await assert.rejects(run(asset({ output: { aspect: "wide", minSide: 1 } })), /aspect must be square or tall/);
  await assert.rejects(run(asset(), { prompt: "" }), /prompt is empty/);
  await assert.rejects(paint(entry("anthropic"), asset(), { prompt: "p", load, env, fetch: f }), /no image adapter/);
  assert.equal(f.calls.length, 0);
});

test("the painting probes are registered and verify a real picture, only through paint()", async () => {
  const { probeEntry } = await import("../pipeline/providers/probe.mjs");
  await import("../pipeline/providers/index.mjs");
  void registerProbe;
  const f = async (url, init) => {
    const reply = url.endsWith("/v1/models") ? { data: [] } : url.includes("/v1/responses") ? { output: [{ type: "message", content: [{ type: "output_text", text: /(VEDEE-[0-9A-F]+)/.exec(init.body)?.[1] ?? "" }] }] } : ok;
    return { ok: true, status: 200, text: async () => JSON.stringify(reply) };
  };
  const openai = { id: "openai:api", provider: "openai", access: "api", interface: "http", found: true, models: {}, claims: ["image-generation", "image-edit", "image-reference"], credential: "OPENAI_API_KEY" };
  const r = await probeEntry(openai, { env, fetch: f, capabilities: ["image-generation", "image-edit", "image-reference"] });
  assert.deepEqual(r.verified.filter((c) => c.startsWith("image")), ["image-generation", "image-edit", "image-reference"]);
});

test("the assets these tests paint follow $defs/asset of work-order.schema.json, so paint() reads the real block", () => {
  const schema = JSON.parse(fs.readFileSync(new URL("../schemas/work-order.schema.json", import.meta.url), "utf8"));
  const validate = new Ajv2019({ allErrors: true, strict: false }).compile({ ...schema.$defs.asset, $defs: schema.$defs });
  for (const a of [asset(), asset({ operation: "edit", images: [src], preserve: ["the rim"] }), asset({ images: [ref(1), ref(2)], output: { aspect: "tall", minSide: 1024 } })])
    assert.ok(validate(a), JSON.stringify(validate.errors));
  // The same checks hold for what paint() refuses: two sources is not an asset at all.
  assert.ok(!validate(asset({ operation: "edit", images: [src, { ...src, item: "art/other" }] })));
});
