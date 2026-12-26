// Creative direction: what makes one video look and sound unlike the last. (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import path from "node:path";
import { readChannel } from "../channel.mjs";
import { projectsPath } from "../paths.mjs";
import { tolerance } from "../tolerance.mjs";
import { loadCatalog } from "../catalog.mjs";
import { DIRECTION_FILE, callOf, hasArtifact, need, read, readDirection, schemaOf, write } from "./shared.mjs";
import { BACKDROP_PREFIX, stripBackdropPrefix } from "./art.mjs";
import { checkArtBrief } from "./storyboard.mjs";
import { lawsFor } from "./laws.mjs";
import { MELODY_NOTES, MUSIC_KIT } from "./sound.mjs";
import { askOrder, makeChecked, system } from "./work.mjs";

/** The narrators a channel allows; a channel that lists none allows only its default voice. */
export const channelVoices = (channel) => channel.voices ?? [{ name: channel.voice, region: "", note: "" }];

/**
 * Who narrates this project: the art director's choice when the channel allows it, else the channel's default.
 * core/pipeline/voice.py resolves it the same way.
 */
export const projectVoice = (dir, channel) => {
  const chosen = readDirection(dir)?.voice;
  return chosen && channelVoices(channel).some((v) => v.name === chosen) ? chosen : channel.voice;
};

const hex = (c) => /^#[0-9a-f]{6}$/i.test(c);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const luminance = (c) => {
  const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const colourDistance = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
/** `top` multiplied over `base`, as mix-blend-mode: multiply does. */
const multiply = (base, top) => `#${rgb(base).map((v, i) => Math.round((v * rgb(top)[i]) / 255).toString(16).padStart(2, "0")).join("")}`;
/** `top` painted over `base` at the given opacity. */
const mix = (base, top, alpha) => `#${rgb(base).map((v, i) => Math.round(v * (1 - alpha) + rgb(top)[i] * alpha).toString(16).padStart(2, "0")).join("")}`;

/** Directions already used by this channel's other projects: shown to the art director as things not to repeat. */
export function directionLedger(workspace, channelId, exceptId) {
  const base = projectsPath(workspace);
  const ids = fs.readdirSync(base).filter((id) => id !== exceptId && fs.existsSync(path.join(base, id, "project.json")) && read(path.join(base, id, "project.json")).channel === channelId);
  // Projects made without a direction all wear the channel's default look, so that look is taken too.
  const usesDefault = ids.filter((id) => !fs.existsSync(path.join(base, id, DIRECTION_FILE)));
  const channel = readChannel(workspace, channelId);
  const house = usesDefault.length
    ? [{ project: `channel default look (${usesDefault.join(", ")})`, concept: "The channel's default look.", palette: channel.theme.colors, background: "faint wavy lines on cream paper", artStyle: channel.editorial.artStyle, motion: { sceneTransition: channel.vfx.transition.scene, chapterTransition: channel.vfx.transition.chapter, camera: channel.vfx.motion, grain: channel.vfx.grain }, music: "plucked zither melody in a major pentatonic at 92 bpm over a warm pad, woodblock" }]
    : [];
  return house.concat(fs
    .readdirSync(base)
    .filter((id) => id !== exceptId && fs.existsSync(path.join(base, id, DIRECTION_FILE)) && fs.existsSync(path.join(base, id, "project.json")))
    .filter((id) => read(path.join(base, id, "project.json")).channel === channelId)
    .map((id) => {
      const d = read(path.join(base, id, DIRECTION_FILE));
      return { project: id, concept: d.concept, palette: d.palette, background: d.background, backdrops: (d.backdrops ?? []).map((b) => b.description), artStyle: d.artStyle, motion: d.motion, music: d.music };
    }));
}

export function checkDirection(d, catalog, ledger, script, channel) {
  const problems = [];
  // The narrator is one of the channel's voices: the brand allows a regional accent, not any voice.
  // (A direction made before voices could be chosen has none; the channel's default narrates it, and the schema
  // still requires one of every new direction.)
  if (channel && d.voice !== undefined) {
    const allowed = channelVoices(channel).map((v) => v.name);
    if (!allowed.includes(d.voice)) problems.push(`voice "${d.voice}" is not one of the channel's narrators (${allowed.join(", ")})`);
  }
  // Background and backdrops.
  if (!(d.background.ambience in catalog.ambience)) problems.push(`background.ambience "${d.background.ambience}" is not one of ${Object.keys(catalog.ambience).join(", ")}`);
  if (d.background.ambienceAmount < 0 || d.background.ambienceAmount > 1) problems.push("background.ambienceAmount must be between 0 and 1");
  if (d.backdrops.length > 3) problems.push(`at most 3 backdrops, got ${d.backdrops.length}`);
  const chapterIds = new Set(script.chapters.map((c) => c.id));
  const taken = new Set();
  for (const b of d.backdrops) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.name)) problems.push(`backdrop name "${b.name}" must be English kebab-case ASCII`);
    // Check "backdrop-name": the art phase adds BACKDROP_PREFIX itself, so a name that already carries it comes out
    // "backdrop-backdrop-…" (28/11/2026). direction() strips it from what it writes; this catches a file edited by hand.
    if (b.name.startsWith(BACKDROP_PREFIX)) problems.push(`backdrop name "${b.name}" starts with "${BACKDROP_PREFIX}", which the art phase adds itself; write "${b.name.slice(BACKDROP_PREFIX.length)}" [check backdrop-name]`);
    for (const c of b.chapters) {
      if (!chapterIds.has(c)) problems.push(`backdrop "${b.name}" names chapter "${c}", which the script does not have (${[...chapterIds].join(", ")})`);
      if (taken.has(c)) problems.push(`chapter "${c}" has two backdrops; a chapter gets at most one`);
      taken.add(c);
    }
  }
  problems.push(...checkArtBrief([{ name: "background texture", description: d.background.texture }, ...d.backdrops]));
  const p = d.palette;
  for (const [k, v] of Object.entries(p)) if (!hex(v)) problems.push(`palette.${k} "${v}" is not a #rrggbb colour`);
  if (problems.length) return problems;
  // Legibility is brand, not taste: these pairs carry text.
  // Law L-004 (check "contrast"): every pair of colours that carries text stays clearly readable.
  const readable = tolerance("readable");
  for (const [a, b, min, what] of [
    ["ink", "paper", readable.contrastText, "captions on the background"],
    ["ink", "card", readable.contrastText, "labels"],
    ["card", "red", readable.contrastLarge, "text on accent buttons"],
    ["card", "green", readable.contrastLarge, "text on second-colour buttons"],
    ["red", "paper", readable.contrastLarge, "titles on the background"],
  ]) {
    const c = contrast(p[a], p[b]);
    if (c < min) problems.push(`palette: ${a} on ${b} has contrast ${c.toFixed(1)}, needs ${min} (${what})`);
  }
  if (colourDistance(p.paper, p.paperDark) > 60) problems.push("palette: paperDark must be a slightly deeper shade of paper (it is the vignette), not a different colour");
  // Law L-008 (check "calm-motion"): a special transition is for one scene, never the video's default.
  for (const key of ["sceneTransition", "chapterTransition"]) {
    if (catalog.specialTransitions.includes(d.motion[key])) problems.push(`motion.${key} "${d.motion[key]}" is a special transition, for one scene at most, never the default [law L-008]; choose from ${Object.keys(catalog.transitions).filter((t) => !catalog.specialTransitions.includes(t)).join(", ")}`);
  }
  if (!(d.motion.sceneTransition in catalog.transitions)) problems.push(`motion.sceneTransition "${d.motion.sceneTransition}" is not one of ${Object.keys(catalog.transitions).join(", ")}`);
  if (!(d.motion.chapterTransition in catalog.transitions)) problems.push(`motion.chapterTransition "${d.motion.chapterTransition}" is not one of ${Object.keys(catalog.transitions).join(", ")}`);
  if (d.motion.camera !== "auto" && !(d.motion.camera in catalog.motions)) problems.push(`motion.camera "${d.motion.camera}" is not "auto" or one of ${Object.keys(catalog.motions).join(", ")}`);
  if (d.motion.grain < 0 || d.motion.grain > 0.15) problems.push("motion.grain must be between 0 and 0.15");
  if (d.motion.markRoughness !== undefined && (d.motion.markRoughness < 0 || d.motion.markRoughness > 3)) problems.push("motion.markRoughness must be between 0 and 3");
  if (d.motion.feel !== undefined && !(d.motion.feel in catalog.feels)) problems.push(`motion.feel "${d.motion.feel}" is not one of ${Object.keys(catalog.feels).join(", ")}`);
  if (d.motion.finish !== undefined && !(d.motion.finish in catalog.finishes)) problems.push(`motion.finish "${d.motion.finish}" is not one of ${Object.keys(catalog.finishes).join(", ")}`);
  if (d.motion.titleStyle !== undefined && !(d.motion.titleStyle in catalog.titleStyles)) problems.push(`motion.titleStyle "${d.motion.titleStyle}" is not one of ${Object.keys(catalog.titleStyles).join(", ")}`);
  // The paper texture is multiplied over everything, text included, and is darkest where it shows its shade.
  // Captions must stay readable there too (law L-004).
  if (d.motion.paper && d.motion.paper.kind !== "none") {
    const { kind, amount } = d.motion.paper;
    if (!(kind in catalog.papers)) problems.push(`motion.paper.kind "${kind}" is not one of ${Object.keys(catalog.papers).join(", ")}`);
    if (amount < 0 || amount > 0.4) problems.push("motion.paper.amount must be between 0 and 0.4");
    const shade = mix("#ffffff", catalog.paperShade, Math.min(Math.max(amount, 0), 0.4));
    const [ink, ground] = [multiply(p.ink, shade), multiply(p.paper, shade)];
    if (contrast(ink, ground) < readable.contrastText) problems.push(`motion.paper: under the paper texture at ${amount}, ink on paper falls to contrast ${contrast(ink, ground).toFixed(1)}, needs ${readable.contrastText}; lower the amount`);
  }
  // A highlight mark is the accent at 35% over a card; label text (ink) must stay readable on it (law L-004).
  const highlight = mix(p.card, p.red, 0x59 / 255);
  if (contrast(p.ink, highlight) < readable.contrastHighlight) problems.push(`palette: ink on a highlight mark (red at 35% over card, ${highlight}) has contrast ${contrast(p.ink, highlight).toFixed(1)}, needs ${readable.contrastHighlight}`);
  // Not a repeat: background and accent together must be clearly unlike every earlier project's, and so must the
  // way scenes change (the pair of transitions inside and between chapters).
  for (const old of ledger) {
    if (old.motion && old.motion.sceneTransition === d.motion.sceneTransition && old.motion.chapterTransition === d.motion.chapterTransition)
      problems.push(`motion: ${d.motion.sceneTransition} inside chapters and ${d.motion.chapterTransition} between them is what ${old.project} uses; change at least one`);
    if (colourDistance(p.paper, old.palette.paper) + colourDistance(p.red, old.palette.red) < 90)
      problems.push(`palette is too close to ${old.project} (background ${old.palette.paper}, accent ${old.palette.red}); go somewhere else`);
  }
  return problems;
}

export async function direction({ workspace, dir, project, channel }) {
  const s = need(dir, "script");
  const b = hasArtifact(dir, "brief") ? need(dir, "brief") : null;
  const catalog = loadCatalog(workspace, channel.id, project.id);
  const ledger = directionLedger(workspace, channel.id, project.id);
  const schema = schemaOf("direction");

  const base = `You are the art director for one video. Decide how this particular video looks, moves and sounds.

The video:
${JSON.stringify({ title: s.title, brief: b ? { intent: b.intent, goal: b.goal, tone: b.tone } : undefined, narration: s.chapters.map((c) => ({ chapter: c.label || c.id, text: c.beats.map((x) => x.text).join(" ") })) }, null, 2)}

What is fixed by the channel and not yours to change: the vertical format, the structure
(hook, chapters, a closing question), the caption style, and the look of the chapter label and question pill
(drawn only when the script gives them).
${lawsFor(workspace, channel, "direction")}

Everything else is yours, and it should come from this topic, not from a house style: its era, its place, its
materials, its mood. A video about a street food from the 1910s and one about a mountain festival should not be
mistaken for each other with the sound off, or with the picture off.
${ledger.length ? `\nThese directions have already been used on this channel. Treat them as taken: a different palette family, a different background idea, a different drawing manner, a different musical feel.\n${JSON.stringify(ledger, null, 2)}\n` : ""}
Fill in:
- concept: the visual and sonic idea in two or three sentences, and where in the topic it comes from.
- differs: one sentence on what sets it apart${ledger.length ? " from the directions above" : " from a generic explainer"}.
- palette: eight #rrggbb colours by role. paper = background; paperDark = a slightly deeper shade of paper for the
  vignette; card = the surface of labels and cards; ink = all text and outlines; red = the accent (titles,
  highlights, the stamp); green and blue = second and third colours for buttons and details; tan = a neutral fill
  for large shapes such as land on a map. Light on dark or dark on light are both fine. Text must stay easy to
  read: ink against paper and card needs strong contrast, and card-coloured text sits on red and green buttons.
- background: what the whole video sits on. It has to carry the concept: a flat colour is not a place.
  texture = a repeating tile for an illustrator to draw: its motif (taken from the topic), how dense, how quiet;
  it stays faint. ambience = slow movement in the air that makes the setting alive, one of
  ${JSON.stringify(catalog.ambience)}; ambienceAmount from 0 (barely there) to 1 (rich).
- backdrops: up to three pieces of scenery that say where we are, each for the chapters it belongs to (chapter
  ids: ${JSON.stringify(s.chapters.map((c) => c.id))}); a chapter not listed has none. Name each in English
  kebab-case ("hanoi-old-quarter-night", never unaccented Vietnamese such as "pho-co-dem"), without a "backdrop-" prefix: Vedee adds it. A backdrop is a tall
  1080×1920 frame described for an illustrator: skylines, rooftops, shop fronts, landscape, sky, hanging things.
  It sits behind the main illustrations and behind text, so describe silhouettes and large quiet shapes in
  colours close to the background, with at most a few small points of light; the middle band of the frame is
  hidden behind captions, so put the interest in the top third and along the bottom edge. Use them to show the
  story moving from place to place; leave the list empty only if one setting truly covers everything.
- artStyle: the illustration manner in three or four sentences: line (weight, evenness, colour), how shapes are
  filled, how much detail, what it should remind the viewer of. Name the palette colours to use.
- motion: sceneTransition and chapterTransition from ${JSON.stringify(Object.keys(catalog.transitions).filter((t) => !catalog.specialTransitions.includes(t)))}
  (transitions should go almost unnoticed: the story moves, not the frame); camera
  from ${JSON.stringify(["auto", ...Object.keys(catalog.motions)])} ("auto" alternates moving in and out); grain
  between 0 (clean) and 0.15 (rough paper); markRoughness between 0 (ruler-straight) and 3 (scribbled), how the
  hand-drawn rings, underlines and marker strokes on texts should look in this drawing manner; paper, a texture
  laid over the whole frame, kind from ${JSON.stringify(catalog.papers)} and amount between 0 and 0.4 (how strongly it
  shows; 0.2 to 0.3 reads as paper without dulling the colours); drawOn, whether each illustration is drawn on
  stroke by stroke as it appears, outlines first and fills after (true suits a hand-drawn, storytelling manner;
  false keeps illustrations popping in whole, for a crisper, faster feel); titleStyle, how the large titles and words
  come in, from ${JSON.stringify(catalog.titleStyles)} (a title that carries a hand-drawn mark always pops); feel,
  how labels, stamps and illustrations arrive, from ${JSON.stringify(catalog.feels)}; finish (optional), how the illustrations are printed, from ${JSON.stringify(catalog.finishes)} (misprint suits a two-colour print or riso manner and makes the artStyle's "colour printed slightly off the outline" true on screen; leave it out for a clean flat manner); light (optional), film light and depth: "warm" or "cool" puts a soft pool of light behind the subject, darkens the corners, brings the lights up at the start and lets the backdrop move slower than the pictures; "arc" starts cool and ends warm, for a story that goes from night to morning or from a question to its answer; "none" for a flat printed manner. Choose for the mood: calm
  topics cut and move less.
- acceptance: you are also the one who will accept or return each specialist's work, so say now what you will
  look for, beyond the obvious. For each of storyboard, art, music, sound and video give two to four concrete,
  checkable points that follow from your concept (for example "every illustration has one warm light source").
- music: a brief for a composer who writes a short looping instrumental bed: tempo feel, mood, the character of
  the lead instrument, how busy. No lyrics, nothing that fights a speaking voice. A small synthesiser plays it, so
  ask only for what it has: an eight-bar loop in 4/4 at 60–132 bpm; a melody of at least ${MELODY_NOTES} notes (a tune,
  not a drone) on one lead of ${MUSIC_KIT.lead}; a pad of ${MUSIC_KIT.pad}; percussion of ${MUSIC_KIT.percussion}; a
  scale of ${MUSIC_KIT.scale}. Name no other instrument (no guitar, đàn bầu, strings or drums), no other metre and no
  key change: the composer would have to replace it with the nearest thing on the list.
- sound: a brief for a sound designer: what the small interface sounds (a label appearing, a stamp, a swish, a
  chime) should feel like they are made of.
- voice: the narrator for this video, by name, one of the channel's voices:
${JSON.stringify(channelVoices(channel), null, 2)}
  Choose by where the story lives: a dish, a custom or a place of the South is told in a southern accent, of the
  North in a northern one, of the Centre in a central one. When the story is the whole country or no region in
  particular, take the channel's default, ${channel.voice}.`;

  const { out: res, usage, problems } = await makeChecked({
    redo: 2,
    make: async (redo) => {
      const made = await askOrder({ workspace, dir, channel }, {
        ...callOf("direction"),
        system: system(channel),
        schema,
        effort: "high",
        user: redo ? `${base}\n\nYour previous answer:\n${JSON.stringify(redo.previous.data, null, 2)}\n\nAn automatic check found these problems. Keep the idea, fix them, and return the full direction:\n- ${redo.problems.join("\n- ")}` : base,
      });
      stripBackdropPrefix(made.data);
      return made;
    },
    check: (out) => checkDirection(out.data, catalog, ledger, s, channel),
  });
  write(path.join(dir, DIRECTION_FILE), res.data);
  return { problems, usage, summary: `${res.data.concept}\npalette: ${Object.values(res.data.palette).join(" ")}  |  ambience ${res.data.background.ambience}, ${res.data.backdrops.length} backdrop(s)  |  ${res.data.motion.sceneTransition}/${res.data.motion.chapterTransition}, camera ${res.data.motion.camera}` };
}
