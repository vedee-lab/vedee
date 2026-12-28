// The director's reviews of the illustrations and of the rendered video. (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import path from "node:path";
import { addUsage, callOf, read, readDirection, schemaOf } from "./shared.mjs";
import { lawsFor } from "./laws.mjs";
import { BACKDROP_PREFIX, artUsage, orderedArt } from "./art.mjs";
import { askOrder, criteriaFor, logWork, system } from "./work.mjs";
import { CUE_GAP_SEC, SPOT_SHARE } from "./storyboard.mjs";

// ------------------------------------------------------------------ the director's reviews
//
// The director looks at the work with its own eyes: a sheet of the illustrations after they are drawn,
// and one frame per scene after the video is rendered. Only real defects are returned; taste is not.

const reviewSchema = schemaOf;

const directorIntro = (workspace, dir, channel, phase) => {
  const d = readDirection(dir);
  return `You are the director of this video. You set its direction, you handed out the work, and now you accept or return it.
${d ? `Your concept: ${d.concept}\nYour style brief: ${d.artStyle}\nYour palette: ${JSON.stringify(d.palette)}` : "This project has no creative direction of its own; it uses the channel's default look."}
${lawsFor(workspace, channel, phase)}`;
};

/** Reviews the sheet of illustrations. Returns the items to redraw, each with a note for its illustrator. */
export async function reviewArt({ workspace, dir, channel, sheet }) {
  const brief = orderedArt(dir);
  const usage = artUsage(dir);
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("review-art"),
    system: system(channel),
    schema: reviewSchema("review-art"),
    effort: "medium",
    images: [sheet],
    user: `${directorIntro(workspace, dir, channel, "art")}
The image is a sheet of every illustration drawn for the video, each with its name underneath, on the video's real background. Backdrops, if any, are the tall frames at the bottom.

What was ordered:
${JSON.stringify(brief.map((a) => ({ name: a.name, description: a.description, usedIn: usage[a.name] ?? [] })), null, 2)}

Judge each illustration against the order and these criteria:
${criteriaFor(dir, "art").map((c) => `- ${c}`).join("\n")}

Return one entry per illustration and backdrop on the sheet. Set ok to false only for a real defect a viewer would notice: it is not what was ordered, it cannot be recognised at its size, it breaks the palette or the set, it is cut off, it is nearly invisible on the background, or it breaks a law. In severity, say "blocker" for a defect that makes the video look broken, "minor" for a flaw worth a note that a viewer would see only on a second look, and "none" when ok. In note, say exactly what to change, in one or two sentences an illustrator can act on. Leave note empty when ok. Do not return work for differences of taste.`,
  });
  logWork(dir, "review-art", { review: res.data });
  return { ...res.data, usage: res.usage };
}

/** Reviews one frame per scene of the rendered video. Each scene comes back ok, or with what to fix and who fixes it. */
/**
 * From each scene to the pictures it shows (brief P9): the illustrations named in its props, and the backdrop of its
 * chapter (named as the art phase names it, BACKDROP_PREFIX + name). Worked out from the storyboard, the script and the
 * direction; it is never written into 6-art-brief.json (invariant I4).
 * @returns {Record<string, { illustrations: string[], backdrop: string|null }>}
 */
export const pictureTrace = (sb, script, direction) => {
  const chapterOf = new Map(script.chapters.flatMap((c) => c.beats.map((b) => [b.id, c.id])));
  return Object.fromEntries(
    sb.scenes.map((sc) => {
      const found = JSON.stringify(sc.props).match(/"(?:art|emblem)":"[^"]+"/g) ?? [];
      const backdrop = (direction?.backdrops ?? []).find((b) => b.chapters.includes(chapterOf.get(sc.beats[0])));
      return [sc.id, { illustrations: [...new Set(found.map((m) => m.split('"')[3]))], backdrop: backdrop ? `${BACKDROP_PREFIX}${backdrop.name}` : null }];
    }),
  );
};

/**
 * The pictures a blocker about art is about: the names the director gave in `art` (only those that exist), else every
 * picture of the scene. The note's own words are never searched, so a note that says "bat-pho" does not reach "bat-pho-bo".
 * @param {{art?: string[]}} blocker  an entry of the director's review of the video
 * @param {string[]} known  every picture the video has: illustrations, backdrops and the tile (orderedArt)
 * @param {string[]} inScene  the pictures the scene shows
 */
export const picturesNamed = (blocker, known, inScene = []) => {
  const named = (blocker.art ?? []).filter((n) => known.includes(n));
  return named.length ? [...new Set(named)] : inScene;
};

/**
 * What the director's notes on a video mean. Every blocker keeps the video from being accepted; only those a maker
 * can act on (the scene designer: "storyboard", the illustrators: "art") are sent back. A blocker in the renderer's
 * code ("code", or a blocker wrongly marked "none") is not returned, but stays open.
 */
export function classifyReview(scenes) {
  const open = scenes.filter((x) => !x.ok && x.severity === "blocker");
  const returned = open.filter((x) => x.fix === "storyboard" || x.fix === "art");
  // When the scene designer redoes the storyboard anyway, the director's minor staging notes go along: they cost
  // nothing more then, and would otherwise reach the owner's gate unfixed. They never start a round on their own.
  const minors = returned.some((x) => x.fix === "storyboard")
    ? scenes.filter((x) => !x.ok && x.severity === "minor" && x.fix === "storyboard").map((x) => ({ ...x, note: `(minor, fix it if the scene changes anyway) ${x.note}` }))
    : [];
  // A blocker whose fix is "none" contradicts itself (something needs doing, and nobody is to do it): that is a fault
  // of the director's answer, not of the video, so reviewVideo asks once more before the answer is used.
  return { open, returned: [...returned, ...minors], inCode: open.filter((x) => x.fix !== "storyboard" && x.fix !== "art"), invalid: open.filter((x) => x.fix === "none") };
}

/**
 * What \`vedee metrics\` measured on the rendered video (work/metrics.json), told to the director in words: the longest
 * stretch with nothing new on screen and where, the events per minute, and the share of each scene type. Empty when
 * nothing was measured.
 */
export const metricsNote = (dir) => {
  const file = path.join(dir, "work", "metrics.json");
  if (!fs.existsSync(file)) return "";
  // Measurements older than the voice or the video describe another render: a project may keep work/metrics.json in
  // git, and a re-voice or re-render does not rewrite it. Then the director is told nothing rather than something old.
  const id = path.basename(dir);
  const newer = [path.join(dir, "timeline.json"), path.join(dir, "out", `${id}.mp4`)].filter((f) => fs.existsSync(f) && fs.statSync(f).mtimeMs > fs.statSync(file).mtimeMs);
  if (newer.length) return "";
  let m;
  try {
    m = read(file);
  } catch {
    return "";
  }
  if (!m || typeof m !== "object") return "";
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const said = [];
  if (num(m.seconds) && num(m.scenes)) said.push(`${m.seconds} s, ${m.scenes} scenes`);
  if (num(m.events) && num(m.eventsPerMinute)) said.push(`${m.events} visual events (${m.eventsPerMinute} a minute)`);
  const facts = [];
  if (said.length) facts.push(`Measured on this render (vedee metrics): ${said.join(", ")}.`);
  if (num(m.longestQuiet?.seconds) && typeof m.longestQuiet?.after === "string") facts.push(`The longest stretch with nothing new on screen is ${m.longestQuiet.seconds} s, after an event in ${m.longestQuiet.after}.`);
  const types = Object.entries(m.sceneTypes ?? {}).filter(([, v]) => num(v?.count) && num(v?.share)).map(([t, v]) => `${t} ${v.count} (${v.share}%)`);
  if (types.length) facts.push(`Scene types: ${types.join(", ")}.`);
  if (!facts.length) return "";
  return `
${facts.join(" ")} A stretch over ${CUE_GAP_SEC} s with nothing new reads as a slide: if it is in a scene, return that scene with fix "storyboard" and ask for a cue, a mark or a split. Spot scenes over ${SPOT_SHARE * 100}% of the video are a fault of the staging too.
`;
};

export async function reviewVideo({ workspace, dir, channel, sheets, scenes, transitions = [], strips = [], motions = [] }) {
  const user = `${directorIntro(workspace, dir, channel, "storyboard")}
The images are frames of the finished video, one per scene, each taken at the moment everything in the scene has appeared. The scene id is printed in the corner of each frame. In order:
${JSON.stringify(scenes, null, 2)}
${transitions.length ? `
After those, frames labelled "<scene id> ~ <transition>" are taken halfway through the transition by which that scene arrives, with the previous scene partly covered. Two scenes showing at once is expected there. Judge them only for a transition that looks broken: an empty or blank frame, a hard flash, a scene that is cut off or misplaced rather than on its way in. Put such a fault in the entry of the arriving scene, with fix "storyboard" and a note asking for that scene's "transition" to be set to a different one. Transitions shown:
${JSON.stringify(transitions)}
` : ""}
${strips.length ? `
Last come strips, one row per scene that changes as it plays: its frames at each step, numbered in order ("<scene id> 1", "<scene id> 2", …), from the first moment it stands alone on screen to its settled frame. Look along each for anything that is wrong at one step only: text covered for a moment, a label arriving on top of another, something moving across text. Put such a fault in that scene's entry and name the step. Scenes with a strip:
${JSON.stringify(strips)}
` : ""}${scenes.some((sc) => sc.type === "tableau") ? `
A tableau scene (${scenes.filter((sc) => sc.type === "tableau").map((sc) => sc.id).join(", ")}) plays in steps, each starting on a phrase of its narration; its strip has one frame per step, in order, each taken when that step has settled. Judge it step by step: the things the narration names at that moment are the ones moving, each step has settled before the next begins, labels sit apart and are read in one size, and nothing ends half-way or stacked on another thing. A fault there has fix "storyboard": name the step by its phrase.
` : ""}${motions.length ? `
Last come the motions, two images each: first a row of frames taken evenly along one movement, numbered "<scene id> > <n> 1/N" to "N/N"; then the same frames laid over each other, each twice as strong as the one before, so the path shows faintly and where it ends shows clearly. Follow the path in the second image: judge whether the moving thing travels where the narration says, never crosses or covers text on its way, never leaves the frame or ends cut off, and does not move in a way that looks broken (a jump, a reversal, two things colliding). Put a fault in that scene's entry with fix "storyboard" and name the motion. Motions shown:
${JSON.stringify(motions.map((m) => ({ scene: m.scene, motion: m.label })))}
` : ""}${metricsNote(dir)}
Judge every scene against these criteria:
${criteriaFor(dir, "video").map((c) => `- ${c}`).join("\n")}

Look closely for the defects that slip through: text overlapping other text or an illustration, text running off the frame or wrapping into something else, an element hidden behind another, the same illustration standing for two different things, a label that names something the picture does not show, an empty scene, anything unreadable against the background.

On the open-stage scenes judge the picture as a layout artist would (ADR 0036), and return a scene to the storyboard, or to the art when the drawing itself is at fault: one subject that is understood within a second; a place behind it that stays quiet, in one cool or neutral hue, with no warm or bright colour of its own; no label that only repeats the captions; no more than two scenes in a row at the same shot size (wide, medium, close-up).

Return one entry per scene id.
- severity "blocker": a viewer would see it as a mistake, or a law is broken. "minor": noticeable only on a second look. "none": fine.
- fix: who has to act on it. "storyboard" when the staging is wrong (which scene type, what is placed where, a label's wording or length, too many elements). "art" when one illustration itself is wrong; name it in the note. "code" when no maker can fix it because the renderer itself draws it wrong (a layer over text, a clipped
  title); it stays open and the owner sees it at the video gate. "none" only when nothing needs doing.
- codeKind: only with fix "code", what kind of renderer fault it is: "backdrop-over-text" (the chapter's backdrop or
  a background layer runs behind or into text), "art-over-text" (a scene's illustration reaches over text),
  "text-clipped" (text cut off, off the frame or wrapping badly), "text-size" (labels of one scene in unequal sizes),
  "contrast", "map-label" (a map label over the land), "transition", or "other".
- art: only with fix "art", the exact names of the pictures the note is about, taken from the "illustrations" and "backdrop" of that scene; an empty list for any other fix.
- note: exactly what is wrong and what to change, in one or two sentences. Empty when ok.

Also pick the cover: in "cover", the id of the scene whose picture would make the strongest cover for the video, shown small in a feed without captions: it says at a glance what the video is about, its main text is large and readable, and it is not cluttered. Prefer a scene with no blocker.`;
  const request = (text) => ({ ...callOf("review-video"), system: system(channel), schema: reviewSchema("review-video"), effort: "high", images: [...sheets, ...motions.flatMap((m) => m.images)], user: text });
  let res = await askOrder({ workspace, dir, channel }, request(user));
  // A blocker with fix "none" is a fault of the answer (classifyReview): ask once more, handing the answer back.
  const invalid = classifyReview(res.data.scenes).invalid;
  if (invalid.length) {
    const again = await askOrder({ workspace, dir, channel }, request(`${user}\n\nYour previous answer:\n${JSON.stringify(res.data, null, 2)}\n\nThese entries are blockers with fix "none", which contradicts itself: a blocker needs a fix of "storyboard", "art" or "code"; "none" is only for a scene where nothing needs doing. Correct them and return the full answer:\n- ${invalid.map((x) => `${x.id}: ${x.note}`).join("\n- ")}`));
    again.usage = addUsage(res.usage, again.usage);
    res = again;
  }
  logWork(dir, "review-video", { review: res.data });
  return { ...res.data, usage: res.usage };
}
