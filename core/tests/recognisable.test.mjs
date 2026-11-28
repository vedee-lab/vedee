/* global process */
// P-RECOG: the director returns a picture a viewer cannot name with the sound off (P1 cơm tấm, 28/11: four identical
// white rectangles stood for pieces of rice). The criterion reaches the director's two reviews and the illustrator's order.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets } from "../pipeline/host/host.mjs";
import { criteriaFor, reviewArt, reviewVideo } from "../pipeline/phases.mjs";
import { makePng } from "./make-png.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

const ARTIST = /Recognisable at the size it is used, with the sound off and without its label/;
const DIRECTOR = /Every important object or illustration is recognisable at a glance with the sound off.*it is a blocker \(fix "art" if the drawing is the problem, "storyboard" if the staging is\).*says what it looks like instead/;

const project = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-recog-"));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: [{ name: "bowl", description: "A bowl.", medium: "vector" }] }));
  return { ws, dir };
};

/** The ticket the first model call of `run` leaves when nothing answers it. */
const ticketOf = async (dir, run) => {
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  try {
    return await hostScope(path.join(dir, "work"), async () => {
      await assert.rejects(run(), HostWaiting);
      return pendingTickets(path.join(dir, "work"))[0];
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};

test("the illustrator's and the director's criteria ask for a picture that can be named with the sound off", () => {
  const { dir } = project();
  assert.ok(criteriaFor(dir, "art").some((c) => ARTIST.test(c)), "the art criteria");
  assert.ok(criteriaFor(dir, "video").some((c) => DIRECTOR.test(c)), "the video criteria");
});

test("review-art and review-video put the criterion to the director", async () => {
  const { ws, dir } = project();
  const sheet = path.join(ws, "sheet.png");
  makePng(sheet, 64, 64, () => "#ffffff");
  const art = await ticketOf(dir, () => reviewArt({ workspace: ws, dir, channel, sheet }));
  assert.equal(art.call, "review-art");
  assert.match(art.user, ARTIST);
  // Another project: the first one's ticket is still waiting for an answer.
  const other = project();
  const video = await ticketOf(other.dir, () => reviewVideo({ workspace: other.ws, dir: other.dir, channel, sheets: [], scenes: [{ id: "s1" }] }));
  assert.equal(video.call, "review-video");
  assert.match(video.user, DIRECTOR);
});
