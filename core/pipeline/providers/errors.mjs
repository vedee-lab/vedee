// The error a phase sees when no model could answer an ask: no provider reachable, a refusal, a reply that does
// not fit. Phases and the CLI catch it by this class (re-exported by llm.mjs), whichever provider was asked.
export class LlmError extends Error {}
