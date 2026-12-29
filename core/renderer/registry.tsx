import React, { createContext, useContext } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import type { Box } from "./camera";
import { prepareDrawing } from "./draw";
import { MISPRINT_SHIFT, splitPrint } from "./misprint";
import { applyMoves } from "./moving";
import { flattenNestedOpacity } from "./opacity";
import { partBoxesOf, type ArtParts } from "./svg-parts";
import { C } from "./theme";
import type { ArtComponent, Extension } from "./types";
import { ArtClipContext } from "./zones";
import owned from "./vietnam/owned.json";

// Illustrations made for this project (files in its art/ folder), for the review sheet.
const projectArt = new Set<string>();
export const listProjectArt = () => [...projectArt].sort();
export const listBackdrops = () => Object.keys(backdrops).sort();

// Later registrations win, so the order core → channel → project lets a project override anything.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const scenes: Record<string, React.FC<any>> = {};
const art: Record<string, ArtComponent> = {};
const sounds: { music?: string; sfx: Record<string, string> } = { sfx: {} };
const sceneSfx: Record<string, Record<string, string>> = {};
const sceneVfx: Record<string, Record<string, string>> = {};

export const registerExtension = (ext: Extension) => {
  Object.assign(scenes, ext.scenes);
  Object.assign(art, ext.art);
  Object.assign(sceneSfx, ext.sceneSfx);
  Object.assign(sceneVfx, ext.sceneVfx);
  if (ext.audio?.music) sounds.music = ext.audio.music;
  Object.assign(sounds.sfx, ext.audio?.sfx);
};

export const getSounds = () => sounds;
export const getSceneSfx = (type: string) => sceneSfx[type] ?? {};
/** The boxes the camera keeps inside the frame for a scene (camera.ts): the scene component's `boxes`, if it has one. */
export const getSceneBoxes = (type: string, props: object): Box[] | undefined => (scenes[type] as { boxes?: (p: object) => Box[] } | undefined)?.boxes?.(props);
/** The cues of what a scene draws first (schedule.mjs `waitFrames`): the scene component's `opens`, if it has one. */
export type Opening = { at?: string; fallback: number };
export const getSceneOpens = (type: string, props: object): Opening[] | null => (scenes[type] as { opens?: (p: object) => Opening[] | null } | undefined)?.opens?.(props) ?? null;
/**
 * How much of the frame a scene takes over (the scene component's `fills`, if it has one):
 * - "stage": its picture runs to the bottom of the frame, so the captions are one line straight on it and there is no
 *   question pill (the open stage, ADR 0036);
 * - "take": that, and the scene moves its own camera from the first frame to the last, so the video opens on it whole:
 *   no fade from paper and no settling zoom, which would show a seam in a take that loops.
 */
export type SceneFill = "stage" | "take";
export const getSceneFill = (type: string): SceneFill | undefined => (scenes[type] as { fills?: SceneFill } | undefined)?.fills;
export const getSceneVfx = (type: string) => sceneVfx[type] ?? {};

export const getScene = (type: string, sceneId: string) => {
  const Scene = scenes[type];
  if (!Scene) {
    throw new Error(`Scene "${sceneId}" uses unknown type "${type}". Known: ${Object.keys(scenes).join(", ")}`);
  }
  return Scene;
};

/**
 * Draw a registered illustration by name. `draw` (0 to 1) is how far it has been drawn on, when the direction
 * asks for that; only illustrators' SVG art is drawn on, code-drawn art (such as the map) always shows whole.
 */
export const Art: React.FC<{ name: string; x: number; y: number; scale?: number; draw?: number }> = ({ name, ...rest }) => {
  const Comp = art[name];
  if (!Comp) throw new Error(`Unknown art "${name}". Known: ${Object.keys(art).join(", ")}`);
  // data-box: the layout check (ADR 0006) measures each illustration by its name.
  // Never the country's own picture (law L-001, check "core-map"): a clip across it could cut off Hoàng Sa
  // or Trường Sa.
  // If it has to keep clear of a text, the layout moves it; nothing here cuts it. Tested in test:render (VietnamKeepOut).
  const clip = useContext(ArtClipContext);
  const clipped = clip && !owned.art.includes(name) ? `url(#${clip})` : undefined;
  return (
    <g data-box="art" data-name={name} clipPath={clipped}>
      <Comp {...rest} />
    </g>
  );
};

/**
 * Raster illustrations (name → URL). Shown in the same 400×400 box as vector art. Each image is loaded
 * before the first frame renders, so a frame never shows a hole where a picture is still loading.
 */
export const registerRasterArt = (images: Record<string, string>) => {
  for (const [name, url] of Object.entries(images)) {
    projectArt.add(name);
    const handle = delayRender(`Loading illustration ${name}`);
    const img = new Image();
    img.onload = () => continueRender(handle);
    // A picture that cannot be loaded stops the render with its name, instead of leaving an empty card in the video
    // (Q8, 27/11/2026: a missing painting rendered as a blank box nobody noticed).
    img.onerror = () => cancelRender(new Error(`Illustration "${name}" could not be loaded (${url}): check the file in art/ or run vedee art again`));
    img.src = url;
    art[name] = ({ x, y, scale = 1 }) => (
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        {/* A painted picture has its own flat background, so it is shown as a card, not a bare square. */}
        <image href={url} x={-190} y={-190} width={380} height={380} preserveAspectRatio="xMidYMid slice" style={{ clipPath: "inset(0 round 28px) fill-box" }} />
        <rect x={-190} y={-190} width={380} height={380} rx={28} fill="none" stroke={C.ink} strokeWidth={4} />
      </g>
    );
  }
};

export type SvgArt = Record<string, { viewBox: string; inner: string }>;

// The markup of each SVG illustration, for scenes that work on the drawing itself (a morph).
const svgSources: SvgArt = {};
// Where the tagged parts of each SVG illustration are (svg-parts.ts), worked out once here.
const partBoxes: Record<string, ArtParts> = {};
/** The boxes of an illustration's data-part elements and of the whole drawing, in its 400×400 box; null when it has none. */
export const getArtParts = (name: string) => partBoxes[name] ?? null;

/** An SVG illustration's markup, or null for raster and code-drawn art. */
export const getSvgArt = (name: string) => svgSources[name] ?? null;

// A project's own background pattern, when its art director asked for one.
let backgroundTile: { viewBox: string; inner: string } | null = null;
export const getBackgroundTile = () => backgroundTile;
export const BACKGROUND_TILE = "background-tile";

// Backdrops: full-frame scenery, one per chapter at most. Stored apart from ordinary illustrations.
export const BACKDROP_PREFIX = "backdrop-";
const backdrops: Record<string, { viewBox: string; inner: string }> = {};
export const getBackdrop = (name: string) => backdrops[name] ?? null;

/**
 * Illustrations stored as .svg files in a project's art/ folder. Each is shown in a 400×400 box
 * centred on the art's origin, which is the convention every core scene lays out for.
 */
export const registerSvgArt = (svgs: SvgArt) => {
  // No opacity inside another in any illustration (opacity.ts): the frame would not always come out the same.
  const flat = Object.fromEntries(Object.entries(svgs).map(([name, a]) => [name, { viewBox: a.viewBox, inner: flattenNestedOpacity(a.inner) }]));
  backgroundTile = flat[BACKGROUND_TILE] ?? null;
  for (const [name, { viewBox, inner }] of Object.entries(flat)) {
    if (name === BACKGROUND_TILE) continue;
    if (name.startsWith(BACKDROP_PREFIX)) {
      backdrops[name] = { viewBox, inner };
      continue;
    }
    projectArt.add(name);
    svgSources[name] = { viewBox, inner };
    const boxes = partBoxesOf(viewBox, inner);
    if (boxes) partBoxes[name] = boxes;
    else delete partBoxes[name];
    art[name] = ({ x, y, scale = 1, draw }) => <SvgArtView name={name} viewBox={viewBox} inner={inner} x={x} y={y} scale={scale} draw={draw} />;
  }
};

/** Whether illustrations are drawn on as they appear (the direction's motion.drawOn). */
export const DrawContext = createContext({ on: false });

/** The print finish of the illustrations (the direction's motion.finish): "misprint" lands the fills off the outlines (misprint.ts). */
export const FinishContext = createContext<"none" | "misprint">("none");

// One prepared drawing per illustration, made the first time it is drawn on.
const drawings = new Map<string, (progress: number) => string>();

const SvgArtView: React.FC<{ name: string; viewBox: string; inner: string; x: number; y: number; scale: number; draw?: number }> = ({ name, viewBox, inner, x, y, scale, draw }) => {
  const { on } = useContext(DrawContext);
  const finish = useContext(FinishContext);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let markup = inner;
  if (on && draw !== undefined && draw < 1) {
    if (!drawings.has(name)) drawings.set(name, prepareDrawing(inner));
    markup = drawings.get(name)!(draw);
  }
  // Parts the illustrator marked data-move sway a little, before the print layers are made so that both move together.
  markup = applyMoves(markup, frame / fps);
  const printed = finish === "misprint" ? splitPrint(markup) : null;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {printed ? (
        <>
          <svg x={-200 + MISPRINT_SHIFT.dx} y={-200 + MISPRINT_SHIFT.dy} width={400} height={400} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: printed.fills }} />
          <svg x={-200} y={-200} width={400} height={400} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: printed.lines }} />
        </>
      ) : (
        <svg x={-200} y={-200} width={400} height={400} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: markup }} />
      )}
    </g>
  );
};
