import { flipIndex, moveTransform, pivotOf } from "./moves.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * An illustration's markup with each data-move part put where it is at `t` seconds: a translate in front of whatever
 * transform the part already has. Markup without a data-move comes back as it is.
 */
export const applyMoves = (inner: string, t: number): string => {
  if (!inner.includes("data-move") && !inner.includes("data-flip")) return inner;
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${inner}</svg>`, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) return inner;
  // A flip group keeps only the frame that is showing; the others are removed, so nothing is drawn faded or hidden.
  Array.from(doc.querySelectorAll("[data-flip]")).forEach((el) => {
    const frames = Array.from(el.children);
    const keep = flipIndex(Number(el.getAttribute("data-flip")), frames.length, t);
    frames.forEach((f, i) => i !== keep && el.removeChild(f));
  });
  Array.from(doc.querySelectorAll("[data-move]")).forEach((el, i) => {
    const move = moveTransform(el.getAttribute("data-move") ?? "", t, i, pivotOf(el.getAttribute("data-pivot")));
    const own = el.getAttribute("transform");
    el.setAttribute("transform", `${move}${own ? ` ${own}` : ""}`);
  });
  return doc.documentElement.innerHTML;
};
