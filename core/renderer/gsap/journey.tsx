import React from "react";
import { evolvePath } from "@remotion/paths";
import { useGsapTimeline } from "@remotion/gsap";
import { gsap } from "./gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Chip, siblingSize } from "../chrome";
import { useMarks } from "../marks";
import { Art } from "../registry";
import { Svg, Title } from "../scenes/parts";
import { C } from "../theme";
import { drawIn, ease, pop, tween, useScene } from "../timing";

// A journey: one illustration travels along a hand-drawn path from a start to an end, the path tracing itself
// just behind it. The travel is a GSAP MotionPath tween on a paused timeline that Remotion seeks to each frame
// (@remotion/gsap); the trail is drawn with evolvePath on the same progress and easing, so the traveller always
// sits at the tip of its trail. This is a symbolic path, not geography: places on the map of Vietnam belong to the
// channel's map scene (law L-001).

gsap.registerPlugin(MotionPathPlugin);

/** Path shapes (also listed in core/pipeline/scene-catalog.json): start and end sit at the ends of each. */
// Every end point is at most y 960, so a label under it (LABEL_DROP below) stays clear of the caption band.
export const JOURNEY_PATHS = {
  arc: "M 170 940 C 320 400, 760 400, 910 940",
  wave: "M 170 860 C 400 540, 560 1100, 910 700",
  climb: "M 170 960 C 430 940, 620 640, 910 460",
  descend: "M 170 460 C 430 480, 620 820, 910 960",
} as const;
export type JourneyPath = keyof typeof JOURNEY_PATHS;

const ENDS: Record<JourneyPath, [[number, number], [number, number]]> = {
  arc: [[170, 940], [910, 940]],
  wave: [[170, 860], [910, 700]],
  climb: [[170, 960], [910, 460]],
  descend: [[170, 460], [910, 960]],
};

// GSAP's power1.inOut and this bezier are the same quadratic ease-in-out, so trail and traveller move together.
const TRAVEL_EASE = "power1.inOut";
const travelProgress = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

type End = { label: string; at?: string };

// The traveller is drawn at 0.55 of the 400 box (220 across), centred on the path; a label under an end point sits
// below it, so the traveller does not cover the label it arrives at.
const TRAVELLER_SCALE = 0.55;
const LABEL_DROP = 140;

export const Journey: React.FC<{ art: string; path: JourneyPath; from: End; to: End; title?: string; at?: string; until?: string }> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { cue } = useScene();
  const mark = useMarks();
  const d = JOURNEY_PATHS[p.path] ?? JOURNEY_PATHS.arc;
  const [[ax, ay], [bx, by]] = ENDS[p.path] ?? ENDS.arc;
  // Sets off on its cue and arrives on its own (or after three seconds); never takes less than one second.
  const start = cue(p.at, 12);
  const end = Math.max(start + fps, p.until ? cue(p.until) : start + 3 * fps);
  const t = travelProgress(tween(frame, [start, end], [0, 1], { motion: true, extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const scope = useGsapTimeline<SVGGElement>(
    ({ timeline, selector }) => {
      const track = selector(".journey-track")[0] as unknown as SVGPathElement;
      const traveller = selector(".journey-traveller");
      // The traveller and the track share one coordinate space and the traveller's origin is its illustration's
      // centre, so the path's own coordinates place it: no alignment to its drawn bounds, which would shift an
      // illustration that is not centred in its box.
      const motionPath = { path: track };
      // Waiting at the start until it sets off, then along the whole path.
      timeline.set(traveller, { motionPath: { ...motionPath, end: 0 } }, 0);
      timeline.to(traveller, { motionPath, duration: (end - start) / fps, ease: TRAVEL_EASE }, start / fps);
    },
    { dependencies: [d, start, end, fps] },
  );
  const trail = evolvePath(t, d);
  // The two end labels are siblings: one size, the size at which the longer fits (ADR 0013; was check label-size-even).
  const endSize = siblingSize([p.from.label, p.to.label], 40, 968, [mark("from.label"), mark("to.label")]);
  return (
    <AbsoluteFill>
      {p.title ? (
        <Title y={270} size={84} p={pop(frame, 2)} at={2} path={"title"} mark={mark("title")}>
          {p.title}
        </Title>
      ) : null}
      <Svg opacity={ease(frame, 0, 10)}>
        <g ref={scope}>
          {/* The whole route, faint, so the viewer sees where it is going; the trail is drawn over it. */}
          <path className="journey-track" d={d} fill="none" stroke={C.ink} strokeOpacity={0.18} strokeWidth={6} strokeDasharray="2 18" strokeLinecap="round" />
          <path d={d} fill="none" stroke={C.ink} strokeWidth={8} strokeLinecap="round" strokeDasharray={trail.strokeDasharray} strokeDashoffset={trail.strokeDashoffset} />
          <circle cx={ax} cy={ay} r={18} fill={C.green} stroke={C.ink} strokeWidth={5} />
          <circle cx={bx} cy={by} r={18 * pop(frame, end - 4)} fill={C.red} stroke={C.ink} strokeWidth={5} />
          {/* Placed by the timeline from the first frame (waiting at the start), so it never shows at 0,0. */}
          <g className="journey-traveller">
            <Art name={p.art} x={0} y={0} scale={TRAVELLER_SCALE} draw={drawIn(frame, 0)} />
          </g>
        </g>
      </Svg>
      <Chip x={ax} y={ay + LABEL_DROP} p={pop(frame, cue(p.from.at, 6))} tone="paper" size={endSize} path={"from.label"} mark={mark("from.label")}>
        {p.from.label}
      </Chip>
      <Chip x={bx} y={by + LABEL_DROP} p={pop(frame, cue(p.to.at, end))} tone="paper" size={endSize} path={"to.label"} mark={mark("to.label")}>
        {p.to.label}
      </Chip>
    </AbsoluteFill>
  );
};
