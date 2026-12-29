/* global console, process */
// What the `vedee` commands share: the pre-render checks, running one phase, closing a gate, holding a project's lock.
// The commands themselves are in core/cli/commands/, one file per kind of work.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { channelCatalogProblems, projectCatalogProblems } from "../pipeline/catalog.mjs";
import { LlmError } from "../pipeline/llm.mjs";
import { CORE_ROOT, WORKSPACE, channelPath, corePath, projectsPath } from "../pipeline/paths.mjs";
import { codeIssuesOf } from "../pipeline/issues.mjs";
import { channelGlyphs, titleFontProblems } from "../pipeline/glyphs.mjs";
import { integratedLoudness } from "../pipeline/loudness.mjs";
import { checkPlace, isPlace } from "../pipeline/phases/open-stage.mjs";
import { artifactPath, BACKDROP_PREFIX, BACKDROP_VIEWBOX, checkArtBrief, checkDirection, checkMusic, checkSvg, checkMapNames, checkScript, checkStoryboard, checkOf, splitBySince, checkVoiceOverMusic, checkVoicePace, hasArtifact, loadCatalog, loadBaseLaws, loadLaws, PHASE_FN, projectVoice, rasterArt, readDirection, readVerification, usableClaimsOf, checkSilhouette } from "../pipeline/phases.mjs";
import { HostWaiting, ProjectBusy, clearStaleTickets, hostScope, lockProject } from "../pipeline/host/host.mjs";
import { CORE_VERSION, GATE_AFTER, SCHEMA_OF, read, write, fail, projectDir, load, setPhase, setDecision, validateFile, validateProps, runAsync, python, coreRequire, binOf } from "./context.mjs";
import { settledFrames, sceneTimes } from "./frames.mjs";
import { fileSchemaProblems, schemaProblems } from "./since.mjs";
import { svgPartsOf } from "../pipeline/phases/storyboard.mjs";
import { checkTableauTiming } from "../pipeline/phases/tableau.mjs";
import { outputOf, readLock, record, saveLock } from "./lock.mjs";

// ------------------------------------------------------------------ checks

/**
 * Q4: writes work/core-issues.json, the project's open renderer faults from its review, each with the frame of its
 * scene taken from the rendered video (work/core-issues/<scene>.png) when the video is on this machine.
 */
export const writeCoreIssues = (id) => {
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
export const NEXT_VERSION = 2;

/** The project's paper sheet, when its direction asks for one: kind, seed (from the project id) and file name. */
export const paperOf = (id, dir) => {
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
export const eslintOn = (paths, json) =>
  spawnSync(process.execPath, [binOf("eslint", "bin/eslint.js"), "--config", corePath("workspace", "eslint.config.mjs"), "--no-warn-ignored", "--no-error-on-unmatched-pattern", ...(json ? ["--format", "json"] : []), ...paths], {
    cwd: WORKSPACE,
    encoding: "utf8",
    stdio: json ? "pipe" : "inherit",
    maxBuffer: 64 * 1024 * 1024,
  });

/** Check "no-map-libraries" and the kit rule on a channel's and a project's code: one message per forbidden import. */
export const importProblems = (dirs) => {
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
export const workspaceTsconfig = () => {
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
export const sameRelease = (version) => version.split(".").slice(0, 2).join(".") === CORE_VERSION.split(".").slice(0, 2).join(".");

/** Every machine check on a project, old and new. Returns a list of problems. */
export const allProblems = (id, { anyCore = false, strictArt = false } = {}) => {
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
  // Check "font-glyphs": a project's own title font draws all of Vietnamese.
  problems.push(...titleFontProblems(dir, id));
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
  const viewBoxOf = new Map([...brief.map((a) => [a.name, isPlace(a.name) ? BACKDROP_VIEWBOX : a.viewBox]), ...(direction?.backdrops ?? []).map((b) => [`${BACKDROP_PREFIX}${b.name}`, BACKDROP_VIEWBOX])]);
  if (fs.existsSync(path.join(dir, "art"))) {
    for (const f of fs.readdirSync(path.join(dir, "art")).filter((f) => f.endsWith(".svg"))) {
      const name = path.parse(f).name;
      problems.push(...checkSvg(name, fs.readFileSync(path.join(dir, "art", f), "utf8"), viewBoxOf.get(name) ?? "0 0 400 400"));
      if (isPlace(name)) problems.push(...checkPlace(name, fs.readFileSync(path.join(dir, "art", f), "utf8")));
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
  const total = speech + (script.chapters.length * (lead + gap)) / fps + script.chapters.reduce((n, ch) => n + (ch.hold ?? 0), 0);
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
export const check = (id, opts) => {
  const { problems, warnings } = splitBySince(allProblems(id, opts), load(id).project.created);
  for (const w of warnings) console.warn(`${id}: warning (made before check ${checkOf(w)}, does not block): ${w}`);
  return problems;
};

/** Run one of the Claude-backed phases and record the outcome. Returns true when the pipeline may continue. */
export const runPhase = async (id, phase, extra = {}, { holdGate = false } = {}) => {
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
export const onProject = async (id, command, fn, { runsPhases = false } = {}) => {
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
export const UNLOCKED = new Set(["status", "show", "next", "check", "metrics", "frames", "studio", "answer", "entry"]);
export const isProject = (a) => typeof a === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(a) && fs.existsSync(path.join(projectsPath(WORKSPACE, a), "project.json"));

/**
 * A line of work stops at an ask the host has not answered (provider `host`, docs/plan/host-mode.md 6.3). Not a failure:
 * the phase waits, the other lines go on, and the next run replays the answers handed in.
 */
export const waitForHost = (id, phase, e) => {
  setPhase(projectDir(id), phase, "waiting", `chờ chủ nhà: ${e.ticket.call}`);
  console.log(`\n${id}: ${phase} waits for the host to answer ${e.ticket.id} (${e.ticket.call})`);
  console.log(`  what to answer:  vedee next ${id} --json\n  hand it in:      vedee answer ${id} ${e.ticket.id} <file> --provider <name> --model <name>\n  then:            vedee run ${id}`);
  return false;
};

/** Ends a phase that passed: stops at its gate when the owner approves it by hand, otherwise marks it done. */
export const closePhase = (id, phase, usage, how) => {
  const { dir, channel } = load(id);
  const gate = GATE_AFTER[phase];
  if (gate && channel.gates[gate] === "manual") {
    setPhase(dir, phase, "awaiting_approval", undefined, usage);
    console.log(`\nWaiting for you: vedee approve ${id} ${gate}${gate === "angle" ? " --pick <id>   (* = recommended)" : ""}${how ? `\n${how}` : ""}`);
    return false;
  }
  if (gate === "angle") setDecision(dir, "angle", read(artifactPath(dir, "angle")).recommended);
  setPhase(dir, phase, "done", undefined, usage);
  return true;
};
