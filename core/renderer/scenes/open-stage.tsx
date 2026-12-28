import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraAt, cameraTransform, openPlanOf, piecesAt, placeOf, placesAt, posesAt, type Matter, type OpenProps, type Wipe } from "../actors/open.mjs";
import { CAPTION_SHADE, CaptionShade, Chip } from "../chrome";
import { applyMoves } from "../moving";
import { Art, getSvgArt } from "../registry";
import { C } from "../theme";
import { ease, pop, span, useScene } from "../timing";
import { ArtClipContext } from "../zones";
import { Svg, Title } from "./parts";

// The open stage (ADR 0035): the storyboard places and moves everything itself. What stays fixed is what the laws ask:
// the rows of the captions are shaded (CaptionShade, chrome.tsx, law L-004), so the picture can fill the whole frame; the words
// are drawn over the picture and outside the camera (law L-005), and every frame is a function of its number
// (actors/open.mjs). Behind everything is the place where the story happens, always covering the frame.

/** A place: a drawing of the whole frame that stands still. Only what its illustrator marked data-move moves in it. */
const Place: React.FC<{ name: string; o: number; camera: string }> = ({ name, o, camera }) => {
  const seconds = useCurrentFrame() / useVideoConfig().fps;
  const art = getSvgArt(name);
  if (!art) throw new RangeError(`open-stage: the place "${name}" has no drawing`);
  return (
    <Svg opacity={o}>
      <g transform={camera}>
        <svg x={0} y={0} width={1080} height={1920} viewBox={art.viewBox} dangerouslySetInnerHTML={{ __html: applyMoves(art.inner, seconds) }} />
      </g>
    </Svg>
  );
};

/** What stands on the stage sinks into the dark where the captions begin, down to the bottom: a flame or a pan in close-up never comes back under them. */
const SINK = `linear-gradient(to bottom, #000 ${CAPTION_SHADE.from}px, rgba(0,0,0,${(1 - CAPTION_SHADE.opacity).toFixed(2)}) ${CAPTION_SHADE.solid}px)`;

/** What of an actor's 400-unit box is shown: from one side, or from its centre. */
const Reveal: React.FC<{ id: string; wipe: Wipe; show: number }> = ({ id, wipe, show }) => {
  const d = 420 * show;
  return (
    <clipPath id={id}>
      {wipe === "iris" ? <circle r={300 * show} /> : <rect x={wipe === "left" ? 210 - d : -210} y={wipe === "up" ? 210 - d : -210} width={wipe === "left" || wipe === "right" ? d : 420} height={wipe === "up" || wipe === "down" ? d : 420} />}
    </clipPath>
  );
};

const fillOf = (color: string | undefined, fallback: string) => (color === undefined ? fallback : color in C ? C[color as keyof typeof C] : color);

const Piece: React.FC<{ e: Matter; p: ReturnType<typeof piecesAt>[number]; puff: string }> = ({ e, p, puff }) => {
  const at = `translate(${p.x} ${p.y})`;
  const leaving = Math.min(1, (1 - p.t) * 4) * Math.min(1, p.t * 8);
  const s = p.size;
  // Steam and smoke have no edge: a soft gradient, wider than the size asked for since its rim is empty.
  if (e.kind === "puff") return <circle transform={at} r={s * 1.7 * (0.5 + p.t)} fill={`url(#${puff})`} fillOpacity={(0.6 * Math.sin(Math.PI * Math.min(1, p.t + 0.08))).toFixed(3)} />;
  if (e.kind === "bubble") return <circle transform={at} r={s * (0.6 + 0.5 * p.t)} fill={fillOf(e.color, "#FFFFFF")} fillOpacity={(0.45 * leaving).toFixed(3)} stroke="#FFFFFF" strokeWidth={s * 0.2} strokeOpacity={(0.9 * leaving).toFixed(3)} />;
  if (e.kind === "spark") return <circle transform={at} r={s * (1 - 0.6 * p.t)} fill={fillOf(e.color, C.red)} fillOpacity={leaving.toFixed(3)} />;
  const line = { stroke: "#000000", strokeOpacity: (0.35 * leaving).toFixed(3), strokeWidth: s * 0.16, fillOpacity: leaving.toFixed(3) };
  if (e.kind === "grain") return <ellipse transform={`${at} rotate(${p.turn})`} rx={s} ry={s * 0.45} fill={fillOf(e.color, C.card)} {...line} />;
  if (e.kind === "drop") return <path transform={at} d={`M0 ${-s * 1.5} Q${s} 0 0 ${s} Q${-s} 0 0 ${-s * 1.5}Z`} fill={fillOf(e.color, C.blue)} {...line} />;
  return <path transform={`${at} rotate(${p.turn})`} d={`M${-s} ${-s * 0.2} L${-s * 0.1} ${-s * 0.7} L${s} ${-s * 0.1} L${s * 0.3} ${s * 0.6} Z`} strokeLinejoin="round" fill={fillOf(e.color, C.tan)} {...line} />;
};

export const OpenStage: React.FC<OpenProps> = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { slot, cue } = useScene();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const plan = openPlanOf(slot);
  for (const m of plan.moves) span(m.start, m.end, true);
  for (const t of Object.values(plan.camera).flat()) span(t.start, t.end, true);
  for (const p of plan.places.slice(1)) span(p.start, p.end, true);
  const poses = posesAt(plan, frame, fps);
  const camera = cameraTransform(cameraAt(plan, frame));

  const matter = (under: string | undefined) =>
    plan.emit.flatMap((e, i) => {
      if (e.under !== under) return [];
      const pieces = piecesAt(e, frame);
      if (!pieces.length) return [];
      const base = e.on ? placeOf(plan, poses, e.on) : { transform: "", o: 1 };
      return [
        <Svg key={`matter-${i}`} opacity={base.o}>
          {e.kind === "puff" ? (
            <defs>
              <radialGradient id={`puff-${uid}-${i}`}>
                <stop offset="0.15" stopColor={fillOf(e.color, C.ink)} />
                <stop offset="1" stopColor={fillOf(e.color, C.ink)} stopOpacity={0} />
              </radialGradient>
            </defs>
          ) : null}
          <g transform={`${camera} ${base.transform}`}>
            {pieces.map((p) => (
              <Piece key={p.i} e={e} p={p} puff={`puff-${uid}-${i}`} />
            ))}
          </g>
        </Svg>,
      ];
    });

  return (
    <AbsoluteFill>
      {placesAt(plan, frame).map((p) => (
        <Place key={`place-${p.i}`} name={p.art} o={p.o} camera={camera} />
      ))}
      <AbsoluteFill style={{ maskImage: SINK, WebkitMaskImage: SINK }}>
        {/* The words are drawn over the stage and the captions in their shade: no hole is cut for them. */}
        <ArtClipContext.Provider value={null}>
          {plan.actors.map((a) => {
            const { transform, o } = placeOf(plan, poses, a.name);
            const show = poses.get(a.name)?.show ?? 1;
            const seen = o > 0.004 && show > 0;
            const id = `show-${uid}-${a.name}`;
            return (
              <React.Fragment key={a.name}>
                {matter(a.name)}
                {seen ? (
                  <Svg opacity={o}>
                    {show < 1 ? (
                      <defs>
                        <Reveal id={id} wipe={a.wipe ?? "up"} show={show} />
                      </defs>
                    ) : null}
                    <g transform={`${camera} ${transform}`}>
                      <g clipPath={show < 1 ? `url(#${id})` : undefined}>
                        <Art name={a.art} x={0} y={0} />
                      </g>
                    </g>
                  </Svg>
                ) : null}
              </React.Fragment>
            );
          })}
          {matter(undefined)}
        </ArtClipContext.Provider>
      </AbsoluteFill>
      <CaptionShade />
      {plan.words.map((w, i) => {
        const at = w.at ? cue(w.at) : 0;
        const gone = w.end === null ? 0 : ease(frame, w.end, 8);
        if (frame < at || gone >= 1) return null;
        if (w.style === "label")
          return (
            <Chip key={i} x={w.x ?? 540} y={w.y} p={pop(frame, at) * (1 - gone)} size={w.size ?? 46} path={`words.${i}.text`}>
              {w.text}
            </Chip>
          );
        return (
          <div key={i} style={{ position: "absolute", inset: 0, opacity: 1 - gone }}>
            <Title y={w.y} size={w.size ?? 120} p={pop(frame, at)} at={at} path={`words.${i}.text`}>
              {w.text}
            </Title>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
