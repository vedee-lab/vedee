/* eslint-disable @remotion/non-pure-animation -- prompts here mention transitions; nothing in this file animates */
/* global console */
// Phases 1–4: keyword → brief → angles → research → script.
// Each phase reads the files of earlier phases, writes one file, and returns { problems, usage, summary }.
// Research framework: Keyword → Intent (brief) → 5W1H → Topic → Entity (angles)
//                     → Question → Source → Evidence → Gap → Insight (research).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { detectImageTool, generateImage } from "./imagegen.mjs";
import { checkRasterImage } from "./raster.mjs";
import { channelGlyphs, missingGlyphs } from "./glyphs.mjs";
import { ask } from "./llm.mjs";
import { readToolsConfig } from "./providers/config.mjs";
import { paintRaster } from "./providers/paint-raster.mjs";
import { wantsRouter } from "./providers/route-ask.mjs";
import { buildOrder, renderOrder } from "./orders.mjs";
import { readChannel } from "./channel.mjs";
import { channelPath, corePath, projectsPath } from "./paths.mjs";
import { captionPhrases } from "./captions.mjs";
import { canEndPhrase } from "../renderer/phrases.mjs";
import { loadCatalog } from "./catalog.mjs";

const FILES = { brief: "1-brief.json", angle: "2-angles.json", research: "3-research.json", verify: "3-verification.json", script: "4-script.json" };
/** core/roles.json: who makes and who accepts each call, its answer schema and its criteria key (docs/contracts-plan.md §3.7). */
export const ROLES = JSON.parse(fs.readFileSync(corePath("roles.json"), "utf8"));
/** core/kinds.json (docs/contracts-plan.md 3.8): the kinds of illustration, their names and canvases, and the fixed texts of the backdrop and the tile. */
const KINDS = JSON.parse(fs.readFileSync(corePath("kinds.json"), "utf8")).kinds;
/** The fixed description of a kind with the video's own words and colours filled into its {placeholders}. */
const fillKind = (kind, values) => KINDS[kind].description.replace(/\{(\w+)\}/g, (_, key) => values[key]);
/** What a call is asked with, from core/roles.json: the agent, its role (maker or reviewer), the phase and the item. */
const callOf = (call) => {
  const c = ROLES.calls[call];
  return { call, agent: c.agent, role: c.role, phase: c.phase, item: c.item };
};

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
const schemaOf = (call) => {
  // Structured outputs take the bare schema; "$id" is only for our own validator.
  const schema = read(corePath("schemas", `${ROLES.calls[call].schema}.schema.json`));
  delete schema.$id;
  return schema;
};
const addUsage = (a, b) => ({ input: a.input + b.input, output: a.output + b.output, searches: a.searches + b.searches });

export const artifactPath = (dir, phase) => path.join(dir, FILES[phase]);
export const hasArtifact = (dir, phase) => fs.existsSync(artifactPath(dir, phase));
const need = (dir, phase) => {
  if (!hasArtifact(dir, phase)) throw new Error(`${FILES[phase]} is missing: run the "${phase}" phase first`);
  return read(artifactPath(dir, phase));
};

/**
 * A channel's laws: rules written down after something went seriously wrong, so it cannot happen twice.
 * Every agent a law applies to is told it, with the reason. Where a law has a machine check, the check
 * enforces it; the wording is for the agent, the check is the guarantee.
 */
/**
 * Two layers of laws. Base laws (core/laws.json) come with Vedee and hold for every channel: sovereignty (L-001,
 * L-002) and the rules any video must keep to be readable and true. A channel's own laws
 * (channels/<id>/laws.json) add to them; a channel can neither drop nor reword a base law, and a law id is never
 * used twice. Listed in id order.
 */
export const loadBaseLaws = () => read(corePath("laws.json")).laws;
export const loadChannelLaws = (workspace, channelId) => {
  const file = channelPath(workspace, channelId, "laws.json");
  return fs.existsSync(file) ? read(file).laws : [];
};

/** The names in a law's `check` field ("a, b" lists two); none for a law only told to the agents. */
export const checkNames = (law) => (law.check ? law.check.split(",").map((n) => n.trim()).filter(Boolean) : []);

/**
 * Checks kept by how the code is built rather than by a function that reports problems: each names the file and the
 * code that holds it. They live in the renderer, whose files are fingerprinted, so they are listed here instead of
 * being marked in a comment there.
 */
export const STRUCTURAL_CHECKS = {
  "vietnam-shape": { file: "core/renderer/vietnam/VietnamMap.tsx", holds: "export const VietnamShape" },
  "caption-zone-mask": { file: "core/renderer/stage.tsx", holds: "maskImage: CAPTION_ZONE_MASK" },
  "text-halo": { file: "core/renderer/scenes/parts.tsx", holds: "...textHalo(size)" },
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
 * Law ids: base laws stay below L-100 and never take a number a channel law of the template uses (L-005 to L-008);
 * a channel's new laws are numbered from L-101. A workspace upgrades Vedee on its own schedule, so the two ranges
 * keep a new base law from clashing with a law the channel already has.
 */
export const BASE_LAW_LIMIT = 100;
export const nextChannelLawId = (workspace, channelId) => {
  const n = Math.max(BASE_LAW_LIMIT, ...loadLaws(workspace, channelId).map((l) => Number(l.id.slice(2)))) + 1;
  return `L-${String(n).padStart(3, "0")}`;
};
export const loadLaws = (workspace, channelId) => {
  const base = loadBaseLaws();
  const own = loadChannelLaws(workspace, channelId);
  const taken = new Set(base.map((l) => l.id));
  const clash = own.filter((l) => taken.has(l.id)).map((l) => l.id);
  if (clash.length) throw new Error(`channels/${channelId}/laws.json uses the id of a base law (${clash.join(", ")}): base laws cannot be replaced; give the channel's law a new id`);
  return [...base, ...own].sort((a, b) => a.id.localeCompare(b.id));
};

const lawsFor = (workspace, channel, phase) => {
  const laws = loadLaws(workspace, channel.id).filter((l) => l.applies.includes(phase));
  if (!laws.length) return "";
  return `\nLaws of this channel. Each exists because breaking it once caused real harm; none may be broken, whatever else the brief suggests:\n${laws.map((l) => `- [${l.id}] ${l.rule} (${l.why})`).join("\n")}\n`;
};

// An illustrator being asked to draw the country's map or outline (law L-002, check "no-illustrated-maps"). An object that is merely
// *used on* a map ("an icon for the map") is not that, so that phrase is set aside before looking.
const asksForMap = (text) =>
  /(vẽ|hình|dáng|đường viền|outline|silhouette|shape)[^.]{0,30}(bản đồ|lãnh thổ|đất nước|nước việt|việt nam|vietnam)|hình chữ s|bản đồ (việt nam|miền|cả nước|đông dương)|\bmap of\b/i.test(
    text.replace(/trên bản đồ|on (a|the) map/gi, ""),
  );

// ------------------------------------------------------------------ the director's work orders
//
// One director per video sets the direction, hands out the work and accepts it. Every specialist's
// request opens with the same work order, and the director later reviews against the same criteria,
// so what was asked and what is judged cannot drift apart.

export const ROLE_CRITERIA = {
  research: ["Every claim says only what its source says: no rounding a hedge up into a certainty.", "Sources are the best available, and their URLs are real.", "Gaps and disagreements are reported, not smoothed over."],
  script: ["Every factual sentence rests on confirmed claims and says no more than they do.", "It is one told story: each sentence leans on the one before.", "Uncertain things are said as uncertain; nothing is stated more firmly than the editor's verdict allows."],
  storyboard: ["Every beat's point is visible in its scene without the narration.", "Scene types vary; no three in a row alike; spot scenes are at most a quarter of the video and never the opening.", "On-screen labels are short and none repeats the caption word for word; a title uses words the narration of its scene says.", "Each picture stands for one thing: one label per illustration, an illustration in at most 3 scenes and never in two scenes in a row.", "Marks are rare and each one falls on a word the narration is stressing at that moment."],
  art: ["Recognisable at the size it is used, with the sound off and without its label: its outline alone says what it is.", "Follows the style brief and palette; looks like one set with the others.", "Nothing touches or leaves the edge of its box."],
  sound: ["The music leaves room for a speaking voice: sparse, no high busy lines.", "The music has a recognisable motif and its last bar leads back into the first.", "The effects are short, soft and of one material that fits the music.", "Nothing harsh or louder in character than speech."],
  video: ["All text is readable and nothing overlaps or is cut off, including any hand-drawn mark.", "Every figure on screen is the one the narration says at that moment, written the Vietnamese way.", "Each scene shows what its caption is saying.", "Every important object or illustration is recognisable at a glance with the sound off: a viewer who cannot hear the narration still names it correctly. If not, it is a blocker (fix \"art\" if the drawing is the problem, \"storyboard\" if the staging is), and the note says what it looks like instead.", "No illustration is repeated for different things, no element is covered by another.", "Every law of the channel holds in every frame."],
};

/** The acceptance criteria for a role: the standing ones plus what this video's director added. */
export const criteriaFor = (dir, role) => {
  const own = readDirection(dir)?.acceptance ?? {};
  // One sound role answers for both the music and the effects criteria the director wrote.
  return [...ROLE_CRITERIA[role], ...(role === "sound" ? [...(own.music ?? []), ...(own.sound ?? [])] : (own[role] ?? []))];
};

// Who gives the work order, by criteria key: the lead of the agent that makes it ("director" when none is named).
const LEAD = Object.fromEntries(Object.values(ROLES.calls).filter((c) => c.criteria && c.role === "maker" && ROLES.agents[c.agent].lead).map((c) => [c.criteria, ROLES.agents[c.agent].lead]));
/** The criteria key a phase is judged by (next --json), from the calls of that phase. */
export const CRITERIA_ROLE = Object.fromEntries(Object.values(ROLES.calls).filter((c) => c.criteria).map((c) => [c.phase, c.criteria]));
const workOrder = (dir, role, { deliverable, purpose }) =>
  `WORK ORDER from the ${LEAD[role] ?? "director"} of this video
Role: ${role}
Deliverable: ${deliverable}
Why it is needed: ${purpose}
You will be judged on:
${criteriaFor(dir, role).map((c) => `- ${c}`).join("\n")}
`;

/** The project files an order rests on, in the order the phases make them. */
const ORDER_INPUTS = ["1-brief.json", "2-angles.json", "3-research.json", "3-verification.json", "4-script.json", "5-direction.json", "6-art-brief.json", "6-storyboard.json"];
const WHAT_IS_MADE = { brief: "the brief", angle: "the angles", research: "the research", verify: "the check of each claim against its source", script: "the narration script", direction: "the creative direction", storyboard: "the storyboard and the list of illustrations", art: "the illustrations", sound: "the music and the sound settings", review: "the review of the video" };

/**
 * Asks as a work order (docs/contracts-plan.md 3.2, brief P6): builds the order of the call from `request` and what the
 * project holds, asks with the prompt the order renders (byte for byte `request`'s own), and sends the order along
 * with the ask, where a host finds it on its ticket. The order is data beside the prompt: it is not part of the ask's
 * fingerprint, and a provider that does not read it answers exactly as before.
 */
const askOrder = ({ workspace, dir, channel }, request) => {
  const def = ROLES.calls[request.call];
  const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex");
  const order = buildOrder({
    project: path.basename(dir),
    call: request.call,
    roles: ROLES,
    request,
    deliverable: WHAT_IS_MADE[def.phase],
    criteria: def.criteria ? criteriaFor(dir, def.criteria) : [],
    laws: workspace ? loadLaws(workspace, channel.id).filter((l) => l.applies.includes(def.phase)).map((l) => ({ id: l.id, rule: l.rule, why: l.why, check: l.check ?? null })) : [],
    inputs: ORDER_INPUTS.filter((f) => fs.existsSync(path.join(dir, f))).map((f) => ({ path: f, sha256: sha(f) })),
  });
  const { system, user } = renderOrder(order);
  return ask({ ...request, system, user, order });
};

/**
 * The loop every making phase runs (brief P7): make, check, and when the check finds problems make again with them, up to
 * `redo` more times. `make(null)` is the first attempt; `make({ previous, problems })` a redo, which hands the last
 * attempt and its problems back to the maker. `check(out)` gives the problems of an attempt; `again(problems)` says
 * whether another attempt is worth making (by default, when there are problems). The usage of every attempt is added up.
 * @returns {{ out: any, usage: object, problems: string[] }} the last attempt, the usage of all, and what the check found in the last
 */
export const makeChecked = async ({ make, check, redo, again = (problems) => problems.length > 0 }) => {
  let out = await make(null);
  let usage = out.usage;
  let problems = check(out);
  for (let round = 0; round < redo && again(problems); round++) {
    out = await make({ previous: out, problems });
    usage = addUsage(usage, out.usage);
    problems = check(out);
  }
  return { out, usage, problems };
};

/** Keeps what was asked and what came back, per task, in the project's work/ folder. */
export const logWork = (dir, name, entry) => {
  const folder = path.join(dir, "work");
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `${name}.json`);
  const log = fs.existsSync(file) ? read(file) : [];
  log.push({ at: new Date().toISOString(), ...entry });
  write(file, log);
};

const system = (channel) => `You work on Vedee, a pipeline that turns a keyword into a short narrated explainer video.
You are writing for this channel:
- Name: ${channel.name}
- Language of everything the audience reads or hears: ${channel.editorial.language}
- Audience: ${channel.editorial.audience}
- Tone: ${channel.editorial.tone}
- Format: ${channel.editorial.format}

Your output is read by the next step of the pipeline and by the channel owner who approves it, so be concrete and
plain. Write field values in the channel's language. Never present something as fact unless you can say where it
comes from; when you are unsure, say so in the field meant for doubts instead of smoothing it over.`;

// ------------------------------------------------------------------ 1. brief

export async function brief({ workspace, dir, project, channel, answers }) {
  const [min, max] = channel.format.durationSec;
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("brief"),
    system: system(channel),
    schema: schemaOf("brief"),
    effort: "low",
    user: `The channel owner typed one keyword for a new video: "${project.keyword}".

Work out what video they most likely want and write the brief.

- intent: what a viewer who searches or stops scrolling for this keyword wants to find out.
- goal: what the viewer should know or feel when the video ends.
- targetSeconds: between ${min} and ${max}.
- mustInclude / avoid: only items you are confident about; empty lists are fine.
- questions: at most 5 things only the owner can decide and that would change the video (scope, the comparison to
  make, a sensitive point to handle). For each, put your best guess in "assumed" so the pipeline can continue
  without an answer. Do not ask about anything the channel profile already settles. Use ids q1, q2, …
  ${answers ? `The owner has answered. Copy each answer into "answer" and let the answers override your guesses everywhere else in the brief:\n${JSON.stringify(answers, null, 2)}` : 'Leave every "answer" as an empty string.'}`,
  });
  write(artifactPath(dir, "brief"), res.data);
  const problems = [];
  if (res.data.targetSeconds < min || res.data.targetSeconds > max) problems.push(`targetSeconds ${res.data.targetSeconds} is outside the channel's ${min}–${max}s`);
  return { problems, usage: res.usage, summary: `intent: ${res.data.intent}` };
}

// ------------------------------------------------------------------ 2. angles

export async function angle({ workspace, dir, channel }) {
  const b = need(dir, "brief");
  const notes = await askOrder({ workspace, dir, channel }, {
    ...callOf("angle.notes"),
    system: system(channel),
    search: 6,
    effort: "medium",
    user: `Brief for a new video:\n${JSON.stringify(b, null, 2)}

Do a quick scouting pass on the web before we commit to a storytelling angle. This is reconnaissance, not the full
research: find out who/what/when/where/why/how at a glance, which people, places, dishes, events or terms keep
coming up, where sources disagree, and which surprising or little-known points are actually backed by something
solid. Write your findings as notes, with the URL next to each point you might rely on.`,
  });
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("angle"),
    system: system(channel),
    schema: schemaOf("angle"),
    effort: "high",
    user: `Brief:\n${JSON.stringify(b, null, 2)}\n\nScouting notes:\n${notes.text}

From these notes, fill in the scout summary (5W1H and the recurring entities) and propose 3 to 5 storytelling angles
for the owner to choose from.

The angles should be genuinely different ways into the topic (for example a comparison, an origin story, a
"why is it like this" explanation, a myth to correct), not rewordings of one idea. For each:
- hook: the opening line of the video, as it would be spoken.
- coreQuestion: the one question the whole video answers.
- whyItWorks: why this audience would watch it to the end.
- evidence: how well the scouting notes support it. Use "weak" honestly; a great hook on thin evidence is a risk
  the owner needs to see.
- risk: what could go wrong (contested facts, regional sensitivity, too broad for ${b.targetSeconds} seconds).
Use ids a1, a2, … and set "recommended" to the id you would pick, weighing interest against evidence.`,
  });
  write(artifactPath(dir, "angle"), res.data);
  const problems = [];
  const n = res.data.angles.length;
  if (n < 3 || n > 5) problems.push(`expected 3–5 angles, got ${n}`);
  if (!res.data.angles.some((a) => a.id === res.data.recommended)) problems.push(`recommended angle "${res.data.recommended}" does not exist`);
  return {
    problems,
    usage: addUsage(notes.usage, res.usage),
    summary: res.data.angles.map((a) => `${a.id}${a.id === res.data.recommended ? "*" : " "} [${a.evidence}] ${a.title}`).join("\n"),
  };
}

// ------------------------------------------------------------------ 3. research

/** What the owner asked the research to cover when returning a script at the script gate (owner-notes.json). */
export const OWNER_NOTES_FILE = "owner-notes.json";
export const readOwnerNotes = (dir) => (fs.existsSync(path.join(dir, OWNER_NOTES_FILE)) ? read(path.join(dir, OWNER_NOTES_FILE)).research ?? [] : []);

export async function research({ workspace, dir, project, channel, editorNotes = [] }) {
  const b = need(dir, "brief");
  // Read on every round, so an editor's return to research never drops what the owner asked for.
  const ownerNotes = readOwnerNotes(dir);
  const angles = need(dir, "angle");
  const chosen = angles.angles.find((a) => a.id === project.decisions?.angle);
  if (!chosen) throw new Error(`no angle chosen yet: vedee approve ${project.id} angle --pick <id>`);

  const notes = await askOrder({ workspace, dir, channel }, {
    ...callOf("research.notes"),
    system: system(channel),
    search: 15,
    effort: "high",
    user: `${workOrder(dir, "research", { deliverable: "research notes with sources for every question the video must answer", purpose: "the script may state only what this research can back" })}
${ownerNotes.length ? `The owner read the script this research led to and returned it: the video must also answer these. Search for them first and hardest; for each, bring solid sources, or report it as a gap if none exist (never fill it with guesses):\n${ownerNotes.map((n) => `- ${n}`).join("\n")}\n\n` : ""}${editorNotes.length ? `The editor checked an earlier round against the sources and could not confirm these. Find better sources for them, or drop them and find other solid facts for the same questions:\n${editorNotes.map((n) => `- ${n}`).join("\n")}\n\n` : ""}We are making this video.\n\nBrief:\n${JSON.stringify(b, null, 2)}\n\nChosen angle:\n${JSON.stringify(chosen, null, 2)}\n\nScout summary:\n${JSON.stringify(angles.scout, null, 2)}

Research it properly. Work in this order:
1. Questions: list the 6 to 9 questions the video must answer to deliver on the angle, in the order a viewer would
   ask them.
2. Sources: for each question, search for the best sources available. Prefer primary and academic sources,
   reference works and established press over blogs and social posts. Read enough to know what the source really
   says.
3. Evidence: for each question, write the specific facts you found, each with the URL it came from. Quote or
   paraphrase closely; do not round a hedged statement up into a certain one.
4. Gaps: say plainly which questions you could not answer well, and where sources contradict each other.
5. Insights: what is the non-obvious thing that ties the facts together, that the video can build towards?

Folk etymologies, "the first ever" claims and neat origin stories are often repeated without basis; check them
with extra care and report them as uncertain when you cannot find a solid source.`,
  });
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("research"),
    system: system(channel),
    schema: schemaOf("research"),
    effort: "medium",
    user: `Turn these research notes into the structured research file. Do not add facts that are not in the notes.

Chosen angle id: ${chosen.id}

Notes:\n${notes.text}

- questions: ids r1, r2, …
- sources: ids s1, s2, …; only sources whose URL appears in the notes, with the URL copied exactly.
- claims: ids c1, c2, …; one checkable statement each, written so it could be spoken in the video, linked to its
  question and to the sources that support it.
  confidence: "high" = a strong source states it directly, or several independent ones agree;
  "medium" = one decent source, or sources agree only roughly; "low" = weak source, hearsay, or contested.
  note: the caveat a scriptwriter must know (disagreement, date, "commonly said but unverified"), or empty.
- gaps: questions that stayed unanswered or contested.
- insights: 1 to 3 sentences each.`,
  });
  write(artifactPath(dir, "research"), res.data);
  return { problems: checkResearch(res.data, notes.urls), usage: addUsage(notes.usage, res.usage), summary: researchSummary(res.data) };
}

const researchSummary = (r) => {
  const by = (c) => r.claims.filter((x) => x.confidence === c).length;
  return `${r.questions.length} questions, ${r.sources.length} sources, ${r.claims.length} claims (${by("high")} high, ${by("medium")} medium, ${by("low")} low), ${r.gaps.length} gaps`;
};

/** @param {string[]|null} searchedUrls URLs the web search actually returned (null when not known). */
export function checkResearch(r, searchedUrls = null) {
  const problems = [];
  const sourceIds = new Set(r.sources.map((s) => s.id));
  const questionIds = new Set(r.questions.map((q) => q.id));
  for (const s of r.sources) {
    if (!/^https?:\/\/\S+$/.test(s.url)) problems.push(`source ${s.id} has no valid URL`);
    else if (searchedUrls && !searchedUrls.includes(s.url)) problems.push(`source ${s.id} (${s.url}) was not among the search results: verify it exists`);
  }
  for (const c of r.claims) {
    if (!questionIds.has(c.questionId)) problems.push(`claim ${c.id} points to unknown question ${c.questionId}`);
    if (c.sourceIds.length === 0) problems.push(`claim ${c.id} has no source`);
    for (const sid of c.sourceIds) if (!sourceIds.has(sid)) problems.push(`claim ${c.id} cites unknown source ${sid}`);
  }
  const usable = r.claims.filter((c) => c.confidence !== "low" && c.sourceIds.length > 0).length;
  if (usable < 6) problems.push(`only ${usable} usable claims (high/medium with a source); a script needs at least 6`);
  return problems;
}

// ------------------------------------------------------------------ 4. script

const countWords = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const spokenOf = (b) => (b.say.trim() ? b.say : b.text);

/** Estimated video length from the script alone, using the channel's measured speaking rate and pauses. */
export function estimateSeconds(s, channel) {
  const { lead, gap } = channel.pacing;
  const breath = channel.speech.pauses.breath;
  let words = 0;
  let pauses = (s.chapters.length * (lead + gap)) / channel.format.fps;
  for (const ch of s.chapters) {
    ch.beats.forEach((b, i) => {
      words += countWords(spokenOf(b));
      // A chapter is read in one take; the breath after its last beat is the chapter gap.
      if (i < ch.beats.length - 1) pauses += breath[b.breath];
    });
  }
  return { words, seconds: words / channel.speech.wordsPerSec + pauses };
}

/**
 * Law L-014 (check "certainty-from-verdict"): what the editor confirmed only in part ("partly") or could not check
 * ("unverified") is never said firmly. Such a claim is not cited in the hook, its numbers are not shown in a title,
 * label or figure, and a beat that cites it says so with one of these hedges. Bánh mì, 27/11/2026: the hook
 * "Hơn 150 năm trước, bánh mì là đồ ăn của lính" rested on a "partly" claim; phở c06: the stamp "8/2024" on a
 * claim the editor allowed only as "năm 2024".
 */
export const WEAK_VERDICTS = ["partly", "unverified"];
export const HEDGES = [
  "khoảng", "chừng", "ước tính", "có thể", "có lẽ", "dường như", "hình như", "nghe nói", "được cho là",
  "cho rằng", "kể", "bảo", "theo lời", "tương truyền", "giai thoại", "truyền thuyết", "chưa rõ", "chưa chắc",
  "không rõ", "nhiều nguồn", "một số nguồn", "có nguồn", "có ý kiến", "theo một số", "theo nhiều",
];
/** True when `text` contains one of HEDGES as whole words. */
export const isHedged = (text) => {
  const hedgeWords = HEDGES.map((h) => h.split(/\s+/).map(normWord));
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  return hedgeWords.some((h) => words.some((_, i) => h.every((t, k) => words[i + k] === t)));
};
const isWeak = (verdict) => WEAK_VERDICTS.includes(verdict);

/**
 * Check "hook-short": the video's first sentence is at most HOOK_WORDS words. It is said before the viewer has
 * decided to stay, so it carries one idea, said at once.
 */
export const HOOK_WORDS = 12;
const checkHook = (s) => {
  const first = s.chapters[0]?.beats[0]?.text ?? "";
  // TODO: a full stop inside an abbreviation or a number ("TP. Hồ Chí Minh", "3.5") ends the sentence early here,
  // so such a hook can pass when it is too long; it never fails a short one.
  const sentence = first.match(/^[^.?!…]*[.?!…]?/)[0];
  const n = countWords(sentence);
  // check "hook-short"
  return n > HOOK_WORDS ? [`beat ${s.chapters[0].beats[0].id}: the opening sentence "${sentence.trim()}" is ${n} words; the first sentence of the video has at most ${HOOK_WORDS} [check hook-short]`] : [];
};

/**
 * Check "caption-split" (law L-014; bánh mì c05-s2, 27/11/2026: "…vẫn chưa" | "được xác minh."). The renderer cuts
 * captions so that no phrase ends on a word that leans on the next one (a negation, an auxiliary, a preposition, a
 * conjunction, a classifier) whenever another cut exists (core/renderer/phrases.mjs). This is the net under that
 * guarantee: the beat is cut exactly as the captions are (captionPhrases) and judged by the same rule (canEndPhrase),
 * so a phrase that still ends on such a word means the clause left no other cut. The writer fixes it with other
 * words or a comma where the phrase should end. A beat ends a sentence, so it is cut on its own.
 */
/**
 * The caption phrases of a run of beats, cut as the video cuts them: the video joins the caption words (`text`, split
 * on spaces, as voice.py's caption_times does) of every beat of a scene and cuts them with captionPhrases
 * (timing.ts, chrome.tsx). Each word keeps the id of its beat.
 */
export const captionRun = (beats) => captionPhrases(beats.flatMap((b) => b.text.split(/\s+/).filter(Boolean).map((w) => ({ w, beat: b.id }))));
/** The caption-split faults of a run of beats; each is put on the beat that holds the phrase's last word. */
const captionSplits = (beats) => {
  const phrases = captionRun(beats);
  const show = (q) => q.map((w) => w.w).join(" ");
  return phrases.slice(0, -1).flatMap((p, i) => {
    // Closing quotes and brackets after a word are not where the phrase ends: "chưa”" ends on "chưa", "rõ.”" on a stop.
    const last = p[p.length - 1].w.replace(/["'”’»)\]]+$/u, "");
    if (canEndPhrase(last)) return [];
    return [`beat ${p[p.length - 1].beat}: a caption ends on "${last}" ("${show(p)}" | "${show(phrases[i + 1])}"), so the next one reads alone [law L-014] [check caption-split]; reword the beat or put a comma where the phrase should end`];
  });
};
/** Before there is a storyboard, each beat is cut on its own; a beat that ends a sentence is cut the same in its scene. */
const checkCaptionSplit = (b) => captionSplits([b]);

/** @param {object|null} r research file; null for a script that was written by hand without research */
export function checkScript(s, r, channel, verification = null) {
  const problems = [];
  const claims = new Map((r?.claims ?? []).map((c) => [c.id, c]));
  const verdict = new Map((verification?.claims ?? []).map((v) => [v.id, v]));
  const ids = new Set();
  if (!s.publish.title.trim()) problems.push("publish.title is empty");
  s.chapters.forEach((ch, ci) => {
    if (!ch.question.trim()) problems.push(`chapter ${ch.id} has no question`);
    if (ch.beats.length === 0) problems.push(`chapter ${ch.id} has no beats`);
    if (ci === 0 && ch.beats.some((b) => b.role !== "hook")) problems.push(`chapter ${ch.id} is the opening: its beats must have role "hook"`);
    if (ci === s.chapters.length - 1 && !ch.beats.some((b) => b.role === "cta")) problems.push(`chapter ${ch.id} is the ending: it needs a beat with role "cta"`);
    for (const b of ch.beats) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.id)) problems.push(`beat id "${b.id}" must be kebab-case ASCII`);
      if (ids.has(b.id)) problems.push(`beat id ${b.id} is used twice`);
      ids.add(b.id);
      const spoken = spokenOf(b);
      if (countWords(spoken) > 32) problems.push(`beat ${b.id} is ${countWords(spoken)} words: split it (one breath, at most ~30)`);
      if (/\d/.test(spoken)) problems.push(`beat ${b.id}: the voice cannot read digits reliably; keep "${b.text.match(/\S*\d\S*/)?.[0] ?? "the number"}" in text and spell it out in say`);
      problems.push(...checkCaptionSplit(b));
      for (const h of b.highlights) if (!hasCue([b.text], h)) problems.push(`beat ${b.id}: highlight "${h}" is not a phrase of its text`);
      for (const cid of b.claimIds) {
        if (!r) continue;
        const c = claims.get(cid);
        if (!c) problems.push(`beat ${b.id} cites unknown claim ${cid}`);
        else if (c.confidence === "low") problems.push(`beat ${b.id} relies on low-confidence claim ${cid}: "${c.text}"`);
        else if (verdict.get(cid)?.verdict === "unsupported") problems.push(`beat ${b.id} relies on claim ${cid}, which the editor found its source does not support: ${verdict.get(cid).note}`);
        else if (c.sourceIds.length === 0) problems.push(`beat ${b.id} relies on unsourced claim ${cid}`);
      }
      // Check "certainty-from-verdict" (law L-014): a claim the editor confirmed only in part is said as uncertain.
      const weak = b.claimIds.filter((cid) => claims.has(cid) && isWeak(verdict.get(cid)?.verdict));
      const tag = "[law L-014] [check certainty-from-verdict]";
      for (const cid of weak) {
        const why = `claim ${cid} is "${verdict.get(cid).verdict}" (${verdict.get(cid).note})`;
        if (ci === 0) problems.push(`beat ${b.id} is in the hook, which states the video's tension firmly, but ${why} ${tag}; open on a confirmed claim`);
        else if (!isHedged(b.text)) problems.push(`beat ${b.id} states "${b.text}" firmly, but ${why} ${tag}; say only what the editor confirms, with a hedge (${HEDGES.slice(0, 6).join(", ")}, …)`);
      }
    }
  });
  problems.push(...checkHook(s));
  const [min, max] = channel.format.durationSec;
  const est = estimateSeconds(s, channel);
  if (est.seconds < min || est.seconds > max) problems.push(`script would run about ${est.seconds.toFixed(0)}s (${est.words} words); channel allows ${min}–${max}s`);
  return problems;
}

/** The editor's verdicts, if the research has been checked against its sources. */
export const readVerification = (dir) => (hasArtifact(dir, "verify") ? read(artifactPath(dir, "verify")) : null);

/** Claims a script may use: not low-confidence, not refuted by the editor; each carries the editor's verdict. */
export const usableClaimsOf = (dir) => {
  const r = need(dir, "research");
  const verdict = new Map((readVerification(dir)?.claims ?? []).map((v) => [v.id, v]));
  return r.claims
    .filter((c) => c.confidence !== "low" && verdict.get(c.id)?.verdict !== "unsupported")
    .map((c) => ({ ...c, editor: verdict.has(c.id) ? { verdict: verdict.get(c.id).verdict, note: verdict.get(c.id).note } : undefined }));
};

export async function script({ workspace, dir, project, channel, notes = [] }) {
  const b = need(dir, "brief");
  const angles = need(dir, "angle");
  const r = need(dir, "research");
  const verification = readVerification(dir);
  const chosen = angles.angles.find((a) => a.id === project.decisions?.angle);
  const usableClaims = usableClaimsOf(dir);
  const previous = notes.length && hasArtifact(dir, "script") ? need(dir, "script") : null;
  const wordBudget = Math.round(b.targetSeconds * channel.speech.wordsPerSec * 0.85);

  const base = `${workOrder(dir, "script", { deliverable: "the narration script", purpose: "it is what the voice says and what every picture is cut to" })}
${previous ? `The editor read your draft and returned these beats. Change what the notes ask for; keep the rest of the script, its ids included, as it is:\n${notes.map((n) => `- ${n}`).join("\n")}\n\nYour draft:\n${JSON.stringify(previous, null, 2)}\n\n` : ""}Write the narration script for this video.

Brief:\n${JSON.stringify(b, null, 2)}\n\nAngle:\n${JSON.stringify(chosen, null, 2)}

Questions the research set out to answer:\n${JSON.stringify(r.questions, null, 2)}

Claims you may use. Low-confidence claims and claims the editor found unsupported have been removed. Mind each "note" and each "editor" verdict: "partly" means say only the part the editor confirms; "unverified" means the editor could not open the source, so say it cautiously or leave it out. A beat that cites a "partly" or "unverified" claim must carry a hedge (${HEDGES.join(", ")}), and the hook never cites one (law L-014):\n${JSON.stringify(usableClaims, null, 2)}

Insights:\n${JSON.stringify(r.insights, null, 2)}\n\nKnown gaps (do not paper over these):\n${JSON.stringify(r.gaps, null, 2)}
${lawsFor(workspace, channel, "script")}

How the script is used: a text-to-speech voice reads each chapter straight through as one take, and an illustrator
cuts the pictures to the voice. So write narration first, a storyboard second:
- It is one story told by one person in one breath of thought, not a list of facts. Read aloud from the first
  word to the last, each sentence should lean on the one before it and set up the one after: use the connectives
  a storyteller uses (rồi, nhưng, thế là, cũng từ đó, đến khi…), carry a thread or an image through the whole
  piece, and let a chapter open by picking up where the previous one stopped. If the sentences could be shuffled
  without anyone noticing, it is not a story yet.
- The first chapter (id "hook", empty label) is the hook: it states the tension and asks the core question.
  Its first sentence is at most ${HOOK_WORDS} words: one idea, said at once (check "hook-short").
  The last chapter (id "outro") lands the story and asks the viewer a question to answer in the comments.
- In between, one chapter per step of the story. label is a short numbered tag such as "01 · HÀ NỘI XƯA";
  question is a small on-screen caption for that step. The narration does not have to answer it like a quiz, and
  must not sound as if it is reading out headings.
- A beat is one spoken sentence, said in one breath, and a chapter usually has two or three. Write for the ear:
  short, concrete, no brackets, no abbreviations, numbers written the way they are spoken. Vary sentence length;
  a row of same-shaped sentences sounds like a list.
- Keep source attributions light and inside the flow ("nhà văn Vũ Bằng kể rằng…"), and only where the claim
  needs one; opening every sentence with "Theo…" breaks the telling.
- About ${wordBudget} words in total, which is ${b.targetSeconds} seconds at this voice's pace.
- Every factual statement must come from the claims above: list the claim ids it rests on in claimIds. A beat that
  states no fact (a question, a transition) has an empty claimIds. If a claim's note says it is uncertain, say it
  that way ("người ta thường kể rằng…") or leave it out. Do not add facts from your own memory.
- visual: one sentence telling the illustrator what the viewer should see while this beat is spoken, and which
  words should be labelled on screen. Flat vector style, simple objects, no real people's faces.
- text is what the caption shows; say is how the voice reads it, and is only filled in when the two differ.
  Captions show a beat a few words at a time, cut at punctuation and after about six words, never after a word
  that leans on the next one when another cut exists: "…vẫn chưa" then "được xác minh." reads as its opposite.
  A long clause made mostly of such words (chưa, không, của, và, là, những, các, một, được, với…) leaves no good
  cut: put a comma where it should break (check "caption-split").
  Write numbers, years and foreign words the natural written way in text ("năm 1913", "pot-au-feu") and spell out
  how they are spoken in say ("năm một chín một ba", "pô-tô-phơ"); the whole sentence goes in say, with no digits.
  Leave say empty when the sentence is read exactly as written. For a word that needs the same respelling
  everywhere, add it to pronunciations instead.
- role: "hook" for the opening chapter's beats, "cta" for the beat that asks viewers to comment, "body" otherwise.
- breath: the pause after the beat. "none" when the next sentence follows straight on, "short" for a normal
  sentence break, "long" only before a turn in the story.
- highlights: the one or two words of text that carry the beat (a year, a name, the surprising word); may be empty.
- publish: the post's title, a two or three sentence description, and 4 to 8 hashtags without the # sign.
Use ids c01, c02, … for chapters and <chapterId>-b1, -b2, … for beats.`;

  // One self-correction round: hand the machine check's findings back.
  const { out: res, usage, problems } = await makeChecked({
    redo: 1,
    make: (redo) =>
      askOrder({ workspace, dir, channel }, {
        ...callOf("script"),
        system: system(channel),
        schema: schemaOf("script"),
        effort: "high",
        user: redo ? `${base}\n\nYour previous draft:\n${JSON.stringify(redo.previous.data, null, 2)}\n\nAn automatic check found these problems. Fix them and return the full corrected script:\n- ${redo.problems.join("\n- ")}` : base,
      }),
    check: (out) => checkScript(out.data, r, channel, verification),
  });
  write(artifactPath(dir, "script"), res.data);
  const est = estimateSeconds(res.data, channel);
  return { problems, usage, summary: `"${res.data.title}": ${res.data.chapters.length} chapters, ${est.words} words, about ${est.seconds.toFixed(0)}s` };
}

// ------------------------------------------------------------------ the editor
//
// The editor is to the words what the director is to the pictures: it hands the research and the script
// out, and it accepts them. It opens the sources itself, because "has a source" is not "the source says so".

/** The editor opens each source and checks every usable claim against it. */
export async function verify({ workspace, dir, channel }) {
  const r = need(dir, "research");
  const toCheck = r.claims.filter((c) => c.confidence !== "low");
  const sources = r.sources.filter((x) => toCheck.some((c) => c.sourceIds.includes(x.id)));
  const notes = await askOrder({ workspace, dir, channel }, {
    ...callOf("verify.notes"),
    system: system(channel),
    search: 6,
    effort: "high",
    user: `You are the editor of this video. Before a script is written, check the research against its sources yourself.

Sources:\n${JSON.stringify(sources, null, 2)}

Claims to check:\n${JSON.stringify(toCheck.map((c) => ({ id: c.id, text: c.text, sourceIds: c.sourceIds, note: c.note })), null, 2)}

Open each source page and read what it actually says. For every claim, decide:
- supported: the source states it, with the same strength.
- partly: the source says something weaker, narrower or differently dated; say exactly which part holds.
- unsupported: the source does not say it, or says otherwise.
- unverified: you could not open or read the source.
Quote or closely paraphrase the passage you relied on. A claim's wording matters: "the first", "always", a year, a number and a named person each have to be in the source. Search only to find a page that has moved; do not go looking for new facts. Write your findings as notes, one claim at a time.`,
  });
  const schema = schemaOf("verification");
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("verification"),
    system: system(channel),
    schema,
    effort: "medium",
    user: `Turn the editor's notes into the verification file. One entry per claim id, in the order given: ${JSON.stringify(toCheck.map((c) => c.id))}.
verdict as defined in the notes; note = one or two sentences: what the source says, and for "partly" exactly what may still be stated. summary = two sentences on how solid the research is.

Notes:\n${notes.text}`,
  });
  write(artifactPath(dir, "verify"), res.data);
  const by = (v) => res.data.claims.filter((c) => c.verdict === v).length;
  const problems = [];
  const missing = toCheck.filter((c) => !res.data.claims.some((v) => v.id === c.id));
  if (missing.length) problems.push(`the editor gave no verdict for: ${missing.map((c) => c.id).join(", ")}`);
  if (usableClaimsOf(dir).length < 6) problems.push(`only ${usableClaimsOf(dir).length} claims survive the editor's check; a script needs at least 6`);
  logWork(dir, "verify", { verification: res.data });
  return { problems, usage: addUsage(notes.usage, res.usage), summary: `${toCheck.length} claims checked: ${by("supported")} supported, ${by("partly")} partly, ${by("unsupported")} unsupported, ${by("unverified")} unverified` };
}

/** The editor reads the script against the confirmed claims. Returns the beats to rewrite, each with a note. */
export async function reviewScript({ workspace, dir, channel }) {
  const s = need(dir, "script");
  const schema = schemaOf("review-script");
  const res = await askOrder({ workspace, dir, channel }, {
    ...callOf("review-script"),
    system: system(channel),
    schema,
    effort: "high",
    user: `You are the editor of this video. You ordered this script and now you accept or return it. A person approves it after you, and trusts that what reaches them is sound.

The script:\n${JSON.stringify(s.chapters.map((c) => ({ chapter: c.id, question: c.question, beats: c.beats.map((b) => ({ id: b.id, text: b.text, say: b.say, claimIds: b.claimIds })) })), null, 2)}

The claims it may rest on, with your own verdicts from checking the sources:\n${JSON.stringify(usableClaimsOf(dir), null, 2)}

Judge it against these criteria:
${criteriaFor(dir, "script").map((c) => `- ${c}`).join("\n")}
${lawsFor(workspace, channel, "script")}
Read every beat against the claims it cites. Return one entry per beat that is not right, and none for beats that are fine.
- severity "blocker": it states something its claims do not support, states it more firmly than your verdict allows, states a fact with no claim behind it, or would mislead a viewer. "minor": the telling stumbles there (a sentence that does not follow, a list where a story was asked for) but nothing is wrong.
- note: what is wrong and how to rewrite it, in one or two sentences the writer can act on.
summary: two sentences on whether the script is ready for the owner.`,
  });
  logWork(dir, "review-script", { review: res.data });
  return { ...res.data, usage: res.usage };
}

/** Human-readable view of the script, for the approval gate. */
export function scriptAsText(dir) {
  const s = need(dir, "script");
  const r = hasArtifact(dir, "research") ? need(dir, "research") : { sources: [], claims: [] };
  const src = new Map(r.sources.map((x) => [x.id, x]));
  const claims = new Map(r.claims.map((c) => [c.id, c]));
  const used = new Set();
  const lines = [`# ${s.title}`, ""];
  for (const ch of s.chapters) {
    lines.push(`## ${ch.label || ch.id} — ${ch.question}`);
    for (const b of ch.beats) {
      b.claimIds.forEach((c) => claims.get(c)?.sourceIds.forEach((x) => used.add(x)));
      lines.push(`- ${b.text}${b.claimIds.length ? `  [${b.claimIds.join(", ")}]` : ""}`);
      if (b.say.trim() && b.say !== b.text) lines.push(`    đọc: ${b.say}`);
      lines.push(`    hình: ${b.visual}`);
    }
    lines.push("");
  }
  lines.push(`## Đăng bài`, `${s.publish.title}`, `${s.publish.description}`, s.publish.hashtags.map((h) => `#${h}`).join(" "), "", "## Nguồn");
  for (const id of used) lines.push(`- ${id}: ${src.get(id)?.title} (${src.get(id)?.publisher}) ${src.get(id)?.url}`);
  return lines.join("\n") + "\n";
}

export const PHASE_FN = { brief, angle, research, script };

// ------------------------------------------------------------------ 5. storyboard (+ illustrations)

const normWord = (w) => w.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const isCueKey = (k) => k === "at" || k === "until" || k.endsWith("At");
const isArtKey = (k) => k === "art" || k === "emblem";

/** Scenes and ready-made art a project may use: core + its channel (core/pipeline/catalog.mjs). */
export { loadCatalog };

const walk = (node, fn) => {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, fn));
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") fn(k, v);
      else walk(v, fn);
    }
  }
};

const hasCue = (lines, at) => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(normWord).filter(Boolean);
  const words = lines.join(" ").split(/\s+/).map(normWord);
  let seen = 0;
  for (let i = 0; i + tokens.length <= words.length; i++) {
    if (tokens.length && tokens.every((t, k) => words[i + k] === t)) seen++;
  }
  return seen >= Number(nth ?? 1);
};

/** Word position at which a cue phrase starts in a scene's text (its nth match), or -1. */
const cueIndex = (lines, at) => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(normWord).filter(Boolean);
  const words = lines.join(" ").split(/\s+/).map(normWord);
  let seen = 0;
  for (let i = 0; tokens.length && i + tokens.length <= words.length; i++) {
    if (tokens.every((t, k) => words[i + k] === t) && ++seen === Number(nth ?? 1)) return i;
  }
  return -1;
};

// ------------------------------------------------------------------ figures on screen (law L-010)

const SCALE = { nghìn: 1e3, ngàn: 1e3, triệu: 1e6, tỷ: 1e9, tỉ: 1e9 };

/**
 * The numbers in a Vietnamese text, as values: "1.234,5" → 1234.5, "5.000" → 5000, "1,2 triệu" → 1200000,
 * "70%" and "70 phần trăm" → 70 marked as a percentage. A dot followed by three digits groups thousands;
 * a comma starts the decimals. Numbers written in words are not read.
 */
export const figuresIn = (text) => {
  const out = [];
  const re = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(\s*(?:%|phần trăm))?(?:\s*(nghìn|ngàn|triệu|tỷ|tỉ)(?![\p{L}]))?/gu;
  for (const m of text.normalize("NFC").matchAll(re)) {
    const value = Number(`${m[1].replace(/\./g, "")}${m[2] ? `.${m[2]}` : ""}`) * (m[4] ? SCALE[m[4]] : 1);
    out.push({ value, percent: Boolean(m[3]) });
  }
  return out;
};

const sameFigure = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const atPath = (node, keys) => keys.reduce((n, k) => (n == null ? undefined : n[/^\d+$/.test(k) ? Number(k) : k]), node);

/**
 * Law L-010 (check "numbers-from-claims"): every figure a scene shows names the claim it comes from; that claim
 * is one the editor confirmed and one the scene's own beats cite, and the figure (times its scale) appears both
 * in the claim and in what the scene's narration says. A percentage must be a percentage in both. The paths a scene
 * type lists under `percentFigures` (a bar's change) are percentages whatever the scene's unit and scale, and are
 * looked for without their sign: "-10,7" is said "giảm 10,7%".
 */
const checkFigures = (sc, entry, sceneBeats, claims) => {
  const problems = [];
  if (!entry?.figures) return problems;
  const scale = SCALE[sc.props?.scale] ?? 1;
  const percentPaths = new Set(entry.percentFigures ?? []);
  const said = sceneBeats.map((b) => b.text).join(" ");
  const cited = new Set(sceneBeats.flatMap((b) => b.claimIds ?? []));
  for (const [figurePath, claimPath] of Object.entries(entry.figures)) {
    // "bars[].value" → one figure per item of bars.
    const [list, rest] = figurePath.split("[].");
    const items = rest ? (atPath(sc.props, list.split(".")) ?? []).map((_, i) => i) : [null];
    const ownPercent = percentPaths.has(figurePath);
    const percent = ownPercent || sc.props?.unit === "%";
    for (const i of items) {
      const at = (pathText) => (i === null ? pathText : pathText.replace("[]", `.${i}`)).split(".");
      const value = atPath(sc.props, at(figurePath));
      if (typeof value !== "number" || (figurePath === "from" && value === 0)) continue;
      const shownAs = ownPercent ? "%" : `${sc.props.scale ? ` ${sc.props.scale}` : ""}${sc.props.unit ? ` ${sc.props.unit}` : ""}`;
      const where = `scene ${sc.id}: figure ${(i === null ? figurePath : figurePath.replace("[]", `.${i}`))} = ${value}${shownAs}`;
      const id = atPath(sc.props, at(claimPath));
      const claim = claims?.find((c) => c.id === id);
      const needed = ownPercent ? Math.abs(value) : value * scale;
      const found = (text) => figuresIn(text).some((f) => sameFigure(f.value, needed) && (!percent || f.percent));
      if (!claims) problems.push(`${where}: this project has no confirmed research, so it cannot show figures [law L-010]`);
      else if (!claim) problems.push(`${where}: claim "${id ?? ""}" is not one the editor confirmed [law L-010]`);
      else if (!cited.has(id)) problems.push(`${where}: claim ${id} is not cited by the beats of this scene (${[...cited].join(", ") || "none"}) [law L-010]`);
      else if (!found(claim.text)) problems.push(`${where}: that figure is not in claim ${id} ("${claim.text}") [law L-010]`);
      else if (isWeak(claim.editor?.verdict)) problems.push(`${where}: claim ${id} is "${claim.editor.verdict}", so its figure is not shown on screen [law L-014] [check certainty-from-verdict]`);
      else if (!found(said)) problems.push(`${where}: that figure is not said in this scene's narration [law L-010]`);
    }
  }
  return problems;
};

/**
 * The texts a scene puts on screen, with their paths in its props: every string prop except cues, art names and
 * claim ids (those name things; they are not drawn).
 */
export const screenTexts = (props) => {
  const out = [];
  const visit = (node, at) => {
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, [...at, i]));
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") {
        if (!isCueKey(k) && !isArtKey(k) && k !== "claim" && v.trim()) out.push({ path: [...at, k].join("."), text: v });
      } else visit(v, [...at, k]);
    }
  };
  visit(props, []);
  return out;
};

/**
 * Law L-010 (check "numbers-in-text"): a number written in a scene's titles and labels obeys the same rule as a
 * figure: it is in a claim the editor confirmed and the scene's beats cite, and the scene's narration says it.
 * Phở, 26/11/2026: the label "2 xu – 5 xu" under narration that said "vài xu"; a title "8/2024".
 */
const checkTextFigures = (sc, sceneBeats, claims) => {
  const problems = [];
  const said = sceneBeats.map((b) => b.text).join(" ");
  const cited = [...new Set(sceneBeats.flatMap((b) => b.claimIds ?? []))];
  const sources = cited.map((id) => claims?.find((c) => c.id === id)).filter(Boolean);
  const tag = "[law L-010] [check numbers-in-text]";
  for (const { path: at, text } of screenTexts(sc.props)) {
    for (const f of figuresIn(text)) {
      const found = (t) => figuresIn(t).some((g) => sameFigure(g.value, f.value) && (!f.percent || g.percent));
      const where = `scene ${sc.id}: ${at} "${text}" shows ${f.value}${f.percent ? "%" : ""}`;
      if (!claims) problems.push(`${where}, but this project has no confirmed research ${tag}; write it in words or drop it`);
      else if (!sources.some((c) => found(c.text))) problems.push(`${where}, which is in no confirmed claim the scene's beats cite (${cited.join(", ") || "none"}) ${tag}; show only numbers a claim states`);
      else if (sources.every((c) => !found(c.text) || isWeak(c.editor?.verdict)))
        problems.push(`${where}, which only ${sources.filter((c) => found(c.text)).map((c) => `claim ${c.id} ("${c.editor.verdict}")`).join(", ")} states, and the editor did not confirm it in full [law L-014] [check certainty-from-verdict]; leave the number off the screen`);
      else if (!found(said)) problems.push(`${where}, which this scene's narration does not say ${tag}; show the number the narration says, or drop it`);
    }
  }
  return problems;
};

/** Check "font-glyphs" (law L-013): `text` at `where` uses only characters the channel font draws. */
const checkTextGlyphs = (where, text, draws) => {
  const missing = missingGlyphs(text, draws);
  return missing.length
    ? [`${where} "${text}" has ${missing.map((c) => `"${c}" (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(", ")}, which the channel font cannot draw [law L-013] [check font-glyphs]; write it in characters the font has`]
    : [];
};

const MARKS_PER_SCENE = 2;
const MARKS_PER_VIDEO = 6;

/**
 * Hand-drawn marks (check "marks"): each names a text the scene type can mark, in a style that suits that kind
 * of text, on a cue spoken in the scene and not before the text itself has appeared. Marks are kept rare.
 */
const checkMarks = (sc, texts, catalog) => {
  const problems = [];
  const marks = sc.marks ?? [];
  if (!marks.length) return problems;
  const markable = catalog.scenes[sc.type]?.marks;
  if (!markable) return [`scene ${sc.id}: a ${sc.type} scene has no texts that can be marked; remove its marks`];
  if (marks.length > MARKS_PER_SCENE) problems.push(`scene ${sc.id}: ${marks.length} marks; at most ${MARKS_PER_SCENE} in a scene`);
  const seen = new Set();
  for (const m of marks) {
    const where = `scene ${sc.id}: mark on "${m.target}"`;
    if (seen.has(m.target)) problems.push(`${where} is given twice; one mark per text`);
    seen.add(m.target);
    const [kind, cueOf] = (markable[m.target.replace(/\.\d+(?=\.|$)/g, "[]")] ?? "").split("@");
    if (!kind) {
      problems.push(`${where}: not a text this scene can mark (${Object.keys(markable).join(", ")}; array items by position from 0, e.g. "chips.0.text")`);
      continue;
    }
    const parts = m.target.split(".");
    const value = parts.reduce((node, k) => (node == null ? undefined : node[/^\d+$/.test(k) ? Number(k) : k]), sc.props);
    if (typeof value !== "string" || !value.trim()) problems.push(`${where}: the scene has no such text`);
    if (!(m.style in catalog.marks)) problems.push(`${where}: unknown style "${m.style}" (${Object.keys(catalog.marks).join(", ")})`);
    else if (!catalog.markKinds[kind].styles.includes(m.style)) problems.push(`${where}: "${m.style}" cannot be used on ${catalog.markKinds[kind].use}; use ${catalog.markKinds[kind].styles.join(" or ")}`);
    if (!m.at || !hasCue(texts, m.at)) {
      problems.push(`${where}: cue "${m.at ?? ""}" is not a phrase in the text of its beats`);
      continue;
    }
    // A text that appears on a cue of its own ("kind@cue" in the catalog) is marked only after it has appeared.
    if (cueOf) {
      const index = m.target.match(/\.(\d+)(?=\.|$)/)?.[1];
      const own = cueOf.replace("[]", index ? `.${index}` : "").split(".").reduce((node, k) => node?.[/^\d+$/.test(k) ? Number(k) : k], sc.props);
      if (typeof own === "string" && hasCue(texts, own) && cueIndex(texts, m.at) < cueIndex(texts, own)) problems.push(`${where}: its cue "${m.at}" comes before the text appears (on "${own}")`);
    }
  }
  return problems;
};

/**
 * The day each newer check came in. A project created before it was made without that check, so `vedee check`
 * reports what the check finds there as a warning, not a problem (the owner's decision, 28/11/2026: old videos are
 * reviewed in stage C, not blocked). New work is always held to every check.
 */
export const CHECK_SINCE = { "art-parts-named": "2026-11-28", "numbers-in-text": "2026-11-28", "font-glyphs": "2026-11-28", "certainty-from-verdict": "2026-11-28", layout: "2026-11-28", "caption-split": "2026-11-28", "hook-short": "2026-11-28", "hook-not-spot": "2026-11-28", "title-in-narration": "2026-11-28", "spot-share": "2026-11-28", "spot-numbers": "2026-11-28", "art-reuse": "2026-11-28", "cue-gap": "2026-11-28", "cue-settles": "2026-11-29", "label-size-even": "2026-11-28", "container-pair": "2026-11-28", "backdrop-name": "2026-11-29", "music-motif": "2026-11-29", "loop-closure": "2026-11-29", register: "2026-11-29", "file-schema": "2026-11-29" };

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

const sameLabel = (a, b) => a.normalize("NFC").trim().toLowerCase() === b.normalize("NFC").trim().toLowerCase();

/** Check "art-parts-named": every label of a callouts scene is one of the parts its illustration must show. */
const checkCalloutParts = (sc, artParts) => {
  const art = sc.props.art;
  const tag = "[law L-003] [check art-parts-named]";
  if (!artParts.has(art))
    return [`scene ${sc.id}: callouts on "${art}", which is not this video's own illustration ${tag}; ask for one in newArt and list in its "parts" what each label points at`];
  const parts = artParts.get(art) ?? [];
  if (!parts.length) return [`scene ${sc.id}: illustration "${art}" lists no parts, so its labels point at nothing ${tag}; list in its "parts" each thing the picture must show, written as its label`];
  return (sc.props.callouts ?? [])
    .filter((c) => !parts.some((p) => sameLabel(p, c.text)))
    .map((c) => `scene ${sc.id}: label "${c.text}" is not one of the parts "${art}" shows (${parts.join(", ")}) ${tag}; add it to the picture's parts, or put it in a title instead of a label`);
};

/** At most this share of a video's scenes are spot scenes (check "spot-share"). */
export const SPOT_SHARE = 0.25;
/** At most this many scenes show one illustration (check "art-reuse"). */
export const ART_SCENES = 3;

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
 * What the words and pictures of a whole storyboard mean together (gói Nghĩa, 28/11/2026, from the bánh mì review:
 * 7 of 15 scenes were spot, one baguette stood for six things, a caption read "được xác minh." after "chưa").
 */
const checkMeaning = (scenes, beat, script, artParts) => {
  const problems = [];
  // check "caption-split" (law L-014), as the video cuts it: the beats of a scene run together, so a beat that ends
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
    // them are spoken in the scene ("Ra đường" over "…bánh mì ra đường…" passes; "Đổi tên, đổi dáng" over a
    // narration that says neither fails).
    // The closing call to comment ("Bình luận nhé!") may say it its own way.
    const title = typeof sc.props?.title === "string" && !sc.beats.some((id) => cta.has(id)) ? sc.props.title : "";
    const said = new Set(texts.join(" ").split(/\s+/).map(normWord));
    const words = title.split(/\s+/).map(normWord).filter(Boolean);
    const unsaid = words.filter((w) => !said.has(w));
    if (unsaid.length * 2 > words.length) problems.push(`scene ${sc.id}: title "${title}" is mostly words its narration does not say (${unsaid.join(", ")}) [check title-in-narration]; title it with words the voice says in this scene`);
    // check "spot-numbers" (law L-010): a figure gets a scene made for figures.
    if (sc.type === "spot" && /\d/.test(sc.props?.word ?? "")) problems.push(`scene ${sc.id}: spot word "${sc.props.word}" is a number [law L-010] [check spot-numbers]; show a year or a term with stamp, a figure with stat`);
  }
  // check "hook-not-spot": the opening scene shows the story's tension, not one picture and one word.
  const firstBeat = script.chapters[0]?.beats[0]?.id;
  const opening = scenes.find((sc) => sc.beats.includes(firstBeat));
  if (opening?.type === "spot") problems.push(`scene ${opening.id} opens the video with a spot scene [check hook-not-spot]; open on a scene that shows the hook's tension (versus, stamp, stat, lineup…), with no figure from a partly or unverified claim (law L-014)`);
  // check "spot-share": one picture and one word is a pause, not the way a video tells its story.
  const spots = scenes.filter((sc) => sc.type === "spot");
  const allowed = Math.max(1, Math.floor(scenes.length * SPOT_SHARE));
  if (spots.length > allowed) problems.push(`${spots.length} of ${scenes.length} scenes are spot (${spots.map((sc) => sc.id).join(", ")}); at most ${allowed} (${SPOT_SHARE * 100}%) [check spot-share]; stage the others with a scene that shows how things relate`);
  // check "art-reuse" (law L-003): a picture that keeps coming back stops saying anything, and two scenes in a row on
  // the same picture look like one scene that did not change.
  const seen = new Map();
  scenes.forEach((sc, i) => {
    for (const a of artOf(sc).all) seen.set(a, [...(seen.get(a) ?? []), sc.id]);
    const main = artOf(sc).main;
    if (i > 0 && main && main === artOf(scenes[i - 1]).main) problems.push(`scenes ${scenes[i - 1].id} and ${sc.id}, one after the other, both show "${main}" [law L-003] [check art-reuse]; change the picture when the scene changes, or hold one scene across both`);
  });
  for (const [a, ids] of seen) if (a !== "vietnam" && ids.length > ART_SCENES) problems.push(`illustration "${a}" is in ${ids.length} scenes (${ids.join(", ")}); at most ${ART_SCENES} [law L-003] [check art-reuse]; give the others a picture of what they say`);
  // check "art-parts-named" (law L-003), extended to spot and lineup: a picture names one thing. The same picture
  // under two different labels shows two things as one (bánh mì: "long-baguette-on-paper" under six words), and a
  // label on this video's own picture with listed parts is one of those parts.
  const named = new Map();
  for (const sc of scenes) {
    for (const l of labelsOn(sc)) {
      const parts = artParts?.get(l.art);
      if (parts?.length && !parts.some((p) => sameLabel(p, l.text))) problems.push(`scene ${sc.id}: ${l.path} "${l.text}" is not what "${l.art}" shows (${parts.join(", ")}) [law L-003] [check art-parts-named]; label the picture with what it shows, or ask for a picture of "${l.text}"`);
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
    if (texts.length > 1) problems.push(`illustration "${a}" is labelled as ${texts.length} different things (${texts.map((l) => `"${l.text}" in ${l.scene}`).join(", ")}) [law L-003] [check art-parts-named]; each label gets its own picture`);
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
 * (cà phê trứng c05-s1, hủ tiếu c06-s1: about six seconds with nothing new). Times are estimated from the word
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

/**
 * How many frames a pop takes in each feel of the direction (`motion.feel`), the same table as FeelDef.frames in
 * core/renderer/gsap/feel.ts (a test keeps the two equal). A video with no feel pops in "smooth".
 */
export const POP_FRAMES = { smooth: 12, bouncy: 20, snappy: 8, soft: 18 };
/**
 * An element must have this many times its pop length between the word that cues it and the end of its scene (check
 * "cue-settles"). Past the pop itself (1) it covers the estimate: the last words are said faster than the estimate
 * says, so the scene ends sooner than wordTimes' `end` (nước mắm c06-s1: estimated 0.85 s left, 0.6 s real).
 */
export const CUE_SETTLE_FACTOR = 1.5;

/**
 * Check "cue-settles": an element that appears on a cue (a chip, a label, an item, the scene's own word) needs time to
 * finish appearing before the cut, and a pop takes 8 to 20 frames depending on the video's feel. A cue on the last
 * words of a scene leaves it half drawn at the cut and layout (law L-015) refuses the render, after the voice was
 * already made (nước mắm c06-s1, feel "soft": the last chip cued on "trong một lít", still appearing at frame 148).
 * Only the elements that appear count, as in layout: marks, effects and focus moves are not measured there.
 */
const checkCueSettles = (scenes, script, pace, feel) => {
  const beats = new Map(script.chapters.flatMap((ch) => ch.beats.map((b, i) => [b.id, { ...b, first: i === 0 }])));
  const need = ((POP_FRAMES[feel] ?? POP_FRAMES.smooth) / pace.format.fps) * CUE_SETTLE_FACTOR;
  const problems = [];
  for (const sc of scenes) {
    const own = sc.beats.map((id) => beats.get(id)).filter(Boolean);
    if (!own.length) continue;
    const texts = own.map((b) => b.text);
    const { times, end } = wordTimes(own, pace, own[0].first);
    walk(sc.props, (k, v) => {
      if (k !== "at" && !k.endsWith("At")) return;
      const i = cueIndex(texts, v);
      const left = end - times[i];
      // check "cue-settles"
      if (i >= 0 && left < need - 1e-9)
        problems.push(`scene ${sc.id}: the element on cue "${v}" starts ${left.toFixed(2)}s before the end of the scene, too late to finish appearing before the cut (${feel ?? "smooth"} feel: ${need.toFixed(2)}s needed) [check cue-settles]; give it a cue at least ${need.toFixed(1)}s before the end (an earlier phrase), or a longer scene`);
    });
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
const containerParts = (art) => [`${art}-back`, `${art}-front`];

/** The cast entries of a tableau scene that are containers. */
const containersOf = (sc) => (sc.type === "tableau" && Array.isArray(sc.props?.cast) ? sc.props.cast.filter((c) => c?.container === true) : []);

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
 * @param {((codePoint: number) => boolean)|null} o.glyphs  what the channel font draws (channelGlyphs); null skips
 *   check "font-glyphs"
 * @param {object|null} o.pace  the channel's speech and pacing ({ speech, pacing, format }, as in channel.json); null
 *   skips check "cue-gap"
 */
export function checkStoryboard(sb, script, catalog, validateProps, { knownArt = null, pairArt = knownArt, strictTypes = false, claims = null, artParts = null, glyphs = null, pace = null, feel = null } = {}) {
  const problems = [];
  const beat = new Map();
  for (const ch of script.chapters) for (const b of ch.beats) beat.set(b.id, { chapter: ch.id, text: b.text, claimIds: b.claimIds ?? [] });
  const ids = new Set();
  const used = [];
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
    // A bar's change pill must say what its ghost and its bar show (law L-010): each figure can come from its claim
    // and still disagree with the others when one of them is misread. A source's own rounding is allowed for.
    if (sc.type === "compare") {
      for (const [i, b] of (sc.props?.bars ?? []).entries()) {
        if (typeof b?.change !== "number" || typeof b.was !== "number" || b.was === 0) continue;
        const real = ((b.value - b.was) / Math.abs(b.was)) * 100;
        if (Math.abs(real - b.change) > Math.max(1, Math.abs(b.change) * 0.02))
          problems.push(`scene ${sc.id}: bar ${i} shows a change of ${b.change}% but goes from ${b.was} to ${b.value}, a change of ${real.toFixed(1)}% [law L-010]`);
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
    if (glyphs) for (const t of screenTexts(sc.props)) problems.push(...checkTextGlyphs(`scene ${sc.id}: ${t.path}`, t.text, glyphs));
    for (const s of sc.sfx ?? []) {
      if (!(s.sound in catalog.sounds)) problems.push(`scene ${sc.id}: sound "${s.sound}" is not in the channel's kit (${Object.keys(catalog.sounds).join(", ")})`);
      if (s.at && !hasCue(texts, s.at)) problems.push(`scene ${sc.id}: sound cue "${s.at}" is not a phrase in the text of its beats`);
    }
    // Law L-003 (check "distinct-art-in-scene"): things that are named separately get separate pictures.
    const named = [...(Array.isArray(sc.props?.items) ? sc.props.items : []), sc.props?.left, sc.props?.right].map((x) => x?.art).filter(Boolean);
    const repeated = named.filter((a, i) => named.indexOf(a) !== i);
    if (repeated.length) problems.push(`scene ${sc.id}: illustration "${repeated[0]}" is used for more than one item [law L-003]; give each item its own illustration`);
    // Check "art-parts-named" (law L-003): a callouts scene names several things on one picture, so each label must
    // be a part that picture was asked to show (bánh mì c02-s1 and c05-s2, 27/11/2026: labels pointing at nothing).
    if (artParts && sc.type === "callouts" && sc.props?.art) problems.push(...checkCalloutParts(sc, artParts));
    // Check "container-pair": a container's own art name is the base of its two pictures, so only the pair must exist.
    problems.push(...checkContainerPairs(sc, pairArt));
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
  // Law L-011 (check "calm-motion"): a special transition marks one real turn in the story, so at most one scene.
  const special = sb.scenes.filter((sc) => catalog.specialTransitions.includes(sc.transition));
  if (special.length > 1) problems.push(`scenes ${special.map((sc) => sc.id).join(", ")} use special transitions (${catalog.specialTransitions.join(", ")}); at most one scene in the video may [law L-011]`);
  const focused = sb.scenes.filter((sc) => sc.focus);
  if (focused.length > 2) problems.push(`scenes ${focused.map((sc) => sc.id).join(", ")} have focus moves; at most two in a video [law L-011]`);
  const morphs = sb.scenes.filter((sc) => sc.type === "morph");
  if (morphs.length > 1) problems.push(`scenes ${morphs.map((sc) => sc.id).join(", ")} are morphs; at most one in a video [law L-011]`);
  problems.push(...checkMeaning(sb.scenes, beat, script, artParts));
  if (pace) problems.push(...checkCueGaps(sb.scenes, script, pace), ...checkCueSettles(sb.scenes, script, pace, feel));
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
 * Check "voice-over-music" (law L-012): while the voice speaks, the music bed sits at least VOICE_OVER_MUSIC_DB
 * under it, so every word is heard. Loudness in LUFS: the narration as a whole, the music bed as synthesised, and
 * the volume the renderer plays it at under speech (channel.audio.music.volume, core/renderer/sound.tsx).
 */
export const VOICE_OVER_MUSIC_DB = 12;
export const checkVoiceOverMusic = ({ voice, music, volume }) => {
  if (voice == null || music == null || !(volume > 0)) return [];
  const under = music + 20 * Math.log10(volume);
  const gap = voice - under;
  return gap >= VOICE_OVER_MUSIC_DB
    ? []
    : [
        `law L-012 (voice-over-music): under the voice the music is ${under.toFixed(1)} LUFS, only ${gap.toFixed(1)} dB below the voice (${voice.toFixed(1)} LUFS); it needs ${VOICE_OVER_MUSIC_DB} dB: lower audio.music.volume (now ${volume}) to at most ${(volume * 10 ** ((gap - VOICE_OVER_MUSIC_DB) / 20)).toFixed(2)}`,
      ];
};

/**
 * Check "core-map" (laws L-001, L-002): the scene and the art that draw the country are core's
 * (core/renderer/vietnam/owned.json). A channel, a project or an illustration registered under one of these names
 * would replace the map that always includes the Hoàng Sa and Trường Sa archipelagos; the renderer refuses it too.
 */
const CORE_MAP = read(corePath("renderer", "vietnam", "owned.json"));
export const checkMapNames = ({ scenes = [], art = [] }, who) => [
  ...scenes.filter((n) => CORE_MAP.scenes.includes(n)).map((n) => `${who} scene "${n}" would replace core's map of Vietnam [law L-001]; rename it`),
  ...art.filter((n) => CORE_MAP.art.includes(n)).map((n) => `${who} art "${n}" would replace core's map of Vietnam [law L-001]; rename it`),
];

/** Law L-002: maps and outlines of the country are never left to an illustrator, nor named as core's map. */
export const checkArtBrief = (items) => [
  ...items
    .filter((a) => asksForMap(`${a.name} ${a.description}`))
    .map((a) => `illustration "${a.name}" asks for a map or outline of the country [law L-002]; use the map scene or the shared "vietnam" art instead`),
  ...checkMapNames({ art: items.map((a) => a.name) }, "illustration"),
];

// What an illustrator is told about art that a morph scene changes into another shape.
const MORPH_SILHOUETTE = KINDS["morph-silhouette"].usedIn;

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
  // The facts the narration rests on, by id: figures shown on screen may come only from these (law L-010).
  const claims = hasArtifact(dir, "research") ? usableClaimsOf(dir) : null;
  const glyphs = channelGlyphs(workspace, channel.id);
  const cited = new Set(s.chapters.flatMap((ch) => ch.beats.flatMap((b) => b.claimIds ?? [])));
  const facts = (claims ?? []).filter((c) => cited.has(c.id)).map((c) => ({ id: c.id, text: c.text, ...(c.editor ? { editor: c.editor.verdict } : {}) }));

  const previous = notes.length && fs.existsSync(path.join(dir, "6-storyboard.json")) ? read(path.join(dir, "6-storyboard.json")) : null;
  const base = `${workOrder(dir, "storyboard", { deliverable: "the storyboard for the whole video, and the list of illustrations it needs", purpose: "it decides what the viewer sees while each sentence is spoken" })}
${previous ? `The director reviewed the finished video and returned these scenes. Change what the notes ask for and leave the other scenes as they are (keep their ids, types and illustration names):\n${notes.map((n) => `- ${n}`).join("\n")}\n\nThe storyboard that was reviewed:\n${JSON.stringify(previous, null, 2)}\n\nThe illustrations it used (list every one you still use in newArt, with its description unchanged unless a note asks for a change):\n${JSON.stringify(read(path.join(dir, "6-art-brief.json")).art, null, 2)}\n\n` : ""}Turn this narration script into a storyboard: decide, scene by scene, what is on screen while each beat is spoken.

Script, by chapter (each beat's "visual" is the scriptwriter's wish; follow its intent, but you choose how to stage it):
${JSON.stringify(s.chapters.map((ch) => ({ id: ch.id, label: ch.label, question: ch.question, beats: ch.beats.map((b) => ({ id: b.id, text: b.text, highlights: b.highlights, visual: b.visual, claims: b.claimIds ?? [] })) })), null, 2)}

${facts.length ? `The confirmed facts the beats cite (their "claims"), by id. A figure shown on screen must come from one of these, cited by a beat of the same scene, and be said in that scene's text. The same holds for every number written in a title or label (a year, a price, a date like 8/2024, a range like 2–5): if the scene's narration does not say that number and its cited facts do not state it, leave the number out of the text. A fact whose editor verdict is "partly" or "unverified" is never shown as a figure, title or label (law L-014):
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
  three times in a row feels like a slideshow. A spot scene (one picture, one word) is a pause, not a way to tell:
  at most a quarter of the video's scenes are spot scenes, never the opening scene, and never for a number (a year
  or a term goes on a stamp, a figure on a stat). The opening scene shows the hook's tension (versus, stamp, stat,
  lineup…); a figure there comes only from a claim the editor confirmed in full, never a "partly" or "unverified"
  one (law L-014).
- A title (the "title" prop) is written in words the narration of its scene says, so the viewer reads what they
  hear; only the closing call to comment may say it its own way.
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
  other texts and pictures (law L-015), and a figure on it is one the narration says (law L-010). A long beat with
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
  never unaccented Vietnamese such as "ca-phe-trung"; a proper name keeps its own spelling) and a description an
  illustrator can draw from: one simple object or a small composition, seen from the front or three-quarter view,
  recognisable at thumbnail size, no text, no real person's face. Set "medium" to "vector" for these.
  For the one or two subjects whose point is richness that a flat drawing cannot carry (a crowded street, a
  textured material, a landscape), set "medium" to "raster": it is painted by an image model when one is
  available and drawn as a vector otherwise, so describe it fully either way. A callouts scene labels parts of ONE
  picture, so it uses an illustration from newArt (not a shared one) whose "parts" lists every label of that scene,
  written exactly as the label, each a thing the picture can clearly show on its own (law L-003); something the
  picture cannot show goes in a title or another scene, not in a label. Reuse one illustration across scenes where it is
  the same thing; ask for at most 12. Every name you reference must either be a shared illustration listed above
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
    if (draft.newArt.length > 12) errors.push(`asked for ${draft.newArt.length} new illustrations; the limit is 12`);
    errors.push(...checkArtBrief(draft.newArt));
    // A redo after the director's review changes only the scenes that were returned; the rest stay as they were.
    const scoped = previous ? scopeToReturned({ previous, previousArt: previousArt(), sb, newArt: draft.newArt, notes, script: s }) : { sb, art: draft.newArt };
    const artParts = new Map(scoped.art.map((a) => [a.name, a.parts ?? null]));
    return { sb: scoped.sb, art: scoped.art, problems: [...errors, ...checkStoryboard(scoped.sb, s, catalog, validateProps, { knownArt: new Set([...usedNames(draft), ...scoped.art.map((a) => a.name)]), strictTypes: true, claims, artParts, glyphs, pace: channel, feel: readDirection(dir)?.motion?.feel ?? null })] };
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

// ------------------------------------------------------------------ creative direction
//
// What makes one video look and sound unlike the last one. The channel fixes the brand (voice, format,
// structure, legibility, its rules); everything else is decided here, per project, from the topic itself.

const DIRECTION_FILE = "5-direction.json";
export const readDirection = (dir) => (fs.existsSync(path.join(dir, DIRECTION_FILE)) ? read(path.join(dir, DIRECTION_FILE)) : null);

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
    // "backdrop-backdrop-…" (bánh mì, 28/11/2026). direction() strips it from what it writes; this catches a file edited by hand.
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
  for (const [a, b, min, what] of [
    ["ink", "paper", 7, "captions on the background"],
    ["ink", "card", 7, "labels"],
    ["card", "red", 3, "text on accent buttons"],
    ["card", "green", 3, "text on second-colour buttons"],
    ["red", "paper", 3, "titles on the background"],
  ]) {
    const c = contrast(p[a], p[b]);
    if (c < min) problems.push(`palette: ${a} on ${b} has contrast ${c.toFixed(1)}, needs ${min} (${what})`);
  }
  if (colourDistance(p.paper, p.paperDark) > 60) problems.push("palette: paperDark must be a slightly deeper shade of paper (it is the vignette), not a different colour");
  // Law L-011 (check "calm-motion"): a special transition is for one scene, never the video's default.
  for (const key of ["sceneTransition", "chapterTransition"]) {
    if (catalog.specialTransitions.includes(d.motion[key])) problems.push(`motion.${key} "${d.motion[key]}" is a special transition, for one scene at most, never the default [law L-011]; choose from ${Object.keys(catalog.transitions).filter((t) => !catalog.specialTransitions.includes(t)).join(", ")}`);
  }
  if (!(d.motion.sceneTransition in catalog.transitions)) problems.push(`motion.sceneTransition "${d.motion.sceneTransition}" is not one of ${Object.keys(catalog.transitions).join(", ")}`);
  if (!(d.motion.chapterTransition in catalog.transitions)) problems.push(`motion.chapterTransition "${d.motion.chapterTransition}" is not one of ${Object.keys(catalog.transitions).join(", ")}`);
  if (d.motion.camera !== "auto" && !(d.motion.camera in catalog.motions)) problems.push(`motion.camera "${d.motion.camera}" is not "auto" or one of ${Object.keys(catalog.motions).join(", ")}`);
  if (d.motion.grain < 0 || d.motion.grain > 0.15) problems.push("motion.grain must be between 0 and 0.15");
  if (d.motion.markRoughness !== undefined && (d.motion.markRoughness < 0 || d.motion.markRoughness > 3)) problems.push("motion.markRoughness must be between 0 and 3");
  if (d.motion.feel !== undefined && !(d.motion.feel in catalog.feels)) problems.push(`motion.feel "${d.motion.feel}" is not one of ${Object.keys(catalog.feels).join(", ")}`);
  if (d.motion.titleStyle !== undefined && !(d.motion.titleStyle in catalog.titleStyles)) problems.push(`motion.titleStyle "${d.motion.titleStyle}" is not one of ${Object.keys(catalog.titleStyles).join(", ")}`);
  // The paper texture is multiplied over everything, text included, and is darkest where it shows its shade.
  // Captions must stay readable there too (laws L-004, L-009).
  if (d.motion.paper && d.motion.paper.kind !== "none") {
    const { kind, amount } = d.motion.paper;
    if (!(kind in catalog.papers)) problems.push(`motion.paper.kind "${kind}" is not one of ${Object.keys(catalog.papers).join(", ")}`);
    if (amount < 0 || amount > 0.4) problems.push("motion.paper.amount must be between 0 and 0.4");
    const shade = mix("#ffffff", catalog.paperShade, Math.min(Math.max(amount, 0), 0.4));
    const [ink, ground] = [multiply(p.ink, shade), multiply(p.paper, shade)];
    if (contrast(ink, ground) < 7) problems.push(`motion.paper: under the paper texture at ${amount}, ink on paper falls to contrast ${contrast(ink, ground).toFixed(1)}, needs 7; lower the amount`);
  }
  // A highlight mark is the accent at 35% over a card; label text (ink) must stay readable on it (law L-004).
  const highlight = mix(p.card, p.red, 0x59 / 255);
  if (contrast(p.ink, highlight) < 4.5) problems.push(`palette: ink on a highlight mark (red at 35% over card, ${highlight}) has contrast ${contrast(p.ink, highlight).toFixed(1)}, needs 4.5`);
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
(hook, chapters, a closing question), the caption style, the chapter label and question pill.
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
  how labels, stamps and illustrations arrive, from ${JSON.stringify(catalog.feels)}. Choose for the mood: calm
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

// ------------------------------------------------------------------ illustrator (art)

const BACKGROUND_TILE = KINDS["background-tile"].name;
export const BACKDROP_PREFIX = KINDS.backdrop.namePrefix;
/** The art phase names a backdrop BACKDROP_PREFIX + its name, so a name the director wrote with the prefix loses it (check "backdrop-name"). */
const stripBackdropPrefix = (direction) => {
  for (const b of direction?.backdrops ?? []) if (typeof b.name === "string" && b.name.startsWith(BACKDROP_PREFIX)) b.name = b.name.slice(BACKDROP_PREFIX.length);
};
export const BACKDROP_VIEWBOX = KINDS.backdrop.canvas.viewBox;
const ART_BATCH = 4;

/**
 * Draws what the storyboard asked for, plus the background pattern, as SVG files in the project's art/ folder.
 * Batches are drawn by separate calls in parallel; the direction's style brief is what keeps them one set.
 */
// Roughly how large an illustration appears in each place it can be used, in screen pixels of 1080.
const USED_SIZE = { versus: 450, spot: 600, callouts: 600, balance: 240, poll: 410, map: 110, lineup: 320, journey: 220, morph: 640, tableau: 260 };

// What the illustrator is told about the two halves of a tableau container (check "container-pair").
const CONTAINER_BACK = "container back: the inside and the rear rim only, drawn empty so things can be seen in it; nothing that belongs to the front";
const CONTAINER_FRONT = "container front: the body and the front rim only, drawn so that it hides the lower part of what sits inside; it lines up exactly with its back (same 400x400 frame, same position and width)";
const TABLEAU_OBJECT = "tableau object: one clear block, centred, standing on the bottom edge, no background and no shadow";

/** Where each illustration is used, so an illustrator knows the size and the company it keeps. */
const artUsage = (dir) => {
  const usage = {};
  const file = path.join(dir, "6-storyboard.json");
  if (!fs.existsSync(file)) return usage;
  for (const sc of read(file).scenes) {
    const container = new Set(containersOf(sc).map((c) => c.art));
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries(node)) {
        if (isArtKey(k) && typeof v === "string") {
          if (sc.type === "tableau" && container.has(v)) {
            // A container is drawn as two files named after its art.
            const [back, front] = containerParts(v);
            const size = `tableau scene, about ${USED_SIZE.tableau}px wide`;
            (usage[back] ??= []).push(size, CONTAINER_BACK, TABLEAU_OBJECT);
            (usage[front] ??= []).push(size, CONTAINER_FRONT, TABLEAU_OBJECT);
            continue;
          }
          const said = node.label ?? node.note ?? node.tag ?? node.name ?? "";
          (usage[v] ??= []).push(`${sc.type} scene, about ${USED_SIZE[sc.type] ?? 400}px wide${said ? `, labelled "${said}"` : ""}`);
          if (sc.type === "morph") usage[v].push(MORPH_SILHOUETTE);
          if (sc.type === "tableau") usage[v].push(TABLEAU_OBJECT);
        } else visit(v);
      }
    };
    visit(sc.props);
  }
  return usage;
};

/** The other illustrations that share a scene with each one, in storyboard order (what a returned drawing must stay a set with). */
const sceneSiblings = (dir) => {
  const siblings = new Map();
  const file = path.join(dir, "6-storyboard.json");
  if (!fs.existsSync(file)) return siblings;
  for (const sc of read(file).scenes) {
    const names = [];
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries(node)) {
        if (isArtKey(k) && typeof v === "string") names.push(v);
        else visit(v);
      }
    };
    visit(sc.props);
    for (const n of names) siblings.set(n, [...new Set([...(siblings.get(n) ?? []), ...names.filter((m) => m !== n)])]);
  }
  return siblings;
};

/** How many sibling drawings a returned illustration is shown beside (check B0a). */
const MAX_REFERENCES = 2;
/** How many edits of a returned picture may come back unusable before the item is left for a person. */
const MAX_REJECTED_EDITS = 2;

// What the illustrator is told when an item carries `current`: the director returned that drawing.
const RETURNED_RULE = `
Items that carry "current" were returned by the director: "current" is the drawing as it stands and "directorNote" is
what is wrong with it. Do not draw them again from nothing. Return the same drawing with only what the note asks
changed: keep every shape, colour and proportion the note does not mention. "references" (when present) are drawings of
the same scene that were accepted: match their style, do not copy them.`;

// ------------------------------------------------------------------ raster illustrations (push and pull)
//
// The same style, fingerprint and prompt serve an image tool Vedee runs and a satellite that hands a picture in
// with `vedee submit` (docs/satellites.md), so the two ways can never drift apart.

/** The style brief this video's illustrations follow, its short hash, and the page colour. */
export const artStyleOf = (dir, channel) => {
  const d = readDirection(dir);
  const style = d
    ? `${d.artStyle}\nPalette: ${JSON.stringify(d.palette)} (ink for outlines; do not introduce colours far from these).\nConcept of the video: ${d.concept}`
    : channel.editorial.artStyle;
  return {
    style,
    styleHash: crypto.createHash("sha1").update(style).digest("hex").slice(0, 8),
    paper: d ? d.palette.paper : channel.theme.colors.paper,
    parts: { artStyle: d ? d.artStyle : channel.editorial.artStyle, palette: d ? d.palette : null, concept: d ? d.concept : null },
  };
};

/** An illustration is current when it exists and was drawn from this description in this style. */
export const artFingerprint = (styleHash, description) => crypto.createHash("sha1").update(`${styleHash}|${description}`).digest("hex").slice(0, 12);

/** What a raster illustration must never show; told to every painter, whoever it is. */
export const RASTER_FORBIDDEN = ["text", "lettering", "watermark", "real-face", "map", "country-outline"];

export const rasterPrompt = (description, style, paper, note = "") =>
  `${description}${note ? `\n\nReturned by the director. Fix this: ${note}` : ""}\n\nStyle: ${style}\nSquare image, the subject centred with margin around it, on a plain flat background of colour ${paper}. No text, no lettering, no watermark, no real person's face. No map and no outline of a country.`;

const IMAGE_REQUESTS = path.join("work", "image-requests.json");
/** When each raster illustration was first asked of a satellite, for which fingerprint, and any director's note. */
export const readImageRequests = (dir) => (fs.existsSync(path.join(dir, IMAGE_REQUESTS)) ? read(path.join(dir, IMAGE_REQUESTS)) : {});

/**
 * The prompt a raster illustration is ordered with: what `rasterRequests` hands a satellite and what `vedee submit`
 * records as the picture's promptHash, so the hash matches the order that was issued. `asked` is the order book
 * (readImageRequests); the director's note counts only while it was given for this fingerprint.
 */
export const rasterOrderPrompt = (item, asked = {}) => {
  const was = asked[item.name]?.fingerprint === item.fingerprint ? asked[item.name] : null;
  return rasterPrompt(item.description, item.style, item.paper, was?.note);
};

/** The raster illustrations of the art brief, with what a painter needs to know about each. */
export const rasterItems = (dir, channel) => {
  const file = path.join(dir, "6-art-brief.json");
  if (!fs.existsSync(file)) return [];
  const { style, styleHash, paper } = artStyleOf(dir, channel);
  return read(file)
    .art.filter((a) => a.medium === "raster")
    .map((a) => ({ name: a.name, description: a.description, fingerprint: artFingerprint(styleHash, a.description), style, paper }));
};

/** The media type of a raster picture file, by its extension. */
const MEDIA_TYPE = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/**
 * The work order of one raster illustration (work-order v1, docs/contracts-plan.md 3.2 and 3.3): what a satellite or a
 * painting provider is asked, with the `asset` block that says whether to make the picture or to edit one. When the
 * director returned a picture that stands in `art/`, the order is an edit: that picture is its one `source`, with the
 * director's note as its instruction; otherwise it makes the picture afresh. The id is the art fingerprint's, as before.
 */
export const rasterOrder = ({ workspace, dir, project, channel, item, asked = {} }) => {
  const was = asked[item.name]?.fingerprint === item.fingerprint ? asked[item.name] : null;
  const file = rasterArt(dir)[item.name];
  const operation = was?.note && file ? "edit" : "generate";
  const bytes = file ? fs.readFileSync(path.join(dir, "art", file)) : null;
  const images = operation === "edit" ? [{ role: "source", item: `art/${item.name}`, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), instruction: was.note }] : [];
  const laws = loadLaws(workspace, channel.id).filter((l) => l.applies.includes("art")).map((l) => ({ id: l.id, rule: l.rule, why: l.why, check: l.check ?? null }));
  const prompt = rasterOrderPrompt(item, asked);
  const base = buildOrder({
    project: project.id ?? path.basename(dir),
    call: "art",
    roles: ROLES,
    request: { system: "", user: prompt, schema: null, search: 0, effort: "high", images: [] },
    deliverable: "a raster illustration, handed in as a png or jpg file",
    criteria: criteriaFor(dir, "art"),
    laws,
    inputs: ORDER_INPUTS.filter((f) => fs.existsSync(path.join(dir, f))).map((f) => ({ path: f, sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex") })),
    round: (was ? (asked[item.name].returns ?? 1) : 0) + 1,
    previous: was?.note ? { target: `art/${item.name}`, ok: false, severity: "blocker", fix: "art", note: was.note } : null,
    asset: {
      kind: "subject",
      medium: "raster",
      operation,
      images,
      preserve: operation === "edit" ? ["the subject, its shape and its palette, except what the note asks to change"] : [],
      composition: null,
      output: { aspect: "square", minSide: 1024 },
      usedIn: [...new Set(artUsage(dir)[item.name] ?? [])],
    },
  });
  return {
    ...base,
    id: `art-${item.fingerprint.slice(0, 12)}`,
    item: `art/${item.name}`,
    needs: { ...base.needs, output: "image" },
    reply: { schema: null, expects: "a picture file (png or jpg), at least 1024 pixels on its shorter side, handed in with `vedee submit`" },
    fingerprint: item.fingerprint,
    handIn: { via: "submit", ticket: null },
  };
};

/**
 * Work orders for the raster illustrations a satellite or a provider may paint now: those not yet current. Each is what
 * `vedee next` shows (as an `orders` entry handed in with `vedee submit`); it replaces the image-request v1 it was.
 */
export const rasterOrders = ({ workspace, dir, project, channel, artHashes }) => {
  const asked = readImageRequests(dir);
  const present = rasterArt(dir);
  return rasterItems(dir, channel)
    .filter((a) => !(a.name in present && artHashes[a.name] === a.fingerprint))
    .map((item) => rasterOrder({ workspace, dir, project, channel, item, asked }));
};

/** The command that hands a raster picture in, for the order of an item. */
export const submitCommand = (project, item) => `vedee submit ${project} ${item} <file> --provider <name> --model <name>`;

/**
 * Everything the art phase draws, in the order it is drawn and the order the director reviews it: the art brief's
 * illustrations, then each backdrop (named with BACKDROP_PREFIX), then the background tile. `art()` draws this list
 * and `reviewArt` judges it, so the two can never disagree about what was ordered.
 */
export const orderedArt = (dir) => {
  const d = readDirection(dir);
  const wanted = [...read(path.join(dir, "6-art-brief.json")).art];
  if (d)
    for (const b of d.backdrops)
      wanted.push({
        name: `${BACKDROP_PREFIX}${b.name}`,
        viewBox: BACKDROP_VIEWBOX,
        description: fillKind("backdrop", { description: b.description, ...d.palette }),
      });
  if (d) wanted.push({ name: BACKGROUND_TILE, description: fillKind("background-tile", { texture: d.background.texture, ...d.palette }) });
  return wanted;
};

export async function art({ workspace, dir, channel, artHashes = {}, notes = {}, painting = {} }) {
  const d = readDirection(dir);
  const wanted = orderedArt(dir);
  const { style, styleHash, paper } = artStyleOf(dir, channel);
  const artSchema = schemaOf("art");
  const artDir = path.join(dir, "art");
  fs.mkdirSync(artDir, { recursive: true });
  const fingerprint = (a) => artFingerprint(styleHash, a.description);
  const exists = (a) => fs.existsSync(path.join(artDir, `${a.name}.svg`)) || a.name in rasterArt(dir);
  // What the director returned is redrawn even though it exists.
  const isCurrent = (a) => exists(a) && artHashes[a.name] === fingerprint(a) && !(a.name in notes);
  // Subjects marked "raster" go to an image tool when one is available; whatever it cannot do is drawn as vector.
  // A command line tool is run here (push). A satellite paints them outside and hands them in with `vedee submit`
  // (pull): the phase draws everything else, then waits for it, at most waitMinutes from the first request.
  const tool = detectImageTool(workspace);
  const asked = tool?.satellite ? readImageRequests(dir) : {};
  if (tool?.satellite)
    for (const a of wanted.filter((x) => x.medium === "raster" && notes[x.name])) {
      // Like any item, a painting is returned at most twice; after that what stands is accepted.
      if ((asked[a.name]?.returns ?? 0) >= 2) delete notes[a.name];
      else {
        asked[a.name] = { fingerprint: fingerprint(a), askedAt: new Date().toISOString(), note: notes[a.name], returns: (asked[a.name]?.returns ?? 0) + 1 };
        delete artHashes[a.name];
      }
    }
  const usage = artUsage(dir);
  for (const a of wanted) {
    if (usage[a.name]) a.usedIn = [...new Set(usage[a.name])];
    if (notes[a.name]) a.directorNote = `Returned by the director. Fix this: ${notes[a.name]}`;
  }
  // A returned vector drawing is corrected, not drawn from nothing: it goes back to the illustrator with the drawing
  // as it stands and up to two drawings of the same scene to stay a set with. An item not returned is unchanged.
  const siblings = sceneSiblings(dir);
  const svgOf = (name) => (fs.existsSync(path.join(artDir, `${name}.svg`)) ? cleanSvg(fs.readFileSync(path.join(artDir, `${name}.svg`), "utf8")) : null);
  for (const a of wanted) {
    if (!notes[a.name] || a.medium === "raster") continue;
    const current = svgOf(a.name);
    if (!current) continue;
    a.current = current;
    const refs = (siblings.get(a.name) ?? []).filter((n) => !(n in notes) && svgOf(n)).slice(0, MAX_REFERENCES);
    if (refs.length) a.references = refs.map((n) => ({ name: n, svg: svgOf(n) }));
  }

  const oldManifest = fs.existsSync(path.join(artDir, "manifest.json")) ? read(path.join(artDir, "manifest.json")) : {};
  const provenance = { ...(oldManifest.provenance ?? {}) };
  const painted = [];
  const paintProblems = [];
  const waiting = [];
  const rasterTodo = wanted.filter((x) => x.medium === "raster" && !isCurrent(x));
  // A raster picture is painted through the router when the workspace turned it on and a provider can (docs/providers.md,
  // brief P10): an edit of the picture the director returned, or a new picture. What no provider can paint goes on to an
  // image tool, a satellite or a vector drawing, as before.
  const routed = new Set();
  const held = new Set();
  const heldProblems = [];
  const toolConfig = readToolsConfig(workspace);
  if (rasterTodo.length && wantsRouter({ env: {}, config: toolConfig })) {
    const items = new Map(rasterItems(dir, channel).map((i) => [i.name, i]));
    const project = { id: path.basename(dir) };
    for (const a of rasterTodo) {
      const item = items.get(a.name);
      if (!item) continue;
      const book = readImageRequests(dir);
      // The director's note stands across runs: the one given now, or the one kept from an edit that was rejected.
      const kept = book[a.name]?.fingerprint === item.fingerprint ? book[a.name] : null;
      const standing = notes[a.name] ?? kept?.note;
      if (standing && (kept?.rejected ?? 0) >= MAX_REJECTED_EDITS && rasterArt(dir)[a.name]) {
        // Two edits came back unusable: no more are paid for; the item is left open for a person to decide.
        held.add(a.name);
        heldProblems.push(`art ${a.name}: the edit was rejected ${kept.rejected} times; the director's note stands and the item is left for a person (hand in a picture: ${submitCommand(project.id, `art/${a.name}`)}; or start the art over: vedee redo ${project.id} art)`);
        continue;
      }
      if (notes[a.name]) book[a.name] = { fingerprint: item.fingerprint, askedAt: new Date().toISOString(), note: notes[a.name], returns: book[a.name]?.fingerprint === item.fingerprint ? (book[a.name].returns ?? 0) : 0 };
      const order = rasterOrder({ workspace, dir, project, channel, item, asked: book });
      const ctx = {
        work: path.join(dir, "work"),
        prompt: order.instructions.user,
        config: toolConfig,
        workspace,
        load: (image) => {
          const file = rasterArt(dir)[image.item.replace(/^art\//, "")];
          if (!file) throw new Error(`${image.item} has no picture in art/`);
          return { bytes: fs.readFileSync(path.join(dir, "art", file)), mediaType: MEDIA_TYPE[path.extname(file).toLowerCase()] ?? "image/png" };
        },
        target: (format) => `art/${a.name}.${format}`,
        write: (rel, bytes) => fs.writeFileSync(path.join(dir, rel), bytes),
        // The same checks as a picture handed in by a satellite, on the bytes before anything is written to art/.
        check: (bytes, format) => {
          const temp = path.join(dir, "work", `painted-${a.name}.${format}`);
          fs.mkdirSync(path.dirname(temp), { recursive: true });
          fs.writeFileSync(temp, bytes);
          try {
            return checkRasterImage(a.name, temp, { aspect: "square", paper });
          } finally {
            fs.rmSync(temp, { force: true });
          }
        },
        // What a test hands in to keep the network and the machine out of it: report, env, fetch, now.
        ...painting,
      };
      let result;
      try {
        result = await paintRaster(order, ctx);
      } catch (e) {
        paintProblems.push(`${a.name}: ${e.message} (falling back)`);
        continue;
      }
      if (result.fallback) {
        // An edit that nothing could make, with no image tool or satellite to go on to, keeps the picture file as it is (a
        // worse picture, or a vector drawing beside it, would replace what the director had) but is NOT taken for done: the
        // picture is not marked current and the director's note stands, so the item stays open for another try or for a
        // person. A maker never accepts its own work.
        if (order.asset.operation === "edit" && !tool) {
          held.add(a.name);
          heldProblems.push(`art ${a.name}: edit rejected (${result.reason}); the director's note stands`);
          // The picture is not current, and the note and the count of rejected edits are kept (work/image-requests.json), so a
          // later run orders the same edit again, up to MAX_REJECTED_EDITS times, and not a run that forgets the note.
          delete artHashes[a.name];
          const saved = readImageRequests(dir);
          const before = saved[a.name]?.fingerprint === item.fingerprint ? saved[a.name] : null;
          saved[a.name] = { fingerprint: item.fingerprint, askedAt: before?.askedAt ?? new Date().toISOString(), note: standing, returns: before?.returns ?? 1, rejected: (before?.rejected ?? 0) + 1 };
          fs.mkdirSync(path.join(dir, "work"), { recursive: true });
          write(path.join(dir, IMAGE_REQUESTS), saved);
        } else paintProblems.push(`${a.name}: ${result.reason} (falling back)`);
        continue;
      }
      const file = path.join(dir, result.painted.path);
      for (const ext of [".svg", ".png", ".jpg", ".jpeg", ".webp"]) if (`${a.name}${ext}` !== path.basename(file)) fs.rmSync(path.join(artDir, `${a.name}${ext}`), { force: true });
      artHashes[a.name] = fingerprint(a);
      provenance[a.name] = { provider: result.painted.provider, model: result.painted.model, promptHash: crypto.createHash("sha1").update(order.instructions.user).digest("hex").slice(0, 12), references: order.asset.images.map((i) => i.sha256), at: new Date().toISOString() };
      painted.push(a.name);
      routed.add(a.name);
      delete notes[a.name];
      // The note is answered: it is not kept for another run.
      const saved = readImageRequests(dir);
      if (saved[a.name]) {
        delete saved[a.name];
        write(path.join(dir, IMAGE_REQUESTS), saved);
      }
    }
  }
  const toolTodo = rasterTodo.filter((a) => !routed.has(a.name) && !held.has(a.name));
  if (tool?.satellite) {
    const now = Date.now();
    for (const a of toolTodo) {
      if (asked[a.name]?.fingerprint !== fingerprint(a)) asked[a.name] = { fingerprint: fingerprint(a), askedAt: new Date(now).toISOString() };
      if (now - Date.parse(asked[a.name].askedAt) < (tool.waitMinutes ?? 30) * 60000) waiting.push(a.name);
      else paintProblems.push(`${a.name}: ${tool.name} handed in nothing within ${tool.waitMinutes ?? 30} minutes (falling back to a vector drawing)`);
    }
    // Only what is still asked for stays on the list.
    for (const name of Object.keys(asked)) if (!toolTodo.some((a) => a.name === name)) delete asked[name];
    fs.mkdirSync(path.join(dir, "work"), { recursive: true });
    write(path.join(dir, IMAGE_REQUESTS), asked);
  } else if (tool) {
    // One at a time: an image tool is an agent with its own rate limits, and each call takes about a minute.
    for (const a of toolTodo) {
      // The director's note goes to the painter as it goes to a satellite (rasterRequests); Q8, 27/11/2026.
      const prompt = rasterPrompt(a.description, style, paper, notes[a.name]);
      const { file, error } = await generateImage(tool, prompt, path.join(artDir, a.name));
      // The same checks as a picture handed in by a satellite.
      const bad = error ? [error] : checkRasterImage(a.name, file, { aspect: "square", paper });
      if (bad.length) {
        if (file) fs.rmSync(file, { force: true });
        paintProblems.push(`${a.name}: ${bad.join("; ")} (falling back to a vector drawing)`);
      } else {
        fs.rmSync(path.join(artDir, `${a.name}.svg`), { force: true });
        artHashes[a.name] = fingerprint(a);
        provenance[a.name] = { provider: tool.name, model: null, promptHash: crypto.createHash("sha1").update(prompt).digest("hex").slice(0, 12), references: [], at: new Date().toISOString() };
        painted.push(a.name);
        // The note is answered: without this the returned picture also counted as not current and was drawn a
        // second time, as a vector beside the new painting (Q8).
        delete notes[a.name];
      }
    }
  }

  const drawBatch = async (batch) => {
    let todo = batch;
    const { usage, problems } = await makeChecked({
      redo: 1,
      // Another attempt is made while something is still undrawn, with what the last attempt got wrong.
      again: () => todo.length > 0,
      make: (redo) => {
        const lastProblems = redo?.problems ?? [];
        return askOrder({ workspace, dir, channel }, {
          ...callOf("art"),
          system: system(channel),
          schema: artSchema,
          effort: "high",
          user: `${workOrder(dir, "art", { deliverable: "the illustrations listed below, as SVG", purpose: "each is placed in a scene at the size and in the company given by its usedIn" })}
Draw these illustrations as SVG. They belong to one video and are drawn by several illustrators at once, so follow the style brief closely: it is what makes them one set.

Style brief: ${style}
${lawsFor(workspace, channel, "art")}
${JSON.stringify(todo, null, 2)}

For each, return its name and one complete <svg xmlns="http://www.w3.org/2000/svg" viewBox="…"> element, with the
viewBox given in the item's "viewBox" field, or "0 0 400 400" when it has none. The <svg> element is the whole answer:
no XML declaration, comment or anything else before or after it.
- An object is centred and about 300 to 360 units across, with nothing outside the viewBox and no background
  rectangle; the page shows through.
- Build shapes from path, ellipse, circle, rect, line, polygon and g with plain fill and stroke attributes. No
  text, ids, gradients, filters, clip paths, <use>, <style>, images or links, because the files are inlined
  side by side into one page.
- Aim for a clear silhouette first, then a few details that make the thing unmistakable. Draw back-to-front so
  nearer shapes cover farther ones.${todo.some((a) => a.current) ? RETURNED_RULE : ""}${lastProblems.length ? `\n\nA previous attempt had these problems; avoid them:\n- ${lastProblems.join("\n- ")}` : ""}`,
        });
      },
      check: (res) => {
        const problems = [];
        for (const a of res.data.art) {
          const want = todo.find((t) => t.name === a.name);
          if (!want) continue;
          const bad = [...checkSvg(a.name, a.svg, want.viewBox ?? "0 0 400 400"), ...(want.usedIn?.includes(MORPH_SILHOUETTE) ? checkSilhouette(a.name, a.svg) : [])];
          if (bad.length) {
            problems.push(...bad);
            fs.mkdirSync(path.join(dir, "work", "rejected-art"), { recursive: true });
            fs.writeFileSync(path.join(dir, "work", "rejected-art", `${a.name}.svg`), a.svg);
          }
          else {
            fs.writeFileSync(path.join(artDir, `${a.name}.svg`), cleanSvg(a.svg) + "\n");
            // An earlier reject of this drawing is no longer the story: the drawing now stands.
            fs.rmSync(path.join(dir, "work", "rejected-art", `${a.name}.svg`), { force: true });
            artHashes[a.name] = fingerprint(want);
            delete notes[a.name];
          }
        }
        todo = todo.filter((a) => !isCurrent(a));
        return problems;
      },
    });
    for (const a of todo) if (!problems.some((p) => p.includes(`"${a.name}"`))) problems.push(`art "${a.name}" was not drawn`);
    return { usage, problems: todo.length ? problems : [] };
  };

  // What a satellite is still painting is not drawn as vector while it is awaited.
  const todo = wanted.filter((a) => !isCurrent(a) && !waiting.includes(a.name) && !held.has(a.name));
  const batches = [];
  for (let i = 0; i < todo.length; i += ART_BATCH) batches.push(todo.slice(i, i + ART_BATCH));
  const results = await Promise.all(batches.map(drawBatch));
  // Remove drawings nothing asks for any more, so an old style cannot linger.
  for (const name of svgArtNames(dir)) if (!wanted.some((a) => a.name === name)) fs.unlinkSync(path.join(artDir, `${name}.svg`));
  for (const [name, file] of Object.entries(rasterArt(dir))) if (!wanted.some((a) => a.name === name)) fs.unlinkSync(path.join(artDir, file));
  // And their fingerprints, which the lock keeps from artHashes (hủ tiếu kept 13 of them, Q8).
  for (const name of Object.keys(artHashes)) if (!wanted.some((a) => a.name === name)) delete artHashes[name];
  for (const p of paintProblems) console.log(`  note: ${p}`);
  // Who painted each raster illustration that stands: kept beside the fingerprints, for as long as the picture is current.
  const raster = rasterArt(dir);
  for (const name of Object.keys(provenance)) if (!(name in raster) || !wanted.some((a) => a.name === name && artHashes[name] === fingerprint(a))) delete provenance[name];
  write(path.join(artDir, "manifest.json"), {
    style: styleHash,
    art: Object.fromEntries(wanted.map((a) => [a.name, artHashes[a.name] ?? null])),
    ...(Object.keys(provenance).length ? { provenance } : {}),
  });
  return {
    problems: [...results.flatMap((r) => r.problems), ...heldProblems],
    usage: results.reduce((u, r) => addUsage(u, r.usage), { input: 0, output: 0, searches: 0 }),
    waiting,
    summary: `${wanted.length} illustrations (${todo.length} drawn as vector in ${batches.length} parallel batch${batches.length === 1 ? "" : "es"}, ${painted.length} painted by ${tool && !tool.satellite ? tool.name : "no image tool"}${waiting.length ? `, ${waiting.length} awaited from ${tool.name}` : ""})${d ? "" : "; channel default style"}`,
  };
}

// ------------------------------------------------------------------ composer + sound designer (sound)

/** The fewest sounding notes a melody has to be a tune (check in checkMusic). */
export const MELODY_NOTES = 14;
/** What the music synthesiser can play (core/schemas/sound.schema.json), in words for the director's brief. */
const MUSIC_KIT = (() => {
  const m = read(corePath("schemas", `${ROLES.calls.sound.schema}.schema.json`)).properties.music.properties;
  const say = { pluck: "pluck (a zither-like string)", flute: "flute (soft, sustained)", musicbox: "music box", none: "none" };
  const list = (k) => m[k].enum.map((v) => say[v] ?? v).join(", ");
  return { lead: list("lead"), pad: list("pad"), percussion: list("percussion"), scale: list("scale") };
})();

/** The melody's scales, in semitones above the root (core/pipeline/soundkit.py SCALES, which a test keeps in step). */
export const MELODY_SCALES = {
  "major-pentatonic": [0, 2, 4, 7, 9],
  "minor-pentatonic": [0, 3, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};
/** MIDI note of a melody step as the synthesiser plays it: the root, an octave up, then the scale step (soundkit.py score_bed). */
const melodyMidi = (m, step) => {
  const scale = MELODY_SCALES[m.scale];
  return m.rootMidi + 12 + 12 * Math.floor(step / scale.length) + scale[step % scale.length];
};
/** Speaking voices sit up to about C4 (262 Hz, MIDI 60); a melody mostly at or below that fights the narrator (check "register"). */
export const VOICE_TOP_MIDI = 60;
/** At most this share of the melody's notes may be at or below VOICE_TOP_MIDI. */
export const REGISTER_LOW_SHARE = 0.25;
/** The leap, in semitones, from the loop's last note back to its first that still reads as leading back in (check "loop-closure"). */
export const LOOP_LEAP = 5;

/**
 * The checks on how the tune is made, for a score that is well formed (checkMusic's first checks pass) and names its scale.
 * They stand in for a listening reviewer (decision Q5): "music-motif", "loop-closure" and "register".
 */
const checkMusicCraft = (m) => {
  const problems = [];
  const bars = m.melody.map((bar) => bar.map((n, slot) => ({ n, slot })).filter((x) => x.n >= 0));
  // Check "music-motif": the first bar states a motif and a later bar brings it back, in the same rhythm or as the
  // same shape of intervals at another height; a tune that never returns to its first idea is a run of notes.
  const first = bars[0];
  if (first.length < 2) problems.push(`the first bar has ${first.length} sounding note(s), so it states no motif [check music-motif]; open with a figure of at least two notes`);
  else {
    const rhythm = (bar) => bar.map((x) => x.slot).join(",");
    const shape = (bar) => bar.slice(1).map((x, i) => melodyMidi(m, x.n) - melodyMidi(m, bar[i].n)).join(",");
    const returns = bars.slice(1).some((bar) => bar.length === first.length && (rhythm(bar) === rhythm(first) || shape(bar) === shape(first)));
    if (!returns) problems.push(`the first bar's motif never returns: no later bar has its rhythm (slots ${rhythm(first)}) or its shape of intervals [check music-motif]; state it again, answered or varied, in a later bar`);
  }
  // Check "loop-closure": the loop plays round, so the last bar must sound and its last note must lead into the first.
  const last = bars[7];
  if (!last.length) problems.push("the last bar is silent, so the loop has nothing to lead back into the first bar [check loop-closure]");
  else if (first.length) {
    const leap = Math.abs(melodyMidi(m, last.at(-1).n) - melodyMidi(m, first[0].n));
    if (leap > LOOP_LEAP) problems.push(`the loop's last note is ${leap} semitones from its first (more than ${LOOP_LEAP}), so it does not lead back in [check loop-closure]; end the last bar close to where bar 1 begins`);
  }
  // Check "register": the narrator speaks in the low register, so the melody stays above it.
  const pitches = bars.flat().map((x) => melodyMidi(m, x.n));
  const low = pitches.filter((p) => p <= VOICE_TOP_MIDI).length;
  if (pitches.length && low / pitches.length > REGISTER_LOW_SHARE)
    problems.push(`${low} of the melody's ${pitches.length} notes are at or below MIDI ${VOICE_TOP_MIDI}, where the narrator's voice sits (at most ${REGISTER_LOW_SHARE * 100}% may be) [check register]; raise rootMidi or use higher steps`);
  return problems;
};

export function checkMusic(m) {
  const problems = [];
  if (m.tempo < 60 || m.tempo > 132) problems.push(`tempo ${m.tempo} is outside 60–132`);
  if (m.rootMidi < 45 || m.rootMidi > 64) problems.push(`rootMidi ${m.rootMidi} is outside 45–64`);
  if (m.chords.length !== 4) problems.push(`chords must have 4 entries (two bars each), got ${m.chords.length}`);
  if (m.chords.some((c) => c.degree < 0 || c.degree > 6)) problems.push("chord degrees are 0–6");
  if (m.melody.length !== 8 || m.melody.some((bar) => bar.length !== 8)) problems.push("melody must be 8 bars of 8 eighth-note slots");
  const notes = m.melody.flat();
  if (notes.some((n) => n < -1 || n > 11)) problems.push("melody values are -1 (rest) or 0–11 (scale steps above the root)");
  const sounding = notes.filter((n) => n >= 0).length;
  if (sounding < MELODY_NOTES) problems.push(`melody has only ${sounding} notes; it needs at least ${MELODY_NOTES} to be a tune`);
  if (sounding > 44) problems.push(`melody has ${sounding} notes; leave room for the voice (at most 44)`);
  if (!problems.length && m.scale in MELODY_SCALES) problems.push(...checkMusicCraft(m));
  return problems;
}

/** One sound role writes both the music bed's notes and the settings of the effects, so they belong together. */
export async function sound({ workspace, dir, channel }) {
  const d = readDirection(dir);
  if (!d) throw new Error("no creative direction yet: run the direction phase first");
  const schema = schemaOf("sound");
  const base = `${workOrder(dir, "sound", { deliverable: "the score of an eight-bar looping music bed, and the settings of the five interface sounds", purpose: "the music plays under the narrator for the whole video; the sounds mark labels appearing, chapter changes and special moments" })}
You are the composer and sound designer for one short narrated video. Write both so they sound like one world.

The video's concept: ${d.concept}
The director's music brief: ${d.music}
The director's sound brief: ${d.sound}
${lawsFor(workspace, channel, "sound")}
MUSIC. A synthesiser plays what you write, so give exact notes:
- tempo in beats per minute (60–132), and rootMidi, the MIDI note of the scale's root in the bass-to-middle
  register (45–64).
- scale: the melody's scale. lead: the melody instrument (pluck = a zither-like string, bell, marimba, flute =
  soft and sustained, musicbox). pad: the sustained chord layer (warm, glass, or none). percussion: none,
  woodblock, brush, shaker or clap. If the brief asks for an instrument that is not on this list, pick the
  nearest in character and say so in reason.
- chords: four chords, two bars each, as the scale degree of the bass note (0 = the root, 4 = the fifth) and a
  quality.
- melody: eight bars, each a list of eight eighth-note slots: -1 for silence, otherwise the step of the scale
  above the root (0 = root, the scale's length = the octave). Write an actual tune: a motif that is stated,
  answered and varied, with rests so it breathes, landing on a note of the chord at the start of most bars, and a
  last bar that leads back into the first. The voice is the star; a sparse tune serves it better than a busy one.

SFX. The five small sounds (a label popping in, a tick, a swish, a stamp landing, a chime) are synthesised from
a few settings:
- material: what they seem made of: wood (dry, knocked), glass (clear, ringing), paper (soft, rustling), metal
  (bright, long ring) or soft (muffled, felt-like).
- pitch: 0.6 (low, heavy) to 1.6 (high, light); 1 is neutral. Choose it to sit well with the music's register.
- brightness: 0 (dull) to 1 (crisp). decay: 0.6 (short, tight) to 1.6 (long tails); 1 is neutral.

Each part has a reason: one sentence on how it serves the brief.`;
  const check = (x) => {
    const problems = checkMusic(x.music);
    if (x.sfx.pitch < 0.6 || x.sfx.pitch > 1.6) problems.push("sfx pitch is outside 0.6–1.6");
    if (x.sfx.brightness < 0 || x.sfx.brightness > 1) problems.push("sfx brightness is outside 0–1");
    if (x.sfx.decay < 0.6 || x.sfx.decay > 1.6) problems.push("sfx decay is outside 0.6–1.6");
    return problems;
  };
  const { out: res, usage, problems } = await makeChecked({
    redo: 1,
    make: (redo) =>
      askOrder({ workspace, dir, channel }, {
        ...callOf("sound"),
        system: system(channel),
        schema,
        effort: "medium",
        user: redo ? `${base}\n\nYour previous answer:\n${JSON.stringify(redo.previous.data)}\n\nFix these problems and return both parts in full:\n- ${redo.problems.join("\n- ")}` : base,
      }),
    check: (out) => check(out.data),
  });
  const { music: m, sfx: x } = res.data;
  write(path.join(dir, "music.json"), m);
  write(path.join(dir, "sfx.json"), x);
  return { problems, usage, summary: `music: ${m.tempo} bpm, ${m.scale}, ${m.lead}${m.pad === "none" ? "" : ` + ${m.pad} pad`}, ${m.percussion}  |  effects: ${x.material}, pitch ${x.pitch}` };
}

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
` : ""}${motions.length ? `
Last come the motions, two images each: first a row of frames taken evenly along one movement, numbered "<scene id> > <n> 1/N" to "N/N"; then the same frames laid over each other, each twice as strong as the one before, so the path shows faintly and where it ends shows clearly. Follow the path in the second image: judge whether the moving thing travels where the narration says, never crosses or covers text on its way, never leaves the frame or ends cut off, and does not move in a way that looks broken (a jump, a reversal, two things colliding). Put a fault in that scene's entry with fix "storyboard" and name the motion. Motions shown:
${JSON.stringify(motions.map((m) => ({ scene: m.scene, motion: m.label })))}
` : ""}${metricsNote(dir)}
Judge every scene against these criteria:
${criteriaFor(dir, "video").map((c) => `- ${c}`).join("\n")}

Look closely for the defects that slip through: text overlapping other text or an illustration, text running off the frame or wrapping into something else, an element hidden behind another, the same illustration standing for two different things, a label that names something the picture does not show, an empty scene, anything unreadable against the background.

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

PHASE_FN.verify = verify;
PHASE_FN.direction = direction;
PHASE_FN.art = art;
PHASE_FN.sound = sound;
PHASE_FN.storyboard = storyboard;
