import { fitText, fitTextOnNLines, measureText } from "@remotion/layout-utils";
import { fontFamily } from "./theme";

// Text that would not fit its box is set smaller; text that fits keeps the size it was given. Measurements use
// the channel font, which has loaded by the time anything is drawn (useFontReady in Video.tsx).

/** The size at which `text` stays on one line within `width`, never above `wanted`. */
export const fitOneLine = (
  text: string,
  wanted: number,
  width: number,
  fontWeight: number,
  letterSpacing?: string,
  family: string = fontFamily,
): number => {
  if (!text.trim()) return wanted;
  const { fontSize } = fitText({
    text,
    withinWidth: width,
    fontFamily: family,
    fontWeight,
    letterSpacing,
  });
  return Math.min(wanted, Math.floor(fontSize));
};

/** The size at which `text` wraps into at most `lines` lines within `width`, never above `wanted`. */
export const fitLines = (
  text: string,
  wanted: number,
  width: number,
  lines: number,
  fontWeight: number,
): number => {
  if (!text.trim()) return wanted;
  const { fontSize } = fitTextOnNLines({
    text,
    maxLines: lines,
    maxBoxWidth: width,
    fontFamily,
    fontWeight,
    maxFontSize: wanted,
  });
  return Math.min(wanted, Math.floor(fontSize));
};

/** The size at which the longest word of a wrapping text still fits on a line of `width`. */
export const fitLongestWord = (
  text: string,
  wanted: number,
  width: number,
  fontWeight: number,
  family: string = fontFamily,
): number =>
  Math.min(
    wanted,
    ...text.split(/\s+/).map((w) => fitOneLine(w, wanted, width, fontWeight, undefined, family)),
  );

/**
 * The lines a text wraps into at `size` within `width`, breaking between words as the browser would. Used where
 * each line is drawn as its own block (a title revealed line by line), so the lines shown are the lines measured.
 */
export const breakLines = (text: string, size: number, width: number, fontWeight: number, family: string = fontFamily): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && measureText({ text: candidate, fontFamily: family, fontSize: size, fontWeight }).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
};
