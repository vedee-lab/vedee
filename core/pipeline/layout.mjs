// Where the layout check (Q1) measures a scene: its checkpoints, from the spans its animations reported (ADR 0006).
import { tolerance } from "./tolerance.mjs";

/** The prefix of the layout probe's console report (LAYOUT_REPORT in core/renderer/layout.tsx). */
export const LAYOUT_REPORT = "vedee-layout:";

/** Frames an appearing element may still be arriving after the scene's last frame (L-006, group "timing"). */
const LATE_FRAMES = tolerance("timing").lateFrames;
/** Checkpoints closer than this many frames are measured once, at the later one. */
export const MERGE_FRAMES = 3;
/** At most this many checkpoints per scene. */
export const MAX_CHECKPOINTS = 12;

/**
 * The frames, relative to the scene, at which to measure it, and the spans that do not settle in time.
 * - An appearing span is measured where it ends, once its element stands still.
 * - A motion span is measured at its start, ¼, ½, ¾ and end.
 * - The settled frame, where the last span ends, is always measured.
 * Checkpoints fall where the scene is alone on screen: from the end of its arrival (`arrive` frames) to its last
 * frame (`duration` − 1); the next scene's arrival comes after that, and spans starting there (the scene's exit)
 * are left out. An appearing span that ends after the last
 * frame never settles before the cut: it is returned in `late`.
 * @param {{ spans: { start: number, end: number, motion: boolean }[], duration: number, arrive: number }} scene
 * @returns {{ frames: number[], settled: number, late: { start: number, end: number }[] }}
 */
export const checkpoints = ({ spans: all, duration, arrive }) => {
  // What starts once the scene is over is its exit under the next scene's arrival, not part of its layout.
  const spans = all.filter((s) => s.start < duration);
  const first = Math.min(Math.max(0, arrive), duration - 1);
  const last = duration - 1;
  const clamp = (f) => Math.min(last, Math.max(first, Math.round(f)));
  const late = spans.filter((s) => !s.motion && s.end > last + LATE_FRAMES).map(({ start, end }) => ({ start, end }));
  const settled = clamp(Math.max(first, ...spans.map((s) => s.end)));
  const keep = new Set([settled]);
  const points = [settled];
  for (const s of spans) {
    if (!s.motion) {
      points.push(clamp(s.end));
      continue;
    }
    const along = [0, 0.25, 0.5, 0.75, 1].map((t) => clamp(s.start + t * (s.end - s.start)));
    points.push(...along);
    keep.add(along[0]).add(along[4]);
  }
  // Merge: of two checkpoints closer than MERGE_FRAMES, the later one stays (unless the earlier one must).
  let frames = [...new Set(points)].sort((a, b) => a - b);
  frames = frames.filter((f, i) => keep.has(f) || !(frames[i + 1] !== undefined && frames[i + 1] - f < MERGE_FRAMES));
  // Cap: drop the checkpoint nearest to a neighbour, never one that must stay.
  while (frames.length > MAX_CHECKPOINTS) {
    let drop = -1;
    let gap = Infinity;
    frames.forEach((f, i) => {
      if (keep.has(f)) return;
      const g = Math.min(f - (frames[i - 1] ?? -Infinity), (frames[i + 1] ?? Infinity) - f);
      if (g < gap) [drop, gap] = [i, g];
    });
    if (drop < 0) break;
    frames.splice(drop, 1);
  }
  return { frames, settled, late };
};

// ---------------------------------------------------------------- check "layout" (laws L-005, L-006)

/**
 * Every threshold of the layout check is the `tolerance` of the base law of group "layout" (core/laws.json, L-005),
 * the one source of these numbers (docs/laws-v2.md): coverShare, coverTouch, textTouch, blockTouch, edge (pixels in
 * 1080×1920 coordinates), titleOneLine, labelSizeSpread, seenOpacity. L-006 (group "timing") reads lateFrames.
 * - text over text: text without a background is measured by its ink and may touch by `textTouch` px; a pill (label, stamp,
 *   chip) by its whole box, with `coverTouch`;
 *   lines of one title block (title, subtitle, tagline) may touch vertically by `blockTouch` of a line's height, since
 *   accents and descenders reach the next line; a pill (label, stamp, chip) is measured by its whole box with `coverTouch`;
 * - a text covered by an illustration or decoration: up to `coverShare` of the text's area may be covered, and an
 *   overlap thinner than `coverTouch` px is an outline touching, not a cover;
 * - an element below `seenOpacity` is not seen: it neither covers nor is covered.
 */
const T = tolerance("layout");
/** How far from the frame's edges text keeps (1080×1920 coordinates). */
export const EDGE = T.edge;
/** A title may take two lines only when it is longer than this many characters; never three. */
export const TITLE_ONE_LINE = T.titleOneLine;
/** Labels of one scene whose letter heights differ by more than this share look like a mistake (check "label-size-even"). */
export const LABEL_SIZE_SPREAD = T.labelSizeSpread;

/** A label, stamp or chip sits on a background of its own. */
const PILL = new Set(["label", "stamp", "chip"]);
const isPill = (b) => PILL.has(b.role);
/** The roles of one title block. */
const BLOCK = new Set(["title", "subtitle", "tagline"]);
/** The height of one line of a text. */
const line = (b) => (b.ink ?? b).h / Math.max(1, b.lines ?? 1);
const area = (b) => (b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null);
const overlap = (a, b, touch, touchH = touch) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > touch && h > touchH ? { w, h } : null;
};
/** Where a text is for the overlap test: a pill is its whole box, any other text its ink. */
const shape = (b) => (isPill(b) ? area(b) : area(b.ink ?? b));
const named = (b) =>
  b.kind === "text" ? `${b.role} "${b.text}"` : b.kind === "mark" ? `mark "${b.role}" on ${b.for ?? "?"}` : `${b.kind === "art" ? "illustration" : "decoration"} "${b.role}"`;
/** What may cover a text: what is drawn over it. A mark is checked on its own terms; any other kind is not measured. */
const COVERS = new Set(["art", "decor"]);

/**
 * Check "layout" (laws L-005, L-006) on what `vedee layout` measured. At the checkpoints of every scene:
 * - no text is covered by an illustration or decoration drawn over it, and no two texts overlap;
 * - every text's letters keep EDGE pixels from the frame's edges;
 * - a title of TITLE_ONE_LINE characters or fewer stays on one line, and no title takes three;
 * - a hand-drawn mark (`data-box="mark"`, its style in `data-name`, the path of the text it marks in `data-for`)
 *   keeps EDGE pixels from the frame's edges and crosses no text but its own: a circle round a word overlaps that
 *   word by design;
 * a box of any other kind is not measured. And every element has finished appearing before the scene is cut. A checkpoint can catch other elements still
 * arriving (a title rising word by word, a stamp slamming in), so a fault counts when the settled frame shows it
 * or when it lasts over two checkpoints or more. Each problem names the scene, the frames and the elements.
 */
export const checkLayout = (scenes, tol = T) => {
  const tag = "[law L-005] [check layout]";
  const problems = [];
  for (const sc of scenes) {
    for (const s of sc.late ?? []) problems.push(`scene ${sc.id}: something that starts appearing at frame ${s.start} is still appearing at the cut (frame ${sc.duration - 1}, ends at ${s.end}); give it an earlier cue or a longer scene [law L-006] [check layout]`);
    /** fault key → { text, frames } */
    const found = new Map();
    const add = (key, frame, text) => {
      const f = found.get(key) ?? { text, frames: [] };
      if (!f.frames.includes(frame)) f.frames.push(frame);
      found.set(key, f);
    };
    for (const cp of sc.checkpoints) {
      const seen = cp.boxes.filter((b) => b.opacity >= tol.seenOpacity && b.w > 0 && b.h > 0);
      for (const t of seen.filter((b) => b.kind === "text")) {
        const own = shape(t);
        for (const o of seen) {
          if (o === t || o.order < t.order) continue;
          const isText = o.kind === "text";
          // A pill (label, stamp, chip) has a background: it is measured by its whole box, with the cover threshold. Text
          // without one is measured by its ink, and texts of one title block (title, subtitle, tagline) may touch
          // vertically by `blockTouch` of a line's height (accents and descenders reach the next line).
          const pill = isText && (isPill(t) || isPill(o));
          const sameBlock = isText && !pill && tol.blockTouch && BLOCK.has(t.role) && BLOCK.has(o.role);
          const touch = isText && !pill ? tol.textTouch : tol.coverTouch;
          const touchH = sameBlock ? Math.max(tol.textTouch, tol.blockTouch * Math.min(line(t), line(o))) : touch;
          const hit = overlap(own, isText ? shape(o) : area(o), touch, touchH);
          if (!hit) continue;
          if (o.kind !== "text" && hit.w * hit.h <= tol.coverShare * own.w * own.h) continue;
          if (o.kind === "text") add(`text:${t.text}:${o.text}`, cp.frame, `${named(t)} and ${named(o)} overlap (${hit.w}×${hit.h} px); move one or shorten it`);
          else if (COVERS.has(o.kind)) add(`cover:${t.text}:${o.role}`, cp.frame, `${named(t)} is covered by ${named(o)} (${hit.w}×${hit.h} px); text stays clear of what is drawn over it`);
        }
        // A mark is drawn over or under any text; only its own text may sit under it. Which text is its own is known
        // from the text's path (`data-path`); a text without one is not checked against marks, so nothing is
        // reported against the very word a mark circles.
        for (const m of seen.filter((b) => b.kind === "mark" && t.path && b.for !== t.path)) {
          const hit = overlap(own, area(m), tol.coverTouch);
          if (hit) add(`mark:${t.text}:${m.role}:${m.for}`, cp.frame, `${named(m)} crosses ${named(t)} (${hit.w}×${hit.h} px); a mark stays on its own text`);
        }
        const ink = area(t.ink ?? t);
        if (ink.x < tol.edge || ink.y < tol.edge || ink.x + ink.w > 1080 - tol.edge || ink.y + ink.h > 1920 - tol.edge)
          add(`edge:${t.text}`, cp.frame, `${named(t)} reaches the frame's edge (${ink.x}, ${ink.y}, ${ink.w}×${ink.h}); keep ${tol.edge} px clear`);
        if (t.role === "title" && (t.lines > 2 || (t.lines > 1 && [...t.text].length <= tol.titleOneLine)))
          add(`wrap:${t.text}`, cp.frame, `title "${t.text}" wraps onto ${t.lines} lines; a title of ${tol.titleOneLine} characters or fewer stays on one line, and none takes three: shorten it`);
      }
    }
    for (const cp of sc.checkpoints) {
      for (const m of cp.boxes.filter((b) => b.kind === "mark" && b.opacity >= tol.seenOpacity && b.w > 0 && b.h > 0)) {
        if (m.x < tol.edge || m.y < tol.edge || m.x + m.w > 1080 - tol.edge || m.y + m.h > 1920 - tol.edge)
          add(`edge:mark:${m.role}:${m.for}`, cp.frame, `${named(m)} reaches the frame's edge (${m.x}, ${m.y}, ${m.w}×${m.h}); keep ${tol.edge} px clear`);
      }
    }
    const settled = sc.checkpoints.at(-1)?.frame;
    // check "label-size-even": sibling labels are set in one size; one label shrunk to fit beside the others reads as
    // a mistake (the director's "text-size" notes, gói Đạo diễn). Measured once everything has appeared, from the height of a line.
    // Only siblings are compared: labels of one group (the two tags of a versus scene, its two notes, a stamp's chips),
    // told apart by the text's path with the side and the index taken out ("left.tag" and "right.tag" are group "tag"; a journey's "from.label" and "to.label" are group "label").
    // A label with no path is a fixed decoration of the scene (the "VS" chip), set in a size of its own: it is only
    // compared with other labels that have no path, never with the content labels.
    const labels = (sc.checkpoints.at(-1)?.boxes ?? []).filter((b) => b.kind === "text" && b.role === "label" && b.opacity >= tol.seenOpacity && b.h > 0);
    const size = (b) => (b.ink ?? b).h / Math.max(1, b.lines ?? 1);
    const groupOf = (b) => (b.path ? b.path.split(".").filter((seg) => !/^(left|right|from|to|\d+)$/.test(seg)).join(".") : "");
    const groups = new Map();
    for (const b of labels) groups.set(groupOf(b), [...(groups.get(groupOf(b)) ?? []), b]);
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const [small, big] = [group.reduce((a, b) => (size(b) < size(a) ? b : a)), group.reduce((a, b) => (size(b) > size(a) ? b : a))];
      if (size(big) > size(small) * (1 + tol.labelSizeSpread))
        problems.push(`scene ${sc.id}, frame ${settled}: label "${small.text}" is set ${Math.round((1 - size(small) / size(big)) * 100)}% smaller than label "${big.text}" (${Math.round(size(small))} vs ${Math.round(size(big))} px a line); labels of one scene share one size: shorten the long one [check label-size-even]`);
    }
    for (const { text, frames } of found.values()) {
      if (frames.includes(settled) || frames.length >= 2) problems.push(`scene ${sc.id}, frame ${frames.join(", ")}: ${text} ${tag}`);
    }
  }
  return problems;
};
