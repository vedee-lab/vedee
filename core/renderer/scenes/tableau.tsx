import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { boxesAt, ghostsAt, labelsAt, type PlacedBox, type TableauProps } from "../actors/plan.mjs";
import { planOfScene } from "../actors/scene-plan";
import { Chip, siblingSize } from "../chrome";
import { Art } from "../registry";
import { C } from "../theme";
import { feelEase, pop, span, useScene } from "../timing";
import { Svg, Title } from "./parts";

// A tableau: things that live through several steps of one scene (a bowl fills, its contents hop into two rows, two of
// them are picked out). Each step begins on a phrase of the narration; where every actor stands and when it moves comes
// from the plan (actors/plan.mjs), a pure function of the scene's props and cues, so a frame is a function of its number.
// Everything is a 2D translate and scale; an actor fades through the opacity of its own <svg>, never through a <g>.

type Props = TableauProps & { title?: string };

/** The objects drawn by code: a token is a unit that needs no illustrator. 84 across at scale 1, centred on (0, 0). */
const Token: React.FC<{ kind: string; accent: boolean }> = ({ kind, accent }) => {
  const fill = accent ? C.red : kind === "block" ? C.blue : kind === "person" ? C.green : kind === "dot" ? C.ink : C.tan;
  const line = { stroke: C.ink, strokeWidth: 5, strokeLinejoin: "round" as const };
  if (kind === "person")
    return (
      <>
        <circle cy={-22} r={16} fill={fill} {...line} />
        <path d="M -26 38 Q -26 0 0 0 Q 26 0 26 38 Z" fill={fill} {...line} />
      </>
    );
  if (kind === "block") return <rect x={-34} y={-34} width={68} height={68} rx={8} fill={fill} {...line} />;
  if (kind === "dot") return <circle r={26} fill={fill} stroke="none" />;
  if (kind === "coin")
    return (
      <>
        <circle r={36} fill={fill} {...line} />
        <circle r={22} fill="none" stroke={C.ink} strokeOpacity={0.35} strokeWidth={4} />
      </>
    );
  // pellet
  return <ellipse rx={38} ry={32} fill={fill} {...line} />;
};

/** Where an actor is drawn among the others: the ground, the back of a container, what is in it, its front, the rest. */
const rankOf = (b: PlacedBox, part: "back" | "front" | "whole") => {
  if (b.layer === "ground") return 0;
  if (part === "back") return 1;
  if (part === "front") return 3;
  // Something put into a container goes behind its front once it has passed the rim, not when it starts to move.
  if (b.in && (!b.moving || b.t > 0.5)) return 2;
  return 4;
};

export const Tableau: React.FC<Props> = (props) => {
  const frame = useCurrentFrame();
  const { slot } = useScene();
  const plan = planOfScene(slot);
  for (const a of plan.actors) for (const t of a.tracks) span(t.start, t.end, t.move === "pop" || t.move === "slide" || t.move === "drop");
  for (const g of plan.ghosts) span(g.start, g.start + g.fadeFrames);
  for (const l of plan.labels) span(l.start, l.start + l.inFrames);

  const items = boxesAt(plan, frame, feelEase).flatMap((b, order) => {
    const draw = (part: "back" | "front" | "whole") => {
      const rank = rankOf(b, part);
      const name = part === "whole" ? b.art : `${b.art}-${part}`;
      const node = name ? <Art name={name} x={b.x} y={b.y} scale={b.s} /> : (
        <g data-box="art" data-name={`token-${b.token}`} transform={`translate(${b.x} ${b.y}) scale(${b.s})`}>
          <Token kind={b.token ?? "dot"} accent={b.accent === true} />
        </g>
      );
      return { rank, order, key: `${b.key}:${part}`, o: b.o, node };
    };
    return b.container ? [draw("back"), draw("front")] : [draw("whole")];
  });
  items.sort((a, b) => a.rank - b.rank || a.order - b.order);
  // Every label of the scene is a sibling of the others (path steps.N.labels.K): one size, the size at which the longest
  // fits, so one long label does not shrink alone (issue #170; core/renderer/siblings.mjs).
  const labelSize = siblingSize(plan.labels.flatMap((l) => l.labels), 48);

  return (
    <AbsoluteFill>
      {items.map((it) => (
        <Svg key={it.key} opacity={it.o}>
          {it.node}
        </Svg>
      ))}
      <Svg>
        {ghostsAt(plan, frame).map((g, i) => (
          <rect key={i} data-box="decor" data-name="ghost" x={g.x - g.w / 2} y={g.y - g.h / 2} width={g.w} height={g.h} rx={30} fill="none" stroke={C.ink} strokeWidth={4} strokeOpacity={0.5 * g.o} strokeDasharray="12 10" />
        ))}
      </Svg>
      {labelsAt(plan, frame).flatMap((l) =>
        l.labels.map((text, k) => (
          <Chip key={`${l.step}.${k}`} x={540} y={l.y + k * 96} p={l.o} size={labelSize} tone={l.tone} path={`steps.${l.step}.labels.${k}`}>
            {text}
          </Chip>
        )),
      )}
      {props.title ? (
        <Title y={230} size={110} p={pop(frame, 0, 12)} at={0} path="title">
          {props.title}
        </Title>
      ) : null}
    </AbsoluteFill>
  );
};
