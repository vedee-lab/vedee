import React, { useContext } from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, useCurrentFrame } from "remotion";
import grainUrl from "./assets/grain.png";
import shared from "./shared.json";
import { CAMERA_SCALE } from "./camera";
import { C } from "./theme";
import { CameraContext, ease, findCue, type SceneSlot } from "./timing";
import { FxClipContext, inZones, type Zone } from "./zones";

// ---------------------------------------------------------------- names (also listed in core/pipeline/scene-catalog.json)

export const TRANSITIONS = ["cut", "fade", "zoom", "push-left", "push-up", "wipe", "iris", "paper-tear"] as const;
export const MOTIONS = ["none", "push-in", "pull-out", "drift-left", "drift-right"] as const;
export const EFFECTS = ["steam", "sparkle", "burst", "spotlight", "shake", "glitch"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export type Motion = (typeof MOTIONS)[number];
export type EffectSpec = { type: (typeof EFFECTS)[number]; target?: keyof typeof TARGETS; at?: string };

/**
 * How each transition brings a scene in. `frames`: how long it takes. `covers`: the arriving scene brings the
 * stage with it, so what it covers and what it shows match. `holds`: the leaving scene stays fully drawn
 * underneath until it is covered, instead of fading out (needed where the arriving scene reveals only part of
 * the frame for a while). `even`: eased in and out, so the movement is spread over the whole transition rather
 * than mostly over its first frames (the first six keep their original quick ease-out). Frame counts live in shared.json ("transitionFrames"), where the checks read
 * them too.
 */
type TransitionDef = { covers: boolean; holds?: boolean; even?: boolean; style: (p: number) => React.CSSProperties };

// A torn paper edge: x offsets every 64px down the frame, the same on every render.
const TEAR = Array.from({ length: 32 }, (_, i) => ((i * 37) % 9) * 9 - 36);
const tornEdge = (x: number) => TEAR.map((dx, i) => `${x + dx}px ${i * 64}px`).join(", ");

const TRANSITION_DEFS: Record<Transition, TransitionDef> = {
  cut: { covers: true, style: () => ({}) },
  fade: { covers: false, style: (p) => ({ opacity: p }) },
  zoom: { covers: false, style: (p) => ({ opacity: p, scale: 1.1 - 0.1 * p }) },
  "push-left": { covers: true, style: (p) => ({ translate: `${(1 - p) * 1080}px 0` }) },
  "push-up": { covers: true, style: (p) => ({ translate: `0 ${(1 - p) * 1920}px` }) },
  wipe: { covers: true, style: (p) => ({ clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }) },
  iris: { covers: true, holds: true, even: true, style: (p) => ({ clipPath: `circle(${p * 86}% at 50% 42%)` }) },
  "paper-tear": { covers: true, holds: true, even: true, style: (p) => (p >= 1 ? {} : { clipPath: `polygon(0px 0px, ${tornEdge(-80 + p * 1240)}, 0px 1920px)` }) },
};

/** Frames the transition into a scene takes; the scene before it stays on screen this long underneath. */
export const transitionFrames = (t: Transition): number => shared.transitionFrames[t];
/** Whether the leaving scene stays fully drawn (instead of fading) while this transition brings the next one in. */
export const transitionHolds = (t: Transition) => TRANSITION_DEFS[t].holds === true;

// Where an effect is centred. Matches where core scenes put their illustrations.
export const TARGETS = { center: [540, 780], left: [290, 840], right: [790, 840], top: [540, 470] } as const;

// ---------------------------------------------------------------- transitions + camera

/** Style of the incoming scene's wrapper while it arrives. Cover-style transitions bring their own paper. */
export const transitionStyle = (t: Transition, frame: number): { style: React.CSSProperties; covers: boolean } => {
  const def = TRANSITION_DEFS[t];
  const frames = transitionFrames(t);
  const p = def.even ? interpolate(frame, [0, frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.65, 0, 0.35, 1) }) : ease(frame, 0, frames);
  return { style: def.style(p), covers: def.covers };
};

/**
 * The slow camera presets, the only camera moves there are (the direction picks a name, never a number). Their reach
 * comes from L-008's `cameraScale` (camera.ts); the camera bounds of Video.tsx cut any of them that would carry a
 * picture out of the frame. `scale` runs from its first to its last value over the scene, `x` likewise in pixels.
 */
export const CAMERA: Record<Motion, { scale: [number, number]; x: [number, number] }> = {
  none: { scale: [1, 1], x: [0, 0] },
  "push-in": { scale: [1, 1 + CAMERA_SCALE], x: [0, 0] },
  "pull-out": { scale: [1 + CAMERA_SCALE, 1], x: [0, 0] },
  "drift-left": { scale: [1.04, 1.04], x: [18, -18] },
  "drift-right": { scale: [1.04, 1.04], x: [-18, 18] },
};

/** Slow camera move across a whole scene, so a held picture is never completely still. */
export const motionView = (m: Motion, frame: number, duration: number): { scale: number; x: number } => {
  const t = interpolate(frame, [0, duration], [0, 1], { extrapolateRight: "clamp" });
  const c = CAMERA[m] ?? CAMERA.none;
  return { scale: c.scale[0] + (c.scale[1] - c.scale[0]) * t, x: c.x[0] + (c.x[1] - c.x[0]) * t };
};

/** Frames the opening settle lasts: 1.2 s, inside the first 1.5 s the hook is measured at (law L-006, check "hook-first-frame"). */
export const OPENING_FRAMES = 36;

/**
 * The opening of the video (its first scene only): the camera starts as close as the slow moves ever get (L-008's
 * `cameraScale`) and settles in `OPENING_FRAMES` with an ease-out, so the first second moves and the picture lands.
 * It is the larger of this and the scene's own camera scale, never their product, so the reach stays one `cameraScale`;
 * the camera bounds still cut it to what fits. A pure function of the frame number.
 */
export const openingScale = (frame: number): number => {
  const t = Math.min(1, Math.max(0, frame / OPENING_FRAMES));
  return 1 + CAMERA_SCALE * (1 - t) ** 3;
};

/** Offset of a short, decaying camera shake for impacts that land at the given frames. */
export const shakeOffset = (frame: number, hits: number[]): string => {
  const [x, y] = shakeXY(frame, hits);
  return `${x.toFixed(2)}px ${y.toFixed(2)}px`;
};

/** The same shake as numbers (as written in `shakeOffset`, to two decimals). */
export const shakeXY = (frame: number, hits: number[]): [number, number] => {
  let x = 0;
  let y = 0;
  for (const h of hits) {
    const d = frame - h;
    if (d < 0 || d > 14) continue;
    const amp = 14 * Math.exp(-d / 3.5);
    x += amp * Math.sin(d * 2.3);
    y += amp * 0.6 * Math.cos(d * 2.9);
  }
  return [x, y];
};

// ---------------------------------------------------------------- overlay effects

const Steam: React.FC<{ x: number; y: number; from: number }> = ({ x, y, from }) => {
  const frame = useCurrentFrame();
  const on = ease(frame, from, 14);
  const clip = useContext(FxClipContext);
  if (on <= 0) return null;
  return (
    // The fade is multiplied into each wisp, not set on the group: no SVG opacity inside another (see Svg in parts.tsx).
    // Drawn through the scene's clip (Video.tsx): no wisp reaches a text or the caption band (steam over a title).
    <g clipPath={clip ? `url(#${clip})` : undefined}>
      {[-90, 0, 90].map((dx, i) => {
        const t = ((frame + i * 19) % 56) / 56;
        return (
          <path
            key={i}
            d="M0,0 C-18,-22 18,-40 0,-62 C-16,-82 14,-98 2,-114"
            transform={`translate(${x + dx} ${y - 210 - t * 36})`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={10}
            strokeLinecap="round"
            opacity={on * 0.8 * Math.sin(t * Math.PI)}
          />
        );
      })}
    </g>
  );
};

const STAR = "M0,-26 C3,-8 8,-3 26,0 C8,3 3,8 0,26 C-3,8 -8,3 -26,0 C-8,-3 -3,-8 0,-26Z";

/**
 * Where sparkle `i` goes: a random point around the target, drawn again (up to 12 times) while the star, at its
 * largest, would touch one of the scene's texts (zones.ts; law L-005, 28/11/2026). null when no point is clear.
 */
const sparkleAt = (x: number, y: number, seed: string, i: number, zones: readonly Zone[]) => {
  const scale = 1.3 + random(`${seed}-s${i}`) * 1.3;
  for (let t = 0; t < 12; t++) {
    const key = t ? `${seed}-${t}` : seed;
    const angle = random(`${key}-a${i}`) * Math.PI * 2;
    const dist = 190 + random(`${key}-d${i}`) * 150;
    const at = { x: x + Math.cos(angle) * dist, y: y + 40 - Math.abs(Math.sin(angle)) * dist * 0.9, scale };
    if (!inZones(zones, at.x, at.y, 26 * scale + 4)) return at;
  }
  return null;
};

const Sparkle: React.FC<{ x: number; y: number; from: number; seed: string; zones: readonly Zone[] }> = ({ x, y, from, seed, zones }) => {
  const frame = useCurrentFrame();
  if (frame < from || frame > from + 60) return null;
  return (
    <g>
      {Array.from({ length: 10 }, (_, i) => {
        const at = sparkleAt(x, y, seed, i, zones);
        const start = from + i * 4;
        const life = interpolate(frame, [start, start + 10, start + 24], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        if (life <= 0 || !at) return null;
        return (
          <path
            key={i}
            d={STAR}
            transform={`translate(${at.x} ${at.y}) scale(${life * at.scale}) rotate(${frame * 3})`}
            fill="#FFE9A3"
            stroke={C.ink}
            strokeWidth={3}
            strokeLinejoin="round"
          />
        );
      })}
    </g>
  );
};

/**
 * A short glitch for a hard cut or a jolt (viral profile only, check "glitch-profile"): thin full-width strips that
 * flash in tinted colours for GLITCH_FRAMES frames. Every number comes from the scene id and the frame, and the strips
 * carry their own fill-opacity (never `opacity` on a group), so a frame stays a pure function of its number and is drawn
 * in one compositor layer.
 */
export const GLITCH_FRAMES = 8;
export const Glitch: React.FC<{ from: number; seed: string }> = ({ from, seed }) => {
  const frame = useCurrentFrame();
  const d = frame - from;
  if (d < 0 || d >= GLITCH_FRAMES) return null;
  const tints = ["#FF2D55", "#00E5FF", "#FFE600"];
  const fade = 1 - d / GLITCH_FRAMES;
  return (
    <g>
      {Array.from({ length: 7 }, (_, i) => {
        const y = Math.floor(random(`${seed}-y${i}-${d}`) * 1700);
        const h = 10 + Math.floor(random(`${seed}-h${i}-${d}`) * 46);
        const x = Math.floor((random(`${seed}-x${i}-${d}`) - 0.5) * 60);
        return <rect key={i} x={x} y={y} width={1080} height={h} fill={tints[i % tints.length]} fillOpacity={0.28 * fade} />;
      })}
    </g>
  );
};

const Burst: React.FC<{ x: number; y: number; from: number; seed: string }> = ({ x, y, from, seed }) => {
  const frame = useCurrentFrame();
  const d = frame - from;
  if (d < 0 || d > 36) return null;
  const colours = [C.red, C.green, C.blue, C.tan];
  return (
    <g opacity={interpolate(d, [20, 36], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>
      {Array.from({ length: 18 }, (_, i) => {
        const angle = random(`${seed}-a${i}`) * Math.PI * 2;
        const speed = 9 + random(`${seed}-v${i}`) * 13;
        const travel = speed * d * (1 - d / 90);
        return (
          <rect
            key={i}
            x={-13}
            y={-7}
            width={26}
            height={14}
            rx={3}
            transform={`translate(${x + Math.cos(angle) * travel} ${y + Math.sin(angle) * travel + 0.28 * d * d}) rotate(${d * (10 + i)})`}
            fill={colours[i % colours.length]}
            stroke={C.ink}
            strokeWidth={2.5}
          />
        );
      })}
    </g>
  );
};

// Where a spotlight's dark fades out, in the frame. The scene's slow camera move (push-in, up to 5%) lowers it a
// little: 1140 stays above the caption band at 1250. A focus move zooms much more (up to 2), so under one the fade is
// moved up in the scene by as much as the zoom will push it down.
const SPOT_FADE_FROM = 1040;
const SPOT_FADE_TO = 1140;

const Spotlight: React.FC<{ x: number; y: number; from: number }> = ({ x, y, from }) => {
  const frame = useCurrentFrame();
  const camera = useContext(CameraContext);
  // Stays until the scene leaves; the scene's own exit fades it out.
  const on = ease(frame, from, 10);
  // A scene point y is drawn at camera.y + (y - camera.y) × scale: keep the fade's frame position where it is.
  const local = (frameY: number) => camera.y + (frameY - camera.y) / Math.max(1, camera.scale);
  if (on <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        opacity: on,
        // Tall enough to leave the scene's title, above the target, in the light.
        background: `radial-gradient(ellipse 520px 760px at ${x}px ${y - 120}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.5) 100%)`,
        // The dark never reaches the caption band (y 1250–1420) or the question pill below it: it fades out above
        // the scene area's foot (y 1180), so the caption reads on plain paper (law L-004, 28/11/2026).
        maskImage: `linear-gradient(to bottom, #000 0px, #000 ${local(SPOT_FADE_FROM)}px, transparent ${local(SPOT_FADE_TO)}px)`,
      }}
    />
  );
};

/** A scene's effects, resolved to frames. `auto` are the ones its scene type always gets (a stamp shakes). */
export const resolveEffects = (slot: SceneSlot, auto: Record<string, string>) => {
  const list: { type: string; target: keyof typeof TARGETS; frame: number }[] = [];
  for (const e of (slot.spec.effects ?? []) as EffectSpec[]) {
    list.push({ type: e.type, target: e.target ?? "center", frame: e.at ? findCue(slot, e.at) : 6 });
  }
  for (const [prop, type] of Object.entries(auto)) {
    const cue = slot.spec.props?.[prop];
    if (typeof cue === "string") list.push({ type, target: "center", frame: findCue(slot, cue) });
  }
  return list;
};

export const Effects: React.FC<{ slot: SceneSlot; effects: ReturnType<typeof resolveEffects>; zones?: readonly Zone[] }> = ({ slot, effects, zones = [] }) => (
  <>
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      {effects.map((e, i) => {
        const [x, y] = TARGETS[e.target];
        const seed = `${slot.spec.id}-${i}`;
        // data-box: decoration the layout check (ADR 0006) keeps off the text.
        if (e.type === "steam") return <g key={i} data-box="decor" data-name="steam"><Steam x={x} y={y} from={e.frame} /></g>;
        if (e.type === "sparkle") return <g key={i} data-box="decor" data-name="sparkle"><Sparkle x={x} y={y} from={e.frame} seed={seed} zones={zones} /></g>;
        if (e.type === "burst") return <g key={i} data-box="decor" data-name="burst"><Burst x={x} y={y} from={e.frame} seed={seed} /></g>;
        if (e.type === "glitch") return <g key={i} data-box="decor" data-name="glitch"><Glitch from={e.frame} seed={seed} /></g>;
        return null;
      })}
    </svg>
    {effects.map((e, i) =>
      e.type === "spotlight" ? <Spotlight key={i} x={TARGETS[e.target][0]} y={TARGETS[e.target][1]} from={e.frame} /> : null,
    )}
  </>
);

// ---------------------------------------------------------------- finish

/**
 * Paper grain over the whole frame. It is deliberately still: grain that changes every frame cannot be
 * compressed and made the video ten times larger for a difference few viewers would notice.
 */
export const Grain: React.FC<{ amount: number }> = ({ amount }) => {
  if (amount <= 0) return null;
  return (
    <AbsoluteFill style={{ opacity: amount, mixBlendMode: "multiply", pointerEvents: "none" }}>
      <Img src={grainUrl} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, imageRendering: "pixelated" }} />
    </AbsoluteFill>
  );
};
