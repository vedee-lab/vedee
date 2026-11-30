// Check "tableau": what a tableau scene (core/renderer/scenes/tableau.tsx) is told must be something the renderer can
// draw whole, on its words, without breaking the layout. Only scenes of type "tableau" are looked at, so videos made
// without one are untouched. The plan (core/renderer/actors/plan.mjs) is what the renderer draws from, so the check
// asks the plan: a layout that holds too many things, a name that is not in the cast, or a thing outside the safe area
// is whatever the plan finds. Messages name the scene, the step and what to change.
import { areaOf, boxesAt, DEFAULT_ANCHOR, edges, INNER_AREA_SHARE, LAYOUT_MAX, MAX_ON_SCREEN, planTableau, SAFE, settledFrames } from "../../renderer/actors/plan.mjs";
import { cueIndex, hasCue } from "./cues.mjs";
import { figuresIn } from "./figures.mjs";

const TAG = "[check tableau]";
/** Words between two steps that start on different phrases: closer than this and the second is said before the first has settled. */
export const STEP_WORDS_APART = 3;

const countOf = (c) => Math.max(1, c.tally ?? c.count ?? 1);

/**
 * @param {object} sc  a scene of type "tableau"
 * @param {string[]} texts  the text of the scene's beats (what is narrated)
 * @param {object} o
 * @param {Set<string>|null} o.rasterNames  the names of this video's raster pictures; a tableau's things are vector or code-drawn
 * @returns {string[]} the problems
 */
export const checkTableau = (sc, texts, { rasterNames = null } = {}) => {
  if (sc.type !== "tableau") return [];
  const problems = [];
  const say = (m) => problems.push(`scene ${sc.id}: ${m} ${TAG}`);
  const props = sc.props ?? {};
  const cast = Array.isArray(props.cast) ? props.cast : [];
  const steps = Array.isArray(props.steps) ? props.steps : [];
  const names = new Set();
  const said = texts.join(" ");

  // The camera stays still: the things move, not the scene.
  if (sc.focus) say("a tableau has no focus move; the things move, not the camera");
  if (sc.motion !== "none") say(`a tableau sets motion "none" (it has "${sc.motion ?? "no motion"}"); the things move, not the camera`);

  for (const [i, c] of cast.entries()) {
    if (names.has(c.name)) say(`cast "${c.name}" is listed twice; each thing has its own name`);
    names.add(c.name);
    if (c.count !== undefined && c.tally !== undefined) say(`cast "${c.name}" has both count and tally; count is decoration, tally is a number the narration counts, with its claim`);
    if (c.tally !== undefined && !c.claim) say(`cast "${c.name}" has a tally of ${c.tally} but no claim; a counted number comes from a confirmed claim [law L-002]`);
    if (c.count !== undefined && c.count > 1 && figuresIn(said).some((f) => f.value === c.count && !f.percent)) say(`cast "${c.name}" has a count of ${c.count}, a number the narration says; a number that means something is a tally with its claim, not decoration`);
    if (!c.art && !c.token) say(`cast ${i} ("${c.name}") has neither art nor token`);
    if (c.art && c.token) say(`cast "${c.name}" has both art and token; it is drawn as one or the other`);
    // Vector only: a raster picture is drawn as a card with a border, which is not a thing standing in a tableau.
    if (c.art && rasterNames?.has(c.art)) say(`cast "${c.name}": art "${c.art}" is a raster picture; a tableau needs a vector illustration (SVG) or a token`);
    if (c.container && !c.art) say(`cast "${c.name}" is a container and needs art (its "-back" and "-front" halves are the art's name plus those suffixes)`);
  }

  for (const [i, st] of steps.entries()) {
    const where = `step ${i} (${st.at ?? "no cue"})`;
    for (const n of [...(st.who ?? []), ...(st.out ?? [])]) if (!names.has(n)) say(`${where} names "${n}", which is not in the cast`);
    if (st.in !== undefined && !cast.some((c) => c.name === st.in && c.container)) say(`${where}: "in" is "${st.in}", which is not a container in the cast`);
    const group = cast.filter((c) => st.who?.includes(c.name));
    const n = group.reduce((t, c) => t + countOf(c), 0);
    if (st.accent?.count > n) say(`${where}: accent.count ${st.accent.count} is more than the ${n} things the step shows`);
    if (st.accent?.count > 1 && !st.accent.claim && figuresIn(said).some((f) => f.value === st.accent.count && !f.percent)) say(`${where}: accent.count ${st.accent.count} is a number the narration says; give the accent its claim`);
    for (const l of st.labels ?? []) if (/\d/.test(l)) say(`${where}: label "${l}" has a digit; a number goes in a tally (with its claim) or in a tag, not in a label`);
    if (st.layout && LAYOUT_MAX[st.layout] === undefined) say(`${where}: unknown layout "${st.layout}" (${Object.keys(LAYOUT_MAX).join(", ")})`);
  }

  // Steps follow the narration, and a step is not cued before the one before it has had time to settle.
  const at = steps.map((s) => (s.at && hasCue(texts, s.at) ? cueIndex(texts, s.at) : null));
  for (let i = 1; i < steps.length; i++) {
    if (at[i] === null || at[i - 1] === null) continue; // a cue that is not in the text is reported by the cue check
    if (at[i] < at[i - 1]) say(`step ${i} ("${steps[i].at}") comes before step ${i - 1} ("${steps[i - 1].at}") in the narration; steps follow the order of the words`);
    else if (at[i] !== at[i - 1] && at[i] - at[i - 1] < STEP_WORDS_APART) say(`steps ${i - 1} and ${i} start only ${at[i] - at[i - 1]} word(s) apart ("${steps[i - 1].at}", "${steps[i].at}"); leave at least ${STEP_WORDS_APART} words, so the first step has settled`);
  }

  // Things stand in an inner area of the frame, never most of it (the plan's area; its limit is INNER_AREA_SHARE).
  const area = areaOf(props);
  if (((area.right - area.left) * (area.bottom - area.top)) / (1080 * 1920) > INNER_AREA_SHARE) say(`the area the things stand in covers more than ${INNER_AREA_SHARE * 100}% of the frame`);

  // The rest is what the plan finds: a layout that holds too few places, too many things at once, a thing off the safe area.
  if (problems.length === 0 || problems.every((p) => !/not in the cast|is not a container|unknown layout/.test(p))) {
    try {
      const plan = planTableau(props, steps.map((_, i) => 60 + i * 120), { area: areaOf(props), anchor: { ...DEFAULT_ANCHOR, ...props.anchor } });
      for (const f of settledFrames(plan)) {
        const boxes = boxesAt(plan, f);
        if (boxes.length > MAX_ON_SCREEN) say(`${boxes.length} things on screen at once; at most ${MAX_ON_SCREEN}`);
        for (const b of boxes) {
          const e = edges(b);
          const inner = plan.actors.some((a) => a.key === b.key && a.tracks.some((t) => t.in));
          if (!inner && (e.left < SAFE.left - 0.5 || e.right > SAFE.right + 0.5 || e.top < SAFE.top - 0.5 || e.bottom > SAFE.bottom + 0.5)) {
            say(`"${b.name}" stands outside the safe area at the end of step ${plan.steps.findIndex((s) => s.end === f)} (${Math.round(e.left)},${Math.round(e.top)} to ${Math.round(e.right)},${Math.round(e.bottom)}); lay it out in a layout, or move its pose inside ${SAFE.left},${SAFE.top} to ${SAFE.right},${SAFE.bottom}`);
          }
        }
      }
    } catch (e) {
      if (e instanceof RangeError) say(e.message);
      else throw e;
    }
  }
  return [...new Set(problems)];
};
