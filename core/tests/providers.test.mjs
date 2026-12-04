// The provider registry (docs/plan/providers.md, ADR 0008): reading vedee.tools.json in its new and older forms, finding
// providers without calling a model, capability-probes, and the report `vedee doctor` prints. No test reaches the
// network or a real command line tool: fetch and the tools are doubles.
/* global process */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readToolsConfig } from "../pipeline/providers/config.mjs";
import { detectProviders } from "../pipeline/providers/detect.mjs";
import { providerReport } from "../pipeline/providers/index.mjs";
import { probeCacheFile, probeEntry, readProbeCache } from "../pipeline/providers/probe.mjs";
import { CAPABILITIES, KNOWN_PROVIDERS, credentialOf, modelFor } from "../pipeline/providers/registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-providers-"));
const nothing = () => false;
const NO_KEYS = {};

/** A fetch double: `routes` maps "METHOD url-suffix" to (body) => [status, json]. Records each call. */
const fakeFetch = (routes) => {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => {
      const [m, suffix] = k.split(" ");
      return init.method === m && url.endsWith(suffix);
    });
    const [status, json] = key ? routes[key](init.body ? JSON.parse(init.body) : null) : [404, { error: "no route" }];
    return { ok: status < 300, status, text: async () => JSON.stringify(json) };
  };
  fn.calls = calls;
  return fn;
};
const echo = (body) => /exactly this word and nothing else: (VEDEE-[0-9A-F]+)/.exec(JSON.stringify(body))[1];

test("the registry knows four providers, each claiming only known capabilities", () => {
  assert.deepEqual(Object.keys(KNOWN_PROVIDERS), ["anthropic", "openai", "google", "antigravity"]);
  for (const p of Object.values(KNOWN_PROVIDERS)) for (const c of p.claims) assert.ok(CAPABILITIES.includes(c), c);
  // Antigravity has no API; Anthropic draws no raster images.
  assert.equal(KNOWN_PROVIDERS.antigravity.api, undefined);
  assert.ok(!KNOWN_PROVIDERS.anthropic.claims.includes("image-generation"));
  // OpenAI and Google claim all three picture capabilities until a probe says otherwise; the others only generate or none.
  for (const p of ["openai", "google"]) for (const c of ["image-generation", "image-edit", "image-reference"]) assert.ok(KNOWN_PROVIDERS[p].claims.includes(c), `${p} ${c}`);
  for (const p of ["anthropic", "antigravity"]) assert.ok(!KNOWN_PROVIDERS[p].claims.includes("image-edit") && !KNOWN_PROVIDERS[p].claims.includes("image-reference"), p);
});

test("vedee.tools.json: the new picture keys are valid in models and quality; a file with only `image` still is; a bad key is refused", () => {
  const ok = readToolsConfig(tmp(), { providers: [{ provider: "openai", models: { "image-edit": "gpt-image-1" } }], routing: { quality: { "image-reference": ["google", "openai"] } } });
  assert.deepEqual(ok.problems ?? [], []);
  const onlyImage = readToolsConfig(tmp(), { image: [{ name: "m", satellite: true }] });
  assert.deepEqual(onlyImage.problems ?? [], []);
  assert.ok(onlyImage.custom[0].capabilities.every((c) => c === "image-generation"));
  const bad = readToolsConfig(tmp(), { routing: { quality: { "image-paint": ["openai"] } } });
  assert.ok((bad.problems ?? []).length > 0);
});

test("a workspace's model choice wins over the table, and credentials come only from the environment", () => {
  assert.equal(modelFor("openai", "image-generation"), "gpt-image-1");
  assert.equal(modelFor("openai", "image-generation", { "image-generation": "gpt-image-2" }), "gpt-image-2");
  assert.equal(modelFor("antigravity", "text"), null);
  assert.equal(credentialOf("google", { GOOGLE_API_KEY: "k" }), "GOOGLE_API_KEY");
  assert.equal(credentialOf("google", { GEMINI_API_KEY: "a", GOOGLE_API_KEY: "b" }), "GEMINI_API_KEY");
  assert.equal(credentialOf("antigravity", { ANTIGRAVITY_API_KEY: "x" }), null);
});

test("no vedee.tools.json: every known provider may be used, nothing is wrong", () => {
  const c = readToolsConfig(tmp());
  assert.deepEqual(c.providers, []);
  assert.deepEqual(c.custom, []);
  assert.deepEqual(c.problems, []);
  assert.equal(c.routing.asyncSubmission.art, null);
});

test("the new form is read: providers, models, routing", () => {
  const c = readToolsConfig(tmp(), {
    providers: [{ provider: "openai", access: "api", models: { "image-generation": "gpt-image-1" } }, { provider: "google", enabled: false }],
    routing: { quality: { "image-generation": ["google", "openai"] }, budget: { apiTokensPerProject: 2000000 }, asyncSubmission: { art: { timeout: 45 } } },
  });
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.providers[0], { provider: "openai", access: "api", enabled: true, models: { "image-generation": "gpt-image-1" }, timeout: null });
  assert.equal(c.providers[1].enabled, false);
  assert.deepEqual(c.routing.quality["image-generation"], ["google", "openai"]);
  assert.deepEqual(c.routing.asyncSubmission.art, { enabled: true, timeout: 45 });
});

test("the older image list is still read: satellite becomes async-submission, waitMinutes the timeout", () => {
  // vedee-studio's file as it was on 28/11/2026.
  const c = readToolsConfig(tmp(), {
    image: [
      { name: "muse", satellite: true, waitMinutes: 120 },
      { name: "antigravity", detect: ["agy", "--version"], run: ["agy", "-p", "{prompt}"], timeoutMinutes: 10, hint: "sign in" },
    ],
  });
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.custom[0], { name: "muse", interface: "async-submission", capabilities: ["image-generation"], timeout: 120 });
  assert.equal(c.custom[1].interface, "cli");
  assert.equal(c.custom[1].timeout, 10);
  assert.equal(c.custom[1].hint, "sign in");
  assert.match(c.notes[0], /async-submission/);
  assert.equal(readToolsConfig(tmp(), { image: [{ name: "m", satellite: true }] }).custom[0].timeout, 30);
});

test("a broken file is reported, never fatal", () => {
  const ws = tmp();
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), "{ not json");
  assert.match(readToolsConfig(ws).problems[0], /not valid JSON/);
  const bad = readToolsConfig(tmp(), { providers: [{ provider: "grok" }], image: [{ name: "half", detect: ["x"] }], extra: 1 });
  assert.ok(bad.problems.some((p) => /providers\/0\/provider/.test(p)));
  assert.ok(bad.problems.some((p) => /"half": a command line tool needs/.test(p)));
  assert.ok(bad.problems.some((p) => /additional properties/.test(p)));
  assert.deepEqual(bad.providers, []);
});

test("detection: a CLI that answers --version is a subscription, a set variable an API, nothing is called", () => {
  const ws = tmp();
  const ran = [];
  const run = (argv) => (ran.push(argv.join(" ")), argv[0] === "claude");
  const found = detectProviders({ workspace: ws, env: { OPENAI_API_KEY: "sk-test" }, run });
  const by = Object.fromEntries(found.map((e) => [e.id, e]));
  assert.deepEqual(Object.keys(by), ["anthropic:subscription", "anthropic:api", "openai:subscription", "openai:api", "google:subscription", "google:api", "antigravity:subscription"]);
  assert.equal(by["anthropic:subscription"].found, true);
  assert.equal(by["anthropic:subscription"].interface, "cli");
  assert.equal(by["anthropic:api"].found, false);
  assert.equal(by["openai:api"].found, true);
  assert.equal(by["openai:api"].credential, "OPENAI_API_KEY");
  assert.equal(by["openai:api"].interface, "http");
  assert.deepEqual(ran, ["claude --version", "codex --version", "gemini --version", "agy --version"]);
  // The credential's value is never part of what detection returns.
  assert.ok(!JSON.stringify(found).includes("sk-test"));
});

test("detection follows the workspace: listed providers only, enabled false, the host-provider, own tools", () => {
  const ws = tmp();
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ providers: [{ provider: "google", access: "api" }], image: [{ name: "muse", satellite: true }] }));
  const ids = detectProviders({ workspace: ws, env: { VEDEE_LLM: "host" }, run: nothing }).map((e) => e.id);
  assert.deepEqual(ids, ["google:api", "custom:muse", "host"]);
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ providers: [{ provider: "openai", enabled: false }] }));
  assert.ok(!detectProviders({ workspace: ws, env: NO_KEYS, run: nothing }).some((e) => e.provider === "openai"));
});

test("probe, API: the free model list proves the credential, then the text probe must echo a fresh word", async () => {
  const doFetch = fakeFetch({ "GET /v1/models": () => [200, { data: [] }], "POST /v1/responses": (b) => [200, { output: [{ type: "message", content: [{ type: "output_text", text: echo(b) }] }] }] });
  const entry = detectProviders({ workspace: tmp(), env: { OPENAI_API_KEY: "sk-test" }, run: nothing }).find((e) => e.id === "openai:api");
  const r = await probeEntry(entry, { env: { OPENAI_API_KEY: "sk-test" }, fetch: doFetch });
  assert.equal(r.access, true);
  assert.deepEqual(r.verified, ["text"]);
  assert.equal(doFetch.calls[0].init.headers.authorization, "Bearer sk-test");
  assert.equal(JSON.parse(doFetch.calls[1].init.body).model, "gpt-5-mini");
});

test("probe, API: a rejected credential or a model that does not echo is reported, not counted", async () => {
  const env = { GEMINI_API_KEY: "bad" };
  const entry = detectProviders({ workspace: tmp(), env, run: nothing }).find((e) => e.id === "google:api");
  const denied = await probeEntry(entry, { env, fetch: fakeFetch({ "GET /v1beta/models": () => [403, { error: "API key not valid" }] }) });
  assert.match(denied.access, /GEMINI_API_KEY bị từ chối/);
  assert.deepEqual(denied.verified, []);
  const mute = await probeEntry(entry, { env, fetch: fakeFetch({ "GET /v1beta/models": () => [200, {}], "POST :generateContent": () => [200, { candidates: [{ content: { parts: [{ text: "hello" }] } }] }] }) });
  assert.equal(mute.access, true);
  assert.deepEqual(mute.verified, []);
  assert.match(mute.failed.text, /did not echo/);
});

test("probe, subscription: the CLI answering the word proves it is installed and logged in", async () => {
  const entry = detectProviders({ workspace: tmp(), env: NO_KEYS, run: (a) => a[0] === "claude" }).find((e) => e.id === "anthropic:subscription");
  const answers = async (cmd, args) => ({ code: 0, stdout: `${/(VEDEE-[0-9A-F]+)/.exec(args.join(" "))[1]}\n`, stderr: "" });
  // Only the text probe here: the other probes of the Claude CLI would start the real `claude`.
  const ok = await probeEntry(entry, { env: NO_KEYS, runCli: answers, capabilities: ["text"] });
  assert.equal(ok.access, true);
  assert.deepEqual(ok.verified, ["text"]);
  const loggedOut = await probeEntry(entry, { env: NO_KEYS, capabilities: ["text"], runCli: async () => ({ code: 1, stdout: "", stderr: "Invalid API key · Please run /login" }) });
  assert.match(loggedOut.access, /logged in\? run `claude` once/);
  assert.deepEqual(loggedOut.verified, []);
});

test("report: unprobed ways are unknown, probed ones carry what was verified, the cache keeps no secret", async () => {
  const ws = tmp();
  const env = { ANTHROPIC_API_KEY: "sk-ant-secret" };
  const ctx = { env, run: nothing, fetch: fakeFetch({ "GET /v1/models": () => [200, { data: [] }], "POST /v1/messages": (b) => [200, { content: [{ type: "text", text: echo(b) }] }] }), now: new Date("2026-11-28T10:00:00Z"), capabilities: ["text"] };
  const before = await providerReport({ workspace: ws, ctx });
  const api = (r) => r.providers.find((p) => p.id === "anthropic:api");
  assert.equal(api(before).usable, null);
  assert.deepEqual(api(before).capabilities.verified, []);
  assert.equal(before.providers.find((p) => p.id === "openai:subscription").usable, false);

  const after = await providerReport({ workspace: ws, probe: true, only: "anthropic", ctx });
  assert.equal(api(after).usable, true);
  assert.deepEqual(api(after).capabilities.verified, ["text"]);
  assert.equal(api(after).capabilities.at, "2026-11-28T10:00:00.000Z");
  assert.ok(!fs.readFileSync(probeCacheFile(ws), "utf8").includes("sk-ant-secret"));
  assert.ok(!JSON.stringify(after).includes("sk-ant-secret"));
  // Only the provider asked about was probed.
  assert.deepEqual(Object.keys(readProbeCache(ws).results).sort(), ["anthropic:api", "anthropic:subscription"]);

  const later = await providerReport({ workspace: ws, ctx: { ...ctx, now: new Date("2027-01-15T10:00:00Z") } });
  assert.equal(api(later).capabilities.stale, true);
});

// `vedee doctor` itself, on a machine where no provider is found: nothing is called, and --probe only records that.
const doctor = (ws, ...args) => {
  const env = { ...process.env, VEDEE_WORKSPACE: ws, PATH: "", Path: "", VEDEE_LLM: "", ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "", GOOGLE_API_KEY: "", VEDEE_PYTHON: "" };
  return spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "doctor", ...args], { cwd: ROOT, env, encoding: "utf8" });
};

test("doctor --json lists every provider way with access, interface and what is verified", () => {
  const ws = tmp();
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ image: [{ name: "muse", satellite: true, waitMinutes: 120 }] }));
  const r = doctor(ws, "--json");
  const report = JSON.parse(r.stdout);
  const ids = report.providers.map((p) => p.id);
  assert.deepEqual(ids, ["anthropic:subscription", "anthropic:api", "openai:subscription", "openai:api", "google:subscription", "google:api", "antigravity:subscription", "custom:muse"]);
  const openai = report.providers.find((p) => p.id === "openai:api");
  assert.equal(openai.access, "api");
  assert.equal(openai.interface, "http");
  assert.equal(openai.usable, false);
  assert.deepEqual(openai.capabilities.verified, []);
  // The older satellite entry is shown as what it is now, with its new name in a note.
  assert.equal(report.providers.find((p) => p.id === "custom:muse").interface, "async-submission");
  assert.match(report.toolsNotes[0], /async-submission/);
  assert.ok(!fs.existsSync(probeCacheFile(ws)), "doctor without --probe calls nothing and writes nothing");
});

test("doctor --probe keeps its findings, refuses an unknown provider, and prints a readable table", () => {
  const ws = tmp();
  const r = doctor(ws, "--probe", "openai");
  assert.match(r.stdout, /provider \(access, interface\)/);
  assert.match(r.stdout, /✗ openai:api\s+api, http\s+chưa đặt OPENAI_API_KEY/);
  assert.deepEqual(Object.keys(readProbeCache(ws).results).sort(), ["openai:api", "openai:subscription"]);
  const bad = doctor(ws, "--probe", "grok");
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /--probe takes a provider name/);
});
