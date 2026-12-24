/* global process */
// What the renderer does around a held silence (ADR 0031): the ground behind a world's captions comes with the words and
// leaves with them, and a chapter that arrives with a plain cut makes no arrival sound. Bundled from the renderer.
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
fs.writeFileSync(entry, from("captionGround", "world.tsx") + from("chapterSounds", "Video.tsx") + from("HELD_CAPTION", "timing.ts"));
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json", ".png": "dataurl", ".ttf": "dataurl", ".svg": "text", ".wav": "dataurl" }, logLevel: "silent" });
const { captionGround, chapterSounds, HELD_CAPTION } = await import(pathToFileURL(out).href);

const words = [{ start: 30, end: 40 }, { start: 42, end: 60 }];

test("the ground behind a world's captions is there for every word, and only in a held silence does it leave", () => {
  assert.equal(captionGround(0, { words }), 0);
  for (let f = 30; f <= 60 + HELD_CAPTION; f++) assert.equal(captionGround(f, { words, hold: 200 }), 1, `frame ${f}`);
  assert.equal(captionGround(60 + HELD_CAPTION + 8, { words, hold: 200 }), 0);
  assert.equal(captionGround(250, { words }), 1);
  assert.equal(captionGround(30, { words: [], hold: 200 }), 0);
});

test("a chapter whose first scene arrives with a cut makes no arrival sound", () => {
  const scenes = [{ chapterId: "c01", arrival: "cut" }, { chapterId: "c01", arrival: "slide" }, { chapterId: "c02", arrival: "slide" }, { chapterId: "c02", arrival: "cut" }];
  assert.equal(chapterSounds(scenes, "c01"), false);
  assert.equal(chapterSounds(scenes, "c02"), true);
});
