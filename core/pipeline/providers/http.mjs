/* global fetch, AbortSignal, process, FormData, Blob */
// How Vedee sends a request to a provider's HTTP endpoint: the credential header each company expects, and an
// error that says what to fix. The credential is read from the environment at the moment of the call and never
// written anywhere (not in a log, a lock or a work file).
import { accessOf, credentialOf } from "./registry.mjs";

export class ProviderError extends Error {
  /** @param {string} message @param {{status?: number, kind?: "credential"|"quota"|"model"|"network"|"reply"}} [o] */
  constructor(message, { status, kind } = {}) {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

/** The headers that carry the credential for `provider`, from the environment. */
export function authHeaders(provider, env) {
  const api = accessOf(provider, "api");
  const variable = credentialOf(provider, env);
  if (!api || !variable) throw new ProviderError(`${provider}: no credential (set ${(api?.credential ?? []).join(" or ")})`, { kind: "credential" });
  const value = env[variable];
  if (api.auth === "anthropic") return variable === "ANTHROPIC_AUTH_TOKEN" ? { authorization: `Bearer ${value}`, "anthropic-version": "2023-06-01" } : { "x-api-key": value, "anthropic-version": "2023-06-01" };
  if (api.auth === "google") return { "x-goog-api-key": value };
  return { authorization: `Bearer ${value}` };
}

/** `text` with every credential in `env` that this provider accepts removed: an error never echoes one (I13). */
const scrub = (provider, text, env) => {
  let out = String(text);
  for (const v of accessOf(provider, "api")?.credential ?? []) if (env[v] && env[v].length >= 6) out = out.split(env[v]).join("[redacted]");
  return out;
};

/** Sends one prepared request and reads the reply, or throws a ProviderError of the right kind. */
async function send(provider, pathname, { method, headers, body, env, doFetch, timeoutMs }) {
  const api = accessOf(provider, "api");
  let res;
  try {
    res = await doFetch(`${api.endpoint}${pathname}`, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new ProviderError(scrub(provider, `${provider}: could not reach ${api.endpoint}: ${e.message}`, env), { kind: "network" });
  }
  const text = await res.text();
  if (!res.ok) {
    const kind = res.status === 401 || res.status === 403 ? "credential" : res.status === 429 ? "quota" : res.status === 404 ? "model" : undefined;
    // The body of an error names the cause (an unknown model, a disabled API); it never echoes the credential.
    throw new ProviderError(scrub(provider, `${provider}: ${method} ${pathname} returned ${res.status}: ${text.slice(0, 300)}`, env), { status: res.status, kind });
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError(`${provider}: ${pathname} did not return JSON`, { kind: "reply" });
  }
}

/**
 * One JSON request to a provider. `doFetch` replaces the global fetch in tests. Resolves to the parsed reply;
 * rejects with a ProviderError whose `kind` tells a rejected credential, an exhausted quota, an unknown model, a
 * network failure and a reply that is not JSON apart.
 */
export async function requestJson(provider, pathname, { method = "GET", body, env = process.env, doFetch = fetch, timeoutMs = 120000 } = {}) {
  const headers = { ...authHeaders(provider, env), ...(body ? { "content-type": "application/json" } : {}) };
  return send(provider, pathname, { method, headers, body: body ? JSON.stringify(body) : undefined, env, doFetch, timeoutMs });
}

/**
 * One multipart/form-data POST (OpenAI's image edits). `fields` are text parts; `files` are
 * [{ name, bytes, filename, mediaType }]; a field name used twice (`image[]`) is sent twice. The content-type header
 * is left to fetch, which adds the boundary. Errors are the same as requestJson's.
 */
export async function requestMultipart(provider, pathname, { fields = {}, files = [], env = process.env, doFetch = fetch, timeoutMs = 120000 } = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  for (const f of files) form.append(f.name, new Blob([f.bytes], { type: f.mediaType }), f.filename);
  return send(provider, pathname, { method: "POST", headers: authHeaders(provider, env), body: form, env, doFetch, timeoutMs });
}
