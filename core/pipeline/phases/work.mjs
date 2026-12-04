// The director's work orders and the loop that makes, checks and redoes one piece of work. (split from phases.mjs; behaviour unchanged.)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ask } from "../llm.mjs";
import { buildOrder, renderOrder } from "../orders.mjs";
import { ROLES, addUsage, read, readDirection, write } from "./shared.mjs";
import { checkText, loadLaws } from "./laws.mjs";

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
export const workOrder = (dir, role, { deliverable, purpose }) =>
  `WORK ORDER from the ${LEAD[role] ?? "director"} of this video
Role: ${role}
Deliverable: ${deliverable}
Why it is needed: ${purpose}
You will be judged on:
${criteriaFor(dir, role).map((c) => `- ${c}`).join("\n")}
`;

/** The project files an order rests on, in the order the phases make them. */
export const ORDER_INPUTS = ["1-brief.json", "2-angles.json", "3-research.json", "3-verification.json", "4-script.json", "5-direction.json", "6-art-brief.json", "6-storyboard.json"];
const WHAT_IS_MADE = { brief: "the brief", angle: "the angles", research: "the research", verify: "the check of each claim against its source", script: "the narration script", direction: "the creative direction", storyboard: "the storyboard and the list of illustrations", art: "the illustrations", sound: "the music and the sound settings", review: "the review of the video" };

/**
 * Asks as a work order (docs/archive/contracts-plan.md 3.2, brief P6): builds the order of the call from `request` and what the
 * project holds, asks with the prompt the order renders (byte for byte `request`'s own), and sends the order along
 * with the ask, where a host finds it on its ticket. The order is data beside the prompt: it is not part of the ask's
 * fingerprint, and a provider that does not read it answers exactly as before.
 */
export const askOrder = ({ workspace, dir, channel }, request) => {
  const def = ROLES.calls[request.call];
  const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex");
  const order = buildOrder({
    project: path.basename(dir),
    call: request.call,
    roles: ROLES,
    request,
    deliverable: WHAT_IS_MADE[def.phase],
    criteria: def.criteria ? criteriaFor(dir, def.criteria) : [],
    laws: workspace ? loadLaws(workspace, channel.id).filter((l) => l.applies.includes(def.phase)).map((l) => ({ id: l.id, rule: l.rule, why: l.why, check: checkText(l) })) : [],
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

export const system = (channel) => `You work on Vedee, a pipeline that turns a keyword into a short narrated explainer video.
You are writing for this channel:
- Name: ${channel.name}
- Language of everything the audience reads or hears: ${channel.editorial.language}
- Audience: ${channel.editorial.audience}
- Tone: ${channel.editorial.tone}
- Format: ${channel.editorial.format}

Your output is read by the next step of the pipeline and by the channel owner who approves it, so be concrete and
plain. Write field values in the channel's language. Never present something as fact unless you can say where it
comes from; when you are unsure, say so in the field meant for doubts instead of smoothing it over.`;
