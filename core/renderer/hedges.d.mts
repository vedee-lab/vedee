export const HEDGE_TABLE: Record<"measure" | "year" | "statement", string>;
export const HEDGED_VERDICTS: string[];
export function kindOf(text: string): "measure" | "year" | "statement";
export function startsHedged(text: string): boolean;
export function hedgeText(text: string, verdict: string | undefined): string;
export function hedgeStoryboard<S extends { scenes: { props?: unknown }[] }>(storyboard: S, verdicts?: Record<string, string>): S;
