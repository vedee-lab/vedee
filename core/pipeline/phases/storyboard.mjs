/* eslint-disable @remotion/non-pure-animation -- prompts here mention transitions; nothing in this file animates */
// Phase 5: the storyboard, and every check a storyboard and the art brief must pass. (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import path from "node:path";
import { channelGlyphs } from "../glyphs.mjs";
import { corePath } from "../paths.mjs";
import { tolerance } from "../tolerance.mjs";
import { loadCatalog } from "../catalog.mjs";
import { cueIndex, hasCue, isArtKey, isCueKey, normWord, walk } from "./cues.mjs";
import { PLACE_PREFIX } from "../../renderer/actors/open.mjs";
import { checkOpenStage, isPlace } from "./open-stage.mjs";
import { checkTableau, STEP_WORDS_APART } from "./tableau.mjs";
import { captionSplits, checkCaptionSplit, countWords, usableClaimsOf } from "./words.mjs";
import { checkBrandNames } from "../brands.mjs";
import { MARKS_PER_SCENE, MARKS_PER_VIDEO, checkFigures, checkMarks, checkTextClaims, checkTextFigures, checkTextGlyphs, screenTexts } from "./figures.mjs";
import { KINDS, callOf, hasArtifact, need, read, readDirection, schemaOf, write } from "./shared.mjs";
import { asksForMap, lawsFor } from "./laws.mjs";
import { askOrder, makeChecked, system, workOrder } from "./work.mjs";
import { moveProblems } from "../../renderer/moves.mjs";
import { SCENE_SHARE_MAX, checkSceneShare, recentNote, recentVideos, recipeOf } from "../recipes.mjs";

const sameLabel = (a, b) => a.normalize("NFC").trim().toLowerCase() === b.normalize("NFC").trim().toLowerCase();

/** Check "art-parts-named": every label of a callouts scene is one of the parts its illustration must show. */
const checkCalloutParts = (sc, artParts) => {
  const art = sc.props.art;
  const tag = "[law L-009] [check art-parts-named]";
  if (!artParts.has(art))
    return [`scene ${sc.id}: callouts on "${art}", which is not this video's own illustration ${tag}; ask for one in newArt and list in its "parts" what each label points at`];
  const parts = artParts.get(art) ?? [];
  if (!parts.length) return [`scene ${sc.id}: illustration "${art}" lists no parts, so its labels point at nothing ${tag}; list in its "parts" each thing the picture must show, written as its label`];
  // One naming of parts: a label with a `part` names it, and that name is one of the picture's parts (which the
  // illustrator tags data-part, check "callout-part"); a label without one is matched by its text, as before.
  return (sc.props.callouts ?? [])
    .filter((c) => (typeof c.part === "string" ? !parts.includes(c.part) : !parts.some((p) => sameLabel(p, c.text))))
    .map((c) => `scene ${sc.id}: label "${c.text}"${typeof c.part === "string" ? ` (part "${c.part}")` : ""} is not one of the parts "${art}" shows (${parts.join(", ")}) ${tag}; add it to the picture's parts, or put it in a title instead of a label`);
};

/** The parts a drawing tags (data-part="…" or data-part='…', as an XML parser reads it), as its illustrator wrote them. */
export const svgPartsOf = (svg) => new Set([...svg.matchAll(/\sdata-part\s*=\s*(["'])(.*?)\1/g)].map((m) => m[2]));

/**
 * Check "callout-part": a label's `part` is the element its illustration tags with data-part, so the renderer can put
 * the label next to it and draw a line to it. Each part once per scene; and, when the illustration is already drawn
 * (`svgParts`: its tags, read from its file), a part that is not in the drawing is a fault, not an estimate.
 */
const checkCalloutPartTags = (sc, svgParts) => {
  const tag = "[check callout-part]";
  const problems = [];
  const seen = new Set();
  for (const c of sc.props?.callouts ?? []) {
    if (typeof c.part !== "string") continue;
    if (seen.has(c.part)) problems.push(`scene ${sc.id}: two labels point at part "${c.part}" ${tag}; each label has its own part`);
    seen.add(c.part);
    const tags = svgParts?.get(sc.props.art);
    if (tags && !tags.has(c.part)) problems.push(`scene ${sc.id}: label "${c.text}" points at part "${c.part}", which is not in the drawing "${sc.props.art}" (it tags: ${[...tags].join(", ") || "nothing"}) ${tag}; use one of those, or have the picture redrawn with that part tagged`);
  }
  return problems;
};

/** At most this share of a video's scenes are stamps: a card of text, not a picture (check "stamp-share"). */
const STAMP_SHARE = 0.2;
/** The scenes that show words or figures and no illustration: none of them opens a chapter (check "chapter-opens-drawn"). */
const UNDRAWN = ["stamp", "stat", "compare", "units"];
/** At most this share of a video's scenes are spot scenes (check "spot-share"). */
export const SPOT_SHARE = 0.25;
/** How many illustrations a storyboard may ask for, and how many when it has an open stage, whose layers count one by one. */
const NEW_ART = 12;
const STAGE_ART = 30;
/** The most illustrations a storyboard with these scenes may ask for: an open stage moves layers apart (ADR 0035). */
export const artLimit = (scenes) => (scenes.some((sc) => sc.type === "open-stage") ? STAGE_ART : NEW_ART);
/** At most this many scenes show one illustration (check "art-reuse"). */
export const ART_SCENES = tolerance("art").artMaxScenes;

/** Every illustration a scene shows, and its main one: `art` for a one-picture scene, else none. */
const artOf = (sc) => {
  const all = new Set();
  walk(sc.props, (k, v) => isArtKey(k) && all.add(v));
  return { all, main: typeof sc.props?.art === "string" ? sc.props.art : null };
};
/** The labels a scene puts on its pictures, each with the illustration it names: a spot's word, a lineup item's label. */
const labelsOn = (sc) => {
  if (sc.type === "spot" && sc.props?.art && sc.props?.word) return [{ art: sc.props.art, text: sc.props.word, path: "word" }];
  if (sc.type === "lineup") return (sc.props?.items ?? []).filter((it) => it?.art && it?.label).map((it, i) => ({ art: it.art, text: it.label, path: `items.${i}.label` }));
  return [];
};

/**
 * What the words and pictures of a whole storyboard mean together (gói Nghĩa, 28/11/2026, from a video's review:
 * 7 of 15 scenes were spot, one picture stood for six things, a caption read "được xác minh." after "chưa").
 */
const checkMeaning = (scenes, beat, script, artParts) => {
  const problems = [];
  // check "caption-split" (law L-002), as the video cuts it: the beats of a scene run together, so a beat that ends
  // without punctuation shares a phrase with the next. Faults the script check already reports beat by beat are not
  // reported twice; what is left comes from how beats are grouped into scenes.
  const byId = new Map(script.chapters.flatMap((ch) => ch.beats.map((b) => [b.id, b])));
  for (const sc of scenes) {
    const own = sc.beats.map((id) => byId.get(id)).filter(Boolean);
    const alone = new Set(own.flatMap((b) => checkCaptionSplit(b)));
    problems.push(...captionSplits(own).filter((p) => !alone.has(p)).map((p) => `scene ${sc.id}: ${p}`));
  }
  const textOf = (sc) => sc.beats.filter((id) => beat.has(id)).map((id) => beat.get(id).text);
  const cta = new Set(script.chapters.flatMap((ch) => ch.beats.filter((b) => b.role === "cta").map((b) => b.id)));
  for (const sc of scenes) {
    const texts = textOf(sc);
    // check "title-in-narration": a title says what the narration of its scene says, in its words: at least half of
    // them are spoken in the scene ("Ra đường" over "…gánh hàng ra đường…" passes; "Đổi tên, đổi dáng" over a
    // narration that says neither fails).
    // The closing call to comment ("Bình luận nhé!") may say it its own way.
    const title = typeof sc.props?.title === "string" && !sc.beats.some((id) => cta.has(id)) ? sc.props.title : "";
    const said = new Set(texts.join(" ").split(/\s+/).map(normWord));
    const words = title.split(/\s+/).map(normWord).filter(Boolean);
    const unsaid = words.filter((w) => !said.has(w));
    if (unsaid.length * 2 > words.length) problems.push(`scene ${sc.id}: title "${title}" is mostly words its narration does not say (${unsaid.join(", ")}) [check title-in-narration]; title it with words the voice says in this scene`);
    // check "spot-numbers" (law L-002): a figure gets a scene made for figures.
    if (sc.type === "spot" && /\d/.test(sc.props?.word ?? "")) problems.push(`scene ${sc.id}: spot word "${sc.props.word}" is a number [law L-002] [check spot-numbers]; show a year or a term with stamp, a figure with stat`);
  }
  // check "hook-not-spot": the opening scene shows the story's tension, not one picture and one word.
  const firstBeat = script.chapters[0]?.beats[0]?.id;
  const opening = scenes.find((sc) => sc.beats.includes(firstBeat));
  if (opening?.type === "spot") problems.push(`scene ${opening.id} opens the video with a spot scene [check hook-not-spot]; open on a scene that shows the hook's tension (versus, lineup, tableau…), with no figure from a partly or unverified claim (law L-002)`);
  // check "spot-share": one picture and one word is a pause, not the way a video tells its story.
  const spots = scenes.filter((sc) => sc.type === "spot");
  const allowed = Math.max(1, Math.floor(scenes.length * SPOT_SHARE));
  if (spots.length > allowed) problems.push(`${spots.length} of ${scenes.length} scenes are spot (${spots.map((sc) => sc.id).join(", ")}); at most ${allowed} (${SPOT_SHARE * 100}%) [check spot-share]; stage the others with a scene that shows how things relate`);
  // check "chapter-opens-drawn" (owner, 28/12/2026): the viewer sees what a chapter is about before reading about it.
  for (const ch of script.chapters) {
    const first = scenes.find((sc) => sc.beats.includes(ch.beats[0]?.id));
    if (first && UNDRAWN.includes(first.type)) problems.push(`scene ${first.id} opens chapter ${ch.id} with a ${first.type}, which shows no illustration [check chapter-opens-drawn]; open the chapter on a picture of what it is about (spot, callouts, lineup, versus, tableau, journey, map…) and bring the word or figure in after it`);
  }
  // check "stamp-share": pictures carry the video, not cards of text.
  const stamps = scenes.filter((sc) => sc.type === "stamp");
  const stampsAllowed = Math.max(1, Math.floor(scenes.length * STAMP_SHARE));
  if (stamps.length > stampsAllowed) problems.push(`${stamps.length} of ${scenes.length} scenes are stamps (${stamps.map((sc) => sc.id).join(", ")}); at most ${stampsAllowed} (${STAMP_SHARE * 100}%) [check stamp-share]; show the others as pictures`);
  // check "art-reuse" (law L-009): a picture that keeps coming back stops saying anything, and two scenes in a row on
  // the same picture look like one scene that did not change.
  const seen = new Map();
  scenes.forEach((sc, i) => {
    // Open stages one after the other play on one set, like one take (ADR 0035): a picture that stays on it counts once.
    const held = i > 0 && sc.type === "open-stage" && scenes[i - 1].type === "open-stage" ? artOf(scenes[i - 1]).all : null;
    // A place is where we are, not a picture that says something: the kitchen may come back as often as the story does.
    for (const a of artOf(sc).all) if (!held?.has(a) && !isPlace(a)) seen.set(a, [...(seen.get(a) ?? []), sc.id]);
    const main = artOf(sc).main;
    if (i > 0 && main && main === artOf(scenes[i - 1]).main) problems.push(`scenes ${scenes[i - 1].id} and ${sc.id}, one after the other, both show "${main}" [law L-009] [check art-reuse]; change the picture when the scene changes, or hold one scene across both`);
  });
  for (const [a, ids] of seen) if (a !== "vietnam" && ids.length > ART_SCENES) problems.push(`illustration "${a}" is in ${ids.length} scenes (${ids.join(", ")}); at most ${ART_SCENES} [law L-009] [check art-reuse]; give the others a picture of what they say`);
  // check "art-parts-named" (law L-009), extended to spot and lineup: a picture names one thing. The same picture
  // under two different labels shows two things as one (once, one picture under six words), and a
  // label on this video's own picture with listed parts is one of those parts.
  const named = new Map();
  for (const sc of scenes) {
    for (const l of labelsOn(sc)) {
      const parts = artParts?.get(l.art);
      if (parts?.length && !parts.some((p) => sameLabel(p, l.text))) problems.push(`scene ${sc.id}: ${l.path} "${l.text}" is not what "${l.art}" shows (${parts.join(", ")}) [law L-009] [check art-parts-named]; label the picture with what it shows, or ask for a picture of "${l.text}"`);
      named.set(l.art, [...(named.get(l.art) ?? []), { ...l, scene: sc.id }]);
    }
  }
  for (const [a, ls] of named) {
    // One label that contains another names the same thing ("Ổ ngắn", "Ổ ngắn vừa tay"), when the shorter one is
    // at least two words: "Bánh" and "Bánh tây" are two things.
    const key = (l) => l.text.normalize("NFC").trim().toLowerCase();
    const same = (a, b) => {
      const [short, long] = key(a).length <= key(b).length ? [key(a), key(b)] : [key(b), key(a)];
      return short === long || (countWords(short) >= 2 && long.includes(short));
    };
    const texts = ls.filter((l, i) => !ls.slice(0, i).some((m) => same(l, m)));
    if (texts.length > 1) problems.push(`illustration "${a}" is labelled as ${texts.length} different things (${texts.map((l) => `"${l.text}" in ${l.scene}`).join(", ")}) [law L-009] [check art-parts-named]; each label gets its own picture`);
  }
  return problems;
};

/** At most this long, in seconds, with nothing new appearing in a scene (check "cue-gap"). */
export const CUE_GAP_SEC = 3.5;

/**
 * When, in seconds from the start of its scene, each word of a scene is spoken, estimated from the text alone: the
 * channel's speaking rate, its pauses at commas and other stops, a breath between beats, and the lead before a
 * chapter's first words. Returns the start of each word and the scene's end.
 */
export const wordTimes = (beatsOfScene, { speech, pacing, format }, firstOfChapter) => {
  const times = [];
  let t = firstOfChapter ? pacing.lead / format.fps : 0;
  beatsOfScene.forEach((b, i) => {
    for (const w of b.text.split(/\s+/).filter(Boolean)) {
      times.push(t);
      t += 1 / speech.wordsPerSec + (/,$/.test(w) ? speech.pauses.comma : /[.?!;:…]$/.test(w) ? speech.pauses.other : 0);
    }
    if (i < beatsOfScene.length - 1) t += speech.pauses.breath[b.breath] ?? 0;
  });
  return { times, end: t };
};

/**
 * Check "cue-gap": something new appears at least every CUE_GAP_SEC seconds of a scene: the scene itself, an element
 * on its cue, a mark, an effect or a focus move. A picture that holds still while the voice goes on reads as a slide
 * (about six seconds with nothing new, in two videos). Times are estimated from the word
 * positions of the cues (wordTimes), before any voice exists; `vedee metrics` measures the real ones after the render.
 */
const checkCueGaps = (scenes, script, pace) => {
  const beats = new Map(script.chapters.flatMap((ch) => ch.beats.map((b, i) => [b.id, { ...b, first: i === 0 }])));
  const problems = [];
  for (const sc of scenes) {
    const own = sc.beats.map((id) => beats.get(id)).filter(Boolean);
    if (!own.length) continue;
    const texts = own.map((b) => b.text);
    const { times, end } = wordTimes(own, pace, own[0].first);
    const cues = [];
    walk(sc.props, (k, v) => (k === "at" || k.endsWith("At")) && cues.push(v));
    for (const x of [...(sc.marks ?? []), ...(sc.effects ?? []), ...(sc.focus ? [sc.focus] : [])]) if (x.at) cues.push(x.at);
    const events = [0, ...cues.map((c) => cueIndex(texts, c)).filter((i) => i >= 0).map((i) => times[i])].sort((a, b) => a - b);
    let worst = { from: 0, to: 0 };
    events.forEach((e, i) => {
      const next = events[i + 1] ?? end;
      if (next - e > worst.to - worst.from) worst = { from: e, to: next };
    });
    const gap = worst.to - worst.from;
    // check "cue-gap"
    if (gap > CUE_GAP_SEC) {
      const said = (t) => times.findIndex((x) => x >= t - 1e-9);
      const words = texts.join(" ").split(/\s+/).filter(Boolean);
      const from = said(worst.from), to = worst.to >= end ? words.length : said(worst.to);
      problems.push(`scene ${sc.id}: about ${gap.toFixed(1)}s with nothing new on screen, while the voice says "${words.slice(Math.max(0, from), to).join(" ")}" [check cue-gap]; give an element, a mark or an effect a cue in that stretch (at most ${CUE_GAP_SEC}s), or split the scene`);
    }
  }
  return problems;
};

/** What the illustrator is asked to draw: the description, plus the parts a callouts scene labels, if any. */
const PARTS_ASK = " It must clearly show, each as its own distinct and recognisable element: ";
export const withParts = (a) => {
  if (!a.parts?.length) return a;
  // A storyboard redone after review copies the description it was given, which may already end with an older list.
  const cut = a.description.indexOf(PARTS_ASK);
  const description = (cut < 0 ? a.description : a.description.slice(0, cut)).trimEnd();
  const list = a.parts.join("; ");
  const end = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);
  return { ...a, description: `${end(description)}${PARTS_ASK}${end(list)}` };
};

/** The art names of a tableau's containers: a container is drawn as two illustrations, "<art>-back" and "<art>-front". */
export const containerParts = (art) => [`${art}-back`, `${art}-front`];

/** The cast entries of a tableau scene that are containers. */
export const containersOf = (sc) => (sc.type === "tableau" && Array.isArray(sc.props?.cast) ? sc.props.cast.filter((c) => c?.container === true) : []);

/**
 * Check "container-pair": a tableau object marked `container: true` is two illustrations, the back (inside and rear
 * rim) and the front (body and front rim), so things can sit between them; naming one without the other draws a
 * container with nothing to hide the things in it behind.
 */
const checkContainerPairs = (sc, knownArt) => {
  const problems = [];
  for (const c of containersOf(sc)) {
    const tag = "[check container-pair]";
    if (typeof c.art !== "string" || !c.art) {
      problems.push(`scene ${sc.id}: container "${c.name}" has no "art"; name the container's art, and ask for "<art>-back" and "<art>-front" in newArt ${tag}`);
      continue;
    }
    if (!knownArt) continue;
    const missing = containerParts(c.art).filter((n) => !knownArt.has(n));
    if (missing.length) problems.push(`scene ${sc.id}: container "${c.name}" (art "${c.art}") needs both "${c.art}-back" and "${c.art}-front"; missing ${missing.map((n) => `"${n}"`).join(", ")} in newArt or shared art ${tag}`);
  }
  return problems;
};

/**
 * Checks a storyboard against the script and the scene catalog. Scene types that are not in the
 * catalog are a project's own scenes; only their beats and cues are checked.
 * @param {object} o
 * @param {Set<string>|null} o.knownArt  when given, every art reference must be in it
 * @param {Set<string>|null} o.pairArt  the art that exists, for check "container-pair" alone (`vedee check` gives it
 *   this, not knownArt, so older projects get no new "does not exist" fault); defaults to knownArt
 * @param {object[]|null} o.claims  the claims the editor confirmed (usableClaimsOf); null when there is no research
 * @param {Map<string, string[]|null>|null} o.artParts  this video's own illustrations and the parts each must show
 *   (newArt / 6-art-brief.json); null skips check "art-parts-named"
 * @param {Map<string, Set<string>>|null} o.svgParts  the data-part tags of each drawn illustration (svgPartsOf, from its
 *   file); null, or an illustration not in it, skips the existence half of check "callout-part"
 * @param {((codePoint: number) => boolean)|null} o.glyphs  what the channel font draws (channelGlyphs); null skips
 *   check "font-glyphs"
 * @param {Set<string>|null} o.rasterNames  this video's raster pictures, for check "tableau" (its things are vector); null skips that part
 * @param {object|null} o.pace  the channel's speech and pacing ({ speech, pacing, format }, as in channel.json); null
 *   skips check "cue-gap"
 */
export function checkStoryboard(sb, script, catalog, validateProps, { knownArt = null, pairArt = knownArt, strictTypes = false, claims = null, artParts = null, svgParts = null, glyphs = null, pace = null, rasterNames = null } = {}) {
  const problems = [];
  const beat = new Map();
  for (const ch of script.chapters) for (const b of ch.beats) beat.set(b.id, { chapter: ch.id, text: b.text, claimIds: b.claimIds ?? [] });
  const ids = new Set();
  const used = [];
  const firstBeatId = script.chapters[0]?.beats[0]?.id;
  for (const sc of sb.scenes) {
    if (ids.has(sc.id)) problems.push(`scene id "${sc.id}" is used twice`);
    ids.add(sc.id);
    used.push(...sc.beats);
    const known = sc.beats.filter((id) => beat.has(id));
    for (const id of sc.beats) if (!beat.has(id)) problems.push(`scene ${sc.id}: beat "${id}" is not in the script`);
    if (sc.beats.length === 0) problems.push(`scene ${sc.id} covers no beat`);
    if (new Set(known.map((id) => beat.get(id).chapter)).size > 1) problems.push(`scene ${sc.id} spans two chapters; a scene stays inside one chapter`);
    const texts = known.map((id) => beat.get(id).text);
    const entry = catalog.scenes[sc.type];
    if (entry) problems.push(...validateProps(entry.props, sc.props).map((e) => `scene ${sc.id} (${sc.type}): props${e}`));
    else if (strictTypes) problems.push(`scene ${sc.id}: unknown scene type "${sc.type}" (available: ${Object.keys(catalog.scenes).join(", ")})`);
    if (sc.transition && !(sc.transition in catalog.transitions)) problems.push(`scene ${sc.id}: unknown transition "${sc.transition}" (${Object.keys(catalog.transitions).join(", ")})`);
    if (sc.motion && !(sc.motion in catalog.motions)) problems.push(`scene ${sc.id}: unknown motion "${sc.motion}" (${Object.keys(catalog.motions).join(", ")})`);
    for (const e of sc.effects ?? []) {
      if (e.type === "steam" && sc.type === "spot") problems.push(`scene ${sc.id}: steam cannot be used in a spot scene; it rises through the scene's big word`);
      if (!(e.type in catalog.effects)) problems.push(`scene ${sc.id}: unknown effect "${e.type}" (${Object.keys(catalog.effects).join(", ")})`);
      // Law L-008 (check "calm-motion"): cut strips are for the viral profile only; a guide video stays calm.
      if (e.type === "glitch" && pace?.profile !== "viral") problems.push(`scene ${sc.id}: effect "glitch" is only for channels of the viral profile (channel.json "profile") [law L-008]`);
      if (e.target && !(e.target in catalog.effectTargets)) problems.push(`scene ${sc.id}: unknown effect target "${e.target}" (${Object.keys(catalog.effectTargets).join(", ")})`);
      if (e.at && !hasCue(texts, e.at)) problems.push(`scene ${sc.id}: effect cue "${e.at}" is not a phrase in the text of its beats`);
    }
    problems.push(...checkMarks(sc, texts, catalog));
    if (sc.focus) {
      if (!(sc.focus.target in catalog.effectTargets)) problems.push(`scene ${sc.id}: focus target "${sc.focus.target}" is not one of ${Object.keys(catalog.effectTargets).join(", ")}`);
      if (!(sc.focus.zoom >= 1.2 && sc.focus.zoom <= 2)) problems.push(`scene ${sc.id}: focus zoom ${sc.focus.zoom} must be between 1.2 and 2`);
      if (sc.focus.at && !hasCue(texts, sc.focus.at)) problems.push(`scene ${sc.id}: focus cue "${sc.focus.at}" is not a phrase in the text of its beats`);
    }
    if (sc.type === "units" && sc.props?.value > sc.props?.total) problems.push(`scene ${sc.id}: units value ${sc.props.value} is more than its total ${sc.props.total}`);
    // A bar's change pill must say what its ghost and its bar show (law L-002): each figure can come from its claim
    // and still disagree with the others when one of them is misread. A source's own rounding is allowed for.
    if (sc.type === "compare") {
      for (const [i, b] of (sc.props?.bars ?? []).entries()) {
        if (typeof b?.change !== "number" || typeof b.was !== "number" || b.was === 0) continue;
        const real = ((b.value - b.was) / Math.abs(b.was)) * 100;
        if (Math.abs(real - b.change) > Math.max(1, Math.abs(b.change) * 0.02))
          problems.push(`scene ${sc.id}: bar ${i} shows a change of ${b.change}% but goes from ${b.was} to ${b.value}, a change of ${real.toFixed(1)}% [law L-002]`);
      }
    }
    if (sc.type === "morph") {
      // A morph changes one drawn silhouette into another, so both are this video's own new art, never shared art.
      for (const side of ["from", "to"]) if (sc.props?.[side]?.art in catalog.art) problems.push(`scene ${sc.id}: morph ${side}.art "${sc.props[side].art}" is shared art; a morph needs this video's own silhouettes (ask for them in newArt)`);
      if (sc.props?.from?.art && sc.props.from.art === sc.props?.to?.art) problems.push(`scene ${sc.id}: a morph needs two different silhouettes`);
    }
    // Something that starts on "at" and ends on "until" (a journey, a map route) must end after it starts.
    const spans = [];
    const findSpans = (node) => {
      if (Array.isArray(node)) return node.forEach(findSpans);
      if (!node || typeof node !== "object") return;
      if (typeof node.at === "string" && typeof node.until === "string") spans.push(node);
      Object.values(node).forEach(findSpans);
    };
    findSpans(sc.props);
    for (const s of spans) {
      if (hasCue(texts, s.at) && hasCue(texts, s.until) && cueIndex(texts, s.until) <= cueIndex(texts, s.at)) problems.push(`scene ${sc.id}: "until" cue "${s.until}" must come after the "at" cue "${s.at}"`);
    }
    problems.push(...checkFigures(sc, entry, known.map((id) => beat.get(id)), claims));
    problems.push(...checkTextFigures(sc, known.map((id) => beat.get(id)), claims));
    problems.push(...checkTextClaims(sc, known.map((id) => beat.get(id)), claims, { opening: sc.beats.includes(firstBeatId) }));
    for (const t of screenTexts(sc.props, sc.type)) problems.push(...checkBrandNames(`scene ${sc.id}: ${t.path}`, t.text));
    if (glyphs) for (const t of screenTexts(sc.props, sc.type)) problems.push(...checkTextGlyphs(`scene ${sc.id}: ${t.path}`, t.text, glyphs));
    for (const s of sc.sfx ?? []) {
      if (!(s.sound in catalog.sounds)) problems.push(`scene ${sc.id}: sound "${s.sound}" is not in the channel's kit (${Object.keys(catalog.sounds).join(", ")})`);
      if (s.at && !hasCue(texts, s.at)) problems.push(`scene ${sc.id}: sound cue "${s.at}" is not a phrase in the text of its beats`);
    }
    // Law L-009 (check "distinct-art-in-scene"): things that are named separately get separate pictures.
    const named = [...(Array.isArray(sc.props?.items) ? sc.props.items : []), ...(sc.type === "tableau" && Array.isArray(sc.props?.cast) ? sc.props.cast : []), sc.props?.left, sc.props?.right].map((x) => x?.art).filter(Boolean);
    const repeated = named.filter((a, i) => named.indexOf(a) !== i);
    if (repeated.length) problems.push(`scene ${sc.id}: illustration "${repeated[0]}" is used for more than one item [law L-009]; give each item its own illustration`);
    // Check "art-parts-named" (law L-009): a callouts scene names several things on one picture, so each label must
    // be a part that picture was asked to show (27/11/2026: labels pointing at nothing).
    if (artParts && sc.type === "callouts" && sc.props?.art) problems.push(...checkCalloutParts(sc, artParts));
    // Check "callout-part": the part a label points at is tagged in the drawing.
    if (sc.type === "callouts") problems.push(...checkCalloutPartTags(sc, svgParts));
    // Check "container-pair": a container's own art name is the base of its two pictures, so only the pair must exist.
    problems.push(...checkContainerPairs(sc, pairArt));
    // check "tableau": a tableau scene's things, steps and cues (phases/tableau.mjs).
    problems.push(...checkTableau(sc, texts, { rasterNames }));
    // check "open-stage": a scene that stages itself (phases/open-stage.mjs).
    problems.push(...checkOpenStage(sc, texts, { rasterNames }));
    // A step's accent that carries a claim is a figure like any other (law L-002): the claim must be one the scene cites.
    const accented = sc.type === "tableau" && Array.isArray(sc.props?.steps) ? sc.props.steps.filter((st) => st?.accent?.claim) : [];
    if (accented.length) problems.push(...checkFigures({ ...sc, props: { steps: accented } }, { figures: { "steps[].accent.count": "steps[].accent.claim" } }, known.map((id) => beat.get(id)), claims));
    const containerArt = new Set(containersOf(sc).map((c) => c.art));
    walk(sc.props, (k, v) => {
      if (isCueKey(k) && !hasCue(texts, v)) problems.push(`scene ${sc.id}: cue "${v}" is not a phrase in the text of its beats`);
      if (knownArt && isArtKey(k) && !knownArt.has(v) && !containerArt.has(v)) problems.push(`scene ${sc.id}: art "${v}" does not exist and is not listed in newArt`);
    });
  }
  // The script's words are on screen too: each chapter's label and question, and every beat as a caption.
  if (glyphs) {
    for (const ch of script.chapters) {
      for (const k of ["label", "question"]) if (ch[k]?.trim()) problems.push(...checkTextGlyphs(`chapter ${ch.id}: ${k}`, ch[k], glyphs));
      for (const b of ch.beats) problems.push(...checkTextGlyphs(`beat ${b.id}: caption`, b.text, glyphs));
    }
  }
  // Law L-008 (check "calm-motion"): a special transition marks one real turn in the story, so at most one scene.
  const special = sb.scenes.filter((sc) => catalog.specialTransitions.includes(sc.transition));
  const calm = tolerance("calm-motion", pace?.profile);
  const word = (n) => ["no", "one", "two", "three"][n] ?? String(n);
  if (special.length > calm.specialTransitionsPerVideo) problems.push(`scenes ${special.map((sc) => sc.id).join(", ")} use special transitions (${catalog.specialTransitions.join(", ")}); at most ${word(calm.specialTransitionsPerVideo)} scene in the video may [law L-008]`);
  const focused = sb.scenes.filter((sc) => sc.focus);
  if (focused.length > calm.focusPerVideo) problems.push(`scenes ${focused.map((sc) => sc.id).join(", ")} have focus moves; at most ${word(calm.focusPerVideo)} in a video [law L-008]`);
  const morphs = sb.scenes.filter((sc) => sc.type === "morph");
  if (morphs.length > calm.morphPerVideo) problems.push(`scenes ${morphs.map((sc) => sc.id).join(", ")} are morphs; at most ${word(calm.morphPerVideo)} in a video [law L-008]`);
  problems.push(...checkMeaning(sb.scenes, beat, script, artParts));
  problems.push(...checkSceneShare(sb.scenes));
  if (pace) problems.push(...checkCueGaps(sb.scenes, script, pace));
  const marks = sb.scenes.reduce((n, sc) => n + (sc.marks?.length ?? 0), 0);
  if (marks > MARKS_PER_VIDEO) problems.push(`${marks} marks in the video; at most ${MARKS_PER_VIDEO}, kept for the few words that matter most`);
  const all = [...beat.keys()];
  if (used.length !== all.length || used.some((id, i) => id !== all[i])) {
    const i = used.findIndex((id, k) => id !== all[k]);
    problems.push(
      `scenes must cover the script's ${all.length} beats exactly once, in order; first difference at position ${(i < 0 ? Math.min(used.length, all.length) : i) + 1} (expected ${all[i < 0 ? used.length : i] ?? "nothing more"})`,
    );
  }
  return problems;
}

/**
 * Check "voice-over-music" (law L-007): while the voice speaks, the music bed sits at least VOICE_OVER_MUSIC_DB
 * under it, so every word is heard. Loudness in LUFS: the narration as a whole, the music bed as synthesised, and
 * the volume the renderer plays it at under speech (channel.audio.music.volume, core/renderer/sound.tsx).
 */
export const VOICE_OVER_MUSIC_DB = tolerance("sound").voiceOverMusicDb;
export const checkVoiceOverMusic = ({ voice, music, volume }) => {
  if (voice == null || music == null || !(volume > 0)) return [];
  const under = music + 20 * Math.log10(volume);
  const gap = voice - under;
  return gap >= VOICE_OVER_MUSIC_DB
    ? []
    : [
        `law L-007 (voice-over-music): under the voice the music is ${under.toFixed(1)} LUFS, only ${gap.toFixed(1)} dB below the voice (${voice.toFixed(1)} LUFS); it needs ${VOICE_OVER_MUSIC_DB} dB: lower audio.music.volume (now ${volume}) to at most ${(volume * 10 ** ((gap - VOICE_OVER_MUSIC_DB) / 20)).toFixed(2)}`,
      ];
};

/**
 * Check "voice-pace" (law L-007): the voice reads at a pace a viewer can follow. Words per second of speech, pauses
 * inside a beat counted, pauses between beats not: the studio's approved videos read at 3.9 to 4.1 (docs/reference/
 * video-standard.md). A voice file saved at the wrong sample rate plays at half speed and an octave low (a channel
 * video, 08/12/2026): about 2 words per second, far under the floor.
 */
export const VOICE_PACE = { min: tolerance("sound").voicePaceMin, max: tolerance("sound").voicePaceMax };
export const checkVoicePace = ({ words, seconds }) => {
  if (!(words > 0) || !(seconds > 0)) return [];
  const pace = words / seconds;
  if (pace >= VOICE_PACE.min && pace <= VOICE_PACE.max) return [];
  return [
    `law L-007 (voice-pace): the voice reads ${pace.toFixed(1)} words per second, outside ${VOICE_PACE.min}–${VOICE_PACE.max} [check voice-pace]; ${pace < VOICE_PACE.min ? "too slow: check the sample rate of the voice files (the model writes 48 kHz) and the voice settings" : "too fast: shorten the lines or slow the voice"}`,
  ];
};

/**
 * Check "core-map" (law L-001): the scene and the art that draw the country are core's
 * (core/renderer/vietnam/owned.json). A channel, a project or an illustration registered under one of these names
 * would replace the map that always includes the Hoàng Sa and Trường Sa archipelagos; the renderer refuses it too.
 */
const CORE_MAP = read(corePath("renderer", "vietnam", "owned.json"));
export const checkMapNames = ({ scenes = [], art = [] }, who) => [
  ...scenes.filter((n) => CORE_MAP.scenes.includes(n)).map((n) => `${who} scene "${n}" would replace core's map of Vietnam [law L-001]; rename it`),
  ...art.filter((n) => CORE_MAP.art.includes(n)).map((n) => `${who} art "${n}" would replace core's map of Vietnam [law L-001]; rename it`),
];

/** Law L-001: maps and outlines of the country are never left to an illustrator, nor named as core's map. */
export const checkArtBrief = (items) => [
  ...items
    .filter((a) => asksForMap(`${a.name} ${a.description}`))
    .map((a) => `illustration "${a.name}" asks for a map or outline of the country [law L-001]; use the map scene or the shared "vietnam" art instead`),
  ...checkMapNames({ art: items.map((a) => a.name) }, "illustration"),
];

// What an illustrator is told about art that a morph scene changes into another shape.
export const MORPH_SILHOUETTE = KINDS["morph-silhouette"].usedIn;

/** Check "morph-silhouette": art a morph scene changes shape must be a single <path>, nothing else. */
export const checkSilhouette = (name, svg) => {
  const shapes = svg.match(/<(path|circle|ellipse|rect|line|polyline|polygon)\b/gi) ?? [];
  return shapes.length === 1 && /^<path/i.test(shapes[0]) ? [] : [`art "${name}" is used in a morph scene and must be a silhouette: exactly one <path> and no other shape (it has ${shapes.length || "no"} shapes)`];
};

/** Generated SVG must be self-contained drawing markup and nothing else. */
/**
 * What an illustrator returned, reduced to the <svg> element itself: an XML declaration, a doctype or comments
 * around it are dropped, since they say nothing about the drawing.
 */
export const cleanSvg = (svg) =>
  svg
    .replace(/^\s*<\?xml[^>]*\?>/i, "")
    .replace(/^\s*<!DOCTYPE[^>]*>/i, "")
    .replace(/^(\s*<!--[\s\S]*?-->)+/, "")
    .replace(/(<!--[\s\S]*?-->\s*)+$/, "")
    .trim();

/** A viewBox as four numbers; "0,0,400,400" and "0 0 400.0 400" are the same box as "0 0 400 400". */
const boxOf = (v) => v.trim().split(/[\s,]+/).map(Number);

export function checkSvg(name, svg, viewBox = "0 0 400 400") {
  const problems = [];
  const m = cleanSvg(svg).match(/^<svg[^>]*\bviewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>$/);
  const want = boxOf(viewBox);
  const got = m ? boxOf(m[1]) : [];
  if (!m || got.length !== 4 || got.some((n, i) => n !== want[i])) return [`art "${name}": must be a single <svg viewBox="${viewBox}"> element`];
  m[1] = m[2];
  for (const [bad, why] of [
    [/<script|<foreignObject|<iframe|<image|<use|<style|<text/i, "uses a forbidden element (script, foreignObject, image, use, style, text)"],
    [/\son\w+\s*=/i, "has an event handler attribute"],
    [/href\s*=|url\(/i, "references something by href or url()"],
    [/\sid\s*=/i, "uses an id (ids clash between illustrations)"],
    // A frame must be a pure function of its number (CLAUDE.md): SVG's own animation (SMIL) runs on the browser's clock,
    // and a CSS transform in a style attribute can put the shape on a compositor layer of its own (Q8).
    [/<(animate|animateTransform|animateMotion|set)\b/i, "animates itself (SMIL: animate, animateTransform, animateMotion, set); illustrations are still, the scene moves them"],
    [/\sstyle\s*=\s*["'][^"']*\btransform\s*:/i, 'moves a shape with a CSS transform in style="…"; use the transform attribute'],
  ]) {
    if (bad.test(m[1])) problems.push(`art "${name}": ${why}`);
  }
  problems.push(...moveProblems(name, svg));
  if (m[1].trim().length < 80) problems.push(`art "${name}": drawing is empty`);
  return problems;
}

export const svgArtNames = (dir) =>
  fs.existsSync(path.join(dir, "art")) ? fs.readdirSync(path.join(dir, "art")).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)) : [];

const RASTER_EXT = [".png", ".jpg", ".jpeg", ".webp"];
/** Raster illustrations of a project: name → file name. */
export const rasterArt = (dir) =>
  Object.fromEntries(
    (fs.existsSync(path.join(dir, "art")) ? fs.readdirSync(path.join(dir, "art")) : [])
      .filter((f) => RASTER_EXT.includes(path.extname(f).toLowerCase()))
      .map((f) => [f.slice(0, -path.extname(f).length), f]),
  );

/**
 * The scenes a set of director's notes returns. A note leads with the ids it is about, in the words a director writes:
 * "c01-s1: …", "c01-s1 và c03-s2: …", "[storyboard] c02-s1 — …", in any case and with any spaces. Ids are matched whole
 * (s1 is not s1a). When any note names no scene of the storyboard, nothing can be said about what was returned, so the
 * answer is none and the model's storyboard stands rather than a returned scene being left out.
 * @returns {string[]} the ids, in storyboard order; empty when unsure
 */
export const returnedScenes = (notes, ids) => {
  const found = new Set();
  for (const note of notes) {
    const head = note.replace(/^\s*(\[[^\]]*\]\s*)+/, "").split(/[:：]| — | – | - /)[0].toLowerCase();
    const named = ids.filter((id) => new RegExp(`(^|[^a-z0-9-])${id.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9-])`).test(head));
    if (!named.length) return [];
    for (const id of named) found.add(id);
  }
  return ids.filter((id) => found.has(id));
};

/**
 * When the director returns some scenes of a finished storyboard ("<scene id>: note", from the review of the video), only
 * those scenes are redone: every other scene stays exactly as it was, byte for byte (a hand-made scene such as a
 * tableau included), whatever the model wrote for them. The model's own scenes are taken only where they stand in for a
 * returned scene: the scene of that id, or a scene made from beats the returned scenes covered (a returned scene may be
 * split). The pictures of the art brief are those the kept and the new scenes still use; a picture a kept scene uses keeps
 * its old entry, and only a picture the redone scenes alone use takes the model's description.
 * @param {{ scenes: object[] }} o.previous  the storyboard that was reviewed
 * @param {object[]} o.previousArt  its art brief
 * @param {{ scenes: object[] }} o.sb  the storyboard the model wrote, as 6-storyboard.json holds it
 * @param {object[]} o.newArt  the art brief the model wrote
 * @param {string[]} o.notes  the director's notes, each starting with the id of the scene it returns
 * @param {object} o.script  4-script.json, for the order of the beats
 * @returns {{ sb: { scenes: object[] }, art: object[], returned: string[] }}
 */
export const scopeToReturned = ({ previous, previousArt = [], sb, newArt, notes, script }) => {
  const returned = returnedScenes(notes, previous.scenes.map((sc) => sc.id));
  if (!returned.length) return { sb, art: newArt, returned };
  const coveredBeats = new Set(previous.scenes.filter((sc) => returned.includes(sc.id)).flatMap((sc) => sc.beats));
  const redone = sb.scenes.filter((sc) => returned.includes(sc.id) || (sc.beats.length > 0 && sc.beats.every((b) => coveredBeats.has(b))));
  const kept = previous.scenes.filter((sc) => !returned.includes(sc.id));
  const place = new Map(script.chapters.flatMap((c) => c.beats).map((b, i) => [b.id, i]));
  const at = (sc) => Math.min(...sc.beats.map((b) => place.get(b) ?? Infinity));
  const scenes = [...kept, ...redone].sort((a, b) => at(a) - at(b));
  const pictures = new Set();
  for (const sc of scenes) {
    for (const m of JSON.stringify(sc.props).match(/"(?:art|emblem)":"[^"]+"/g) ?? []) pictures.add(m.split('"')[3]);
    for (const c of containersOf(sc)) for (const part of containerParts(c.art)) pictures.add(part);
  }
  // A picture a kept scene uses keeps its old entry: the model's new words for it would redraw it under a scene that
  // was not returned. Only a picture that the redone scenes alone use takes the model's description.
  const usedByKept = new Set();
  for (const sc of kept) {
    for (const m of JSON.stringify(sc.props).match(/"(?:art|emblem)":"[^"]+"/g) ?? []) usedByKept.add(m.split('"')[3]);
    for (const c of containersOf(sc)) for (const part of containerParts(c.art)) usedByKept.add(part);
  }
  const byName = new Map(previousArt.map((a) => [a.name, a]));
  for (const a of newArt) if (!(usedByKept.has(a.name) && byName.has(a.name))) byName.set(a.name, a);
  const art = [...byName.values()].filter((a) => pictures.has(a.name));
  return { sb: { ...sb, scenes }, art, returned };
};

export async function storyboard({ workspace, dir, channel, validateProps, notes = [] }) {
  const s = need(dir, "script");
  const catalog = loadCatalog(workspace, channel.id, path.basename(dir));
  const draftSchema = schemaOf("storyboard");
  // Only the channel's shared art counts as existing. Everything specific to this video is requested here,
  // every time; the art phase decides what is already drawn in the current style and what must be redrawn.
  const existingArt = { ...catalog.art };
  // The facts the narration rests on, by id: figures shown on screen may come only from these (law L-002).
  const claims = hasArtifact(dir, "research") ? usableClaimsOf(dir) : null;
  const glyphs = channelGlyphs(workspace, channel.id);
  const cited = new Set(s.chapters.flatMap((ch) => ch.beats.flatMap((b) => b.claimIds ?? [])));
  const facts = (claims ?? []).filter((c) => cited.has(c.id)).map((c) => ({ id: c.id, text: c.text, ...(c.editor ? { editor: c.editor.verdict } : {}) }));

  // The recipe the chosen angle was told in, and what the last videos looked like, so this one is staged differently.
  const projectFile = fs.existsSync(path.join(dir, "project.json")) ? read(path.join(dir, "project.json")) : {};
  const recipe = recipeOf(hasArtifact(dir, "angle") ? need(dir, "angle").angles.find((a) => a.id === projectFile.decisions?.angle) : null);
  const recent = recentNote(recentVideos(workspace, channel.id, path.basename(dir)));

  const previous = notes.length && fs.existsSync(path.join(dir, "6-storyboard.json")) ? read(path.join(dir, "6-storyboard.json")) : null;
  const base = `${workOrder(dir, "storyboard", { deliverable: "the storyboard for the whole video, and the list of illustrations it needs", purpose: "it decides what the viewer sees while each sentence is spoken" })}
${notes.length && !previous ? `Notes for this storyboard (from the owner or the director). Follow them; a note that starts with a scene id is about the scene with that id:\n${notes.map((n) => `- ${n}`).join("\n")}\n\n` : ""}${previous ? `The director reviewed the finished video and returned these scenes. Change what the notes ask for and leave the other scenes as they are (keep their ids, types and illustration names):\n${notes.map((n) => `- ${n}`).join("\n")}\n\nThe storyboard that was reviewed:\n${JSON.stringify(previous, null, 2)}\n\nThe illustrations it used (list every one you still use in newArt, with its description unchanged unless a note asks for a change):\n${JSON.stringify(read(path.join(dir, "6-art-brief.json")).art, null, 2)}\n\n` : ""}Turn this narration script into a storyboard: decide, scene by scene, what is on screen while each beat is spoken.

Script, by chapter (each beat's "visual" is the scriptwriter's wish; follow its intent, but you choose how to stage it):
${JSON.stringify(s.chapters.map((ch) => ({ id: ch.id, label: ch.label, question: ch.question, beats: ch.beats.map((b) => ({ id: b.id, text: b.text, highlights: b.highlights, visual: b.visual, claims: b.claimIds ?? [] })) })), null, 2)}

${facts.length ? `The confirmed facts the beats cite (their "claims"), by id. A figure shown on screen must come from one of these, cited by a beat of the same scene, and be said in that scene's text. The same holds for every number written in a title or label (a year, a price, a date like 8/2024, a range like 2–5): if the scene's narration does not say that number and its cited facts do not state it, leave the number out of the text. Every number written in a title, label, stamp word or chip carries "claim": the id of the fact it comes from, on the object that holds the text (a chip, a label) or on the scene's props; the number must be one that fact states. Never type a hedge yourself (khoảng, chừng, được cho là): when the editor confirmed a fact only in part ("partly"), Vedee puts the right hedge in front of that text on screen, so write the text as the plain fact. A fact the editor could not check ("unverified") is never shown as a number, and nothing from a "partly" fact is shown in the video's opening scene; a figure of a stat, compare or units scene still comes only from a fact confirmed in full (law L-002):
${JSON.stringify(facts, null, 2)}
` : "This video has no confirmed facts with ids, so it shows no figures: do not use the stat or compare scenes, and write no numbers in titles or labels."}

${readDirection(dir) ? `The art director's concept for this video, which your staging and your illustration requests should serve:
${readDirection(dir).concept}

` : ""}Scene types you can use, with what each is for and the JSON Schema of its props:
${JSON.stringify(catalog.scenes, null, 2)}

Conventions: ${catalog.conventions}

Illustrations that already exist: ${JSON.stringify(existingArt)}

${lawsFor(workspace, channel, "storyboard")}
How to build it:
- Return a flat list of scenes. A scene covers one or more consecutive beats of one chapter, listed by id in
  "beats"; every beat of the script is covered exactly once, in order. Each chapter gets 1 to 3 scenes: hold a
  scene across the beats that make one point, and cut only when the picture has to change. Chapter labels,
  questions and the narration itself come from the script and are not repeated here.
  Scene ids: <chapterId>-s1, <chapterId>-s2, <chapterId>-s3.
- Pick the scene type that makes the point of those beats visible. Vary the types across the video: the same type
  three times in a row feels like a slideshow, and no one type is more than ${Math.round(SCENE_SHARE_MAX * 100)}% of the scenes (check "scene-share").
  This video is told as "${recipe.name}": it suits ${recipe.scenes.prefer.join(", ")}${recipe.scenes.avoid.length ? ` and does not suit ${recipe.scenes.avoid.join(", ")}` : ""}; let that lead the staging so it does not look like the videos before it.${recent ? `\n  The channel's last videos, to avoid repeating (recipe and scene counts):\n${recent.split("\n").map((l) => `  ${l}`).join("\n")}` : ""} A spot scene (one picture, one word) is a pause, not a way to tell:
  at most a quarter of the video's scenes are spot scenes, never the opening scene, and never for a number (a year
  or a term goes on a stamp, a figure on a stat). The opening scene shows the hook's tension (versus, lineup,
  tableau…); a figure there comes only from a claim the editor confirmed in full, never a "partly" or "unverified"
  one (law L-002).
- A title (the "title" prop) is written in words the narration of its scene says, so the viewer reads what they
  hear; only the closing call to comment may say it its own way.
- Every chapter, the hook and the outro included, opens on an illustration of what it is about, on screen as the
  chapter starts: never on ${UNDRAWN.slice(0, -1).join(", ")} or ${UNDRAWN.at(-1)}, which come after the picture (check "chapter-opens-drawn"). When
  a lineup or a tableau opens a chapter, cue its first thing on the first words.
- A stamp is a card that holds a word: use it when the point is the word itself (a name, a term, a year), not as the
  default for a chapter. When the beats move along a path or through time use journey; when they show a figure use stat
  (or compare, units); when they show things changing use tableau. Reach for stamp and callouts last, so the pictures,
  not cards of text, carry the video: at most ${STAMP_SHARE * 100}% of the scenes are stamps (check "stamp-share").
- An open-stage scene has no layout: you direct it yourself. Reach for it first whenever something happens in the
  narration (it boils, dries, falls, breaks, is lifted out, is fought over), and let the action tell the point instead of
  a label. Think as an animator: one thing leads the eye at a time; a thing gathers itself before it goes (a small
  squash, k 0.85) and gives when it lands; heavy things fall, light ones float; the camera goes in for a detail and comes
  out for the result; a scene can begin exactly where the one before it ended (same place, same size, transition "cut"),
  so the story reads as one take. Never let a scene be things fading in where they stand. A cue is the first time its words
  are said in the scene: when a word comes twice, quote enough of the phrase to name the one you mean. A thing grows from
  its centre, so what stands on something (a flame, a plant) also needs a y that keeps its foot in place. Every open
  stage has its place ("places"): where the story happens at that moment, named or clearly meant by the narration (the
  hearth where the pan stands, the yard by the creek where the crackers dry), never a plain coloured field. Ask for each
  in newArt with a name starting "${PLACE_PREFIX}" ("${PLACE_PREFIX}kitchen-day") and describe the whole tall frame, 1080 by 1920: what is far, what
  is near, the ground or table the things stand on (its back edge at about y 960, so they stand between there and y 1190),
  what lies in front of it down to the bottom, the light, and at least eight things that belong to that place and that
  work. A place stays still: never turn, spin or slide it, and keep the camera's moves few and slow. Time passes in the light:
  the same place again, drawn at night. What the scene is about stands in front of it, large (400 px wide is small; aim for
  600 to 900), on that ground, in colours the place does not have. Things leave the stage by its sides. Ask in newArt for the layers
  you will move apart (the pot, its lid, the water, the rice), say in each description that they share one 400-unit box,
  the pot's, so that laid over each other they make one picture, and put them on the pot with x 0 and y 0 (check
  "open-stage").
- A tableau scene stages things that live through several steps of one scene (a plate gets its pieces, they split into
  two groups, one is picked out): use it for a process or a change in what is held, never for one picture. A process of
  three or more steps done in one place (crack the eggs → beat them → pour them into the pan) is a tableau: the things
  stay on screen and change from one step to the next. A lineup is only for 2 to 4 separate things side by side
  (variants, a before/after), never for the steps of a process. Each step starts on a phrase of the narration and
  says which things stand in which layout and arrive how, and each step shows something new (a thing arrives, leaves,
  changes layout, pose or place, or is marked): an ingredient poured into the pan is a thing of its own, so the step
  that names it brings it in (check "tableau"). Steps start at least ${STEP_WORDS_APART} words apart in the narration, so a
  list read quickly ("A, B, C, D") cannot be one step each: bring those things in together in one step, or give the
  list its own scene. A layout holds only as many things as its range says (hero 5, row 14): count the "who" of every
  step before you write it, and use rows, grid or pile for more ("hero" holds 5, so a sixth thing means "row"). Every step must show something new, so
  a step that only names what is already on screen gets merged into the step before it. A thing marked container: true
  is two pictures: ask for "<art>-back" and "<art>-front" in newArt, never one. Set the scene's motion to "none" and give it no focus. Layouts: ${JSON.stringify(catalog.tableauLayouts)}. Moves: ${JSON.stringify(catalog.tableauMoves)}.
  Its things are code-drawn tokens or vector illustrations, asked for in newArt like any picture.
- Each illustration stands for one thing. Never put one picture under two different words or labels; ask for a
  picture of each thing that is named. Show one illustration in at most ${ART_SCENES} scenes, and never in two scenes
  one after the other: when the scene changes, the picture changes.
- propsJson is the scene's props as a JSON string that satisfies that type's schema. Respect every maxLength:
  on-screen labels are a few words. Labels are in ${channel.editorial.language}.
- Time things to the voice: give an element the cue of the words that name it, so it appears as it is mentioned.
  Something new appears at least every ${CUE_GAP_SEC} seconds of a scene, about every
  ${Math.round(CUE_GAP_SEC * channel.speech.wordsPerSec * 0.85)} words of its narration (pauses at punctuation slow the
  voice down). Prefer an element on its cue: a chip, a label, an item. Marks are few (${MARKS_PER_VIDEO} in the whole
  video) and effects rarer still, so they cannot carry the rhythm. A new element needs room of its own, clear of the
  other texts and pictures (law L-005), and a figure on it is one the narration says (law L-002). A long beat with
  nothing new to show is split into a second or third scene (check "cue-gap").
  A cue is a phrase copied word for word from the text of that same scene's beats.
- Sound: routine effects are added automatically (a soft pop for each element that appears on a cue, a whoosh at
  chapter changes), so leave "sfx" empty for most scenes. For the two or three moments of the whole video that
  deserve a marked sound, add one: ${JSON.stringify(catalog.sounds)}. Each has a sound name and an "at" cue.
- Picture finish: every scene already gets a transition (cross-fade inside a chapter, a slide at a chapter change)
  and a slow camera move, so leave "transition" and "motion" as empty strings unless a moment calls for a
  particular one. Transitions: ${JSON.stringify(catalog.transitions)}. The special ones (${catalog.specialTransitions.join(", ")})
  may be set on one scene of the whole video at most, at its sharpest turn; most videos need none. Motions:
  ${JSON.stringify(catalog.motions)}.
- Effects are for the few moments that earn them, at most four or five in the video; an effect on every scene is
  noise. Each has a type, a target and an "at" cue. Types: ${JSON.stringify(catalog.effects)}.
  Targets: ${JSON.stringify(catalog.effectTargets)}. Leave "effects" empty otherwise.
- Focus: ${catalog.focus}. Give a scene "focus" as one item (target from ${JSON.stringify(Object.keys(catalog.effectTargets))},
  zoom, and an "at" cue spoken in that scene), or leave it empty; most scenes have none.
- Marks are hand-drawn strokes on an on-screen text, drawn as a phrase is spoken: for the few words the viewer
  must take away, at most ${MARKS_PER_VIDEO} in the video and ${MARKS_PER_SCENE} in a scene; most scenes have none. The style
  carries meaning: ${JSON.stringify(catalog.marks)}. Each scene type lists, under "marks", the texts it can mark
  and their kind; a kind allows only some styles: ${JSON.stringify(catalog.markKinds)}. A mark gives the text
  by its path in propsJson ("title", "left.note", array items by position from 0 such as "chips.1.text"), a
  style, and an "at" cue spoken after that text has appeared. Leave "marks" empty otherwise.
- Ask for the illustrations this video needs. List each in newArt with an English kebab-case name ("egg-coffee-cup",
  never unaccented Vietnamese such as "nha-go"; a proper name keeps its own spelling) and a description an
  illustrator can draw from: one simple object or a small composition, seen from the front or three-quarter view,
  recognisable at thumbnail size, no text, no real person's face. Set "medium" to "vector" for these.
  For the one or two subjects whose point is richness that a flat drawing cannot carry (a crowded street, a
  textured material, a landscape), set "medium" to "raster": it is painted by an image model when one is
  available and drawn as a vector otherwise, so describe it fully either way. A callouts scene labels parts of ONE
  picture, so it uses an illustration from newArt (not a shared one) whose "parts" lists every label of that scene, each a thing
  the picture can clearly show on its own (law L-009). Give each label a "part" in its props: an English kebab-case
  name of the element it points at ("pin", "rattan-hoop"), different for every label, and list those names as the
  picture's "parts" (instead of the label texts); the illustrator tags that element with its name and Vedee places the
  label beside it with a line to it, so name the part, never the position. Something the
  picture cannot show goes in a title or another scene, not in a label. Reuse one illustration across scenes where it is
  the same thing; ask for at most ${NEW_ART} (${STAGE_ART} when the video has open-stage scenes, whose layers count one by one). Every name you reference must either be a shared illustration listed above
  or be in newArt.`;

  const previousArt = () => (fs.existsSync(path.join(dir, "6-art-brief.json")) ? read(path.join(dir, "6-art-brief.json")).art : []);
  const usedNames = (draft) => new Set([...Object.keys(existingArt), ...draft.newArt.map((a) => a.name)]);
  const convert = (draft) => {
    const errors = [];
    const sb = {
      scenes: draft.scenes.map((sc) => {
        let props = {};
        try {
          props = JSON.parse(sc.propsJson);
        } catch {
          errors.push(`scene ${sc.id}: propsJson is not valid JSON`);
        }
        return {
          id: sc.id,
          type: sc.type,
          beats: sc.beats,
          props,
          ...(sc.sfx.length ? { sfx: sc.sfx } : {}),
          ...(sc.transition ? { transition: sc.transition } : {}),
          ...(sc.motion ? { motion: sc.motion } : {}),
          ...(sc.effects.length ? { effects: sc.effects.map((e) => ({ type: e.type, ...(e.target ? { target: e.target } : {}), ...(e.at ? { at: e.at } : {}) })) } : {}),
          ...(sc.marks.length ? { marks: sc.marks } : {}),
          ...(sc.focus?.length ? { focus: sc.focus[0] } : {}),
        };
      }),
    };
    for (const a of draft.newArt) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.name)) errors.push(`newArt name "${a.name}" must be English kebab-case ASCII`);
    const limit = artLimit(draft.scenes);
    if (draft.newArt.length > limit) errors.push(`asked for ${draft.newArt.length} new illustrations; the limit is ${limit}`);
    errors.push(...checkArtBrief(draft.newArt));
    // A redo after the director's review changes only the scenes that were returned; the rest stay as they were.
    const scoped = previous ? scopeToReturned({ previous, previousArt: previousArt(), sb, newArt: draft.newArt, notes, script: s }) : { sb, art: draft.newArt };
    const artParts = new Map(scoped.art.map((a) => [a.name, a.parts ?? null]));
    return { sb: scoped.sb, art: scoped.art, problems: [...errors, ...checkStoryboard(scoped.sb, s, catalog, validateProps, { knownArt: new Set([...usedNames(draft), ...scoped.art.map((a) => a.name)]), strictTypes: true, claims, artParts, glyphs, pace: channel })] };
  };

  let sb;
  let art;
  const { usage, problems } = await makeChecked({
    redo: 2,
    make: (redo) =>
      askOrder({ workspace, dir, channel }, {
        ...callOf("storyboard"),
        system: system(channel),
        schema: draftSchema,
        effort: "high",
        user: redo ? `${base}\n\nYour previous draft:\n${JSON.stringify(redo.previous.data, null, 2)}\n\nAn automatic check found these problems. Fix them and return the full corrected storyboard:\n- ${redo.problems.join("\n- ")}` : base,
      }),
    check: (out) => {
      const converted = convert(out.data);
      sb = converted.sb;
      art = converted.art;
      return converted.problems;
    },
  });
  const scenes = sb.scenes;
  const notesFile = path.join(dir, "work", "storyboard-notes.json");
  if (previous && problems.length) {
    // A redo after the director's review that still fails the check must not replace the storyboard that was reviewed:
    // the attempt goes to work/storyboard-rejected.json and the notes stay in work/storyboard-notes.json for the next try.
    fs.mkdirSync(path.join(dir, "work"), { recursive: true });
    write(path.join(dir, "work", "storyboard-rejected.json"), { notes, storyboard: sb, art, problems });
    return { problems, usage, summary: `kept the storyboard that was reviewed; the attempt is in work/storyboard-rejected.json (${problems.length} problem(s))` };
  }
  write(path.join(dir, "6-storyboard.json"), sb);
  write(path.join(dir, "6-art-brief.json"), { art: art.map(withParts) });
  // The notes are answered, and a rejected attempt is no longer the story.
  for (const f of [notesFile, path.join(dir, "work", "storyboard-notes.sha"), path.join(dir, "work", "storyboard-rejected.json")]) fs.rmSync(f, { force: true });
  const summary = `${scenes.length} scenes (${[...new Set(scenes.map((x) => x.type))].join(", ")}), ${art.length} new illustrations`;
  return { problems, usage, summary };
}
