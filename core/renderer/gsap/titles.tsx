import React, { createContext, useContext } from "react";
import { useGsapTimeline } from "@remotion/gsap";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { useVideoConfig } from "remotion";

// How titles come in, split into words or letters with GSAP's SplitText and animated on a paused GSAP timeline that
// Remotion seeks to each frame (@remotion/gsap). This folder is the only place GSAP is used (eslint enforces it).
// Remotion documents its GSAP support as not covering plugins; SplitText was tested to render the same frame
// identically on repeat and in parallel renders, and `npm run test:render` checks that again after any upgrade.

gsap.registerPlugin(SplitText);

/** Title styles (also listed in scenes/catalog.json, with what each feels like). */
export const TITLE_STYLES = ["pop", "rise-words", "type-chars", "wave"] as const;
export type TitleStyle = (typeof TITLE_STYLES)[number];

/** The project's title style, from its direction (motion.titleStyle); "pop" when it does not say. */
export const TitleStyleContext = createContext<TitleStyle>("pop");
export const useTitleStyle = () => useContext(TitleStyleContext);

/**
 * A title's text animated in from frame `at` of the scene, in one of the split styles. The text is split into words
 * (and letters within words, so lines still wrap between words), and the pieces come in one after another. A letter
 * and its Vietnamese diacritics stay one piece, in composed (NFC) and decomposed (NFD) text alike; the text is
 * normalised to NFC anyway.
 */
export const SplitTitle: React.FC<{ text: string; at: number; style: Exclude<TitleStyle, "pop"> }> = ({ text, at, style }) => {
  const { fps } = useVideoConfig();
  const scope = useGsapTimeline<HTMLSpanElement>(
    ({ timeline, scope: el }) => {
      const split = SplitText.create(el, { type: style === "rise-words" ? "words" : "words,chars", aria: "none" });
      const start = Math.max(0, at) / fps;
      if (style === "rise-words") {
        timeline.from(split.words, { yPercent: 60, opacity: 0, duration: 0.45, ease: "power3.out", stagger: 0.09 }, start);
      } else if (style === "type-chars") {
        timeline.from(split.chars, { opacity: 0, duration: 0.01, ease: "none", stagger: 0.04 }, start);
      } else {
        timeline.from(split.chars, { y: "0.5em", rotation: 10, opacity: 0, duration: 0.4, ease: "back.out(2.2)", stagger: 0.03 }, start);
      }
    },
    { dependencies: [text, at, style, fps] },
  );
  return <span ref={scope}>{text.normalize("NFC")}</span>;
};
