import React, { useContext } from "react";

// Where a scene's texts are, so that decoration drawn over the scene keeps off them (law L-015; bánh mì c06-s2,
// 28/11/2026: sparkles over the stamp "2011"). Each text registers its box while the scene renders; the effects,
// rendered after the scene in the same pass (Video.tsx), read the boxes and place their pieces elsewhere. The boxes
// are estimates on the generous side, in the scene's own coordinates (inside the camera, like the effects).

export type Zone = { left: number; top: number; right: number; bottom: number };

/** The boxes of one scene's texts for the frame being drawn: a new list per scene and frame. */
export const TextZonesContext = React.createContext<Zone[] | null>(null);

/** Registers a text's box (centre, width, height) with the scene being drawn. */
export const useTextZone = () => {
  const zones = useContext(TextZonesContext);
  return (cx: number, cy: number, w: number, h: number) => {
    zones?.push({ left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 });
  };
};

/** Whether a point, with `margin` around it, touches any of the boxes. */
export const inZones = (zones: readonly Zone[], x: number, y: number, margin: number) =>
  zones.some((z) => x + margin > z.left && x - margin < z.right && y + margin > z.top && y - margin < z.bottom);
