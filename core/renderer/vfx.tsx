import React from "react";
import { AbsoluteFill, Img, interpolate, random, useCurrentFrame } from "remotion";
import grainUrl from "./assets/grain.png";
import { C } from "./theme";
import { ease, findCue, type SceneSlot } from "./timing";

// ---------------------------------------------------------------- names (also listed in scenes/catalog.json)

export const TRANSITIONS = ["cut", "fade", "zoom", "push-left", "push-up", "wipe"] as const;
export const MOTIONS = ["none", "push-in", "pull-out", "drift-left", "drift-right"] as const;
export const EFFECTS = ["steam", "sparkle", "burst", "spotlight", "shake"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export type Motion = (typeof MOTIONS)[number];
export type EffectSpec = { type: (typeof EFFECTS)[number]; target?: keyof typeof TARGETS; at?: string };

/** Frames a transition takes; the outgoing scene stays on screen this long underneath the incoming one. */
export const TRANSITION_FRAMES = 10;

// Where an effect is centred. Matches where core scenes put their illustrations.
export const TARGETS = { center: [540, 780], left: [290, 840], right: [790, 840], top: [540, 470] } as const;

// ---------------------------------------------------------------- transitions + camera

/** Style of the incoming scene's wrapper while it arrives. Cover-style transitions bring their own paper. */
export const transitionStyle = (t: Transition, frame: number): { style: React.CSSProperties; covers: boolean } => {
  const p = ease(frame, 0, TRANSITION_FRAMES);
  switch (t) {
    case "cut":
      return { style: {}, covers: true };
    case "push-left":
      return { style: { translate: `${(1 - p) * 1080}px 0` }, covers: true };
    case "push-up":
      return { style: { translate: `0 ${(1 - p) * 1920}px` }, covers: true };
    case "wipe":
      return { style: { clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }, covers: true };
    case "zoom":
      return { style: { opacity: p, scale: 1.1 - 0.1 * p }, covers: false };
    default:
      return { style: { opacity: p }, covers: false };
  }
};

/** Slow camera move across a whole scene, so a held picture is never completely still. */
export const motionStyle = (m: Motion, frame: number, duration: number): React.CSSProperties => {
  const t = interpolate(frame, [0, duration], [0, 1], { extrapolateRight: "clamp" });
  switch (m) {
    case "push-in":
      return { scale: 1 + 0.05 * t };
    case "pull-out":
      return { scale: 1.05 - 0.05 * t };
    case "drift-left":
      return { scale: 1.04, translate: `${18 - 36 * t}px 0` };
    case "drift-right":
      return { scale: 1.04, translate: `${-18 + 36 * t}px 0` };
    default:
      return {};
  }
};

/** Offset of a short, decaying camera shake for impacts that land at the given frames. */
export const shakeOffset = (frame: number, hits: number[]): string => {
  let x = 0;
  let y = 0;
  for (const h of hits) {
    const d = frame - h;
    if (d < 0 || d > 14) continue;
    const amp = 14 * Math.exp(-d / 3.5);
    x += amp * Math.sin(d * 2.3);
    y += amp * 0.6 * Math.cos(d * 2.9);
  }
  return `${x.toFixed(2)}px ${y.toFixed(2)}px`;
};

// ---------------------------------------------------------------- overlay effects

const Steam: React.FC<{ x: number; y: number; from: number }> = ({ x, y, from }) => {
  const frame = useCurrentFrame();
  const on = ease(frame, from, 14);
  if (on <= 0) return null;
  return (
    <g opacity={on}>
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
            opacity={0.8 * Math.sin(t * Math.PI)}
          />
        );
      })}
    </g>
  );
};

const STAR = "M0,-26 C3,-8 8,-3 26,0 C8,3 3,8 0,26 C-3,8 -8,3 -26,0 C-8,-3 -3,-8 0,-26Z";

const Sparkle: React.FC<{ x: number; y: number; from: number; seed: string }> = ({ x, y, from, seed }) => {
  const frame = useCurrentFrame();
  if (frame < from || frame > from + 60) return null;
  return (
    <g>
      {Array.from({ length: 10 }, (_, i) => {
        const angle = random(`${seed}-a${i}`) * Math.PI * 2;
        const dist = 190 + random(`${seed}-d${i}`) * 150;
        const start = from + i * 4;
        const life = interpolate(frame, [start, start + 10, start + 24], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        if (life <= 0) return null;
        return (
          <path
            key={i}
            d={STAR}
            transform={`translate(${x + Math.cos(angle) * dist} ${y + 40 - Math.abs(Math.sin(angle)) * dist * 0.9}) scale(${life * (1.3 + random(`${seed}-s${i}`) * 1.3)}) rotate(${frame * 3})`}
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

const Spotlight: React.FC<{ x: number; y: number; from: number }> = ({ x, y, from }) => {
  const frame = useCurrentFrame();
  // Stays until the scene leaves; the scene's own exit fades it out.
  const on = ease(frame, from, 10);
  if (on <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        opacity: on,
        // Tall enough to leave the scene's title, above the target, in the light.
        background: `radial-gradient(ellipse 520px 760px at ${x}px ${y - 120}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.5) 100%)`,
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

export const Effects: React.FC<{ slot: SceneSlot; effects: ReturnType<typeof resolveEffects> }> = ({ slot, effects }) => (
  <>
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      {effects.map((e, i) => {
        const [x, y] = TARGETS[e.target];
        const seed = `${slot.spec.id}-${i}`;
        if (e.type === "steam") return <Steam key={i} x={x} y={y} from={e.frame} />;
        if (e.type === "sparkle") return <Sparkle key={i} x={x} y={y} from={e.frame} seed={seed} />;
        if (e.type === "burst") return <Burst key={i} x={x} y={y} from={e.frame} seed={seed} />;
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
