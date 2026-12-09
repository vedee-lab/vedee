import { spawnSync } from "node:child_process";
import { tolerance } from "./tolerance.mjs";

/**
 * Integrated loudness (LUFS, EBU R128) of the given audio files played one after another, measured with ffmpeg.
 * Returns null when ffmpeg is missing or reads no loudness (silence).
 */
export const integratedLoudness = (files) => {
  if (!files.length) return null;
  const inputs = files.flatMap((f) => ["-i", f]);
  const filter = `${files.map((_, i) => `[${i}:a]`).join("")}concat=n=${files.length}:v=0:a=1,ebur128`;
  const r = spawnSync("ffmpeg", ["-nostats", "-hide_banner", ...inputs, "-filter_complex", filter, "-f", "null", "-"], { encoding: "utf8" });
  if (r.error || r.status !== 0) return null;
  const value = Number(r.stderr.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:)/)?.[1]);
  return Number.isFinite(value) && value > -70 ? value : null;
};

/** The loudness every video is brought to (LUFS, integrated): law L-007's `targetLufs` (-14, what short-video platforms play at). */
export const TARGET_LUFS = tolerance("sound").targetLufs;
/** A video within this many dB of the target is left as it is: L-007's `loudnessWithinDb`. */
export const LOUDNESS_WITHIN_DB = tolerance("sound").loudnessWithinDb;
/** The most the whole mix is raised or lowered to reach the target (dB): a mix further off than this has a fault no gain mends. */
export const MAX_GAIN_DB = 12;

/**
 * The gain (dB) that brings a mix of `loudness` LUFS to the target: 0 when it is within LOUDNESS_WITHIN_DB of it or
 * when none was measured, never more than MAX_GAIN_DB either way. The same loudness always gives the same gain.
 */
export const gainToTarget = (loudness, target = TARGET_LUFS, within = LOUDNESS_WITHIN_DB) => {
  if (loudness === null || loudness === undefined || Math.abs(target - loudness) <= within) return 0;
  return Math.round(Math.max(-MAX_GAIN_DB, Math.min(MAX_GAIN_DB, target - loudness)) * 10) / 10;
};

/** The highest the final mix may peak (true peak, dBFS). A channel video peaked at −0.1 dBFS, a breath from clipping (Q8). */
export const PEAK_CEILING_DB = -1;

/** Integrated loudness (LUFS) and true peak (dBFS) of a file's audio; nulls when ffmpeg reads none. */
export const mixLevels = (file) => {
  const r = spawnSync("ffmpeg", ["-nostats", "-hide_banner", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const err = r.stderr ?? "";
  const num = (re) => {
    const v = Number(err.match(re)?.[1]);
    return Number.isFinite(v) ? v : null;
  };
  return { loudness: num(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:)/), peak: num(/Peak:\s+(-?[\d.]+) dBFS(?![\s\S]*Peak:)/) };
};

/** How far under the ceiling the limiter aims at first (dB): a limiter works on samples, the true peak lies between. */
export const LIMITER_MARGIN_DB = 0.5;
/** How many times the limiter may run, each aiming lower, before the render fails. */
export const LIMITER_TRIES = 4;

/**
 * The ffmpeg arguments that copy a video's picture as it is and pass its sound through a limiter set to `limitDb`
 * (sample peak, dBFS), after raising or lowering the whole mix by `gainDb` (loudness to the target, `gainToTarget`).
 * Only the moments that would clip are turned down; the rest is untouched.
 */
export const limiterArgs = (input, output, limitDb = PEAK_CEILING_DB - LIMITER_MARGIN_DB, gainDb = 0) => [
  "-v", "error", "-y", "-i", input,
  "-c:v", "copy",
  "-af", `${gainDb ? `volume=${gainDb}dB,` : ""}alimiter=limit=${(10 ** (limitDb / 20)).toFixed(4)}:attack=5:release=50:level=disabled`,
  "-c:a", "aac", "-b:a", "192k",
  "-movflags", "+faststart",
  output,
];

/**
 * Limits a video's sound until its true peak, measured on the encoded file, is at or under the ceiling. The limiter
 * alone is not enough: the sound is encoded to AAC after it, and the encoder can raise the peak again (by 0.6 dB on
 * a test video, 28/11/2026, so −1.5 came out −0.9; by 2 dB on a dense synthetic signal). So the encoded result is
 * measured, and while it is over, the limiter runs again from the original sound, aiming lower by the amount it went
 * over (and a little more). The same input gives the same result: ffmpeg's limiter and encoder are deterministic.
 * `limit(input, output, limitDb)` runs the limiter and returns null or an error message; `measure(file)` returns the
 * true peak. Returns the true peak and the limit used, or a problem when no try got under the ceiling.
 * @returns {{ peak: number, limitDb: number, tries: number } | { problem: string }}
 */
export const limitToCeiling = ({ input, output, limit, measure, ceilingDb = PEAK_CEILING_DB }) => {
  let limitDb = ceilingDb - LIMITER_MARGIN_DB;
  let peak = null;
  for (let tries = 1; tries <= LIMITER_TRIES; tries++) {
    const error = limit(input, output, limitDb);
    if (error) return { problem: `the limiter failed: ${error}` };
    peak = measure(output);
    if (peak === null) return { problem: "no sound could be measured after the limiter" };
    if (peak <= ceilingDb) return { peak, limitDb, tries };
    limitDb -= peak - ceilingDb + 0.2;
  }
  return { problem: `after ${LIMITER_TRIES} tries the sound still peaks at ${peak} dBFS, over ${ceilingDb} dBFS` };
};

/** True when a mix's true peak is above the ceiling and the limiter must run (a mix that is gained always runs it, to hold the ceiling). */
export const needsLimiter = (peak, ceilingDb = PEAK_CEILING_DB) => peak !== null && peak > ceilingDb;
