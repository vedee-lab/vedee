// The names of Hoàng Sa and Trường Sa (law L-001) must read as the archipelagos' names: each sits clear of the
// mainland, next to its own dots. On 27/11/2026 "Hoàng Sa" ran into the central coast of the vietnam emblem.
// geometry.ts is transpiled here so the test checks the renderer's own numbers.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ts = createRequire(path.join(ROOT, "package.json"))("typescript");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-vietnam-"));
const load = async (name) => {
  // Each module of the folder is transpiled beside the others, with its imports pointing at the .mjs files.
  for (const f of fs.readdirSync(path.join(ROOT, "core/renderer/vietnam")).filter((f) => /^(geometry|labels|place|vietnam-geo|islets-geo)\.ts$/.test(f))) {
    const source = fs.readFileSync(path.join(ROOT, "core/renderer/vietnam", f), "utf8");
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    fs.writeFileSync(path.join(tmp, f.replace(/\.ts$/, ".mjs")), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
  }
  return import(pathToFileURL(path.join(tmp, `${name}.mjs`)).href);
};
const { ARCHIPELAGOS, archipelagoLabel, makeProjection } = await load("geometry");
const { VIETNAM_POLYGONS } = await load("vietnam-geo");

// Where VietnamShape draws names: the shared emblem (art.tsx) and the map scene (MapScene.tsx).
const USES = [
  { where: "vietnam emblem", box: { x: -350, y: -380, w: 700, h: 760 }, fontSize: 50, dotRadius: 11, strokeWidth: 5 },
  { where: "map scene", box: { x: 90, y: 230, w: 900, h: 960 }, fontSize: 30, dotRadius: 5, strokeWidth: 4 },
];

// A generous box for a bold name: wider and taller than the text, so passing here means clear on screen.
const textBox = ({ x, y }, name, fontSize) => {
  const w = fontSize * 0.62 * name.length;
  return { x0: x - w / 2, x1: x + w / 2, y0: y - fontSize * 0.85, y1: y + fontSize * 0.3 };
};
const distance = (b, [px, py]) => Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.y0 - py, 0, py - b.y1));
// The coast as a dense run of points: each edge of the outline sampled every pixel or so.
const coast = (proj) =>
  VIETNAM_POLYGONS.flatMap((poly) =>
    poly.flatMap(([lon, lat], i) => {
      const [x0, y0] = proj(lon, lat);
      const [x1, y1] = proj(...poly[(i + 1) % poly.length]);
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      return Array.from({ length: n }, (_, k) => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }),
  );

for (const use of USES) {
  const proj = makeProjection("vietnam", use.box);
  const land = coast(proj);
  for (const a of ARCHIPELAGOS) {
    const box = textBox(archipelagoLabel(a, proj, use.dotRadius, use.fontSize), a.name, use.fontSize);
    const dots = a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy));
    test(`${use.where}: "${a.name}" stays clear of the mainland`, () => {
      const nearest = Math.min(...land.map((p) => distance(box, p)));
      assert.ok(nearest >= use.strokeWidth + use.fontSize * 0.4, `${Math.round(nearest)} px from the coast`);
    });
    test(`${use.where}: "${a.name}" sits next to its own dots, not on them`, () => {
      const gaps = dots.map((p) => distance(box, p) - use.dotRadius);
      assert.ok(Math.min(...gaps) >= 0, "the name covers a dot");
      assert.ok(Math.min(...gaps) <= use.fontSize, `${Math.round(Math.min(...gaps))} px from its dots`);
      const own = Math.min(...gaps);
      const coastGap = Math.min(...land.map((p) => distance(box, p)));
      assert.ok(own < coastGap, "the name is nearer the mainland than its own islands");
    });
  }
}

// Marker names (labels.ts): each name takes a free place near its pin; before, they stood 150 px left of the pin
// whatever was there, and the names of pins close together covered one another (29/11/2026:
// "Phú Quốc", "Phan Thiết", "Cà Ná" on the map of the whole country).
const { chipBox, placeMarkerLabels, tetherEnd, segmentHitsBox, outOfPin } = await load("labels");
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const PLACES = [
  { text: "Phú Quốc", lon: 103.96, lat: 10.23 },
  { text: "Cát Hải", lon: 106.93, lat: 20.79 },
  { text: "Cà Ná", lon: 108.88, lat: 11.34 },
  { text: "Phan Thiết", lon: 108.1, lat: 10.93 },
];
// The map icons of the same scene: a name must not cover them either.
const ICONS = [
  { lon: 103.4, lat: 9.3 },
  { lon: 107.9, lat: 20.1 },
];
test("map: names of pins close together do not cover one another, the pins or the archipelagos", () => {
  const proj = makeProjection("vietnam", { x: 90, y: 230, w: 900, h: 960 });
  const pins = PLACES.map((p) => {
    const [x, y] = proj(p.lon, p.lat);
    return { x, y, text: p.text };
  });
  const sea = ARCHIPELAGOS.flatMap((a) => a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy)).map(([x, y]) => ({ x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 })));
  const icons = ICONS.map((ic) => {
    const [x, y] = proj(ic.lon, ic.lat);
    return { x0: x - 55, y0: y - 55, x1: x + 55, y1: y + 55 };
  });
  const out = placeMarkerLabels(pins, 40, [...sea, ...icons]);
  const boxes = out.map((o, i) => chipBox(o.x, o.y, pins[i].text, 40));
  for (let i = 0; i < boxes.length; i++) {
    assert.ok(boxes[i].x0 >= 56 && boxes[i].x1 <= 1024, `${pins[i].text} leaves the frame`);
    for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlap(boxes[i], boxes[j]), `${pins[i].text} covers ${pins[j].text}`);
    for (const s of sea) assert.ok(!overlap(boxes[i], s), `${pins[i].text} covers an island`);
    for (const ic of icons) assert.ok(!overlap(boxes[i], ic), `${pins[i].text} covers an icon`);
    for (let j = 0; j < pins.length; j++) assert.ok(!overlap(boxes[i], { x0: pins[j].x - 15, y0: pins[j].y - 15, x1: pins[j].x + 15, y1: pins[j].y + 15 }), `${pins[i].text} covers the pin of ${pins[j].text}`);
  }
});
test("map: a name with room stays where it always was", () => {
  const out = placeMarkerLabels([{ x: 600, y: 500, text: "Hà Nội" }], 40, []);
  assert.deepEqual([out[0].x, out[0].y, out[0].moved], [450, 494, false]); // a short name: 150 px left of its pin
});
test("map: the test places really clash with the old fixed place (150 px left of the pin)", () => {
  const proj = makeProjection("vietnam", { x: 90, y: 230, w: 900, h: 960 });
  const boxes = PLACES.map((p) => {
    const [x, y] = proj(p.lon, p.lat);
    return chipBox(x - 150, y - 6, p.text, 40);
  });
  const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlap(a, b)));
  assert.ok(clashes.length > 0, "no clash: the test would pass on the old layout too");
});

test("map: a long name with room stays where it always was and is not given a line to its pin", () => {
  // 8 to 10 characters used to be moved every time: the chip's edge reaches the pin's own ring.
  for (const text of ["Phan Thiết", "Hải Phòng", "Cam Ranh", "Quy Nhơn", "Nha Trang"]) {
    const out = placeMarkerLabels([{ x: 800, y: 600, text }], 40, []);
    // A long name stands a little farther out (half its width and 30 px) so that its pin shows whole.
    const half = (chipBox(0, 0, text, 40).x1 - chipBox(0, 0, text, 40).x0) / 2;
    assert.deepEqual([out[0].x, out[0].y, out[0].moved], [800 - Math.max(150, half + 30), 594, false], text);
    assert.ok(chipBox(out[0].x, out[0].y, text, 40).x1 <= 800 - 28, `${text}: its chip reaches its pin`);
  }
});
test("map: a name that has to move keeps clear of its own pin", () => {
  const pin = { x: 700, y: 600 };
  const out = placeMarkerLabels([{ ...pin, text: "Phan Thiết" }], 40, [{ x0: 500, y0: 560, x1: 700, y1: 640 }]);
  assert.equal(out[0].moved, true);
  const box = chipBox(out[0].x, out[0].y, "Phan Thiết", 40);
  assert.ok(!overlap(box, { x0: pin.x - 18, y0: pin.y - 18, x1: pin.x + 18, y1: pin.y + 18 }), "covers its own pin");
});

// The line from a moved name to its pin (MapScene.tsx) must not run through another name or pin.
const MAP_BOX = { x: 90, y: 230, w: 900, h: 960 };
const pinsOf = (places) => {
  const proj = makeProjection("vietnam", MAP_BOX);
  return places.map((p) => {
    const [x, y] = proj(p.lon, p.lat);
    return { x, y, text: p.text };
  });
};
const tethersOf = (pins, out) =>
  out.map((o, i) => (o.moved && !o.hidden ? [pins[i].x, pins[i].y, ...tetherEnd(pins[i], chipBox(o.x, o.y, pins[i].text, 40))] : null));
const faults = (pins, out) => {
  const found = [];
  const boxes = out.map((o, i) => (o.hidden ? null : chipBox(o.x, o.y, pins[i].text, 40)));
  const lines = tethersOf(pins, out);
  lines.forEach((l, i) => {
    if (!l) return;
    boxes.forEach((b, j) => b && j !== i && segmentHitsBox(l, b) && found.push(`line of ${pins[i].text} runs through the name ${pins[j].text}`));
    pins.forEach((q, j) => j !== i && segmentHitsBox(outOfPin(l), { x0: q.x - 15, y0: q.y - 15, x1: q.x + 15, y1: q.y + 15 }) && found.push(`line of ${pins[i].text} runs through the pin of ${q.text}`));
  });
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, k) => a && b && overlap(a, b) && found.push(`${pins[i].text} covers ${pins[i + 1 + k].text}`)));
  return found;
};
// The south-central coast, where the names crowd (Cà Ná and Phan Thiết, issue 154 point 2).
const COAST = [
  { text: "Cà Ná", lon: 108.88, lat: 11.34 },
  { text: "Phan Thiết", lon: 108.1, lat: 10.93 },
  { text: "Mũi Né", lon: 108.29, lat: 10.93 },
  { text: "Phan Rang", lon: 109.0, lat: 11.56 },
  { text: "Cam Ranh", lon: 109.2, lat: 11.92 },
  { text: "Vũng Tàu", lon: 107.08, lat: 10.35 },
  { text: "Phú Quốc", lon: 103.96, lat: 10.23 },
];
test("map: the line of a moved name runs through no other name or pin", () => {
  for (const places of [PLACES, COAST, COAST.slice(0, 4), [...PLACES, ...COAST.slice(2)]]) {
    const pins = pinsOf(places);
    assert.deepEqual(faults(pins, placeMarkerLabels(pins, 40, [])), [], places.map((p) => p.text).join(", "));
  }
});
test("map: a crowded map (6 pins within 120 px) has no two names on one another", () => {
  const pins = [0, 1, 2, 3, 4, 5].map((k) => ({ x: 540 + (k % 3) * 40, y: 700 + Math.floor(k / 3) * 50, text: ["Cà Ná", "Phan Thiết", "Mũi Né", "Phan Rang", "Cam Ranh", "Vũng Tàu"][k] }));
  const out = placeMarkerLabels(pins, 40, []);
  assert.deepEqual(faults(pins, out), []);
  assert.equal(out.filter((o) => o.hidden).length, 0, "every name still has a place");
});
test("map: when there is no room left a name is left out, never drawn on another", () => {
  // A frame one chip high: "Cà Ná" fits left of its pin, "Phan Thiết" fits nowhere without covering a pin or a chip.
  const frame = { x0: 330, y0: 600, x1: 760, y1: 700 };
  const pins = [
    { x: 560, y: 650, text: "Cà Ná" },
    { x: 580, y: 650, text: "Phan Thiết" },
  ];
  const out = placeMarkerLabels(pins, 40, [], frame);
  assert.equal(out.filter((o) => o.hidden).length, 1);
  assert.deepEqual(faults(pins, out), []);
  assert.equal(out[0].hidden ?? false, false, "the first name keeps its place");
});
