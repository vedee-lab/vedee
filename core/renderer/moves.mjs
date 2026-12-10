// Parts of an illustration that move a little on their own (data-move="bob" or "drift" on a group): a hanging lamp
// swinging in place, steam drifting sideways. Plain JavaScript so that Node and the Remotion bundle run the same code;
// types are in moves.d.mts. Translation only (no rotation, no blur), so a frame stays a pure function of its number
// and the motion is as calm as law L-008 asks.

/** The moves an illustrator may name, with how far (units of the 400-wide box) and how slowly (seconds per cycle) each goes. */
export const MOVES = {
  bob: { axis: "y", amplitude: 5, period: 3 },
  drift: { axis: "x", amplitude: 7, period: 4.5 },
};
/** The most parts one drawing may move: a drawing where everything moves reads as restless. */
export const MAX_MOVING_PARTS = 3;

/** Where a part named `kind` is at time `t` seconds; `index` (the part's place in the drawing) puts two of a kind out of step. */
export const moveOffset = (kind, t, index = 0) => {
  const m = MOVES[kind];
  if (!m) return { dx: 0, dy: 0 };
  const v = m.amplitude * Math.sin((2 * Math.PI * t) / m.period + index * 1.3);
  return m.axis === "x" ? { dx: v, dy: 0 } : { dx: 0, dy: v };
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
