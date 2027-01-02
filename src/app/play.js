/* ==========================================================================
   A BOARD BEING PLAYED — the rules plus what the eye sees: turns, pops, pieces flying
   off. Play mode and the little films in the piece guide both use it.
   ========================================================================== */
class Session {
  constructor(lv, wake) {
    this.board = new Rules.Board(lv); this.wake = wake; this.fx = []; this.held = null; this.won = false;
    this.goal = Array.from(this.board.gap); this.seen = this.goal.slice(); this.lean = this.goal.map(() => 0);
    this.swing = this.board.pieces.map((p, i) => (isWafer(p) ? (this.board.side[i] ? p.a1 : p.a0) : 0)); this.last = performance.now();
  }
  listener() {
    const at = performance.now(), B = this.board, say = (text, p, c) => this.say(text, p.x, p.y - (p.r || 0) - 5, c);
    return {
      cut: li => this.fx.push({ type: 'pop', li, at, ms: 300 }), free: pi => this.fx.push({ type: 'fly', pi, at: at + 40, ms: 650 }),
      hit: li => { if (B.links[li].t === 'frost' && B.hp[li] > 0) this.say('Cracked! Once more', B.links[li].x, B.links[li].y - 6, '#2D7FA8'); },
      unlock: () => this.say('Padlocks open!', 50, 20, GOOD), fizz: pi => say('Fizz!', B.pieces[pi], PICK), retie: li => this.say('Tied again!', B.links[li].x, B.links[li].y, BAD),
      nudge: (from, to) => say('Hop!', B.pieces[to], PICK),
    };
  }
  say(text, x, y, colour) { this.fx.push({ type: 'word', text, x, y, colour: colour || BAD, at: performance.now(), ms: 1500 }); this.wake(); }
  turnGoals() { this.board.pieces.forEach((p, i) => { if (p.k !== 'arc') return; let d = this.board.gap[i] - Rules.wrap360(this.goal[i]); d = ((d % 360) + 540) % 360 - 180; this.goal[i] += d; }); }
  // one touch on a ring: grab, click, click..., let go. It turns the way of its first click only, 7 clicks at most.
  grab(pi) { this.held = { pi, dir: 0, n: 0, before: this.board.capture() }; }
  click(dir) {
    const h = this.held;
    if (h.n && dir !== h.dir) return 'back';
    if (h.n >= 7) return 'full';
    const why = this.board.whyNotTouch(h.pi, dir);
    if (why) return why;
    this.board.twistStep(h.pi, dir, this.listener()); h.dir = dir; h.n++; this.turnGoals(); this.wake();
    return '';
  }
  letGo() { const h = this.held; this.held = null; this.lean.fill(0); if (!h || !h.n) return null; this.board.endGesture(this.listener()); this.turnGoals(); this.wake(); return { before: h.before, move: this.board.toMove({ p: h.pi, dir: h.dir, steps: h.n }) }; }
  tap(pi) { const before = this.board.capture(), g = { p: pi, slide: isRod(this.board.pieces[pi]), flip: isWafer(this.board.pieces[pi]), dir: 0, steps: 0 }; if (!this.board.apply(g, this.listener())) return null; this.turnGoals(); this.wake(); return { before, move: this.board.toMove(g) }; }
  back(state) { this.board.restore(state); this.fx = []; this.held = null; this.lean.fill(0); this.turnGoals(); this.seen = this.goal.slice(); this.wake(); }
  scene() {
    const now = performance.now(), dt = Math.min(60, now - this.last), B = this.board, pieces = [], by = []; this.last = now;
    let busy = false; const k = calm.matches ? 1 : 1 - Math.exp(-dt / 45);
    this.fx = this.fx.filter(f => now < f.at + f.ms); if (this.fx.length || this.held) busy = true;
    const fly = new Map(), pop = new Map(); this.fx.forEach(f => { if (f.type === 'fly') fly.set(f.pi, f); if (f.type === 'pop') pop.set(f.li, f); });
    B.pieces.forEach((p, i) => {
      const want = this.goal[i] + this.lean[i]; if (Math.abs(want - this.seen[i]) > 0.1) { this.seen[i] += (want - this.seen[i]) * k; busy = true; } else this.seen[i] = want;
      const f = fly.get(i); if (!B.alive[i] && !f) return;
      const sp = Object.assign({}, p, { g: p.k === 'arc' ? this.seen[i] : 0, alpha: 1, dx: 0, dy: 0, scale: 1, side: B.side[i], budget: B.budget[i], index: i, dozing: B.asleep(i), fizz: p.fizz });
      if (isWafer(p)) { const a = B.side[i] ? p.a1 : p.a0; let d = ((a - this.swing[i]) % 360 + 540) % 360 - 180; if (Math.abs(d) > 0.5) { this.swing[i] += d * k; busy = true; } else this.swing[i] = a; sp.swing = rad(this.swing[i]); }
      if (f && now > f.at) {
        const t = clamp((now - f.at) / f.ms, 0, 1); sp.mood = 'face_joy';
        if (isRod(p)) { sp.dx = p.ex * t * t * 110; sp.dy = p.ey * t * t * 110; sp.alpha = 1 - clamp((t - 0.45) / 0.55, 0, 1); }
        else { sp.dy = -8 * Math.sin(t * 2.2) + 60 * t * t; sp.scale = 1 + 0.14 * Math.sin(Math.min(1, t * 1.6) * Math.PI); sp.alpha = 1 - clamp((t - 0.3) / 0.7, 0, 1); }
      }
      const s = this.fx.find(q => q.type === 'shake' && q.pi === i); if (s) sp.dx += Math.sin((now - s.at) / s.ms * Math.PI * 7) * 1.2 * (1 - (now - s.at) / s.ms);
      pieces.push(sp); by[i] = sp;
    });
    const links = [];
    B.links.forEach((l, i) => {
      const f = pop.get(i); if (!B.linkAlive[i] && !f) return; if (!by[l.a] || !by[l.b]) return;
      const t = f ? clamp((now - f.at) / f.ms, 0, 1) : 0; links.push({ idx: i, a: by[l.a], b: by[l.b], t: l.t, x: l.x, y: l.y, hp: B.hp[i], alpha: 1 - t, pop: t });
    });
    if (busy) this.wake();
    return { pieces, links, keyOut: B.keyOut };
  }
}

function pieceAt(pieces, x, y, slack) {
  let best = null, d0 = Infinity;
  for (const p of pieces) if (!isRing(p)) { const b = isWafer(p) ? Rules.waferBar(p, p.side != null ? p.side : p.s ? 1 : 0) : p, d = Rules.segmentDistance(b, x, y); if (d < 2.6 + slack && d < d0) { best = p; d0 = d; } }
  if (best) return best;
  for (const p of pieces) if (isRing(p)) { const d = Rules.rimDistance(p, x, y); if (d < RING_W / 2 + slack && d < d0) { best = p; d0 = d; } }
  if (best) return best;
  for (const p of pieces) if (isRing(p) && Math.hypot(x - p.x, y - p.y) < p.r && p.r < d0) { best = p; d0 = p.r; }
  return best;
}

/* ==========================================================================
   PLAY MODE
   ========================================================================== */
const WHY_NOT = {
  pinned: 'A stick holds this ring. Tap the stick first.', 'pinned-partner': 'A stick holds the ring on the other side of the cog.', asleep: 'It is asleep. Turn its cog partner.',
  oneway: 'This ring only turns the way its arrow points.', locked: 'The padlock stops it. Free the key first.', caramel: 'The caramel has set. It can’t turn any more.',
  full: 'That is a full turn.', loop: 'This ring has no gap. Turn the rings that hold it.', lockedStick: 'A padlock holds this stick. Free the key first.', back: 'One touch turns one way. Let go, then turn back.',
};
const Play = (() => {
  let s = null, undoStack = [], moves = [], extra = 0, press = null, hint = null, over = false, show = null, focus = -1, winTimer = 0, told = 0;
  const result = () => Solver.peek(cur()), par = () => { const r = result(); return r && r.solved ? r.par : null; };
  const limits = () => (par() ? budgetOf(cur(), par()) : null);
  function start() { s = new Session(cur(), requestRender); undoStack = []; moves = []; extra = 0; press = null; hint = null; over = false; focus = -1; clearTimeout(winTimer); card(null); hud(); requestRender(); }
  function enter() { show = null; start(); Count.event('level-played'); }
  function exit() { clearTimeout(winTimer); show = null; s = null; card(null); }
  const stars = n => { const b = limits(); return !b || extra ? 1 : n <= b.three ? 3 : n <= b.two ? 2 : 1; };

  function hud() {
    if (!s) return;
    const b = limits(), left = b ? b.moves + extra - moves.length : null, box = $('hudMoves');
    box.replaceChildren(el('b', null, b ? String(left) : String(moves.length)), el('span', null, b ? (left === 1 ? 'move left' : 'moves left') : moves.length === 1 ? 'move' : 'moves'));
    box.classList.toggle('low', !!b && left <= 1);
    $('hudStars').replaceChildren(...(b ? [1, 2, 3].map(k => pic((s.board.isSolved() || !over) && stars(moves.length + (s.board.isSolved() ? 0 : 1)) >= k ? 'star' : 'star_empty')) : []), el('span', null, b ? `3 stars in ${b.three}` : ''));
    $('playUndo').disabled = !undoStack.length;
    $('playHelp').textContent = show ? (show.i < show.path.length ? `Step ${show.i + 1} of ${show.path.length}: ${sayMove(show.path[show.i])}` : 'Solved!') : hint ? sayMove(hint.move) : '';
    $('playHelp').hidden = !$('playHelp').textContent; $('showNext').hidden = !show || show.i >= show.path.length;
  }
  function sayMove(m) {
    const p = pieceById(cur(), m.piece), n = lower(named(cur(), m.piece));
    return m.slide ? `Tap ${n}. It slides out.` : m.flip ? `Tap ${n}. It swings.` : `Turn ${n} ${m.dir > 0 ? 'right ↻' : 'left ↺'}, ${plural(m.steps, 'click')}.`;
  }
  function made(done) {
    if (!done) return;
    undoStack.push(done.before); moves.push(done.move); hint = null;
    if (s.board.isSolved()) { over = true; clearTimeout(winTimer); winTimer = setTimeout(win, 750); Count.event('level-solved'); Tutorial.on('solved'); }
    else { const b = limits(); if (b && moves.length >= b.moves + extra) { over = true; clearTimeout(winTimer); winTimer = setTimeout(lost, 600); } }
    hud();
  }
  function refuse(pi, why, flash) {
    const p = s.board.pieces[pi], now = performance.now(); s.fx.push({ type: 'shake', pi, at: now, ms: 380 });
    if (flash != null && flash >= 0) s.fx.push({ type: 'flash', pi: flash, at: now, ms: 1400 });
    const text = WHY_NOT[why] || why; announce(text);
    if (now - told > 300) { const m = centerOf(p); s.say(text, m.x, m.y - (p.r || 2) - 6); told = now; }
  }
  function refuseTurn(pi, why) {
    const B = s.board; if (why === 'pinned') { const rod = B.pinnedBy(pi); return refuse(pi, B.linksByPiece[pi].some(li => B.linkAlive[li] && B.other(li, pi) === rod) ? 'pinned' : 'pinned-partner', rod); }
    if (why === 'locked') return refuse(pi, 'locked', B.pieces.findIndex((p, i) => p.item === 'key' && B.alive[i]));
    if (why === 'asleep') return refuse(pi, 'asleep', B.liveLinksOf(pi).filter(li => B.links[li].t === 'gear').map(li => B.other(li, pi))[0]);
    refuse(pi, why);
  }
  function tap(pi) {
    const p = s.board.pieces[pi], B = s.board;
    if (p.k === 'loop') return refuse(pi, 'loop');
    if (p.k === 'arc') { const why = B.whyNotTouch(pi, 1) && B.whyNotTouch(pi, -1); return why ? refuseTurn(pi, why) : refuse(pi, 'Drag it round to turn it.'); }
    if (isRod(p)) { const by = B.rodBlocker(pi); if (by === pi) return refuse(pi, 'lockedStick', B.pieces.findIndex(q => q.item === 'key')); if (by >= 0) return refuse(pi, `${named(cur(), B.pieces[by].id)} is in the way.`, by); }
    made(s.tap(pi));
  }
  function stopShow() { if (show) { show = null; hud(); } }

  // ---- pointer, as in the game: half a click of drag commits the touch to one way
  function down(x, y) {
    if (!s || over) return;
    const p = pieceAt(s.scene().pieces.filter(q => s.board.alive[q.index]), x, y, 7 / view.scale); if (!p) return;
    stopShow(); focus = -1;
    press = { pi: p.index, x, y, moved: false, a: Rules.angleTo(p.x || 0, p.y || 0, x, y), free: 0, finger: 0, lead: 0, said: false };
    if (p.k === 'arc') s.grab(p.index);
  }
  function move(x, y) {
    if (!press || !s) { canvas.style.cursor = s && !over && pieceAt(s.board.pieces.filter((_, i) => s.board.alive[i]), x, y, 5 / view.scale) ? 'grab' : ''; return; }
    if (!press.moved && Math.hypot(x - press.x, y - press.y) * view.scale > 6) press.moved = true;
    const p = s.board.pieces[press.pi]; if (p.k !== 'arc' || !press.moved || !s.held) return;
    const a = Rules.angleTo(p.x, p.y, x, y); let d = ((a - press.a) % 360 + 540) % 360 - 180; press.a = a;
    const h = s.held, stop = why => { if (!press.said) { press.said = true; refuseTurn(press.pi, why); } };
    if (!h.n) {
      press.free = clamp(press.free + d, -40, 40);
      if (Math.abs(press.free) >= 22.5) { const why = s.click(Math.sign(press.free)); if (why) stop(why); else { press.finger = press.lead = Math.abs(press.free); press.said = false; } }
      if (!h.n) { s.lean[press.pi] = press.said ? Math.sign(press.free) * 6 : press.free * 0.6; requestRender(); return; }
    } else { press.finger += d * h.dir; press.lead = Math.max(press.lead, press.finger); }
    while (press.lead >= (h.n + 0.5) * 45) { const why = s.click(h.dir); if (why) { press.lead = press.finger = h.n * 45 + 20; if (s.board.alive[press.pi]) stop(why); break; } }
    const over45 = press.lead - h.n * 45; s.lean.fill(0); if (s.board.alive[press.pi]) s.board.gearTrain(press.pi, h.dir).forEach((way, m) => { s.lean[m] = way * over45 * 0.5; });
    requestRender();
  }
  function up(cancelled) {
    const was = press; press = null; if (!was || !s) return;
    if (s.held) { const done = s.letGo(); if (done) return made(done); }
    requestRender(); if (!was.moved && !cancelled) tap(was.pi);
  }

  // ---- keyboard: , and . choose a piece, left and right turn it, Enter lets go or taps
  function key(e) {
    if (!s || over) return false;
    const alive = s.board.pieces.map((_, i) => i).filter(i => s.board.alive[i]);
    if (e.key === ',' || e.key === '.') { settle(); const at = alive.indexOf(focus); focus = alive[(at + (e.key === '.' ? 1 : -1) + alive.length) % alive.length] ?? alive[0]; announce(named(cur(), s.board.pieces[focus].id)); requestRender(); return true; }
    if (focus < 0 || !s.board.alive[focus]) return false;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (s.board.pieces[focus].k !== 'arc') return true; stopShow(); if (!s.held) s.grab(focus); const why = s.click(e.key === 'ArrowRight' ? 1 : -1); if (why) { if (!s.held.n) s.held = null; refuseTurn(focus, why); } else if (!s.board.alive[focus]) settle(); return true; }
    if (e.key === 'Enter') { if (s.held) settle(); else { stopShow(); tap(focus); } return true; }
    return false;
  }
  function settle() { if (s && s.held) made(s.letGo()); }

  function undo() { if (!s || !undoStack.length) return; if (s.held) s.letGo(); s.back(undoStack.pop()); moves.pop(); over = false; hint = null; clearTimeout(winTimer); card(null); if (show) show.i = Math.max(0, show.i - 1); hud(); }
  function restart() { show = null; start(); }
  function askHint() {
    if (!s || over) return; settle(); const n = moves.length; $('playHint').disabled = true;
    Solver.from(cur(), moves.slice(), (r, done) => {
      if (!done) return; $('playHint').disabled = false; if (!s || n !== moves.length || ui.mode !== 'play') return;
      if (r.solved && r.path.length) { hint = { move: r.path[0] }; hud(); announce(sayMove(r.path[0])); requestRender(); }
      else toast(r.impossible ? 'There is no way out from here. Undo a move, or start again.' : 'This one is too big for a hint from here. Try undo.', 'no');
    });
  }
  function showMe() { const r = result(); if (!r || !r.solved) return toast(r && r.impossible ? 'There is nothing to show: this level can’t be solved yet.' : 'Still checking. Try again in a moment.', 'no'); start(); show = { path: r.path, i: 0 }; hud(); }
  function showNext() {
    if (!show || !s || over) return; const m = show.path[show.i]; if (!m) return; const pi = s.board.byId[m.piece].index;
    if (m.slide || m.flip) { show.i++; made(s.tap(pi)); return; }
    s.grab(pi); let n = 0; $('showNext').disabled = true;
    const tick = () => { if (!s || !show) { $('showNext').disabled = false; return; } if (n < m.steps && s.board.alive[pi] && !s.click(m.dir)) { n++; setTimeout(tick, 170); } else { $('showNext').disabled = false; show.i++; made(s.letGo()); } }; tick();
  }

  function card(kids) { const c = $('playCard'); c.hidden = !kids; if (kids) { c.replaceChildren(...kids); const b = c.querySelector('button'); b && b.focus({ preventScroll: true }); } }
  function win() {
    if (!s) return; if (Tutorial.active) return;
    const n = moves.length, k = stars(n), r = result(), p = par();
    card([pic('popsy_cheer', 'mascot'), el('h2', null, 'Solved!'), el('div', { class: 'stars', 'aria-label': plural(k, 'star') }, [1, 2, 3].map(i => pic(i <= k ? 'star' : 'star_empty'))),
      el('p', null, `You used ${plural(n, 'move')}.`, p ? ` The fewest ${r.exact ? 'is' : 'we know is'} ${p}.` : ''), thinkingLine(r) && el('p', { class: 'small' }, thinkingLine(r)),
      el('div', { class: 'row' }, el('button', { class: 'btn big', onclick: () => setMode('build') }, icon('pen'), 'Change this level'), el('button', { class: 'btn', onclick: restart }, icon('restart'), 'Play again'), el('button', { class: 'btn', onclick: openLevels }, icon('levels'), 'Levels'))]);
  }
  function lost() {
    if (!s) return; if (Tutorial.active) { restart(); return toast('No moves left, so here it is again. Turn it half way round, in one go.'); }
    card([pic('popsy_sad', 'mascot'), el('h2', null, 'No moves left'), el('p', null, 'The game gives a few spare moves, not more. Some touches freed nothing, or came too early.'),
      el('div', { class: 'row' }, el('button', { class: 'btn big', onclick: restart }, icon('restart'), 'Try again'), el('button', { class: 'btn', onclick: undo }, icon('undo'), 'Undo one move'), el('button', { class: 'btn', onclick: () => { extra += 3; over = false; card(null); hud(); } }, icon('plus'), '3 more moves'))]);
  }

  function overlay(c, scene) {
    const now = performance.now(), find = i => scene.pieces.find(p => p.index === i);
    for (const f of s.fx) if (f.type === 'flash') { const p = find(f.pi), t = (now - f.at) / f.ms; if (p) outline(c, p, `rgba(212,42,85,${(1 - t) * (0.65 + 0.35 * Math.sin(t * 20))})`, 4); }
    if (focus >= 0 && find(focus)) outline(c, find(focus), PICK, 3);
    const m = show && !s.held ? show.path[show.i] : hint && hint.move, p = m && scene.pieces.find(q => q.id === m.piece);
    if (p && !over) {
      outline(c, p, 'rgba(122,59,208,0.8)', 3);
      if (m.slide) { const e = rodEnds(p); drawHand(c, e.bx, e.by, now); }
      else if (m.flip) { const b = Rules.waferBar(p, p.side); drawHand(c, (b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, now); }
      else { c.save(); c.translate(view.ox, view.oy); c.scale(view.scale, view.scale); drawTurnArrow(c, p.x, p.y, p.r + RING_W, p.g, m.dir * m.steps * 45, PICK, 1.3); c.restore(); }
      if (!calm.matches) requestRender();
    }
    for (const f of s.fx) if (f.type === 'word' && now > f.at) { const t = (now - f.at) / f.ms, q = toScreen(f.x, f.y); c.save(); c.globalAlpha = t < 0.8 ? 1 : (1 - t) * 5; c.font = '700 14px Fredoka, sans-serif'; const w = c.measureText(f.text).width / 2 + 16; tag(c, f.text, clamp(q.x, w, view.w - w), Math.max(64, q.y - t * 10), f.colour, 14); c.restore(); }
  }
  return { enter, exit, scene: () => s.scene(), overlay, down, move, up, key, undo, restart, askHint, showMe, showNext, hud, get count() { return moves.length; }, get session() { return s; }, get solved() { return !!s && s.board.isSolved(); } };
})();
function drawHand(c, x, y, now) { const s = toScreen(x, y), im = images.hand, k = calm.matches ? 0 : Math.sin(now / 220) * 4; c.drawImage(im, s.x - 12, s.y - 2 + k, 46, 46 * im.height / im.width); }

// The designer's question after "can it be solved?": does it ask for any thinking?
function thinkingLine(r) {
  if (!r || !r.solved || !r.careless || !r.careless.tries) return '';
  const ten = Math.round(r.careless.passed / r.careless.tries * 10), often = ten > 9 ? 'almost always' : ten < 1 ? 'almost never' : `about ${ten} times in 10`;
  return `A careless robot with one spare move solves it ${often}. ${ten >= 8 ? 'So it does not ask for much thinking yet.' : ten > 2 ? 'So it asks for some care.' : 'So you have to stop and think.'}`;
}
