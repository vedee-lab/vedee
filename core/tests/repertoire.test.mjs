// What a new video is made with (ADR 0036): the short list is what the agents are offered, an old video still finds
// everything it was made with in the full catalog, and a redo keeps what the reviewed storyboard uses.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { checkDirection, loadCatalog } from "../pipeline/phases.mjs";
import { repertoire, SCENES, TRANSITIONS } from "../pipeline/repertoire.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const catalog = loadCatalog(path.join(ROOT, "core/workspace/template"), "example");

test("the short list names scenes and transitions core has, and the full catalog keeps the rest", () => {
  for (const t of SCENES) assert.ok(t in catalog.scenes, t);
  for (const t of TRANSITIONS) assert.ok(t in catalog.transitions, t);
  for (const t of ["stamp", "tableau", "callouts", "versus"]) assert.ok(t in catalog.scenes, `${t}: an approved video still needs it`);
});

test("a new video is offered five scene types, two transitions and no effect", () => {
  const r = repertoire({ ...catalog, scenes: { ...catalog.scenes, "own-scene": { use: "the channel's own" } } });
  assert.deepEqual(Object.keys(r.scenes).sort(), [...SCENES, "own-scene"].sort(), "a scene the channel wrote stays");
  assert.deepEqual(Object.keys(r.transitions).sort(), [...TRANSITIONS].sort());
  assert.deepEqual([r.specialTransitions, r.effects], [[], {}]);
});

test("a redo keeps the types, transitions and effects the reviewed storyboard already uses, and no others", () => {
  const r = repertoire(catalog, { scenes: [{ type: "stamp", transition: "iris", effects: [{ type: "steam" }] }, { type: "open-stage" }] });
  assert.deepEqual(Object.keys(r.scenes).sort(), [...SCENES, "stamp"].sort());
  assert.deepEqual(Object.keys(r.transitions).sort(), [...TRANSITIONS, "iris"].sort());
  assert.deepEqual(r.specialTransitions, ["iris"]);
  assert.deepEqual(Object.keys(r.effects), ["steam"]);
});

test("a new direction cuts or fades, and may do so as the last video did", () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/direction.json"), "utf8"));
  const script = JSON.parse(fs.readFileSync(path.join(ROOT, "core/pipeline/test-fixtures/script.json"), "utf8"));
  const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));
  const about = (motion, ledger = []) => checkDirection({ ...d, motion: { ...d.motion, ...motion } }, repertoire(catalog), ledger, script, channel).filter((p) => /transition|motion:/i.test(p));
  assert.deepEqual(about({}), []);
  assert.match(about({ sceneTransition: "zoom" }).join(), /"zoom" is not one of cut, fade/);
  assert.deepEqual(about({}, [{ project: "old", motion: d.motion, palette: { paper: "#000000", red: "#00ff00" } }]), []);
});
