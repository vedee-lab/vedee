import { moveTransform, pivotOf } from "./moves.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * An illustration's markup with each data-move part put where it is at `t` seconds: a translate in front of whatever
 * transform the part already has. Markup without a data-move comes back as it is.
 */
export const applyMoves = (inner: string, t: number): string => {
  if (!inner.includes("data-move")) return inner;
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${inner}</svg>`, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) return inner;
  Array.from(doc.querySelectorAll("[data-move]")).forEach((el, i) => {
    const move = moveTransform(el.getAttribute("data-move") ?? "", t, i, pivotOf(el.getAttribute("data-pivot")));
    const own = el.getAttribute("transform");
    el.setAttribute("transform", `${move}${own ? ` ${own}` : ""}`);
  });
  return doc.documentElement.innerHTML;
};
