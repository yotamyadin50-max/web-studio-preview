// The 3D intro: the first screen of the site is BUILT in space, block by block, then the camera flies into it
// and it becomes the real page. Every block is measured from the real DOM ([data-intro] elements), so the last
// 3D frame and the page under it line up and the hand-over has no jump.
//
// data-intro kinds:  text  = one line of text         lines = a paragraph (drawn line by line)
//                    btn   = a button                  box   = a panel (background, border, radius)
//                    frame = a screen with an <img>
//                    shot = the hero's 3D object: its closed still picture, with a glowing silhouette as the wireframe
// Timeline (seconds) is in TL below. The whole film is a pure function of time: frame(t).
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, range, ease, easeInOut, smooth } from './util.js';

const TL = { firstBlock: .15, buildEnd: 2.1, flyStart: 2.15, flyEnd: 3.5, fadeStart: 3.5, end: 3.95 };
const C = { bg: '#070C22', space: '#040716', cyan: '#45D4FF', gold: getComputedStyle(document.documentElement).getPropertyValue('--action').trim() || '#FFC45C', cream: '#F6EEDD' };
const FOV = 32, GAP = 7, BASE = 10;

const css = el => getComputedStyle(el);
const px = v => parseFloat(v) || 0;
function rr(g, x, y, w, h, r) {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  g.beginPath(); g.moveTo(x + a, y); g.lineTo(x + w - b, y); g.arcTo(x + w, y, x + w, y + b, b); g.lineTo(x + w, y + h - c); g.arcTo(x + w, y + h, x + w - c, y + h, c);
  g.lineTo(x + d, y + h); g.arcTo(x, y + h, x, y + h - d, d); g.lineTo(x, y + a); g.arcTo(x, y, x + a, y, a); g.closePath();
}
function seeded(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }

/** the words of a paragraph grouped into visual lines: [{text, left, right, top, bottom}] */
function linesOf(el) {
  const out = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const re = /\S+/g; let m;
    while ((m = re.exec(n.data))) {
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getBoundingClientRect();
      if (!b.width) continue;
      let line = out.find(l => Math.abs(l.mid - (b.top + b.bottom) / 2) < b.height * .5);
      if (!line) out.push(line = { words: [], left: 1e9, right: -1e9, top: b.top, bottom: b.bottom, mid: (b.top + b.bottom) / 2 });
      // a word glued to the previous one (no space between two text nodes) stays glued
      const glued = m.index === 0 && line.words.length && n.previousSibling === null && !/\s$/.test(line.lastData || ' ');
      if (glued) line.words[line.words.length - 1] += m[0]; else line.words.push(m[0]);
      line.lastData = n.data; line.left = Math.min(line.left, b.left); line.right = Math.max(line.right, b.right); line.top = Math.min(line.top, b.top); line.bottom = Math.max(line.bottom, b.bottom);
    }
  }
  return out.map(l => ({ text: l.words.join(' '), left: l.left, right: l.right, top: l.top, bottom: l.bottom }));
}

const shotImg = el => el.querySelector('.shut img');
/** draw one [data-intro] element into two canvases: the finished look and its wireframe */
function paint(el, kind, rect, dpr) {
  const pad = 6, w = rect.width, h = rect.height, st = css(el);
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil((w + pad * 2) * dpr); c.height = Math.ceil((h + pad * 2 + 6) * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); g.translate(pad, pad); return [c, g]; };
  const [fillC, g] = mk(), [wireC, q] = mk();
  const font = s => `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  const radius = Math.min(px(st.borderTopLeftRadius), w / 2, h / 2);
  const wireBox = (x, y, ww, hh, r, fill = .07) => { rr(q, x + 1, y + 1, ww - 2, hh - 2, Math.max(0, r - 1)); q.fillStyle = `rgba(255,255,255,${fill})`; q.fill(); q.lineWidth = 1.6; q.strokeStyle = '#fff'; q.stroke(); }; // white: the material tints it cyan or gold
  const text = (ctx, s, str, x, y, align) => { ctx.font = font(s); ctx.fillStyle = s.color; ctx.direction = 'rtl'; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, x, y); };
  const metrics = s => { g.font = font(s); const m = g.measureText('אבגp'); return [m.fontBoundingBoxAscent || px(s.fontSize) * .8, m.fontBoundingBoxDescent || px(s.fontSize) * .25]; };

  if (kind === 'text') {
    const [asc, desc] = metrics(st), pt = px(st.paddingTop), pb = px(st.paddingBottom), pr = px(st.paddingRight);
    text(g, st, el.textContent.trim(), w - pr, pt + (h - pt - pb - asc - desc) / 2 + asc, 'right');
    const bh = Math.max(6, Math.min(h * .42, 40)); wireBox(0, (h - bh) / 2, w, bh, bh / 2, .16);
  } else if (kind === 'lines') {
    const [asc] = metrics(st);
    for (const l of linesOf(el)) {
      text(g, st, l.text, l.right - rect.left, l.top - rect.top + asc, 'right');
      const lh = l.bottom - l.top, bh = Math.max(5, lh * .34); wireBox(l.left - rect.left, l.top - rect.top + (lh - bh) / 2, l.right - l.left, bh, bh / 2, .16);
    }
  } else if (kind === 'btn') {
    const fill = el.classList.contains('btn-fill'), [asc, desc] = metrics(st), small = el.classList.contains('head-mail');
    if (!small) { rr(g, 0, 5, w, h, radius); g.fillStyle = fill ? '#B97F1E' : 'rgba(246,238,221,.45)'; g.fill(); }
    rr(g, 0, 0, w, h, radius); g.fillStyle = small ? C.bg : fill ? C.gold : '#0d1740'; g.fill();
    if (!fill) { rr(g, 1, 1, w - 2, h - 2, radius - 1); g.lineWidth = 2; g.strokeStyle = C.cream; g.stroke(); }
    text(g, st, el.textContent.trim(), w / 2, (h - asc - desc) / 2 + asc, 'center');
    wireBox(0, 0, w, h, radius, .12);
  } else if (kind === 'box') {
    rr(g, 0, 0, w, h, radius); g.fillStyle = st.backgroundColor; g.fill();
    const bw = px(st.borderTopWidth); if (bw) { rr(g, bw / 2, bw / 2, w - bw, h - bw, radius - bw / 2); g.lineWidth = bw; g.strokeStyle = st.borderTopColor; g.stroke(); }
    else { rr(g, .5, .5, w - 1, h - 1, radius); g.lineWidth = 1; g.strokeStyle = 'rgba(246,238,221,.22)'; g.stroke(); }
    const bar = el.querySelector(':scope > .browser-bar');
    if (bar) { // window bar: three dots and the address pill
      const b = bar.getBoundingClientRect(), bh = b.height; g.save(); rr(g, 0, 0, w, h, radius); g.clip(); g.fillStyle = css(bar).backgroundColor; g.fillRect(0, 0, w, bh);
      g.fillStyle = 'rgba(246,238,221,.28)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(19 + i * 17, bh / 2, 5, 0, 7); g.fill(); }
      rr(g, 14 + 3 * 17 + 5, bh / 2 - 8, w - 14 - 3 * 17 - 5 - 14, 16, 8); g.fillStyle = 'rgba(7,12,34,.55)'; g.fill(); g.restore();
    }
    wireBox(0, 0, w, h, radius, .05);
  } else if (kind === 'frame') {
    const img = el.querySelector('img'), inBrowser = !!el.closest('.browser'), rad = inBrowser ? [0, 0, 14, 14] : radius;
    g.save(); rr(g, 0, 0, w, h, rad); g.clip(); g.fillStyle = '#05081a'; g.fillRect(0, 0, w, h);
    if (img && img.complete && img.naturalWidth) { const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * k; g.drawImage(img, (w - dw) / 2, 0, dw, img.naturalHeight * k); }
    g.restore();
    // wireframe of a page: picture box with a diagonal, a title bar, a button
    wireBox(0, 0, w, h, Array.isArray(rad) ? 10 : rad, .05);
    q.beginPath(); q.moveTo(w * .08, h * .1); q.lineTo(w * .92, h * .5); q.moveTo(w * .92, h * .1); q.lineTo(w * .08, h * .5); q.lineWidth = 1.2; q.strokeStyle = 'rgba(255,255,255,.6)'; q.stroke();
    wireBox(w * .08, h * .1, w * .84, h * .4, 6, .04); wireBox(w * .3, h * .58, w * .62, Math.max(6, h * .05), 4, .2); wireBox(w * .56, h * .7, w * .36, Math.max(8, h * .08), 6, .2);
  }
  if (kind === 'shot') {
    const img = shotImg(el);
    if (img && img.naturalWidth) {
      const k = Math.min(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * k, dh = img.naturalHeight * k; // same as object-fit: contain
      for (const x of [g, q]) x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(255,255,255,.22)'; q.fillRect(-pad, -pad, w + pad * 2, h + pad * 2 + 6); q.globalCompositeOperation = 'source-over';
    }
  }
  return { fillC, wireC, pad, extra: 6 };
}

function tex(canvas) { const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

/** the hero background exactly as the CSS paints it (two glows and the faded grid) */
function paintGround(W, H, dpr) {
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
  const hero = document.querySelector('.hero-bg'), hr = hero ? hero.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const glow = (cx, cy, rx, ry, rgb, a, stop) => { g.save(); g.translate(hr.left + cx * hr.width, hr.top + cy * hr.height); g.scale(rx * hr.width, ry * hr.height); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(stop, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); };
  if (hero) {
    glow(.46, 1, .30, .40, '255,196,92', .26, .7); glow(.20, .55, .52, .78, '47,107,255', .62, .72);
    const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const q = m.getContext('2d'); q.scale(dpr, dpr);
    q.fillStyle = 'rgba(69,212,255,.09)'; for (let x = hr.left; x < W; x += 64) q.fillRect(x, 0, 1, H); for (let y = hr.top; y < H; y += 64) q.fillRect(0, y, W, 1);
    q.globalCompositeOperation = 'destination-in'; q.translate(hr.left + .3 * hr.width, hr.top + .5 * hr.height); q.scale(.7 * hr.width, .7 * hr.height);
    const gr = q.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, '#000'); gr.addColorStop(.75, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(-2, -2, 4, 4);
    g.drawImage(m, 0, 0, W, H);
  }
  return c;
}

/** renderer and canvas are borrowed from the stage (js/stage.js) and given back when the film is over */
export async function playIntro({ overlay, root, renderer, canvas }) {
  const hold = /[?&]introhold=1/.test(location.search);
  // everything the film draws must be loaded first (never longer than 1.5 s)
  const imgs = [...document.querySelectorAll('[data-intro="shot"] .shut img')];
  await Promise.race([Promise.all([document.fonts.ready, ...imgs.map(i => i.decode ? i.decode().catch(() => { }) : 0)]), new Promise(r => setTimeout(r, 1500))]);
  if (scrollY > 4) return;
  overlay.classList.add('run');

  const W = document.documentElement.clientWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  canvas.style.width = W + 'px';
  const D = (H / 2) / Math.tan(FOV / 2 * Math.PI / 180);
  const scene = new T.Scene(); scene.background = new T.Color(C.space);
  const camera = new T.PerspectiveCamera(FOV, W / H, 10, D * 12);
  const rnd = seeded(41);

  // ----- the page sheet and the space around it -----
  const ground = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: tex(paintGround(W, H, dpr)) })); scene.add(ground);
  const edgeC = document.createElement('canvas'); edgeC.width = 1024; edgeC.height = Math.round(1024 * H / W);
  { const g = edgeC.getContext('2d'); g.strokeStyle = C.cyan; g.lineWidth = 1.5; g.strokeRect(1.5, 1.5, edgeC.width - 3, edgeC.height - 3); }
  const edge = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: tex(edgeC), transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: new T.Color(1.5, 1.5, 1.5) })); edge.position.z = 1; scene.add(edge);
  // a thin glass side and a faint reflection, so the first frame already looks like an object
  const slab = new T.Mesh(new T.BoxGeometry(W, H, 16), new T.MeshBasicMaterial({ color: '#2b78d8', transparent: true, opacity: .5, depthWrite: false })); slab.position.z = -9; slab.renderOrder = -2; scene.add(slab);
  const mirror = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: ground.material.map, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })); mirror.scale.y = -1; mirror.position.y = -H * 1.26; mirror.renderOrder = -1; scene.add(mirror);
  // floor grid far below: gives the space a horizon
  const gridC = document.createElement('canvas'); gridC.width = gridC.height = 128; { const g = gridC.getContext('2d'); g.strokeStyle = 'rgba(69,160,255,.8)'; g.lineWidth = 1; g.strokeRect(0, 0, 128, 128); }
  const gridT = tex(gridC); gridT.wrapS = gridT.wrapT = T.RepeatWrapping; gridT.repeat.set(90, 90);
  const fadeC = document.createElement('canvas'); fadeC.width = fadeC.height = 256; { const g = fadeC.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, '#777'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  const floor = new T.Mesh(new T.PlaneGeometry(W * 14, W * 14), new T.MeshBasicMaterial({ map: gridT, alphaMap: new T.CanvasTexture(fadeC), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .5 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -H * .62; scene.add(floor);
  // backdrop: a deep blue glow far behind the sheet and a warm one to the side, so the space is not flat black
  const glowT = new T.CanvasTexture(fadeC);
  const back = new T.Mesh(new T.PlaneGeometry(W * 7, W * 5), new T.MeshBasicMaterial({ map: glowT, color: '#1a3fb0', transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .55 })); back.position.set(-W * .3, H * .2, -D * 1.4); back.renderOrder = -5; scene.add(back);
  const warm = new T.Mesh(new T.PlaneGeometry(W * 2.6, W * 2.6), new T.MeshBasicMaterial({ map: glowT, color: C.gold, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .06 })); warm.position.set(W * 1.1, -H * .2, -D * .5); warm.renderOrder = -4; scene.add(warm);
  // dust in the light
  const N = 420, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), cg = new T.Color(C.gold), cc = new T.Color(C.cyan);
  for (let i = 0; i < N; i++) { pos.set([(rnd() - .5) * W * 3.2, (rnd() - .4) * H * 2.6, (rnd() - .25) * D * 1.6], i * 3); const c = rnd() > .3 ? cg : cc, k = .5 + rnd(); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  const dustG = new T.BufferGeometry(); dustG.setAttribute('position', new T.BufferAttribute(pos, 3)); dustG.setAttribute('color', new T.BufferAttribute(col, 3));
  const dotC = document.createElement('canvas'); dotC.width = dotC.height = 64; { const g = dotC.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const dust = new T.Points(dustG, new T.PointsMaterial({ size: Math.max(7, W * .006), map: new T.CanvasTexture(dotC), vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); dust.renderOrder = 999; scene.add(dust);
  // a band of light that crosses the sheet when it is finished
  const bandC = document.createElement('canvas'); bandC.width = 256; bandC.height = 4; { const g = bandC.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 4); }
  const band = new T.Mesh(new T.PlaneGeometry(W * .3, H * 2.4), new T.MeshBasicMaterial({ map: tex(bandC), transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: C.cyan, opacity: 0 })); band.rotation.z = -.35; band.renderOrder = 900; scene.add(band);

  // ----- the blocks: one per [data-intro] element on the first screen -----
  const shadowC = document.createElement('canvas'); shadowC.width = shadowC.height = 128; { const g = shadowC.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 22; g.fillStyle = '#000'; g.fillRect(30, 30, 68, 68); }
  const shadowT = new T.CanvasTexture(shadowC);
  const els = [...document.querySelectorAll('[data-intro]')].map(el => ({ el, kind: el.dataset.intro, rect: el.getBoundingClientRect() })).filter(b => b.rect.width > 2 && b.rect.height > 2 && b.rect.top < H && b.rect.bottom > 0 && b.kind !== 'bar');
  const stagger = Math.min(.12, (TL.buildEnd - TL.firstBlock - 1) / Math.max(1, els.length));
  const blocks = els.map(({ el, kind, rect }, k) => {
    const p = paint(el, kind, rect, dpr), pw = rect.width + p.pad * 2, ph = rect.height + p.pad * 2 + p.extra;
    const geo = new T.PlaneGeometry(pw, ph), g = new T.Group();
    const fill = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex(p.fillC), transparent: true, opacity: 0, depthWrite: false }));
    const wire = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex(p.wireC), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 }));
    const big = kind === 'box' || kind === 'frame' || kind === 'btn';
    const shadow = big ? new T.Mesh(new T.PlaneGeometry(pw * 1.5, ph * 1.5), new T.MeshBasicMaterial({ map: shadowT, transparent: true, opacity: 0, depthWrite: false })) : null;
    fill.renderOrder = 10 + k * 2; wire.renderOrder = 11 + k * 2; if (shadow) { shadow.renderOrder = 5; scene.add(shadow); }
    g.add(fill, wire); scene.add(g);
    const a = rnd() * 6.283, home = new T.Vector3(rect.left + rect.width / 2 - W / 2, H / 2 - (rect.top + rect.height / 2) - p.extra / 2, 0);
    return { g, fill, wire, shadow, home, k, t0: TL.firstBlock + k * stagger, from: new T.Vector3(Math.cos(a) * W * .55, Math.sin(a) * H * .5 + H * .1, 380 + rnd() * 520), rot: new T.Euler((rnd() - .5) * 1.6, (rnd() - .5) * 1.8, (rnd() - .5) * .9), gold: kind === 'btn' };
  });

  // ----- bloom -----
  const rt = new T.WebGLRenderTarget(W * dpr, H * dpr, { type: T.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W * dpr, H * dpr);
  const bloom = new UnrealBloomPass(new T.Vector2(W * dpr, H * dpr), .55, .6, 1.0);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

  const cGold = new T.Color(1, .72, .3), cCyan = new T.Color(.2, .78, 1);
  function frame(t) {
    const fly = easeInOut(range(t, TL.flyStart, TL.flyEnd)), explode = 1 - easeInOut(range(t, TL.flyStart + .15, TL.flyEnd - .2)), build = clamp(t / TL.flyStart);
    // camera: slow orbit while it is built, then straight in until the sheet fills the screen exactly
    const yaw = lerp(lerp(-.62, -.4, smooth(build)), 0, fly), pitch = lerp(lerp(.30, .2, smooth(build)), 0, fly), dist = lerp(lerp(1.75, 1.5, smooth(build)), 1, fly) * D;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(0, 0, 0);
    const sheet = ease(range(t, -.3, .7));
    slab.material.opacity = .5 * (1 - fly); mirror.material.opacity = .14 * sheet * (1 - fly); slab.scale.copy(edge.scale.set(1, 1, 1).multiplyScalar(lerp(.86, 1, sheet)));
    ground.material.color.setScalar(lerp(.0, 1, sheet)); edge.material.opacity = sheet * (1 - fly);
    floor.material.opacity = .3 * sheet * (1 - fly); back.material.opacity = .55 * (1 - fly); warm.material.opacity = .06 * (1 - fly); dust.material.opacity = .9 * (1 - fly * fly); dust.rotation.y = t * .03; dust.position.y = t * 14;
    const sweep = range(t, TL.flyStart - .1, TL.flyEnd - .25); band.material.opacity = .16 * Math.sin(Math.PI * sweep); band.position.set(lerp(-W * .9, W * .9, sweep), 0, BASE + blocks.length * GAP + 4);
    for (const b of blocks) {
      const a = ease(range(t, b.t0, b.t0 + .8)), fill = range(t, b.t0 + .62, b.t0 + 1.0), z = (BASE + b.k * GAP) * explode + 3; // +3: never in the same plane as the sheet (that flickers into stripes)
      b.g.position.set(lerp(b.home.x + b.from.x, b.home.x, a), lerp(b.home.y + b.from.y, b.home.y, a), lerp(b.from.z, 0, a) + z);
      b.g.rotation.set(b.rot.x * (1 - a), b.rot.y * (1 - a), b.rot.z * (1 - a)); b.g.scale.setScalar(lerp(.6, 1, a));
      b.fill.material.opacity = fill;
      const flash = Math.sin(Math.PI * range(t, b.t0 + .55, b.t0 + 1.05));
      b.wire.material.opacity = range(t, b.t0, b.t0 + .15) * (1 - fill) * (1 - fly);
      b.wire.material.color.copy(b.gold ? cGold : cCyan).multiplyScalar(1.25 + 2.4 * flash); // buttons glow gold, the rest just brighten
      b.wire.position.z = 1;
      if (b.shadow) { b.shadow.position.set(b.home.x - z * .22, b.home.y - z * .3, Math.max(.5, z - GAP * .9)); b.shadow.material.opacity = .5 * fill * a * explode; }
    }
    bloom.strength = lerp(.55, 0, range(t, TL.flyStart + .4, TL.flyEnd - .1));
    composer.render();
  }

  // ----- run -----
  return new Promise(resolve => {
    let raf = 0, start = 0, ended = false, guard = 0;
    const finish = () => {
      if (ended) return; ended = true; cancelAnimationFrame(raf); clearTimeout(guard);
      overlay.classList.add('out'); off();
      setTimeout(() => { composer.dispose(); rt.dispose(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); renderer.setRenderTarget(null); canvas.removeEventListener('webglcontextlost', finish); resolve(); }, 460);
    };
    // the film plays through: only Escape ends it early. Meanwhile the page underneath must not scroll away.
    const keep = e => e.preventDefault();
    const onKey = e => { if (e.key === 'Escape') finish(); else if ([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.preventDefault(); };
    const off = () => { ['wheel', 'touchmove'].forEach(n => overlay.removeEventListener(n, keep)); removeEventListener('keydown', onKey); };
    if (hold) { window.__intro = { seek: t => frame(t), end: finish, TL, blocks: blocks.length }; frame(0); return; }
    ['wheel', 'touchmove'].forEach(n => overlay.addEventListener(n, keep, { passive: false })); addEventListener('keydown', onKey);
    guard = setTimeout(finish, (TL.end + 3) * 1000); // never stuck, even if frames stop coming
    canvas.addEventListener('webglcontextlost', finish);
    const tick = now => {
      if (ended) return; if (!start) start = now;
      const t = (now - start) / 1000; frame(Math.min(t, TL.end));
      if (t >= TL.fadeStart) return finish();
      raf = requestAnimationFrame(tick);
    };
    frame(0); raf = requestAnimationFrame(tick);
  });
}
