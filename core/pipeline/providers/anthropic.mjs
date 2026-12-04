// Anthropic, the provider Vedee has always used (docs/plan/providers.md): access "subscription" through the Claude Code
// CLI in headless mode (`claude -p`), access "api" through the Anthropic SDK. Moved here unchanged from llm.mjs so
// that every provider is an adapter of the same shape: `(request, { model }) → { text, data, urls, usage }`.
/* global process, setTimeout, clearTimeout */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { commandLine } from "../command.mjs";
import { LlmError } from "./errors.mjs";
import { modelFor } from "./registry.mjs";

// The text model comes from the registry, the one place model names live; VEDEE_MODEL overrides it.
const apiModel = () => process.env.VEDEE_MODEL || modelFor("anthropic", "text");
let client;
const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

/** Headless Claude Code: one `claude -p` process per call, prompt on stdin, events as JSON lines on stdout. */
export function askAnthropicCli({ call, system, user, schema, search = 0, effort = "medium", images = [] }, { model = process.env.VEDEE_MODEL } = {}) {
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
    ...(model ? ["--model", model] : []),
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
export async function askAnthropicApi({ call, system, user, schema, search = 0, effort = "medium", images = [] }, { model = apiModel() } = {}) {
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
          model,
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
