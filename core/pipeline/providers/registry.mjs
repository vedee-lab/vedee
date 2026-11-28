/* global process */
// The model providers Vedee knows by itself (docs/providers.md, ADR 0008).
//
// A provider is a company whose models Vedee can call. Each is reached in one or two ways (access):
//   subscription  a command line tool the owner installed and logged in to, billed to their plan;
//   api           an HTTP endpoint with a credential read from an environment variable, billed per use.
// What a provider *may* do (`claims`) is not what it does here: only a capability-probe that really ran on this
// machine makes a capability count (probe.mjs). The host-provider (an agent driving Vedee answering through ticket
// files, VEDEE_LLM=host) is added by detect.mjs, not listed here: it is not a company.
//
// Default models live in this one table and nowhere else in code, so a model name that a company retires is fixed
// here or overridden per workspace (`providers[].models` in vedee.tools.json); a probe tells which one works.

/** The capabilities a request can need. */
export const CAPABILITIES = ["text", "structured-output", "vision", "image-generation", "image-edit", "image-reference", "svg-generation", "web-search"];
/** The kinds of output, and the file formats an image may come in. */
export const OUTPUTS = ["text", "json", "svg", "image"];
export const FORMATS = ["png", "jpg", "webp", "svg"];
export const ACCESS = ["subscription", "api"];
export const INTERFACES = ["cli", "http", "host"];

/**
 * For each provider and access: the interface, how it is found, and what it may do.
 *   cli:  `command` and the arguments that print its version (exit 0 means installed). Being logged in is shown
 *         by the text probe, which fails when it is not.
 *   http: `endpoint`, the environment variables that may hold the credential (first set wins), and `auth`, how the
 *         credential is sent.
 */
export const KNOWN_PROVIDERS = {
  anthropic: {
    name: "Anthropic",
    subscription: { interface: "cli", command: "claude", version: ["--version"] },
    api: { interface: "http", endpoint: "https://api.anthropic.com", credential: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"], auth: "anthropic" },
    claims: ["text", "structured-output", "vision", "svg-generation", "web-search"],
    models: { text: "claude-opus-5-5", probe: "claude-haiku-5-5" },
  },
  openai: {
    name: "OpenAI",
    subscription: { interface: "cli", command: "codex", version: ["--version"] },
    api: { interface: "http", endpoint: "https://api.openai.com", credential: ["OPENAI_API_KEY"], auth: "bearer" },
    claims: ["text", "structured-output", "vision", "image-generation", "image-edit", "image-reference", "svg-generation", "web-search"],
    models: { text: "gpt-5", probe: "gpt-5-mini", "image-generation": "gpt-image-1", "image-edit": "gpt-image-1", "image-reference": "gpt-image-1" },
  },
  google: {
    name: "Google",
    subscription: { interface: "cli", command: "gemini", version: ["--version"] },
    api: { interface: "http", endpoint: "https://generativelanguage.googleapis.com", credential: ["GEMINI_API_KEY", "GOOGLE_API_KEY"], auth: "google" },
    claims: ["text", "structured-output", "vision", "image-generation", "image-edit", "image-reference", "svg-generation", "web-search"],
    models: { text: "gemini-2.5-pro", probe: "gemini-2.5-flash", "image-generation": "imagen-4.0-generate-001", "image-edit": "imagen-4.0-generate-001", "image-reference": "imagen-4.0-generate-001" },
  },
  antigravity: {
    name: "Antigravity",
    // No public API: reached only through its command line tool, on the owner's plan.
    subscription: { interface: "cli", command: "agy", version: ["--version"] },
    claims: ["text", "image-generation", "svg-generation"],
    models: {},
  },
};

export const PROVIDERS = Object.keys(KNOWN_PROVIDERS);

/** The way `access` of `provider` is reached, or null when that provider has no such access. */
export const accessOf = (provider, access) => KNOWN_PROVIDERS[provider]?.[access] ?? null;

/** The model a provider uses for a capability: the workspace's choice, else the table's, else its text model. */
export const modelFor = (provider, capability, overrides = {}) => overrides[capability] ?? KNOWN_PROVIDERS[provider]?.models?.[capability] ?? overrides.text ?? KNOWN_PROVIDERS[provider]?.models?.text ?? null;

/** The environment variable that holds a credential for `provider` now, or null. Credentials are never read from files. */
export const credentialOf = (provider, env = process.env) => (accessOf(provider, "api")?.credential ?? []).find((v) => env[v]) ?? null;
