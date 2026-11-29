// Pins what only the owner may take away (roadmap, gói T0). Base laws can be added, never dropped, and a law that
// has a machine check keeps it: removing either would let a fault that once reached a video back in, quietly.
// Adding a base law or a check name passes without touching this file. Changing this file labels the pull request
// "cần chủ kênh" (.github/workflows/guard.yml), so a session cannot loosen the pin on its own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkNames, loadBaseLaws } from "../pipeline/phases.mjs";

/** Every base law on 28/11/2026. */
const BASE_LAW_IDS = ["L-001", "L-002", "L-003", "L-004", "L-009", "L-010", "L-011", "L-012", "L-013", "L-014", "L-015", "L-016"];

/**
 * Base laws merged on 29/11/2026 (laws v2, docs/laws-v2.md, owner's decision): the old id and the law that took its
 * rule and its checks. A merged law's checks must live on the law that took it.
 */
const MERGED_INTO = { "L-002": "L-001", "L-009": "L-004", "L-013": "L-004", "L-014": "L-010" };

/** The checks each base law had on 28/11/2026, under the id that holds them now. A law may gain checks; it may not lose these. */
const PINNED_CHECKS = {
  "L-001": ["vietnam-shape", "core-map", "no-illustrated-maps", "no-map-libraries"],
  "L-003": ["distinct-art-in-scene", "art-parts-named"],
  "L-004": ["contrast", "caption-zone-mask", "font-glyphs"],
  "L-010": ["numbers-from-claims", "numbers-in-text", "certainty-from-verdict"],
  "L-011": ["calm-motion"],
  "L-012": ["voice-over-music"],
  "L-015": ["layout", "text-halo"],
};

test("no base law is dropped: new ones may be added", () => {
  const ids = new Set(loadBaseLaws().map((l) => l.id));
  const gone = BASE_LAW_IDS.filter((id) => !ids.has(MERGED_INTO[id] ?? id));
  assert.deepEqual(gone, [], `base laws removed: ${gone.join(", ")}`);
});

test("no base law loses a machine check: new checks may be added", () => {
  const laws = new Map(loadBaseLaws().map((l) => [l.id, l]));
  for (const [id, names] of Object.entries(PINNED_CHECKS)) {
    const law = laws.get(id);
    assert.ok(law, `${id} is missing`);
    assert.notEqual(law.check, null, `${id} lost its check`);
    const held = checkNames(law);
    for (const name of names) assert.ok(held.includes(name), `${id} lost check "${name}"`);
  }
});

test("every base law that has a check today is pinned", () => {
  const unpinned = loadBaseLaws().filter((l) => BASE_LAW_IDS.includes(l.id) && l.check !== null && !PINNED_CHECKS[l.id]);
  assert.deepEqual(unpinned.map((l) => l.id), []);
});
