import { C, fontFamily } from "../theme";
import type { ArtComponent } from "../types";
import { makeProjection, VietnamShape } from "./VietnamMap";

/** Rice-paddy map icon. */
export const Field: ArtComponent = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale * 4.6})`}>
    <rect x={-34} y={-24} width={68} height={48} rx={5} fill="#7DB36A" stroke="#3E7B4C" strokeWidth={4} />
    <path d="M-34,0 L34,0 M-11,-24 L-11,24 M11,-24 L11,24" stroke="#3E7B4C" strokeWidth={3} />
  </g>
);

/** Vietnam with the Hoàng Sa and Trường Sa archipelagos, ~700×760, centred on its origin. Used as a backdrop. */
export const VietnamBackdrop: ArtComponent = ({ x, y, scale = 1 }) => {
  const proj = makeProjection("vietnam", { x: -350, y: -380, w: 700, h: 760 });
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Law L-001: drawn through VietnamShape, so both archipelagos are always there. */}
      <VietnamShape proj={proj} fill={C.tan} stroke={C.ink} strokeWidth={5} dotRadius={11} labelGap={2.7} labels={{ fontFamily, fontSize: 50, fill: C.ink }} />
    </g>
  );
};
