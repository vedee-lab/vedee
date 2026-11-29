// The ONE table of hedges (law L-002): what Vedee puts in front of a text on screen when the editor confirmed the
// fact behind it only in part ("partly") or could not check it ("unverified"). An agent names the fact (`claim`) and
// never types a hedge. Plain JavaScript so that Node (the checks) and the Remotion bundle (the renderer) load the
// same file; types are in hedges.d.mts.

/** What each kind of text gets in front of it. */
export const HEDGE_TABLE = { measure: "khoảng", year: "khoảng năm", statement: "được cho là" };

/** Verdicts that need a hedge. Any other verdict (supported) shows the text as written. */
export const HEDGED_VERDICTS = ["partly", "unverified"];

const NUMBER_WORDS = ["không", "một", "hai", "ba", "bốn", "tư", "năm", "sáu", "bảy", "tám", "chín", "mười", "trăm", "nghìn", "ngàn", "triệu", "tỷ", "tỉ", "chục", "vài", "nửa", "rưỡi"];
const words = (t) => t.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** "year" for a lone year, "measure" for a text with a number (digits or words), else "statement". */
export const kindOf = (text) => {
  if (/(^|\D)(1\d{3}|20\d{2})(\D|$)/.test(text) && (text.match(/\d+/g) ?? []).length === 1) return "year";
  if (/\d/.test(text) || words(text).some((w) => NUMBER_WORDS.includes(w))) return "measure";
  return "statement";
};

const upFirst = (s) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
const downFirst = (s) => (/^\p{Lu}\p{Ll}*(\s|$)/u.test(s) && !/\s\p{Lu}/u.test(s) ? s.charAt(0).toLocaleLowerCase("vi") + s.slice(1) : s);

/** True when the text already starts with a hedge of the table. */
export const startsHedged = (text) => Object.values(HEDGE_TABLE).some((h) => text.toLocaleLowerCase("vi").startsWith(h));

/** `text` with the hedge its kind gets, for a claim of this verdict: "Một năm" → "Khoảng một năm". */
export const hedgeText = (text, verdict) => {
  if (!HEDGED_VERDICTS.includes(verdict) || !text.trim() || startsHedged(text)) return text;
  const hedge = HEDGE_TABLE[kindOf(text)];
  return upFirst(`${hedge} ${downFirst(text)}`);
};

const TEXT_KEYS = ["word", "text", "title", "label"];

/**
 * The storyboard as it is drawn: every object of a scene's props that names a `claim` the editor confirmed only
 * in part has its text (the first of word, text, title, label) hedged. Objects with a numeric field are figure
 * scenes' own (they show only fully confirmed figures) and stay as they are. A storyboard with no `claim`, or a
 * `verdicts` without that id, comes out unchanged.
 */
export const hedgeStoryboard = (storyboard, verdicts) => {
  const visit = (node) => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== "object") return node;
    const out = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, visit(v)]));
    const verdict = typeof node.claim === "string" ? verdicts?.[node.claim] : undefined;
    if (verdict && !Object.values(node).some((v) => typeof v === "number")) {
      const key = TEXT_KEYS.find((k) => typeof node[k] === "string");
      if (key) out[key] = hedgeText(node[key], verdict);
    }
    return out;
  };
  return { ...storyboard, scenes: storyboard.scenes.map((sc) => (sc.props ? { ...sc, props: visit(sc.props) } : sc)) };
};
