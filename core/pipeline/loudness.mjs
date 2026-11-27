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
