import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender, useCurrentFrame } from "remotion";
import { DrawContext, FinishContext } from "./registry";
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
  kind: "text" | "art" | "decor" | "mark";
  /** title, label, stamp, figure for text; the mark's style for a mark; the illustration or effect name otherwise. */
  role: string;
  /** A text's path in the scene's props ("title", "chips.1.text"), when it carries a mark. */
  path?: string;
  /** A mark's text: the path of the text it is drawn on. */
  for?: string;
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
export type LayoutReport = { scene: string; frame: number; duration: number; arrive: number; leave: number; spans: Span[]; boxes: LayoutBox[];
  /** What a scene says about itself that is not a box (a map icon left out for want of room): the `data-note` elements. */
  notes?: string[];
};

const opacityOf = (el: Element, root: Element) => {
  let o = 1;
  for (let e: Element | null = el; e && e !== root.parentElement; e = e.parentElement) o *= Number(getComputedStyle(e).opacity || 1);
  return o;
};

// What is left of a rectangle once every ancestor that hides its overflow has cut it; null when nothing is left.
const clipped = (r: DOMRect, from: Element, root: Element): DOMRect | null => {
  let { left, top, right, bottom } = r;
  for (let e: Element | null = from; e && e !== root; e = e.parentElement) {
    const st = getComputedStyle(e);
    if (st.overflowX === "visible" && st.overflowY === "visible") continue;
    const c = e.getBoundingClientRect();
    left = Math.max(left, c.left);
    top = Math.max(top, c.top);
    right = Math.min(right, c.right);
    bottom = Math.min(bottom, c.bottom);
  }
  return right - left > 0.5 && bottom - top > 0.5 ? new DOMRect(left, top, right - left, bottom - top) : null;
};

// The line fragments of a text's text nodes that can be seen: where its letters are, whatever the size of the box
// around them. A title that rises word by word fades each word in its own span, so each fragment carries its own
// opacity. Fragments at the same height are one line.
const textOf = (el: Element, root: Element) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const rects: DOMRect[] = [];
  let opacity = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const o = n.parentElement ? opacityOf(n.parentElement, root) : 0;
    if (o < 0.5) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      // A line that rises from behind its mask (rise-lines) is laid out but cut off by its parent until it rises.
      const c = n.parentElement ? clipped(r, n.parentElement, root) : null;
      if (!c) continue;
      opacity = Math.max(opacity, o);
      rects.push(c);
    }
  }
  const rows: { top: number; height: number }[] = [];
  for (const r of rects) if (!rows.some((row) => Math.abs(row.top - r.top) < Math.min(row.height, r.height) / 2)) rows.push({ top: r.top, height: r.height });
  return { rects, lines: rows.length, opacity };
};

const measure = (root: HTMLElement): LayoutBox[] => {
  const frame = root.getBoundingClientRect();
  const k = 1080 / frame.width;
  // A decoration made of scattered pieces (sparkles, a burst) is measured piece by piece: the box around all of them
  // covers the gaps between them too.
  const elements = [...root.querySelectorAll("[data-box]")].flatMap((el) =>
    el.getAttribute("data-box") === "decor" && el.firstElementChild?.children.length ? [...el.firstElementChild.children].map((piece) => ({ el: piece, as: el })) : [{ el, as: el }],
  );
  return elements.map(({ el, as }, order) => {
    const kind = as.getAttribute("data-box") as LayoutBox["kind"];
    // A mark is where its strokes are: its wrapper takes no box (display: contents) and its SVG is a 100×100 stage
    // the strokes overflow.
    // A path's box leaves out its stroke, which for a highlight is the whole height of the marker: add half of it.
    const strokes =
      kind === "mark"
        ? [...el.querySelectorAll("path")].flatMap((q) => {
            const b = q.getBoundingClientRect();
            if (b.width <= 0 && b.height <= 0) return [];
            const half = (Number(q.getAttribute("stroke-width")) || 0) / 2 / k;
            return [new DOMRect(b.left - half, b.top - half, b.width + 2 * half, b.height + 2 * half)];
          })
        : [];
    const r =
      kind === "mark"
        ? strokes.length
          ? new DOMRect(
              Math.min(...strokes.map((q) => q.left)),
              Math.min(...strokes.map((q) => q.top)),
              Math.max(...strokes.map((q) => q.right)) - Math.min(...strokes.map((q) => q.left)),
              Math.max(...strokes.map((q) => q.bottom)) - Math.min(...strokes.map((q) => q.top)),
            )
          : new DOMRect(0, 0, 0, 0)
        : el.getBoundingClientRect();
    const box: LayoutBox = {
      kind,
      role: as.getAttribute(kind === "text" ? "data-role" : "data-name") ?? kind,
      ...(kind === "text" && as.getAttribute("data-path") ? { path: as.getAttribute("data-path") as string } : {}),
      ...(kind === "mark" && as.getAttribute("data-for") ? { for: as.getAttribute("data-for") as string } : {}),
      x: Math.round((r.left - frame.left) * k),
      y: Math.round((r.top - frame.top) * k),
      w: Math.round(r.width * k),
      h: Math.round(r.height * k),
      opacity: Math.round(opacityOf(el, root) * 100) / 100,
      order,
    };
    if (kind === "text") {
      const { rects, lines, opacity } = textOf(el, root);
      const left = Math.min(...rects.map((q) => q.left));
      const top = Math.min(...rects.map((q) => q.top));
      Object.assign(box, {
        text: ((el as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim(),
        lines,
        // A text is as visible as its most visible letters.
        opacity: Math.round(opacity * 100) / 100,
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
    // The scene is not done when its own effects have run: a title that rises word by word is split and seeked by
    // GSAP over later renders, and art may still be loading. Measure once nothing else holds the frame back and two
    // measurements a couple of page frames apart agree.
    let cancelled = false;
    const others = () => Object.keys((window as unknown as { remotion_delayRenderTimeouts?: Record<string, unknown> }).remotion_delayRenderTimeouts ?? {}).filter((h) => h !== String(handle)).length;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    (async () => {
      let last = "";
      for (let tries = 0; tries < 60 && !cancelled; tries++) {
        await nextFrame();
        if (cancelled || !root.current) return;
        const boxes = measure(root.current);
        const now = JSON.stringify(boxes);
        if (now === last && others() === 0) {
          const report: LayoutReport = { scene, frame, duration: placed.slot.duration, arrive: transitionFrames(placed.arrival), leave: placed.leave.frames, spans, boxes, notes: [...root.current.querySelectorAll("[data-note]")].map((e) => e.getAttribute("data-note") ?? "") };
          // The report is how `vedee layout` receives the measurements.
          console.log(`${LAYOUT_REPORT}${JSON.stringify(report)}`);
          break;
        }
        last = now;
      }
      continueRender(handle);
    })();
    return () => {
      cancelled = true;
    };
  }, [fontReady, frame, handle, placed, scene]);
  if (!fontReady) return null;
  const { vfx } = channel;
  return (
    // A box of the frame's own size: Remotion sizes the frame's container only once the frame is ready, after the
    // measurement, so the scene is laid out in this box instead.
    <div ref={root} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, overflow: "hidden" }}>
      <MarkContext.Provider value={{ roughness: vfx.markRoughness ?? 1.5 }}>
        <DrawContext.Provider value={{ on: vfx.drawOn === true }}>
          <FinishContext.Provider value={vfx.finish ?? "none"}>
          <TitleStyleContext.Provider value={vfx.titleStyle ?? "pop"}>
            <SceneVisual slot={placed.slot} transition={placed.arrival} motion={placed.motion} opening={placed.opening} chapterId={placed.chapterId} stage={stage} leave={placed.leave} />
          </TitleStyleContext.Provider>
          </FinishContext.Provider>
        </DrawContext.Provider>
      </MarkContext.Provider>
    </div>
  );
};
