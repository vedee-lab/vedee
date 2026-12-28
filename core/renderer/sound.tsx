import React from "react";
import { Audio } from "@remotion/media";
import { interpolate, Sequence } from "remotion";
import { stepSounds } from "./actors/plan.mjs";
import { planOfScene } from "./actors/scene-plan";
import { getSceneSfx, getSounds } from "./registry";
import { findCue, type ChapterSlot, type SceneSlot } from "./timing";
import type { ChannelConfig } from "./types";

type SfxEvent = { frame: number; sound: string };

// Sounds closer together than this blur into noise; the later one is dropped.
const MIN_SPACING = 5;
const MAX_PER_SCENE = 8;

/**
 * The sound effects of one scene, in scene frames.
 * Routine sounds are automatic: every element that appears on a cue makes the channel's cue sound,
 * unless the scene type names a different sound for that prop (a stamp thuds, a route whooshes).
 * The storyboard can add sounds for special moments with `sfx`.
 */
export const sceneSfxEvents = (slot: SceneSlot, cfg: ChannelConfig["audio"]["sfx"]): SfxEvent[] => {
  const special = getSceneSfx(slot.spec.type);
  const events: (SfxEvent & { rank: number })[] = [];
  const walk = (node: unknown, trail: string) => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, trail));
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      const here = trail ? `${trail}.${k}` : k;
      if (typeof v === "string" && (k === "at" || k.endsWith("At"))) {
        const sound = here in special ? special[here] : cfg.onCue;
        if (sound) events.push({ frame: findCue(slot, v), sound, rank: here in special ? 1 : 0 });
      } else walk(v, here);
    }
  };
  if (slot.spec.type === "tableau") {
    // G4: one sound per step, at the frame its actors have settled (not on its cue), named for the move (plan.mjs
    // soundEvents); a sound the channel's kit does not have is the cue sound.
    const kit = new Set(Object.keys(getSounds().sfx));
    for (const e of stepSounds(planOfScene(slot), kit, cfg.onCue, { max: MAX_PER_SCENE, gap: MIN_SPACING, length: slot.duration })) events.push({ ...e, rank: 1 });
  } else if (slot.spec.type === "open-stage") {
    // Its moves are many and overlap: only its words make the routine sound; the storyboard gives the rest with `sfx`.
    walk((slot.spec.props as { words?: unknown }).words, "words");
  } else walk(slot.spec.props, "");
  for (const s of slot.spec.sfx ?? []) events.push({ frame: s.at ? findCue(slot, s.at) : 2, sound: s.sound, rank: 2 });
  // Keep the more specific sound when two land together, then thin out what is too dense.
  events.sort((a, b) => a.frame - b.frame || b.rank - a.rank);
  const kept: SfxEvent[] = [];
  for (const e of events) {
    if (kept.length && e.frame - kept[kept.length - 1].frame < MIN_SPACING) continue;
    if (kept.length < MAX_PER_SCENE) kept.push({ frame: e.frame, sound: e.sound });
  }
  return kept;
};

export const Sfx: React.FC<{ events: SfxEvent[]; volume: number }> = ({ events, volume }) => {
  const kit = getSounds().sfx;
  return (
    <>
      {events.map((e, i) => {
        const src = kit[e.sound];
        if (!src) throw new Error(`Unknown sound "${e.sound}". The channel's kit has: ${Object.keys(kit).join(", ")}`);
        return (
          <Sequence key={i} from={Math.max(0, e.frame)} durationInFrames={45} layout="none" name={`sfx: ${e.sound}`}>
            <Audio src={src} volume={volume} />
          </Sequence>
        );
      })}
    </>
  );
};

/**
 * The music bed for the whole video. It sits low under the voice, rises a little wherever the voice
 * is silent for a moment, and fades in and out at the ends.
 */
export const Music: React.FC<{ chapters: ChapterSlot[]; total: number; cfg: ChannelConfig["audio"]["music"] }> = ({ chapters, total, cfg }) => {
  const src = getSounds().music;
  if (!src) return null;
  const speech = chapters.map((c) => [c.from + c.audio.from, c.from + c.audio.from + c.audio.duration] as const);
  const volume = (f: number) => {
    // Frames to the nearest moment of speech: 0 while the voice is talking.
    const away = Math.min(...speech.map(([a, b]) => (f < a ? a - f : f > b ? f - b : 0)));
    const level = interpolate(away, [3, 18], [cfg.volume, cfg.openVolume], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const ends = interpolate(f, [0, 8, total - 24, total - 1], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return level * ends;
  };
  return <Audio src={src} loop loopVolumeCurveBehavior="extend" volume={volume} name="music" />;
};
