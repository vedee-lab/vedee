// The "misprint" finish (direction.motion.finish): an illustration is printed in two passes, the colour fills and the
// ink outlines, and the fills land a little off the outlines, as in a two-colour print or a risograph. Only plain 2D
// shapes are moved; no filter, no blur, no opacity, so a frame is still a pure function of its number and is drawn in
// one compositor layer (checked by test:render, case "Misprint").

const SVG_NS = "http://www.w3.org/2000/svg";
const SHAPES = new Set(["path", "circle", "ellipse", "rect", "line", "polyline", "polygon"]);

/** How far the fills land off the outlines, in the 400×400 units of an illustration (about 6 px at the usual size). */
export const MISPRINT_SHIFT = { dx: 4, dy: 3 } as const;

/** Removes the named declarations from a style attribute. */
const dropStyle = (el: Element, names: string[]) => {
  const style = el.getAttribute("style");
  if (!style) return;
  const kept = style.split(";").filter((d) => d.trim() && !names.includes(d.split(":")[0].trim()));
  if (kept.length) el.setAttribute("style", kept.join(";"));
  else el.removeAttribute("style");
};

const layer = (doc: Document, keep: "fill" | "stroke"): string => {
  const copy = doc.cloneNode(true) as Document;
  for (const el of Array.from(copy.getElementsByTagName("*"))) {
    if (!SHAPES.has(el.tagName.toLowerCase())) continue;
    if (keep === "fill") {
      dropStyle(el, ["stroke"]);
      el.setAttribute("stroke", "none");
    } else {
      dropStyle(el, ["fill"]);
      el.setAttribute("fill", "none");
    }
  }
  return copy.documentElement.innerHTML;
};

const cache = new Map<string, { fills: string; lines: string } | null>();

/**
 * One illustration's markup as two layers: `fills` with every outline taken off, `lines` with every fill taken off.
 * Null when the markup cannot be read (the drawing is then shown as it is).
 */
export const splitPrint = (inner: string): { fills: string; lines: string } | null => {
  const hit = cache.get(inner);
  if (hit !== undefined) return hit;
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${inner}</svg>`, "image/svg+xml");
  const out = doc.getElementsByTagName("parsererror").length ? null : { fills: layer(doc, "fill"), lines: layer(doc, "stroke") };
  cache.set(inner, out);
  return out;
};
