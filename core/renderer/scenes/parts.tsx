import React from "react";
import { useCurrentFrame } from "remotion";
import { C, fontFamily } from "../theme";
import { ease } from "../timing";

export const Svg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    {children}
  </svg>
);

export const Title: React.FC<{ y: number; size: number; p: number; color?: string; children: React.ReactNode; weight?: number }> = ({
  y,
  size,
  p,
  color = C.red,
  weight = 800,
  children,
}) => (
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
      // A halo of the page colour around every letter, so a backdrop drawn behind the title (a string of
      // lanterns, a washing line) stops short of the letters instead of running through them.
      WebkitTextStroke: `${Math.max(6, Math.round(size * 0.14))}px ${C.paper}`,
      paintOrder: "stroke fill",
      textShadow: `0 0 ${Math.round(size * 0.18)}px ${C.paper}`,
      opacity: Math.min(1, p * 1.5),
      scale: 0.8 + 0.2 * p,
    }}
  >
    {children}
  </div>
);

/** Red rubber-stamp word that slams in. */
export const Stamp: React.FC<{ x: number; y: number; word: string; at: number; size?: number }> = ({ x, y, word, at, size: wanted = 150 }) => {
  const frame = useCurrentFrame();
  // One line, inside its card: a longer word is set smaller instead of wrapping.
  const size = Math.min(wanted, Math.floor(1080 / Math.max(word.length, 1)));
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

