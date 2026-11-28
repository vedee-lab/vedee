/* global process */
// P7: one helper runs make, check and redo for script, direction, storyboard, art and sound (brief P7). The number of
// attempts is as it was: script, art and sound redo once; direction and storyboard twice. The redo asks carry the
// problems in the words they always had.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { art, checkSvg, direction, makeChecked, script, sound, storyboard } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

/** Drives makeChecked with a maker whose first `failures` attempts fail the check; returns how many attempts were made. */
const attempts = async (redo, failures) => {
  let made = 0;
  const seen = [];
  const r = await makeChecked({
    redo,
    make: async (again) => {
      made++;
      seen.push(again);
      return { n: made, usage: { input: 1, output: 2, searches: 0 } };
    },
    check: (out) => (out.n <= failures ? [`problem ${out.n}`] : []),
  });
  return { made, seen, r };
};

test("makeChecked: no redo when the first attempt passes", async () => {
  const { made, r } = await attempts(2, 0);
  assert.equal(made, 1);
  assert.deepEqual(r.problems, []);
});

test("makeChecked: a redo is handed the last attempt and its problems, and ends when the check passes", async () => {
  const { made, seen, r } = await attempts(2, 1);
  assert.equal(made, 2);
  assert.equal(seen[0], null);
  assert.deepEqual(seen[1], { previous: { n: 1, usage: { input: 1, output: 2, searches: 0 } }, problems: ["problem 1"] });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.usage, { input: 2, output: 4, searches: 0 });
});

test("makeChecked: it stops after `redo` redos and reports what the last check found (script, art, sound: 1; direction, storyboard: 2)", async () => {
  for (const redo of [1, 2]) {
    const { made, r } = await attempts(redo, 99);
    assert.equal(made, 1 + redo);
    assert.deepEqual(r.problems, [`problem ${1 + redo}`]);
  }
});

test("makeChecked: `again` can keep going on something other than problems", async () => {
  let left = 2;
  const r = await makeChecked({ redo: 1, again: () => left > 0, make: async () => ({ usage: { input: 0, output: 0, searches: 0 } }), check: () => (left--, []) });
  assert.equal(left, 0, "two attempts: the first left something undone, the redo ran");
  assert.deepEqual(r.problems, []);
});

/** The first ask of `run` is answered with `answer`; returns the ticket of the redo that follows. */
const redoTicket = async (dir, run, answer) => {
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  try {
    return await hostScope(work, async () => {
      await assert.rejects(run(), HostWaiting);
      const [first] = pendingTickets(work);
      writeAnswer(work, first.id, { data: answer, provider: "t", model: "t" });
      await assert.rejects(run(), HostWaiting);
      const redo = pendingTickets(work).find((t) => t.id !== first.id);
      return { first, redo };
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};

test("sound: a first answer that fails the check is redone once, in the same words as before", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mc-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  fs.copyFileSync(path.join(FIX, "direction.json"), path.join(dir, "5-direction.json"));
  const good = fixture("sound");
  const bad = { ...good, music: { ...good.music, tempo: 200 } };
  const { first, redo } = await redoTicket(dir, () => sound({ workspace: ws, dir, channel }), bad);
  assert.equal(redo.user, `${first.user}\n\nYour previous answer:\n${JSON.stringify(bad)}\n\nFix these problems and return both parts in full:\n- tempo 200 is outside 60–132`);
});

test("sound: a redo that is still wrong is not asked a third time", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mc-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  fs.copyFileSync(path.join(FIX, "direction.json"), path.join(dir, "5-direction.json"));
  const good = fixture("sound");
  const bad = { ...good, music: { ...good.music, tempo: 200 } };
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  try {
    await hostScope(work, async () => {
      for (let i = 0; i < 2; i++) {
        await assert.rejects(sound({ workspace: ws, dir, channel }), HostWaiting);
        const [t] = pendingTickets(work);
        writeAnswer(work, t.id, { data: bad, provider: "t", model: "t" });
      }
      const r = await sound({ workspace: ws, dir, channel });
      assert.match(r.problems.join(), /tempo 200/, "what the last check found is returned");
      assert.equal(fs.readdirSync(path.join(work, "asks")).filter((f) => f.endsWith(".json")).length, 2, "two asks in all");
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
});

const project = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mc-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["4-script.json", "script"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  return { ws, dir };
};

test("direction: a first answer that fails the check is redone, in the same words as before", async () => {
  const { ws, dir } = project();
  const good = fixture("direction");
  const bad = { ...good, palette: { ...good.palette, paper: "paper" } };
  const { first, redo } = await redoTicket(dir, () => direction({ workspace: ws, dir, project: { id: "p" }, channel }), bad);
  assert.match(redo.user, /^[\s\S]*\n\nYour previous answer:\n[\s\S]*\n\nAn automatic check found these problems\. Keep the idea, fix them, and return the full direction:\n- palette\.paper "paper" is not a #rrggbb colour$/);
  assert.ok(redo.user.startsWith(first.user));
  assert.ok(redo.user.includes(`Your previous answer:\n${JSON.stringify(bad, null, 2)}`));
});

test("script: a first answer that fails the check is redone, in the same words as before", async () => {
  const { ws, dir } = project();
  const good = fixture("script");
  // A beat that states a number no claim carries fails checkScript's check on the numbers a script says.
  const bad = JSON.parse(JSON.stringify(good));
  bad.chapters[0].beats[0].text = "Có 123456789 người đã biết chuyện này.";
  const { first, redo } = await redoTicket(dir, () => script({ workspace: ws, dir, project: { id: "p", decisions: { angle: fixture("angle").angles[0].id } }, channel }), bad);
  assert.ok(redo, "a redo was asked");
  assert.ok(redo.user.startsWith(`${first.user}\n\nYour previous draft:\n${JSON.stringify(bad, null, 2)}\n\nAn automatic check found these problems. Fix them and return the full corrected script:\n- `));
});

/** Runs `run` under the host, answering each ask in turn with the next of `answers`; returns the tickets in order and the result. */
const answerInTurn = async (dir, run, answers) => {
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  const tickets = [];
  try {
    return await hostScope(work, async () => {
      for (const data of answers) {
        await assert.rejects(run(), HostWaiting);
        const [t] = pendingTickets(work);
        tickets.push(t);
        writeAnswer(work, t.id, { data, provider: "t", model: "t" });
      }
      return { tickets, result: await run() };
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};
const itemsOf = (ticket) => {
  const json = ticket.user.slice(ticket.user.indexOf("\n[\n"));
  return JSON.parse(json.slice(0, json.lastIndexOf("\n]") + 2));
};

test("art: one batch is two asks at most; the redo draws again only what is missing or wrong, with the problems in the old words", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mc-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "art"), { recursive: true });
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  const names = ["bowl", "spoon", "cup"];
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: names.map((name) => ({ name, description: `A ${name}.`, medium: "vector" })) }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><circle cx="200" cy="200" r="100" fill="#c0392b" stroke="#2b2118" stroke-width="6"/><ellipse cx="200" cy="170" rx="60" ry="20" fill="#f4ecd8" stroke="#2b2118" stroke-width="4"/></svg>`;
  const wrong = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><text x="10" y="10">no</text></svg>`;
  const problemsOfWrong = checkSvg("spoon", wrong, "0 0 400 400");
  assert.ok(problemsOfWrong.length > 0, "the wrong drawing does fail the check");
  // Round 1: the bowl is good, the spoon fails the check, the cup is not drawn at all. Round 2: the spoon is mended, the cup is still missing.
  const first = { art: [{ name: "bowl", svg }, { name: "spoon", svg: wrong }] };
  const second = { art: [{ name: "spoon", svg }] };
  const { tickets, result } = await answerInTurn(dir, () => art({ workspace: ws, dir, channel, artHashes: {}, notes: {} }), [first, second]);
  assert.equal(tickets.length, 2, "two asks in all for the batch, never three");
  assert.deepEqual(itemsOf(tickets[0]).map((i) => i.name), names);
  assert.deepEqual(itemsOf(tickets[1]).map((i) => i.name), ["spoon", "cup"], "the redo asks only for what is missing or wrong");
  assert.ok(tickets[1].user.endsWith(`\n\nA previous attempt had these problems; avoid them:\n- ${problemsOfWrong.join("\n- ")}`), "the problems of the first attempt, in the old words, and not the 'was not drawn' ones");
  assert.doesNotMatch(tickets[0].user, /A previous attempt had these problems/);
  assert.ok(fs.existsSync(path.join(dir, "art", "bowl.svg")) && fs.existsSync(path.join(dir, "art", "spoon.svg")));
  assert.deepEqual(result.problems, ['art "cup" was not drawn'], "what is still undrawn after the redo is reported");
});

test("storyboard: two redos at most, each handing back the previous draft in the old words", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mc-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir2 = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir2, "work"), { recursive: true });
  for (const [file, name] of [["1-brief.json", "brief"], ["3-research.json", "research"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir2, file));
  // A draft whose scene covers no beat of the script fails checkStoryboard every time.
  const draft = fixture("storyboard");
  // Each answer differs a little, so that each redo is a new ask and not a replay of the one before.
  const bad = (n) => ({ ...draft, scenes: [{ ...draft.scenes[0], beats: [`no-such-beat-${n}`] }] });
  const asked = [];
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  const work = path.join(dir2, "work");
  try {
    await hostScope(work, async () => {
      for (let i = 0; i < 3; i++) {
        await assert.rejects(storyboard({ workspace: ws, dir: dir2, channel, validateProps: () => [] }), HostWaiting, `ask ${i + 1} of the storyboard`);
        const [t] = pendingTickets(work);
        asked.push(t);
        writeAnswer(work, t.id, { data: bad(i + 1), provider: "t", model: "t" });
      }
      const r = await storyboard({ workspace: ws, dir: dir2, channel, validateProps: () => [] });
      assert.ok(r.problems.length > 0, "the last check's problems are returned");
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
  assert.equal(asked.length, 3, "the first draft and two redos, and no more");
  for (const [i, t] of asked.slice(1).entries()) {
    assert.match(t.user, /\n\nYour previous draft:\n[\s\S]*\n\nAn automatic check found these problems\. Fix them and return the full corrected storyboard:\n- [\s\S]*beat "no-such-beat-\d" is not in the script/);
    assert.ok(t.user.includes(`Your previous draft:\n${JSON.stringify(bad(i + 1), null, 2)}`), "it hands back the draft it was just given");
  }
  assert.doesNotMatch(asked[0].user, /Your previous draft/);
});
