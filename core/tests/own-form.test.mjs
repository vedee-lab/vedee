/* global process */
// A video of form "own" is staged in a world proposed for it alone (ADR 0032): check "own-form" holds the storyboard to
// it, and check "form-built" holds the render until its code is written.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";
import { checkOwnForm, readWorld, wantsWorld, worldNotBuilt } from "../pipeline/own-form.mjs";
import { storyboard } from "../pipeline/phases.mjs";
import { checkSceneShare } from "../pipeline/recipes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

const world = { name: "tide-table", idea: "a table the tide comes over", look: "wood, water", camera: "slowly down", parts: [{ id: "rise", does: "the water rises" }] };

const project = (form = "own") => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-own-"));
  fs.cpSync(path.join(ROOT, "core/workspace/template"), ws, { recursive: true });
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  for (const [file, name] of [["1-brief.json", "brief"], ["3-research.json", "research"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify({ id: "p", channel: "example", ...(form ? { form } : {}) }));
  fs.writeFileSync(path.join(dir, "index.tsx"), "export default { scenes: {}, art: {} };\n");
  return { ws, dir };
};

/** The fixture storyboard, staged in the world. */
const inWorld = () => {
  const draft = fixture("storyboard");
  return {
    newArt: [],
    world,
    scenes: draft.scenes.map((sc) => ({ ...sc, type: world.name, propsJson: JSON.stringify({ part: "rise" }), motion: "", marks: [], focus: [], effects: [] })),
  };
};

/** Runs the storyboard under the host, giving `data` to every ask. */
const drive = async (ws, dir, data) => {
  const work = path.join(dir, "work");
  const before = process.env.VEDEE_LLM;
  process.env.VEDEE_LLM = "host";
  const run = () => storyboard({ workspace: ws, dir, channel, validateProps: () => [] });
  let asked;
  try {
    return await hostScope(work, async () => {
      for (let n = 0; n < 4; n++) {
        try {
          return { result: await run(), asked };
        } catch (e) {
          if (!(e instanceof HostWaiting)) throw e;
          const ticket = pendingTickets(work)[0];
          asked ??= JSON.parse(fs.readFileSync(path.join(work, "asks", `${ticket.id}.json`), "utf8"));
          writeAnswer(work, ticket.id, { data, provider: "t", model: "t" });
        }
      }
      throw new Error("still waiting");
    });
  } finally {
    if (before === undefined) delete process.env.VEDEE_LLM;
    else process.env.VEDEE_LLM = before;
  }
};

test("own-form asks for a world, declares it as the project's scene, and holds the render until its code is written", async () => {
  const { ws, dir } = project();
  const { result, asked } = await drive(ws, dir, inWorld());
  assert.ok(!result.problems.some((p) => /own-form|unknown scene type|scene-share/.test(p)), result.problems.join("\n"));
  assert.match(asked.user, /The video's own form/);
  assert.deepEqual(readWorld(dir), world);
  const catalog = JSON.parse(fs.readFileSync(path.join(dir, "catalog.json"), "utf8"));
  assert.deepEqual(catalog.scenes["tide-table"].props.properties.part.enum, ["rise"]);
  const sb = JSON.parse(fs.readFileSync(path.join(dir, "6-storyboard.json"), "utf8"));
  assert.ok(sb.scenes.every((sc) => sc.motion === "none"), "the world has its own camera");
  assert.match(worldNotBuilt(dir)[0], /form-built/);
  fs.mkdirSync(path.join(dir, "scenes"));
  fs.writeFileSync(path.join(dir, "scenes", "tide-table.tsx"), "export const TideTable = () => null;\n");
  assert.equal(worldNotBuilt(dir).length, 1, "not registered yet");
  fs.writeFileSync(path.join(dir, "index.tsx"), 'import { TideTable } from "./scenes/tide-table";\n');
  assert.deepEqual(worldNotBuilt(dir), []);
});

test("own-form: a storyboard of ready-made scenes alone is returned", async () => {
  const { ws, dir } = project();
  const { result } = await drive(ws, dir, { ...fixture("storyboard"), world });
  assert.ok(result.problems.some((p) => p.includes("[check own-form]")));
});

test("own-form is only for projects of form own that have no hand-made scene", async () => {
  for (const form of [null, "catalog"]) assert.equal(wantsWorld(project(form).dir), false);
  const { ws, dir } = project(null);
  const { result, asked } = await drive(ws, dir, fixture("storyboard"));
  assert.deepEqual(result.problems, []);
  assert.doesNotMatch(asked.user, /The video's own form/);
  const hand = project().dir;
  fs.writeFileSync(path.join(hand, "catalog.json"), JSON.stringify({ scenes: { alley: {} } }));
  assert.equal(wantsWorld(hand), false);
});

test("own-form: the world is new to the channel, its parts are used, and it carries at least half of the video", () => {
  const scene = (type, part) => ({ type, props: { part } });
  const ok = [scene("tide-table", "rise"), scene("stat")];
  assert.deepEqual(checkOwnForm(world, ok), []);
  const bad = (w, scenes, opts) => assert.ok(checkOwnForm(w, scenes, opts).some((p) => p.includes("[check own-form]")));
  bad(null, ok);
  bad(world, [scene("tide-table", "rise"), scene("stat"), scene("stat")]);
  bad(world, ok, { earlier: [{ id: "2026-01-x", name: "tide-table", idea: "" }] });
  bad(world, ok, { taken: new Set(["tide-table"]) });
  bad({ ...world, parts: [...world.parts, { id: "fall", does: "x" }] }, ok);
  bad({ ...world, parts: [{ id: "part-1", does: "x" }] }, ok);
  assert.deepEqual(checkOwnForm({ ...world, parts: [...world.parts, { id: "fall", does: "x" }] }, ok, { built: true }), []);
});

test("scene-share leaves the video's own scenes out: one world may carry the whole video", () => {
  const scenes = Array.from({ length: 12 }, () => ({ type: "tide-table" }));
  assert.equal(checkSceneShare(scenes).length, 1);
  assert.deepEqual(checkSceneShare(scenes, undefined, new Set(["tide-table"])), []);
});
