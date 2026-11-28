// One place where Vedee talks to Claude. Every phase calls ask().
//
// Two backends:
//   cli  the Claude Code CLI in headless mode (`claude -p`), billed to your Claude subscription. Default.
//   api  the Claude API through the Anthropic SDK (ANTHROPIC_API_KEY). For servers without a logged-in CLI.
//   host an agent that drives Vedee answers each ask itself, through ticket files (core/pipeline/host/host.mjs).
// Which one: VEDEE_LLM=cli|api|host forces it; else the workspace's vedee.tools.json may say {"llm": "host"} (or
// "cli", "api"); otherwise the CLI is used when it is installed, then the API when there is a key.
import { spawnSync } from "node:child_process";
/* global process */
import fs from "node:fs";
import path from "node:path";
import { commandLine } from "./command.mjs";
import { askHost, scopeWork } from "./host/host.mjs";
import { askAnthropicApi, askAnthropicCli } from "./providers/anthropic.mjs";
import { readToolsConfig } from "./providers/config.mjs";
import { LlmError } from "./providers/errors.mjs";
import { askRouted, wantsRouter } from "./providers/route-ask.mjs";

export { LlmError };
import { WORKSPACE } from "./paths.mjs";

const hasCli = () => spawnSync(...commandLine("claude", ["--version"]), { stdio: "ignore" }).status === 0;
const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const BACKENDS = ["cli", "api", "host"];

/** The backend a workspace chose in vedee.tools.json (`"llm"`), or null when it chose none. */
export const workspaceBackend = (workspace) => {
  const file = path.join(workspace, "vedee.tools.json");
  if (!fs.existsSync(file)) return null;
  let chosen;
  try {
    chosen = JSON.parse(fs.readFileSync(file, "utf8")).llm;
  } catch {
    return null; // a damaged file is reported by whoever reads the tools in it
  }
  if (chosen === undefined) return null;
  if (!BACKENDS.includes(chosen)) throw new LlmError(`vedee.tools.json: "llm" must be "cli", "api" or "host", not ${JSON.stringify(chosen)}`);
  return chosen;
};

export const backend = ({ workspace = WORKSPACE } = {}) => {
  const forced = process.env.VEDEE_LLM;
  if (BACKENDS.includes(forced)) return forced;
  if (forced) throw new LlmError(`VEDEE_LLM must be "cli", "api" or "host", not "${forced}"`);
  const chosen = workspaceBackend(workspace);
  if (chosen) return chosen;
  if (hasCli()) return "cli";
  if (hasKey()) return "api";
  throw new LlmError("no way to reach Claude: install and log in to the Claude CLI (`claude`), or set ANTHROPIC_API_KEY.");
};


/**
 * @param {object} o
 * @param {string} o.call      name of this call, e.g. "angle" or "research.notes" (also the fixture file name)
 * @param {string} o.system
 * @param {string} o.user
 * @param {object} [o.schema]  JSON Schema: the reply is constrained to it and returned parsed as `data`
 * @param {number} [o.search]  max web searches; replies are free text (search and schema are not combined)
 * @param {string[]} [o.images] paths of images the model must look at before answering
 * @param {"low"|"medium"|"high"|"xhigh"} [o.effort]
 * @param {string} [o.agent]  the agent role asking (strategist, illustrator, ...); metadata only
 * @param {"maker"|"reviewer"} [o.role] who asks, for D11 when the router is on (default from the call name)
 * @param {string} [o.phase]  the phase the call belongs to; metadata only
 * @param {string} [o.item]   the item made or reviewed (default from the call name)
 * `agent`, `role`, `phase` and `item` describe the ask; they reach the host ticket and the router, and are never
 * part of the host ask's fingerprint (contracts-plan I2).
 */
export async function ask({ call, system, user, schema, search = 0, effort = "medium", images = [], agent, role, phase, item }) {
  // Test mode: replay canned answers so the pipeline can be exercised without the API.
  const fixtures = process.env.VEDEE_LLM_FIXTURES;
  if (fixtures) {
    const usage = { input: 0, output: 0, searches: 0 };
    if (!schema) return { text: "(fixture notes)", data: null, urls: null, usage };
    return { text: "", data: JSON.parse(fs.readFileSync(path.join(fixtures, `${call}.json`), "utf8")), urls: null, usage };
  }

  // The router (docs/providers.md) answers only when the workspace turned it on and no backend is forced, so a
  // machine that set nothing keeps the old way below exactly.
  const config = readToolsConfig(WORKSPACE);
  if (wantsRouter({ config, forcedBackend: workspaceBackend(WORKSPACE) }))
    return askRouted({ call, system, user, schema, search, effort, images, agent, role, phase, item }, { workspace: WORKSPACE, config, work: scopeWork() ?? process.env.VEDEE_HOST_DIR ?? null });

  // Provider `host`: an agent driving Vedee answers through ticket files (core/pipeline/host/host.mjs).
  if (backend() === "host") return askHost({ call, system, user, schema, search, effort, images, agent, role, phase, item });

  return backend() === "cli" ? askAnthropicCli({ call, system, user, schema, search, effort, images }) : askAnthropicApi({ call, system, user, schema, search, effort, images });
}
