// Documentation stays navigable: every relative link in a Markdown file opens, and docs/README.md lists every document.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SKIP = new Set(["node_modules", ".git", "out", "dist", "fixtures"]);
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");
const markdown = walk(ROOT).filter((f) => f.endsWith(".md"));

test("every relative link in a Markdown file points at a file that exists", () => {
  const broken = [];
  for (const f of markdown) {
    const text = fs.readFileSync(f, "utf8").replace(/```[\s\S]*?```/g, "");
    for (const m of text.matchAll(/\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g)) {
      const target = m[1];
      if (/^[a-z]+:/i.test(target) || target.startsWith("/")) continue;
      if (!fs.existsSync(path.resolve(path.dirname(f), target))) broken.push(`${rel(f)} -> ${target}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("docs/README.md lists every document in docs/", () => {
  const index = fs.readFileSync(path.join(ROOT, "docs/README.md"), "utf8");
  const missing = walk(path.join(ROOT, "docs"))
    .filter((f) => f.endsWith(".md") && !/\/(README|adr\/\d{4}-[^/]+)\.md$/.test(rel(f)) && !rel(f).endsWith("docs/README.md"))
    .map((f) => rel(f).slice("docs/".length))
    .filter((p) => !index.includes(p));
  assert.deepEqual(missing, []);
});
