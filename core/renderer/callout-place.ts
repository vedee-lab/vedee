// Where the label of a callouts scene goes when it points at a named part of the picture (the storyboard says
// WHAT it points at, the renderer decides WHERE): in free space outside the picture, as near as it can be to the
// part, with a leader line to it (29/11/2026: a label stood at the lower left, away from the
// part inside the picture it named; another far from its part). Pure: the same boxes always give the same places.

export type Box = { left: number; top: number; right: number; bottom: number };
export type Placed = { x: number; y: number };

/** The caption band starts here (law L-004); labels stay above it. */
export const CAPTION_TOP = 1190;
const SIDE = 56;
const TOP = 150;
const GAP = 16;
const STEP = 12;

const overlaps = (a: Box, b: Box, gap = 0) => a.left - gap < b.right && a.right + gap > b.left && a.top - gap < b.bottom && a.bottom + gap > b.top;
/** Distance from a box to a point (0 inside). */
export const distanceTo = (b: Box, x: number, y: number) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));

/** The point where the line from the centre of `b` towards (x, y) leaves `b`. */
export const edgeToward = (b: Box, x: number, y: number) => {
  const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
  const dx = x - cx, dy = y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const t = Math.min(dx ? (b.right - b.left) / 2 / Math.abs(dx) : Infinity, dy ? (b.bottom - b.top) / 2 / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t };
};

/** Whether the segment from (x1, y1) to (x2, y2) passes through box `b` (Liang–Barsky clipping). */
export const segmentHitsBox = (x1: number, y1: number, x2: number, y2: number, b: Box) => {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - b.left], [dx, b.right - x1], [-dy, y1 - b.top], [dy, b.bottom - y1]]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
};
const inBox = (b: Box, x: number, y: number) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
const shrink = (b: Box, d: number): Box => ({ left: b.left + d, top: b.top + d, right: b.right - d, bottom: b.bottom - d });

/**
 * The leader line of a label standing in `box`, to the centre of its part: from the edge of the label towards the part
 * (what the callouts scene draws).
 */
export const leaderOf = (box: Box, part: Box) => {
  const tx = (part.left + part.right) / 2, ty = (part.top + part.bottom) / 2;
  const from = edgeToward(box, tx, ty);
  return { x1: from.x, y1: from.y, x2: tx, y2: ty };
};

/**
 * Places the labels that have a part box, in order. `chips` are the labels' sizes (width, height), `parts` the box of
 * the part each points at (null: not placed here), `picture` the box of the whole drawing, `fixed` the places of the
 * labels that have none. A label stays inside the side margins and above the caption band, keeps clear of the other
 * labels, of its own part and, when there is room, of the picture; it is put at the place nearest to its part. With
 * no room at all it stays where `fallback` has it.
 *
 * Structural guarantee (#173, after the map's `leaderOk`, vietnam/labels.ts): a label's leader line passes through no
 * part it does not point at (`others`: every tagged part of the picture, labelled or not; a part that holds the label's
 * own part is not counted, the line has to cross it), through no other label, and no label stands across a line already
 * drawn. Only when no place keeps the line clear does a place with a crossing line win.
 */
export const placeCallouts = (chips: { w: number; h: number }[], parts: (Box | null)[], picture: Box, fixed: Box[], fallback: Placed[], others: Box[] = []): Placed[] => {
  const taken: Box[] = [...fixed];
  const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const named = parts.filter((b): b is Box => b !== null);
  const obstacles = [...others, ...named];
  return chips.map((c, i) => {
    const part = parts[i];
    if (!part) return fallback[i];
    const cx = (part.left + part.right) / 2, cy = (part.top + part.bottom) / 2;
    // The parts this label's line must not cross: not its own, and not one that holds its own part's centre.
    const avoid = obstacles.filter((o) => o !== part && !inBox(o, cx, cy) && !(o.left === part.left && o.top === part.top && o.right === part.right && o.bottom === part.bottom));
    const leaderClear = (box: Box) => {
      const l = leaderOf(box, part);
      // A line that only grazes a part's edge (a pixel or two of its stroke) does not cross it.
      return !avoid.some((o) => segmentHitsBox(l.x1, l.y1, l.x2, l.y2, shrink(o, 2))) && !taken.some((t) => segmentHitsBox(l.x1, l.y1, l.x2, l.y2, t)) && !lines.some((m) => segmentHitsBox(m.x1, m.y1, m.x2, m.y2, box));
    };
    let best: { x: number; y: number; cost: number } | null = null;
    for (const tier of [0, 1, 2, 3]) {
      for (let x = SIDE + c.w / 2; x <= 1080 - SIDE - c.w / 2; x += STEP) {
        for (let y = TOP + c.h / 2; y <= CAPTION_TOP - 10 - c.h / 2; y += STEP) {
          const box = { left: x - c.w / 2, top: y - c.h / 2, right: x + c.w / 2, bottom: y + c.h / 2 };
          if (taken.some((t) => overlaps(box, t, GAP))) continue;
          if (overlaps(box, part, GAP)) continue;
          // Tiers 0 and 1 keep the leader line clear; 2 and 3 (no such place at all) give that up last.
          if (tier % 2 === 0 && overlaps(box, picture)) continue;
          // Tier 1 (no room outside the picture): inside it, but never over a part that has a label of its own.
          if (tier % 2 === 1 && named.some((p) => overlaps(box, p, 4))) continue;
          if (tier < 2 && !leaderClear(box)) continue;
          // Near its own part, and out of the way of the other parts' best places (a large part's label must not take
          // the spot a small part inside it can only be reached from).
          const crowd = named.reduce((sum, p) => (p === part ? sum : sum + Math.max(0, 300 - distanceTo(box, (p.left + p.right) / 2, (p.top + p.bottom) / 2))), 0);
          const cost = distanceTo(box, cx, cy) + crowd * 0.5 + Math.hypot(x - cx, y - cy) * 0.01;
          if (!best || cost < best.cost) best = { x, y, cost };
        }
      }
      if (best) break;
    }
    if (!best) return fallback[i];
    const placed = { left: best.x - c.w / 2, top: best.y - c.h / 2, right: best.x + c.w / 2, bottom: best.y + c.h / 2 };
    taken.push(placed);
    lines.push(leaderOf(placed, part));
    return { x: best.x, y: best.y };
  });
};
