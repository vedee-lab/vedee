import React, { useMemo } from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Caption, ChapterChip, QuestionPill } from "./chrome";
import { getScene, getSceneVfx } from "./registry";
import { MarkContext } from "./marks";
import { Music, sceneSfxEvents, Sfx } from "./sound";
import { Ambience, Backdrop, Background, Stage } from "./stage";
import { buildSchedule, ease, SceneContext, type SceneSlot } from "./timing";
import { useFontReady } from "./theme";
import type { VideoProps } from "./types";
import { Effects, Grain, motionStyle, MOTIONS, resolveEffects, shakeOffset, TRANSITION_FRAMES, TRANSITIONS, transitionStyle, type Motion, type Transition } from "./vfx";

const oneOf = <T extends string>(names: readonly T[], value: string, what: string, sceneId: string): T => {
  if (!names.includes(value as T)) throw new Error(`Scene "${sceneId}": unknown ${what} "${value}". Known: ${names.join(", ")}`);
  return value as T;
};

/**
 * The picture of one scene: its content, camera move, effects and the way it arrives.
 * It stays mounted for TRANSITION_FRAMES after the scene ends, fading out under the next one.
 */
const SceneVisual: React.FC<{ slot: SceneSlot; transition: Transition; motion: Motion; chapterId: string; stage: VideoProps["stage"] }> = ({
  slot,
  // eslint-disable-next-line @remotion/non-pure-animation -- a prop name, not a CSS transition
  transition,
  motion,
  chapterId,
  stage,
}) => {
  const frame = useCurrentFrame();
  const Scene = getScene(slot.spec.type, slot.spec.id);
  const effects = useMemo(() => resolveEffects(slot, getSceneVfx(slot.spec.type)), [slot]);
  const hits = effects.filter((e) => e.type === "shake").map((e) => e.frame);
  const { style, covers } = transitionStyle(transition, frame);
  const leaving = 1 - ease(frame, slot.duration, TRANSITION_FRAMES);
  return (
    <SceneContext.Provider value={slot}>
      <AbsoluteFill style={{ ...style, opacity: (typeof style.opacity === "number" ? style.opacity : 1) * leaving }}>
        {/* A scene that slides in brings the whole stage with it, so what it covers and what it shows match. */}
        {covers ? <Stage spec={stage} chapterId={chapterId} absFrame={slot.from + frame} /> : null}
        <AbsoluteFill style={{ ...motionStyle(motion, frame, slot.duration), transformOrigin: "50% 42%" }}>
          <AbsoluteFill style={{ translate: shakeOffset(frame, hits) }}>
            <Scene {...slot.spec.props} />
            <Effects slot={slot} effects={effects} />
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>
    </SceneContext.Provider>
  );
};

/** One chapter's backdrop: fades in as the chapter starts and out as the next one takes over. */
const ChapterBackdrop: React.FC<{ name?: string; from: number; duration: number }> = ({ name, from, duration }) => {
  const frame = useCurrentFrame();
  return <Backdrop name={name} absFrame={from + frame} opacity={Math.min(ease(frame, 0, 14), 1 - ease(frame, duration, 14))} />;
};

export const VedeeVideo: React.FC<VideoProps> = ({ script, storyboard, timeline, channel, stage }) => {
  const frame = useCurrentFrame();
  const fontReady = useFontReady();
  const { chapters, durationInFrames } = useMemo(
    () => buildSchedule(script, storyboard, timeline, channel.format.fps, channel.pacing),
    [script, storyboard, timeline, channel],
  );
  if (!fontReady) return null;
  const { vfx, audio } = channel;
  const marks = { roughness: vfx.markRoughness ?? 1.5 };
  // Scenes in playing order, each with the transition and camera move it resolves to.
  const scenes = chapters.flatMap((ch, ci) =>
    ch.scenes.map((slot, si) => ({ slot, first: ci === 0 && si === 0, opensChapter: si === 0, chapterId: ch.spec.id })),
  );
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
      {scenes.map(({ slot, first, opensChapter, chapterId }, n) => {
        const transition = first ? "fade" : (slot.spec.transition ?? (opensChapter ? vfx.transition.chapter : vfx.transition.scene));
        const motion = slot.spec.motion ?? (vfx.motion === "auto" ? (n % 2 ? "pull-out" : "push-in") : vfx.motion);
        return (
          <Sequence key={slot.spec.id} from={slot.from} durationInFrames={slot.duration + TRANSITION_FRAMES} name={slot.spec.id}>
            <MarkContext.Provider value={marks}>
              <SceneVisual
                slot={slot}
                transition={oneOf(TRANSITIONS, transition, "transition", slot.spec.id)}
                motion={oneOf(MOTIONS, motion, "motion", slot.spec.id)}
                chapterId={chapterId}
                stage={stage}
              />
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
            <ChapterChip label={ch.spec.label} />
            <Sequence from={ch.audio.from} durationInFrames={ch.audio.duration + 4} layout="none" name="voice">
              <Audio src={staticFile(ch.audio.file)} />
            </Sequence>
            {i > 0 && audio.sfx.onChapter ? <Sfx events={[{ frame: 0, sound: audio.sfx.onChapter }]} volume={audio.sfx.volume * 0.7} /> : null}
            <Sequence from={sameQuestion ? -30 : 0} layout="none">
              <QuestionPill text={ch.spec.question} />
            </Sequence>
          </Sequence>
        );
      })}

      {/* Captions and sound effects follow the voice exactly, so they are not part of the transitions. */}
      {scenes.map(({ slot }) => (
        <Sequence key={slot.spec.id} from={slot.from} durationInFrames={slot.duration} name={`${slot.spec.id} captions`}>
          <SceneContext.Provider value={slot}>
            <Caption mode={channel.captions.mode} />
            <Sfx events={sceneSfxEvents(slot, audio.sfx)} volume={audio.sfx.volume} />
          </SceneContext.Provider>
        </Sequence>
      ))}

      <Grain amount={vfx.grain} />
    </AbsoluteFill>
  );
};
