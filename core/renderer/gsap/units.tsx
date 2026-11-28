import React from "react";
import { gsap } from "./gsap";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { useMarks } from "../marks";
import { formatFigure } from "../scenes/data";
import { textHalo, Title } from "../scenes/parts";
import { C, fontFamily } from "../theme";
import { pop, tween, useScene } from "../timing";

// A unit chart: one mark per unit (13 of 40 shops), coming in from the centre of the grid outwards, then the
// counted ones taking the accent colour. GSAP's utils.distribute gives each unit its start (a pure function of its
// place in the grid); each unit then pops in on the video's feel, like every other element: no GSAP timeline.
// The two figures are held to law L-010 like every figure on screen (check "numbers-from-claims").

export type UnitShape = "dot" | "square" | "person";

const AREA = { left: 80, width: 920, top: 400, height: 640 };
const SPREAD = 30;

const Unit: React.FC<{ shape: UnitShape; size: number; fill: string }> = ({ shape, size, fill }) => {
  const stroke = { stroke: C.ink, strokeWidth: 5 };
  if (shape === "person") {
    // A plain figure, no face (law L-005).
    return (
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx={50} cy={26} r={17} fill={fill} {...stroke} />
        <path d="M18 96 C18 62 32 50 50 50 C68 50 82 62 82 96 Z" fill={fill} {...stroke} />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      {shape === "dot" ? <circle cx={50} cy={50} r={42} fill={fill} {...stroke} /> : <rect x={8} y={8} width={84} height={84} rx={16} fill={fill} {...stroke} />}
    </svg>
  );
};

export const Units: React.FC<{ total: number; value: number; shape?: UnitShape; unit?: string; label: string; at?: string; claim: string }> = (p) => {
  const frame = useCurrentFrame();
  const { cue } = useScene();
  const mark = useMarks();
  const total = Math.max(1, Math.min(100, Math.round(p.total)));
  const value = Math.max(0, Math.min(total, Math.round(p.value)));
  const cols = Math.min(10, Math.ceil(Math.sqrt(total * 1.4)));
  const rows = Math.ceil(total / cols);
  const cell = Math.min(AREA.width / cols, AREA.height / rows);
  const size = cell * 0.78;
  const left = AREA.left + (AREA.width - cell * cols) / 2;
  const start = cue(p.at, 6);
  const order = gsap.utils.distribute({ base: 0, amount: SPREAD, grid: [rows, cols], from: "center" });
  const units = Array.from({ length: total });
  // The counted units turn to the accent once all have arrived.
  const counted = tween(frame, [start + SPREAD + 8, start + SPREAD + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const figure = `${formatFigure(value, 0, false)}/${formatFigure(total, 0, false)}${p.unit ? ` ${p.unit}` : ""}`;
  return (
    <AbsoluteFill>
      <div data-box="text" data-role="figure" style={{ position: "absolute", left: 60, right: 60, top: 250, textAlign: "center", fontFamily, fontWeight: 800, fontSize: 110, color: C.red, opacity: counted, ...textHalo(110) }}>{figure}</div>
      {units.map((_, i) => {
        const s = pop(frame, start + Math.round(order(i, null, units) as number));
        if (s <= 0) return null;
        const hot = i < value;
        return (
          <div key={i} style={{ position: "absolute", left: left + (i % cols) * cell + (cell - size) / 2, top: AREA.top + Math.floor(i / cols) * cell + (cell - size) / 2, scale: s }}>
            <Unit shape={p.shape ?? "dot"} size={size} fill={hot && counted > 0.5 ? C.red : C.tan} />
          </div>
        );
      })}
      <Title y={AREA.top + rows * cell + 30} size={60} p={counted} at={start + SPREAD + 8} color={C.ink} weight={700} path={"label"} mark={mark("label")}>
        {p.label}
      </Title>
    </AbsoluteFill>
  );
};
