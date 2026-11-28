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
  const source = fs.readFileSync(path.join(ROOT, "core/renderer/vietnam", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const file = path.join(tmp, `${name}.mjs`);
  fs.writeFileSync(file, outputText);
  return import(pathToFileURL(file).href);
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
