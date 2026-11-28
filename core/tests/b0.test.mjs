/* global process */
// P3 (B0): a returned illustration is corrected on its old drawing, the director's verdict is asked again when it
// contradicts itself, art() and reviewArt share one order list, and one function words the raster order.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { art, artFingerprint, artStyleOf, direction, orderedArt, rasterItems, rasterOrderPrompt, rasterPrompt, rasterOrders, reviewVideo } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><circle cx="200" cy="200" r="${n}" fill="#c0392b" stroke="#2b2118" stroke-width="6"/></svg>`;

/** A project whose scene shows three illustrations side by side, all drawn already. */
const project = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-b0-"));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "art"), { recursive: true });
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  const names = ["bowl", "chopsticks", "spoon"];
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: names.map((name) => ({ name, description: `A ${name}.`, medium: "vector" })) }));
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify({ scenes: [{ id: "s1", type: "versus", beats: ["b1"], props: { left: { art: "bowl" }, right: { art: "chopsticks" }, items: [{ art: "spoon" }] } }] }));
  names.forEach((n, i) => fs.writeFileSync(path.join(dir, "art", `${n}.svg`), svg(100 + i)));
  return { ws, dir };
};

/** The items of the first art ticket, and the whole prompt. */
const firstTicket = async (ws, dir, notes) => {
  const work = path.join(dir, "work");
  const before = { llm: process.env.VEDEE_LLM, fx: process.env.VEDEE_LLM_FIXTURES };
  process.env.VEDEE_LLM = "host";
  delete process.env.VEDEE_LLM_FIXTURES;
  try {
    await assert.rejects(hostScope(work, () => art({ workspace: ws, dir, channel, notes })), HostWaiting);
    const [ticket] = pendingTickets(work);
    const json = ticket.user.slice(ticket.user.indexOf("\n[\n"));
    return { user: ticket.user, items: JSON.parse(json.slice(0, json.lastIndexOf("\n]") + 2)) };
  } finally {
    for (const [k, v] of [["VEDEE_LLM", before.llm], ["VEDEE_LLM_FIXTURES", before.fx]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
};

test("B0a: a returned drawing goes back with its old SVG, the note and the other drawings of its scene", async () => {
  const { ws, dir } = project();
  const { user, items } = await firstTicket(ws, dir, { bowl: "Make the rim thinner" });
  const bowl = items.find((i) => i.name === "bowl");
  assert.match(bowl.directorNote, /Make the rim thinner/);
  assert.ok(bowl.current.startsWith("<svg") && bowl.current.includes('r="100"'), "the old drawing, cleaned");
  assert.deepEqual(bowl.references.map((r) => r.name), ["chopsticks", "spoon"]);
  assert.match(user, /Do not draw them again from nothing/);
  // An item that was not returned is exactly what it was.
  for (const n of ["chopsticks", "spoon"]) {
    const item = items.find((i) => i.name === n);
    assert.equal("current" in item || "references" in item || "directorNote" in item, false);
  }
});

test("B0a: at most two references, and none that were returned too", async () => {
  const { ws, dir } = project();
  const { items } = await firstTicket(ws, dir, { bowl: "Thinner rim", spoon: "Longer handle" });
  assert.deepEqual(items.find((i) => i.name === "bowl").references.map((r) => r.name), ["chopsticks"]);
  assert.ok(items.find((i) => i.name === "spoon").current);
});

test("B0a: with nothing returned the prompt has no word of it", async () => {
  const { ws, dir } = project();
  const { user, items } = await firstTicket(ws, dir, {});
  assert.doesNotMatch(user, /Do not draw them again from nothing|"current"|"references"/);
  assert.equal(items.length, 3);
});

test("orderedArt: the brief's illustrations, then each backdrop, then the tile", () => {
  const { dir } = project();
  fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify({
    concept: "c", differs: "d", artStyle: "flat", music: "m", sound: "s", voice: "v",
    palette: { paper: "#f4ecd8", paperDark: "#e4d8bc", card: "#fffaf0", ink: "#2b2118", red: "#c0392b", green: "#4f7a4a", blue: "#3b6ea5", tan: "#b89b72" },
    background: { texture: "Faint lines.", ambience: "market", ambienceAmount: 0.3 },
    backdrops: [{ name: "market", chapters: ["c1"], description: "Stalls." }],
    motion: {}, acceptance: {},
  }));
  assert.deepEqual(orderedArt(dir).map((a) => a.name), ["bowl", "chopsticks", "spoon", "backdrop-market", "background-tile"]);
});

test("the director's verdict: a blocker with fix none is asked again once, with the contradiction named", async () => {
  const { ws, dir } = project();
  const work = path.join(dir, "work");
  const before = { llm: process.env.VEDEE_LLM, fx: process.env.VEDEE_LLM_FIXTURES };
  process.env.VEDEE_LLM = "host";
  delete process.env.VEDEE_LLM_FIXTURES;
  const run = () => hostScope(work, () => reviewVideo({ workspace: ws, dir, channel, sheets: [], scenes: [{ id: "s1" }] }));
  const answer = (data) => {
    const [t] = pendingTickets(work);
    writeAnswer(work, t.id, { data, provider: "t", model: "t" });
    return t;
  };
  try {
    fs.writeFileSync(path.join(dir, "4-script.json"), JSON.stringify({ title: "t", chapters: [] }));
    await assert.rejects(run(), HostWaiting);
    const first = answer({ summary: "x", scenes: [{ id: "s1", ok: false, severity: "blocker", fix: "none", note: "the label is cut off" }], cover: "s1" });
    assert.doesNotMatch(first.user, /contradicts itself/);
    await assert.rejects(run(), HostWaiting);
    const second = pendingTickets(work)[0];
    assert.match(second.user, /contradicts itself/);
    assert.match(second.user, /s1: the label is cut off/);
    answer({ summary: "x", scenes: [{ id: "s1", ok: false, severity: "blocker", fix: "storyboard", note: "shorten the label" }], cover: "s1" });
    const r = await run();
    assert.equal(r.scenes[0].fix, "storyboard");
  } finally {
    for (const [k, v] of [["VEDEE_LLM", before.llm], ["VEDEE_LLM_FIXTURES", before.fx]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("raster: the order's prompt and the one submit hashes are one function, with the director's note", () => {
  const { dir } = project();
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: [{ name: "bowl", description: "A bowl.", medium: "raster" }] }));
  const [item] = rasterItems(dir, channel);
  const { style, paper } = artStyleOf(dir, channel);
  assert.equal(rasterOrderPrompt(item), rasterPrompt("A bowl.", style, paper));
  const asked = { bowl: { fingerprint: item.fingerprint, askedAt: "2026-11-28T00:00:00Z", note: "Clearer broth" } };
  assert.equal(rasterOrderPrompt(item, asked), rasterPrompt("A bowl.", style, paper, "Clearer broth"));
  // A note given for an older description does not count.
  assert.equal(rasterOrderPrompt(item, { bowl: { ...asked.bowl, fingerprint: "old" } }), rasterOrderPrompt(item));
  // And the work order a satellite is given carries exactly that prompt.
  fs.writeFileSync(path.join(dir, "work", "image-requests.json"), JSON.stringify(asked));
  const [req] = rasterOrders({ workspace: path.join(ROOT, "core/workspace/template"), dir, project: { id: "p" }, channel, artHashes: {} });
  assert.equal(req.instructions.user, rasterOrderPrompt(item, asked));
  // Where the picture is used goes in the order's asset block, not in its prompt, and the order follows its schema.
  assert.deepEqual(req.asset.usedIn, ["versus scene, about 450px wide"]);
  assert.doesNotMatch(req.instructions.user, /versus scene/);
  const Ajv2019 = createRequire(path.join(ROOT, "package.json"))("ajv/dist/2019.js");
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "core/schemas/work-order.schema.json"), "utf8"));
  delete schema.$id;
  const validate = new Ajv2019({ allErrors: true, strict: false }).compile(schema);
  assert.ok(validate(req), JSON.stringify(validate.errors));
  assert.equal(artFingerprint(artStyleOf(dir, channel).styleHash, "A bowl."), item.fingerprint);
});

test("direction() writes a backdrop name without the prefix, and leaves one without it alone", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-b0-dir-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(dir, { recursive: true });
  const fx = path.join(ROOT, "core/pipeline/test-fixtures");
  fs.copyFileSync(path.join(fx, "script.json"), path.join(dir, "4-script.json"));
  // The director answers with one prefixed name and one plain one.
  const answers = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-b0-fx-"));
  const answer = JSON.parse(fs.readFileSync(path.join(fx, "direction.json"), "utf8"));
  answer.backdrops = [
    { name: "backdrop-x", chapters: ["hook", "c01"], description: "Mái nhà xa" },
    { name: "river", chapters: ["c02"], description: "Dòng sông" },
  ];
  fs.writeFileSync(path.join(answers, "direction.json"), JSON.stringify(answer));
  const before = { llm: process.env.VEDEE_LLM, fx: process.env.VEDEE_LLM_FIXTURES };
  delete process.env.VEDEE_LLM;
  process.env.VEDEE_LLM_FIXTURES = answers;
  try {
    const r = await direction({ workspace: ws, dir, project: { id: "p" }, channel });
    assert.deepEqual(r.problems, []);
    const written = JSON.parse(fs.readFileSync(path.join(dir, "5-direction.json"), "utf8"));
    assert.deepEqual(written.backdrops.map((b) => b.name), ["x", "river"]);
  } finally {
    for (const [k, v] of [["VEDEE_LLM", before.llm], ["VEDEE_LLM_FIXTURES", before.fx]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
