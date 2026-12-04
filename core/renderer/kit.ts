// Public API for channels and projects: import from "@vedee/core", never from deeper paths.
export { C, fontFamily, useFontReady } from "./theme";
export { drawIn, ease, glide, pop, span, tween, useScene } from "./timing";
export type { SceneSlot, SWord } from "./timing";
export { FEELS, feelOf } from "./gsap/feel";
export type { Feel } from "./gsap/feel";
export { fitLines, fitOneLine } from "./fit";
export { FRAME, SAFE_AREA, TEXT_EDGE } from "./frame";
export { seedOf } from "./marks";
export { Chip } from "./chrome";
export { Art } from "./registry";
export { Stamp, Svg, Title, textHalo } from "./scenes/parts";
export type { LayoutBox } from "./layout";
export type { ArtComponent, Extension } from "./types";
// The motion library (stage D, docs/plan/animation.md): presets for follow-through, depth, ambient, shadow, parallax, squash, puff, trail, reflection.
export {
  MOTION_PRESETS, OVERSHOOT, CAMERA_SHARE,
  followThrough, followThroughTo,
  DepthTint, useDepthTint, depthTint, depthScale, mixColor,
  Steam, Smoke, Sparkle, breathe, steamWisp, smokeDisc, sparkleSize,
  CastShadow, LongShadow, castShadow, longShadow, sunLean,
  ParallaxLayer, parallaxCamera, parallaxView, layerTransform,
  anticipate, dropAndLand, fallStretch, landSquash, SquashStretch,
  Puff, impactPuff,
  Trail, trailBeads, trailPath,
  Reflection, mirrorTransform, rippleShift, reflectionAlpha,
} from "./fx";
export type { ParallaxCamera, LayerView, Bead, Point } from "./fx";
