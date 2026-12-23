// The page's 3D engine: ONE renderer and ONE canvas, lent to the intro film and then moved between the places ("views"):
// hero, layers, gold, and the flight into a demo (fly). The canvas lives in the place that is most visible; every other
// place keeps a copy of its last frame, so no place is ever blank. Frames are drawn only while something moves.
// For tools: ?stagehold=1 stops all automatic movement; window.__stage.pose(view, {...}) sets a state by hand.
import * as T from 'three';
import { makeRenderer, studio, laptop, phone, desk, letters, layers, fit, ownLight, spillTexture, SCREEN, PHONE } from './models.js';
import { clamp, lerp, range, ease, easeInOut, smooth, bezier } from './util.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const HOLD = /[?&]stagehold=1/.test(location.search);
const RAD = Math.PI / 180, unhurried = bezier(.45, 0, .1, 1), gentle = bezier(.45, 0, .3, 1);
const loader = new T.TextureLoader(), files = {};
const load = src => files[src] || (files[src] = loader.loadAsync(src).then(t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }));
/** follows a target like a soft spring without overshoot: starts gently, ends gently, same at any frame rate. Returns true while moving. */
function follow(s, key, to, dt, ms) {
  const v = key + '_v', w = 2 / ms, x = s[key] - to, e = Math.exp(-w * dt), k = ((s[v] || 0) + w * x) * dt;
  s[v] = ((s[v] || 0) - w * k) * e; s[key] = to + (x + k) * e;
  if (Math.abs(s[key] - to) < 1e-3 && Math.abs(s[v]) < 1e-5) { s[key] = to; s[v] = 0; return x !== 0; } return true;
}

export function startStage({ calm }) {
  const root = document.documentElement, canvas = document.createElement('canvas'), r = makeRenderer(canvas);
  const small = innerWidth < 1024 || matchMedia('(pointer: coarse)').matches;
  const SHARP = small ? [2.5, 1.5, 1] : [2, 1.5, 1]; // pixels drawn per screen pixel at every quality step; after the last one: still pictures
  let q = navigator.deviceMemory <= 2 ? 2 : 0;
  const env = {}, light = k => env[k] || (env[k] = studio(r, k));
  const views = {}, stats = { frames: 0, ms: [], q: [] };
  let owner = null, raf = 0, last = 0, still = 0, dead = false, locked = false;

  /* ---------- the engine ---------- */
  function size(v) {
    const b = v.host.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height); if (!w || !h) return false;
    const dpr = Math.min(devicePixelRatio || 1, SHARP[q]); if (r.getPixelRatio() !== dpr) r.setPixelRatio(dpr);
    const s = r.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) r.setSize(w, h, false);
    v.w = w; v.h = h; return true;
  }
  function draw(v) { v.fit(v.w, v.h); r.render(v.scene, v.camera); if (v.after) v.after(); stats.frames++; }
  /** a plain copy of the view as it is now, shown in its place while the canvas is somewhere else */
  function copy(v) {
    if (!size(v)) return; draw(v); const c = v.shot || (v.shot = Object.assign(document.createElement('canvas'), { className: 'shot' }));
    c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); if (!c.isConnected) v.host.append(c); v.host.classList.add('is-3d');
  }
  function take(v) {
    if (owner === v && canvas.parentNode === v.host) return; if (owner && owner !== v && owner !== views.fly && canvas.parentNode === owner.host) copy(owner);
    owner = v; if (!size(v)) return; draw(v); v.host.append(canvas); v.host.classList.add('is-3d'); if (v.shot) v.shot.remove(); meter = null;
  }
  /** a view that has just been built, or whose box changed, while another one has the canvas */
  function prime(v) { if (dead || locked || v === owner || !v.ready) return; copy(v); if (owner && size(owner)) draw(owner); }
  function pick() {
    if (dead || locked) return; let best = null, most = 0;
    for (const v of Object.values(views)) {
      if (v === views.fly) continue;
      const b = v.host.getBoundingClientRect(), seen = Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0)), area = seen * b.width; v.seen = b.height ? seen / Math.min(b.height, innerHeight) : 0;
      if (v.ready && v.seen >= .25 && area > most) { most = area; best = v; }
    }
    if (best) { take(best); if (best.arrive) best.arrive(); wake(); }
  }
  function tick(now) {
    raf = 0; if (dead || !owner || document.hidden) { last = 0; return; }
    const gap = last ? now - last : 0, dt = last ? Math.min(50, gap) : 16; last = now;
    if (owner !== views.fly && owner.seen <= 0) { last = 0; return; }
    const moving = owner.frame(dt); if (dead || !owner) return; draw(owner);
    if (moving && gap) { stats.ms.push(gap); if (stats.ms.length > 600) stats.ms.shift(); watch(gap); }
    still = moving ? 0 : still + dt;
    if (still < 200) raf = requestAnimationFrame(tick); else last = 0;
  }
  function wake() { still = 0; if (!raf && !dead && !locked) raf = requestAnimationFrame(tick); }

  /** slow device: after 40 frames of real movement go one step down. If a step did not help, sharpness is not the reason (a phone in power saving draws 30 a second): stay. */
  let meter = null, before = 0, settled = false;
  function watch(gap) {
    if (settled || owner === views.fly || gap > 400) return; if (!meter) meter = { n: -6, sum: 0 }; // the first frames of a view compile and upload: not counted
    if (++meter.n <= 0) return; meter.sum += gap; if (meter.n < 40) return; const avg = meter.sum / meter.n; meter = null; stats.q.push([q, Math.round(avg)]);
    if (q === 2 && avg > 40) return die(); if (avg <= 24 || q === 2) return; if (before && avg > before * .9 && avg <= 40) { settled = true; return; }
    before = avg; q++; if (size(owner)) draw(owner);
  }
  function die() {
    if (dead) return; dead = true; cancelAnimationFrame(raf); canvas.remove(); const f = views.fly, to = f && f.active() && f.state().href; if (f) f.stop(); if (to) location.href = to; // lost in the middle of a flight: open the demo now
    Object.values(views).forEach(v => { v.host.classList.remove('is-3d'); v.host.style.opacity = ''; if (v.shot) v.shot.remove(); }); root.classList.add('still-3d'); r.dispose();
  }
  canvas.addEventListener('webglcontextlost', die);
  let asked = false; const ask = () => { if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; pick(); }); } };
  addEventListener('scroll', ask, { passive: true }); document.addEventListener('visibilitychange', () => { last = 0; meter = null; ask(); });
  let width = innerWidth, later = 0;
  new ResizeObserver(() => { if (locked || dead) return; if (owner && size(owner)) draw(owner); ask(); if (innerWidth !== width) { width = innerWidth; clearTimeout(later); later = setTimeout(() => Object.values(views).forEach(v => { if (v !== views.fly) prime(v); }), 250); } }).observe(document.body);

  /** sideways dragging; a vertical swipe always scrolls the page (touch-action: pan-y, and the drag starts only when the move is mostly sideways) */
  function drag(host, { start, move, end, hover }) {
    let id = null, x0 = 0, y0 = 0, on = false;
    host.addEventListener('pointerdown', e => { if (e.button || dead || !e.isPrimary) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; on = false; });
    host.addEventListener('pointermove', e => {
      if (dead) return;
      if (id === null) { if (hover && e.pointerType === 'mouse') { const b = host.getBoundingClientRect(); hover((e.clientX - b.left) / b.width * 2 - 1); wake(); } return; }
      if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!on) { if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return; on = true; x0 = e.clientX; y0 = e.clientY; host.setPointerCapture(id); host.classList.add('is-held'); start(); wake(); return; }
      move(dx, e.pointerType === 'mouse' ? dy : 0); wake();
    });
    const up = () => { id = null; if (on) { on = false; host.classList.remove('is-held'); end(); wake(); } };
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    host.addEventListener('pointerleave', () => { if (hover && id === null) { hover(0); wake(); } });
  }

  /* ---------- 1. hero: the computer and the phone ---------- */
  const seenPart = t => { const v = Math.min(1, (PHONE[1] / PHONE[0]) * t.image.width / t.image.height); return new T.Vector2(v, 1 - v); }; // the first screen of a tall picture: height, offset
  function hero(host) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(), REST = .36, LIMIT = [-.75, 1.15];
    const d = desk(), { L, P } = d.userData, ids = ['barber', 'cakes', 'garden'], pics = {}, openEase = bezier(.42, 0, .28, 1);
    d.position.set(1.9, 0, 0); const turn = new T.Group(); turn.add(d); scene.add(turn); scene.environment = light('night'); ownLight(scene, scene.environment);
    // the outer corners of both devices, seen from the turning desk
    const EDGE = .988, at = new T.Vector3(), corners = []; turn.updateMatrixWorld(true);
    for (const o of [L, P]) { // the vertices that stick out furthest in 24 directions, low and high
      const all = []; o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) all.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });
      for (let a = 0; a < 24; a++) for (const up of [-.4, .4]) { const cx = Math.cos(a * Math.PI / 12), cz = Math.sin(a * Math.PI / 12); let best = null, far = -1e9; for (const p of all) { const d = p.x * cx + p.z * cz + p.y * up; if (d > far) { far = d; best = p; } } corners.push(best); }
    }
    // t = clock of the opening (ms), y = turn, vy = speed, lean = follows the mouse, wipe = clock of a demo change
    const s = { t: 0, open: false, y: REST, vy: 0, base: 0, tilt: 0, tilt0: 0, lean: 0, leanTo: 0, idle: 1e9, back: null, held: false, wipe: null, cur: 'barber' };
    const A = L.userData.screen.material.uniforms, B = P.userData.screen.material.uniforms, spill = L.userData.spill.material;
    function face(id) { const p = pics[id]; A.a.value = p.wide; B.a.value = p.tall; B.va.value = seenPart(p.tall); if (!spill.map) spill.needsUpdate = true; spill.map = p.spill; A.p.value = B.p.value = 0; s.cur = id; }
    function show(id) {
      if (!v.ready || !pics[id]) return; if (s.wipe) face(s.wipe.id); if (id === s.cur) return;
      const p = pics[id]; A.b.value = p.wide; B.b.value = p.tall; B.vb.value = seenPart(p.tall); s.wipe = { id, t: 0 }; s.glide = undefined; wake();
    }
    function apply() {
      const t = s.t, hand = s.lid !== undefined, k = hand ? s.lid : openEase(range(t, 0, 1900)) + 1.2 / 108 * Math.sin(Math.PI * smooth(range(t, 1700, 2450))); // the lid passes the end by a hair and comes back
      L.userData.setLid(k); const lit = hand ? clamp(s.lid * 3) : smooth(range(t, 750, 1450)); A.on.value = lit; B.on.value = hand ? lit : smooth(range(t, 1100, 1700));
      spill.opacity = .26 * lit * clamp(k * 1.2); if (s.wipe) spill.opacity *= Math.abs(1 - 2 * s.wipeP); L.userData.print.material.opacity = .25 + .55 * lit;
      turn.rotation.set(s.tilt, s.y + s.lean + (hand ? 0 : .18 * (1 - easeInOut(range(t, 0, 2400)))), 0);
    }
    const v = {
      host, scene, camera, ready: false,
      async build() {
        await Promise.all(ids.map(async id => { const [w, t] = await Promise.all([load(`img/posters/${id}-${small ? 800 : 1280}.webp`), load(`img/posters/${id}-390.webp`)]); pics[id] = { wide: w, tall: t, spill: spillTexture(w.image) }; r.initTexture(w); r.initTexture(t); r.initTexture(pics[id].spill); }));
        face('barber'); apply(); v.ready = true;
      },
      // the frame grows a little when the desk is turned far, so nothing ever touches the edge
      // and near the front view, where the phone stands widest, the picture slides aside, then pulls back, just enough to keep both whole
      fit(w, h) {
        const a = Math.max(0, Math.abs(s.y - .2) - .2), far = a * a / (a + .2), box = { halfW: 24 + far * 9, halfH: 12.6 + far * 3, x: -.9, y: 7.9, high: .13 }; turn.updateMatrixWorld();
        for (let i = 0; i < 4; i++) {
          fit(camera, w, h, box); let l = 1, r = -1, d = 1, u = -1; for (const c of corners) { at.copy(c).applyMatrix4(turn.matrixWorld).project(camera); l = Math.min(l, at.x); r = Math.max(r, at.x); d = Math.min(d, at.y); u = Math.max(u, at.y); }
          const need = Math.max(r - l, u - d) / (2 * EDGE); if (need > 1.0005) { box.halfW *= need; box.halfH *= need; continue; }
          const aside = Math.max(0, -EDGE - l) - Math.max(0, r - EDGE), up = Math.max(0, -EDGE - d) - Math.max(0, u - EDGE), m = camera.projectionMatrix;
          if (aside || up) { m.elements[8] -= aside; m.elements[9] -= up; camera.projectionMatrixInverse.copy(m).invert(); } break;
        }
      },
      arrive() { if (!s.open && !HOLD && s.go) { s.open = true; if (scrollY > innerHeight * .6) s.t = 1e4; } },
      frame(dt) {
        let on = s.held; const quiet = calm();
        if (s.open && s.t < 2500) { s.t = quiet ? 1e4 : s.t + dt; on = true; } // paused in the middle: open at once
        if (s.wipe) { on = true; s.wipe.t += dt; s.wipeP = easeInOut(range(s.wipe.t, 0, 650)); A.p.value = B.p.value = s.wipeP; if (s.wipeP > .5) spill.map = pics[s.wipe.id].spill; if (s.wipe.t >= 650) { face(s.wipe.id); s.wipe = null; s.glide = 0; } }
        if (s.glide !== undefined && !quiet) { s.glide += dt; const w = B.va.value, room = 1 - w.x; w.y = room * (1 - .45 * easeInOut(range(s.glide, 250, 2300))); on = true; if (s.glide >= 2300) s.glide = undefined; }
        if (!s.held) {
          if (s.vy) { s.y += s.vy * dt / 1000; const out = s.y < LIMIT[0] || s.y > LIMIT[1]; s.vy *= Math.exp(-(out ? 14 : 4) * dt / 1000); if (Math.abs(s.vy) < .004) s.vy = 0; on = true; }
          s.idle += dt; const edge = clamp(s.y, ...LIMIT); if (edge !== s.y && !s.vy) { s.y_v = s.y_v || 0; follow(s, 'y', edge, dt, 160); on = true; }
          if (s.idle > 1500 && (s.y !== REST || s.tilt)) { if (!s.back) s.back = { t: 0, y: s.y, tilt: s.tilt }; s.vy = 0; s.back.t += dt; const e = easeInOut(range(s.back.t, 0, 1500)); s.y = lerp(s.back.y, REST, e); s.tilt = lerp(s.back.tilt, 0, e); on = true; if (e >= 1) { s.back = null; s.y_v = 0; } }
          else if (s.idle <= 1500) on = true;
        }
        if (s.lean !== s.leanTo || s.lean_v) on = follow(s, 'lean', s.leanTo, dt, 250) || on;
        apply(); return on;
      },
      pose(o) { Object.assign(s, { y: REST, tilt: 0, lean: 0, t: 1e4, lid: undefined }, o); if (o.demo) face(o.demo); apply(); },
      go() { s.go = true; if (!HOLD) { v.arrive(); wake(); } }, held: () => s.held || s.idle < 3200, state: s,
    };
    drag(host, {
      start() { s.held = true; s.back = null; s.base = s.y; s.tilt0 = s.tilt; s.vy = s.y_v = 0; s.mark = [performance.now(), s.y]; host.classList.add('was-dragged'); },
      move(dx, dy) {
        let y = s.base + dx * .006; const [a, b] = LIMIT; if (y < a) y = a - (1 - Math.exp(-(a - y) * 4)) * .2; if (y > b) y = b + (1 - Math.exp(-(y - b) * 4)) * .2;
        const now = performance.now(), ms = now - s.mark[0]; if (ms > 24) { s.vy = lerp(s.vy, clamp((y - s.mark[1]) / ms * 1000, -4, 4), .6); s.mark = [now, y]; }
        s.y = y; s.tilt = clamp(s.tilt0 + dy * .002, -.04, .18);
      },
      end() { s.held = false; s.idle = 0; if (performance.now() - s.mark[0] > 90 || calm()) s.vy = 0; },
      hover(x) { s.leanTo = calm() ? 0 : x * .05; },
    });
    addEventListener('hero:demo', e => show(e.detail)); return v;
  }

  /* ---------- 2. one site, five layers ---------- */
  function sheets(host) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(), sec = host.closest('section'), btn = $('.layers-btn', sec), names = $$('.layer-names li', sec), LAG = 70;
    scene.environment = light('day'); const sun = new T.DirectionalLight('#fff', 1.2); sun.position.set(-10, 20, 40); scene.add(sun);
    // o = how open (0..1), each = the same per sheet (they leave one after the other), go = the movement that is running
    const s = { o: 0, each: [0, 0, 0, 0, 0], side: 1, turn: 0, go: null, played: false, stay: false, held: false, hold: 0 }; let body;
    const move = (to, ms, curve, then) => { s.go = { t: 0, ms, curve, to, from: s.o, turn: s.stay ? s.turn : null, turn0: s.turn, then }; };
    const open = then => move(1, 1800, gentle, then), close = () => move(0, 1500, gentle);
    const v = {
      host, scene, camera, ready: false,
      async build() {
        const dir = 'img/3d/layers/', m = small ? 'm-' : '', list = ['photo', 'title', 'text', 'button'];
        const [data, ...tx] = await Promise.all([fetch(`${dir}${m}layers.json`).then(x => x.json()), ...list.map(n => load(`${dir}${n === 'photo' ? '' : m}${n}.webp`))]); const maps = {}; list.forEach((n, i) => { maps[n] = tx[i]; r.initTexture(tx[i]); });
        body = layers(data, maps); scene.add(body); apply(); v.ready = true;
      },
      fit(w, h) { const o = s.o, wide = w / h > 1.1; fit(camera, w, h, { halfW: lerp(18.6, wide ? 23.4 : 22.3, o), halfH: lerp(14.6, wide ? 18.8 : 18, o), x: 0, y: lerp(-2, wide ? -1.2 : -1.6, o), high: .06 + .05 * o }); },
      after() { label(); },
      arrive() {
        if (s.played || HOLD || v.seen < .6 || calm() || s.wait) return;
        s.wait = setTimeout(() => { s.wait = 0; if (s.played || v.seen < .6 || calm()) return; s.played = true; open(() => { s.hold = 2000; }); wake(); }, 500);
      },
      frame(dt) {
        let on = s.held; const g = s.go;
        if (g && !s.held) {
          g.t += dt; const at = i => lerp(g.from, g.to, g.curve(range(g.t - i * LAG, 0, g.ms))); on = true;
          s.each = s.each.map((_, i) => at(g.to ? 2 - Math.abs(i - 2) : Math.abs(i - 2))); s.o = at(1); // the outer sheets leave first and come back last: no sheet passes through another
          if (g.turn === null) s.turn = lerp(g.turn0, 0, easeInOut(range(g.t, 0, g.ms)));
          if (g.t >= g.ms + LAG * 2) { s.go = null; s.o = g.to; if (g.then) g.then(); }
        } else if (!s.held && s.hold > 0) { s.hold -= dt; on = true; if (s.hold <= 0) close(); }
        apply(); return on;
      },
      pose(o) { Object.assign(s, { side: 1, turn: 0, stay: false }, o); s.each = [0, 0, 0, 0, 0].fill(s.o); say(); apply(); }, state: s,
    };
    function apply() { body.userData.setOpen(s.each); body.rotation.set(.12 * s.o, s.side * .66 * s.o + s.turn, 0); }
    const say = () => { btn.setAttribute('aria-pressed', s.stay); btn.textContent = s.stay ? btn.dataset.close : btn.dataset.open; };
    const at = new T.Vector3(), W = 16 - 2.2;
    /** the names stand on the upper edge of their sheets, all at the same height above it */
    function label() {
      const flat = v.w < 640, a = smooth(clamp((s.o - .55) / .4)); body.updateMatrixWorld();
      names.forEach((n, i) => {
        if (flat) { n.classList.toggle('on', s.each[i] > .12 + i * .16); return; }
        at.set(s.side * W, 10, 0).applyMatrix4(body.userData.sheets[i].matrixWorld).project(v.camera);
        n.style.cssText = `transform:translate(${((at.x + 1) / 2 * v.w).toFixed(1)}px,${((1 - at.y) / 2 * v.h).toFixed(1)}px) translate(-50%,-100%);opacity:${(a * (1 - smooth(range(Math.abs(s.turn), .25, .6)))).toFixed(2)}`;
      });
    }
    drag(host, {
      start() { s.go = null; s.hold = 0; s.played = true; s.held = true; s.o0 = s.o; s.turn0 = s.turn; s.each0 = s.each; if (s.o < .04) s.side = 0; },
      move(dx) {
        if (!s.side) s.side = dx >= 0 ? 1 : -1;
        if (!s.stay) { const k = clamp(Math.abs(dx) / 240), full = s.o0 + (1 - s.o0) * smooth(k); s.o = full; s.each = s.each0.map(e => lerp(e, 1, smooth(k))); }
        const extra = s.stay ? dx : Math.sign(dx) * Math.max(0, Math.abs(dx) - 200), want = s.turn0 + extra * .004; s.turn = Math.sign(want) * (1 - Math.exp(-Math.abs(want) / .9)) * .9;
      },
      end() { s.held = false; if (!s.side) s.side = 1; if (!s.stay) s.hold = 900; },
    });
    btn.addEventListener('click', () => { s.stay = !s.stay; s.played = true; s.hold = 0; say(); if (!v.ready || dead) return; if (s.stay) open(); else close(); wake(); });
    return v;
  }

  /* ---------- 3. the promise in gold ---------- */
  function gold(host) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(), REST = 6; scene.environment = light('gold');
    const lamp = new T.PointLight('#FFF1D8', 170, 60), cool = new T.DirectionalLight('#8FB0FF', .7); cool.position.set(-14, -9, 6); scene.add(lamp, cool);
    // l = the light (follows the target t), clock = the arrival (ms), power = how bright the lamp is
    const s = { clock: HOLD ? 1e4 : 0, on: false, sweep: -1, lx: REST, ly: 3, tx: REST, ty: 3 }; let word, out;
    const v = {
      host, scene, camera, ready: false,
      async build() { const data = await (await fetch('img/3d/letters.json')).json(); word = letters(data, { curve: small ? 7 : 12 }); out = word.userData; scene.add(word); if (!HOLD && !calm()) s.lx = s.tx = 26; else s.clock = 1e4; apply(); v.ready = true; },
      fit(w, h) { fit(camera, w, h, { halfW: w < 640 ? out.size.x / 2 * 1.13 + .7 : out.size.x / 2 + 2, halfH: out.size.y / 2 + 1.6, high: 0 }); },
      arrive() { if (!s.on && !HOLD && v.seen >= .35) s.on = true; else if (s.on && !HOLD) again(); },
      frame(dt) {
        let on = false;
        if (calm() && s.on && (s.clock < 3600 || s.sweep >= 0)) { s.clock = 1e4; s.sweep = -1; s.lx = s.tx = REST; s.ly = s.ty = 3; s.lx_v = s.ly_v = 0; on = true; } // paused: the finished letters
        if (s.sweep >= 0) { s.sweep += dt; on = true; const k = s.sweep; s.tx = k < 700 ? lerp(REST, 27, easeInOut(k / 700)) : k < 2700 ? lerp(27, -25, easeInOut((k - 700) / 2000)) : lerp(-25, REST, easeInOut(range(k, 2700, 3900))); if (k > 3900 || s.touched) { s.sweep = -1; if (!s.touched) s.tx = REST; } }
        if (s.on && s.clock < 3600 && !calm()) { s.clock += dt; on = true; if (!s.touched) { const c = easeInOut(range(s.clock, 350, 2350)), back = easeInOut(range(s.clock, 2200, 3500)); s.tx = lerp(lerp(26, -20, c), REST, back); } }
        for (const [a, b] of [['lx', 'tx'], ['ly', 'ty']]) if (s[a] !== s[b] || s[a + '_v']) on = follow(s, a, s[b], dt, 200) || on;
        if (on) again(); apply(); return on;
      },
      pose(o) { Object.assign(s, { clock: 1e4, lx: REST, ly: 3 }, o); s.tx = s.lx; s.ty = s.ly; apply(); }, state: s,
    };
    /** every few seconds, while the letters are on screen and nobody touches them, the light passes over them once more */
    let nap = 0;
    function again() { clearTimeout(nap); nap = setTimeout(() => { s.touched = false; if (dead || HOLD || calm() || owner !== v || v.seen < .4 || document.hidden) return; s.sweep = 0; wake(); }, 5200); }
    /** arrival: every letter waits turned away in the dark, then swings to the front, right to left */
    function apply() {
      out.list.forEach((m, i) => { const k = unhurried(range(s.clock, m.userData.order * 55, m.userData.order * 55 + 1050)); m.position.y = -.35 * (1 - k); m.rotation.y = 1.15 * (1 - k); });
      const up = smooth(range(s.clock, 0, 900)); scene.environmentIntensity = lerp(.35, 1, up); lamp.intensity = 170 * up; cool.intensity = .7 * smooth(range(s.clock, 1000, 2000));
      scene.environmentRotation.set(-s.ly / 11 * .1, s.lx / 24 * .55, 0); lamp.position.set(s.lx, s.ly, 14); // the whole studio slides with the lamp: the highlight really travels
      word.rotation.set(-s.ly / 11 * .04, .02 + clamp(s.lx / 24, -1, 1) * .1, 0); host.style.opacity = up; // before the section is reached the letters are not there yet
    }
    (host.closest('section') || host).addEventListener('pointermove', e => {
      if (!v.ready || dead || calm() || (e.pointerType !== 'mouse' && !host.contains(e.target))) return;
      const b = host.getBoundingClientRect(); s.touched = true; s.tx = clamp((e.clientX - b.left) / b.width * 2 - 1, -1, 1) * 24; s.ty = clamp(1 - (e.clientY - b.top) / b.height * 2, -1, 1) * 10; wake();
    });
    return v;
  }

  /* ---------- 4. the flight into a demo ---------- */
  // The link itself never depends on this: a clock (not the frames) opens the demo, and any problem opens it at once.
  const FLY = 1100;
  function fly() {
    const host = Object.assign(document.createElement('div'), { className: 'flight' }); host.setAttribute('aria-hidden', 'true');
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, .1, 2000), tan = Math.tan(13 * RAD); scene.environment = light('night');
    const turn = new T.Group(); scene.add(turn); const wide = new T.Group(), tall = new T.Group(); turn.add(wide, tall);
    // both devices stand so that the middle of the screen is at 0,0,0 and looks straight at the camera
    { const L = laptop(), g = new T.Group(); g.add(L); L.updateMatrixWorld(true); const c = L.userData.screen.getWorldPosition(new T.Vector3()); L.position.sub(c); g.rotation.x = 18 * RAD; wide.add(g); wide.userData = L.userData; }
    { const P = phone(true); P.position.z = -.42; tall.add(P); tall.userData = P.userData; }
    ownLight(scene, scene.environment); let s = null, wheel = e => e.preventDefault();
    host.addEventListener('wheel', wheel, { passive: false }); host.addEventListener('touchmove', wheel, { passive: false });
    const v = {
      host, scene, camera, seen: 1, ready: false, async build() { v.ready = true; },
      warm(shape, id) { return load(`img/posters/${id}-${shape === 'phone' ? 390 : small ? 800 : 1280}.webp`).then(t => { r.initTexture(t); return t; }); },
      start({ shape, id, map, rect, slid, href, screen }) {
        const g = shape === 'phone' ? tall : wide, [sw, sh] = shape === 'phone' ? PHONE : SCREEN, u = g.userData.screen.material.uniforms; wide.visible = g === wide; tall.visible = g === tall;
        u.a.value = map; u.p.value = 0; u.on.value = 1; u.va.value = shape === 'phone' ? seenPart(map) : new T.Vector2(1, 0);
        const unit = sw / rect.width, H = innerHeight, W = root.clientWidth; // the 3D screen covers the screen on the page: same width, same top edge
        s = { t: 0, u, href, screen, slid: shape === 'phone' ? Math.min(slid, 1 - u.va.value.x) : 0, edge: sh / 2, top: 1 - u.va.value.x, far: H * unit / (2 * tan), x: (W / 2 - (rect.left + rect.width / 2)) * unit, y: (rect.top + sh / unit / 2 - H / 2) * unit, near: Math.min(sh / (2 * tan), sw / (2 * tan * (W / H))) * .985, dir: rect.left + rect.width / 2 < W / 2 ? 1 : -1 };
        locked = true; cancelAnimationFrame(raf); raf = 0; document.body.append(host); place(0); if (owner && owner !== v) copy(owner); owner = v; size(v); draw(v); host.append(canvas); void host.offsetWidth; host.classList.add('on');
        const pw = shape === 'phone' ? 390 : 1280, k = H / (2 * tan * s.near) * sw / pw, boxes = (v.boxes && v.boxes[id] || {})[pw]; // k = size of one picture pixel on the last frame
        s.land = boxes && (W >= 900) === (pw === 1280) ? { k, x: W / 2 - pw / 2 * k, pw, src: map.image.src, boxes } : 1;
        s.clock = setTimeout(go, FLY); s.t0 = performance.now(); loop();
      },
      frame() { return false; }, fit(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); },
      stop(fade) {
        if (!s) return; clearTimeout(s.clock); cancelAnimationFrame(s.raf); s.screen.style.viewTransitionName = canvas.style.viewTransitionName = ''; s = null; host.classList.remove('on');
        const off = () => { host.remove(); locked = false; owner = null; if (!dead) pick(); }; if (fade) setTimeout(off, 260); else off();
      },
      active: () => !!s, state: () => s, place: t => { place(t); size(v); draw(v); },
    };
    function place(t) { // t in ms
      const out = smooth(range(t, 0, 420)) * (1 - easeInOut(range(t, 330, FLY - 40))), k = easeInOut(range(t, 180, FLY)), d = Math.exp(lerp(Math.log(s.far), Math.log(s.near), k)) * (1 + .16 * out);
      camera.position.set(s.x * (1 - k), lerp(s.y, s.edge - s.near * tan, k), d); camera.rotation.set(0, 0, 0); turn.rotation.set(-.05 * out, s.dir * 14 * RAD * out, 0); if (s.top) s.u.va.value.y = s.top - s.slid * (1 - easeInOut(range(t, 0, 700)));
    }
    function loop() { if (!s || dead) return; const t = performance.now() - s.t0; place(Math.min(t, FLY)); draw(v); stats.fly = (stats.fly || []).concat(t).slice(-200); if (t < FLY) s.raf = requestAnimationFrame(loop); }
    function go() { if (!s) return; try { place(FLY); if (!dead) draw(v); } catch (e) { } s.screen.style.viewTransitionName = 'none'; try { sessionStorage.setItem('landed', JSON.stringify(s.land)); } catch (e) { } location.href = s.href; }
    addEventListener('keydown', e => { if (e.key === 'Escape' && s) v.stop(true); });
    addEventListener('pageshow', e => { if (e.persisted && s) v.stop(true); }); // back from the demo: the frozen picture fades away
    return v;
  }
  /** called by the demos section: true = the flight has started and will open the link itself */
  function flight({ link, shape, id, screen, picture }) {
    try {
      const v = views.fly; if (dead || locked || !v || !v.ready || calm() || q === 2) return false; const map = v.maps && v.maps[shape + id]; if (!map) return false;
      const b = screen.getBoundingClientRect(); if (b.bottom < 60 || b.top > innerHeight - 60) return false;
      const p = picture.getBoundingClientRect(), slid = clamp((b.top - p.top) / Math.max(1, p.height)); v.start({ shape, id, map, rect: b, slid, href: link.href, screen }); return true;
    } catch (e) { console.warn('3d: flight', e && e.message); if (views.fly) views.fly.stop(); return false; }
  }
  /** finger or mouse near the button: have the picture on the graphics chip before the click */
  async function prepare(shape, id) { if (dead) return; if (!views.fly) { if (!views.hero || !views.hero.ready || locked) return; await add('fly'); const v = views.fly; if (v) { v.maps = {}; r.compile(v.scene, v.camera); fetch('img/posters/boxes.json').then(x => x.json()).then(x => { v.boxes = x; }).catch(() => { }); } } const v = views.fly; if (v) try { v.maps[shape + id] = await v.warm(shape, id); } catch (e) { } }

  /* ---------- start ---------- */
  const make = { hero, layers: sheets, gold, fly };
  async function add(name) {
    if (views[name] || dead) return; const host = name === 'fly' ? null : $(`[data-view="${name}"]`); if (name !== 'fly' && !host) return;
    const v = views[name] = make[name](host); v.name = name;
    try { await v.build(); } catch (e) { console.warn('3d:', name, e && e.message); delete views[name]; return; }
    if (name !== 'fly' && !locked) { pick(); if (!HOLD) prime(v); }
  }
  let near = null;
  /** the page's own 3D starts here (after the intro, or at once without it) */
  function begin() {
    if (dead || near) return;
    near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); add(e.target.dataset.view); } }), { rootMargin: '100% 0px' });
    $$('[data-view]').forEach(h => near.observe(h));
  }
  /** the intro film borrows the renderer and the canvas */
  function lend(overlay) { locked = true; overlay.append(canvas); return { renderer: r, canvas }; }
  function giveBack() { canvas.removeAttribute('style'); canvas.remove(); r.setRenderTarget(null); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.setClearColor(0, 0); r.autoClear = true; r.info.autoReset = true; locked = false; }
  const api = { views, stats, wake, begin, lend, giveBack, flight, prepare, die, gl: r, hold: HOLD, quality: () => q, isDead: () => dead,
    pose(name, o) { const v = views[name]; v.pose(o || {}); take(v); size(v); draw(v); },
    /** tools: average milliseconds of one full draw, waiting for the graphics chip each time */
    bench(name, n = 60) { const v = views[name]; take(v); size(v); const gl = r.getContext(), px = new Uint8Array(4); draw(v); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { v.pose(name === 'hero' ? { y: i / n } : name === 'layers' ? { o: i / n } : { lx: i / n * 40 - 20 }); draw(v); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return { ms: (performance.now() - t) / n, tris: r.info.render.triangles, calls: r.info.render.calls, size: [canvas.width, canvas.height] }; } };
  window.__stage = api; return api;
}
