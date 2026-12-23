// ask() through the router (docs/plan/providers.md, ADR 0008): when it is used, which adapter answers, D11 from the
// project's record, the API budget, falling back past a failed provider, and the record in work/asks.json.
// Adapters are doubles: no model is called.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { HostWaiting } from "../pipeline/host/host.mjs";
import { readToolsConfig } from "../pipeline/providers/config.mjs";
import { LlmError } from "../pipeline/providers/errors.mjs";
import { ProviderError } from "../pipeline/providers/http.mjs";
import { appendSubmission, submissionProblems } from "../pipeline/providers/ledger.mjs";
import { askRouted, historyOf, readAsks, roleOf, wantsRouter } from "../pipeline/providers/route-ask.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-route-"));
const ALL = ["text", "structured-output", "vision", "web-search", "svg-generation"];
const way = (provider, access, iface, verified = ALL) => ({ id: `${provider}:${access}`, provider, access, interface: iface, usable: true, models: {}, capabilities: { verified, declared: [] } });
const claude = way("anthropic", "subscription", "cli");
const second = way("antigravity", "api", "http");
const report = (...providers) => ({ providers });
const config = (json = { providers: [{ provider: "anthropic" }, { provider: "antigravity" }] }) => readToolsConfig(tmp(), json);
const answer = (text) => async () => ({ text, data: null, urls: [], usage: { input: 10, output: 5, searches: 0 } });

test("the router is used only when the workspace turns it on and no backend is forced", () => {
  assert.equal(wantsRouter({ env: {}, config: config({}) }), false);
  assert.equal(wantsRouter({ env: {}, config: config() }), true);
  assert.equal(wantsRouter({ env: {}, config: config({ routing: { quality: { text: ["antigravity"] } } }) }), true);
  assert.equal(wantsRouter({ env: { VEDEE_LLM: "cli" }, config: config() }), false);
  assert.equal(wantsRouter({ env: {}, config: config(), forcedBackend: "host" }), false);
  // The older image list alone does not turn the router on for words.
  assert.equal(wantsRouter({ env: {}, config: config({ image: [{ name: "agy", detect: ["agy"], run: ["agy"] }] }) }), false);
});

test("roles come from the call name unless the caller says", () => {
  assert.deepEqual(roleOf({ call: "review-art" }), { role: "reviewer", item: "art" });
  assert.deepEqual(roleOf({ call: "verify.notes" }), { role: "reviewer", item: "research" });
  assert.deepEqual(roleOf({ call: "storyboard" }), { role: "maker", item: "video" });
  assert.deepEqual(roleOf({ call: "angle" }), { role: "maker", item: "angle" });
  assert.deepEqual(roleOf({ call: "review-art", role: "maker", item: "x" }), { role: "maker", item: "x" });
});

test("the chosen adapter answers and the answer is recorded with provider, model and access", async () => {
  const work = tmp();
  const res = await askRouted({ call: "script", system: "S", user: "U", schema: { type: "object" } }, { work, config: config(), report: report(second, claude), adapters: { "anthropic:cli": async (req, o) => (assert.equal(req.role, undefined), assert.equal(o.model, "claude-opus-5-5"), { text: "", data: { ok: 1 }, urls: null, usage: { input: 1, output: 2, searches: 0 } }) }, now: new Date("2026-11-28T12:00:00Z") });
  assert.deepEqual(res.data, { ok: 1 });
  const [a] = readAsks(work).asks;
  assert.deepEqual(
    { call: a.call, role: a.role, item: a.item, provider: a.by.provider, access: a.by.access, interface: a.route.interface, model: a.by.model, d11: a.route.d11, at: a.at, via: a.via, version: a.version },
    { call: "script", role: "maker", item: "script", provider: "anthropic", access: "subscription", interface: "cli", model: "claude-opus-5-5", d11: null, at: "2026-11-28T12:00:00.000Z", via: "ask", version: 1 },
  );
});

test("D11: the reviewer of an item is another provider than the one that made it", async () => {
  const work = tmp();
  const adapters = { "anthropic:cli": answer("by claude"), "antigravity:http": answer("by the other") };
  const o = { work, config: config(), report: report(claude, second), adapters };
  assert.equal((await askRouted({ call: "art", system: "S", user: "U" }, o)).text, "by claude");
  assert.equal((await askRouted({ call: "review-art", system: "S", user: "U", images: [] }, o)).text, "by the other");
  const asks = readAsks(work).asks;
  assert.equal(asks[1].route.d11, "applied");
  assert.deepEqual(historyOf(readAsks(work)).makers, { art: "anthropic" });
});

test("a provider whose key, quota or network fails is passed for the next; a refusal is not", async () => {
  const work = tmp();
  const quota = async () => {
    throw new ProviderError("anthropic: 429", { kind: "quota" });
  };
  const res = await askRouted({ call: "brief", system: "S", user: "U" }, { work, config: config(), report: report(claude, { ...second, models: { text: "m-2" } }), adapters: { "anthropic:cli": quota, "antigravity:http": answer("ok") } });
  assert.equal(res.text, "ok");
  assert.match(readAsks(work).asks[0].route.reason, /fell back past anthropic:subscription: anthropic: 429/);
  // The way that answered records the model it really used, not null.
  assert.equal(readAsks(work).asks[0].by.model, "m-2");
  const long = async () => {
    throw new ProviderError(`anthropic: 500 ${"x".repeat(500)}\nsecond line`, { kind: "network" });
  };
  await askRouted({ call: "brief", system: "S", user: "U" }, { work, config: config(), report: report(claude, second), adapters: { "anthropic:cli": long, "antigravity:http": answer("ok") } });
  const reason = readAsks(work).asks.at(-1).route.reason;
  assert.ok(reason.length < 400 && !reason.includes("second line"), reason);
  const refuse = async () => {
    throw new ProviderError("brief: the model declined this request", { kind: "reply" });
  };
  await assert.rejects(askRouted({ call: "brief", system: "S", user: "U" }, { work, config: config(), report: report(claude, second), adapters: { "anthropic:cli": refuse, "antigravity:http": answer("ok") } }), /declined/);
  await assert.rejects(askRouted({ call: "brief", system: "S", user: "U" }, { work, config: config(), report: report(claude), adapters: { "anthropic:cli": quota } }), /every provider that could answer failed/);
});

test("the host waiting for an answer is not a failure to fall back from", async () => {
  const host = { id: "host", provider: "host", access: null, interface: "host", usable: true, models: {}, capabilities: { verified: [], declared: ["text"] } };
  const waits = async () => {
    throw new HostWaiting({ call: "brief", id: "brief-000000000000" });
  };
  await assert.rejects(askRouted({ call: "brief", system: "S", user: "U" }, { work: tmp(), config: config(), report: report(host, claude), adapters: { "host:host": waits, "anthropic:cli": answer("no") } }), HostWaiting);
});

test("nothing can answer: the ask stops with the reason, it never hangs", async () => {
  const noSearch = way("antigravity", "subscription", "cli", ["text"]);
  await assert.rejects(askRouted({ call: "research.notes", system: "S", user: "U", search: 15 }, { work: tmp(), config: config(), report: report(noSearch), adapters: {} }), (e) => e instanceof LlmError && /web-search/.test(e.message));
});

test("past the API token budget only subscriptions answer", async () => {
  const work = tmp();
  fs.writeFileSync(path.join(work, "asks.json"), JSON.stringify({ version: 1, asks: [{ role: "maker", item: "brief", provider: "antigravity", access: "api", usage: { input: 600, output: 500 } }] }));
  const cfg = config({ providers: [{ provider: "antigravity" }], routing: { quality: { text: ["antigravity", "anthropic"] }, budget: { apiTokensPerProject: 1000 } } });
  const res = await askRouted({ call: "angle", system: "S", user: "U" }, { work, config: cfg, report: report(second, claude), adapters: { "antigravity:http": answer("api"), "anthropic:cli": answer("plan") } });
  assert.equal(res.text, "plan");
  assert.equal(historyOf(readAsks(work)).apiTokens, 1100);
});

test("every routed ask leaves a valid submission v1 in the ledger, and an older entry without a version is still read", async () => {
  const work = tmp();
  const o = { work, config: config(), report: report(claude), adapters: { "anthropic:cli": answer("hi") } };
  await askRouted({ call: "brief", system: "S", user: "U", agent: "strategist" }, o);
  const [a] = readAsks(work).asks;
  assert.deepEqual(submissionProblems(a), []);
  assert.deepEqual([a.version, a.via, a.agent, a.order, a.files, a.check], [1, "ask", "strategist", null, [], undefined]);
  assert.match(a.promptHash, /^[0-9a-f]{64}$/);
  // An entry from before submissions had a shape still counts for the router.
  fs.writeFileSync(path.join(work, "asks.json"), JSON.stringify({ version: 1, asks: [{ role: "maker", item: "brief", provider: "antigravity", access: "api", usage: { input: 5, output: 5 } }, a] }));
  assert.deepEqual(historyOf(readAsks(work)), { makers: { brief: "anthropic" }, apiTokens: 10, apiImages: 0 });
});

test("agent and phase reach the host adapter, and are kept from the other adapters", async () => {
  const host = way("host", "host", "host");
  let seen;
  const spy = async (req) => ((seen = req), { text: "x", data: null, urls: [], usage: { input: 0, output: 0, searches: 0 } });
  const work = tmp();
  const request = { call: "art", system: "S", user: "U", agent: "illustrator", role: "maker", phase: "art", item: "art" };
  await askRouted(request, { work, config: config({ providers: [{ provider: "host" }] }), report: report(host), adapters: { "host:host": spy } });
  assert.deepEqual([seen.agent, seen.role, seen.phase, seen.item], ["illustrator", "maker", "art", "art"]);
  await askRouted(request, { work, config: config(), report: report(claude), adapters: { "anthropic:cli": spy } });
  assert.deepEqual([seen.agent, seen.role, seen.phase, seen.item], [undefined, undefined, undefined, undefined]);
  const last = readAsks(work).asks.at(-1);
  assert.equal(last.agent, "illustrator");
  assert.equal(last.phase, "art");
});

test("the work order reaches the host adapter, whose ticket carries it, and no other adapter", async () => {
  const host = way("host", "host", "host");
  let seen;
  const spy = async (req) => ((seen = req), { text: "x", data: null, urls: [], usage: { input: 0, output: 0, searches: 0 } });
  const order = { version: 1, id: "art-0123456789ab" };
  const request = { call: "art", system: "S", user: "U", agent: "illustrator", role: "maker", phase: "art", item: "art", order };
  await askRouted(request, { work: tmp(), config: config({ providers: [{ provider: "host" }] }), report: report(host), adapters: { "host:host": spy } });
  assert.deepEqual(seen.order, order);
  await askRouted(request, { work: tmp(), config: config(), report: report(claude), adapters: { "anthropic:cli": spy } });
  assert.equal("order" in seen, false, "a provider that is not the host is not handed the order");
  await askRouted(request, { work: tmp(), config: config(), report: report(second), adapters: { "antigravity:http": spy } });
  assert.equal("order" in seen, false);
});

test("a submission that breaks its schema is not recorded", () => {
  const work = tmp();
  const good = { version: 1, order: null, project: "p", item: "art/cup", agent: null, role: "maker", by: { provider: "muse", access: null, model: "m", declared: true }, via: "submit", files: [], promptHash: null, usage: { input: 0, output: 0, searches: 0 }, check: { ok: true, problems: [] }, at: "2026-11-28T00:00:00.000Z" };
  assert.deepEqual(submissionProblems(good), []);
  // A submission that was not checked yet leaves `check` out (N3); an older one that carries it is still read.
  assert.deepEqual(submissionProblems(Object.fromEntries(Object.entries(good).filter(([k]) => k !== "check"))), []);
  for (const bad of [{ ...good, version: 2 }, { ...good, via: "email" }, { ...good, by: { ...good.by, provider: "" } }, { ...good, files: [{ path: "a" }] }, { ...good, extra: 1 }, { ...good, check: { ok: true } }, Object.fromEntries(Object.entries(good).filter(([k]) => k !== "at"))]) {
    assert.notDeepEqual(submissionProblems(bad), [], JSON.stringify(bad).slice(0, 60));
    assert.throws(() => appendSubmission(work, bad), /breaks its schema/);
  }
  assert.equal(fs.existsSync(path.join(work, "asks.json")), false, "nothing was written");
  appendSubmission(work, good);
  assert.equal(readAsks(work).asks.length, 1);
});
