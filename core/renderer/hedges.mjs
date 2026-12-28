// The ONE table of hedges (law L-002): what Vedee puts in front of a text on screen when the editor confirmed the
// fact behind it only in part ("partly") or could not check it ("unverified"). An agent names the fact (`claim`) and
// never types a hedge. Plain JavaScript so that Node (the checks) and the Remotion bundle (the renderer) load the
// same file; types are in hedges.d.mts.

/** What each kind of text gets in front of it. */
export const HEDGE_TABLE = { measure: "khoảng", year: "khoảng năm" };

/** Verdicts that need a hedge. Any other verdict (supported) shows the text as written. */
export const HEDGED_VERDICTS = ["partly", "unverified"];

/**
 * The words that hedge a statement, for narration (check "script-hedge", pipeline/phases/words.mjs) and for the text
 * on screen alike: one list.
 */
export const HEDGES = [
  "khoảng", "chừng", "ước tính", "có thể", "có lẽ", "dường như", "hình như", "nghe nói", "được cho là",
  "cho rằng", "kể", "bảo", "theo lời", "tương truyền", "giai thoại", "truyền thuyết", "chưa rõ", "chưa chắc",
  "không rõ", "nhiều nguồn", "một số nguồn", "có nguồn", "có ý kiến", "theo một số", "theo nhiều",
];
/** Words that already soften a number when they open a text on screen ("Gần một năm", "Hơn 100 năm"). */
export const APPROXIMATORS = ["gần", "hơn", "trên", "dưới", "xấp xỉ", "tầm", "độ", "vào khoảng"];

// Cue keys say where in the narration a text appears, art keys name a picture; neither is drawn as text.
export const isCueKey = (k) => k === "at" || k === "until" || k.endsWith("At");
export const isArtKey = (k) => k === "art" || k === "emblem";

// A number in words counts only when it is directly followed by a unit of measure or time: "một năm", "hai xu" and
// "ba tháng" are measures; "một bài viết", "cùng một đợt" and "một hạt" are ordinary words (studio regression, 29/11/2026).
const NUMBER_WORDS = ["không", "một", "hai", "ba", "bốn", "tư", "năm", "sáu", "bảy", "tám", "chín", "mười", "mươi", "trăm", "nghìn", "ngàn", "triệu", "tỷ", "tỉ", "chục", "vài", "nửa", "rưỡi"];
export const UNITS = [
  "năm", "tháng", "ngày", "tuần", "thế kỷ", "thập niên", "thập kỷ", "giờ", "phút", "giây", "lần", "tuổi",
  "xu", "đồng", "hào", "km", "m", "mét", "cm", "mm", "kg", "g", "ký", "cân", "lạng", "tạ", "tấn", "lít", "ha", "hecta", "phần",
];
/**
 * Where a number starts, the one definition the hedges and the figure checks (core/pipeline/phases/figures.mjs,
 * figuresIn) share: a digit that is not glued to a letter or digit before it. "80", "3km", "2 xu", "COVID-19" hold
 * numbers; "B12" and "H5N1" are names (#152, review of #162). `text` is NFC.
 */
export const startsNumber = (text, i) => /\p{N}/u.test(text.charAt(i)) && !/[\p{L}\p{N}]/u.test(text.charAt(i - 1));
const tokens = (t) => {
  const text = t.normalize("NFC");
  return [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index, digit: startsNumber(text, m.index) }));
};
const unitAt = (ts, i) => UNITS.some((u) => u.split(" ").every((t, k) => ts[i + k]?.w === t));
const isYear = (w) => /^(1\d{3}|20\d{2})$/.test(w);

/**
 * Index in `ts` of the first token that starts a number: a token that starts with a digit ("80", "3km"), or number
 * words directly followed by a unit. A name with a digit inside ("B12", "H5N1") is a name, not a number (#152).
 */
const firstNumber = (ts) =>
  ts.findIndex((x, i) => {
    if (x.digit) return true;
    if (!NUMBER_WORDS.includes(x.w) || (i > 0 && NUMBER_WORDS.includes(ts[i - 1].w))) return false;
    let j = i;
    while (j + 1 < ts.length && NUMBER_WORDS.includes(ts[j + 1].w)) j++;
    // The number words end at j; a unit follows them, or they end in one ("một trăm năm").
    return unitAt(ts, j + 1) || (j > i && unitAt(ts, j));
  });

/** True when the text holds a number: digits, or number words directly followed by a unit ("2 xu", "Một năm"). */
export const hasNumber = (text) => firstNumber(tokens(text)) >= 0;

/** "year" when the whole text is a year ("1859", "Năm 1859"), "measure" for any other text with a number, else "statement". */
export const kindOf = (text) => {
  if (/^\s*(năm\s+)?(1\d{3}|20\d{2})\s*$/iu.test(text)) return "year";
  return hasNumber(text) ? "measure" : "statement";
};

const upFirst = (s) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
const downFirst = (s) => (/^\p{Lu}\p{Ll}*(\s|$)/u.test(s) && !/\s\p{Lu}/u.test(s) ? s.charAt(0).toLocaleLowerCase("vi") + s.slice(1) : s);

const WORD_HEDGES = [...HEDGES, ...APPROXIMATORS].filter((h) => !h.includes(" "));
const PHRASE_HEDGES = [...HEDGES, ...APPROXIMATORS].filter((h) => h.includes(" "));

/**
 * True when the text is already hedged where it counts: a one-word hedge (khoảng, gần, hơn, độ…) comes immediately
 * before the first number ("năm" may sit between: "Khoảng năm 1859"), or a phrase hedge (ước tính, có lẽ, được cho là,
 * truyền thuyết…) comes anywhere before it. A hedge word that merely opens the text is not one: "Bảo Đại 1926",
 * "Độ ẩm 80%", "Kể từ năm 1859", "Khoảng cách 3 km" still need one.
 */
export const startsHedged = (text) => {
  const ts = tokens(text);
  const n = firstNumber(ts);
  if (n < 0) return false;
  const before = ts.slice(0, n).map((x) => x.w);
  if (PHRASE_HEDGES.some((h) => { const hw = h.split(" "); return before.some((_, i) => hw.every((t, k) => before[i + k] === t)); })) return true;
  const last = before[before.length - 1] === "năm" ? before[before.length - 2] : before[before.length - 1];
  return last !== undefined && WORD_HEDGES.includes(last);
};

/**
 * `text` with the hedge its kind gets, put immediately before its first number, for a claim of this verdict:
 * "Một năm" → "Khoảng một năm", "Hà Nội 1954" → "Hà Nội khoảng năm 1954", "Khoảng cách 3 km" → "Khoảng cách khoảng 3 km".
 * Only a text with a number is hedged, and one that is hedged already is left alone.
 *
 * Known trade-off: the UNITS table does not know counting nouns that are not units ("ba chén", "hai người"), so a
 * number in words before one of those is not seen as a number (digits always are).
 */
export const hedgeText = (text, verdict) => {
  if (!HEDGED_VERDICTS.includes(verdict) || !text.trim() || startsHedged(text)) return text;
  const ts = tokens(text);
  const n = firstNumber(ts);
  if (n < 0) return text;
  // A bare year gets "khoảng năm"; when the text already says "năm" before it, the hedge goes before that "năm".
  const bareYear = isYear(ts[n].w) && !unitAt(ts, n + 1) && !/^\s*%/.test(text.slice(ts[n].at + ts[n].w.length));
  const word = bareYear && ts[n - 1]?.w === "năm" ? "khoảng" : bareYear ? HEDGE_TABLE.year : HEDGE_TABLE.measure;
  const at = bareYear && ts[n - 1]?.w === "năm" ? ts[n - 1].at : ts[n].at;
  const before = text.slice(0, at);
  const rest = text.slice(at);
  return before.trim() ? `${before}${word} ${rest}` : upFirst(`${word} ${downFirst(rest)}`);
};

/**
 * The fields a scene type declares in its props but does not draw as text, by the list they sit in (#152): a tableau's
 * cast names are identifiers its steps use ("lo 2"), its tokens, layouts and moves are names from a list, `in` names a
 * container of the cast, and a step's `note` is for the people making the video. They hold no number shown on screen.
 */
export const UNDRAWN = {
  tableau: { cast: ["name", "token"], steps: ["layout", "move", "in", "note"] },
  "open-stage": { actors: ["name", "on", "wipe"], moves: ["ease"], camera: ["ease"], life: ["kind"], emit: ["kind", "on", "under", "color"], words: ["style"] },
};
/** Whether the string at `at` + `key` in a scene of type `type` is drawn on screen as text (cue, art and claim keys never are). */
export const isDrawn = (type, at, key) => !isCueKey(key) && !isArtKey(key) && key !== "claim" && !(at.length === 2 && typeof at[1] === "number" && UNDRAWN[type]?.[at[0]]?.includes(key));

/**
 * Every text a scene's props put on screen, with the claim it answers to: the `claim` of the nearest object around
 * it (a text inherits its parent's). `path` is the keys and indexes down to it. The checks (figures.mjs) and the
 * renderer (hedgeStoryboard) both walk through this one function. `type` is the scene's type: the fields it does not
 * draw (UNDRAWN) are left out.
 */
export const claimedTexts = (props, type) => {
  const out = [];
  const visit = (node, at, claim) => {
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, [...at, i], claim));
    if (!node || typeof node !== "object") return;
    const own = typeof node.claim === "string" ? node.claim : claim;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") {
        if (isDrawn(type, at, k) && v.trim()) out.push({ path: [...at, k], text: v, claim: own });
      } else visit(v, [...at, k], own);
    }
  };
  visit(props, [], undefined);
  return out;
};

/**
 * The storyboard as it is drawn: every text that answers to a claim the editor confirmed only in part (its own
 * object's `claim` or an enclosing one's) and holds a number is hedged. Figure scenes' own numeric fields are left
 * alone (they show only fully confirmed figures). A storyboard with no `claim`, or a `verdicts` without that id,
 * comes out unchanged.
 */
export const hedgeStoryboard = (storyboard, verdicts) => ({
  ...storyboard,
  scenes: storyboard.scenes.map((sc) => {
    if (!sc.props) return sc;
    const props = JSON.parse(JSON.stringify(sc.props));
    let changed = false;
    for (const { path, text, claim } of claimedTexts(sc.props, sc.type)) {
      const verdict = claim === undefined ? undefined : verdicts?.[claim];
      const hedged = verdict ? hedgeText(text, verdict) : text;
      if (hedged === text) continue;
      const parent = path.slice(0, -1).reduce((n, k) => n[k], props);
      parent[path[path.length - 1]] = hedged;
      changed = true;
    }
    return changed ? { ...sc, props } : sc;
  }),
});
