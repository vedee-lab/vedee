/* global process */
// Q8: the art phase with an image tool on this machine (a fake one) and the LLM answered from fixtures.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { art, rasterPrompt } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

test("the director's note reaches the prompt of a raster redraw", () => {
  assert.match(rasterPrompt("A bowl.", "flat", "#fff", "Make the broth clearer"), /A bowl\.\n\nReturned by the director\. Fix this: Make the broth clearer\n\nStyle: flat/);
  assert.doesNotMatch(rasterPrompt("A bowl.", "flat", "#fff"), /Returned/);
});

test("a returned raster picture is painted again with the note, not drawn a second time as vector; old fingerprints leave", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-art-"));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "art"), { recursive: true });
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify({ art: [{ name: "bowl", description: "A bowl of noodles.", medium: "raster" }] }));
  // A painting that already stands, and what the lock remembers, including a picture nothing asks for any more.
  fs.writeFileSync(path.join(dir, "art", "bowl.png"), "old");
  const artHashes = { bowl: "x", "old-picture": "y" };
  // The fake painter records the prompt it got and paints a subject on the paper colour.
  const painter = path.join(ws, "paint.mjs");
  fs.writeFileSync(painter, `import fs from "node:fs";\nimport { subjectOn } from ${JSON.stringify(pathToFileURL(path.join(ROOT, "core/tests/make-png.mjs")).href)};\nfs.writeFileSync(${JSON.stringify(path.join(ws, "prompt.txt"))}, process.argv[2]);\nsubjectOn(process.argv[3], process.argv[4]);\n`);
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify({ image: [{ name: "fake", detect: [process.execPath, "--version"], run: [process.execPath, painter, "{prompt}", "{out}", channel.theme.colors.paper] }] }));
  // The illustrators draw nothing: a vector drawing asked of them would come back as "not drawn".
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-art-fx-"));
  fs.writeFileSync(path.join(fixtures, "art.json"), JSON.stringify({ art: [] }));
  const before = process.env.VEDEE_LLM_FIXTURES;
  process.env.VEDEE_LLM_FIXTURES = fixtures;
  try {
    const notes = { bowl: "Make the broth clearer" };
    const r = await art({ workspace: ws, dir, channel, artHashes, notes });
    assert.deepEqual(r.problems, []);
    assert.match(fs.readFileSync(path.join(ws, "prompt.txt"), "utf8"), /Fix this: Make the broth clearer/);
    assert.ok(!fs.existsSync(path.join(dir, "art", "bowl.svg")), "no vector drawing beside the painting");
    assert.ok(fs.statSync(path.join(dir, "art", "bowl.png")).size > 4000, "the painting was redone");
    assert.deepEqual(Object.keys(artHashes), ["bowl"]);
    assert.notEqual(artHashes.bowl, "x");
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM_FIXTURES;
    else process.env.VEDEE_LLM_FIXTURES = before;
  }
});
