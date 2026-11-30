import React from "react";
import { measureText } from "@remotion/layout-utils";
import { AbsoluteFill, Easing, useCurrentFrame } from "remotion";
import { fitOneLine } from "../fit";
import { Marked, useMarks } from "../marks";
import { C, fontFamily } from "../theme";
import { ease, pop, tween, useScene } from "../timing";
import { Title } from "./parts";

// Scenes that show figures. Every figure comes from a fact the editor confirmed and the narration of the scene
// rests on (law L-002, check "numbers-from-claims"); these components only draw what the storyboard gives them.
// Figures are written the Vietnamese way: 1.234,5.

type Scale = "nghìn" | "triệu" | "tỷ";

const decimalsOf = (n: number) => Math.min(2, (String(n).split(".")[1] ?? "").length);
// A bare four-digit whole number between 1000 and 2100 is a year: written without a thousands dot, never counted.
const isYear = (n: number, unit?: string, scale?: Scale) => !unit && !scale && Number.isInteger(n) && n >= 1000 && n <= 2100;

/** A figure as it is read: "1.234,5", "1913", "1,2 triệu". */
export const formatFigure = (n: number, decimals: number, year: boolean) =>
  year ? String(Math.round(n)) : new Intl.NumberFormat("vi-VN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// ---------------------------------------------------------------- the odometer: a figure's digits rolling into place

// Frames from the cue until the leftmost digit stops; each digit after it stops a few frames later, the last one at
// most ROLL_SPREAD frames after the first.
const ROLL_FRAMES = 22;
const ROLL_STAGGER = 5;
const ROLL_SPREAD = 22;

/** The digits of a written figure by place: 0 for the units, 1 for the tens…, -1 for the first decimal. */
const digitsByPlace = (text: string) => {
  const [whole, decimals = ""] = text.split(",");
  const out = new Map<number, number>();
  const w = whole.replace(/\D/g, "");
  [...w].forEach((d, i) => out.set(w.length - 1 - i, Number(d)));
  [...decimals.replace(/\D/g, "")].forEach((d, i) => out.set(-1 - i, Number(d)));
  return out;
};

// Every character of the figure is a box as wide as itself and one line high, set at the top of the line: the
// figure lies exactly where the plain text would, so nothing moves when the digits stop.
const cell: React.CSSProperties = { display: "inline-block", verticalAlign: "top" };

/**
 * A written figure whose digits roll up into place like an odometer's: each turns through whole rounds of 0–9,
 * the ones on the right more rounds than the ones on the left, and stops on its digit, the leftmost first. Each
 * digit starts from the digit at the same place in `from`. Dots and commas stand still.
 */
const Odometer: React.FC<{ text: string; from: string; frame: number; at: number }> = ({ text, from, frame, at }) => {
  const start = digitsByPlace(from);
  const wholeDigits = text.split(",")[0].replace(/\D/g, "").length;
  const count = text.replace(/\D/g, "").length;
  const stagger = count > 1 ? Math.min(ROLL_STAGGER, ROLL_SPREAD / (count - 1)) : 0;
  let d = -1;
  return (
    <>
      {[...text].map((ch, i) => {
        if (!/\d/.test(ch)) {
          return (
            <span key={i} style={cell}>
              {ch}
            </span>
          );
        }
        d++;
        // Places run 1, 0 before the comma and on to -1, -2 after it.
        const place = wholeDigits - 1 - d;
        const a = start.get(place) ?? 0;
        const steps = (1 + Math.min(3, d)) * 10 + ((Number(ch) - a + 10) % 10);
        const p = a + steps * tween(frame, [at, at + ROLL_FRAMES + d * stagger], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        const base = Math.floor(p);
        // Clipped above and below only: a bold digit may reach a little past its own width.
        return (
          <span key={i} style={{ ...cell, position: "relative", clipPath: "inset(0 -50%)" }}>
            <span style={{ visibility: "hidden" }}>{ch}</span>
            {[base, base + 1].map((n) => {
              // 0 when this digit stands in place, between 0 and 1 while it comes up from below.
              const offset = n - p;
              return (
                <span key={n} style={{ position: "absolute", left: 0, top: `${offset}em`, opacity: 1 - Math.min(1, Math.abs(offset)) * 0.8 }}>
                  {((n % 10) + 10) % 10}
                </span>
              );
            })}
          </span>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- stat: one figure, its digits rolling in as it is said

export const Stat: React.FC<{ value: number; from?: number; scale?: Scale; unit?: string; label: string; at?: string; claim: string }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const at = cue(p.at, 6);
  const year = isYear(p.value, p.unit, p.scale);
  const decimals = decimalsOf(p.value);
  const final = formatFigure(p.value, decimals, year);
  // The digits roll from those of `from` (0 by default) to the figure's; a year simply appears.
  const figure = year ? final : <Odometer text={final} from={formatFigure(p.from ?? 0, decimals, false)} frame={frame} at={at} />;
  const suffix = [p.scale, p.unit].filter(Boolean).join(" ");
  // Sized on the final figure, so the number does not change size while it rolls.
  const size = fitOneLine(`${final}${suffix ? ` ${suffix}` : ""}`, 240, 940, 800);
  const appear = ease(frame, at, 10);
  if (frame < at) return null;
  return (
    <AbsoluteFill>
      <div
        data-box="text"
        data-role="figure"
        style={{
          position: "absolute",
          left: 60,
          right: 60,
          top: 560 - size / 2,
          textAlign: "center",
          whiteSpace: "nowrap",
          fontFamily,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
          color: C.red,
          opacity: appear,
          scale: 0.9 + 0.1 * appear,
        }}
      >
        {figure}
        {suffix ? <span style={{ fontSize: size * 0.42, color: C.ink, marginLeft: size * 0.12 }}>{suffix}</span> : null}
      </div>
      <Title y={760} size={64} p={ease(frame, at + 10, 12)} at={at + 10} color={C.ink} weight={700} path={"label"} mark={mark("label")}>
        {p.label}
      </Title>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- compare: 2–4 figures as bars

/**
 * A bar may also show where the same thing stood before (`was`): a dashed ghost drawn first, which the bar then grows
 * past or falls short of, so the change is seen before it is read. `change` is that change in percent, signed, shown
 * as a green or red pill at the end of the bar's row. Like `value`, both come from the bar's claim (law L-002).
 */
type Bar = { label: string; value: number; was?: number; change?: number; at?: string; claim: string };

const BAR_LEFT = 90;
const BAR_MAX = 640;
const BAR_HEIGHT = 58;
// Frames the ghost stands alone before its bar starts to grow.
const GHOST_LEAD = 12;
// Room kept at the right of a bar's label for its change pill.
const PILL_ROOM = 260;

/** A change in percent as it is read: "+32,5%", "−10,7%". */
const formatChange = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatFigure(Math.abs(n), decimalsOf(n), false)}%`;

export const Compare: React.FC<{ title?: string; unit?: string; scale?: Scale; highlight?: number; wasLabel?: string; bars: Bar[] }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const bars = p.bars.slice(0, 4);
  const max = Math.max(...bars.flatMap((b) => [b.value, b.was ?? 0]), 0) || 1;
  const decimals = Math.max(...bars.map((b) => decimalsOf(b.value)));
  const suffix = [p.scale, p.unit].filter(Boolean).join(" ");
  const top = p.title ? 500 : 420;
  const row = Math.min(190, (1180 - top) / bars.length);
  // The ghosts' label ("năm ngoái") is written once, under the first ghost.
  const labelledGhost = p.wasLabel ? bars.findIndex((b) => b.was !== undefined) : -1;
  // Sibling labels in one size: the size at which the longest of them fits (ADR 0013; was check label-size-even).
  const labelSize = Math.min(...bars.map((b) => fitOneLine(b.label, 46, b.change === undefined ? 900 : 900 - PILL_ROOM, 700)));
  return (
    <AbsoluteFill>
      {p.title ? (
        <Title y={270} size={84} p={ease(frame, 2)} at={2} path={"title"} mark={mark("title")}>
          {p.title}
        </Title>
      ) : null}
      {bars.map((b, i) => {
        const at = cue(b.at, 10 + i * 8);
        const ghost = b.was !== undefined;
        const growAt = ghost ? at + GHOST_LEAD : at;
        const grow = tween(frame, [growAt, growAt + 24], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        const y = top + i * row;
        const hot = p.highlight === i;
        const width = Math.max(8, (b.value / max) * BAR_MAX * grow);
        // Inner width, like the bar's: both have a 4px border around it.
        const ghostWidth = ghost ? Math.max(8, ((b.was ?? 0) / max) * BAR_MAX) : 0;
        const ghostIn = ease(frame, at, 10);
        const wasLabelWidth = i === labelledGhost ? measureText({ text: p.wasLabel ?? "", fontFamily, fontSize: 26, fontWeight: 600 }).width : 0;
        if (frame < at) return null;
        return (
          <React.Fragment key={i}>
            <div data-box="text" data-role="label" data-path={`bars.${i}.label`} style={{ position: "absolute", left: BAR_LEFT, top: y, fontFamily, fontSize: labelSize, fontWeight: 700, color: C.ink, whiteSpace: "nowrap", opacity: ease(frame, at, 8) }}>
              <Marked mark={mark(`bars.${i}.label`)} size={labelSize} stroke={C.red}>
                {b.label}
              </Marked>
            </div>
            {ghost ? (
              // The earlier figure's faint fill, under the bar.
              <div style={{ position: "absolute", left: BAR_LEFT, top: y + 66, width: ghostWidth + 8, height: BAR_HEIGHT + 8, borderRadius: 14, background: C.ink, opacity: 0.1 * ghostIn }} />
            ) : null}
            <div
              data-box="art"
              data-name="bar"
              style={{
                position: "absolute",
                left: BAR_LEFT,
                top: y + 66,
                width,
                height: BAR_HEIGHT,
                borderRadius: 14,
                background: hot ? C.red : C.tan,
                border: `4px solid ${C.ink}`,
                boxShadow: "5px 6px 0 rgba(59,42,29,0.18)",
                opacity: ghost && frame < growAt ? 0 : 1,
              }}
            />
            {ghost ? (
              // Its dashed outline, over the bar, so the earlier level stays in sight once the bar has grown past it.
              <div
                style={{
                  position: "absolute",
                  left: BAR_LEFT,
                  top: y + 66,
                  width: ghostWidth + 8,
                  height: BAR_HEIGHT + 8,
                  boxSizing: "border-box",
                  borderRadius: 14,
                  border: `4px dashed ${C.ink}`,
                  opacity: 0.55 * ghostIn,
                }}
              />
            ) : null}
            {i === labelledGhost ? (
              <div
                data-box="text"
                data-role="label"
                style={{
                  position: "absolute",
                  left: Math.max(BAR_LEFT, BAR_LEFT + ghostWidth + 8 - wasLabelWidth),
                  top: y + 66 + BAR_HEIGHT + 12,
                  fontFamily,
                  fontSize: 26,
                  fontWeight: 600,
                  color: C.ink,
                  whiteSpace: "nowrap",
                  opacity: 0.7 * ghostIn,
                }}
              >
                {p.wasLabel}
              </div>
            ) : null}
            {b.change !== undefined ? <ChangePill change={b.change} y={y} p={pop(frame, growAt + 18)} /> : null}
            <div
              data-box="text"
              data-role="figure"
              style={{
                position: "absolute",
                left: BAR_LEFT + Math.max(width, ghostWidth) + 24,
                top: y + 70,
                fontFamily,
                fontSize: 48,
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
                color: hot ? C.red : C.ink,
                whiteSpace: "nowrap",
                opacity: ease(frame, growAt + 10, 8),
              }}
            >
              {formatFigure(b.value, decimals, false)}
              {suffix ? <span style={{ fontSize: 30, color: C.ink, marginLeft: 8 }}>{suffix}</span> : null}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/** A bar's change in percent, a pill at the right end of its label's line: green when it went up, red when down. */
const ChangePill: React.FC<{ change: number; y: number; p: number }> = ({ change, y, p }) => (
  <div
    data-box="text"
    data-role="label"
    style={{
      position: "absolute",
      right: BAR_LEFT,
      top: y - 6,
      padding: "4px 20px",
      borderRadius: 999,
      background: change < 0 ? C.red : C.green,
      border: `4px solid ${C.ink}`,
      boxShadow: "4px 5px 0 rgba(59,42,29,0.18)",
      fontFamily,
      fontSize: 38,
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      color: C.card,
      whiteSpace: "nowrap",
      opacity: Math.min(1, p * 1.5),
      scale: 0.6 + 0.4 * p,
      transformOrigin: "right center",
    }}
  >
    {formatChange(change)}
  </div>
);
