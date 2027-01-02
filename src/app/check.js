/* ==========================================================================
   PROBLEMS — what is wrong with a level, in plain words, with the piece it is about
   and a fix where one is safe. sev: 'stop' (it can't be solved, or the file is broken),
   'care' (it plays, but not the way it looks), 'tip' (design advice, hidden away).
   ========================================================================== */
const KIND_NAMES = { arc: 'Ring', loop: 'Closed ring', rod: 'Stick', wafer: 'Wafer' };
const LINK_NAMES = { hoop: 'Hoop', gear: 'Cog', frost: 'Ice', lock: 'Padlock', twin: 'Twin bow' };
const named = (lv, id) => { const p = pieceById(lv, id); return p ? `${KIND_NAMES[p.k]} ${p.id}` : id; };
const lower = s => s[0].toLowerCase() + s.slice(1);
const list = (lv, ids) => ids.map(id => lower(named(lv, id))).join(' and ');

// Which way should a ring's gap start? As far from its links as it can be, so the turn is a real turn.
function calmGap(lv, p) {
  const at = lv.links.filter(l => l.a === p.id || l.b === p.id).map(l => pieceById(lv, l.a === p.id ? l.b : l.a)).filter(Boolean)
    .map(o => { const q = Rules.linkPoint(p, o); return Rules.angleTo(p.x, p.y, q.x, q.y); });
  let best = p.g, far = -1;
  for (let g = 0; g < 360; g += 45) { const d = Math.min(180, ...at.map(a => Rules.angleDiff(a, g))); if (d > far + 0.5) { far = d; best = g; } }
  return best;
}
// Slide a ring along the line to its partner until the hoop fits.
function moveToFit(still, moving) {
  const d = Math.hypot(moving.x - still.x, moving.y - still.y) || 1, want = still.r + moving.r + ROOM;
  const ux = d < 1.01 && moving.x === still.x && moving.y === still.y ? 1 : (moving.x - still.x) / d, uy = ux === 1 && d < 1.01 ? 0 : (moving.y - still.y) / d;
  moving.x = r2(still.x + ux * want); moving.y = r2(still.y + uy * want);
}
// Put a stick through the middle of a ring, keeping its length and direction.
function threadThrough(rod, ring) {
  const m = centerOf(rod); rod.x1 = r2(rod.x1 + ring.x - m.x); rod.x2 = r2(rod.x2 + ring.x - m.x); rod.y1 = r2(rod.y1 + ring.y - m.y); rod.y2 = r2(rod.y2 + ring.y - m.y);
}
const linksOn = (lv, id) => lv.links.filter(l => l.a === id || l.b === id);
const stuckCount = lv => { try { return new Set(Rules.neverLeaves(new Rules.Board(lv)).map(s => s.id)).size; } catch (e) { return 99; } };
function flipStick(p) { p.ex = r2(-p.ex) || 0; p.ey = r2(-p.ey) || 0; }

// A fix is only offered when it is tried on a copy first and leaves fewer pieces stuck.
function provenFix(lv, now, tries) {
  let best = null, bestLeft = now;
  for (const [label, change] of tries) {
    const copy = clone(lv); try { change(copy); } catch (e) { continue; }
    const left = stuckCount(copy);
    if (left < bestLeft) { bestLeft = left; best = { label, change }; if (!left) break; }
  }
  return best;
}

function stuckProblems(lv, why) {
  const now = new Set(why.map(w => w.id)).size, P = id => pieceById(lv, id);
  const roots = why.filter(w => w.root), seen = new Set(), out = [];
  const tell = (key, title, text, ids, tries, link) => { if (!seen.has(key)) { seen.add(key); out.push({ sev: 'stop', title, text, ids, link, fix: provenFix(lv, now, tries || []) }); } };
  const giveGap = id => [`Give ${lower(named(lv, id))} a gap`, c => { const p = pieceById(c, id); p.k = 'arc'; p.g = calmGap(c, p); }];
  const keyTries = () => lv.pieces.filter(isRing).map(p => [`Put the key in ${lower(named(lv, p.id))}`, c => { c.pieces.forEach(o => { if (o.item === 'key') delete o.item; }); pieceById(c, p.id).item = 'key'; }]);
  const unlock = w => { const l = lv.links.find(k => k.t === 'lock' && (k.a === w.id || k.b === w.id)); const at = lv.links.indexOf(l); return [`Change the padlock to a hoop`, c => { c.links[at].t = 'hoop'; }]; };
  for (const w of roots) {
    const me = named(lv, w.id), it = w.other ? lower(named(lv, w.other)) : '';
    if (w.code === 'no-gap') tell([w.id, w.other].sort().join(), `${me} and ${it} can never come apart`, 'A hoop opens when a gap turns to it. Neither of these rings has a gap.', [w.id, w.other], [giveGap(w.id), giveGap(w.other)]);
    if (w.code === 'no-key') tell('key', 'The padlock has no key', 'A padlock opens when the ring holding the key flies away. No ring holds a key yet.', [w.id, w.other].filter(Boolean), [...keyTries(), unlock(w)]);
    if (w.code === 'flap') {
      tell('flap' + w.id, `${me} can never get past the wafer`, `Tapping a wafer swings it between two sides. ${list(lv, w.by)[0].toUpperCase() + list(lv, w.by).slice(1)} blocks the way out on both sides.`, [w.id, ...w.by],
        [0, 45, 90, 135, 180, 225, 270, 315].map(a => ['Swing the wafer’s other side out of the way', c => { pieceById(c, w.by[0])[P(w.by[0]).s ? 'a0' : 'a1'] = a; }]).concat([['Send the stick out the other way', c => flipStick(pieceById(c, w.id))]]));
    }
    if (w.code === 'oneway') {
      const both = [w.id, ...w.by];
      tell('ow' + both.sort().join(), w.by.length ? `${me} can never turn` : `${me} can’t turn to its hoop`, w.by.length ? 'Cogs turn two rings in opposite ways. These rings are only allowed to turn one way, and the two ways fight.' : 'It may only turn one way, and that way is blocked.', both, both.map(id => [`Let ${lower(named(lv, id))} turn both ways`, c => { delete pieceById(c, id).ow; }]));
    }
    if (w.code === 'asleep') tell('zz', `${me} is asleep and nobody can turn it`, 'A sleeping ring only turns when its cog partner turns. Every ring on this cog is asleep.', [w.id, w.other].filter(Boolean), [w.id, w.other].filter(Boolean).map(id => [`Wake ${lower(named(lv, id))} up`, c => { delete pieceById(c, id).sleepy; }]));
    if (w.code === 'wall' && P(w.id).k === 'arc') tell('wall' + w.id, `${me}’s gap can’t reach ${it}`, 'A shut padlock is a wall for the gap. Padlocks stop it on both sides before it gets to this hoop.', [w.id, w.other],
      [0, 45, 90, 135, 180, 225, 270, 315].map(g => [`Start ${lower(me)}’s gap somewhere else`, c => { pieceById(c, w.id).g = g; }]).concat([unlock(w)]));
  }
  if (!out.length && why.length) {
    // nobody is to blame alone: they wait for each other
    const keyStuck = why.find(w => w.code === 'key-stuck'), rod = why.find(w => w.code === 'blocked'), ids = [...new Set(why.map(w => w.id))];
    if (keyStuck) {
      const key = lv.pieces.find(p => p.item === 'key');
      tell('keyin', 'The key is locked in', `The padlock waits for the key, and ${lower(named(lv, key.id))} (it holds the key) can’t leave before the padlock opens.`, [key.id, keyStuck.id, keyStuck.other].filter(Boolean), [...keyTries(), unlock(keyStuck)]);
    } else if (rod) {
      const by = rod.by.length ? rod.by : [rod.id];
      tell('rod', `${named(lv, rod.id)} can never slide out`, `${list(lv, by)[0].toUpperCase() + list(lv, by).slice(1)} ${by.length > 1 ? 'are' : 'is'} in the way, and can’t leave before this stick does.`, [rod.id, ...by],
        why.filter(w => w.code === 'blocked').map(w => [`Send ${lower(named(lv, w.id))} out the other way`, c => flipStick(pieceById(c, w.id))]));
    } else tell('ring', 'Some pieces wait for each other', `${list(lv, ids)[0].toUpperCase() + list(lv, ids).slice(1)} can never leave.`, ids);
  }
  return out;
}

function findProblems(lv, r) {
  const out = [], P = id => pieceById(lv, id);
  const add = (sev, title, text, ids = [], fixLabel, change, link) => out.push({ sev, title, text, ids, link, fix: fixLabel ? { label: fixLabel, change } : null });
  const drop = i => c => { c.links.splice(i, 1); };
  if (!lv.pieces.length) return out;

  // ---- broken bits (mostly from old or hand-made files)
  const count = new Map(); lv.pieces.forEach(p => count.set(p.id, (count.get(p.id) || 0) + 1));
  lv.pieces.forEach((p, i) => { if (!p.id || (count.get(p.id) > 1 && lv.pieces.findIndex(o => o.id === p.id) !== i)) add('stop', p.id ? `Two pieces are both called ${p.id}` : 'A piece has no name', 'The game needs a different name for each piece. Only the first one works now.', [p.id], 'Give it a new name', c => { c.pieces[i].id = nextId(c.pieces[i].k, c); }); });
  const pairs = new Set();
  lv.links.forEach((l, i) => {
    const a = P(l.a), b = P(l.b), pair = [l.a, l.b].sort().join('|');
    if (!a || !b) return add('stop', 'A hoop holds a piece that is not there', `It joins “${l.a}” and “${l.b}”.`, [], 'Remove it', drop(i), i);
    if (a === b) return add('stop', `${named(lv, a.id)} is joined to itself`, 'A hoop needs two pieces.', [a.id], 'Remove it', drop(i), i);
    if (pairs.has(pair)) return add('care', `${named(lv, a.id)} and ${lower(named(lv, b.id))} are joined twice`, 'Only the first one counts.', [a.id, b.id], 'Remove the extra one', drop(i), i);
    pairs.add(pair);
    if (isWafer(a) || isWafer(b)) return add('stop', 'A wafer can’t be joined', 'A wafer only stands in the way of sticks.', [a.id, b.id], 'Remove the hoop', drop(i), i);
    if (!isRing(a) && !isRing(b)) return add('stop', 'Two sticks can’t be joined', 'A stick goes through a ring.', [a.id, b.id], 'Remove the hoop', drop(i), i);
    if (isRing(a) && isRing(b)) {
      const room = Rules.rimGap(a, b), free = [b, a].find(p => linksOn(lv, p.id).length === 1);
      if (room < HOOP_ROOM.min || room > HOOP_ROOM.max) {
        const still = free === b ? a : b;
        add('care', room > 0 ? (room < HOOP_ROOM.min ? `${named(lv, a.id)} and ${lower(named(lv, b.id))} are too close` : `${named(lv, a.id)} and ${lower(named(lv, b.id))} are too far apart`) : `${named(lv, a.id)} and ${lower(named(lv, b.id))} overlap`,
          'It still works, but the hoop between them is hard to see.', [a.id, b.id], free && !calls(lv, free) ? 'Move it to the right distance' : null, c => moveToFit(pieceById(c, still.id), pieceById(c, free.id)), i);
      }
      if (l.t === 'gear' && (a.k !== 'arc' || b.k !== 'arc')) { const loop = a.k !== 'arc' ? a : b; add('care', 'This cog turns nothing', `A cog needs two rings with a gap. ${named(lv, loop.id)} has no gap, so it never turns.`, [a.id, b.id], `Give ${lower(named(lv, loop.id))} a gap`, c => { const p = pieceById(c, loop.id); p.k = 'arc'; p.g = calmGap(c, p); }, i); }
      for (const p of [a, b]) if (p.k === 'arc') {
        const at = Rules.linkPoint(a, b);
        if (Rules.angleDiff(Rules.angleTo(p.x, p.y, at.x, at.y), p.g) < Rules.GAP / 2 - 1) add('care', `${named(lv, p.id)}’s gap already sits on the hoop`, 'A hoop only opens when the gap turns to it. Now the player has to turn away and come back.', [p.id], 'Turn the gap away', c => { const q = pieceById(c, p.id); q.g = calmGap(c, q); }, i);
      }
    } else {
      const rod = isRing(a) ? b : a, ring = isRing(a) ? a : b, at = Rules.linkPoint(a, b);
      if (Rules.rimDistance(ring, at.x, at.y) > 1.5) add('stop', `${named(lv, rod.id)} does not touch ${lower(named(lv, ring.id))}`, 'They are joined, but the stick has to go through the ring.', [rod.id, ring.id], 'Put the stick through the ring', c => threadThrough(pieceById(c, rod.id), pieceById(c, ring.id)), i);
      if (l.t === 'gear' || l.t === 'frost' || l.t === 'twin') add('care', `${LINK_NAMES[l.t]} does nothing on a stick`, 'Between a stick and a ring, only a hoop or a padlock works.', [rod.id, ring.id], 'Change it to a hoop', c => { c.links[i].t = 'hoop'; delete c.links[i].p; }, i);
    }
  });

  // ---- can it be solved?
  if (r && r.impossible && r.why && r.why.length) out.push(...stuckProblems(lv, r.why));
  else if (r && r.impossible) add('stop', 'Every way through gets stuck', `The checker tried every possible move. ${list(lv, r.left || [])[0]?.toUpperCase() || ''}${list(lv, r.left || []).slice(1)} ${(r.left || []).length === 1 ? 'is' : 'are'} always left at the end. Try turning a gap, or taking one piece away.`, r.left || []);

  // ---- pieces that do nothing
  const rods = lv.pieces.filter(isRod), locks = lv.links.filter(l => l.t === 'lock'), keys = lv.pieces.filter(p => p.item === 'key');
  for (const p of lv.pieces) {
    if (!p.id) continue;
    const mine = linksOn(lv, p.id);
    if (isRing(p) && !mine.length && (lv.links.length || (lv.pieces.length > 1 && !out.some(o => o.loose)))) {
      const near = lv.pieces.filter(o => o !== p && isRing(o)).map(o => ({ o, room: Rules.rimGap(p, o) })).sort((x, y) => x.room - y.room)[0];
      add('care', `${named(lv, p.id)} is not joined to anything`, 'A ring that nothing holds flies away by itself. Join it to another piece.', [p.id], near ? `Join it to ${lower(named(lv, near.o.id))}` : null, near && (c => { c.links.push({ a: p.id, b: near.o.id, t: 'hoop' }); const q = pieceById(c, p.id); moveToFit(pieceById(c, near.o.id), q); if (q.k === 'arc') q.g = calmGap(c, q); })); out[out.length - 1].loose = true;
    }
    if (isRod(p)) {
      const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1), e = Math.hypot(p.ex, p.ey);
      const along = len && Math.abs((p.x2 - p.x1) * p.ey - (p.y2 - p.y1) * p.ex) / len;
      if (len < 4) add('stop', `${named(lv, p.id)} is too short`, 'Nobody could see or tap it.', [p.id], 'Make it longer', c => { const q = pieceById(c, p.id), m = centerOf(q); Object.assign(q, { x1: r2(m.x - 15), x2: r2(m.x + 15), y1: m.y, y2: m.y, ex: 1, ey: 0 }); });
      else if (e < 0.9 || e > 1.1 || along > 0.06) add('stop', `${named(lv, p.id)} would slide out sideways`, 'A stick slides along its own length, arrow first.', [p.id], 'Point it along its length', c => { const q = pieceById(c, p.id), s = (q.x2 - q.x1) * q.ex + (q.y2 - q.y1) * q.ey < 0 ? -1 : 1; q.ex = r2(s * (q.x2 - q.x1) / len); q.ey = r2(s * (q.y2 - q.y1) / len); });
      if (!mine.length) { const hit = lv.pieces.find(o => isRing(o) && crosses(p, o)); add('care', `${named(lv, p.id)} holds nothing`, 'A stick holds still every ring it goes through. This one is not joined to a ring yet.', [p.id], hit ? `Join it to ${lower(named(lv, hit.id))}` : null, hit && (c => { c.links.push({ a: p.id, b: hit.id, t: 'hoop' }); })); }
    }
    if (isWafer(p)) {
      if (!rods.length) add('care', `${named(lv, p.id)} has nothing to block`, 'A wafer only blocks sticks, and this level has no stick.', [p.id]);
      else {
        if (!(p.len >= 4)) add('stop', `${named(lv, p.id)} is too short`, 'Nobody could see or tap it.', [p.id], 'Make it longer', c => { pieceById(c, p.id).len = 16; });
        if (Rules.angleDiff(p.a0, p.a1) < 10) add('care', `${named(lv, p.id)} swings to the same place`, 'Both of its sides point the same way, so a tap changes nothing.', [p.id], 'Turn its other side', c => { const q = pieceById(c, p.id); q.a1 = Rules.wrap360(q.a0 + 90); });
        else if (!blocksAny(lv, p)) add('care', `${named(lv, p.id)} is not in any stick’s way`, 'Put it in front of a stick’s arrow. Then the player must tap the wafer first.', [p.id], 'Put it in front of a stick', c => placeWafer(c, pieceById(c, p.id)));
      }
    }
    if (p.k === 'arc') {
      const g = Rules.wrap360(p.g) / 45;
      if (Math.abs(g - Math.round(g)) > 1e-6) add('stop', `${named(lv, p.id)}’s gap sits between two clicks`, 'Rings turn in steps of one eighth. The game can’t use a gap in between.', [p.id], 'Move it to the nearest click', c => { const q = pieceById(c, p.id); q.g = Rules.wrap360(Math.round(q.g / 45) * 45); });
      if (p.sleepy && !mine.some(l => l.t === 'gear')) add('care', `${named(lv, p.id)} is not really asleep`, 'A sleepy ring only sleeps while a cog holds it. Join it to another ring with a cog.', [p.id]);
    }
    if (p.nudge) {
      const t = P(p.nudge);
      if (!t || t === p || t.k !== 'arc') { const other = lv.pieces.find(o => o !== p && o.k === 'arc'); add('care', `${named(lv, p.id)}’s hop turns nothing`, 'A hop gives one click to another ring that has a gap.', [p.id], other ? `Aim it at ${lower(named(lv, other.id))}` : 'Take the hop off', c => { const q = pieceById(c, p.id); if (other) q.nudge = other.id; else { delete q.nudge; delete q.nd; } }); }
    }
  }
  if (keys.length && !locks.length) add('care', 'The key opens nothing', 'There is no padlock in this level yet. Add one, or take the key out.', keys.map(p => p.id), 'Take the key out', c => c.pieces.forEach(p => { if (p.item === 'key') delete p.item; }));
  if (lv.pieces.length > 32) add('care', `${lv.pieces.length} pieces is too many`, 'The game’s board holds up to 32.', []);

  // ---- pieces the released game no longer has
  const old = [[p => p.cap, 'crown (captain)', p => { delete p.cap; }], [p => p.cb > 0, 'caramel', p => { delete p.cb; }]];
  for (const [has, what, off] of old) { const ids = lv.pieces.filter(has).map(p => p.id); if (ids.length) add('care', `Old piece: ${what}`, 'The released game does not use it any more. It still plays here.', ids, 'Take it off', c => c.pieces.forEach(off)); }
  if (lv.links.some(l => l.t === 'twin')) add('care', 'Old piece: twin bows', 'The released game does not use them any more. They still play here: both must open in one turn.', [], 'Change them to hoops', c => c.links.forEach(l => { if (l.t === 'twin') { l.t = 'hoop'; delete l.p; } }));

  // ---- design tips
  if (r && r.solved) for (const m of r.path) if (!m.slide && !m.flip && m.steps < 3) { add('tip', `${named(lv, m.piece)} only needs a tiny turn`, 'In the game, a good turn is 3 clicks or more. Start its gap further from the hoop.', [m.piece]); break; }
  for (const p of lv.pieces) if (isRing(p) && p.r < 9) { add('tip', `${named(lv, p.id)} is small`, 'Rings of size 9 or more are easier to grab on a phone.', [p.id]); break; }
  const linked = (a, b) => lv.links.some(l => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id));
  const rings = lv.pieces.filter(isRing);
  outer: for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) if (!linked(rings[i], rings[j]) && Rules.rimGap(rings[i], rings[j]) < 2) { add('tip', `${named(lv, rings[i].id)} and ${lower(named(lv, rings[j].id))} look joined, but are not`, 'They almost touch. Move them apart, or join them.', [rings[i].id, rings[j].id]); break outer; }
  const order = { stop: 0, care: 1, tip: 2 };
  return out.sort((a, b) => order[a.sev] - order[b.sev]);
}
// other pieces hold on to where this one stands (a stick through it), so moving it alone would break more than it mends
const calls = (lv, p) => lv.pieces.some(o => isRod(o) && crosses(o, p));
function crosses(rod, ring) { const at = Rules.linkPoint(rod, ring); return Rules.rimDistance(ring, at.x, at.y) < 1.5; }
function blocksAny(lv, w) { return lv.pieces.some(p => isRod(p) && [0, 1].some(s => { const q = clone(w); q.s = s; return stickMeets(p, q); })); }
function stickMeets(rod, wafer) {
  const b = Rules.waferBar(wafer, wafer.s ? 1 : 0), len = Math.hypot(rod.x2 - rod.x1, rod.y2 - rod.y1), n = Math.max(4, Math.floor(len / 2));
  for (let d = 1.5; d < 160; d += 1.5) for (let i = 0; i <= n; i++) if (Rules.segmentDistance(b, rod.x1 + (rod.x2 - rod.x1) * i / n + rod.ex * d, rod.y1 + (rod.y2 - rod.y1) * i / n + rod.ey * d) < Rules.TUBE * 0.95) return true;
  return false;
}
// In front of the nearest stick's tip, shut, with its other side folded back beside the lane.
function placeWafer(lv, w) {
  const rods = lv.pieces.filter(isRod); if (!rods.length) return false;
  const rod = rods.map(p => { const e = rodEnds(p); return { p, e, d: Math.hypot(e.tx - w.x, e.ty - w.y) }; }).sort((a, b) => a.d - b.d)[0];
  const { ex, ey } = rod.p, nx = -ey, ny = ex;
  for (const ahead of [9, 14, 20]) for (const side of [1, -1]) {
    const x = rod.e.tx + ex * ahead + nx * side * 8, y = rod.e.ty + ey * ahead + ny * side * 8;
    Object.assign(w, { x: r2(x), y: r2(y), len: 16, a0: Rules.wrap360(Math.round(Math.atan2(-ny * side, -nx * side) * 180 / Math.PI / 45) * 45), a1: Rules.wrap360(Math.round(Math.atan2(ey, ex) * 180 / Math.PI / 45) * 45) }); delete w.s;
    const clear = lv.pieces.every(p => p === w || p === rod.p || !isRing(p) || Math.abs(Math.hypot(p.x - x, p.y - y) - p.r) > 5);
    if (clear) break;
  }
  return true;
}

const Problems = { all: [], stuck: new Set(), marked: new Map(), refresh() {
  const lv = cur(), r = Solver.peek(lv);
  this.all = findProblems(lv, r); this.stuck = new Set(r && r.impossible && r.why ? r.why.map(w => w.id) : r && r.impossible ? r.left : []);
  this.marked = new Map(); for (const p of this.all) if (p.sev !== 'tip') for (const id of p.ids) if (!this.marked.has(id)) this.marked.set(id, p.sev);
  return this.all;
} };
