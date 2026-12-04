// A provider's command line tool answering a plain text request (codex, gemini, agy), access "subscription"
// (docs/plan/providers.md). Only `text` is probed for these tools, so the router never sends them a request that needs a
// schema, a search or an image; if one arrives anyway it is refused here rather than answered badly.
import { ProviderError } from "./http.mjs";
import { CLI_PROMPT, runCli } from "./probe.mjs";

const EMPTY_USAGE = { input: 0, output: 0, searches: 0 };

/** An adapter `(request) → response` for one command line tool. `run` replaces runCli in tests. */
export const cliText =
  (command, run = runCli) =>
  async ({ call, system, user, schema, search = 0, images = [] }) => {
    if (schema || search || images.length) throw new ProviderError(`${call}: ${command} answers plain text only`, { kind: "model" });
    const r = await run(command, CLI_PROMPT[command](`${system}\n\n${user}`), { timeoutMs: 20 * 60 * 1000 });
    const text = r.stdout.trim();
    if (r.code !== 0 || !text) throw new ProviderError(`${call}: ${command} gave no answer${r.code ? ` (exit ${r.code})` : ""}`, { kind: "network" });
    return { text, data: null, urls: null, usage: { ...EMPTY_USAGE } };
  };
