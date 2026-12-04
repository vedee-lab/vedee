/* global console, process */
// The ledger of a project: work/asks.json, one `submission` v1 (core/schemas/submission.schema.json) for every piece
// of work handed in, by whichever way: an ask() result (via the router), `vedee answer`, `vedee submit`. Nothing else
// keeps a separate list of orders or submissions (docs/archive/contracts-plan.md 3.6). The router reads from it who made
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

/** A lock file older than this is a dead writer's. A writer waits longer than that, so it clears a dead lock instead of failing. */
export const LOCK_DEAD_MS = 10000;
const LOCK_WAIT_MS = LOCK_DEAD_MS + 5000;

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

// On Windows a file another process has open cannot be deleted, renamed over or created again while its deletion is
// pending: the call fails with EPERM, EBUSY or EACCES instead of waiting. None of these is final; they are tried again
// until the time is up, like a lock that is held.
const BUSY = new Set(["EPERM", "EBUSY", "EACCES"]);
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Runs `fn` until it works, retrying while it fails with a BUSY code and `until` has not passed. */
function retrying(fn, until, what) {
  for (;;) {
    try {
      return fn();
    } catch (e) {
      if (!BUSY.has(e.code) || Date.now() > until) throw new Error(`${what}: ${e.code ?? e.message}${e.code ? ` (${e.message})` : ""}`, { cause: e });
      pause(10);
    }
  }
}

/** Takes the ledger's lock, waiting for a writer that holds it and clearing a dead one's. */
function takeLock(lock, waitMs) {
  const until = Date.now() + waitMs;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, "wx"));
      return;
    } catch (e) {
      if (e.code !== "EEXIST" && !BUSY.has(e.code)) throw e;
      if (Date.now() > until)
        throw new Error(e.code === "EEXIST" ? `work/asks.json is locked by another writer (${lock})` : `the ledger lock could not be created (${e.code}: ${lock})`, { cause: e });
      // The writer that held it may let go between our two calls: then the lock is simply free to take again.
      let age = 0;
      try {
        age = Date.now() - fs.statSync(lock).mtimeMs;
      } catch (gone) {
        if (gone.code !== "ENOENT" && !BUSY.has(gone.code)) throw gone;
        pause(10); // never turn round at once: a lock that cannot be created must not spin the processor until the time is up
        continue;
      }
      // A lock older than LOCK_DEAD_MS belongs to a writer that died: clear it, and take it on the next turn.
      if (age > LOCK_DEAD_MS) {
        try {
          fs.rmSync(lock, { force: true });
        } catch (busy) {
          if (!BUSY.has(busy.code)) throw busy;
        }
      } else pause(10);
    }
  }
}

/** The ledger as it is now, read while holding the lock: a file that cannot be read yet is tried again, never taken for empty. */
function readLocked(work, until) {
  const text = retrying(
    () => {
      try {
        return fs.readFileSync(asksFile(work), "utf8");
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
    },
    until,
    "work/asks.json could not be read",
  );
  if (text === null) return { version: 1, asks: [] };
  const all = JSON.parse(text);
  if (!Array.isArray(all.asks)) throw new Error("work/asks.json is not a ledger ({ version, asks: [...] }); it was left as it is");
  return all;
}

/**
 * Appends a submission to the ledger. A submission that breaks its schema is not written: it is a fault in whoever
 * built it, and is reported rather than left to mislead the router. The ledger is written whole to a file of its own
 * and renamed over asks.json, so a reader sees the old ledger or the new one, never half of one.
 */
export function appendSubmission(work, submission, { waitMs = LOCK_WAIT_MS } = {}) {
  if (!work) return;
  const problems = submissionProblems(submission);
  if (problems.length) throw new Error(`a submission was not recorded, it breaks its schema: ${problems.join("; ")}`);
  fs.mkdirSync(work, { recursive: true });
  // Hosts hand answers in side by side, and none of them takes the project's lock: one writer at a time here.
  const lock = path.join(work, "asks.json.lock");
  takeLock(lock, waitMs);
  const until = Date.now() + waitMs;
  const temp = path.join(work, `asks.json.${process.pid}.tmp`);
  try {
    const all = readLocked(work, until);
    all.asks.push(submission);
    fs.writeFileSync(temp, JSON.stringify(all, null, 2) + "\n");
    retrying(() => fs.renameSync(temp, asksFile(work)), until, "work/asks.json could not be replaced");
  } finally {
    // Two tries, not one: the lock is let go even when the temporary file could not be removed.
    try {
      fs.rmSync(temp, { force: true });
    } catch (e) {
      console.error(`vedee: warning: the temporary ledger ${temp} could not be removed (${e.code ?? e.message})`);
    }
    try {
      retrying(() => fs.rmSync(lock, { force: true }), Date.now() + waitMs, "the ledger lock could not be released");
    } catch (e) {
      console.error(`vedee: warning: ${e.message}; it is cleared once it is ${LOCK_DEAD_MS / 1000} s old`);
    }
  }
}

/**
 * What the router needs from the ledger: the provider that last made each item, and the API tokens and pictures used. Reads both
 * the submissions (`by.provider`, `by.access`) and the older entries (`provider`, `access` at the top).
 */
export function historyOf(record) {
  const makers = {};
  let apiTokens = 0;
  let apiImages = 0;
  for (const a of record.asks) {
    const provider = a.by?.provider ?? a.provider;
    const access = a.by?.access ?? a.access;
    if (a.role === "maker" && provider) makers[a.item] = provider;
    if (access === "api") {
      apiTokens += (a.usage?.input ?? 0) + (a.usage?.output ?? 0);
      apiImages += a.usage?.images ?? 0;
    }
  }
  return { makers, apiTokens, apiImages };
}

/**
 * `appendSubmission` for a caller that already has the work in hand: if the ledger cannot be written, that is said
 * loudly on stderr and the work goes on, because a record that is missing must never cost an answer already taken.
 * A submission that breaks its schema is the caller's fault and still throws.
 */
export function recordSubmission(work, submission) {
  const problems = submissionProblems(submission);
  if (problems.length) throw new Error(`a submission was not recorded, it breaks its schema: ${problems.join("; ")}`);
  try {
    appendSubmission(work, submission);
  } catch (e) {
    console.error(`vedee: warning: could not record this ${submission.via} in work/asks.json (${e.message}); the work itself is kept`);
  }
}
