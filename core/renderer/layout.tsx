import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender, useCurrentFrame } from "remotion";
import { DrawContext } from "./registry";
import { TitleStyleContext } from "./gsap/titles";
import { MarkContext } from "./marks";
import { useFontReady } from "./theme";
import { buildSchedule, collectSpans, takeSpans, type Span } from "./timing";
import type { VideoProps } from "./types";
import { transitionFrames } from "./vfx";
import { playOrder, SceneVisual } from "./Video";

// The layout probe (ADR 0006, Q1): one scene of a project, staged exactly as the video stages it but alone (no
// stage, captions, chapter label or question pill), at a frame of that scene. When the frame is drawn it reports,
// on the browser console, the spans its animations reported and the box of every element marked `data-box`.
// `vedee layout` reads those reports; nothing here changes what the video draws.

/** The prefix of the probe's console report. */
export const LAYOUT_REPORT = "vedee-layout:";

/** One measured element, in the frame's 1080×1920 coordinates. */
export type LayoutBox = {
  kind: "text" | "art" | "decor";
  /** title, label, stamp, figure for text; the illustration or effect name otherwise. */
  role: string;
  text?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Lines of text, counted from the line boxes the browser laid out. */
  lines?: number;
  /** Where a text's letters are: the union of its line boxes (a title's box spans the frame; its letters may not). */
  ink?: { x: number; y: number; w: number; h: number };
  /** Drawing order, in document order: an element is drawn over the ones before it. */
  order: number;
  /** Opacity after every ancestor's: an element under 0.05 is not seen. */
  opacity: number;
};

/**
 * What the probe reports for one frame of one scene. `arrive` is how many frames the scene's arrival transition
 * takes and `leave` how long the next scene takes to cover it: checkpoints fall between the two (ADR 0006).
 */
export type LayoutReport = { scene: string; frame: number; duration: number; arrive: number; leave: number; spans: Span[]; boxes: LayoutBox[] };

// The line fragments of a text's text nodes: where its letters are, whatever the size of the box around them.
// Fragments at the same height are one line (words of a title that rises word by word are each in their own span).
const textOf = (el: Element) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const rects: DOMRect[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) rects.push(r);
  }
  const rows: { top: number; height: number }[] = [];
  for (const r of rects) if (!rows.some((row) => Math.abs(row.top - r.top) < Math.min(row.height, r.height) / 2)) rows.push({ top: r.top, height: r.height });
  return { rects, lines: Math.max(1, rows.length) };
};

const opacityOf = (el: Element, root: Element) => {
  let o = 1;
  for (let e: Element | null = el; e && e !== root.parentElement; e = e.parentElement) o *= Number(getComputedStyle(e).opacity || 1);
  return o;
};

const measure = (root: HTMLElement): LayoutBox[] => {
  const frame = root.getBoundingClientRect();
  const k = 1080 / frame.width;
  return [...root.querySelectorAll("[data-box]")].map((el, order) => {
    const r = el.getBoundingClientRect();
    const kind = el.getAttribute("data-box") as LayoutBox["kind"];
    const box: LayoutBox = {
      kind,
      role: el.getAttribute(kind === "text" ? "data-role" : "data-name") ?? kind,
      x: Math.round((r.left - frame.left) * k),
      y: Math.round((r.top - frame.top) * k),
      w: Math.round(r.width * k),
      h: Math.round(r.height * k),
      opacity: Math.round(opacityOf(el, root) * 100) / 100,
      order,
    };
    if (kind === "text") {
      const { rects, lines } = textOf(el);
      const left = Math.min(...rects.map((q) => q.left));
      const top = Math.min(...rects.map((q) => q.top));
      Object.assign(box, {
        text: ((el as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim(),
        lines,
        ...(rects.length
          ? { ink: { x: Math.round((left - frame.left) * k), y: Math.round((top - frame.top) * k), w: Math.round((Math.max(...rects.map((q) => q.right)) - left) * k), h: Math.round((Math.max(...rects.map((q) => q.bottom)) - top) * k) } }
          : {}),
      });
    }
    return box;
  });
};

export const LayoutProbe: React.FC<VideoProps & { scene: string }> = ({ script, storyboard, timeline, channel, stage, scene }) => {
  const frame = useCurrentFrame();
  const fontReady = useFontReady();
  const root = useRef<HTMLDivElement>(null);
  const [handle] = useState(() => delayRender(`Measuring the layout of scene ${scene}`));
  const placed = useMemo(() => {
    const { chapters } = buildSchedule(script, storyboard, timeline, channel.format.fps, channel.pacing);
    const found = playOrder(chapters, channel.vfx).find((s) => s.slot.spec.id === scene);
    if (!found) throw new Error(`Layout probe: scene "${scene}" is not in the storyboard`);
    return found;
  }, [script, storyboard, timeline, channel, scene]);
  // Spans are reported while the scene's elements render, after this line and before the layout effect below.
  if (fontReady) collectSpans();
  useLayoutEffect(() => {
    if (!fontReady || !root.current) return;
    const spans = takeSpans();
    // GSAP timelines set their tweens in their own effects; measure on the next frame of the page, once they ran.
    const id = requestAnimationFrame(() => {
      const report: LayoutReport = {
        scene,
        frame,
        duration: placed.slot.duration,
        arrive: transitionFrames(placed.arrival),
        leave: placed.leave.frames,
        spans,
        boxes: measure(root.current as HTMLDivElement),
      };
      // The report is how `vedee layout` receives the measurements.
      console.log(`${LAYOUT_REPORT}${JSON.stringify(report)}`);
      continueRender(handle);
    });
    return () => cancelAnimationFrame(id);
  }, [fontReady, frame, handle, placed, scene]);
  if (!fontReady) return null;
  const { vfx } = channel;
  return (
    // A box of the frame's own size: Remotion sizes the frame's container only once the frame is ready, after the
    // measurement, so the scene is laid out in this box instead.
    <div ref={root} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, overflow: "hidden" }}>
      <MarkContext.Provider value={{ roughness: vfx.markRoughness ?? 1.5 }}>
        <DrawContext.Provider value={{ on: vfx.drawOn === true }}>
          <TitleStyleContext.Provider value={vfx.titleStyle ?? "pop"}>
            <SceneVisual slot={placed.slot} transition={placed.arrival} motion={placed.motion} chapterId={placed.chapterId} stage={stage} leave={placed.leave} />
          </TitleStyleContext.Provider>
        </DrawContext.Provider>
      </MarkContext.Provider>
    </div>
  );
};
