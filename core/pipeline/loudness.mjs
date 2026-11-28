import { spawnSync } from "node:child_process";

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

/** The highest the final mix may peak (true peak, dBFS). Bánh mì peaked at −0.1 dBFS, a breath from clipping (Q8). */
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

/**
 * The ffmpeg arguments that copy a video's picture as it is and pass its sound through a limiter, so the true peak
 * stays under PEAK_CEILING_DB. Only the moments that would clip are turned down; the rest is untouched.
 */
export const limiterArgs = (input, output, ceilingDb = PEAK_CEILING_DB) => [
  "-v", "error", "-y", "-i", input,
  "-c:v", "copy",
  // A little under the ceiling, since a limiter works on samples and the true peak between them can be higher.
  "-af", `alimiter=limit=${(10 ** ((ceilingDb - 0.5) / 20)).toFixed(4)}:attack=5:release=50:level=disabled`,
  "-c:a", "aac", "-b:a", "192k",
  "-movflags", "+faststart",
  output,
];

/** True when a mix's true peak is above the ceiling and the limiter must run. */
export const needsLimiter = (peak, ceilingDb = PEAK_CEILING_DB) => peak !== null && peak > ceilingDb;
