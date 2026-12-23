// Shared by every demo site. Adds class "embed" when the demo runs inside the main page (?embed=1),
// and turns every [data-demo-action] button into a harmless "this is a demo" message.
(function () {
  var fade = null; // the browser's page fade. After a flight it holds the last picture (demo.css) until land() ends it
  ['pageswap', 'pagereveal'].forEach(function (n) { addEventListener(n, function (e) { var v = e.viewTransition; if (v) { v.ready.catch(function () { }); v.finished.catch(function () { }); if (n === 'pagereveal') fade = v; } }); }); // the browser may skip the page fade (window size changed): no error for that
  var d = document.documentElement;
  if (/[?&]embed=1/.test(location.search)) d.classList.add('embed');
  try { if (sessionStorage.getItem('landed')) { var L = JSON.parse(sessionStorage.getItem('landed')); sessionStorage.removeItem('landed'); d.classList.add('landed'); if (L.src) land(L); } } catch (e) { } // arrived by the 3D flight: the first screen is already on view
  // The last picture of the flight stays on top until the page under it is ready. Every [data-land] part then starts at the place and size
  // it has in that picture and settles into its real place, so nothing is ever seen twice or jumps.
  function land(L) {
    var img = new Image(), hold = document.createElement('div'), done = false; img.src = L.src; img.alt = ''; hold.className = 'landing'; img.decoding = 'sync'; img.style.cssText = 'left:' + L.x + 'px;width:' + L.pw * L.k + 'px'; hold.appendChild(img); d.appendChild(hold);
    function go() {
      if (done) return; done = true; if (fade) fade.skipTransition();
      [].forEach.call(document.querySelectorAll('[data-land]'), function (e, i) {
        var b = L.boxes[i]; if (!b || !e.animate) return;
        var r = e.getBoundingClientRect(), c = getComputedStyle(e), box = e.dataset.land === 'box', mid = box || c.textAlign === 'center';
        var k = L.k * (box ? b[2] / r.width : b[3] / parseFloat(c.fontSize)), x = L.x + (b[0] + (mid ? b[2] / 2 : b[2])) * L.k - r.width * k * (mid ? .5 : 1), y = b[1] * L.k;
        e.animate([{ transformOrigin: '0 0', transform: 'translate(' + (x - r.left) + 'px,' + (y - r.top) + 'px) scale(' + k + ')' }, { transformOrigin: '0 0', transform: 'none' }], { duration: 560, delay: 200, fill: 'backwards', easing: 'cubic-bezier(.4,0,.1,1)' });
      });
      img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(function () { hold.remove(); }, function () { hold.remove(); });
    }
    var ready = function () { Promise.all([document.fonts.ready, img.decode().catch(function () { })]).then(function () { requestAnimationFrame(function () { requestAnimationFrame(go); }); }); setTimeout(go, 900); };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ready) : ready();
  }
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
