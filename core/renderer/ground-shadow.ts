/**
 * The flat shadow under a picture standing still, from the box it draws (not the square it is drawn in): centred under
 * it, its centre at most a quarter of the picture's height below the picture's bottom (10 px for most), as wide as half
 * the picture. A spot scene's shadow at a fixed place stood far below a small dipping bowl drawn in the middle of its
 * square (#173); from the drawn box it stays at the picture's foot whatever its size.
 */
export const groundShadow = (box: { left: number; top: number; right: number; bottom: number }) => {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const rx = Math.max(6, w * 0.5);
  return { cx: (box.left + box.right) / 2, cy: box.bottom + Math.min(10, h * 0.25), rx, ry: Math.max(3, rx * 0.075) };
};
