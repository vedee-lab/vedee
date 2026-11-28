// Test compositions for the clearing behind a title (`npm run test:render`, R-MINOR): one scene whose title sits in
// front of a chapter backdrop of solid green, over a background of strong vertical stripes, while the camera drifts.
// The clearing must show the video's own paper exactly (the stripes lined up with the frame, the camera's move
// undone) and leave none of the backdrop behind the title.
import React from "react";
import { staticFile } from "remotion";
import defaults from "../channel-defaults.json";
import { Art, registerExtension, registerSvgArt } from "../renderer/registry";
import { Svg, Title } from "../renderer/scenes/parts";
import { applyTheme, C, fontFamily } from "../renderer/theme";
import fontUrl from "../workspace/template/channels/example/fonts/Lexend.ttf";
import { coreScenes } from "../renderer/scenes/core";
import { Field, VietnamBackdrop } from "../renderer/vietnam/art";
import type { ChannelConfig, Script, Storyboard, Timeline } from "../renderer/types";
import { VedeeVideo } from "../renderer/Video";

const quiet = staticFile("test/silence.wav");
// A scene whose illustration spills over everything (a cup's steam, drawn by an illustrator, reaching up and down the
// frame): its title and the caption band must still be clear of it.
const Spill: React.FC = () => (
  <>
    <Svg>
      <Art name="test-spill" x={540} y={760} scale={5} />
    </Svg>
    <Title y={270} size={120} p={1} at={0}>
      Quán
    </Title>
    {/* A text this scene draws on its own, registering no zone (cà phê trứng c07-s1: the label "đừng khuấy nhiều"). */}
    <div data-box="text" style={{ position: "absolute", left: 0, right: 0, top: 520, textAlign: "center", fontFamily, fontSize: 56, fontWeight: 700, color: C.ink }}>
      đừng khuấy nhiều
    </div>
  </>
);
registerExtension({ scenes: { ...coreScenes, spill: Spill }, art: { field: Field, vietnam: VietnamBackdrop }, audio: { music: quiet, sfx: { pop: quiet, whoosh: quiet, stamp: quiet } } });
// Stripes 20 wide, in full ink: a background out of line by a few pixels differs on a large part of the frame.
// Registered again when drawn: another test module's registerSvgArt (which replaces the tile) may come after this one.
const art = {
  "test-spill": { viewBox: "0 0 400 400", inner: '<rect x="-3000" y="-3000" width="6400" height="6400" fill="#FF00FF"/>' },
  "background-tile": { viewBox: "0 0 360 360", inner: Array.from({ length: 9 }, (_, i) => `<rect x="${i * 40}" y="0" width="20" height="360" fill="#3B2A1D"/>`).join("") },
  "backdrop-test-green": { viewBox: "0 0 1080 1920", inner: '<rect width="1080" height="1920" fill="#00FF00"/>' },
};
registerSvgArt(art);

const words = "Một bát phở nóng".split(" ").map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.28 }));
const script = {
  title: "Thử",
  chapters: [{ id: "a", label: "Một", question: "Phở từ đâu ra?", beats: [{ id: "a-b1", role: "body", text: "Một bát phở nóng", say: "", highlights: [], breath: "short", claimIds: [], visual: "" }] }],
} as unknown as Script;
const storyboard = {
  scenes: [{ id: "s1", type: "versus", beats: ["a-b1"], props: { title: "Quán", subtitle: "khắp nơi", tagline: "một bát", left: { art: "field", tag: "Xưa" }, right: { art: "field", tag: "Nay" } } }],
} as unknown as Storyboard;
const timeline = {
  voice: "test",
  clips: { a: { file: "test/silence.wav", duration: 3 } },
  beats: { "a-b1": { chapter: "a", start: 0, end: 1.2, words } },
} as unknown as Timeline;
const channel = { ...defaults, id: "test", name: "Thử", vfx: { ...(defaults as { vfx: object }).vfx, motion: "drift-left" } } as unknown as ChannelConfig;
applyTheme(channel.theme, fontUrl);

const spillBoard = {
  scenes: [{ id: "s1", type: "spill", beats: ["a-b1"], effects: [{ type: "steam", target: "center", at: "phở" }], props: {} }],
} as unknown as Storyboard;
export const ArtKeepOutTest: React.FC = () => {
  registerSvgArt(art);
  return <VedeeVideo script={script} storyboard={spillBoard} timeline={timeline} channel={channel} />;
};

// Core's own picture of the country in a scene that has captions and texts (laws L-001 and L-002): the illustration
// clip must never touch it. Trường Sa lies near y 1200 on these scenes, inside the caption band.
const vietnamBoard = (type: string, props: object) =>
  ({ scenes: [{ id: "s1", type, beats: ["a-b1"], props }] }) as unknown as Storyboard;
export const VietnamSpotTest: React.FC = () => (
  <VedeeVideo script={script} storyboard={vietnamBoard("spot", { art: "vietnam", word: "Việt Nam", at: "một" })} timeline={timeline} channel={channel} />
);
export const VietnamCalloutsTest: React.FC = () => (
  <VedeeVideo script={script} storyboard={vietnamBoard("callouts", { art: "vietnam", callouts: [{ text: "Hoàng Sa" }, { text: "Trường Sa" }] })} timeline={timeline} channel={channel} />
);

export const ClearingTest: React.FC = () => {
  registerSvgArt(art);
  return (
  <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={channel} stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-green" } }} />
  );
};
