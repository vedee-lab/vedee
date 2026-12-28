import React, { useContext, useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { FRAME, LABEL_MARGIN, LABEL_MAX_WIDTH } from "./frame";
import { fitLines, fitOneLine } from "./fit";
import { Marked, RING_PAD_X, roomForMark, type Mark } from "./marks";
import { bound, captionPhrases } from "./phrases.mjs";
import { C, fontFamily } from "./theme";
import { HELD_CAPTION, CameraContext, ease, pop, useScene } from "./timing";
import { useTextZone } from "./zones";

// A ring drawn around a chip's text keeps this far from the frame's edges: the safe area (frame.ts, 60) and the room
// its hand-drawn wobble takes (at 24 the ring reached x 1020 to 1044 of 1080).
const RING_EDGE = 72;

/** True for text with nothing to read (an empty string, only spaces); other content (an element) counts as something. */
export const isBlank = (content: React.ReactNode) => content === undefined || content === null || content === false || (typeof content === "string" && !content.trim());

/**
 * The font size at which a chip's text fits on one line in its column (padding and border included), and, when it
 * is to be ringed, at which the ring (about √2 times the text plus its padding) fits inside the frame and inside its
 * column (the ring of the right note of a balance ran over the left note).
 */
const chipFit = (text: string, wanted: number, maxWidth: number, ringed = false) =>
  Math.min(
    fitOneLine(text, wanted, Math.min(maxWidth, LABEL_MAX_WIDTH) - wanted - 8, 600),
    ringed ? fitOneLine(text, wanted, roomForMark(Math.min(FRAME.width - RING_EDGE - LABEL_MARGIN.right - 0.3 * wanted, maxWidth), wanted), 600) : wanted,
  );

/**
 * Half the width of the ring around a chip's text of `chars` characters at `size` (estimate, generous): the ellipse
 * around the text and its padding, 15% more for the hand-drawn wobble (measured 8% on c03-s1), and the stroke.
 */
const ringHalf = (chars: number, size: number) => ((chars * size * 0.58 + 2 * RING_PAD_X * size) * Math.SQRT2 * 1.15) / 2 + Math.max(5, size * 0.1);

/**
 * One font size for sibling chips (the two sides of a comparison, a lineup's labels, a picture's callouts): the size
 * at which the longest of them still fits, so that one long label does not leave its siblings looking louder.
 */
export const siblingSize = (texts: (string | undefined)[], wanted: number, maxWidth = LABEL_MAX_WIDTH, marks: (Mark | undefined)[] = []) =>
  Math.min(wanted, ...texts.map((t, i) => (t ? chipFit(t, wanted, maxWidth, marks[i]?.style === "circle") : wanted)));

/** A chip's box (width and height, border included) from its text and size: an estimate on the generous side, as a chip cannot be measured before it is drawn. */
export const chipExtent = (text: string, size: number) => ({ w: Math.min(LABEL_MAX_WIDTH - 8, text.length * size * 0.58 + size * 1.2) + 8, h: size * 1.44 + 24 });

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
  /** The text's path in the scene's props ("chips.1.text"), for the layout probe (data-path). */
  path?: string;
}> = ({ x, y, p, children, rotate = 0, size: wanted = 40, tone = "paper", maxWidth = LABEL_MAX_WIDTH, mark, path }) => {
  const zone = useTextZone();
  // One line, never wider than its column nor than the frame minus its side margins (LABEL_MARGIN).
  const ringed = mark?.style === "circle";
  const size = typeof children === "string" ? chipFit(children, wanted, maxWidth, ringed) : wanted;
  // Keep the whole chip inside the side margins, whatever position a scene asked for, and a ring around its text
  // inside the frame (a ring cut off at the right edge). The widths are estimates
  // from the text (a chip cannot be measured before it is drawn), on the generous side.
  const chars = String(children).length;
  const half = (chipExtent(String(children), size).w - 8) / 2;
  // A focus move (the camera closing in on one point) carries the scene's pictures out past the frame's edges; a label
  // follows its picture to where the camera puts it but keeps its size and stays inside the margins, like a title does
  // (at zoom 1.4 on the right the left labels stood at x < 0). Inside the counter-scaled wrapper below,
  // x and y are positions on the screen.
  const camera = useContext(CameraContext);
  const k = camera.scale;
  if (k !== 1) {
    x = camera.x + (x - camera.x) * k;
    // ... and above the captions (the band from 1190 down, law L-004), which a zoom would push it into.
    y = Math.min(camera.y + (y - camera.y) * k, 1180 - (size * 1.44 + 24) / 2);
  }
  x = Math.min(FRAME.width - LABEL_MARGIN.right - half, Math.max(LABEL_MARGIN.left + half, x));
  if (ringed) {
    const ring = Math.min((FRAME.width - RING_EDGE - LABEL_MARGIN.right) / 2, ringHalf(chars, size));
    x = Math.min(FRAME.width - LABEL_MARGIN.right - ring, Math.max(RING_EDGE + ring, x));
  }
  // Registered before it appears, so decoration placed earlier does not sit where it will pop in; but only a label
  // that shows keeps steam off it, and illustrations are not cut for a card, which hides them anyway
  // (a hole around a label cut the border of a speech bubble next to it).
  const zx = k === 1 ? x : camera.x + (x - camera.x) / k;
  const zy = k === 1 ? y : camera.y + (y - camera.y) / k;
  zone(zx, zy, (half * 2 + 16) / k, (size * 1.44 + 24) / k, p <= 0 || isBlank(children), (size * 0.3) / k, true);
  // A card with nothing written on it is never drawn (check "no-empty-card", structural; ADR 0021).
  if (p <= 0 || isBlank(children)) return null;
  const bg = { paper: C.card, red: C.red, green: C.green, ink: C.ink }[tone];
  const fg = tone === "paper" ? C.ink : C.card;
  const chip = (
    <div
      data-box="text"
      data-role="label"
      data-path={path ?? mark?.target}
      style={{
        position: "absolute",
        left: x,
        top: y,
        translate: "-50% -50%",
        // Grows only the last 15% into place: popping up from a dot reads as a jump (law L-008; Q trial,
        // round 2). The fade carries the arrival.
        scale: 0.85 + 0.15 * Math.min(1, p),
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
  if (k === 1) return chip;
  return <div style={{ position: "absolute", inset: 0, scale: 1 / k, transformOrigin: `${camera.x}px ${camera.y}px` }}>{chip}</div>;
};

/** The chapter's name. On the open stage it is written on the picture, without a card (ADR 0036). */
export const ChapterChip: React.FC<{ label: string; bare?: boolean }> = ({ label, bare = false }) => {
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
        ...(bare ? { color: C.ink } : { background: C.ink, color: C.paper, borderRadius: 10, padding: "10px 22px" }),
        fontFamily,
        fontSize: bare ? 34 : 32,
        fontWeight: 700,
        letterSpacing: 1,
      }}
    >
      {label}
    </div>
  );
};

/** The question pill's side margins and what its icon, gaps, padding and border take of its width (82 + 34 + 16 + 8 + slack). */
const PILL_MARGIN = 56;
const PILL_CHROME = 54 + 18 + 16 + 34 + 8 + 12;

export const QuestionPill: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  // One line, always: a long question is set smaller until it fits between the side margins (a channel's pill wrapped
  // onto two lines and ran to the left edge, 9/12/2026; check "pill-one-line", structural, held by npm run test:render).
  const size = fitOneLine(text, 42, 1080 - 2 * PILL_MARGIN - PILL_CHROME, 700);
  if (isBlank(text)) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: PILL_MARGIN,
        right: PILL_MARGIN,
        top: 1470,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        data-pill="question"
        style={{
          // A fade, never a growth from small (law L-008; Q trial, round 3).
          opacity: pop(frame, 2, 12),
          display: "flex",
          alignItems: "center",
          gap: 18,
          flex: "none",
          whiteSpace: "nowrap",
          background: C.card,
          border: `4px solid ${C.ink}`,
          borderRadius: 60,
          padding: "14px 34px 14px 16px",
          boxShadow: `5px 6px 0 rgba(59,42,29,0.22)`,
          fontFamily,
          fontSize: size,
          fontWeight: 700,
          color: C.ink,
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            flex: "none",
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

/**
 * What the captions stand on where a scene's picture fills the frame (open-stage, ADR 0036): no box. The rows they are
 * in fall into shade, the video's own paper, with soft edges: on the dark ground of a place it cannot be seen, and a
 * bright thing that reaches down there (a flame, a pan in close-up) is dimmed enough for the words to keep their
 * contrast (law L-004). It is there for the whole scene, so nothing flickers with the phrases.
 */
export const CAPTION_SHADE = { from: 1330, solid: 1378, until: 1530, to: 1590, opacity: 0.88 };
export const CaptionShade: React.FC = () => {
  const { from, solid, until, to, opacity } = CAPTION_SHADE;
  const h = to - from;
  const mask = `linear-gradient(to bottom, transparent 0px, #000 ${solid - from}px, #000 ${until - from}px, transparent ${h}px)`;
  return <div style={{ position: "absolute", left: 0, top: from, width: FRAME.width, height: h, background: C.paper, opacity, maskImage: mask, WebkitMaskImage: mask }} />;
};
/** Where a caption's two lines stand: on the open stage lower, so that the picture has the frame down to there. */
const CAPTION_TOP = { band: 1250, stage: 1369 };

/** Karaoke caption: the phrase being spoken, with the current word highlighted. */
export const Caption: React.FC<{ mode?: "karaoke" | "phrase" | "off"; low?: boolean }> = ({ mode = "karaoke", low = false }) => {
  const frame = useCurrentFrame();
  const { slot } = useScene();
  const chunks = useMemo(() => captionPhrases(slot.words), [slot.words]);
  let idx = -1;
  for (let i = 0; i < chunks.length; i++) {
    if (frame >= chunks[i][0].start - 2) idx = i;
  }
  if (mode === "off") return null;
  if (idx < 0) return null;
  const chunk = chunks[idx];
  // In a held silence the last phrase leaves a moment after it is said: what goes on there is not what the voice said.
  if (slot.hold && idx === chunks.length - 1 && frame > chunk[chunk.length - 1].end + HELD_CAPTION) return null;
  // Two lines at most in the 900-wide caption band; a phrase that needs more is set smaller.
  const size = fitLines(chunk.map((w) => w.w).join(" "), 62, 900, 2, 700);
  return (
    <div
      style={{
        position: "absolute",
        left: 90,
        right: 90,
        top: low ? CAPTION_TOP.stage : CAPTION_TOP.band,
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
          // The syllables of one word are drawn in one nowrap box: a line never breaks between them.
          if (i > 0 && bound(chunk[i - 1].w, w.w)) return null;
          let end = i;
          while (bound(chunk[end].w, chunk[end + 1]?.w)) end++;
          const word = (j: number) => {
            const x = chunk[j];
            const active = frame >= x.start && frame < (chunk[j + 1]?.start ?? x.end + 6);
            const spoken = mode === "phrase" || frame >= x.start;
            // Karaoke marks the word being spoken; highlighted words stay marked once said.
            const marked = (mode === "karaoke" && active) || (x.highlight && spoken);
            return (
              <span key={j} style={{ color: marked ? C.red : C.ink, opacity: spoken ? 1 : 0.28 }}>
                {x.w}
                {j < end ? " " : ""}
              </span>
            );
          };
          const parts = Array.from({ length: end - i + 1 }, (_, k) => word(i + k));
          return end === i ? (
            <React.Fragment key={i}>
              {parts}{" "}
            </React.Fragment>
          ) : (
            <React.Fragment key={i}>
              <span style={{ whiteSpace: "nowrap" }}>{parts}</span>{" "}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
