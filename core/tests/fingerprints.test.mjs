/* global process */
// Golden test (brief X3, invariant I3): the fingerprint of every kind of illustration is pinned. A locked video
// compares these fingerprints, so a change to the fixed BACKDROP / TILE text, to how the style hash is built or to
// how a fingerprint is made would make every finished video look out of date. If a pin here fails, the change that
// broke it must update this file in the same pull request, with the reason, and be reviewed as a change of what
// illustrators are asked.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveChannel } from "../pipeline/channel.mjs";
import { HostWaiting, hostScope } from "../pipeline/host/host.mjs";
import { art, artFingerprint, artStyleOf } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const channel = resolveChannel(JSON.parse(fs.readFileSync(path.join(ROOT, "core/workspace/template/channels/example/channel.json"), "utf8")));

const PALETTE = { paper: "#f4ecd8", paperDark: "#e4d8bc", card: "#fffaf0", ink: "#2b2118", red: "#c0392b", green: "#4f7a4a", blue: "#3b6ea5", tan: "#b89b72" };
const DIRECTION = {
  concept: "A quiet morning market.",
  differs: "Warmer than the channel default.",
  palette: PALETTE,
  background: { texture: "Faint woven straw lines.", ambience: "market", ambienceAmount: 0.3 },
  backdrops: [
    { name: "market", chapters: ["c1"], description: "A row of stalls under awnings at dawn." },
    { name: "river", chapters: ["c2"], description: "A slow river with far hills." },
  ],
  artStyle: "Flat shapes, thick ink outlines.",
  motion: { sceneTransition: "cut", chapterTransition: "wipe", camera: "still", grain: 0, markRoughness: 0, paper: { kind: "none", amount: 0 }, drawOn: false, titleStyle: "pop", feel: "smooth" },
  music: "m",
  sound: "s",
  voice: "v",
  acceptance: { storyboard: [], art: [], music: [], sound: [], video: [] },
};
const BRIEF = { art: [{ name: "bowl", description: "A bowl of noodles with steam.", medium: "vector" }] };

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
// The fixed text of each description, as it stands in front of the part that varies.
const BACKDROP_FIXED_START = `BACKDROP, not an object: scenery filling a tall frame, viewBox "0 0 1080 1920" (not the usual 400×400). `;
const BACKDROP_FIXED_END = ` It sits behind the main illustrations and behind text. Draw silhouettes and large quiet shapes in colours close to the background ${PALETTE.paper} (use ${PALETTE.paperDark} and tones between them and ${PALETTE.tan}), with at most a few small accents of ${PALETTE.red} or ${PALETTE.ink} as points of light. Put the interest in the top third (y 0–640) and along the bottom edge (y 1700–1920); the band from y 1040 to 1720 is hidden behind captions, so leave it empty. No frame, no border, no background rectangle.`;
const TILE_FIXED_START = "BACKGROUND PATTERN TILE, not an object. ";
const TILE_FIXED_END = ` It must tile seamlessly in both directions (what leaves one edge enters the opposite edge), fill the whole 400×400 box, and stay faint: draw it only with ${PALETTE.paperDark} at low contrast, thin strokes, no fills darker than that.`;

// Pinned. Do not update these to make a failing run pass without reading the header of this file.
const PIN = {
  styleHash: "e52956e0",
  backdropFixedSha256: "9f2bce422041c5b010f6ca9724f1dc18599b5746e8cda1e8d928810555df868d",
  tileFixedSha256: "8fe1af86b4c80ff151fef4aed71bd5f1293939c518217257e325db1d28e06d18",
  fingerprints: { bowl: "1fc9f029518c", "backdrop-market": "ec7d7a4c4927", "backdrop-river": "a82dafe1e2dd", "background-tile": "12319645bed9" },
};

/** Runs art() under the host provider and returns the items the illustrators were asked to draw. */
async function askedItems() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-fingerprints-"));
  const dir = path.join(ws, "projects", "p");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify(DIRECTION));
  fs.writeFileSync(path.join(dir, "6-art-brief.json"), JSON.stringify(BRIEF));
  const work = path.join(dir, "work");
  const saved = { llm: process.env.VEDEE_LLM, fixtures: process.env.VEDEE_LLM_FIXTURES, hostDir: process.env.VEDEE_HOST_DIR };
  process.env.VEDEE_LLM = "host";
  delete process.env.VEDEE_LLM_FIXTURES;
  delete process.env.VEDEE_HOST_DIR;
  try {
    // One batch of at most four items goes in one ticket; this fixture has exactly four.
    await assert.rejects(hostScope(work, () => art({ workspace: ws, dir, channel })), HostWaiting);
    const asks = path.join(work, "asks");
    const tickets = fs.readdirSync(asks).filter((f) => f.endsWith(".json"));
    assert.equal(tickets.length, 1, "one ticket for the four illustrations");
    const ticket = JSON.parse(fs.readFileSync(path.join(asks, tickets[0]), "utf8"));
    const json = ticket.user.slice(ticket.user.indexOf("\n[\n"));
    return JSON.parse(json.slice(0, json.lastIndexOf("\n]") + 2));
  } finally {
    for (const [k, v] of [["VEDEE_LLM", saved.llm], ["VEDEE_LLM_FIXTURES", saved.fixtures], ["VEDEE_HOST_DIR", saved.hostDir]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(ws, { recursive: true, force: true });
  }
}

test("the style hash of a fixed direction is pinned", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-fingerprints-"));
  fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify(DIRECTION));
  try {
    assert.equal(artStyleOf(dir, channel).styleHash, PIN.styleHash, "styleHash changed: every locked video's illustrations would be redrawn");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the fixed BACKDROP and TILE texts are byte for byte what they were", async () => {
  const items = await askedItems();
  const backdrop = items.find((i) => i.name === "backdrop-market").description;
  const tile = items.find((i) => i.name === "background-tile").description;
  const fixed = (text, start, end, variable) => {
    assert.ok(text.startsWith(start) && text.endsWith(end), "the description no longer has the fixed text at both ends");
    assert.equal(text.slice(start.length, text.length - end.length), variable);
    return start + end;
  };
  assert.equal(sha256(fixed(backdrop, BACKDROP_FIXED_START, BACKDROP_FIXED_END, DIRECTION.backdrops[0].description)), PIN.backdropFixedSha256, "the fixed BACKDROP text changed");
  assert.equal(sha256(fixed(tile, TILE_FIXED_START, TILE_FIXED_END, DIRECTION.background.texture)), PIN.tileFixedSha256, "the fixed background-tile text changed");
});

test("the fingerprint of every kind of illustration is pinned", async () => {
  const items = await askedItems();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-fingerprints-"));
  fs.writeFileSync(path.join(dir, "5-direction.json"), JSON.stringify(DIRECTION));
  const hash = artStyleOf(dir, channel).styleHash;
  fs.rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(items.map((i) => i.name).sort(), Object.keys(PIN.fingerprints).sort());
  const got = Object.fromEntries(items.map((i) => [i.name, artFingerprint(hash, i.description)]));
  assert.deepEqual(got, PIN.fingerprints, "an illustration fingerprint changed: locked videos would redraw it");
});
