// core/pipeline/command.mjs: starting the Claude CLI and image tools by name, also from an npm .cmd shim on
// Windows; and core/pipeline/satellites.mjs finding a venv's Python on each platform.
/* global process */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { resolveCommand } from "../pipeline/command.mjs";
import { pythonCandidates } from "../pipeline/satellites.mjs";

const shim = (target) => `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%dp0%\\${target}"   %*\r\n`;

const binDir = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-cmd-"));
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  return dir;
};

test("outside Windows a name is started as it is", () => {
  assert.deepEqual(resolveCommand("claude", { platform: "linux", env: { PATH: "/nowhere" } }), { cmd: "claude", prefix: [] });
});

test("on Windows an npm shim that launches an .exe starts that .exe", () => {
  const dir = binDir({ "claude.cmd": shim("node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"), "node_modules/@anthropic-ai/claude-code/bin/claude.exe": "" });
  const r = resolveCommand("claude", { platform: "win32", env: { PATH: dir, PATHEXT: ".EXE;.CMD" } });
  assert.equal(path.normalize(r.cmd), path.join(dir, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"));
  assert.deepEqual(r.prefix, []);
});

test("on Windows an npm shim that launches a script runs it with node", () => {
  const dir = binDir({ "agy.cmd": shim("node_modules\\agy\\cli.js"), "node_modules/agy/cli.js": "" });
  const r = resolveCommand("agy", { platform: "win32", env: { PATH: dir, PATHEXT: ".EXE;.CMD" } });
  assert.equal(r.cmd, process.execPath);
  assert.deepEqual(r.prefix.map(path.normalize), [path.join(dir, "node_modules", "agy", "cli.js")]);
});

test("on Windows an .exe on PATH is used before a shim, and a missing program keeps its name", () => {
  const dir = binDir({ "tool.exe": "", "tool.cmd": shim("other.exe") });
  assert.equal(resolveCommand("tool", { platform: "win32", env: { PATH: dir, PATHEXT: ".EXE;.CMD" } }).cmd, path.join(dir, "tool.exe"));
  assert.deepEqual(resolveCommand("absent", { platform: "win32", env: { PATH: dir, PATHEXT: ".EXE;.CMD" } }), { cmd: "absent", prefix: [] });
});

test("a venv's Python is in bin/ on Linux and macOS, in Scripts\\ on Windows", () => {
  const saved = process.env.VEDEE_PYTHON;
  delete process.env.VEDEE_PYTHON;
  try {
    assert.equal(pythonCandidates("/ws", "/core", "linux")[0], path.join("/ws", ".venv", "bin", "python"));
    assert.equal(pythonCandidates("/ws", "/core", "win32")[0], path.join("/ws", ".venv", "Scripts", "python.exe"));
  } finally {
    if (saved !== undefined) process.env.VEDEE_PYTHON = saved;
  }
});
