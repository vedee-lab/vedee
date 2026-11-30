// `npm run owns` (docs/agents.md, section 4): a builder writes only what its work package owns.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { globToRegExp, outsideOwns, readPackage } from "../cli/owns.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("reads id, adr and owns from a package file, block or flow list", () => {
  const block = readPackage(`id: lean-2\ngoal: "x"\nowns:\n  - "core/renderer/**"\n  - docs/agents.md   # the protocol\nreads: []\nadr: "0015"\n`);
  assert.deepEqual(block, { id: "lean-2", adr: "0015", owns: ["core/renderer/**", "docs/agents.md"] });
  const flow = readPackage(`id: lean-3\nowns: [core/cli/, 'README.md']\nadr: null\n`);
  assert.deepEqual(flow, { id: "lean-3", adr: null, owns: ["core/cli/", "README.md"] });
});

test("the template parses", () => {
  const pkg = readPackage(fs.readFileSync(path.join(ROOT, "build/packages/_template.yaml"), "utf8"));
  assert.equal(pkg.id, "<batch-id>");
  assert.deepEqual(pkg.owns, []);
  assert.equal(pkg.adr, null);
});

test("globs: * stays in a folder, ** spans folders, a trailing / owns the folder", () => {
  assert.ok(globToRegExp("core/*.mjs").test("core/a.mjs"));
  assert.ok(!globToRegExp("core/*.mjs").test("core/cli/a.mjs"));
  assert.ok(globToRegExp("core/**/*.mjs").test("core/a.mjs"));
  assert.ok(globToRegExp("core/**/*.mjs").test("core/cli/deep/a.mjs"));
  assert.ok(globToRegExp("core/cli/").test("core/cli/owns.mjs"));
  assert.ok(!globToRegExp("core/cli/").test("core/clix/owns.mjs"));
  assert.ok(!globToRegExp("docs/agents.md").test("docs/agentsXmd"));
});

test("passes files within owns, its handoff, its package and its ADR; flags the rest", () => {
  const pkg = { id: "lean-2", adr: "0015", owns: ["core/cli/**", "docs/agents.md"] };
  const changed = [
    "core/cli/owns.mjs",
    "docs/agents.md",
    "build/handoff/lean-2.md",
    "build/packages/lean-2.yaml",
    "docs/adr/0015-something.md",
    "docs/adr/0016-other.md",
    "build/handoff/lean-3.md",
    "core/laws.json",
  ];
  assert.deepEqual(outsideOwns(pkg, changed), ["docs/adr/0016-other.md", "build/handoff/lean-3.md", "core/laws.json"]);
  assert.deepEqual(outsideOwns({ ...pkg, adr: null }, ["docs/adr/0015-something.md"]), ["docs/adr/0015-something.md"]);
});
