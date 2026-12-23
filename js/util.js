// Small maths and easing helpers (no dependencies). Used by the page UI and by the 3D intro.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** progress of x inside [a,b], clamped to 0..1 */
export const range = (x, a, b) => clamp((x - a) / (b - a));
export const smooth = t => t * t * (3 - 2 * t);

/** CSS-style cubic-bezier(x1,y1,x2,y2) as a function */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const fx = t => ((ax * t + bx) * t + cx) * t, fy = t => ((ay * t + by) * t + cy) * t;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(d) < 1e-6) break; t -= (fx(t) - x) / d; }
    return fy(clamp(t));
  };
}
/** the house easing: cubic-bezier(.2,0,0,1) (same as --ease in CSS) */
export const ease = bezier(.2, 0, 0, 1);
export const easeInOut = bezier(.65, 0, .35, 1);
export const backOut = t => { const c = 1.5; t = clamp(t) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
