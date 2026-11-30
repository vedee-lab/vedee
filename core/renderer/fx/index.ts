// The motion library (stage D): pure math in motion.ts, small components beside it, and one registry of the presets.
export * from "./motion";
export { Steam, Smoke, Sparkle } from "./ambient";
export { DepthTint, useDepthTint } from "./depth";
export { ParallaxLayer } from "./parallax";
export { Puff } from "./puff";
export { Reflection } from "./reflection";
export { CastShadow, LongShadow } from "./shadow";
export { SquashStretch } from "./squash";
export { Trail } from "./trail";

/** The eight presets: what each does, what it exports, and which numbers of L-008's `tolerance` it reads. */
export const MOTION_PRESETS = {
  "follow-through": { does: "A thing that stops goes past by at most L-008's overshoot, once, and comes back", exports: ["followThrough", "followThroughTo"], reads: ["overshoot"] },
  "depth-tint": { does: "Far things are smaller and pale toward the paper colour", exports: ["DepthTint", "useDepthTint", "depthTint", "depthScale"], reads: [] },
  ambient: { does: "Steam, smoke, sparkles and a faint breath, seeded and slow", exports: ["Steam", "Smoke", "Sparkle", "breathe"], reads: [] },
  "cast-shadow": { does: "Flat shadows (ellipse, polygon) that follow height and the sun, no blur", exports: ["CastShadow", "LongShadow", "castShadow", "sunLean"], reads: [] },
  parallax: { does: "Layers move by their own share of a slow camera, never past the camera's bound", exports: ["ParallaxLayer", "parallaxCamera", "parallaxView"], reads: ["cameraScale"] },
  "anticipation-squash": { does: "A small draw-back before a move; stretch in a fall, squash on landing, no bounce", exports: ["anticipate", "dropAndLand", "SquashStretch"], reads: [] },
  "impact-puff": { does: "Dust discs leave the contact point, rise, grow and thin out", exports: ["Puff", "impactPuff"], reads: [] },
  "trail-follow": { does: "A chain of beads follows a leader along its own path", exports: ["Trail", "trailBeads", "trailPath"], reads: [] },
  "water-reflection": { does: "A rippling mirror image under a waterline, in bands, flat opacity", exports: ["Reflection", "rippleShift", "mirrorTransform"], reads: [] },
} as const;
