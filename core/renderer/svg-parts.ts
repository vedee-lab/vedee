import { getBoundingBox } from "@remotion/paths";
import type { Box } from "./callout-place";

// Where the named parts of an illustration are, worked out once when the illustration is registered, from its SVG
// data alone (no measuring in the page, so a frame stays a function of its number). An illustrator tags an element
// with data-part="<name>"; its box is the box of the shapes inside it, with every transform on the way applied, in the
// 400×400 box the illustration is shown in (centred on its origin). One source for the renderer and the checks.
// A part with a transform that cannot be worked out exactly is left out (never guessed): its label keeps its slot.

type M = [number, number, number, number, number, number];
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/** A transform attribute as a matrix; null when it uses something this does not know. */
const parseTransform = (t: string | null): M | null => {
  if (!t) return ID;
  let m = ID;
  const re = /(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g;
  let rest = t;
  for (const g of t.matchAll(re)) {
    rest = rest.replace(g[0], "");
    const n = g[2].trim().split(/[\s,]+/).map(Number);
    if (n.some(Number.isNaN)) return null;
    let x: M;
    if (g[1] === "translate") x = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0];
    else if (g[1] === "scale") x = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
    else if (g[1] === "matrix") x = n.length === 6 ? (n as M) : ID;
    else {
      const a = ((n[0] ?? 0) * Math.PI) / 180, [cx, cy] = [n[1] ?? 0, n[2] ?? 0];
      const r: M = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
      x = mul(mul([1, 0, 0, 1, cx, cy], r), [1, 0, 0, 1, -cx, -cy]);
    }
    m = mul(m, x);
  }
  return rest.trim() ? null : m;
};

const num = (el: Element, a: string) => Number(el.getAttribute(a) ?? 0);

/** The corners of a shape's own box (no transform), or null when it has none or cannot be worked out. */
const shapeBox = (el: Element): Box | null => {
  const b = rawBox(el);
  return b && [b.left, b.top, b.right, b.bottom].every(Number.isFinite) ? b : null; // "10px", a missing number: not guessed
};
const rawBox = (el: Element): Box | null => {
  const tag = el.tagName.toLowerCase();
  if (tag === "rect") return { left: num(el, "x"), top: num(el, "y"), right: num(el, "x") + num(el, "width"), bottom: num(el, "y") + num(el, "height") };
  if (tag === "circle") return { left: num(el, "cx") - num(el, "r"), top: num(el, "cy") - num(el, "r"), right: num(el, "cx") + num(el, "r"), bottom: num(el, "cy") + num(el, "r") };
  if (tag === "ellipse") return { left: num(el, "cx") - num(el, "rx"), top: num(el, "cy") - num(el, "ry"), right: num(el, "cx") + num(el, "rx"), bottom: num(el, "cy") + num(el, "ry") };
  if (tag === "line") return { left: Math.min(num(el, "x1"), num(el, "x2")), top: Math.min(num(el, "y1"), num(el, "y2")), right: Math.max(num(el, "x1"), num(el, "x2")), bottom: Math.max(num(el, "y1"), num(el, "y2")) };
  if (tag === "polygon" || tag === "polyline") {
    const v = (el.getAttribute("points") ?? "").trim().split(/[\s,]+/).map(Number);
    if (v.length < 2 || v.some(Number.isNaN)) return null;
    const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2 === 1);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }
  if (tag === "path") {
    try {
      const b = getBoundingBox(el.getAttribute("d") ?? "");
      return { left: b.x1, top: b.y1, right: b.x2, bottom: b.y2 };
    } catch {
      return null;
    }
  }
  return null;
};

const SHAPES = "rect,circle,ellipse,line,polygon,polyline,path";
const union = (a: Box | null, b: Box) => (a ? { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) } : b);

/** The matrix from a node up to the root's content (its ancestors' transforms), or null when one cannot be worked out. */
const upTo = (el: Element, root: Element): M | null => {
  let m = ID;
  for (let n: Element | null = el; n && n !== root; n = n.parentElement) {
    const t = parseTransform(n.getAttribute("transform"));
    if (!t) return null;
    m = mul(t, m);
  }
  return m;
};

export type ArtParts = { parts: Record<string, Box>; picture: Box };

/** The boxes of an illustration's tagged parts and of the whole drawing; null when it has no tagged part. */
export const partBoxesOf = (viewBox: string, inner: string): ArtParts | null => {
  if (!inner.includes("data-part")) return null;
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`, "image/svg+xml");
  const root = doc.documentElement;
  if (root.getElementsByTagName("parsererror").length) return null;
  const [vx, vy, vw, vh] = viewBox.trim().split(/[\s,]+/).map(Number);
  const k = Math.min(400 / vw, 400 / vh);
  const boxOf = (shapes: Element[]): Box | null => {
    let out: Box | null = null;
    for (const el of shapes) {
      const b = shapeBox(el), m = upTo(el, root);
      if (!b || !m) return null; // one shape that cannot be worked out exactly leaves the whole box out
      for (const [px, py] of [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]]) {
        const x = (m[0] * px + m[2] * py + m[4] - vx - vw / 2) * k;
        const y = (m[1] * px + m[3] * py + m[5] - vy - vh / 2) * k;
        out = union(out, { left: x, top: y, right: x, bottom: y });
      }
    }
    return out;
  };
  // The whole drawing's box: when a shape in it cannot be worked out, the whole 400×400 box stands for it (labels then
  // go outside all of it), so one odd shape elsewhere does not take every part's label with it.
  const picture = boxOf([...root.querySelectorAll(SHAPES)]) ?? { left: -200, top: -200, right: 200, bottom: 200 };
  const parts: Record<string, Box> = {};
  for (const el of root.querySelectorAll("[data-part]")) {
    const name = el.getAttribute("data-part") ?? "";
    const shapes = el.matches(SHAPES) ? [el] : [...el.querySelectorAll(SHAPES)];
    const box = boxOf(shapes);
    if (box) parts[name] = parts[name] ? union(parts[name], box) : box;
  }
  return Object.keys(parts).length ? { parts, picture } : null;
};
