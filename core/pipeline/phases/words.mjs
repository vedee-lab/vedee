// Phases 1-4 and the editor: brief, angles, research, script, verification. (split from phases.mjs; behaviour unchanged.)
import fs from "node:fs";
import path from "node:path";
import { captionPhrases } from "../captions.mjs";
import { canEndPhrase } from "../../renderer/phrases.mjs";
import { HEDGES } from "../../renderer/hedges.mjs";
import { askOrder, criteriaFor, logWork, makeChecked, system, workOrder } from "./work.mjs";
import { addUsage, artifactPath, callOf, hasArtifact, need, read, schemaOf, write } from "./shared.mjs";
import { hasCue, normWord } from "./cues.mjs";
import { lawsFor } from "./laws.mjs";
import { checkBrandNames } from "../brands.mjs";
import { dictionaryOf, spokenText, unreadableWords } from "../spoken.mjs";
import { RECIPES, recentNote, recentVideos, recipeId, recipeMenu, recipeOf } from "../recipes.mjs";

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
  const recent = recentNote(recentVideos(workspace, channel.id, path.basename(dir)));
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
- recipe: how this angle is told, one of the editorial recipes below. Pick the recipe that fits this topic and this
  angle, and let the angles differ in recipe where the topic allows; do not give every angle the same one.
${recipeMenu()}
${recent ? `The last videos of this channel were told like this. Prefer a recipe none of them used, unless the topic clearly asks for it:\n${recent}\n` : ""}Use ids a1, a2, … and set "recommended" to the id you would pick, weighing interest against evidence.`,
  });
  write(artifactPath(dir, "angle"), res.data);
  const problems = [];
  const n = res.data.angles.length;
  if (n < 3 || n > 5) problems.push(`expected 3–5 angles, got ${n}`);
  for (const a of res.data.angles) if (a.recipe !== undefined && !RECIPES[a.recipe]) problems.push(`angle ${a.id}: recipe "${a.recipe}" is not one of ${Object.keys(RECIPES).join(", ")}`);
  if (!res.data.angles.some((a) => a.id === res.data.recommended)) problems.push(`recommended angle "${res.data.recommended}" does not exist`);
  return {
    problems,
    usage: addUsage(notes.usage, res.usage),
    summary: res.data.angles.map((a) => `${a.id}${a.id === res.data.recommended ? "*" : " "} [${a.evidence}] ${a.title}${a.recipe ? ` (${a.recipe})` : ""}`).join("\n"),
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

export const countWords = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const spokenOf = (b) => (b.say.trim() ? b.say : b.text);

/** Estimated video length from the script alone, using the channel's measured speaking rate and pauses. */
export function estimateSeconds(s, channel) {
  const { lead, gap } = channel.pacing;
  const breath = channel.speech.pauses.breath;
  let words = 0;
  let pauses = (s.chapters.length * (lead + gap)) / channel.format.fps;
  for (const ch of s.chapters) {
    pauses += ch.hold ?? 0;
    ch.beats.forEach((b, i) => {
      words += countWords(spokenOf(b));
      // A chapter is read in one take; the breath after its last beat is the chapter gap.
      if (i < ch.beats.length - 1) pauses += breath[b.breath];
    });
  }
  return { words, seconds: words / channel.speech.wordsPerSec + pauses };
}

/**
 * Law L-002 (check "certainty-from-verdict"): what the editor confirmed only in part ("partly") or could not check
 * ("unverified") is never said firmly. Such a claim is not cited in the hook, its numbers are not shown in a title,
 * label or figure, and a beat that cites it says so with one of these hedges. 27/11/2026: a hook
 * that stated a dish's origin firmly rested on a "partly" claim; in another video, the stamp "8/2024" stood on a
 * claim the editor allowed only as "năm 2024".
 */
export const WEAK_VERDICTS = ["partly", "unverified"];
export { HEDGES };
/** True when `text` contains one of HEDGES as whole words. */
export const isHedged = (text) => {
  const hedgeWords = HEDGES.map((h) => h.split(/\s+/).map(normWord));
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  return hedgeWords.some((h) => words.some((_, i) => h.every((t, k) => words[i + k] === t)));
};
export const isWeak = (verdict) => WEAK_VERDICTS.includes(verdict);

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
 * Check "repeated-line": a short sentence (at most REPEAT_WORDS words) that the narration says word for word in
 * REPEAT_TIMES or more beats is a refrain stuck on, not a thread told: the viewer hears the same cut line chapter after
 * chapter (the owner's note on 2026-12-van-hoa-banh-cuon-banh-uot, 10/12/2026). Said at the opening and at the outro
 * (twice) it passes; the writer weaves it into a longer sentence or points back to it another way.
 */
export const REPEAT_WORDS = 4;
export const REPEAT_TIMES = 3;
const sentencesOf = (text) => (text.match(/[^.?!…]+[.?!…]*/g) ?? []).map((x) => x.trim()).filter(Boolean);
export const checkRepeatedLine = (s) => {
  const seen = new Map();
  for (const c of s.chapters) {
    for (const b of c.beats) {
      const here = new Set();
      for (const sentence of sentencesOf(b.text)) {
        const words = sentence.split(/\s+/).map(normWord).filter(Boolean);
        if (words.length === 0 || words.length > REPEAT_WORDS) continue;
        here.add(words.join(" "));
      }
      for (const key of here) seen.set(key, [...(seen.get(key) ?? []), b.id]);
    }
  }
  // check "repeated-line"
  return [...seen].filter(([, ids]) => ids.length >= REPEAT_TIMES).map(([key, ids]) => `the short sentence "${key}" is said word for word in ${ids.length} beats (${ids.join(", ")}); say it at the opening and the outro, and elsewhere weave it into a longer sentence or point back to it another way [check repeated-line]`);
};

/**
 * Check "caption-split" (law L-002, 27/11/2026: "…vẫn chưa" | "được xác minh."). The renderer cuts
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
export const captionSplits = (beats) => {
  const phrases = captionRun(beats);
  const show = (q) => q.map((w) => w.w).join(" ");
  return phrases.slice(0, -1).flatMap((p, i) => {
    // Closing quotes and brackets after a word are not where the phrase ends: "chưa”" ends on "chưa", "rõ.”" on a stop.
    const last = p[p.length - 1].w.replace(/["'”’»)\]]+$/u, "");
    if (canEndPhrase(last)) return [];
    return [`beat ${p[p.length - 1].beat}: a caption ends on "${last}" ("${show(p)}" | "${show(phrases[i + 1])}"), so the next one reads alone [law L-002] [check caption-split]; reword the beat or put a comma where the phrase should end`];
  });
};
/** Before there is a storyboard, each beat is cut on its own; a beat that ends a sentence is cut the same in its scene. */
export const checkCaptionSplit = (b) => captionSplits([b]);

/** The longest silence a chapter may hold after its last word, in seconds (`hold`, ADR 0031). */
export const HOLD_MAX = 15;

/** @param {object|null} r research file; null for a script that was written by hand without research */
export function checkScript(s, r, channel, verification = null) {
  const problems = [];
  const pron = dictionaryOf(s, channel);
  const claims = new Map((r?.claims ?? []).map((c) => [c.id, c]));
  const verdict = new Map((verification?.claims ?? []).map((v) => [v.id, v]));
  const ids = new Set();
  if (!s.publish.title.trim()) problems.push("publish.title is empty");
  problems.push(...checkBrandNames("publish.title", s.publish.title));
  s.chapters.forEach((ch, ci) => {
    problems.push(...checkBrandNames(`chapter ${ch.id}: question`, ch.question));
    // Question captions are a choice of the video: every chapter has one, or none does (a story told without furniture).
    if (!ch.question.trim() && s.chapters.some((o) => o.question.trim())) problems.push(`chapter ${ch.id} has no question, but other chapters do: give every chapter one or leave them all empty`);
    if (ch.beats.length === 0) problems.push(`chapter ${ch.id} has no beats`);
    if (ch.hold !== undefined && !(ch.hold > 0 && ch.hold <= HOLD_MAX)) problems.push(`chapter ${ch.id}: hold is ${ch.hold}s; it is a silence of more than 0 and at most ${HOLD_MAX} seconds after the chapter's last word (leave it out for none)`);
    if (ci === 0 && ch.beats.some((b) => b.role !== "hook")) problems.push(`chapter ${ch.id} is the opening: its beats must have role "hook"`);
    if (ci === s.chapters.length - 1 && !ch.beats.some((b) => b.role === "cta")) problems.push(`chapter ${ch.id} is the ending: it needs a beat with role "cta"`);
    for (const b of ch.beats) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.id)) problems.push(`beat id "${b.id}" must be kebab-case ASCII`);
      if (ids.has(b.id)) problems.push(`beat id ${b.id} is used twice`);
      ids.add(b.id);
      const spoken = spokenText(b, pron);
      // Check "unreadable-word" (ADR 0037): a name or a term the voice cannot read as Vietnamese is given its reading.
      const foreign = unreadableWords(b, pron);
      if (foreign.length) problems.push(`beat ${b.id}: a Vietnamese voice cannot read ${foreign.map((w) => `"${w}"`).join(", ")} as written; add how each is said, in Vietnamese syllables, to pronunciations [check unreadable-word]`);
      if (countWords(spoken) > 32) problems.push(`beat ${b.id} is ${countWords(spoken)} words: split it (one breath, at most ~30)`);
      if (/\d/.test(spoken)) problems.push(`beat ${b.id}: the voice cannot read digits reliably; keep "${b.text.match(/\S*\d\S*/)?.[0] ?? "the number"}" in text and spell it out in say`);
      problems.push(...checkCaptionSplit(b));
      problems.push(...checkBrandNames(`beat ${b.id}`, b.text));
      for (const h of b.highlights) if (!hasCue([b.text], h)) problems.push(`beat ${b.id}: highlight "${h}" is not a phrase of its text`);
      for (const cid of b.claimIds) {
        if (!r) continue;
        const c = claims.get(cid);
        if (!c) problems.push(`beat ${b.id} cites unknown claim ${cid}`);
        else if (c.confidence === "low") problems.push(`beat ${b.id} relies on low-confidence claim ${cid}: "${c.text}"`);
        else if (verdict.get(cid)?.verdict === "unsupported") problems.push(`beat ${b.id} relies on claim ${cid}, which the editor found its source does not support: ${verdict.get(cid).note}`);
        else if (c.sourceIds.length === 0) problems.push(`beat ${b.id} relies on unsourced claim ${cid}`);
      }
      // Check "certainty-from-verdict" (law L-002): a claim the editor confirmed only in part is said as uncertain.
      const weak = b.claimIds.filter((cid) => claims.has(cid) && isWeak(verdict.get(cid)?.verdict));
      const tag = "[law L-002] [check certainty-from-verdict]";
      for (const cid of weak) {
        const why = `claim ${cid} is "${verdict.get(cid).verdict}" (${verdict.get(cid).note})`;
        if (ci === 0) problems.push(`beat ${b.id} is in the hook, which states the video's tension firmly, but ${why} ${tag}; open on a confirmed claim`);
        else if (!isHedged(b.text)) problems.push(`beat ${b.id} states "${b.text}" firmly, but ${why} ${tag}; say only what the editor confirms, with a hedge (${HEDGES.slice(0, 6).join(", ")}, …)`);
      }
    }
  });
  problems.push(...checkHook(s));
  problems.push(...checkRepeatedLine(s));
  const [min, max] = channel.format.durationSec;
  const est = estimateSeconds(s, channel);
  if (est.seconds < min || est.seconds > max) problems.push(`script would run about ${est.seconds.toFixed(0)}s (${est.words} words); channel allows ${min}–${max}s`);
  return problems;
}

/**
 * The script at the video gate (ADR 0019, law L-002): the video gate no longer has a script gate before it, so the owner's last
 * look is also the last look at the words. It refuses a script that still breaks a script check, and a script that cites
 * a claim the editor never checked (no verdict) or found unsupported. Empty when the script stands on checked claims.
 */
export function scriptGateProblems(dir, channel) {
  if (!hasArtifact(dir, "script")) return [];
  const s = read(artifactPath(dir, "script"));
  const r = hasArtifact(dir, "research") ? read(artifactPath(dir, "research")) : null;
  const v = readVerification(dir);
  const problems = [...(r ? checkResearch(r) : []), ...checkScript(s, r, channel, v)];
  if (r) {
    const verdict = new Map((v?.claims ?? []).map((c) => [c.id, c]));
    const cited = [...new Set(s.chapters.flatMap((ch) => ch.beats.flatMap((b) => b.claimIds)))];
    const unchecked = cited.filter((id) => !verdict.has(id));
    if (unchecked.length) problems.push(`kịch bản dựa vào ${unchecked.length} khẳng định biên tập chưa kiểm chứng (${unchecked.join(", ")})`);
  }
  return problems.map((p) => `kịch bản: ${p}`);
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

Claims you may use. Low-confidence claims and claims the editor found unsupported have been removed. Mind each "note" and each "editor" verdict: "partly" means say only the part the editor confirms; "unverified" means the editor could not open the source, so say it cautiously or leave it out. A beat that cites a "partly" or "unverified" claim must carry a hedge (${HEDGES.join(", ")}), and the hook never cites one (law L-002):\n${JSON.stringify(usableClaims, null, 2)}

Insights:\n${JSON.stringify(r.insights, null, 2)}\n\nKnown gaps (do not paper over these):\n${JSON.stringify(r.gaps, null, 2)}
${lawsFor(workspace, channel, "script")}

How the script is used: a text-to-speech voice reads each chapter straight through as one take, and an illustrator
cuts the pictures to the voice. So write narration first, a storyboard second:
- It is one story told by one person in one breath of thought, not a list of facts. Read aloud from the first
  word to the last, each sentence should lean on the one before it and set up the one after: use the connectives
  a storyteller uses (rồi, nhưng, thế là, cũng từ đó, đến khi…), carry a thread or an image through the whole
  piece, and let a chapter open by picking up where the previous one stopped. If the sentences could be shuffled
  without anyone noticing, it is not a story yet.
- Recipe "${recipeId(chosen)}" (${recipeOf(chosen).name}): ${recipeOf(chosen).script} ${recipeOf(chosen).hook} Use ${recipeOf(chosen).chapters[0]} to ${recipeOf(chosen).chapters[1]} chapters. Where the channel format above describes a different chapter structure, this recipe wins; the length and the vertical frame still hold.
- The first chapter (id "hook", empty label) is the hook: it states the tension and asks the core question.
  Its first sentence is at most ${HOOK_WORDS} words: one idea, said at once (check "hook-short").
  The last chapter (id "outro") lands the story and asks the viewer a question to answer in the comments.
- In between, one chapter per step of the story. label is a short numbered tag such as "01 · HÀ NỘI XƯA";
  question is a small on-screen caption for that step. Both are
  optional: when the video tells a story and should carry no chapter furniture, leave label and question empty in
  every chapter. The narration does not have to answer it like a quiz, and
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
  Write numbers, years and foreign words the natural written way in text ("năm 1913", "pot-au-feu"), and spell out
  how numbers and years are spoken in say ("năm một chín một ba"); the whole sentence goes in say, with no digits.
  Leave say empty when the sentence is read exactly as written. A foreign word, a place name or a term that is not
  read as Vietnamese spells it goes in pronunciations instead, once, as Vietnamese syllables joined by hyphens
  ("Oxford" → "Óc-phợt"); it is applied to every beat, say included (check "unreadable-word").${channel.pronunciations?.length ? `
  The channel's dictionary already covers these; do not respell them: ${channel.pronunciations.map((p) => p.write).join(", ")}.` : ""}
- role: "hook" for the opening chapter's beats, "cta" for the beat that asks viewers to comment, "body" otherwise.
- breath: the pause after the beat. "none" when the next sentence follows straight on, "short" for a normal
  sentence break, "long" only before a turn in the story.
- hold: leave it out. Only when something other than the voice must be heard or watched after a chapter's last word (a call
  sung in full, a machine starting, a silence the story needs) give that chapter hold, in seconds (at most ${HOLD_MAX}). It
  counts in the length, so it takes words away: the picture must have something to do for all of it.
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
