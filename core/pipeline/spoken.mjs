// What the voice says: the pronunciation dictionary, words a Vietnamese voice cannot read as they are written, and
// the places of a recording worth hearing twice. voice.py applies the same dictionary (spoken_text); the test in
// core/tests/spoken.test.mjs holds the two to the same result.

const nfc = (s) => s.normalize("NFC");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
/** A word without the punctuation around it. */
const bare = (w) => nfc(w).replace(EDGE, "");

/** The dictionary of a video: the channel's entries first (the owner's corrections), then the script's own. */
export const dictionaryOf = (script, channel) => [...(channel?.pronunciations ?? []), ...(script?.pronunciations ?? [])];

const matcher = (pron) => {
  // Whole words only ("Pho" never changes "Phong"), the longest entry first ("Cà Mau" before "Mau").
  const writes = [...new Set(pron.map((p) => nfc(p.write).toLowerCase()))].filter((w) => w.trim()).sort((a, b) => b.length - a.length);
  return writes.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${writes.map(escapeRe).join("|")})(?![\\p{L}\\p{N}_])`, "giu") : null;
};

/** `text` with every dictionary entry replaced by `to(entry)`, in one pass: a respelling is never respelled again. */
const respell = (text, pron, to = (p) => p.say) => {
  const re = matcher(pron);
  if (!re) return nfc(text);
  return nfc(text).replace(re, (m) => to(pron.find((p) => nfc(p.write).toLowerCase() === m.toLowerCase())));
};

const baseOf = (beat) => (beat.say?.trim() ? beat.say.trim() : beat.text);
/** What the voice reads for a beat: its `say`, else its text, with the dictionary applied to either. */
export const spokenText = (beat, pron) => respell(baseOf(beat), pron);

/** The entries of `pron` that change how this script is read. */
export const usedEntries = (script, pron) => {
  const beats = (script?.chapters ?? []).flatMap((c) => c.beats);
  return pron.filter((p) => {
    const re = matcher([p]);
    return Boolean(re) && beats.some((b) => nfc(baseOf(b)).search(re) >= 0);
  });
};

// ---- Vietnamese syllables: an initial and a rhyme from closed lists, one tone; a syllable that ends in a stop takes
// only sắc or nặng ("hót", never "hot").
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
const INITIAL = /^(?:ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdđghklmnprstvx])?/;
const RHYMES = new Set(
  `a ac ach ai am an ang anh ao ap at au ay ăc ăm ăn ăng ăp ăt âc âm ân âng âp ât âu ây
  e ec em en eng eo ep et ê êch êm ên ênh êp êt êu i ich im in inh ip it iu ia iêc iêm iên iêng iêp iêt iêu
  y ych ynh yt yn yu yêm yên yêng yêt yêu o oc oi om on ong op ot ooc oong oa oac oach oai oam oan oang oanh oao oap oat oay
  oăc oăm oăn oăng oăt oe oen oeo oet ô ôc ôi ôm ôn ông ôp ôt ơ ơi ơm ơn ơp ơt u uc ui um un ung up ut ua uôc uôi uôm uôn uông uôt
  uân uâng uât uây uê uêch uên uênh uêu uơ uy uya uych uyn uynh uyt uyu uyên uyêt uyp ư ưc ưi ưm ưn ưng ưt ưu ưa ươc ươi ươm ươn ương ươp ươt ươu`.split(/\s+/),
);
/** Whether a Vietnamese voice can read `w` as it is written. */
export const isVietnameseSyllable = (w) => {
  const d = w.normalize("NFD").toLowerCase();
  const tones = d.match(TONES) ?? [];
  if (tones.length > 1) return false;
  const s = d.replace(TONES, "").normalize("NFC");
  if (/(?:[ptc]|ch)$/.test(s) && !["\u0301", "\u0323"].includes(tones[0])) return false;
  const initial = s.match(INITIAL)[0];
  // "gì", "giếng": the i belongs to the rhyme. "quy": the u is the initial's.
  return [initial, initial === "gi" ? "g" : initial].some((i) => RHYMES.has(s.slice(i.length)));
};

/**
 * The words of a beat the voice would have to guess: not a Vietnamese syllable, in no dictionary entry, and not
 * respelled by hand in `say` (a word of `say` that the text does not have was put there on purpose).
 */
export const unreadableWords = (beat, pron) => {
  const shown = new Set(beat.text.split(/\s+/).map((w) => bare(w).toLowerCase()));
  const out = [];
  for (const raw of respell(baseOf(beat), pron, () => " ").split(/\s+/)) {
    const w = bare(raw);
    if (!w || /\d/.test(w) || !shown.has(w.toLowerCase())) continue; // digits have a check of their own
    if (w.split(/[^\p{L}]+/u).filter(Boolean).some((part) => !isVietnameseSyllable(part)) && !out.includes(w)) out.push(w);
  }
  return out;
};

// Capitalised only because they open a sentence: "Ở Cà Mau" is listed as "Cà Mau".
const OPENERS = new Set("ở từ vào và ra về đến tới tại theo với xuống lên sang qua người ông bà cụ anh chị nhưng rồi còn".split(" "));
const isCapital = (w) => /^\p{Lu}/u.test(w);

/**
 * The places of a recording to hear twice, in the order they are said: proper names, foreign words, dictionary
 * entries, words read otherwise than written, the beat's highlights, and words the recogniser did not hear back.
 * Each has the caption words, how they were given to the voice, and its time within the chapter's take.
 */
export const listeningPoints = (script, timeline, pron) => {
  const points = [];
  for (const ch of script.chapters) {
    const clip = timeline.clips?.[ch.id];
    const doubts = (clip?.doubt ?? []).map((i) => clip.spoken[i]).filter(Boolean);
    for (const b of ch.beats) {
      const words = timeline.beats?.[b.id]?.words ?? [];
      const why = words.map(() => "");
      const mark = (i, reason) => (why[i] ||= reason);
      const runs = (phrase) => {
        const p = phrase.split(/\s+/).map((w) => bare(w).toLowerCase()).filter(Boolean);
        return !p.length ? [] : words.flatMap((_, i) => (p.every((w, k) => bare(words[i + k]?.w ?? "").toLowerCase() === w) ? [p.map((__, k) => i + k)] : []));
      };
      words.forEach((w, i) => {
        if (doubts.some((d) => d.start < w.end && d.end > w.start)) mark(i, "máy nghe chưa rõ");
      });
      for (const p of pron) for (const run of runs(p.write)) run.forEach((i) => mark(i, "từ điển cách đọc"));
      const said = new Set(spokenText(b, pron).split(/\s+/).map((w) => bare(w).toLowerCase()));
      words.forEach((w, i) => {
        const t = bare(w.w);
        if (!t) return;
        const opens = i === 0 || /[.?!…:]["”’»)]*$/u.test(words[i - 1].w);
        if (!said.has(t.toLowerCase())) mark(i, "đọc khác chữ viết");
        else if (!isVietnameseSyllable(t)) mark(i, "không phải âm tiết Việt");
        else if (isCapital(t) && (!opens || (isCapital(bare(words[i + 1]?.w ?? "")) && !OPENERS.has(t.toLowerCase())))) mark(i, "tên riêng, địa danh");
      });
      for (const h of b.highlights ?? []) for (const run of runs(h)) if (run.every((i) => !why[i])) run.forEach((i) => mark(i, "từ khoá của câu"));
      for (let i = 0; i < words.length; i++) {
        if (!why[i]) continue;
        let j = i;
        while (j + 1 < words.length && why[j + 1] === why[i] && !/[,;:.?!…]$/u.test(words[j].w)) j++;
        points.push({ chapter: ch.id, beat: b.id, words: words.slice(i, j + 1).map((w) => w.w).join(" ").replace(EDGE, ""), why: why[i], start: words[i].start, end: words[j].end });
        i = j;
      }
    }
  }
  return points;
};
