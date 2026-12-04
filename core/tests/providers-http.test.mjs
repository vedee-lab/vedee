// The HTTP adapters for OpenAI and Google (docs/plan/providers.md): the request each sends, how each reply is read, and
// the capability-probes run through them. fetch is a double: nothing reaches the network.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { googleBody, googleResponse, askGoogle } from "../pipeline/providers/google.mjs";
import { detectProviders } from "../pipeline/providers/detect.mjs";
import { ProviderError } from "../pipeline/providers/http.mjs";
import { providerReport } from "../pipeline/providers/index.mjs";
import { askOpenai, openaiBody, openaiResponse } from "../pipeline/providers/openai.mjs";
import { probeEntry } from "../pipeline/providers/probe.mjs";
import { PROBE_RED_PNG } from "../pipeline/providers/request.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-http-"));
const png = () => {
  const f = path.join(tmp(), "a.png");
  fs.writeFileSync(f, PROBE_RED_PNG);
  return f;
};
const reply = (status, json, headers = {}) => ({ ok: status < 300, status, text: async () => JSON.stringify(json), headers: { get: (k) => headers[k.toLowerCase()] ?? null } });

test("openai: the request carries instructions, images, a non-strict schema, the search tool and a known effort", () => {
  const b = openaiBody({ system: "S", user: "U", schema: { type: "object" }, search: 5, effort: "xhigh", images: [png()] }, "gpt-5");
  assert.equal(b.model, "gpt-5");
  assert.equal(b.instructions, "S");
  assert.equal(b.reasoning.effort, "high");
  assert.deepEqual(b.text.format, { type: "json_schema", name: "reply", schema: { type: "object" }, strict: false });
  assert.deepEqual(b.tools, [{ type: "web_search" }]);
  const [image, text] = b.input[0].content;
  assert.match(image.image_url, /^data:image\/png;base64,iVBOR/);
  assert.match(text.text, /^U\n\nUse web search.*about 5 searches/s);
  const plain = openaiBody({ system: "S", user: "U" }, "gpt-5");
  assert.equal(plain.text, undefined);
  assert.equal(plain.tools, undefined);
});

test("openai: a reply gives its text, its cited pages and the searches; a refusal or a cut-off reply is an error", () => {
  const r = openaiResponse(
    "research.notes",
    {
      output: [
        { type: "web_search_call" },
        { type: "web_search_call" },
        { type: "message", content: [{ type: "output_text", text: "Notes.", annotations: [{ type: "url_citation", url: "https://a.vn/x" }, { type: "url_citation", url: "https://a.vn/x" }, { type: "url_citation", url: "https://b.vn" }] }] },
      ],
      usage: { input_tokens: 10, output_tokens: 20 },
    },
    null,
  );
  assert.deepEqual(r, { text: "Notes.", data: null, urls: ["https://a.vn/x", "https://b.vn"], usage: { input: 10, output: 20, searches: 2 } });
  assert.deepEqual(openaiResponse("script", { output: [{ type: "message", content: [{ type: "output_text", text: '{"a":1}' }] }] }, {}).data, { a: 1 });
  assert.throws(() => openaiResponse("script", { output: [{ type: "message", content: [{ type: "output_text", text: "not json" }] }] }, {}), /not valid JSON/);
  assert.throws(() => openaiResponse("script", { output: [{ type: "message", content: [{ type: "refusal", refusal: "no" }] }] }, null), /declined/);
  assert.throws(() => openaiResponse("script", { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }, null), ProviderError);
});

test("openai: askOpenai posts to the Responses API with the credential from the environment", async () => {
  const calls = [];
  const doFetch = async (url, init) => (calls.push({ url, init }), reply(200, { output: [{ type: "message", content: [{ type: "output_text", text: "hi" }] }] }));
  const r = await askOpenai({ call: "brief", system: "S", user: "U" }, { env: { OPENAI_API_KEY: "sk-x" }, fetch: doFetch });
  assert.equal(r.text, "hi");
  assert.equal(calls[0].url, "https://api.openai.com/v1/responses");
  assert.equal(calls[0].init.headers.authorization, "Bearer sk-x");
  assert.equal(JSON.parse(calls[0].init.body).model, "gpt-5");
});

test("google: the request carries the system instruction, images, the JSON schema and the search tool", () => {
  const b = googleBody({ system: "S", user: "U", schema: { type: "object" }, search: 3, images: [png()] });
  assert.deepEqual(b.systemInstruction, { parts: [{ text: "S" }] });
  assert.deepEqual(b.generationConfig, { responseMimeType: "application/json", responseJsonSchema: { type: "object" } });
  assert.deepEqual(b.tools, [{ google_search: {} }]);
  assert.equal(b.contents[0].parts[0].inlineData.mimeType, "image/png");
  assert.match(b.contents[0].parts[1].text, /about 3 searches/);
});

test("google: grounding redirects are resolved to the page, thoughts are left out, blocked or cut-off replies are errors", async () => {
  const redirect = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc";
  const doFetch = async (url, init) => (assert.equal(init.redirect, "manual"), reply(302, {}, { location: "https://nguon.vn/bai" }));
  const r = await googleResponse(
    "research.notes",
    {
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "thinking", thought: true }, { text: "Ghi chú." }] }, groundingMetadata: { webSearchQueries: ["a", "b"], groundingChunks: [{ web: { uri: redirect } }, { web: { uri: "https://khac.vn" } }] } }],
      usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 7 },
    },
    null,
    doFetch,
  );
  assert.deepEqual(r, { text: "Ghi chú.", data: null, urls: ["https://nguon.vn/bai", "https://khac.vn"], usage: { input: 5, output: 7, searches: 2 } });
  await assert.rejects(googleResponse("x", { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [] } }] }, null), /cut off/);
  await assert.rejects(googleResponse("x", { candidates: [{ finishReason: "SAFETY" }] }, null), /declined/);
  await assert.rejects(googleResponse("x", { promptFeedback: { blockReason: "OTHER" } }, null), /no reply \(OTHER\)/);
});

test("google: askGoogle calls generateContent of the chosen model with the key in a header", async () => {
  const calls = [];
  const doFetch = async (url, init) => (calls.push({ url, init }), reply(200, { candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"ok":true}' }] } }] }));
  const r = await askGoogle({ call: "script", system: "S", user: "U", schema: { type: "object" } }, { env: { GEMINI_API_KEY: "g" }, fetch: doFetch, models: { "structured-output": "gemini-x" } });
  assert.deepEqual(r.data, { ok: true });
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent");
  assert.equal(calls[0].init.headers["x-goog-api-key"], "g");
});

/** A fake OpenAI that answers each probe correctly, or not when told to. */
const fakeOpenai = ({ cite = true } = {}) => async (url, init) => {
  if (init.method === "GET") return reply(200, { data: [] });
  const body = JSON.parse(init.body);
  const user = body.input[0].content.find((c) => c.type === "input_text").text;
  const word = /(VEDEE-[0-9A-F]+)/.exec(user)?.[1];
  let text = word ?? "";
  const annotations = [];
  if (body.text?.format) text = JSON.stringify({ word });
  else if (body.input[0].content.some((c) => c.type === "input_image")) text = "Red";
  else if (body.tools) {
    text = "https://www.remotion.dev";
    if (cite) annotations.push({ type: "url_citation", url: "https://www.remotion.dev/docs" });
  }
  return reply(200, { output: [{ type: "message", content: [{ type: "output_text", text, annotations }] }] });
};

test("probes: openai verifies text, structured output, vision and web search through its own adapter", async () => {
  const env = { OPENAI_API_KEY: "sk-x" };
  const entry = detectProviders({ workspace: tmp(), env, run: () => false }).find((e) => e.id === "openai:api");
  const r = await probeEntry(entry, { env, fetch: fakeOpenai() });
  assert.equal(r.access, true);
  assert.deepEqual(r.verified.sort(), ["structured-output", "text", "vision", "web-search"]);
});

test("probes: a model that names the site from memory, without a searched page, does not get web-search", async () => {
  const env = { OPENAI_API_KEY: "sk-x" };
  const ws = tmp();
  const report = await providerReport({ workspace: ws, probe: true, only: "openai", ctx: { env, run: () => false, fetch: fakeOpenai({ cite: false }) } });
  const openai = report.providers.find((p) => p.id === "openai:api");
  assert.ok(!openai.capabilities.verified.includes("web-search"));
  assert.match(openai.capabilities.failed["web-search"], /no searched page/);
  assert.ok(openai.capabilities.verified.includes("vision"));
});
