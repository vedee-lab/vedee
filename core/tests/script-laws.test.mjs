/* global process */
// P-LAWS: the laws that apply to "script" (the base ones and the channel's own) reach the writer's prompt (first
// draft and rewrite) and the editor's review of it, the way every other phase's laws reach it (lawsFor).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope } from "../pipeline/host/host.mjs";
import { artifactPath, reviewScript, script } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));

/** A workspace whose channel has one law of its own that applies to the script, and a project with the script's inputs. */
const setup = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-script-laws-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const lawsFile = path.join(ws, "channels/example/laws.json");
  const own = JSON.parse(fs.readFileSync(lawsFile, "utf8"));
  own.laws.push({ id: "L-199", rule: "Không nhắc tên thương hiệu trong lời đọc.", why: "Thử nghiệm.", applies: ["script"], check: null, origin: "test" });
  fs.writeFileSync(lawsFile, JSON.stringify(own));
  const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ws, "channels/example/channel.json"), "utf8")));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  const angle = fixture("angle");
  for (const [phase, name] of [["brief", "brief"], ["angle", "angle"], ["research", "research"], ["script", "script"]]) fs.writeFileSync(artifactPath(dir, phase), JSON.stringify(fixture(name)));
  return { ws, dir, channel, project: { decisions: { angle: angle.angles[0].id } } };
};

/** The ticket a phase's first model call leaves when nothing answers it. */
const firstAsk = async (dir, run) => {
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  try {
    return await hostScope(path.join(dir, "work"), async () => {
      try {
        await run();
      } catch (e) {
        if (e instanceof HostWaiting) return e.ticket;
        throw e;
      }
      throw new Error("the phase asked nothing");
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};

const LAWS = [/\[L-004\]/, /\[L-010\]/, /\[L-199\]/];

test("the writer's first draft and its rewrite are told the laws that apply to the script", async () => {
  const { ws, dir, channel, project } = setup();
  const first = await firstAsk(dir, () => script({ workspace: ws, dir, project, channel }));
  for (const law of LAWS) assert.match(first.user, law);
  const rewrite = await firstAsk(dir, () => script({ workspace: ws, dir, project, channel, notes: ["c01-b1: viết lại"] }));
  for (const law of LAWS) assert.match(rewrite.user, law);
});

test("the editor reviewing the script is told the laws that apply to it", async () => {
  const { ws, dir, channel } = setup();
  const ticket = await firstAsk(dir, () => reviewScript({ workspace: ws, dir, channel }));
  assert.equal(ticket.call, "review-script");
  for (const law of LAWS) assert.match(ticket.user, law);
});
