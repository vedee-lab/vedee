/* global process */
// The provider registry as one report: what the workspace allows, what this machine has, and which capabilities a
// probe has verified (docs/plan/providers.md). `vedee doctor` prints it; the router (router.mjs) chooses from it.
import { readToolsConfig } from "./config.mjs";
import { detectProviders } from "./detect.mjs";
import { PROBE_STALE_DAYS, probeEntry, readProbeCache, writeProbeCache } from "./probe.mjs";
// Registers the capability-probes of the HTTP adapters (text, vision, search, painting).
import "./text-probes.mjs";
import "./image-probes.mjs";

/**
 * { providers, problems, notes }. Each provider:
 *   { id, provider, access, interface, found, detail, credential, models,
 *     usable: true | false | null (null: found but never probed),
 *     capabilities: { verified, failed, declared, at, stale } }
 * `probe: true` runs the probes first (all ways found, or only those of `only`, a provider name) and keeps what
 * they find. `ctx` passes test doubles through: { env, fetch, runCli, run, now }.
 */
export async function providerReport({ workspace, probe = false, only = null, ctx = {} }) {
  const env = ctx.env ?? process.env;
  const config = readToolsConfig(workspace);
  const entries = detectProviders({ workspace, config, env, ...(ctx.run ? { run: ctx.run } : {}) });
  let cache = readProbeCache(workspace);
  if (probe) {
    const chosen = entries.filter((e) => !only || e.provider === only);
    const results = await Promise.all(chosen.map((e) => probeEntry(e, { ...ctx, env })));
    cache = writeProbeCache(workspace, results);
  }
  const now = (ctx.now ?? new Date()).getTime();
  const providers = entries.map((e) => {
    const c = cache.results[e.id];
    const { tool, claims, ...shown } = e;
    void tool;
    void claims;
    return {
      ...shown,
      usable: !e.found ? false : c ? c.access === true : e.interface === "host" || e.custom ? true : null,
      capabilities: {
        verified: c?.access === true ? (c.verified ?? []) : [],
        failed: c?.failed ?? {},
        // What the host-provider or a workspace's own tool says it does: told, not verified.
        declared: e.interface === "host" || e.custom ? e.claims : [],
        at: c?.at ?? null,
        stale: c ? now - Date.parse(c.at) > PROBE_STALE_DAYS * 86400000 : false,
      },
      ...(c && c.access !== true ? { problem: c.access } : {}),
    };
  });
  return { providers, problems: config.problems, notes: config.notes };
}
