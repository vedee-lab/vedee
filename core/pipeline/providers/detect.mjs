/* global process */
// Which providers this machine can reach, found without calling any model (docs/plan/providers.md).
//
//   subscription  the provider's command line tool answers `--version` (whether it is logged in is shown by the
//                 text probe in probe.mjs, which fails when it is not);
//   api           an environment variable holds a credential (whether the endpoint accepts it: probe.mjs);
//   host          an agent drives Vedee and answers through ticket files (VEDEE_LLM=host).
// Image tools the workspace declared itself (the older `image` list) are listed too, as they always were.
import { spawnSync } from "node:child_process";
import { commandLine } from "../command.mjs";
import { readToolsConfig } from "./config.mjs";
import { ACCESS, KNOWN_PROVIDERS, PROVIDERS, accessOf, credentialOf } from "./registry.mjs";

const runs = (argv) => {
  try {
    return spawnSync(...commandLine(argv[0], argv.slice(1)), { stdio: "ignore", timeout: 15000 }).status === 0;
  } catch {
    return false;
  }
};

/**
 * Every way to a provider that the workspace allows, with whether it is there:
 *   { id: "<provider>:<access>", provider, access, interface, found, detail, credential, models, claims, timeout }
 * plus the workspace's own image tools ({ id: "custom:<name>", custom: true, … }) and the host-provider.
 * `run(argv) → boolean` and `env` replace the real look-ups in tests.
 */
export function detectProviders({ workspace, config = readToolsConfig(workspace), env = process.env, run = runs }) {
  const listed = config.providers.filter((p) => p.enabled);
  const off = new Set(config.providers.filter((p) => !p.enabled).map((p) => p.provider));
  const wanted = listed.length ? listed : PROVIDERS.filter((p) => !off.has(p)).map((provider) => ({ provider, access: null, models: {}, timeout: null }));
  const out = [];
  for (const w of wanted) {
    const known = KNOWN_PROVIDERS[w.provider];
    for (const access of ACCESS) {
      if (w.access && w.access !== access) continue;
      const how = accessOf(w.provider, access);
      if (!how) continue;
      const base = { id: `${w.provider}:${access}`, provider: w.provider, access, interface: how.interface, models: { ...known.models, ...w.models }, claims: known.claims, timeout: w.timeout ?? null };
      if (access === "subscription") {
        const found = run([how.command, ...how.version]);
        out.push({ ...base, found, credential: null, detail: found ? `${how.command} đã cài` : `không có lệnh ${how.command}` });
      } else {
        const credential = credentialOf(w.provider, env);
        out.push({ ...base, found: Boolean(credential), credential, detail: credential ? `có ${credential}` : `chưa đặt ${how.credential.join(" hoặc ")}` });
      }
    }
  }
  for (const t of config.custom) {
    // An async-submission painter needs nothing on this machine: declaring it is the promise that someone paints.
    const found = t.interface === "async-submission" ? true : run(t.detect);
    out.push({ id: `custom:${t.name}`, custom: true, provider: t.name, access: null, interface: t.interface, found, credential: null, detail: t.interface === "async-submission" ? "nộp ngoài bằng vedee submit" : found ? `${t.detect[0]} đã cài` : `không chạy được ${t.detect.join(" ")}`, models: {}, claims: t.capabilities, timeout: t.timeout, tool: t });
  }
  if (env.VEDEE_LLM === "host")
    out.push({ id: "host", provider: "host", access: null, interface: "host", found: true, credential: null, detail: "một agent đang lái Vedee (VEDEE_LLM=host)", models: {}, claims: ["text", "structured-output", "vision", "web-search"], timeout: null });
  return out;
}
