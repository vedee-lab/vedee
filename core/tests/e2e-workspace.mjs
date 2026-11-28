/* global console, process */
// `npm run test:e2e`: what a new user does, end to end, without Claude. A new workspace from the template
// (vedee init), a project in it, the whole pipeline on the test fixtures (core/pipeline/test-fixtures) with the two
// first gates approved, a rendered video, and the workspace's code passing vedee lint. Needs the Python voice
// (VieNeu, see README) and takes a few minutes, so it is not part of `npm test`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { mixLevels, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-e2e-"));
const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM_FIXTURES: path.join(ROOT, "core/pipeline/test-fixtures") };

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
vedee("run", id);
if (!vedee("approve", id, "angle", "--pick", "a1").ok) fail("approving the angle");
vedee("run", id);
if (!vedee("approve", id, "script").ok) fail("approving the script");
vedee("run", id);

const project = JSON.parse(fs.readFileSync(path.join(ws, "projects", id, "project.json"), "utf8"));
const notDone = Object.entries(project.phases).filter(([phase, p]) => p.status !== "done" && !(phase === "review" && p.status === "awaiting_approval"));
if (notDone.length) fail(`phases not done: ${notDone.map(([phase, p]) => `${phase} (${p.status}${p.note ? `: ${p.note}` : ""})`).join(", ")}`);
const video = path.join(ws, "projects", id, "out", `${id}.mp4`);
if (!fs.existsSync(video) || fs.statSync(video).size < 100_000) fail(`no video at ${video}`);
// The layout check (law L-015) measured every scene before the render (ADR 0006).
const layout = path.join(ws, "projects", id, "work", "layout.json");
if (!fs.existsSync(layout)) fail("no layout measured before the render");
const measured = JSON.parse(fs.readFileSync(layout, "utf8")).scenes;
if (!measured.length || measured.some((sc) => !sc.checkpoints.length || !sc.checkpoints.at(-1).boxes.some((b) => b.kind === "text"))) fail("the layout probe measured a scene with no checkpoint or no text");
// Q+2: the director saw a strip of steps for the scenes that change as they play.
const framesDir = path.join(ws, ".vedee", `${id}-frames`);
if (!fs.existsSync(framesDir) || !fs.readdirSync(framesDir).some((f) => f.startsWith("strip_"))) fail("the director's frames have no step strip");
// Q8: the final mix peaks under the ceiling (the render limits it when it would not).
const { peak } = mixLevels(video);
if (peak === null || peak > PEAK_CEILING_DB) fail(`the video's sound peaks at ${peak} dBFS, over ${PEAK_CEILING_DB} dBFS`);
if (!vedee("check", id).ok) fail("vedee check");
if (!vedee("lint").ok) fail("vedee lint");

fs.rmSync(ws, { recursive: true, force: true });
console.log(`e2e: OK in ${Math.round((Date.now() - started) / 1000)}s (init → new → run on fixtures → video → check → lint)`);
