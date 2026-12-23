// core/cli/pieces.mjs: a video with a 3D world is cut the same way on every machine, with no frame lost or drawn twice.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { framesFlag, PIECE, piecesOf, usesWorld } from "../cli/pieces.mjs";

test("the pieces cover every frame once, in order", () => {
  for (const [first, last] of [[0, 0], [0, PIECE - 1], [0, PIECE], [0, 1979], [100, 139], [149, 151], [37, 912]]) {
    const frames = piecesOf(first, last).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    assert.deepEqual(frames, Array.from({ length: last - first + 1 }, (_, i) => first + i), `${first}-${last}`);
  }
});

test("a stretch is cut where the whole video is", () => {
  const whole = piecesOf(0, 999).map(([a]) => a);
  for (const [a] of piecesOf(200, 700).slice(1)) assert.ok(whole.includes(a), `a cut at ${a}`);
});

test("only code that makes a world is rendered in pieces", () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-pieces-"));
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true });
    fs.writeFileSync(path.join(ws, file), text);
  };
  put("channels/one/index.ts", "export default {};");
  put("channels/three/scenes/sky.tsx", "const sky = defineWorld({});");
  put("projects/flat/index.tsx", "export default { scenes: {} };");
  put("projects/flat/work/notes.ts", "defineWorld");
  put("projects/deep/scenes/alley.tsx", "const alley = defineWorld({});");
  assert.equal(usesWorld(ws, "flat", "one"), false);
  assert.equal(usesWorld(ws, "deep", "one"), true);
  assert.equal(usesWorld(ws, "flat", "three"), true);
  fs.rmSync(ws, { recursive: true });
});

test("a render in pieces takes a stretch of frames and refuses any other flag", () => {
  assert.equal(framesFlag([]), null);
  assert.deepEqual(framesFlag(["--frames=30-89"]), [30, 89]);
  assert.throws(() => framesFlag(["--frames=89-30"]), /--frames=<first>-<last>/);
  assert.throws(() => framesFlag(["--crf=10"]), /takes only --draft/);
});

test("whatever renders waits for the video: render is asynchronous", () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../cli");
  const files = [dir, path.join(dir, "commands")].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith(".mjs")).map((f) => path.join(d, f)));
  const calls = files.flatMap((f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => l.includes("commands.render(")));
  assert.ok(calls.length >= 2);
  for (const l of calls) assert.match(l, /await commands\.render\(/);
});
