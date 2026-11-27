// core/pipeline/channel.mjs: a channel's channel.json over Vedee's base (core/channel-defaults.json), and the
// Python steps resolving it the same way (core/pipeline/channel_settings.py).
/* global process */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { channelDefaults, mergeSettings, resolveChannel, settingsDiff } from "../pipeline/channel.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("objects merge key by key; arrays and plain values replace", () => {
  const base = { a: 1, o: { x: 1, y: 2 }, list: [1, 2] };
  assert.deepEqual(mergeSettings(base, { o: { y: 3 }, list: [9], extra: true }), { a: 1, o: { x: 1, y: 3 }, list: [9], extra: true });
  assert.deepEqual(mergeSettings(base, {}), base);
});

test("a channel that sets only its identity gets every other setting from the base", () => {
  const own = { id: "x", name: "X", editorial: { language: "Tiếng Việt" } };
  const ch = resolveChannel(own);
  assert.equal(ch.id, "x");
  assert.deepEqual(ch.format, channelDefaults().format);
  assert.deepEqual(ch.voices, channelDefaults().voices);
});

test("settings resolve in the schema's key order, however channel.json is written", () => {
  const a = resolveChannel({ id: "x", name: "X", editorial: {}, captions: { mode: "karaoke" } });
  const b = resolveChannel({ captions: { mode: "karaoke" }, editorial: {}, name: "X", id: "x" });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(Object.keys(a).slice(0, 3), ["id", "name", "voice"]);
});

test("the diff from the base is the smallest file that resolves to the same settings", () => {
  const full = resolveChannel({ id: "x", name: "X", editorial: {}, audio: { music: { tempo: 80 } } });
  const diff = settingsDiff(channelDefaults(), full);
  assert.deepEqual(diff, { id: "x", name: "X", editorial: {}, audio: { music: { tempo: 80 } } });
  assert.equal(JSON.stringify(resolveChannel(diff)), JSON.stringify(full));
});

test("Python resolves a channel the same way", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-channel-"));
  const own = { id: "x", name: "X", editorial: {}, speech: { pauses: { comma: 0.3 } }, voices: [{ name: "Thiện Minh", region: "north", note: "" }] };
  fs.writeFileSync(path.join(dir, "channel.json"), JSON.stringify(own));
  const code = "import json,sys; from channel_settings import read_channel; print(json.dumps(read_channel(sys.argv[1]), sort_keys=True))";
  const r = spawnSync(process.env.VEDEE_PYTHON ?? "python3", ["-c", code, dir], { cwd: path.join(ROOT, "core/pipeline"), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const sorted = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : Array.isArray(v) ? v.map(sorted) : v);
  assert.deepEqual(JSON.parse(r.stdout), sorted(resolveChannel(own)));
});
