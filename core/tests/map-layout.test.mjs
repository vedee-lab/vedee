// The map scene's layout (core/renderer/vietnam/place.ts, labels.ts): nothing of it covers an island, an icon stands on
// the sea, a pin always shows. Two map scenes of a channel video came back from the director twice (29/11/2026): a name over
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
for (const f of fs.readdirSync(dir).filter((f) => /^(geometry|labels|place|vietnam-geo|islets-geo)\.ts$/.test(f))) {
  const source = fs.readFileSync(path.join(dir, f), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(tmp, f.replace(/\.ts$/, ".mjs")), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
}
const load = (n) => import(pathToFileURL(path.join(tmp, `${n}.mjs`)).href);
const { makeProjection, viewBounds, ARCHIPELAGOS, FAR_ISLANDS, SEA_NAME, seaLabel, DOT_RADIUS } = await load("geometry");
const { chipBox, leaderSegment, segmentHitsBox } = await load("labels");
const { layoutMap, makeTerrain, droppedIcons, coreBoxes, routeBow, segmentClear, ICON_HALF } = await load("place");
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
  const bans = coreBoxes(proj);
  const names = L.labels.map((l, i) => chipBox(l.x, l.y, markers[i].name, 40));
  names.forEach((b, i) => {
    if (terrain.island(b)) out.push(`the name ${markers[i].name} covers an island`);
    if (bans.some((o) => overlap(b, o))) out.push(`the name ${markers[i].name} covers an archipelago or the sea's name`);
    L.pins.forEach((p, j) => overlap(b, pinBox(p)) && out.push(`the name ${markers[i].name} covers the pin of ${markers[j].name}`));
    names.forEach((c, j) => j > i && overlap(b, c) && out.push(`${markers[i].name} and ${markers[j].name} cover one another`));
    L.icons.forEach((ic, j) => ic.shrink && overlap(b, iconBox(ic)) && out.push(`the name ${markers[i].name} covers icon ${j}`));
  });
  // Issue #154: a line from a pin to its moved name passes through no other name and no other pin.
  // Pins within 40 px of one another (nearly one dot), or four wide names crowded into one corner, can leave a line no
  // way out; the sweep holds the line rule for up to three pins, and the dedicated cases for close pins with room.
  const spread = markers.length <= 3 && L.pins.every((p, i) => L.pins.every((q, j) => i === j || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 40));
  if (spread) L.labels.forEach((l, i) => {
    const seg = leaderSegment({ x: L.pins[i][0], y: L.pins[i][1] }, l, markers[i].name, 40);
    if (!seg) return;
    names.forEach((b, j) => j !== i && segmentHitsBox(seg, b) && out.push(`the line of ${markers[i].name} crosses the name ${markers[j].name}`));
    L.pins.forEach((p, j) => j !== i && Math.hypot(p[0] - L.pins[i][0], p[1] - L.pins[i][1]) >= 36 && segmentHitsBox(seg, pinBox(p)) && out.push(`the line of ${markers[i].name} crosses the pin of ${markers[j].name}`));
  });
  L.icons.forEach((ic, i) => {
    if (!ic.shrink) return; // not drawn: nothing to cover
    const b = iconBox(ic);
    if (terrain.land(b)) out.push(`icon ${i} stands on land`);
    if (bans.some((o) => overlap(b, o))) out.push(`icon ${i} covers an archipelago or the sea's name`);
    if (ic.tether && !segmentClear(ic.at, [ic.x, ic.y], terrain, bans, [ic.at])) out.push(`the tether of icon ${i} crosses an island or an archipelago`);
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

test("map layout: a scene of four pins and two icons covers no island, no pin, stands icons on the sea", () => {
  assert.deepEqual(faults(layoutMap(proj, MARKERS, ICONS), MARKERS), []);
});
// Issue #154: close coastal pins (Cà Ná and Phan Thiết are about 100 km apart) used to stack their names, and a line
// from one pin ran behind the other's name.
const CLOSE = [
  { name: "Cà Ná", lon: 108.88, lat: 11.35 },
  { name: "Phan Thiết", lon: 108.1, lat: 10.93 },
  { name: "Phú Quý", lon: 108.93, lat: 10.52 },
];
test("map layout: the close coastal pins are close (about 45 px apart, so the line check applies to them)", () => {
  const L = layoutMap(proj, CLOSE, []);
  const d = (i, j) => Math.hypot(L.pins[i][0] - L.pins[j][0], L.pins[i][1] - L.pins[j][1]);
  assert.ok(Math.min(d(0, 1), d(0, 2), d(1, 2)) >= 40 && Math.max(d(0, 1), d(0, 2), d(1, 2)) < 100, `${d(0, 1)} ${d(0, 2)} ${d(1, 2)}`);
});
test("map layout: close coastal pins keep names apart and no line crosses another name or pin", () => {
  for (const order of [CLOSE, [...CLOSE].reverse(), [CLOSE[1], CLOSE[2], CLOSE[0]]]) assert.deepEqual(faults(layoutMap(proj, order, []), order), []);
});
test("map layout: a line is drawn exactly when the name moved, from its pin to its chip", () => {
  const seg = leaderSegment({ x: 500, y: 500 }, { x: 300, y: 450, moved: true }, "Cà Ná", 40);
  assert.equal(seg.x1, 500);
  assert.ok(seg.x2 < 500);
  assert.equal(leaderSegment({ x: 500, y: 500 }, { x: 300, y: 450, moved: false }, "Cà Ná", 40), null);
  assert.ok(segmentHitsBox({ x1: 0, y1: 0, x2: 100, y2: 100 }, { x0: 40, y0: 40, x1: 60, y1: 60 }));
  assert.ok(!segmentHitsBox({ x1: 0, y1: 0, x2: 100, y2: 0 }, { x0: 40, y0: 40, x1: 60, y1: 60 }));
});
test("map layout: the same pins, no icon", () => {
  assert.deepEqual(faults(layoutMap(proj, MARKERS, []), MARKERS), []);
});
test("map layout: an icon whose coordinates are on land moves to the sea and keeps a tether when far", () => {
  const L = layoutMap(proj, [], [{ lon: 105.2, lat: 9.4 }]); // Cà Mau
  assert.ok(L.icons[0].moved);
  assert.deepEqual(faults(L, []), []);
});
test("map layout: an icon with room stays exactly on its coordinates", () => {
  const L = layoutMap(proj, [], [{ lon: 111, lat: 20 }]);
  assert.deepEqual([L.icons[0].moved, L.icons[0].tether], [false, false]);
  assert.deepEqual([L.icons[0].x, L.icons[0].y], proj(111, 20));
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
  const pure = ({ labels, icons, pins }) => ({ labels, icons, pins });
  assert.deepEqual(pure(layoutMap(proj, MARKERS, ICONS)), pure(layoutMap(proj, MARKERS, ICONS)));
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
    const icons = Array.from({ length: Math.floor(rnd() * 4) }, () => ({ lon: pick(100.8, 117.5), lat: pick(6.2, 23.8) }));
    const f = faults(layoutMap(proj, markers, icons), markers);
    if (f.length) bad.push(`${JSON.stringify({ markers, icons })}: ${f[0]}`);
  }
  assert.equal(bad.length, 0, `${bad.length} of 3000 maps break a guarantee: ${bad.join("\n")}`);
});
test("map layout: there are islands among the outlines (a changed outline file would make the test empty)", () => {
  assert.ok(VIETNAM_POLYGONS.length >= 3);
});

// Sovereignty (core-map, L-001): the islands and archipelagos that must be in the picture. Each has a place in the
// outline or among the dots, inside the view of the whole country. Adding to the picture is free; removing one fails here.
const REQUIRED_ISLANDS = ["Bạch Long Vĩ", "Cô Tô", "Cồn Cỏ", "Lý Sơn", "Phú Quý", "Thổ Chu", "Hòn Khoai"];
const VIEW = viewBounds("vietnam");
const inView = ([lon, lat]) => lon >= VIEW.lon[0] && lon <= VIEW.lon[1] && lat >= VIEW.lat[0] && lat <= VIEW.lat[1];
test("sovereignty: every far island is in the picture, inside the view of the whole country", () => {
  for (const n of REQUIRED_ISLANDS) {
    const f = FAR_ISLANDS.find((i) => i.name === n);
    assert.ok(f, `${n} is missing`);
    assert.ok(inView([f.lon, f.lat]), `${n} is outside the view`);
    assert.ok(f.source, `${n} has no source`);
    const [x, y] = proj(f.lon, f.lat);
    assert.ok(terrain.island({ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 }), `${n} is not land to the layout`);
  }
});
test("sovereignty: the big islands are outlines (Phú Quốc, Côn Đảo, Cát Bà)", () => {
  for (const [n, lon, lat] of [["Phú Quốc", 103.96, 10.22], ["Côn Đảo", 106.62, 8.69], ["Cát Bà", 107.0, 20.78]]) {
    const [x, y] = proj(lon, lat);
    assert.ok(terrain.island({ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 }), `${n} is not in the outline`);
  }
});
test("sovereignty: Hoàng Sa and Trường Sa are drawn from their real entities, within their real extent", () => {
  const by = Object.fromEntries(ARCHIPELAGOS.map((a) => [a.name, a]));
  const pts = (a) => a.dots.map(([dx, dy]) => [a.lon + dx, a.lat + dy]);
  assert.ok(by["Hoàng Sa"] && by["Trường Sa"], "an archipelago is missing, or its name is not Vietnamese");
  assert.ok(by["Hoàng Sa"].dots.length >= 15 && by["Trường Sa"].dots.length >= 20, "too few entities");
  for (const a of Object.values(by)) assert.ok(pts(a).every(inView), `${a.name} has an entity outside the view`);
  const ext = (a, i) => [Math.min(...pts(a).map((p) => p[i])), Math.max(...pts(a).map((p) => p[i]))];
  const [hl0, hl1] = ext(by["Hoàng Sa"], 0);
  const [hb0, hb1] = ext(by["Hoàng Sa"], 1);
  assert.ok(hl0 < 111.3 && hl1 > 112.2 && hb0 < 15.9 && hb1 > 16.9, `Hoàng Sa spans ${hl0}–${hl1}E ${hb0}–${hb1}N`);
  const [tl0, tl1] = ext(by["Trường Sa"], 0);
  const [tb0, tb1] = ext(by["Trường Sa"], 1);
  assert.ok(tl0 < 112.2 && tl1 > 115.5 && tb0 < 8 && tb1 > 11.3, `Trường Sa spans ${tl0}–${tl1}E ${tb0}–${tb1}N`);
});
test("sovereignty: the sea is Biển Đông, nowhere South China Sea", () => {
  assert.equal(SEA_NAME.text, "Biển Đông");
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? e.name !== "node_modules" && walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
  walk(path.join(ROOT, "core"));
  for (const f of files.filter((f) => !f.includes(`${path.sep}tests${path.sep}`) && /\.(ts|tsx|mjs|json|md)$/.test(f))) assert.ok(!/south china sea|bi[eê]n nam trung hoa/i.test(fs.readFileSync(f, "utf8")), `${path.relative(ROOT, f)} names the sea otherwise`);
  const { box } = seaLabel(proj, 30);
  assert.ok(!terrain.land(box), "the sea's name stands on land");
  assert.ok(coreBoxes(proj).some((b) => b.x0 === box.x0 && b.y1 === box.y1), "the sea's name is not in the no-cover layer");
});
test("sovereignty: the no-cover layer holds every entity of both archipelagos", () => {
  const bans = coreBoxes(proj);
  for (const a of ARCHIPELAGOS) for (const [dx, dy] of a.dots) {
    const [x, y] = proj(a.lon + dx, a.lat + dy);
    assert.ok(bans.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1), `${a.name}: a dot is outside the layer`);
  }
});
test("sovereignty: a route keeps off the islands and the no-cover layer, and bows 300 px east when it has room", () => {
  const bans = coreBoxes(proj);
  const pins = MARKERS.map((m) => proj(m.lon, m.lat));
  const bow = (a, b) => routeBow(a, b, terrain, bans);
  for (const [i, a] of pins.entries()) for (const [j, b] of pins.entries()) {
    if (i === j) continue;
    const w = bow(a, b);
    const c = [(a[0] + b[0]) / 2 + w, (a[1] + b[1]) / 2];
    const pt = (t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
    for (let k = 0; k < 32; k++) assert.ok(segmentClear(pt(k / 32), pt((k + 1) / 32), terrain, bans, [a, b]), `route ${MARKERS[i].name} → ${MARKERS[j].name} runs over an island or an archipelago (bow ${w})`);
  }
  // Open sea: the old bow, 300 px east.
  assert.equal(bow(proj(105.5, 12), proj(108.5, 14)), 300);
  // Real pairs of cities, with the bow each takes (measured, then checked above to be clear): the 300 px bow runs over the
  // Hoàng Sa box or an island, so the next one in the list is taken.
  const city = { "Hà Nội": [105.85, 21.03], "Đà Nẵng": [108.22, 16.05], "TP HCM": [106.7, 10.78], Huế: [107.59, 16.46], "Hải Phòng": [106.68, 20.86] };
  for (const [a, b, want] of [["Hà Nội", "Đà Nẵng", 120], ["Hà Nội", "TP HCM", 200], ["Huế", "TP HCM", 200], ["Đà Nẵng", "Hải Phòng", -200]]) {
    assert.equal(bow(proj(...city[a]), proj(...city[b])), want, `${a} → ${b}`);
  }
});
test("sovereignty: the picture draws no line but the outline (no dashed line, no border of the sea)", async () => {
  const React = createRequire(path.join(ROOT, "package.json"))("react");
  const { renderToStaticMarkup } = createRequire(path.join(ROOT, "package.json"))("react-dom/server");
  const cache = path.join(ROOT, "node_modules", ".cache", "vedee-sovereignty-test");
  fs.mkdirSync(cache, { recursive: true });
  for (const f of ["geometry", "vietnam-geo", "islets-geo"]) fs.copyFileSync(path.join(tmp, `${f}.mjs`), path.join(cache, `${f}.mjs`));
  const src = fs.readFileSync(path.join(dir, "VietnamMap.tsx"), "utf8");
  const { outputText } = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } });
  fs.writeFileSync(path.join(cache, "VietnamMap.mjs"), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
  const { VietnamShape } = await import(pathToFileURL(path.join(cache, "VietnamMap.mjs")).href);
  const html = renderToStaticMarkup(React.createElement(VietnamShape, { proj, fill: "#ccc", stroke: "#000", labels: { fontFamily: "x", fontSize: 30, fill: "#000" }, dotRadius: DOT_RADIUS }));
  const tags = [...html.matchAll(/<([a-z]+)[ >/]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(tags)].sort(), ["circle", "g", "path", "text"]);
  assert.equal(tags.filter((t) => t === "path").length, 1, "more than one path: the outline is the only one");
  assert.ok(!/dasharray|polyline|<line/.test(html), "a dashed or extra line is drawn");
  assert.ok(html.includes("Biển Đông") && html.includes("Hoàng Sa") && html.includes("Trường Sa"));
  assert.equal(tags.filter((t) => t === "circle").length, ARCHIPELAGOS.reduce((n, a) => n + a.dots.length, 0) + FAR_ISLANDS.length);
});

test("sovereignty: every entity of both archipelagos, every far island and the whole outline is inside the view, with room round it", () => {
  const entities = ARCHIPELAGOS.flatMap((a) => a.dots.map(([dx, dy]) => [a.lon + dx, a.lat + dy]));
  const all = [...entities, ...FAR_ISLANDS.map((f) => [f.lon, f.lat]), ...VIETNAM_POLYGONS.flat()];
  for (const p of all) assert.ok(inView(p), `${p} is outside the view of the whole country`);
  // The picture's box: no dot, no coast and no name may be closer than 12 px to its edge, nor leave the safe area.
  for (const [lon, lat] of all) {
    const [x, y] = proj(lon, lat);
    assert.ok(x >= BOX.x + 12 && x <= BOX.x + BOX.w - 12 && y >= BOX.y + 12 && y <= BOX.y + BOX.h - 12, `${lon},${lat} is at the very edge of the picture`);
  }
  for (const b of coreBoxes(proj)) assert.ok(b.x0 >= 56 && b.x1 <= 1024 && b.y0 >= 200 && b.y1 <= 1190, "a name or archipelago box leaves the safe area");
  // The south-most and east-most entities, and the margin left beyond them.
  assert.ok(Math.min(...entities.map((e) => e[1])) < 6.5 && VIEW.lat[0] <= 6.0, "Louisa Reef (6.3N) must be drawn with room under it");
  assert.ok(VIEW.lon[1] >= 117.5, "the view reaches 117.5E, the east of Trường Sa's claimed extent");
});
