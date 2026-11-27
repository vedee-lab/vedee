// Chrome draws an SVG element with opacity that sits inside another element with opacity on separate compositor
// layers, and a frame drawn that way does not always come out the same: neighbouring pixels (the question pill's
// border, 2026-11-ca-phe-trung, 27/11/2026) changed from one render to the next. So no illustration keeps an
// opacity inside another. The scenes fade whole drawings with CSS opacity on their <svg> (Svg in scenes/parts.tsx),
// which Chrome does not separate; inside an illustration, nested opacities are flattened here once, when the
// illustration is registered.

const SVG_NS = "http://www.w3.org/2000/svg";
// Shapes, whose opacity can be carried by their fill and stroke instead.
const SHAPES = new Set(["path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text"]);

const opacityOf = (el: Element): number => {
  const fromStyle = el.getAttribute("style")?.match(/(?:^|;)\s*opacity\s*:\s*([^;]+)/)?.[1];
  const value = Number.parseFloat(fromStyle ?? el.getAttribute("opacity") ?? "1");
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
};

const clearOpacity = (el: Element) => {
  el.removeAttribute("opacity");
  const style = el.getAttribute("style");
  if (style) el.setAttribute("style", style.replace(/(?:^|;)\s*opacity\s*:\s*[^;]+/g, "").replace(/^;\s*/, ""));
};

/** A presentation property as it applies to an element: its own attribute or style, else its nearest group's. */
const inherited = (el: Element, name: string): string | null => {
  for (let node: Element | null = el; node && node.parentElement; node = node.parentElement) {
    const fromStyle = node.getAttribute("style")?.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`))?.[1]?.trim();
    const value = fromStyle ?? node.getAttribute(name);
    if (value !== null) return value;
  }
  return null;
};

const scale = (el: Element, name: "fill-opacity" | "stroke-opacity", by: number) => {
  const current = Number.parseFloat(inherited(el, name) ?? "1");
  el.setAttribute(name, String((Number.isFinite(current) ? current : 1) * by));
};

/**
 * Moves an opacity that sits inside another one down to where it no longer nests: a group's onto its children, a
 * shape's onto its fill and stroke. Shapes that overlap inside such a group, or a shape with both a fill and a
 * stroke, then show through each other a little more than before; an illustration without nested opacities comes
 * back unchanged.
 */
export const flattenNestedOpacity = (inner: string): string => {
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${inner}</svg>`, "image/svg+xml");
  const root = doc.documentElement;
  if (root.getElementsByTagName("parsererror").length) return inner;
  let changed = false;
  const walk = (el: Element, inside: boolean) => {
    const own = opacityOf(el);
    const tag = el.tagName.toLowerCase();
    // An image or a <use> has neither a paint nor children of its own to take its opacity; it keeps it.
    if (inside && own < 1 && (SHAPES.has(tag) || el.children.length > 0)) {
      changed = true;
      clearOpacity(el);
      if (SHAPES.has(tag)) {
        scale(el, "fill-opacity", own);
        scale(el, "stroke-opacity", own);
      } else {
        for (const child of el.children) {
          const value = opacityOf(child) * own;
          clearOpacity(child);
          child.setAttribute("opacity", String(value));
        }
      }
    }
    for (const child of el.children) walk(child, inside || own < 1);
  };
  for (const child of root.children) walk(child, false);
  return changed ? root.innerHTML : inner;
};
