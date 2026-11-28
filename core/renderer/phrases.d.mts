/** Most words a caption phrase holds. */
export const PHRASE_WORDS: number;
/** Whether a phrase may end on this word without reading as cut off. */
export function canEndPhrase(w: string): boolean;
/** Group a take's words into on-screen phrases (see phrases.mjs). */
export function captionPhrases<W extends { w: string }>(words: W[]): W[][];
/** Whether two consecutive words are the syllables of one word (phô mai) and stay together. */
export function bound(a: string, b: string | undefined): boolean;
