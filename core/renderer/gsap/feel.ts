import { gsap } from "gsap";
import { CustomBounce } from "gsap/CustomBounce";
import { CustomEase } from "gsap/CustomEase";
import { Easing } from "remotion";

// The feel of a video's movement: how labels, stamps, illustrations and popping titles arrive. Each feel is an ease
// curve made with GSAP's CustomEase / CustomBounce plus a length. The curves are used as plain functions in
// Remotion's interpolate() (timing.ts, pop()): a pure function of progress, no GSAP timeline involved, so frames
// stay a pure function of the frame number.

gsap.registerPlugin(CustomEase, CustomBounce);

/** Feels (also listed in scenes/catalog.json, with what each suits). */
export const FEELS = ["smooth", "bouncy", "wobbly", "snappy", "soft"] as const;
export type Feel = (typeof FEELS)[number];

type FeelDef = { ease: (p: number) => number; frames: number };

let defs: Record<Feel, FeelDef> | null = null;
// Made on first use, in the browser, where the curves are parsed once.
const make = (): Record<Feel, FeelDef> => ({
  // The original pop, kept exactly as it was so videos made before feels render the same: a quick overshoot.
  smooth: { ease: Easing.bezier(0.34, 1.56, 0.64, 1), frames: 12 },
  // Lands and bounces twice, like something dropped onto the page.
  bouncy: { ease: CustomBounce.create("vedee-bouncy", { strength: 0.45 }), frames: 20 },
  // Overshoots, swings back past the mark and settles: a hand-drawn wobble.
  wobbly: { ease: CustomEase.create("vedee-wobbly", "M0,0 C0.18,0 0.2,1.32 0.38,1.28 0.52,1.24 0.56,0.86 0.68,0.9 0.78,0.93 0.84,1.04 1,1"), frames: 22 },
  // Fast and exact: arrives at once with no overshoot.
  snappy: { ease: CustomEase.create("vedee-snappy", "M0,0 C0.08,0.82 0.18,1 1,1"), frames: 8 },
  // Slow and gentle, no overshoot.
  soft: { ease: CustomEase.create("vedee-soft", "M0,0 C0.4,0 0.25,1 1,1"), frames: 18 },
});

/** The ease curve and length of a feel. */
export const feelOf = (feel: Feel): FeelDef => {
  defs ??= make();
  return defs[feel] ?? defs.smooth;
};
