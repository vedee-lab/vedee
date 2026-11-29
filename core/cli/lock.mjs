import fs from "node:fs";
import path from "node:path";
import { channelCodeFingerprint, stringsIn } from "./channel-code.mjs";
import { WORKSPACE, channelPath } from "../pipeline/paths.mjs";
import { loadCatalog, loadLaws, projectVoice } from "../pipeline/phases.mjs";
import { readStamp, renderStillCurrent } from "../pipeline/stamp.mjs";
import {
  CORE_VERSION,
  GATE_AFTER,
  PARALLEL,
  PHASES,
  PHASE_OF_GATE,
  load,
  projectDir,
  read,
  setPhase,
  sha,
  shaFile,
  shaOf,
  write,
} from "./context.mjs";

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

// Git keeps no empty folder, so a folder with nothing of the kind in it fingerprints like one that is not there
// ("missing"). Locks written before that hashed an existing empty folder as the empty list and a missing one as
// "missing", per folder: such a lock still holds. staleInputs tries every way of reading each folder that has nothing
// in it (`mask`: bit i set reads the i-th such folder as the empty list), `ambiguous` counts them.
const reading = { mask: 0, ambiguous: 0, legacy: false };
const dirHash = (dir, exts) => {
  const files = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => exts.some((e) => f.endsWith(e)))
        .sort()
        .map((f) => [f, shaFile(path.join(dir, f))])
    : [];
  if (files.length) return shaOf(files);
  const i = reading.ambiguous++;
  return (reading.mask >> i) & 1 ? shaOf([]) : "missing";
};

/** Fingerprints of everything a phase reads, as of now. */
const inputsOf = (id, phase, mask = 0, legacy = false) => {
  reading.mask = mask;
  reading.ambiguous = 0;
  reading.legacy = legacy;
  try {
    return inputsNow(id, phase);
  } finally {
    reading.mask = 0;
    reading.legacy = false;
  }
};

const inputsNow = (id, phase) => {
  const { dir, project, channel } = load(id);
  const f = (name) => ({ [name]: shaFile(path.join(dir, name)) });
  const angle = { "decision.angle": project.decisions?.angle ?? "none" };
  switch (phase) {
    case "brief":
      return {
        keyword: sha(project.keyword),
        "channel.editorial": shaOf(channel.editorial),
        "channel.duration": shaOf(channel.format.durationSec),
      };
    case "angle":
      return { ...f("1-brief.json") };
    case "research":
      return {
        ...f("1-brief.json"),
        ...f("2-angles.json"),
        ...f("owner-notes.json"),
        ...angle,
      };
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
        "channel.speech": shaOf([
          channel.speech,
          channel.pacing,
          channel.format.durationSec,
        ]),
      };
    case "direction":
      return {
        ...f("4-script.json"),
        "channel.laws": shaOf([
          loadLaws(WORKSPACE, project.channel),
          channel.editorial,
        ]),
      };
    case "storyboard":
      return {
        ...f("4-script.json"),
        ...f("5-direction.json"),
        "scene catalog": shaOf(loadCatalog(WORKSPACE, project.channel, id)),
      };
    case "art":
      return { ...f("6-art-brief.json"), ...f("5-direction.json") };
    case "sound":
      return { ...f("5-direction.json") };
    case "voice":
      // The narrator, not the whole direction: a new palette must not cost a new reading.
      return {
        ...f("4-script.json"),
        "channel.voice": shaOf([
          projectVoice(dir, channel),
          channel.speech.pauses,
          channel.pronunciations,
        ]),
      };
    case "render":
      return {
        ...f("4-script.json"),
        ...f("6-storyboard.json"),
        ...f("timeline.json"),
        ...f("5-direction.json"),
        "media/kit": shaOf(
          ["music", "sfx"].map((d) =>
            dirHash(path.join(dir, "media/kit", d), [".wav"]),
          ),
        ),
        "media/audio": dirHash(path.join(dir, "media/audio"), [".wav"]),
        "media/paper": dirHash(path.join(dir, "media"), [".png"]),
        art: dirHash(path.join(dir, "art"), [
          ".svg",
          ".png",
          ".jpg",
          ".jpeg",
          ".webp",
        ]),
        "project code": shaOf([
          shaFile(path.join(dir, "index.tsx")),
          dirHash(path.join(dir, "art"), [".tsx", ".ts"]),
          dirHash(path.join(dir, "scenes"), [".tsx", ".ts"]),
        ]),
        // The list of narrators to choose from does not touch the picture or the mix; the chosen voice reaches the
        // render through timeline.json and media/audio.
        "channel.json": shaOf({ ...channel, voices: undefined }),
        "channel audio": shaOf(
          ["music", "sfx"].map((d) =>
            dirHash(channelPath(WORKSPACE, project.channel, "audio", d), [
              ".wav",
              ".mp3",
            ]),
          ),
        ),
        // The channel's own scenes and shared art draw into the videos that use them (the map of Vietnam is core's,
        // covered by the core version). Only the part of the channel this project uses counts, so a scene added to
        // the channel does not make the other videos out of date (core/cli/channel-code.mjs). Locks written before
        // recorded "channel code": the whole of the channel's code; staleInputs still reads those that way.
        ...(reading.legacy
          ? {
              "channel code": shaOf(
                ["", "art", "scenes"].map((d) =>
                  dirHash(channelPath(WORKSPACE, project.channel, d), [
                    ".tsx",
                    ".ts",
                  ]),
                ),
              ),
            }
          : {
              "channel code (used)": channelCodeFingerprint(
                channelPath(WORKSPACE, project.channel),
                stringsIn(
                  path.join(dir, "6-storyboard.json"),
                  path.join(dir, "5-direction.json"),
                ),
              ),
            }),
        core: CORE_VERSION,
      };
    case "review":
      return { video: shaFile(path.join(dir, "out", `${id}.mp4`)) };
    default:
      return {};
  }
};

const lockPath = (dir) => path.join(dir, "project.lock.json");
const readLock = (dir) =>
  fs.existsSync(lockPath(dir))
    ? read(lockPath(dir))
    : { phases: {}, approvals: {}, art: {} };
const saveLock = (dir, lock) =>
  write(lockPath(dir), { ...lock, core: CORE_VERSION });

const record = (id, phase) => {
  const dir = projectDir(id);
  const lock = readLock(dir);
  lock.phases[phase] = {
    inputs: inputsOf(id, phase),
    output: shaFile(path.join(dir, outputOf(dir, id, phase))),
    at: new Date().toISOString(),
  };
  saveLock(dir, lock);
};

/**
 * Whether one recorded input still holds. The core version is the exception to "equal or changed": a render
 * recorded under an older core is still current when no version since then changed the picture (the stamp's
 * `picture`, core/pipeline/stamp.mjs).
 */
const inputHolds = (key, recorded, now) =>
  recorded === now ||
  (key === "core" && renderStillCurrent(recorded, readStamp()));

/** Names of the inputs that changed since the phase last ran. Empty when up to date or never recorded. */
const staleInputs = (id, phase) => {
  const rec = readLock(projectDir(id)).phases[phase];
  if (!rec) return [];
  // A lock from before "channel code (used)" holds the channel code as a whole: read it that way.
  const legacy =
    phase === "render" &&
    rec.inputs["channel code"] !== undefined &&
    rec.inputs["channel code (used)"] === undefined;
  const now = inputsOf(id, phase, 0, legacy);
  const changed = Object.keys({ ...rec.inputs, ...now }).filter(
    (k) => !inputHolds(k, rec.inputs[k], now[k]),
  );
  if (!changed.length) return changed;
  // A lock written before an empty folder read as a missing one still holds, however each folder was read then.
  const folders = Math.min(reading.ambiguous, 12);
  let left = changed;
  for (let mask = 1; left.length && mask < 2 ** folders; mask++) {
    const old = inputsOf(id, phase, mask, legacy);
    left = left.filter((k) => !inputHolds(k, rec.inputs[k], old[k]));
  }
  return left;
};

const approvalOf = (id, gate) => readLock(projectDir(id)).approvals[gate];

/**
 * Why the video gate must not open yet (D6, D14): the owner approves what the director accepted, never a video the
 * director did not watch or still has blockers on. Empty when the director accepted this very render.
 */
const videoGateProblems = (id) => {
  const dir = projectDir(id);
  if (!readLock(dir).phases.review)
    return [
      `Đạo diễn chưa xem video này (chưa có lần nghiệm thu): vedee run ${id}`,
    ];
  if (staleInputs(id, "review").includes("video"))
    return [
      `Lần đạo diễn xem gần nhất là của một bản render cũ hơn: vedee redo ${id} review && vedee run ${id}`,
    ];
  const file = path.join(dir, "review.json");
  if (!fs.existsSync(file))
    return [`Không có review.json: vedee redo ${id} review && vedee run ${id}`];
  const blockers = (read(file).open ?? []).filter(
    (x) => x.severity === "blocker",
  );
  return blockers.length
    ? [
        `Đạo diễn còn ${blockers.length} lỗi chặn: ${blockers.map((b) => b.id).join(", ")} (vedee show ${id} review)`,
      ]
    : [];
};
const outputHash = (id, phase) =>
  shaFile(path.join(projectDir(id), outputOf(projectDir(id), id, phase)));

const recordApproval = (id, gate, extra = {}) => {
  const dir = projectDir(id);
  const phase = PHASE_OF_GATE[gate];
  // Approving also accepts the current inputs: "I have seen this, built from that".
  record(id, phase);
  const lock = readLock(dir);
  lock.approvals[gate] = {
    output: outputHash(id, phase),
    at: new Date().toISOString(),
    ...extra,
  };
  saveLock(dir, lock);
};

/**
 * The phases a redo of `phase` resets: the phase, those after it, except a parallel line it is not part of (storyboard
 * and art, sound, voice do not read each other, so redoing one never touches another), and everything after the
 * parallel lines, which reads them all (render, review). A phase outside the lines resets everything after it.
 */
const phasesToReset = (phase) => {
  const from = PHASES.indexOf(phase);
  const inLine = PARALLEL.find((line) => line.includes(phase));
  if (!inLine) return PHASES.slice(from);
  const lastParallel = Math.max(
    ...PARALLEL.flat().map((p) => PHASES.indexOf(p)),
  );
  return PHASES.filter(
    (p, i) => i >= from && (inLine.includes(p) || i > lastParallel),
  );
};

const resetFrom = (id, phase) => {
  const dir = projectDir(id);
  const lock = readLock(dir);
  for (const p of phasesToReset(phase)) {
    if (read(path.join(dir, "project.json")).phases[p].status !== "skipped")
      setPhase(dir, p, "pending");
    delete lock.phases[p];
    // Q7: a redrawn art phase starts the count of returns again; so does the count of unusable painted edits and the director's note kept with them (P10), or a redo would hold the item for a person at once.
    if (p === "art")
      for (const f of [
        "art-returns.json",
        "art-open.json",
        "art-accepted.json",
        "image-requests.json",
      ])
        fs.rmSync(path.join(dir, "work", f), { force: true });
    // An explicit redo of the storyboard starts it again: the director's saved notes (work/storyboard-notes.json) are dropped.
    if (p === "storyboard")
      for (const f of ["storyboard-notes.json", "storyboard-rejected.json"])
        fs.rmSync(path.join(dir, "work", f), { force: true });
    if (GATE_AFTER[p]) delete lock.approvals[GATE_AFTER[p]];
  }
  saveLock(dir, lock);
};

export {
  outputOf,
  dirHash,
  inputsOf,
  lockPath,
  readLock,
  saveLock,
  record,
  inputHolds,
  staleInputs,
  approvalOf,
  videoGateProblems,
  outputHash,
  recordApproval,
  resetFrom,
  phasesToReset,
};
