// phases.mjs was split into core/pipeline/phases/*.mjs without changing what it exports: every name the pipeline imported
// from it is still there, no module imports the facade back (that would be a cycle), and no module exports a name twice.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const dir = path.join(import.meta.dirname, "..", "pipeline");
const phases = await import("../pipeline/phases.mjs");

const EXPORTS = [
  "ART_SCENES",
  "BACKDROP_PREFIX",
  "BACKDROP_VIEWBOX",
  "BASE_LAW_LIMIT",
  "CHECK_SINCE",
  "CRITERIA_ROLE",
  "CUE_GAP_SEC",
  "HEDGES",
  "HOOK_WORDS",
  "LOOP_LEAP",
  "MELODY_NOTES",
  "MELODY_SCALES",
  "OWNER_NOTES_FILE",
  "PHASE_FN",
  "RASTER_FORBIDDEN",
  "REGISTER_LOW_SHARE",
  "ROLES",
  "ROLE_CRITERIA",
  "SPOT_SHARE",
  "STRUCTURAL_CHECKS",
  "VOICE_OVER_MUSIC_DB",
  "VOICE_TOP_MIDI",
  "WEAK_VERDICTS",
  "angle",
  "art",
  "artFingerprint",
  "artStyleOf",
  "artifactPath",
  "brief",
  "captionRun",
  "channelVoices",
  "checkArtBrief",
  "checkDirection",
  "checkMapNames",
  "checkMusic",
  "checkNames",
  "checkOf",
  "checkResearch",
  "checkScript",
  "checkSilhouette",
  "checkStoryboard",
  "checkSvg",
  "checkText",
  "checkVoiceOverMusic",
  "classifyReview",
  "cleanSvg",
  "criteriaFor",
  "direction",
  "directionLedger",
  "estimateSeconds",
  "figuresIn",
  "hasArtifact",
  "isHedged",
  "loadBaseLaws",
  "loadCatalog",
  "loadChannelLaws",
  "loadLaws",
  "logWork",
  "makeChecked",
  "metricsNote",
  "nextChannelLawId",
  "orderedArt",
  "pictureTrace",
  "picturesNamed",
  "projectVoice",
  "rasterArt",
  "rasterItems",
  "rasterOrder",
  "rasterOrderPrompt",
  "rasterOrders",
  "rasterPrompt",
  "readDirection",
  "readImageRequests",
  "readOwnerNotes",
  "readVerification",
  "research",
  "returnedScenes",
  "reviewArt",
  "reviewScript",
  "reviewVideo",
  "scopeToReturned",
  "screenTexts",
  "script",
  "scriptAsText",
  "sound",
  "splitBySince",
  "storyboard",
  "submitCommand",
  "svgArtNames",
  "unknownChecks",
  "usableClaimsOf",
  "verify",
  "withParts",
  "wordTimes",
];

test("phases.mjs still exports every name it exported before the split", () => {
  assert.deepEqual(Object.keys(phases).sort(), EXPORTS);
});

test("no phase module imports phases.mjs back, and no two modules export the same name", () => {
  const seen = new Map();
  for (const f of fs.readdirSync(path.join(dir, "phases")).filter((n) => n.endsWith(".mjs"))) {
    const text = fs.readFileSync(path.join(dir, "phases", f), "utf8");
    assert.doesNotMatch(text, /from "\.\.\/phases\.mjs"/, `${f} imports the facade`);
    for (const m of text.matchAll(/^export (?:async )?(?:const|function) ([A-Za-z0-9_]+)/gm)) {
      assert.ok(!seen.has(m[1]), `${m[1]} is exported by ${seen.get(m[1])} and ${f}`);
      seen.set(m[1], f);
    }
  }
});
