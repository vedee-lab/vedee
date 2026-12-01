import React, { createContext, useContext } from "react";
import { Box, Circle, Highlight, StrikeThrough, Underline } from "@remotion/rough-notation";
import { Easing, useCurrentFrame } from "remotion";
import { C } from "./theme";
import { tween, useScene } from "./timing";

// Hand-drawn marks on a scene's texts: a ring, an underline, a marker stroke, a strike-through or a box,
// drawn when the narration reaches a phrase. The storyboard says which text gets which mark (SceneSpec.marks);
// the scene passes the resolved mark to the Chip, Title or Stamp that draws the text.

/** Mark styles (also listed in core/pipeline/scene-catalog.json, with what each is for). */
export const MARK_STYLES = ["circle", "underline", "highlight", "strike", "box"] as const;
export type MarkStyle = (typeof MARK_STYLES)[number];

/**
 * A mark resolved for one text: its style, the frame of the scene it starts drawing at, its seed, and the text's
 * path in the scene's props ("title", "chips.1.text"), which the layout probe pairs the mark with.
 */
export type Mark = { style: MarkStyle; at: number; seed: number; target: string };

/** How rough the strokes are, from the project's direction (0 = ruler-straight, 3 = scribbled). */
export const MarkContext = createContext({ roughness: 1.5 });

// Frames a mark takes to draw.
const DRAW_FRAMES = 18;
// Opacity of the marker stroke behind a highlighted text, as two hex digits (0x59 ≈ 35%). The direction check
// verifies that ink stays readable on the accent at this strength over the card colour.
export const HIGHLIGHT_ALPHA = "59";
/** Most a highlight's band may stand off its text's box, in px (#173: the test measures 2). */
export const HIGHLIGHT_SLACK = 1;

/**
 * A seed for anything random that must come out the same on every render (a mark's strokes, a scene's scatter):
 * 1–100000, from a string such as the scene id and a part's name ("c03-s1:steam").
 */
export const seedOf = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619);
  return ((h >>> 0) % 100000) + 1;
};

/** A ring's padding around its text, across and up and down, in font sizes. */
export const RING_PAD_X = 0.6;
export const RING_PAD_Y = 0.42;

/**
 * Widest a marked text may be so that the mark stays inside `width`: a ring around a line of text is about √2
 * times as wide as the text plus its padding (0.3 × size on each side). Used for every style, to be safe.
 */
export const roomForMark = (width: number, size: number) => width / 1.42 - 2 * RING_PAD_X * size;

/** Returns a lookup from a text's path in the scene's props ("title", "left.tag", "chips.0.text") to its mark. */
export const useMarks = () => {
  const { slot, cue } = useScene();
  return (target: string): Mark | undefined => {
    const m = slot.spec.marks?.find((x) => x.target === target);
    return m ? { style: m.style, at: cue(m.at, 12), seed: seedOf(`${slot.spec.id}:${target}`), target } : undefined;
  };
};

/**
 * Draws a mark around or behind its children, a single line of text. `size` is the font size, from which the
 * stroke width and padding follow; `stroke` is the colour of rings, lines and boxes.
 */
export const Marked: React.FC<{ mark?: Mark; size: number; stroke: string; children: React.ReactNode }> = ({ mark, size, stroke, children }) => {
  if (!mark) return <>{children}</>;
  // For the layout probe: a mark is measured by its strokes and names the text it is drawn on (data-for, matching
  // that text's data-path). `display: contents` keeps the wrapper out of the layout.
  return (
    <span data-box="mark" data-name={mark.style} data-for={mark.target} style={{ display: "contents" }}>
      <Strokes mark={mark} size={size} stroke={stroke}>
        {children}
      </Strokes>
    </span>
  );
};

const Strokes: React.FC<{ mark: Mark; size: number; stroke: string; children: React.ReactNode }> = ({ mark, size, stroke, children }) => {
  const frame = useCurrentFrame();
  const { roughness } = useContext(MarkContext);
  const progress = tween(frame, [mark.at, mark.at + DRAW_FRAMES], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.33, 0, 0.2, 1),
  });
  const shared = { progress, seed: mark.seed, roughness };
  const strokeWidth = Math.max(5, Math.round(size * 0.1));
  const pad = { left: size * 0.3, right: size * 0.3, top: size * 0.18, bottom: size * 0.18 };
  // A ring is drawn through the corners of its padded box, so that box must hold a chip's own padding and border
  // (0.5 × size across, 0.22 × size and 4 px up and down): with less the ring cut through the chip's edge (Q trial,
  // round 2: two short chips). ringHalf (chrome.tsx), roomForMark and the stamp count it.
  const ringPad = { left: size * RING_PAD_X, right: size * RING_PAD_X, top: size * RING_PAD_Y, bottom: size * RING_PAD_Y };
  switch (mark.style) {
    case "circle":
      return (
        <Circle {...shared} color={stroke} strokeWidth={strokeWidth} padding={ringPad} iterations={2}>
          {children}
        </Circle>
      );
    case "underline":
      return (
        // Below the box, clear of the dots under the letters (dấu nặng: "chạy bộ"), which reach about 0.06 em below a
        // box of line height 1.1: an underline across them read "Gà chạy bộ" as "Gà chay bô".
        <Underline {...shared} color={stroke} strokeWidth={strokeWidth} padding={{ top: size * 0.12 + strokeWidth / 2 }} iterations={2}>
          {children}
        </Underline>
      );
    case "strike":
      return (
        <StrikeThrough {...shared} color={stroke} strokeWidth={strokeWidth} iterations={2}>
          {children}
        </StrikeThrough>
      );
    case "box":
      return (
        <Box {...shared} color={stroke} strokeWidth={strokeWidth} padding={pad} iterations={2}>
          {children}
        </Box>
      );
    case "highlight":
      // A marker stroke as thick as the text's box, so any wander of its line moves the whole band off the words: it
      // sat visibly off a long label (#173). No bowing, and the line's random offset is kept so that the band stays
      // within HIGHLIGHT_SLACK px of the text's box at any roughness (roughjs moves a point by at most offset × roughness).
      return (
        <Highlight {...shared} bowing={0} maxRandomnessOffset={HIGHLIGHT_SLACK / Math.max(roughness, 1)} color={`${C.red}${HIGHLIGHT_ALPHA}`} iterations={2}>
          {children}
        </Highlight>
      );
    default:
      return <>{children}</>;
  }
};
