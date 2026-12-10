// Parts of an illustration that move a little on their own (data-move="bob" or "drift" on a group): a hanging lamp
// swinging in place, steam drifting sideways. Plain JavaScript so that Node and the Remotion bundle run the same code;
// types are in moves.d.mts. Translation only (no rotation, no blur), so a frame stays a pure function of its number
// and the motion is as calm as law L-008 asks.

/** The moves an illustrator may name, with how far (units of the 400-wide box) and how slowly (seconds per cycle) each goes. */
export const MOVES = {
  bob: { axis: "y", amplitude: 5, period: 3 },
  drift: { axis: "x", amplitude: 7, period: 4.5 },
  // sway: a slow rotation about the part's pivot, in degrees (a hanging lamp, a ladle, a leaf); pulse: a gentle
  // swelling about the pivot, as a fraction of its size (a steaming dish, a breathing lid). The pivot is the part's
  // data-pivot="x y" (units of the drawing's box), the centre of a 400-unit box when it has none.
  sway: { axis: "rotate", amplitude: 4, period: 3.5 },
  pulse: { axis: "scale", amplitude: 0.03, period: 2.5 },
};
/** The most parts one drawing may move: a drawing where everything moves reads as restless. */
export const MAX_MOVING_PARTS = 3;

/** Where a part named `kind` is at time `t` seconds; `index` (the part's place in the drawing) puts two of a kind out of step. */
export const moveOffset = (kind, t, index = 0) => {
  const m = MOVES[kind];
  if (!m) return { dx: 0, dy: 0 };
  if (m.axis !== "x" && m.axis !== "y") return { dx: 0, dy: 0 };
  const v = m.amplitude * Math.sin((2 * Math.PI * t) / m.period + index * 1.3);
  return m.axis === "x" ? { dx: v, dy: 0 } : { dx: 0, dy: v };
};

/** The pivot (data-pivot="x y") of a part's tag, [200, 200] when it has none or a malformed one. */
export const pivotOf = (raw) => {
  const n = String(raw ?? "").trim().split(/[\s,]+/).map(Number);
  return n.length === 2 && n.every(Number.isFinite) ? n : [200, 200];
};

/** The SVG transform that puts a part named `kind` where it is at `t` seconds (about `pivot` for sway and pulse). */
export const moveTransform = (kind, t, index = 0, pivot = [200, 200]) => {
  const m = MOVES[kind];
  if (!m) return "";
  const v = m.amplitude * Math.sin((2 * Math.PI * t) / m.period + index * 1.3);
  if (m.axis === "rotate") return `rotate(${v.toFixed(3)} ${pivot[0]} ${pivot[1]})`;
  if (m.axis === "scale") {
    const k = (1 + v).toFixed(4);
    return `translate(${pivot[0]} ${pivot[1]}) scale(${k}) translate(${-pivot[0]} ${-pivot[1]})`;
  }
  const { dx, dy } = moveOffset(kind, t, index);
  return `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`;
};

/** The data-move values of a drawing's markup, in order. */
export const movesIn = (svg) => [...svg.matchAll(/\sdata-move\s*=\s*(["'])(.*?)\1/g)].map((m) => m[2]);

/** Problems with a drawing's data-move tags (a name that is not a move, too many moving parts). */
export const moveProblems = (name, svg) => {
  const found = movesIn(svg);
  const problems = [];
  for (const kind of new Set(found)) if (!(kind in MOVES)) problems.push(`art "${name}": data-move="${kind}" is not one of ${Object.keys(MOVES).join(", ")}`);
  if (found.length > MAX_MOVING_PARTS) problems.push(`art "${name}": ${found.length} parts move; at most ${MAX_MOVING_PARTS} may (data-move)`);
  return problems;
};
