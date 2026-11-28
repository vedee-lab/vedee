// One place where Vedee talks to Claude. Every phase calls ask().
//
// Two backends:
//   cli  the Claude Code CLI in headless mode (`claude -p`), billed to your Claude subscription. Default.
//   api  the Claude API through the Anthropic SDK (ANTHROPIC_API_KEY). For servers without a logged-in CLI.
//   host an agent that drives Vedee answers each ask itself, through ticket files (core/pipeline/host/host.mjs).
// Which one: VEDEE_LLM=cli|api|host forces it; else the workspace's vedee.tools.json may say {"llm": "host"} (or
// "cli", "api"); otherwise the CLI is used when it is installed, then the API when there is a key.
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
/* global process, setTimeout, clearTimeout */
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { commandLine } from "./command.mjs";
import { askHost } from "./host/host.mjs";
import { WORKSPACE } from "./paths.mjs";

const API_MODEL = process.env.VEDEE_MODEL || "claude-opus-5-5";
let client;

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

export class LlmError extends Error {}

/**
 * @param {object} o
 * @param {string} o.call      name of this call, e.g. "angle" or "research.notes" (also the fixture file name)
 * @param {string} o.system
 * @param {string} o.user
 * @param {object} [o.schema]  JSON Schema: the reply is constrained to it and returned parsed as `data`
 * @param {number} [o.search]  max web searches; replies are free text (search and schema are not combined)
 * @param {string[]} [o.images] paths of images the model must look at before answering
 * @param {"low"|"medium"|"high"|"xhigh"} [o.effort]
 */
export async function ask({ call, system, user, schema, search = 0, effort = "medium", images = [] }) {
  // Test mode: replay canned answers so the pipeline can be exercised without the API.
  const fixtures = process.env.VEDEE_LLM_FIXTURES;
  if (fixtures) {
    const usage = { input: 0, output: 0, searches: 0 };
    if (!schema) return { text: "(fixture notes)", data: null, urls: null, usage };
    return { text: "", data: JSON.parse(fs.readFileSync(path.join(fixtures, `${call}.json`), "utf8")), urls: null, usage };
  }

  // Provider `host`: an agent driving Vedee answers through ticket files (core/pipeline/host/host.mjs).
  if (backend() === "host") return askHost({ call, system, user, schema, search, effort, images });

  return backend() === "cli" ? askCli({ call, system, user, schema, search, effort, images }) : askApi({ call, system, user, schema, search, effort, images });
}

/** Headless Claude Code: one `claude -p` process per call, prompt on stdin, events as JSON lines on stdout. */
function askCli({ call, system, user, schema, search, effort, images }) {
  // Images are looked at with the CLI's Read tool, which is allowed only for the folders they are in.
  const tools = search ? "WebSearch,WebFetch" : images.length ? "Read" : "";
  const imageDirs = [...new Set(images.map((f) => path.dirname(f)))];
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--no-session-persistence",
    // Replace Claude Code's own system prompt and tools: this is a plain model call, not a coding session.
    "--system-prompt", system,
    "--tools", tools,
    "--strict-mcp-config",
    "--effort", effort,
    ...(tools ? ["--allowedTools", tools] : []),
    ...imageDirs.flatMap((d) => ["--add-dir", d]),
    ...(schema ? ["--json-schema", JSON.stringify(schema)] : []),
    ...(process.env.VEDEE_MODEL ? ["--model", process.env.VEDEE_MODEL] : []),
  ];
  // The CLI has no cap on searches, so the limit is part of the request.
  const prompt = search
    ? `${user}\n\nUse web search, and open the pages that matter instead of relying on result snippets. Keep it to about ${search} searches.`
    : images.length
      ? `${user}\n\nBefore answering, look at ${images.length === 1 ? "this image" : "each of these images"} with the Read tool:\n${images.map((f) => `- ${f}`).join("\n")}`
      : user;

  return new Promise((resolve, reject) => {
    // A neutral working directory, so no project CLAUDE.md or settings leak into the call.
    const child = spawn(...commandLine("claude", args), { cwd: os.tmpdir(), stdio: ["pipe", "pipe", "pipe"] });
    const timer = setTimeout(() => child.kill(), 20 * 60 * 1000);
    const urls = new Set();
    let searches = 0;
    let result = null;
    let buffer = "";
    let stderr = "";

    const onEvent = (ev) => {
      if (ev.type === "result") result = ev;
      const blocks = ev.message?.content;
      if (!Array.isArray(blocks)) return;
      for (const b of blocks) {
        if (ev.type === "assistant" && b.type === "tool_use") {
          if (b.name === "WebSearch") searches++;
          if (b.name === "WebFetch" && b.input?.url) urls.add(b.input.url);
        }
        // Search results come back as text that embeds a JSON list of { title, url }.
        if (ev.type === "user" && b.type === "tool_result") {
          const body = typeof b.content === "string" ? b.content : JSON.stringify(b.content);
          for (const m of body.matchAll(/\\?"url\\?":\s*\\?"(https?:[^"\\]+)/g)) urls.add(m[1]);
        }
      }
    };

    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      let nl;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        try {
          onEvent(JSON.parse(line));
        } catch {
          // Not a JSON line (a log message): ignore.
        }
      }
    });
    child.stderr.on("data", (c) => (stderr += c));
    child.on("error", (e) => reject(new LlmError(`could not start the Claude CLI: ${e.message}`)));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!result) return reject(new LlmError(`${call}: the Claude CLI ended without a result (exit ${code}). ${stderr.trim().split("\n").pop() ?? ""}`));
      if (result.is_error || result.subtype !== "success") {
        return reject(new LlmError(`${call}: Claude CLI reported ${result.subtype}: ${String(result.result ?? "").slice(0, 300)} (is the CLI logged in? run \`claude\` once)`));
      }
      if (schema && (result.structured_output === undefined || result.structured_output === null)) {
        return reject(new LlmError(`${call}: reply did not match the expected JSON structure.`));
      }
      resolve({
        text: result.result ?? "",
        data: schema ? result.structured_output : null,
        urls: [...urls],
        usage: { input: result.usage?.input_tokens ?? 0, output: result.usage?.output_tokens ?? 0, searches },
      });
    });
    child.stdin.end(prompt);
  });
}

/** Claude API through the Anthropic SDK. */
async function askApi({ call, system, user, schema, search, effort, images }) {
  if (!hasKey()) throw new LlmError("VEDEE_LLM=api needs ANTHROPIC_API_KEY.");
  client ??= new Anthropic();

  const mediaType = (f) => ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" })[path.extname(f).toLowerCase()];
  const content = images.length
    ? [...images.map((f) => ({ type: "image", source: { type: "base64", media_type: mediaType(f), data: fs.readFileSync(f).toString("base64") } })), { type: "text", text: user }]
    : user;
  const messages = [{ role: "user", content }];
  const usage = { input: 0, output: 0, searches: 0 };
  const urls = new Set();
  let text = "";

  try {
    // A turn that runs many searches can pause; sending it back lets the server continue it.
    for (let turn = 0; turn < 10; turn++) {
      const res = await client.beta.messages
        .stream({
          model: API_MODEL,
          max_tokens: 32000,
          // If a safety classifier declines, the API re-runs the request on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          thinking: { type: "adaptive" },
          output_config: { effort, ...(schema ? { format: { type: "json_schema", schema } } : {}) },
          system,
          messages,
          ...(search ? { tools: [{ type: "web_search_20260209", name: "web_search", max_uses: search }] } : {}),
        })
        .finalMessage();

      usage.input += res.usage.input_tokens;
      usage.output += res.usage.output_tokens;
      usage.searches += res.usage.server_tool_use?.web_search_requests ?? 0;
      for (const block of res.content) {
        if (block.type === "text") text += block.text;
        // A failed search carries an error object instead of a list of results.
        if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          for (const r of block.content) if (r.type === "web_search_result") urls.add(r.url);
        }
      }

      if (res.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: res.content });
        continue;
      }
      if (res.stop_reason === "refusal") throw new LlmError(`${call}: the model declined this request (${res.stop_details?.category ?? "no category"}).`);
      if (res.stop_reason === "max_tokens") throw new LlmError(`${call}: reply was cut off at the output limit.`);
      break;
    }
  } catch (e) {
    if (e instanceof LlmError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new LlmError("Claude API rejected the credentials: check ANTHROPIC_API_KEY.");
    if (e instanceof Anthropic.RateLimitError) throw new LlmError(`${call}: rate limited by the Claude API, try again later.`);
    if (e instanceof Anthropic.APIError) throw new LlmError(`${call}: Claude API error ${e.status}: ${e.message}`);
    throw e;
  }

  let data = null;
  if (schema) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new LlmError(`${call}: reply was not valid JSON.`);
    }
  }
  return { text, data, urls: [...urls], usage };
}
