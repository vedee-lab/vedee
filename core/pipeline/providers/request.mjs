/* global Buffer */
// What every provider adapter shares (docs/plan/providers.md): the shape of a request and of its response, images as
// base64, and the prompt line that bounds web searches. A request is what `ask()` receives:
//   { call, system, user, schema?, search?, effort?, images? }
// and a response is what it returns:
//   { text, data, urls, usage: { input, output, searches } }
// so a phase never knows which provider answered.
import fs from "node:fs";
import path from "node:path";

const MEDIA = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/** An image file as { mediaType, data } with data in base64. */
export const imagePart = (file) => ({ mediaType: MEDIA[path.extname(file).toLowerCase()] ?? "image/png", data: fs.readFileSync(file).toString("base64") });

/** The effort levels Vedee uses, mapped onto those a provider knows (most have no "xhigh"). */
export const effortOf = (effort, levels = ["low", "medium", "high"]) => (levels.includes(effort) ? effort : effort === "xhigh" ? levels.at(-1) : "medium");

/** Said with a searching request, since not every provider caps searches itself (llm.mjs does the same for the CLI). */
export const searchLine = (n) => `Use web search, and open the pages that matter instead of relying on result snippets. Keep it to about ${n} searches.`;

/** A reply that should be JSON, parsed, or an error naming the call. */
export const parseJson = (call, text, Err) => {
  try {
    return JSON.parse(text);
  } catch {
    throw new Err(`${call}: reply was not valid JSON.`, { kind: "reply" });
  }
};

/** A 16×16 PNG of one red: the vision probe asks which colour it is. */
export const PROBE_RED_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGO4oCBFEmIY1TCqYfhqAAAg+AoQAHVwJwAAAABJRU5ErkJggg==", "base64");
