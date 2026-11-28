// How the narration is cut into on-screen caption phrases. One rule for the video (Caption in chrome.tsx) and for
// the .srt beside it (core/pipeline/captions.mjs), so both show the same phrases. Plain JavaScript so that Node
// (the pipeline) and the Remotion bundle (the renderer) load the same file; types are in phrases.d.mts.

/** Most words a caption phrase holds. */
export const PHRASE_WORDS = 6;

// Words that lean on the word after them: a phrase cut right after one reads as broken, or says the opposite
// ("…chưa" | "được xác minh."). Negations, auxiliaries, prepositions, conjunctions, classifiers, quantifiers;
// words that also end a phrase naturally ("ra", "trước", "người") are left out.
const LEANING = new Set(
  [
    // negation
    "không", "chẳng", "chả", "chưa", "đừng", "chớ",
    // tense and aspect, passive
    "đã", "đang", "sẽ", "vẫn", "cũng", "vừa", "sắp", "hãy", "được", "bị",
    // degree
    "rất", "hơi", "khá", "càng",
    // prepositions
    "của", "cho", "với", "về", "từ", "đến", "tới", "ở", "tại", "trong", "giữa", "theo", "bằng", "như",
    // conjunctions
    "và", "hay", "hoặc", "mà", "thì", "là", "nhưng", "rằng", "để", "nếu", "vì", "do", "bởi", "nên", "khi", "lúc",
    // classifiers, quantifiers, determiners
    "các", "những", "mọi", "mỗi", "từng", "một", "vài", "mấy", "cái", "chiếc", "sự", "việc", "cuộc",
  ].map((w) => w.normalize("NFC")),
);

// Words whose syllables are written apart but are one word (mostly borrowed): never cut a phrase between them,
// never wrap a caption line between them (cà phê trứng outro-s2: "phô" | "mai" on two lines). Each pair is two
// consecutive syllables; "sô cô la" is "sô cô" and "cô la".
const BOUND = new Set(
  [
    "phô mai", "cà phê", "ca cao", "sô cô", "cô la", "bít tết", "xúc xích", "sa lát", "ni lông", "ô tô", "cà ri", "pi za", "xì dầu", "cà rem", "sữa chua", "bột mì", "nước ngoài", "trong nước", "ngoài nước", "ẩm thực", "gọi là",
  ].map((w) => w.normalize("NFC")),
);

/** Whether two consecutive words are the syllables of one word and so stay on one line and in one phrase. */
export const bound = (a, b) => b !== undefined && BOUND.has(`${bare(a)} ${bare(b)}`);

// Words that lean on the word before them (particles, intensifiers): a phrase that starts with one reads as cut off
// from what it modifies ("…đẹp" | "lắm rồi", "…xong" | "nhé"). A cut before one
// costs more than an extra phrase, like a cut after a leaning word.
const TRAILING = new Set(["nữa", "thôi", "lắm", "quá", "luôn", "nhé", "nhỉ", "ạ", "xong", "đấy"].map((w) => w.normalize("NFC")));

// A word that ends a clause or a sentence, a closing quote or bracket after the mark aside ("rõ.”").
const CLAUSE_END = /[,.?!:;…]["'”’»)\]]*$/u;
const SENTENCE_END = /[.?!…]["'”’»)\]]*$/u;

const bare = (w) => w.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Whether a phrase may end on this word without reading as cut off. */
export const canEndPhrase = (w) => CLAUSE_END.test(w) || !LEANING.has(bare(w));

/**
 * Cut one clause (words between two punctuation marks) into phrases of at most PHRASE_WORDS words: as few as
 * possible, of even length, never ending on a leaning word when another cut exists. A cut after a leaning word (300)
 * costs more than an extra phrase (20), a one-word phrase (30) and any unevenness, so "…chưa | được xác minh."
 * becomes "… | chưa được xác minh." instead.
 */
const cutClause = (c) => {
  const n = c.length;
  if (n <= PHRASE_WORDS) return [c];
  const fewest = Math.ceil(n / PHRASE_WORDS);
  const cost = (from, to, parts) => {
    const len = to - from;
    const lean = (to < n && (!canEndPhrase(c[to - 1].w) || bound(c[to - 1].w, c[to].w)) ? 300 : 0) + (from > 0 && TRAILING.has(bare(c[from].w)) ? 300 : 0);
    return lean + (len === 1 ? 30 : 0) + (len - n / parts) ** 2;
  };
  let best = null;
  for (const parts of [fewest, fewest + 1]) {
    // best[k][i]: least cost of cutting c[0..i) into k phrases, and where the last one starts.
    const table = Array.from({ length: parts + 1 }, () => new Array(n + 1).fill(null));
    table[0][0] = { cost: 0, from: -1 };
    for (let k = 1; k <= parts; k++)
      for (let i = 1; i <= n; i++)
        for (let j = Math.max(0, i - PHRASE_WORDS); j < i; j++) {
          const prev = table[k - 1][j];
          if (!prev) continue;
          const total = prev.cost + cost(j, i, parts);
          if (!table[k][i] || total < table[k][i].cost) table[k][i] = { cost: total, from: j };
        }
    const end = table[parts][n];
    if (!end) continue;
    const total = end.cost + (parts - fewest) * 20;
    if (!best || total < best.total) best = { total, table, parts };
  }
  const out = [];
  for (let k = best.parts, i = n; k > 0; k--) {
    const from = best.table[k][i].from;
    out.unshift(c.slice(from, i));
    i = from;
  }
  return out;
};

/**
 * Group a take's words ({ w } each, w as spoken with its punctuation) into on-screen phrases: break at punctuation,
 * merge very short clauses into a neighbour unless a sentence ended, cut long clauses with cutClause.
 */
export const captionPhrases = (words) => {
  const clauses = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    if (CLAUSE_END.test(w.w)) {
      clauses.push(cur);
      cur = [];
    }
  }
  if (cur.length) clauses.push(cur);
  // Merge very short clauses ("mẻ,") into a neighbour, unless a sentence ended.
  const merged = [];
  for (const c of clauses) {
    const prev = merged[merged.length - 1];
    if (prev && prev.length + c.length <= PHRASE_WORDS && !SENTENCE_END.test(prev[prev.length - 1].w) && (c.length <= 2 || prev.length <= 2)) prev.push(...c);
    else merged.push([...c]);
  }
  return merged.flatMap(cutClause);
};
