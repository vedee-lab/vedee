// Test compositions for the clearing behind a title (`npm run test:render`, R-MINOR): one scene whose title sits in
// front of a chapter backdrop of solid green, over a background of strong vertical stripes, while the camera drifts.
// The clearing must show the video's own paper exactly (the stripes lined up with the frame, the camera's move
// undone) and leave none of the backdrop behind the title.
import React from "react";
import { staticFile } from "remotion";
import defaults from "../channel-defaults.json";
import { Chip } from "../renderer/chrome";
import { Art, registerExtension, registerSvgArt } from "../renderer/registry";
import { Svg, Title } from "../renderer/scenes/parts";
import { applyTheme } from "../renderer/theme";
import fontUrl from "../workspace/template/channels/example/fonts/Lexend.ttf";
import { coreScenes } from "../renderer/scenes/core";
import { Field, VietnamBackdrop } from "../renderer/vietnam/art";
import { MapScene } from "../renderer/vietnam/MapScene";
import { applyFeel, buildSchedule } from "../renderer/timing";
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
    {/* A label, as the scene draws it (once drawn with steam over its first letter). */}
    <Chip x={540} y={555} p={1} size={56} path="test.label">
      đừng khuấy nhiều
    </Chip>
  </>
);
registerExtension({ scenes: { ...coreScenes, spill: Spill, map: MapScene }, art: { field: Field, vietnam: VietnamBackdrop }, audio: { music: quiet, sfx: { pop: quiet, whoosh: quiet, stamp: quiet } } });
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

// Core's own picture of the country in a scene that has captions and texts (law L-001): the illustration
// clip must never touch it. Trường Sa lies near y 1200 on these scenes, inside the caption band.
const vietnamBoard = (type: string, props: object) =>
  ({ scenes: [{ id: "s1", type, beats: ["a-b1"], props }] }) as unknown as Storyboard;
export const VietnamSpotTest: React.FC = () => (
  <VedeeVideo script={script} storyboard={vietnamBoard("spot", { art: "vietnam", word: "Việt Nam", at: "một" })} timeline={timeline} channel={channel} />
);
export const VietnamCalloutsTest: React.FC = () => (
  <VedeeVideo script={script} storyboard={vietnamBoard("callouts", { art: "vietnam", callouts: [{ text: "Hoàng Sa" }, { text: "Trường Sa" }] })} timeline={timeline} channel={channel} />
);

// The same scene on a plain background (no stripes) and a backdrop that is one long dark line across the frame: the
// clearing's edge must not show as a step in the line (a window and a shelf were cut
// in two by a pale box).
const softArt = {
  "backdrop-test-line": { viewBox: "0 0 1080 1920", inner: '<rect y="120" width="1080" height="20" fill="#1A1A1A"/>' },
};
export const ClearingSoftTest: React.FC = () => {
  registerSvgArt(softArt);
  return <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={channel} stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-line" } }} />;
};

// A scene as a channel video had it: callouts with the right-hand label circled. The ring must
// stay clear of the frame's edge (it came within 36 px of it).
const ringWords = "Vàng tươi xốp như bông hết mùi tanh".split(" ").map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.28 }));
const ringScript = {
  title: "Thử",
  chapters: [{ id: "a", label: "Một", question: "Phở từ đâu ra?", beats: [{ id: "a-b1", role: "body", text: "Vàng tươi xốp như bông hết mùi tanh", say: "", highlights: [], breath: "short", claimIds: [], visual: "" }] }],
} as unknown as Script;
const ringBoard = {
  scenes: [
    {
      id: "s1",
      type: "callouts",
      beats: ["a-b1"],
      props: { art: "field", callouts: [{ text: "vàng tươi", at: "vàng tươi" }, { text: "xốp như bông", at: "xốp như bông" }] },
      marks: [{ target: "callouts.1.text", style: "circle", at: "hết mùi tanh" }],
    },
  ],
} as unknown as Storyboard;
const ringTimeline = {
  voice: "test",
  clips: { a: { file: "test/silence.wav", duration: 4 } },
  beats: { "a-b1": { chapter: "a", start: 0, end: 2.4, words: ringWords } },
} as unknown as Timeline;
export const RingEdgeTest: React.FC = () => <VedeeVideo script={ringScript} storyboard={ringBoard} timeline={ringTimeline} channel={channel} />;

// A cross-section of a fermenting vat with four named parts; each label must stand beside the part it
// names, with a line to it (the "pin" sits high inside the vat, where the old fixed slots put its label at a corner).
const vat = {
  "test-vat": {
    viewBox: "0 0 400 400",
    inner:
      '<rect data-part="staves" x="110" y="120" width="180" height="200" rx="10" fill="#C98F4A" stroke="#3B2A1D" stroke-width="4"/>' +
      '<rect data-part="rattan" x="104" y="270" width="192" height="22" fill="#8A5A2B" stroke="#3B2A1D" stroke-width="3"/>' +
      '<rect data-part="fish" x="130" y="200" width="140" height="50" rx="8" fill="#B9C4CC" stroke="#3B2A1D" stroke-width="3"/>' +
      '<rect data-part="pin" x="180" y="140" width="40" height="22" fill="#6B3E1B" stroke="#3B2A1D" stroke-width="3"/>',
  },
};
const partWords = "Một bát phở nóng".split(" ");
const partsBoard = {
  scenes: [
    {
      id: "s1",
      type: "callouts",
      beats: ["a-b1"],
      props: { art: "test-vat", callouts: [{ text: "gỗ bời lời", at: partWords[0], part: "staves" }, { text: "song mây", at: partWords[1], part: "rattan" }, { text: "lớp cá", at: partWords[2], part: "fish" }, { text: "thanh chốt", at: partWords[3], part: "pin" }] },
    },
  ],
} as unknown as Storyboard;
export const CalloutPartsTest: React.FC = () => {
  registerSvgArt(vat);
  return <VedeeVideo script={script} storyboard={partsBoard} timeline={timeline} channel={channel} />;
};

// The map of the whole country with three pins close together on the south coast (29/11/2026): their
// names must not cover one another.
export const MapLabelsTest: React.FC = () => (
  <VedeeVideo
    script={script}
    storyboard={vietnamBoard("map", {
      view: "vietnam",
      markers: [
        { name: "Phú Quốc", lon: 103.96, lat: 10.23, at: "một" },
        { name: "Cát Hải", lon: 106.93, lat: 20.79, at: "một" },
        { name: "Cà Ná", lon: 108.88, lat: 11.34, at: "bát" },
        { name: "Phan Thiết", lon: 108.1, lat: 10.93, at: "phở" },
      ],
    })}
    timeline={timeline}
    channel={channel}
  />
);

// A map scene as the director saw it (29/11/2026): four pins and two icons on the map of the whole country. A name
// stood over Phú Quốc, names over the coast, the barrel's icon was pushed onto Cà Mau's cape and the jar floated far
// from its dot (the sample art fills its whole 400-unit box, the most an icon can take). Core's layout keeps names off islands and pins, and icons on the sea.
const mapArt = {
  "wooden-barrel": { viewBox: "0 0 400 400", inner: '<rect x="0" y="0" width="400" height="400" fill="#7A4A21"/>' },
  "sun-jar": { viewBox: "0 0 400 400", inner: '<rect x="0" y="0" width="400" height="400" fill="#E0A100"/>' },
};
export const MapIslandsTest: React.FC = () => {
  registerSvgArt(mapArt);
  return (
    <VedeeVideo
      script={script}
      storyboard={vietnamBoard("map", {
        view: "vietnam",
        markers: [
          { name: "Phú Quốc", lon: 103.96, lat: 10.22, at: "một" },
          { name: "Cát Hải", lon: 106.93, lat: 20.8, at: "một" },
          { name: "Cà Ná", lon: 108.88, lat: 11.34, at: "bát" },
          { name: "Phan Thiết", lon: 108.1, lat: 10.93, at: "phở" },
        ],
        icons: [
          { art: "wooden-barrel", lon: 102.7, lat: 10, at: "một" },
          { art: "sun-jar", lon: 107.35, lat: 20.45, at: "một" },
        ],
      })}
      timeline={timeline}
      channel={channel}
    />
  );
};

// Issue #154: three pins close together on the south coast. Each name stands apart, and the line from a moved name
// to its pin passes through no other name.
export const MapCloseTest: React.FC = () => (
  <VedeeVideo
    script={script}
    storyboard={vietnamBoard("map", {
      view: "vietnam",
      markers: [
        { name: "Cà Ná", lon: 108.88, lat: 11.35, at: "một" },
        { name: "Phan Thiết", lon: 108.1, lat: 10.93, at: "một" },
        { name: "Phú Quý", lon: 108.93, lat: 10.52, at: "một" },
      ],
    })}
    timeline={timeline}
    channel={channel}
  />
);

// Forty icons crowded into one corner of the sea: the ones the sea has no room for are left out, and the scene says so
// (a `data-note` each, which `vedee layout` turns into a warning); none is ever left on land.
export const MapCrowdedTest: React.FC = () => {
  registerSvgArt(mapArt);
  return (
    <VedeeVideo
      script={script}
      storyboard={vietnamBoard("map", {
        view: "vietnam",
        markers: [],
        icons: Array.from({ length: 40 }, (_, i) => ({ art: "sun-jar", lon: 111 + (i % 3) * 0.5, lat: 12 + Math.floor(i / 3) * 0.5, at: "một" })),
      })}
      timeline={timeline}
      channel={channel}
    />
  );
};

// A balance with long notes, the right one circled, under a title long enough for two lines (the ring of the
// right note covered the left note, and a note touched the frame's edge): all of it stays in the frame, apart.
export const BalanceRingTest: React.FC = () => (
  <VedeeVideo
    script={script}
    storyboard={
      {
        scenes: [
          {
            id: "s1",
            type: "balance",
            beats: ["a-b1"],
            props: { title: "Nước mắm nguyên chất hay pha", left: { art: "field", note: "ủ chượp đủ mười hai tháng" }, right: { art: "field", note: "pha loãng cho rẻ hơn nhiều" } },
            marks: [{ target: "right.note", style: "circle", at: "phở" }],
          },
        ],
      } as unknown as Storyboard
    }
    timeline={timeline}
    channel={channel}
  />
);

// 30/11/2026: a spot scene with a focus at zoom 1.5 on the centre. The bounds moved the camera up to keep
// the picture above the captions and carried it onto the title, which a title keeps in the margins. Now the title is among
// the boxes the camera keeps in view, so the zoom is cut and picture and title stay apart.
export const FocusSpotTest: React.FC = () => (
  <VedeeVideo
    script={script}
    storyboard={
      {
        scenes: [
          {
            id: "s1",
            type: "spot",
            beats: ["a-b1"],
            props: { art: "field", word: "gạo Gò Cát", at: "một" },
            focus: { target: "center", zoom: 1.5, at: "phở" },
          },
        ],
      } as unknown as Storyboard
    }
    timeline={timeline}
    channel={channel}
  />
);

// 29/11/2026: a versus scene with a focus move on the right at zoom 1.4 carried the labels of the left picture
// out past the left edge, and the ring of the right note covered the left note.
export const FocusLabelsTest: React.FC = () => (
  <VedeeVideo
    script={script}
    storyboard={
      {
        scenes: [
          {
            id: "s1",
            type: "versus",
            beats: ["a-b1"],
            props: {
              title: "Nước mắm",
              subtitle: "truyền thống",
              tagline: "Một năm trong thùng",
              left: { art: "field", at: "một", tag: "Chén chấm", note: "mỗi ngày" },
              right: { art: "field", at: "bát", tag: "Thùng ủ", note: "khoảng một năm" },
            },
            marks: [{ target: "right.note", style: "circle", at: "bát" }],
            focus: { target: "right", zoom: 1.4, at: "phở" },
          },
        ],
      } as unknown as Storyboard
    }
    timeline={timeline}
    channel={channel}
  />
);

// A stamp with three chips, the last one cued on the last words of the scene, under the "soft" feel
// (18 frames to settle). The first scene is cut right after its last word, so the chip had not finished appearing when
// the scene ended; its cue is now moved early enough to settle two frames before the cut. The composition is the first
// scene alone, so its last frame is the frame before the cut.
const cueWords = (text: string, from: number) => text.split(" ").map((w, i) => ({ w, start: from + i * 0.3, end: from + i * 0.3 + 0.28 }));
const cueA = cueWords("Độ đạm ghi trên nhãn trong một lít", 0);
const cueB = cueWords("rồi tới phần sau", 2.4);
const cueBeat = (id: string, text: string) => ({ id, role: "body", text, say: "", highlights: [], breath: "short", claimIds: [], visual: "" });
const cueScript = { title: "Thử", chapters: [{ id: "a", label: "Một", question: "Độ đạm?", beats: [cueBeat("a-b1", "Độ đạm ghi trên nhãn trong một lít"), cueBeat("a-b2", "rồi tới phần sau")] }] } as unknown as Script;
const cueBoard = {
  scenes: [
    { id: "s1", type: "stamp", beats: ["a-b1"], props: { word: "Độ đạm", at: "độ đạm", chips: [{ text: "ghi trên nhãn", at: "ghi trên" }, { text: "số gam nitơ", at: "trên nhãn" }, { text: "trong một lít", at: "lít" }] } },
    { id: "s2", type: "stamp", beats: ["a-b2"], props: { word: "Xong", at: "rồi", chips: [] } },
  ],
} as unknown as Storyboard;
const cueTimeline = {
  voice: "test",
  clips: { a: { file: "test/silence.wav", duration: 4 } },
  beats: { "a-b1": { chapter: "a", start: 0, end: 2.38, words: cueA }, "a-b2": { chapter: "a", start: 2.4, end: 3.5, words: cueB } },
} as unknown as Timeline;
export const CUE_FRAMES = buildSchedule(cueScript, cueBoard, cueTimeline, 30, channel.pacing).chapters[0].scenes[0].duration;
export const CueSettlesTest: React.FC = () => {
  applyFeel("soft");
  React.useLayoutEffect(() => () => applyFeel("smooth"), []);
  return <VedeeVideo script={cueScript} storyboard={cueBoard} timeline={cueTimeline} channel={channel} />;
};

export const ClearingTest: React.FC = () => {
  registerSvgArt(art);
  return (
  <VedeeVideo script={script} storyboard={storyboard} timeline={timeline} channel={channel} stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-green" } }} />
  );
};

// Issue #154 (30/11/2026): a chapter backdrop drew a shelf over the north of the map. A map scene over a backdrop
// of solid green (the busiest there is): no pixel of it may land anywhere in the map's box, land and islands included.
export const MapBackdropTest: React.FC = () => {
  registerSvgArt(art);
  return (
    <VedeeVideo
      script={script}
      storyboard={vietnamBoard("map", { view: "vietnam", markers: [{ name: "Hà Nội", lon: 105.85, lat: 21.03, at: "một" }] })}
      timeline={timeline}
      channel={channel}
      stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-green" } }}
    />
  );
};

// #173 (a): a title in front of the scene's own picture (a mountain range behind it, as a channel video had it), over
// a chapter backdrop. The clearing takes the backdrop away from behind the letters; the scene's picture stays whole
// around the title: it is cut only under the letters and their halo's stroke, not in a box of paper around them.
const mountains = {
  "test-mountains": { viewBox: "0 0 400 400", inner: '<path d="M0 400 L0 120 L80 0 L160 100 L240 10 L320 90 L400 0 L400 400 Z" fill="#2244CC"/>' },
};
const MountainScene: React.FC<{ title: string }> = ({ title }) => (
  <>
    <Svg>
      <Art name="test-mountains" x={540} y={420} scale={2.2} />
    </Svg>
    <Title y={300} size={120} p={1} at={0}>
      {title}
    </Title>
  </>
);
registerExtension({ scenes: { mountains: MountainScene } });
export const ClearingPictureTest: React.FC<{ motion?: string }> = ({ motion = "none" }) => {
  registerSvgArt({ ...art, ...mountains });
  const board = { scenes: [{ id: "s1", type: "mountains", beats: ["a-b1"], motion, props: { title: "Núi" } }] } as unknown as Storyboard;
  return <VedeeVideo script={script} storyboard={board} timeline={timeline} channel={channel} stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-green" } }} />;
};

// #173 (b): a highlight stroke on a label's text, a long one and a short one, as a channel video had it (the stroke sat
// off the words). The stroke's box is the text's box, within 2 px, on every frame it is drawn.
const highlightBoard = {
  scenes: [
    {
      id: "s1",
      type: "stamp",
      beats: ["a-b1"],
      props: { word: "Nước mắm", at: "một", chips: [{ text: "nguyên chất cốt nhĩ đầu mùa", at: "một" }, { text: "cá cơm", at: "bát" }] },
      marks: [
        { target: "chips.0.text", style: "highlight", at: "bát" },
        { target: "chips.1.text", style: "highlight", at: "phở" },
      ],
    },
  ],
} as unknown as Storyboard;
export const HighlightTest: React.FC = () => <VedeeVideo script={script} storyboard={highlightBoard} timeline={timeline} channel={channel} />;

// #173 (c): a spot scene's picture, small (a dipping bowl 80 px across, drawn in the middle of its square) and large:
// the shadow stands at its foot.
const bowls = {
  "test-bowl-small": { viewBox: "0 0 400 400", inner: '<ellipse cx="200" cy="200" rx="27" ry="18" fill="#7A4A21"/>' },
  "test-bowl-large": { viewBox: "0 0 400 400", inner: '<rect x="20" y="40" width="360" height="330" rx="40" fill="#7A4A21"/>' },
};
const spotBoard = (name: string) => ({ scenes: [{ id: "s1", type: "spot", beats: ["a-b1"], props: { art: name, word: "Chén", at: "một" } }] }) as unknown as Storyboard;
export const ShadowSmallTest: React.FC = () => {
  registerSvgArt(bowls);
  return <VedeeVideo script={script} storyboard={spotBoard("test-bowl-small")} timeline={timeline} channel={channel} />;
};
export const ShadowLargeTest: React.FC = () => {
  registerSvgArt(bowls);
  return <VedeeVideo script={script} storyboard={spotBoard("test-bowl-large")} timeline={timeline} channel={channel} />;
};

// #173 (a), as the director saw it: a spot scene whose word comes in on a cue in the middle of the scene, over a chapter
// backdrop whose mountain range (a green band here, the whole width, so the backdrop's slow drift leaves it as it is)
// runs behind the word. The clearing takes the backdrop away only behind the letters and their halo, and comes in with
// them: outside that, the band is the same before and after the word.
const ridge = { "backdrop-test-ridge": { viewBox: "0 0 1080 1920", inner: '<rect x="-200" y="250" width="1480" height="260" fill="#00FF00"/>' } };
export const ClearingWordTest: React.FC = () => {
  registerSvgArt({ ...art, ...bowls, ...ridge });
  const board = { scenes: [{ id: "s1", type: "spot", beats: ["a-b1"], props: { art: "test-bowl-small", word: "Cuốn", at: "nóng" } }] } as unknown as Storyboard;
  return <VedeeVideo script={script} storyboard={board} timeline={timeline} channel={channel} stage={{ ambience: "none", amount: 0, backdrops: { a: "backdrop-test-ridge" } }} />;
};
