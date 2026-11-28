/* global Buffer */
// Painting: one raster picture from OpenAI or Google, from the `asset` block of a work order (contracts-plan 3.3).
//
//   paint(entry, asset, ctx) -> { bytes, format, model, usage }
//
// `entry` is the registry's way to the provider (provider, models); `asset` carries operation ("generate"|"edit"),
// images[] ({ role: "source"|"reference", item, instruction }), preserve[], composition and output
// ({ aspect, minSide }). `ctx`: { prompt (what to paint), load(image) -> { bytes, mediaType }, env, fetch }. Sources
// and references are found by role in asset.images, never by position. Nothing calls paint() yet: a phase will,
// through the router, once the contracts are in place. No credential is written anywhere (I13).
import { ProviderError, requestJson, requestMultipart } from "./http.mjs";
import { modelFor } from "./registry.mjs";

const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const FORMAT_OF = Object.fromEntries(Object.entries(EXT).map(([m, f]) => [m, f]));

/** The images of an asset by role. An edit needs exactly one source. */
export function imagesOf(asset) {
  const all = asset.images ?? [];
  const sources = all.filter((i) => i.role === "source");
  const references = all.filter((i) => i.role === "reference");
  if (asset.operation === "edit" && sources.length !== 1) throw new ProviderError(`an edit needs exactly one source image, got ${sources.length}`, { kind: "reply" });
  if (asset.operation !== "edit" && sources.length) throw new ProviderError("a source image belongs to an edit, not to a new picture", { kind: "reply" });
  return { sources, references };
}

/** The words sent with the pictures: the order's prompt, what to preserve, the composition, each picture's role. */
export function promptOf(asset, prompt, { sources, references }) {
  const lines = [prompt];
  const said = (list, label) => list.forEach((i, n) => i.instruction && lines.push(`${label}${list.length > 1 ? ` ${n + 1}` : ""}: ${i.instruction}`));
  said(sources, "Source picture");
  said(references, "Reference picture");
  if (asset.preserve?.length) lines.push(`Keep unchanged: ${asset.preserve.join("; ")}.`);
  if (asset.composition) lines.push(`Composition: ${asset.composition}`);
  return lines.filter(Boolean).join("\n");
}

/** The picture size OpenAI is asked for. */
const OPENAI_SIZE = { square: "1024x1024", tall: "1024x1536" };
/** The aspect ratio Google is asked for. */
const GOOGLE_RATIO = { square: "1:1", tall: "2:3" };

const bytesOf = (b64, what) => {
  if (typeof b64 !== "string" || !b64) throw new ProviderError(`${what}: the reply holds no picture.`, { kind: "reply" });
  return Buffer.from(b64, "base64");
};

/** OpenAI: images/generations for a new picture, images/edits (multipart) for an edit or one painted from references. */
async function paintOpenai(entry, asset, ctx, set) {
  const capability = asset.operation === "edit" ? "image-edit" : set.references.length ? "image-reference" : "image-generation";
  const model = modelFor("openai", capability, entry.models ?? {});
  const prompt = promptOf(asset, ctx.prompt, set);
  const common = { model, prompt, size: OPENAI_SIZE[asset.output.aspect], n: 1 };
  let r;
  if (capability === "image-generation") {
    r = await requestJson("openai", "/v1/images/generations", { method: "POST", body: common, env: ctx.env, doFetch: ctx.fetch, timeoutMs: 10 * 60 * 1000 });
  } else {
    const pictures = [...set.sources, ...set.references].map((image, n) => ({ image, loaded: ctx.load(image), n }));
    const files = pictures.map(({ loaded, n }) => ({ name: "image[]", bytes: loaded.bytes, mediaType: loaded.mediaType, filename: `image-${n + 1}.${EXT[loaded.mediaType] ?? "png"}` }));
    r = await requestMultipart("openai", "/v1/images/edits", { fields: common, files, env: ctx.env, doFetch: ctx.fetch, timeoutMs: 10 * 60 * 1000 });
  }
  const item = r.data?.[0];
  return { bytes: bytesOf(item?.b64_json, "openai"), format: r.output_format ?? "png", model, usage: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0, images: 1 } };
}

/** Google: Gemini's generateContent with inline image parts; Imagen (predict) only for a new picture without references. */
async function paintGoogle(entry, asset, ctx, set) {
  const capability = asset.operation === "edit" ? "image-edit" : set.references.length ? "image-reference" : "image-generation";
  const model = modelFor("google", capability, entry.models ?? {});
  const prompt = promptOf(asset, ctx.prompt, set);
  const ratio = GOOGLE_RATIO[asset.output.aspect];
  const imagen = /^imagen/.test(model);
  if (imagen && capability !== "image-generation") throw new ProviderError(`google: ${model} cannot ${capability}; choose a Gemini image model for it`, { kind: "model" });
  if (imagen) {
    const r = await requestJson("google", `/v1beta/models/${encodeURIComponent(model)}:predict`, { method: "POST", body: { instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: ratio } }, env: ctx.env, doFetch: ctx.fetch, timeoutMs: 10 * 60 * 1000 });
    const p = r.predictions?.[0];
    return { bytes: bytesOf(p?.bytesBase64Encoded, "google"), format: FORMAT_OF[p?.mimeType] ?? "png", model, usage: { input: 0, output: 0, images: 1 } };
  }
  const parts = [...set.sources, ...set.references].map((image) => {
    const { bytes, mediaType } = ctx.load(image);
    return { inlineData: { mimeType: mediaType, data: Buffer.from(bytes).toString("base64") } };
  });
  const body = { contents: [{ role: "user", parts: [...parts, { text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: ratio } } };
  const r = await requestJson("google", `/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", body, env: ctx.env, doFetch: ctx.fetch, timeoutMs: 10 * 60 * 1000 });
  const cand = r.candidates?.[0];
  if (!cand) throw new ProviderError(`google: no reply (${r.promptFeedback?.blockReason ?? "no candidate"}).`, { kind: "reply" });
  if (["SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "IMAGE_SAFETY"].includes(cand.finishReason)) throw new ProviderError(`google: the model declined this request (${cand.finishReason}).`, { kind: "reply" });
  const part = (cand.content?.parts ?? []).find((p) => p.inlineData?.data);
  return { bytes: bytesOf(part?.inlineData?.data, "google"), format: FORMAT_OF[part?.inlineData?.mimeType] ?? "png", model, usage: { input: r.usageMetadata?.promptTokenCount ?? 0, output: r.usageMetadata?.candidatesTokenCount ?? 0, images: 1 } };
}

/** One picture painted by `entry`'s provider, or a ProviderError (kind: credential, quota, model, network, reply). */
export async function paint(entry, asset, ctx) {
  if (!["generate", "edit"].includes(asset?.operation)) throw new ProviderError(`paint: operation must be generate or edit, got ${asset?.operation}`, { kind: "reply" });
  if (!OPENAI_SIZE[asset.output?.aspect]) throw new ProviderError(`paint: asset.output.aspect must be square or tall, got ${asset.output?.aspect}`, { kind: "reply" });
  if (typeof ctx?.load !== "function") throw new ProviderError("paint: ctx.load is missing", { kind: "reply" });
  if (!ctx?.prompt) throw new ProviderError("paint: ctx.prompt is empty", { kind: "reply" });
  const set = imagesOf(asset);
  if (entry.provider === "openai") return paintOpenai(entry, asset, ctx, set);
  if (entry.provider === "google") return paintGoogle(entry, asset, ctx, set);
  throw new ProviderError(`paint: ${entry.provider} has no image adapter`, { kind: "model" });
}
