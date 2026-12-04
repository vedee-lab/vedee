// The router: which provider answers a request (docs/plan/providers.md, ADR 0008). A pure function of the request, the
// registry's report, the workspace's routing-policy and what this project already did, so every choice can be
// tested and explained.
//
// In order (owner's decisions O8 and 28/11/2026):
//   1. capability: only ways whose needed capabilities a probe verified (or that the host-provider or a
//      workspace's own tool declares); research and verify need web-search, a picture image-generation;
//   2. quota: past the project's API budget, ways billed per use (access "api") are left out;
//   3. D11: a reviewer is a different provider from the maker of that item whenever another provider can do it;
//   4. quality first: the routing-policy's order for the request's main capability (else the core's default);
//      at equal quality a subscription before an API; a painter that hands pictures in from outside
//      (async-submission) only when no sync-call painter is left;
//   5. a picture no painter can make falls back to svg-generation (the illustrator draws it as vector); a text
//      request nothing can answer waits, with the reason, and never hangs.
// The provider is not part of any fingerprint: changing it never makes a locked video stale.
import { modelFor } from "./registry.mjs";

/** The core's order when the workspace sets none: quality first, before any measurement (O8). */
export const DEFAULT_QUALITY = {
  text: ["host", "anthropic", "openai", "google", "antigravity"],
  "structured-output": ["host", "anthropic", "openai", "google"],
  vision: ["host", "anthropic", "openai", "google"],
  "web-search": ["host", "anthropic", "openai", "google"],
  "svg-generation": ["host", "anthropic", "openai", "google", "antigravity"],
  "image-generation": ["openai", "google", "antigravity"],
  "image-edit": ["openai", "google"],
  "image-reference": ["openai", "google"],
};

/** Which capability decides the order, when a request needs several: the rarest first. */
const MAIN = ["image-edit", "image-reference", "image-generation", "web-search", "vision", "svg-generation", "structured-output", "text"];

/** The capabilities that make a picture; the first two fall back to image-generation, which falls back to svg. */
const PICTURE = ["image-edit", "image-reference", "image-generation"];

/** Calls that read the web: research and verify (host-mode.md 6.1). */
const SEARCHING = /^(research|verify)(\.|$)|^verification$/;

/** The capabilities a request needs, from what it asks for. */
export function needsOf({ call = "", phase = "", schema = false, search = 0, images = 0, output = "text", operation = "generate", references = 0 }) {
  const needs = new Set(["text"]);
  if (output === "image") {
    // An edit changes the picture it is given; references only guide a new one. Both are also pictures.
    if (operation === "edit") return ["image-edit"];
    return references > 0 ? ["image-reference"] : ["image-generation"];
  }
  if (output === "svg") needs.add("svg-generation");
  if (schema || output === "json") needs.add("structured-output");
  if (search || SEARCHING.test(call) || ["research", "verify"].includes(phase)) needs.add("web-search");
  if (images) needs.add("vision");
  return MAIN.filter((c) => needs.has(c)).reverse();
}

/** The capability that decides the order (and the model) for a request needing `needs`. */
export const mainCapability = (needs) => MAIN.find((c) => needs.includes(c)) ?? "text";

const abilities = (p) => new Set([...(p.capabilities?.verified ?? []), ...(p.capabilities?.declared ?? [])]);

/** An edit or a reference painting nobody can do becomes plain generation, and says why. */
function degrade(lead, request, needs, providers, policy, history, reason) {
  const lower = [...new Set(needs.map((c) => (c === "image-edit" || c === "image-reference" ? "image-generation" : c)))];
  const r = route({ ...request, needs: lower }, providers, policy, history);
  const note = `${lead}; ${reason}; falling back to image-generation`;
  return r.choice ? { ...r, degradedFrom: needs.find((c) => c.startsWith("image-") && c !== "image-generation"), reason: `${note}; ${r.reason}` } : { ...r, reason: `${note}; ${r.reason ?? r.waiting}` };
}

/**
 * Chooses one way for `request`: { call, phase, role: "maker"|"reviewer", item, needs }.
 * `providers` is providerReport().providers; `policy` is readToolsConfig().routing; `history` is
 * { makers: { [item]: provider }, apiTokens, apiImages }: what this project already used through access "api".
 * Returns { choice: { id, provider, access, interface, model, declared }, ranked, reason, d11 } when one is found,
 * { fallback: "svg-generation", reason } for a picture no painter can make, or { waiting: reason }.
 * `d11` is "applied" (a different provider reviews), "single-provider" (only the maker's provider can), or null.
 */
export function route(request, providers, policy = {}, history = {}) {
  const needs = request.needs?.length ? request.needs : ["text"];
  const main = mainCapability(needs);
  const picture = needs.some((c) => PICTURE.includes(c));
  const why = [];

  let pool = providers.filter((p) => p.usable === true && needs.every((c) => abilities(p).has(c)));
  if (!pool.length) {
    const missing = needs.filter((c) => !providers.some((p) => p.usable === true && abilities(p).has(c)));
    const reason = `no usable provider has ${missing.length ? missing.join(", ") : needs.join(" + ")} verified`;
    const lacking = missing.filter((c) => c === "image-edit" || c === "image-reference");
    if (lacking.length) return degrade(`${lacking.join(", ")} not available`, request, needs, providers, policy, history, reason);
    return picture ? { fallback: "svg-generation", reason } : { waiting: `${request.call ?? main}: ${reason}; run \`vedee doctor --probe\`` };
  }

  const budget = policy.budget ?? {};
  const overTokens = budget.apiTokensPerProject != null && (history.apiTokens ?? 0) >= budget.apiTokensPerProject;
  const overImages = picture && budget.apiImagesPerProject != null && (history.apiImages ?? 0) >= budget.apiImagesPerProject;
  if (overTokens || overImages) {
    const kept = pool.filter((p) => p.access !== "api");
    why.push(`API budget used up (${overTokens ? `${history.apiTokens} of ${budget.apiTokensPerProject} tokens` : `${history.apiImages} of ${budget.apiImagesPerProject} images`})`);
    if (!kept.length) return picture ? { fallback: "svg-generation", reason: why[0] } : { waiting: `${request.call ?? main}: ${why[0]}, and no subscription can answer` };
    pool = kept;
  }

  let d11 = null;
  const maker = request.role === "reviewer" ? history.makers?.[request.item] : null;
  if (maker) {
    const others = pool.filter((p) => p.provider !== maker);
    if (others.length) {
      pool = others;
      d11 = "applied";
      why.push(`reviewer differs from the maker (${maker})`);
    } else {
      d11 = "single-provider";
      why.push(`only ${maker} can review; the maker's provider reviews (single-provider)`);
    }
  }

  const order = policy.quality?.[main] ?? DEFAULT_QUALITY[main] ?? DEFAULT_QUALITY.text;
  const rank = (p) => {
    const i = order.indexOf(p.provider);
    return i < 0 ? order.length : i;
  };
  const tier = (p) => (p.interface === "async-submission" ? 2 : p.access === "api" ? 1 : 0);
  // Stable: ways of equal rank and tier keep the registry's order.
  const ranked = pool.map((p, i) => ({ p, i })).sort((a, b) => (tier(a.p) === 2) - (tier(b.p) === 2) || rank(a.p) - rank(b.p) || tier(a.p) - tier(b.p) || a.i - b.i).map(({ p }) => p);
  const c = ranked[0];
  why.unshift(`${main}: ${c.provider} ranks first by quality${c.access ? `, ${c.access}` : ""}`);
  return {
    choice: { id: c.id, provider: c.provider, access: c.access ?? null, interface: c.interface, model: modelFor(c.provider, main, c.models ?? {}), declared: !(c.capabilities?.verified ?? []).includes(main) },
    ranked: ranked.map((p) => p.id),
    reason: why.join("; "),
    d11,
  };
}
