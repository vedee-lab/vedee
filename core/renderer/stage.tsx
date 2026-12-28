import React, { useId } from "react";
import { AbsoluteFill, random } from "remotion";
import { getBackdrop, getBackgroundTile } from "./registry";
import { C } from "./theme";

// What sits behind the scenes, in four tiers, bottom to top:
//   1. base      the palette's paper colour, deepening to paperDark at the edges   (whole video)
//   2. texture   a faint repeating tile, still                                     (whole video)
//   3. backdrop  scenery that says where we are, drifting slowly for depth         (per chapter)
//   4. ambience  small slow movement that makes the air alive: stars, embers, …    (whole video)
//
// Legibility is guaranteed by construction, not by asking illustrators to be careful: tiers 3 and 4 are
// masked out across the band where captions and the question pill sit (law L-004).

export const AMBIENCE = ["none", "stars", "fireflies", "dust", "embers", "snow", "rain", "mist", "sunbeams"] as const;
export type StageSpec = {
  ambience: string;
  /** 0 (barely there) to 1 (rich). */
  amount: number;
  /** Chapter id → name of its backdrop illustration. */
  backdrops: Record<string, string>;
};

const CAPTION_ZONE_MASK = "linear-gradient(to bottom, #000 0px, #000 1040px, transparent 1190px, transparent 1610px, #000 1720px, #000 1920px)";
const masked: React.CSSProperties = { maskImage: CAPTION_ZONE_MASK, WebkitMaskImage: CAPTION_ZONE_MASK };

// Pattern ids must be unique in the page: a clearing behind a title draws the background again (scenes/parts.tsx).
const useUid = () => useId().replace(/[^a-zA-Z0-9]/g, "");

const DefaultTexture: React.FC = () => {
  const id = `bg-waves-${useUid()}`;
  return (
  <svg width="100%" height="100%" style={{ opacity: 0.1 }}>
    <defs>
      <pattern id={id} width="220" height="150" patternUnits="userSpaceOnUse">
        <path d="M0,75 C40,35 70,115 110,75 S180,35 220,75" fill="none" stroke={C.ink} strokeWidth="2" />
        <path d="M0,0 C40,-40 70,40 110,0 S180,-40 220,0" fill="none" stroke={C.ink} strokeWidth="2" />
        <path d="M0,150 C40,110 70,190 110,150 S180,110 220,150" fill="none" stroke={C.ink} strokeWidth="2" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} />
  </svg>
  );
};

/** Tiers 1 and 2: the base colour and the texture. The same for every frame of the video. */
export const Background: React.FC = () => {
  const tile = getBackgroundTile();
  const id = `bg-tile-${useUid()}`;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 38%, ${C.paper} 0%, ${C.paper} 45%, ${C.paperDark} 100%)` }}>
      {tile ? (
        <svg width="100%" height="100%" style={{ opacity: 0.55 }}>
          <defs>
            <pattern id={id} width="360" height="360" patternUnits="userSpaceOnUse">
              <svg width="360" height="360" viewBox={tile.viewBox} dangerouslySetInnerHTML={{ __html: tile.inner }} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
      ) : (
        <DefaultTexture />
      )}
    </AbsoluteFill>
  );
};

/** Tier 3: a chapter's scenery. It drifts a little with the absolute frame, so it reads as farther away. */
export const Backdrop: React.FC<{ name?: string; absFrame: number; opacity?: number; dolly?: number }> = ({ name, absFrame, opacity = 1, dolly }) => {
  const art = name ? getBackdrop(name) : null;
  if (!art || opacity <= 0) return null;
  return (
    <AbsoluteFill style={{ ...masked, opacity }}>
      <svg
        viewBox={art.viewBox}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        // `dolly` (0 to 1 over the chapter): the scenery closes in and slides past, slower than the pictures (parallax).
        style={
          dolly === undefined
            ? { scale: 1.05, translate: `${(Math.sin(absFrame / 260) * 16).toFixed(2)}px 0` }
            : { scale: Number((1.07 + 0.07 * dolly).toFixed(4)), translate: `${(30 - 60 * dolly).toFixed(2)}px 0` }
        }
        dangerouslySetInnerHTML={{ __html: art.inner }}
      />
    </AbsoluteFill>
  );
};

/** Tier 4: ambience. Everything is a pure function of the absolute frame and a fixed seed. */
export const Ambience: React.FC<{ type: string; amount: number; absFrame: number }> = ({ type, amount, absFrame: f }) => {
  if (type === "none" || !AMBIENCE.includes(type as (typeof AMBIENCE)[number])) return null;
  const a = Math.min(1, Math.max(0, amount));
  const r = (i: number, k: string) => random(`amb-${type}-${k}-${i}`);
  const many = (base: number, extra: number) => Array.from({ length: Math.round(base + extra * a) }, (_, i) => i);
  let body: React.ReactNode = null;

  if (type === "stars") {
    body = many(14, 60).map((i) => (
      <circle key={i} cx={r(i, "x") * 1080} cy={r(i, "y") * 1050} r={1.6 + r(i, "s") * 2.6} fill={C.ink} opacity={0.2 + 0.7 * (0.5 + 0.5 * Math.sin(f / (16 + r(i, "t") * 34) + r(i, "p") * 6.28))} />
    ));
  } else if (type === "fireflies") {
    body = many(6, 18).map((i) => {
      const x = r(i, "x") * 1080 + 46 * Math.sin(f / (44 + r(i, "a") * 30) + r(i, "p") * 6.28);
      const y = 120 + r(i, "y") * 1700 + 34 * Math.cos(f / (58 + r(i, "b") * 30) + r(i, "q") * 6.28);
      const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(f / (12 + r(i, "t") * 14) + r(i, "p") * 6.28));
      return (
        // The glow is multiplied into each circle: no SVG opacity inside another (see Svg in scenes/parts.tsx).
        <g key={i}>
          <circle cx={x} cy={y} r={18} fill="#FFE9A3" opacity={0.16 * glow} />
          <circle cx={x} cy={y} r={5} fill="#FFE9A3" opacity={glow} />
        </g>
      );
    });
  } else if (type === "dust") {
    body = many(18, 44).map((i) => {
      const speed = 0.15 + r(i, "v") * 0.35;
      const x = (r(i, "x") * 1080 + f * speed * 0.6) % 1080;
      const y = (((r(i, "y") * 1920 - f * speed) % 1920) + 1920) % 1920;
      return <circle key={i} cx={x} cy={y} r={1.5 + r(i, "s") * 3} fill={C.ink} opacity={0.12 + r(i, "o") * 0.2} />;
    });
  } else if (type === "embers") {
    body = many(8, 26).map((i) => {
      const speed = 1.2 + r(i, "v") * 2.2;
      const rise = (f * speed + r(i, "y") * 2100) % 2100;
      const x = r(i, "x") * 1080 + 30 * Math.sin(f / (20 + r(i, "a") * 20) + r(i, "p") * 6.28);
      return <circle key={i} cx={x} cy={1960 - rise} r={2 + r(i, "s") * 3.5} fill={C.red} opacity={Math.max(0, 0.85 - rise / 2100)} />;
    });
  } else if (type === "snow") {
    body = many(30, 70).map((i) => {
      const speed = 1.4 + r(i, "v") * 2.4;
      const y = (r(i, "y") * 1960 + f * speed) % 1960;
      const x = r(i, "x") * 1080 + 26 * Math.sin(f / (30 + r(i, "a") * 30) + r(i, "p") * 6.28);
      return <circle key={i} cx={x} cy={y - 20} r={2 + r(i, "s") * 4} fill={C.ink} opacity={0.35 + r(i, "o") * 0.4} />;
    });
  } else if (type === "rain") {
    body = many(30, 80).map((i) => {
      const speed = 26 + r(i, "v") * 18;
      const y = (r(i, "y") * 2000 + f * speed) % 2000;
      const x = (r(i, "x") * 1300 - y * 0.18 + 1300) % 1300 - 100;
      return <line key={i} x1={x} y1={y - 40} x2={x - 10} y2={y + 16} stroke={C.ink} strokeWidth={2.5} strokeLinecap="round" opacity={0.14 + r(i, "o") * 0.16} />;
    });
  } else if (type === "mist") {
    body = many(3, 4).map((i) => {
      const x = ((r(i, "x") * 1700 + f * (0.3 + r(i, "v") * 0.5)) % 1700) - 300;
      return <ellipse key={i} cx={x} cy={200 + r(i, "y") * 1500} rx={420 + r(i, "w") * 260} ry={70 + r(i, "h") * 60} fill={C.ink} opacity={0.04 + 0.05 * a} />;
    });
  } else if (type === "sunbeams") {
    body = [0, 1, 2, 3].map((i) => {
      const x = -200 + i * 330 + 24 * Math.sin(f / 180 + i);
      return <polygon key={i} points={`${x},-40 ${x + 150},-40 ${x + 950},1960 ${x + 640},1960`} fill="#FFF3C4" opacity={(0.035 + 0.05 * a) * (0.7 + 0.3 * Math.sin(f / 70 + i * 1.7))} />;
    });
  }
  return (
    <AbsoluteFill style={masked}>
      <svg viewBox="0 0 1080 1920" width="100%" height="100%">
        {body}
      </svg>
    </AbsoluteFill>
  );
};

/** All four tiers as they look at one absolute frame of one chapter. Used to back a scene that slides in. */
export const Stage: React.FC<{ spec?: StageSpec; chapterId: string; absFrame: number }> = ({ spec, chapterId, absFrame }) => (
  <AbsoluteFill>
    <Background />
    <Backdrop name={spec?.backdrops[chapterId]} absFrame={absFrame} />
    {spec ? <Ambience type={spec.ambience} amount={spec.amount} absFrame={absFrame} /> : null}
  </AbsoluteFill>
);
