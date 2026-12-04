// A workspace's vedee.tools.json, read into one shape (docs/plan/providers.md, ADR 0008).
//
//   { "providers": [ { "provider": "openai", "access": "api", "models": { "image-generation": "<model name>" } } ],
//     "routing": { "quality": { "image-generation": ["google", "openai"] }, "budget": { "apiTokensPerProject": 2000000 } } }
//
// `providers` only narrows or tunes: with no entry, every known provider found on the machine may be used; with
// entries, only those listed (and an entry with `enabled: false` turns one off). Credentials never live here.
//
// The older form is read for ever, so no workspace has to change its file and no locked video notices anything:
//   image[] with detect/run      a command line image tool the workspace declared itself (interface "cli");
//   image[] with satellite:true  a painter outside Vedee that hands pictures in with `vedee submit`
//                                (interface "async-submission"); its waitMinutes is the timeout;
//   timeoutMinutes, waitMinutes  read as `timeout` (minutes).
import fs from "node:fs";
import path from "node:path";
import Ajv from "ajv";
import { corePath } from "../paths.mjs";
import { LlmError } from "./errors.mjs";
import { PROVIDERS } from "./registry.mjs";

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
let validate;

/** The default wait for a picture handed in from outside, in minutes. */
export const DEFAULT_SUBMISSION_TIMEOUT = 30;

/**
 * The tools configuration of a workspace: { providers, custom, routing, problems, notes }.
 *   providers  [{ provider, access|null, enabled, models, timeout|null }]; empty means "every known provider";
 *   custom     image tools the workspace declared itself, in its order: { name, interface: "cli"|"async-submission",
 *              capabilities, detect, run, hint, timeout };
 *   routing    { quality, budget, asyncSubmission };
 *   problems   what is wrong with the file (it is then read as far as it can be);
 *   notes      older names in use, with their new names.
 * `json` replaces the file in tests.
 */
export function readToolsConfig(workspace, json) {
  const file = path.join(workspace, "vedee.tools.json");
  const problems = [];
  const notes = [];
  let raw = json;
  if (raw === undefined) {
    if (!fs.existsSync(file)) raw = {};
    else
      try {
        raw = read(file);
      } catch (e) {
        problems.push(`vedee.tools.json is not valid JSON: ${e.message}`);
        raw = {};
      }
  }
  validate ??= (() => {
    const schema = read(corePath("schemas", "tools.schema.json"));
    delete schema.$id;
    return new Ajv({ allErrors: true }).compile(schema);
  })();
  if (!validate(raw)) for (const e of validate.errors) problems.push(`vedee.tools.json${e.instancePath || ""}: ${e.message}`);

  const providers = (Array.isArray(raw.providers) ? raw.providers : [])
    .filter((p) => PROVIDERS.includes(p?.provider))
    .map((p) => ({ provider: p.provider, access: p.access ?? null, enabled: p.enabled !== false, models: { ...(p.models ?? {}) }, timeout: p.timeout ?? null }));

  const custom = [];
  for (const t of Array.isArray(raw.image) ? raw.image : []) {
    if (!t || typeof t.name !== "string") continue;
    if (t.satellite) {
      custom.push({ name: t.name, interface: "async-submission", capabilities: ["image-generation"], timeout: t.waitMinutes ?? DEFAULT_SUBMISSION_TIMEOUT });
      notes.push(`image "${t.name}": "satellite": true is read as an async-submission painter${t.waitMinutes ? ' and "waitMinutes" as "timeout"' : ""} (routing.asyncSubmission.art in the new form)`);
    } else if (Array.isArray(t.detect) && t.detect.length && Array.isArray(t.run) && t.run.length) {
      custom.push({ name: t.name, interface: "cli", capabilities: ["image-generation"], detect: t.detect, run: t.run, hint: t.hint ?? null, timeout: t.timeoutMinutes ?? 10 });
    } else problems.push(`vedee.tools.json image "${t.name}": a command line tool needs "detect" and "run"`);
  }

  const r = raw.routing ?? {};
  const art = r.asyncSubmission?.art;
  const routing = {
    quality: { ...(r.quality ?? {}) },
    budget: { ...(r.budget ?? {}) },
    asyncSubmission: { art: art ? { enabled: art.enabled !== false, timeout: art.timeout ?? DEFAULT_SUBMISSION_TIMEOUT } : null },
  };
  // The older fields, read here so that nothing else opens the file: the forced backend (`llm`, validated by the
  // caller that uses it) and the image tool list as written.
  const image = Array.isArray(raw.image) ? raw.image : [];
  return { providers, custom, routing, llm: raw.llm ?? null, image, problems, notes };
}

/**
 * The same as readToolsConfig, for callers that cannot go on with a file they cannot read: one that is not JSON
 * stops them with a plain error naming the file, instead of being read as "nothing configured" (which would quietly
 * drop the workspace's image tools). Schema problems stay in `problems` (`vedee check` and `vedee tools` show them):
 * the older image fields were always read leniently, and a test or a workspace may rely on that.
 */
export function readToolsConfigStrict(workspace) {
  const config = readToolsConfig(workspace);
  const unreadable = config.problems.filter((p) => /is not valid JSON/.test(p));
  if (unreadable.length) throw new LlmError(`${path.join(workspace, "vedee.tools.json")} cannot be used:\n  - ${unreadable.join("\n  - ")}`);
  return config;
}
