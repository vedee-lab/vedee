/* global process */
// The "channel code" input of the render phase covers only what a project draws with: a scene added to the channel,
// or one this video does not use, leaves the finished video current; a used scene that changes does not. node --test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-channel-code-"));
fs.cpSync(path.join(ROOT, "core", "workspace", "template"), workspace, {
  recursive: true,
});
process.env.VEDEE_WORKSPACE = workspace;
const { inputsOf, saveLock, staleInputs } = await import("../cli/lock.mjs");
const { shaOf } = await import("../cli/context.mjs");
const { dirHash } = await import("../cli/lock.mjs");

const id = "2026-11-thu";
const dir = path.join(workspace, "projects", id);
const ch = path.join(workspace, "channels", "example");
fs.mkdirSync(path.join(dir, "scenes"), { recursive: true });
fs.writeFileSync(path.join(dir, "index.tsx"), "export {};\n");
fs.writeFileSync(
  path.join(dir, "project.json"),
  JSON.stringify({
    channel: "example",
    keyword: "thử",
    phases: {},
    decisions: {},
  }),
);
fs.writeFileSync(
  path.join(dir, "6-storyboard.json"),
  JSON.stringify({ scenes: [{ type: "tableau" }, { type: "title" }] }),
);
fs.writeFileSync(path.join(dir, "5-direction.json"), "{}");

const put = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(ch, rel)), { recursive: true });
  fs.writeFileSync(path.join(ch, rel), text);
};
const indexWith = (scenes) => {
  const imports = Object.keys(scenes)
    .map((n) => `import ${n}Scene from "./scenes/${n}";`)
    .join("\n");
  const table = Object.keys(scenes)
    .map((n) => `${n}: ${n}Scene`)
    .join(", ");
  const base = fs.readFileSync(
    path.join(
      ROOT,
      "core",
      "workspace",
      "template",
      "channels",
      "example",
      "index.ts",
    ),
    "utf8",
  );
  put(
    "index.ts",
    `${imports}\n${base.replace("audio: {", `scenes: { ${table} },\n  audio: {`)}`,
  );
};
put("scenes/helper.ts", "export const gap = 4;\n");
for (const n of ["tableau", "ledger"])
  put(
    `scenes/${n}.tsx`,
    `import { gap } from "./helper";\nexport default () => gap + "${n}";\n`,
  );
indexWith({ tableau: 1 });
const lockWith = (inputs) =>
  saveLock(dir, {
    phases: { render: { inputs, output: "x" } },
    approvals: {},
    art: {},
  });

test("a scene the project does not use may be added to the channel without making the render out of date", () => {
  lockWith(inputsOf(id, "render"));
  assert.deepEqual(staleInputs(id, "render"), []);
  indexWith({ tableau: 1, ledger: 1 }); // `ledger` is new and unused
  assert.deepEqual(staleInputs(id, "render"), []);
  put("scenes/ledger.tsx", "export default () => 'edited';\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    [],
    "nor does editing one it does not use",
  );
  put("scenes/probe.ts", "");
  assert.deepEqual(staleInputs(id, "render"), [], "nor a file nothing imports");
});

test("a change to a scene the project uses, to what it imports, or to what every video shares, makes the render out of date", () => {
  lockWith(inputsOf(id, "render"));
  put("scenes/tableau.tsx", "export default () => 'edited';\n");
  assert.deepEqual(staleInputs(id, "render"), ["channel code (used)"]);
  put(
    "scenes/tableau.tsx",
    'import { gap } from "./helper";\nexport default () => gap + "tableau";\n',
  );
  assert.deepEqual(staleInputs(id, "render"), []);
  put("scenes/helper.ts", "export const gap = 5;\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)"],
    "what a used scene imports counts",
  );
  put("scenes/helper.ts", "export const gap = 4;\n");
  lockWith(inputsOf(id, "render"));
  put(
    "index.ts",
    fs
      .readFileSync(path.join(ch, "index.ts"), "utf8")
      .replace("sfx:", "sfx /* changed */:"),
  );
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)"],
    "the shared part of index.ts counts",
  );
});

test("a scene the storyboard starts to use counts, and so does an unused scene a used one names", () => {
  lockWith(inputsOf(id, "render"));
  fs.writeFileSync(
    path.join(dir, "6-storyboard.json"),
    JSON.stringify({ scenes: [{ type: "tableau" }, { type: "ledger" }] }),
  );
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)", "6-storyboard.json"].sort(),
  );
  fs.writeFileSync(
    path.join(dir, "6-storyboard.json"),
    JSON.stringify({ scenes: [{ type: "tableau" }] }),
  );
  put("scenes/tableau.tsx", 'export default () => "ledger";\n');
  lockWith(inputsOf(id, "render"));
  put("scenes/ledger.tsx", "export default () => 'edited again';\n");
  assert.deepEqual(staleInputs(id, "render"), ["channel code (used)"]);
});

test("a lock written before holds as it did: the channel's whole code, and not because Vedee was upgraded", () => {
  const whole = () =>
    shaOf(
      ["", "art", "scenes"].map((d) =>
        dirHash(path.join(ch, d), [".tsx", ".ts"]),
      ),
    );
  const rest = inputsOf(id, "render");
  delete rest["channel code (used)"];
  lockWith({ ...rest, "channel code": whole() });
  assert.deepEqual(
    staleInputs(id, "render"),
    [],
    "unchanged channel: still current under the old reading",
  );
  put("scenes/probe.ts", "export {};\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code"],
    "the old lock cannot tell what changed, so it says so",
  );
});

test("vedee lock on a machine without the video records the new reading, and then a new scene needs no video", () => {
  const vedee = (...args) => {
    const r = spawnSync(
      process.execPath,
      [path.join(ROOT, "core/cli/vedee.mjs"), ...args],
      {
        cwd: ROOT,
        env: { ...process.env, VEDEE_WORKSPACE: workspace },
        encoding: "utf8",
      },
    );
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
  };
  const project = JSON.parse(
    fs.readFileSync(path.join(dir, "project.json"), "utf8"),
  );
  project.phases = Object.fromEntries(
    [
      "brief",
      "angle",
      "research",
      "verify",
      "script",
      "direction",
      "storyboard",
      "art",
      "sound",
      "voice",
      "render",
      "review",
    ].map((p) => [
      p,
      { status: ["render", "review"].includes(p) ? "done" : "pending" },
    ]),
  );
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(project));
  fs.rmSync(path.join(ch, "scenes/probe.ts"));
  put(
    "scenes/tableau.tsx",
    'import { gap } from "./helper";\nexport default () => gap + "tableau";\n',
  );
  indexWith({ tableau: 1, ledger: 1 });
  fs.mkdirSync(path.join(dir, "out"), { recursive: true });
  fs.writeFileSync(path.join(dir, "out", `${id}.mp4`), "approved");
  const first = vedee("lock", id);
  assert.ok(first.ok, first.out);
  fs.rmSync(path.join(dir, "out", `${id}.mp4`));
  put("scenes/newcomer.tsx", "export default () => 1;\n");
  indexWith({ tableau: 1, ledger: 1, newcomer: 1 });
  const r = vedee("lock", id);
  assert.ok(r.ok, r.out);
  put("scenes/tableau.tsx", "export default () => 'edited';\n");
  assert.ok(
    !vedee("lock", id).ok,
    "a used scene that changed still needs the video",
  );
});

test("what the analysis cannot follow, an alias or a dynamic load, falls back to the whole channel, so editing it shows", () => {
  // An alias ("@channel/...") is not a relative path and not an installed package.
  put("scenes/aliased.ts", "export const a = 1;\n");
  put(
    "scenes/tableau.tsx",
    'import { a } from "@channel/scenes/aliased";\nexport default () => a;\n',
  );
  lockWith(inputsOf(id, "render"));
  put("scenes/aliased.ts", "export const a = 2;\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)"],
    "an alias is not taken for a package",
  );
  // import() and require() lead where the text does not say.
  put("scenes/dynamic.ts", "export const d = 1;\n");
  put(
    "scenes/tableau.tsx",
    'export default async () => (await import("./dynamic")).d;\n',
  );
  lockWith(inputsOf(id, "render"));
  put("scenes/dynamic.ts", "export const d = 2;\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)"],
    "a file loaded by import() counts",
  );
  put(
    "scenes/tableau.tsx",
    "const r = require;\nexport default () => r('./dynamic');\n",
  );
  assert.notDeepEqual(staleInputs(id, "render"), []);
  lockWith(inputsOf(id, "render"));
  put("scenes/dynamic.ts", "export const d = 3;\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    ["channel code (used)"],
    "a file loaded by require() counts",
  );
  // A package still is one.
  put(
    "scenes/tableau.tsx",
    'import React from "react";\nimport { gap } from "./helper";\nexport default () => React.createElement("i", null, gap);\n',
  );
  lockWith(inputsOf(id, "render"));
  put("scenes/dynamic.ts", "export const d = 4;\n");
  assert.deepEqual(
    staleInputs(id, "render"),
    [],
    "a scene that only imports packages and what it names leaves unrelated files alone",
  );
});
