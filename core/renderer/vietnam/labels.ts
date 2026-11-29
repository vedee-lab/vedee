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

/** What is land under a picture (place.ts): does a box touch any land, or touch an island. */
export type Terrain = { land: (b: Box) => boolean; island: (b: Box) => boolean; sea: (x: number, y: number) => boolean };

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
  terrain?: Terrain,
): Placed[] => {
  const pinBoxes = pins.map((p) => around(p.x, p.y, 24));
  const placed: Box[] = [];
  return pins.map((p) => {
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
    const hard = (c: [number, number]) => free(c, true) && !(terrain?.island(grow(chipBox(c[0], c[1], p.text, size), 8)) ?? false);
    // The chip clamps itself into the frame; a candidate is tried where it will really be drawn.
    const clamp = ([cx, cy]: [number, number]): [number, number] => [Math.min(frame.x1 - hw, Math.max(frame.x0 + hw, cx)), cy];
    const options = cands.map(clamp).filter(inside);
    const oldPlace = clamp(cands[0]);
    // Only a pin on the coast (open sea within a name's width of it) moves its name onto the sea; a pin deep inland
    // keeps its name where it was, so older videos change little.
    const coastal = !!terrain && [0, 1, 2, 3, 4, 5, 6, 7].some((k) => terrain.sea(p.x + 2 * hw * Math.cos((k * Math.PI) / 4), p.y + 2 * hw * Math.sin((k * Math.PI) / 4)));
    const pick =
      (coastal ? options.find((c) => hard(c) && !terrain.land(grow(chipBox(c[0], c[1], p.text, size), 4))) : undefined) ??
      options.find(hard) ??
      (inside(oldPlace) && free(oldPlace, false) ? oldPlace : options.find((c) => free(c, true))) ??
      options[0] ??
      oldPlace;
    placed.push(chipBox(pick[0], pick[1], p.text, size));
    return { x: pick[0], y: pick[1], moved: pick[0] !== oldPlace[0] || pick[1] !== oldPlace[1] };
  });
};
