import React, { createContext, useContext } from "react";
import { useGsapTimeline } from "@remotion/gsap";
import { gsap } from "./gsap";
import { SplitText } from "gsap/SplitText";
import { useVideoConfig } from "remotion";
import { span } from "../timing";

// How titles come in, split into words or letters with GSAP's SplitText and animated on a paused GSAP timeline that
// Remotion seeks to each frame (@remotion/gsap). This folder is the only place GSAP is used (eslint enforces it).
// Remotion documents its GSAP support as not covering plugins; SplitText was tested to render the same frame
// identically on repeat and in parallel renders, and `npm run test:render` checks that again after any upgrade.

gsap.registerPlugin(SplitText);

/** Title styles (also listed in core/pipeline/scene-catalog.json, with what each feels like). */
export const TITLE_STYLES = ["pop", "rise-words", "rise-lines"] as const;
export type TitleStyle = (typeof TITLE_STYLES)[number];

// "rise-lines" is drawn without GSAP (parts.tsx, RiseLines): SplitText's line detection splits a centred title one
// word per line inside a Remotion render, so the lines are measured with @remotion/layout-utils instead.

/** The project's title style, from its direction (motion.titleStyle); "pop" when it does not say. */
export const TitleStyleContext = createContext<TitleStyle>("pop");
export const useTitleStyle = () => useContext(TitleStyleContext);

const WORD_RISE = 0.45;
const WORD_STAGGER = 0.09;

/**
 * A title's text animated in from frame `at` of the scene, split into words that rise into place one after another
 * (lines still wrap between words). A word keeps its Vietnamese diacritics, in composed (NFC) and decomposed (NFD)
 * text alike; the text is normalised to NFC anyway.
 */
export const SplitTitle: React.FC<{ text: string; at: number }> = ({ text, at }) => {
  const { fps } = useVideoConfig();
  // The timeline below runs WORD_RISE seconds per word, WORD_STAGGER apart: its span, for the layout check.
  span(Math.max(0, at), Math.max(0, at) + Math.ceil((WORD_RISE + WORD_STAGGER * (text.trim().split(/\s+/).length - 1)) * fps));
  const scope = useGsapTimeline<HTMLSpanElement>(
    ({ timeline, scope: el }) => {
      // One style for now (rise-words); letter-by-letter styles were dropped as too busy to read (law L-011).
      const split = SplitText.create(el, { type: "words", aria: "none" });
      timeline.from(split.words, { yPercent: 60, opacity: 0, duration: WORD_RISE, ease: "power3.out", stagger: WORD_STAGGER }, Math.max(0, at) / fps);
    },
    { dependencies: [text, at, fps] },
  );
  return <span ref={scope}>{text.normalize("NFC")}</span>;
};
