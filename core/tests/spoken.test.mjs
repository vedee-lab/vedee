// What the voice says (core/pipeline/spoken.mjs, ADR 0037): the dictionary, the check "unreadable-word", the places
// to hear twice; and the owner's voice gate, with a stand-in for the Python voice.
/* global process, structuredClone */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkOf, checkScript, splitBySince } from "../pipeline/phases.mjs";
import { channelDefaults } from "../pipeline/channel.mjs";
import { isVietnameseSyllable, listeningPoints, spokenText, unreadableWords, usedEntries } from "../pipeline/spoken.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const beat = (text, say = "") => ({ id: "c01-b1", role: "body", text, say, highlights: [], breath: "short", claimIds: [], visual: "" });

test("Vietnamese syllables are readable, foreign words are not", () => {
  for (const w of "nghiêng giếng gì quốc quyển khuya khuỷu nguệch ngoằn ngoèo xoong thuở Huế Giuộc Đắc yêu ươm ước uống ý quý bưu hươu loá hoà uỷ".split(" ")) assert.ok(isVietnameseSyllable(w), w);
  for (const w of "Barack Obama Oxford hot top robusta Metropole Jepara Đắk axit nitơ TP Brazil".split(" ")) assert.ok(!isVietnameseSyllable(w), w);
});

const PRON = [{ write: "Mau", say: "sai" }, { write: "Cà Mau", say: "Cà Mâu" }, { write: "Oxford", say: "Óc-phợt" }, { write: "Pho", say: "Phô" }];
const CASES = [
  beat("Ở Cà Mau, từ điển OXFORD ghi vậy."),
  beat("Năm 2011, vào Oxford.", "Năm hai không mười một, vào Oxford."),
  beat("Phong nha, Pho, (Oxford)."),
  beat("Ở Cà Mau.".normalize("NFD")),
];

test("the dictionary: whole words, the longest entry first, one pass, and inside say too", () => {
  assert.deepEqual(CASES.map((b) => spokenText(b, PRON)), ["Ở Cà Mâu, từ điển Óc-phợt ghi vậy.", "Năm hai không mười một, vào Óc-phợt.", "Phong nha, Phô, (Óc-phợt).", "Ở Cà Mâu."]);
  assert.deepEqual(usedEntries({ chapters: [{ beats: [CASES[1]] }] }, PRON).map((p) => p.write), ["Oxford"]);
});

test("voice.py reads the dictionary the same way", (t) => {
  const python = ["python3", "python"].find((p) => spawnSync(p, ["--version"]).status === 0);
  if (!python) return t.skip("no Python on this machine");
  // The function alone, so the test needs neither numpy nor the voice.
  const source = fs.readFileSync(path.join(ROOT, "core/pipeline/voice.py"), "utf8").match(/def spoken_text[\s\S]*?\n\n\n/)[0];
  const code = `import json,re,sys,unicodedata\n${source}\nd=json.loads(sys.stdin.buffer.read())\nsys.stdout.buffer.write(json.dumps([spoken_text(b,d["pron"]) for b in d["beats"]]).encode())`;
  const r = spawnSync(python, ["-c", code], { input: JSON.stringify({ beats: CASES, pron: PRON }), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), CASES.map((b) => spokenText(b, PRON)));
});

test("voice.py counts a respelled name as heard when the recogniser wrote it as the caption does", (t) => {
  const python = ["python3", "python"].find((p) => spawnSync(p, ["--version"]).status === 0);
  if (!python) return t.skip("no Python on this machine");
  const source = fs.readFileSync(path.join(ROOT, "core/pipeline/voice.py"), "utf8").match(/def heard_back[\s\S]*?(?=def align)/)[0];
  const python3 = (call, data) => {
    const r = spawnSync(python, ["-c", `import json,sys\nfrom difflib import SequenceMatcher\n${source}\nprint(json.dumps(${call}(*json.loads(sys.stdin.buffer.read()))))`], { input: JSON.stringify(data), encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const heard = (...lists) => python3("heard_back", lists.map((l) => l.split(" ")));
  assert.deepEqual(heard("ông ôbama ăn năm hai không mười sáu", "ông obama ăn năm 2016", "ông obama ăn năm 2016"), Array(8).fill(true));
  assert.deepEqual(heard("ông ôbama ăn bún", "ông obama ăn bún", "ông banana ăn bún"), [true, false, true, true]);
  // A respelled name the recogniser wrote its own way does not lower the score; an ordinary word it missed does.
  assert.equal(python3("match_score", [["ông", "Ô-ba-ma", "ăn", "bún"], [true, false, true, true]]), 1);
  assert.equal(python3("match_score", [["ông", "Ô-ba-ma", "ăn", "bún", "chả"], [true, false, true, true, false]]), 0.75);
});

test("check unreadable-word: a name without a reading fails; in the dictionary, or respelled in say, it passes", () => {
  assert.deepEqual(unreadableWords(beat("Ông Barack Obama ăn bún ở Hà Nội."), []), ["Barack", "Obama"]);
  assert.deepEqual(unreadableWords(beat("Ông Barack Obama ăn bún."), [{ write: "barack obama", say: "Ba-rắc Ô-ba-ma" }]), []);
  assert.deepEqual(unreadableWords(beat("Ở Jepara, 12% là nước.", "Ở Giê-pa-ra, mười hai phần trăm là nước."), []), []);
  assert.deepEqual(unreadableWords(beat("Ông Obama ăn năm 2016.", "Ông Obama ăn năm hai không mười sáu."), []), ["Obama"]);

  const script = structuredClone(read(path.join(ROOT, "core/pipeline/test-fixtures/script.json")));
  const channel = channelDefaults();
  const found = (s, c = channel) => checkScript(s, null, c).filter((p) => checkOf(p) === "unreadable-word");
  assert.deepEqual(found(script), []);
  script.chapters[1].beats[0].text = "Ông Obama ăn bún ở đây.";
  assert.equal(found(script).length, 1);
  assert.deepEqual(found(script, { ...channel, pronunciations: [{ write: "Obama", say: "Ô-ba-ma" }] }), []);
  // Videos made before the check are warned, not blocked.
  assert.equal(splitBySince(found(script), "2026-12-28").problems.length, 0);
  assert.equal(splitBySince(found(script), "2026-12-29").problems.length, 1);
});

/** A timeline that gives every spoken word 0.3 s, as voice.py writes it when text and speech are the same words. */
const timelineOf = (script, doubt) => {
  const tl = { voice: "Thái Sơn", clips: {}, beats: {} };
  for (const c of script.chapters) {
    let t = 0;
    const spoken = [];
    for (const b of c.beats) {
      const words = b.text.split(/\s+/).map((w) => ({ w, start: t, end: (t += 0.3) }));
      spoken.push(...words);
      tl.beats[b.id] = { chapter: c.id, start: words[0].start, end: t, words };
    }
    tl.clips[c.id] = { file: `audio/${c.id}.wav`, hash: "h", duration: t, match: 1, spoken, ...(doubt ? { doubt } : {}) };
  }
  return tl;
};

test("the places to hear twice: names, readings from the dictionary, and what the recogniser missed", () => {
  const script = { chapters: [{ id: "c01", beats: [beat("Người ta làm bánh ở Cà Mau, rồi Oxford ghi lại. Ở Huế cũng vậy.")] }] };
  const points = listeningPoints(script, timelineOf(script, [1]), [{ write: "Oxford", say: "Óc-phợt" }]);
  assert.deepEqual(points.map((p) => [p.words, p.why]), [["ta", "máy nghe chưa rõ"], ["Cà Mau", "tên riêng, địa danh"], ["Oxford", "từ điển cách đọc"], ["Huế", "tên riêng, địa danh"]]);
  assert.ok(Math.abs(points[1].start - 1.5) < 1e-6 && Math.abs(points[1].end - 2.1) < 1e-6);
});

test("the voice gate: run stops for the owner, a corrected word goes back to the gate, an unchanged recording does not", (t) => {
  if (process.platform === "win32" || spawnSync("ffmpeg", ["-version"]).status !== 0) return t.skip("needs a shell script and ffmpeg");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-voice-gate-"));
  const ws = path.join(base, "ws");
  const stand = path.join(base, "voice.mjs");
  // Stands in for voice.py: silent takes, and a timeline that changes with what is said.
  fs.writeFileSync(
    stand,
    `import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { spokenText, dictionaryOf } from ${JSON.stringify(path.join(ROOT, "core/pipeline/spoken.mjs"))};
const dir = path.join(process.env.VEDEE_WORKSPACE, "projects", process.argv[3]); const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const s = read(path.join(dir, "4-script.json")); const ch = read(path.join(process.env.VEDEE_WORKSPACE, "channels", read(path.join(dir, "project.json")).channel, "channel.json"));
fs.mkdirSync(path.join(dir, "media/audio"), { recursive: true }); const tl = { voice: "Thái Sơn", clips: {}, beats: {} };
for (const c of s.chapters) { let t = 0; const spoken = [];
  for (const b of c.beats) { const from = t; const words = b.text.split(/\\s+/).map((w) => ({ w, start: t, end: (t += 0.1) })); spoken.push(...words); tl.beats[b.id] = { chapter: c.id, start: from, end: t, words }; }
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", String(t), path.join(dir, "media/audio", c.id + ".wav")]);
  tl.clips[c.id] = { file: "audio/" + c.id + ".wav", hash: c.beats.map((b) => spokenText(b, dictionaryOf(s, ch))).join(" "), duration: t, match: 1, spoken }; }
fs.writeFileSync(path.join(dir, "timeline.json"), JSON.stringify(tl));`,
  );
  const python = path.join(base, "python");
  fs.writeFileSync(python, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(stand)} "$@"\n`, { mode: 0o755 });
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host", VEDEE_PYTHON: python };
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, env, encoding: "utf8" });
    return { ok: r.status === 0, out: r.stdout + r.stderr };
  };
  assert.ok(vedee("init", ws).ok);
  assert.ok(vedee("new", "thử giọng").ok);
  const [id] = fs.readdirSync(path.join(ws, "projects"));
  const dir = path.join(ws, "projects", id);
  const file = path.join(dir, "project.json");
  const project = read(file);
  for (const p of ["brief", "angle", "research", "verify", "script", "direction"]) project.phases[p] = { status: "done" };
  fs.writeFileSync(file, JSON.stringify(project));
  fs.copyFileSync(path.join(ROOT, "core/pipeline/test-fixtures/script.json"), path.join(dir, "4-script.json"));
  const status = (p) => read(file).phases[p].status;

  const first = vedee("run", id);
  assert.equal(status("voice"), "awaiting_approval", first.out);
  assert.equal(status("storyboard"), "pending", "nothing is staged before the owner has heard the voice");
  assert.match(fs.readFileSync(path.join(dir, "out/voice-sheet.html"), "utf8"), /data:audio\/mpeg;base64,/);
  const [item] = JSON.parse(vedee("next", id, "--json").out).items;
  assert.deepEqual([item.phase, item.who, item.command], ["voice", "owner", [`vedee approve ${id} voice`]]);

  assert.ok(vedee("approve", id, "voice").ok);
  assert.equal(status("voice"), "done");
  assert.ok(vedee("voice", id).ok);
  assert.equal(status("voice"), "done", "the recording the owner approved is not asked about twice");

  const unused = vedee("voice", id, "--say", "Oxford=Óc-phợt");
  assert.ok(!unused.ok);
  assert.match(unused.out, /never given "Oxford"/);
  assert.ok(vedee("voice", id, "--say", "giả lập=giả lặp").ok);
  assert.equal(status("voice"), "awaiting_approval");
  const channelId = read(file).channel;
  const channelFile = path.join(ws, "channels", channelId, "channel.json");
  assert.deepEqual(read(channelFile).pronunciations, [{ write: "giả lập", say: "giả lặp" }]);

  // A recording older than the dictionary is not approved.
  const own = read(channelFile);
  fs.writeFileSync(channelFile, JSON.stringify({ ...own, pronunciations: [{ write: "giả lập", say: "giả lấp" }] }));
  assert.ok(!vedee("approve", id, "voice").ok);
  // A word this script never says changes nothing here.
  fs.writeFileSync(channelFile, JSON.stringify({ ...own, pronunciations: [...own.pronunciations, { write: "Oxford", say: "Óc-phợt" }] }));
  assert.ok(vedee("approve", id, "voice").ok);
  assert.ok(!vedee("voice", id, "--force", "c99").ok);
  fs.rmSync(base, { recursive: true, force: true });
});
