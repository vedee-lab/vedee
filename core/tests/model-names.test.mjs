// Model names live in providers/registry.mjs only (contracts-plan H1b): a new model is one edit there.
/* global URL */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../pipeline", import.meta.url));
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.mjs$/.test(e.name) ? [path.join(dir, e.name)] : []));

test("no model name outside registry.mjs in core/pipeline", () => {
  const found = files(root)
    .filter((f) => path.basename(f) !== "registry.mjs")
    .filter((f) => /claude-(opus|sonnet|haiku|fable)-\d|gpt-\d|gpt-image|gemini-\d|imagen-\d/.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(root, f));
  assert.deepEqual(found, []);
});
