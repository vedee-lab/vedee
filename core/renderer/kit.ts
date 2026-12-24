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
// A video's own 3D world (docs/guide/world.md). three.js comes from here, so a project needs no package of its own.
export { defineWorld, wordTexture, World } from "./world";
export type { WorldDef, WorldHandle, WorldSetup, WorldShot } from "./world";
export { bakeNoise, NOISE_GLSL } from "./world-noise";
export * as THREE from "three";
export { Reflector } from "three/examples/jsm/objects/Reflector.js";
export { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
