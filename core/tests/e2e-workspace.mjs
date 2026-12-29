/* global console, process */
// `npm run test:e2e`: what a new user does, end to end, without Claude. A new workspace from the template
// (vedee init), a project in it, the whole pipeline with the angle and voice gates approved, a rendered video, and the
// workspace's code passing vedee lint. Every ask goes through provider `host` (VEDEE_LLM=host, docs/plan/host-mode.md
// 6.4.7): a fake host answers each ticket `vedee next --json` lists with `vedee answer`, from the test fixtures
// (core/pipeline/test-fixtures), and the runs replay the answers. Needs the Python voice (VieNeu, see README) and
// takes a few minutes, so it is not part of `npm test`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { submissionProblems } from "../pipeline/providers/ledger.mjs";
import { limiterArgs, limitToCeiling, mixLevels, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-e2e-"));
const FIXTURES = path.join(ROOT, "core/pipeline/test-fixtures");
const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
delete env.VEDEE_LLM_FIXTURES;

const vedee = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, env, encoding: "utf8" });
  const out = `${r.stdout}${r.stderr}`;
  // A failed command shows all of its output: the cause (a Remotion or Python error) is rarely in the last lines.
  const lines = out.trim().split("\n");
  console.log(`$ vedee ${args.join(" ")}\n${(r.status === 0 ? lines.slice(-3) : lines).join("\n")}\n`);
  return { ok: r.status === 0, out };
};
const fail = (msg) => {
  console.error(`e2e: FAILED: ${msg}\n(workspace kept for inspection: ${ws})`);
  process.exit(1);
};

const started = Date.now();
if (!vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").ok) fail("vedee init");
if (!vedee("new", "thử nghiệm").ok) fail("vedee new");
const id = fs.readdirSync(path.join(ws, "projects"))[0];
if (!id) fail("no project folder was created");
// The fake host: run, answer every ticket that waits, run again, until the project stops with none waiting (a gate,
// or done). A ticket that comes back after it was answered means the replay did not find its answer.
const answers = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-e2e-answers-"));
const asked = [];
const fixtureUrls = [...new Set(fs.readFileSync(path.join(FIXTURES, "research.json"), "utf8").match(/https?:\/\/[^"\s]+/g) ?? [])];
const host = () => {
  const answered = new Set();
  for (;;) {
    vedee("run", id);
    const next = vedee("next", id, "--json");
    if (!next.ok) fail("vedee next --json");
    const asks = JSON.parse(next.out.slice(next.out.indexOf("{"))).orders.filter((o) => o.handIn.via === "answer");
    if (!asks.length) return;
    for (const ask of asks) {
      if (answered.has(ask.id)) fail(`ticket ${ask.id} (${ask.call}) waits again after it was answered: the replay did not find its answer`);
      const file = path.join(answers, `${ask.id}.answer`);
      if (ask.needs.schema) fs.copyFileSync(path.join(FIXTURES, `${ask.call}.json`), file);
      // An ask that searched names the pages it opened: the research check holds every source to them.
      else fs.writeFileSync(file, ask.needs.search ? JSON.stringify({ text: "(fixture notes)", urls: fixtureUrls }) : "(fixture notes)\n");
      if (!vedee("answer", id, ask.id, file, "--provider", "fake-host", "--model", "fixtures").ok) fail(`vedee answer refused the fixture for ${ask.call}`);
      answered.add(ask.id);
      asked.push(ask.call);
    }
  }
};
host();
if (!vedee("approve", id, "angle", "--pick", "a1").ok) fail("approving the angle");
host();
// The owner's voice gate (ADR 0037): the recording is there to hear, and nothing has been staged yet.
if (!fs.existsSync(path.join(ws, "projects", id, "out", "voice-sheet.html"))) fail("no page to hear the voice from");
if (fs.existsSync(path.join(ws, "projects", id, "6-storyboard.json"))) fail("the storyboard was made before the voice was approved");
if (!vedee("approve", id, "voice").ok) fail("approving the voice");
host();
const unasked = ["brief", "angle", "research", "verification", "script", "review-script", "direction", "storyboard", "art", "review-art", "sound", "review-video"].filter((c) => !asked.includes(c));
if (unasked.length) fail(`these asks never reached the host: ${unasked.join(", ")}`);
console.log(`host answered ${asked.length} tickets: ${[...new Set(asked)].join(", ")}\n`);

const project = JSON.parse(fs.readFileSync(path.join(ws, "projects", id, "project.json"), "utf8"));
const notDone = Object.entries(project.phases).filter(([phase, p]) => p.status !== "done" && !(phase === "review" && p.status === "awaiting_approval"));
if (notDone.length) fail(`phases not done: ${notDone.map(([phase, p]) => `${phase} (${p.status}${p.note ? `: ${p.note}` : ""})`).join(", ")}`);
const video = path.join(ws, "projects", id, "out", `${id}.mp4`);
if (!fs.existsSync(video) || fs.statSync(video).size < 100_000) fail(`no video at ${video}`);
// The layout check (law L-005) measured every scene before the render (ADR 0006).
const layout = path.join(ws, "projects", id, "work", "layout.json");
if (!fs.existsSync(layout)) fail("no layout measured before the render");
const measured = JSON.parse(fs.readFileSync(layout, "utf8")).scenes;
// Every scene is measured with what it shows: its pictures, and its words when it has any (an open stage may have none, ADR 0036).
const staged = JSON.parse(fs.readFileSync(path.join(ws, "projects", id, "6-storyboard.json"), "utf8")).scenes;
const worded = new Set(staged.filter((sc) => sc.type !== "open-stage" || sc.props.words?.length).map((sc) => sc.id));
if (!worded.size) fail("the fixture storyboard has no scene with words, so nothing proves that the probe measures text");
const shows = (sc, kind) => sc.checkpoints.at(-1).boxes.some((b) => b.kind === kind);
if (measured.length !== staged.length || measured.some((sc) => !sc.checkpoints.length || !shows(sc, worded.has(sc.id) ? "text" : "art"))) fail("the layout probe measured a scene with no checkpoint, or missed its text or its picture");
// Q+2: the director saw a strip of steps for the scenes that change as they play.
const framesDir = path.join(ws, ".vedee", `${id}-frames`);
if (!fs.existsSync(framesDir) || !fs.readdirSync(framesDir).some((f) => f.startsWith("strip_"))) fail("the director's frames have no step strip");
// The director's review measured the video first: work/metrics.json, with fingerprints of what it was measured from.
const metricsFile = path.join(ws, "projects", id, "work", "metrics.json");
if (!fs.existsSync(metricsFile)) fail("the review did not measure the video (no work/metrics.json)");
const { inputs } = JSON.parse(fs.readFileSync(metricsFile, "utf8"));
const missing = ["video", "timeline.json", "6-storyboard.json", "work/layout.json"].filter((f) => !inputs?.[f] || inputs[f] === "missing");
if (missing.length) fail(`work/metrics.json does not say what it was measured from: ${missing.join(", ")}`);
const lock = JSON.parse(fs.readFileSync(path.join(ws, "projects", id, "project.lock.json"), "utf8"));
if (lock.phases?.review?.inputs?.video !== inputs.video) fail("work/metrics.json was measured from another render than the one the director reviewed");
// K5: an answer left a valid submission v1 in the ledger.
const asksFile = path.join(ws, "projects", id, "work", "asks.json");
const submissions = fs.existsSync(asksFile) ? JSON.parse(fs.readFileSync(asksFile, "utf8")).asks.filter((a) => a.via === "answer") : [];
if (!submissions.length) fail("the host's answers left no submission in work/asks.json");
for (const a of submissions) {
  const problems = submissionProblems(a);
  if (problems.length) fail(`a submission in work/asks.json breaks its schema: ${problems.join("; ")}`);
}
// Q8: the final mix peaks under the ceiling (the render limits it when it would not).
const { peak } = mixLevels(video);
if (peak === null || peak > PEAK_CEILING_DB) fail(`the video's sound peaks at ${peak} dBFS, over ${PEAK_CEILING_DB} dBFS`);
// Q8, the encoder after the limiter: a dense voice-like tone limited to −1.5 dBFS comes back from AAC at about
// +0.6 dBFS. One pass of the limiter leaves it over the ceiling; limitToCeiling brings it under (28/11/2026, #58).
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-limiter-"));
  const input = path.join(dir, "in.mp4");
  const output = path.join(dir, "out.mp4");
  const tone = "aevalsrc='0.9*sin(2*PI*150*t+3*sin(2*PI*5*t))*(0.5+0.5*sin(2*PI*3*t))+0.3*sin(2*PI*2900*t)':d=4:s=48000";
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=64x64:r=30:d=4", "-f", "lavfi", "-i", tone, "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k", "-shortest", input]);
  if (made.status !== 0) fail(`making the limiter's test sound: ${made.stderr}`);
  spawnSync("ffmpeg", limiterArgs(input, output));
  const once = mixLevels(output).peak;
  if (!(once > PEAK_CEILING_DB)) fail(`the limiter's test sound no longer goes over the ceiling after one pass (${once} dBFS): make it denser`);
  const r = limitToCeiling({ input, output, limit: (i, o, db) => (spawnSync("ffmpeg", limiterArgs(i, o, db)).status === 0 ? null : "ffmpeg failed"), measure: (f) => mixLevels(f).peak });
  if (r.problem) fail(`the limiter: ${r.problem}`);
  const limited = mixLevels(output).peak;
  if (!(limited <= PEAK_CEILING_DB)) fail(`the limiter left ${limited} dBFS, over ${PEAK_CEILING_DB} dBFS`);
  console.log(`limiter: a dense mix at ${once} dBFS after one pass comes out at ${limited} dBFS (try ${r.tries})\n`);
  fs.rmSync(dir, { recursive: true, force: true });
}
if (!vedee("check", id).ok) fail("vedee check");
if (!vedee("lint").ok) fail("vedee lint");

fs.rmSync(ws, { recursive: true, force: true });
console.log(`e2e: OK in ${Math.round((Date.now() - started) / 1000)}s (init → new → run on fixtures → video → check → lint)`);
