import React from "react";
import {
  Composition,
  staticFile,
  type CalculateMetadataFunction,
} from "remotion";
import {
  registerExtension,
  registerRasterArt,
  registerSvgArt,
  type SvgArt,
} from "./registry";
import { coreScenes } from "./scenes/core";
import { Field, VietnamBackdrop } from "./vietnam/art";
import { MapScene } from "./vietnam/MapScene";
import { coreSceneClashes } from "./core-owned";
import { mapNameClashes } from "./vietnam/owned";
import { PaperSheet } from "./paper";
import { ArtSheet, sheetSize } from "./sheet";
import { applyTheme, applyTitleFont } from "./theme";
import { applyFeel, buildSchedule } from "./timing";
import type {
  ChannelConfig,
  Extension,
  Script,
  Storyboard,
  Timeline,
  VideoProps,
} from "./types";
import { LayoutProbe } from "./layout";
import { playOrder, VedeeVideo } from "./Video";
import { hedgeStoryboard } from "./hedges.mjs";

// Duration, size and fps all come from data: the voice decides how long the video is.
const calculateMetadata: CalculateMetadataFunction<VideoProps> = ({
  props,
}) => {
  const { format, pacing } = props.channel;
  return {
    durationInFrames: buildSchedule(
      props.script,
      props.storyboard,
      props.timeline,
      format.fps,
      pacing,
    ).durationInFrames,
    fps: format.fps,
    width: format.width,
    height: format.height,
  };
};

// The layout probe shows one scene: as long as that scene, staged as in the video (layout.tsx).
const layoutMetadata: CalculateMetadataFunction<VideoProps & { scene: string }> = ({ props }) => {
  const { format, pacing } = props.channel;
  const { chapters } = buildSchedule(props.script, props.storyboard, props.timeline, format.fps, pacing);
  const placed = playOrder(chapters, props.channel.vfx).find((s) => s.slot.spec.id === props.scene);
  return { durationInFrames: Math.max(1, placed?.slot.duration ?? 1), fps: format.fps, width: format.width, height: format.height };
};

/** Builds the Remotion root for one project. Called by the entry file `vedee render` generates. */
export const createRoot = (input: {
  channel: ChannelConfig;
  channelExt: Extension;
  projectExt: Extension;
  script: Script;
  storyboard: Storyboard;
  timeline: Timeline;
  svgArt?: SvgArt;
  /** Raster illustrations: name → URL. */
  rasterArt?: Record<string, string>;
  /** The project's own sound kit, as paths inside its media folder. Overrides the channel's sounds. */
  kit?: { music?: string; sfx?: Record<string, string> };
  stage?: VideoProps["stage"];
  /** The editor's verdict on each claim by id; a text that names a claim confirmed only in part is hedged (hedges.mjs). */
  claims?: Record<string, string>;
}) => {
  const storyboard = hedgeStoryboard(input.storyboard, input.claims);
  // Law L-001 (check "core-map"): nothing registered after core may take the map's names.
  const keys = (r?: Record<string, unknown>) => Object.keys(r ?? {});
  const clashes = [
    ...mapNameClashes(keys(input.channelExt.scenes), keys(input.channelExt.art)).map((c) => `the channel's ${c}`),
    ...mapNameClashes(keys(input.projectExt.scenes), keys(input.projectExt.art)).map((c) => `the project's ${c}`),
    ...mapNameClashes([], [...keys(input.svgArt), ...keys(input.rasterArt)]).map((c) => `the illustration ${c}`),
  ];
  if (clashes.length) {
    throw new Error(`${clashes.join(", ")} would replace core's map of Vietnam [law L-001]; the country is drawn only by core's map scene and "vietnam" art. Rename it.`);
  }
  // `tableau` is core's scene (G3): a channel or project that wrote its own under that name must rename it.
  const owned = [...coreSceneClashes(keys(input.channelExt.scenes)).map((c) => `the channel's ${c}`), ...coreSceneClashes(keys(input.projectExt.scenes)).map((c) => `the project's ${c}`)];
  if (owned.length) throw new Error(`${owned.join(", ")} would replace a scene core draws itself; rename yours (core's own does what the pilots' did).`);
  applyTheme(input.channel.theme, input.channelExt.fontUrl);
  applyFeel(input.channel.vfx.feel);
  registerExtension({
    // The map of Vietnam is core's, so every channel draws the country the one permitted way (law L-001).
    scenes: { ...coreScenes, map: MapScene },
    art: { field: Field, vietnam: VietnamBackdrop },
    // On the map, the route being drawn whooshes instead of popping.
    sceneSfx: { stamp: { at: "stamp" }, map: { "route.at": "whoosh" } },
    sceneVfx: { stamp: { at: "shake" } },
  });
  registerExtension(input.channelExt);
  registerSvgArt(input.svgArt ?? {});
  registerRasterArt(input.rasterArt ?? {});
  if (input.kit) {
    registerExtension({
      audio: {
        music: input.kit.music ? staticFile(input.kit.music) : undefined,
        sfx: Object.fromEntries(
          Object.entries(input.kit.sfx ?? {}).map(([name, file]) => [
            name,
            staticFile(file),
          ]),
        ),
      },
    });
  }
  registerExtension(input.projectExt);
  applyTitleFont(input.projectExt.titleFont ?? input.channelExt.titleFont);
  const Root: React.FC = () => (
    <>
      <Composition id="PaperSheet" component={PaperSheet} durationInFrames={1} fps={30} width={1080} height={1920} defaultProps={{ kind: "paper" as const, seed: 6 }} />
      <Composition
        id="ArtSheet"
        component={ArtSheet}
        durationInFrames={1}
        fps={30}
        {...sheetSize()}
      />
      <Composition
        id="Video"
        component={VedeeVideo}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          script: input.script,
          storyboard,
          timeline: input.timeline,
          channel: input.channel,
          stage: input.stage,
        }}
        calculateMetadata={calculateMetadata}
      />
      <Composition
        id="Layout"
        component={LayoutProbe}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          script: input.script,
          storyboard,
          timeline: input.timeline,
          channel: input.channel,
          stage: input.stage,
          scene: input.storyboard.scenes[0]?.id ?? "",
        }}
        calculateMetadata={layoutMetadata}
      />
    </>
  );
  return Root;
};
