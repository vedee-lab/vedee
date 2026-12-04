/* global URL */
// Capability-probes for structured output, vision and web search, run through the same adapter that answers real
// requests, so a capability counts only if the code Vedee will use for it works (docs/plan/providers.md). Each probe is
// one cheap request whose answer can be checked: a fresh word in a JSON field, the colour of a one-colour picture,
// a page of a site found by searching. Text and access are probed in probe.mjs.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { askAnthropicApi, askAnthropicCli } from "./anthropic.mjs";
import { askGoogle } from "./google.mjs";
import { askOpenai } from "./openai.mjs";
import { registerProbe } from "./probe.mjs";
import { modelFor } from "./registry.mjs";
import { PROBE_RED_PNG } from "./request.mjs";

const hostOf = (u) => {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
};

const SYSTEM = "You answer capability checks for a video pipeline. Do exactly what is asked, nothing more.";

/**
 * The three probes for one adapter `ask(request, o)`. Each resolves to true, or to a string saying what went wrong.
 * `entry` is the registry's way to the provider (its models), `ctx` carries { env, fetch }.
 */
export function capabilityProbes(provider, ask) {
  const opts = (entry, ctx) => ({ model: modelFor(provider, "probe", entry.models), env: ctx.env, fetch: ctx.fetch });
  return {
    "structured-output": async (entry, ctx) => {
      const word = `VEDEE-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const schema = { type: "object", properties: { word: { type: "string" } }, required: ["word"], additionalProperties: false };
      const r = await ask({ call: "probe.structured-output", system: SYSTEM, user: `Return JSON whose "word" is exactly: ${word}`, schema, effort: "low" }, opts(entry, ctx));
      return r.data?.word === word ? true : `the JSON reply did not carry the probe word (${JSON.stringify(r.data).slice(0, 80)})`;
    },
    vision: async (entry, ctx) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-probe-"));
      try {
        const file = path.join(dir, "colour.png");
        fs.writeFileSync(file, PROBE_RED_PNG);
        const r = await ask({ call: "probe.vision", system: SYSTEM, user: "This picture is filled with one colour. Is it red, green or blue? Answer with that one word.", images: [file], effort: "low" }, opts(entry, ctx));
        return /\bred\b/i.test(r.text) && !/\b(green|blue)\b/i.test(r.text) ? true : `the model did not see the colour of the picture ("${r.text.trim().slice(0, 40)}")`;
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
    "web-search": async (entry, ctx) => {
      const r = await ask({ call: "probe.web-search", system: SYSTEM, user: "Search the web for the official documentation of Remotion, the React video library, and give the URL of its home page.", search: 2, effort: "low" }, opts(entry, ctx));
      // The URL must come from a page the search opened, not from the model's memory.
      return r.urls.some((u) => /(^|\.)remotion\.dev$/.test(hostOf(u))) ? true : `no searched page was returned (${r.urls.length} URL${r.urls.length === 1 ? "" : "s"})`;
    },
  };
}

for (const [provider, iface, ask] of [
  ["anthropic", "cli", askAnthropicCli],
  ["anthropic", "http", askAnthropicApi],
  ["openai", "http", askOpenai],
  ["google", "http", askGoogle],
])
  for (const [capability, fn] of Object.entries(capabilityProbes(provider, ask))) registerProbe(provider, iface, capability, fn);
