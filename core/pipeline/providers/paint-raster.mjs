// A raster picture of a work order, painted through the router: the one entry the art phase calls (docs/plan/providers.md,
// contracts-plan P10). It asks route() who paints, paints with that provider's adapter (images.mjs), keeps the
// picture, and records a submission v1 in the ledger with the model, the sha of the source of an edit, and the usage.
//
//   paintRaster(order, ctx) -> { painted: { path, sha256, format, model, provider, usage, route } }
//                           or { fallback: "svg-generation", reason }   (no painter can; the illustrator draws vector)
//
// `order` is a work order whose `asset` block is `$defs/asset` of work-order.schema.json: { id, project, item, agent?,
// asset: { operation: "generate"|"edit", images: [{ role, item, sha256, instruction }], preserve, composition, output } }.
// An edit has the picture the director returned as its one `source`; each image's sha256 must be that of the bytes
// `ctx.load` returns, or the order is stale and nothing is sent.
// `ctx`: { work (the project's work folder: the ledger lives there), prompt (what to paint), check?(bytes, format) -> problems
//   (run before anything is kept; a picture with problems is recorded in the ledger as failed and not written),
//   load(image) -> { bytes, mediaType }, target(format) -> the project-relative path to keep the picture at,
//   write(path, bytes), workspace, config, report, now, env, fetch }.
// Nothing is written but the picture (through ctx.write) and the ledger entry.
import crypto from "node:crypto";
import { LlmError } from "./errors.mjs";
import { readToolsConfig } from "./config.mjs";
import { ProviderError } from "./http.mjs";
import { providerReport } from "./index.mjs";
import { paint } from "./images.mjs";
import { historyOf, projectOfWork, readAsks, recordSubmission, SUBMISSION_VERSION } from "./ledger.mjs";
import { needsOf, route } from "./router.mjs";

const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

/** The ways that can paint with an adapter of ours: an API of OpenAI or Google. */
const PAINTERS = new Set(["openai:http", "google:http"]);

const retriable = (e) => e instanceof ProviderError && ["credential", "quota", "network", "model"].includes(e.kind);
const shortError = (e) => String(e.message ?? e).split("\n")[0].slice(0, 160);

export async function paintRaster(order, ctx) {
  const asset = order.asset;
  if (!asset || asset.medium !== "raster") throw new LlmError(`${order.item}: paintRaster takes a work order for a raster asset`);
  const loaded = new Map();
  const load = (image) => {
    if (!loaded.has(image.item)) {
      const l = ctx.load(image);
      if (sha(l.bytes) !== image.sha256) throw new LlmError(`${order.item}: ${image.role} ${image.item} is not the picture this order was built for (sha256 differs); build the order again`);
      loaded.set(image.item, l);
    }
    return loaded.get(image.item);
  };
  const sources = asset.images.filter((i) => i.role === "source");
  const references = asset.images.filter((i) => i.role === "reference");
  // Checked now, so that a stale order is refused before any money is spent.
  for (const i of asset.images) load(i);

  const config = ctx.config ?? readToolsConfig(ctx.workspace);
  const report = ctx.report ?? (await providerReport({ workspace: ctx.workspace }));
  const needs = needsOf({ call: "art", output: "image", operation: asset.operation, references: references.length });
  const r = route({ call: "art", role: "maker", item: order.item, needs }, report.providers, config.routing, historyOf(readAsks(ctx.work)));
  if (r.fallback) return { fallback: r.fallback, reason: r.reason };

  // An edit that no way can do is painted afresh: the source is not sent, since only an adapter that edits may see it.
  const degraded = Boolean(r.degradedFrom);
  const sent = degraded ? { ...asset, operation: "generate", images: [] } : asset;
  const failures = [];
  for (const id of r.ranked) {
    const way = report.providers.find((p) => p.id === id);
    const key = `${way.provider}:${way.interface}`;
    if (!PAINTERS.has(key)) {
      failures.push(`${id}: no painting adapter`);
      continue;
    }
    let res;
    try {
      res = await paint({ provider: way.provider, models: way.models ?? {} }, sent, { prompt: ctx.prompt, load, env: ctx.env, fetch: ctx.fetch });
    } catch (e) {
      if (!retriable(e)) throw e;
      failures.push(`${id}: ${shortError(e)}`);
      continue;
    }
    // The picture is checked before anything is kept (`ctx.check(bytes, format)` gives the problems): a picture that fails
    // is never written, so an edit cannot replace the picture it was made from with a worse one. The painting was paid
    // for, so it is recorded (with what was wrong) and the caller falls back.
    const problems = ctx.check ? await ctx.check(res.bytes, res.format) : [];
    const file = problems.length ? null : ctx.target(res.format);
    if (file) ctx.write(file, res.bytes);
    const ref = (i) => ({ item: i.item, sha256: i.sha256 });
    const why = [r.reason, ...(failures.length ? [`fell back past ${failures.join("; ")}`] : [])].join("; ");
    recordSubmission(ctx.work, {
      version: SUBMISSION_VERSION,
      order: order.id ?? null,
      project: order.project ?? projectOfWork(ctx.work),
      item: order.item,
      agent: order.agent ?? "illustrator",
      role: "maker",
      by: { provider: way.provider, access: way.access ?? null, model: res.model, declared: false },
      via: "ask",
      files: file ? [{ path: file, sha256: sha(res.bytes) }] : [],
      promptHash: sha(JSON.stringify([ctx.prompt, sent.operation, sent.preserve, sent.composition, sent.output])),
      images: { sources: degraded ? [] : sources.map(ref), references: degraded ? [] : references.map(ref) },
      usage: { input: res.usage.input, output: res.usage.output, searches: 0, images: res.usage.images },
      check: { ok: problems.length === 0, problems },
      at: (ctx.now ?? new Date()).toISOString(),
      call: "art",
      phase: "art",
      route: { interface: way.interface, d11: r.d11, reason: why },
    });
    if (problems.length) return { fallback: "svg-generation", reason: `${way.provider}'s picture failed the checks and was not kept: ${problems.join("; ")}` };
    return { painted: { path: file, sha256: sha(res.bytes), format: res.format, model: res.model, provider: way.provider, usage: res.usage, route: why, ...(degraded ? { degradedFrom: r.degradedFrom } : {}) } };
  }
  return { fallback: "svg-generation", reason: `${r.reason}; no way could paint it: ${failures.join("; ")}` };
}
