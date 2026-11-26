/* global process, setTimeout, clearTimeout */
// Raster images for illustrations that need more detail than a vector drawing carries.
//
// Vedee does not generate images itself. It uses whichever image-capable command line tool is installed,
// tried in the order listed in vedee.tools.json:
//
//   { "image": [
//       { "name": "my-tool",
//         "detect": ["my-tool", "--version"],                      // exits 0 when the tool is usable
//         "run": ["my-tool", "generate", "--prompt", "{prompt}", "--output", "{out}"] }   // must write an image to {out}
//   ] }
//
// "{prompt}" and "{out}" are replaced per image. When no tool is detected, the illustration is drawn as
// a vector instead, so a project never fails for lack of an image tool.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const loadImageTools = (root) => {
  const file = path.join(root, "vedee.tools.json");
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")).image ?? []) : [];
};

/** The first configured tool that is actually installed, or null. */
export const detectImageTool = (root) =>
  loadImageTools(root).find((t) => {
    try {
      return spawnSync(t.detect[0], t.detect.slice(1), { stdio: "ignore", timeout: 15000 }).status === 0;
    } catch {
      return false;
    }
  }) ?? null;

const isImage = (file) => {
  if (!fs.existsSync(file) || fs.statSync(file).size < 4000) return false;
  const head = fs.readFileSync(file).subarray(0, 12);
  const png = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const jpg = head[0] === 0xff && head[1] === 0xd8;
  const webp = head.subarray(0, 4).toString() === "RIFF" && head.subarray(8, 12).toString() === "WEBP";
  return png || jpg || webp;
};

/** Runs the tool for one image. Resolves to null on success, or to a message saying what went wrong. */
export const generateImage = (tool, prompt, out) =>
  new Promise((resolve) => {
    fs.rmSync(out, { force: true });
    const args = tool.run.map((a) => a.replaceAll("{prompt}", prompt).replaceAll("{out}", out));
    const child = spawn(args[0], args.slice(1), { cwd: path.dirname(out), stdio: ["ignore", "ignore", "pipe"], env: process.env });
    let stderr = "";
    child.stderr.on("data", (c) => (stderr += c));
    const timer = setTimeout(() => child.kill(), 10 * 60 * 1000);
    child.on("error", (e) => resolve(`${tool.name} could not start: ${e.message}`));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return resolve(`${tool.name} exited with ${code}: ${stderr.trim().split("\n").pop() ?? ""}`);
      resolve(isImage(out) ? null : `${tool.name} did not write an image to ${path.basename(out)}`);
    });
  });
