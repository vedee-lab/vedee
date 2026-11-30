export type SizedLabel = { path?: string | null; text?: string; size: number };
/** The group a label belongs to: its path with the side and the index taken out; "" for a label with no path. */
export function labelGroup(path?: string | null): string;
/** Sibling labels (same group, with a path) drawn in sizes more than `epsilon` px apart. */
export function unevenSiblings<T extends SizedLabel>(labels: T[], epsilon?: number): { group: string; small: T; big: T }[];
