export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export function clampToCircle(cx, cy, px, py, maxR) {
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  if (d <= maxR || d === 0) return { x: px, y: py };
  const k = maxR / d;
  return { x: cx + dx * k, y: cy + dy * k };
}

export const lerp = (a, b, t) => a + (b - a) * t;