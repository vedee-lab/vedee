// P0 (roadmap; docs/animation.md, "Chạy thử", S2): a project's own catalog, projects/<id>/catalog.json, adds scenes
// and art one video needs (a tableau it pilots) without touching core or the channel. It only adds names; the map's
// names stay core's (check "core-map", laws L-001 and L-002). node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadCatalog, projectCatalogProblems } from "../pipeline/catalog.mjs";
import { checkOf, checkStoryboard } from "../pipeline/phases.mjs";

const TABLEAU = { use: "a staged picture of several drawn props", props: { type: "object", additionalProperties: false, required: ["props"], properties: { props: { type: "array", minItems: 1, items: { type: "string" } } } } };

/** A workspace with a channel (its catalog optional) and one project with the given catalog. */
const workspace = ({ channel = null, project = null } = {}) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-p0-"));
  fs.mkdirSync(path.join(ws, "channels", "demo"), { recursive: true });
  fs.mkdirSync(path.join(ws, "projects", "2026-11-thu"), { recursive: true });
  if (channel) fs.writeFileSync(path.join(ws, "channels", "demo", "catalog.json"), JSON.stringify(channel));
  if (project) fs.writeFileSync(path.join(ws, "projects", "2026-11-thu", "catalog.json"), JSON.stringify(project));
  return ws;
};

test("a project's new scene and art join the catalog for that project only", () => {
  const ws = workspace({ project: { scenes: { tableau: TABLEAU }, art: { "tableau-table": "a low wooden table" } } });
  const own = loadCatalog(ws, "demo", "2026-11-thu");
  assert.deepEqual(own.scenes.tableau, TABLEAU);
  assert.equal(own.art["tableau-table"], "a low wooden table");
  assert.ok(own.scenes.spot, "core's scenes are still there");
  assert.equal(loadCatalog(ws, "demo").scenes.tableau, undefined, "without a project id, no project's catalog");
  assert.deepEqual(projectCatalogProblems(ws, "demo", "2026-11-thu"), []);
});

test("no project catalog, no change", () => {
  const ws = workspace();
  assert.deepEqual(loadCatalog(ws, "demo", "2026-11-thu"), loadCatalog(ws, "demo"));
  assert.deepEqual(projectCatalogProblems(ws, "demo", "2026-11-thu"), []);
});

test("the map's names are refused and stay core's (check core-map)", () => {
  const ws = workspace({ project: { scenes: { map: { use: "my own map", props: {} } }, art: { vietnam: "bare outline" } } });
  const core = loadCatalog(ws, "demo");
  const own = loadCatalog(ws, "demo", "2026-11-thu");
  assert.deepEqual(own.scenes.map, core.scenes.map);
  assert.equal(own.art.vietnam, core.art.vietnam);
  const p = projectCatalogProblems(ws, "demo", "2026-11-thu");
  assert.equal(p.length, 2);
  for (const x of p) assert.equal(checkOf(x), "core-map");
  assert.match(p.join("\n"), /scene "map" would replace core's map of Vietnam \[law L-001\]/);
});

test("a name core or the channel uses is refused: a project adds, never redefines", () => {
  const ws = workspace({ channel: { scenes: { "my-scene": TABLEAU }, art: {} }, project: { scenes: { spot: TABLEAU, "my-scene": { ...TABLEAU, use: "mine" } }, art: {} } });
  const own = loadCatalog(ws, "demo", "2026-11-thu");
  assert.notDeepEqual(own.scenes.spot, TABLEAU, "core's spot stays");
  assert.deepEqual(own.scenes["my-scene"], TABLEAU, "the channel's scene stays");
  const p = projectCatalogProblems(ws, "demo", "2026-11-thu");
  assert.match(p.join("\n"), /scene "spot" is core's/);
  assert.match(p.join("\n"), /scene "my-scene" is the channel's/);
});

test("S2: a tableau's props are checked against the project's schema, and strict mode accepts the type", () => {
  const ws = workspace({ project: { scenes: { tableau: TABLEAU }, art: {} } });
  const catalog = loadCatalog(ws, "demo", "2026-11-thu");
  const script = { chapters: [{ id: "c1", beats: [{ id: "b1", text: "Một bàn cỗ.", claimIds: [] }] }] };
  const validate = (schema, props) => (Array.isArray(props.props) && props.props.length ? [] : ["/props must be a non-empty array"]);
  const problems = (props) => checkStoryboard({ scenes: [{ id: "c1-s1", type: "tableau", beats: ["b1"], props }] }, script, catalog, validate, { strictTypes: true });
  assert.ok(!problems({ props: ["bowl"] }).some((p) => p.includes("unknown scene type")));
  assert.match(problems({ props: [] }).join(), /scene c1-s1 \(tableau\): props\/props must be a non-empty array/);
});
