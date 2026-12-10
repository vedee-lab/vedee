export const MOVES: Record<string, { axis: "x" | "y" | "rotate" | "scale"; amplitude: number; period: number }>;
export const MAX_MOVING_PARTS: number;
/** Where a part named `kind` is at time `t` seconds; `index` puts two of a kind out of step. */
export function moveOffset(kind: string, t: number, index?: number): { dx: number; dy: number };
/** The data-move values of a drawing's markup, in order. */
export function movesIn(svg: string): string[];
/** Problems with a drawing's data-move tags. */
export function moveProblems(name: string, svg: string): string[];
/** The pivot of a data-pivot value, [200, 200] when absent or malformed. */
export function pivotOf(raw: string | null | undefined): number[];
/** The SVG transform that puts a part named `kind` where it is at `t` seconds. */
export function moveTransform(kind: string, t: number, index?: number, pivot?: number[]): string;
export const FLIP: { minSeconds: number; maxSeconds: number; maxGroups: number };
/** Which of `n` frames of a flip group is showing at `t` seconds. */
export function flipIndex(seconds: number, n: number, t: number): number;
/** The data-flip values of a drawing's markup. */
export function flipsIn(svg: string): string[];
