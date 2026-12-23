// Pins what only the owner may take away (roadmap, gói T0). Base laws can be added, never dropped, and a law that
// has a machine check keeps it: removing either would let a fault that once reached a video back in, quietly.
// Adding a base law or a check name passes without touching this file. A pull request that changes this file is
// merged by the owner (CLAUDE.md, "cần chủ kênh"), so a session cannot loosen the pin on its own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkNames, loadBaseLaws } from "../pipeline/phases.mjs";

/**
 * Every law before the laws v2 of 29/11/2026, with the checks each had: the twelve base laws and the template channel's
 * four. The laws were merged into nine and renumbered L-001 to L-009; each new law lists the old ids it took over in
 * `merged`. An old law may be merged, never dropped: its id must be in some law's `merged`, and that law must keep its checks.
 */
const OLD_LAWS = {
  "L-001": ["vietnam-shape", "core-map"],
  "L-002": ["no-illustrated-maps", "no-map-libraries"],
  "L-003": ["distinct-art-in-scene", "art-parts-named"],
  "L-004": ["contrast"],
  "L-005": [],
  "L-006": [],
  "L-007": [],
  "L-008": [],
  "L-009": ["caption-zone-mask"],
  "L-010": ["numbers-from-claims", "numbers-in-text"],
  "L-011": ["calm-motion"],
  "L-012": ["voice-over-music"],
  "L-013": ["font-glyphs"],
  "L-014": ["certainty-from-verdict"],
  "L-015": ["layout", "text-halo"],
  "L-016": [],
};

/** The nine base laws of the laws v2, in order: their ids are L-001 to L-009 and `group` names them. */
const GROUPS = ["sovereignty", "truth", "respect-legal", "readable", "layout", "timing", "sound", "calm-motion", "art"];

test("no base law is dropped: the nine stay, in order, and every old law is merged into one of them", () => {
  const laws = loadBaseLaws();
  assert.deepEqual(laws.slice(0, 9).map((l) => l.group), GROUPS, "a new base law goes after these nine");
  assert.deepEqual(laws.slice(0, 9).map((l) => l.id), GROUPS.map((_, i) => `L-${String(i + 1).padStart(3, "0")}`));
  const merged = new Set(laws.flatMap((l) => l.merged ?? []));
  const gone = Object.keys(OLD_LAWS).filter((id) => !merged.has(id));
  assert.deepEqual(gone, [], `old laws merged into none: ${gone.join(", ")}`);
});

test("no base law loses a machine check: the law that took over an old one keeps its checks", () => {
  for (const [old, names] of Object.entries(OLD_LAWS)) {
    const held = new Set(loadBaseLaws().filter((l) => (l.merged ?? []).includes(old)).flatMap(checkNames));
    for (const name of names) assert.ok(held.has(name), `old ${old} lost check "${name}"`);
  }
});

test("the three hard laws stay tier 1 and the tier 3 laws keep blocking through their checks", () => {
  const byGroup = new Map(loadBaseLaws().map((l) => [l.group, l]));
  for (const g of ["sovereignty", "truth", "respect-legal"]) assert.equal(byGroup.get(g).tier, 1, g);
  for (const g of ["calm-motion", "art"]) {
    assert.equal(byGroup.get(g).tier, 3, g);
    const blocks = byGroup.get(g).blocks;
    for (const name of checkNames(byGroup.get(g))) assert.equal(blocks[name], true, `${g}: check ${name} keeps blocking`);
  }
});
