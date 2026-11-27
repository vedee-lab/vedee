/* global process */
// `vedee init` (core/cli/vedee.mjs): a new workspace from the template, and never a write over what a folder holds.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-init-"));
const init = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "init", ...args], { cwd: ROOT, encoding: "utf8" });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

test("init makes a workspace with the template channel under the given id and name", () => {
  const ws = tmp();
  const r = init(ws, "--channel", "kenh-a", "--name", "Kênh A");
  assert.ok(r.ok, r.out);
  const ch = read(path.join(ws, "channels/kenh-a/channel.json"));
  assert.equal(ch.id, "kenh-a");
  assert.equal(ch.name, "Kênh A");
  for (const f of ["channels/kenh-a/laws.json", "channels/kenh-a/index.ts", "channels/kenh-a/fonts/Lexend.ttf", "plan/calendar.json", ".gitignore"]) assert.ok(fs.existsSync(path.join(ws, f)), f);
  assert.ok(fs.statSync(path.join(ws, "projects")).isDirectory());
});

test("init refuses a folder that already has a plan, and leaves it as it was", () => {
  const ws = tmp();
  fs.mkdirSync(path.join(ws, "plan"));
  fs.writeFileSync(path.join(ws, "plan/calendar.json"), '{"entries":[{"x":1}]}');
  assert.ok(!init(ws).ok);
  assert.equal(fs.readFileSync(path.join(ws, "plan/calendar.json"), "utf8"), '{"entries":[{"x":1}]}');
  assert.ok(!fs.existsSync(path.join(ws, "channels")));
});

test("init refuses a folder that already has channels or projects", () => {
  for (const d of ["channels/x", "projects/y"]) {
    const ws = tmp();
    fs.mkdirSync(path.join(ws, d), { recursive: true });
    assert.ok(!init(ws).ok, d);
  }
});

test("init refuses a channel id that is not kebab-case, and --name without a value", () => {
  for (const id of ["-x", "--", "a--b", "x-", "Kenh"]) assert.ok(!init(tmp(), "--channel", id).ok, id);
  assert.ok(!init(tmp(), "--name").ok);
});
