// P9: one verdict shape (review-art gains severity), review-video names the pictures a note is about (art[]), and a
// note's own words are never searched for picture names.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { reviewArtRounds } from "../cli/returns.mjs";
import { pictureTrace, picturesNamed } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const validator = (id) => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, `core/schemas/${id}.schema.json`), "utf8"));
  delete schema.$id;
  return new Ajv({ allErrors: true, strict: false }).compile(schema);
};

test("picturesNamed: a note about bat-pho does not return bat-pho-bo", () => {
  const known = ["bat-pho", "bat-pho-bo", "faceless-barman", "backdrop-hanoi", "background-tile"];
  // The old way searched the note's words for names: "bat-pho" is inside "bat-pho-bo", so both were returned.
  const blocker = { note: "The bat-pho bowl is cut off at the rim.", art: ["bat-pho"] };
  assert.deepEqual(picturesNamed(blocker, known, ["bat-pho", "bat-pho-bo"]), ["bat-pho"]);
});

test("picturesNamed: a note about a backdrop reaches that backdrop", () => {
  const known = ["bat-pho", "backdrop-hanoi", "background-tile"];
  assert.deepEqual(picturesNamed({ note: "The skyline runs behind the text.", art: ["backdrop-hanoi"] }, known, ["bat-pho"]), ["backdrop-hanoi"]);
});

test("picturesNamed: names that do not exist are dropped, and with none left the scene's pictures are returned", () => {
  const known = ["bat-pho"];
  assert.deepEqual(picturesNamed({ note: "x", art: ["no-such"] }, known, ["bat-pho"]), ["bat-pho"]);
  assert.deepEqual(picturesNamed({ note: "mentions bat-pho but names nothing" }, known, ["bat-pho"]), ["bat-pho"]);
  assert.deepEqual(picturesNamed({ note: "x", art: ["bat-pho", "bat-pho"] }, known, []), ["bat-pho"], "no repeats");
});

test("the schemas: review-art items carry a severity; review-video may name pictures in art", () => {
  const art = validator("review-art");
  const item = { name: "bowl", ok: false, severity: "blocker", note: "cut off" };
  assert.ok(art({ summary: "s", items: [item] }), JSON.stringify(art.errors));
  const withoutSeverity = { name: item.name, ok: item.ok, note: item.note };
  assert.ok(!art({ summary: "s", items: [withoutSeverity] }), "an item without a severity passed");
  assert.ok(!art({ summary: "s", items: [{ ...item, severity: "fatal" }] }), "an unknown severity passed");
  const video = validator("review-video");
  const scene = { id: "s1", ok: false, severity: "blocker", fix: "art", note: "x", art: ["bowl"] };
  assert.ok(video({ summary: "s", scenes: [scene], cover: "s1" }), JSON.stringify(video.errors));
  const noArt = { id: scene.id, ok: scene.ok, severity: scene.severity, fix: scene.fix, note: scene.note };
  assert.ok(video({ summary: "s", scenes: [noArt], cover: "s1" }), "art is optional");
  assert.ok(!video({ summary: "s", scenes: [{ ...scene, art: "bowl" }], cover: "s1" }), "art must be a list");
});

test("a review of the illustrations that keeps returning a picture keeps its severity on the open note", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-verdicts-"));
  fs.mkdirSync(path.join(dir, "work"));
  fs.writeFileSync(path.join(dir, "work", "art-returns.json"), JSON.stringify({ bowl: 2 }));
  await reviewArtRounds({
    dir,
    review: async () => ({ summary: "s", items: [{ name: "bowl", ok: false, severity: "blocker", note: "still cut off" }] }),
    redraw: async () => true,
  });
  const open = JSON.parse(fs.readFileSync(path.join(dir, "work", "art-open.json"), "utf8"));
  assert.equal(open[0].severity, "blocker");
});

test("pictureTrace: a scene with art, the backdrop of its chapter, and a scene with none", () => {
  const script = { chapters: [{ id: "c1", beats: [{ id: "c1-b1" }, { id: "c1-b2" }] }, { id: "c2", beats: [{ id: "c2-b1" }] }] };
  const sb = {
    scenes: [
      { id: "s1", beats: ["c1-b1"], props: { left: { art: "bat-pho" }, right: { art: "bat-pho-bo" }, again: { art: "bat-pho" } } },
      { id: "s2", beats: ["c2-b1"], props: { word: "xin chào", emblem: "star" } },
      { id: "s3", beats: ["c1-b2"], props: { title: "không có hình" } },
    ],
  };
  const direction = { backdrops: [{ name: "hanoi", chapters: ["c1"] }] };
  assert.deepEqual(pictureTrace(sb, script, direction), {
    s1: { illustrations: ["bat-pho", "bat-pho-bo"], backdrop: "backdrop-hanoi" },
    s2: { illustrations: ["star"], backdrop: null },
    s3: { illustrations: [], backdrop: "backdrop-hanoi" },
  });
  // A project with no direction has no backdrops.
  assert.equal(pictureTrace(sb, script, null).s1.backdrop, null);
});
