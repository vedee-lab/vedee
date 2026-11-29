// The map scene's layout (core/renderer/vietnam/place.ts, labels.ts): nothing of it covers an island, an icon stands on
// the sea, a pin always shows. Nước mắm c07-s1 and outro-s3 came back from the director twice (29/11/2026): a name over
// Phú Quốc, names over the coast, an icon on Cà Mau's cape and another afloat far from its dot.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ts = createRequire(path.join(ROOT, "package.json"))("typescript");
const dir = path.join(ROOT, "core/renderer/vietnam");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-map-layout-"));
for (const f of fs.readdirSync(dir).filter((f) => /^(geometry|labels|place|vietnam-geo)\.ts$/.test(f))) {
  const source = fs.readFileSync(path.join(dir, f), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(tmp, f.replace(/\.ts$/, ".mjs")), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
}
const load = (n) => import(pathToFileURL(path.join(tmp, `${n}.mjs`)).href);
const { makeProjection } = await load("geometry");
const { chipBox } = await load("labels");
const { layoutMap, makeTerrain, droppedIcons, ICON_HALF } = await load("place");
const { VIETNAM_POLYGONS } = await load("vietnam-geo");

const BOX = { x: 90, y: 230, w: 900, h: 960 };
const proj = makeProjection("vietnam", BOX);
const terrain = makeTerrain(proj);
const MARKERS = [
  { name: "Phú Quốc", lon: 103.96, lat: 10.22 },
  { name: "Cát Hải", lon: 106.93, lat: 20.8 },
  { name: "Cà Ná", lon: 108.88, lat: 11.34 },
  { name: "Phan Thiết", lon: 108.1, lat: 10.93 },
];
const ICONS = [
  { lon: 102.7, lat: 10 },
  { lon: 107.35, lat: 20.45 },
];
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const iconBox = (p) => ({ x0: p.x - ICON_HALF * p.shrink, y0: p.y - ICON_HALF * p.shrink, x1: p.x + ICON_HALF * p.shrink, y1: p.y + ICON_HALF * p.shrink });
const pinBox = ([x, y]) => ({ x0: x - 15, y0: y - 15, x1: x + 15, y1: y + 15 });

// Everything that must hold of a layout; returns the list of faults.
const faults = (L, markers) => {
  const out = [];
  const names = L.labels.map((l, i) => chipBox(l.x, l.y, markers[i].name, 40));
  names.forEach((b, i) => {
    if (terrain.island(b)) out.push(`the name ${markers[i].name} covers an island`);
    L.pins.forEach((p, j) => overlap(b, pinBox(p)) && out.push(`the name ${markers[i].name} covers the pin of ${markers[j].name}`));
    names.forEach((c, j) => j > i && overlap(b, c) && out.push(`${markers[i].name} and ${markers[j].name} cover one another`));
    L.icons.forEach((ic, j) => ic.shrink && overlap(b, iconBox(ic)) && out.push(`the name ${markers[i].name} covers icon ${j}`));
  });
  L.icons.forEach((ic, i) => {
    if (!ic.shrink) return; // not drawn: nothing to cover
    const b = iconBox(ic);
    if (terrain.land(b)) out.push(`icon ${i} stands on land`);
    L.pins.forEach((p, j) => overlap(b, pinBox(p)) && out.push(`icon ${i} covers the pin of ${markers[j].name}`));
    L.icons.forEach((o, j) => j > i && o.shrink && overlap(b, iconBox(o)) && out.push(`icons ${i} and ${j} cover one another`));
  });
  return out;
};

test("map layout: the terrain knows the mainland from the islands", () => {
  const [x, y] = proj(103.96, 10.22); // Phú Quốc
  assert.ok(terrain.island({ x0: x - 3, y0: y - 3, x1: x + 3, y1: y + 3 }));
  const [mx, my] = proj(105.2, 9.4); // Cà Mau
  assert.ok(terrain.land({ x0: mx - 3, y0: my - 3, x1: mx + 3, y1: my + 3 }));
  assert.ok(!terrain.island({ x0: mx - 3, y0: my - 3, x1: mx + 3, y1: my + 3 }));
  const [sx, sy] = proj(111.5, 12); // the sea
  assert.ok(!terrain.land({ x0: sx - 40, y0: sy - 40, x1: sx + 40, y1: sy + 40 }));
});

test("map layout: nước mắm c07-s1 (four pins, two icons) covers no island, no pin, stands icons on the sea", () => {
  assert.deepEqual(faults(layoutMap(proj, MARKERS, ICONS), MARKERS), []);
});
test("map layout: nước mắm outro-s3 (the same pins, no icon)", () => {
  assert.deepEqual(faults(layoutMap(proj, MARKERS, []), MARKERS), []);
});
test("map layout: an icon whose coordinates are on land moves to the sea and keeps a tether when far", () => {
  const L = layoutMap(proj, [], [{ lon: 105.2, lat: 9.4 }]); // Cà Mau
  assert.ok(L.icons[0].moved);
  assert.deepEqual(faults(L, []), []);
});
test("map layout: an icon with room stays exactly on its coordinates", () => {
  const L = layoutMap(proj, [], [{ lon: 111, lat: 13 }]);
  assert.deepEqual([L.icons[0].moved, L.icons[0].tether], [false, false]);
  assert.deepEqual([L.icons[0].x, L.icons[0].y], proj(111, 13));
});
test("map layout: an icon the sea has no room for is shrunk, or left out, never left on land", () => {
  const crowded = Array.from({ length: 12 }, (_, i) => ({ lon: 111 + (i % 3) * 0.5, lat: 12 + Math.floor(i / 3) * 0.5 }));
  const L = layoutMap(proj, [], crowded);
  assert.deepEqual(faults(L, []), []);
  assert.ok(L.icons.some((ic) => ic.shrink > 0 && ic.shrink < 1) || L.icons.some((ic) => !ic.shrink), "twelve icons in one corner of the sea should not all fit at full size");
});
test("map layout: every icon left out is reported, and only those", () => {
  const crowded = Array.from({ length: 40 }, (_, i) => ({ art: `icon-${i}`, lon: 111 + (i % 3) * 0.5, lat: 12 + Math.floor(i / 3) * 0.5 }));
  const L = layoutMap(proj, [], crowded);
  const notes = droppedIcons(crowded, L.icons);
  assert.ok(notes.length >= 10, "forty icons in one corner of the sea leave some out");
  assert.equal(notes.length, L.icons.filter((ic) => !ic.shrink).length);
  L.icons.forEach((ic, i) => assert.equal(notes.some((n) => n.includes(`icon-${i} `)), !ic.shrink));
  assert.deepEqual(droppedIcons(ICONS.map((ic) => ({ art: "x", ...ic })), layoutMap(proj, MARKERS, ICONS).icons), []);
});
test("map layout: the layout is the same every time (a frame is a function of its number)", () => {
  assert.deepEqual(layoutMap(proj, MARKERS, ICONS), layoutMap(proj, MARKERS, ICONS));
});

// A seeded sweep: random pins and icons anywhere in the picture, one to four pins, up to three icons.
test("map layout: 3000 random maps (any pins, any icons) keep every guarantee", () => {
  let seed = 20261129;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pick = (a, b) => a + rnd() * (b - a);
  const NAMES = ["Hà Nội", "Phú Quốc", "Cà Mau", "Phan Thiết", "Cát Hải", "Đà Nẵng", "Cà Ná", "Côn Đảo"];
  const bad = [];
  for (let n = 0; n < 3000; n++) {
    const markers = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => ({ name: NAMES[Math.floor(rnd() * NAMES.length)], lon: pick(102.2, 109.6), lat: pick(8.6, 23.2) }));
    const icons = Array.from({ length: Math.floor(rnd() * 4) }, () => ({ lon: pick(100.8, 116), lat: pick(7.7, 23.8) }));
    const f = faults(layoutMap(proj, markers, icons), markers);
    if (f.length) bad.push(`${JSON.stringify({ markers, icons })}: ${f[0]}`);
  }
  assert.equal(bad.length, 0, `${bad.length} of 3000 maps break a guarantee: ${bad.join("\n")}`);
});
test("map layout: there are islands among the outlines (a changed outline file would make the test empty)", () => {
  assert.ok(VIETNAM_POLYGONS.length >= 3);
});
