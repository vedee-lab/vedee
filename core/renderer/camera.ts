import laws from "../laws.json";

// The camera has bounds (law L-008, nước mắm hook-s1 29/11/2026: a focus zoom of 1.4 on the right carried the cup of
// the left picture and its label past the frame's edge). A scene says where its named pictures sit at rest, as a pure
// function of its props (the same numbers it places them by); the camera then never zooms or moves so far that any of
// those boxes leaves the safe area. One pass, no measuring: a frame stays a function of its number.

export type Box = { left: number; top: number; right: number; bottom: number };

/** A box of an illustration: the 400×400 square it is drawn in, around (x, y), at `scale`; `pad` for what it does on arrival. */
export const artBox = (x: number, y: number, scale: number, pad = 0): Box => ({ left: x - 200 * scale - pad, top: y - 200 * scale - pad, right: x + 200 * scale + pad, bottom: y + 200 * scale + pad });

/**
 * The box of a title line the camera must keep in view as well as the pictures (hu-tieu c05-s1, 30/11/2026: a clamp that
 * moved the picture up carried it onto the title, which a title keeps in the margins instead of following). Centred at 540;
 * the width is the text's estimate (about 0.6 of the size per character), never wider than the side margins allow.
 */
export const titleBox = (text: string, y: number, size: number): Box => {
  const half = Math.min(540 - 56, (text.length * size * 0.6) / 2);
  return { left: 540 - half, top: y - size * 0.72, right: 540 + half, bottom: y + size * 0.72 };
};

/** Where a picture may be seen whole: a small margin at the frame's sides and top, and above the captions (from 1190, law L-004). */
export const SAFE: Box = { left: 24, top: 24, right: 1056, bottom: 1180 };

/** How far the slow camera moves (push-in, pull-out, drift) may scale a scene: L-008's `cameraScale`, the one number. */
export const CAMERA_SCALE: number = (laws.laws.find((l) => l.group === "calm-motion")?.tolerance as { cameraScale: number } | undefined)?.cameraScale ?? 0.05;

export type View = { s: number; ox: number; oy: number; tx: number; ty: number };

const union = (boxes: readonly Box[]): Box => ({
  left: Math.min(...boxes.map((b) => b.left)),
  top: Math.min(...boxes.map((b) => b.top)),
  right: Math.max(...boxes.map((b) => b.right)),
  bottom: Math.max(...boxes.map((b) => b.bottom)),
});

/** Where the camera puts a coordinate: o + s·(p − o) + t. */
const put = (p: number, o: number, s: number, t: number) => o + s * (p - o) + t;

/**
 * The view the camera may really take when it is asked for `want`: the scale is cut to what fits the union of the boxes
 * into SAFE (never below 1: a scene that already overflows is not shrunk), then the move is shifted the least that
 * puts every box inside. A view that already keeps them inside comes back unchanged. Pure and continuous in `want`,
 * so a move that is cut stays smooth.
 */
export const boundView = (want: View, boxes: readonly Box[] | undefined, safe: Box = SAFE): View => {
  if (!boxes?.length) return want;
  const u = union(boxes);
  const fit = Math.min((safe.right - safe.left) / (u.right - u.left), (safe.bottom - safe.top) / (u.bottom - u.top));
  const s = Math.min(want.s, Math.max(1, fit));
  // The least shift that puts [lo, hi] (scaled about o) inside [sLo, sHi]; none when it really cannot fit (a scene that overflows at rest).
  const shift = (o: number, t: number, lo: number, hi: number, sLo: number, sHi: number) => {
    const min = sLo - put(lo, o, s, 0);
    const max = sHi - put(hi, o, s, 0);
    // When the scale was cut exactly to `fit` the range is one point, and rounding can put min above max by 1e-14: that is
    // still a fit (the view must move there, not stay), so only a gap that is really there means it cannot fit.
    if (min > max + 1e-6) return t;
    return Math.min(max, Math.max(min, t));
  };
  return {
    s,
    ox: want.ox,
    oy: want.oy,
    tx: shift(want.ox, want.tx, u.left, u.right, safe.left, safe.right),
    ty: shift(want.oy, want.ty, u.top, u.bottom, safe.top, safe.bottom),
  };
};
