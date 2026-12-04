// OpenAI over its HTTP API (Responses API), access "api" (docs/plan/providers.md). The request and response have the
// same shape as `ask()` (request.mjs). Web search is the built-in `web_search` tool; the pages it used come back
// as `url_citation` annotations on the reply. A JSON schema is given as a non-strict `json_schema` format, since
// Vedee's schemas do not all meet the strict subset.
import { ProviderError, requestJson } from "./http.mjs";
import { effortOf, imagePart, parseJson, searchLine } from "./request.mjs";
import { modelFor } from "./registry.mjs";

/** The body of one Responses API call for a Vedee request. */
export function openaiBody({ system, user, schema, search = 0, effort = "medium", images = [] }, model) {
  const content = [
    ...images.map((f) => {
      const { mediaType, data } = imagePart(f);
      return { type: "input_image", image_url: `data:${mediaType};base64,${data}` };
    }),
    { type: "input_text", text: search ? `${user}\n\n${searchLine(search)}` : user },
  ];
  return {
    model,
    instructions: system,
    input: [{ role: "user", content }],
    reasoning: { effort: effortOf(effort) },
    ...(schema ? { text: { format: { type: "json_schema", name: "reply", schema, strict: false } } } : {}),
    ...(search ? { tools: [{ type: "web_search" }] } : {}),
  };
}

/** A Responses API reply read into Vedee's response shape. */
export function openaiResponse(call, r, schema) {
  if (r.status === "incomplete") throw new ProviderError(`${call}: reply was cut off (${r.incomplete_details?.reason ?? "incomplete"}).`, { kind: "reply" });
  const items = r.output ?? [];
  const parts = items.flatMap((m) => (m.type === "message" ? (m.content ?? []) : []));
  const refusal = parts.find((p) => p.type === "refusal");
  if (refusal) throw new ProviderError(`${call}: the model declined this request (${String(refusal.refusal).slice(0, 200)}).`, { kind: "reply" });
  const text = parts.filter((p) => p.type === "output_text").map((p) => p.text).join("");
  const urls = new Set(parts.flatMap((p) => (p.annotations ?? []).filter((a) => a.type === "url_citation" && a.url).map((a) => a.url)));
  return {
    text,
    data: schema ? parseJson(call, text, ProviderError) : null,
    urls: [...urls],
    usage: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0, searches: items.filter((i) => i.type === "web_search_call").length },
  };
}

/** One Vedee request answered by OpenAI. `o`: { model, models, env, fetch }. */
export async function askOpenai(request, o = {}) {
  const capability = request.schema ? "structured-output" : "text";
  const model = o.model ?? modelFor("openai", capability, o.models ?? {});
  const r = await requestJson("openai", "/v1/responses", { method: "POST", body: openaiBody(request, model), env: o.env, doFetch: o.fetch, timeoutMs: 20 * 60 * 1000 });
  return openaiResponse(request.call, r, request.schema);
}
