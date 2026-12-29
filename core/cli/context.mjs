/* global process */
// What every command shares: the phases and gates, reading and writing a project's files, failing with a message the
// person running Vedee can act on, validating against the schemas, and running the tools Vedee is installed with.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import Ajv from "ajv";
import { readChannel } from "../pipeline/channel.mjs";
import { CORE_ROOT, NAME, WORKSPACE, channelPath, corePath, projectsPath } from "../pipeline/paths.mjs";
import { fingerprintBytes } from "../pipeline/bytes.mjs";
import { pythonCandidates } from "../pipeline/satellites.mjs";

const CORE_VERSION = fs.readFileSync(corePath("VERSION"), "utf8").trim();
const PHASES = ["brief", "angle", "research", "verify", "script", "direction", "voice", "storyboard", "art", "sound", "render", "review"];
// The voice is recorded as soon as the direction has chosen the narrator, and the owner hears it before anything is
// drawn (ADR 0037). Then two lines of work need nothing from each other and run at once: staging then drawing, and
// composing the sound.
const PARALLEL = [["storyboard", "art"], ["sound"]];
// The phase tables: PHASES, PARALLEL, GATE_AFTER, PHASE_OF_GATE, RUNS_PHASES and SCHEMA_OF live here and nowhere else;
// who makes and accepts each phase is in core/pipeline/satellites.mjs (PHASE_INFO), built on core/roles.json.
// A gate is a human approval that follows a phase. channel.json sets each to "manual" or "auto". The angle and the finished video
// (ADR 0019; the script has none: the editor and the machine checks answer for it), and the voice between them (ADR 0037).
// The video gate comes after the director's own review: you see the video once it has passed, or with its open notes.
const GATE_AFTER = { angle: "angle", voice: "voice", review: "video" };
const PHASE_OF_GATE = { angle: "angle", voice: "voice", video: "review" };
// Commands that run phases, and so may ask the host.
const RUNS_PHASES = new Set(["run", "step", "review", "editor", "verifyChecked", "scriptReviewed", "artReviewed", ...PHASES]);
// The schema each phase's file is validated against after the phase runs, from core/roles.json (`validateOnRun: false`
// leaves a phase out: music.json is checked by `vedee check`, not after the sound phase).
const SCHEMA_OF = Object.fromEntries(
  Object.entries(JSON.parse(fs.readFileSync(corePath("roles.json"), "utf8")).phases)
    .filter(([, p]) => p.fileSchema && p.validateOnRun !== false)
    .map(([phase, p]) => [phase, p.fileSchema]),
);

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
  // A project may set its own profile (project.json "profile", ADR 0020) to try another on one video; the channel is unchanged.
  const channel = { ...readChannel(WORKSPACE, project.channel), ...(project.profile ? { profile: project.profile } : {}) };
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
// Read at each start, not once: the project's lock sets VEDEE_LOCK_TOKEN while a command holds it, so the vedee it
// starts (render runs `vedee layout`) works under that lock instead of being refused by it.
const toolEnv = () => ({ ...process.env, VEDEE_WORKSPACE: WORKSPACE });
// remotion.config.ts renders 4 frames at once on every machine, so a project gives the same video file everywhere,
// and Remotion refuses that on a machine with fewer CPU threads. VEDEE_CONCURRENCY overrides it there, for tests
// and CI (a 2-core runner): the video then comes out right, but its file may differ from a 4-thread render.
const concurrencyFlag = process.env.VEDEE_CONCURRENCY ? [`--concurrency=${process.env.VEDEE_CONCURRENCY}`] : [];
const run = (cmd, args) => spawnSync(cmd, args, { cwd: CORE_ROOT, env: toolEnv(), stdio: "inherit" }).status === 0;
const runAsync = (cmd, args) => new Promise((resolve) => spawn(cmd, args, { cwd: CORE_ROOT, env: toolEnv(), stdio: "inherit" }).on("close", (code) => resolve(code === 0)));

const python = () => {
  const found = pythonCandidates(WORKSPACE, CORE_ROOT).find((c) => fs.existsSync(c));
  if (!found) fail("no Python with VieNeu found. Create .venv from core/pipeline/requirements.txt or set VEDEE_PYTHON.");
  return found;
};

const coreRequire = createRequire(corePath("cli", "vedee.mjs"));
/**
 * Makes "@vedee/core" (the renderer's public API, core/renderer/kit.ts) resolvable in a bundle Vedee makes through
 * Remotion's Node API, which does not read remotion.config.ts. Pass it as `bundlerOverride`: with rspack, Remotion
 * 4.0.547 never calls `webpackOverride`, while `bundlerOverride` runs for both bundlers. The CLI's own render path
 * does the same in remotion.config.ts (Config.overrideBundlerConfig).
 */
const coreAliasOverride = (config) => ({ ...config, resolve: { ...config.resolve, alias: { ...config.resolve?.alias, "@vedee/core": corePath("renderer", "kit.ts") } } });

const binOf = (pkg, bin) => path.join(path.dirname(coreRequire.resolve(`${pkg}/package.json`)), bin);

export {
  coreAliasOverride,
  CORE_VERSION,
  PHASES,
  PARALLEL,
  GATE_AFTER,
  PHASE_OF_GATE,
  RUNS_PHASES,
  SCHEMA_OF,
  read,
  write,
  VedeeError,
  fail,
  attempted,
  today,
  sha,
  shaOf,
  shaFile,
  slugify,
  projectDir,
  load,
  setPhase,
  setDecision,
  validateFile,
  validateProps,
  toolEnv,
  concurrencyFlag,
  run,
  runAsync,
  python,
  coreRequire,
  binOf,
};
