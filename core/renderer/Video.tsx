import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, continueRender, delayRender, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Caption, ChapterChip, QuestionPill } from "./chrome";
import { DrawContext, getScene, getSceneVfx } from "./registry";
import { focusScale } from "./gsap/focus";
import { TitleStyleContext } from "./gsap/titles";
import { MarkContext } from "./marks";
import { PaperFinish } from "./paper";
import { Music, sceneSfxEvents, Sfx } from "./sound";
import { Ambience, Backdrop, Background, Stage } from "./stage";
import { ArtClipContext, ClearingsContext, freeRects, TextZonesContext, type Clearing, type Zone } from "./zones";
import { buildSchedule, CameraContext, ease, findCue, SceneContext, type ChapterSlot, type SceneSlot } from "./timing";
import { useFontReady } from "./theme";
import type { VideoProps } from "./types";
import { Effects, Grain, motionStyle, motionView, MOTIONS, TARGETS, resolveEffects, shakeOffset, shakeXY, transitionFrames, transitionHolds, TRANSITIONS, transitionStyle, type Motion, type Transition } from "./vfx";

const oneOf = <T extends string>(names: readonly T[], value: string, what: string, sceneId: string): T => {
  if (!names.includes(value as T)) throw new Error(`Scene "${sceneId}": unknown ${what} "${value}". Known: ${names.join(", ")}`);
  return value as T;
};

/**
 * The picture of one scene: its content, camera move, effects and the way it arrives.
 * It stays mounted for `leave.frames` after the scene ends, while the next scene arrives over it: fading out,
 * or held as it is when the next scene's transition needs it.
 */
export const SceneVisual: React.FC<{
  slot: SceneSlot;
  transition: Transition;
  motion: Motion;
  chapterId: string;
  stage: VideoProps["stage"];
  leave: { frames: number; holds: boolean };
}> = ({
  slot,
  // eslint-disable-next-line @remotion/non-pure-animation -- a prop name, not a CSS transition
  transition,
  motion,
  chapterId,
  stage,
  leave,
}) => {
  const frame = useCurrentFrame();
  const Scene = getScene(slot.spec.type, slot.spec.id);
  const effects = useMemo(() => resolveEffects(slot, getSceneVfx(slot.spec.type)), [slot]);
  const hits = effects.filter((e) => e.type === "shake").map((e) => e.frame);
  const { style, covers } = transitionStyle(transition, frame);
  // A new list each frame: filled by the scene's texts while it renders, read by its effects (zones.ts).
  const zones: Zone[] = [];
  const clearings: Clearing[] = [];
  const clipId = `art-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const leaving = leave.holds ? 1 : 1 - ease(frame, slot.duration, leave.frames);
  // A focus move (the camera closing in on one point on a cue) takes the place of the scene's slow camera move.
  const focus = slot.spec.focus;
  const [fx, fy] = focus ? TARGETS[focus.target as keyof typeof TARGETS] ?? TARGETS.center : [540, 806];
  const zoom = focus ? focusScale(frame, focus.at ? findCue(slot, focus.at) : 0, focus.zoom) : 1;
  const camera: React.CSSProperties = focus
    ? { scale: zoom, transformOrigin: `${(fx / 1080) * 100}% ${(fy / 1920) * 100}%` }
    : { ...motionStyle(motion, frame, slot.duration), transformOrigin: "50% 42%" };
  // Where the camera (its move or focus, and the shake) puts a point of the scene: o + s·(p − o) + t, so that a
  // clearing can draw the stage under the scene's pictures with the inverse and stay lined up with the frame.
  const view = focus ? { s: zoom, ox: fx, oy: fy, tx: 0, ty: 0 } : { ...(({ scale, x }) => ({ s: scale, ox: 540, oy: 1920 * 0.42, tx: x, ty: 0 }))(motionView(motion, frame, slot.duration)) };
  const [shx, shy] = shakeXY(frame, hits);
  view.tx += view.s * shx;
  view.ty += view.s * shy;
  return (
    <SceneContext.Provider value={slot}>
      <CameraContext.Provider value={{ scale: zoom, x: fx, y: fy }}>
      <AbsoluteFill style={{ ...style, opacity: (typeof style.opacity === "number" ? style.opacity : 1) * leaving }}>
        {/* A scene that slides in brings the whole stage with it, so what it covers and what it shows match. */}
        {covers ? <Stage spec={stage} chapterId={chapterId} absFrame={slot.from + frame} /> : null}
        <AbsoluteFill style={camera}>
          <AbsoluteFill style={{ translate: shakeOffset(frame, hits) }}>
            {/* The scene's texts register their boxes as it renders; the effects after it keep their pieces off them. */}
            <TextZonesContext.Provider value={zones}>
              <ClearingsContext.Provider value={clearings}>
                <ArtClipContext.Provider value={clipId}>
                  <Scene {...slot.spec.props} />
                </ArtClipContext.Provider>
              </ClearingsContext.Provider>
            </TextZonesContext.Provider>
            <Clearings clearings={clearings} view={view} />
            <ArtClip id={clipId} zones={zones} />
            <ArtClipContext.Provider value={clipId}>
              <Effects slot={slot} effects={effects} zones={zones} />
            </ArtClipContext.Provider>
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>
      </CameraContext.Provider>
    </SceneContext.Provider>
  );
};

/** The edge each text's box is widened by before illustrations are kept out of it, in the scene's pixels. */
const KEEP_OUT_MARGIN = 6;

/**
 * Where the scene's texts really are, measured on the page after it has drawn: the lines of every text marked
 * `data-box="text"` (their glyph boxes, accents included) and the card of any that has a border or a background,
 * in the scene's own 1080×1920 coordinates (the box of `root`, whatever the camera did to it). Measured, not
 * estimated, so that a text a scene draws without registering a zone (zones.ts) is kept clear too.
 */
const measureTexts = (root: HTMLElement): Zone[] => {
  const frame = root.getBoundingClientRect();
  if (!frame.width) return [];
  const k = 1080 / frame.width;
  const out: Zone[] = [];
  const add = (r: DOMRect) => {
    if (r.width < 1 || r.height < 1) return;
    out.push({
      left: Math.floor((r.left - frame.left) * k) - KEEP_OUT_MARGIN,
      top: Math.floor((r.top - frame.top) * k) - KEEP_OUT_MARGIN,
      right: Math.ceil((r.right - frame.left) * k) + KEEP_OUT_MARGIN,
      bottom: Math.ceil((r.bottom - frame.top) * k) + KEEP_OUT_MARGIN,
    });
  };
  for (const el of root.querySelectorAll<HTMLElement>('[data-box="text"]')) {
    const style = getComputedStyle(el);
    if (Number(style.opacity) === 0 || style.visibility === "hidden") continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) add(r);
    const card = parseFloat(style.borderTopWidth) > 0 || !/^rgba\(.*, 0\)$|^transparent$/.test(style.backgroundColor);
    if (card) add(el.getBoundingClientRect());
  }
  return out;
};

/**
 * The clip path the scene's illustrations and steam are drawn through: the frame without the texts and the caption
 * band. Read after the scene has drawn: the zones it registered fill `zones` while it renders, and its texts are
 * measured once it is on the page (a layout effect, so before the frame is painted).
 */
const ArtClip: React.FC<{ id: string; zones: Zone[] }> = ({ id, zones }) => {
  const ref = useRef<SVGSVGElement>(null);
  const [measured, setMeasured] = useState<Zone[]>([]);
  const holds = useRef<number[]>([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- measures after every draw; it sets state only when the boxes changed
  useLayoutEffect(() => {
    const root = ref.current?.parentElement;
    if (!root) return;
    const now = measureTexts(root);
    if (JSON.stringify(now) !== JSON.stringify(measured)) {
      // The frame is not captured until the boxes it was drawn with are the ones measured (a state update made here
      // is not always applied before the page is captured).
      holds.current.push(delayRender("measuring the scene's texts"));
      setMeasured(now);
    } else {
      for (const h of holds.current.splice(0)) continueRender(h);
    }
  });
  return (
    <svg ref={ref} width={0} height={0} style={{ position: "absolute" }}>
      <defs>
        <clipPath id={id}>
          {freeRects([...zones, ...measured]).map((r, i) => (
            <rect key={i} x={r.left} y={r.top} width={r.right - r.left} height={r.bottom - r.top} />
          ))}
        </clipPath>
      </defs>
    </svg>
  );
};

/**
 * What the titles ask to be cleared of the chapter's backdrop (scenes/parts.tsx): the video's own paper, drawn lined
 * up with the frame (the camera's move undone inside), under the scene's pictures (z-index below them, in the same
 * stacking context) and over the stage. The solid part covers the whole of the text; only the margin around it fades.
 */
const Clearings: React.FC<{ clearings: Clearing[]; view: { s: number; ox: number; oy: number; tx: number; ty: number } }> = ({ clearings, view }) => (
  <>
    {clearings.map((c, i) => {
      const x = `linear-gradient(to right, transparent 0, #000 ${Math.round(c.padX * 0.5)}px, #000 ${c.width - Math.round(c.padX * 0.5)}px, transparent ${c.width}px)`;
      const y = `linear-gradient(to bottom, transparent 0, #000 ${Math.round(c.padY * 0.5)}px, #000 ${c.height - Math.round(c.padY * 0.5)}px, transparent ${c.height}px)`;
      return (
        <div
          key={i}
          data-clearing=""
          style={{ position: "absolute", left: c.left, top: c.top, width: c.width, height: c.height, zIndex: -1, opacity: c.shown, overflow: "hidden", maskImage: `${x}, ${y}`, WebkitMaskImage: `${x}, ${y}`, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
        >
          <div
            style={{
              position: "absolute",
              left: -c.left,
              top: -c.top,
              width: 1080,
              height: 1920,
              transformOrigin: `${view.ox}px ${view.oy}px`,
              transform: `scale(${1 / view.s}) translate(${-view.tx}px, ${-view.ty}px)`,
            }}
          >
            <Background />
          </div>
        </div>
      );
    })}
  </>
);

/**
 * Scenes in playing order, each with the transition it arrives with, its camera move, and how it leaves: the next
 * scene's transition decides how long this one stays underneath it, and whether it fades. The video and the layout
 * probe (layout.tsx) both stage scenes from this.
 */
export const playOrder = (chapters: ChapterSlot[], vfx: VideoProps["channel"]["vfx"]) => {
  const scenes = chapters.flatMap((ch, ci) =>
    ch.scenes.map((slot, si) => {
      const first = ci === 0 && si === 0;
      const name = first ? "fade" : (slot.spec.transition ?? (si === 0 ? vfx.transition.chapter : vfx.transition.scene));
      return { slot, chapterId: ch.spec.id, arrival: oneOf(TRANSITIONS, name, "transition", slot.spec.id) };
    }),
  );
  return scenes.map((sc, n) => {
    const motion = sc.slot.spec.motion ?? (vfx.motion === "auto" ? (n % 2 ? "pull-out" : "push-in") : vfx.motion);
    const next = scenes[n + 1]?.arrival ?? "fade";
    return { ...sc, motion: oneOf(MOTIONS, motion, "motion", sc.slot.spec.id), leave: { frames: transitionFrames(next), holds: transitionHolds(next) } };
  });
};

/** One chapter's backdrop: fades in as the chapter starts and out as the next one takes over. */
const ChapterBackdrop: React.FC<{ name?: string; from: number; duration: number }> = ({ name, from, duration }) => {
  const frame = useCurrentFrame();
  return <Backdrop name={name} absFrame={from + frame} opacity={Math.min(ease(frame, 0, 14), 1 - ease(frame, duration, 14))} />;
};

export const VedeeVideo: React.FC<VideoProps> = ({ script, storyboard, timeline, channel, stage, still = false }) => {
  const frame = useCurrentFrame();
  const fontReady = useFontReady();
  const { chapters, durationInFrames } = useMemo(
    () => buildSchedule(script, storyboard, timeline, channel.format.fps, channel.pacing),
    [script, storyboard, timeline, channel],
  );
  if (!fontReady) return null;
  const { vfx, audio } = channel;
  const marks = { roughness: vfx.markRoughness ?? 1.5 };
  const drawing = { on: vfx.drawOn === true };
  const scenes = playOrder(chapters, vfx);
  return (
    <AbsoluteFill>
      {/* The stage: base and texture, each chapter's backdrop cross-fading into the next, then the ambience. */}
      <Background />
      {chapters.map((ch) => (
        <Sequence key={ch.spec.id} from={ch.from} durationInFrames={ch.duration + 14} name={`backdrop ${ch.spec.id}`}>
          <ChapterBackdrop name={stage?.backdrops[ch.spec.id]} from={ch.from} duration={ch.duration} />
        </Sequence>
      ))}
      {stage ? <Ambience type={stage.ambience} amount={stage.amount} absFrame={frame} /> : null}
      <Music chapters={chapters} total={durationInFrames} cfg={audio.music} />

      {/* Pictures. Later scenes sit above earlier ones, so an arriving scene covers the one leaving. */}
      {scenes.map(({ slot, chapterId, arrival, motion, leave }) => {
        return (
          <Sequence key={slot.spec.id} from={slot.from} durationInFrames={slot.duration + leave.frames} name={slot.spec.id}>
            <MarkContext.Provider value={marks}>
              <DrawContext.Provider value={drawing}>
              <TitleStyleContext.Provider value={vfx.titleStyle ?? "pop"}>
                  <SceneVisual
                    slot={slot}
                    transition={arrival}
                    motion={motion}
                    chapterId={chapterId}
                    stage={stage}
                    leave={leave}
                  />
              </TitleStyleContext.Provider>
              </DrawContext.Provider>
            </MarkContext.Provider>
          </Sequence>
        );
      })}

      {/* Chapter furniture and the narration: one continuous take per chapter; scenes are cut to it. */}
      {chapters.map((ch, i) => {
        // Keep the question pill still when the next chapter asks the same question.
        const sameQuestion = i > 0 && chapters[i - 1].spec.question === ch.spec.question;
        return (
          <Sequence key={ch.spec.id} from={ch.from} durationInFrames={ch.duration} name={ch.spec.label || ch.spec.id}>
            {still ? null : <ChapterChip label={ch.spec.label} />}
            <Sequence from={ch.audio.from} durationInFrames={ch.audio.duration + 4} layout="none" name="voice">
              <Audio src={staticFile(ch.audio.file)} />
            </Sequence>
            {i > 0 && audio.sfx.onChapter ? <Sfx events={[{ frame: 0, sound: audio.sfx.onChapter }]} volume={audio.sfx.volume * 0.7} /> : null}
            <Sequence from={sameQuestion ? -30 : 0} layout="none">
              {still ? null : <QuestionPill text={ch.spec.question} />}
            </Sequence>
          </Sequence>
        );
      })}

      {/* Captions and sound effects follow the voice exactly, so they are not part of the transitions. */}
      {scenes.map(({ slot }) => (
        <Sequence key={slot.spec.id} from={slot.from} durationInFrames={slot.duration} name={`${slot.spec.id} captions`}>
          <SceneContext.Provider value={slot}>
            {still ? null : <Caption mode={channel.captions.mode} />}
            <Sfx events={sceneSfxEvents(slot, audio.sfx)} volume={audio.sfx.volume} />
          </SceneContext.Provider>
        </Sequence>
      ))}

      <PaperFinish kind={vfx.paper?.kind} amount={vfx.paper?.amount} seed={vfx.paper?.seed} />
      <Grain amount={vfx.grain} />
    </AbsoluteFill>
  );
};
