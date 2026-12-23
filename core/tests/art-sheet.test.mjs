/* global process */
// N2: `vedee art` on its own rebuilds out/art-sheet.png from the art/ folder. It was built only in the director's
// review rounds, so the sheet lagged behind art/ after one picture was drawn again.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));

test("`vedee art` alone leaves a sheet that shows the art/ folder as drawn", () => {
  const ws = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-art-sheet-")), "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "fixtures", VEDEE_LLM_FIXTURES: FIX };
  delete env.VEDEE_LOCK_TOKEN;
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
  };
  assert.ok(vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").ok);
  assert.ok(vedee("new", "thử nghiệm").ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  const draft = fixture("storyboard");
  write(path.join(dir, "6-storyboard.json"), { scenes: draft.scenes.map((s) => ({ id: s.id, type: s.type, beats: s.beats, props: JSON.parse(s.propsJson), ...(s.motion ? { motion: s.motion } : {}) })) });
  write(path.join(dir, "6-art-brief.json"), { art: draft.newArt });
  const pj = read(path.join(dir, "project.json"));
  for (const p of ["brief", "angle", "research", "verify", "script", "direction", "storyboard"]) pj.phases[p] = { status: "done" };
  pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
  write(path.join(dir, "project.json"), pj);

  const sheet = path.join(dir, "out", "art-sheet.png");
  assert.equal(fs.existsSync(sheet), false);
  const r = vedee("art", id);
  assert.ok(r.ok, r.out);
  assert.ok(fs.existsSync(path.join(dir, "art")) && fs.readdirSync(path.join(dir, "art")).some((f) => f.endsWith(".svg")), "pictures were drawn");
  assert.ok(fs.existsSync(sheet), `the sheet was built by \`vedee art\` alone; its output:\n${r.out}`);
});
