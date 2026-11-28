// A stand-in host for tests and CI: answers every waiting ticket from canned replies, the same files
// VEDEE_LLM_FIXTURES uses (`<call>.json`, see core/pipeline/test-fixtures).
import fs from "node:fs";
import path from "node:path";
import { pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";

/** Answer all waiting tickets of a project. @returns {string[]} ids answered */
export function fakeHostAnswer(work, fixtures, { model = "fake-host" } = {}) {
  const done = [];
  for (const t of pendingTickets(work)) {
    const file = path.join(fixtures, `${t.call}.json`);
    const answer = t.schema ? { data: JSON.parse(fs.readFileSync(file, "utf8")) } : { text: "(fixture notes)", urls: t.search ? [] : null };
    writeAnswer(work, t.id, { ...answer, provider: "fake-host", model });
    done.push(t.id);
  }
  return done;
}
