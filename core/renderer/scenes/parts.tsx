import React from "react";
import { useCurrentFrame } from "remotion";
import { fitLongestWord, fitOneLine } from "../fit";
import { C, fontFamily } from "../theme";
import { ease } from "../timing";

export const Svg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    {children}
  </svg>
);

export const Title: React.FC<{ y: number; size: number; p: number; color?: string; children: React.ReactNode; weight?: number }> = ({
  y,
  size: wanted,
  p,
  color = C.red,
  weight = 800,
  children,
}) => {
  // A title may wrap, but no single word may be wider than the 960-wide line.
  const size = typeof children === "string" ? fitLongestWord(children, wanted, 960, weight) : wanted;
  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: y,
        textAlign: "center",
        fontFamily,
        fontSize: size,
        fontWeight: weight,
        lineHeight: 1.1,
        color,
        opacity: Math.min(1, p * 1.5),
        scale: 0.8 + 0.2 * p,
      }}
    >
      {children}
    </div>
  );
};

/** Red rubber-stamp word that slams in. */
export const Stamp: React.FC<{ x: number; y: number; word: string; at: number; size?: number }> = ({ x, y, word, at, size: wanted = 150 }) => {
  const frame = useCurrentFrame();
  // One line, inside its card: a longer word is set smaller instead of wrapping.
  // Measured as well, because wide letters can still overflow: the word, its padding (0.56 × size) and its
  // border (20) stay inside the 780-wide card.
  const guess = Math.min(wanted, Math.floor(1080 / Math.max(word.length, 1)));
  const size = fitOneLine(word, guess, 780 - 40 - 20 - guess * 0.56, 800, "4px");
  if (frame < at) return null;
  const p = ease(frame, at, 9);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        translate: "-50% -50%",
        rotate: "-7deg",
        scale: 2.4 - 1.4 * p,
        opacity: p,
        border: `10px solid ${C.red}`,
        borderRadius: 22,
        padding: `${size * 0.05}px ${size * 0.28}px`,
        fontFamily,
        fontSize: size,
        fontWeight: 800,
        letterSpacing: 4,
        whiteSpace: "nowrap",
        color: C.red,
        // The card colour at ~82% opacity, so the stamp reads on any palette.
        background: `${C.card}D1`,
      }}
    >
      {word}
    </div>
  );
};

