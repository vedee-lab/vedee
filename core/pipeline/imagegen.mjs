/* global process, setTimeout, clearTimeout */
// Raster images for illustrations that need more detail than a vector drawing carries.
//
// Vedee does not generate images itself. It uses whichever image-capable command line tool is installed,
// tried in the order listed in vedee.tools.json:
//
//   { "image": [
//       { "name": "my-tool",
//         "detect": ["my-tool", "--version"],                      // exits 0 when the tool is usable
//         "run": ["my-tool", "generate", "--prompt", "{prompt}", "--output", "{out}"],   // must write an image to {out}
//         "timeoutMinutes": 10,                                    // optional
//         "hint": "what to check when no image appears" }          // optional, shown on failure
//   ] }
//
// "{prompt}", "{out}" (absolute path) and "{outDir}" (its folder) are replaced per image. When no tool is detected, the illustration is drawn as
// a vector instead, so a project never fails for lack of an image tool.
//
// An entry can instead name a satellite: a platform with no command line (an assistant in a chat) that reads the
// requests from `vedee next` and hands pictures in with `vedee submit` (docs/satellites.md):
//
//       { "name": "muse", "satellite": true, "waitMinutes": 30 }
//
// It needs no detection: declaring it is the promise that someone will paint. The art phase waits for it at most
// waitMinutes (default 30) from the first request, then draws what is missing as vector.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { commandLine } from "./command.mjs";

export const loadImageTools = (workspace) => {
  const file = path.join(workspace, "vedee.tools.json");
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")).image ?? []) : [];
};

/** The first configured tool that is actually installed, or null. */
export const detectImageTool = (workspace) =>
  loadImageTools(workspace).find((t) => {
    if (t.satellite) return true;
    try {
      return spawnSync(...commandLine(t.detect[0], t.detect.slice(1)), { stdio: "ignore", timeout: 15000 }).status === 0;
    } catch {
      return false;
    }
  }) ?? null;

const EXT = { png: ".png", jpg: ".jpg", webp: ".webp" };
const formatOf = (file) => {
  if (!fs.existsSync(file) || fs.statSync(file).size < 4000) return null;
  const head = fs.readFileSync(file).subarray(0, 12);
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return "png";
  if (head[0] === 0xff && head[1] === 0xd8) return "jpg";
  if (head.subarray(0, 4).toString() === "RIFF" && head.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
};

/**
 * Runs the tool for one image. `base` is the output path without an extension.
 * Resolves to { file } on success or { error } saying what went wrong.
 *
 * The tool is told to write `<base>.png`, but some tools write another format whatever the name says
 * (Antigravity always writes JPEG), so the file is renamed to the extension its content really has.
 * Placeholders in the tool's `run`: {prompt}, {out} (absolute file path), {outDir} (its folder).
 */
export const generateImage = (tool, prompt, base) =>
  new Promise((resolve) => {
    const out = `${base}.png`;
    for (const e of Object.values(EXT)) fs.rmSync(`${base}${e}`, { force: true });
    const fill = (a) => a.replaceAll("{prompt}", prompt).replaceAll("{outDir}", path.dirname(out)).replaceAll("{out}", out);
    const args = tool.run.map(fill);
    // stdin is closed on purpose: some agent CLIs wait on an open stdin and hang.
    const child = spawn(...commandLine(args[0], args.slice(1)), { cwd: path.dirname(out), stdio: ["ignore", "ignore", "pipe"], env: process.env });
    let stderr = "";
    child.stderr.on("data", (c) => (stderr += c));
    const timer = setTimeout(() => child.kill(), (tool.timeoutMinutes ?? 10) * 60 * 1000);
    child.on("error", (e) => resolve({ error: `${tool.name} could not start: ${e.message}` }));
    child.on("close", (code) => {
      clearTimeout(timer);
      const last = stderr.trim().split("\n").filter(Boolean).pop() ?? "";
      if (code !== 0) return resolve({ error: `${tool.name} exited with ${code}${last ? `: ${last}` : ""}` });
      const format = formatOf(out);
      // An agent CLI can exit 0 after being refused permission to act, so the file is the only proof.
      if (!format) return resolve({ error: `${tool.name} finished but wrote no image to ${path.basename(out)}${last ? ` (${last})` : ""}${tool.hint ? `. ${tool.hint}` : ""}` });
      const file = `${base}${EXT[format]}`;
      if (file !== out) fs.renameSync(out, file);
      resolve({ file });
    });
  });
