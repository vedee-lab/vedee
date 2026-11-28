/* global process */
// `ask()` through the router (docs/providers.md, ADR 0008): which provider answers this request, who made the item
// a reviewer looks at, how much of the API budget the project used, and a record of every answer in
// work/asks.json. Used only when the workspace turns routing on (`wantsRouter`); otherwise ask() keeps its old way.
import fs from "node:fs";
import path from "node:path";
import { askHost, HostWaiting } from "../host/host.mjs";
import { askAnthropicApi, askAnthropicCli } from "./anthropic.mjs";
import { cliText } from "./cli-text.mjs";
import { readToolsConfig } from "./config.mjs";
import { LlmError } from "./errors.mjs";
import { askGoogle } from "./google.mjs";
import { ProviderError } from "./http.mjs";
import { providerReport } from "./index.mjs";
import { askOpenai } from "./openai.mjs";
import { modelFor } from "./registry.mjs";
import { mainCapability, needsOf, route } from "./router.mjs";

/** Which adapter answers for a provider over an interface. */
export const ADAPTERS = {
  "anthropic:cli": askAnthropicCli,
  "anthropic:http": askAnthropicApi,
  "openai:http": askOpenai,
  "google:http": askGoogle,
  "openai:cli": cliText("codex"),
  "google:cli": cliText("gemini"),
  "antigravity:cli": cliText("agy"),
  "host:host": askHost,
};

/**
 * Who does what, by call name, when the caller does not say (`role`, `item` in the request). A reviewer's item is
 * the thing it accepts; a maker's item is the thing it makes. D11 compares the two.
 */
export const CALL_ROLES = {
  research: { role: "maker", item: "research" },
  "research.notes": { role: "maker", item: "research" },
  "verify.notes": { role: "reviewer", item: "research" },
  verification: { role: "reviewer", item: "research" },
  script: { role: "maker", item: "script" },
  "review-script": { role: "reviewer", item: "script" },
  storyboard: { role: "maker", item: "video" },
  art: { role: "maker", item: "art" },
  "review-art": { role: "reviewer", item: "art" },
  "review-video": { role: "reviewer", item: "video" },
};
export const roleOf = (request) => {
  const known = CALL_ROLES[request.call] ?? { role: "maker", item: request.call };
  return { role: request.role ?? known.role, item: request.item ?? known.item };
};

/** The workspace turned the router on: no backend is forced, and it lists providers or a routing-policy. */
export function wantsRouter({ env = process.env, config, forcedBackend = null }) {
  if (env.VEDEE_LLM || forcedBackend) return false;
  const r = config.routing;
  return config.providers.length > 0 || Object.keys(r.quality).length > 0 || Object.keys(r.budget).length > 0 || r.asyncSubmission.art !== null;
}

const asksFile = (work) => path.join(work, "asks.json");
/** The project's record of routed asks: { version, asks: [...] }. */
export const readAsks = (work) => {
  if (!work) return { version: 1, asks: [] };
  try {
    const a = JSON.parse(fs.readFileSync(asksFile(work), "utf8"));
    return Array.isArray(a.asks) ? a : { version: 1, asks: [] };
  } catch {
    return { version: 1, asks: [] };
  }
};
const recordAsk = (work, entry) => {
  if (!work) return;
  const all = readAsks(work);
  all.asks.push(entry);
  fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(asksFile(work), JSON.stringify(all, null, 2) + "\n");
};

/** What the router needs from the record: the provider that last made each item, and the API tokens used. */
export function historyOf(record) {
  const makers = {};
  let apiTokens = 0;
  for (const a of record.asks) {
    if (a.role === "maker" && a.provider) makers[a.item] = a.provider;
    if (a.access === "api") apiTokens += (a.usage?.input ?? 0) + (a.usage?.output ?? 0);
  }
  return { makers, apiTokens };
}

/** A failure as it is recorded: its first line, cut short, so a long HTTP body never fills the record. */
const shortError = (e) => String(e.message ?? e).split("\n")[0].slice(0, 160);

// Worth trying the next provider: the way itself failed (key, quota, network, model), not the request.
const retriable = (e) => (e instanceof ProviderError ? ["credential", "quota", "network", "model"].includes(e.kind) : e instanceof LlmError && !/declined/.test(e.message));

/**
 * Answers `request` (ask()'s arguments, plus optional `agent`, `role`, `phase` and `item`) through the router.
 * `o`: { workspace, work (the project's work folder, for asks.json), config, report, adapters, now }.
 */
export async function askRouted(request, o) {
  const config = o.config ?? readToolsConfig(o.workspace);
  const report = o.report ?? (await providerReport({ workspace: o.workspace }));
  const adapters = o.adapters ?? ADAPTERS;
  const { role, item } = roleOf(request);
  const needs = needsOf({ call: request.call, schema: Boolean(request.schema), search: request.search ?? 0, images: request.images?.length ?? 0 });
  const history = historyOf(readAsks(o.work));
  const r = route({ call: request.call, role, item, needs }, report.providers, config.routing, history);
  if (r.waiting) throw new LlmError(r.waiting);
  if (r.fallback) throw new LlmError(`${request.call}: ${r.reason}`);

  const failures = [];
  for (const id of r.ranked) {
    const way = report.providers.find((p) => p.id === id);
    const adapter = adapters[`${way.provider}:${way.interface}`];
    if (!adapter) {
      failures.push(`${id}: no adapter`);
      continue;
    }
    // The model each way really uses: the router's choice for the first, that provider's default for the others.
    const model = id === r.choice.id ? r.choice.model : modelFor(way.provider, mainCapability(needs), way.models ?? {});
    // Adapters get the request without who is asking, except the host, whose ticket carries it.
    const { agent: _a, role: _r, phase: _p, item: _i, ...plain } = request;
    void _a;
    void _r;
    void _p;
    void _i;
    const forAdapter = way.interface === "host" ? { ...plain, ...(request.agent !== undefined ? { agent: request.agent } : {}), role, ...(request.phase !== undefined ? { phase: request.phase } : {}), item } : plain;
    try {
      const res = await adapter(forAdapter, { ...(model ? { model } : {}), models: way.models ?? {} });
      recordAsk(o.work, {
        at: (o.now ?? new Date()).toISOString(),
        call: request.call,
        ...(request.agent !== undefined ? { agent: request.agent } : {}),
        ...(request.phase !== undefined ? { phase: request.phase } : {}),
        role,
        item,
        provider: way.provider,
        access: way.access ?? null,
        interface: way.interface,
        model: model ?? null,
        declared: way.interface === "host" || Boolean(way.custom),
        d11: r.d11,
        reason: failures.length ? `${r.reason}; fell back past ${failures.join("; ")}` : r.reason,
        usage: res.usage,
      });
      return res;
    } catch (e) {
      if (e instanceof HostWaiting || !retriable(e)) throw e;
      failures.push(`${id}: ${shortError(e)}`);
    }
  }
  throw new LlmError(`${request.call}: every provider that could answer failed:\n  - ${failures.join("\n  - ")}`);
}
