// Shared 3D parts: studio light, computer, phone, layers, golden letters. Everything is built in code; pictures come from img/.
// Units: 1 = 1 cm for the devices. Used only by js/stage.js.
import * as T from 'three';

export function makeRenderer(canvas) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false });
  r.setClearColor(0, 0); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1; return r;
}

/* ---------- light ---------- */
/** a lamp panel that fades at its edges, like a real soft box: this is what gives metal a gradient instead of one flat grey */
const falloff = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128);
  const f = v => { const e = Math.min(v, 1 - v) / .38; return e >= 1 ? 1 : e * e * (3 - 2 * e); };
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const i = (y * 128 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = 255 * f((x + .5) / 128) * f((y + .5) / 128); }
  g.putImageData(d, 0, 0); return new T.CanvasTexture(c); };
/** what the metal mirrors. night: the devices. gold: the letters. day: the layers (bright paper studio) */
export function studio(renderer, kind = 'night') {
  const s = new T.Scene(), map = falloff();
  const dome = { night: ['#2A3769', '#0A0F26'], gold: ['#6A4A28', '#5E4120'], day: ['#FFF9EE', '#D9CBB0'] }[kind].map(c => new T.Color(c));
  const ball = new T.SphereGeometry(80, 48, 24), p = ball.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
  for (let i = 0; i < p.count; i++) { c.copy(dome[1]).lerp(dome[0], T.MathUtils.smoothstep(p.getY(i) / 80, -.5, .7)); col.set([c.r, c.g, c.b], i * 3); }
  ball.setAttribute('color', new T.BufferAttribute(col, 3)); s.add(new T.Mesh(ball, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const soft = (w, h, x, y, z, color, power, order = 1) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.renderOrder = order; s.add(m); };
  if (kind === 'night') {
    soft(80, 22, 0, 44, 16, '#FFF4E4', 11);        // long box above: the bright line along every edge
    soft(16, 60, -46, 8, 14, '#4F7DFF', 9);        // blue side
    soft(12, 52, 46, 8, 16, '#FFBE78', 8);         // warm side
    soft(34, 30, 36, -8, 46, '#FFE6CC', 2.3);      // low front right: gives the front edge of the computer its light to dark run
    soft(90, 46, -14, 40, -44, '#DDE4FF', 3.1);    // broad sheet behind and above: the keyboard deck and the closed lid mirror it
    soft(34, 40, -24, 8, 52, '#FFF1DC', 1.7);      // front left fill
  } else if (kind === 'gold') {
    soft(110, 20, 0, 46, 22, '#FFF6E0', 7);       // top line
    soft(20, 64, -50, 4, 20, '#5E8CFF', 5);        // a cool rim on the left sides: separates gold from the blue ground
    soft(16, 60, 50, 2, 22, '#FFD9A0', 9);
    // the wall in front: tall panels with dark gaps, so a flat letter face runs from pale to deep as it turns
    soft(30, 64, -26, 6, 50, '#FFF3DC', 2.7); soft(14, 60, 0, 4, 58, '#FFE9C4', 1.3); soft(26, 54, 24, 8, 50, '#FFF0D6', 1.9);
    soft(110, 34, 0, -34, 36, '#E0B468', 2.3);     // warm bounce from below
    soft(26, 40, -40, -26, 22, '#6E8FE0', 1.4);    // weak cool fill, left and below: the sides read bronze, not black
  } else {
    soft(80, 30, 0, 46, 14, '#FFFFFF', 5); soft(26, 60, -48, 10, 16, '#BFD3FF', 2.4); soft(22, 60, 48, 8, 18, '#FFE2BC', 2.6); soft(12, 60, -16, 14, 52, '#FFFFFF', 3);
  }
  const g = new T.PMREMGenerator(renderer), rt = g.fromScene(s, .012); g.dispose(); map.dispose();
  s.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); return rt.texture;
}

/* ---------- shapes ---------- */
function rounded(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
/** a rounded slab lying in the XY plane, thickness d along Z, centred, soft bevel. The bevel is smooth-shaded, the flat faces stay flat. */
export function slab(w, h, d, r, bevel, fine = 18) {
  const g = new T.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, Math.max(.01, r - bevel)), { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: fine > 6 ? 6 : 2, curveSegments: fine });
  g.translate(0, 0, -(d - bevel * 2) / 2); return soften(g);
}
/** extruded shapes come with one normal per facet, which shows as stripes on rounded metal: average the normals of touching facets under ~40 degrees */
function soften(g, limit = .76) {
  const p = g.attributes.position, n = g.attributes.normal, at = new Map(), out = new Float32Array(n.count * 3);
  const key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  // facet normals weighted by facet area: big flat faces stay flat
  const area = new Float32Array(p.count), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); const s = b.cross(c); area[i] = area[i + 1] = area[i + 2] = s.length(); s.normalize(); for (let k = 0; k < 3; k++) n.setXYZ(i + k, s.x, s.y, s.z); }
  for (let i = 0; i < p.count; i++) { const k = key(i); let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); }
  for (const l of at.values()) for (const i of l) {
    let x = 0, y = 0, z = 0; const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    if (Math.abs(nz) > .9999) { out[i * 3 + 2] = Math.sign(nz); continue; } // the flat front and back stay perfectly flat: no triangles show in the gold
    for (const j of l) { const jx = n.getX(j), jy = n.getY(j), jz = n.getZ(j); if (Math.abs(jz) > .9999) continue; if (nx * jx + ny * jy + nz * jz > limit) { x += jx * area[j]; y += jy * area[j]; z += jz * area[j]; } }
    const m = Math.hypot(x, y, z) || 1; out[i * 3] = x / m; out[i * 3 + 1] = y / m; out[i * 3 + 2] = z / m;
  }
  g.setAttribute('normal', new T.BufferAttribute(out, 3)); return g;
}
/** the front of a letter keeps its flat shape, but its normals lean out from the middle (linear, so no triangle shows): the mirrored light runs from bright at the top to deep at the foot */
function dome(g, up = .074, side = .03) {
  const p = g.attributes.position, n = g.attributes.normal; g.computeBoundingBox(); const c = g.boundingBox.getCenter(new T.Vector3()), v = new T.Vector3();
  for (let i = 0; i < p.count; i++) if (n.getZ(i) > .9999) { v.set((p.getX(i) - c.x) * side, (p.getY(i) - c.y) * up, 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** flat rounded picture with proper UVs */
export function card(w, h, r) { const g = new T.ShapeGeometry(rounded(w, h, r), 18), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; }
/** many small parts as one object (one draw call): [[geometry, x, y, z], ...] */
function merge(parts) {
  let n = 0; parts.forEach(([g]) => { n += g.attributes.position.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const [g, x, y, z] of parts) { const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++, o++) { P[o * 3] = p.getX(i) + x; P[o * 3 + 1] = p.getY(i) + y; P[o * 3 + 2] = p.getZ(i) + z; N[o * 3] = m.getX(i); N[o * 3 + 1] = m.getY(i); N[o * 3 + 2] = m.getZ(i); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
}
/** a soft shadow of a rounded box lying on the floor: blur in the same units */
export function shadow(w, d, blur, opacity) {
  const k = 256 / (Math.max(w, d) + blur * 4), W = w + blur * 4, D = d + blur * 4, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(D * k);
  const x = c.getContext('2d'); x.shadowColor = '#000'; x.shadowBlur = blur * k * 2; x.shadowOffsetX = 1000; x.fillStyle = '#000'; x.fillRect(blur * 2 * k - 1000, blur * 2 * k, w * k, d * k);
  const m = new T.Mesh(new T.PlaneGeometry(W, D), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -5; return m;
}

/* ---------- materials ---------- */
const metal = (color, roughness) => new T.MeshStandardMaterial({ color, metalness: 1, roughness });
/** glass that only adds reflections, so a picture under it keeps its exact colours */
const glassMat = strength => new T.MeshPhysicalMaterial({ color: '#000', metalness: 0, roughness: .06, transparent: true, blending: T.AdditiveBlending, envMapIntensity: strength, depthWrite: false });
/** a lit screen: two pictures and a soft top-to-bottom wipe between them (p 0..1), brightness, and the visible window of a tall picture */
export function screenMat() {
  return new T.ShaderMaterial({
    toneMapped: false,
    uniforms: { a: { value: null }, b: { value: null }, p: { value: 0 }, on: { value: 1 }, va: { value: new T.Vector2(1, 0) }, vb: { value: new T.Vector2(1, 0) } }, // v = (height, offset) of the window
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D a, b; uniform float p, on; uniform vec2 va, vb; const vec3 off = vec3(.0015, .0021, .0048);
      void main(){ vec3 c = texture2D(a, vec2(u.x, u.y * va.x + va.y)).rgb;
        if (p > 0.) { float e = (1. - u.y) - p * 1.06; c = mix(texture2D(b, vec2(u.x, u.y * vb.x + vb.y)).rgb, c, smoothstep(-.06, 0., e)); }
        gl_FragColor = vec4(mix(off, c, on), 1.); #include <colorspace_fragment>
      }`.replace('; #include', ';\n#include'),
  });
}

/* ---------- the computer ---------- */
export const SCREEN = [29.6, 18.5];
const ROWS = [ // width of every key in key units, and the Hebrew letters printed on them
  [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], '; 1 2 3 4 5 6 7 8 9 0 - = '],
  [[1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], ' / \' ק ר א ט ו ן ם פ ] ['],
  [[1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75], ' ש ד ג כ ע י ח ל ך ף'],
  [[2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], ' ז ס ב ה נ מ צ ת ץ .'],
  [[1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1], ''],
];
/** group.userData = { lid, screen, spill, setLid(0 closed .. 1 open 108 degrees) } */
export function laptop() {
  const g = new T.Group(), W = 31, D = 21.6, top = .53, U = 26.7 / 14.5, V = 1.84;
  const body = metal('#C4CAD8', .3), black = new T.MeshStandardMaterial({ color: '#04050B', roughness: .4 });
  const flat = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); g.add(m); return m; };
  flat(slab(W, D, 1.05, 1.3, .2), body, 0, 0, 0);
  flat(slab(W - 2.4, D - 2.4, .3, .8, .1, 8), black, 0, -.56, 0);                                      // feet plate: a thin dark gap between the body and the desk
  flat(card(5.2, .34, .16), new T.MeshStandardMaterial({ color: '#2A3148', roughness: .5, metalness: 1 }), 0, top + .004, D / 2 - .36); // the finger notch
  // keyboard
  const wellZ = -4.05, wellH = 5 * V + 1.35;
  flat(card(27.3, wellH, .5), new T.MeshStandardMaterial({ color: '#070912', metalness: .4, roughness: .55, emissive: '#3E6BFF', emissiveIntensity: .1 }), 0, top + .004, wellZ);
  const parts = [], z0 = wellZ - wellH / 2 + .22, ink = document.createElement('canvas'), k = 56; ink.width = Math.round(27.3 * k); ink.height = Math.round(wellH * k);
  const q = ink.getContext('2d'); q.fillStyle = 'rgba(226,234,255,.82)'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `600 ${.72 * k}px Assistant, Arial, sans-serif`;
  const keyGeo = {}, key = (w, h) => keyGeo[w + '|' + h] || (keyGeo[w + '|' + h] = slab(w * U - .2, h - .2, .2, .22, .06, 5));
  for (let i = 0; i < 14; i++) parts.push([key(14.5 / 14, .9), (i + .5) * 26.7 / 14 - 13.35, -(z0 + .45), top + .1]);
  ROWS.forEach(([ws, letters], r) => {
    let x = -13.35; const z = z0 + .9 + (r + .5) * V, names = letters.split(' ');
    ws.forEach((w, i) => { const cx = x + w * U / 2; parts.push([key(w, V), cx, -z, top + .1]); x += w * U; if (names[i]) q.fillText(names[i], (cx + 13.65) * k, (z - wellZ + wellH / 2) * k); });
  });
  const keys = new T.Mesh(merge(parts), new T.MeshStandardMaterial({ color: '#10131F', roughness: .5, metalness: .15, envMapIntensity: .55 })); keys.rotation.x = -Math.PI / 2; g.add(keys);
  Object.values(keyGeo).forEach(x => x.dispose());
  const inkT = new T.CanvasTexture(ink); inkT.colorSpace = T.SRGBColorSpace; inkT.anisotropy = 8;
  const print = flat(new T.PlaneGeometry(27.3, wellH), new T.MeshBasicMaterial({ map: inkT, transparent: true, opacity: .8, depthWrite: false, toneMapped: false }), 0, top + .206, wellZ);
  // trackpad: a hairline groove around a slightly smoother plate
  const padZ = 5.85; flat(card(11.9, 7.1, .55), new T.MeshStandardMaterial({ color: '#525A72', metalness: 1, roughness: .5 }), 0, top + .004, padZ); flat(card(11.8, 7, .5), metal('#B4BBCB', .24), 0, top + .008, padZ);
  // the light of the screen on the keys, and the dark under a closing lid
  const spill = flat(new T.PlaneGeometry(29, 15), new T.MeshBasicMaterial({ transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }), 0, top + .24, -2.6);
  const shade = shadow(W - 4, D - 5, 1.2, 0); shade.position.set(0, top + .25, -.6); shade.renderOrder = 2; g.add(shade);
  const hinge = new T.Mesh(new T.CylinderGeometry(.4, .4, 24, 28), metal('#3B4256', .42)); hinge.rotation.z = Math.PI / 2; hinge.position.set(0, top - .02, -D / 2 + .34); g.add(hinge);
  // lid: as deep as the base, so the closed computer is one clean block
  const lid = new T.Group(), H = 21.18; lid.position.set(0, top + .03, -D / 2 + .3); g.add(lid);
  const mid = H / 2 + .1, sy = .1 + H - .8 - SCREEN[1] / 2;
  const back = new T.Mesh(slab(W, H, .52, 1.3, .13), body); back.position.set(0, mid, -.29); lid.add(back);
  const bezel = new T.Mesh(card(W - .36, H - .36, 1.13), black); bezel.position.set(0, mid, -.02); lid.add(bezel);
  const screen = new T.Mesh(card(...SCREEN, .55), screenMat()); screen.position.set(0, sy, .002); lid.add(screen);
  const eye = new T.Mesh(new T.CircleGeometry(.1, 20), new T.MeshBasicMaterial({ color: '#1B2550' })); eye.position.set(0, .1 + H - .48, .004); lid.add(eye);
  const glass = new T.Mesh(card(W - .36, H - .36, 1.13), glassMat(.1)); glass.position.set(0, mid, .02); lid.add(glass);
  g.userData = { lid, screen, spill, print, setLid: v => { lid.rotation.x = T.MathUtils.degToRad(90 - 108 * v); shade.material.opacity = .85 * Math.pow(1 - Math.min(1, v), 1.3); shade.visible = v < .995; keys.visible = print.visible = v > .02; } }; // 90 = lying on the keys, -18 = open
  g.userData.setLid(1); return g;
}

/* ---------- the phone, on a small metal stand ---------- */
export const PHONE = [6.96, 15.36];
export function phone(bare = false) {
  const all = new T.Group(), g = new T.Group(), w = 7.5, h = 15.9, frame = metal('#8790A8', .26), black = new T.MeshBasicMaterial({ color: '#05070F' });
  g.add(new T.Mesh(slab(w, h, .82, 1.22, .2), frame));
  for (const [y, l] of [[3.6, 1.9], [1.2, 1.5], [-.8, 1.5]]) { const b = new T.Mesh(slab(.16, l, .3, .07, .03, 5), frame); b.position.set(y > 3 ? w / 2 + .02 : -w / 2 - .02, y > 3 ? 2.6 : y + 1.6, 0); g.add(b); }
  const bz = new T.Mesh(card(w - .26, h - .26, 1.09), black); bz.position.z = .414; g.add(bz);
  const screen = new T.Mesh(card(...PHONE, .95), screenMat()); screen.position.z = .42; g.add(screen);
  const pill = new T.Mesh(card(1.9, .5, .25), new T.MeshBasicMaterial({ color: '#020308' })); pill.position.set(0, h / 2 - .86, .425); g.add(pill);
  if (bare) g.remove(pill); // the phone drawn on the page has none
  const glass = new T.Mesh(card(w - .26, h - .26, 1.09), glassMat(.03)); glass.position.z = .43; g.add(glass);
  if (bare) { g.userData = { screen }; return g; } // for the flight
  g.position.y = h / 2 + .52; const lean = new T.Group(); lean.add(g); lean.rotation.x = -.13; all.add(lean);
  // stand: a foot, a small lip that holds the phone, and an arm behind it
  const steel = metal('#9AA3B8', .3), foot = new T.Mesh(slab(6.2, 5.2, .42, 1.1, .12, 12), steel); foot.rotation.x = -Math.PI / 2; foot.position.set(0, .21, -.9); all.add(foot);
  const lip = new T.Mesh(slab(4.2, .34, 1.5, .15, .06, 6), steel); lip.position.set(0, .5, .1); lean.add(lip);
  const arm = new T.Mesh(slab(3.4, 9, .32, .8, .1, 10), steel); arm.position.set(0, 4.9, -.62); lean.add(arm);
  all.userData = { screen }; return all;
}
/** the colour a screen throws on the keyboard: the picture shrunk to 12x6 pixels, which is a free blur */
export function spillTexture(img) { const c = document.createElement('canvas'); c.width = 14; c.height = 8; const x = c.getContext('2d'); x.fillRect(0, 0, 14, 8); x.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 1, 1, 12, 6); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

/** computer + phone + shadows as one group ("the desk") */
export function desk() {
  const g = new T.Group(), L = laptop(), P = phone(); g.add(L, P); const px = -21.2, pz = 10.2;
  P.position.set(px, -.7, pz); P.rotation.y = .2;
  const put = (m, x, z, r = 0) => { m.position.set(x, -.72, z); m.rotation.z = r; g.add(m); };
  put(shadow(31, 21, 5, .55), 1, 1.5); put(shadow(30.4, 21, .7, .8), 0, .1);       // the computer: a wide soft one and a tight dark one
  put(shadow(7, 7, 2.6, .5), px + .6, pz - 1, .2); put(shadow(6, 5, .35, .85), px - .18, pz - .88, .2);
  g.userData = { L, P }; return g;
}

/* ---------- the golden letters ---------- */
/** letters.json -> one group per line, centred, 1 = height of 100 font units. Every letter is its own mesh, right to left. */
export function letters(data, { depth = .6, curve = 12, track = .32, pair = .55 } = {}) {
  const mat = new T.MeshStandardMaterial({ color: '#E8C078', metalness: 1, roughness: .32 }), geo = {};
  for (const ch in data.glyphs) {
    const p = new T.ShapePath();
    for (const [c, ...a] of data.glyphs[ch].d) { const v = a.map(n => n / 100); if (c === 'm') p.moveTo(v[0], v[1]); else if (c === 'l') p.lineTo(v[0], v[1]); else if (c === 'c') p.bezierCurveTo(...v); }
    // the biggest outline and its winding tell which way is "solid"
    const area = s => T.ShapeUtils.area(s.getPoints()), big = p.subPaths.reduce((m, s) => Math.abs(area(s)) > Math.abs(area(m)) ? s : m);
    const g = new T.ExtrudeGeometry(p.toShapes(area(big) > 0), { depth, bevelEnabled: true, bevelThickness: .14, bevelSize: .12, bevelOffset: -.1, bevelSegments: 4, curveSegments: curve });
    g.translate(0, 0, -depth / 2); geo[ch] = dome(soften(g));
  }
  const all = new T.Group(), list = [];
  data.lines.forEach((line, i) => {
    const g = new T.Group(); let x = 0; const mine = [];
    let was = '';
    for (const ch of line) { if (ch === ' ') { x -= data.space / 100 + track; was = ''; continue; } if (was) x -= track + (was === 'ל' && ch === 'א' ? pair : 0); was = ch; x -= data.glyphs[ch].w / 100; const m = new T.Mesh(geo[ch], mat); m.position.x = x; m.userData.order = mine.length + i * 2; g.add(m); mine.push(m); }
    mine.forEach(m => { m.position.x -= x / 2; m.userData.x = m.position.x; list.push(m); }); g.position.y = -i * 9.4; all.add(g);
  });
  const box = new T.Box3().setFromObject(all), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()); all.children.forEach(l => { l.position.x -= c.x; l.position.y -= c.y; });
  const out = new T.Group(); out.add(all); out.userData = { mat, list, size }; return out;
}

/* ---------- the layers ---------- */
/** a solid page, then photo, headline, text, button, each on its own sheet of clear glass. box = layers.json (pixels in a 1280x800 page). setOpen(0 closed .. 1 open, or one number per sheet) */
export function layers(box, maps, page = '#2C0F27') {
  const root = new T.Group(), K = 40, sheets = [], S = [32, 20, 1.1], GAP = 6.4, Z = .24;
  const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return new T.CanvasTexture(c); };
  const soft = (map, opacity = 0) => new T.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const plate = new T.Mesh(slab(S[0], S[1], .7, S[2], .16), [new T.MeshBasicMaterial({ color: page, toneMapped: false }), new T.MeshStandardMaterial({ color: '#7A3A6C', roughness: .45 })]); root.add(plate); sheets.push(plate);
  // the face of a sheet: almost nothing in the middle (what is behind keeps its colours) and a bright line along the edge, strongest where the light comes from
  const face = streaks => paint(1280, 800, x => {
    const g = x.createLinearGradient(0, 0, 1100, 900); (streaks ? [[0, .1], [.24, .05], [.242, .01], [.32, .01], [.322, .07], [.42, .05], [.422, .01], [1, .02]] : [[0, .06], [.4, .015], [1, .03]]).forEach(([at, a]) => g.addColorStop(at, `rgba(214,230,255,${a})`)); x.fillStyle = g; x.fillRect(0, 0, 1280, 800);
    const e = x.createLinearGradient(0, 0, 1280, 800); e.addColorStop(0, 'rgba(255,255,255,1)'); e.addColorStop(.5, 'rgba(190,216,255,.75)'); e.addColorStop(1, 'rgba(235,244,255,.95)');
    for (const [w, a] of [[16, .12], [9, .2], [4.5, 1]]) { x.globalAlpha = a; x.lineWidth = w; x.strokeStyle = e; x.beginPath(); x.roundRect(2.5, 2.5, 1275, 795, 42); x.stroke(); }
  });
  const faceT = soft(face(false)), faceF = soft(face(true)); for (const m of [faceT, faceF]) { m.map.anisotropy = 8; m.map.colorSpace = T.SRGBColorSpace; }
  const rim = new T.MeshStandardMaterial({ color: '#9CC0FF', emissive: '#4F86FF', emissiveIntensity: .55, transparent: true, opacity: 0, roughness: .2, depthWrite: false });
  const paneGeo = slab(S[0], S[1], .4, S[2], .1), flat = card(...S), falls = [], glass = [];
  ['photo', 'title', 'text', 'button'].forEach((n, j) => {
    const [x, y, w, h] = box[n], g = new T.Group(), k = j + 1, cx = (x + w / 2) / K - 16, cy = 10 - (y + h / 2) / K;
    const pane = new T.Mesh(flat, j === 3 ? faceF : faceT), edge = new T.Mesh(paneGeo, [new T.MeshBasicMaterial({ visible: false }), rim]); edge.position.z = -Z; pane.renderOrder = k * 6; edge.renderOrder = k * 6 + 1; glass.push(pane, edge);
    const pic = new T.Mesh(new T.PlaneGeometry(w / K, h / K), new T.MeshBasicMaterial({ map: maps[n], transparent: true, toneMapped: false, depthWrite: false })); pic.position.set(cx, cy, .02); pic.renderOrder = k * 6 + 3;
    g.add(pane, edge, pic); root.add(g); sheets.push(g);
    // the shadow this picture throws on the page behind everything: further away = softer
    const img = maps[n].image, blur = .5 + j * .35, W = w / K + blur * 6, H = h / K + blur * 6, q = 220 / Math.max(W, H);
    const fall = new T.Mesh(new T.PlaneGeometry(W, H), soft(paint(Math.ceil(W * q), Math.ceil(H * q), t => { t.shadowColor = '#0A0210'; t.shadowBlur = blur * q * 2; t.shadowOffsetX = 1000; t.drawImage(img, blur * 3 * q - 1000, blur * 3 * q, w / K * q, h / K * q); }))); fall.renderOrder = 2; plate.add(fall); falls.push([fall, cx, cy, k]);
  });
  const ground = shadow(26, 10, 3, 0); ground.position.y = -13; root.add(ground);
  root.userData = { sheets, glass, rim, size: S, setOpen: o => {
    const each = Array.isArray(o) ? o : sheets.map(() => o), avg = each.reduce((a, b) => a + b, 0) / each.length;
    sheets.forEach((m, i) => { m.position.z = (i ? .37 + .02 * i : 0) + (i - 2) * GAP * each[i]; });
    ground.scale.set(1, .5 + avg * .8, 1); ground.material.opacity = .5;
    const v = Math.min(1, avg * 3); faceT.opacity = faceF.opacity = v; rim.opacity = .85 * v; glass.forEach(p => { p.visible = v > 0; });
    falls.forEach(([f, x, y, k]) => { const d = each[k] * k; f.position.set(x + d * .42, y - d * .55, .36); f.material.opacity = .42 * Math.min(1, each[k] * 2) / (1 + k * .25); f.visible = each[k] > 0; });
  } };
  root.userData.setOpen(0); return root;
}

/** three.js reads a material's own light strength only when the light map is set on the material itself */
export function ownLight(root, env) { root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.envMapIntensity !== undefined && m.envMapIntensity !== 1) m.envMap = env; }); }

/* ---------- camera ---------- */
/** always fits a halfW x halfH window (at the look point) into the box */
export function fit(camera, w, h, { halfW, halfH, x = 0, y = 0, high = .12 }) {
  camera.fov = 26; camera.aspect = w / h; const t = Math.tan(13 * Math.PI / 180), d = Math.max(halfH / t, halfW / (t * camera.aspect));
  camera.position.set(x, y + d * high, d); camera.lookAt(x, y, 0); camera.near = 1; camera.far = d * 4; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return d;
}
