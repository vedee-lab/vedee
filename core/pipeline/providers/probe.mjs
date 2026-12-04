/* global process, setTimeout, clearTimeout */
// Capability-probes: a capability counts only after a real call on this machine showed it (docs/plan/providers.md).
//
// A probe is one small, cheap request with an answer that can be checked. They cost a little (an API call, or a
// turn of the owner's plan), so they run only when asked (`vedee doctor --probe`, `vedee providers test`), and
// what they found is kept in the workspace's .vedee/providers.json, which is per machine and not in git. A
// capability nobody probed counts as absent.
//
// Access comes first: an API credential is checked with the cheapest call each company offers (listing its
// models costs nothing); a subscription with the text probe, which fails when the tool is not logged in. The
// other capabilities are probed by the code that will use them (registered with `registerProbe` by the provider
// adapters), so a probe and the real call can never drift apart.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commandLine } from "../command.mjs";
import { askGoogle } from "./google.mjs";
import { LlmError } from "./errors.mjs";
import { ProviderError, requestJson } from "./http.mjs";
import { askOpenai } from "./openai.mjs";
import { accessOf, modelFor } from "./registry.mjs";

/** Where the probes' findings are kept: per workspace and machine. */
export const probeCacheFile = (workspace) => path.join(workspace, ".vedee", "providers.json");

/** Findings older than this are shown as stale; they still count until probed again. */
export const PROBE_STALE_DAYS = 30;

/** The arguments that make each provider's command line tool answer one prompt and exit. */
export const CLI_PROMPT = {
  claude: (prompt) => ["-p", prompt, "--no-session-persistence"],
  // codex refuses to run outside a git repository unless told this is on purpose.
  codex: (prompt) => ["exec", "--skip-git-repo-check", prompt],
  gemini: (prompt) => ["-p", prompt],
  agy: (prompt) => ["-p", prompt],
};

/** Runs a command line tool with a prompt in a neutral folder (no project instructions leak in). Resolves to { code, stdout, stderr }. */
export const runCli = (command, args, { timeoutMs = 180000 } = {}) =>
  new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let child;
    try {
      child = spawn(...commandLine(command, args), { cwd: os.tmpdir(), stdio: ["ignore", "pipe", "pipe"], env: process.env });
    } catch (e) {
      return resolve({ code: -1, stdout, stderr: e.message });
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("error", (e) => resolve({ code: -1, stdout, stderr: e.message }));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });

/** A word the model can only return by reading the prompt: proof that the reply is an answer, not a banner. */
const token = () => `VEDEE-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
const lastLine = (s) => s.trim().split("\n").filter(Boolean).pop() ?? "";

/** The text of a reply to one prompt over HTTP, per company: through the adapter that answers real requests. */
const HTTP_TEXT = {
  anthropic: async (model, prompt, o) => {
    const r = await requestJson("anthropic", "/v1/messages", { ...o, method: "POST", body: { model, max_tokens: 32, messages: [{ role: "user", content: prompt }] } });
    return (r.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
  },
  openai: async (model, prompt, o) => (await askOpenai({ call: "probe.text", system: "Reply exactly as asked.", user: prompt, effort: "low" }, { model, env: o.env, fetch: o.doFetch })).text,
  google: async (model, prompt, o) => (await askGoogle({ call: "probe.text", system: "Reply exactly as asked.", user: prompt, effort: "low" }, { model, env: o.env, fetch: o.doFetch })).text,
};
/** The cheapest call that proves an API credential works: listing the models. */
const HTTP_MODELS = { anthropic: "/v1/models", openai: "/v1/models", google: "/v1beta/models" };

/**
 * Probes for capabilities beyond access and text, keyed "<provider>:<interface>:<capability>". Each is
 * `async (entry, ctx) → true | string` (a string says why it failed). Provider adapters register theirs.
 */
const PROBES = new Map();
export const registerProbe = (provider, iface, capability, fn) => PROBES.set(`${provider}:${iface}:${capability}`, fn);

/** The text probe: the model must echo a fresh word. */
async function probeText(entry, ctx) {
  const word = token();
  const prompt = `Reply with exactly this word and nothing else: ${word}`;
  if (entry.interface === "cli") {
    const how = accessOf(entry.provider, "subscription");
    const r = await (ctx.runCli ?? runCli)(how.command, CLI_PROMPT[how.command](prompt));
    if (r.stdout.includes(word)) return true;
    return `${how.command} did not answer${r.code ? ` (exit ${r.code})` : ""}${lastLine(r.stderr) ? `: ${lastLine(r.stderr)}` : ""}; is it logged in? run \`${how.command}\` once`;
  }
  const model = modelFor(entry.provider, "probe", entry.models);
  const text = await HTTP_TEXT[entry.provider](model, prompt, { env: ctx.env, doFetch: ctx.fetch });
  return text.includes(word) ? true : `${model} did not echo the probe word`;
}

/**
 * Probes one way to a provider. Resolves to { id, access: true|string, verified: [capabilities], failed:
 * {capability: reason}, at }. `ctx`: { env, fetch, runCli, capabilities (which to try; default its claims), now }.
 */
export async function probeEntry(entry, ctx = {}) {
  const env = ctx.env ?? process.env;
  const at = (ctx.now ?? new Date()).toISOString();
  const result = { id: entry.id, access: true, verified: [], failed: {}, at };
  const fail = (cap, why) => (result.failed[cap] = why);
  if (!entry.found) return { ...result, access: entry.detail };
  if (entry.interface === "host" || entry.custom) return { ...result, access: true, declared: entry.claims };

  if (entry.interface === "http")
    try {
      await requestJson(entry.provider, HTTP_MODELS[entry.provider], { env, doFetch: ctx.fetch });
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      return { ...result, access: e.kind === "credential" ? `${entry.credential} bị từ chối: ${e.message}` : e.message };
    }

  const wanted = (ctx.capabilities ?? entry.claims).filter((c) => entry.claims.includes(c));
  try {
    const t = await probeText(entry, { ...ctx, env });
    if (t === true) result.verified.push("text");
    else {
      fail("text", t);
      // A subscription that cannot answer one prompt is not usable at all (not installed right or not logged in).
      if (entry.interface === "cli") return { ...result, access: t };
    }
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    fail("text", e.message);
  }
  for (const cap of wanted.filter((c) => c !== "text")) {
    const fn = PROBES.get(`${entry.provider}:${entry.interface}:${cap}`);
    if (!fn) continue;
    try {
      const r = await fn(entry, { ...ctx, env });
      if (r === true) result.verified.push(cap);
      else fail(cap, r);
    } catch (e) {
      // An adapter reports a failed call as ProviderError (HTTP) or LlmError (the Claude CLI and SDK).
      if (!(e instanceof ProviderError || e instanceof LlmError)) throw e;
      fail(cap, e.message);
    }
  }
  return result;
}

/** The probes' findings kept for this workspace: { version, results: { "<id>": result } }. */
export const readProbeCache = (workspace) => {
  const file = probeCacheFile(workspace);
  try {
    const c = JSON.parse(fs.readFileSync(file, "utf8"));
    return c.version === 1 && c.results ? c : { version: 1, results: {} };
  } catch {
    return { version: 1, results: {} };
  }
};

/** Keeps new findings, replacing those of the same ways and leaving the rest. */
export const writeProbeCache = (workspace, results) => {
  const cache = readProbeCache(workspace);
  for (const r of results) cache.results[r.id] = r;
  fs.mkdirSync(path.dirname(probeCacheFile(workspace)), { recursive: true });
  fs.writeFileSync(probeCacheFile(workspace), JSON.stringify(cache, null, 2) + "\n");
  return cache;
};
