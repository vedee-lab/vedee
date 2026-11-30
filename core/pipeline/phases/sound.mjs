// The composer and sound designer: music and effects. (split from phases.mjs; behaviour unchanged.)
import path from "node:path";
import { corePath } from "../paths.mjs";
import { ROLES, callOf, read, readDirection, schemaOf, write } from "./shared.mjs";
import { askOrder, makeChecked, system, workOrder } from "./work.mjs";
import { lawsFor } from "./laws.mjs";

// ------------------------------------------------------------------ composer + sound designer (sound)

/** The fewest sounding notes a melody has to be a tune (check in checkMusic). */
export const MELODY_NOTES = 14;
/** What the music synthesiser can play (core/schemas/sound.schema.json), in words for the director's brief. */
export const MUSIC_KIT = (() => {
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
