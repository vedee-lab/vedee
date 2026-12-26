import React, { useId, useMemo } from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Caption, ChapterChip, QuestionPill } from "./chrome";
import { boundView, type View } from "./camera";
import { DrawContext, FinishContext, getScene, getSceneBoxes, getSceneOpens, getSceneVfx } from "./registry";
import { focusScale } from "./gsap/focus";
import { TitleStyleContext } from "./gsap/titles";
import { KeyLight, Vignette } from "./light";
import { MarkContext } from "./marks";
import { PaperFinish } from "./paper";
import { Music, sceneSfxEvents, Sfx } from "./sound";
import { Ambience, Backdrop, Background, Stage } from "./stage";
import { ArtClipContext, ClearingsContext, freeRects, FxClipContext, TextZonesContext, type Clearing, type Zone } from "./zones";
import { buildSchedule, CameraContext, CaptionsContext, ease, findCue, SceneContext, waitFrames, type ChapterSlot, type SceneSlot } from "./timing";
import { C, useFontReady } from "./theme";
import type { VideoProps } from "./types";
import { Effects, Grain, motionView, MOTIONS, openingScale, TARGETS, resolveEffects, shakeOffset, shakeXY, transitionFrames, transitionHolds, TRANSITIONS, transitionStyle, type Motion, type Transition } from "./vfx";

const oneOf = <T extends string>(names: readonly T[], value: string, what: string, sceneId: string): T => {
  if (!names.includes(value as T)) throw new Error(`Scene "${sceneId}": unknown ${what} "${value}". Known: ${names.join(", ")}`);
  return value as T;
};

/** Below this distance of the scale from 1, a focus's shift is kept as a shift instead of being folded into its point. */
const FOLD_MIN = 1e-3;
/**
 * A focus is a scale about one point, so whatever shift the bounds asked for is folded into that point (o + t/(1 − s)):
 * the labels and titles that follow the camera (CameraContext) then need no second number. Near s = 1 the point runs off
 * to infinity, so there the shift stays a shift: either way a point p of the scene is drawn at o + s(p − o) + t, so the
 * picture never jumps as the scale passes 1 (#152: the shift was dropped at s ≈ 1, a jump of up to 74 px). With every
 * box of a scene inside SAFE at rest (camera.test.mjs) the shift near s = 1 is a fraction of a pixel.
 */
export const foldFocus = (view: View): View =>
  Math.abs(1 - view.s) >= FOLD_MIN ? { ...view, ox: view.ox + view.tx / (1 - view.s), oy: view.oy + view.ty / (1 - view.s), tx: 0, ty: 0 } : view;

/**
 * The picture of one scene: its content, camera move, effects and the way it arrives.
 * It stays mounted for `leave.frames` after the scene ends, while the next scene arrives over it: fading out,
 * or held as it is when the next scene's transition needs it.
 */
export const SceneVisual: React.FC<{
  slot: SceneSlot;
  transition: Transition;
  motion: Motion;
  /** The first scene of the video: its camera settles in at the start (vfx.tsx `openingScale`). */
  opening?: boolean;
  chapterId: string;
  stage: VideoProps["stage"];
  leave: { frames: number; holds: boolean; after?: number };
  /** Frames before this scene arrives: the scene before it stays meanwhile (schedule.mjs `waitFrames`). */
  wait?: number;
}> = ({
  slot,
  // eslint-disable-next-line @remotion/non-pure-animation -- a prop name, not a CSS transition
  transition,
  motion,
  opening,
  chapterId,
  stage,
  leave,
  wait = 0,
}) => {
  const frame = useCurrentFrame();
  const Scene = getScene(slot.spec.type, slot.spec.id);
  const effects = useMemo(() => resolveEffects(slot, getSceneVfx(slot.spec.type)), [slot]);
  const hits = effects.filter((e) => e.type === "shake").map((e) => e.frame);
  const { style, covers } = transitionStyle(transition, frame - wait);
  // A new list each frame: filled by the scene's texts while it renders, read by its effects (zones.ts).
  const zones: Zone[] = [];
  const clearings: Clearing[] = [];
  const clipId = `art-clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const leaving = leave.holds ? 1 : 1 - ease(frame, slot.duration + (leave.after ?? 0), leave.frames);
  // A focus move (the camera closing in on one point on a cue) takes the place of the scene's slow camera move.
  const focus = slot.spec.focus;
  const [fx, fy] = focus ? TARGETS[focus.target as keyof typeof TARGETS] ?? TARGETS.center : [540, 806];
  // The camera has bounds (camera.ts): whatever it is asked for, no named picture of the scene leaves the safe area.
  const boxes = getSceneBoxes(slot.spec.type, slot.spec.props ?? {});
  const want: View = focus
    ? { s: focusScale(frame, focus.at ? findCue(slot, focus.at) : 0, focus.zoom), ox: fx, oy: fy, tx: 0, ty: 0 }
    : (({ scale, x }) => ({ s: opening ? Math.max(scale, openingScale(frame)) : scale, ox: 540, oy: 1920 * 0.42, tx: x, ty: 0 }))(motionView(motion, frame, slot.duration));
  let view = boundView(want, boxes);
  if (focus) view = foldFocus(view);
  const zoom = focus ? view.s : 1;
  const origin = focus ? `${(view.ox / 1080) * 100}% ${(view.oy / 1920) * 100}%` : "50% 42%";
  const camera: React.CSSProperties =
    view.s === 1 && view.tx === 0 && view.ty === 0
      ? { transformOrigin: origin }
      : { scale: view.s, ...(view.tx || view.ty ? { translate: `${view.tx}px ${view.ty}px` } : {}), transformOrigin: origin };
  const [shx, shy] = shakeXY(frame, hits);
  view.tx += view.s * shx;
  view.ty += view.s * shy;
  if (frame < wait) return null;
  return (
    <SceneContext.Provider value={slot}>
      <CameraContext.Provider value={{ scale: zoom, x: focus ? view.ox : fx, y: focus ? view.oy : fy }}>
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
              <FxClipContext.Provider value={`${clipId}-fx`}>
                <Effects slot={slot} effects={effects} zones={zones} />
              </FxClipContext.Provider>
            </ArtClipContext.Provider>
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>
      </CameraContext.Provider>
    </SceneContext.Provider>
  );
};

/**
 * The clip path the scene's illustrations and steam are drawn through: the frame without the texts the scene
 * registered (zones.ts) and the caption band. Read after the scene has drawn: the zones fill while it renders. One
 * path, whole pixels: rects that only touch are antialiased one by one and leave hairline seams that differ between
 * renders.
 */
const ArtClip: React.FC<{ id: string; zones: Zone[] }> = ({ id, zones }) => {
  const path = (forArt: boolean) =>
    freeRects(zones, forArt)
      .map((r) => `M${Math.round(r.left)} ${Math.round(r.top)}H${Math.round(r.right)}V${Math.round(r.bottom)}H${Math.round(r.left)}Z`)
      .join("");
  return (
    <svg width={0} height={0} style={{ position: "absolute" }}>
      <defs>
        {/* For illustrations: not cut for a label's card, which covers them. For steam: kept off the cards too. */}
        <clipPath id={id}>
          <path d={path(true)} />
        </clipPath>
        <clipPath id={`${id}-fx`}>
          <path d={path(false)} />
        </clipPath>
      </defs>
    </svg>
  );
};

/**
 * What the titles ask to be cleared of the chapter's backdrop (scenes/parts.tsx): the video's own paper, drawn lined
 * up with the frame (the camera's move undone inside), under the scene's pictures (z-index below them, in the same
 * stacking context) and over the stage. The solid part covers the whole of the text and its stroke; from there it fades
 * out over the reach of the letters' glows (`fadeX` at the sides, `fadeY` above and below), so it never takes more of the
 * backdrop than the halo does (#173). The map's clearing (vietnam/MapScene.tsx) is an ellipse that fades from `solid`.
 */
const Clearings: React.FC<{ clearings: Clearing[]; view: { s: number; ox: number; oy: number; tx: number; ty: number } }> = ({ clearings, view }) => (
  <>
    {clearings.map((c, i) => {
      // A soft ramp at each edge: a pale area with a visible edge reads as a box. The first EDGE px stay clear.
      const EDGE = 2;
      const side = (dir: string, length: number, feather: number) => {
        const f = Math.max(1, Math.min(feather, length / 2) - EDGE);
        const at = (t: number) => `${(EDGE + f * t).toFixed(1)}px`;
        const back = (t: number) => `${(length - EDGE - f * t).toFixed(1)}px`;
        const steps: [number, string][] = [[0, "transparent"], [0.1, "rgba(0,0,0,0.08)"], [0.3, "rgba(0,0,0,0.28)"], [0.5, "rgba(0,0,0,0.5)"], [0.7, "rgba(0,0,0,0.72)"], [0.9, "rgba(0,0,0,0.92)"], [1, "#000"]];
        return `linear-gradient(${dir}, transparent 0px, ${[...steps.map(([t, col]) => `${col} ${at(t)}`), ...[...steps].reverse().map(([t, col]) => `${col} ${back(t)}`)].join(", ")}, transparent ${length}px)`;
      };
      // An ellipse (the map) keeps its radial fade: smooth, not linear.
      const ellipse = (solid: number) => {
        const at = (t: number) => `${((solid + (1 - solid) * t) * 100).toFixed(1)}%`;
        return `radial-gradient(ellipse closest-side, #000 ${at(0)}, rgba(0,0,0,0.8) ${at(0.2)}, rgba(0,0,0,0.5) ${at(0.45)}, rgba(0,0,0,0.2) ${at(0.7)}, rgba(0,0,0,0.05) ${at(0.9)}, transparent 100%)`;
      };
      const boxed = "fadeX" in c;
      // Across and down are two masks, one on each of two nested boxes: one element with both masks composited
      // ("intersect") left a one-pixel seam of paper at its left edge (#173, ClearingSoft).
      const fade = boxed ? side("to right", c.width, c.fadeX) : ellipse(c.solid);
      const down = boxed ? side("to bottom", c.height, c.fadeY) : null;
      const paper = (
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
      );
      return (
        <div
          key={i}
          data-clearing=""
          style={{
            position: "absolute",
            left: c.left,
            top: c.top,
            width: c.width,
            height: c.height,
            zIndex: -1,
            opacity: c.shown,
            overflow: "hidden",
            maskImage: fade,
            WebkitMaskImage: fade,
          }}
        >
          {down ? <div style={{ position: "absolute", inset: 0, overflow: "hidden", maskImage: down, WebkitMaskImage: down }}>{paper}</div> : paper}
        </div>
      );
    })}
  </>
);

/** Whether a chapter arrives with the chapter sound: a plain cut has nothing arriving, so it makes none. */
export const chapterSounds = (scenes: { chapterId: string; arrival: string }[], chapterId: string) =>
  scenes.find((sc) => sc.chapterId === chapterId)?.arrival !== "cut";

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
  // A scene that would open on an empty middle waits, the one before it of the same chapter still on screen.
  const waits = scenes.map((sc, n) =>
    n === 0 || scenes[n - 1].chapterId !== sc.chapterId
      ? 0
      : waitFrames(sc.slot, getSceneOpens(sc.slot.spec.type, sc.slot.spec.props ?? {}), resolveEffects(sc.slot, getSceneVfx(sc.slot.spec.type)).map((e) => e.frame), transitionFrames(sc.arrival)),
  );
  return scenes.map((sc, n) => {
    const motion = sc.slot.spec.motion ?? (vfx.motion === "auto" ? (n % 2 ? "pull-out" : "push-in") : vfx.motion);
    const next = scenes[n + 1]?.arrival ?? "fade";
    return { ...sc, opening: n === 0, motion: oneOf(MOTIONS, motion, "motion", sc.slot.spec.id), wait: waits[n], leave: { frames: transitionFrames(next), holds: transitionHolds(next), after: waits[n + 1] ?? 0 } };
  });
};

/** One chapter's backdrop: fades in as the chapter starts and out as the next one takes over. */
const ChapterBackdrop: React.FC<{ name?: string; from: number; duration: number; parallax: boolean }> = ({ name, from, duration, parallax }) => {
  const frame = useCurrentFrame();
  const dolly = parallax ? Math.min(1, frame / (duration + 14)) : undefined;
  return <Backdrop name={name} absFrame={from + frame} opacity={Math.min(ease(frame, 0, 14), 1 - ease(frame, duration, 14))} dolly={dolly} />;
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
  const light = vfx.light ?? "none";
  const chapterFrom = chapters.reduce((from, ch) => (ch.from <= frame ? ch.from : from), 0);
  return (
    <AbsoluteFill>
      {/* The stage: base and texture, each chapter's backdrop cross-fading into the next, then the ambience. */}
      <Background />
      {chapters.map((ch) => (
        <Sequence key={ch.spec.id} from={ch.from} durationInFrames={ch.duration + 14} name={`backdrop ${ch.spec.id}`}>
          <ChapterBackdrop name={stage?.backdrops[ch.spec.id]} from={ch.from} duration={ch.duration} parallax={light !== "none"} />
        </Sequence>
      ))}
      <KeyLight light={light} frame={frame} total={durationInFrames} chapterFrame={frame - chapterFrom} paper={C.paper} />
      {stage ? <Ambience type={stage.ambience} amount={stage.amount} absFrame={frame} /> : null}
      <Music chapters={chapters} total={durationInFrames} cfg={audio.music} />

      {/* Pictures. Later scenes sit above earlier ones, so an arriving scene covers the one leaving. */}
      {scenes.map(({ slot, chapterId, arrival, motion, opening, wait, leave }) => {
        return (
          <Sequence key={slot.spec.id} from={slot.from} durationInFrames={slot.duration + leave.after + leave.frames} name={slot.spec.id}>
            <CaptionsContext.Provider value={!still && channel.captions.mode !== "off"}>
            <MarkContext.Provider value={marks}>
              <DrawContext.Provider value={drawing}>
              <FinishContext.Provider value={vfx.finish ?? "none"}>
              <TitleStyleContext.Provider value={vfx.titleStyle ?? "pop"}>
                  <SceneVisual
                    slot={slot}
                    transition={arrival}
                    motion={motion}
                    opening={opening}
                    chapterId={chapterId}
                    stage={stage}
                    leave={leave}
                    wait={wait}
                  />
              </TitleStyleContext.Provider>
              </FinishContext.Provider>
              </DrawContext.Provider>
            </MarkContext.Provider>
            </CaptionsContext.Provider>
          </Sequence>
        );
      })}

      <Vignette light={light} frame={frame} />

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
            {i > 0 && audio.sfx.onChapter && chapterSounds(scenes, ch.spec.id) ? <Sfx events={[{ frame: 0, sound: audio.sfx.onChapter }]} volume={audio.sfx.volume * 0.7} /> : null}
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
