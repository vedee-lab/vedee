import React from "react";
import { AbsoluteFill } from "remotion";
import { Art, listBackdrops, listProjectArt } from "./registry";
import { Backdrop, Background } from "./stage";
import { C, fontFamily } from "./theme";

// A contact sheet of everything drawn for one project, on the project's real background and in its real
// colours. It is what the director looks at to accept or return the illustrators' work.

export const SHEET_COLS = 4;
const CELL = 400;
const LABEL = 56;
const BACKDROP_W = 400;
const BACKDROP_H = 711;

export const sheetSize = () => {
  const rows = Math.ceil(listProjectArt().length / SHEET_COLS);
  const backdropRows = listBackdrops().length ? 1 : 0;
  return { width: SHEET_COLS * CELL, height: Math.max(CELL, rows * (CELL + LABEL) + backdropRows * (BACKDROP_H + LABEL) + 20) };
};

const Label: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: CELL, textAlign: "center", fontFamily, fontSize: 24, fontWeight: 600, color: C.ink }}>{children}</div>
);

export const ArtSheet: React.FC = () => {
  const names = listProjectArt();
  const backdrops = listBackdrops();
  const { width, height } = sheetSize();
  const rows = Math.ceil(names.length / SHEET_COLS);
  const top = rows * (CELL + LABEL);
  return (
    <AbsoluteFill>
      <Background />
      <svg viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", inset: 0 }}>
        {names.map((name, i) => (
          <Art key={name} name={name} x={(i % SHEET_COLS) * CELL + CELL / 2} y={Math.floor(i / SHEET_COLS) * (CELL + LABEL) + CELL / 2} scale={0.9} />
        ))}
      </svg>
      {names.map((name, i) => (
        <Label key={name} x={(i % SHEET_COLS) * CELL} y={Math.floor(i / SHEET_COLS) * (CELL + LABEL) + CELL - 6}>
          {name}
        </Label>
      ))}
      {backdrops.map((name, i) => (
        <React.Fragment key={name}>
          <div style={{ position: "absolute", left: i * CELL + 10, top: top + 10, width: BACKDROP_W - 20, height: BACKDROP_H - 20, overflow: "hidden", outline: `2px solid ${C.ink}` }}>
            <div style={{ width: 1080, height: 1920, transform: `scale(${(BACKDROP_W - 20) / 1080})`, transformOrigin: "0 0" }}>
              <Backdrop name={name} absFrame={0} />
            </div>
          </div>
          <Label x={i * CELL} y={top + BACKDROP_H - 4}>
            {name}
          </Label>
        </React.Fragment>
      ))}
    </AbsoluteFill>
  );
};
