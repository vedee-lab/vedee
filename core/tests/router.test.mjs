// The router (docs/plan/providers.md, ADR 0008): capability first, quota, D11, quality, subscription before API,
// fallback. Cases that must pass and cases that must be refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_QUALITY, needsOf, route } from "../pipeline/providers/router.mjs";

const way = (provider, access, verified, extra = {}) => ({
  id: `${provider}:${access}`,
  provider,
  access,
  interface: access === "subscription" ? "cli" : "http",
  usable: true,
  models: {},
  capabilities: { verified, declared: [] },
  ...extra,
});
const ALL_TEXT = ["text", "structured-output", "vision", "web-search", "svg-generation"];
const claudeCli = way("anthropic", "subscription", ALL_TEXT);
const claudeApi = way("anthropic", "api", ALL_TEXT);
const otherApi = way("other", "api", [...ALL_TEXT, "image-generation"]);
const smallCli = way("antigravity", "subscription", ["text", "structured-output"]);
const otherPainter = way("second", "api", ["text", "image-generation"]);
const agy = way("antigravity", "subscription", ["text", "image-generation"]);

test("needs: research and verify need web-search, a schema structured output, images vision, a picture image-generation", () => {
  assert.deepEqual(needsOf({ call: "research.notes", search: 15 }), ["text", "web-search"]);
  assert.deepEqual(needsOf({ call: "verify.notes" }), ["text", "web-search"]);
  assert.deepEqual(needsOf({ call: "verification", schema: true }), ["text", "structured-output", "web-search"]);
  assert.deepEqual(needsOf({ call: "review-art", schema: true, images: 3 }), ["text", "structured-output", "vision"]);
  assert.deepEqual(needsOf({ call: "art", output: "image" }), ["image-generation"]);
  assert.deepEqual(needsOf({ call: "script", schema: true }), ["text", "structured-output"]);
});

test("a provider without verified web-search is never chosen for research or verify", () => {
  const r = route({ call: "research.notes", needs: needsOf({ call: "research.notes" }) }, [smallCli, claudeApi]);
  assert.equal(r.choice.id, "anthropic:api");
  const none = route({ call: "verify.notes", needs: needsOf({ call: "verify.notes" }) }, [smallCli]);
  assert.match(none.waiting, /web-search/);
  assert.equal(none.choice, undefined);
});

test("quality first, and at equal quality a subscription before an API", () => {
  assert.equal(route({ call: "script", needs: ["text", "structured-output"] }, [otherApi, claudeApi, claudeCli]).choice.id, "anthropic:subscription");
  // The workspace may put another provider first; quality still beats the cheaper access.
  const policy = { quality: { "structured-output": ["other", "anthropic"] } };
  assert.equal(route({ call: "script", needs: ["text", "structured-output"] }, [claudeCli, otherApi], policy).choice.id, "other:api");
});

test("an unprobed or unusable way is never chosen", () => {
  const unprobed = { ...claudeCli, usable: null, capabilities: { verified: [], declared: [] } };
  assert.match(route({ call: "brief", needs: ["text"] }, [unprobed]).waiting, /vedee doctor --probe/);
  assert.equal(route({ call: "brief", needs: ["text"] }, [{ ...claudeCli, usable: false }, otherApi]).choice.provider, "other");
});

test("D11: with two providers the reviewer is never the maker's provider", () => {
  const history = { makers: { "art/rice-bowl": "anthropic" } };
  const r = route({ call: "review-art", role: "reviewer", item: "art/rice-bowl", needs: ["text", "structured-output", "vision"] }, [claudeCli, claudeApi, otherApi], {}, history);
  assert.equal(r.choice.provider, "other");
  assert.equal(r.d11, "applied");
  // A maker is not held to it.
  assert.equal(route({ call: "art", role: "maker", item: "art/rice-bowl", needs: ["text"] }, [claudeCli, otherApi], {}, history).choice.provider, "anthropic");
});

test("D11: with one provider able to review, it reviews and the record says single-provider", () => {
  const history = { makers: { script: "anthropic" } };
  const r = route({ call: "review-script", role: "reviewer", item: "script", needs: ["text", "structured-output", "vision"] }, [claudeCli, smallCli], {}, history);
  assert.equal(r.choice.provider, "anthropic");
  assert.equal(r.d11, "single-provider");
});

test("pictures: the antigravity tool is the one painter the core ranks; anthropic never paints", () => {
  const need = { call: "art", needs: ["image-generation"] };
  assert.equal(route(need, [claudeCli, otherPainter, agy]).choice.provider, "antigravity");
  assert.equal(route(need, [claudeCli, otherPainter]).choice.provider, "second");
  assert.deepEqual(DEFAULT_QUALITY["image-generation"], ["antigravity"]);
});

test("no painter left: the picture falls back to svg-generation", () => {
  const r = route({ call: "art", needs: ["image-generation"] }, [claudeCli, claudeApi]);
  assert.equal(r.fallback, "svg-generation");
  assert.equal(r.choice, undefined);
});

test("quota: past the API budget only subscriptions are left; with none, wait or fall back", () => {
  const policy = { budget: { apiTokensPerProject: 500000, apiImagesPerProject: 4 } };
  assert.equal(route({ call: "art", needs: ["image-generation"] }, [otherApi, agy], policy, { apiTokens: 500000 }).choice.provider, "antigravity");
  assert.equal(route({ call: "art", needs: ["image-generation"] }, [otherApi, agy], policy, { apiTokens: 1000, apiImages: 4 }).choice.provider, "antigravity");
  assert.equal(route({ call: "art", needs: ["image-generation"] }, [otherApi], policy, { apiImages: 4 }).fallback, "svg-generation");
  assert.match(route({ call: "script", needs: ["text"] }, [claudeApi], policy, { apiTokens: 700000 }).waiting, /budget used up/);
  assert.equal(route({ call: "script", needs: ["text"] }, [claudeApi], policy, { apiTokens: 499999 }).choice.id, "anthropic:api");
});

test("a painter that hands pictures in from outside is used only when no sync-call painter is left", () => {
  const outside = { id: "custom:muse", provider: "muse", access: null, interface: "async-submission", usable: true, models: {}, capabilities: { verified: [], declared: ["image-generation"] } };
  assert.equal(route({ call: "art", needs: ["image-generation"] }, [outside, agy]).choice.provider, "antigravity");
  const r = route({ call: "art", needs: ["image-generation"] }, [outside, claudeCli]);
  assert.equal(r.choice.interface, "async-submission");
  assert.equal(r.choice.declared, true);
});

test("the host-provider answers first when an agent drives, but D11 still sends the review elsewhere", () => {
  const host = { id: "host", provider: "host", access: null, interface: "host", usable: true, models: {}, capabilities: { verified: [], declared: ["text", "structured-output", "vision", "web-search"] } };
  assert.equal(route({ call: "script", needs: ["text", "structured-output"] }, [claudeCli, host]).choice.id, "host");
  const r = route({ call: "review-script", role: "reviewer", item: "script", needs: ["text", "structured-output"] }, [claudeCli, host], {}, { makers: { script: "host" } });
  assert.equal(r.choice.id, "anthropic:subscription");
});

test("the choice names the model for the main capability, and the provider never enters a fingerprint", () => {
  const r = route({ call: "art", needs: ["image-generation"] }, [{ ...otherApi, models: { "image-generation": "m-2" } }]);
  assert.equal(r.choice.model, "m-2");
  assert.equal(r.choice.access, "api");
  assert.match(r.reason, /image-generation: other ranks first/);
});

// ------------------------------------------------------------------ image-edit and image-reference

test("needs: an edit needs image-edit, a painting with references image-reference, a plain picture image-generation", () => {
  assert.deepEqual(needsOf({ call: "art", output: "image", operation: "edit" }), ["image-edit"]);
  assert.deepEqual(needsOf({ call: "art", output: "image", references: 2 }), ["image-reference"]);
  assert.deepEqual(needsOf({ call: "art", output: "image", operation: "generate", references: 0 }), ["image-generation"]);
  assert.deepEqual(needsOf({ call: "art", output: "image" }), ["image-generation"]);
  assert.deepEqual(DEFAULT_QUALITY["image-edit"], []);
  assert.deepEqual(DEFAULT_QUALITY["image-reference"], []);
});

const painter = way("other", "api", [...ALL_TEXT, "image-generation", "image-edit", "image-reference"], { models: { "image-edit": "m-edit" } });
const plainPainter = way("other", "api", [...ALL_TEXT, "image-generation"]);

test("edit: a provider that can edit is chosen; failing that it falls back to generate, with a reason", () => {
  const ok = route({ call: "art", needs: ["image-edit"] }, [claudeCli, painter]);
  assert.equal(ok.choice.id, "other:api");
  assert.equal(ok.choice.model, "m-edit");
  assert.equal(ok.degradedFrom, undefined);
  const down = route({ call: "art", needs: ["image-edit"] }, [claudeCli, plainPainter]);
  assert.equal(down.choice.id, "other:api");
  assert.equal(down.degradedFrom, "image-edit");
  assert.match(down.reason, /image-edit not available.*falling back to image-generation/);
  // The failing case: nobody edits or generates, so it ends as svg, not as a hang.
  const svg = route({ call: "art", needs: ["image-edit"] }, [claudeCli]);
  assert.equal(svg.fallback, "svg-generation");
  assert.match(svg.reason, /falling back to image-generation/);
});

test("references: a provider that takes references is chosen; failing that generate, then svg", () => {
  assert.equal(route({ call: "art", needs: ["image-reference"] }, [painter]).choice.id, "other:api");
  const down = route({ call: "art", needs: ["image-reference"] }, [plainPainter]);
  assert.equal(down.degradedFrom, "image-reference");
  assert.match(down.reason, /image-reference not available/);
  assert.equal(route({ call: "art", needs: ["image-reference"] }, [claudeApi]).fallback, "svg-generation");
});

test("a workspace's own image tool claims only generation, so an edit through it becomes generation", () => {
  const outside = { id: "custom:muse", provider: "muse", access: null, interface: "async-submission", usable: true, models: {}, capabilities: { verified: [], declared: ["image-generation"] } };
  const r = route({ call: "art", needs: ["image-edit"] }, [outside]);
  assert.equal(r.choice.provider, "muse");
  assert.equal(r.degradedFrom, "image-edit");
});
