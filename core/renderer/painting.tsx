import React, { useLayoutEffect, useRef } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame } from "remotion";
import { FRAME } from "./frame";

/** One canvas for every painting: a frame is painted from nothing each time, so nothing is kept between frames. */
let shared: HTMLCanvasElement | null = null;
const canvas = () => {
  shared ??= document.createElement("canvas");
  shared.width = FRAME.width;
  shared.height = FRAME.height;
  return shared;
};

/**
 * The whole frame painted by code with the 2D canvas, for a scene whose picture is not made of illustrations. `draw` must
 * be a pure function of the frame.
 *
 * The canvas itself never goes on the page: Chrome gives a canvas on the page a compositor layer of its own, and the words
 * drawn over it then do not come out the same on every render (test "Take", 29/12/2026). What the page shows is the
 * finished painting as an ordinary image, decoded before the frame is taken.
 */
export const Painting: React.FC<{ draw: (g: CanvasRenderingContext2D, frame: number) => void }> = ({ draw }) => {
  const frame = useCurrentFrame();
  const img = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Painting frame ${frame}`);
    const c = canvas();
    // Painted by the processor: the graphics card's own rounding would differ from one machine to the next.
    draw(c.getContext("2d", { willReadFrequently: true })!, frame);
    const el = img.current!;
    let current = true;
    el.src = c.toDataURL("image/png");
    el.decode().then(
      () => continueRender(handle),
      // In a preview the next frame can replace this one before it is decoded.
      (e) => (current ? cancelRender(e) : undefined),
    );
    return () => {
      current = false;
      continueRender(handle);
    };
  }, [draw, frame]);
  // eslint-disable-next-line @remotion/warn-native-media-tag -- not a file to load: the effect above holds the frame until it is decoded
  return <img ref={img} alt="" width={FRAME.width} height={FRAME.height} style={{ position: "absolute", left: 0, top: 0 }} />;
};
