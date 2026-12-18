// Where the names of a map's markers go (MapScene.tsx). Pure numbers, no drawing, so a node test can check them
// (core/tests/vietnam-labels.test.mjs). Each name is a chip beside its pin; two pins close together ("Phú Quốc",
// "Phan Thiết", "Cà Ná" on the map of the whole country) used to put their chips on top of each other, with no way to
// move one from the storyboard. Each chip now takes the first free place from a fixed list of candidates, the old place
// (150 px to the left of its pin) first, so a map with no clash comes out exactly as it did.

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** The room a chip takes (as Chip registers it: chrome.tsx), centred at (x, y). */
export const chipBox = (x: number, y: number, text: string, size: number): Box => {
  const half = Math.min(460, (text.length * size * 0.58 + size * 1.2) / 2);
  const w = half * 2 + 16;
  const h = size * 1.44 + 24;
  return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
};

const overlaps = (a: Box, b: Box, gap: number) => a.x0 < b.x1 + gap && a.x1 + gap > b.x0 && a.y0 < b.y1 + gap && a.y1 + gap > b.y0;
const grow = (b: Box, r: number): Box => ({ x0: b.x0 - r, y0: b.y0 - r, x1: b.x1 + r, y1: b.y1 + r });
const around = (x: number, y: number, r: number): Box => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

export type Segment = { x1: number; y1: number; x2: number; y2: number };

/**
 * The line from a pin to its name, or null when the name stands where it always did (no line is drawn). MapScene.tsx
 * draws exactly this and placeMarkerLabels keeps it clear of other names and pins (issue #154): one rule for both.
 */
export const leaderSegment = (pin: { x: number; y: number }, label: { x: number; y: number; moved: boolean }, text: string, size: number): Segment | null => {
  if (!label.moved) return null;
  const b = chipBox(label.x, label.y, text, size);
  return { x1: pin.x, y1: pin.y, x2: Math.min(b.x1 - 8, Math.max(b.x0 + 8, pin.x)), y2: Math.min(b.y1 - 12, Math.max(b.y0 + 12, pin.y)) };
};

/** Does a segment pass through a box (Liang-Barsky)? */
export const segmentHitsBox = (s: Segment, b: Box): boolean => {
  let t0 = 0;
  let t1 = 1;
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  for (const [p, q] of [[-dx, s.x1 - b.x0], [dx, b.x1 - s.x1], [-dy, s.y1 - b.y0], [dy, b.y1 - s.y1]] as [number, number][]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
};

/** Do two segments cross (a touch at an end counts)? */
export const segmentsCross = (a: Segment, b: Segment): boolean => {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const d1 = side(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const d2 = side(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const d3 = side(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const d4 = side(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  return d1 * d2 <= 0 && d3 * d4 <= 0;
};

/** What is land under a picture (place.ts): does a box touch any land, or touch an island. */
export type Terrain = { land: (b: Box) => boolean; island: (b: Box) => boolean; sea: (x: number, y: number) => boolean };

/** The old right edge of the frame names stand in; used only as the last resort past the label margin. */
const WIDE_X1 = 1024;

export type Placed = { x: number; y: number; moved: boolean };

/**
 * A place for each marker's name. `pins` are the markers' pixel positions in the order they appear, `obstacles` are
 * what a name must not cover (the other pins are added here), `frame` is the area every chip stays inside (its sides are LABEL_MARGIN of frame.ts: 56 and 1080 - 100; a test holds the two together).
 * Deterministic: markers are placed in order; a later one gives way to an earlier one.
 */
export const placeMarkerLabels = (
  pins: { x: number; y: number; text: string }[],
  size: number,
  obstacles: Box[],
  frame: Box = { x0: 56, y0: 200, x1: 980, y1: 1190 },
  terrain?: Terrain,
): Placed[] => {
  const pinBoxes = pins.map((p) => around(p.x, p.y, 24));
  const placed: Box[] = [];
  const lines: Segment[] = [];
  return pins.map((p, pi) => {
    const w = chipBox(0, 0, p.text, size);
    const hw = (w.x1 - w.x0) / 2;
    const hh = (w.y1 - w.y0) / 2;
    const gap = 14;
    // Candidates, nearest to the old place first: left of the pin (the old place), right, above, below, the corners,
    // then the same a little farther out.
    // The old place (150 px left of the pin), a little farther out for a long name so that its pin shows whole (the
    // pin's ring is 18 px, and 12 more).
    const cands: [number, number][] = [[p.x - Math.max(150, hw + 30), p.y - 6]];
    for (const far of [0, 1, 2, 3, 4, 5, 6]) {
      const dx = hw + 26 + far * 46;
      const dy = hh + 22 + far * 40;
      cands.push([p.x - dx, p.y - 6], [p.x + dx, p.y - 6], [p.x, p.y - dy], [p.x, p.y + dy], [p.x - dx * 0.7, p.y - dy], [p.x + dx * 0.7, p.y - dy], [p.x - dx * 0.7, p.y + dy], [p.x + dx * 0.7, p.y + dy]);
    }
    // Last resort: rings of places around the pin, so that a name crowded in on every side still finds open sea.
    for (let r = 100; r <= 800; r += 20) {
      for (let k = 0; k < 32; k++) cands.push([p.x + r * Math.cos((k * Math.PI) / 16), p.y + r * Math.sin((k * Math.PI) / 16)]);
    }
    const inside = ([cx, cy]: [number, number]) => cx - hw >= frame.x0 && cx + hw <= frame.x1 && cy - hh >= frame.y0 && cy + hh <= frame.y1;
    // A name never covers a pin, its own or another's, nor an island (a name on Phú Quốc, 29/11/2026). The first place
    // that also stays off the mainland wins (names beside the coast stand on the sea); failing that, one that is only
    // clear of the islands; failing that, the old rules alone.
    const free = ([cx, cy]: [number, number], pinsToo: boolean) => {
      const box = chipBox(cx, cy, p.text, size);
      return !placed.some((b) => overlaps(box, b, gap)) && !obstacles.some((b) => overlaps(box, b, 6)) && (!pinsToo || !pinBoxes.some((b) => overlaps(box, b, 4)));
    };
    // Structural guarantee (issue #154): a line from a pin to its moved name never passes through another name or
    // another pin, two lines never cross, and a name never stands across a line already placed. `leaderSegment` is what MapScene draws.
    const leaderOk = (c: [number, number], noCrossing = true) => {
      const box = grow(chipBox(c[0], c[1], p.text, size), 2);
      if (lines.some((l) => segmentHitsBox(l, box))) return false;
      const moved = c[0] !== oldPlace[0] || c[1] !== oldPlace[1];
      const seg = leaderSegment(p, { x: c[0], y: c[1], moved }, p.text, size);
      return !seg || ((!noCrossing || !lines.some((l) => segmentsCross(l, seg))) && !placed.some((b) => segmentHitsBox(seg, grow(b, 2))) && !pins.some((q, j) => j !== pi && Math.hypot(q.x - p.x, q.y - p.y) >= 36 && segmentHitsBox(seg, around(q.x, q.y, 16))));
    };
    // Names and pins come before lines: only when no place keeps every line clear does a place with a crossing line win.
    const clearOfIslands = (c: [number, number]) => free(c, true) && !(terrain?.island(grow(chipBox(c[0], c[1], p.text, size), 8)) ?? false);
    const hard = (c: [number, number]) => clearOfIslands(c) && leaderOk(c);
    // When no place keeps the lines from crossing, one that still crosses no name or pin comes before one that does.
    const hardCrossing = (c: [number, number]) => clearOfIslands(c) && leaderOk(c, false);
    // The chip clamps itself into the frame; a candidate is tried where it will really be drawn.
    const clamp = ([cx, cy]: [number, number]): [number, number] => [Math.min(frame.x1 - hw, Math.max(frame.x0 + hw, cx)), cy];
    // The right margin (clear of the app's buttons) is kept whenever any place works; only when a crowded corner leaves
    // no place that is clear of islands, pins and lines inside it, the places out to the old edge (1024) come after.
    const clampWide = ([cx, cy]: [number, number]): [number, number] => [Math.min(WIDE_X1 - hw, Math.max(frame.x0 + hw, cx)), cy];
    const insideWide = ([cx, cy]: [number, number]) => cx - hw >= frame.x0 && cx + hw <= Math.max(frame.x1, WIDE_X1) && cy - hh >= frame.y0 && cy + hh <= frame.y1;
    const options = [...cands.map(clamp).filter(inside)];
    for (const c of cands.map(clampWide).filter(insideWide)) if (!options.some((o) => o[0] === c[0] && o[1] === c[1])) options.push(c);
    const oldPlace = clamp(cands[0]);
    // Only a pin on the coast (open sea within a name's width of it) moves its name onto the sea; a pin deep inland
    // keeps its name where it was, so older videos change little.
    const coastal = !!terrain && [0, 1, 2, 3, 4, 5, 6, 7].some((k) => terrain.sea(p.x + 2 * hw * Math.cos((k * Math.PI) / 4), p.y + 2 * hw * Math.sin((k * Math.PI) / 4)));
    const pick =
      (coastal ? options.find((c) => hard(c) && !terrain.land(grow(chipBox(c[0], c[1], p.text, size), 4))) : undefined) ??
      options.find(hard) ??
      options.find(hardCrossing) ??
      options.find(clearOfIslands) ??
      options.find((c) => free(c, true)) ??
      (inside(oldPlace) && free(oldPlace, false) ? oldPlace : undefined) ??
      options[0] ??
      oldPlace;
    placed.push(chipBox(pick[0], pick[1], p.text, size));
    const out = { x: pick[0], y: pick[1], moved: pick[0] !== oldPlace[0] || pick[1] !== oldPlace[1] };
    const seg = leaderSegment(p, out, p.text, size);
    if (seg) lines.push(seg);
    return out;
  });
};
