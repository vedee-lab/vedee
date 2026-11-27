import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { fitOneLine } from "../fit";
import { Marked, useMarks } from "../marks";
import { C, fontFamily } from "../theme";
import { ease, useScene } from "../timing";
import { Title } from "./parts";

// Scenes that show figures. Every figure comes from a fact the editor confirmed and the narration of the scene
// rests on (law L-010, check "numbers-from-claims"); these components only draw what the storyboard gives them.
// Figures are written the Vietnamese way: 1.234,5.

type Scale = "nghìn" | "triệu" | "tỷ";

const decimalsOf = (n: number) => Math.min(2, (String(n).split(".")[1] ?? "").length);
// A bare four-digit whole number between 1000 and 2100 is a year: written without a thousands dot, never counted.
const isYear = (n: number, unit?: string, scale?: Scale) => !unit && !scale && Number.isInteger(n) && n >= 1000 && n <= 2100;

/** A figure as it is read: "1.234,5", "1913", "1,2 triệu". */
export const formatFigure = (n: number, decimals: number, year: boolean) =>
  year ? String(Math.round(n)) : new Intl.NumberFormat("vi-VN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);

const COUNT_FRAMES = 36;

// ---------------------------------------------------------------- stat: one figure, counted up as it is said

export const Stat: React.FC<{ value: number; from?: number; scale?: Scale; unit?: string; label: string; at?: string; claim: string }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const at = cue(p.at, 6);
  const year = isYear(p.value, p.unit, p.scale);
  const decimals = decimalsOf(p.value);
  // Counts from `from` (0 by default) to the figure; a year simply appears.
  const t = interpolate(frame, [at, at + COUNT_FRAMES], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const shown = year ? p.value : (p.from ?? 0) + ((p.value - (p.from ?? 0)) * t);
  const figure = formatFigure(shown, decimals, year);
  const final = formatFigure(p.value, decimals, year);
  const suffix = [p.scale, p.unit].filter(Boolean).join(" ");
  // Sized on the final figure, so the number does not change size while it counts.
  const size = fitOneLine(`${final}${suffix ? ` ${suffix}` : ""}`, 240, 940, 800);
  const appear = ease(frame, at, 10);
  if (frame < at) return null;
  return (
    <AbsoluteFill>
      <div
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
      <Title y={760} size={64} p={ease(frame, at + 10, 12)} at={at + 10} color={C.ink} weight={700} mark={mark("label")}>
        {p.label}
      </Title>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- compare: 2–4 figures as bars

type Bar = { label: string; value: number; at?: string; claim: string };

const BAR_LEFT = 90;
const BAR_MAX = 640;

export const Compare: React.FC<{ title?: string; unit?: string; scale?: Scale; highlight?: number; bars: Bar[] }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const bars = p.bars.slice(0, 4);
  const max = Math.max(...bars.map((b) => b.value), 0) || 1;
  const decimals = Math.max(...bars.map((b) => decimalsOf(b.value)));
  const suffix = [p.scale, p.unit].filter(Boolean).join(" ");
  const top = p.title ? 500 : 420;
  const row = Math.min(190, (1180 - top) / bars.length);
  return (
    <AbsoluteFill>
      {p.title ? (
        <Title y={270} size={84} p={ease(frame, 2)} at={2} mark={mark("title")}>
          {p.title}
        </Title>
      ) : null}
      {bars.map((b, i) => {
        const at = cue(b.at, 10 + i * 8);
        const grow = interpolate(frame, [at, at + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
        const y = top + i * row;
        const hot = p.highlight === i;
        const labelSize = fitOneLine(b.label, 46, 900, 700);
        if (frame < at) return null;
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: BAR_LEFT, top: y, fontFamily, fontSize: labelSize, fontWeight: 700, color: C.ink, whiteSpace: "nowrap", opacity: ease(frame, at, 8) }}>
              <Marked mark={mark(`bars.${i}.label`)} size={labelSize} stroke={C.red}>
                {b.label}
              </Marked>
            </div>
            <div
              style={{
                position: "absolute",
                left: BAR_LEFT,
                top: y + 66,
                width: Math.max(8, (b.value / max) * BAR_MAX * grow),
                height: 58,
                borderRadius: 14,
                background: hot ? C.red : C.tan,
                border: `4px solid ${C.ink}`,
                boxShadow: "5px 6px 0 rgba(59,42,29,0.18)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: BAR_LEFT + Math.max(8, (b.value / max) * BAR_MAX * grow) + 24,
                top: y + 70,
                fontFamily,
                fontSize: 48,
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
                color: hot ? C.red : C.ink,
                whiteSpace: "nowrap",
                opacity: ease(frame, at + 10, 8),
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
