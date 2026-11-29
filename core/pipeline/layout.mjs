// Where the layout check (Q1) measures a scene: its checkpoints, from the spans its animations reported (ADR 0006).

/** The prefix of the layout probe's console report (LAYOUT_REPORT in core/renderer/layout.tsx). */
export const LAYOUT_REPORT = "vedee-layout:";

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
  const late = spans.filter((s) => !s.motion && s.end > last).map(({ start, end }) => ({ start, end }));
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

// ---------------------------------------------------------------- check "layout" (laws L-015, L-017)

/** How far from the frame's edges text keeps (1080×1920 coordinates). */
export const EDGE = 24;
/** Below this opacity an element is not seen; it neither covers nor is covered. */
const SEEN = 0.5;
/** Overlaps thinner than this (pixels, in either direction) are an outline touching, not a cover. */
const TOUCH = 8;
/** A title may take two lines only when it is longer than this many characters; never three. */
export const TITLE_ONE_LINE = 24;

/** Labels of one scene whose letter heights differ by more than this share look like a mistake (check "label-size-even"). */
export const LABEL_SIZE_SPREAD = 0.15;

/**
 * Thresholds of the layout check (law L-015). `v2` is the rule (docs/laws-v2.md, owner's decision 29/11/2026); `v1` is
 * the earlier, stricter behaviour, kept only so tests can show what changed:
 * - text over text: only real ink counts (the letters' box, not a label's whole pill), and up to `textTouch` px may touch;
 *   lines of one block (a title and its subtitle: both titles, or one path root) may touch vertically by `blockTouch` of a
 *   line's height, since accents and descenders reach the next line;
 * - a text covered by an illustration or decoration: up to COVER_SHARE_V2 of the text's area may be covered.
 */
export const LAYOUT_PROFILES = {
  v1: { name: "v1", textTouch: TOUCH, coverShare: 0, ink: false },
  v2: { name: "v2", textTouch: 4, coverShare: 0.15, ink: true, blockTouch: 0.25 },
};

const area = (b) => (b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null);
/** Where a text's letters are: a title spans the frame, a pill (label, stamp) is its whole box. */
const letters = (b) => (b.role === "title" || b.role === "figure" ? (b.ink ?? b) : b);
const overlap = (a, b, touch = TOUCH, touchH = touch) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > touch && h > touchH ? { w, h } : null;
};
const named = (b) =>
  b.kind === "text" ? `${b.role} "${b.text}"` : b.kind === "mark" ? `mark "${b.role}" on ${b.for ?? "?"}` : `${b.kind === "art" ? "illustration" : "decoration"} "${b.role}"`;
/** What may cover a text: what is drawn over it. A mark is checked on its own terms; any other kind is not measured. */
const COVERS = new Set(["art", "decor"]);

/**
 * Check "layout" (laws L-015, L-017) on what `vedee layout` measured. At the checkpoints of every scene:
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
export const checkLayout = (scenes, profile = LAYOUT_PROFILES.v2) => {
  const tag = "[law L-015] [check layout]";
  const problems = [];
  for (const sc of scenes) {
    for (const s of sc.late ?? []) problems.push(`scene ${sc.id}: something that starts appearing at frame ${s.start} is still appearing at the cut (frame ${sc.duration - 1}, ends at ${s.end}); give it an earlier cue or a longer scene [law L-017] [check layout]`);
    /** fault key → { text, frames } */
    const found = new Map();
    const add = (key, frame, text) => {
      const f = found.get(key) ?? { text, frames: [] };
      if (!f.frames.includes(frame)) f.frames.push(frame);
      found.set(key, f);
    };
    for (const cp of sc.checkpoints) {
      const seen = cp.boxes.filter((b) => b.opacity >= SEEN && b.w > 0 && b.h > 0);
      for (const t of seen.filter((b) => b.kind === "text")) {
        const inkOf = (b) => (profile.ink ? area(b.ink ?? b) : area(letters(b)));
        const own = inkOf(t);
        for (const o of seen) {
          if (o === t || o.order < t.order) continue;
          const root = (b) => b.path?.split(".")[0];
          const sameBlock = o.kind === "text" && profile.blockTouch && ((t.role === "title" && o.role === "title") || (root(t) && root(t) === root(o)));
          const line = (b) => (b.ink ?? b).h / Math.max(1, b.lines ?? 1);
          const touchH = sameBlock ? Math.max(profile.textTouch, profile.blockTouch * Math.min(line(t), line(o))) : o.kind === "text" ? profile.textTouch : TOUCH;
          const hit = overlap(own, o.kind === "text" ? inkOf(o) : area(o), o.kind === "text" ? profile.textTouch : TOUCH, touchH);
          if (!hit) continue;
          if (o.kind !== "text" && hit.w * hit.h <= profile.coverShare * own.w * own.h) continue;
          if (o.kind === "text") add(`text:${t.text}:${o.text}`, cp.frame, `${named(t)} and ${named(o)} overlap (${hit.w}×${hit.h} px); move one or shorten it`);
          else if (COVERS.has(o.kind)) add(`cover:${t.text}:${o.role}`, cp.frame, `${named(t)} is covered by ${named(o)} (${hit.w}×${hit.h} px); text stays clear of what is drawn over it`);
        }
        // A mark is drawn over or under any text; only its own text may sit under it. Which text is its own is known
        // from the text's path (`data-path`); a text without one is not checked against marks, so nothing is
        // reported against the very word a mark circles.
        for (const m of seen.filter((b) => b.kind === "mark" && t.path && b.for !== t.path)) {
          const hit = overlap(own, area(m));
          if (hit) add(`mark:${t.text}:${m.role}:${m.for}`, cp.frame, `${named(m)} crosses ${named(t)} (${hit.w}×${hit.h} px); a mark stays on its own text`);
        }
        const ink = area(t.ink ?? t);
        if (ink.x < EDGE || ink.y < EDGE || ink.x + ink.w > 1080 - EDGE || ink.y + ink.h > 1920 - EDGE)
          add(`edge:${t.text}`, cp.frame, `${named(t)} reaches the frame's edge (${ink.x}, ${ink.y}, ${ink.w}×${ink.h}); keep ${EDGE} px clear`);
        if (t.role === "title" && (t.lines > 2 || (t.lines > 1 && [...t.text].length <= TITLE_ONE_LINE)))
          add(`wrap:${t.text}`, cp.frame, `title "${t.text}" wraps onto ${t.lines} lines; a title of ${TITLE_ONE_LINE} characters or fewer stays on one line, and none takes three: shorten it`);
      }
    }
    for (const cp of sc.checkpoints) {
      for (const m of cp.boxes.filter((b) => b.kind === "mark" && b.opacity >= SEEN && b.w > 0 && b.h > 0)) {
        if (m.x < EDGE || m.y < EDGE || m.x + m.w > 1080 - EDGE || m.y + m.h > 1920 - EDGE)
          add(`edge:mark:${m.role}:${m.for}`, cp.frame, `${named(m)} reaches the frame's edge (${m.x}, ${m.y}, ${m.w}×${m.h}); keep ${EDGE} px clear`);
      }
    }
    const settled = sc.checkpoints.at(-1)?.frame;
    // check "label-size-even": sibling labels are set in one size; one label shrunk to fit beside the others reads as
    // a mistake (the director's "text-size" notes, gói Đạo diễn). Measured once everything has appeared, from the height of a line.
    // Only siblings are compared: labels of one group (the two tags of a versus scene, its two notes, a stamp's chips),
    // told apart by the text's path with the side and the index taken out ("left.tag" and "right.tag" are group "tag"; a journey's "from.label" and "to.label" are group "label").
    // A label with no path is a fixed decoration of the scene (the "VS" chip), set in a size of its own: it is only
    // compared with other labels that have no path, never with the content labels.
    const labels = (sc.checkpoints.at(-1)?.boxes ?? []).filter((b) => b.kind === "text" && b.role === "label" && b.opacity >= SEEN && b.h > 0);
    const size = (b) => (b.ink ?? b).h / Math.max(1, b.lines ?? 1);
    const groupOf = (b) => (b.path ? b.path.split(".").filter((seg) => !/^(left|right|from|to|\d+)$/.test(seg)).join(".") : "");
    const groups = new Map();
    for (const b of labels) groups.set(groupOf(b), [...(groups.get(groupOf(b)) ?? []), b]);
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const [small, big] = [group.reduce((a, b) => (size(b) < size(a) ? b : a)), group.reduce((a, b) => (size(b) > size(a) ? b : a))];
      if (size(big) > size(small) * (1 + LABEL_SIZE_SPREAD))
        problems.push(`scene ${sc.id}, frame ${settled}: label "${small.text}" is set ${Math.round((1 - size(small) / size(big)) * 100)}% smaller than label "${big.text}" (${Math.round(size(small))} vs ${Math.round(size(big))} px a line); labels of one scene share one size: shorten the long one [check label-size-even]`);
    }
    for (const { text, frames } of found.values()) {
      if (frames.includes(settled) || frames.length >= 2) problems.push(`scene ${sc.id}, frame ${frames.join(", ")}: ${text} ${tag}`);
    }
  }
  return problems;
};
