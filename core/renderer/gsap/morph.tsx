import React from "react";
import { useGsapTimeline } from "@remotion/gsap";
import { gsap } from "./gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Chip, siblingSize } from "../chrome";
import { useMarks } from "../marks";
import { Art, getSvgArt } from "../registry";
import { Svg, Title } from "../scenes/parts";
import { C } from "../theme";
import { pop, tween, useScene } from "../timing";

// A morph: one silhouette becomes another as the narration says so ("the street cart became a shop"). The shape
// is changed by GSAP's MorphSVG on a paused timeline that Remotion seeks to each frame (@remotion/gsap), and its
// fill moves from the first silhouette's colour to the second's. Both illustrations must be silhouettes, one
// <path> each (checks "morph-silhouette" in the art phase and vedee check). If one is not, the two cross-fade.
// A morph is a striking effect: one per video at most (law L-008, check "calm-motion").

gsap.registerPlugin(MorphSVGPlugin);

const MORPH_FRAMES = 42;

/** The single path of a silhouette illustration, or null when the illustration is anything else. */
export const silhouetteOf = (name: string): { d: string; fill: string } | null => {
  const svg = getSvgArt(name);
  if (!svg) return null;
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${svg.inner}</svg>`, "image/svg+xml");
  const shapes = doc.documentElement.querySelectorAll("path, circle, ellipse, rect, line, polyline, polygon");
  const path = shapes[0];
  if (shapes.length !== 1 || path.tagName.toLowerCase() !== "path" || !path.getAttribute("d")) return null;
  return { d: path.getAttribute("d")!, fill: path.getAttribute("fill") ?? C.ink };
};

type Side = { art: string; label: string; at?: string };

export const Morph: React.FC<{ from: Side; to: Side; title?: string; at?: string }> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { cue } = useScene();
  const mark = useMarks();
  const start = cue(p.at, 20);
  const a = silhouetteOf(p.from.art);
  const b = silhouetteOf(p.to.art);
  const scope = useGsapTimeline<SVGGElement>(
    ({ timeline, selector }) => {
      if (!a || !b) return;
      timeline.to(selector(".morph-shape"), { morphSVG: b.d, fill: b.fill, duration: MORPH_FRAMES / fps, ease: "power1.inOut" }, start / fps);
    },
    { dependencies: [a?.d, b?.d, start, fps] },
  );
  const t = tween(frame, [start, start + MORPH_FRAMES], [0, 1], { motion: true, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // The two labels are siblings: one size, the size at which the longer fits (ADR 0013; was check label-size-even).
  const endSize = siblingSize([p.from.label, p.to.label], 46, 968, [mark("from.label"), mark("to.label")]);
  return (
    <AbsoluteFill>
      {p.title ? (
        <Title y={270} size={84} p={pop(frame, 2)} at={2} path={"title"} mark={mark("title")}>
          {p.title}
        </Title>
      ) : null}
      <Svg opacity={Math.min(1, pop(frame, 0, 10))}>
        {/* The silhouette sits in the illustrations' 400 box, drawn 1.6 times larger, centred in the picture area. */}
        <g transform="translate(540 760) scale(1.6) translate(-200 -200)">
          {a && b ? (
            <g ref={scope}>
              <path className="morph-shape" d={a.d} fill={a.fill} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            </g>
          ) : null}
        </g>
      </Svg>
      {a && b ? null : (
        <>
          <Svg opacity={1 - t}>
            <Art name={p.from.art} x={540} y={760} scale={1.6} />
          </Svg>
          <Svg opacity={t}>
            <Art name={p.to.art} x={540} y={760} scale={1.6} />
          </Svg>
        </>
      )}
      {/* The two labels share one place: the old one is gone by the time the shape is half way (t = 0.5) and the new one
          only starts then (a new label was drawn over the old one). */}
      <Chip x={540} y={1130} p={pop(frame, cue(p.from.at, 8)) * Math.max(0, 1 - 2 * t)} tone="paper" size={endSize} path={"from.label"} mark={mark("from.label")}>
        {p.from.label}
      </Chip>
      <Chip x={540} y={1130} p={pop(frame, Math.max(cue(p.to.at, start + MORPH_FRAMES), start + MORPH_FRAMES / 2))} tone="red" size={endSize} path={"to.label"} mark={mark("to.label")}>
        {p.to.label}
      </Chip>
    </AbsoluteFill>
  );
};
