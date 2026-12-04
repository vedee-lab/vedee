/* global fetch, AbortSignal */
// Google over its HTTP API (Gemini `generateContent`), access "api" (docs/plan/providers.md). The request and response
// have the same shape as `ask()` (request.mjs). Web search is the `google_search` tool (grounding); the pages it
// used come back in `groundingMetadata`, as redirect links that are resolved to the page they lead to, so a source
// in research is the page itself. A JSON schema is given as `responseJsonSchema`.
import { ProviderError, requestJson } from "./http.mjs";
import { imagePart, parseJson, searchLine } from "./request.mjs";
import { modelFor } from "./registry.mjs";

/** The body of one generateContent call for a Vedee request. */
export function googleBody({ system, user, schema, search = 0, images = [] }) {
  const parts = [
    ...images.map((f) => {
      const { mediaType, data } = imagePart(f);
      return { inlineData: { mimeType: mediaType, data } };
    }),
    { text: search ? `${user}\n\n${searchLine(search)}` : user },
  ];
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    ...(schema ? { generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema } } : {}),
    ...(search ? { tools: [{ google_search: {} }] } : {}),
  };
}

const REDIRECT = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;

/** The page a grounding redirect leads to, or the link itself when it cannot be followed. */
export async function resolveGroundingUrl(url, doFetch = fetch) {
  if (!REDIRECT.test(url)) return url;
  try {
    const res = await doFetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(15000) });
    return res.headers?.get?.("location") || url;
  } catch {
    return url;
  }
}

/** A generateContent reply read into Vedee's response shape. */
export async function googleResponse(call, r, schema, doFetch = fetch) {
  const cand = r.candidates?.[0];
  if (!cand) throw new ProviderError(`${call}: no reply (${r.promptFeedback?.blockReason ?? "no candidate"}).`, { kind: "reply" });
  if (cand.finishReason === "MAX_TOKENS") throw new ProviderError(`${call}: reply was cut off at the output limit.`, { kind: "reply" });
  if (["SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST"].includes(cand.finishReason)) throw new ProviderError(`${call}: the model declined this request (${cand.finishReason}).`, { kind: "reply" });
  const text = (cand.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  const meta = cand.groundingMetadata ?? {};
  const links = (meta.groundingChunks ?? []).map((c) => c.web?.uri).filter(Boolean);
  const urls = [...new Set(await Promise.all(links.map((u) => resolveGroundingUrl(u, doFetch))))];
  return {
    text,
    data: schema ? parseJson(call, text, ProviderError) : null,
    urls,
    usage: { input: r.usageMetadata?.promptTokenCount ?? 0, output: r.usageMetadata?.candidatesTokenCount ?? 0, searches: (meta.webSearchQueries ?? []).length },
  };
}

/** One Vedee request answered by Google. `o`: { model, models, env, fetch }. */
export async function askGoogle(request, o = {}) {
  const capability = request.schema ? "structured-output" : "text";
  const model = o.model ?? modelFor("google", capability, o.models ?? {});
  const r = await requestJson("google", `/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", body: googleBody(request), env: o.env, doFetch: o.fetch, timeoutMs: 20 * 60 * 1000 });
  return googleResponse(request.call, r, request.schema, o.fetch);
}
