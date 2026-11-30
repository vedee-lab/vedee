// Sibling labels are set in one size (owner's decision 30/11/2026, ADR 0013 item 3: was check "label-size-even" in the
// layout check, law L-005). Scenes size a group of sibling chips together (siblingSize in chrome.tsx), so one long label
// shrinks its siblings with it instead of leaving them looking louder. This is the rule that says which labels are
// siblings, shared by the renderer's render test (core/tests/render-determinism.mjs reads the drawn sizes) and the node
// tests. Plain JavaScript so that Node and the Remotion bundle run the same code; types are in siblings.d.mts.

/**
 * The group a label belongs to, from its path in the scene's props, with the side and the index taken out: "left.tag"
 * and "right.tag" are group "tag", "items.2.label" is "items.label", a journey's "from.label" and "to.label" are "label".
 * A label with no path is a fixed decoration of the scene (the "VS" chip), set in a size of its own: group "".
 */
export const labelGroup = (path) => (path ? path.split(".").filter((seg) => !/^(left|right|from|to|\d+)$/.test(seg)).join(".") : "");

/**
 * Sibling labels drawn in different sizes: for each group of two or more labels with a path, the smallest and the
 * largest when they differ by more than `epsilon` px. `labels` are { path, text, size } with `size` the font size.
 */
export const unevenSiblings = (labels, epsilon = 0.5) => {
  const groups = new Map();
  for (const l of labels) if (l.path) groups.set(labelGroup(l.path), [...(groups.get(labelGroup(l.path)) ?? []), l]);
  const out = [];
  for (const [group, ls] of groups) {
    if (ls.length < 2) continue;
    const small = ls.reduce((a, b) => (b.size < a.size ? b : a));
    const big = ls.reduce((a, b) => (b.size > a.size ? b : a));
    if (big.size - small.size > epsilon) out.push({ group, small, big });
  }
  return out;
};
