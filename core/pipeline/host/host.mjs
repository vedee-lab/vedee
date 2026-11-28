// Provider `host` (docs/host-mode.md 6.3): an agent that drives Vedee answers each `ask` itself.
//
// An ask becomes a ticket file, `<work>/asks/<id>.json`. The id is the call name plus the fingerprint of everything
// the answer depends on (system, user, schema, search, effort, images), so:
//   - an answer is found again when the same ask comes back (replay), whatever else changed in the project;
//   - an old answer to a prompt that has since changed has another id, so it is never used: the ask gets a new
//     ticket and nothing is reported as an error.
// Answers are `<work>/answers/<id>.json`. The `vedee` commands (`answer`, `next`, `run`) are wired to this by the CLI.
/* global process */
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

const asksDir = (work) => path.join(work, "asks");
const answersDir = (work) => path.join(work, "answers");
const ticketFile = (work, id) => path.join(asksDir(work), `${id}.json`);
const answerFile = (work, id) => path.join(answersDir(work), `${id}.json`);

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
  h.update(JSON.stringify({ system, user, schema, search, effort, images: images.map((f) => crypto.createHash("sha256").update(fingerprintBytes(f)).digest("hex")) }));
  return h.digest("hex");
};

export const askId = (call, fingerprint) => `${call.replace(/[^a-z0-9.-]/gi, "-")}-${fingerprint.slice(0, 12)}`;

/**
 * Answer an ask from the host, or leave a ticket and throw HostWaiting.
 * @returns {{ text: string, data: object|null, urls: string[]|null, usage: object }}
 */
export function hostAsk({ call, system, user, schema, search = 0, effort = "medium", images = [] }, work) {
  const fingerprint = askFingerprint({ system, user, schema, search, effort, images });
  const id = askId(call, fingerprint);
  const answer = readJson(answerFile(work, id));
  if (answer && answer.fingerprint === fingerprint) {
    return { text: answer.text ?? "", data: schema ? (answer.data ?? null) : null, urls: answer.urls ?? null, usage: { input: 0, output: 0, searches: 0 } };
  }
  const ticket = { id, call, fingerprint, system, user, schema: schema ?? null, search, effort, images };
  if (readJson(ticketFile(work, id))?.fingerprint !== fingerprint) writeJson(ticketFile(work, id), ticket);
  throw new HostWaiting(ticket);
}

/** `ask()`'s entry for the host backend: the project's work folder comes from VEDEE_HOST_DIR (set by the CLI). */
export function askHost(request) {
  if (!process.env.VEDEE_HOST_DIR) throw new Error("VEDEE_LLM=host needs VEDEE_HOST_DIR, the project's work folder.");
  return hostAsk(request, process.env.VEDEE_HOST_DIR);
}

/** Tickets that have no valid answer yet, oldest name first. */
export function pendingTickets(work) {
  if (!fs.existsSync(asksDir(work))) return [];
  return fs
    .readdirSync(asksDir(work))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => readJson(path.join(asksDir(work), f)))
    .filter((t) => t && readJson(answerFile(work, t.id))?.fingerprint !== t.fingerprint);
}

const ajv = new Ajv({ allErrors: true, strict: false });

/**
 * Record the host's answer to a ticket. The schema is checked here; a wrong answer writes nothing.
 * The provider and model are the host's own claim (docs/host-mode.md 6.4.3), so they are marked as declared.
 */
export function writeAnswer(work, id, { text = "", data = null, urls = null, provider, model }) {
  const ticket = readJson(ticketFile(work, id));
  if (!ticket) throw new AnswerRejected(`no ticket ${id}`);
  if (ticket.schema) {
    if (data === null || typeof data !== "object") throw new AnswerRejected(`${id}: the ticket needs JSON that matches its schema`);
    const validate = ajv.compile(ticket.schema);
    if (!validate(data)) throw new AnswerRejected(`${id}: ${ajv.errorsText(validate.errors)}`);
  }
  writeJson(answerFile(work, id), {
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
 * @returns {() => void} release
 */
export function lockProject(work, command) {
  const file = path.join(work, ".running");
  fs.mkdirSync(work, { recursive: true });
  const mine = { pid: process.pid, host: os.hostname(), command, since: new Date().toISOString() };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(file, `${JSON.stringify(mine)}\n`, { flag: "wx" });
      return () => {
        if (readJson(file)?.pid === process.pid) fs.rmSync(file, { force: true });
      };
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    let holder;
    try {
      holder = readJson(file);
    } catch {
      holder = null; // unreadable: a lock being written or damaged
    }
    if (holder && (holder.host !== mine.host || alive(holder.pid))) {
      throw new ProjectBusy(`project is busy: \`${holder.command}\` (pid ${holder.pid} on ${holder.host}) has been running since ${holder.since}`);
    }
    fs.rmSync(file, { force: true });
  }
  throw new ProjectBusy("project is busy: could not take the lock");
}
