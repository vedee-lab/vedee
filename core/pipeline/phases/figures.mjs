// Figures on screen (law L-010): numbers in a scene's text must come from a usable claim. (split from phases.mjs; behaviour unchanged.)
import { missingGlyphs } from "../glyphs.mjs";
import { isWeak } from "./words.mjs";
import { cueIndex, hasCue, isArtKey, isCueKey } from "./cues.mjs";

// ------------------------------------------------------------------ figures on screen (law L-010)

const SCALE = { nghìn: 1e3, ngàn: 1e3, triệu: 1e6, tỷ: 1e9, tỉ: 1e9 };

/**
 * The numbers in a Vietnamese text, as values: "1.234,5" → 1234.5, "5.000" → 5000, "1,2 triệu" → 1200000,
 * "70%" and "70 phần trăm" → 70 marked as a percentage. A dot followed by three digits groups thousands;
 * a comma starts the decimals. Numbers written in words are not read.
 */
export const figuresIn = (text) => {
  const out = [];
  const re = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(\s*(?:%|phần trăm))?(?:\s*(nghìn|ngàn|triệu|tỷ|tỉ)(?![\p{L}]))?/gu;
  for (const m of text.normalize("NFC").matchAll(re)) {
    const value = Number(`${m[1].replace(/\./g, "")}${m[2] ? `.${m[2]}` : ""}`) * (m[4] ? SCALE[m[4]] : 1);
    out.push({ value, percent: Boolean(m[3]) });
  }
  return out;
};

const sameFigure = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const atPath = (node, keys) => keys.reduce((n, k) => (n == null ? undefined : n[/^\d+$/.test(k) ? Number(k) : k]), node);

/**
 * Law L-010 (check "numbers-from-claims"): every figure a scene shows names the claim it comes from; that claim
 * is one the editor confirmed and one the scene's own beats cite, and the figure (times its scale) appears both
 * in the claim and in what the scene's narration says. A percentage must be a percentage in both. The paths a scene
 * type lists under `percentFigures` (a bar's change) are percentages whatever the scene's unit and scale, and are
 * looked for without their sign: "-10,7" is said "giảm 10,7%".
 */
export const checkFigures = (sc, entry, sceneBeats, claims) => {
  const problems = [];
  if (!entry?.figures) return problems;
  const scale = SCALE[sc.props?.scale] ?? 1;
  const percentPaths = new Set(entry.percentFigures ?? []);
  const said = sceneBeats.map((b) => b.text).join(" ");
  const cited = new Set(sceneBeats.flatMap((b) => b.claimIds ?? []));
  for (const [figurePath, claimPath] of Object.entries(entry.figures)) {
    // "bars[].value" → one figure per item of bars.
    const [list, rest] = figurePath.split("[].");
    const items = rest ? (atPath(sc.props, list.split(".")) ?? []).map((_, i) => i) : [null];
    const ownPercent = percentPaths.has(figurePath);
    const percent = ownPercent || sc.props?.unit === "%";
    for (const i of items) {
      const at = (pathText) => (i === null ? pathText : pathText.replace("[]", `.${i}`)).split(".");
      const value = atPath(sc.props, at(figurePath));
      if (typeof value !== "number" || (figurePath === "from" && value === 0)) continue;
      const shownAs = ownPercent ? "%" : `${sc.props.scale ? ` ${sc.props.scale}` : ""}${sc.props.unit ? ` ${sc.props.unit}` : ""}`;
      const where = `scene ${sc.id}: figure ${(i === null ? figurePath : figurePath.replace("[]", `.${i}`))} = ${value}${shownAs}`;
      const id = atPath(sc.props, at(claimPath));
      const claim = claims?.find((c) => c.id === id);
      const needed = ownPercent ? Math.abs(value) : value * scale;
      const found = (text) => figuresIn(text).some((f) => sameFigure(f.value, needed) && (!percent || f.percent));
      if (!claims) problems.push(`${where}: this project has no confirmed research, so it cannot show figures [law L-010]`);
      else if (!claim) problems.push(`${where}: claim "${id ?? ""}" is not one the editor confirmed [law L-010]`);
      else if (!cited.has(id)) problems.push(`${where}: claim ${id} is not cited by the beats of this scene (${[...cited].join(", ") || "none"}) [law L-010]`);
      else if (!found(claim.text)) problems.push(`${where}: that figure is not in claim ${id} ("${claim.text}") [law L-010]`);
      else if (isWeak(claim.editor?.verdict)) problems.push(`${where}: claim ${id} is "${claim.editor.verdict}", so its figure is not shown on screen [law L-010] [check certainty-from-verdict]`);
      else if (!found(said)) problems.push(`${where}: that figure is not said in this scene's narration [law L-010]`);
    }
  }
  return problems;
};

/**
 * The texts a scene puts on screen, with their paths in its props: every string prop except cues, art names and
 * claim ids (those name things; they are not drawn).
 */
export const screenTexts = (props) => {
  const out = [];
  const visit = (node, at) => {
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, [...at, i]));
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") {
        if (!isCueKey(k) && !isArtKey(k) && k !== "claim" && v.trim()) out.push({ path: [...at, k].join("."), text: v });
      } else visit(v, [...at, k]);
    }
  };
  visit(props, []);
  return out;
};

/**
 * Law L-010 (check "numbers-in-text"): a number written in a scene's titles and labels obeys the same rule as a
 * figure: it is in a claim the editor confirmed and the scene's beats cite, and the scene's narration says it.
 * Phở, 26/11/2026: the label "2 xu – 5 xu" under narration that said "vài xu"; a title "8/2024".
 */
export const checkTextFigures = (sc, sceneBeats, claims) => {
  const problems = [];
  const said = sceneBeats.map((b) => b.text).join(" ");
  const cited = [...new Set(sceneBeats.flatMap((b) => b.claimIds ?? []))];
  const sources = cited.map((id) => claims?.find((c) => c.id === id)).filter(Boolean);
  const tag = "[law L-010] [check numbers-in-text]";
  for (const { path: at, text } of screenTexts(sc.props)) {
    for (const f of figuresIn(text)) {
      const found = (t) => figuresIn(t).some((g) => sameFigure(g.value, f.value) && (!f.percent || g.percent));
      const where = `scene ${sc.id}: ${at} "${text}" shows ${f.value}${f.percent ? "%" : ""}`;
      if (!claims) problems.push(`${where}, but this project has no confirmed research ${tag}; write it in words or drop it`);
      else if (!sources.some((c) => found(c.text))) problems.push(`${where}, which is in no confirmed claim the scene's beats cite (${cited.join(", ") || "none"}) ${tag}; show only numbers a claim states`);
      else if (sources.every((c) => !found(c.text) || isWeak(c.editor?.verdict)))
        problems.push(`${where}, which only ${sources.filter((c) => found(c.text)).map((c) => `claim ${c.id} ("${c.editor.verdict}")`).join(", ")} states, and the editor did not confirm it in full [law L-010] [check certainty-from-verdict]; leave the number off the screen`);
      else if (!found(said)) problems.push(`${where}, which this scene's narration does not say ${tag}; show the number the narration says, or drop it`);
    }
  }
  return problems;
};

/** Check "font-glyphs" (law L-004): `text` at `where` uses only characters the channel font draws. */
export const checkTextGlyphs = (where, text, draws) => {
  const missing = missingGlyphs(text, draws);
  return missing.length
    ? [`${where} "${text}" has ${missing.map((c) => `"${c}" (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(", ")}, which the channel font cannot draw [law L-004] [check font-glyphs]; write it in characters the font has`]
    : [];
};

export const MARKS_PER_SCENE = 2;
export const MARKS_PER_VIDEO = 6;

/**
 * Hand-drawn marks (check "marks"): each names a text the scene type can mark, in a style that suits that kind
 * of text, on a cue spoken in the scene and not before the text itself has appeared. Marks are kept rare.
 */
export const checkMarks = (sc, texts, catalog) => {
  const problems = [];
  const marks = sc.marks ?? [];
  if (!marks.length) return problems;
  const markable = catalog.scenes[sc.type]?.marks;
  if (!markable) return [`scene ${sc.id}: a ${sc.type} scene has no texts that can be marked; remove its marks`];
  if (marks.length > MARKS_PER_SCENE) problems.push(`scene ${sc.id}: ${marks.length} marks; at most ${MARKS_PER_SCENE} in a scene`);
  const seen = new Set();
  for (const m of marks) {
    const where = `scene ${sc.id}: mark on "${m.target}"`;
    if (seen.has(m.target)) problems.push(`${where} is given twice; one mark per text`);
    seen.add(m.target);
    const [kind, cueOf] = (markable[m.target.replace(/\.\d+(?=\.|$)/g, "[]")] ?? "").split("@");
    if (!kind) {
      problems.push(`${where}: not a text this scene can mark (${Object.keys(markable).join(", ")}; array items by position from 0, e.g. "chips.0.text")`);
      continue;
    }
    const parts = m.target.split(".");
    const value = parts.reduce((node, k) => (node == null ? undefined : node[/^\d+$/.test(k) ? Number(k) : k]), sc.props);
    if (typeof value !== "string" || !value.trim()) problems.push(`${where}: the scene has no such text`);
    if (!(m.style in catalog.marks)) problems.push(`${where}: unknown style "${m.style}" (${Object.keys(catalog.marks).join(", ")})`);
    else if (!catalog.markKinds[kind].styles.includes(m.style)) problems.push(`${where}: "${m.style}" cannot be used on ${catalog.markKinds[kind].use}; use ${catalog.markKinds[kind].styles.join(" or ")}`);
    if (!m.at || !hasCue(texts, m.at)) {
      problems.push(`${where}: cue "${m.at ?? ""}" is not a phrase in the text of its beats`);
      continue;
    }
    // A text that appears on a cue of its own ("kind@cue" in the catalog) is marked only after it has appeared.
    if (cueOf) {
      const index = m.target.match(/\.(\d+)(?=\.|$)/)?.[1];
      const own = cueOf.replace("[]", index ? `.${index}` : "").split(".").reduce((node, k) => node?.[/^\d+$/.test(k) ? Number(k) : k], sc.props);
      if (typeof own === "string" && hasCue(texts, own) && cueIndex(texts, m.at) < cueIndex(texts, own)) problems.push(`${where}: its cue "${m.at}" comes before the text appears (on "${own}")`);
    }
  }
  return problems;
};
