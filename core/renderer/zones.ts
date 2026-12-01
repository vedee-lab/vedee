import React, { useContext } from "react";

// Where a scene's texts are, so that decoration drawn over the scene keeps off them (law L-005;
// 28/11/2026: sparkles over the stamp "2011"). Each text registers its box while the scene renders; the effects,
// rendered after the scene in the same pass (Video.tsx), read the boxes and place their pieces elsewhere. The boxes
// are estimates on the generous side, in the scene's own coordinates (inside the camera, like the effects).

export type Zone = { left: number; top: number; right: number; bottom: number; /** Not on screen yet: decoration keeps off it, illustrations are not cut for it. */ later?: boolean; /** Room kept clear of illustrations around the box, as well as the box itself. */ margin?: number; /** An opaque card (a label): it hides whatever is under it, so illustrations are not cut for it. */ card?: boolean };

/** The boxes of one scene's texts for the frame being drawn: a new list per scene and frame. */
export const TextZonesContext = React.createContext<Zone[] | null>(null);

/** Registers a text's box (centre, width, height) with the scene being drawn. */
export const useTextZone = () => {
  const zones = useContext(TextZonesContext);
  return (cx: number, cy: number, w: number, h: number, later = false, margin = 0, card = false) => {
    zones?.push({ left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2, ...(later ? { later: true } : {}), ...(margin ? { margin } : {}), ...(card ? { card: true } : {}) });
  };
};

/** Whether a point, with `margin` around it, touches any of the boxes. */
export const inZones = (zones: readonly Zone[], x: number, y: number, margin: number) =>
  zones.some((z) => x + margin > z.left && x - margin < z.right && y + margin > z.top && y - margin < z.bottom);

/** A clearing a title asks for: the box in the scene's coordinates and how much of it is shown (0 to 1). */
export type Clearing = {
  left: number;
  top: number;
  width: number;
  height: number;
  shown: number;
} & (
  | {
      /** An ellipse (the map, vietnam/MapScene.tsx): where its solid part ends, as a share (0 to 1) of the way from the centre to its edge. */
      solid: number;
    }
  | {
      /** A box that fades in from its left and right edges over this many px, solid inside (a title, #173). */
      fadeX: number;
      /** The same from its top and bottom edges. */
      fadeY: number;
    }
);

/**
 * The titles' clearings for the frame being drawn. A title only registers its clearing here; the scene wrapper draws
 * them (Video.tsx) under the scene's pictures and lined up with the stage, which a title inside the camera cannot do.
 */
export const ClearingsContext = React.createContext<Clearing[] | null>(null);

// Illustrations keep out of the texts and out of the caption band, by construction (laws L-004 and L-005; cà phê
// trứng c01-s1 and c07-s1: the steam of a cup drawn over a label and into the captions). Every illustration is drawn
// through the clip below, whatever it contains, so no illustrator's decoration can reach them.

/** The id of the clip path the scene's illustrations are drawn through (see ArtClip in Video.tsx), or null. */
export const ArtClipContext = React.createContext<string | null>(null);
/** The same for decoration drawn over the scene (steam): it is also kept off the labels' cards, which cover art. */
export const FxClipContext = React.createContext<string | null>(null);

/** The caption band: the stage's masks (stage.tsx) are fully clear from 1190 to 1610. */
const CAPTION_BAND: Zone = { left: -4000, top: 1190, right: 5000, bottom: 1610 };
const REACH = 3000;

/** The rectangles of the plane (a wide frame around the scene) that no zone and no part of the caption band covers. */
export const freeRects = (zones: readonly Zone[], forArt = false): Zone[] => {
  const blocked = [
    ...zones.filter((z) => !z.later && !(forArt && z.card)).map((z) => (z.margin ? { left: z.left - z.margin, top: z.top - z.margin, right: z.right + z.margin, bottom: z.bottom + z.margin } : z)),
    CAPTION_BAND,
  ];
  const ys = [...new Set([-REACH, REACH, ...blocked.flatMap((z) => [z.top, z.bottom])])].filter((y) => y >= -REACH && y <= REACH).sort((a, b) => a - b);
  const out: Zone[] = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const [top, bottom] = [ys[i], ys[i + 1]];
    const spans = blocked.filter((z) => z.top <= top && z.bottom >= bottom).map((z) => [z.left, z.right]).sort((a, b) => a[0] - b[0]);
    let x = -REACH;
    for (const [l, r] of spans) {
      if (l > x) out.push({ left: x, top, right: l, bottom });
      x = Math.max(x, r);
    }
    if (x < REACH) out.push({ left: x, top, right: REACH, bottom });
  }
  return out;
};
