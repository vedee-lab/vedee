// What work/metrics.json was measured from, so the director is never given the numbers of an earlier cut.
import fs from "node:fs";
import path from "node:path";
import { read, shaFile } from "./context.mjs";

/** Fingerprints of what `vedee metrics` reads: the rendered video (the same one review.inputs.video holds) and the files its numbers come from. */
export const metricsInputs = (dir) =>
  Object.fromEntries(
    [
      ["video", path.join("out", `${path.basename(dir)}.mp4`)],
      ["timeline.json", "timeline.json"],
      ["6-storyboard.json", "6-storyboard.json"],
      ["work/layout.json", path.join("work", "layout.json")],
    ].map(([key, f]) => [key, shaFile(path.join(dir, f))]),
  );

/**
 * Remove work/metrics.json unless it was measured from this very render: a file from an earlier cut (or from before
 * metrics recorded what they were measured from) must not reach the director.
 * @returns {boolean} whether a file was removed
 */
export function dropStaleMetrics(dir) {
  const file = path.join(dir, "work", "metrics.json");
  if (!fs.existsSync(file)) return false;
  let measured;
  try {
    measured = read(file).inputs?.video;
  } catch {
    measured = undefined;
  }
  if (measured && measured === metricsInputs(dir).video) return false;
  fs.rmSync(file, { force: true });
  return true;
}
