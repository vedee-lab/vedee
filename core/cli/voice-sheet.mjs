/* global console */
// The owner's voice gate (ADR 0037): the page to listen from, and the channel's pronunciation dictionary it feeds.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { channelPath, WORKSPACE } from "../pipeline/paths.mjs";
import { dictionaryOf, listeningPoints, spokenText, usedEntries } from "../pipeline/spoken.mjs";
import { fail, load, read, write } from "./context.mjs";

/** Reads "Jepara=Giê-pa-ra" (as typed after --say) into a dictionary entry. */
export const parseSay = (text) => {
  const at = String(text ?? "").indexOf("=");
  const entry = at < 0 ? null : { write: text.slice(0, at).trim().normalize("NFC"), say: text.slice(at + 1).trim().normalize("NFC") };
  if (!entry?.write || !entry.say) fail(`--say takes "<written>=<spoken>", such as --say "Oxford=Óc-phợt"; got "${text ?? ""}"`);
  if (/\d/.test(entry.say)) fail(`--say "${text}": spell the reading in words, the voice cannot read digits reliably`);
  return entry;
};

/** Adds readings to the channel's dictionary, replacing an earlier reading of the same word; each must occur in the script. */
export const addPronunciations = (id, channelId, says) => {
  if (!says.length) fail('--say takes "<written>=<spoken>"');
  const entries = says.map(parseSay);
  const { dir } = load(id);
  const script = read(path.join(dir, "4-script.json"));
  const unused = entries.filter((e) => !usedEntries(script, [e]).length);
  if (unused.length) fail(`${id}: the voice is never given ${unused.map((e) => `"${e.write}"`).join(", ")}; name the word as the script's say (or its text) has it`);
  const file = channelPath(WORKSPACE, channelId, "channel.json");
  const own = read(file);
  const same = (a, b) => a.write.normalize("NFC").toLowerCase() === b.write.toLowerCase();
  own.pronunciations = [...(own.pronunciations ?? []).filter((p) => !entries.some((e) => same(p, e))), ...entries];
  write(file, own);
  for (const e of entries) console.log(`${path.relative(WORKSPACE, file)}: "${e.write}" is read "${e.say}", in this and every later video`);
};

const GAP = 0.5; // seconds between two chapters on the page
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** out/voice.mp3: every chapter's take, one after the other. Returns each chapter's start in it. */
const joinTakes = (dir, chapters, clips, out) => {
  const starts = {};
  let t = 0;
  for (const c of chapters) {
    starts[c.id] = t;
    t += clips[c.id].duration + GAP;
  }
  const inputs = chapters.flatMap((c) => ["-i", path.join(dir, "media", clips[c.id].file)]);
  const padded = chapters.map((c, i) => `[${i}:a]apad=whole_dur=${(clips[c.id].duration + GAP).toFixed(3)}[a${i}]`).join(";");
  const joined = `${padded};${chapters.map((_, i) => `[a${i}]`).join("")}concat=n=${chapters.length}:v=0:a=1[out]`;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", joined, "-map", "[out]", "-ac", "1", "-b:a", "96k", out], { encoding: "utf8" });
  if (r.status !== 0) fail(`could not join the takes for listening: ${(r.stderr || String(r.error ?? "")).trim()}`);
  return starts;
};

/** Writes out/voice-sheet.html (one file, its sound inside) and out/voice.mp3; returns the page's path. */
export const writeVoiceSheet = (id) => {
  const { dir, project, channel } = load(id);
  const tlFile = path.join(dir, "timeline.json");
  if (!fs.existsSync(tlFile)) fail(`${id}: no voice yet: vedee voice ${id}`);
  const script = read(path.join(dir, "4-script.json"));
  const tl = read(tlFile);
  const lost = script.chapters.filter((c) => !tl.clips[c.id]).map((c) => c.id);
  if (lost.length) fail(`${id}: no recording of ${lost.join(", ")}: vedee voice ${id}`);
  const out = path.join(dir, "out");
  fs.mkdirSync(out, { recursive: true });
  const mp3 = path.join(out, "voice.mp3");
  const starts = joinTakes(dir, script.chapters, tl.clips, mp3);
  const pron = dictionaryOf(script, channel);
  const points = listeningPoints(script, tl, pron);
  const play = (chapter, a, b, label, cls) => `<button class="${cls}" data-a="${(starts[chapter] + Math.max(0, a)).toFixed(2)}" data-b="${(starts[chapter] + Math.min(b, tl.clips[chapter].duration)).toFixed(2)}">${label}</button>`;
  const byWord = new Map();
  for (const p of points.filter((x) => x.why !== "từ khoá của câu")) {
    const key = p.words.toLowerCase();
    if (!byWord.has(key)) byWord.set(key, []);
    byWord.get(key).push(p);
  }
  const rows = [...byWord.values()].map((ps) => `<li data-word="${esc(ps[0].words)}"><div><b>${esc(ps[0].words)}</b><small>${esc([...new Set(ps.map((p) => p.why))].join(", "))}</small></div><div>${ps.map((p, i) => play(p.chapter, p.start - 0.35, p.end + 0.3, `▶ ${ps.length > 1 ? i + 1 : "nghe"}`, "clip")).join("")}<label><input type="checkbox">sai</label></div><input class="fix" placeholder="đọc đúng là…" hidden></li>`);
  const chapters = script.chapters.map((c) => {
    const beats = c.beats.map((b) => {
      const t = tl.beats[b.id];
      const said = spokenText(b, pron);
      return `<p>${play(c.id, t.start - 0.1, t.end + 0.2, "▶", "beat")}<span>${esc(b.text)}${said === b.text.normalize("NFC") ? "" : `<small>đọc là: ${esc(said)}</small>`}</span></p>`;
    });
    return `<section><h3>${play(c.id, 0, tl.clips[c.id].duration, "▶", "beat")} ${esc(c.label || c.id)}${tl.clips[c.id].match < 0.9 ? ` <small>máy chỉ nghe khớp ${Math.round(tl.clips[c.id].match * 100)}%</small>` : ""}</h3>${beats.join("")}</section>`;
  });
  const file = path.join(out, "voice-sheet.html");
  fs.writeFileSync(
    file,
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nghe duyệt giọng: ${esc(project.title)}</title><style>
body{margin:0 auto;max-width:720px;padding:20px 16px 120px;background:#fbf9f4;color:#22303c;font:17px/1.5 system-ui,sans-serif}
h1{font-size:24px;margin:0 0 4px}h2{font-size:19px;margin:32px 0 8px}h3{font-size:16px;margin:24px 0 4px}
audio{width:100%;margin:12px 0;position:sticky;top:8px}ul{list-style:none;margin:10px 0 0;padding:0}
li{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #d9d3c4}
small{display:block;color:#5b6670;font-size:14px}button{font:inherit;min-height:44px;min-width:44px;margin:0 4px 4px 0;padding:0 12px;border:1px solid #22303c;border-radius:8px;background:#fff;color:inherit;cursor:pointer}
button.on{background:#22303c;color:#fff}label{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 6px}
.fix{flex-basis:100%;font:inherit;padding:10px;border:1px solid #c8553d;border-radius:8px}.fix[hidden]{display:none}
p{display:flex;gap:8px;align-items:flex-start;margin:6px 0}p button{flex:none}textarea{margin-top:10px;width:100%;box-sizing:border-box;font:inherit;padding:10px;border-radius:8px}
</style></head><body><h1>${esc(project.title)}</h1><small>Giọng ${esc(tl.voice)}, ${Math.round(script.chapters.reduce((n, c) => n + tl.clips[c.id].duration, 0))} giây</small>
<audio controls src="data:audio/mpeg;base64,${fs.readFileSync(mp3).toString("base64")}"></audio>
<h2>Nghe kỹ các từ này (${rows.length})</h2><small>Tên riêng, địa danh, từ nước ngoài, số và chỗ máy nghe chưa rõ. Danh sách không bắt hết: hãy nghe cả bài một lần.</small><ul>${rows.join("")}</ul>
<h2>Các chỗ cần sửa</h2><small>Đánh dấu "sai" và ghi cách đọc đúng ở trên, rồi chép đoạn này gửi lại.</small><textarea rows="4" readonly placeholder="Chưa đánh dấu từ nào."></textarea>
<h2>Cả lời đọc</h2>${chapters.join("")}
<script>
const audio=document.querySelector("audio");let end=null,on=null;
const off=()=>{on?.classList.remove("on");on=null;end=null};
const tick=()=>{if(end===null)return;if(audio.currentTime>=end){audio.pause();off()}else requestAnimationFrame(tick)};
document.querySelectorAll("button").forEach((b)=>b.addEventListener("click",()=>{const again=on===b;audio.pause();off();if(again)return;audio.currentTime=+b.dataset.a;end=+b.dataset.b;on=b;b.classList.add("on");audio.play();requestAnimationFrame(tick)}));
const list=()=>{document.querySelector("textarea").value=[...document.querySelectorAll("li")].filter((li)=>li.querySelector("[type=checkbox]").checked).map((li)=>li.dataset.word+" = "+(li.querySelector(".fix").value.trim()||"(đọc sai)")).join("\\n")};
document.querySelectorAll("li").forEach((li)=>{const c=li.querySelector("[type=checkbox]"),f=li.querySelector(".fix");c.addEventListener("change",()=>{f.hidden=!c.checked;if(c.checked)f.focus();list()});f.addEventListener("input",list)});
</script></body></html>`,
  );
  return file;
};
