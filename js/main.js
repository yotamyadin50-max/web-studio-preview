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
  // mail apps want CRLF line breaks; the invisible U+200F mark makes every Hebrew line read right to left
  const enc = t => encodeURIComponent(t.replace(/^(?=.)/gm, '\u200f').replace(/\n/g, '\r\n')), page = document.body.dataset.page;
  const subj = t => encodeURIComponent(t);
  const href = `mailto:${S.email}?subject=${subj(page === 'doc' ? S.a11ySubject : S.mailSubject)}&body=${enc(page === 'doc' ? S.a11yBody : S.mailBody)}`;
  $$('[data-mail]').forEach(a => a.href = href);
  $$('[data-email]').forEach(b => b.textContent = S.email);
  // for computers with no mail app: copy the address
  $$('[data-copy]').forEach(b => {
    const note = b.nextElementSibling; let timer = 0;
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(S.email); }
      catch (e) {
        const t = document.createElement('textarea'); t.value = S.email; t.style.cssText = 'position:fixed;opacity:0';
        document.body.append(t); t.select(); const done = document.execCommand('copy'); t.remove();
        if (!done) return;
      }
      note.textContent = 'הועתק'; clearTimeout(timer); timer = setTimeout(() => { note.textContent = ''; }, 2500);
    });
  });
}

/** header becomes solid after the first screen; mobile bar shows after the hero and hides at the contact block */
function chrome() {
  const header = $('.site-header'), contact = $('#contact'), hero = $('.hero, .doc-hero');
  let barOn = false;
  const inView = new Set(); // mail buttons of the page that are on screen: then the fixed bar steps aside
  const on = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    header.classList.toggle('is-solid', y > 24);
    root.style.setProperty('--scroll', max > 0 ? (y / max).toFixed(4) : 0);
    if (!contact || !hero) return;
    const want = !inView.size && y > hero.offsetHeight * .7 && contact.getBoundingClientRect().top > innerHeight * .75 && !document.activeElement.closest('details');
    if (want !== barOn) { barOn = want; root.classList.toggle('bar-on', want); }
  };
  addEventListener('scroll', on, { passive: true }); on();
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(es => { es.forEach(e => e.intersectionRatio >= .5 ? inView.add(e.target) : inView.delete(e.target)); on(); }, { threshold: [0, .5] });
    $$('main [data-mail]').forEach(a => seen.observe(a));
  }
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

const SWAP = 400, HOLD = 3000; // ms: the wipe between two demos, and how often the hero moves to the next one

/** loads and decodes a picture ahead of time, so a switch never waits */
const warm = (src, like) => {
  const i = new Image();
  if (like) { i.sizes = like.sizes; i.srcset = src; } else i.src = src;
  i.decode().catch(() => { });
};

/** the old picture stays on screen until the new one is decoded, then the new one wipes in over it */
function swapImg(old, attrs, isStale, take, before) {
  const next = old.cloneNode();
  next.removeAttribute('id'); next.loading = 'eager'; Object.assign(next, attrs); // a lazy image outside the page would never load
  next.decode().catch(() => { }).then(() => {
    if (isStale() || !next.naturalWidth) return;
    next.classList.add('incoming'); old.after(next);
    if (old.id) { next.id = old.id; old.removeAttribute('id'); }
    take(next);
    const end = () => {
      if (before) before();
      while (next.previousElementSibling && next.previousElementSibling.tagName === 'IMG') next.previousElementSibling.remove();
      next.classList.remove('incoming');
    };
    if (reduce.matches) return end();
    next.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: SWAP, easing: 'cubic-bezier(.3, .7, .2, 1)' }).finished.then(end, end);
  });
}

/** hero: the computer and the phone switch between the three demos (buttons, and by itself every few seconds) */
function heroSwitch() {
  const stage = $('.hero-stage'); if (!stage) return;
  let tall = $('#hero-tall');
  const cards = $$('.fan-card', stage);
  const btns = $$('[data-hero-demo]'), ids = btns.map(b => b.dataset.heroDemo);
  let cur = 0, timer = 0, turn = 0, seen = true;
  const preload = () => ids.forEach(id => warm(`img/posters/${id}-390.webp`));
  function show(i) {
    if (i === cur) return; cur = i;
    const mine = ++turn, stale = () => mine !== turn, id = ids[i], name = $(`.demo[data-demo="${id}"] h3`);
    btns.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    // the three sites change places in the fan; the phone wipes to the new one
    cards.forEach(c => {
      const pos = (ids.indexOf(c.dataset.demo) - i + ids.length) % ids.length;
      c.dataset.pos = pos; if (pos) c.setAttribute('aria-hidden', 'true'); else c.removeAttribute('aria-hidden');
    });
    const tallNew = { src: `img/posters/${id}-390.webp` };
    if (name) tallNew.alt = `הדגמה: ${name.textContent}, בטלפון`;
    swapImg(tall, tallNew, stale, el => { tall = el; });
  }
  const auto = () => { clearInterval(timer); timer = setInterval(() => { if (seen && !calm() && !document.hidden && !root.classList.contains('intro-on')) show((cur + 1) % ids.length); }, HOLD); };
  btns.forEach((b, i) => b.addEventListener('click', () => { show(i); auto(); })); // a tap answers at once and restarts the clock
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }, { threshold: .25 }).observe(stage);
  if (document.readyState === 'complete') preload(); else addEventListener('load', preload, { once: true });
  auto();
  addEventListener('site:live', auto, { once: true }); // the first demo holds a full turn after the intro lands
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
    pin.classList.toggle('done', range(p, .36, .66) >= .92);
    meter.forEach((i, k) => i.style.setProperty('--f', range(p, [0, .34, .7][k], [.34, .7, 1][k]).toFixed(3)));
  };
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', on); on();
}

/** #demos: tabs, the device that changes shape, and the real demo inside it (iframe on desktop only) */
function demos() {
  const ui = $('.demos-ui'); if (!ui) return;
  const tabs = $$('.demo-tabs [role=tab]'), cards = $$('.demo'), device = $('.device'), screen = $('.device-screen'), tryBtn = $('.device-try'), shapes = $$('[data-shape]', $('.demo-tools'));
  let poster = $('#demo-poster'), mate = $('#demo-mate'), turn = 0;
  const ids = tabs.map(t => t.dataset.demo), path = id => (S.demos.find(d => d.id === id) || {}).path;
  let cur = Math.max(0, tabs.findIndex(t => t.getAttribute('aria-selected') === 'true')), shape = 'phone', frame = null, near = false;
  const useFrame = () => fine.matches && innerWidth >= 1024;
  function fit() {
    if (!frame) return;
    const w = shape === 'phone' ? 390 : 1280, sw = screen.clientWidth, sh = screen.clientHeight, k = sw / w;
    frame.style.width = w + 'px'; frame.style.height = Math.ceil(sh / k) + 'px'; frame.style.transform = `scale(${k})`;
  }
  const section = $('#demos');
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
  const posterFor = () => ({ src: `img/posters/${ids[cur]}-${shape === 'phone' ? '390' : '1280'}.webp`, alt: `הדגמה של אתר: ${$('h3', cards[cur]).textContent}, עסק מומצא. המסך הראשון ${shape === 'phone' ? 'בטלפון' : 'במחשב'}` });
  function setPoster() {
    Object.assign(poster, posterFor());
    mate.src = `img/posters/${ids[cur]}-390.webp`;
  }
  const preload = () => ids.forEach(id => { warm(`img/posters/${id}-390.webp`); warm(`img/posters/${id}-1280.webp`); });
  function show(i, focus) {
    i = (i + ids.length) % ids.length; if (i === cur) return; cur = i;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    cards.forEach((c, k) => c.classList.toggle('is-active', k === i));
    section.dataset.demo = ids[i];
    if (focus) tabs[i].focus();
    const mine = ++turn, stale = () => mine !== turn;
    // the new poster wipes in over the old demo, and only then the live demo is replaced
    swapImg(poster, posterFor(), stale, el => { poster = el; }, () => { if (!stale()) load(); });
    swapImg(mate, { src: `img/posters/${ids[cur]}-390.webp` }, stale, el => { mate = el; });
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
  section.dataset.demo = ids[cur];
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
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { const n = es[0].isIntersecting; if (n !== near) { near = n; if (n) preload(); load(); } }, { rootMargin: '60% 0px' }).observe($('.demo-view'));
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

/** contact: one finished site after another. The old one stays whole while its name is deleted, then it cross-fades. */
function contactPlay() {
  const sec = $('#contact'), name = $('.blank-name'); if (!sec || !name) return;
  sec.addEventListener('pointermove', e => { if (!fine.matches || calm()) return; const r = sec.getBoundingClientRect(); sec.style.setProperty('--px', (e.clientX - r.left) + 'px'); sec.style.setProperty('--py', (e.clientY - r.top) + 'px'); });
  const body = name.parentElement, words = name.dataset.names.split('|'), bizs = name.dataset.bizs.split('|');
  let w = 0, n = words[0].length, dir = -1, seen = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(sec);
  function tick() {
    let next = 200;
    if (seen && !calm() && !document.hidden) {
      n += dir;
      if (n <= 0) { w = (w + 1) % words.length; body.dataset.biz = bizs[w]; dir = 1; n = 1; }
      name.textContent = words[w].slice(0, n);
      next = dir > 0 ? 45 : 25;
      if (dir > 0 && n >= words[w].length) { dir = -1; next = 2200; }
    }
    setTimeout(tick, next);
  }
  setTimeout(tick, 2200);
}

/** things tied to the scroll position: the price sentence lights up word by word, the closing frame stands up */
function linked(scroll) {
  if (reduce.matches) return;
  const line = $('[data-lit]'), frame = $('.blank-site'), m = {};
  let words = [], most = 0;
  if (line) {
    const text = line.textContent.trim(), sr = document.createElement('span');
    sr.className = 'sr'; sr.textContent = text; line.textContent = ''; line.append(sr);
    words = text.split(/\s+/).map(t => { const s = document.createElement('span'); s.setAttribute('aria-hidden', 'true'); s.textContent = t; line.append(s, ' '); return s; });
  }
  const on = () => {
    scroll.read(scrollY, m); const vh = innerHeight;
    if (line) {
      most = Math.max(most, clamp((vh * .85 - m.price.top) / (vh * .4)));
      words.forEach((s, i) => { s.style.opacity = (.3 + .7 * clamp(most * words.length - i)).toFixed(2); });
    }
    if (frame) frame.style.setProperty('--up', clamp((vh * .95 - m.stand.top) / (vh * .55)).toFixed(3));
  };
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', on);
  scroll.measure(); on();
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
  const done = () => {
    root.classList.remove('intro-on'); root.classList.add('opening'); void root.offsetWidth; root.classList.add('live'); setTimeout(() => root.classList.remove('opening'), 900); dispatchEvent(new Event('site:live')); try { sessionStorage.setItem('intro', '1'); } catch (e) { } };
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
how(scroll); demos(); linked(scroll);
intro();
