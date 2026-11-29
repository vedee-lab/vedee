// Where the label of a callouts scene goes when it points at a named part of the picture (the storyboard says
// WHAT it points at, the renderer decides WHERE): in free space outside the picture, as near as it can be to the
// part, with a leader line to it (nước mắm c03-s1: "thanh chốt" stood at the lower left, away from the pin inside the
// vat; c05-s1: "Lỗ lù" far from the tap). Pure: the same boxes always give the same places.

export type Box = { left: number; top: number; right: number; bottom: number };
export type Placed = { x: number; y: number };

/** The caption band starts here (law L-009); labels stay above it. */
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

/**
 * Places the labels that have a part box, in order. `chips` are the labels' sizes (width, height), `parts` the box of
 * the part each points at (null: not placed here), `picture` the box of the whole drawing, `fixed` the places of the
 * labels that have none. A label stays inside the side margins and above the caption band, keeps clear of the other
 * labels, of its own part and, when there is room, of the picture; it is put at the place nearest to its part. With
 * no room at all it stays where `fallback` has it.
 */
export const placeCallouts = (chips: { w: number; h: number }[], parts: (Box | null)[], picture: Box, fixed: Box[], fallback: Placed[]): Placed[] => {
  const taken: Box[] = [...fixed];
  const named = parts.filter((b): b is Box => b !== null);
  return chips.map((c, i) => {
    const part = parts[i];
    if (!part) return fallback[i];
    const cx = (part.left + part.right) / 2, cy = (part.top + part.bottom) / 2;
    let best: { x: number; y: number; cost: number } | null = null;
    for (const tier of [0, 1]) {
      for (let x = SIDE + c.w / 2; x <= 1080 - SIDE - c.w / 2; x += STEP) {
        for (let y = TOP + c.h / 2; y <= CAPTION_TOP - 10 - c.h / 2; y += STEP) {
          const box = { left: x - c.w / 2, top: y - c.h / 2, right: x + c.w / 2, bottom: y + c.h / 2 };
          if (taken.some((t) => overlaps(box, t, GAP))) continue;
          if (overlaps(box, part, GAP)) continue;
          if (tier === 0 && overlaps(box, picture)) continue;
          // Tier 1 (no room outside the picture): inside it, but never over a part that has a label of its own.
          if (tier === 1 && named.some((p) => overlaps(box, p, 4))) continue;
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
    taken.push({ left: best.x - c.w / 2, top: best.y - c.h / 2, right: best.x + c.w / 2, bottom: best.y + c.h / 2 });
    return { x: best.x, y: best.y };
  });
};
