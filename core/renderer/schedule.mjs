// The frame schedule: script + storyboard + voice timeline -> absolute frames, and where a spoken phrase falls in a
// scene. Plain JavaScript with no React or Remotion so that Node (the CLI, tests) and the Remotion bundle (timing.ts
// re-exports it) run the same code; types are in schedule.d.mts.

export const norm = (w) =>
  w
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

// A scene changes this many frames before its first word, so the picture leads the voice slightly.
const CUT_AHEAD = 6;

/** Which word positions of a beat's text fall inside one of its highlight phrases. */
const highlightMask = (words, phrases) => {
  const mask = words.map(() => false);
  const norms = words.map(norm);
  for (const phrase of phrases) {
    const tokens = phrase.split(/\s+/).map(norm).filter(Boolean);
    for (let i = 0; tokens.length && i + tokens.length <= norms.length; i++) {
      if (tokens.every((tok, k) => norms[i + k] === tok)) tokens.forEach((_, k) => (mask[i + k] = true));
    }
  }
  return mask;
};

/** A chapter's first picture is on its way by this frame, whatever word it was cued on. */
export const OPEN_BY = 8;

/**
 * The cues of what a scene draws first, for the scenes that draw nothing (or only a title) until a cue; the others have
 * their picture up from the first frame.
 */
const FIRST_CUES = {
  stamp: (p) => [p.at, ...(p.chips ?? []).map((c) => c.at)],
  lineup: (p) => (p.items ?? []).slice(0, 4).map((it) => it.at),
  tableau: (p) => (p.steps ?? []).slice(0, 1).map((st) => st.at),
};

/**
 * The cue a chapter's first scene draws its first picture on, when that comes later than OPEN_BY: `findCue` moves it to
 * OPEN_BY, so a chapter never opens on an empty middle (28/12/2026: two seconds of it) and its sound, effects and marks
 * on the same cue move with it. Undefined when something is drawn in time, or when a cue is not in the captions (the
 * scene itself reports that).
 */
const lateOpener = (slot) => {
  const cues = FIRST_CUES[slot.spec.type]?.(slot.spec.props ?? {}) ?? [];
  if (!cues.length || cues.some((c) => !c)) return undefined;
  const at = cues.map((c) => cueFrame(slot, c));
  const first = Math.min(...at.map((f) => f ?? -1));
  return first > OPEN_BY ? cues[at.indexOf(first)] : undefined;
};

/**
 * Join the four layers into an absolute frame schedule.
 * Chapters and their order come from the script; a chapter's narration is one continuous take;
 * the storyboard's scenes are cut to its words and add no silence. Silence is the script's: a chapter's `hold` keeps its
 * last scene on screen for that many seconds after the voice has stopped (ADR 0031).
 */
export const buildSchedule = (script, sb, tl, fps, pacing) => {
  const beatInfo = new Map();
  for (const ch of script.chapters) for (const b of ch.beats) beatInfo.set(b.id, { chapter: ch.id, highlights: b.highlights });
  const timed = (beatId) => {
    const beat = tl.beats?.[beatId];
    if (!beat) throw new Error(`No voice for beat ${beatId}. Run: vedee voice <project>`);
    return beat;
  };

  let t = 0;
  const chapters = script.chapters.map((ch, ci) => {
    const clip = tl.clips?.[ch.id];
    if (!clip) throw new Error(`No voice for chapter ${ch.id}. Run: vedee voice <project>`);
    const specs = sb.scenes.filter((sc) => beatInfo.get(sc.beats[0])?.chapter === ch.id);
    if (specs.length === 0) throw new Error(`Chapter ${ch.id} has no scene in the storyboard`);
    // Frame, relative to the chapter, of a time in the take.
    const f = (sec) => pacing.lead + Math.round(sec * fps);
    const hold = Math.round((ch.hold ?? 0) * fps);
    const duration = pacing.lead + Math.ceil(clip.duration * fps) + hold + (ci === script.chapters.length - 1 ? pacing.tail : pacing.gap);
    // Where each scene starts: just before its first word, but never before the previous scene's last word ends.
    const cuts = specs.map((sc, i) => {
      if (i === 0) return 0;
      const prev = specs[i - 1];
      const prevEnd = f(timed(prev.beats[prev.beats.length - 1]).end);
      return Math.max(prevEnd, f(timed(sc.beats[0]).start) - CUT_AHEAD);
    });
    const scenes = specs.map((spec, i) => {
      const words = spec.beats.flatMap((id) => {
        const ws = timed(id).words;
        const mask = highlightMask(ws.map((w) => w.w), beatInfo.get(id)?.highlights ?? []);
        return ws.map((w, k) => ({
          w: w.w,
          norm: norm(w.w),
          start: f(w.start) - cuts[i],
          end: f(w.end) - cuts[i],
          highlight: mask[k],
        }));
      });
      const slot = { spec, from: t + cuts[i], duration: (cuts[i + 1] ?? duration) - cuts[i], words, ...(hold && i === specs.length - 1 ? { hold } : {}) };
      const opener = i === 0 ? lateOpener(slot) : undefined;
      return opener ? { ...slot, opener } : slot;
    });
    const slot = { spec: ch, from: t, duration, scenes, audio: { file: clip.file, from: pacing.lead, duration: Math.ceil(clip.duration * fps) } };
    t += duration;
    return slot;
  });
  return { chapters, durationInFrames: t };
};

/** Frame (relative to the scene) at which a phrase starts being spoken, or null when it is not in the captions. */
const cueFrame = (slot, at) => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(norm).filter(Boolean);
  let seen = 0;
  for (let i = 0; i + tokens.length <= slot.words.length; i++) {
    if (tokens.every((tok, k) => slot.words[i + k].norm === tok)) {
      seen++;
      if (seen === Number(nth ?? 1)) return slot.words[i].start;
    }
  }
  return null;
};

/**
 * Frame (relative to the scene) of a cue: where its phrase starts being spoken ("tô#2" = 2nd match), or OPEN_BY for
 * the cue that opens a chapter late (lateOpener).
 */
export const findCue = (slot, at) => {
  const frame = cueFrame(slot, at);
  if (frame !== null) return at === slot.opener ? Math.min(frame, OPEN_BY) : frame;
  throw new Error(
    `Scene "${slot.spec.id}": cue "${at}" is not in its captions: ${slot.words.map((w) => w.w).join(" ")}`,
  );
};

// A cue this close to the end of its scene is drawn earlier (timing.ts `useScene`); the longest any feel needs.
const LATE_CUE = 40;

/**
 * How many frames a scene waits before it arrives, while the scene before it stays on screen: a scene that draws
 * nothing until a cue would otherwise leave the middle of the frame empty (bún bò Huế, 26/12/2026). `opens` are the
 * cues of what it draws first (a scene component's `opens`; null when it draws something from its first frame),
 * `effects` the frames its effects start at. The arrival is halfway as the first of them starts to appear, so the
 * scene before is still there to cross over to it.
 */
export const waitFrames = (slot, opens, effects, arrival) => {
  if (!opens?.length) return 0;
  const frames = opens.map(({ at, fallback }) => Math.min(at ? findCue(slot, at) : fallback, Math.max(0, slot.duration - LATE_CUE)));
  return Math.max(0, Math.min(...frames, ...effects) - Math.floor(arrival / 2));
};
