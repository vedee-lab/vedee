// Phases 1–4: keyword → brief → angles → research → script.
// Each phase reads the files of earlier phases, writes one file, and returns { problems, usage, summary }.
// Research framework: Keyword → Intent (brief) → 5W1H → Topic → Entity (angles)
//                     → Question → Source → Evidence → Gap → Insight (research).
// The phases are split by what they make (core/pipeline/phases/*.mjs); this file keeps what lists laws, structural checks and
// when a check starts to block, and re-exports every name the pipeline has always imported from here.
import { loadCatalog } from "./catalog.mjs";
import { checkNames } from "./phases/laws.mjs";
import { PHASE_FN, verify } from "./phases/words.mjs";
import { direction } from "./phases/direction.mjs";
import { art } from "./phases/art.mjs";
import { sound } from "./phases/sound.mjs";
import { storyboard } from "./phases/storyboard.mjs";
export { ROLES, artifactPath, hasArtifact, readDirection } from "./phases/shared.mjs";
export { loadBaseLaws, checkNames, checkText, BASE_LAW_LIMIT, nextChannelLawId, loadLaws } from "./phases/laws.mjs";
export { ROLE_CRITERIA, criteriaFor, CRITERIA_ROLE, makeChecked, logWork } from "./phases/work.mjs";
export { brief, angle, readOwnerNotes, research, checkResearch, HEDGES, isHedged, captionRun, checkScript, scriptGateProblems, readVerification, usableClaimsOf, script, verify, reviewScript, scriptAsText, PHASE_FN } from "./phases/words.mjs";
export { figuresIn } from "./phases/figures.mjs";
export { CUE_GAP_SEC, wordTimes, withParts, checkStoryboard, checkVoiceOverMusic, checkVoicePace, checkMapNames, checkArtBrief, checkSilhouette, cleanSvg, checkSvg, svgArtNames, rasterArt, returnedScenes, scopeToReturned, storyboard } from "./phases/storyboard.mjs";
export { projectVoice, checkDirection, direction } from "./phases/direction.mjs";
export { BACKDROP_PREFIX, BACKDROP_VIEWBOX, artStyleOf, artFingerprint, rasterPrompt, readImageRequests, rasterOrderPrompt, rasterItems, rasterOrders, submitCommand, orderedArt, art } from "./phases/art.mjs";
export { MELODY_NOTES, MELODY_SCALES, checkMusic, sound } from "./phases/sound.mjs";
export { reviewArt, pictureTrace, picturesNamed, classifyReview, metricsNote, reviewVideo } from "./phases/review.mjs";
export { loadCatalog };

/**
 * Checks kept by how the code is built rather than by a function that reports problems: each names the file and the
 * code that holds it. They live in the renderer, whose files are fingerprinted, so they are listed here instead of
 * being marked in a comment there.
 */
export const STRUCTURAL_CHECKS = {
  "vietnam-shape": { file: "core/renderer/vietnam/VietnamMap.tsx", holds: "export const VietnamShape" },
  "caption-zone-mask": { file: "core/renderer/stage.tsx", holds: "maskImage: CAPTION_ZONE_MASK" },
  "claim-hedge": { file: "core/renderer/register.tsx", holds: "hedgeStoryboard(input.storyboard" },
  "text-halo": { file: "core/renderer/scenes/parts.tsx", holds: "...textHalo(size)" },
  "no-empty-card": { file: "core/renderer/chrome.tsx", holds: "isBlank(children)) return null" },
  "pill-one-line": { file: "core/renderer/chrome.tsx", holds: "fitOneLine(text, 42" },
};

/**
 * The check names in `laws` that no code holds: a law that points at a check that does not exist promises a
 * guarantee nobody gives. A check is held when some source marks it (`check "name"`, any case) or it is a structural check
 * whose file still contains its code. `sources` maps a file (relative to the repository) to its text.
 */
export const unknownChecks = (laws, sources) =>
  laws.flatMap(checkNames).filter((name) => {
    const structural = STRUCTURAL_CHECKS[name];
    if (structural) return !sources[structural.file]?.includes(structural.holds);
    return !Object.values(sources).some((text) => text.toLowerCase().includes(`check "${name}"`));
  });

/**
 * The day each newer check came in. A project created before it was made without that check, so `vedee check`
 * reports what the check finds there as a warning, not a problem (the owner's decision, 28/11/2026: old videos are
 * reviewed in stage C, not blocked). New work is always held to every check.
 */
export const CHECK_SINCE = { "art-parts-named": "2026-11-28", "numbers-in-text": "2026-11-28", "font-glyphs": "2026-11-28", "certainty-from-verdict": "2026-11-28", layout: "2026-11-28", "caption-split": "2026-11-28", "hook-short": "2026-11-28", "hook-not-spot": "2026-11-28", "title-in-narration": "2026-11-28", "spot-share": "2026-11-28", "spot-numbers": "2026-11-28", "art-reuse": "2026-11-28", "cue-gap": "2026-11-28", "voice-pace": "2026-12-08", "container-pair": "2026-11-28", "backdrop-name": "2026-11-29", "music-motif": "2026-11-29", "loop-closure": "2026-11-29", register: "2026-11-29", "file-schema": "2026-11-29", "callout-part": "2026-11-29", "text-claims": "2026-11-29", tableau: "2026-11-30", "hook-first-frame": "2026-12-09", "chapter-opens-drawn": "2026-12-28", "stamp-share": "2026-12-28", "unreadable-word": "2026-12-29" };

/** The check a problem comes from, when it names one ("… [check art-parts-named]"). */
export const checkOf = (problem) => problem.match(/\[check ([a-z0-9-]+)\]/)?.[1] ?? null;

/** Splits problems into what blocks a project created on `created` (YYYY-MM-DD) and what only warns. */
export const splitBySince = (problems, created) => {
  const day = String(created ?? "").slice(0, 10);
  const warns = (p) => {
    const since = CHECK_SINCE[checkOf(p)];
    return Boolean(since && day && day < since);
  };
  return { problems: problems.filter((p) => !warns(p)), warnings: problems.filter(warns) };
};

PHASE_FN.verify = verify;
PHASE_FN.direction = direction;
PHASE_FN.art = art;
PHASE_FN.sound = sound;
PHASE_FN.storyboard = storyboard;