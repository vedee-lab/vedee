import React from "react";
import { C } from "../theme";
import { mirrorTransform, REFLECT_BAND_HEIGHT, REFLECT_BANDS, reflectionAlpha, rippleShift } from "./motion";

/**
 * Water: a flat blue plane from `waterline` down, and under it the mirror image of `children` (drawn in their own
 * coordinates, handed the strength of the band they are in so each shape thins its own fill-opacity and stroke-opacity:
 * never opacity on a group). The image is cut into bands, each shifted sideways by a small sine, so the surface ripples.
 * `id` names the clip paths and must differ between two Reflections in one picture.
 */
export const Reflection: React.FC<{ id: string; waterline: number; t: number; children: (alpha: number) => React.ReactNode }> = ({ id, waterline, t, children }) => (
  <g>
    <rect x={0} y={waterline} width={1080} height={REFLECT_BANDS * REFLECT_BAND_HEIGHT + 280} fill={C.blue} fillOpacity={0.45} />
    <defs>
      {Array.from({ length: REFLECT_BANDS }, (_, b) => (
        <clipPath key={b} id={`${id}-band-${b}`}>
          <rect x={-200} y={waterline + b * REFLECT_BAND_HEIGHT} width={1500} height={REFLECT_BAND_HEIGHT} />
        </clipPath>
      ))}
    </defs>
    {Array.from({ length: REFLECT_BANDS }, (_, b) => (
      <g key={b} clipPath={`url(#${id}-band-${b})`} transform={`translate(${rippleShift(t, b).toFixed(2)} 0)`}>
        <g transform={mirrorTransform(waterline)}>{children(reflectionAlpha(b, REFLECT_BANDS))}</g>
      </g>
    ))}
    <line x1={0} x2={1080} y1={waterline} y2={waterline} stroke={C.ink} strokeWidth={5} />
  </g>
);
