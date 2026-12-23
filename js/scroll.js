// Scroll metrics for every element marked data-track="name". Used by the 3D stage and by the page UI.
// enter: 0 when the element's top is at the bottom of the screen, 1 when it reaches the top.
// p:     0..1 while the screen travels through the element (for pinned wrappers: the pin progress).
export function createScroll() {
  const els = [...document.querySelectorAll('[data-track]')], box = {};
  let vh = innerHeight;
  function measure() {
    vh = innerHeight; const y = scrollY;
    for (const el of els) { const r = el.getBoundingClientRect(); box[el.dataset.track] = { top: r.top + y, h: r.height }; }
  }
  function read(y, out = {}) {
    for (const k in box) {
      const b = box[k], o = out[k] || (out[k] = {});
      o.enter = Math.min(1, Math.max(0, (y + vh - b.top) / vh));
      o.p = Math.min(1, Math.max(0, (y - b.top) / Math.max(1, b.h - vh)));
      o.top = b.top - y; o.h = b.h;
    }
    return out;
  }
  measure();
  addEventListener('resize', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  return { measure, read, get vh() { return vh; } };
}
