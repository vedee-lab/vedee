#!/usr/bin/env node
/* global console, process */
/* eslint-disable @remotion/non-pure-animation -- text here mentions transitions; nothing in this file animates */
// Vedee command line. Every command works on one project folder and is safe to re-run.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import readline from "node:readline/promises";
import Ajv from "ajv";
import { videoSrt } from "../pipeline/captions.mjs";
import { projectCatalogProblems } from "../pipeline/catalog.mjs";
import { detectImageTool, generateImage, loadImageTools } from "../pipeline/imagegen.mjs";
import { backend, LlmError } from "../pipeline/llm.mjs";
import { PHASE_INFO, probeEnvironment, pythonCandidates } from "../pipeline/satellites.mjs";
import { checkRasterImage, imageFormat } from "../pipeline/raster.mjs";
import { channelDefaults, readChannel, resolveChannel, settingsDiff } from "../pipeline/channel.mjs";
import { CORE_ROOT, NAME, WORKSPACE, channelPath, corePath, entryNameProblems, projectsPath } from "../pipeline/paths.mjs";
import { fingerprintBytes } from "../pipeline/bytes.mjs";
import { codeIssuesOf, coreTasks, projectIssues } from "../pipeline/issues.mjs";
import { visualMetrics } from "../pipeline/metrics.mjs";
import { channelGlyphs } from "../pipeline/glyphs.mjs";
import { checkLayout, checkpoints, LAYOUT_REPORT } from "../pipeline/layout.mjs";
import { integratedLoudness, limiterArgs, limitToCeiling, mixLevels, needsLimiter, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";
import { STAMP_FILE, coreVersion, nextStamp, readStamp, renderStillCurrent, rendererFingerprint } from "../pipeline/stamp.mjs";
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
  hasArtifact,
  loadCatalog,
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
  rasterPrompt,
  rasterRequests,
  readOwnerNotes,
  classifyReview,
  scriptAsText,
  svgArtNames,
} from "../pipeline/phases.mjs";

const CORE_VERSION = fs.readFileSync(corePath("VERSION"), "utf8").trim();
const PHASES = ["brief", "angle", "research", "verify", "script", "direction", "storyboard", "art", "sound", "voice", "render", "review"];
// After the creative direction is set, three lines of work need nothing from each other and run at once:
// staging then drawing, composing the sound, and recording the voice.
const PARALLEL = [["storyboard", "art"], ["sound"], ["voice"]];
// A gate is a human approval that follows a phase. channel.json sets each to "manual" or "auto".
// The video gate comes after the director's own review: you see the video once it has passed, or with its open notes.
const GATE_AFTER = { angle: "angle", script: "script", review: "video" };
const PHASE_OF_GATE = { angle: "angle", script: "script", video: "review" };
const SCHEMA_OF = { brief: "brief", angle: "angles", research: "research", verify: "verification", script: "script", direction: "direction", storyboard: "storyboard" };

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
/** A failure Vedee explains to the person running it; the command line prints it and exits with an error. */
class VedeeError extends Error {}
// Thrown, not process.exit: a failure in one line of work must not kill the lines running beside it, nor the
// other projects of a `plan tick`. Whoever runs several things at once catches it for each of them.
const fail = (msg) => {
  throw new VedeeError(msg);
};
// Phases a command actually started in this process, as "<project>/<phase>".
const attempted = new Set();
const today = () => new Date().toISOString().slice(0, 10);
const sha = (data) => crypto.createHash("sha1").update(data).digest("hex").slice(0, 12);
const shaOf = (value) => sha(JSON.stringify(value));
const shaFile = (p) => (fs.existsSync(p) ? sha(fingerprintBytes(p)) : "missing");

const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const projectDir = (id) => {
  if (!id) fail("which project? See: vedee status");
  // R2: a project id is a folder name and goes into generated code; nothing but kebab-case reaches either.
  if (!NAME.test(id)) fail(`no project "${id}": a project id is kebab-case (lower-case letters, digits, hyphens)`);
  const dir = projectsPath(WORKSPACE, id);
  if (!fs.existsSync(path.join(dir, "project.json"))) fail(`no project "${id}" in projects/`);
  return dir;
};

const load = (id) => {
  const dir = projectDir(id);
  const project = read(path.join(dir, "project.json"));
  if (!NAME.test(String(project.channel))) fail(`project "${id}" names channel "${project.channel}", which is not a kebab-case channel id`);
  const channelDir = channelPath(WORKSPACE, project.channel);
  if (!fs.existsSync(path.join(channelDir, "channel.json"))) fail(`project "${id}" names unknown channel "${project.channel}"`);
  // The channel's own channel.json over Vedee's base (core/channel-defaults.json), checked on every load, not only
  // at init: a channel written for an older Vedee (such as a voice region in Vietnamese, before 0.2.17) must stop
  // with the field to fix, not reach the prompts half-understood.
  const channel = readChannel(WORKSPACE, project.channel);
  const problems = validateFile("channel", channel);
  if (problems.length) fail(`channels/${project.channel}/channel.json is not valid: ${problems.join("; ")}`);
  return { dir, project, channelDir, channel };
};

const setPhase = (dir, phase, status, note, usage) => {
  const p = path.join(dir, "project.json");
  const project = read(p);
  project.phases[phase] = { status, at: new Date().toISOString(), ...(note ? { note } : {}), ...(usage ? { usage } : {}) };
  write(p, project);
};

const setDecision = (dir, key, value) => {
  const p = path.join(dir, "project.json");
  const project = read(p);
  project.decisions = { ...project.decisions, [key]: value };
  write(p, project);
};

// One Ajv for the whole run; each schema is compiled once (a check over a project validates dozens of files).
const ajv = new Ajv({ allErrors: true });
const fileValidators = new Map();
const propsValidators = new WeakMap();

const validateFile = (name, data) => {
  if (!fileValidators.has(name)) fileValidators.set(name, ajv.compile(read(corePath("schemas", `${name}.schema.json`))));
  const validate = fileValidators.get(name);
  return validate(data)
    ? []
    : validate.errors.map((e) => `${name}${e.instancePath}: ${e.message}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(", ")})` : ""}`);
};

/** Validates one scene's props against its catalog schema; returns messages like "/left/note: must be …". */
const validateProps = (schema, props) => {
  if (!propsValidators.has(schema)) propsValidators.set(schema, ajv.compile(schema));
  const validate = propsValidators.get(schema);
  return validate(props) ? [] : validate.errors.map((e) => `${e.instancePath}: ${e.message}`);
};

// Tools run from where Vedee is installed (remotion.config.ts, node_modules, core/pipeline/*.py) and are told which
// workspace to work in.
const toolEnv = { ...process.env, VEDEE_WORKSPACE: WORKSPACE };
// remotion.config.ts renders 4 frames at once on every machine, so a project gives the same video file everywhere,
// and Remotion refuses that on a machine with fewer CPU threads. VEDEE_CONCURRENCY overrides it there, for tests
// and CI (a 2-core runner): the video then comes out right, but its file may differ from a 4-thread render.
const concurrencyFlag = process.env.VEDEE_CONCURRENCY ? [`--concurrency=${process.env.VEDEE_CONCURRENCY}`] : [];
const run = (cmd, args) => spawnSync(cmd, args, { cwd: CORE_ROOT, env: toolEnv, stdio: "inherit" }).status === 0;
const runAsync = (cmd, args) => new Promise((resolve) => spawn(cmd, args, { cwd: CORE_ROOT, env: toolEnv, stdio: "inherit" }).on("close", (code) => resolve(code === 0)));

const python = () => {
  const found = pythonCandidates(WORKSPACE, CORE_ROOT).find((c) => fs.existsSync(c));
  if (!found) fail("no Python with VieNeu found. Create .venv from core/pipeline/requirements.txt or set VEDEE_PYTHON.");
  return found;
};

// ------------------------------------------------------------------ lock: what each phase was built from
//
// project.lock.json records, for every phase, a fingerprint of each input it read and of the file it wrote,
// and for every approval the fingerprint of what was approved. From it we can tell that a file is out of
// date (an input changed) and that an approval no longer covers the file (it was edited afterwards).

const outputOf = (dir, id, phase) =>
  ({
    brief: "1-brief.json",
    angle: "2-angles.json",
    research: "3-research.json",
    verify: "3-verification.json",
    script: "4-script.json",
    direction: "5-direction.json",
    storyboard: "6-storyboard.json",
    art: path.join("art", "manifest.json"),
    sound: "music.json",
    voice: "timeline.json",
    render: path.join("out", `${id}.mp4`),
    review: "review.json",
  })[phase];

const dirHash = (dir, exts) =>
  fs.existsSync(dir)
    ? shaOf(
        fs
          .readdirSync(dir)
          .filter((f) => exts.some((e) => f.endsWith(e)))
          .sort()
          .map((f) => [f, shaFile(path.join(dir, f))]),
      )
    : "missing";

/** Fingerprints of everything a phase reads, as of now. */
const inputsOf = (id, phase) => {
  const { dir, project, channel } = load(id);
  const f = (name) => ({ [name]: shaFile(path.join(dir, name)) });
  const angle = { "decision.angle": project.decisions?.angle ?? "none" };
  switch (phase) {
    case "brief":
      return { keyword: sha(project.keyword), "channel.editorial": shaOf(channel.editorial), "channel.duration": shaOf(channel.format.durationSec) };
    case "angle":
      return { ...f("1-brief.json") };
    case "research":
      return { ...f("1-brief.json"), ...f("2-angles.json"), ...f("owner-notes.json"), ...angle };
    case "verify":
      return { ...f("3-research.json") };
    case "script":
      return {
        ...f("1-brief.json"),
        ...f("2-angles.json"),
        ...f("3-research.json"),
        ...f("3-verification.json"),
        ...angle,
        "channel.editorial": shaOf(channel.editorial),
        "channel.speech": shaOf([channel.speech, channel.pacing, channel.format.durationSec]),
      };
    case "direction":
      return { ...f("4-script.json"), "channel.laws": shaOf([loadLaws(WORKSPACE, project.channel), channel.editorial]) };
    case "storyboard":
      return { ...f("4-script.json"), ...f("5-direction.json"), "scene catalog": shaOf(loadCatalog(WORKSPACE, project.channel, id)) };
    case "art":
      return { ...f("6-art-brief.json"), ...f("5-direction.json") };
    case "sound":
      return { ...f("5-direction.json") };
    case "voice":
      // The narrator, not the whole direction: a new palette must not cost a new reading.
      return { ...f("4-script.json"), "channel.voice": shaOf([projectVoice(dir, channel), channel.speech.pauses, channel.pronunciations]) };
    case "render":
      return {
        ...f("4-script.json"),
        ...f("6-storyboard.json"),
        ...f("timeline.json"),
        ...f("5-direction.json"),
        "media/kit": shaOf(["music", "sfx"].map((d) => dirHash(path.join(dir, "media/kit", d), [".wav"]))),
        "media/audio": dirHash(path.join(dir, "media/audio"), [".wav"]),
        "media/paper": dirHash(path.join(dir, "media"), [".png"]),
        "art": dirHash(path.join(dir, "art"), [".svg", ".png", ".jpg", ".jpeg", ".webp"]),
        "project code": shaOf([shaFile(path.join(dir, "index.tsx")), dirHash(path.join(dir, "art"), [".tsx", ".ts"]), dirHash(path.join(dir, "scenes"), [".tsx", ".ts"])]),
        // The list of narrators to choose from does not touch the picture or the mix; the chosen voice reaches the
        // render through timeline.json and media/audio.
        "channel.json": shaOf({ ...channel, voices: undefined }),
        "channel audio": shaOf(["music", "sfx"].map((d) => dirHash(channelPath(WORKSPACE, project.channel, "audio", d), [".wav", ".mp3"]))),
        // The channel's own scenes and shared art draw into every video of the channel. (The map of Vietnam is
        // core's, covered by the core version.)
        "channel code": shaOf(["", "art", "scenes"].map((d) => dirHash(channelPath(WORKSPACE, project.channel, d), [".tsx", ".ts"]))),
        core: CORE_VERSION,
      };
    case "review":
      return { video: shaFile(path.join(dir, "out", `${id}.mp4`)) };
    default:
      return {};
  }
};

const lockPath = (dir) => path.join(dir, "project.lock.json");
const readLock = (dir) => (fs.existsSync(lockPath(dir)) ? read(lockPath(dir)) : { phases: {}, approvals: {}, art: {} });
const saveLock = (dir, lock) => write(lockPath(dir), { ...lock, core: CORE_VERSION });

const record = (id, phase) => {
  const dir = projectDir(id);
  const lock = readLock(dir);
  lock.phases[phase] = { inputs: inputsOf(id, phase), output: shaFile(path.join(dir, outputOf(dir, id, phase))), at: new Date().toISOString() };
  saveLock(dir, lock);
};

/**
 * Whether one recorded input still holds. The core version is the exception to "equal or changed": a render
 * recorded under an older core is still current when no version since then changed the picture (the stamp's
 * `picture`, core/pipeline/stamp.mjs).
 */
const inputHolds = (key, recorded, now) => recorded === now || (key === "core" && renderStillCurrent(recorded, readStamp()));

/** Names of the inputs that changed since the phase last ran. Empty when up to date or never recorded. */
const staleInputs = (id, phase) => {
  const rec = readLock(projectDir(id)).phases[phase];
  if (!rec) return [];
  const now = inputsOf(id, phase);
  return Object.keys({ ...rec.inputs, ...now }).filter((k) => !inputHolds(k, rec.inputs[k], now[k]));
};

const approvalOf = (id, gate) => readLock(projectDir(id)).approvals[gate];

/**
 * Why the video gate must not open yet (D6, D14): the owner approves what the director accepted, never a video the
 * director did not watch or still has blockers on. Empty when the director accepted this very render.
 */
const videoGateProblems = (id) => {
  const dir = projectDir(id);
  if (!readLock(dir).phases.review) return [`Đạo diễn chưa xem video này (chưa có lần nghiệm thu): vedee run ${id}`];
  if (staleInputs(id, "review").includes("video")) return [`Lần đạo diễn xem gần nhất là của một bản render cũ hơn: vedee redo ${id} review && vedee run ${id}`];
  const file = path.join(dir, "review.json");
  if (!fs.existsSync(file)) return [`Không có review.json: vedee redo ${id} review && vedee run ${id}`];
  const blockers = (read(file).open ?? []).filter((x) => x.severity === "blocker");
  return blockers.length ? [`Đạo diễn còn ${blockers.length} lỗi chặn: ${blockers.map((b) => b.id).join(", ")} (vedee show ${id} review)`] : [];
};
const outputHash = (id, phase) => shaFile(path.join(projectDir(id), outputOf(projectDir(id), id, phase)));

const recordApproval = (id, gate, extra = {}) => {
  const dir = projectDir(id);
  const phase = PHASE_OF_GATE[gate];
  // Approving also accepts the current inputs: "I have seen this, built from that".
  record(id, phase);
  const lock = readLock(dir);
  lock.approvals[gate] = { output: outputHash(id, phase), at: new Date().toISOString(), ...extra };
  saveLock(dir, lock);
};

const resetFrom = (id, phase) => {
  const dir = projectDir(id);
  const lock = readLock(dir);
  for (const p of PHASES.slice(PHASES.indexOf(phase))) {
    if (read(path.join(dir, "project.json")).phases[p].status !== "skipped") setPhase(dir, p, "pending");
    delete lock.phases[p];
    if (GATE_AFTER[p]) delete lock.approvals[GATE_AFTER[p]];
  }
  saveLock(dir, lock);
};

// ------------------------------------------------------------------ checks

/**
 * For each scene, the frame of the whole video at which everything in it has appeared: just before its last word
 * ends, when every cue has fired and the cut to the next scene (which can come right at that word's end) has not
 * happened yet. What the director reviews, and what a cover shows.
 */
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

/** Frames in a scene's strip for the director: its last checkpoints, at most this many (Q+2). */
const STRIP_FRAMES = 6;

const settledFrames = (channel, script, sb, tl) => {
  const { fps } = channel.format;
  const { lead, gap, tail } = channel.pacing;
  const start = {};
  let t = 0;
  script.chapters.forEach((ch, i) => {
    start[ch.id] = t;
    t += lead + Math.ceil(tl.clips[ch.id].duration * fps) + (i === script.chapters.length - 1 ? tail : gap);
  });
  return Object.fromEntries(
    sb.scenes.map((sc) => {
      const last = tl.beats[sc.beats[sc.beats.length - 1]];
      return [sc.id, Math.max(0, Math.min(t - 2, start[last.chapter] + lead + Math.round(last.end * fps) - 3))];
    }),
  );
};

/**
 * Each scene with the transition it arrives with and how long it lasts, in frames, cut the way the renderer
 * cuts them (timing.ts): a scene starts 6 frames before its first word, never before the previous one's last word.
 * `from` is the frame of the whole video at which the scene starts.
 */
/** The project's paper sheet, when its direction asks for one: kind, seed (from the project id) and file name. */
const paperOf = (id, dir) => {
  const paper = readDirection(dir)?.motion?.paper;
  if (!paper || paper.kind === "none") return null;
  const seed = [...id].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) % 1000, 7);
  return { kind: paper.kind, seed, file: `paper-${paper.kind}-${seed}.png` };
};

const sceneTimes = (dir, channel, script, sb, tl) => {
  const d = readDirection(dir);
  const defaults = d ? { scene: d.motion.sceneTransition, chapter: d.motion.chapterTransition } : channel.vfx.transition;
  const { fps } = channel.format;
  const { lead, gap, tail } = channel.pacing;
  const chapterOf = new Map(script.chapters.flatMap((ch) => ch.beats.map((b) => [b.id, ch.id])));
  const out = [];
  let t = 0;
  script.chapters.forEach((ch, ci) => {
    const f = (sec) => lead + Math.round(sec * fps);
    const length = lead + Math.ceil(tl.clips[ch.id].duration * fps) + (ci === script.chapters.length - 1 ? tail : gap);
    const specs = sb.scenes.filter((sc) => chapterOf.get(sc.beats[0]) === ch.id);
    const cuts = specs.map((sc, i) => (i === 0 ? 0 : Math.max(f(tl.beats[specs[i - 1].beats.at(-1)].end), f(tl.beats[sc.beats[0]].start) - 6)));
    specs.forEach((sc, i) => {
      const transition = ci === 0 && i === 0 ? "fade" : (sc.transition ?? (i === 0 ? defaults.chapter : defaults.scene));
      out.push({ id: sc.id, transition, from: t + cuts[i], duration: (cuts[i + 1] ?? length) - cuts[i] });
    });
    t += length;
  });
  return out;
};

// ------------------------------------------------------------------ the workspace's own code
//
// Channels and projects plug scenes and art into the renderer as TypeScript. The rules on what that code may
// import (core/workspace/restrictions.mjs: no map libraries, laws L-001/L-002; no GSAP; only "@vedee/core",
// React and Remotion) are applied with Vedee's own ESLint and TypeScript, wherever the workspace is.

const coreRequire = createRequire(corePath("cli", "vedee.mjs"));
const binOf = (pkg, bin) => path.join(path.dirname(coreRequire.resolve(`${pkg}/package.json`)), bin);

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
const allProblems = (id, { anyCore = false } = {}) => {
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
  problems.push(...checkStoryboard(sb, script, loadCatalog(WORKSPACE, project.channel, id), validateProps, { claims: research ? usableClaimsOf(dir) : null, artParts, glyphs: channelGlyphs(WORKSPACE, project.channel), pace: channel }));
  // Check "morph-silhouette": a morph's drawn art is a single path (the art phase checks it too, as it is drawn).
  for (const sc of sb.scenes.filter((s) => s.type === "morph")) {
    for (const side of ["from", "to"]) {
      const file = path.join(dir, "art", `${sc.props?.[side]?.art}.svg`);
      if (fs.existsSync(file)) problems.push(...checkSilhouette(sc.props[side].art, fs.readFileSync(file, "utf8")));
    }
  }
  const brief = fs.existsSync(path.join(dir, "6-art-brief.json")) ? read(path.join(dir, "6-art-brief.json")).art : [];
  problems.push(...checkArtBrief(brief));
  // The checks a phase runs on what it makes run again here, so a file edited by hand or handed in from outside is
  // held to them too. The direction is not compared with the channel's other directions (whether it is new is a
  // question for when it is made, and later videos would count against an older one).
  const catalog = loadCatalog(WORKSPACE, project.channel, id);
  const direction = readDirection(dir);
  // Fields added to the direction after some videos were made are required of every new direction, but an older one
  // may lack them: the renderer and the director then use the defaults those videos were made with.
  const addedLater = /must have required property '(voice|acceptance|markRoughness|paper|drawOn|titleStyle|feel)'$/;
  if (direction)
    problems.push(
      ...validateFile("direction", direction)
        .filter((m) => !addedLater.test(m))
        .map((m) => `5-direction.json: ${m}`),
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
  problems.push(...projectCatalogProblems(WORKSPACE, project.channel, id));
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
  // Check "voice-over-music" (law L-012). The music the renderer plays: the project's own bed, else the channel's.
  const voiceFiles = script.chapters.map((ch) => tl.clips?.[ch.id] && path.join(dir, "media", tl.clips[ch.id].file)).filter((f) => f && fs.existsSync(f));
  const channelMusic = channelPath(WORKSPACE, project.channel, "audio", "music");
  const bed = [path.join(dir, "media", "kit", "music", "bed.wav"), ...(fs.existsSync(channelMusic) ? fs.readdirSync(channelMusic).sort().filter((n) => /\.(wav|mp3)$/.test(n)).map((n) => path.join(channelMusic, n)) : [])].find((f) => fs.existsSync(f));
  if (bed && voiceFiles.length) {
    const voice = integratedLoudness(voiceFiles);
    const music = integratedLoudness([bed]);
    if (voice == null || music == null) problems.push("law L-012 (voice-over-music): could not measure the voice and music loudness (is ffmpeg installed?)");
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
    result = await PHASE_FN[phase]({ workspace: WORKSPACE, dir, project, channel, validateProps, artHashes, ...extra });
  } catch (e) {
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

const commands = {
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
    write(path.join(dir, "work", "metrics.json"), { core: CORE_VERSION, ...m });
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
        console.log(`${l.id}  ${l.rule}\n       vì: ${l.why}\n       áp dụng: ${l.applies.join(", ")}   kiểm tra máy: ${l.check ?? "chưa có (chỉ nhắc trong lời dặn)"}   ${baseIds.has(l.id) ? "luật nền (core)" : `luật kênh ${channel}`}\n`);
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
   * does instead. `--json` is for agents (docs/satellites.md). Exits with an error only when the workspace itself is
   * missing; a missing tool is reported, not fatal, since another machine or a satellite may cover it.
   */
  doctor(...flags) {
    const env = probeEnvironment({ workspace: WORKSPACE, coreRoot: CORE_ROOT });
    const report = { core: CORE_VERSION, workspace: WORKSPACE, node: process.versions.node, capabilities: env };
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
    const CRITERIA_ROLE = { research: "research", script: "script", storyboard: "storyboard", art: "art", sound: "sound", review: "video" };
    const rel = (p) => path.relative(WORKSPACE, p);

    // The same reading of a phase as `step`, without acting on it.
    const pending = (phase) => {
      const state = project.phases[phase].status;
      if (state === "skipped") return null;
      const gate = GATE_AFTER[phase];
      if (state === "awaiting_approval") return { state: "awaiting-approval", gate };
      if (state === "waiting") return { state: "waiting-for-satellite" };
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
      const requests = phase === "art" && imageTool?.satellite ? rasterRequests({ workspace: WORKSPACE, dir, project, channel, artHashes: readLock(dir).art ?? {}, waitMinutes: imageTool.waitMinutes ?? 30 }) : [];
      const satelliteActs = p.state === "waiting-for-satellite" && requests.length > 0;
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
        laws: laws.filter((l) => l.applies.includes(phase)).map((l) => ({ id: l.id, rule: l.rule, check: l.check ?? null })),
        criteria,
        who: ownerActs ? "owner" : satelliteActs ? "satellite" : "vedee",
        command: ownerActs
          ? p.state === "approved-but-out-of-date" ? [`vedee redo ${id} ${phase}`, approve] : [approve]
          : satelliteActs ? [...requests.map((r) => r.submit), `vedee run ${id}`] : [`vedee run ${id}`],
        missing,
        // Which phases a satellite can hand work in for today (`vedee submit`), may later, or never will.
        satellite: phase === "art" ? "raster" : info.satellite ? "planned" : "never",
        ...(requests.length ? { requests } : {}),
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
    const guide = path.relative(WORKSPACE, path.join(CORE_ROOT, "docs", "satellite-guide.md"));
    const result = { project: id, channel: channel.id, core: CORE_VERSION, guide, finished: items.length === 0, items };
    if (flags.includes("--json")) return console.log(JSON.stringify(result, null, 2));
    if (!items.length) return console.log(`${id}: xong, không còn việc nào chờ`);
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
      for (const r of it.requests ?? []) console.log(`  ảnh cần vẽ:  ${r.name}${r.waitUntil ? ` (chờ tới ${r.waitUntil})` : ""}${r.directorNote ? `, đạo diễn trả lại: ${r.directorNote}` : ""}`);
      console.log(`  lệnh:        ${it.command.join("  &&  ")}\n`);
    }
  },

  /**
   * A raster illustration painted outside Vedee, by a satellite (docs/satellites.md, stage 2):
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
    const prompt = promptFile ? fs.readFileSync(promptFile, "utf8") : rasterPrompt(a.description, a.style, a.paper);

    const artDir = path.join(dir, "art");
    fs.mkdirSync(artDir, { recursive: true });
    for (const ext of [".png", ".jpg", ".jpeg", ".webp", ".svg"]) fs.rmSync(path.join(artDir, `${name}${ext}`), { force: true });
    const format = imageFormat(src);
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
    const stamp = readStamp();
    const version = coreVersion();
    const fingerprint = rendererFingerprint();
    if (stamp?.version === version && stamp.fingerprint === fingerprint && stamp.picture && (!picture || stamp.picture === version))
      return console.log(`core ${version}: the stamp is up to date (videos change at ${stamp.picture})`);
    if (stamp?.version === version && stamp.fingerprint !== fingerprint) fail(`the renderer changed since core ${version} was stamped: raise core/VERSION first, so frozen videos notice`);
    if (stamp?.version === version && picture && stamp.picture !== version) fail(`core ${version} is already stamped: raise core/VERSION first, then \`vedee stamp --picture\``);
    const next = nextStamp(stamp, version, fingerprint, picture);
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
${raster.map(([, f], i) => `import raster${i} from ${JSON.stringify(`../projects/${id}/art/${f}`)};`).join("\n")}

const rasterArt = { ${raster.map(([name], i) => `${JSON.stringify(name)}: raster${i}`).join(", ")} };
registerRoot(createRoot({ channel, channelExt, projectExt, script, storyboard, timeline, svgArt, rasterArt, kit, stage: stage ?? undefined }));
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
    // Check "layout" (law L-015): every scene measured at its checkpoints in a browser, before the long render.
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
    // before the video is recorded, so the approved file is the one with the safe sound (Q8: bánh mì peaked at −0.1).
    let levels = mixLevels(out);
    if (needsLimiter(levels.peak)) {
      const limited = `${out}.limited.mp4`;
      const result = limitToCeiling({
        input: out,
        output: limited,
        limit: (input, output, limitDb) => {
          const r = spawnSync("ffmpeg", limiterArgs(input, output, limitDb), { encoding: "utf8" });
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
      levels = mixLevels(out);
      console.log(`sound: peak ${before} dBFS was over ${PEAK_CEILING_DB} dBFS; limited to ${levels.peak} dBFS${result.tries > 1 ? ` (limiter at ${result.limitDb.toFixed(1)} dBFS, try ${result.tries})` : ""}`);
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
  sheet(id) {
    const { dir } = load(id);
    const out = path.join(dir, "out", "art-sheet.png");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ok = run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "ArtSheet", out, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag]);
    if (!ok) fail("could not render the illustration sheet");
    return out;
  },

  /** Draw the illustrations, then let the director look at them and return what is not right (at most twice). */
  async artReviewed(id, notes = {}) {
    if (!(await runPhase(id, "art", { notes }))) return false;
    for (let round = 1; round <= 2; round++) {
      const { dir, channel } = load(id);
      const review = await reviewArt({ workspace: WORKSPACE, dir, channel, sheet: commands.sheet(id) });
      const returned = review.items.filter((i) => !i.ok && i.note);
      console.log(`  director on the illustrations (round ${round}): ${review.summary}`);
      if (!returned.length) return true;
      for (const i of returned) console.log(`    ↩ ${i.name}: ${i.note}`);
      if (!(await runPhase(id, "art", { notes: Object.fromEntries(returned.map((i) => [i.name, i.note])) }))) return false;
    }
    // Two returns are the limit. What stands is accepted; the open notes stay in work/review-art.json.
    return true;
  },

  /**
   * One frame per scene, taken when everything in it has appeared, tiled into sheets with the scene id on each; the
   * transitions halfway; and a strip of the steps of each scene that changes as it plays (Q+2). `vedee frames
   * <project>` makes them from the rendered video and prints where they are.
   */
  frames(id) {
    if (!fs.existsSync(path.join(projectDir(id), "out", `${id}.mp4`))) fail(`${id} has no rendered video: vedee render ${id}`);
    const { dir, channel, project } = load(id);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const tl = read(path.join(dir, "timeline.json"));
    const { fps } = channel.format;
    const settled = settledFrames(channel, script, sb, tl);
    const text = new Map(script.chapters.flatMap((c) => c.beats.map((b) => [b.id, b.text])));
    const tmp = path.join(WORKSPACE, ".vedee", `${id}-frames`);
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const video = path.join(dir, "out", `${id}.mp4`);
    // drawtext is given a font file: without one it asks fontconfig, which has no config on Windows builds of
    // ffmpeg, and ffmpeg crashes. The file is named relative to the font's folder (ffmpeg runs there), because a
    // Windows path's drive colon would have to be escaped inside a filter.
    const fontDir = corePath("workspace", "template", "channels", "example", "fonts");
    // Q+2: frames large enough to read a label (720 wide, half the video's width), 2×2 to a sheet.
    const labelled = (at, label, out, width = 720) =>
      spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", at, "-i", video, "-frames:v", "1", "-vf", `scale=${width}:-1,drawtext=fontfile=Lexend.ttf:text='${label}':x=12:y=h-${Math.round(width / 12)}:fontsize=${Math.round(width / 19)}:fontcolor=white:box=1:boxcolor=black@0.75:boxborderw=6`, out], { cwd: fontDir });
    const scenes = sb.scenes.map((sc, i) => {
      const frame = settled[sc.id];
      const label = sc.id.replace(/[^a-z0-9-]/g, "");
      labelled((frame / fps).toFixed(3), label, path.join(tmp, `f_${String(i + 1).padStart(3, "0")}.png`));
      return { id: sc.id, type: sc.type, narration: sc.beats.map((b) => text.get(b)).join(" "), illustrations: [...new Set(JSON.stringify(sc.props).match(/"(?:art|emblem)":"[^"]+"/g)?.map((m) => m.split('"')[3]) ?? [])] };
    });
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(tmp, "f_%03d.png"), "-vf", "tile=2x2:padding=6", path.join(tmp, "sheet_%02d.png")]);
    // Q+2: a strip for each scene that changes as it plays, one frame per checkpoint of the layout check (ADR 0006),
    // so the director sees every step, not only the settled frame.
    const layoutFile = path.join(dir, "work", "layout.json");
    const strips = [];
    if (fs.existsSync(layoutFile)) {
      const from = new Map(sceneTimes(dir, channel, script, sb, tl).map((sc) => [sc.id, sc.from]));
      for (const m of read(layoutFile).scenes ?? []) {
        const steps = (m.checkpoints ?? []).map((c) => c.frame).slice(-STRIP_FRAMES);
        if (steps.length < 3 || !from.has(m.id)) continue;
        const base = path.join(tmp, `s_${m.id.replace(/[^a-z0-9-]/g, "")}`);
        steps.forEach((f, i) => labelled(((from.get(m.id) + f) / fps).toFixed(3), `${m.id.replace(/[^a-z0-9-]/g, "")} ${i + 1}`, `${base}_${i + 1}.png`, 360));
        spawnSync("ffmpeg", ["-v", "error", "-y", "-i", `${base}_%d.png`, "-vf", `tile=${steps.length}x1:padding=6`, path.join(tmp, `strip_${String(strips.length + 1).padStart(2, "0")}.png`)]);
        strips.push(m.id);
      }
    }
    // A still of a settled scene cannot show a broken transition, so every scene that arrives with a moving one
    // (anything but a cut or a fade) is also shown halfway through its arrival.
    const frames = loadCatalog(WORKSPACE, project.channel).transitionFrames;
    const transitions = sceneTimes(dir, channel, script, sb, tl).filter((sc) => sc.transition !== "cut" && sc.transition !== "fade");
    transitions.forEach((sc, i) => {
      const at = sc.from + Math.floor(frames[sc.transition] / 2);
      const label = `${sc.id.replace(/[^a-z0-9-]/g, "")} ~ ${sc.transition}`;
      labelled((at / fps).toFixed(3), label, path.join(tmp, `t_${String(i + 1).padStart(3, "0")}.png`));
    });
    if (transitions.length) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(tmp, "t_%03d.png"), "-vf", "tile=3x2:padding=6", path.join(tmp, "transit_%02d.png")]);
    const order = (f) => ["sheet_", "transit_", "strip_"].findIndex((p) => f.startsWith(p));
    const sheets = fs.readdirSync(tmp).filter((f) => order(f) >= 0).sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((f) => path.join(tmp, f));
    if (!sheets.length) fail("could not extract frames from the video");
    console.log(`  frames: ${sheets.length} sheet(s) in ${path.relative(WORKSPACE, tmp)}${strips.length ? `, with step strips for ${strips.join(", ")}` : ""}`);
    return { sheets, scenes, transitions: transitions.map((sc) => ({ id: sc.id, transition: sc.transition })), strips };
  },

  /**
   * The director watches the finished video, frame by scene. Blockers go back to whoever has to fix them, the
   * video is rendered again and watched once more. Nothing here waits for a person: the gate comes after.
   */
  async review(id) {
    const { dir, project, channel } = load(id);
    console.log(`\n▸ ${id}: review`);
    const rounds = [];
    const watch = async () => {
      const { sheets, scenes, transitions, strips } = commands.frames(id);
      const r = await reviewVideo({ workspace: WORKSPACE, dir, channel, sheets, scenes, transitions, strips });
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
        const names = read(path.join(dir, "6-art-brief.json")).art.map((a) => a.name);
        const stageNotes = blockers.filter((b) => b.fix === "storyboard").map((b) => `${b.id}: ${b.note}`);
        const artNotes = {};
        for (const b of blockers.filter((x) => x.fix === "art")) {
          const inScene = scenes.find((x) => x.id === b.id)?.illustrations ?? [];
          const named = names.filter((n) => b.note.includes(n));
          for (const n of named.length ? named : inScene) artNotes[n] = b.note;
        }
        console.log(`  returning ${stageNotes.length} scene(s) to the scene designer and ${Object.keys(artNotes).length} illustration(s) to the illustrators`);
        if (stageNotes.length && !(await runPhase(id, "storyboard", { notes: stageNotes }))) fail("the scene designer could not apply the director's notes");
        if (!(await commands.artReviewed(id, artNotes))) fail("the illustrators could not apply the director's notes");
        commands.render(id);
        ({ open: openBlockers } = await watch());
      }
      const last = rounds[rounds.length - 1];
      write(path.join(dir, "review.json"), { rounds, open: last.scenes.filter((x) => !x.ok && x.severity !== "none"), cover: last.cover });
      // Q4: what no maker can fix goes back to Vedee, with the frame it was seen in (vedee issues).
      writeCoreIssues(id);
      record(id, "review");
      commands.cover(id);
      const open = openBlockers.length;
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
      setPhase(dir, "review", "failed", e.message);
      fail(e instanceof LlmError ? e.message : `review failed: ${e.message}`);
    }
  },

  /**
   * The layout probe (ADR 0006, Q1): every scene of the project, alone, measured at each of its checkpoints. Writes
   * work/layout.json: per scene its spans, checkpoints, the spans that do not settle before the cut, and at each
   * checkpoint the box of every text, illustration and decoration. Needs the voice (the timeline gives the frames).
   */
  async layout(id) {
    const { dir } = load(id);
    if (!fs.existsSync(path.join(dir, "timeline.json"))) fail(`${id} has no voice yet, so its scenes have no frames: vedee voice ${id}`);
    const sb = read(path.join(dir, "6-storyboard.json"));
    const { bundle } = coreRequire("@remotion/bundler");
    const { openBrowser, renderStill, selectComposition } = coreRequire("@remotion/renderer");
    console.log(`\n▸ ${id}: layout (${sb.scenes.length} scenes)`);
    // As remotion.config.ts sets up the CLI's bundler (the Node APIs do not read it): rspack, and "@vedee/core".
    const serveUrl = await bundle({
      entryPoint: commands.entry(id),
      publicDir: path.join(dir, "media"),
      rspack: true,
      webpackOverride: (config) => ({ ...config, resolve: { ...config.resolve, alias: { ...config.resolve?.alias, "@vedee/core": corePath("renderer", "kit.ts") } } }),
    });
    const browser = await openBrowser("chrome");
    const report = async (composition, frame) => {
      let found = null;
      await renderStill({
        serveUrl,
        composition,
        frame,
        output: null,
        imageFormat: "jpeg",
        scale: 0.25,
        puppeteerInstance: browser,
        inputProps: composition.props,
        onBrowserLog: (log) => {
          if (log.text.startsWith(LAYOUT_REPORT)) found = JSON.parse(log.text.slice(LAYOUT_REPORT.length));
        },
      });
      if (!found) throw new Error(`the layout probe sent no report for frame ${frame}`);
      return found;
    };
    const scenes = [];
    try {
      for (const sc of sb.scenes) {
        const composition = await selectComposition({ serveUrl, id: "Layout", inputProps: { scene: sc.id }, puppeteerInstance: browser });
        // Spans come from every element that renders; some render only once their cue has come, so ask at both ends.
        const atEnd = await report(composition, composition.durationInFrames - 1);
        const atStart = await report(composition, 0);
        const spans = [...new Map([...atStart.spans, ...atEnd.spans].map((s) => [`${s.start}:${s.end}:${s.motion}`, s])).values()].sort((a, b) => a.start - b.start || a.end - b.end);
        const { frames, settled, late } = checkpoints({ spans, duration: atEnd.duration, arrive: atEnd.arrive });
        const measured = [];
        for (const f of frames) measured.push(f === atEnd.frame ? atEnd : await report(composition, f));
        scenes.push({ id: sc.id, type: sc.type, duration: atEnd.duration, arrive: atEnd.arrive, spans, settled, late, checkpoints: measured.map((m) => ({ frame: m.frame, boxes: m.boxes })) });
        console.log(`  ${sc.id} (${sc.type}): ${frames.length} checkpoint(s) ${frames.join(", ")}${late.length ? `; ${late.length} span(s) end after the cut` : ""}`);
      }
    } finally {
      await browser.close({ silent: true });
    }
    const out = path.join(dir, "work", "layout.json");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    write(out, { core: CORE_VERSION, scenes });
    console.log(`layout: ${path.relative(WORKSPACE, out)}`);
    // Check "layout" (law L-015). A project made before the check came in is only warned (CHECK_SINCE).
    const { problems, warnings } = splitBySince(checkLayout(scenes), load(id).project.created);
    for (const w of warnings) console.log(`${id}: warning (made before check layout, does not block): ${w}`);
    if (problems.length) fail(`${id}: the layout has ${problems.length} problem(s); fix the storyboard (vedee redo ${id} storyboard) or the art:\n  - ${problems.join("\n  - ")}`);
    console.log(`${id}: layout passed`);
    return scenes;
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
  storyboard: (id) => runPhase(id, "storyboard"),
  art: (id) => runPhase(id, "art"),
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

  /** Mark a phase and everything after it as not done, so `run` redoes them. Files stay until overwritten. */
  redo(id, phase) {
    if (!PHASES.includes(phase)) fail(`usage: vedee redo <project> <${PHASES.join("|")}>`);
    resetFrom(id, phase);
    console.log(`${id}: ${phase} and later phases reset`);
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
    for (const e of cal.entries) if (e.project) await each(e.project, () => commands.run(e.project));
  },
};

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
  vedee redo <project> <phase>              reset a phase and everything after it
  vedee check <project>                     run the pre-render machine checks
  vedee migrate <project>                   move a project made for an older core release to this one, once it passes every check
  vedee voice <project> [--force]           synthesise voice + word timings
  vedee render <project>                    check, then render the video and write the post text and .srt captions
  vedee paper <project>                     draw the paper sheet once (render does it when needed)
  vedee cover <project> [scene]             render the cover picture (default: the director's pick)
  vedee studio <project>                    preview in Remotion Studio
  vedee lock <project>                      record the current files as the baseline
  vedee layout <project>                    measure every scene at its checkpoints and check the layout (law L-015)
  vedee metrics <project>                   how much the picture changes: quiet stretches, events, scene types (reports only)
  vedee frames <project>                    the frames the director reviews: one per scene, transitions, step strips
  vedee issues [--write]                    open faults in Vedee's own code, per video, and those that repeat (Q4)
  vedee lint                                ESLint and TypeScript over the workspace's channels and projects
  vedee stamp [--picture]                   record that core/VERSION names the current renderer (after raising it);
                                            --picture: this version changes videos without a renderer change
  vedee tools [test]                        which Claude backend and image tool this machine has; test makes one picture
  vedee doctor [--json]                     what this machine has, what each missing thing stops, and the way around it
  vedee next <project> [--json]             the work the project waits for now, as work orders any agent can follow
  vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]
                                            hand in a raster illustration painted by a satellite
  vedee law list | add "<rule>" --why "…"   the channel's laws: rules that must never be broken again
  vedee channel show|trim [channel]         the channel's settings over Vedee's base; trim keeps only what differs
  vedee plan tick                           create due projects from plan/calendar.json and advance all`);
  process.exit(cmd ? 1 : 0);
}
try {
  await commands[cmd](...args);
} catch (e) {
  if (!(e instanceof VedeeError)) throw e;
  console.error(`vedee: ${e.message}`);
  process.exitCode = 1;
}
