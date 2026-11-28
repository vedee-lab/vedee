import { gsap } from "./gsap";
import { ExpoScaleEase } from "gsap/EasePack";
import { tween } from "../timing";

// A focus move: the camera closes in on one point of the scene as a phrase is spoken, then holds. Scaling by a
// large factor at an even pace looks like it slows down as it nears the end; GSAP's ExpoScaleEase corrects that,
// so the approach feels steady. The ease is used as a plain function in Vedee's tween() (Remotion's interpolate): no timeline.

gsap.registerPlugin(ExpoScaleEase);

/** Frames a focus move takes. */
export const FOCUS_FRAMES = 36;
/** How close a focus may go: a little closer, never so close the scene is lost. */
export const FOCUS_ZOOM = { min: 1.2, max: 2 } as const;

const eases = new Map<number, (p: number) => number>();

/** The scale of the scene at `frame`, for a focus starting at frame `at` towards `zoom`. */
export const focusScale = (frame: number, at: number, zoom: number) => {
  const z = Math.min(FOCUS_ZOOM.max, Math.max(FOCUS_ZOOM.min, zoom));
  if (!eases.has(z)) eases.set(z, ExpoScaleEase.config(1, z, "power1.inOut") as (p: number) => number);
  return tween(frame, [at, at + FOCUS_FRAMES], [1, z], { motion: true, extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: eases.get(z) });
};
