/* global process */
// `vedee init` (core/cli/vedee.mjs): a new workspace from the template, and never a write over what a folder holds.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-init-"));
const init = (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "init", ...args], { cwd: ROOT, encoding: "utf8" });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

test("init makes a workspace with the template channel under the given id and name", () => {
  const ws = tmp();
  const r = init(ws, "--channel", "channel-a", "--name", "Kênh A");
  assert.ok(r.ok, r.out);
  const ch = read(path.join(ws, "channels/channel-a/channel.json"));
  assert.equal(ch.id, "channel-a");
  assert.equal(ch.name, "Kênh A");
  for (const f of ["channels/channel-a/laws.json", "channels/channel-a/index.ts", "channels/channel-a/fonts/Lexend.ttf", "plan/calendar.json", ".gitignore", ".gitattributes"]) assert.ok(fs.existsSync(path.join(ws, f)), f);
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

test("init without --channel names the template channel example, with English voice regions", () => {
  const ws = tmp();
  assert.ok(init(ws).ok);
  const ch = resolveChannel(read(path.join(ws, "channels/example/channel.json")));
  assert.equal(ch.id, "example");
  assert.deepEqual(ch.voices.map((v) => v.region).sort(), ["central", "north", "south"]);
});

test("a channel.json that breaks its schema stops a project command, naming the allowed values", () => {
  const ws = tmp();
  assert.ok(init(ws).ok);
  const file = path.join(ws, "channels/example/channel.json");
  const ch = { ...read(file), voices: [{ name: "Thái Sơn", region: "Nam", note: "" }] }; // the Vietnamese value used before 0.2.17
  fs.writeFileSync(file, JSON.stringify(ch));
  const vedee = (...args) => spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, VEDEE_WORKSPACE: ws } });
  assert.equal(vedee("new", "cà phê muối").status, 0);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const r = vedee("check", id);
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, /region.*north, central, south/);
});

const vedee = (ws, ...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, VEDEE_WORKSPACE: ws } });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};

test("a project made for an older core release is sent to migrate, which moves it only once every check passes", () => {
  const ws = tmp();
  assert.ok(init(ws).ok);
  const made = vedee(ws, "new", "phở");
  assert.ok(made.ok, made.out);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const file = path.join(ws, "projects", id, "project.json");
  fs.writeFileSync(file, JSON.stringify({ ...read(file), core: "0.1.0" }, null, 2) + "\n");
  assert.match(vedee(ws, "check", id).out, /run vedee migrate/);
  // The project has no script yet, so its checks fail: migrate refuses, prints why, and keeps the old core.
  const r = vedee(ws, "migrate", id);
  assert.ok(!r.ok);
  assert.match(r.out, /cannot move from core 0\.1\.0/);
  assert.equal(read(file).core, "0.1.0");
});
