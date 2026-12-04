/* global console */
// `vedee answer`: the host hands in its answer to one ticket (provider `host`, docs/plan/host-mode.md 6.3). The answer is
// checked against the ticket's schema before anything is written (core/pipeline/host/host.mjs); the next `vedee run`
// replays it.
import fs from "node:fs";
import path from "node:path";
import { WORKSPACE } from "../pipeline/paths.mjs";
import { AnswerRejected, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { recordSubmission, SUBMISSION_VERSION } from "../pipeline/providers/ledger.mjs";
import { CALL_ROLES } from "../pipeline/providers/route-ask.mjs";
import { fail, load } from "./context.mjs";

/**
 * An answer file as `writeAnswer` takes it: for a ticket with a schema, the JSON it asks for; without one, plain text,
 * or JSON `{ "text": "…", "urls": ["…"] }` when the ask searched (the pages the host opened).
 * @returns {{ text?: string, data?: object, urls?: string[] | null } | { problem: string }}
 */
export const readAnswerFile = (ticket, raw) => {
  if (ticket.schema) {
    try {
      return { data: JSON.parse(raw) };
    } catch (e) {
      return { problem: `the answer is not JSON: ${e.message}` };
    }
  }
  const text = raw.trim();
  // A search ask must name the pages it opened ({ text, urls }); plain text gives none, and writeAnswer refuses it.
  if (!text.startsWith("{")) return { text, urls: null };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { text, urls: null };
  }
  if (typeof parsed.text !== "string") return { problem: 'a JSON answer to an ask without a schema needs "text"' };
  if (parsed.urls !== undefined && !(Array.isArray(parsed.urls) && parsed.urls.every((u) => typeof u === "string" && /^https?:\/\//.test(u)))) return { problem: '"urls" must be a list of http(s) addresses' };
  return { text: parsed.text, urls: parsed.urls ?? null, version: parsed.version };
};

export const answerCommands = {
  /**
   * `vedee answer <project> <ticket> <file> --provider <name> --model <name>`. Subagents may hand in answers side by
   * side: each writes only its own file, so this command does not take the project's lock.
   */
  answer(id, ticketId, file, ...flags) {
    const usage = "usage: vedee answer <project> <ticket> <file> --provider <name> --model <name>";
    if ([id, ticketId, file].some((a) => !a || a.startsWith("--"))) fail(usage);
    const flag = (name) => {
      const v = flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined;
      if (!v || v.startsWith("--")) fail(`${name} is required. ${usage}`);
      return v;
    };
    const provider = flag("--provider");
    const model = flag("--model");
    const { dir } = load(id);
    const work = path.join(dir, "work");
    const waiting = pendingTickets(work);
    const ticket = waiting.find((t) => t.id === ticketId);
    if (!ticket) fail(`${id} has no ticket "${ticketId}" waiting${waiting.length ? `; waiting: ${waiting.map((t) => t.id).join(", ")}` : "; none is (vedee run makes them)"}`);
    if (!fs.existsSync(file)) fail(`no file ${file}`);
    const answer = readAnswerFile(ticket, fs.readFileSync(file, "utf8"));
    if (answer.problem) fail(`the answer to ${ticketId} (${ticket.call}) was not taken; nothing was written: ${answer.problem}${ticket.expects ? `. It expects ${ticket.expects}` : ""}`);
    try {
      writeAnswer(work, ticketId, { ...answer, provider, model });
    } catch (e) {
      if (e instanceof AnswerRejected) fail(`the answer to ${ticketId} (${ticket.call}) was not taken; nothing was written: ${e.message}${ticket.expects ? `. It expects ${ticket.expects}` : ""}`);
      throw e;
    }
    // The ledger (work/asks.json): this answer, as a submission v1. A host's provider and model are its own claim.
    const known = CALL_ROLES[ticket.call] ?? { role: "maker", item: ticket.call };
    recordSubmission(work, {
      version: SUBMISSION_VERSION,
      order: ticket.order?.id ?? null,
      project: id,
      item: ticket.item ?? known.item,
      agent: ticket.agent ?? null,
      role: ticket.role ?? known.role,
      by: { provider, access: null, model, declared: true },
      via: "answer",
      files: [],
      promptHash: ticket.fingerprint,
      usage: { input: 0, output: 0, searches: 0 },
      // No `check`: the phase's machine check runs after the answer is taken, so nothing is claimed here.
      at: new Date().toISOString(),
      call: ticket.call,
      ...(ticket.phase ? { phase: ticket.phase } : {}),
    });
    const left = pendingTickets(work).length;
    console.log(`${id}: answer to ${ticketId} (${ticket.call}) taken from ${provider}/${model}${left ? `; ${left} ticket(s) still waiting` : `; then: vedee run ${id}`}`);
    console.log(`  kept in ${path.relative(WORKSPACE, path.join(work, "answers"))}`);
  },
};
