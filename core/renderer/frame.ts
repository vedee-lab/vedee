// The frame every scene is drawn in, and where its content may go. The renderer's own scenes use these numbers
// (written out where they are used); a channel's or project's scene reads them here instead of writing its own.

/** The video frame, in pixels. */
export const FRAME = { width: 1080, height: 1920 } as const;

/**
 * Where a scene's content goes: clear of the chapter label above and of the caption band below (y 1250–1420) and the
 * question pill (y 1470), with 60 px side margins.
 */
export const SAFE_AREA = { left: 60, top: 200, right: 1020, bottom: 1180 } as const;

/** How close a text's letters may come to the frame's edges (the layout check, law L-015). */
export const TEXT_EDGE = 24;
