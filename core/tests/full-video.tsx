/* eslint-disable @remotion/non-pure-animation -- "transition" here is storyboard data; the video animates through Vedee's own timing */
// A whole VedeeVideo for `npm run test:render` (Q+4): two chapters, three scenes, a scene transition, a chapter
// transition, the camera's slow move and a focus move, so the frames where two scenes overlap and the camera moves
// are held to the same rules as single scenes (with a sparkle kept off the texts and a spotlight that fades out
// above the caption band) (identical on every render, one compositor layer, and moving). The
// narration is a silent take the test writes into the bundle's public folder (test/silence.wav).
import React from "react";
import { staticFile } from "remotion";
import defaults from "../channel-defaults.json";
import { registerExtension } from "../renderer/registry";
import { applyTheme } from "../renderer/theme";
import fontUrl from "../workspace/template/channels/example/fonts/Lexend.ttf";
import { coreScenes } from "../renderer/scenes/core";
import { Field } from "../renderer/vietnam/art";
import { buildSchedule } from "../renderer/timing";
import type { ChannelConfig, Script, Storyboard, Timeline } from "../renderer/types";
import { VedeeVideo } from "../renderer/Video";

// Sounds of the channel's defaults (a pop on each cue, a whoosh on each chapter, the stamp's thud), all silent here.
const quiet = staticFile("test/silence.wav");
registerExtension({ scenes: coreScenes, art: { field: Field }, sceneSfx: { stamp: { at: "stamp" } }, audio: { music: quiet, sfx: { pop: quiet, whoosh: quiet, stamp: quiet } } });

const words = (text: string, from: number) => text.split(" ").map((w, i) => ({ w, start: from + i * 0.3, end: from + i * 0.3 + 0.28 }));
const beat = (id: string, text: string, from: number) => ({ id, text, words: words(text, from) });
const b1 = beat("a-b1", "Một bát phở nóng giữa phố", 0);
const b2 = beat("a-b2", "Rồi quán mở khắp nơi", 2);
const b3 = beat("b-b1", "Còn bạn thì sao", 0);

const script = {
  title: "Thử",
  chapters: [
    { id: "a", label: "Một", question: "Phở từ đâu ra?", beats: [b1, b2].map(({ id, text }) => ({ id, role: "body", text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" })) },
    { id: "b", label: "Hai", question: "Bạn nghĩ sao?", beats: [{ id: b3.id, role: "cta", text: b3.text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" }] },
  ],
} as unknown as Script;

const storyboard = {
  scenes: [
    { id: "s1", type: "stamp", beats: ["a-b1"], effects: [{ type: "sparkle", target: "center", at: "phở" }], props: { word: "Phở", at: "phở", chips: [{ text: "Nóng", at: "nóng" }] } },
    { id: "s2", type: "versus", beats: ["a-b2"], transition: "push-left", focus: { target: "center", zoom: 1.4, at: "quán" }, props: { title: "Quán", subtitle: "khắp nơi", tagline: "một bát", left: { art: "field", tag: "Xưa" }, right: { art: "field", tag: "Nay" } } },
    { id: "s3", type: "stamp", beats: ["b-b1"], transition: "wipe", effects: [{ type: "spotlight", target: "center" }], props: { word: "Bạn?", chips: [] } },
  ],
} as unknown as Storyboard;

const clip = (beats: { id: string; words: { end: number }[] }[]) => ({ file: "test/silence.wav", duration: Math.max(...beats.flatMap((b) => b.words.map((w) => w.end))) + 0.4 });
const timeline = {
  voice: "test",
  clips: { a: clip([b1, b2]), b: clip([b3]) },
  beats: Object.fromEntries([[b1, "a"], [b2, "a"], [b3, "b"]].map(([b, ch]) => {
    const x = b as typeof b1;
    return [x.id, { chapter: ch, start: x.words[0].start, end: x.words.at(-1)!.end, words: x.words }];
  })),
} as unknown as Timeline;

const channel = { ...defaults, id: "test", name: "Thử", vfx: { ...(defaults as { vfx: object }).vfx, motion: "auto", transition: { scene: "fade", chapter: "zoom" } } } as unknown as ChannelConfig;

// The channel font, loaded as a real video loads it (register.tsx).
applyTheme(channel.theme, fontUrl);

export const fullVideoFrames = buildSchedule(script, storyboard, timeline, 30, channel.pacing).durationInFrames;

export const FullVideoTest: React.FC = () => <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={channel} />;

// The same video under the film light (light.tsx, ADR 0033): the pool of light, the parallax backdrop and the vignette.
const lit = { ...channel, vfx: { ...channel.vfx, light: "arc" } } as ChannelConfig;
export const FullVideoLitTest: React.FC = () => <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={lit} />;
