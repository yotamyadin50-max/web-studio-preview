// Page behaviour. Every feature is a small function below and is started at the bottom.
// The page is complete without this file (JS off): text, links, details and demo links all work.
import { createScroll } from './scroll.js';
import { range, clamp } from './util.js';

const S = window.SITE || {}, root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
let paused = false;
const calm = () => reduce.matches || paused;

/** mail buttons and visible addresses, from config.js */
function mail() {
  const enc = encodeURIComponent, page = document.body.dataset.page;
  const href = `mailto:${S.email}?subject=${enc(page === 'doc' ? S.a11ySubject : S.mailSubject)}&body=${enc(page === 'doc' ? S.a11yBody : S.mailBody)}`;
  $$('[data-mail]').forEach(a => a.href = href);
  $$('[data-email]').forEach(b => b.textContent = S.email);
}

/** header becomes solid after the first screen; mobile bar shows after the hero and hides at the contact block */
function chrome() {
  const header = $('.site-header'), contact = $('#contact'), hero = $('.hero, .doc-hero');
  let barOn = false;
  const on = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    header.classList.toggle('is-solid', y > 24);
    root.style.setProperty('--scroll', max > 0 ? (y / max).toFixed(4) : 0);
    if (!contact || !hero) return;
    const want = y > hero.offsetHeight * .7 && contact.getBoundingClientRect().top > innerHeight * .75 && !document.activeElement.closest('details');
    if (want !== barOn) { barOn = want; root.classList.toggle('bar-on', want); }
  };
  addEventListener('scroll', on, { passive: true }); on();
  // current section in the menu
  const links = $$('.site-nav a');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => (a.hash === '#' + e.target.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); }), { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach(s => io.observe(s));
  }
}

/** reveal on scroll: [data-reveal] and [data-split]. Siblings get a stagger index automatically. */
function reveals() {
  $$('[data-split]').forEach(h => {
    const text = h.textContent.trim(); h.setAttribute('aria-label', text); h.textContent = '';
    text.split(/\s+/).forEach((w, i) => {
      const o = document.createElement('span'), s = document.createElement('span');
      o.className = 'w'; o.setAttribute('aria-hidden', 'true'); s.textContent = w; s.style.setProperty('--i', i); o.append(s); h.append(o, ' ');
    });
  });
  const items = $$('[data-reveal], [data-split]');
  if (!('IntersectionObserver' in window)) return items.forEach(e => e.classList.add('in'));
  const seen = new Map();
  items.forEach(e => { const n = seen.get(e.parentElement) || 0; if (e.hasAttribute('data-reveal')) e.style.setProperty('--i', n); seen.set(e.parentElement, n + 1); });
  $$('.slat-list').forEach(l => $$('li', l).forEach((li, i) => li.style.setProperty('--i', i)));
  $$('.claims li').forEach((li, i) => li.style.setProperty('--i', i));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px', threshold: .1 });
  items.forEach(e => io.observe(e));
}

/** pointer tilt for [data-tilt] (fine pointers only); children with data-depth move in parallax */
function tilt() {
  $$('[data-tilt]').forEach(el => {
    el.style.setProperty('--tilt', el.dataset.tilt || 4);
    $$('[data-depth]', el).forEach(c => c.style.setProperty('--d', c.dataset.depth));
    el.addEventListener('pointermove', e => {
      if (!fine.matches || calm()) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3)); el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--mx', 0); el.style.setProperty('--my', 0); });
  });
}

/** hero: the computer and the phone switch between the three demos (buttons, and by itself every few seconds) */
function heroSwitch() {
  const stage = $('.hero-stage'); if (!stage) return;
  const wide = $('#hero-wide'), tall = $('#hero-tall'), btns = $$('[data-hero-demo]'), ids = btns.map(b => b.dataset.heroDemo);
  let cur = 0, timer = 0, touched = false;
  const set = id => `img/posters/${id}-800.webp 800w, img/posters/${id}-1280.webp 1280w`;
  function show(i) {
    if (i === cur) return; cur = i;
    btns.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    stage.classList.add('is-swapping');
    setTimeout(() => {
      wide.srcset = set(ids[i]); wide.src = `img/posters/${ids[i]}-1280.webp`; tall.src = `img/posters/${ids[i]}-390.webp`;
      const alt = $(`#demo-poster`) && $(`.demo[data-demo="${ids[i]}"] h3`);
      if (alt) { wide.alt = `הדגמה: ${alt.textContent}, במחשב`; tall.alt = `הדגמה: ${alt.textContent}, בטלפון`; }
      tall.style.animation = 'none'; void tall.offsetWidth; tall.style.animation = '';
      stage.classList.remove('is-swapping');
    }, reduce.matches ? 0 : 360);
  }
  btns.forEach((b, i) => b.addEventListener('click', () => { touched = true; show(i); }));
  const auto = () => { clearInterval(timer); timer = setInterval(() => { if (!touched && !calm() && !document.hidden && scrollY < innerHeight * .6) show((cur + 1) % ids.length); }, 6500); };
  auto();
}

/** #how: pinned; the scroll writes --p and the active step, CSS draws the rest */
function how(scroll) {
  const pin = $('.how-sticky'); if (!pin || reduce.matches) return;
  const meter = $$('.meter i'), m = {};
  let last = '';
  const on = () => {
    scroll.read(scrollY, m); const p = m.how.p, step = p < .34 ? 1 : p < .7 ? 2 : 3;
    const key = p.toFixed(3); if (key === last) return; last = key;
    pin.dataset.step = step;
    pin.style.setProperty('--t1', range(p, .03, .14).toFixed(3)); pin.style.setProperty('--t2', range(p, .14, .25).toFixed(3));
    pin.style.setProperty('--sent', range(p, .26, .31).toFixed(3)); pin.style.setProperty('--b', range(p, .36, .66).toFixed(3));
    meter.forEach((i, k) => i.style.setProperty('--f', range(p, [0, .34, .7][k], [.34, .7, 1][k]).toFixed(3)));
  };
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', on); on();
}

/** #demos: tabs, the device that changes shape, and the real demo inside it (iframe on desktop only) */
function demos() {
  const ui = $('.demos-ui'); if (!ui) return;
  const tabs = $$('.demo-tabs [role=tab]'), cards = $$('.demo'), device = $('.device'), screen = $('.device-screen'), poster = $('#demo-poster'), mate = $('#demo-mate'), tryBtn = $('.device-try'), shapes = $$('[data-shape]', $('.demo-tools'));
  const ids = tabs.map(t => t.dataset.demo), path = id => (S.demos.find(d => d.id === id) || {}).path;
  let cur = Math.max(0, tabs.findIndex(t => t.getAttribute('aria-selected') === 'true')), shape = 'phone', frame = null, near = false;
  const useFrame = () => fine.matches && innerWidth >= 1024;
  function fit() {
    if (!frame) return;
    const w = shape === 'phone' ? 390 : 1280, sw = screen.clientWidth, sh = screen.clientHeight, k = sw / w;
    frame.style.width = w + 'px'; frame.style.height = Math.ceil(sh / k) + 'px'; frame.style.transform = `scale(${k})`;
  }
  function load() {
    if (frame) { frame.remove(); frame = null; }
    device.classList.add('is-locked'); tryBtn.hidden = true;
    if (!near || !useFrame()) return;
    frame = document.createElement('iframe'); frame.src = path(ids[cur]) + '?embed=1'; frame.title = poster.alt; frame.loading = 'lazy'; frame.tabIndex = -1;
    frame.addEventListener('load', function () {
      this.classList.add('is-ready'); tryBtn.hidden = false;
      this.contentDocument.addEventListener('keydown', e => { if (e.key === 'Escape') { device.classList.add('is-locked'); tryBtn.focus(); } }); // same origin
    });
    screen.insertBefore(frame, tryBtn); fit();
  }
  function setPoster() {
    const id = ids[cur], name = $('h3', cards[cur]).textContent;
    poster.src = `img/posters/${id}-${shape === 'phone' ? '390' : '1280'}.webp`;
    mate.src = `img/posters/${id}-390.webp`;
    poster.alt = `הדגמה של אתר: ${name}, עסק מומצא. המסך הראשון ${shape === 'phone' ? 'בטלפון' : 'במחשב'}`;
  }
  function show(i, focus) {
    i = (i + ids.length) % ids.length; if (i === cur) return; cur = i;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    cards.forEach((c, k) => c.classList.toggle('is-active', k === i));
    if (focus) tabs[i].focus();
    device.classList.add('is-swapping');
    setTimeout(() => { setPoster(); load(); device.classList.remove('is-swapping'); }, reduce.matches ? 0 : 320);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', e => { const d = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); show(cur + d, true); } });
  });
  shapes.forEach(b => b.addEventListener('click', () => {
    shape = b.dataset.shape; shapes.forEach(x => x.setAttribute('aria-pressed', x === b));
    device.dataset.shape = shape; setPoster();
  }));
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(screen); // refits after every size change, also during the transition
  const setShape = v => { shape = v; device.dataset.shape = v; shapes.forEach(x => x.setAttribute('aria-pressed', x.dataset.shape === v)); setPoster(); };
  if (useFrame()) setShape('desk');
  // "back to the site" from a demo (?d=cakes) opens on that demo
  const want = ids.indexOf(new URLSearchParams(location.search).get('d'));
  if (want >= 0 && want !== cur) show(want);
  $$('.demo-arrows button').forEach(b => b.addEventListener('click', () => show(cur + +b.dataset.step)));
  // the demo takes the mouse wheel only after a click; leaving the device gives the page its scroll back
  tryBtn.addEventListener('click', () => { device.classList.remove('is-locked'); if (frame) { frame.tabIndex = 0; frame.focus(); } });
  device.addEventListener('pointerleave', () => device.classList.add('is-locked'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') device.classList.add('is-locked'); });
  // swipe on touch screens
  let x0 = null;
  screen.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  screen.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) show(cur + (dx > 0 ? 1 : -1)); }, { passive: true });
  addEventListener('resize', () => { if (!!frame !== (near && useFrame())) load(); else fit(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { const n = es[0].isIntersecting; if (n !== near) { near = n; load(); } }, { rootMargin: '60% 0px' }).observe(ui);
}

/** FAQ: only one answer open at a time */
function faq() {
  const all = $$('.faq details');
  const mark = $('.faq-mark b');
  all.forEach((d, i) => d.addEventListener('toggle', () => {
    if (d.open) all.forEach(o => { if (o !== d) o.open = false; });
    if (!mark) return;
    const k = all.findIndex(o => o.open), txt = k < 0 ? '?' : String(k + 1);
    if (mark.textContent !== txt) { mark.textContent = txt; mark.style.animation = 'none'; void mark.offsetWidth; mark.style.animation = ''; }
  }));
}

/** contact: a site fills in for each business name that is typed; a soft light follows the pointer */
function contactPlay() {
  const sec = $('#contact'), name = $('.blank-name'); if (!sec || !name) return;
  sec.addEventListener('pointermove', e => { if (!fine.matches || calm()) return; const r = sec.getBoundingClientRect(); sec.style.setProperty('--px', (e.clientX - r.left) + 'px'); sec.style.setProperty('--py', (e.clientY - r.top) + 'px'); });
  const body = name.parentElement, words = name.dataset.names.split('|'), bizs = name.dataset.bizs.split('|');
  let w = 0, n = words[0].length, dir = -1, wait = 40, seen = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(sec);
  setInterval(() => {
    if (!seen || calm() || document.hidden) return;
    if (wait) return void wait--;
    body.classList.remove('full');
    n += dir; name.textContent = words[w].slice(0, n) || '\u200b';
    if (n <= 0) { w = (w + 1) % words.length; body.dataset.biz = bizs[w]; dir = 1; wait = 3; }
    else if (n >= words[w].length && dir > 0) { dir = -1; wait = 40; body.classList.add('full'); }
  }, 80);
}

/** pause button: stops everything that moves by itself */
function pauseButton() {
  const b = $('.pause'); if (!b) return;
  b.addEventListener('click', () => {
    paused = !paused; root.classList.toggle('paused', paused);
    b.setAttribute('aria-pressed', paused); b.setAttribute('aria-label', paused ? b.dataset.labelOn : b.dataset.labelOff);
  });
}

/** the 3D intro (first visit in a session). The page under it is already complete. */
async function intro() {
  const done = () => { root.classList.remove('intro-on'); root.classList.add('live'); try { sessionStorage.setItem('intro', '1'); } catch (e) { } };
  if (!root.classList.contains('intro-on')) return done();
  if (scrollY > 4) return done();
  try {
    const mod = await Promise.race([import('./intro.js'), new Promise((_, rej) => setTimeout(() => rej(new Error('intro: slow')), 3500))]);
    await mod.playIntro({ overlay: $('#intro'), root });
  } catch (e) { console.warn(e && e.message || e); }
  done();
}

window.__ready = true; // tells the head script that the page code arrived
mail(); chrome(); reveals(); tilt(); heroSwitch(); faq(); pauseButton(); contactPlay();
const scroll = createScroll();
how(scroll); demos();
intro();
