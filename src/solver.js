  // ---------- stars (MoveBudget.cs, StarTargets) ----------
  // The most moves that still earn three and two stars, for a level that names no targets itself.
  function starTargets(par, budget, three, two) {
    var spare = Math.max(0, budget - par), pct = function (p) { return Math.floor((spare * p + 50) / 100); };
    var t3 = spare < 3 ? par : par + pct(40), t2 = spare < 3 ? par + 1 : Math.max(par + pct(70), t3 + 1);
    if (three > 0) return { three: three, two: two > 0 ? Math.max(two, three) : Math.max(t2, three + 1) };
    return { three: t3, two: t2 };
  }

  // ---------- solver ----------
  // Three steps, each honest about what it knows:
  //   1. neverLeaves(): a proof that some piece can never go, with the reason. Instant.
  //   2. a narrow search that finds one way to clear the board quickly (not always the shortest).
  //   3. a full search, shortest first. If it finishes, the move count is exact.
  // "Not solvable" is only ever said after a proof: step 1, or step 3 having seen every position.

  // What is still on the board, counted the way the level engine's lab does.
  B.weight = function () {
    var n = 0;
    for (var i = 0; i < this.pieces.length; i++) if (this.alive[i] && this.pieces[i].k !== 'wafer') n++;
    for (i = 0; i < this.links.length; i++) if (this.linkAlive[i]) n += this.hp[i];
    return n;
  };

  // For each ring and each of its links: the turns (of 8) at which the gap sits over it, as bits.
  B._buildMasks = function () {
    var self = this;
    this._mask = this.pieces.map(function (p, pi) {
      var out = {};
      if (p.k === 'arc') self.linksByPiece[pi].forEach(function (li) {
        var l = self.links[li], ang = l.a === pi ? l.angA : l.angB, m = 0;
        for (var s = 0; s < 8; s++) if (angleDiff(ang, wrap360(self.gap0[pi] + s * STEP)) < GAP / 2 - 1) m |= 1 << s;
        out[li] = m;
      });
      return out;
    });
    this._maskList = this.pieces.map(function (p, pi) { return self.linksByPiece[pi].map(function (li) { return self._mask[pi][li] || 0; }); });
    this._cap = this.pieces.some(function (p) { return p.cap; });
    this._twins = this.links.some(function (l) { return l.t === 'twin'; });
    this._hoppers = this.pieces.map(function (_, i) { return i; }).filter(function (i) { return self.nudgeTarget[i] >= 0; });
    this._loose = this.links.map(function (l) { return l.t === 'hoop' || l.t === 'lock'; });   // kinds that only mark a stretch
  };
  B.turnOf = function (i) { return Math.round(wrap360(this.gap[i] - this.gap0[i]) / STEP) % 8; };

  // Does this ring's exact angle matter? (Cogs, ice, a hop's target, old caramel, twins and captains.)
  B._exactRing = function (i) {
    if (this._cap || this.pieces[i].cb >= 0) return true;
    for (var h = 0; h < this._hoppers.length; h++) if (this.nudgeTarget[this._hoppers[h]] === i && this.alive[this._hoppers[h]]) return true;
    var list = this.linksByPiece[i];
    for (var k = 0; k < list.length; k++) if (this.linkAlive[list[k]] && !this._loose[list[k]]) return true;
    return false;
  };

  // Positions that play the same share a key. A plain ring may rest anywhere between two of its
  // links: one touch takes it past either of them all the same, so only the stretch counts.
  B.foldKey = function () {
    if (!this._maskList) this._buildMasks();
    var out = '', np = this.pieces.length;
    for (var i = 0; i < np; i++) {
      if (!this.alive[i]) { out += '-'; continue; }
      var p = this.pieces[i];
      if (p.k === 'wafer') { out += this.side[i] ? 'x' : 'w'; continue; }
      if (p.k !== 'arc') { out += 'o'; continue; }
      var s = this.turnOf(i), live = 0, list = this.linksByPiece[i], ml = this._maskList[i];
      for (var k = 0; k < list.length; k++) if (this.linkAlive[list[k]]) live |= ml[k];
      if (live >> s & 1 || this._exactRing(i)) { out += s; if (p.cb >= 0) out += '(' + this.budget[i] + ')'; continue; }
      for (k = 0; k < 7 && !(live >> ((s + 7) % 8) & 1); k++) s = (s + 7) % 8;
      out += 'abcdefgh'[s];
    }
    for (i = 0; i < this.links.length; i++) out += this.linkAlive[i] ? this.hp[i] : 0;
    return out;
  };

  // Every different position one touch can reach from here: fn(board, gesture) is called with the
  // board standing in it. Clicks that change nothing that matters are passed over.
  B.eachMove = function (from, fn) {
    if (!this._maskList) this._buildMasks();
    this.restore(from);
    // a ring nothing holds (a loose one in a new level) flies off at the first real click: play that one in full
    var loose = false;
    for (var i = 0; i < this.pieces.length; i++) if (this.alive[i] && isRing(this.pieces[i]) && !this.hasLiveLinks(i)) loose = true;
    for (i = 0; i < this.pieces.length; i++) {
      if (!this.alive[i]) continue;
      var p = this.pieces[i];
      if (p.k === 'rod') { if (this.rodBlocker(i) < 0) { this.slide(i); fn(this, { p: i, slide: true, dir: 0, steps: 0 }); this.restore(from); } continue; }
      if (p.k === 'wafer') { this.flip(i); fn(this, { p: i, flip: true, dir: 0, steps: 0 }); this.restore(from); continue; }
      if (p.k !== 'arc' || this.asleep(i) || this.pinnedBy(i) >= 0) continue;
      var plain = !loose && !this._twins && !this._exactRing(i);
      for (var d = 1; d >= -1; d -= 2) {
        if (plain) this._sweepPlain(i, d, fn);
        else for (var s = 1; s <= 7; s++) {
          if (!this.alive[i] || !this.twistStep(i, d)) break;
          if (this._twins) { var mid = this.capture(); this.endGesture(); fn(this, { p: i, dir: d, steps: s }); this.restore(mid); }
          else fn(this, { p: i, dir: d, steps: s });
        }
        this.restore(from);
      }
    }
  };

  // The same for a ring that turns alone past plain hoops and padlocks: whole stretches at a time.
  B._sweepPlain = function (i, d, fn) {
    if (this.pieces[i].ow && this.pieces[i].ow !== d) return;
    var list = this.linksByPiece[i], ml = this._maskList[i], s = this.turnOf(i);
    for (var n = 1; n <= 7; n++) {
      if (!this.alive[i]) return;
      var t = (s + d + 8) % 8, arrives = false, leaves = false;
      for (var k = 0; k < list.length; k++) {
        if (!this.linkAlive[list[k]]) continue;
        var was = ml[k] >> s & 1, now = ml[k] >> t & 1;
        if (now && !was) arrives = true;
        if (was && !now) leaves = true;
      }
      if (arrives) { if (!this.twistStep(i, d)) return; fn(this, { p: i, dir: d, steps: n }); }
      else {
        this.gap[i] = wrap360(this.gap[i] + d * STEP);
        if (leaves) {
          for (k = 0; k < list.length; k++) { var li = list[k]; if (this.linkAlive[li] && !(ml[k] >> t & 1)) { if (this.links[li].a === i) this.openA[li] = 0; else this.openB[li] = 0; } }
          fn(this, { p: i, dir: d, steps: n });
        } else if (n === 1) fn(this, { p: i, dir: d, steps: n });
      }
      s = t;
    }
  };

  function pathOf(board, node) {
    var path = [];
    for (; node && node.g; node = node.parent) path.push(board.toMove(node.g));
    return path.reverse();
  }

  // The fewest touches that could possibly clear what is left. Every stick needs its own pull, and every
  // link between two rings needs a touch on one of them (or on a ring that turns with one of them), so
  // links that share no ring each need a touch of their own. Links a fizz or a hop might open for free
  // are left out. Never more than the truth, which is what makes the search's answer exact.
  B.atLeast = function () {
    var np = this.pieces.length, nl = this.links.length, group = this._group || (this._group = new Int16Array(np)), n = 0, i, li, l;
    for (i = 0; i < np; i++) { group[i] = i; if (this.alive[i] && this.pieces[i].k === 'rod') n++; }
    var root = function (x) { while (group[x] !== x) x = group[x]; return x; };
    var gears = false;
    for (li = 0; li < nl; li++) { l = this.links[li]; if (this.linkAlive[li] && l.t === 'gear') { group[root(l.a)] = root(l.b); gears = true; } }
    var used = {}, free = {}, fizz = [];
    for (i = 0; i < np; i++) {
      if (!this.alive[i]) continue;
      if (this.nudgeTarget[i] >= 0) free[root(this.nudgeTarget[i])] = true;
      if (this.pieces[i].fizz) fizz.push(this.pieces[i]);
    }
    for (var pass = gears ? 0 : 1; pass < 2; pass++)
      for (li = 0; li < nl; li++) {
        l = this.links[li];
        if (!this.linkAlive[li] || this.pieces[l.a].k === 'rod' || this.pieces[l.b].k === 'rod') continue;
        var a = root(l.a), b = root(l.b);
        if (pass === 1 && a === b && gears && used[a]) continue;
        if (used[a] || used[b] || free[a] || free[b] || (pass === 0 ? a === b : false)) continue;
        for (i = 0; i < fizz.length; i++) if (Math.hypot(l.x - fizz[i].x, l.y - fizz[i].y) <= fizz[i].fr) break;
        if (i < fizz.length) continue;
        used[a] = used[b] = true; n++;
      }
    return n;
  };

  // A narrow look, shortest first, keeping only the most cleared positions of each round: one way out, fast.
  function glance(board, start, o) {
    board.restore(start);
    var seen = new Set([board.foldKey()]), round = [{ s: start, g: null, parent: null, w: board.weight() }], until = Date.now() + o.ms;
    while (round.length) {
      var next = [], found = null;
      for (var i = 0; i < round.length && !found; i++) {
        if (Date.now() > until) return null;
        var node = round[i];
        board.eachMove(node.s, function (b, g) {
          if (found) return;
          var key = b.foldKey();
          if (seen.has(key)) return;
          seen.add(key);
          var n = { s: b.capture(), g: g, parent: node, w: b.weight() };
          if (b.isSolved()) found = n; else next.push(n);
        });
      }
      if (found) return pathOf(board, found);
      if (next.length > o.width) { next.sort(function (a, b) { return a.w - b.w; }); next.length = o.width; }
      round = next;
    }
    return null;
  }

  // The full search (A*): always goes on from the position that could still give the shortest finish, so the
  // first finish it takes up is the shortest there is. below: the length of a line we already have.
  function search(board, start, o) {
    board.restore(start);
    var first = { s: start, g: null, parent: null, d: 0, w: board.weight(), key: board.foldKey() };
    var seen = new Map([[first.key, 0]]), open = [], best = first, until = Date.now() + o.ms, ticks = 0;
    var put = function (n, f) { var row = open[f] || (open[f] = []), at = n.w; (row[at] || (row[at] = [])).push(n); };
    put(first, board.atLeast());
    for (var f = 0; f < open.length; f++) {
      if (o.below != null && f >= o.below) return { none: true, explored: seen.size };   // nothing shorter exists
      var row = open[f];
      if (!row) continue;
      for (var w = 0; w < row.length; w++) {
        while (row[w] && row[w].length) {
          var node = row[w].pop();
          if (seen.get(node.key) < node.d) continue;
          if (node.won) return { path: pathOf(board, node), explored: seen.size };
          if (seen.size > o.states || (++ticks & 15) === 0 && Date.now() > until) return { gaveUp: true, explored: seen.size, best: best };
          var back = w;
          board.eachMove(node.s, function (b, g) {
            var key = b.foldKey(), d = node.d + 1, had = seen.get(key);
            if (had != null && had <= d) return;
            seen.set(key, d);
            var n = { s: b.capture(), g: g, parent: node, d: d, w: b.weight(), key: key, won: b.isSolved() };
            if (n.w < best.w) best = n;
            var nf = Math.max(f, d + b.atLeast());
            put(n, nf);
            if (nf === f && n.w < back) back = n.w;
          });
          if (back < w) w = back;   // something more cleared turned up in this row: take it first
        }
      }
    }
    return { none: true, explored: seen.size, best: best };
  }

  // The moves as a level file stores them, if they really clear this board.
  function replays(board, start, line) {
    if (!line || !line.length) return false;
    board.restore(start);
    for (var i = 0; i < line.length; i++) { var g = board.fromMove(line[i]); if (!g || !board.apply(g)) return false; }
    var ok = board.isSolved();
    board.restore(start);
    return ok;
  }

  // { solved, exact, par, path, impossible, unsure, left: ids still there at the best try, why }
  function solveBoard(board, o, onFound) {
    o = o || {};
    var start = board.capture(), ms = o.ms || 9000, states = o.states || 250000;
    var done = function (r) { board.restore(start); return r; };
    var answer = function (path, exact, n) { return { solved: true, exact: exact, par: path.length, path: path, explored: n || 0 }; };
    if (board.isSolved()) return done(answer([], true));
    var why = neverLeaves(board);
    if (why.length) return done({ solved: false, impossible: true, exact: true, par: null, path: null, why: why, explored: 0 });
    var line = replays(board, start, o.line) ? o.line : null;
    if (line && onFound) onFound(answer(line, false));
    var quick = glance(board, start, { width: 60, ms: Math.min(1500, ms / 4) });
    if (quick && !replays(board, start, quick)) throw new Error('the solver found a line the rules refuse');
    if (quick && (!line || quick.length < line.length)) { line = quick; if (onFound) onFound(answer(line, false)); }
    if (!line) {
      // no line yet: let the careless player stumble through a few times, any way out will do
      var lucky = carelessPlayer(board, 80, { runs: 40, ms: 900, keep: true });
      if (replays(board, start, lucky.path)) { line = lucky.path; if (onFound) onFound(answer(line, false)); }
    }
    var full = search(board, start, { ms: ms, states: states, below: line ? line.length : null });
    if (full.path && !replays(board, start, full.path)) throw new Error('the solver found a line the rules refuse');
    if (full.path) return done(answer(full.path, true, full.explored));
    if (line) return done(answer(line, !!full.none, full.explored));
    var leftAt = full.best;
    board.restore(leftAt.s);
    var left = board.pieces.filter(function (p, i) { return board.alive[i] && p.k !== 'wafer'; }).map(function (p) { return p.id; });
    return done({ solved: false, impossible: !!full.none, unsure: !full.none, exact: !!full.none, par: null, path: null, left: left, why: [], explored: full.explored });
  }

  // ---------- why a piece can never leave ----------
  // Give the player every benefit of the doubt, and see what could ever go. Whatever is still there
  // after that can never leave, whatever anybody does: a proof, not a guess. Returns one entry per
  // stuck piece: { id, code, by: other ids, root: true if it waits for nobody else }.
  function neverLeaves(board) {
    var P = board.pieces, L = board.links, np = P.length, gone = P.map(function (_, i) { return !board.alive[i]; });
    var cut = L.map(function (_, i) { return !board.linkAlive[i]; }), key = board.keyOut;
    if (!board._mask) board._buildMasks();
    var linksOf = function (i) { return board.linksByPiece[i].filter(function (li) { return !cut[li]; }); };
    var shut = function (li) { return L[li].t === 'lock' && !key; };

    // the rings that turn with this one, and which way each goes
    function train(i, dir) {
      var turn = new Map([[i, dir]]), q = [i];
      while (q.length) {
        var c = q.shift();
        linksOf(c).forEach(function (li) {
          var o = board.other(li, c);
          if (L[li].t !== 'gear' || P[o].k !== 'arc' || turn.has(o)) return;
          turn.set(o, -turn.get(c)); q.push(o);
        });
      }
      return turn;
    }
    // can it ever turn this way? { ok } or { code, by }
    function turns(i, dir) {
      var t = train(i, dir), bad = null, awake = false;
      t.forEach(function (d, m) {
        linksOf(m).forEach(function (li) { var o = board.other(li, m); if (!bad && P[o].k === 'rod') bad = { code: m === i ? 'pinned' : 'partner-pinned', by: [o], via: m }; });
        if (!P[m].sleepy || !linksOf(m).some(function (li) { return L[li].t === 'gear'; })) awake = true;
      });
      if (bad) return bad;
      t.forEach(function (d, m) { if (!bad && P[m].ow && P[m].ow !== d) bad = { code: 'oneway', by: m === i ? [] : [m] }; });
      if (bad) return bad;
      // a hop can turn a sleeper too
      if (!awake && !P.some(function (p, k) { return gone[k] === false && t.has(board.nudgeTarget[k]); }) && !P.some(function (p, k) { return gone[k] && board.alive[k] && t.has(board.nudgeTarget[k]); }))
        return { code: 'asleep', by: [] };
      return { ok: true };
    }
    // the turns (of 8) its gap could ever rest at, stopping at shut padlocks
    function reach(i) {
      var s0 = Math.round(wrap360(board.gap[i] - board.gap0[i]) / STEP) % 8, wall = 0, seen = 1 << s0, arrived = 0;
      linksOf(i).forEach(function (li) { if (shut(li)) wall |= board._mask[i][li]; });
      var any = null, ways = [1, -1].filter(function (d) { var t = turns(i, d); if (!t.ok) any = any || t; return t.ok; });
      // step by step from everywhere it can rest: a gap may leave its start and come back to it
      for (var q = [s0]; q.length;) {
        var s = q.pop();
        ways.forEach(function (d) {
          var n = (s + d + 8) % 8;
          if (wall >> n & 1 && !(wall >> s & 1)) return;
          arrived |= 1 << n;
          if (!(seen >> n & 1)) { seen |= 1 << n; q.push(n); }
        });
      }
      return { at: arrived, no: arrived ? null : any };
    }
    // why this ring's gap can never open this link, or null if it might
    function opens(i, li) {
      if (P[i].k !== 'arc') return { code: 'closed', by: [] };
      if (shut(li)) return { code: 'padlock', by: [] };
      var r = reach(i);
      if (r.at & board._mask[i][li]) return null;
      return r.no || { code: 'wall', by: [] };
    }

    for (var moved = true; moved;) {
      moved = false;
      for (var i = 0; i < np; i++) {
        if (gone[i] || P[i].k === 'wafer') continue;
        if (P[i].k === 'rod') {
          if (linksOf(i).some(shut) || stickWall(i).length) continue;
          linksOf(i).forEach(function (li) { cut[li] = true; });
        } else {
          linksOf(i).forEach(function (li) { if (P[i].k === 'arc' && !opens(i, li)) { cut[li] = true; moved = true; } });
          if (linksOf(i).length) continue;
          if (P[i].item === 'key') key = true;
          if (P[i].fizz) L.forEach(function (l, li) { if (!cut[li] && Math.hypot(l.x - P[i].x, l.y - P[i].y) <= P[i].fr && !shut(li)) cut[li] = true; });
        }
        gone[i] = true; moved = true;
      }
      // a burst that came before the key pops its padlocks no more, but a later key opens them for good:
      // give the benefit of the doubt there as well
      if (key) P.forEach(function (p, i) { if (gone[i] && p.fizz) L.forEach(function (l, li) { if (!cut[li] && Math.hypot(l.x - p.x, l.y - p.y) <= p.fr) { cut[li] = true; moved = true; } }); });
    }

    // what stands in a stick's lane for good: pieces that never go, and wafers that block it on both sides
    function stickWall(i) {
      var mine = {}, out = [];
      board.linksByPiece[i].forEach(function (li) { if (board.linkAlive[li]) mine[board.other(li, i)] = true; });
      for (var k = 0; k < np; k++) {
        if (k === i || gone[k] || mine[k]) continue;
        var a = board._sweep[i][k] !== Infinity, b = board._sweep1[i][k] !== Infinity;
        if (P[k].k === 'wafer' ? a && b : a) out.push(k);
      }
      return out;
    }

    var stuck = [];
    for (i = 0; i < np; i++) {
      if (gone[i] || P[i].k === 'wafer') continue;
      var add = function (code, by, li) { stuck.push({ id: P[i].id, code: code, by: by.map(function (k) { return P[k].id; }), link: li == null ? -1 : li, other: li == null ? '' : P[board.other(li, i)].id }); };
      if (P[i].k === 'rod') {
        if (linksOf(i).some(shut)) { add('padlock', [], linksOf(i).filter(shut)[0]); continue; }
        var wall = stickWall(i), flap = wall.filter(function (k) { return P[k].k === 'wafer'; });
        if (flap.length) add('flap', flap); else add('blocked', wall);
        continue;
      }
      linksOf(i).forEach(function (li) {
        var o = board.other(li, i);
        if (P[o].k === 'rod') { add('stick', [o], li); return; }
        var a = opens(i, li), b = opens(o, li);
        var pick = a.code === 'closed' ? b : a;
        if (a.code === 'closed' && b.code === 'closed') add('no-gap', [], li);
        else if (shut(li)) add('padlock', [], li);
        else add(pick.code, pick.by, li);
      });
    }
    var ids = {}; stuck.forEach(function (s) { ids[s.id] = true; });
    var hasKey = P.some(function (p, k) { return p.item === 'key' && board.alive[k]; });
    stuck.forEach(function (s) {
      if (s.code === 'padlock') { s.code = hasKey ? 'key-stuck' : 'no-key'; s.root = !hasKey; }
      else s.root = s.code === 'no-gap' || s.code === 'flap' || s.code === 'oneway' || s.code === 'asleep' || s.code === 'wall';
    });
    stuck.sort(function (a, b) { return (b.root ? 1 : 0) - (a.root ? 1 : 0); });
    return stuck;
  }

  // ---------- the careless player ----------
  // The level engine's "sweeper" test player (its main yardstick): pick any piece that frees something
  // now, turn it as far as it pays, never plan. Returns how many of its tries cleared the board within
  // `budget` moves. A level it nearly always clears does not ask for much thinking.
  // With o.keep it plays "greedy" (always what frees the most), which finds a way out more often.
  function carelessPlayer(board, budget, o) {
    o = o || {};
    var start = board.capture(), runs = o.runs || 200, until = Date.now() + (o.ms || 2000), seed = 12345, memo = new Map();
    var rnd = function (n) { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
    var simple = !board.pieces.some(function (p) { return p.fizz || p.nudge || p.cap; });
    var choices = function (s) {
      board.restore(s);
      var k = board.foldKey();
      if (!o.keep && memo.has(k)) return memo.get(k);   // (a kept line must be this board's own moves)
      // as in the lab: a ring held by plain hoops only is swept right off, never left half way
      var w = board.weight(), all = new Map(), whole = o.keep || !simple ? [] : board.pieces.map(function (p, i) {
        return p.k === 'arc' && !p.ow && !(p.cb >= 0) && board.liveLinksOf(i).every(function (li) { var l = board.links[li]; return (l.t === 'hoop' || l.t === 'lock' && board.keyOut) && board.pieces[board.other(li, i)].k !== 'rod'; });
      });
      board.eachMove(s, function (b, g) {
        var nk = b.foldKey();
        if (whole[g.p] && b.alive[g.p]) return;
        if (nk !== k && !all.has(nk)) all.set(nk, { s: b.capture(), g: g, p: g.p, gain: w - b.weight(), won: b.isSolved() });
      });
      var list = Array.from(all.values()), top = list.reduce(function (m, c) { return Math.max(m, c.gain); }, 0);
      if (top > 0) list = list.filter(function (c) { return o.keep ? c.gain === top : c.gain > 0; });
      if (!o.keep && top > 0) {
        var by = new Map();
        list.forEach(function (c) { var l = by.get(c.p); if (!l || c.gain > l[0].gain) by.set(c.p, [c]); else if (c.gain === l[0].gain) l.push(c); });
        list = Array.from(by.values());      // one entry per piece, each with its best turns
      }
      memo.set(k, list);
      return list;
    };
    var passed = 0, tries = 0, shortest = null;
    for (; tries < runs && (Date.now() < until || tries < 20 && Date.now() < until + 3000); tries++) {
      var s = start, trail = null;
      for (var used = 1; used <= budget; used++) {
        var c = choices(s);
        if (!c.length) break;
        var pick = c[rnd(c.length)];
        if (Array.isArray(pick)) pick = pick[rnd(pick.length)];
        if (o.keep) trail = { g: pick.g, parent: trail };
        if (pick.won) { passed++; if (o.keep && (!shortest || used < shortest.n)) shortest = { n: used, trail: trail }; break; }
        s = pick.s;
      }
    }
    board.restore(start);
    return { tries: tries, passed: passed, path: shortest ? pathOf(board, { g: shortest.trail.g, parent: shortest.trail.parent }) : null };
  }

  // Everything the page wants to know about a level, or about a position reached by replaying moves.
  function analyse(def, o, onFound) {
    o = o || {};
    var board = new Board(def), t0 = Date.now();
    (o.replay || []).forEach(function (m) { var g = board.fromMove(m); if (g) board.apply(g); });
    var r = solveBoard(board, o, onFound);
    r.ms = Date.now() - t0;
    if (r.solved && o.careless) r.careless = carelessPlayer(board, o.careless > 0 ? o.careless : r.par - o.careless, { runs: 200, ms: 1500 });
    return r;
  }

