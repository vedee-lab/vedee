// A video's own 3D world. A project (or a channel) writes the world: what is in it, how it is lit, where the camera goes
// and in which style it is drawn. Core supplies only what does not have a look: one WebGL renderer per browser tab, the
// clock and the cues of the voice, the picture's size (smaller in a draft), and the way the picture enters the frame.
// Captions, titles and the map stay core's, over the picture, so every law check still reads them.
//
//   const alley = defineWorld({
//     build: ({ renderer }) => { const scene = new THREE.Scene(); …; return { scene, camera }; },
//     draw: ({ scene, camera }, { time, cue, props, renderer }) => { …; renderer.render(scene, camera); },
//   });
//   const Alley: React.FC<AlleyProps> = (props) => <><World world={alley} props={props} /><Title …>{props.title}</Title></>;
//
// A tab builds a world once and draws any frame of it in any order, so `draw` sets everything that moves from the time
// it is given and keeps nothing from the frame before (docs/guide/world.md).
import { useContext, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { FRAME } from "./frame";
import { C, fontFamily } from "./theme";
import { CaptionsContext, HELD_CAPTION, useScene, type SceneSlot } from "./timing";

export type WorldSetup = {
  /** Shared by every world of the tab. A world may change its settings: each world gets it back as it set it up. */
  renderer: THREE.WebGLRenderer;
  /** Size of the picture in pixels: 1080×1920, or a share of it in a draft. Size render targets from these. */
  width: number;
  height: number;
  /** width / 1080: what a size in pixels of the finished frame is multiplied by. */
  scale: number;
};

export type WorldShot<P> = WorldSetup & {
  /** The scene's props from the storyboard. */
  props: P;
  /** Seconds since this scene began, and how long it lasts. */
  time: number;
  duration: number;
  /** Seconds since the video began: for what goes on across cuts (rain, a walk). */
  videoTime: number;
  /** Second of the scene at which a cue of the voice is spoken, as in any other scene. */
  cue: (at?: string, fallback?: number) => number;
};

export type WorldDef<S, P = object> = {
  /** Makes everything that stays: geometry, materials, textures, lights. Runs once in each browser tab. */
  build: (setup: WorldSetup) => S | Promise<S>;
  /** Draws one moment on the renderer's canvas: a pure function of the shot it is given. */
  draw: (state: S, shot: WorldShot<P>) => void;
};

type Built<S> = { state: S; keep: Settings };
export type WorldHandle<P = object> = {
  ready: (setup: WorldSetup) => Promise<void>;
  isReady: () => boolean;
  draw: (shot: WorldShot<P>) => void;
};

// ---- Words in the picture -------------------------------------------------------------------------------------------

/**
 * A word as a texture, for words that are part of the picture (a call flying down an alley, a shop sign): in the video's
 * own font, with room for the marks above and below Vietnamese letters. `aspect` is width / height of the whole texture;
 * white unless told otherwise, so a material's colour tints it. These words are picture: no check reads them. What the
 * viewer has to read goes over the world with Title, Chip or the captions, where the layout check (law L-005) measures it.
 */
export const wordTexture = (text: string, { px = 160, weight = 700, family = fontFamily, color = "#fff" }: { px?: number; weight?: number; family?: string; color?: string } = {}) => {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no 2D canvas");
  const font = `${weight} ${px}px ${family}`;
  const word = text.normalize("NFC");
  g.font = font;
  const m = g.measureText(word);
  const pad = px * 0.12;
  const up = Math.max(m.actualBoundingBoxAscent, px * 0.8) + pad;
  const down = Math.max(m.actualBoundingBoxDescent, px * 0.25) + pad;
  const left = m.actualBoundingBoxLeft + pad;
  canvas.width = Math.ceil(left + m.actualBoundingBoxRight + pad);
  canvas.height = Math.ceil(up + down);
  // A new size clears the canvas' settings.
  g.font = font;
  g.fillStyle = color;
  g.fillText(word, left, up);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, aspect: canvas.width / canvas.height };
};

// ---- One renderer for the tab ---------------------------------------------------------------------------------------

// The settings of the renderer a world may choose for itself. Two worlds of one video share the renderer, so each
// draws with its own again, whichever drew before it.
const settingsOf = (r: THREE.WebGLRenderer) => {
  const clear = new THREE.Color();
  r.getClearColor(clear);
  return {
    toneMapping: r.toneMapping,
    toneMappingExposure: r.toneMappingExposure,
    outputColorSpace: r.outputColorSpace,
    autoClear: r.autoClear,
    sortObjects: r.sortObjects,
    localClippingEnabled: r.localClippingEnabled,
    shadows: r.shadowMap.enabled,
    shadowType: r.shadowMap.type,
    shadowsAutoUpdate: r.shadowMap.autoUpdate,
    clear,
    clearAlpha: r.getClearAlpha(),
  };
};
type Settings = ReturnType<typeof settingsOf>;

const applySettings = (r: THREE.WebGLRenderer, s: Settings) => {
  r.toneMapping = s.toneMapping;
  r.toneMappingExposure = s.toneMappingExposure;
  r.outputColorSpace = s.outputColorSpace;
  r.autoClear = s.autoClear;
  r.sortObjects = s.sortObjects;
  r.localClippingEnabled = s.localClippingEnabled;
  r.shadowMap.enabled = s.shadows;
  r.shadowMap.type = s.shadowType;
  r.shadowMap.autoUpdate = s.shadowsAutoUpdate;
  r.setClearColor(s.clear, s.clearAlpha);
  r.setRenderTarget(null);
  r.setScissorTest(false);
  r.setViewport(0, 0, r.domElement.width, r.domElement.height);
};

let shared: { setup: WorldSetup; fresh: Settings } | null = null;
const tabRenderer = () => {
  if (shared) return shared;
  // A draft renders the page at a lower device pixel ratio (`vedee render --draft`): the world then draws fewer pixels.
  const scale = Math.min(1, window.devicePixelRatio || 1);
  const width = Math.round(FRAME.width * scale);
  const height = Math.round(FRAME.height * scale);
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    throw new Error(`this browser has no WebGL, which a 3D world needs; set VEDEE_GL=swangle (drawn by the processor) or VEDEE_GL=angle (by the graphics card). ${(e as Error).message}`);
  }
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  shared = { setup: { renderer, width, height, scale }, fresh: settingsOf(renderer) };
  return shared;
};

// ---- From the renderer to the frame ---------------------------------------------------------------------------------

const HEADER = 14 + 108;
/**
 * What the renderer has just drawn, as a picture file the page can show. A canvas in the page would be drawn on a
 * compositor layer of its own, and a frame drawn from several layers does not always come out the same (CLAUDE.md, "a
 * frame must be a pure function of its number"); an <img> is part of the page's one layer. The file is a BMP: the pixels
 * as WebGL hands them over (bottom row first, as BMP has them), nothing compressed, nothing lost.
 */
const pictureOf = ({ renderer, width, height }: WorldSetup): Blob => {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.setRenderTarget(null);
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  // WebGL's colours are multiplied by their opacity, a picture file's are not.
  for (let i = 3; i < pixels.length; i += 4) {
    const a = pixels[i];
    if (a === 255 || a === 0) continue;
    for (let c = i - 3; c < i; c++) pixels[c] = Math.min(255, Math.round((pixels[c] * 255) / a));
  }
  const h = new DataView(new ArrayBuffer(HEADER));
  h.setUint16(0, 0x424d);
  h.setUint32(2, HEADER + pixels.length, true);
  h.setUint32(10, HEADER, true);
  h.setUint32(14, 108, true); // BITMAPV4HEADER, the first that carries an opacity
  h.setInt32(18, width, true);
  h.setInt32(22, height, true);
  h.setUint16(26, 1, true);
  h.setUint16(28, 32, true);
  h.setUint32(30, 3, true); // the channels are where the four masks below say: red, green, blue, opacity
  h.setUint32(34, pixels.length, true);
  [0x000000ff, 0x0000ff00, 0x00ff0000, 0xff000000].forEach((mask, i) => h.setUint32(54 + i * 4, mask, true));
  h.setUint32(70, 0x73524742, true); // sRGB
  return new Blob([h.buffer, pixels], { type: "image/bmp" });
};

// ---- The public pieces ----------------------------------------------------------------------------------------------

/** Declares a world. Call it at the top of a module, not inside a component: a tab then builds it once. */
export const defineWorld = <S, P = object>(def: WorldDef<S, P>): WorldHandle<P> => {
  let built: Built<S> | null = null;
  let building: Promise<void> | null = null;
  // Worlds are built one after another: they share the renderer, and each sets it up for itself.
  return {
    isReady: () => built !== null,
    ready: (setup) => {
      building ??= queue(async () => {
        applySettings(setup.renderer, tabRenderer().fresh);
        const state = await def.build(setup);
        built = { state, keep: settingsOf(setup.renderer) };
      });
      return building;
    },
    draw: (shot) => {
      if (!built) throw new Error("a world was drawn before it was built");
      const { state, keep } = built;
      applySettings(shot.renderer, keep);
      def.draw(state, shot);
    },
  };
};

let last: Promise<unknown> = Promise.resolve();
const queue = (job: () => Promise<void>): Promise<void> => {
  const run = last.then(job);
  last = run.catch(() => undefined);
  return run;
};

/** 0→1: how much of the ground behind the captions is there. It comes with the first word and goes with the last caption. */
export const captionGround = (frame: number, { words, hold }: Pick<SceneSlot, "words" | "hold">) => {
  if (words.length === 0) return 0;
  const arrives = (frame - words[0].start + 8) / 6;
  const leaves = hold ? (words[words.length - 1].end + HELD_CAPTION + 8 - frame) / 8 : 1;
  return Math.max(0, Math.min(1, arrives, leaves));
};

/**
 * The video's paper colour, soft, behind the captions: a world puts anything there (a lamp, a white wall, wires), and
 * paper is the ground its ink was checked against (law L-004). Its alpha is in the colours, not in CSS opacity, so it is
 * drawn in the same layer as the picture.
 */
const CaptionGround: React.FC<{ shown: number }> = ({ shown }) => {
  if (shown <= 0) return null;
  const at = (alpha: number) => `${C.paper}${Math.round(alpha * shown * 255).toString(16).padStart(2, "0")}`;
  return <div style={{ position: "absolute", left: 0, top: 1185, width: FRAME.width, height: 300, background: `radial-gradient(ellipse closest-side, ${at(0.8)} 0%, ${at(0.76)} 45%, ${at(0.42)} 72%, ${at(0.12)} 90%, ${at(0)} 100%)` }} />;
};

/**
 * A world's picture, over the whole frame. Put it first in the scene and the words after it: what comes later is drawn
 * over it. In the storyboard give the scene `motion: "none"`: the world has a camera of its own.
 */
export const World = <P,>({ world, props }: { world: WorldHandle<P>; props: P }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { slot, cue } = useScene();
  const captions = useContext(CaptionsContext);
  const picture = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(() => world.isReady());
  // A pass that only collects the sound (cli/pieces.mjs) needs no picture.
  const seen = (window as unknown as { remotion_videoEnabled?: boolean }).remotion_videoEnabled !== false;

  useLayoutEffect(() => {
    if (!seen || ready) return;
    const { setup } = tabRenderer();
    const handle = delayRender("Building the 3D world", { timeoutInMilliseconds: 240000 });
    world.ready(setup).then(
      () => {
        setReady(true);
        continueRender(handle);
      },
      (e) => cancelRender(e),
    );
  }, [world, seen, ready]);

  // Every render of a frame draws it again: there is nothing to keep in step with but the frame itself.
  useLayoutEffect(() => {
    const img = picture.current;
    if (!seen || !ready || !img) return;
    const { setup } = tabRenderer();
    const handle = delayRender("Drawing the 3D world");
    world.draw({
      ...setup,
      props,
      time: frame / fps,
      duration: slot.duration / fps,
      videoTime: (slot.from + frame) / fps,
      cue: (at, fallback = 0) => cue(at, fallback * fps) / fps,
    });
    const url = URL.createObjectURL(pictureOf(setup));
    let replaced = false;
    img.src = url;
    img.decode().then(
      () => continueRender(handle),
      // Another frame took this one's place, or its scene ended, before it was shown: nothing waits for it any more.
      (e) => (replaced ? continueRender(handle) : cancelRender(e)),
    );
    return () => {
      replaced = true;
      URL.revokeObjectURL(url);
    };
  });

  return (
    <>
    {/* Not Remotion's <Img>: the frame already waits for this picture above, and its address changes on every frame. */}
    {/* eslint-disable-next-line @remotion/warn-native-media-tag */}
    <img
      ref={picture}
      alt=""
      data-box="art"
      data-name="world"
      style={{ position: "absolute", left: 0, top: 0, width: FRAME.width, height: FRAME.height }}
    />
    {captions ? <CaptionGround shown={captionGround(frame, slot)} /> : null}
    </>
  );
};
