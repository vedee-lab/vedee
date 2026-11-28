// The host provider hooked into ask(): a workspace chooses it in vedee.tools.json, and a real role (brief, then angle)
// runs through it with the fake host and replays to the same result. Without the choice nothing changes.
/* global process */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets } from "../pipeline/host/host.mjs";
import { loadImageTools } from "../pipeline/imagegen.mjs";
import { LlmError, backend, workspaceBackend } from "../pipeline/llm.mjs";
import { angle, artifactPath, brief } from "../pipeline/phases.mjs";
import { fakeHostAnswer } from "./fake-host.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURES = path.join(ROOT, "core/pipeline/test-fixtures");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-hook-"));

const withEnv = async (env, fn) => {
  const before = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  const set = (k, v) => {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  };
  for (const [k, v] of Object.entries(env)) set(k, v);
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(before)) set(k, v);
  }
};
const tools = (ws, value) => fs.writeFileSync(path.join(ws, "vedee.tools.json"), JSON.stringify(value));

test("a workspace chooses host in vedee.tools.json; VEDEE_LLM overrides it; a bad value is refused", async () => {
  const ws = tmp();
  assert.equal(workspaceBackend(ws), null, "no file, no choice");
  tools(ws, { image: [] });
  assert.equal(workspaceBackend(ws), null, "a file without the field, no choice");
  tools(ws, { llm: "host" });
  await withEnv({ VEDEE_LLM: undefined }, () => assert.equal(backend({ workspace: ws }), "host"));
  await withEnv({ VEDEE_LLM: "api" }, () => assert.equal(backend({ workspace: ws }), "api"));
  tools(ws, { llm: "gemini" });
  await withEnv({ VEDEE_LLM: undefined }, () => assert.throws(() => backend({ workspace: ws }), LlmError));
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), "{ not json");
  assert.throws(() => workspaceBackend(ws), (e) => e instanceof LlmError && /vedee\.tools\.json/.test(e.message));
});

test("a damaged vedee.tools.json is a loud error for the image tools too, never \"no tools\"", () => {
  const ws = tmp();
  assert.deepEqual(loadImageTools(ws), []);
  tools(ws, { image: [{ name: "t", detect: ["t"], run: ["t"] }] });
  assert.equal(loadImageTools(ws)[0].name, "t");
  fs.writeFileSync(path.join(ws, "vedee.tools.json"), "{ not json");
  assert.throws(() => loadImageTools(ws), (e) => /vedee\.tools\.json/.test(e.message) && /not valid JSON/.test(e.message));
});

test("without a choice the backend is what it was: the CLI when installed, else the API, else an error", async () => {
  const ws = tmp();
  tools(ws, { image: [] });
  await withEnv({ VEDEE_LLM: undefined, PATH: "", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: undefined }, () => assert.equal(backend({ workspace: ws }), "api"));
  await withEnv({ VEDEE_LLM: undefined, PATH: "", ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: undefined }, () => assert.throws(() => backend({ workspace: ws }), LlmError));
});

test("a role runs through the fake host, one ticket at a time, and replays to the same result", async () => {
  const dir = tmp();
  const work = path.join(dir, "work");
  const project = { id: "p", keyword: "phở" };
  const run = async () => {
    for (let guard = 0; guard < 10; guard++) {
      try {
        const b = await hostScope(work, () => brief({ dir, project, channel }));
        return [b, await hostScope(work, () => angle({ dir, channel }))];
      } catch (e) {
        if (!(e instanceof HostWaiting)) throw e;
        assert.equal(pendingTickets(work).length, 1);
        fakeHostAnswer(work, FIXTURES);
      }
    }
    throw new Error("the host kept waiting");
  };
  return withEnv({ VEDEE_LLM: "host", VEDEE_LLM_FIXTURES: undefined, VEDEE_HOST_DIR: undefined }, async () => {
    const first = await run();
    assert.deepEqual(first.map((r) => r.problems), [[], []]);
    const files = [artifactPath(dir, "brief"), artifactPath(dir, "angle")];
    const written = files.map((f) => fs.readFileSync(f, "utf8"));
    // Replay: every ask is already answered, so no waiting and the same artifacts.
    const again = await run();
    assert.deepEqual(again.map((r) => r.summary), first.map((r) => r.summary));
    assert.deepEqual(files.map((f) => fs.readFileSync(f, "utf8")), written);
    assert.equal(pendingTickets(work).length, 0);
  });
});
