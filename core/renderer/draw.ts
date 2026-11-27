import { evolvePath, getLength } from "@remotion/paths";

// Drawing an illustration on as it appears: its outlines are traced stroke by stroke (evolvePath from
// @remotion/paths), and each shape's fill comes in once its outline is half drawn. Only an illustrator's SVG art is
// drawn on, never the channel's own code-drawn art: the country's shape must never be seen without its
// archipelagos (law L-001), not even for a few frames.

const SVG_NS = "http://www.w3.org/2000/svg";
const SHAPES = "path, circle, ellipse, rect, line, polyline, polygon";
const num = (el: Element, name: string) => Number(el.getAttribute(name) ?? 0);

/** The outline of a basic shape as path data, so its length can be measured and traced the same way. */
const outlineOf = (el: Element): string | null => {
  switch (el.tagName.toLowerCase()) {
    case "path":
      return el.getAttribute("d");
    case "circle":
    case "ellipse": {
      const [cx, cy] = [num(el, "cx"), num(el, "cy")];
      const rx = el.hasAttribute("r") ? num(el, "r") : num(el, "rx");
      const ry = el.hasAttribute("r") ? num(el, "r") : num(el, "ry");
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`;
    }
    case "rect": {
      const [x, y, w, h] = [num(el, "x"), num(el, "y"), num(el, "width"), num(el, "height")];
      return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
    }
    case "line":
      return `M ${num(el, "x1")} ${num(el, "y1")} L ${num(el, "x2")} ${num(el, "y2")}`;
    case "polyline":
    case "polygon": {
      const pts = (el.getAttribute("points") ?? "").trim().split(/[\s,]+/).map(Number);
      if (pts.length < 4 || pts.some(Number.isNaN)) return null;
      const d = `M ${pts[0]} ${pts[1]} ${pts.slice(2).join(" ")}`.replace(/^M (\S+) (\S+) /, "M $1 $2 L ");
      return el.tagName.toLowerCase() === "polygon" ? `${d} Z` : d;
    }
    default:
      return null;
  }
};

/** A presentation property as it applies to an element: its own attribute or style, else its nearest group's. */
const inherited = (el: Element, name: string): string | null => {
  for (let node: Element | null = el; node && node.tagName.toLowerCase() !== "svg"; node = node.parentElement) {
    const fromStyle = node.getAttribute("style")?.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`))?.[1]?.trim();
    const value = fromStyle ?? node.getAttribute(name);
    if (value !== null) return value;
  }
  return null;
};

type Part = { el: Element; outline: string | null; stroked: boolean; fillOpacity: number };

/**
 * Prepares one illustration's markup for drawing on. Returns the markup at a given progress (0 = nothing drawn,
 * 1 = the illustration exactly as it was given). Pure: the same progress always gives the same markup.
 */
export const prepareDrawing = (inner: string): ((progress: number) => string) => {
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${inner}</svg>`, "image/svg+xml");
  const root = doc.documentElement;
  if (root.getElementsByTagName("parsererror").length) return () => inner;
  const parts: Part[] = [...root.querySelectorAll(SHAPES)].map((el) => {
    let outline = outlineOf(el);
    try {
      if (outline && !(getLength(outline) > 0)) outline = null;
    } catch {
      outline = null;
    }
    const stroke = inherited(el, "stroke");
    return {
      el,
      outline,
      stroked: Boolean(outline) && stroke !== null && stroke !== "none" && inherited(el, "stroke-width") !== "0",
      fillOpacity: Number(el.getAttribute("fill-opacity") ?? 1),
    };
  });
  const n = parts.length;
  return (progress) => {
    if (progress >= 1 || n === 0) return inner;
    // Shapes start one after another over the first 60%, each taking 40% of the drawing.
    for (const [i, part] of parts.entries()) {
      const t = Math.min(1, Math.max(0, (progress - (i / n) * 0.6) / 0.4));
      const fill = part.stroked ? Math.min(1, Math.max(0, (t - 0.5) / 0.5)) : t;
      part.el.setAttribute("fill-opacity", String(part.fillOpacity * fill));
      if (part.stroked && part.outline) {
        const { strokeDasharray, strokeDashoffset } = evolvePath(t, part.outline);
        part.el.setAttribute("stroke-dasharray", strokeDasharray);
        part.el.setAttribute("stroke-dashoffset", String(strokeDashoffset));
      }
    }
    return root.innerHTML;
  };
};
