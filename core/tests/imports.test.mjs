// Check "no-map-libraries" (laws L-001, L-002) and the kit rule, as `vedee check` and `vedee lint` apply them to a
// workspace's channels and projects (core/workspace/eslint.config.mjs).
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: path.join(ROOT, "core/workspace/eslint.config.mjs") });

const restricted = async (source, file = "projects/demo/scenes/Probe.tsx") => {
  const [result] = await eslint.lintText(source, { filePath: path.join(ROOT, file) });
  return result.messages.filter((m) => m.ruleId === "no-restricted-imports").length > 0;
};

test("map libraries are refused in projects and channels", async () => {
  for (const name of ["leaflet", "maplibre-gl", "d3-geo", "world-atlas", "@turf/helpers", "@mapbox/mapbox-gl-draw"]) {
    assert.ok(await restricted(`import "${name}";\n`), name);
    assert.ok(await restricted(`import "${name}";\n`, "channels/demo/art/Probe.tsx"), `${name} in a channel`);
  }
});

test("only the kit, React, Remotion and the folder's own files may be imported", async () => {
  for (const name of ["gsap", "@remotion/paths", "lodash", "@vedee/other"]) assert.ok(await restricted(`import "${name}";\n`), name);
  for (const name of ["react", "remotion", "@vedee/core", "./Bowl", "../art/Bowl", "./audio/pop.wav"]) assert.ok(!(await restricted(`import "${name}";\n`)), name);
});

test("scenes animate through Vedee's timing, never a bare interpolate (ADR 0006)", async () => {
  const bare = async (source, file = "projects/demo/scenes/Probe.tsx") => {
    const [result] = await eslint.lintText(source, { filePath: path.join(ROOT, file) });
    return result.messages.some((m) => m.ruleId === "no-restricted-syntax" && m.message.includes("tween"));
  };
  assert.ok(await bare('import { interpolate } from "remotion";\n'));
  assert.ok(await bare('import { interpolate as i } from "remotion";\n', "channels/demo/scenes/Probe.tsx"));
  assert.ok(await bare('import * as Remotion from "remotion";\nexport const x = Remotion.interpolate(1, [0, 1], [0, 1]);\n'));
  assert.ok(!(await bare('import { tween, pop } from "@vedee/core";\nimport { useCurrentFrame } from "remotion";\n')));
});
