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
const around = (x: number, y: number, r: number): Box => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

export type Placed = { x: number; y: number; moved: boolean };

/**
 * A place for each marker's name. `pins` are the markers' pixel positions in the order they appear, `obstacles` are
 * what a name must not cover (the other pins are added here), `frame` is the area every chip stays inside.
 * Deterministic: markers are placed in order; a later one gives way to an earlier one.
 */
export const placeMarkerLabels = (
  pins: { x: number; y: number; text: string }[],
  size: number,
  obstacles: Box[],
  frame: Box = { x0: 56, y0: 200, x1: 1024, y1: 1190 },
): Placed[] => {
  const pinBoxes = pins.map((p) => around(p.x, p.y, 24));
  const placed: Box[] = [];
  return pins.map((p, i) => {
    const w = chipBox(0, 0, p.text, size);
    const hw = (w.x1 - w.x0) / 2;
    const hh = (w.y1 - w.y0) / 2;
    const gap = 14;
    // Candidates, nearest to the old place first: left of the pin (the old place), right, above, below, the corners,
    // then the same a little farther out.
    // The old place (150 px left of the pin), a little farther out for a long name so that its pin shows whole (the
    // pin's ring is 18 px, and 12 more).
    const cands: [number, number][] = [[p.x - Math.max(150, hw + 30), p.y - 6]];
    for (const far of [0, 1, 2]) {
      const dx = hw + 26 + far * 46;
      const dy = hh + 22 + far * 40;
      cands.push([p.x - dx, p.y - 6], [p.x + dx, p.y - 6], [p.x, p.y - dy], [p.x, p.y + dy], [p.x - dx * 0.7, p.y - dy], [p.x + dx * 0.7, p.y - dy], [p.x - dx * 0.7, p.y + dy], [p.x + dx * 0.7, p.y + dy]);
    }
    const inside = ([cx, cy]: [number, number]) => cx - hw >= frame.x0 && cx + hw <= frame.x1 && cy - hh >= frame.y0 && cy + hh <= frame.y1;
    // The old place is judged without regard to the name's own pin: the chip is drawn over the pin, as it always was, so
    // a name with room keeps its place; any other candidate must also stay clear of its own pin.
    const free = ([cx, cy]: [number, number], own: boolean) => {
      const box = chipBox(cx, cy, p.text, size);
      return !placed.some((b) => overlaps(box, b, gap)) && !obstacles.some((b) => overlaps(box, b, 6)) && !pinBoxes.some((b, j) => j !== i && overlaps(box, b, 4)) && (!own || !overlaps(box, pinBoxes[i], 4));
    };
    // The chip clamps itself into the frame; a candidate is tried where it will really be drawn.
    const clamp = ([cx, cy]: [number, number]): [number, number] => [Math.min(frame.x1 - hw, Math.max(frame.x0 + hw, cx)), cy];
    const options = cands.map(clamp).filter(inside);
    const oldPlace = clamp(cands[0]);
    // When no candidate is free the first one stays (it may still cover something: a map with too many names close
    // together is caught by the layout check, L-015).
    const pick = (inside(oldPlace) && free(oldPlace, false) ? oldPlace : options.find((c) => free(c, true))) ?? options[0] ?? oldPlace;
    placed.push(chipBox(pick[0], pick[1], p.text, size));
    return { x: pick[0], y: pick[1], moved: pick[0] !== oldPlace[0] || pick[1] !== oldPlace[1] };
  });
};
