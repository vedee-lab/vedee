import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { fitLines, fitOneLine } from "./fit";
import { Marked, type Mark } from "./marks";
import { C, fontFamily } from "./theme";
import { ease, pop, useScene, type SWord } from "./timing";

/** Small label chip. Positioned by its centre. `p` is the pop-in progress. */
export const Chip: React.FC<{
  x: number;
  y: number;
  p: number;
  children: React.ReactNode;
  rotate?: number;
  size?: number;
  tone?: "paper" | "red" | "green" | "ink";
  /** Widest the chip may be, padding and border included: its column in a scene that has columns. */
  maxWidth?: number;
  /** A hand-drawn mark on the text. */
  mark?: Mark;
}> = ({ x, y, p, children, rotate = 0, size: wanted = 40, tone = "paper", maxWidth = 968, mark }) => {
  if (p <= 0) return null;
  // One line, never wider than its column nor than the frame minus its side margins (968).
  const size = typeof children === "string" ? fitOneLine(children, wanted, Math.min(maxWidth, 968) - wanted - 8, 600) : wanted;
  // Keep the whole chip inside the side margins, whatever position a scene asked for. The width is an
  // estimate from the text (a chip cannot be measured before it is drawn), on the generous side.
  const half = Math.min(460, (String(children).length * size * 0.58 + size * 1.2) / 2);
  x = Math.min(1080 - 56 - half, Math.max(56 + half, x));
  const bg = { paper: C.card, red: C.red, green: C.green, ink: C.ink }[tone];
  const fg = tone === "paper" ? C.ink : C.card;
  return (
    <div
      data-box="text"
      data-role="label"
      style={{
        position: "absolute",
        left: x,
        top: y,
        translate: "-50% -50%",
        scale: p,
        rotate: `${rotate}deg`,
        opacity: Math.min(1, p * 2),
        background: bg,
        color: fg,
        border: `4px solid ${C.ink}`,
        borderRadius: 14,
        boxShadow: `5px 6px 0 rgba(59,42,29,0.22)`,
        padding: `${size * 0.22}px ${size * 0.5}px`,
        fontFamily,
        fontSize: size,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      <Marked mark={mark} size={size} stroke={tone === "paper" ? C.red : C.ink}>
        {children}
      </Marked>
    </div>
  );
};

export const ChapterChip: React.FC<{ label: string }> = ({ label }) => {
  const frame = useCurrentFrame();
  if (!label) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 80,
        top: 120,
        opacity: ease(frame, 0, 10),
        translate: `${(1 - ease(frame, 0, 10)) * -30}px 0`,
        background: C.ink,
        color: C.paper,
        borderRadius: 10,
        padding: "10px 22px",
        fontFamily,
        fontSize: 32,
        fontWeight: 700,
        letterSpacing: 1,
      }}
    >
      {label}
    </div>
  );
};

export const QuestionPill: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 1470,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          scale: pop(frame, 2, 12),
          display: "flex",
          alignItems: "center",
          gap: 18,
          background: C.card,
          border: `4px solid ${C.ink}`,
          borderRadius: 60,
          padding: "14px 34px 14px 16px",
          boxShadow: `5px 6px 0 rgba(59,42,29,0.22)`,
          fontFamily,
          fontSize: 42,
          fontWeight: 700,
          color: C.ink,
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 27,
            background: C.red,
            color: C.card,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 36,
            fontWeight: 800,
          }}
        >
          ?
        </div>
        {text}
      </div>
    </div>
  );
};

/** Group words into short on-screen phrases: break at punctuation, keep ≤ 6 words. */
const chunkWords = (words: SWord[]) => {
  const clauses: SWord[][] = [];
  let cur: SWord[] = [];
  for (const w of words) {
    cur.push(w);
    if (/[,.?!:;]$/.test(w.w)) {
      clauses.push(cur);
      cur = [];
    }
  }
  if (cur.length) clauses.push(cur);
  // Merge very short clauses ("mẻ,") into a neighbour, unless a sentence ended.
  const merged: SWord[][] = [];
  for (const c of clauses) {
    const prev = merged[merged.length - 1];
    if (prev && prev.length + c.length <= 6 && !/[.?!]$/.test(prev[prev.length - 1].w) && (c.length <= 2 || prev.length <= 2)) {
      prev.push(...c);
    } else {
      merged.push([...c]);
    }
  }
  const chunks: SWord[][] = [];
  for (const c of merged) {
    const parts = Math.ceil(c.length / 6);
    const size = Math.ceil(c.length / parts);
    for (let i = 0; i < c.length; i += size) chunks.push(c.slice(i, i + size));
  }
  return chunks;
};

/** Karaoke caption: the phrase being spoken, with the current word highlighted. */
export const Caption: React.FC<{ mode?: "karaoke" | "phrase" | "off" }> = ({ mode = "karaoke" }) => {
  const frame = useCurrentFrame();
  const { slot } = useScene();
  const chunks = useMemo(() => chunkWords(slot.words), [slot.words]);
  let idx = -1;
  for (let i = 0; i < chunks.length; i++) {
    if (frame >= chunks[i][0].start - 2) idx = i;
  }
  if (idx < 0 || mode === "off") return null;
  const chunk = chunks[idx];
  // Two lines at most in the 900-wide caption band; a phrase that needs more is set smaller.
  const size = fitLines(chunk.map((w) => w.w).join(" "), 62, 900, 2, 700);
  return (
    <div
      style={{
        position: "absolute",
        left: 90,
        right: 90,
        top: 1250,
        height: 170,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          fontFamily,
          fontSize: size,
          fontWeight: 700,
          lineHeight: 1.25,
          textAlign: "center",
          textWrap: "balance",
          color: C.ink,
          translate: `0 ${(1 - ease(frame, chunk[0].start - 2, 6)) * 14}px`,
        }}
      >
        {chunk.map((w, i) => {
          const active = frame >= w.start && frame < (chunk[i + 1]?.start ?? w.end + 6);
          const spoken = mode === "phrase" || frame >= w.start;
          // Karaoke marks the word being spoken; highlighted words stay marked once said.
          const marked = (mode === "karaoke" && active) || (w.highlight && spoken);
          return (
            <span key={i} style={{ color: marked ? C.red : C.ink, opacity: spoken ? 1 : 0.28 }}>
              {w.w}{" "}
            </span>
          );
        })}
      </div>
    </div>
  );
};
