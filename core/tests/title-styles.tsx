// Test compositions for `npm run test:render`: every split title style, in composed and decomposed Vietnamese,
// a journey scene (journey.tsx), a chip arriving on each feel's curve (feels.tsx), a unit chart, a morph, a
// focus move, an odometer and ghost bars (scenes.tsx), and a poll fading in under a rising title (outro.tsx).
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { useFontReady } from "../renderer/theme";
import { TITLE_STYLES, TitleStyleContext } from "../renderer/gsap/titles";
import { Title } from "../renderer/scenes/parts";
import { ArtKeepOutTest, BalanceRingTest, CalloutPartsTest, ClearingPictureTest, ClearingWordTest, ClearingSoftTest, CUE_FRAMES, CueSettlesTest, ClearingTest, FocusLabelsTest, FocusSpotTest, HighlightTest, MapBackdropTest, MapCloseTest, MapCrowdedTest, MapIslandsTest, MapLabelsTest, RingEdgeTest, ShadowLargeTest, ShadowSmallTest, VietnamCalloutsTest, VietnamSpotTest } from "./clearing";
import { FeelsTest } from "./feels";
import { FX_FRAMES } from "./fx-common";
import { FxAmbient } from "./fx-ambient";
import { MisprintTest } from "./misprint";
import { MovesTest } from "./moves";
import { TitleFontTest } from "./title-font";
import { FxGlitch } from "./fx-glitch";
import { FxAnticipationSquash } from "./fx-anticipation-squash";
import { FxCastShadow } from "./fx-cast-shadow";
import { FxFollowDepth } from "./fx-follow-depth";
import { FxImpactPuff } from "./fx-impact-puff";
import { FxParallax } from "./fx-parallax";
import { FxTrailFollow } from "./fx-trail-follow";
import { FxWaterReflection } from "./fx-water-reflection";
import { FullVideoTest, fullVideoFrames } from "./full-video";
import { JourneyTest } from "./journey";
import { OutroTest, PillTest } from "./outro";
import { TableauCrowdTest, TableauPanTest, TableauTest } from "./tableau";
import { FocusTest, GhostTest, MorphEarlyTest, MorphTest, OdometerTest, UnitsTest } from "./scenes";

const ClearingPictureStill: React.FC = () => <ClearingPictureTest motion="none" />;
const ClearingPictureDrift: React.FC = () => <ClearingPictureTest motion="drift-left" />;

const TEXT = "Phở gánh Hà Nội, đầu thế kỷ 20";

const TitleStyles: React.FC = () => (
  <AbsoluteFill style={{ background: "#FBF6E9" }}>
    {TITLE_STYLES.filter((s) => s !== "pop").map((style, i) => (
      <TitleStyleContext.Provider key={style} value={style}>
        <Title y={110 + i * 560} size={84} p={1} at={4}>
          {TEXT}
        </Title>
        <Title y={360 + i * 560} size={60} p={1} at={8} weight={600}>
          {TEXT.normalize("NFD")}
        </Title>
        <Title y={470 + i * 560} size={56} p={1} at={10} weight={800}>
          Ở ĐÂU RA PHỞ? NGỖ ẤY
        </Title>
      </TitleStyleContext.Provider>
    ))}
  </AbsoluteFill>
);

// Nothing is drawn until the channel font is in: text is measured as it is drawn, and a measurement taken before the
// font has loaded uses a fallback and moves labels (Ghost's "năm ngoái" 20 px, intermittently, between a frame
// rendered alone and one rendered in a parallel render). VedeeVideo waits already; these test scenes did not.
const gated = new Map<React.FC, React.FC>();
const gate = (Inner: React.FC): React.FC => {
  if (!gated.has(Inner)) {
    const Gated: React.FC = () => (useFontReady() ? <Inner /> : null);
    gated.set(Inner, Gated);
  }
  return gated.get(Inner)!;
};

registerRoot(() => (
  <>
    <Composition id="TitleStyles" component={gate(TitleStyles)} durationInFrames={60} fps={30} width={1080} height={1920} />
    <Composition id="Journey" component={gate(JourneyTest)} durationInFrames={120} fps={30} width={1080} height={1920} />
    <Composition id="Feels" component={gate(FeelsTest)} durationInFrames={40} fps={30} width={1080} height={1920} />
    <Composition id="Units" component={gate(UnitsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="Morph" component={gate(MorphTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="Focus" component={gate(FocusTest)} durationInFrames={60} fps={30} width={1080} height={1920} />
    <Composition id="Outro" component={gate(OutroTest)} durationInFrames={50} fps={30} width={1080} height={1920} />
    <Composition id="Pill" component={gate(PillTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="Odometer" component={gate(OdometerTest)} durationInFrames={60} fps={30} width={1080} height={1920} />
    <Composition id="Ghost" component={gate(GhostTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MorphEarly" component={gate(MorphEarlyTest)} durationInFrames={100} fps={30} width={1080} height={1920} />
    <Composition id="ArtKeepOut" component={gate(ArtKeepOutTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="VietnamSpot" component={gate(VietnamSpotTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="VietnamCallouts" component={gate(VietnamCalloutsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ClearingSoft" component={gate(ClearingSoftTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="RingEdge" component={gate(RingEdgeTest)} durationInFrames={120} fps={30} width={1080} height={1920} />
    <Composition id="CalloutParts" component={gate(CalloutPartsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MapLabels" component={gate(MapLabelsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MapClose" component={gate(MapCloseTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MapCrowded" component={gate(MapCrowdedTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MapBackdrop" component={gate(MapBackdropTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="MapIslands" component={gate(MapIslandsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="BalanceRing" component={gate(BalanceRingTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="FocusLabels" component={gate(FocusLabelsTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="FocusSpot" component={gate(FocusSpotTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="CueSettles" component={gate(CueSettlesTest)} durationInFrames={CUE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Clearing" component={gate(ClearingTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ShadowSmall" component={gate(ShadowSmallTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ShadowLarge" component={gate(ShadowLargeTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ClearingWord" component={gate(ClearingWordTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="Highlight" component={gate(HighlightTest)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ClearingPicture" component={gate(ClearingPictureStill)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="ClearingPictureDrift" component={gate(ClearingPictureDrift)} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="Tableau" component={gate(TableauTest)} durationInFrames={260} fps={30} width={1080} height={1920} />
    <Composition id="TableauPan" component={gate(TableauPanTest)} durationInFrames={200} fps={30} width={1080} height={1920} />
    <Composition id="TableauCrowd" component={gate(TableauCrowdTest)} durationInFrames={160} fps={30} width={1080} height={1920} />
    <Composition id="FxFollowDepth" component={gate(FxFollowDepth)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxAmbient" component={gate(FxAmbient)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxGlitch" component={gate(FxGlitch)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxCastShadow" component={gate(FxCastShadow)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxParallax" component={gate(FxParallax)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxAnticipationSquash" component={gate(FxAnticipationSquash)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxImpactPuff" component={gate(FxImpactPuff)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxTrailFollow" component={gate(FxTrailFollow)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FxWaterReflection" component={gate(FxWaterReflection)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="TitleFont" component={TitleFontTest} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Moves" component={gate(MovesTest)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Misprint" component={gate(MisprintTest)} durationInFrames={FX_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="FullVideo" component={gate(FullVideoTest)} durationInFrames={fullVideoFrames} fps={30} width={1080} height={1920} />
  </>
));
