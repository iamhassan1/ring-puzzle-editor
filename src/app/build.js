/* ==========================================================================
   BUILDING — put pieces down, join them, move them.
   ========================================================================== */
function nextId(kind, lv) {
  const used = new Set(lv.pieces.map(p => p.id));
  if (kind === 'rod' || kind === 'wafer') { const ch = kind === 'rod' ? 'S' : 'W'; for (let i = 1; ; i++) { const id = i === 1 ? ch : ch + i; if (!used.has(id)) return id; } }
  for (let n = 1; ; n++) for (const ch of 'ABCDEFGHIJKLMNOPQRTUVXYZ') { const id = n === 1 ? ch : ch + n; if (!used.has(id)) return id; }
}
function pickColour(lv, x, y) {
  const near = lv.pieces.filter(p => isRing(p) && Math.hypot(p.x - x, p.y - y) < p.r + 24).map(p => p.c), n = c => lv.pieces.filter(p => isRing(p) && p.c === c).length;
  return ['blue', 'orange', 'berry', 'vanilla'].filter(c => !near.includes(c)).sort((a, b) => n(a) - n(b))[0] || 'aqua';
}
const snap45 = a => Rules.wrap360(Math.round(a / 45) * 45);
const grid = v => (ui.snap ? Math.round(v) : r2(v));

// A ring dropped beside another one clicks into the distance a hoop needs.
function settleSpot(lv, r, x, y, skip) {
  x = clamp(x, -40, 140); y = clamp(y, -40, 220);
  if (!ui.snap) return { x: r2(x), y: r2(y) };
  let best = null, bd = 9;
  for (const o of lv.pieces) {
    if (!isRing(o) || (skip && skip.has(o.id))) continue;
    for (let a = 0; a < 360; a += 45) { const d = o.r + r + ROOM, q = { x: r2(o.x + Math.cos(rad(a)) * d), y: r2(o.y + Math.sin(rad(a)) * d) }, far = Math.hypot(q.x - x, q.y - y); if (far < bd) { bd = far; best = q; } }
  }
  return best || { x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5 };
}
const ringUnder = (lv, x, y) => lv.pieces.filter(isRing).filter(p => Math.hypot(p.x - x, p.y - y) < p.r + 5).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];

function makePiece(kind, x, y, lv) {
  const id = nextId(kind, lv);
  if (kind === 'rod') { const ring = ringUnder(lv, x, y), m = ring || { x: grid(x), y: grid(y), r: 9 }, len = m.r + 4; return { id, k: 'rod', x1: r2(m.x - len), y1: m.y, x2: r2(m.x + len), y2: m.y, ex: 1, ey: 0, c: 'orange' }; }
  if (kind === 'wafer') { const w = { id, k: 'wafer', x: grid(x), y: grid(y), len: 16, a0: 90, a1: 0, c: 'orange' }; placeWafer(lv, w); return w; }
  const at = settleSpot(lv, RING_R, x, y), p = { id, k: kind, x: at.x, y: at.y, r: RING_R, c: pickColour(lv, at.x, at.y) };
  if (kind === 'arc') p.g = 0;
  return p;
}
function addPiece(kind, x, y) {
  const lv = cur();
  if (kind === 'wafer' && !lv.pieces.some(isRod)) { refuseBuild('A wafer only blocks sticks. Put a stick on the board first.', 'rod'); return null; }
  if (lv.pieces.length >= 32) { refuseBuild('The game’s board holds 32 pieces at most.'); return null; }
  const p = makePiece(kind, x, y, lv);
  if (isRing(p)) { const on = lv.pieces.find(o => isRing(o) && Math.hypot(o.x - p.x, o.y - p.y) < 3); if (on) { refuseBuild(`${named(lv, on.id)} is already there. Pick a free spot.`); return null; } }
  lv.pieces.push(p);
  if (kind === 'rod') { const ring = lv.pieces.find(o => isRing(o) && crosses(p, o) && Math.hypot(o.x - centerOf(p).x, o.y - centerOf(p).y) < 1); if (ring) { lv.links.push({ a: p.id, b: ring.id, t: 'hoop' }); toast(`The stick goes through ${lower(named(lv, ring.id))} and holds it still.`); } }
  ui.selection = new Set([p.id]); ui.link = -1; setTool('select'); changed();
  Tutorial.on('placed', p);
  return p;
}
// A free spot near the others, for people who add pieces with the keyboard.
function freeSpot() {
  const lv = cur(), from = onlySelected() || lv.pieces[lv.pieces.length - 1];
  if (!from) return { x: 50, y: 50 };
  const m = centerOf(from);
  for (const d of [27, 54, 81]) for (const a of [0, 90, 180, 270]) { const x = m.x + Math.cos(rad(a)) * d, y = m.y + Math.sin(rad(a)) * d; if (x > 0 && x < 100 && y > 5 && y < 130 && lv.pieces.every(p => Math.hypot(centerOf(p).x - x, centerOf(p).y - y) > 18)) return { x, y }; }
  return { x: 50, y: 50 };
}

// Join two pieces. Says at once why it can't, or what it had to move so that it can.
function join(aId, bId, type) {
  const lv = cur(), a = pieceById(lv, aId), b = pieceById(lv, bId);
  if (!a || !b || a === b) return false;
  const no = (t, k) => { refuseBuild(t, k); return false; };
  if (isWafer(a) || isWafer(b)) return no('A wafer can’t be joined. Just put it in front of a stick’s arrow.');
  if (!isRing(a) && !isRing(b)) return no('Two sticks can’t be joined. Join a stick to a ring.');
  const ringRing = isRing(a) && isRing(b);
  if (!ringRing && type !== 'hoop' && type !== 'lock') return no(`${LINK_NAMES[type]} only works between two rings.`);
  if (type === 'gear') { const loop = a.k !== 'arc' ? a : b.k !== 'arc' ? b : null; if (loop) return no(`A cog needs two rings with a gap. ${named(lv, loop.id)} has no gap.`); }
  const had = lv.links.find(l => (l.a === aId && l.b === bId) || (l.a === bId && l.b === aId));
  if (had) { if (had.t === type) return no('These two are already joined.'); had.t = type; delete had.p; toast(`Changed to ${lower(LINK_NAMES[type])}.`); }
  else {
    if (ringRing) {
      const room = Rules.rimGap(a, b);
      if (room < HOOP_ROOM.min || room > HOOP_ROOM.max) {
        const mover = [b, a].find(p => !linksOn(lv, p.id).length && !calls(lv, p));
        if (mover) { moveToFit(mover === b ? a : b, mover); toast(`Moved ${lower(named(lv, mover.id))} so the ${lower(LINK_NAMES[type])} fits.`); }
        else if (room > 30) return no('These rings are too far apart. Move one closer first.');
      }
    } else { const rod = isRing(a) ? b : a, ring = isRing(a) ? a : b; if (!crosses(rod, ring)) { if (linksOn(lv, rod.id).length) return no('This stick does not reach that ring. Make it longer first: drag one of its ends.'); threadThrough(rod, ring); toast('Moved the stick so it goes through the ring.'); } }
    lv.links.push({ a: aId, b: bId, t: type });
    for (const p of [a, b]) if (p.k === 'arc' && ringRing) { const q = Rules.linkPoint(a, b); if (Rules.angleDiff(Rules.angleTo(p.x, p.y, q.x, q.y), p.g) < Rules.GAP / 2 - 1) p.g = calmGap(lv, p); }
  }
  ui.link = lv.links.findIndex(l => (l.a === aId && l.b === bId) || (l.a === bId && l.b === aId)); ui.selection = new Set();
  changed(); Tutorial.on('joined');
  return true;
}

// Put something on a ring. Returns why not, or ''.
function setExtra(lv, p, type, on) {
  const needGap = { oneway: 'Only a ring with a gap can be one-way. A closed ring never turns.', sleepy: 'Only a ring with a gap can sleep. A closed ring never turns anyway.' };
  if (!isRing(p)) return 'This goes on a ring. Click a ring.';
  if (needGap[type] && p.k !== 'arc') return needGap[type];
  if (type === 'key') { if (on) { lv.pieces.forEach(o => { if (o.item === 'key') delete o.item; }); p.item = 'key'; } else delete p.item; }
  if (type === 'gem') { if (on) { lv.pieces.forEach(o => { if (o.item === 'gem') delete o.item; }); p.item = 'gem'; } else delete p.item; }
  if (type === 'oneway') { if (on) p.ow = on === -1 ? -1 : 1; else delete p.ow; }
  if (type === 'sleepy') { if (on) p.sleepy = true; else delete p.sleepy; }
  if (type === 'fizz') { if (on) p.fizz = true; else { delete p.fizz; delete p.fr; } }
  if (type === 'hop') {
    if (!on) { delete p.nudge; delete p.nd; return ''; }
    const t = lv.pieces.filter(o => o !== p && o.k === 'arc').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (!t) return 'A hop turns another ring. Add a second ring with a gap first.';
    p.nudge = t.id; p.nd = 1;
  }
  return '';
}

function removeSelected() {
  const lv = cur();
  if (ui.link >= 0 && lv.links[ui.link]) { lv.links.splice(ui.link, 1); ui.link = -1; changed(); return; }
  if (!ui.selection.size) return;
  const n = ui.selection.size; lv.pieces = lv.pieces.filter(p => !ui.selection.has(p.id)); lv.links = lv.links.filter(l => !ui.selection.has(l.a) && !ui.selection.has(l.b));
  lv.pieces.forEach(p => { if (p.nudge && ui.selection.has(p.nudge)) { delete p.nudge; delete p.nd; } });
  ui.selection = new Set(); changed(); toast(`${plural(n, 'piece')} removed.`, '', ['Undo', undo]);
}
function copySelected() {
  const lv = cur(), src = lv.pieces.filter(p => ui.selection.has(p.id)); if (!src.length) return;
  const names = new Map(), fresh = [];
  for (const p of src) { const q = clone(p); q.id = nextId(p.k, lv); names.set(p.id, q.id); if (isRod(q)) { q.x1 += 10; q.x2 += 10; q.y1 += 10; q.y2 += 10; } else { q.x += 10; q.y += 10; } lv.pieces.push(q); fresh.push(q); }
  lv.links.filter(l => names.has(l.a) && names.has(l.b)).forEach(l => lv.links.push(Object.assign({}, l, { a: names.get(l.a), b: names.get(l.b) })));
  fresh.forEach(q => { if (q.nudge) q.nudge = names.get(q.nudge) || q.nudge; });
  ui.selection = new Set(fresh.map(p => p.id)); changed();
}
function shift(p, o, dx, dy) { if (isRod(p)) { p.x1 = r2(o.x1 + dx); p.x2 = r2(o.x2 + dx); p.y1 = r2(o.y1 + dy); p.y2 = r2(o.y2 + dy); } else { p.x = r2(o.x + dx); p.y = r2(o.y + dy); } }
function turnPiece(p, dir) {
  if (p.k === 'arc') { p.g = Rules.wrap360(snap45(p.g) + dir * 45); Tutorial.on('turned', p); }
  else if (isRod(p)) { const m = centerOf(p), len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1) / 2, a = rad(snap45(Math.atan2(p.ey, p.ex) * 180 / Math.PI) + dir * 90), x = Math.cos(a), y = Math.sin(a); Object.assign(p, { x1: r2(m.x - x * len), y1: r2(m.y - y * len), x2: r2(m.x + x * len), y2: r2(m.y + y * len), ex: r2(x), ey: r2(y) }); }
  else if (isWafer(p)) { p.a0 = Rules.wrap360(p.a0 + dir * 45); p.a1 = Rules.wrap360(p.a1 + dir * 45); }
}

const Build = (() => {
  let drag = null, mouse = null, lastTap = 0;
  const lv = () => cur(), scenePieces = () => lv().pieces;

  function setHint() {
    const h = $('hint'); let t = '';
    if (ui.tool === 'place') t = ui.kind === 'rod' ? 'Now click a ring. The stick goes through it.' : ui.kind === 'wafer' ? 'Now click in front of a stick’s arrow.' : 'Now click on the board to put it down.';
    if (ui.tool === 'join') t = ui.from ? `Now click the second piece to join it to ${lower(named(lv(), ui.from))}.` : `${LINK_NAMES[ui.kind]}: click the first piece.`;
    if (ui.tool === 'extra') t = `Now click the ring that gets ${{ key: 'the key', gem: 'Pip', oneway: 'the one-way arrow', sleepy: 'sleepy', fizz: 'the fizz', hop: 'the hop' }[ui.kind]}.`;
    h.hidden = !t || ui.mode !== 'build'; if (t) { h.replaceChildren(t, el('button', { class: 'link', onclick: () => setTool('select') }, 'Cancel')); announce(t); }
  }

  function down(x, y, e) {
    const L = lv(), slack = (e.pointerType === 'touch' ? 14 : 6) / view.scale, hit = pieceAt(scenePieces(), x, y, slack);
    if (ui.tool === 'place') { const at = Tutorial.spot() || { x, y }; addPiece(ui.kind, at.x, at.y); return; }
    if (ui.tool === 'join') {
      if (!hit) { refuseBuild(ui.from ? 'Click a ring or a stick to finish the join.' : 'Click a ring or a stick.'); return; }
      if (!ui.from) { if (isWafer(hit)) { refuseBuild('A wafer can’t be joined. Just put it in front of a stick’s arrow.'); return; } ui.from = hit.id; setHint(); Tutorial.on('joining'); requestRender(); return; }
      if (hit.id === ui.from) { refuseBuild('That is the same piece. Click a different one.'); return; }
      const from = ui.from, type = ui.kind; if (join(from, hit.id, type)) setTool('select'); else { ui.from = null; setHint(); requestRender(); }
      return;
    }
    if (ui.tool === 'extra') {
      if (!hit) { refuseBuild('Click a ring.'); return; }
      const p = pieceById(L, hit.id), why = setExtra(L, p, ui.kind, true); if (why) { refuseBuild(why); return; }
      ui.selection = new Set([p.id]); ui.link = -1; setTool('select'); changed(); return;
    }
    const h = handles().find(q => Math.hypot(q.x - toScreen(x, y).x, q.y - toScreen(x, y).y) < (e.pointerType === 'touch' ? 22 : 13));
    if (h) { drag = { type: h.type, id: h.id, moved: false }; return; }
    const link = L.links.findIndex(l => { const a = pieceById(L, l.a), b = pieceById(L, l.b); if (!a || !b || a === b || isWafer(a) || isWafer(b) || (!isRing(a) && !isRing(b))) return false; const q = Rules.linkPoint(a, b); return Math.hypot(q.x - x, q.y - y) < 3.4 + slack * 0.4; });
    if (link >= 0 && !e.shiftKey) { ui.link = link; ui.selection = new Set(); changed({ look: true }); return; }
    if (hit) {
      ui.link = -1;
      if (e.shiftKey) { ui.selection.has(hit.id) ? ui.selection.delete(hit.id) : ui.selection.add(hit.id); changed({ look: true }); return; }
      if (!ui.selection.has(hit.id)) ui.selection = new Set([hit.id]);
      // a stick that holds just this ring comes along with it
      const ids = new Set(ui.selection); if (ids.size === 1 && isRing(hit)) for (const l of linksOn(L, hit.id)) { const o = pieceById(L, l.a === hit.id ? l.b : l.a); if (o && isRod(o) && linksOn(L, o.id).length === 1) ids.add(o.id); }
      drag = { type: 'move', from: new Map(L.pieces.filter(p => ids.has(p.id)).map(p => [p.id, clone(p)])), lead: hit.id, x, y, moved: false }; changed({ look: true }); return;
    }
    if (ui.selection.size || ui.link >= 0) { ui.selection = new Set(); ui.link = -1; changed({ look: true }); }
    drag = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: view.ox, oy: view.oy };
  }
  function move(x, y, e) {
    mouse = { x, y };
    if (!drag) { const h = ui.tool === 'select' || ui.tool === 'join' || ui.tool === 'extra' ? pieceAt(scenePieces(), x, y, 5 / view.scale) : null; ui.hover = h ? h.id : null; canvas.style.cursor = ui.tool === 'place' ? 'copy' : h ? (ui.tool === 'select' ? 'grab' : 'pointer') : ''; requestRender(); return; }
    const L = lv(), p = drag.id && pieceById(L, drag.id);
    if (drag.type === 'pan') { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return; view.ox = drag.ox + e.clientX - drag.sx; view.oy = drag.oy + e.clientY - drag.sy; view.fitted = false; requestRender(); return; }
    if (drag.type === 'move') {
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) * view.scale < 5) return; drag.moved = true;
      const lead = drag.from.get(drag.lead); let dx = x - drag.x, dy = y - drag.y;
      if (isRing(lead)) { const at = settleSpot(L, lead.r, lead.x + dx, lead.y + dy, new Set(drag.from.keys())); dx = at.x - lead.x; dy = at.y - lead.y; } else if (ui.snap) { dx = Math.round(dx); dy = Math.round(dy); }
      for (const q of L.pieces) if (drag.from.has(q.id)) shift(q, drag.from.get(q.id), dx, dy);
    } else {
      drag.moved = true;
      if (drag.type === 'gap') { const g = snap45(Rules.angleTo(p.x, p.y, x, y)); if (g !== p.g) { p.g = g; Tutorial.on('turned', p); } }
      if (drag.type === 'swing') { p[p.s ? 'a1' : 'a0'] = snap45(Rules.angleTo(p.x, p.y, x, y)); }
      if (drag.type === 'tip' || drag.type === 'tail') {
        const e1 = rodEnds(p), far = drag.type === 'tip' ? { x: e1.bx, y: e1.by } : { x: e1.tx, y: e1.ty }, a = rad(snap45(Rules.angleTo(far.x, far.y, x, y))), len = Math.max(10, Math.round(Math.hypot(x - far.x, y - far.y))), s = drag.type === 'tip' ? 1 : -1;
        const end = { x: far.x + Math.cos(a) * len, y: far.y + Math.sin(a) * len }, [b, t] = s > 0 ? [far, end] : [end, far]; Object.assign(p, { x1: r2(b.x), y1: r2(b.y), x2: r2(t.x), y2: r2(t.y), ex: r2(s * Math.cos(a)), ey: r2(s * Math.sin(a)) });
      }
    }
    changed({ live: true });
  }
  function up() { const d = drag; drag = null; if (d && d.moved) changed(); }

  function handles() {
    const p = onlySelected(); if (!p || ui.tool !== 'select') return [];
    const at = (type, x, y) => Object.assign(toScreen(x, y), { type, id: p.id });
    if (p.k === 'arc') { const r = p.r + RING_W; return [at('gap', p.x + Math.cos(rad(p.g)) * r, p.y + Math.sin(rad(p.g)) * r)]; }
    if (isRod(p)) { const e = rodEnds(p); return [at('tip', e.tx + p.ex * 6, e.ty + p.ey * 6), at('tail', e.bx - p.ex * 6, e.by - p.ey * 6)]; }
    if (isWafer(p)) { const b = Rules.waferBar(p, p.s ? 1 : 0), d = Math.hypot(b.x2 - b.x1, b.y2 - b.y1) || 1; return [at('swing', b.x2 + (b.x2 - b.x1) / d * 5, b.y2 + (b.y2 - b.y1) / d * 5)]; }
    return [];
  }

  function ghost(c) {
    const spot = Tutorial.spot();
    if (spot) { c.save(); c.setLineDash([3, 2.4]); c.lineWidth = 1; c.strokeStyle = PICK; c.fillStyle = 'rgba(122,59,208,0.12)'; c.beginPath(); c.arc(spot.x, spot.y, RING_R + 4, 0, 7); c.fill(); c.stroke(); c.restore(); }
    if (ui.tool !== 'place' || !mouse || spot) return;
    if (ui.kind === 'wafer' && !lv().pieces.some(isRod)) return;
    const p = Object.assign(makePiece(ui.kind, mouse.x, mouse.y, lv()), { alpha: 1, dx: 0, dy: 0, scale: 1, edit: true }); c.save(); c.globalAlpha = 0.55; drawScene(c, { pieces: [p], links: [], keyOut: false }, view.scale * view.dpr); c.restore();
  }

  function overlay(c, scene, now) {
    const by = new Map(scene.pieces.map(p => [p.id, p])), pulse = calm.matches ? 1 : 0.7 + 0.3 * Math.sin(now / 260);
    let moving = false;
    for (const [id, sev] of Problems.marked) { const p = by.get(id); if (!p) continue; outline(c, p, sev === 'stop' ? `rgba(212,42,85,${pulse})` : 'rgba(199,119,0,0.85)', sev === 'stop' ? 4 : 2.5, sev === 'stop' ? null : [7, 5]); if (sev === 'stop') moving = true; }
    if (ui.hover && by.get(ui.hover) && !ui.selection.has(ui.hover)) outline(c, by.get(ui.hover), 'rgba(122,59,208,0.45)', 2);
    for (const id of ui.selection) if (by.get(id)) outline(c, by.get(id), PICK, 3);
    if (ui.from && by.get(ui.from)) { outline(c, by.get(ui.from), PICK, 4); if (mouse) { const m = centerOf(by.get(ui.from)), a = toScreen(m.x, m.y), b = toScreen(mouse.x, mouse.y); c.save(); c.strokeStyle = PICK; c.lineWidth = 3; c.setLineDash([8, 7]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore(); } }
    const sel = scene.links.find(l => l.idx === ui.link); if (sel) { const s = toScreen(sel.x, sel.y); c.strokeStyle = PICK; c.lineWidth = 3; c.beginPath(); c.arc(s.x, s.y, 5.2 * view.scale, 0, 7); c.stroke(); }
    // name tags, so "ring A" in a message can be found on the board
    for (const p of scene.pieces) {
      let s; if (isRing(p)) s = toScreen(p.x, p.y + (p.item || p.ow ? p.r * 0.5 : 0)); else if (isRod(p)) { const e = rodEnds(p); s = toScreen(e.bx - p.ex * 1.2, e.by - p.ey * 1.2 ); } else s = toScreen(p.x, p.y);
      const sev = Problems.marked.get(p.id); if (sev || view.scale > 2.6) tag(c, sev ? p.id + ' !' : p.id, s.x, s.y, sev === 'stop' ? BAD : sev ? CARE : ui.selection.has(p.id) ? PICK : 'rgba(90,42,53,0.55)', isRing(p) ? 13 : 11);
    }
    for (const h of handles()) { c.beginPath(); c.arc(h.x, h.y, 11, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = PICK; c.stroke(); c.beginPath(); c.arc(h.x, h.y, 4, 0, 7); c.fillStyle = PICK; c.fill(); }
    placeJoins();
    if (moving && !calm.matches) requestRender();
  }

  // "+" buttons where the selected piece could be joined to a neighbour: no tool to find first
  let joinSig = '';
  function placeJoins() {
    const host = $('joins'), L = lv(), p = onlySelected(), spots = [];
    if (p && ui.tool === 'select' && ui.mode === 'build' && !drag && !Tutorial.active && !isWafer(p)) for (const o of L.pieces) {
      if (o === p || isWafer(o) || (isRod(o) && isRod(p)) || L.links.some(l => (l.a === p.id && l.b === o.id) || (l.a === o.id && l.b === p.id))) continue;
      if (isRing(p) && isRing(o) ? Rules.rimGap(p, o) > -1 && Rules.rimGap(p, o) < 14 : isRod(p) ? crosses(p, o) : crosses(o, p)) spots.push({ o, at: Rules.linkPoint(p, o) });
    }
    const sig = spots.map(s => s.o.id).join() + (p ? p.id : '');
    if (sig !== joinSig) { joinSig = sig; host.replaceChildren(...spots.map(s => el('button', { class: 'joinspot', title: `Join ${lower(named(L, p.id))} and ${lower(named(L, s.o.id))}`, 'aria-label': `Join ${lower(named(L, p.id))} and ${lower(named(L, s.o.id))}`, onclick: () => { join(p.id, s.o.id, 'hoop'); } }, icon('plus')))); }
    spots.forEach((s, i) => { const q = toScreen(s.at.x, s.at.y), b = host.children[i]; if (b) b.style.transform = `translate(${q.x - 15}px,${q.y - 15}px)`; });
  }
  function choose(step) { const ids = lv().pieces.map(p => p.id); if (!ids.length) return; const at = ids.indexOf([...ui.selection][0]), id = ids[(at + step + ids.length) % ids.length] || ids[0]; ui.selection = new Set([id]); ui.link = -1; changed({ look: true }); announce(named(lv(), id)); }
  return { down, move, up, ghost, overlay, setHint, choose, leave: () => { mouse = null; ui.hover = null; requestRender(); }, clearJoins: () => { joinSig = ''; $('joins').replaceChildren(); } };
})();

function setTool(tool, kind) { ui.tool = tool; ui.kind = kind || null; ui.from = null; if (tool !== 'select') { ui.link = -1; } document.querySelectorAll('.card').forEach(n => { const on = n.dataset.key === ui.kind; n.classList.toggle('on', on); n.querySelector('.pick').setAttribute('aria-pressed', on); }); Build.setHint(); requestRender(); Tutorial.on('tool'); }
