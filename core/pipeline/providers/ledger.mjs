// The ledger of a project: work/asks.json, one `submission` v1 (core/schemas/submission.schema.json) for every piece
// of work handed in, by whichever way: an ask() result (via the router), `vedee answer`, `vedee submit`. Nothing else
// keeps a separate list of orders or submissions (docs/contracts-plan.md 3.6). The router reads from it who made
// which item and how much of the API budget was used. Entries written before submissions had a shape (no `version`)
// are still read (invariant I9).
import Ajv from "ajv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SUBMISSION_VERSION = 1;
const schema = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../schemas/submission.schema.json"), "utf8"));
const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);

/** The problems of a submission against its schema, as sentences; empty when it is valid. */
export const submissionProblems = (submission) => (validate(submission) ? [] : validate.errors.map((e) => `submission${e.instancePath}: ${e.message}`));

const asksFile = (work) => path.join(work, "asks.json");
/** The project's ledger: { version, asks: [...] }. */
export const readAsks = (work) => {
  if (!work) return { version: 1, asks: [] };
  try {
    const a = JSON.parse(fs.readFileSync(asksFile(work), "utf8"));
    return Array.isArray(a.asks) ? a : { version: 1, asks: [] };
  } catch {
    return { version: 1, asks: [] };
  }
};

/** The project id a work folder belongs to (projects/<id>/work). */
export const projectOfWork = (work) => path.basename(path.dirname(path.resolve(work)));

/**
 * Appends a submission to the ledger. A submission that breaks its schema is not written: it is a fault in whoever
 * built it, and is reported rather than left to mislead the router.
 */
export function appendSubmission(work, submission) {
  if (!work) return;
  const problems = submissionProblems(submission);
  if (problems.length) throw new Error(`a submission was not recorded, it breaks its schema: ${problems.join("; ")}`);
  fs.mkdirSync(work, { recursive: true });
  // Hosts hand answers in side by side, and none of them takes the project's lock: one writer at a time here.
  const lock = path.join(work, "asks.json.lock");
  const until = Date.now() + 5000;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, "wx"));
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      // A lock older than a few seconds belongs to a writer that died.
      if (Date.now() - fs.statSync(lock).mtimeMs > 10000) fs.rmSync(lock, { force: true });
      else if (Date.now() > until) throw new Error(`work/asks.json is locked by another writer (${lock})`);
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
  try {
    const all = readAsks(work);
    all.asks.push(submission);
    fs.writeFileSync(asksFile(work), JSON.stringify(all, null, 2) + "\n");
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/**
 * What the router needs from the ledger: the provider that last made each item, and the API tokens used. Reads both
 * the submissions (`by.provider`, `by.access`) and the older entries (`provider`, `access` at the top).
 */
export function historyOf(record) {
  const makers = {};
  let apiTokens = 0;
  for (const a of record.asks) {
    const provider = a.by?.provider ?? a.provider;
    const access = a.by?.access ?? a.access;
    if (a.role === "maker" && provider) makers[a.item] = provider;
    if (access === "api") apiTokens += (a.usage?.input ?? 0) + (a.usage?.output ?? 0);
  }
  return { makers, apiTokens };
}
