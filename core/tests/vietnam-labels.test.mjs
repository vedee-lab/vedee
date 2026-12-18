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
const { chipBox, placeMarkerLabels } = await load("labels");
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
    assert.ok(boxes[i].x0 >= 56 && boxes[i].x1 <= 980, `${pins[i].text} leaves the frame`);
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

// #169 (review of #167): on the map of the whole country with its test pins (PLACES) every name is placed, and every
// name stands inside the frame across and down, above the caption band, so a later change cannot silently lose or push
// out a name of the country's map. Added; the assertions above stay as they were.
test("map: every name of the country's pins is placed, inside the frame across and down, above the captions", () => {
  const proj = makeProjection("vietnam", { x: 90, y: 230, w: 900, h: 960 });
  const pins = PLACES.map((p) => {
    const [x, y] = proj(p.lon, p.lat);
    return { x, y, text: p.text };
  });
  const sea = ARCHIPELAGOS.flatMap((a) => a.dots.map(([dx, dy]) => proj(a.lon + dx, a.lat + dy)).map(([x, y]) => ({ x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 })));
  const out = placeMarkerLabels(pins, 40, sea);
  assert.equal(out.length, pins.length, "a name was left out");
  out.forEach((o, i) => {
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `${pins[i].text} has no place`);
    const b = chipBox(o.x, o.y, pins[i].text, 40);
    assert.ok(b.x0 >= 56 && b.x1 <= 980, `${pins[i].text} leaves the frame across (${Math.round(b.x0)} to ${Math.round(b.x1)})`);
    assert.ok(b.y0 >= 200 && b.y1 <= 1190, `${pins[i].text} leaves the frame down (${Math.round(b.y0)} to ${Math.round(b.y1)}); the captions start at 1190`);
  });
});

// #169 (review of #167): two name-to-pin lines do not cross when a place keeps them apart. A seeded sweep of three
// close pins; without the rule 2 of 60 sets cross. A crowded corner can still leave no place (names go in order,
// a later one gives way), so this is a guarantee of the placer's choice, not of every input.
const { leaderSegment, segmentsCross } = await load("labels");
test("map: segmentsCross sees a crossing and a clear pair", () => {
  assert.ok(segmentsCross({ x1: 0, y1: 0, x2: 10, y2: 10 }, { x1: 0, y1: 10, x2: 10, y2: 0 }));
  assert.ok(!segmentsCross({ x1: 0, y1: 0, x2: 10, y2: 0 }, { x1: 0, y1: 5, x2: 10, y2: 5 }));
});
test("map: no two lines from a pin to its moved name cross (three pins within 160 px)", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let crossed = 0;
  for (let round = 0; round < 60; round++) {
    const n = 3;
    const cx = 300 + rnd() * 400;
    const cy = 500 + rnd() * 400;
    const pins = Array.from({ length: n }, (_, i) => ({ x: cx + (rnd() - 0.5) * 200, y: cy + (rnd() - 0.5) * 200, text: ["Phan Thiết", "Cà Ná", "Phú Quốc", "Hà Tiên", "Cam Ranh", "Mũi Né"][i] }));
    const out = placeMarkerLabels(pins, 40, []);
    const segs = out.map((o, i) => leaderSegment(pins[i], o, pins[i].text, 40)).filter(Boolean);
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (segmentsCross(segs[i], segs[j])) crossed++;
  }
  assert.equal(crossed, 0, `${crossed} crossing lines`);
});

// #175: a label keeps clear of the buttons down the right edge. The map's default frame is the frame's label margins.
test("map: the names' default frame is the label margins of frame.ts (right: clear of the app's buttons)", async () => {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(ROOT, "core/renderer/frame.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(tmp, "frame.mjs"), outputText);
  const { LABEL_MARGIN, FRAME } = await import(pathToFileURL(path.join(tmp, "frame.mjs")).href);
  assert.ok(LABEL_MARGIN.right >= 96, "the right margin is narrower than the app's buttons");
  const out = placeMarkerLabels([{ x: 960, y: 600, text: "Cà Mau" }], 40, []);
  const b = chipBox(out[0].x, out[0].y, "Cà Mau", 40);
  assert.ok(b.x0 >= LABEL_MARGIN.left && b.x1 <= FRAME.width - LABEL_MARGIN.right, `a name near the right edge stands at ${Math.round(b.x0)} to ${Math.round(b.x1)}`);
});
