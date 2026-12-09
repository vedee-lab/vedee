// Editorial recipes (ADR 0019): the recipe file is well formed, an angle without a recipe is told the old way, the
// scene-share check blocks a video that is one template, and the channel's recent videos are read for the prompts.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, URL } from "node:url";
import { describe, test } from "node:test";
import { DEFAULT_RECIPE, RECIPES, SCENE_SHARE_MAX, checkSceneShare, recentNote, recentVideos, recipeId, recipeOf } from "../pipeline/recipes.mjs";
import { checkOf } from "../pipeline/phases.mjs";

const SCENES = Object.keys(JSON.parse(fs.readFileSync(fileURLToPath(new URL("../pipeline/scene-catalog.json", import.meta.url)), "utf8")).scenes);
const of = (types) => types.map((type, i) => ({ id: `s${i}`, type }));

describe("recipes", () => {
  test("every recipe is complete and names real scene types", () => {
    assert.ok(RECIPES[DEFAULT_RECIPE]);
    assert.ok(Object.keys(RECIPES).length >= 4);
    for (const [id, r] of Object.entries(RECIPES)) {
      assert.match(id, /^[a-z]+(-[a-z]+)*$/);
      for (const k of ["name", "when", "script", "hook"]) assert.ok(r[k], `${id}.${k}`);
      assert.ok(r.chapters[0] >= 3 && r.chapters[0] <= r.chapters[1], `${id}.chapters`);
      for (const t of [...r.scenes.prefer, ...r.scenes.avoid]) assert.ok(SCENES.includes(t), `${id}: scene type ${t}`);
    }
  });
  test("an angle with no recipe, or an unknown one, is told the old way", () => {
    assert.equal(recipeId({}), DEFAULT_RECIPE);
    assert.equal(recipeId({ recipe: "nope" }), DEFAULT_RECIPE);
    assert.equal(recipeId({ recipe: "countdown" }), "countdown");
    assert.equal(recipeOf(undefined), RECIPES[DEFAULT_RECIPE]);
  });
});

describe("scene-share", () => {
  test("a video that is one template fails", () => {
    const p = checkSceneShare(of(["stamp", "stamp", "stamp", "stamp", "stamp", "lineup", "versus", "stat", "callouts", "poll"]));
    assert.equal(p.length, 1);
    assert.equal(checkOf(p[0]), "scene-share");
    assert.match(p[0], /5 of 10 scenes are stamp; at most 4 \(40%\)/);
  });
  test("a varied video, spot (its own check) and short videos pass", () => {
    assert.deepEqual(checkSceneShare(of(["stamp", "stamp", "stamp", "stamp", "lineup", "versus", "stat", "callouts", "poll", "spot"])), []);
    assert.deepEqual(checkSceneShare(of(["stamp", "stamp", "stamp", "stamp", "stamp", "stamp", "versus"])), []);
    assert.deepEqual(checkSceneShare(of(["spot", "spot", "spot", "spot", "spot", "spot", "spot", "spot", "spot", "spot"])), []);
    assert.equal(SCENE_SHARE_MAX, 0.4);
  });
});

describe("recentVideos", () => {
  test("reads the recipe and scene mix of the channel's earlier projects, not this one or other channels", () => {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-recipes-"));
    const make = (id, channel, recipe, types) => {
      const dir = path.join(ws, "projects", id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify({ channel, decisions: { angle: "a1" } }));
      fs.writeFileSync(path.join(dir, "2-angles.json"), JSON.stringify({ angles: [{ id: "a1", ...(recipe ? { recipe } : {}) }] }));
      fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify({ scenes: of(types) }));
    };
    make("2026-12-a", "x", null, ["stamp", "stamp", "spot"]);
    make("2026-12-b", "x", "countdown", ["stat", "spot"]);
    make("2026-12-c", "y", "compare", ["versus"]);
    make("2026-12-d", "x", "compare", ["versus"]);
    const recent = recentVideos(ws, "x", "2026-12-d");
    assert.deepEqual(recent.map((v) => [v.id, v.recipe]), [["2026-12-a", "qa"], ["2026-12-b", "countdown"]]);
    assert.deepEqual(recent[0].mix, { stamp: 2, spot: 1 });
    assert.match(recentNote(recent), /2026-12-a: recipe qa; scenes stamp 2, spot 1/);
    assert.equal(recentNote([]), "");
  });
});
