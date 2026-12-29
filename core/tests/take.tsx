/* eslint-disable @remotion/non-pure-animation -- "transition" here is storyboard data */
// A whole VedeeVideo for `npm run test:render` whose scenes are one take (registry.tsx `getSceneFill`, "take"): a scene
// that draws the whole frame itself (painting.tsx) from the frame of the video and not of the scene, so two chapters show
// one picture going on. The test asks that the video opens on it whole, that no question pill lies on it, and that the
// captions stand low on the picture. Registers its scene after full-video.tsx has registered core's.
import React, { useCallback } from "react";
import { AbsoluteFill } from "remotion";
import { Painting } from "../renderer/painting";
import { registerExtension } from "../renderer/registry";
import { buildSchedule, useScene } from "../renderer/timing";
import type { Script, Storyboard, Timeline } from "../renderer/types";
import { VedeeVideo } from "../renderer/Video";
import { testChannel } from "./full-video";

const Take: React.FC = () => {
  const { slot } = useScene();
  const from = slot.from;
  const draw = useCallback(
    (g: CanvasRenderingContext2D, frame: number) => {
      const t = from + frame;
      const sky = g.createLinearGradient(0, 0, 0, 1920);
      sky.addColorStop(0, "#0B1E48");
      sky.addColorStop(1, "#C65A34");
      g.fillStyle = sky;
      g.fillRect(0, 0, 1080, 1920);
      g.fillStyle = "rgba(255,240,210,0.8)";
      g.beginPath();
      g.arc(200 + t * 4.3, 700 + Math.sin(t / 9) * 120, 160, 0, 7);
      g.fill();
    },
    [from],
  );
  return (
    <AbsoluteFill data-take="picture">
      <Painting draw={draw} />
    </AbsoluteFill>
  );
};
registerExtension({ scenes: { "test-take": Object.assign(Take, { fills: "take" as const }) } });

const TEXTS = { t1: "Một hạt muối nhỏ", t2: "Rồi nó tan ra" };
const script = {
  title: "Thử",
  chapters: Object.entries(TEXTS).map(([id, text]) => ({ id, label: "", question: "Muối đi đâu?", beats: [{ id: `${id}-b1`, role: "body", text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" }] })),
} as unknown as Script;
const storyboard = { scenes: Object.keys(TEXTS).map((id) => ({ id: `${id}-s1`, type: "test-take", beats: [`${id}-b1`], transition: "cut", motion: "none", props: {} })) } as unknown as Storyboard;
const timeline = {
  voice: "test",
  clips: Object.fromEntries(Object.keys(TEXTS).map((id) => [id, { file: "test/silence.wav", duration: 1.6, match: 1 }])),
  beats: Object.fromEntries(Object.entries(TEXTS).map(([id, text]) => [`${id}-b1`, { chapter: id, start: 0, end: 1.5, words: text.split(" ").map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.28 })) }])),
} as unknown as Timeline;

export const takeFrames = buildSchedule(script, storyboard, timeline, 30, testChannel.pacing).durationInFrames;
export const TakeTest: React.FC = () => <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={testChannel} />;
