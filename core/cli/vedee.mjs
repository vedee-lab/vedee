#!/usr/bin/env node
/* global console, process */
/* eslint-disable @remotion/non-pure-animation -- text here mentions transitions; nothing in this file animates */
// Vedee command line. Every command works on one project folder and is safe to re-run.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { videoSrt } from "../pipeline/captions.mjs";
import { channelCatalogProblems, projectCatalogProblems } from "../pipeline/catalog.mjs";
import { detectImageTool, generateImage, loadImageTools } from "../pipeline/imagegen.mjs";
import { backend, LlmError } from "../pipeline/llm.mjs";
import { PHASE_INFO, probeEnvironment } from "../pipeline/satellites.mjs";
import { providerReport } from "../pipeline/providers/index.mjs";
import { PROVIDERS } from "../pipeline/providers/registry.mjs";
import { checkRasterImage, imageFormat } from "../pipeline/raster.mjs";
import { channelDefaults, readChannel, resolveChannel, settingsDiff } from "../pipeline/channel.mjs";
import { CORE_ROOT, WORKSPACE, channelPath, corePath, entryNameProblems, projectsPath } from "../pipeline/paths.mjs";
import { codeIssuesOf, coreTasks, projectIssues } from "../pipeline/issues.mjs";
import { visualMetrics } from "../pipeline/metrics.mjs";
import { channelGlyphs } from "../pipeline/glyphs.mjs";
import { gainToTarget, integratedLoudness, limiterArgs, limitToCeiling, mixLevels, needsLimiter, PEAK_CEILING_DB, TARGET_LUFS } from "../pipeline/loudness.mjs";
import { STAMP_FILE, coreVersion, nextStamp, readStamp, rendererFingerprint } from "../pipeline/stamp.mjs";
import {
  artifactPath,
  BACKDROP_PREFIX,
  BACKDROP_VIEWBOX,
  checkArtBrief,
  checkDirection,
  checkMusic,
  checkSvg,
  checkMapNames,
  checkResearch,
  checkScript,
  checkStoryboard,
  checkOf,
  splitBySince,
  checkVoiceOverMusic,
  checkVoicePace,
  hasArtifact,
  loadCatalog,
  checkText,
  loadBaseLaws,
  loadLaws,
  nextChannelLawId,
  PHASE_FN,
  projectVoice,
  rasterArt,
  readDirection,
  readVerification,
  reviewArt,
  reviewScript,
  reviewVideo,
  usableClaimsOf,
  checkSilhouette,
  criteriaFor,
  artStyleOf,
  logWork,
  rasterItems,
  rasterOrderPrompt,
  rasterOrders,
  submitCommand,
  readImageRequests,
  readOwnerNotes,
  classifyReview,
  orderedArt,
  picturesNamed,
  CRITERIA_ROLE,
  scriptAsText,
  svgArtNames,
} from "../pipeline/phases.mjs";
import { HostWaiting, ProjectBusy, clearStaleTickets, hostScope, lockProject, pendingTickets } from "../pipeline/host/host.mjs";
import { answerCommands } from "./answer.mjs";
import { commands } from "./commands.mjs";
import {
  CORE_VERSION,
  PHASES,
  PARALLEL,
  GATE_AFTER,
  SCHEMA_OF,
  read,
  write,
  VedeeError,
  fail,
  attempted,
  today,
  sha,
  slugify,
  projectDir,
  load,
  setPhase,
  setDecision,
  validateFile,
  validateProps,
  concurrencyFlag,
  run,
  runAsync,
  python,
  coreRequire,
  binOf,
} from "./context.mjs";
import { frameCommands, settledFrames, sceneTimes } from "./frames.mjs";
import { recordSubmission, submissionProblems, SUBMISSION_VERSION } from "../pipeline/providers/ledger.mjs";
import { dropStaleMetrics, metricsInputs } from "./metrics-inputs.mjs";
import { fileSchemaProblems, schemaProblems } from "./since.mjs";
import { addStoryboardNotes, dropStoryboardNotes, refusedOpen, returnStoryboardScenes, reviewArtRounds, savedStoryboardNotes, setAsideStoryboardNotes, storyboardHandMended, takeReturns } from "./returns.mjs";
import { svgPartsOf } from "../pipeline/phases/storyboard.mjs";
import { checkTableauTiming } from "../pipeline/phases/tableau.mjs";
import { approvalOf, inputsOf, outputHash, outputOf, readLock, record, recordApproval, resetFrom, phasesToReset, saveLock, staleInputs, videoGateProblems } from "./lock.mjs";

// ------------------------------------------------------------------ checks

/**
 * Q4: writes work/core-issues.json, the project's open renderer faults from its review, each with the frame of its
 * scene taken from the rendered video (work/core-issues/<scene>.png) when the video is on this machine.
 */
const writeCoreIssues = (id) => {
  const { dir, channel } = load(id);
  const reviewFile = path.join(dir, "review.json");
  if (!fs.existsSync(reviewFile)) return [];
  const issues = codeIssuesOf(read(reviewFile));
  const video = path.join(dir, "out", `${id}.mp4`);
  const framesDir = path.join(dir, "work", "core-issues");
  if (issues.length && fs.existsSync(video) && fs.existsSync(path.join(dir, "timeline.json"))) {
    const settled = settledFrames(channel, read(path.join(dir, "4-script.json")), read(path.join(dir, "6-storyboard.json")), read(path.join(dir, "timeline.json")));
    fs.mkdirSync(framesDir, { recursive: true });
    for (const issue of issues) {
      if (!(issue.scene in settled)) continue;
      const out = path.join(framesDir, `${issue.scene}.png`);
      const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", (settled[issue.scene] / channel.format.fps).toFixed(3), "-i", video, "-frames:v", "1", "-vf", "scale=540:-1", out]);
      if (r.status === 0) issue.frame = path.relative(dir, out).split(path.sep).join("/");
    }
  }
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  write(path.join(dir, "work", "core-issues.json"), { core: CORE_VERSION, issues });
  return issues;
};

/** The version of `vedee next --json` (core/schemas/next.schema.json). v2 replaced `asks` and `items[].requests` with `orders`. */
const NEXT_VERSION = 2;

/** The project's paper sheet, when its direction asks for one: kind, seed (from the project id) and file name. */
const paperOf = (id, dir) => {
  const paper = readDirection(dir)?.motion?.paper;
  if (!paper || paper.kind === "none") return null;
  const seed = [...id].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) % 1000, 7);
  return { kind: paper.kind, seed, file: `paper-${paper.kind}-${seed}.png` };
};

// ------------------------------------------------------------------ the workspace's own code
//
// Channels and projects plug scenes and art into the renderer as TypeScript. The rules on what that code may
// import (core/workspace/restrictions.mjs: no map libraries, laws L-001; no GSAP; only "@vedee/core",
// React and Remotion) are applied with Vedee's own ESLint and TypeScript, wherever the workspace is.

/** Runs ESLint with the workspace rules on paths relative to the workspace. */
const eslintOn = (paths, json) =>
  spawnSync(process.execPath, [binOf("eslint", "bin/eslint.js"), "--config", corePath("workspace", "eslint.config.mjs"), "--no-warn-ignored", "--no-error-on-unmatched-pattern", ...(json ? ["--format", "json"] : []), ...paths], {
    cwd: WORKSPACE,
    encoding: "utf8",
    stdio: json ? "pipe" : "inherit",
    maxBuffer: 64 * 1024 * 1024,
  });

/** Check "no-map-libraries" and the kit rule on a channel's and a project's code: one message per forbidden import. */
const importProblems = (dirs) => {
  const paths = dirs.filter((d) => fs.existsSync(d)).map((d) => path.relative(WORKSPACE, d) || ".");
  const r = eslintOn(paths, true);
  let results;
  try {
    results = JSON.parse(r.stdout);
  } catch {
    return [`could not check the imports of ${paths.join(", ")}: ${(r.stderr || r.stdout || "").trim().split("\n")[0]}`];
  }
  return results.flatMap((f) => f.messages.filter((m) => m.ruleId === "no-restricted-imports").map((m) => `${path.relative(WORKSPACE, f.filePath)}:${m.line}: ${m.message}`));
};

/** A tsconfig for the workspace's code, written to .vedee/: Vedee's compiler settings, "@vedee/core", and Vedee's
 * own installed packages for anything the workspace does not install itself. */
const workspaceTsconfig = () => {
  const base = read(path.join(CORE_ROOT, "tsconfig.json")).compilerOptions;
  const modules = path.dirname(path.dirname(coreRequire.resolve("typescript/package.json")));
  const file = path.join(WORKSPACE, ".vedee", "tsconfig.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  write(file, {
    compilerOptions: {
      ...base,
      baseUrl: WORKSPACE,
      paths: { "@vedee/core": [corePath("renderer", "kit.ts")], "*": [path.join(modules, "@types", "*"), path.join(modules, "*")] },
      typeRoots: [path.join(modules, "@types")],
    },
    // Listed under files, not include: installed, Vedee sits inside the workspace's node_modules, which is excluded.
    files: [corePath("renderer", "asset-types.d.ts")],
    include: [path.join(WORKSPACE, "channels"), path.join(WORKSPACE, "projects")],
    exclude: [path.join(WORKSPACE, "**", "node_modules")],
  });
  return file;
};

/** Whether a project made for core `version` is read by this core as it is, or needs `vedee migrate`. */
const sameRelease = (version) => version.split(".").slice(0, 2).join(".") === CORE_VERSION.split(".").slice(0, 2).join(".");

/** Every machine check on a project, old and new. Returns a list of problems. */
const allProblems = (id, { anyCore = false, strictArt = false } = {}) => {
  const { dir, project, channel } = load(id);
  const problems = [...validateFile("project", project), ...validateFile("channel", channel)];
  if (!anyCore && !sameRelease(project.core)) problems.push(`project was made for core ${project.core}, this is core ${CORE_VERSION}: run vedee migrate ${id}`);

  for (const [file, hint] of [["4-script.json", "script"], ["6-storyboard.json", "storyboard"]]) {
    if (!fs.existsSync(path.join(dir, file))) return [...problems, `${file} is missing: vedee ${hint} ${id}`];
  }
  const script = read(path.join(dir, "4-script.json"));
  const sb = read(path.join(dir, "6-storyboard.json"));
  problems.push(...validateFile("script", script), ...validateFile("storyboard", sb));
  if (problems.length) return problems;

  const research = hasArtifact(dir, "research") ? read(artifactPath(dir, "research")) : null;
  problems.push(...checkScript(script, research, channel, readVerification(dir)));
  const artBrief = fs.existsSync(path.join(dir, "6-art-brief.json")) ? read(path.join(dir, "6-art-brief.json")).art : [];
  const artParts = new Map(artBrief.map((a) => [a.name, a.parts ?? null]));
  const storyCatalog = loadCatalog(WORKSPACE, project.channel, id);
  // The art that exists, for check "container-pair" only (not knownArt, which would add "art does not exist" faults).
  const artDir = path.join(dir, "art");
  const pairArt = new Set([...Object.keys(storyCatalog.art), ...artBrief.map((a) => a.name), ...(fs.existsSync(artDir) ? fs.readdirSync(artDir).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)) : [])]);
  // Check "callout-part": the data-part tags of each drawn illustration, for the labels that point at a part.
  const svgParts = new Map(fs.existsSync(artDir) ? fs.readdirSync(artDir).filter((f) => f.endsWith(".svg")).map((f) => [f.slice(0, -4), svgPartsOf(fs.readFileSync(path.join(artDir, f), "utf8"))]) : []);
  problems.push(...checkStoryboard(sb, script, storyCatalog, validateProps, { claims: research ? usableClaimsOf(dir) : null, artParts, svgParts, glyphs: channelGlyphs(WORKSPACE, project.channel), pace: channel, pairArt, rasterNames: new Set(Object.keys(rasterArt(dir))), ...(strictArt ? { knownArt: new Set([...Object.keys(storyCatalog.art), ...artBrief.map((a) => a.name)]) } : {}) }));
  // Check "morph-silhouette": a morph's drawn art is a single path (the art phase checks it too, as it is drawn).
  for (const sc of sb.scenes.filter((s) => s.type === "morph")) {
    for (const side of ["from", "to"]) {
      const file = path.join(dir, "art", `${sc.props?.[side]?.art}.svg`);
      if (fs.existsSync(file)) problems.push(...checkSilhouette(sc.props[side].art, fs.readFileSync(file, "utf8")));
    }
  }
  // The files of the phases before the script, the sound effects and the art brief are held to their schemas too. A
  // project created before this check came in (CHECK_SINCE "file-schema") is only warned.
  problems.push(...fileSchemaProblems(dir, project.created));
  const brief = fs.existsSync(path.join(dir, "6-art-brief.json")) ? read(path.join(dir, "6-art-brief.json")).art : [];
  problems.push(...checkArtBrief(brief));
  // The checks a phase runs on what it makes run again here, so a file edited by hand or handed in from outside is
  // held to them too. The direction is not compared with the channel's other directions (whether it is new is a
  // question for when it is made, and later videos would count against an older one).
  const catalog = loadCatalog(WORKSPACE, project.channel, id);
  const direction = readDirection(dir);
  // Fields added to the direction after some videos were made (core/schemas/since.json) are required of every new
  // direction, but an older one may lack them: the renderer and the director then use the defaults those videos were
  // made with.
  if (direction)
    problems.push(
      ...schemaProblems("direction", direction, project.created).map((m) => `5-direction.json: ${m}`),
      ...checkDirection(direction, catalog, [], script, channel).map((m) => `5-direction.json: ${m}`),
    );
  const viewBoxOf = new Map([...brief.map((a) => [a.name, a.viewBox]), ...(direction?.backdrops ?? []).map((b) => [`${BACKDROP_PREFIX}${b.name}`, BACKDROP_VIEWBOX])]);
  if (fs.existsSync(path.join(dir, "art"))) {
    for (const f of fs.readdirSync(path.join(dir, "art")).filter((f) => f.endsWith(".svg"))) {
      const name = path.parse(f).name;
      problems.push(...checkSvg(name, fs.readFileSync(path.join(dir, "art", f), "utf8"), viewBoxOf.get(name) ?? "0 0 400 400"));
    }
  }
  if (fs.existsSync(path.join(dir, "music.json"))) {
    const music = read(path.join(dir, "music.json"));
    problems.push(...validateFile("music", music).map((m) => `music.json: ${m}`), ...checkMusic(music).map((m) => `music.json: ${m}`));
  }
  // Check "core-map": neither the channel's catalog nor the project's drawn art may take the map's names.
  const channelCatalog = channelPath(WORKSPACE, project.channel, "catalog.json");
  if (fs.existsSync(channelCatalog)) {
    const c = read(channelCatalog);
    problems.push(...checkMapNames({ scenes: Object.keys(c.scenes ?? {}), art: Object.keys(c.art ?? {}) }, `channel ${project.channel}:`));
  }
  problems.push(...channelCatalogProblems(WORKSPACE, project.channel), ...projectCatalogProblems(WORKSPACE, project.channel, id));
  if (fs.existsSync(path.join(dir, "art"))) {
    const drawn = fs.readdirSync(path.join(dir, "art")).filter((f) => /\.(svg|png|jpe?g|webp)$/i.test(f));
    problems.push(...checkMapNames({ art: drawn.map((f) => path.parse(f).name) }, "project"));
  }
  problems.push(...validateFile("laws", { laws: loadBaseLaws() }).map((m) => `core/laws.json: ${m}`));
  const lawsFile = channelPath(WORKSPACE, project.channel, "laws.json");
  if (fs.existsSync(lawsFile)) problems.push(...validateFile("laws", read(lawsFile)));
  try {
    loadLaws(WORKSPACE, project.channel);
  } catch (e) {
    problems.push(e.message);
  }
  problems.push(...importProblems([channelPath(WORKSPACE, project.channel), dir]));

  const tlPath = path.join(dir, "timeline.json");
  if (!fs.existsSync(tlPath)) return [...problems, "no voice yet (timeline.json missing): run vedee voice"];
  const tl = read(tlPath);
  const voice = projectVoice(dir, channel);
  if (tl.voice !== voice) problems.push(`voice is "${tl.voice}" but this project wants "${voice}": run vedee voice`);
  let speech = 0;
  for (const ch of script.chapters) {
    const clip = tl.clips?.[ch.id];
    if (!clip) {
      problems.push(`chapter ${ch.id} has no voice: run vedee voice`);
      continue;
    }
    if (!fs.existsSync(path.join(dir, "media", clip.file))) problems.push(`chapter ${ch.id}: audio file missing: run vedee voice`);
    if (clip.match < 0.9) problems.push(`chapter ${ch.id}: voice matches the script only ${Math.round(clip.match * 100)}% (needs 90%)`);
    speech += clip.duration;
    for (const b of ch.beats) if (!tl.beats?.[b.id]) problems.push(`beat ${b.id} has no voice: run vedee voice`);
  }
  // Check "tableau" with the voice (G5): each step settles before the next is said, and within its scene.
  problems.push(...checkTableauTiming(script, sb, tl, channel.format.fps, channel.pacing));
  // A transition needs a scene long enough to be seen in it, not one spent mostly arriving.
  const frames = loadCatalog(WORKSPACE, project.channel).transitionFrames;
  for (const sc of sceneTimes(dir, channel, script, sb, tl)) {
    const need = 3 * (frames[sc.transition] ?? 10);
    if (sc.duration < need) problems.push(`scene ${sc.id} lasts ${sc.duration} frames; its transition "${sc.transition}" takes ${frames[sc.transition]}, so the scene needs at least ${need}: choose a quicker transition`);
  }
  const { fps, durationSec } = channel.format;
  const { lead, gap } = channel.pacing;
  const total = speech + (script.chapters.length * (lead + gap)) / fps;
  if (total < durationSec[0] || total > durationSec[1])
    problems.push(`video would be ${total.toFixed(1)}s, channel allows ${durationSec[0]}–${durationSec[1]}s`);
  // Check "voice-pace" (law L-007): words per second of the voice, from the beats' own timings.
  const spans = Object.values(tl.beats ?? {});
  problems.push(...checkVoicePace({ words: spans.reduce((n, b) => n + (b.words?.length ?? 0), 0), seconds: spans.reduce((n, b) => n + (b.end - b.start), 0) }));
  // Check "voice-over-music" (law L-007). The music the renderer plays: the project's own bed, else the channel's.
  const voiceFiles = script.chapters.map((ch) => tl.clips?.[ch.id] && path.join(dir, "media", tl.clips[ch.id].file)).filter((f) => f && fs.existsSync(f));
  const channelMusic = channelPath(WORKSPACE, project.channel, "audio", "music");
  const bed = [path.join(dir, "media", "kit", "music", "bed.wav"), ...(fs.existsSync(channelMusic) ? fs.readdirSync(channelMusic).sort().filter((n) => /\.(wav|mp3)$/.test(n)).map((n) => path.join(channelMusic, n)) : [])].find((f) => fs.existsSync(f));
  if (bed && voiceFiles.length) {
    const voice = integratedLoudness(voiceFiles);
    const music = integratedLoudness([bed]);
    if (voice == null || music == null) problems.push("law L-007 (voice-over-music): could not measure the voice and music loudness (is ffmpeg installed?)");
    else problems.push(...checkVoiceOverMusic({ voice, music, volume: channel.audio.music.volume }));
  }
  return problems;
};

/**
 * Machine checks that must pass before a render. What a newer check finds in a project made before that check came
 * in (CHECK_SINCE) is printed as a warning and does not block: such videos are reviewed in stage C.
 */
const check = (id, opts) => {
  const { problems, warnings } = splitBySince(allProblems(id, opts), load(id).project.created);
  for (const w of warnings) console.warn(`${id}: warning (made before check ${checkOf(w)}, does not block): ${w}`);
  return problems;
};

/** Run one of the Claude-backed phases and record the outcome. Returns true when the pipeline may continue. */
const runPhase = async (id, phase, extra = {}, { holdGate = false } = {}) => {
  const { dir, project, channel } = load(id);
  console.log(`\n▸ ${id}: ${phase}`);
  const lock = readLock(dir);
  const artHashes = { ...lock.art };
  let result;
  try {
    result = await hostScope(path.join(dir, "work"), () => PHASE_FN[phase]({ workspace: WORKSPACE, dir, project, channel, validateProps, artHashes, ...extra }));
  } catch (e) {
    if (e instanceof HostWaiting) return waitForHost(id, phase, e);
    setPhase(dir, phase, "failed", e.message);
    if (e instanceof LlmError) fail(e.message);
    fail(`${phase} failed: ${e.message}`);
  }
  if (phase === "art") saveLock(dir, { ...readLock(dir), art: artHashes });
  const file = path.join(dir, outputOf(dir, id, phase));
  const problems = [...(SCHEMA_OF[phase] ? validateFile(SCHEMA_OF[phase], read(file)) : []), ...result.problems];
  // The composer and sound designer write settings; the synthesiser turns them into the project's kit.
  if (phase === "sound" && !problems.length && !(await runAsync(python(), ["core/pipeline/soundkit.py", "--project", id]))) problems.push("synthesising the sound kit failed");
  console.log(result.summary);
  if (problems.length) {
    setPhase(dir, phase, "failed", problems[0], result.usage);
    console.error(`\n${phase}: ${problems.length} problem(s). The file was kept for inspection: ${path.relative(WORKSPACE, file)}`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error(GATE_AFTER[phase] ? `Fix the file and run "vedee approve ${id} ${GATE_AFTER[phase]}", or re-run "vedee ${phase} ${id}".` : `Re-run "vedee ${phase} ${id}", or fix the file and run "vedee check ${id}".`);
    return false;
  }
  if (result.waiting?.length) {
    // Not a failure: a satellite is painting. The next run picks the phase up again.
    setPhase(dir, phase, "waiting", `chờ vệ tinh: ${result.waiting.join(", ")}`, result.usage);
    console.log(`\n${id}: waiting for ${result.waiting.length} picture(s) from a satellite: ${result.waiting.join(", ")}`);
    console.log(`  what to paint:  vedee next ${id} --json\n  hand one in:    vedee submit ${id} art/<name> <file> --provider <name> --model <name>\n  then:           vedee run ${id}`);
    return false;
  }
  record(id, phase);
  // A lead's review comes between the work and the owner's gate; the caller closes the gate after it.
  if (holdGate) return true;
  return closePhase(id, phase, result.usage);
};

/**
 * Runs `fn` on one project: holding its lock (work/.running, docs/plan/host-mode.md 6.4.1), so two `vedee` processes never
 * work on it at once, and inside its host scope, so an ask that goes to the host writes its ticket there. A command
 * that runs phases first drops the tickets nobody answered: it asks again for whatever it still needs.
 */
const onProject = async (id, command, fn, { runsPhases = false } = {}) => {
  const work = path.join(projectDir(id), "work");
  let release;
  try {
    release = lockProject(work, command);
  } catch (e) {
    if (e instanceof ProjectBusy) fail(`${id}: ${e.message}; run this again when it ends. Left behind by a crash on another machine: delete projects/${id}/work/.running`);
    throw e;
  }
  try {
    if (runsPhases) clearStaleTickets(work);
    return await hostScope(work, fn);
  } finally {
    release();
  }
};

// Commands that only read a project, or that must run beside one at work, take no lock: `answer` is how subagents
// hand in answers side by side, and `studio` stays open for as long as someone previews.
const UNLOCKED = new Set(["status", "show", "next", "check", "metrics", "frames", "studio", "answer", "entry"]);
// Commands that run phases, and so may ask the host.
const RUNS_PHASES = new Set(["run", "step", "review", "editor", "verifyChecked", "scriptReviewed", "artReviewed", ...PHASES]);
const isProject = (a) => typeof a === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(a) && fs.existsSync(path.join(projectsPath(WORKSPACE, a), "project.json"));

/**
 * A line of work stops at an ask the host has not answered (provider `host`, docs/plan/host-mode.md 6.3). Not a failure:
 * the phase waits, the other lines go on, and the next run replays the answers handed in.
 */
const waitForHost = (id, phase, e) => {
  setPhase(projectDir(id), phase, "waiting", `chờ chủ nhà: ${e.ticket.call}`);
  console.log(`\n${id}: ${phase} waits for the host to answer ${e.ticket.id} (${e.ticket.call})`);
  console.log(`  what to answer:  vedee next ${id} --json\n  hand it in:      vedee answer ${id} ${e.ticket.id} <file> --provider <name> --model <name>\n  then:            vedee run ${id}`);
  return false;
};

/** Ends a phase that passed: stops at its gate when the owner approves it by hand, otherwise marks it done. */
const closePhase = (id, phase, usage) => {
  const { dir, channel } = load(id);
  const gate = GATE_AFTER[phase];
  if (gate && channel.gates[gate] === "manual") {
    setPhase(dir, phase, "awaiting_approval", undefined, usage);
    console.log(`\nWaiting for you: ${gate === "angle" ? `vedee approve ${id} angle --pick <id>   (* = recommended)` : `vedee show ${id} script, then vedee approve ${id} script`}`);
    return false;
  }
  if (gate === "angle") setDecision(dir, "angle", read(artifactPath(dir, "angle")).recommended);
  setPhase(dir, phase, "done", undefined, usage);
  return true;
};

// ------------------------------------------------------------------ commands

Object.assign(commands, {
  /**
   * A new workspace: `vedee init <folder> [--channel <id>] [--name "<name>"]`. Copies the template channel
   * (core/workspace/template: a neutral brand, an open font, a sound kit synthesised from code, the template's
   * channel laws) and an empty projects/ and plan/. Base laws and the map of Vietnam come with Vedee, not the folder.
   */
  init(folder, ...rest) {
    if (!folder || folder.startsWith("--")) fail('usage: vedee init <folder> [--channel <id>] [--name "<name>"]');
    const flag = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
    const id = flag("--channel") ?? "example";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(`channel id "${id}": use lowercase letters and digits, words joined by single dashes`);
    const name = flag("--name");
    if (rest.includes("--name") && (!name || name.startsWith("--"))) fail('--name needs a value: --name "<name>"');
    const target = path.resolve(folder);
    // Never write over anything the folder already holds: init only makes a new workspace.
    const used = ["channels", "projects", "plan"].filter((d) => fs.existsSync(path.join(target, d)) && (!fs.statSync(path.join(target, d)).isDirectory() || fs.readdirSync(path.join(target, d)).length));
    if (used.length) fail(`${target} already has ${used.join(", ")}: init only makes a new workspace`);
    const template = corePath("workspace", "template");
    const copy = (from, to) => fs.cpSync(from, to, { recursive: true, force: false, errorOnExist: true });
    fs.mkdirSync(path.join(target, "projects"), { recursive: true });
    copy(path.join(template, "channels", "example"), path.join(target, "channels", id));
    copy(path.join(template, "plan"), path.join(target, "plan"));
    // Stored without its dot so packaging keeps it.
    if (!fs.existsSync(path.join(target, ".gitignore"))) fs.copyFileSync(path.join(template, "gitignore"), path.join(target, ".gitignore"));
    // LF on every checkout: the lock fingerprints files by their bytes.
    if (!fs.existsSync(path.join(target, ".gitattributes"))) fs.copyFileSync(path.join(template, "gitattributes"), path.join(target, ".gitattributes"));
    // How to work in the workspace, for whoever (or whichever agent) opens it next.
    if (!fs.existsSync(path.join(target, "CLAUDE.md"))) fs.copyFileSync(path.join(template, "CLAUDE.md"), path.join(target, "CLAUDE.md"));
    const chFile = path.join(target, "channels", id, "channel.json");
    const ch = read(chFile);
    write(chFile, { ...ch, id, name: name ?? ch.name });
    const problems = validateFile("channel", resolveChannel(read(chFile)));
    if (problems.length) fail(`the new channel.json is not valid: ${problems.join("; ")}`);
    const ws = JSON.stringify(target);
    console.log(`workspace ready: ${target}
  channel: channels/${id}/  (edit channel.json: name, editorial, theme; laws.json: the channel's own laws)
  next:    VEDEE_WORKSPACE=${ws} npm run vedee -- new "<keyword>"
           VEDEE_WORKSPACE=${ws} npm run vedee -- run <project>`);
  },

  new(keyword, ...flags) {
    if (!keyword) fail('usage: vedee new "<keyword>" [--channel <id>]');
    const ci = flags.indexOf("--channel");
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = ci >= 0 ? flags[ci + 1] : channels[0];
    if (!channels.includes(channel)) fail(`unknown channel "${channel}". Have: ${channels.join(", ")}`);
    const id = `${today().slice(0, 7)}-${slugify(keyword)}`;
    const dir = projectsPath(WORKSPACE, id);
    if (fs.existsSync(dir)) fail(`project "${id}" already exists`);
    for (const d of ["art", "scenes", "media", "out"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
    write(path.join(dir, "project.json"), {
      id,
      title: keyword,
      keyword,
      channel,
      core: CORE_VERSION,
      created: today(),
      phases: Object.fromEntries(PHASES.map((p) => [p, { status: "pending" }])),
    });
    fs.writeFileSync(
      path.join(dir, "index.tsx"),
      `// Project "${keyword}": illustrations and scenes only this video needs.\nimport type { Extension } from "@vedee/core";\n\nconst project: Extension = { scenes: {}, art: {} };\n\nexport default project;\n`,
    );
    console.log(`created projects/${id}`);
    return id;
  },

  status() {
    const ids = fs.readdirSync(projectsPath(WORKSPACE)).filter((id) => fs.existsSync(projectsPath(WORKSPACE, id, "project.json")));
    const mark = { done: "✓", skipped: "–", pending: "·", awaiting_approval: "?", failed: "✗", waiting: "…" };
    console.log(`${"project".padEnd(28)} ${"channel".padEnd(10)} ${PHASES.map((p) => p.slice(0, 6).padEnd(7)).join("")}`);
    for (const id of ids) {
      const p = read(projectsPath(WORKSPACE, id, "project.json"));
      const cell = (ph) => {
        if (p.phases[ph]?.status !== "done") return mark[p.phases[ph]?.status] ?? " ";
        const stale = staleInputs(id, ph);
        // The video is not kept in git: on a machine without it, the review cannot be compared, which is not the
        // same as out of date.
        if (ph === "review" && stale.length === 1 && stale[0] === "video" && !fs.existsSync(path.join(projectDir(id), "out", `${id}.mp4`))) return "○";
        return stale.length ? "~" : "✓";
      };
      const faults = projectIssues(projectDir(id)).length;
      console.log(`${p.id.padEnd(28)} ${p.channel.padEnd(10)} ${PHASES.map((ph) => cell(ph).padEnd(7)).join("")}${faults ? ` ${faults} lỗi code` : ""}`);
    }
    console.log("\n✓ done   ~ done but out of date   ○ video not on this machine   – skipped   · pending   ? awaiting approval   … waiting for a satellite   ✗ failed");
  },

  /**
   * `vedee metrics <project>` (Q+3): how much the picture changes, from the layout measurements (taken now when there
   * are none) and the scene times. Writes work/metrics.json; reports only, never blocks.
   */
  metrics(id) {
    const { dir, channel } = load(id);
    const layoutFile = path.join(dir, "work", "layout.json");
    if (!fs.existsSync(layoutFile) && !run(process.execPath, [corePath("cli", "vedee.mjs"), "layout", id])) fail(`${id}: could not measure the layout (vedee layout ${id})`);
    if (!fs.existsSync(layoutFile)) fail(`${id}: no layout measurements in work/layout.json`);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const typeOf = new Map(sb.scenes.map((sc) => [sc.id, sc.type]));
    const times = sceneTimes(dir, channel, script, sb, read(path.join(dir, "timeline.json"))).map((t) => ({ ...t, type: typeOf.get(t.id) }));
    const m = visualMetrics(read(layoutFile), times, channel.format.fps);
    // `inputs`: what these numbers were measured from, so a reader can tell they are stale without trusting file times.
    write(path.join(dir, "work", "metrics.json"), { core: CORE_VERSION, inputs: metricsInputs(dir), ...m });
    console.log(`${id}: ${m.seconds} giây, ${m.scenes} cảnh, ${m.events} sự kiện hình (${m.eventsPerMinute}/phút), ${m.motions} chuyển động`);
    console.log(`  khoảng không có sự kiện hình dài nhất: ${m.longestQuiet.seconds} giây (sau một sự kiện ở ${m.longestQuiet.after})`);
    console.log(`  loại cảnh: ${Object.entries(m.sceneTypes).map(([t, v]) => `${t} ${v.count} (${v.share}%)`).join(", ")}`);
    return m;
  },

  /**
   * `vedee issues [--write]` (Q4): every project's open renderer faults, and the tasks for Vedee: each kind of fault
   * open in two videos or more. `--write` (re)writes each reviewed project's work/core-issues.json from its review,
   * with frames when the video is on this machine.
   */
  issues(...flags) {
    const ids = fs.readdirSync(projectsPath(WORKSPACE)).filter((id) => fs.existsSync(projectsPath(WORKSPACE, id, "project.json")));
    const byProject = Object.fromEntries(ids.map((id) => [id, flags.includes("--write") ? writeCoreIssues(id) : projectIssues(projectDir(id))]));
    let open = 0;
    for (const [id, issues] of Object.entries(byProject)) {
      if (!issues.length) continue;
      open += issues.length;
      console.log(`${id}: ${issues.length} lỗi trong code dựng hình`);
      for (const i of issues) console.log(`  ${i.severity === "blocker" ? "✗" : "·"} ${i.scene} [${i.kind}] ${i.note}${i.frame ? `  (${path.posix.join("projects", id, i.frame)})` : ""}`);
    }
    if (!open) return console.log("no open faults in Vedee's code");
    const tasks = coreTasks(byProject);
    console.log(tasks.length ? `\nViệc cần sửa ở Vedee (lặp ở từ hai video):` : "\nNo kind of fault repeats across videos yet.");
    for (const t of tasks) {
      console.log(`- ${t.label} [${t.kind}]: ${t.seen.length} chỗ ở ${t.projects.length} video (${t.projects.join(", ")})`);
      for (const s of t.seen) console.log(`    ${s.project} ${s.scene}${s.frame ? ` (${path.posix.join("projects", s.project, s.frame)})` : ""}: ${s.note}`);
    }
    return tasks;
  },

  /**
   * `vedee migrate <project>`: move a project made for an older core release to this one. Every check runs first;
   * the project's `core` is raised only when they all pass, so a project never claims a release it does not meet.
   */
  migrate(id) {
    if (!id) fail("usage: vedee migrate <project>");
    const { dir, project } = load(id);
    if (sameRelease(project.core) && project.core === CORE_VERSION) return console.log(`${id}: already on core ${CORE_VERSION}`);
    const problems = check(id, { anyCore: true });
    if (problems.length) fail(`${id} cannot move from core ${project.core} to ${CORE_VERSION} yet, ${problems.length} problem(s):\n  - ${problems.join("\n  - ")}`);
    write(path.join(dir, "project.json"), { ...read(path.join(dir, "project.json")), core: CORE_VERSION });
    console.log(`${id}: moved from core ${project.core} to ${CORE_VERSION}`);
  },

  check(id) {
    const problems = check(id);
    if (problems.length) {
      console.error(`${id}: ${problems.length} problem(s)`);
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    console.log(`${id}: all checks passed`);
  },

  /**
   * The checks on the storyboard as it stands; a project that has no voice yet is not a fault of the storyboard.
   * As the storyboard phase holds it: every picture it names is shared art or in 6-art-brief.json (strictArt).
   */
  storyboardProblems: (id) => check(id, { strictArt: true }).filter((p) => !p.startsWith("no voice yet")),

  /**
   * `vedee resolve <project> storyboard`: the person mended the scenes the director returned by hand. The checks must pass
   * on the storyboard as it stands; then the saved notes and the rejected attempt are dropped and the phase is done, so
   * `vedee run` does not apply the notes again over the person's work.
   */
  resolve(id, phase) {
    if (phase === "direction") return commands.resolveDirection(id);
    if (phase !== "storyboard") fail("usage: vedee resolve <project> storyboard | direction");
    const { dir } = load(id);
    if (!fs.existsSync(path.join(dir, "6-storyboard.json"))) fail(`${id}: there is no 6-storyboard.json to resolve; run: vedee storyboard ${id}`);
    const problems = commands.storyboardProblems(id);
    if (problems.length) {
      console.error(`${id}: the storyboard still has ${problems.length} problem(s); mend them, then vedee resolve ${id} storyboard again`);
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    const had = savedStoryboardNotes(dir).length;
    dropStoryboardNotes(dir);
    setPhase(dir, "storyboard", "done");
    record(id, "storyboard");
    console.log(`${id}: storyboard resolved${had ? ` (${had} saved note(s) of the director dropped)` : ""}; continue with: vedee run ${id}`);
  },

  /**
   * `vedee resolve <project> direction`: the script's words changed after the direction was made (an approved script
   * reworded), and the person keeps the direction, hand mends included. The direction's checks run against the script
   * as it stands; when they pass the direction is recorded as current, so `vedee run` does not redo direction,
   * storyboard and art from scratch. A storyboard that is out of date only because of the script is checked and
   * recorded with it; anything else (art, sound, voice) is left as it is, to be judged on its own inputs.
   */
  resolveDirection(id) {
    const { dir, project, channel } = load(id);
    const direction = readDirection(dir);
    if (!direction) fail(`${id}: there is no 5-direction.json to resolve; run: vedee direction ${id}`);
    if (!fs.existsSync(path.join(dir, "4-script.json"))) fail(`${id}: there is no 4-script.json; run: vedee script ${id}`);
    // Only the script's words may have moved: when the channel's laws or editorial changed too, the direction was made
    // for other rules, and passing checkDirection is not enough to call it current.
    const others = staleInputs(id, "direction").filter((k) => k !== "4-script.json");
    if (others.length) fail(`${id}: the direction is also out of date because ${others.join(", ")} changed, so it cannot be kept as it is; write it again: vedee redo ${id} direction`);
    const script = read(path.join(dir, "4-script.json"));
    const catalog = loadCatalog(WORKSPACE, project.channel, id);
    const problems = [...schemaProblems("direction", direction, project.created), ...checkDirection(direction, catalog, [], script, channel)];
    if (problems.length) {
      console.error(`${id}: the direction does not fit the script as it stands (${problems.length} problem(s)); it is left as it is`);
      for (const p of problems) console.error(`  - ${p}`);
      console.error(`  mend 5-direction.json and resolve again, or write it again: vedee redo ${id} direction`);
      process.exit(1);
    }
    setPhase(dir, "direction", "done");
    record(id, "direction");
    const kept = ["direction"];
    // The storyboard reads the script too. When the script is all that moved it, hold it to its checks and keep it.
    const sbDone = project.phases.storyboard?.status === "done" && fs.existsSync(path.join(dir, "6-storyboard.json"));
    if (sbDone && staleInputs(id, "storyboard").join() === "4-script.json") {
      const sbProblems = check(id, { strictArt: true }).filter((p) => !p.startsWith("no voice yet"));
      if (sbProblems.length) {
        console.log(`${id}: the storyboard no longer fits the script (${sbProblems.length} problem(s)); vedee run will redo it`);
        for (const p of sbProblems) console.log(`  - ${p}`);
      } else {
        record(id, "storyboard");
        kept.push("storyboard");
      }
    }
    console.log(`${id}: ${kept.join(" and ")} kept for the script as it stands; continue with: vedee run ${id}`);
  },

  /**
   * The laws a channel answers to, base laws (core/laws.json) and its own: `vedee law list [channel]`, or
   * `vedee law add "<rule>" --why "<reason>" [--applies storyboard,art] [--channel <id>]`.
   * A law added here goes to the channel's own laws.json and is told to every agent it applies to from the next
   * run on. Base laws are changed in core/laws.json, in Vedee itself. Making a machine check for it
   * is a code change in core/pipeline/phases.mjs.
   */
  law(sub, ...rest) {
    const flag = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = flag("--channel") ?? (sub === "list" && rest[0] ? rest[0] : channels[0]);
    if (!channels.includes(channel)) fail(`no channel "${channel}" (channels: ${channels.join(", ")})`);
    const file = channelPath(WORKSPACE, channel, "laws.json");
    const data = fs.existsSync(file) ? read(file) : { laws: [] };
    const baseIds = new Set(loadBaseLaws().map((l) => l.id));
    if (sub === "list") {
      for (const l of loadLaws(WORKSPACE, channel))
        console.log(`${l.id}  ${l.rule}\n       vì: ${l.why}\n       áp dụng: ${l.applies.join(", ")}   kiểm tra máy: ${checkText(l) ?? "chưa có (chỉ nhắc trong lời dặn)"}   ${baseIds.has(l.id) ? "luật nền (core)" : `luật kênh ${channel}`}\n`);
      return;
    }
    if (sub === "add") {
      const rule = rest[0];
      const why = flag("--why");
      if (!rule || rule.startsWith("--") || !why) fail('usage: vedee law add "<rule>" --why "<reason>" [--applies storyboard,art] [--channel <id>]');
      const applies = (flag("--applies") ?? "direction,storyboard,art,sound").split(",");
      // A channel's new laws are numbered from L-101: base laws stay below L-100, so a later Vedee can add a
      // base law without taking an id a workspace already uses.
      const nextId = nextChannelLawId(WORKSPACE, channel);
      data.laws.push({ id: nextId, rule, why, applies, check: null, origin: `${today()}, thêm bằng lệnh vedee law add.` });
      const problems = validateFile("laws", data);
      if (problems.length) fail(problems.join("; "));
      write(file, data);
      console.log(`added ${nextId} to channels/${channel}/laws.json (no machine check yet: agents are told, nothing verifies it)`);
      return;
    }
    fail('usage: vedee law list [channel] | vedee law add "<rule>" --why "<reason>"');
  },

  /**
   * A channel's settings. `show` prints what the channel works with (its channel.json over Vedee's base,
   * core/channel-defaults.json); `trim` rewrites channel.json to only what differs from the base, so that later
   * defaults reach it. Trimming never changes the settings: it checks that they resolve the same before writing.
   */
  channel(sub, id) {
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = id ?? channels[0];
    if (!["show", "trim"].includes(sub)) fail("usage: vedee channel show|trim [channel]");
    if (!channels.includes(channel)) fail(`no channel "${channel}" (channels: ${channels.join(", ")})`);
    const file = channelPath(WORKSPACE, channel, "channel.json");
    const resolved = readChannel(WORKSPACE, channel);
    const problems = validateFile("channel", resolved);
    if (problems.length) fail(`channels/${channel}/channel.json is not valid: ${problems.join("; ")}`);
    if (sub === "show") return console.log(JSON.stringify(resolved, null, 2));
    // id, name and editorial are the channel's own: always written, even if they happen to match the base.
    const own = Object.fromEntries(["id", "name", "editorial"].map((k) => [k, resolved[k]]));
    const trimmed = { ...own, ...settingsDiff(channelDefaults(), resolved) };
    if (JSON.stringify(resolveChannel(trimmed)) !== JSON.stringify(resolved)) fail("trimming would change the settings; channel.json left as it is");
    write(file, trimmed);
    const kept = Object.keys(trimmed).filter((k) => !(k in own));
    console.log(`channels/${channel}/channel.json: keeps id, name, editorial${kept.length ? ` and what differs from Vedee's base: ${kept.join(", ")}` : ""}`);
  },

  /** Show which outside tools Vedee can use on this machine. `vedee tools test` asks the image tool for one picture. */
  async tools(sub) {
    let llm = "none";
    try {
      llm = backend();
    } catch {
      // none
    }
    const configured = loadImageTools(WORKSPACE);
    const image = detectImageTool(WORKSPACE);
    console.log(`Claude backend:  ${llm}`);
    console.log(`Image tool:      ${image ? image.name : "none detected"}  (configured in vedee.tools.json: ${configured.map((t) => t.name).join(", ") || "none"})`);
    if (!image) console.log('                 Illustrations marked "raster" are drawn as vector until one is available.');
    if (sub !== "test") return;
    if (!image) fail("no image tool to test: install one and list it in vedee.tools.json");
    if (image.satellite) fail(`${image.name} is a satellite: it paints outside Vedee and hands pictures in with \`vedee submit\`, so there is nothing to run from here`);
    // One harmless picture, written to a scratch folder, to prove the tool really produces a file here.
    const dir = path.join(WORKSPACE, ".vedee", "tool-test");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    console.log(`\nAsking ${image.name} for one test picture (this can take a minute)…`);
    const started = Date.now();
    const { file, error } = await generateImage(image, "A single red apple on a wooden table, flat illustration, plain cream background.", path.join(dir, "test"));
    if (error) fail(`image tool test failed: ${error}`);
    console.log(`OK: ${path.relative(WORKSPACE, file)}  (${Math.round(fs.statSync(file).size / 1024)} KB, ${path.extname(file).slice(1)}, ${Math.round((Date.now() - started) / 1000)}s)`);
  },

  /**
   * What this machine offers Vedee, and for each missing thing: the phases it stops, how to get it, and what Vedee
   * does instead; then every model provider the workspace allows (docs/plan/providers.md): access, interface, and the
   * capabilities a probe verified. `--probe [<provider>]` runs the capability-probes first (a small paid call per
   * provider found) and keeps what they find in .vedee/providers.json; without it nothing is called. `--json` is for
   * agents. Exits with an error only when the workspace itself is missing; a missing tool is reported, not fatal.
   */
  async doctor(...flags) {
    const at = flags.indexOf("--probe");
    const only = at >= 0 && flags[at + 1] && !flags[at + 1].startsWith("--") ? flags[at + 1] : null;
    if (only && !PROVIDERS.includes(only)) fail(`--probe takes a provider name: ${PROVIDERS.join(", ")}`);
    const env = probeEnvironment({ workspace: WORKSPACE, coreRoot: CORE_ROOT });
    if (at >= 0) console.error(`Dò năng lực ${only ?? "mọi provider tìm thấy"} (mỗi provider một lần gọi nhỏ, có thể tính phí)…`);
    const { providers, problems, notes } = await providerReport({ workspace: WORKSPACE, probe: at >= 0, only });
    const report = { core: CORE_VERSION, workspace: WORKSPACE, node: process.versions.node, capabilities: env, providers, ...(problems.length ? { toolsProblems: problems } : {}), ...(notes.length ? { toolsNotes: notes } : {}) };
    if (flags.includes("--json")) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(`vedee ${CORE_VERSION}, workspace ${WORKSPACE}, node ${process.versions.node}\n`);
      for (const c of env) {
        console.log(`${c.ok ? "✓" : "✗"} ${c.key.padEnd(13)} ${c.found}`);
        if (c.ok) continue;
        console.log(`  cần cho:   ${c.neededBy.join(", ")}`);
        console.log(`  cách có:   ${c.fix}`);
        console.log(`  nếu thiếu: ${c.fallback ?? "các pha trên không chạy được trên máy này"}`);
      }
      console.log("\nprovider (access, interface): năng lực đã xác minh");
      for (const p of providers) {
        const mark = p.usable === true ? "✓" : p.usable === null ? "?" : "✗";
        const caps = p.capabilities.verified.length ? p.capabilities.verified.join(", ") : p.capabilities.declared.length ? `tự khai: ${p.capabilities.declared.join(", ")}` : "";
        const why = p.problem ?? (p.usable === null ? "chưa dò: vedee doctor --probe" : p.found ? "" : p.detail);
        console.log(`${mark} ${p.id.padEnd(26)} ${[p.access, p.interface].filter(Boolean).join(", ").padEnd(20)} ${[caps, why].filter(Boolean).join("; ")}${p.capabilities.stale ? " (kết quả dò đã cũ)" : ""}`);
      }
      for (const m of [...problems, ...notes]) console.log(`  vedee.tools.json: ${m}`);
    }
    if (!env.find((c) => c.key === "workspace").ok) process.exitCode = 1;
  },

  /**
   * The work a project waits for now, as work orders any agent can follow: `vedee next <project> [--json]`.
   * Read-only. Lists the first phase that is not done and current, or one per line of work where the lines run
   * side by side. Each item says who acts (the owner at a gate, otherwise Vedee through `vedee run`), what is
   * made, from which files, against which schema, laws and criteria, and what this machine lacks for it.
   */
  next(id, ...flags) {
    if (!id || id.startsWith("--")) fail("usage: vedee next <project> [--json]");
    const { dir, project, channel } = load(id);
    const env = probeEnvironment({ workspace: WORKSPACE, coreRoot: CORE_ROOT });
    const laws = loadLaws(WORKSPACE, project.channel);
    const rel = (p) => path.relative(WORKSPACE, p);
    // Asks waiting for the host (provider `host`), from every line of work: the host may answer them side by side.
    const asks = pendingTickets(path.join(dir, "work")).map((t) => ({
      id: t.id,
      call: t.call,
      needs: { schema: Boolean(t.schema), search: t.search ?? 0, vision: (t.images ?? []).length > 0, effort: t.effort },
      ...(t.expects ? { expects: t.expects } : {}),
      ...(t.order ? { order: t.order } : {}),
      ticket: rel(path.join(dir, "work", "asks", `${t.id}.json`)),
      images: (t.images ?? []).map((i) => rel(path.resolve(i))),
      answer: `vedee answer ${id} ${t.id} <file> --provider <name> --model <name>`,
    }));

    // The same reading of a phase as `step`, without acting on it.
    const pending = (phase) => {
      const state = project.phases[phase].status;
      if (state === "skipped") return null;
      const gate = GATE_AFTER[phase];
      if (state === "awaiting_approval") return { state: "awaiting-approval", gate };
      if (state === "waiting") return { state: String(project.phases[phase].note ?? "").startsWith("chờ chủ nhà") ? "waiting-for-host" : "waiting-for-satellite" };
      if (state !== "done") return { state: state === "failed" ? "failed" : "pending" };
      let changed = staleInputs(id, phase);
      if (PHASE_FN[phase]) changed = changed.filter((k) => !k.startsWith("channel.") && k !== "scene catalog");
      if (phase === "review" && changed.length === 1 && changed[0] === "video" && !fs.existsSync(path.join(dir, "out", `${id}.mp4`))) return null;
      const approval = gate ? approvalOf(id, gate) : null;
      if (changed.length) return { state: approval ? "approved-but-out-of-date" : "out-of-date", changed, gate };
      if (approval && approval.output !== outputHash(id, phase)) return { state: "edited-after-approval", gate };
      return null;
    };

    const order = (phase, p) => {
      const info = PHASE_INFO[phase];
      const ownerActs = ["awaiting-approval", "approved-but-out-of-date", "edited-after-approval"].includes(p.state);
      // Raster illustrations a satellite paints: what to paint, and how to hand each in.
      const imageTool = detectImageTool(WORKSPACE);
      const requests = phase === "art" && imageTool?.satellite ? rasterOrders({ workspace: WORKSPACE, dir, project, channel, artHashes: readLock(dir).art ?? {} }) : [];
      const satelliteActs = p.state === "waiting-for-satellite" && requests.length > 0;
      const hostActs = p.state === "waiting-for-host" && asks.length > 0;
      const approve = `vedee approve ${id} ${p.gate}${p.gate === "angle" ? " --pick <id>" : ""}`;
      const missing = env.filter((c) => !c.ok && info.needs.includes(c.key)).map((c) => ({ key: c.key, fix: c.fix, fallback: c.fallback }));
      const criteria = CRITERIA_ROLE[phase] ? criteriaFor(dir, CRITERIA_ROLE[phase]) : [];
      return {
        phase,
        state: p.state,
        ...(p.changed ? { changed: p.changed } : {}),
        ...(project.phases[phase].note ? { note: project.phases[phase].note } : {}),
        maker: info.maker,
        acceptor: info.acceptor,
        deliverable: info.deliverable,
        output: rel(path.join(dir, outputOf(dir, id, phase))),
        schema: info.schema ? `core/schemas/${info.schema}.schema.json` : null,
        inputs: Object.keys(inputsOf(id, phase)).filter((k) => /\.json$/.test(k) && fs.existsSync(path.join(dir, k))).map((k) => rel(path.join(dir, k))),
        laws: laws.filter((l) => l.applies.includes(phase)).map((l) => ({ id: l.id, rule: l.rule, check: checkText(l) })),
        criteria,
        who: ownerActs ? "owner" : satelliteActs ? "satellite" : hostActs ? "host" : "vedee",
        command: ownerActs
          ? p.state === "approved-but-out-of-date" ? [`vedee redo ${id} ${phase}`, approve] : [approve]
          : satelliteActs ? [...requests.map((r) => submitCommand(id, r.item)), `vedee run ${id}`]
          : hostActs ? [...asks.map((a) => a.answer), `vedee run ${id}`] : [`vedee run ${id}`],
        missing,
        // Which phases a satellite can hand work in for today (`vedee submit`), may later, or never will.
        satellite: phase === "art" ? "raster" : info.satellite ? "planned" : "never",
        _requests: requests,
      };
    };

    const items = [];
    const grouped = new Set(PARALLEL.flat());
    for (const phase of PHASES) {
      if (grouped.has(phase)) {
        if (phase !== PARALLEL[0][0]) continue;
        for (const line of PARALLEL) {
          const first = line.map((ph) => [ph, pending(ph)]).find(([, p]) => p);
          if (first) items.push(order(...first));
        }
        if (items.length) break;
        continue;
      }
      const p = pending(phase);
      if (p) {
        items.push(order(phase, p));
        break;
      }
    }
    // How a satellite works with these orders: the guide that ships with Vedee.
    const guide = path.relative(WORKSPACE, path.join(CORE_ROOT, "docs", "guide", "provider-guide.md"));
    // v2: every piece of work waiting for a hand-in is an entry of `orders`: a host's ticket (hand in with `vedee answer`)
    // or a raster picture to paint (hand in with `vedee submit`). `asks` and `items[].requests` of v1 are gone.
    const requestsOf = items.flatMap((it) => it._requests ?? []);
    const orders = [
      ...asks.map((a) => ({
        id: a.id,
        call: a.call,
        handIn: { via: "answer", ticket: a.ticket },
        needs: a.needs,
        ...(a.expects ? { expects: a.expects } : {}),
        ...(a.order ? { order: a.order } : {}),
        images: a.images,
        command: a.answer,
      })),
      ...requestsOf.map((r) => ({
        id: r.id,
        call: "art",
        handIn: { via: "submit", item: r.item },
        needs: { schema: false, search: 0, vision: r.asset?.operation === "edit", effort: null },
        images: [],
        order: r,
        command: submitCommand(id, r.item),
      })),
    ];
    for (const it of items) delete it._requests;
    const result = { version: NEXT_VERSION, project: id, channel: channel.id, core: CORE_VERSION, guide, finished: items.length === 0, items, orders };
    // What is printed is held to its schema, so a reader never meets a shape the schema does not describe.
    const broken = validateFile("next", result);
    if (broken.length) throw new Error(`vedee next made output that breaks its schema: ${broken.join("; ")}`);
    if (flags.includes("--json")) return console.log(JSON.stringify(result, null, 2));
    if (!items.length) return console.log(`${id}: xong, không còn việc nào chờ`);
    for (const o of orders.filter((o) => o.handIn.via === "answer")) console.log(`${id}: phiếu ${o.id} (${o.call}) chờ chủ nhà trả lời: ${o.handIn.ticket}\n  lệnh:        ${o.command}\n`);
    if (items.some((it) => it.who === "satellite")) console.log(`hướng dẫn cho vệ tinh: ${guide}\n`);
    for (const it of items) {
      console.log(`${id}: ${it.phase} (${it.state}) — ${it.deliverable}`);
      console.log(`  ai làm:      ${it.who === "owner" ? "chủ kênh" : `${it.maker}, nghiệm thu: ${it.acceptor}`}`);
      console.log(`  ghi ra:      ${it.output}${it.schema ? `  (schema ${it.schema})` : ""}`);
      if (it.inputs.length) console.log(`  đọc từ:      ${it.inputs.join(", ")}`);
      if (it.laws.length) console.log(`  luật:        ${it.laws.map((l) => l.id).join(", ")}`);
      if (it.changed) console.log(`  đã đổi:      ${it.changed.join(", ")}`);
      if (it.note) console.log(`  ghi chú:     ${it.note}`);
      for (const m of it.missing) console.log(`  thiếu ${m.key}: ${m.fallback ?? m.fix}`);
      for (const o of orders.filter((o) => o.handIn.via === "submit" && it.phase === "art")) console.log(`  ảnh cần vẽ:  ${o.handIn.item.replace(/^art\//, "")}${o.order?.asset?.operation === "edit" ? " (sửa hình đã có)" : ""}${o.order?.previous ? `, đạo diễn trả lại: ${o.order.previous.note}` : ""}`);
      console.log(`  lệnh:        ${it.command.join("  &&  ")}\n`);
    }
  },

  /**
   * A raster illustration painted outside Vedee, by a satellite (docs/plan/providers.md, stage 2):
   * `vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]`.
   * The picture passes the same machine checks as one from an image tool, or nothing is written and the problems
   * are printed for the satellite to fix. Once in, it is fingerprinted like any illustration, and who painted it is
   * kept in art/manifest.json. A picture handed in after the art phase finished opens that phase again (only it:
   * the voice is never redone for a picture), so the director looks at it before it reaches a video.
   */
  submit(id, item, file, ...flags) {
    const usage = "usage: vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]";
    if ([id, item, file].some((a) => !a || a.startsWith("--"))) fail(usage);
    const flag = (name) => {
      const v = flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined;
      if (flags.includes(name) && (!v || v.startsWith("--"))) fail(`${name} needs a value. ${usage}`);
      return v;
    };
    const provider = flag("--provider");
    const model = flag("--model");
    if (!provider || !model) fail(`--provider and --model are required: they are how a picture is traced back. ${usage}`);
    const m = /^art\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(item);
    if (!m) fail(`"${item}": only raster illustrations can be handed in, as art/<name>`);
    const name = m[1];
    const { dir, project, channel } = load(id);
    const items = rasterItems(dir, channel);
    const a = items.find((x) => x.name === name);
    if (!a) fail(`${id}: the art brief has no raster illustration "${name}" (raster: ${items.map((x) => x.name).join(", ") || "none"})`);
    const lock = readLock(dir);
    if (name in rasterArt(dir) && lock.art?.[name] === a.fingerprint)
      fail(`${id}: art/${name} is already painted for this description and style. A new picture follows a director's note or a changed description.`);
    const src = path.resolve(file);
    if (!fs.existsSync(src)) fail(`no file ${file}`);
    const problems = checkRasterImage(name, src, { aspect: "square", paper: a.paper });
    if (problems.length) fail(`${id}: art/${name} was not accepted; nothing was written:\n  - ${problems.join("\n  - ")}`);
    const promptFile = flag("--prompt-file");
    if (promptFile && !fs.existsSync(promptFile)) fail(`no file ${promptFile}`);
    const prompt = promptFile ? fs.readFileSync(promptFile, "utf8") : rasterOrderPrompt(a, readImageRequests(dir));

    const format = imageFormat(src);
    // The ledger (work/asks.json): this hand-in, as a submission v1, with the file and what it was checked as.
    const submission = {
      version: SUBMISSION_VERSION,
      order: `art-${a.fingerprint.slice(0, 12)}`, // the id of the work order this hand-in answers (rasterOrders, phases.mjs)
      project: id,
      item,
      agent: "illustrator",
      role: "maker",
      by: { provider, access: null, model, declared: true },
      via: "submit",
      files: [{ path: `art/${name}.${format}`, sha256: crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex") }],
      promptHash: sha(prompt),
      usage: { input: 0, output: 0, searches: 0, images: 1 },
      check: { ok: true, problems: [] },
      at: new Date().toISOString(),
      call: "art",
    };
    const broken = submissionProblems(submission);
    if (broken.length) fail(`${id}: art/${name} was not accepted; nothing was written:\n  - ${broken.join("\n  - ")}`);
    const artDir = path.join(dir, "art");
    fs.mkdirSync(artDir, { recursive: true });
    for (const ext of [".png", ".jpg", ".jpeg", ".webp", ".svg"]) fs.rmSync(path.join(artDir, `${name}${ext}`), { force: true });
    fs.copyFileSync(src, path.join(artDir, `${name}.${format}`));
    lock.art = { ...(lock.art ?? {}), [name]: a.fingerprint };
    const reopen = project.phases.art.status === "done";
    if (reopen) delete lock.phases.art;
    saveLock(dir, lock);
    const manifestFile = path.join(artDir, "manifest.json");
    const manifest = fs.existsSync(manifestFile) ? read(manifestFile) : { style: artStyleOf(dir, channel).styleHash, art: {} };
    manifest.art[name] = a.fingerprint;
    const snapshot = flag("--snapshot");
    manifest.provenance = {
      ...(manifest.provenance ?? {}),
      [name]: { provider, model, ...(snapshot ? { snapshotId: snapshot } : {}), promptHash: sha(prompt), references: [], at: new Date().toISOString() },
    };
    write(manifestFile, manifest);
    if (reopen) setPhase(dir, "art", "pending", `art/${name} handed in by ${provider}: the director looks at it again`);
    recordSubmission(path.join(dir, "work"), submission);
    logWork(dir, "submit", { item, provider, model, ...(snapshot ? { snapshotId: snapshot } : {}), format, promptHash: sha(prompt) });
    console.log(`${id}: art/${name} accepted (${format}, ${provider} ${model})${reopen ? "; the art phase is open again for the director's review" : ""}. Continue with: vedee run ${id}`);
  },

  /** Record the project's current files as the baseline, e.g. after migrating or hand-writing them. */
  lock(id) {
    const { dir, project } = load(id);
    const before = readLock(dir);
    const video = path.join(dir, "out", `${id}.mp4`);
    // The rendered video is not kept in git, so a machine without it can still keep an approved video as it is,
    // but only for a new core: the approved video's fingerprint is carried over, never replaced by "missing".
    // Anything else that changed since the render means the video on the owner's machine no longer matches;
    // that needs the video (re-render, or lock where it is).
    const carry = !fs.existsSync(video) && before.phases.render && before.phases.review;
    if (carry) {
      const changed = staleInputs(id, "render").filter((k) => k !== "core");
      if (changed.length)
        fail(`${id}: ${changed.join(", ")} changed since the render, and ${path.relative(WORKSPACE, video)} is not on this machine. Lock on the machine that has the approved video, or re-render.`);
    }
    for (const phase of PHASES) if (project.phases[phase].status === "done") record(id, phase);
    if (carry) {
      const lock = readLock(dir);
      lock.phases.render.output = before.phases.render.output;
      lock.phases.review = before.phases.review;
      saveLock(dir, lock);
      console.log(`${id}: ${path.relative(WORKSPACE, video)} is not on this machine; kept the approved video's fingerprint from the last lock`);
    }
    console.log(`${id}: recorded ${Object.keys(readLock(dir).phases).length} phases in project.lock.json`);
  },

  /** ESLint and TypeScript over the workspace's own code (channels and projects), with Vedee's rules. */
  lint() {
    const es = eslintOn(["channels", "projects"].filter((d) => fs.existsSync(path.join(WORKSPACE, d))), false);
    const ts = spawnSync(process.execPath, [binOf("typescript", "bin/tsc"), "-p", workspaceTsconfig()], { cwd: WORKSPACE, stdio: "inherit" });
    if (es.status !== 0 || ts.status !== 0) fail(`the workspace's code has problems (${[es.status !== 0 && "ESLint", ts.status !== 0 && "TypeScript"].filter(Boolean).join(", ")})`);
    console.log("lint: channels and projects pass ESLint and TypeScript");
  },

  /** Record that core/VERSION names the renderer as it is now. Refuses when the renderer changed and the version did not. */
  stamp(...flags) {
    const picture = flags.includes("--picture");
    const keep = flags.includes("--keep-picture");
    if (picture && keep) fail("--picture and --keep-picture contradict each other");
    const stamp = readStamp();
    const version = coreVersion();
    const fingerprint = rendererFingerprint();
    if (stamp?.version === version && stamp.fingerprint === fingerprint && stamp.picture && (!picture || stamp.picture === version))
      return console.log(`core ${version}: the stamp is up to date (videos change at ${stamp.picture})`);
    if (stamp?.version === version && stamp.fingerprint !== fingerprint) fail(`the renderer changed since core ${version} was stamped: raise core/VERSION first, so frozen videos notice`);
    if (stamp?.version === version && picture && stamp.picture !== version) fail(`core ${version} is already stamped: raise core/VERSION first, then \`vedee stamp --picture\``);
    if (keep && !stamp?.picture) fail("there is no earlier picture version to keep: stamp without --keep-picture");
    if (keep) console.log(`WARNING: --keep-picture says this renderer change draws the same pixels as before (\`npm run test:render\` green is necessary, not proof: it compares renders of the same commit, and the claim needs an independent review). If that is wrong, finished videos will not notice they are out of date.`);
    const next = nextStamp(stamp, version, fingerprint, picture, keep);
    write(STAMP_FILE, next);
    console.log(`core ${version}: stamped (${fingerprint}); videos ${next.picture === version ? "change with this version" : `change at ${next.picture}, as before`}`);
  },

  async voice(id, ...flags) {
    const { dir } = load(id);
    const ok = await runAsync(python(), ["core/pipeline/voice.py", id, ...flags]);
    setPhase(dir, "voice", ok ? "done" : "failed");
    if (!ok) fail("voice failed");
    record(id, "voice");
  },

  /** Writes the entry file that wires one project + its channel into the core renderer. */
  entry(id) {
    const { project, channel, dir: projDir } = load(id);
    const dir = path.join(WORKSPACE, ".vedee");
    // The illustration sheet is rendered before the voice exists; an empty timeline stands in until then.
    const hasTimeline = fs.existsSync(path.join(projDir, "timeline.json"));
    fs.mkdirSync(dir, { recursive: true });
    if (!hasTimeline) write(path.join(dir, `${id}.timeline.json`), { voice: "", clips: {}, beats: {} });
    fs.mkdirSync(dir, { recursive: true });
    // The channel as this project sees it: brand as is, look and motion from the project's creative direction.
    const d = readDirection(projDir);
    const effective = d
      ? {
          ...channel,
          theme: { ...channel.theme, colors: { ...channel.theme.colors, ...d.palette } },
          vfx: {
            transition: { scene: d.motion.sceneTransition, chapter: d.motion.chapterTransition },
            motion: d.motion.camera,
            grain: d.motion.grain,
            ...(d.motion.markRoughness === undefined ? {} : { markRoughness: d.motion.markRoughness }),
            ...(d.motion.drawOn === undefined ? {} : { drawOn: d.motion.drawOn }),
            ...(d.motion.titleStyle === undefined ? {} : { titleStyle: d.motion.titleStyle }),
            ...(d.motion.feel === undefined ? {} : { feel: d.motion.feel }),
            // The paper pattern is seeded from the project id: the same project always gets the same sheet.
            ...(paperOf(id, projDir) ? { paper: { ...d.motion.paper, seed: paperOf(id, projDir).seed } } : {}),
          },
        }
      : channel;
    write(path.join(dir, `${id}.channel.json`), effective);
    // The project's own sound kit, when its composer and sound designer made one.
    const kitDir = path.join(projDir, "media", "kit");
    const kit = {};
    if (fs.existsSync(path.join(kitDir, "music", "bed.wav"))) kit.music = "kit/music/bed.wav";
    if (fs.existsSync(path.join(kitDir, "sfx")))
      kit.sfx = Object.fromEntries(fs.readdirSync(path.join(kitDir, "sfx")).filter((n) => n.endsWith(".wav")).map((n) => [n.slice(0, -4), `kit/sfx/${n}`]));
    write(path.join(dir, `${id}.kit.json`), kit);
    const raster = Object.entries(rasterArt(projDir));
    // The stage: which backdrop each chapter stands in front of, and the ambience.
    const drawn = new Set(svgArtNames(projDir));
    const stage = d
      ? {
          ambience: d.background.ambience,
          amount: d.background.ambienceAmount,
          backdrops: Object.fromEntries(d.backdrops.filter((b) => drawn.has(`backdrop-${b.name}`)).flatMap((b) => b.chapters.map((c) => [c, `backdrop-${b.name}`]))),
        }
      : null;
    write(path.join(dir, `${id}.stage.json`), stage);
    // The editor's verdict on each claim: the renderer hedges a text that names a claim confirmed only in part.
    write(path.join(dir, `${id}.claims.json`), Object.fromEntries((hasArtifact(projDir, "research") ? usableClaimsOf(projDir) : []).filter((c) => c.editor).map((c) => [c.id, c.editor.verdict])));
    // Illustrations stored as SVG files are inlined, so rendering never waits on a network or file load.
    const svgArt = {};
    for (const name of svgArtNames(projectsPath(WORKSPACE, id))) {
      const svg = fs.readFileSync(projectsPath(WORKSPACE, id, "art", `${name}.svg`), "utf8");
      const m = svg.match(/<svg[^>]*\bviewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
      if (!m) fail(`projects/${id}/art/${name}.svg is not an <svg> with a viewBox`);
      svgArt[name] = { viewBox: m[1], inner: m[2] };
    }
    write(path.join(dir, `${id}.art.json`), svgArt);
    const unsafe = entryNameProblems({ id, channel: project.channel, images: raster.map(([, f]) => f) });
    if (unsafe.length) fail(`${id}: cannot build the entry file:\n  - ${unsafe.join("\n  - ")}`);
    const file = path.join(dir, `${id}.tsx`);
    // The renderer, as the entry file in the workspace's .vedee/ reaches it ("../core" when Vedee and the workspace
    // are one folder).
    const coreFromEntry = path.relative(dir, path.join(CORE_ROOT, "core")).split(path.sep).join("/");
    fs.writeFileSync(
      file,
      `// Generated by vedee. Do not edit.
import { registerRoot } from "remotion";
import { createRoot } from ${JSON.stringify(`${coreFromEntry}/renderer/register`)};
import channelExt from ${JSON.stringify(`../channels/${project.channel}`)};
import channel from ${JSON.stringify(`./${id}.channel.json`)};
import kit from ${JSON.stringify(`./${id}.kit.json`)};
import projectExt from ${JSON.stringify(`../projects/${id}`)};
import script from ${JSON.stringify(`../projects/${id}/4-script.json`)};
import storyboard from ${JSON.stringify(`../projects/${id}/6-storyboard.json`)};
import timeline from ${JSON.stringify(hasTimeline ? `../projects/${id}/timeline.json` : `./${id}.timeline.json`)};
import svgArt from ${JSON.stringify(`./${id}.art.json`)};
import stage from ${JSON.stringify(`./${id}.stage.json`)};
import claims from ${JSON.stringify(`./${id}.claims.json`)};
${raster.map(([, f], i) => `import raster${i} from ${JSON.stringify(`../projects/${id}/art/${f}`)};`).join("\n")}

const rasterArt = { ${raster.map(([name], i) => `${JSON.stringify(name)}: raster${i}`).join(", ")} };
registerRoot(createRoot({ channel, channelExt, projectExt, script, storyboard, timeline, svgArt, rasterArt, kit, stage: stage ?? undefined, claims }));
`,
    );
    return file;
  },

  render(id, ...flags) {
    const { dir } = load(id);
    const problems = check(id);
    if (problems.length) {
      setPhase(dir, "render", "failed", problems[0]);
      fail(`${id} is not ready to render:\n  - ${problems.join("\n  - ")}`);
    }
    // Check "layout" (law L-005): every scene measured at its checkpoints in a browser, before the long render.
    if (!run(process.execPath, [corePath("cli", "vedee.mjs"), "layout", id])) {
      setPhase(dir, "render", "failed", "the layout check failed: vedee layout " + id);
      fail(`${id} is not ready to render: the layout check failed (see above)`);
    }
    const out = path.join(dir, "out", `${id}.mp4`);
    commands.paper(id);
    const ok = run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "render", commands.entry(id), "Video", out, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag, ...flags]);
    if (!ok) {
      setPhase(dir, "render", "failed");
      fail("render failed");
    }
    // The final mix: voice, music and effects summed must not clip. A peak above the ceiling goes through a limiter
    // before the video is recorded, so the approved file is the one with the safe sound (Q8: a video peaked at −0.1).
    // Loudness first (law L-007, check "loudness-target"): the whole mix is raised or lowered to the target in the same pass.
    let levels = mixLevels(out);
    const gain = gainToTarget(levels.loudness);
    if (gain || needsLimiter(levels.peak)) {
      const limited = `${out}.limited.mp4`;
      const result = limitToCeiling({
        input: out,
        output: limited,
        limit: (input, output, limitDb) => {
          const r = spawnSync("ffmpeg", limiterArgs(input, output, limitDb, gain), { encoding: "utf8" });
          return r.status === 0 ? null : (r.stderr ?? "").trim().split("\n").pop() || `ffmpeg exited with ${r.status}`;
        },
        measure: (file) => mixLevels(file).peak,
      });
      if (result.problem) {
        fs.rmSync(limited, { force: true });
        setPhase(dir, "render", "failed", "the sound limiter failed");
        fail(`the sound peaks at ${levels.peak} dBFS and ${result.problem}`);
      }
      fs.renameSync(limited, out);
      const before = levels.peak;
      const loudBefore = levels.loudness;
      levels = mixLevels(out);
      if (gain) console.log(`sound: ${loudBefore} LUFS brought ${gain > 0 ? "up" : "down"} ${Math.abs(gain)} dB towards ${TARGET_LUFS} LUFS`);
      console.log(`sound: peak ${before} dBFS, limited to ${levels.peak} dBFS (ceiling ${PEAK_CEILING_DB})${result.tries > 1 ? ` (limiter at ${result.limitDb.toFixed(1)} dBFS, try ${result.tries})` : ""}`);
    }
    setPhase(dir, "render", "done");
    record(id, "render");
    commands.publish(id);
    console.log(`rendered ${path.relative(WORKSPACE, out)}`);
    if (levels.loudness !== null) console.log(`sound: ${levels.loudness} LUFS, peak ${levels.peak} dBFS`);
  },

  /**
   * The editor checks the research against its sources. If too little survives, the researcher is sent back
   * once with what could not be confirmed, and the editor checks again.
   */
  async verifyChecked(id) {
    const { dir } = load(id);
    console.log(`\n▸ ${id}: verify`);
    const once = async () => {
      try {
        const r = await PHASE_FN.verify({ workspace: WORKSPACE, dir, channel: load(id).channel });
        console.log(`  editor on the research: ${r.summary}`);
        return r;
      } catch (e) {
        if (e instanceof HostWaiting) throw e;
        setPhase(dir, "verify", "failed", e.message);
        fail(e instanceof LlmError ? e.message : `verify failed: ${e.message}`);
      }
    };
    let r = await once();
    if (r.problems.length) {
      const refused = readVerification(dir).claims.filter((c) => c.verdict === "unsupported" || c.verdict === "unverified").map((c) => `${c.id}: ${c.note}`);
      console.log(`  ${r.problems[0]}; returning ${refused.length} claim(s) to the researcher`);
      if (!(await runPhase(id, "research", { editorNotes: refused }))) return false;
      r = await once();
    }
    if (r.problems.length) {
      setPhase(dir, "verify", "failed", r.problems[0], r.usage);
      console.error(`verify: ${r.problems.join("; ")}. The topic does not have enough confirmed facts for a script yet.`);
      return false;
    }
    record(id, "verify");
    setPhase(dir, "verify", "done", undefined, r.usage);
    return true;
  },

  /** The writer drafts; the editor reads the draft against the confirmed claims and returns beats (at most twice). */
  async scriptReviewed(id) {
    if (!(await runPhase(id, "script", {}, { holdGate: true }))) return false;
    for (let round = 1; round <= 2; round++) {
      const { dir, channel } = load(id);
      const review = await reviewScript({ workspace: WORKSPACE, dir, channel });
      const returned = review.beats.filter((b) => !b.ok && b.severity === "blocker");
      console.log(`  editor on the script (round ${round}): ${review.summary}`);
      if (!returned.length) break;
      for (const b of returned) console.log(`    ↩ ${b.id}: ${b.note}`);
      if (!(await runPhase(id, "script", { notes: returned.map((b) => `${b.id}: ${b.note}`) }, { holdGate: true }))) return false;
    }
    return closePhase(id, "script");
  },

  /** Render the sheet of this project's illustrations on its real background: what the director reviews. */
  sheet(id, { soft = false } = {}) {
    const { dir } = load(id);
    const out = path.join(dir, "out", "art-sheet.png");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ok = run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "ArtSheet", out, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag]);
    if (!ok) {
      if (soft) return console.warn(`${id}: warning: could not render the illustration sheet (out/art-sheet.png); the art itself is done`);
      fail("could not render the illustration sheet");
    }
    return out;
  },

  /** Draw the illustrations, then let the director look at them and return what is not right (at most twice). */
  async artReviewed(id, notes = {}) {
    if (!(await runPhase(id, "art", { notes }))) return false;
    const { dir, channel } = load(id);
    return reviewArtRounds({
      dir,
      review: () => reviewArt({ workspace: WORKSPACE, dir, channel, sheet: commands.sheet(id) }),
      redraw: (notes) => runPhase(id, "art", { notes }),
      log: (line) => console.log(line),
    });
  },

  ...frameCommands,

  ...answerCommands,

  /**
   * The director watches the finished video, frame by scene. Blockers go back to whoever has to fix them, the
   * video is rendered again and watched once more. Nothing here waits for a person: the gate comes after.
   */
  async review(id) {
    const { dir, project, channel } = load(id);
    console.log(`\n▸ ${id}: review`);
    const rounds = [];
    const watch = async () => {
      // The director reads work/metrics.json (quiet stretches, events, scene types): measure this video first, so
      // the numbers are never those of an earlier cut. A failure to measure is reported, not a reason to skip the
      // review, but then no older file is left for the director to read.
      try {
        commands.metrics(id);
      } catch (e) {
        if (!(e instanceof VedeeError)) throw e;
        dropStaleMetrics(dir);
        console.log(`  metrics: not measured (${e.message}); the director sees the video without them`);
      }
      dropStaleMetrics(dir);
      // `motions` (P0b) reaches the director once reviewVideo shows them and says how to read them (lane P).
      const { sheets, scenes, transitions, strips, motions } = commands.frames(id);
      const r = await reviewVideo({ workspace: WORKSPACE, dir, channel, sheets, scenes, transitions, strips, motions });
      rounds.push({ summary: r.summary, scenes: r.scenes, cover: r.cover });
      const flagged = r.scenes.filter((x) => !x.ok && x.severity !== "none");
      console.log(`  director on the video (viewing ${rounds.length}): ${r.summary}`);
      for (const x of flagged) console.log(`    ${x.severity === "blocker" ? "✗" : "·"} ${x.id} [${x.fix}]: ${x.note}`);
      const { returned, open } = classifyReview(r.scenes);
      return { blockers: returned, open, scenes };
    };
    try {
      let { blockers, open: openBlockers, scenes } = await watch();
      // Only a project the pipeline staged itself can be re-staged; a hand-made storyboard is never overwritten.
      const canFix = readDirection(dir) && project.phases.storyboard.status === "done" && fs.existsSync(path.join(dir, "6-art-brief.json"));
      if (blockers.length && canFix) {
        const names = orderedArt(dir).map((a) => a.name);
        const stageNotes = blockers.filter((b) => b.fix === "storyboard").map((b) => `${b.id}: ${b.note}`);
        const artNotes = {};
        const artSeverity = {};
        for (const b of blockers.filter((x) => x.fix === "art")) {
          const inScene = scenes.find((x) => x.id === b.id)?.illustrations ?? [];
          for (const n of picturesNamed(b, names, inScene)) {
            artNotes[n] = b.note;
            artSeverity[n] = b.severity;
          }
        }
        // Q7: an illustration already returned twice (here or at the art review) is not sent back a third time.
        const { allowed } = takeReturns(dir, artNotes, artSeverity);
        for (const n of Object.keys(artNotes)) if (!(n in allowed)) delete artNotes[n];
        console.log(`  returning ${stageNotes.length} scene(s) to the scene designer and ${Object.keys(artNotes).length} illustration(s) to the illustrators`);
        // The notes are kept until the storyboard has applied them, so a run after a failure applies them again.
        if (stageNotes.length && !(await returnStoryboardScenes(dir, stageNotes, (notes) => runPhase(id, "storyboard", { notes })))) fail("the scene designer could not apply the director's notes");
        if (Object.keys(artNotes).length && !(await commands.artReviewed(id, artNotes))) fail("the illustrators could not apply the director's notes");
        commands.render(id);
        ({ open: openBlockers } = await watch());
      }
      const last = rounds[rounds.length - 1];
      write(path.join(dir, "review.json"), { rounds, open: [...last.scenes.filter((x) => !x.ok && x.severity !== "none"), ...refusedOpen(dir)], cover: last.cover });
      // Q4: what no maker can fix goes back to Vedee, with the frame it was seen in (vedee issues).
      writeCoreIssues(id);
      record(id, "review");
      commands.cover(id);
      // What was not sent back a third time still blocks the gate (D14).
      const stuck = refusedOpen(dir).filter((x) => x.severity === "blocker");
      const open = openBlockers.length + stuck.length;
      const inCode = classifyReview(openBlockers).inCode.length;
      const note = open ? `${open} blocker(s) still open` : undefined;
      // The owner reads this at the video gate, so it is in the channel's language.
      console.log(
        open
          ? `  Đạo diễn CHƯA chấp nhận video: còn ${open} lỗi chặn${inCode ? `, trong đó ${inCode} lỗi nằm trong code dựng hình, không ai trong vòng sửa được` : ""} (vedee show ${id} review)`
          : "  Đạo diễn chấp nhận video",
      );
      // D14: the director's rounds are used up and blockers remain, so the video does not go to the owner's gate.
      if (open) {
        setPhase(dir, "review", "failed", note);
        process.exitCode = 1;
        console.error(
          `${id}: the director did not accept the video after the rounds of fixes; it stops here instead of reaching the video gate (vedee show ${id} review).\n` +
            `  fix what is listed, then: vedee redo ${id} review && vedee run ${id}\n  or approve anyway, with a reason: vedee approve ${id} video --force --reason "<why>"`,
        );
        return false;
      }
      if (channel.gates.video === "manual") {
        setPhase(dir, "review", "awaiting_approval", note);
        console.log(`${id}: watch projects/${id}/out/${id}.mp4 (the director's notes: vedee show ${id} review), then: vedee approve ${id} video`);
        return false;
      }
      setPhase(dir, "review", "done");
      return true;
    } catch (e) {
      if (e instanceof HostWaiting) throw e;
      setPhase(dir, "review", "failed", e.message);
      fail(e instanceof LlmError ? e.message : `review failed: ${e.message}`);
    }
  },

  /**
   * The cover picture for posting: one scene at the moment everything in it has appeared, without captions,
   * chapter label or question pill. The scene is the one named, else the director's pick from the review, else
   * the first scene.
   */
  cover(id, sceneId) {
    const { dir, channel } = load(id);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const settled = settledFrames(channel, script, sb, read(path.join(dir, "timeline.json")));
    const picked = fs.existsSync(path.join(dir, "review.json")) ? read(path.join(dir, "review.json")).cover : undefined;
    const scene = [sceneId, picked, sb.scenes[0].id].find((x) => x && x in settled);
    if (sceneId && scene !== sceneId) fail(`scene "${sceneId}" is not in the storyboard (${Object.keys(settled).join(", ")})`);
    commands.paper(id);
    const out = path.join(dir, "out", `${id}.cover.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ok = run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "Video", out, `--frame=${settled[scene]}`, `--props=${JSON.stringify({ still: true })}`, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag]);
    if (!ok) fail("could not render the cover");
    console.log(`cover: ${path.relative(WORKSPACE, out)} (scene ${scene})`);
    return out;
  },

  /** Write the post text (title, description, hashtags, sources) next to the video. */
  publish(id) {
    const { dir, channel } = load(id);
    const s = read(path.join(dir, "4-script.json"));
    const lines = [s.publish.title, "", s.publish.description, "", s.publish.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")];
    if (hasArtifact(dir, "research")) {
      const r = read(artifactPath(dir, "research"));
      const used = new Set(s.chapters.flatMap((c) => c.beats.flatMap((b) => b.claimIds)));
      const sourceIds = new Set(r.claims.filter((c) => used.has(c.id)).flatMap((c) => c.sourceIds));
      const sources = r.sources.filter((x) => sourceIds.has(x.id));
      if (sources.length) lines.push("", "Nguồn:", ...sources.map((x) => `- ${x.title} (${x.publisher}) ${x.url}`));
    }
    fs.mkdirSync(path.join(dir, "out"), { recursive: true });
    fs.writeFileSync(path.join(dir, "out", `${id}.publish.txt`), lines.join("\n") + "\n");
    // A caption file to upload next to the video, with the phrases the video shows.
    const scenes = read(path.join(dir, "6-storyboard.json")).scenes;
    fs.writeFileSync(path.join(dir, "out", `${id}.srt`), videoSrt(s, scenes, read(path.join(dir, "timeline.json")), channel));
  },

  /**
   * Draw the project's paper sheet once, with the WebGL shader, into its media folder; nothing to do when the
   * direction asks for no paper or the sheet is already there. The sheet is kept with the project from then on,
   * like its voice: the video renders it as a picture, so renders stay identical and need no WebGL.
   * "swangle" runs WebGL on the CPU and works everywhere; VEDEE_GL=angle uses a GPU where Chrome can.
   */
  paper(id) {
    const { dir } = load(id);
    const sheet = paperOf(id, dir);
    if (!sheet) return null;
    const out = path.join(dir, "media", sheet.file);
    if (fs.existsSync(out)) return out;
    const ok = run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "PaperSheet", out, `--props=${JSON.stringify({ kind: sheet.kind, seed: sheet.seed })}`, `--gl=${process.env.VEDEE_GL ?? "swangle"}`, "--log=error", ...concurrencyFlag]);
    if (!ok) fail("could not draw the paper sheet");
    console.log(`paper: ${path.relative(WORKSPACE, out)} (drawn once, kept with the project)`);
    return out;
  },

  studio(id) {
    const { dir } = load(id);
    commands.paper(id);
    run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "studio", commands.entry(id), `--public-dir=${path.join(dir, "media")}`]);
  },

  /** Phase 1. `--ask` puts the model's open questions to you in the terminal. */
  async brief(id, ...flags) {
    const ok = await runPhase(id, "brief");
    if (!ok || !flags.includes("--ask")) return ok;
    const { dir } = load(id);
    const questions = read(artifactPath(dir, "brief")).questions;
    if (questions.length === 0) return ok;
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answers = [];
    console.log("\nPress Enter to accept the assumption in brackets.");
    for (const q of questions) {
      const a = (await rl.question(`\n${q.question}\n  [${q.assumed}]\n> `)).trim();
      answers.push({ id: q.id, question: q.question, answer: a || q.assumed });
    }
    rl.close();
    return runPhase(id, "brief", { answers });
  },
  angle: (id) => runPhase(id, "angle"),
  /**
   * `vedee research <project> [--note "<topic>"]...`: each --note is something the owner, returning the script at
   * the script gate, wants the video to answer. Notes are kept in owner-notes.json and read on every research
   * round; the phases after research are reset, so `vedee run` checks sources and rewrites the script.
   */
  research: async (id, ...args) => {
    const notes = args.flatMap((a, i) => (args[i - 1] === "--note" ? [a] : []));
    if (notes.length) {
      const { dir } = load(id);
      write(path.join(dir, "owner-notes.json"), { research: [...readOwnerNotes(dir), ...notes] });
      resetFrom(id, "research");
    }
    return runPhase(id, "research");
  },
  verify: (id) => commands.verifyChecked(id),
  script: (id) => commands.scriptReviewed(id),
  /** The editor's reading of the script as it stands, without rewriting anything. */
  async editor(id) {
    const { dir, channel } = load(id);
    const review = await reviewScript({ workspace: WORKSPACE, dir, channel });
    console.log(review.summary);
    for (const b of review.beats.filter((x) => !x.ok)) console.log(`  ${b.severity === "blocker" ? "✗" : "·"} ${b.id}: ${b.note}`);
    console.log(`\n${usableClaimsOf(dir).length} claims are usable after the editor's source check.`);
  },
  direction: (id) => runPhase(id, "direction"),
  /**
   * `vedee storyboard <project> [--note "<note>"]...`: each --note is the owner's note for the storyboard ("c01-s1: dùng
   * tableau"), saved with the director's in work/storyboard-notes.json. The phase applies the saved notes however it is
   * run (#173, N4): on a storyboard that exists they return the scenes they name, on a first draft they are part of the
   * ask. Before the direction is done the notes are only saved, for the run that reaches the storyboard.
   */
  storyboard: async (id, ...args) => {
    const given = args.flatMap((a, i) => (args[i - 1] === "--note" ? [a] : []));
    const { dir, project } = load(id);
    if (given.length) {
      const all = addStoryboardNotes(dir, given);
      console.log(`${id}: ${all.length} note(s) for the storyboard saved in work/storyboard-notes.json`);
      if (!["done", "skipped"].includes(project.phases.direction?.status)) {
        console.log(`  they are applied when the storyboard runs: vedee run ${id}`);
        return true;
      }
    }
    if (savedStoryboardNotes(dir).length && storyboardHandMended(dir)) {
      setAsideStoryboardNotes(dir);
      console.log(`${id}: 6-storyboard.json was mended by hand after the saved notes were written; they are set aside in work/storyboard-notes-stale.json`);
    }
    const notes = savedStoryboardNotes(dir);
    return runPhase(id, "storyboard", notes.length ? { notes } : {});
  },
  /** The art phase on its own. The sheet of illustrations is rebuilt from the art/ folder as it now is, so it never lags behind a picture drawn again (it was only built in the director's review rounds). */
  async art(id) {
    if (!(await runPhase(id, "art"))) return false;
    commands.sheet(id, { soft: true });
    return true;
  },
  sound: (id) => runPhase(id, "sound"),

  /** Print what a gate is asking you to approve. */
  show(id, what) {
    const { dir, channel } = load(id);
    if (what === "script") return console.log(scriptAsText(dir));
    if (what === "direction") {
      const d = readDirection(dir);
      if (!d) fail("no creative direction yet: vedee direction " + id);
      console.log(`Ý tưởng:   ${d.concept}\nKhác biệt: ${d.differs}\n\nBảng màu:  ${Object.entries(d.palette).map(([k, v]) => `${k} ${v}`).join("  ")}\nNền:       ${d.background.texture}\nKhông khí: ${d.background.ambience} (${d.background.ambienceAmount})\nPhông cảnh: ${d.backdrops.map((b) => `[${b.chapters.join(", ")}] ${b.description}`).join("\n            ") || "không có"}\nNét vẽ:    ${d.artStyle}\nChuyển động: cảnh ${d.motion.sceneTransition}, chương ${d.motion.chapterTransition}, máy quay ${d.motion.camera}, vân ${d.motion.grain}\nNhạc:      ${d.music}\nTiếng động: ${d.sound}`);
      for (const f of ["music.json", "sfx.json"]) if (fs.existsSync(path.join(dir, f))) console.log(`\n${f}: ${JSON.stringify(read(path.join(dir, f)))}`);
      return;
    }
    if (what === "art") {
      // One HTML page with every generated illustration, to judge them at a glance.
      const names = svgArtNames(dir);
      const cells = names.map((n) => `<figure>${fs.readFileSync(path.join(dir, "art", `${n}.svg`), "utf8")}<figcaption>${n}</figcaption></figure>`);
      const out = path.join(dir, "out", "art-sheet.html");
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>${id} art</title><style>body{margin:24px;background:${channel.theme.colors.paper};font:16px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0;text-align:center}svg{width:100%;height:auto}</style>${cells.join("")}`);
      return console.log(`${names.length} illustrations → ${path.relative(WORKSPACE, out)}`);
    }
    if (what === "review") {
      const file = path.join(dir, "review.json");
      if (!fs.existsSync(file)) fail("the director has not reviewed the video yet: vedee run " + id);
      const r = read(file);
      r.rounds.forEach((round, i) => console.log(`Lần xem ${i + 1}: ${round.summary}`));
      console.log(r.open.length ? "\nCòn mở:" : "\nKhông còn ghi chú nào mở.");
      const blockers = r.open.filter((x) => x.severity === "blocker");
      if (blockers.length) console.log(`\nĐạo diễn CHƯA chấp nhận video: còn ${blockers.length} lỗi chặn.`);
      for (const x of r.open) console.log(`  ${x.severity === "blocker" ? "✗" : "·"} ${x.id}${x.fix === "code" || (x.severity === "blocker" && x.fix === "none") ? " [lỗi trong code dựng hình]" : ""}: ${x.note}`);
      return;
    }
    if (what === "angle") {
      const a = read(artifactPath(dir, "angle"));
      for (const x of a.angles)
        console.log(`${x.id}${x.id === a.recommended ? " (recommended)" : ""}  ${x.title}\n   hook: ${x.hook}\n   question: ${x.coreQuestion}\n   evidence: ${x.evidence}   risk: ${x.risk}\n`);
      return;
    }
    fail("usage: vedee show <project> angle|script|direction|art|review");
  },

  /** Pass a gate: `approve <project> angle --pick a2`, `approve <project> script`, `approve <project> video`. */
  approve(id, gate, ...flags) {
    const { dir, project, channel } = load(id);
    const force = flags.includes("--force");
    if (gate === "angle") {
      if (!hasArtifact(dir, "angle")) fail("no angles yet: vedee angle " + id);
      const a = read(artifactPath(dir, "angle"));
      const pick = flags[flags.indexOf("--pick") + 1];
      if (!flags.includes("--pick") || !a.angles.some((x) => x.id === pick))
        fail(`choose one: vedee approve ${id} angle --pick <${a.angles.map((x) => x.id).join("|")}>   (recommended: ${a.recommended})`);
      setDecision(dir, "angle", pick);
      setPhase(dir, "angle", "done");
      recordApproval(id, "angle", { pick });
    } else if (gate === "script") {
      if (!hasArtifact(dir, "script")) fail("no script yet: vedee script " + id);
      // Re-check, because you may have edited the files by hand.
      const s = read(artifactPath(dir, "script"));
      const r = hasArtifact(dir, "research") ? read(artifactPath(dir, "research")) : null;
      const problems = [...validateFile("script", s), ...(r ? checkResearch(r) : []), ...checkScript(s, r, channel, readVerification(dir))];
      if (problems.length && !force) fail(`script still has problems (add --force to approve anyway):\n  - ${problems.join("\n  - ")}`);
      if (project.phases.research.status === "failed") setPhase(dir, "research", "done");
      setPhase(dir, "script", "done", problems.length ? `approved with ${problems.length} known problem(s)` : undefined);
      recordApproval(id, "script");
    } else if (gate === "video") {
      if (!fs.existsSync(path.join(dir, "out", `${id}.mp4`))) fail("no video yet: vedee render " + id);
      // D6: the gate opens only on a video the director accepted. Overriding it needs a reason, kept in the lock.
      const problems = videoGateProblems(id);
      const reason = flags.includes("--reason") ? (flags[flags.indexOf("--reason") + 1] ?? "").trim() : "";
      if (problems.length && !(force && reason))
        fail(
          `${id}: chưa duyệt được video, vì đạo diễn chưa chấp nhận nó:\n  - ${problems.join("\n  - ")}\n` +
            `Sửa rồi chạy lại vedee run ${id}; hoặc, nếu vẫn muốn duyệt, ghi rõ lý do: vedee approve ${id} video --force --reason "<lý do>"`,
        );
      setPhase(dir, "review", "done", problems.length ? `duyệt khi đạo diễn chưa chấp nhận: ${reason}` : undefined);
      recordApproval(id, "video", problems.length ? { forced: { reason, problems } } : {});
    } else fail("usage: vedee approve <project> angle --pick <id> | script | video");
    console.log(`${id}: ${gate} approved (this exact content). Continue with: vedee run ${id}`);
  },

  /** Mark a phase and what depends on it as not done, so `run` redoes them: its own parallel line (storyboard, art) and the phases after the lines (render, review), never another line (sound, voice). Files stay until overwritten. */
  redo(id, phase) {
    if (!PHASES.includes(phase)) fail(`usage: vedee redo <project> <${PHASES.join("|")}>`);
    resetFrom(id, phase);
    console.log(`${id}: reset ${phasesToReset(phase).join(", ")}`);
  },

  /** Bring one phase up to date. Returns true when the pipeline may go on past it. */
  async step(id, phase) {
    const { dir, project } = load(id);
    const gate = GATE_AFTER[phase];
    let status = project.phases[phase].status;
    if (status === "skipped") return true;

    if (status === "done") {
      let changed = staleInputs(id, phase);
      // A change of channel settings or of the scene catalog does not, by itself, throw away work that
      // costs a Claude run. It is reported; `vedee redo` applies it. A changed upstream file always counts.
      const soft = changed.filter((k) => k.startsWith("channel.") || k === "scene catalog");
      if (PHASE_FN[phase] && soft.length) {
        if (soft.length === changed.length) console.log(`${id}: note: ${phase} predates a change in ${soft.join(", ")} (apply with: vedee redo ${id} ${phase})`);
        changed = changed.filter((k) => !soft.includes(k));
      }
      if (phase === "review" && changed.length === 1 && changed[0] === "video" && !fs.existsSync(path.join(dir, "out", `${id}.mp4`))) {
        // The video is not kept in git. Its absence is not a change: nothing to redo, and nothing to approve again.
        console.log(`${id}: the approved video is not on this machine (out/${id}.mp4); its review is kept as it was`);
        return true;
      }
      const approval = gate ? approvalOf(id, gate) : null;
      if (changed.length && approval) {
        // Never silently replace something a person approved.
        console.log(`${id}: "${gate}" was approved, but what it was built from has changed since (${changed.join(", ")}).`);
        // A video the director has not watched cannot simply be kept (D6): it has to be watched again.
        if (gate === "video") console.log(`  have the director watch it again:  vedee redo ${id} review && vedee run ${id}`);
        else console.log(`  regenerate it:  vedee redo ${id} ${phase} && vedee run ${id}\n  or keep it:     vedee approve ${id} ${gate}${gate === "angle" ? ` --pick ${approval.pick}` : ""}`);
        return false;
      }
      if (phase === "direction" && changed.join() === "4-script.json" && fs.existsSync(path.join(dir, "5-direction.json"))) {
        // The script moved and nothing else did. Redoing would write 5-direction.json again, hand mends included, so a
        // person chooses: keep it (checked against the new words) or write it again.
        console.log(`${id}: direction predates a change in 4-script.json; 5-direction.json is left as it is. Choose:\n  keep it:        vedee resolve ${id} direction\n  write it again: vedee redo ${id} direction`);
        return false;
      }
      if (changed.length) {
        console.log(`${id}: ${phase} is out of date (${changed.join(", ")} changed): redoing it`);
        setPhase(dir, phase, "pending");
        status = "pending";
      } else if (approval && approval.output !== outputHash(id, phase)) {
        // The approved file was edited afterwards: the approval no longer covers it.
        setPhase(dir, phase, "awaiting_approval", "edited after approval");
        console.log(`${id}: ${outputOf(dir, id, phase)} was edited after you approved it. Approve it again: vedee approve ${id} ${gate}`);
        return false;
      } else return true;
    }
    if (status === "awaiting_approval") {
      console.log(`${id}: waiting for your approval of "${gate}" (vedee approve ${id} ${gate})`);
      return false;
    }
    attempted.add(`${id}/${phase}`);
    if (phase === "verify") return commands.verifyChecked(id);
    if (phase === "script") return commands.scriptReviewed(id);
    if (phase === "art") return commands.artReviewed(id);
    if (phase === "storyboard") {
      // A storyboard that failed to apply the director's notes is tried again with those notes (only the scenes they
      // return are redone), never rewritten from scratch behind the person's back.
      const saved = savedStoryboardNotes(dir);
      if (saved.length && fs.existsSync(path.join(dir, "6-storyboard.json")) && storyboardHandMended(dir)) {
        // The person mended 6-storyboard.json after the notes were saved: those notes are about a storyboard that is gone,
        // and applying them would rewrite the mended scenes. The mend is held to the checks, and kept when they pass.
        const problems = commands.storyboardProblems(id);
        if (problems.length) {
          console.log(`${id}: 6-storyboard.json was mended by hand after the director's notes were saved, and it still has ${problems.length} problem(s); the notes are not applied:`);
          for (const p of problems) console.log(`  - ${p}`);
          console.log(`  mend them, then: vedee resolve ${id} storyboard\n  or write the storyboard again from scratch: vedee redo ${id} storyboard`);
          return false;
        }
        setAsideStoryboardNotes(dir);
        setPhase(dir, "storyboard", "done");
        record(id, "storyboard");
        console.log(`${id}: 6-storyboard.json was mended by hand after the director's notes were saved: kept as it is, the notes are not applied (kept in work/storyboard-notes-stale.json)`);
        return true;
      }
      if (saved.length && fs.existsSync(path.join(dir, "6-storyboard.json"))) {
        console.log(`${id}: storyboard: applying the ${saved.length} note(s) of the director that were saved; scenes they do not return stay as they are`);
        const ok = await runPhase(id, "storyboard", { notes: saved });
        if (!ok && load(id).project.phases.storyboard.status === "failed")
          console.log(
            `${id}: the storyboard that was reviewed is kept; the director's notes stay in work/storyboard-notes.json and the attempt is in work/storyboard-rejected.json.\n  Mend the scenes the notes return by hand, then confirm it: vedee resolve ${id} storyboard\n  or write the storyboard again from scratch: vedee redo ${id} storyboard`,
          );
        return ok;
      }
      // Notes saved before there is a storyboard (the owner's, vedee storyboard --note) go into its first draft.
      if (saved.length) return runPhase(id, "storyboard", { notes: saved });
    }
    if (PHASE_FN[phase]) return runPhase(id, phase);
    if (phase === "voice") {
      await commands.voice(id);
      return true;
    }
    if (phase === "render") {
      commands.render(id);
      return true;
    }
    if (phase === "review") return commands.review(id);
    return true;
  },

  /**
   * Advance a project as far as it can go. Stopping at a gate is a normal end; a phase that failed is not, and
   * the command exits with an error, so a scheduler (`plan tick`) cannot mistake a broken run for a waiting one.
   */
  async run(id) {
    const ok = await commands.advance(id);
    // Only what this run tried and saw fail. A phase that failed in an earlier run, beyond the gate this run
    // stopped at, is not news: `vedee status` shows it, and it is retried once the run gets that far.
    const failed = Object.entries(load(id).project.phases).filter(([name, p]) => p.status === "failed" && attempted.has(`${id}/${name}`));
    if (failed.length) {
      process.exitCode = 1;
      console.error(`${id}: failed at ${failed.map(([name, p]) => `${name}${p.note ? ` (${p.note})` : ""}`).join(", ")}`);
    }
    return ok;
  },

  async advance(id) {
    // A phase that throws is recorded as failed and stops only its own line of work.
    const step = async (phase) => {
      try {
        return await commands.step(id, phase);
      } catch (e) {
        // A lead's review (outside runPhase) asked the host: its phase waits like one that asked itself.
        if (e instanceof HostWaiting) return waitForHost(id, phase, e);
        const dir = projectDir(id);
        if (load(id).project.phases[phase].status !== "failed") setPhase(dir, phase, "failed", e.message);
        attempted.add(`${id}/${phase}`);
        console.error(`vedee: ${id}: ${phase}: ${e.message}`);
        if (!(e instanceof VedeeError) && !(e instanceof LlmError)) console.error(e.stack);
        return false;
      }
    };
    const grouped = new Set(PARALLEL.flat());
    for (const phase of PHASES) {
      if (grouped.has(phase)) {
        if (phase !== PARALLEL[0][0]) continue; // the group runs once, when its first phase comes up
        // Each line of work goes through its own phases in order; the lines run side by side.
        const lines = await Promise.all(
          PARALLEL.map(async (line) => {
            for (const p of line) if (!(await step(p))) return false;
            return true;
          }),
        );
        if (lines.includes(false)) return false;
        continue;
      }
      if (!(await step(phase))) return false;
    }
    console.log(`${id}: finished`);
    return true;
  },

  /** `vedee plan tick`: create projects that are due, then advance every unfinished project. For a scheduler. */
  async plan(sub) {
    if (sub !== "tick") fail("usage: vedee plan tick");
    const calPath = path.join(WORKSPACE, "plan", "calendar.json");
    const cal = read(calPath);
    // One project's failure is reported and the tick goes on with the others.
    const each = async (what, fn) => {
      try {
        await fn();
      } catch (e) {
        if (!(e instanceof VedeeError)) throw e;
        console.error(`vedee: ${what}: ${e.message}`);
        process.exitCode = 1;
      }
    };
    for (const e of cal.entries) {
      if (e.project || e.date > today()) continue;
      await each(`new "${e.keyword}"`, () => {
        e.project = commands.new(e.keyword, ...(e.channel ? ["--channel", e.channel] : []));
        write(calPath, cal);
      });
    }
    for (const e of cal.entries) if (e.project) await each(e.project, () => onProject(e.project, "vedee plan tick", () => commands.run(e.project), { runsPhases: true }));
  },
});

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !commands[cmd] || cmd === "entry" || cmd === "advance") {
  let llm = "none";
  try {
    llm = backend();
  } catch {
    // No backend available; shown as "none".
  }
  console.log(`vedee (core ${CORE_VERSION}, Claude backend: ${llm})

  vedee init <folder> [--channel <id>] [--name "<name>"]
                                            create a new workspace with a template channel
  vedee new "<keyword>" [--channel <id>]   create a project folder
  vedee status                              list projects and their phases
  vedee run <project>                       advance until done, a failed check, or an approval gate
  vedee brief|angle|research|verify|script|direction|storyboard|art|sound <project>   run one phase (brief takes --ask)
  vedee editor <project>                    the editor's reading of the current script, without changing it
  vedee show <project> angle|script|direction|art|review   print a result (art: an HTML sheet; review: the director's notes)
  vedee approve <project> angle --pick <id> | script | video
  vedee research <project> --note "<topic>"  return the script: research these topics too, then vedee run
  vedee storyboard <project> --note "<note>"  the owner's note for the storyboard ("c01-s1: dùng tableau"), saved and applied
  vedee redo <project> <phase>              reset a phase and everything after it
  vedee resolve <project> direction         keep the direction after the script was reworded: check it against the script, mark done
  vedee resolve <project> storyboard        after mending by hand the scenes the director returned: check, drop the saved notes, mark done
  vedee check <project>                     run the pre-render machine checks
  vedee migrate <project>                   move a project made for an older core release to this one, once it passes every check
  vedee voice <project> [--force]           synthesise voice + word timings
  vedee render <project>                    check, then render the video and write the post text and .srt captions
  vedee paper <project>                     draw the paper sheet once (render does it when needed)
  vedee cover <project> [scene]             render the cover picture (default: the director's pick)
  vedee studio <project>                    preview in Remotion Studio
  vedee lock <project>                      record the current files as the baseline
  vedee layout <project>                    measure every scene at its checkpoints and check the layout (law L-005)
  vedee metrics <project>                   how much the picture changes: quiet stretches, events, scene types (reports only)
  vedee frames <project>                    the frames the director reviews: one per scene, transitions, step strips
  vedee issues [--write]                    open faults in Vedee's own code, per video, and those that repeat (Q4)
  vedee lint                                ESLint and TypeScript over the workspace's channels and projects
  vedee stamp [--picture|--keep-picture]    record that core/VERSION names the current renderer (after raising it);
                                            --picture: this version changes videos without a renderer change
                                            --keep-picture: the renderer changed but draws the same pixels; picture stays
                                            (your claim: a reviewer must confirm it; test:render green is necessary, not proof)
  vedee tools [test]                        which Claude backend and image tool this machine has; test makes one picture
  vedee doctor [--json] [--probe [<name>]]  what this machine has, what each missing thing stops, the way around it,
                                            and each model provider with its verified capabilities (--probe: verify now)
  vedee next <project> [--json]             the work the project waits for now, as work orders any agent can follow
  vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]
                                            hand in a raster illustration painted by a satellite
  vedee answer <project> <ticket> <file> --provider <name> --model <name>
                                            hand in the host's answer to an ask (provider host; tickets: vedee next)
  vedee law list | add "<rule>" --why "…"   the channel's laws: rules that must never be broken again
  vedee channel show|trim [channel]         the channel's settings over Vedee's base; trim keeps only what differs
  vedee plan tick                           create due projects from plan/calendar.json and advance all`);
  process.exit(cmd ? 1 : 0);
}
try {
  if (!UNLOCKED.has(cmd) && isProject(args[0])) await onProject(args[0], `vedee ${[cmd, ...args].join(" ")}`, () => commands[cmd](...args), { runsPhases: RUNS_PHASES.has(cmd) });
  else await commands[cmd](...args);
} catch (e) {
  // An ask made outside any phase (a command run by hand) went to the host and waits for its answer.
  if (e instanceof HostWaiting) {
    console.log(`waiting for the host to answer ${e.ticket.id} (${e.ticket.call}): vedee answer ${args[0]} ${e.ticket.id} <file> --provider <name> --model <name>, then run this again`);
    process.exit(0);
  }
  if (!(e instanceof VedeeError)) throw e;
  console.error(`vedee: ${e.message}`);
  process.exitCode = 1;
}
