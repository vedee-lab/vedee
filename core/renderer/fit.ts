import { fitText, fitTextOnNLines } from "@remotion/layout-utils";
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
): number => {
  if (!text.trim()) return wanted;
  const { fontSize } = fitText({
    text,
    withinWidth: width,
    fontFamily,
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
): number =>
  Math.min(
    wanted,
    ...text.split(/\s+/).map((w) => fitOneLine(w, wanted, width, fontWeight)),
  );
