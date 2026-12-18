// The frame every scene is drawn in, and where its content may go. The renderer's own scenes use these numbers
// (written out where they are used); a channel's or project's scene reads them here instead of writing its own.

/** The video frame, in pixels. */
export const FRAME = { width: 1080, height: 1920 } as const;

/**
 * Where a scene's content goes: clear of the chapter label above and of the caption band below (y 1250–1420) and the
 * question pill (y 1470), with 60 px side margins.
 */
export const SAFE_AREA = { left: 60, top: 200, right: 1020, bottom: 1180 } as const;

/** How close a text's letters may come to the frame's edges (the layout check, law L-005). */
export const TEXT_EDGE = 24;

/**
 * How far a label (a chip) keeps from the frame's sides: 56 on the left, 100 on the right, clear of the buttons the
 * viewing app draws down the right edge (like, comment, share; issue #175: two labels of a video stood 3 to 4% from the
 * edge, under them). A chip is held to this by `Chip` (structural), and a map's names by the same numbers.
 */
export const LABEL_MARGIN = { left: 56, right: 100 } as const;
/** The widest a chip may be between those margins. */
export const LABEL_MAX_WIDTH = FRAME.width - LABEL_MARGIN.left - LABEL_MARGIN.right;
