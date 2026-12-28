// Check "open-stage" (ADR 0035): a scene that stages itself still has to hold together. The plan the renderer draws from
// (core/renderer/actors/open.mjs) is asked, at an estimate of when each cue is said: names that exist, no move that
// changes nothing, and always something to see above the captions, from the first frame to the last.
import fs from "node:fs";
import { CHANNELS, planOpen, seenAt } from "../../renderer/actors/open.mjs";
import { corePath } from "../paths.mjs";
import { cueIndex, hasCue } from "./cues.mjs";

const owned = JSON.parse(fs.readFileSync(corePath("renderer", "vietnam", "owned.json"), "utf8"));
const TAG = "[check open-stage]";
/** Frames a word takes, about: 4 words a second at 30 frames a second. */
const WORD = 7.5;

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

  const names = new Set();
  for (const a of list("actors")) {
    if (names.has(a.name)) say(`actor "${a.name}" is listed twice; each has its own name`);
    // What an actor stands on is listed before it, so nothing can stand on itself through others.
    if (a.on !== undefined && !names.has(a.on)) say(`actor "${a.name}" is on "${a.on}", which is not an actor listed before it`);
    names.add(a.name);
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
  if (problems.some((p) => /not (one of the actors|an actor)|listed twice/.test(p))) return problems;

  const frameOf = (at) => (hasCue(texts, at) ? cueIndex(texts, at) * WORD : 0);
  const plan = planOpen(props, frameOf);
  const length = Math.max(1, Math.round(texts.join(" ").split(/\s+/).filter(Boolean).length * WORD));
  const empty = [];
  for (let f = 0; f <= length; f += 5) if (!plan.actors.some((a) => seenAt(plan, f, a.name))) empty.push(f);
  if (empty[0] === 0) say("nothing is on the stage at its first frame; have a thing there (o and show above 0, in view) before anything moves");
  else if (empty.length) say(`nothing can be seen about ${(empty[0] / 30).toFixed(1)}s into the scene; keep a thing in the camera's view, above the captions`);
  return problems;
};
