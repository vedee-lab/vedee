import React, { useContext } from "react";
import { Easing, useCurrentFrame } from "remotion";
import { measureText } from "@remotion/layout-utils";
import { breakLines, fitLongestWord, fitOneLine } from "../fit";
import { SplitTitle, useTitleStyle } from "../gsap/titles";
import { Marked, RING_PAD_X, RING_PAD_Y, roomForMark, type Mark } from "../marks";
import { C, titleFontFamily } from "../theme";
import { CameraContext, ease, tween } from "../timing";
import { ClearingsContext, useTextZone } from "../zones";

/**
 * A full-frame drawing in the scene's 1080×1920 coordinates. `opacity` fades the whole drawing.
 *
 * Fade a drawing with this, never with an `opacity` on an element inside the SVG: Chrome puts an SVG element with
 * opacity that contains another one with opacity (an illustrator's shapes often have their own) on separate
 * compositor layers, and then draws the frame a little differently from one render to the next. CSS opacity on
 * the <svg> itself does not do that. Two drawings that fade separately are two Svgs, in drawing order.
 */
export const Svg: React.FC<{ opacity?: number; children: React.ReactNode }> = ({ opacity = 1, children }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, opacity }}>
    {children}
  </svg>
);

/**
 * The halo of the page colour around large text (structural check "text-halo", law L-005): a stroke of the paper
 * colour around every letter, then glows that fade out to about half a letter's height. A chapter's backdrop drawn
 * behind the text (poles, leaves, a washing line) fades out before it reaches the letters instead of running behind
 * and between them (27/11/2026: seven such notes from the director, Q4, O16).
 */
export const textHalo = (size: number): React.CSSProperties => ({
  WebkitTextStroke: `${Math.max(10, Math.round(size * 0.3))}px ${C.paper}`,
  paintOrder: "stroke fill",
  textShadow: [0.25, 0.45, 0.7, 0.7, 0.7].map((r) => `0 0 ${Math.round(size * r)}px ${C.paper}`).join(", "),
});

/** How far a title's halo reaches beyond the box of its letters, in font sizes: its stroke (0.15) and its glows. */
export const TITLE_HALO = 1;
/** How far beyond the box of the letters the clearing behind a title stays solid, in font sizes: at the sides, and above and below. */
const SOLID_ACROSS = 0.2;
const SOLID_DOWN = 0.75;

export const Title: React.FC<{
  y: number;
  size: number;
  /** Pop-in progress, for the "pop" style. */
  p: number;
  /** Frame of the scene the title starts coming in, for the split styles; without it the title pops. */
  at?: number;
  color?: string;
  children: React.ReactNode;
  weight?: number;
  mark?: Mark;
  /** The text's path in the scene's props ("title"), for the layout probe (data-path). */
  path?: string;
}> = ({ y, size: wanted, p, at, color = C.red, weight = 800, children, mark, path }) => {
  // The project's title style. A marked title keeps popping in whole: the mark is drawn around the whole text.
  const style = useTitleStyle();
  const frame = useCurrentFrame();
  const split = style !== "pop" && at !== undefined && !mark && typeof children === "string";
  // A title may wrap, but no single word may be wider than the 960-wide line. A marked title is one line (the
  // mark is drawn around one box), so all of it has to fit, with room left for the mark.
  const size = typeof children !== "string" ? wanted : mark ? fitOneLine(children, wanted, roomForMark(960, wanted), weight, undefined, titleFontFamily) : fitLongestWord(children, wanted, 960, weight, titleFontFamily);
  // A focus move zooms the scene; the title is scaled back about the same point, so it keeps its place and size
  // while the picture closes in. Without this a 960-wide title runs off both edges and into the chapter label.
  const camera = useContext(CameraContext);
  const zone = useTextZone();
  const clearings = useContext(ClearingsContext);
  // A title with nothing written is not drawn, nor its clearing (check "no-empty-card", structural; ADR 0021).
  if (typeof children === "string" && !children.trim()) return null;
  // Its letters, centred on the 960-wide line: the lines it breaks into, each as wide as measured.
  const lines = typeof children !== "string" ? 1 : mark ? 1 : breakLines(children.normalize("NFC"), size, 960, weight, titleFontFamily).length;
  const widest =
    typeof children !== "string"
      ? 960
      : Math.min(960, Math.max(...(mark ? [children] : breakLines(children.normalize("NFC"), size, 960, weight, titleFontFamily)).map((l) => measureText({ text: l, fontFamily: titleFontFamily, fontSize: size, fontWeight: weight }).width)));
  const textHeight = lines * size * 1.1;
  if (typeof children === "string") {
    // In the scene's coordinates: a title scaled back against a focus move covers less of the scene than it seems.
    const k = 1 / camera.scale;
    const [zx, zy, zw, zh] = [camera.x + (540 - camera.x) * k, camera.y + (y + textHeight / 2 - camera.y) * k, (widest + size * 0.3) * k, (textHeight + size * 0.3) * k];
    // The scene's own picture behind a title (a mountain range, #173) is cut only under the letters and their halo's
    // stroke: a margin around them cut a box of paper out of the picture. Decoration (steam, sparkles) keeps the
    // margin too: it is registered again as a card, which illustrations are not cut for and decoration is (zones.ts).
    zone(zx, zy, zw, zh, false);
    zone(zx, zy, zw, zh, false, size * 0.3 * k, true);
  }
  // A clearing behind the letters: the chapter's backdrop (lamp posts, washing lines, clouds) never runs behind a
  // title, whatever the illustrator drew there (Q trial, rounds 1 to 3: six scenes of one video and the hook of
  // another). The title only registers it: the scene wrapper draws it (Video.tsx) with the video's own paper, under the
  // scene's pictures and lined up with the frame whatever the camera does. Whole pixels: a gradient box at a fractional
  // position rasterised differently between renders.
  // It reaches only as far as the letters' halo (TITLE_HALO): solid over the text and its stroke, fading out over the
  // glows, and it comes in and goes with the letters. A wider clearing took a band of a chapter's mountain range away
  // around a word the moment it appeared (#173).
  const shown = split ? ease(frame, at, 10) : Math.min(1, p * 1.5);
  if (shown > 0) {
    const k = 1 / camera.scale;
    const w = widest + 2 * TITLE_HALO * size;
    const h = textHeight + 2 * TITLE_HALO * size;
    const cx = camera.x + (540 - camera.x) * k;
    const cy = camera.y + (y + textHeight / 2 - camera.y) * k;
    // Solid over the letters and their stroke (0.15 × size), and above and below them as far as their glows are strong;
    // then a fade to the edge of the halo, long at the sides so a line of the backdrop that runs behind the title fades
    // out instead of stopping at an edge.
    const fadeX = Math.round((TITLE_HALO - SOLID_ACROSS) * size * k);
    const fadeY = Math.round((TITLE_HALO - SOLID_DOWN) * size * k);
    clearings?.push({ left: Math.round(cx - (w * k) / 2), top: Math.round(cy - (h * k) / 2), width: Math.round(w * k), height: Math.round(h * k), fadeX, fadeY, shown });
  }
  const text = (
    <div
      data-box="text"
      data-role="title"
      data-path={path ?? mark?.target}
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: y,
        textAlign: "center",
        fontFamily: titleFontFamily,
        fontSize: size,
        fontWeight: weight,
        lineHeight: 1.1,
        color,
        ...textHalo(size),
        ...(split ? {} : { opacity: Math.min(1, p * 1.5), scale: 0.8 + 0.2 * p }),
      }}
    >
      {split && style === "rise-lines" ? (
        <RiseLines lines={breakLines(children.normalize("NFC"), size, 960, weight, titleFontFamily)} at={at} frame={frame} />
      ) : split ? (
        <SplitTitle text={children} at={at} />
      ) : (
        <Marked mark={mark} size={size} stroke={C.red}>
          {children}
        </Marked>
      )}
    </div>
  );
  if (camera.scale === 1) return text;
  return <div style={{ position: "absolute", inset: 0, scale: 1 / camera.scale, transformOrigin: `${camera.x}px ${camera.y}px` }}>{text}</div>;
};

/**
 * A title revealed line by line: each line rises into place from behind its own mask, one after another. The mask
 * reaches 0.25em above and below the line, so stacked Vietnamese diacritics (Ở, Ỗ) and descenders are never cut.
 */
const RiseLines: React.FC<{ lines: string[]; at: number; frame: number }> = ({ lines, at, frame }) => (
  <>
    {lines.map((line, i) => {
      const t = tween(frame, [at + i * 5, at + i * 5 + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
      return (
        <div key={i} style={{ overflow: "hidden", padding: "0.25em 0", margin: "-0.25em 0" }}>
          <div style={{ translate: `0 ${(1 - t) * 140}%` }}>{line}</div>
        </div>
      );
    })}
  </>
);

/** Red rubber-stamp word that slams in. */
export const Stamp: React.FC<{
  x: number;
  y: number;
  word: string;
  at: number;
  size?: number;
  mark?: Mark;
  path?: string;
  /** How far below its centre a ring around the word may reach (the scene's texts below it start there). */
  ringBelow?: number;
}> = ({ x, y, word, at, size: wanted = 150, mark, path, ringBelow = Infinity }) => {
  const frame = useCurrentFrame();
  // One line, inside its card: a longer word is set smaller instead of wrapping.
  // Measured as well, because wide letters can still overflow: the word, its padding (0.56 × size) and its
  // border (20) stay inside the 780-wide card.
  const guess = Math.min(wanted, Math.floor(1080 / Math.max(word.length, 1)));
  // A marked stamp leaves room for the mark inside the card as well.
  const fitted = fitOneLine(word, guess, Math.min(780 - 40 - 20 - guess * 0.56, mark ? roomForMark(740, guess) : Infinity), 800, "4px", titleFontFamily);
  // A ring around the word reaches below it by half its height, about √2 times the word's box and padding (15% more
  // for the hand-drawn wobble), plus what the stamp's 7° tilt lowers its right end by. A tall word (粿條 in a fallback
  // font) crossed the chips under it (e2e, 28/11/2026), so a ringed word is set smaller until the ring clears them.
  const size =
    mark?.style === "circle" && ringBelow < Infinity
      ? (() => {
          const m = measureText({ text: word, fontFamily: titleFontFamily, fontSize: fitted, fontWeight: 800, letterSpacing: "4px" });
          const below =
            ((m.height + 2 * RING_PAD_Y * fitted) * Math.SQRT2 * 1.15) / 2 + ((m.width + 2 * RING_PAD_X * fitted) * Math.SQRT2 * 1.15 * Math.sin((7 * Math.PI) / 180)) / 2 + 0.1 * fitted;
          // Never below 90 px (or the fitted size, if that is smaller): the word stays readable at stamp size.
          return below > ringBelow ? Math.max(Math.min(fitted, 90), Math.floor((fitted * ringBelow) / below)) : fitted;
        })()
      : fitted;
  const zone = useTextZone();
  {
    // The stamp's card, tilted 7°: its box grows by the tilt.
    const m = measureText({ text: word, fontFamily: titleFontFamily, fontSize: size, fontWeight: 800, letterSpacing: "4px" });
    const w = m.width + size * 0.56 + 20;
    const h = m.height + size * 0.1 + 20;
    const tilt = Math.sin((7 * Math.PI) / 180);
    zone(x, y, w + h * tilt, h + w * tilt, frame < at, size * 0.3);
  }
  // A stamp with no word is not drawn (check "no-empty-card", structural; ADR 0021).
  if (frame < at || !word.trim()) return null;
  const p = ease(frame, at, 9);
  return (
    <div
      data-box="text"
      data-role="stamp"
      data-path={path ?? mark?.target}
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
        fontFamily: titleFontFamily,
        fontSize: size,
        fontWeight: 800,
        letterSpacing: 4,
        whiteSpace: "nowrap",
        color: C.red,
        // The card colour at ~82% opacity, so the stamp reads on any palette.
        background: `${C.card}D1`,
      }}
    >
      <Marked mark={mark} size={size} stroke={C.ink}>
        {word}
      </Marked>
    </div>
  );
};

