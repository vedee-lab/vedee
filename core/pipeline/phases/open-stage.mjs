// Check "open-stage" (ADR 0035): a scene that stages itself still has to hold together. The plan the renderer draws from
// (core/renderer/actors/open.mjs) is asked, at an estimate of when each cue is said: names that exist, no move that
// changes nothing, and always something to see above the captions, from the first frame to the last.
import fs from "node:fs";
import { boxOf, CHANNELS, PLACE_PREFIX, planOpen, seenAt } from "../../renderer/actors/open.mjs";
import { corePath } from "../paths.mjs";
import { cueIndex, hasCue } from "./cues.mjs";

const owned = JSON.parse(fs.readFileSync(corePath("renderer", "vietnam", "owned.json"), "utf8"));
const TAG = "[check open-stage]";
/** Frames a word takes, about: 4 words a second at 30 frames a second. */
const WORD = 7.5;
/** Where the captions' rows begin (CAPTION_ROWS, core/renderer/chrome.tsx). */
export const CAPTIONS_FROM = 1330;
/** What the scene is about is shown at least this wide at some moment (px of the 1080): an actor's box, camera included. */
export const SUBJECT = 650;
/** A place is drawn with at most this many shapes: more, and it competes with what stands in front of it (ADR 0036). */
export const PLACE_SHAPES = 40;
/** Whether an illustration is a place: a picture of the whole frame (ADR 0035). */
export const isPlace = (name) => typeof name === "string" && name.startsWith(PLACE_PREFIX);

/**
 * The problems of a place's drawing: it covers the whole frame, and it is quiet enough to stay behind.
 * @param {string} name @param {string} svg
 */
export const checkPlace = (name, svg) => {
  const problems = [];
  const first = svg.replace(/^[\s\S]*?<svg[^>]*>\s*/, "").match(/^<rect\b[^>]*>/)?.[0] ?? "";
  const n = (k) => Number(first.match(new RegExp(`\\s${k}="([^"]*)"`))?.[1] ?? 0);
  if (!first || n("x") > 0 || n("y") > 0 || n("x") + n("width") < 1080 || n("y") + n("height") < 1920 || /\s(opacity|fill-opacity|transform|rx)=/.test(first))
    problems.push(`art "${name}": a place starts with a plain <rect> over its whole box (0 0 1080 1920), so nothing shows through it ${TAG}`);
  const shapes = (svg.match(/<(path|rect|circle|ellipse|line|polygon|polyline)\b/g) ?? []).length;
  if (shapes > PLACE_SHAPES) problems.push(`art "${name}": a place has ${shapes} shapes; draw at most ${PLACE_SHAPES}: flat planes of one hue and one thing that tells the place or the hour ${TAG}`);
  return problems;
};

/**
 * @param {object} sc  a scene of type "open-stage"
 * @param {string[]} texts  the text of the scene's beats
 * @param {{ rasterNames?: Set<string>|null }} o  this video's raster pictures: a thing on the stage is vector
 * @returns {string[]} the problems
 */
export const checkOpenStage = (sc, texts, { rasterNames = null } = {}) => {
  if (sc.type !== "open-stage") return [];
  const problems = [];
  const say = (m) => problems.push(`scene ${sc.id}: ${m} ${TAG}`);
  const props = sc.props ?? {};
  const list = (k) => (Array.isArray(props[k]) ? props[k] : []);
  if (sc.focus) say("an open stage has no focus move; use its camera");
  if (sc.motion !== "none") say(`an open stage sets motion "none" (it has "${sc.motion ?? "no motion"}"); it has its own camera`);

  for (const [i, p] of list("places").entries()) {
    if (!isPlace(p.art)) say(`place ${i} is "${p.art}"; a place is a picture of the whole frame and its name starts with "${PLACE_PREFIX}"`);
    if (i === 0 && (p.at || p.delay)) say("the first place is there from the first frame; give it no cue and no delay");
    if (i > 0 && !p.at && !p.delay) say(`place ${i} ("${p.art}") would hide the first one from the start; give it the cue on which we get there`);
  }

  const names = new Set();
  for (const a of list("actors")) {
    if (names.has(a.name)) say(`actor "${a.name}" is listed twice; each has its own name`);
    // What an actor stands on is listed before it, so nothing can stand on itself through others.
    if (a.on !== undefined && !names.has(a.on)) say(`actor "${a.name}" is on "${a.on}", which is not an actor listed before it`);
    names.add(a.name);
    if (isPlace(a.art)) say(`actor "${a.name}" is the place "${a.art}"; a place stands still behind everything, in "places"`);
    // Law L-001: the country is never turned, stretched or partly shown. check "core-map"
    if (owned.art.includes(a.art)) say(`actor "${a.name}" is core's picture "${a.art}"; the country is shown only by the map scene [law L-001]`);
    if (rasterNames?.has(a.art)) say(`actor "${a.name}": art "${a.art}" is a raster picture, a card with a border; the stage needs a vector illustration`);
  }
  const known = (kind, i, n) => names.has(n) || say(`${kind} ${i} names "${n}", which is not one of the actors`);
  for (const [i, m] of list("moves").entries()) {
    for (const n of m.who ?? []) known("move", i, n);
    if (!CHANNELS.some((c) => m[c] !== undefined)) say(`move ${i} (${m.who?.join(", ")}) changes nothing; give it an x, y, s, r, k, o or show`);
  }
  for (const [i, l] of list("life").entries()) for (const n of l.who ?? []) known("life", i, n);
  for (const [i, e] of list("emit").entries()) for (const n of [e.on, e.under].filter(Boolean)) known("emit", i, n);
  // The captions have their rows to themselves (chrome.tsx): a label is placed by its middle, a title by its top.
  for (const w of list("words")) {
    const size = w.size ?? (w.style === "label" ? 46 : 120);
    const bottom = Math.round(w.y + size * (w.style === "label" ? 0.72 : 1.3) + (w.style === "label" ? 14 : 0));
    if (bottom > CAPTIONS_FROM) say(`the ${w.style} "${w.text}" reaches y ${bottom}, in the captions' rows (from ${CAPTIONS_FROM}); raise it`);
  }
  if (problems.some((p) => /not (one of the actors|an actor)|listed twice/.test(p))) return problems;

  const frameOf = (at) => (hasCue(texts, at) ? cueIndex(texts, at) * WORD : 0);
  const plan = planOpen(props, frameOf);
  const length = Math.max(1, Math.round(texts.join(" ").split(/\s+/).filter(Boolean).length * WORD));
  const empty = [];
  let widest = 0;
  for (let f = 0; f <= length; f += 5) {
    const seen = plan.actors.filter((a) => seenAt(plan, f, a.name));
    if (!seen.length) empty.push(f);
    for (const b of seen.map((a) => boxOf(plan, f, a.name))) widest = Math.max(widest, b.right - b.left);
  }
  if (empty[0] === 0) say("nothing is on the stage at its first frame; have a thing there (o and show above 0, in view) before anything moves");
  else if (empty.length) say(`nothing can be seen about ${(empty[0] / 30).toFixed(1)}s into the scene; keep a thing in the camera's view, above the captions`);
  if (widest > 0 && widest < SUBJECT) say(`nothing on the stage is ever wider than ${Math.round(widest)} px; make what the scene is about at least ${SUBJECT} px (s ${SUBJECT / 400}), or go in with the camera`);
  return problems;
};
