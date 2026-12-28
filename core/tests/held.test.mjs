/* global process */
// What the renderer does around a held silence (ADR 0031): a chapter that arrives with a plain cut makes no arrival sound. Bundled from the renderer.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { build } = createRequire(path.join(ROOT, "package.json"))("esbuild");

const dir = path.join(ROOT, "node_modules", ".cache", "vedee-held");
fs.mkdirSync(dir, { recursive: true });
const entry = path.join(dir, `entry-${process.pid}.ts`);
const out = path.join(dir, `held-${process.pid}.mjs`);
const from = (names, file) => `export { ${names} } from ${JSON.stringify(path.join(ROOT, "core/renderer", file))};\n`;
fs.writeFileSync(entry, from("chapterSounds", "Video.tsx"));
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json", ".png": "dataurl", ".ttf": "dataurl", ".svg": "text", ".wav": "dataurl" }, logLevel: "silent" });
const { chapterSounds } = await import(pathToFileURL(out).href);

test("a chapter whose first scene arrives with a cut makes no arrival sound", () => {
  const scenes = [{ chapterId: "c01", arrival: "cut" }, { chapterId: "c01", arrival: "slide" }, { chapterId: "c02", arrival: "slide" }, { chapterId: "c02", arrival: "cut" }];
  assert.equal(chapterSounds(scenes, "c01"), false);
  assert.equal(chapterSounds(scenes, "c02"), true);
});
