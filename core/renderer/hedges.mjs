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
const words = (t) => t.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const unitAt = (w, i) => UNITS.some((u) => u.split(" ").every((t, k) => w[i + k] === t));

/** True when the text holds a number: digits, or number words directly followed by a unit ("2 xu", "Một năm"). */
export const hasNumber = (text) => {
  if (/\d/.test(text)) return true;
  const w = words(text);
  return w.some((x, i) => {
    if (!NUMBER_WORDS.includes(x) || (i > 0 && NUMBER_WORDS.includes(w[i - 1]))) return false;
    let j = i;
    while (NUMBER_WORDS.includes(w[j + 1]) && j + 1 < w.length) j++;
    // The number words end at j; a unit follows them, or they end in one ("một trăm năm").
    return unitAt(w, j + 1) || (j > i && unitAt(w, j));
  });
};

/** "year" when the whole text is a year ("1859", "Năm 1859"), "measure" for any other text with a number, else "statement". */
export const kindOf = (text) => {
  if (/^\s*(năm\s+)?(1\d{3}|20\d{2})\s*$/iu.test(text)) return "year";
  return hasNumber(text) ? "measure" : "statement";
};

const upFirst = (s) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
const downFirst = (s) => (/^\p{Lu}\p{Ll}*(\s|$)/u.test(s) && !/\s\p{Lu}/u.test(s) ? s.charAt(0).toLocaleLowerCase("vi") + s.slice(1) : s);

/** True when the text opens with a hedge (whole words, not a prefix: "Khoảng cách 3 km" is a distance, not a hedge). */
export const startsHedged = (text) => {
  const w = words(text);
  return [...HEDGES, ...APPROXIMATORS].some((h) => {
    const hw = words(h);
    return hw.every((t, i) => w[i] === t) && !(hw.length === 1 && hw[0] === "khoảng" && w[1] === "cách");
  });
};

/** `text` with the hedge its kind gets, for a claim of this verdict: "Một năm" → "Khoảng một năm". Only a text with a number is hedged. */
export const hedgeText = (text, verdict) => {
  if (!HEDGED_VERDICTS.includes(verdict) || !text.trim() || startsHedged(text)) return text;
  const kind = kindOf(text);
  if (kind === "statement") return text;
  const body = kind === "year" ? text.trim().replace(/^năm\s+/iu, "") : downFirst(text);
  return upFirst(`${HEDGE_TABLE[kind]} ${body}`);
};

/**
 * Every text a scene's props put on screen, with the claim it answers to: the `claim` of the nearest object around
 * it (a text inherits its parent's). `path` is the keys and indexes down to it. The checks (figures.mjs) and the
 * renderer (hedgeStoryboard) both walk through this one function.
 */
export const claimedTexts = (props) => {
  const out = [];
  const visit = (node, at, claim) => {
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, [...at, i], claim));
    if (!node || typeof node !== "object") return;
    const own = typeof node.claim === "string" ? node.claim : claim;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") {
        if (!isCueKey(k) && !isArtKey(k) && k !== "claim" && v.trim()) out.push({ path: [...at, k], text: v, claim: own });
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
    for (const { path, text, claim } of claimedTexts(sc.props)) {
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
