export const HEDGE_TABLE: Record<"measure" | "year", string>;
export const HEDGED_VERDICTS: string[];
export const HEDGES: string[];
export const APPROXIMATORS: string[];
export function isCueKey(k: string): boolean;
export function isArtKey(k: string): boolean;
export const UNITS: string[];
export function hasNumber(text: string): boolean;
export function kindOf(text: string): "measure" | "year" | "statement";
export function startsHedged(text: string): boolean;
export function hedgeText(text: string, verdict: string | undefined): string;
export const UNDRAWN: Record<string, Record<string, string[]>>;
export function isDrawn(type: string | undefined, at: (string | number)[], key: string): boolean;
export function claimedTexts(props: unknown, type?: string): { path: (string | number)[]; text: string; claim: string | undefined }[];
export function hedgeStoryboard<S extends { scenes: { props?: unknown }[] }>(storyboard: S, verdicts?: Record<string, string>): S;
/** Whether a number starts at index `i` of an NFC text: a digit not glued to a letter or digit before it ("B12" is a name). */
export function startsNumber(text: string, i: number): boolean;
