export const MOVES: Record<string, { axis: "x" | "y"; amplitude: number; period: number }>;
export const MAX_MOVING_PARTS: number;
/** Where a part named `kind` is at time `t` seconds; `index` puts two of a kind out of step. */
export function moveOffset(kind: string, t: number, index?: number): { dx: number; dy: number };
/** The data-move values of a drawing's markup, in order. */
export function movesIn(svg: string): string[];
/** Problems with a drawing's data-move tags. */
export function moveProblems(name: string, svg: string): string[];
