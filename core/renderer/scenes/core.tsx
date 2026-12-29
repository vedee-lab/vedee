import React, { useContext } from "react";
import { evolvePath } from "@remotion/paths";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { artBox, titleBox } from "../camera";
import { Chip, chipExtent, isBlank, siblingSize } from "../chrome";
import { leaderOf, placeCallouts, type Box } from "../callout-place";
import { useMarks } from "../marks";
import { Art, DrawContext, getArtParts, type Opening } from "../registry";
import { groundShadow } from "../ground-shadow";
import { C } from "../theme";
import { drawIn, ease, pop, span, useScene } from "../timing";
import { Journey } from "../gsap/journey";
import { Morph } from "../gsap/morph";
import { Units } from "../gsap/units";
import { Compare, Stat } from "./data";
import { OpenStage } from "./open-stage";
import { Stamp, Svg, Title } from "./parts";
import { drawnBox, Tableau } from "./tableau";

// Scenes every channel gets. They know nothing about any topic: illustrations come in by name.

type SideSpec = { tag?: string; art: string; note?: string; label?: string; at?: string };

const BALANCE_SETTLE = 84;

// Widest a label may be when the frame is split into 2 or 3 columns, leaving a gap between neighbours.
const COLUMN = { 2: 480, 3: 320 } as const;

export const Versus: React.FC<{ title: string; subtitle: string; tagline: string; left: SideSpec; right: SideSpec }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const sides = [
    { ...p.left, x: 290, from: 14, side: "left" },
    { ...p.right, x: 790, from: 20, side: "right" },
  ];
  // Sibling labels share one size (the two tags, the two notes).
  const tagSize = siblingSize([p.left.tag, p.right.tag], 40, COLUMN[2], [mark("left.tag"), mark("right.tag")]);
  const noteSize = siblingSize([p.left.note, p.right.note], 42, COLUMN[2], [mark("left.note"), mark("right.note")]);
  return (
    <AbsoluteFill>
      {/* One line always: a longer title shrinks to fit instead of wrapping into the subtitle. */}
      <Title y={210 + (170 - Math.min(170, Math.floor(1500 / Math.max(p.title.length, 1)))) / 2} size={Math.min(170, Math.floor(1500 / Math.max(p.title.length, 1)))} p={pop(frame, 0, 12)} at={0} path={"title"} mark={mark("title")}>
        {p.title}
      </Title>
      <Title y={410} size={72} p={ease(frame, 6)} at={6} color={C.ink} weight={700} path={"subtitle"} mark={mark("subtitle")}>
        {p.subtitle}
      </Title>
      <Title y={506} size={50} p={ease(frame, 10)} at={10} color={C.ink} weight={500} path={"tagline"} mark={mark("tagline")}>
        {p.tagline}
      </Title>
      {sides.map((s) => (
        <Svg key={s.x} opacity={ease(frame, s.from, 10)}>
          <Art name={s.art} x={s.x} y={860 + (1 - ease(frame, s.from, 14)) * 60} scale={1.12} draw={drawIn(frame, s.from)} />
        </Svg>
      ))}
      {sides.map((s, i) => (
        <React.Fragment key={s.x}>
          <Chip x={s.x} y={680} p={pop(frame, s.from + 4)} rotate={i ? 2 : -2} size={tagSize} maxWidth={COLUMN[2]} path={`${s.side}.tag`} mark={mark(`${s.side}.tag`)}>
            {s.tag}
          </Chip>
          <Chip x={s.x} y={1130} p={pop(frame, cue(s.at))} tone={i ? "red" : "green"} size={noteSize} maxWidth={COLUMN[2]} path={`${s.side}.note`} mark={mark(`${s.side}.note`)}>
            {s.note}
          </Chip>
        </React.Fragment>
      ))}
      <Chip x={540} y={770} p={pop(frame, 26)} tone="red" rotate={-8} size={56}>
        VS
      </Chip>
    </AbsoluteFill>
  );
};


export const StampScene: React.FC<{ word: string; at?: string; chips: { text: string; at?: string }[] }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  // The card comes in with its word, never before it: a card with nothing on it is not drawn (check "no-empty-card",
  // structural; ADR 0021). A stamp with no word draws nothing at all.
  const at = cue(p.at, 8);
  const hasWord = !isBlank(p.word);
  const card = hasWord ? ease(frame, at, 12) : 0;
  const chipSize = siblingSize(p.chips.map((c) => c.text), 44, 968, p.chips.map((_, i) => mark(`chips.${i}.text`)));
  return (
    <AbsoluteFill>
      <div
        data-card="stamp"
        style={{
          position: "absolute",
          left: 150,
          top: 290,
          width: 780,
          height: 760,
          background: C.card,
          border: `4px solid ${C.ink}`,
          borderRadius: 10,
          boxShadow: `8px 10px 0 rgba(59,42,29,0.2)`,
          opacity: card,
          translate: `0 ${(1 - card) * 50}px`,
          rotate: "-1deg",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 310,
            top: -24,
            width: 160,
            height: 44,
            background: "rgba(226,201,130,0.9)",
            rotate: "2deg",
          }}
        />
      </div>
      {/* The first chip's top is about 712 (760 less half a chip): a ring around the word stays above it. */}
      <Stamp x={540} y={520} word={p.word} at={at} size={170} path={"word"} mark={mark("word")} ringBelow={712 - 520 - 16} />
      {p.chips.map((c, i) => (
        <Chip key={i} x={540 + (i % 2 ? 60 : -60) * (i < 2 ? 1 : 0)} y={760 + i * 120} p={pop(frame, cue(c.at))} rotate={i % 2 ? 1.5 : -1.5} size={chipSize} path={`chips.${i}.text`} mark={mark(`chips.${i}.text`)}>
          {c.text}
        </Chip>
      ))}
    </AbsoluteFill>
  );
};


const SPOT_ART = { x: 540, y: 800, scale: 1.5 };
export const Spot: React.FC<{ art: string; word: string; at?: string }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  // The shadow stands at the foot of what is drawn (#173: under a small bowl it stood at the foot of its square).
  const b = drawnBox(p.art);
  const shadow = groundShadow({ left: SPOT_ART.x + b.left * SPOT_ART.scale, right: SPOT_ART.x + b.right * SPOT_ART.scale, top: SPOT_ART.y + b.top * SPOT_ART.scale, bottom: SPOT_ART.y + b.bottom * SPOT_ART.scale });
  return (
    <AbsoluteFill>
      <Title y={330} size={130} p={pop(frame, cue(p.at))} at={cue(p.at)} path={"word"} mark={mark("word")}>
        {p.word}
      </Title>
      <Svg opacity={ease(frame, 0, 10)}>
        <ellipse data-shadow="" cx={shadow.cx} cy={shadow.cy} rx={shadow.rx} ry={shadow.ry} fill="rgba(59,42,29,0.12)" />
        <Art name={p.art} x={SPOT_ART.x} y={SPOT_ART.y} scale={SPOT_ART.scale} draw={drawIn(frame, 0)} />
      </Svg>
    </AbsoluteFill>
  );
};


export const Balance: React.FC<{ title: string; titleAt?: string; left: SideSpec; right: SideSpec }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  // The beam rocks, then settles level: neither side "wins".
  // The beam swings and dies down: under 0.4° by frame 84 (7·e^-3), reported as a motion span for the layout check.
  span(0, BALANCE_SETTLE, true);
  const tilt = 7 * Math.sin(frame / 9) * Math.exp(-frame / 28);
  const rad = (tilt * Math.PI) / 180;
  const pans = [-1, 1].map((d) => ({ x: 540 + d * 330 * Math.cos(rad), y: 640 + d * 330 * Math.sin(rad) }));
  const enter = ease(frame, 0, 12);
  const noteSize = siblingSize([p.left.note, p.right.note], 44, COLUMN[2], [mark("left.note"), mark("right.note")]);
  return (
    <AbsoluteFill>
      <Title y={320} size={92} p={pop(frame, cue(p.titleAt, 4))} at={cue(p.titleAt, 4)} path={"title"} mark={mark("title")}>
        {p.title}
      </Title>
      <Svg opacity={enter}>
        <path d="M505,640 L575,640 L610,1130 L470,1130 Z" fill={C.tan} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        <rect x={400} y={1120} width={280} height={30} rx={10} fill={C.tan} stroke={C.ink} strokeWidth={5} />
        <g transform={`rotate(${tilt} 540 640)`}>
          <rect x={190} y={628} width={700} height={24} rx={12} fill={C.tan} stroke={C.ink} strokeWidth={5} />
        </g>
        <circle cx={540} cy={640} r={24} fill={C.card} stroke={C.ink} strokeWidth={5} />
        {pans.map((pan, i) => (
          <g key={i}>
            <path d={`M${pan.x},${pan.y} L${pan.x - 120},${pan.y + 230} M${pan.x},${pan.y} L${pan.x + 120},${pan.y + 230}`} stroke={C.ink} strokeWidth={4} />
            <ellipse cx={pan.x} cy={pan.y + 232} rx={150} ry={20} fill={C.card} stroke={C.ink} strokeWidth={5} />
            <Art name={i ? p.right.art : p.left.art} x={pan.x} y={pan.y + 130} scale={0.6} draw={drawIn(frame, 0)} />
          </g>
        ))}
      </Svg>
      <Chip x={250} y={1020} p={pop(frame, cue(p.left.at))} tone="green" size={noteSize} rotate={-2} maxWidth={COLUMN[2]} path={"left.note"} mark={mark("left.note")}>
        {p.left.note}
      </Chip>
      <Chip x={830} y={1020} p={pop(frame, cue(p.right.at))} tone="red" size={noteSize} rotate={2} maxWidth={COLUMN[2]} path={"right.note"} mark={mark("right.note")}>
        {p.right.note}
      </Chip>
    </AbsoluteFill>
  );
};


export const Poll: React.FC<{ title: string; emblem?: string; left: SideSpec; right: SideSpec }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  // With an emblem, the two choices sit lower and the emblem gets its own band under the title, so that
  // nothing overlaps it. (The usual emblem is the map of Vietnam, which may never be partly covered: law L-001.)
  const y = p.emblem ? 915 : 800;
  const scale = p.emblem ? 1.02 : 1.15;
  const sides = [
    { ...p.left, x: 290, tone: "green" as const, side: "left" },
    { ...p.right, x: 790, tone: "red" as const, side: "right" },
  ];
  const labelSize = siblingSize([p.left.label, p.right.label], 46, COLUMN[2], [mark("left.label"), mark("right.label")]);
  return (
    <AbsoluteFill>
      <Title y={270} size={84} p={pop(frame, 2)} at={2} path={"title"} mark={mark("title")}>
        {p.title}
      </Title>
      {p.emblem ? (
        <Svg opacity={ease(frame, 0, 14)}>
          <Art name={p.emblem} x={540} y={545} scale={0.42} draw={drawIn(frame, 0)} />
        </Svg>
      ) : null}
      {sides.map((s, i) => (
        <Svg key={i} opacity={ease(frame, 6 + i * 5, 10)}>
          <Art name={s.art} x={s.x} y={y + (1 - ease(frame, 6 + i * 5, 14)) * 60} scale={scale} draw={drawIn(frame, 6 + i * 5)} />
        </Svg>
      ))}
      {sides.map((s, i) => {
        const a = cue(s.at);
        const pulse = 1 + 0.07 * Math.sin(Math.max(0, frame - a) / 4) * (frame >= a ? 1 : 0);
        return (
          <Chip key={i} x={s.x} y={y + 200 * scale + 52} p={pop(frame, 14 + i * 4) * pulse} tone={s.tone} size={labelSize} maxWidth={COLUMN[2]} path={`${s.side}.label`} mark={mark(`${s.side}.label`)}>
            {s.label}
          </Chip>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- callouts (one illustration, labels on cue)

const CALLOUT_SLOTS: [number, number][] = [
  [210, 500],
  [870, 500],
  [190, 1060],
  [890, 1060],
  [540, 1150],
  [540, 370],
];

/** The art's place in a callouts scene: its centre and scale (the picture is a 400×400 box). */
const CALLOUT_ART = { x: 540, y: 780, scale: 1.5 };

export const Callouts: React.FC<{ art: string; callouts: { text: string; at?: string; part?: string }[] }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const enter = ease(frame, 0, 12);
  const boxes = getArtParts(p.art);
  const size = siblingSize(p.callouts.map((a) => a.text), 42, 968, p.callouts.map((_, k) => mark(`callouts.${k}.text`)));
  // A label with a part goes next to that part, outside the picture; one without keeps its slot. The art floats a few
  // pixels, but the places are worked out at rest, so a frame stays a function of its number.
  const toScene = (b: Box): Box => ({ left: CALLOUT_ART.x + b.left * CALLOUT_ART.scale, right: CALLOUT_ART.x + b.right * CALLOUT_ART.scale, top: CALLOUT_ART.y + b.top * CALLOUT_ART.scale, bottom: CALLOUT_ART.y + b.bottom * CALLOUT_ART.scale });
  const slots = p.callouts.map((_, i) => ({ x: CALLOUT_SLOTS[i % CALLOUT_SLOTS.length][0], y: CALLOUT_SLOTS[i % CALLOUT_SLOTS.length][1] }));
  const partBoxes = p.callouts.map((c) => (c.part && boxes?.parts[c.part] ? toScene(boxes.parts[c.part]) : null));
  const sizes = p.callouts.map((c) => chipExtent(c.text, size));
  const fixed = slots.flatMap((s, i) => (partBoxes[i] ? [] : [{ left: s.x - sizes[i].w / 2, right: s.x + sizes[i].w / 2, top: s.y - sizes[i].h / 2, bottom: s.y + sizes[i].h / 2 }]));
  const places = boxes ? placeCallouts(sizes, partBoxes, toScene(boxes.picture), fixed, slots, Object.values(boxes.parts).map(toScene)) : slots;
  return (
    <AbsoluteFill>
      <Svg opacity={enter}>
        <g>
          <Art name={p.art} x={CALLOUT_ART.x} y={CALLOUT_ART.y + (1 - enter) * 50 + Math.sin(frame / 22) * 6} scale={CALLOUT_ART.scale} draw={drawIn(frame, 0)} />
        </g>
      </Svg>
      {/* The leader lines: a thin line from each label to its part, growing as the label pops up. */}
      <Svg>
        {p.callouts.map((c, i) => {
          const part = partBoxes[i];
          if (!part) return null;
          const t = pop(frame, cue(c.at, 10 + i * 6));
          if (t <= 0) return null;
          const chip = { left: places[i].x - sizes[i].w / 2, right: places[i].x + sizes[i].w / 2, top: places[i].y - sizes[i].h / 2, bottom: places[i].y + sizes[i].h / 2 };
          // The line placeCallouts kept clear of the parts it does not point at.
          const { x1, y1, x2: tx, y2: ty } = leaderOf(chip, part);
          const from = { x: x1, y: y1 };
          const k = Math.min(1, t);
          return (
            <g key={i}>
              <line x1={from.x} y1={from.y} x2={from.x + (tx - from.x) * k} y2={from.y + (ty - from.y) * k} stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
              <circle cx={tx} cy={ty} r={7 * k} fill={C.red} stroke={C.ink} strokeWidth={2} />
            </g>
          );
        })}
      </Svg>
      {p.callouts.map((c, i) => (
        <Chip key={i} x={places[i].x} y={places[i].y} p={pop(frame, cue(c.at, 10 + i * 6))} rotate={i % 2 ? 2 : -2} size={size} path={`callouts.${i}.text`} mark={mark(`callouts.${i}.text`)}>
          {c.text}
        </Chip>
      ))}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- lineup (2–4 illustrations side by side)

const LINEUP: Record<number, { scale: number; at: [number, number][] }> = {
  2: { scale: 1.0, at: [[290, 780], [790, 780]] },
  3: { scale: 0.74, at: [[200, 780], [540, 780], [880, 780]] },
  4: { scale: 0.8, at: [[290, 600], [790, 600], [290, 1010], [790, 1010]] },
};

export const Lineup: React.FC<{
  title?: string;
  arrows?: boolean;
  items: { art: string; label: string; at?: string }[];
}> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const layout = LINEUP[Math.min(4, Math.max(2, p.items.length))];
  const half = 200 * layout.scale;
  const labelColumn = COLUMN[p.items.length === 3 ? 3 : 2];
  const labelSize = siblingSize(
    p.items.slice(0, 4).map((it) => it.label),
    p.items.length === 3 ? 34 : 40,
    labelColumn,
    p.items.slice(0, 4).map((_, i) => mark(`items.${i}.label`)),
  );
  const drawOn = useContext(DrawContext).on;
  return (
    <AbsoluteFill>
      {p.title ? (
        <Title y={270} size={84} p={pop(frame, 2)} at={2} path={"title"} mark={mark("title")}>
          {p.title}
        </Title>
      ) : null}
      <Svg>
        {p.items.slice(0, 4).map((it, i) => {
          const [x, y] = layout.at[i];
          const s = pop(frame, cue(it.at, 8 + i * 8));
          const next = layout.at[i + 1];
          const arrow = next ? `M${x + half * 0.8},${y} L${next[0] - half * 0.8},${y} m-22,-18 l22,18 l-22,18` : "";
          return (
            <g key={i}>
              {s > 0 ? <Art name={it.art} x={x} y={y} scale={layout.scale * s} draw={drawIn(frame, cue(it.at, 8 + i * 8))} /> : null}
              {p.arrows && next && next[1] === y && pop(frame, cue(p.items[i + 1].at, 16 + i * 8)) > 0 ? (
                <path
                  d={arrow}
                  fill="none"
                  stroke={C.ink}
                  strokeWidth={7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  // Drawn on from tail to head when the direction draws things on; otherwise it pops in.
                  {...(drawOn ? evolvePath(drawIn(frame, cue(p.items[i + 1].at, 16 + i * 8)), arrow) : { opacity: Math.min(1, pop(frame, cue(p.items[i + 1].at, 16 + i * 8))) })}
                />
              ) : null}
            </g>
          );
        })}
      </Svg>
      {p.items.slice(0, 4).map((it, i) => {
        const [x, y] = layout.at[i];
        return (
          <Chip key={i} x={x} y={y + half + 46} p={pop(frame, cue(it.at, 8 + i * 8) + 3)} size={labelSize} maxWidth={labelColumn} path={`items.${i}.label`} mark={mark(`items.${i}.label`)}>
            {it.label}
          </Chip>
        );
      })}
    </AbsoluteFill>
  );
};

/**
 * Where a scene's pictures sit at rest, by the numbers it places them with: a scene component's `boxes` (the camera
 * keeps them in the frame, camera.ts). Set here, beside the scene, so registering the scene registers its bounds.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const bounded = <P,>(scene: React.FC<any>, boxes: (props: P) => Box[]) => Object.assign(scene, { boxes });
// A title is kept in view with the pictures: the camera pins a title in the margins, so a picture carried up would reach it.
bounded<{ title: string; subtitle: string; tagline: string }>(Versus, (p) => {
  const size = Math.min(170, Math.floor(1500 / Math.max(p.title.length, 1)));
  return [titleBox(p.title, 210 + (170 - size) / 2, size), titleBox(p.subtitle, 410, 72), titleBox(p.tagline, 506, 50), artBox(290, 860, 1.12), artBox(790, 860, 1.12)];
});
bounded<{ word: string }>(Spot, (p) => [titleBox(p.word, 330, 130), artBox(540, 800, 1.5)]);
bounded<unknown>(Callouts, () => [artBox(540, 780, 1.5, 16)]);
// The pans rock a little before they settle (BALANCE_SETTLE).
bounded<{ title: string }>(Balance, (p) => [titleBox(p.title, 320, 92), artBox(210, 770, 0.6, 30), artBox(870, 770, 0.6, 30)]);
bounded<{ title?: string; items: unknown[] }>(Lineup, (p) => {
  const layout = LINEUP[Math.min(4, Math.max(2, p.items.length))];
  const art = layout.at.slice(0, Math.min(4, p.items.length)).map(([x, y]) => artBox(x, y, layout.scale));
  return p.title ? [titleBox(p.title, 270, 84), ...art] : art;
});

/**
 * The cues of what a scene draws first, for one that can open on an empty frame (schedule.mjs `waitFrames`): set
 * beside the scene like its boxes. null: something is drawn from the first frame.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const opening = <P,>(scene: React.FC<any>, opens: (props: P) => Opening[] | null) => Object.assign(scene, { opens });
opening<{ at?: string; chips: { at?: string }[] }>(StampScene, (p) => [{ at: p.at, fallback: 8 }, ...p.chips.map((c) => ({ at: c.at, fallback: 4 }))]);
opening<{ title?: string; items: { at?: string }[] }>(Lineup, (p) => (p.title ? null : p.items.slice(0, 4).map((it, i) => ({ at: it.at, fallback: 8 + i * 8 }))));

// The open stage draws the whole frame: the captions stand on it (registry.tsx `getSceneFill`).
Object.assign(OpenStage, { fills: "stage" });

export const coreScenes = {
  versus: Versus,
  stamp: StampScene,
  spot: Spot,
  balance: Balance,
  poll: Poll,
  callouts: Callouts,
  lineup: Lineup,
  stat: Stat,
  compare: Compare,
  journey: Journey,
  units: Units,
  morph: Morph,
  tableau: Tableau,
  "open-stage": OpenStage,
};
