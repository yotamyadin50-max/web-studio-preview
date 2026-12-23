// Page behaviour. Every feature is a small function below and is started at the bottom.
// The page is complete without this file (JS off): text, links, details and demo links all work.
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
  items.forEach(e => { const n = seen.get(e.parentElement) || 0; if (e.hasAttribute('data-reveal')) e.style.setProperty('--i', Math.min(n, 3)); seen.set(e.parentElement, n + 1); });
  $$('.slat-list').forEach(l => $$('li', l).forEach((li, i) => li.style.setProperty('--i', i)));
  $$('.claims li').forEach((li, i) => li.style.setProperty('--i', i));
  const waiting = new Set(items);
  const enter = (el, ...more) => { el.classList.add('in', ...more); waiting.delete(el); io.unobserve(el); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) enter(e.target); }), { rootMargin: '0px 0px -6% 0px', threshold: 0 });
  items.forEach(e => io.observe(e));
  // whatever was jumped over is already there: no entrance when scrolling back up to it
  let asked = false;
  const passed = () => { asked = false; waiting.forEach(el => { if (el.getBoundingClientRect().bottom < 0) enter(el, 'now'); }); };
  addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(passed); } }, { passive: true });
  passed();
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

const SWAP = 400, TURN = 500, HOLD = 3000, AFTER_TAP = 8000; // ms: wipe in the demos section, hero change, hero turn, hero pause after a tap

/** loads and decodes a picture ahead of time, so a switch never waits */
const warm = (src, like) => {
  const i = new Image();
  if (like) { i.sizes = like.sizes; i.srcset = src; } else i.src = src;
  i.decode().catch(() => { });
};

/** the old picture stays on screen until the new one is decoded, then the new one wipes in over it */
function ready(old, attrs) {
  const next = old.cloneNode();
  next.removeAttribute('id'); next.loading = 'eager'; Object.assign(next, attrs); // a lazy image outside the page would never load
  return next.decode().catch(() => { }).then(() => next);
}
function wipe(old, next, { duration = SWAP, delay = 0, take, before }) {
  if (!next.naturalWidth) return;
  next.classList.add('incoming'); old.after(next);
  if (old.id) { next.id = old.id; old.removeAttribute('id'); }
  take(next);
  const end = () => {
    if (before) before();
    while (next.previousElementSibling && next.previousElementSibling.tagName === 'IMG') next.previousElementSibling.remove();
    next.classList.remove('incoming');
  };
  if (reduce.matches) return end();
  next.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration, delay, fill: 'backwards', easing: 'cubic-bezier(.2, 0, 0, 1)' }).finished.then(end, end);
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
    ready(tall, tallNew).then(next => { if (!stale()) wipe(tall, next, { duration: TURN, take: el => { tall = el; } }); });
  }
  const auto = (first = HOLD) => { clearTimeout(timer); timer = setTimeout(() => { if (seen && !calm() && !document.hidden && !root.classList.contains('intro-on')) show((cur + 1) % ids.length); auto(); }, first); };
  btns.forEach((b, i) => b.addEventListener('click', () => { show(i); auto(AFTER_TAP); })); // a tap answers at once, then holds
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }, { threshold: .25 }).observe(stage);
  if (document.readyState === 'complete') preload(); else addEventListener('load', preload, { once: true });
  auto();
  addEventListener('site:live', () => auto(), { once: true }); // the first demo holds a full turn after the intro lands
}

/** the pill behind the chosen button of a small switch slides to the new choice */
function pills() {
  $$('.hero-switch, .demo-tools').forEach(g => {
    const pill = document.createElement('i'); pill.className = 'pill'; pill.setAttribute('aria-hidden', 'true'); g.prepend(pill); g.classList.add('has-pill');
    const move = () => { const b = $('button[aria-pressed="true"]', g); if (b) { pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`; } };
    new MutationObserver(move).observe(g, { subtree: true, attributeFilter: ['aria-pressed'] });
    if ('ResizeObserver' in window) new ResizeObserver(move).observe(g);
    move();
  });
}

/** #how: a three step film on a clock. It starts from step 1 only when the picture is really on screen, and rewinds when it leaves. */
function flow() {
  const el = $('.flow'); if (!el || !('IntersectionObserver' in window)) return;
  const LEN = [4600, 5000, 2600], SETTLE = 400; // ms: length of every step; how long the picture must stay on screen before the start
  const stage = $('.flow-stage', el), scenes = $$('.scene', el), steps = $$('.flow-step', el), btns = $$('.flow-step button', el);
  let step = 0, t = 0, on = false, auto = true, started = false, share = 0, raf = 0, last = 0, settle = 0;
  const fill = () => steps.forEach((s, i) => s.style.setProperty('--f', i < step ? 1 : i > step ? 0 : Math.min(1, t / LEN[i]).toFixed(3)));
  function show(i, play) {
    step = i; t = play ? 0 : LEN[i]; el.dataset.step = i + 1; el.classList.remove('wait', 'is-done');
    steps.forEach((s, k) => s.classList.toggle('on', k === i)); btns.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    scenes.forEach(s => s.classList.remove('go')); void el.offsetWidth; if (play) scenes[i].classList.add('go');
    fill();
  }
  function rewind() { stop(); show(0, false); t = 0; fill(); started = false; auto = true; el.classList.add('wait'); }
  function stop() { cancelAnimationFrame(raf); raf = 0; on = false; el.classList.add('hold'); }
  function run() { if (on) return; on = true; last = 0; el.classList.remove('hold'); raf = requestAnimationFrame(tick); }
  function tick(now) {
    if (!on) return;
    const still = paused || document.hidden; el.classList.toggle('hold', still);
    if (last && !still) t += Math.min(100, now - last);
    last = now; fill();
    if (t >= LEN[step]) {
      if (!auto || step === 2) { stop(); el.classList.add('is-done'); return; }
      show(step + 1, true);
    }
    raf = requestAnimationFrame(tick);
  }
  const begin = i => { started = true; stop(); show(i, true); run(); };
  function look() {
    clearTimeout(settle);
    if (!el.classList.contains('is-live')) return;
    if (share <= 0) return rewind();                       // fully off screen: the next visit starts from step 1
    if (share < .35) return stop();                         // mostly gone: freeze
    if (started) { if (!el.classList.contains('is-done')) run(); return; }
    if (share >= .75) settle = setTimeout(() => begin(0), SETTLE); // stayed on screen: start
  }
  // share = visible part of the picture (or of the screen, when the screen is lower than the picture)
  const io = new IntersectionObserver(es => { const e = es[es.length - 1], h = Math.min(e.boundingClientRect.height, e.rootBounds.height); share = h ? e.intersectionRect.height / h : 0; root.classList.toggle('film-on', share >= .5); look(); },
    { rootMargin: '-60px 0px 0px 0px', threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  btns.forEach((b, i) => b.addEventListener('click', () => { clearTimeout(settle); if (!el.classList.contains('is-live')) return; auto = false; begin(i); })); // a click plays that step and stays on it
  $('.flow-replay', el).addEventListener('click', () => { auto = true; begin(0); btns[0].focus({ preventScroll: true }); });
  function mode() {
    if (reduce.matches) { stop(); scenes.forEach(s => s.classList.remove('go')); el.classList.remove('is-live', 'wait', 'hold', 'is-done'); }
    else { el.classList.add('is-live'); rewind(); io.unobserve(stage); io.observe(stage); }
  }
  reduce.addEventListener('change', mode); mode();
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
    if (focus) tabs[i].focus();
    const mine = ++turn, stale = () => mine !== turn;
    // both pictures are decoded first, so the big screen and the small phone change together (the phone 80 ms behind)
    Promise.all([ready(poster, posterFor()), ready(mate, { src: `img/posters/${ids[cur]}-390.webp` })]).then(([big, small]) => {
      if (stale()) return;
      wipe(poster, big, { take: el => { poster = el; }, before: () => { if (!stale()) load(); } }); // only then the live demo is replaced
      wipe(mate, small, { delay: 80, take: el => { mate = el; } });
    });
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
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { const n = es[0].isIntersecting; if (n !== near) { near = n; if (n) preload(); load(); } }, { rootMargin: '60% 0px' }).observe($('.demo-view'));
  // the picture glides only while the device is really on screen
  if ('IntersectionObserver' in window) new IntersectionObserver(es => $('.demo-view').classList.toggle('seen', es[0].isIntersecting), { threshold: .4 }).observe($('.demo-view'));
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
  const body = name.closest('.blank-body'), words = name.dataset.names.split('|'), bizs = name.dataset.bizs.split('|');
  let w = 0, n = words[0].length, dir = -1, seen = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(sec);
  const photos = $$('.blank-photo', body);
  function change(biz) {
    body.dataset.biz = biz;
    photos.forEach(p => { const was = p.classList.contains('on'); p.classList.toggle('prev', was); p.classList.remove('on', 'wipe'); if (p.dataset.b === biz) p.classList.add('on', 'wipe'); });
  }
  function tick() {
    let next = 200;
    if (seen && !calm() && !document.hidden) {
      n += dir;
      if (n <= 0) { w = (w + 1) % words.length; change(bizs[w]); dir = 1; n = 1; }
      name.textContent = words[w].slice(0, n);
      next = dir > 0 ? 45 : 25;
      if (dir > 0 && n >= words[w].length) { dir = -1; next = 2200; }
    }
    setTimeout(tick, next);
  }
  setTimeout(tick, 2200);
}

/** once each: the closing frame stands up, and the price sentence darkens word by word */
function arrivals() {
  if (!('IntersectionObserver' in window)) return;
  const stand = $('.stand'), line = $('[data-lit]');
  if (stand) {
    if (reduce.matches) stand.classList.add('up');
    else new IntersectionObserver((es, io) => { if (es[0].intersectionRatio >= .25 || es[0].boundingClientRect.bottom < 0) { stand.classList.add('up'); io.disconnect(); } }, { threshold: [0, .25] }).observe(stand);
  }
  if (line && !reduce.matches) {
    const text = line.textContent.trim(), sr = document.createElement('span');
    sr.className = 'sr'; sr.textContent = text; line.textContent = ''; line.append(sr);
    text.split(/ +/).forEach((t, i) => { const s = document.createElement('span'); s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i); s.textContent = t; line.append(s, ' '); });
    line.classList.add('words');
    const lit = (...more) => { line.classList.add('lit', ...more); removeEventListener('scroll', past); io.disconnect(); };
    const past = () => { if (line.getBoundingClientRect().bottom < 0) lit('now'); };
    const io = new IntersectionObserver(es => { if (es[0].intersectionRatio >= .6) lit(); }, { threshold: [.6] });
    io.observe(line); addEventListener('scroll', past, { passive: true }); past();
  }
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
pills(); flow(); demos(); arrivals();
intro();
