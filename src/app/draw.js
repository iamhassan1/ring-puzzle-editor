/* ==========================================================================
   DRAWING — the game's own art, in board units (x right, y down, degrees clockwise).
   ========================================================================== */
const RING_W = 6.2, GAP_HALF = Rules.GAP / 2;
const INK = '#5A2A35', GOOD = '#2F8F5B', BAD = '#D42A55', CARE = '#C77700', PICK = '#7A3BD0';
const images = {};
const artReady = Promise.all(Object.keys(ART).filter(k => ART[k].startsWith('data:image')).map(k => new Promise(res => {
  const im = new Image(); im.onload = im.onerror = res; im.src = ART[k]; images[k] = im;
})));

// A gummy ring: the flavour's straight strip bent round a circle, once per size and flavour, then reused.
const ringCache = new Map();
function ringSprite(colour, r, open, px) {
  px = clamp(Math.ceil(px / 2) * 2, 4, 20);
  const key = `${colour}|${r}|${open}|${px}`;
  if (ringCache.has(key)) return ringCache.get(key);
  const half = r + RING_W / 2 + 1, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = Math.ceil(half * 2 * px);
  x.scale(px, px); x.translate(half, half);
  const strip = images['strip_' + colour], sh = strip.height, perUnit = sh / RING_W;
  const n = Math.max(40, Math.ceil(2 * Math.PI * r * 1.1)), w = 2 * Math.PI * (r + RING_W / 2) / n + 0.12, sw = Math.max(1, 2 * Math.PI * r / n * perUnit);
  for (let k = 0; k < n; k++) {
    const sx = (k * sw) % Math.max(1, strip.width - sw - 1);
    x.save(); x.rotate(k / n * Math.PI * 2 + Math.PI / 2);
    x.drawImage(strip, sx, 0, sw, sh, -w / 2, -(r + RING_W / 2), w, RING_W); x.restore();
  }
  if (open) {
    x.globalCompositeOperation = 'destination-in'; x.lineCap = 'round'; x.lineWidth = RING_W - 0.1;
    x.beginPath(); x.arc(0, 0, r, rad(GAP_HALF), rad(360 - GAP_HALF)); x.stroke();
  }
  const out = { c, half };
  ringCache.set(key, out);
  if (ringCache.size > 120) ringCache.delete(ringCache.keys().next().value);
  return out;
}

function drawRing(c, p, px) {
  const s = ringSprite(p.c, p.r, p.k === 'arc', px);
  c.save(); c.translate(p.x, p.y); if (p.k === 'arc') c.rotate(rad(p.g));
  c.drawImage(s.c, -s.half, -s.half, s.half * 2, s.half * 2); c.restore();
}
function drawRingShadow(c, p) {
  c.lineWidth = RING_W; c.lineCap = 'round'; c.strokeStyle = 'rgba(158,41,82,0.20)'; c.beginPath();
  if (p.k === 'arc') c.arc(p.x + 0.4, p.y + 1.5, p.r, rad(p.g + GAP_HALF), rad(p.g + 360 - GAP_HALF)); else c.arc(p.x + 0.4, p.y + 1.5, p.r, 0, 7);
  c.stroke();
}
const sprite = (c, name, x, y, w, turn) => {
  const im = images[name]; if (!im || !im.width) return;
  const h = w * im.height / im.width;
  if (!turn) { c.drawImage(im, x - w / 2, y - h / 2, w, h); return; }
  c.save(); c.translate(x, y); c.rotate(turn); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
};

function drawFace(c, p) {
  const a = rad(p.k === 'arc' ? p.g + 180 : -90), fx = p.x + Math.cos(a) * p.r, fy = p.y + Math.sin(a) * p.r;
  sprite(c, p.dozing ? 'face_sleepy' : p.mood || 'face_happy', fx, fy, 5.4);
  if (p.dozing) sprite(c, 'sleepy_zz', fx + 5.5, fy - 5.5, 7);
}

function rodEnds(p) {
  const d1 = p.x1 * p.ex + p.y1 * p.ey, d2 = p.x2 * p.ex + p.y2 * p.ey;
  return d2 >= d1 ? { bx: p.x1, by: p.y1, tx: p.x2, ty: p.y2 } : { bx: p.x2, by: p.y2, tx: p.x1, ty: p.y1 };
}
// A candy stick: knob, striped middle (repeated, never stretched) and the arrow tip that shows its way out.
function drawRod(c, p) {
  const e = rodEnds(p), len = Math.hypot(e.tx - e.bx, e.ty - e.by), im = images.needle_arrow;
  if (len < 1) return;
  const H = 6, u = H / im.height, knob = 52, tip = 72, left = -2.2, right = len + 2.6, midW = im.width - knob - tip;
  c.save(); c.translate(e.bx, e.by); c.rotate(Math.atan2(e.ty - e.by, e.tx - e.bx));
  c.lineWidth = 2.8; c.lineCap = 'round'; c.strokeStyle = 'rgba(158,41,82,0.20)'; c.beginPath(); c.moveTo(left + 1.5, 1.5); c.lineTo(right - 2, 1.5); c.stroke();
  const from = left + knob * u, to = right - tip * u;
  for (let x = from; x < to - 0.01;) { const w = Math.min(midW * u, to - x); c.drawImage(im, knob, 0, w / u, im.height, x - 0.05, -H / 2, w + 0.1, H); x += w; }
  c.drawImage(im, 0, 0, knob, im.height, left, -H / 2, knob * u, H);
  c.drawImage(im, im.width - tip, 0, tip, im.height, right - tip * u, -H / 2, tip * u, H);
  c.restore();
}

function drawWafer(c, p) {
  const bar = side => {
    const b = Rules.waferBar(p, side), len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
    return { a: Math.atan2(b.y2 - b.y1, b.x2 - b.x1), len };
  };
  const side = p.side != null ? p.side : p.s ? 1 : 0;
  if (p.edit) {       // where a tap would send it
    const g = bar(1 - side); c.save(); c.translate(p.x, p.y); c.rotate(g.a); c.setLineDash([1.4, 1.2]); c.lineWidth = 0.5; c.strokeStyle = 'rgba(90,42,53,0.55)';
    c.beginPath(); c.roundRect(0, -2.2, g.len, 4.4, 1.6); c.stroke(); c.restore();
  }
  const b = bar(side), a = p.swing != null ? p.swing : b.a;
  c.save(); c.translate(p.x, p.y); c.rotate(a); c.drawImage(images.wafer, -1.5, -2.4, b.len + 2, 4.8); c.restore();
  sprite(c, 'wafer_pivot', p.x, p.y, 5.2);
}

function drawLink(c, l, keyOut) {
  const turn = Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x), grow = 1 + (l.pop || 0) * 0.5, ringRing = isRing(l.a) && isRing(l.b);
  if (!ringRing) { if (l.t === 'lock') sprite(c, keyOut ? 'lock_open' : 'lock_closed', l.x, l.y, 7.4 * grow); return; }
  const room = Math.max(0, Rules.rimGap(l.a, l.b));
  if (l.t === 'lock') sprite(c, keyOut ? 'lock_open' : 'lock_closed', l.x, l.y, 7.4 * grow);
  else if (l.t === 'frost') sprite(c, l.hp < 2 ? 'link_frost_cracked' : 'link_frost', l.x, l.y, 7.6 * grow);
  else {
    const gear = l.t === 'gear', im = images[l.pop ? 'link_clasp_open' : gear ? 'link_clasp_gear' : 'link_clasp'], h = (gear ? 7.8 : 6.8) * grow, w = Math.max(h * im.width / im.height, room * 0.72);
    c.save(); c.translate(l.x, l.y); c.rotate(turn); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
    if (l.t === 'twin') sprite(c, 'star', l.x, l.y, 5);
  }
}

function drawHopTrail(c, from, to) {
  const d = Math.hypot(to.x - from.x, to.y - from.y); if (d < 1) return;
  const n = Math.max(4, Math.floor(d / 3));
  c.fillStyle = 'rgba(122,59,208,0.75)';
  for (let i = 1; i < n; i++) { const k = i / n; c.beginPath(); c.arc(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * d * 0.18, 0.6, 0, 7); c.fill(); }
  const dir = from.nd < 0 ? -1 : 1; drawTurnArrow(c, to.x, to.y, to.r + RING_W * 0.95, -90 - dir * 20, dir * 45, 'rgba(122,59,208,0.9)', 0.9);
}
function drawTurnArrow(c, x, y, r, from, sweep, colour, w) {
  const a0 = rad(from), a1 = rad(from + sweep), d = Math.sign(sweep) || 1;
  c.strokeStyle = c.fillStyle = colour; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r, a0, a1, d < 0); c.stroke();
  const hx = x + Math.cos(a1) * r, hy = y + Math.sin(a1) * r, t = a1 + d * Math.PI / 2, s = w * 2.6;
  c.beginPath(); c.moveTo(hx + Math.cos(t) * s, hy + Math.sin(t) * s); c.lineTo(hx + Math.cos(t + 2.4) * s, hy + Math.sin(t + 2.4) * s); c.lineTo(hx + Math.cos(t - 2.4) * s, hy + Math.sin(t - 2.4) * s); c.closePath(); c.fill();
}

function drawExtras(c, p) {
  if (p.item === 'gem') sprite(c, 'pip_idle', p.x, p.y, clamp(p.r * 0.95, 5, 13));
  if (p.item === 'key') sprite(c, 'key', p.x, p.y, clamp(p.r * 0.55, 4, 8), 0.35);
  if (p.k === 'arc' && p.ow) {
    c.save(); c.translate(p.x, p.y); if (p.ow < 0) c.scale(-1, 1);
    sprite(c, 'peppermint_arrow', 0, p.item ? -p.r * 0.42 : -p.r * 0.15, p.r * 1.05); c.restore();
  }
  const drips = p.budget != null && p.budget >= 0 ? p.budget : p.cb > 0 ? p.cb : -1;
  if (drips >= 0) { c.fillStyle = '#B5651D'; c.beginPath(); c.arc(p.x, p.y + p.r, 3, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 4px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(drips, p.x, p.y + p.r + 0.3); }
  if (p.cap) { c.fillStyle = '#F2B81F'; c.beginPath(); const y = p.y - p.r - 3; c.moveTo(p.x - 4, y); c.lineTo(p.x - 4, y - 4); c.lineTo(p.x - 2, y - 2); c.lineTo(p.x, y - 5); c.lineTo(p.x + 2, y - 2); c.lineTo(p.x + 4, y - 4); c.lineTo(p.x + 4, y); c.closePath(); c.fill(); }
}

function posed(c, sp, fn) {
  if (sp.alpha <= 0.01) return;
  if (sp.alpha === 1 && !sp.dx && !sp.dy && sp.scale === 1) return fn();
  const m = centerOf(sp);
  c.save(); c.globalAlpha *= sp.alpha; c.translate(m.x + sp.dx, m.y + sp.dy); c.scale(sp.scale, sp.scale); c.translate(-m.x, -m.y); fn(); c.restore();
}

// scene: { pieces: [{...piece, alpha, dx, dy, scale}], links: [{ a, b, t, x, y, hp, alpha, pop }], keyOut }
function sceneOf(lv) {
  const map = new Map(), pieces = lv.pieces.map(p => { const sp = Object.assign({}, p, { alpha: 1, dx: 0, dy: 0, scale: 1, edit: true }); if (!map.has(p.id)) map.set(p.id, sp); return sp; });
  const links = [];
  lv.links.forEach((l, i) => {
    const a = map.get(l.a), b = map.get(l.b);
    if (!a || !b || a === b || isWafer(a) || isWafer(b) || (!isRing(a) && !isRing(b))) return;
    const at = Rules.linkPoint(a, b);
    links.push({ idx: i, a, b, t: l.t, x: at.x, y: at.y, hp: 2, alpha: 1, pop: 0 });
    if (l.t === 'gear') { if (a.sleepy) a.dozing = true; if (b.sleepy) b.dozing = true; }
  });
  return { pieces, links, keyOut: false };
}

function drawScene(c, scene, px) {
  c.setLineDash([]);
  const rings = scene.pieces.filter(isRing), rods = scene.pieces.filter(isRod);
  rings.forEach(p => { if (p.fizz) posed(c, p, () => {
    if (p.edit) { c.setLineDash([1.6, 1.6]); c.lineWidth = 0.4; c.strokeStyle = 'rgba(122,59,208,0.45)'; c.beginPath(); c.arc(p.x, p.y, p.fr || Rules.FIZZ_RADIUS, 0, 7); c.stroke(); c.setLineDash([]); }
    sprite(c, 'fizz_aura', p.x, p.y, (p.r + RING_W) * 2.35);
  }); });
  rings.forEach(p => posed(c, p, () => drawRingShadow(c, p)));
  scene.pieces.filter(isWafer).forEach(p => posed(c, p, () => drawWafer(c, p)));
  rings.forEach(p => posed(c, p, () => { drawRing(c, p, px); drawExtras(c, p); drawFace(c, p); }));
  const byId = new Map(scene.pieces.map(p => [p.id, p]));
  for (const p of rings) if (p.nudge && p.alpha > 0.1) { const t = byId.get(p.nudge); if (t && t.alpha > 0.1 && isRing(t)) drawHopTrail(c, p, t); }
  rods.forEach(p => posed(c, p, () => drawRod(c, p)));
  // the ring's rim lies over the stick where the stick goes in, so it reads as threaded
  for (const l of scene.links) {
    if ((isRing(l.a) && isRing(l.b)) || l.pop || l.alpha < 1) continue;
    const ring = isRing(l.a) ? l.a : l.b;
    posed(c, ring, () => { c.save(); c.beginPath(); c.arc(l.x, l.y, 3.9, 0, 7); c.clip(); drawRing(c, ring, px); c.restore(); });
  }
  for (const l of scene.links) { if (l.pop >= 1) continue; c.save(); c.globalAlpha *= l.alpha; drawLink(c, l, scene.keyOut); c.restore(); }
}

function boundsOf(p) {
  if (isRod(p)) return { x0: Math.min(p.x1, p.x2) - 5, y0: Math.min(p.y1, p.y2) - 5, x1: Math.max(p.x1, p.x2) + 5, y1: Math.max(p.y1, p.y2) + 5 };
  if (isWafer(p)) { const a = Rules.waferBar(p, 0), b = Rules.waferBar(p, 1); return { x0: Math.min(p.x, a.x2, b.x2) - 4, y0: Math.min(p.y, a.y2, b.y2) - 4, x1: Math.max(p.x, a.x2, b.x2) + 4, y1: Math.max(p.y, a.y2, b.y2) + 4 }; }
  const e = p.r + RING_W / 2 + 1; return { x0: p.x - e, y0: p.y - e, x1: p.x + e, y1: p.y + e };
}
const unionOf = (pieces, b) => pieces.reduce((u, p) => { const q = boundsOf(p); return u ? { x0: Math.min(u.x0, q.x0), y0: Math.min(u.y0, q.y0), x1: Math.max(u.x1, q.x1), y1: Math.max(u.y1, q.y1) } : q; }, b || null);

// A small still picture of a few pieces, for cards, lists and guides.
function thumb(canvas, lv, w, h, pad = 4) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), b = unionOf(lv.pieces) || { x0: 0, y0: 0, x1: 100, y1: 100 };
  canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const c = canvas.getContext('2d'), s = Math.min(w / (b.x1 - b.x0 + pad), h / (b.y1 - b.y0 + pad), 7);
  c.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 - (b.x0 + b.x1) / 2 * s) * dpr, (h / 2 - (b.y0 + b.y1) / 2 * s) * dpr);
  const sc = sceneOf(lv); sc.pieces.forEach(p => { p.edit = false; }); drawScene(c, sc, s * dpr);
  return canvas;
}

/* ==========================================================================
   VIEW
   ========================================================================== */
const canvas = $('board'), ctx = canvas.getContext('2d');
const view = { scale: 6, ox: 0, oy: 0, w: 0, h: 0, dpr: 1, fitted: true };
const toScreen = (x, y) => ({ x: x * view.scale + view.ox, y: y * view.scale + view.oy });
const toBoard = (sx, sy) => ({ x: (sx - view.ox) / view.scale, y: (sy - view.oy) / view.scale });
function resizeCanvas() {
  const r = canvas.parentElement.getBoundingClientRect();
  view.dpr = Math.min(2.5, window.devicePixelRatio || 1); view.w = r.width; view.h = r.height;
  canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr);
  if (view.fitted) fitView(); else requestRender();
}
function fitView() {
  if (!view.w) return;
  const u = unionOf(cur() ? cur().pieces : [], ui.mode === 'build' || !cur().pieces.length ? { x0: 4, y0: 8, x1: 96, y1: 92 } : null), pad = ui.mode === 'play' ? 16 : 10;
  const top = 46, bottom = 58;
  view.scale = clamp(Math.min(view.w / (u.x1 - u.x0 + pad), (view.h - top - bottom) / (u.y1 - u.y0 + pad / 2)), 1.2, 9);
  view.ox = view.w / 2 - (u.x0 + u.x1) / 2 * view.scale; view.oy = top + (view.h - top - bottom) / 2 - (u.y0 + u.y1) / 2 * view.scale;
  view.fitted = true; requestRender();
}
function zoomBy(f) {
  const b = toBoard(view.w / 2, view.h / 2); view.scale = clamp(view.scale * f, 1.2, 24);
  view.ox = view.w / 2 - b.x * view.scale; view.oy = view.h / 2 - b.y * view.scale; view.fitted = false; requestRender();
}
let renderQueued = false;
function requestRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }

function outline(c, p, colour, width, dash) {
  c.save(); c.strokeStyle = colour; c.lineWidth = width; if (dash) c.setLineDash(dash);
  if (isRing(p)) { const s = toScreen(p.x, p.y); c.beginPath(); c.arc(s.x, s.y, (p.r + RING_W / 2 + 1) * view.scale, 0, 7); c.stroke(); }
  else {
    const b = isWafer(p) ? Rules.waferBar(p, p.side != null ? p.side : p.s ? 1 : 0) : p, a = toScreen(b.x1, b.y1), z = toScreen(b.x2, b.y2), t = Math.atan2(z.y - a.y, z.x - a.x), w = 4.4 * view.scale;
    c.beginPath(); c.arc(z.x, z.y, w, t - Math.PI / 2, t + Math.PI / 2); c.arc(a.x, a.y, w, t + Math.PI / 2, t + Math.PI * 1.5); c.closePath(); c.stroke();
  }
  c.restore();
}
function tag(c, text, x, y, back, size = 12) {
  c.font = `700 ${size}px Fredoka, sans-serif`; const w = Math.max(size * 1.6, c.measureText(text).width + size), h = size * 1.6;
  c.fillStyle = back; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + 1);
}

function render() {
  const c = ctx, lv = cur();
  if (!lv || !view.w) return;
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.clearRect(0, 0, view.w, view.h);
  const scene = ui.mode === 'play' ? Play.scene() : sceneOf(lv), t = performance.now();
  const B = () => c.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.ox, view.dpr * view.oy);
  if (ui.mode === 'build') drawDots(c);
  if (ui.mode === 'build') scene.pieces.forEach(p => { if (Problems.stuck.has(p.id)) p.mood = 'face_worried'; });
  B(); drawScene(c, scene, view.scale * view.dpr);
  if (ui.mode === 'build') Build.ghost(c);
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  if (ui.mode === 'build') Build.overlay(c, scene, t); else Play.overlay(c, scene, t);
  Tutorial.follow();
}
function drawDots(c) {
  if (view.scale < 2) return;
  const a = toBoard(0, 0), b = toBoard(view.w, view.h); c.fillStyle = 'rgba(158,80,50,0.16)';
  for (let x = Math.ceil(a.x / 10) * 10; x < b.x; x += 10) for (let y = Math.ceil(a.y / 10) * 10; y < b.y; y += 10) { const s = toScreen(x, y); c.beginPath(); c.arc(s.x, s.y, 1.3, 0, 7); c.fill(); }
}
