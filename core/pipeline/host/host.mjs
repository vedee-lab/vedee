// Provider `host` (docs/plan/host-mode.md 6.3): an agent that drives Vedee answers each `ask` itself.
//
// An ask becomes a ticket file, `<work>/asks/<id>.json`. The id is the call name plus the fingerprint of everything
// the answer depends on (system, user, schema, search, effort, images), so:
//   - an answer is found again when the same ask comes back (replay), whatever else changed in the project;
//   - an old answer to a prompt that has since changed has another id, so it is never used: the ask gets a new
//     ticket and nothing is reported as an error.
// Answers are `<work>/answers/<id>.json`. The `vedee` commands (`answer`, `next`, `run`) are wired to this by the CLI.
/* global process */
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Ajv from "ajv";
import { fingerprintBytes } from "../bytes.mjs";

/** The ask has no answer yet; a ticket is waiting for the host. */
export class HostWaiting extends Error {
  constructor(ticket) {
    super(`${ticket.call}: waiting for the host to answer ticket ${ticket.id}`);
    this.ticket = ticket;
  }
}
/** An answer the host handed in was refused. Nothing is written. */
export class AnswerRejected extends Error {}
/** Another vedee command is running on this project. */
export class ProjectBusy extends Error {}

// A ticket id is a call name and 12 hex digits of the fingerprint; anything else could name a file outside work/.
const ID = /^[a-z0-9.-]+-[0-9a-f]{12}$/;
const checkId = (id) => {
  if (typeof id !== "string" || !ID.test(id)) throw new AnswerRejected(`not a ticket id: ${JSON.stringify(id)}`);
  return id;
};

const asksDir = (work) => path.join(work, "asks");
/** Version of the ticket and answer files and of `vedee next --json`. A file without `version` is version 1. */
export const HOST_CONTRACT_VERSION = 1;
const versionOf = (x) => x?.version ?? 1;
const checkVersion = (what, x) => {
  if (versionOf(x) !== HOST_CONTRACT_VERSION) throw new AnswerRejected(`${what} has version ${JSON.stringify(x.version)}; this Vedee reads version ${HOST_CONTRACT_VERSION} only`);
};

const answersDir = (work) => path.join(work, "answers");
const ticketFile = (work, id) => path.join(asksDir(work), `${checkId(id)}.json`);
const answerFile = (work, id) => path.join(answersDir(work), `${checkId(id)}.json`);

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
};
// Written with LF and in one rename, so a reader never sees half a file.
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(tmp, file);
};

/** Fingerprint of an ask: what the answer is a function of. Images count by content, not by path. */
export const askFingerprint = ({ system, user, schema = null, search = 0, effort = "medium", images = [] }) => {
  const h = crypto.createHash("sha256");
  const imageHash = (f) => {
    if (!fs.existsSync(f)) throw new Error(`an image this ask needs is missing: ${f}`);
    return crypto.createHash("sha256").update(fingerprintBytes(f)).digest("hex");
  };
  h.update(JSON.stringify({ system, user, schema, search, effort, images: images.map(imageHash) }));
  return h.digest("hex");
};

export const askId = (call, fingerprint) => `${call.toLowerCase().replace(/[^a-z0-9.-]/g, "-")}-${fingerprint.slice(0, 12)}`;

/** What a ticket tells the host about the shape of the reply; it is not part of the fingerprint. */
export const expectsOf = ({ schema, search = 0 }) =>
  schema ? "JSON that matches `schema`: { data }" : search ? "{ text, urls }: the notes, and the URLs of the pages actually opened (never leave `urls` out)" : "{ text }";

/**
 * Answer an ask from the host, or leave a ticket and throw HostWaiting.
 * @returns {{ text: string, data: object|null, urls: string[]|null, usage: object }}
 */
export function hostAsk({ call, system, user, schema, search = 0, effort = "medium", images = [], agent, role, phase, item, order }, work) {
  const fingerprint = askFingerprint({ system, user, schema, search, effort, images });
  const id = askId(call, fingerprint);
  const answer = readJson(answerFile(work, id));
  if (answer) checkVersion(`the answer to ${id}`, answer);
  if (answer && answer.fingerprint === fingerprint && (!schema || (answer.data !== null && answer.data !== undefined))) {
    return { text: answer.text ?? "", data: schema ? answer.data : null, urls: answer.urls ?? null, usage: { input: 0, output: 0, searches: 0 } };
  }
  // `expects` tells the host the shape of the reply; it is not part of the fingerprint.
  const expects = expectsOf({ schema, search });
  // `agent`, `role`, `phase` and `item` are metadata for the host: they are left out when not given and are never
  // part of the fingerprint.
  const meta = Object.fromEntries(Object.entries({ agent, role, phase, item }).filter(([, v]) => v !== undefined));
  // The work order, when the caller built one, rides along beside the prompt; it is not part of the fingerprint either.
  const ticket = { version: HOST_CONTRACT_VERSION, id, call, ...meta, fingerprint, system, user, schema: schema ?? null, search, effort, images, expects, ...(order ? { order } : {}) };
  if (readJson(ticketFile(work, id))?.fingerprint !== fingerprint) writeJson(ticketFile(work, id), ticket);
  throw new HostWaiting(ticket);
}

const scope = new AsyncLocalStorage();
/** Run `fn` (one phase) with the project's work folder, so phases running side by side in a process never share it. */
export const hostScope = (work, fn) => scope.run({ work }, fn);
/** The work folder of the enclosing hostScope, or null: where the router keeps the project's asks.json. */
export const scopeWork = () => scope.getStore()?.work ?? null;

/** `ask()`'s entry for the host backend: the work folder of the enclosing hostScope, else VEDEE_HOST_DIR. */
export function askHost(request) {
  const work = scope.getStore()?.work ?? process.env.VEDEE_HOST_DIR;
  if (!work) throw new Error("VEDEE_LLM=host needs a work folder: run inside hostScope(work, fn), or set VEDEE_HOST_DIR.");
  return hostAsk(request, work);
}

const allTickets = (work) =>
  fs.existsSync(asksDir(work))
    ? fs
        .readdirSync(asksDir(work))
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => readJson(path.join(asksDir(work), f)))
        .filter((t) => t && ID.test(t.id))
        .map((t) => (checkVersion(`ticket ${t.id}`, t), t))
    : [];
const answered = (work, t) => {
  const a = readJson(answerFile(work, t.id));
  return a?.fingerprint === t.fingerprint && (!t.schema || (a.data !== null && a.data !== undefined));
};

/** Tickets that have no valid answer yet, oldest name first. */
export const pendingTickets = (work) => allTickets(work).filter((t) => !answered(work, t));

/**
 * Remove tickets nobody answered. Call it when a run starts: the run asks again for everything it still needs, so
 * a waiting ticket whose prompt has since changed would otherwise stay listed as work for the host.
 * @returns {string[]} ids removed
 */
export function clearStaleTickets(work) {
  const removed = pendingTickets(work).map((t) => t.id);
  for (const id of removed) fs.rmSync(ticketFile(work, id), { force: true });
  return removed;
}

const ajv = new Ajv({ allErrors: true, strict: false });

/**
 * Record the host's answer to a ticket. The schema is checked here; a wrong answer writes nothing.
 * The provider and model are the host's own claim (docs/plan/host-mode.md 6.4.3), so they are marked as declared.
 */
export function writeAnswer(work, id, { text = "", data = null, urls = null, provider, model, version }) {
  checkVersion(`the answer to ${id}`, { version });
  const ticket = readJson(ticketFile(work, checkId(id)));
  if (!ticket) throw new AnswerRejected(`no ticket ${id}`);
  if (!ticket.schema && !String(text).trim()) throw new AnswerRejected(`${id}: the answer is empty`);
  if (ticket.search && !Array.isArray(urls)) throw new AnswerRejected(`${id}: this ticket asked for web search, so the answer must be { text, urls } with the URLs of the pages opened (an empty list if none)`);
  if (ticket.schema) {
    if (data === null || typeof data !== "object") throw new AnswerRejected(`${id}: the ticket needs JSON that matches its schema`);
    const validate = ajv.compile(ticket.schema);
    if (!validate(data)) throw new AnswerRejected(`${id}: ${ajv.errorsText(validate.errors)}`);
  }
  writeJson(answerFile(work, id), {
    version: HOST_CONTRACT_VERSION,
    id,
    fingerprint: ticket.fingerprint,
    text,
    data: ticket.schema ? data : null,
    urls,
    provider: provider ?? null,
    model: model ?? null,
    declared: true,
    answeredAt: new Date().toISOString(),
  });
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

/**
 * Lock a project for one running command: `<work>/.running` holds pid, machine and command. A second command is
 * refused (ProjectBusy); the lock of a process that has died on this machine is taken over.
 *
 * The file appears complete or not at all (written aside, then hard-linked into place, which fails if it exists),
 * and a stale lock is taken over by renaming it away, which only one process can win.
 *
 * The holder's child processes (`render` runs `vedee layout`) inherit VEDEE_LOCK_TOKEN, the lock's token, and
 * run under the lock instead of being refused by it; their release does nothing.
 * @returns {() => void} release
 */
export function lockProject(work, command) {
  const file = path.join(work, ".running");
  fs.mkdirSync(work, { recursive: true });
  const token = crypto.randomBytes(8).toString("hex");
  const mine = { pid: process.pid, host: os.hostname(), command, since: new Date().toISOString(), token };
  const inherited = process.env.VEDEE_LOCK_TOKEN;
  if (inherited) {
    let holder = null;
    try {
      holder = readJson(file);
    } catch {
      // unreadable: not ours to vouch for
    }
    if (holder?.token === inherited && holder.pid !== process.pid && holder.host === mine.host && alive(holder.pid)) return () => {};
  }
  const aside = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  fs.writeFileSync(aside, `${JSON.stringify(mine)}\n`);
  const busy = (h) => new ProjectBusy(`project is busy: \`${h.command}\` (pid ${h.pid} on ${h.host}) has been running since ${h.since}`);
  const dead = (h) => h.host === mine.host && !alive(h.pid);
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.linkSync(aside, file);
        const before = process.env.VEDEE_LOCK_TOKEN;
        process.env.VEDEE_LOCK_TOKEN = token;
        return () => {
          if (before === undefined) delete process.env.VEDEE_LOCK_TOKEN;
          else process.env.VEDEE_LOCK_TOKEN = before;
          if (readJson(file)?.token === token) fs.rmSync(file, { force: true });
        };
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
      }
      let holder;
      try {
        holder = readJson(file);
      } catch {
        holder = null;
      }
      if (!holder) continue; // gone since, or unreadable: look again
      if (!dead(holder)) throw busy(holder);
      // Take the dead lock out of the way. If what we moved is not the dead holder (another process took over
      // first and its lock is live), put it back and give way.
      const stale = `${file}.stale.${process.pid}`;
      try {
        fs.renameSync(file, stale);
      } catch (e) {
        if (e.code === "ENOENT") continue;
        throw e;
      }
      const moved = readJson(stale);
      if (moved && !dead(moved)) {
        try {
          fs.linkSync(stale, file);
        } catch {
          // someone else already holds a newer lock; ours to drop
        }
        fs.rmSync(stale, { force: true });
        throw busy(moved);
      }
      fs.rmSync(stale, { force: true });
    }
    throw new ProjectBusy("project is busy: could not take the lock");
  } finally {
    fs.rmSync(aside, { force: true });
  }
}
