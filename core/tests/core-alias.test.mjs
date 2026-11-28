// A project's scene may import values from "@vedee/core". Real bundles, no mocks: through Remotion's Node API (how
// `vedee layout` bundles, with rspack) and through the Remotion CLI (how `vedee render` bundles, remotion.config.ts).
// No browser is needed: bundling alone shows whether the import resolves. node --test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";
import { CORE_ROOT } from "../pipeline/paths.mjs";
import { binOf, coreAliasOverride, coreRequire } from "../cli/context.mjs";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-alias-"));
const entry = path.join(work, "projects", "p", "scenes", "x.tsx");
fs.mkdirSync(path.dirname(entry), { recursive: true });
// A scene that uses a value, not only a type, from "@vedee/core".
fs.writeFileSync(entry, `// registerRoot() is not called: only the bundling is under test.\nimport { C } from "@vedee/core";\nconst ink = C.ink;\nconsole.log(ink);\nexport {};\n`);

test('a scene imports a value from "@vedee/core" in the bundle `vedee layout` makes (Node API, rspack)', async () => {
  const { bundle } = coreRequire("@remotion/bundler");
  const serveUrl = await bundle({ entryPoint: entry, ignoreRegisterRootWarning: true, rootDir: CORE_ROOT, outDir: path.join(work, "out-api"), rspack: true, bundlerOverride: coreAliasOverride });
  assert.ok(fs.existsSync(serveUrl));
  await assert.rejects(
    bundle({ entryPoint: entry, ignoreRegisterRootWarning: true, rootDir: CORE_ROOT, outDir: path.join(work, "out-none"), rspack: true, webpackOverride: (c) => c }),
    /@vedee\/core/,
    "without the alias the import is not found: this test sees the fault",
  );
});

test('a scene imports a value from "@vedee/core" in the bundle the Remotion CLI makes (remotion.config.ts)', () => {
  const out = path.join(work, "out-cli");
  const r = spawnSync(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "bundle", entry, `--out-dir=${out}`, "--log=error"], { cwd: CORE_ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.ok(fs.existsSync(path.join(out, "index.html")));
});
