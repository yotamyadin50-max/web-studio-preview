// Shared by every demo site. Adds class "embed" when the demo runs inside the main page (?embed=1),
// and turns every [data-demo-action] button into a harmless "this is a demo" message.
(function () {
  var d = document.documentElement;
  if (/[?&]embed=1/.test(location.search)) d.classList.add('embed');
  d.classList.add('js');
  // Inside the main page the wheel is applied by hand: the browser does not always scroll a scaled iframe by itself.
  if (d.classList.contains('embed')) addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.target.closest('dialog')) return;
    var el = document.scrollingElement, dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1), before = el.scrollTop;
    if ((dy < 0 && before <= 0) || (dy > 0 && before >= el.scrollHeight - innerHeight - 1)) return;
    e.preventDefault(); scrollBy({ top: dy, behavior: 'instant' });
  }, { passive: false });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-demo-action]'); if (!b) return;
    e.preventDefault();
    var out = document.getElementById(b.getAttribute('data-demo-action')) || b.nextElementSibling;
    if (out) { out.hidden = false; out.setAttribute('role', 'status'); }
  });
})();
// Scroll reveal for [data-r] (adds class "in"). CSS hides them only when motion is allowed.
document.addEventListener('DOMContentLoaded', function () {
  var els = [].slice.call(document.querySelectorAll('[data-r]'));
  if (!('IntersectionObserver' in window)) return els.forEach(function (e) { e.classList.add('in'); });
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .15 });
  els.forEach(function (e) { io.observe(e); });
});
