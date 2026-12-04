// Guard (owner's decision 30/11/2026): the owner's private channel (vedee-studio) is not in this public repository.
// No path under core/ or docs/ is named "fixtures/studio", and no file names one of the studio's project ids, except
// the few documents that record a decision or a handoff about a project and say nothing of its content.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SKIP = new Set(["node_modules", ".git", "out", "dist"]);
const IDS = ["2026-11-banh-mi", "2026-11-ca-phe-trung", "2026-11-hu-tieu", "2026-11-pho", "2026-11-com-tam", "2026-11-nuoc-mam"];
// Documents that may name a project id because they record a decision or a state of work, not its data. Add to this
// list only with the owner's say-so; fixtures and tests never belong here.
const MAY_NAME_IDS = new Set([
  "core/tests/no-studio-data.test.mjs", // this file lists the ids
  "docs/plan/roadmap.md", // status rows (S, P2)
  "docs/archive/handoff.md", // who holds which video branch
  "docs/plan/host-mode.md", // the incident that led to host mode
  "docs/archive/contracts-plan.md", // where a draft of one video's tableau lives, in the studio repository
]);
const TEXT = /\.(mjs|js|ts|tsx|json|md|yml|yaml|py|txt|svg|srt|html|css)$/;

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");

test("no path under core/ or docs/ is named fixtures/studio", () => {
  const found = [...walk(path.join(ROOT, "core")), ...walk(path.join(ROOT, "docs"))].map(rel).filter((p) => p.includes("fixtures/studio"));
  assert.deepEqual(found, []);
});

test("no file holds a studio project id, except the documents that record a decision", () => {
  const found = [];
  for (const f of [...walk(ROOT)]) {
    const p = rel(f);
    if (MAY_NAME_IDS.has(p) || !TEXT.test(p)) continue;
    const text = fs.readFileSync(f, "utf8");
    for (const id of IDS) if (text.includes(id)) found.push(`${p}: ${id}`);
  }
  assert.deepEqual(found, []);
});

test("the documents allowed to name a project id exist (a stale exception is removed)", () => {
  for (const p of MAY_NAME_IDS) assert.ok(fs.existsSync(path.join(ROOT, p)), p);
});
