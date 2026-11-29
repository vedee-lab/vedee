// Small helpers for finding where a cue phrase falls in a scene's text. (split from phases.mjs; behaviour unchanged.)



// ------------------------------------------------------------------ 5. storyboard (+ illustrations)

export const normWord = (w) => w.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const isCueKey = (k) => k === "at" || k === "until" || k.endsWith("At");
export const isArtKey = (k) => k === "art" || k === "emblem";

export const walk = (node, fn) => {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, fn));
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") fn(k, v);
      else walk(v, fn);
    }
  }
};

export const hasCue = (lines, at) => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(normWord).filter(Boolean);
  const words = lines.join(" ").split(/\s+/).map(normWord);
  let seen = 0;
  for (let i = 0; i + tokens.length <= words.length; i++) {
    if (tokens.length && tokens.every((t, k) => words[i + k] === t)) seen++;
  }
  return seen >= Number(nth ?? 1);
};

/** Word position at which a cue phrase starts in a scene's text (its nth match), or -1. */
export const cueIndex = (lines, at) => {
  const [phrase, nth] = at.split("#");
  const tokens = phrase.split(/\s+/).map(normWord).filter(Boolean);
  const words = lines.join(" ").split(/\s+/).map(normWord);
  let seen = 0;
  for (let i = 0; tokens.length && i + tokens.length <= words.length; i++) {
    if (tokens.every((t, k) => words[i + k] === t) && ++seen === Number(nth ?? 1)) return i;
  }
  return -1;
};
