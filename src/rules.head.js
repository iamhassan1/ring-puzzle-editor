/* ==========================================================================
   RULES — a straight port of RingPuzzle.Core (Board.cs, Geometry.cs, Solver.cs),
   every piece of the released game included (sleepy gummy too). Twin bows, caramel and the captain are
   no longer in the game; their rules stay so that levels saved with them still open and play.
   Pure logic, no DOM. The same source runs on the page, inside the solver
   worker and under node for tests, so keep it self-contained.
   Board units: x right, y down, angles in degrees clockwise from +x.
   ========================================================================== */
var Rules = (function () {
  'use strict';

  var STEP = 45;          // one twist
  var GAP = 70;           // angular size of an arc's opening
  var TUBE = 3.8;         // collision thickness of a ring or rod
  var FIZZ_RADIUS = 24;   // Geometry.FizzRadius: how far a fizz burst reaches
  var LINK_KINDS = ['hoop', 'gear', 'frost', 'lock', 'twin'];

  // ---------- geometry ----------

  function wrap360(a) { return ((a % 360) + 360) % 360; }
  function angleDiff(a, b) { return Math.abs((((a - b) % 360) + 540) % 360 - 180); }
  function angleTo(fx, fy, tx, ty) { return Math.atan2(ty - fy, tx - fx) * 180 / Math.PI; }
  function isRing(p) { return p.k === 'loop' || p.k === 'arc'; }
  function isWafer(p) { return p.k === 'wafer'; }
  // A wafer's bar: from its pivot, len long, at angle a0 (side 0) or a1 (side 1).
  function waferBar(p, side) {
    var a = (side ? p.a1 : p.a0) * Math.PI / 180;
    return { x1: p.x, y1: p.y, x2: p.x + Math.cos(a) * p.len, y2: p.y + Math.sin(a) * p.len };
  }
  function linkKind(t) { return (!t || t === 'clip') ? 'hoop' : t; }

  function closestOnSegment(rod, x, y) {
    var dx = rod.x2 - rod.x1, dy = rod.y2 - rod.y1, len2 = dx * dx + dy * dy;
    var t = len2 <= 0 ? 0 : Math.max(0, Math.min(1, ((x - rod.x1) * dx + (y - rod.y1) * dy) / len2));
    return { x: rod.x1 + dx * t, y: rod.y1 + dy * t };
  }
  function segmentDistance(rod, x, y) { var q = closestOnSegment(rod, x, y); return Math.hypot(x - q.x, y - q.y); }
  function rimDistance(ring, x, y) { return Math.abs(Math.hypot(x - ring.x, y - ring.y) - ring.r); }

  // Where two pieces hold each other. Two rings: halfway between their rims on the
  // line between centres. Ring and rod: where the rod crosses the rim, nearest its start.
  function linkPoint(a, b) {
    if (isRing(a) && isRing(b)) {
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      var ux = len > 1e-9 ? dx / len : 1, uy = len > 1e-9 ? dy / len : 0;
      return { x: ((a.x + ux * a.r) + (b.x - ux * b.r)) / 2, y: ((a.y + uy * a.r) + (b.y - uy * b.r)) / 2 };
    }
    var rod = isRing(a) ? b : a, ring = isRing(a) ? a : b;
    var best = { x: rod.x1, y: rod.y1 }, bestErr = Infinity, n = 200;
    for (var i = 0; i <= n; i++) {
      var x = rod.x1 + (rod.x2 - rod.x1) * (i / n), y = rod.y1 + (rod.y2 - rod.y1) * (i / n);
      var err = rimDistance(ring, x, y);
      if (err < bestErr) { bestErr = err; best = { x: x, y: y }; }
    }
    return best;
  }

  // Distance between two rims along the centre line (negative = they overlap).
  function rimGap(a, b) { return Math.hypot(b.x - a.x, b.y - a.y) - a.r - b.r; }

  // ---------- input hygiene ----------

  function num(v) { v = +v; return isFinite(v) ? v : 0; }

  // A copy of a level the rules can always build: duplicate ids, dangling or
  // self links are dropped (the validator reports them separately).
  function sanitize(def) {
    var seen = {}, pieces = [], links = [], pairs = {};
    (def.pieces || []).forEach(function (d) {
      if (!d || !d.id || seen[d.id]) return;
      if (d.k !== 'loop' && d.k !== 'arc' && d.k !== 'rod' && d.k !== 'wafer') return;
      seen[d.id] = true;
      var p = { id: String(d.id), k: d.k, c: d.c || '', item: d.item || '' };
      if (d.k === 'rod') { p.x1 = num(d.x1); p.y1 = num(d.y1); p.x2 = num(d.x2); p.y2 = num(d.y2); p.ex = num(d.ex); p.ey = num(d.ey); }
      else if (d.k === 'wafer') { p.x = num(d.x); p.y = num(d.y); p.len = Math.max(1, num(d.len)); p.a0 = num(d.a0); p.a1 = num(d.a1); p.s = d.s ? 1 : 0; p.item = ''; }
      else {
        p.x = num(d.x); p.y = num(d.y); p.r = Math.max(0.5, num(d.r)); p.g = d.k === 'arc' ? num(d.g) : 0;
        p.cb = d.k === 'arc' && num(d.cb) > 0 ? Math.round(num(d.cb)) : -1;     // caramel clicks, -1 = none
        p.ow = d.k === 'arc' ? Math.sign(num(d.ow)) : 0;                         // one-way: +1 cw only, -1 ccw only
        p.sleepy = d.k === 'arc' && !!d.sleepy;                                  // asleep while a cog holds it
        p.fizz = !!d.fizz; p.fr = num(d.fr) > 0 ? num(d.fr) : FIZZ_RADIUS;
        p.nudge = d.nudge ? String(d.nudge) : ''; p.nd = num(d.nd) < 0 ? -1 : 1; p.cap = !!d.cap;
      }
      pieces.push(p);
    });
    var wafer = {}; pieces.forEach(function (p) { if (p.k === 'wafer') wafer[p.id] = true; });
    (def.links || []).forEach(function (l) {
      if (Array.isArray(l)) l = { a: l[0], b: l[1], t: l[2] };
      if (!l || !seen[l.a] || !seen[l.b] || l.a === l.b || wafer[l.a] || wafer[l.b]) return;
      var key = l.a < l.b ? l.a + '\u0001' + l.b : l.b + '\u0001' + l.a;
      if (pairs[key]) return;
      pairs[key] = true;
      links.push({ a: String(l.a), b: String(l.b), t: linkKind(l.t), p: l.p ? String(l.p) : '' });
    });
    return { pieces: pieces, links: links };
  }

  // ---------- the live board ----------

  function Board(def) {
    var self = this, clean = sanitize(def);
    this.def = clean;
    this.byId = {};
    this.pieces = clean.pieces.map(function (d, i) {
      var p = {}; for (var k in d) p[k] = d[k];
      p.index = i;
      self.byId[p.id] = p;
      return p;
    });
    var np = this.pieces.length;
    this.links = clean.links.map(function (d, i) {
      var a = self.byId[d.a], b = self.byId[d.b], pt = linkPoint(a, b);
      return {
        index: i, a: a.index, b: b.index, t: d.t, pair: d.t === 'twin' ? d.p : '', x: pt.x, y: pt.y,
        // angle from each side's centre to the link point (rings only)
        angA: isRing(a) ? angleTo(a.x, a.y, pt.x, pt.y) : 0,
        angB: isRing(b) ? angleTo(b.x, b.y, pt.x, pt.y) : 0,
      };
    });
    var nl = this.links.length;
    this.hasGears = this.links.some(function (l) { return l.t === 'gear'; });
    this.hasLocks = this.links.some(function (l) { return l.t === 'lock'; });

    this.linksByPiece = this.pieces.map(function () { return []; });
    this.links.forEach(function (l) { self.linksByPiece[l.a].push(l.index); self.linksByPiece[l.b].push(l.index); });

    this.alive = new Uint8Array(np);
    this.gap = new Float64Array(np);
    this.linkAlive = new Uint8Array(nl);
    this.hp = new Uint8Array(nl);
    this.openA = new Uint8Array(nl);
    this.openB = new Uint8Array(nl);
    this.pending = new Uint8Array(nl);      // twin bows opened during the spin under way
    this.budget = new Int16Array(np);       // caramel clicks left (-1 = no caramel)
    this.side = new Uint8Array(np);         // which side each wafer rests on
    this.keyOut = false;
    this.moves = 0;
    this.gap0 = new Float64Array(np);
    for (var i = 0; i < np; i++) {
      var pc = this.pieces[i];
      this.alive[i] = 1; this.gap[i] = this.gap0[i] = wrap360(pc.g || 0);
      this.budget[i] = pc.k === 'arc' ? pc.cb : -1;
      this.side[i] = pc.s ? 1 : 0;
    }
    // the twin each twin bow waits for (same pair key), or -1
    this.partner = this.links.map(function (l) {
      if (l.t !== 'twin') return -1;
      for (var k = 0; k < self.links.length; k++) if (k !== l.index && self.links[k].t === 'twin' && self.links[k].pair === l.pair) return k;
      return -1;
    });
    this.nudgeTarget = this.pieces.map(function (pc) { var t = pc.nudge && self.byId[pc.nudge]; return t ? t.index : -1; });
    for (var j = 0; j < nl; j++) { this.linkAlive[j] = 1; this.hp[j] = this.links[j].t === 'frost' ? 2 : 1; }
    for (j = 0; j < nl; j++) { this.openA[j] = this.gapOver(this.links[j].a, j) ? 1 : 0; this.openB[j] = this.gapOver(this.links[j].b, j) ? 1 : 0; }

    this._sweep = this.pieces.map(function (p) { return p.k === 'rod' ? self._buildSweep(p, 0) : null; });
    this._sweep1 = this.pieces.map(function (p) { return p.k === 'rod' ? self._buildSweep(p, 1) : null; });
  }

  var B = Board.prototype;

  B.other = function (li, pi) { var l = this.links[li]; return l.a === pi ? l.b : l.a; };

  B.liveLinksOf = function (pi) {
    var out = [], list = this.linksByPiece[pi];
    for (var i = 0; i < list.length; i++) if (this.linkAlive[list[i]]) out.push(list[i]);
    return out;
  };

  B.hasLiveLinks = function (pi) {
    var list = this.linksByPiece[pi];
    for (var i = 0; i < list.length; i++) if (this.linkAlive[list[i]]) return true;
    return false;
  };

  B.gapOver = function (pi, li) {
    var p = this.pieces[pi], l = this.links[li];
    if (p.k !== 'arc' || !this.alive[pi]) return false;
    var ang = l.a === pi ? l.angA : l.angB;
    return angleDiff(ang, this.gap[pi]) < GAP / 2 - 1;
  };

  // Every arc turning with this one through gear links, with its direction (+1 clockwise).
  B.gearTrain = function (pi, dir) {
    if (!this.hasGears) return new Map([[pi, dir]]);
    var turn = new Map([[pi, dir]]), queue = [pi];
    while (queue.length) {
      var cur = queue.shift(), list = this.liveLinksOf(cur);
      for (var i = 0; i < list.length; i++) {
        if (this.links[list[i]].t !== 'gear') continue;
        var o = this.other(list[i], cur);
        if (this.pieces[o].k !== 'arc' || turn.has(o)) continue;
        turn.set(o, -turn.get(cur));
        queue.push(o);
      }
    }
    return turn;
  };

  // The rod stopping this arc (or anything geared to it) from turning, or -1.
  B.pinnedBy = function (pi) {
    if (this.pieces[pi].k !== 'arc') return -1;
    var self = this, found = -1;
    this.gearTrain(pi, 1).forEach(function (_, member) {
      if (found >= 0) return;
      var list = self.liveLinksOf(member);
      for (var i = 0; i < list.length; i++) {
        var o = self.other(list[i], member);
        if (self.pieces[o].k === 'rod') { found = o; return; }
      }
    });
    return found;
  };

  // A shut padlock is a wall: while the key is in, no opening may move onto a lock (Board.LockIn).
  B.lockIn = function (pi, dir) {
    if (this.keyOut || !this.hasLocks || this.pieces[pi].k !== 'arc') return -1;
    var self = this, found = -1;
    this.gearTrain(pi, dir).forEach(function (d, member) {
      if (found >= 0) return;
      var list = self.liveLinksOf(member);
      for (var i = 0; i < list.length; i++) {
        if (self.links[list[i]].t !== 'lock') continue;
        var was = self.gapOver(member, list[i]), g = self.gap[member];
        self.gap[member] = wrap360(g + d * STEP);
        var now = self.gapOver(member, list[i]);
        self.gap[member] = g;
        if (now && !was) { found = list[i]; return; }
      }
    });
    return found;
  };

  // Asleep while at least one cog still holds it: the finger can't turn it, its cog partner can (Board.Asleep).
  B.asleep = function (pi) {
    if (!this.pieces[pi].sleepy || !this.alive[pi]) return false;
    var list = this.liveLinksOf(pi);
    for (var i = 0; i < list.length; i++) if (this.links[list[i]].t === 'gear') return true;
    return false;
  };
  // Why the player's finger can't turn this arc one click this way: '' if it can (Board.WhyNot).
  B.whyNotTouch = function (pi, dir) { return this.asleep(pi) ? 'asleep' : this.whyNot(pi, dir); };

  // Why this arc can't turn one click this way, whoever turns it: '' if it can (Board.CanTurn).
  B.whyNot = function (pi, dir) {
    if (!this.alive[pi] || this.pieces[pi].k !== 'arc') return 'ring';
    if (this.pinnedBy(pi) >= 0) return 'pinned';
    var self = this, why = '';
    this.gearTrain(pi, dir).forEach(function (d, member) {
      if (why) return;
      if (self.budget[member] === 0) why = 'caramel';
      else if (self.pieces[member].ow && self.pieces[member].ow !== d) why = 'oneway';
    });
    if (why) return why;
    return this.lockIn(pi, dir) >= 0 ? 'locked' : '';
  };

  B.canTurn = function (pi, dir) { return this.whyNot(pi, dir) === ''; };
  B.canTwist = function (pi) { return this.canTurn(pi, 1) || this.canTurn(pi, -1); };

  // Turn an arc one step. Returns false, changing nothing, if it can't turn.
  B.twistStep = function (pi, dir, fx) {
    if (!this.canTurn(pi, dir)) return false;
    var self = this, train = this.gearTrain(pi, dir);
    train.forEach(function (d, member) {
      self.gap[member] = wrap360(self.gap[member] + d * STEP);
      if (self.budget[member] > 0) self.budget[member]--;
    });
    train.forEach(function (_, member) {
      var list = self.liveLinksOf(member);
      for (var i = 0; i < list.length; i++) {
        var li = list[i], l = self.links[li];
        var now = self.gapOver(member, li);
        var was = l.a === member ? self.openA[li] : self.openB[li];
        var locked = l.t === 'lock' && !self.keyOut;
        if (now && !was && !locked && self.captainHolds(li)) { if (fx && fx.held) fx.held(li); }
        else if (now && !was && !locked) {
          var mate = self.partner[li];
          if (mate >= 0 && self.linkAlive[mate]) {
            // a twin waits for the end of the spin to see whether its partner opened too
            if (!self.pending[li]) { self.pending[li] = 1; if (fx && fx.pend) fx.pend(li); }
          } else {
            self.hp[li]--;
            if (fx && fx.hit) fx.hit(li);
            if (self.hp[li] <= 0) { self.linkAlive[li] = 0; if (fx && fx.cut) fx.cut(li); }
          }
        }
        if (l.a === member) self.openA[li] = now ? 1 : 0; else self.openB[li] = now ? 1 : 0;
      }
    });
    this.settle(fx);
    return true;
  };

  // The finger lifts: a pending twin bow lets go if its partner opened too (or still has a gap
  // over it), or ties itself again if not.
  B.endGesture = function (fx) {
    var changed = false;
    for (var li = 0; li < this.links.length; li++) {
      if (!this.linkAlive[li] || !this.pending[li]) continue;
      var mate = this.partner[li];
      if (mate < 0 || !this.linkAlive[mate] || this.pending[mate] || this.openA[mate] || this.openB[mate]) {
        this.linkAlive[li] = 0; this.pending[li] = 0; if (fx && fx.cut) fx.cut(li);
        if (mate >= 0 && this.linkAlive[mate]) { this.linkAlive[mate] = 0; this.pending[mate] = 0; if (fx && fx.cut) fx.cut(mate); }
        changed = true;
      } else { this.pending[li] = 0; if (fx && fx.retie) fx.retie(li); }
    }
    if (changed) this.settle(fx);
  };

  // Tap a wafer: it rocks to its other side.
  B.flip = function (wi, fx) {
    if (this.pieces[wi].k !== 'wafer') return false;
    this.side[wi] = 1 - this.side[wi];
    if (fx && fx.flip) fx.flip(wi);
    return true;
  };

  // Rings with nothing holding them fly off. A ring carrying the key opens every lock;
  // a fizz ring bursts the links around it; a hop ring turns its target one click.
  B.settle = function (fx) {
    var changed = true, nudges = null;
    while (changed) {
      changed = false;
      for (var i = 0; i < this.pieces.length; i++) {
        var p = this.pieces[i];
        if (!this.alive[i] || !isRing(p) || this.hasLiveLinks(i)) continue;
        this.alive[i] = 0;
        changed = true;
        if (fx && fx.free) fx.free(i);
        if (p.item === 'key' && !this.keyOut) { this.keyOut = true; if (fx && fx.unlock) fx.unlock(); }
        if (p.fizz) {
          for (var li = 0; li < this.links.length; li++) {
            var l = this.links[li];
            if (!this.linkAlive[li] || Math.hypot(l.x - p.x, l.y - p.y) > p.fr) continue;
            if (l.t === 'lock' && !this.keyOut) continue;
            this.linkAlive[li] = 0; this.pending[li] = 0; if (fx && fx.cut) fx.cut(li);
          }
          if (fx && fx.fizz) fx.fizz(i);
        }
        if (this.nudgeTarget[i] >= 0) (nudges = nudges || []).push(i);
      }
    }
    if (!nudges) return;
    for (var n = 0; n < nudges.length; n++) {
      var from = nudges[n], target = this.nudgeTarget[from], dir = this.pieces[from].nd;
      if (!this.canTurn(target, dir)) continue;
      if (fx && fx.nudge) fx.nudge(from, target, dir);
      this.twistStep(target, dir, fx);
      this.endGesture(fx);
    }
  };

  // For each other piece, the first sweep sample (d outer, sample inner) at which the rod
  // would touch it. RodBlocker in C# returns the piece with the lowest such order, so a
  // precomputed table gives the same answer without re-walking the path every time.
  B._buildSweep = function (rod, waferSide) {
    var reach = TUBE * 0.95, dx = rod.x2 - rod.x1, dy = rod.y2 - rod.y1;
    var len = Math.hypot(dx, dy), samples = Math.max(4, Math.floor(len / 2));
    var order = new Float64Array(this.pieces.length).fill(Infinity);
    var step = 0;
    for (var d = 1.5; d < 160; d += 1.5, step++) {
      for (var i = 0; i <= samples; i++) {
        var x = rod.x1 + dx * (i / samples) + rod.ex * d, y = rod.y1 + dy * (i / samples) + rod.ey * d;
        for (var k = 0; k < this.pieces.length; k++) {
          if (order[k] !== Infinity || k === rod.index) continue;
          var o = this.pieces[k];
          var dist = isRing(o) ? rimDistance(o, x, y) : segmentDistance(isWafer(o) ? waferBar(o, waferSide) : o, x, y);
          if (dist < reach) order[k] = step * (samples + 1) + i;
        }
      }
    }
    return order;
  };

  // Captain Pip: the crowned ring's last link holds while anything but it and that link's partner is left.
  B.captainHolds = function (li) {
    var l = this.links[li], cap = this.pieces[l.a].cap ? l.a : this.pieces[l.b].cap ? l.b : -1;
    if (cap < 0 || !this.alive[cap] || this.liveLinksOf(cap).length > 1) return false;
    var mate = this.other(li, cap);
    for (var i = 0; i < this.pieces.length; i++)
      if (this.alive[i] && this.pieces[i].k !== 'wafer' && i !== cap && i !== mate) return true;
    return false;
  };

  // The first piece in a rod's way, the rod itself if a padlock (or the captain) holds it, or -1 if it can leave.
  B.rodBlocker = function (ri) {
    var list = this.liveLinksOf(ri), linked = {};
    if (!this.keyOut) for (var i = 0; i < list.length; i++) if (this.links[list[i]].t === 'lock') return ri;
    for (i = 0; i < list.length; i++) if (this.captainHolds(list[i])) return ri;
    for (i = 0; i < list.length; i++) linked[this.other(list[i], ri)] = true;
    var order = this._sweep[ri], order1 = this._sweep1[ri], best = -1, bestOrder = Infinity;
    for (var k = 0; k < this.pieces.length; k++) {
      if (!this.alive[k] || k === ri || linked[k]) continue;
      var o = this.side[k] && this.pieces[k].k === 'wafer' ? order1[k] : order[k];
      if (o < bestOrder) { bestOrder = o; best = k; }
    }
    return best;
  };

  B.slide = function (ri, fx) {
    if (this.pieces[ri].k !== 'rod' || !this.alive[ri] || this.rodBlocker(ri) >= 0) return false;
    this.alive[ri] = 0;
    var list = this.liveLinksOf(ri);
    for (var i = 0; i < list.length; i++) { this.linkAlive[list[i]] = 0; if (fx && fx.cut) fx.cut(list[i]); }
    if (fx && fx.free) fx.free(ri);
    this.settle(fx);
    return true;
  };

  B.isSolved = function () { for (var i = 0; i < this.alive.length; i++) if (this.alive[i] && this.pieces[i].k !== 'wafer') return false; return true; };

  // ---------- gestures: one touch of the player ----------
  // { p: pieceIndex, slide: bool, flip: bool, dir: +1 clockwise / -1, steps: 1..7 }

  B.gestures = function () {
    var out = [];
    for (var i = 0; i < this.pieces.length; i++) {
      if (!this.alive[i]) continue;
      var p = this.pieces[i];
      if (p.k === 'rod') { if (this.rodBlocker(i) < 0) out.push({ p: i, slide: true, dir: 0, steps: 0 }); }
      else if (p.k === 'wafer') out.push({ p: i, slide: false, flip: true, dir: 0, steps: 0 });
      else if (p.k === 'arc') {
        // short twists first, so solutions read naturally
        var awake = !this.asleep(i), cw = awake && this.canTurn(i, 1), ccw = awake && this.canTurn(i, -1);
        for (var s = 1; s <= 7; s++) {
          if (cw) out.push({ p: i, slide: false, dir: 1, steps: s });
          if (ccw) out.push({ p: i, slide: false, dir: -1, steps: s });
        }
      }
    }
    return out;
  };

  B.apply = function (g, fx) {
    if (g.slide) return this.slide(g.p, fx);
    if (g.flip) return this.flip(g.p, fx);
    if (this.asleep(g.p)) return false;   // a gesture is a touch: a sleeping ring refuses it whole
    var any = false;
    for (var i = 0; i < g.steps; i++) any = this.twistStep(g.p, g.dir, fx) || any;
    this.endGesture(fx);
    return any;
  };

  // ---------- snapshots: a few bytes per position ----------
  // One byte per piece (alive, wafer side, whole steps from the start angle), two per link
  // (hits left, then the flags), and the caramel clicks only where a level uses caramel.

  B.capture = function () {
    var np = this.pieces.length, nl = this.links.length, s = new Uint8Array(np * 2 + nl + 2), n = 0;
    for (var i = 0; i < np; i++) s[n++] = (this.alive[i] ? 16 : 0) | (this.side[i] ? 8 : 0) | (Math.round(wrap360(this.gap[i] - this.gap0[i]) / STEP) % 8);
    for (i = 0; i < np; i++) s[n++] = this.budget[i] + 1;
    for (i = 0; i < nl; i++) s[n++] = (this.linkAlive[i] ? 1 : 0) | (this.openA[i] ? 2 : 0) | (this.openB[i] ? 4 : 0) | (this.pending[i] ? 8 : 0) | (this.hp[i] << 4);
    s[n++] = this.keyOut ? 1 : 0;
    s[n++] = this.moves;
    return s;
  };

  B.restore = function (s) {
    var np = this.pieces.length, nl = this.links.length, n = 0, v;
    for (var i = 0; i < np; i++) { v = s[n++]; this.alive[i] = v >> 4 & 1; this.side[i] = v >> 3 & 1; this.gap[i] = wrap360(this.gap0[i] + (v & 7) * STEP); }
    for (i = 0; i < np; i++) this.budget[i] = s[n++] - 1;
    for (i = 0; i < nl; i++) { v = s[n++]; this.linkAlive[i] = v & 1; this.openA[i] = v >> 1 & 1; this.openB[i] = v >> 2 & 1; this.pending[i] = v >> 3 & 1; this.hp[i] = v >> 4; }
    this.keyOut = !!s[n++];
    this.moves = s[n++];
  };

  // "Same puzzle position" (ignores the move count). Mirrors Board.PositionKey.
  B.positionKey = function () {
    var out = '';
    for (var i = 0; i < this.pieces.length; i++) {
      if (!this.alive[i]) out += '-';
      else if (this.pieces[i].k === 'arc') out += String(Math.round(this.gap[i] / STEP) % 8);
      else if (this.pieces[i].k === 'wafer') out += this.side[i] ? 'x' : 'w';
      else out += 'a';
    }
    out += '|';
    for (var j = 0; j < this.links.length; j++) out += this.linkAlive[j] ? String(this.hp[j]) : '0';
    // caramel budgets are part of the position (fewer clicks left is a different puzzle)
    for (i = 0; i < this.pieces.length; i++) if (this.pieces[i].cb >= 0 && this.alive[i]) out += ',' + this.budget[i];
    return out;
  };

  B.toMove = function (g) {
    if (g.flip) return { piece: this.pieces[g.p].id, slide: false, flip: true, dir: 0, steps: 0 };
    return { piece: this.pieces[g.p].id, slide: !!g.slide, dir: g.slide ? 0 : g.dir, steps: g.slide ? 0 : g.steps };
  };
  B.fromMove = function (m) {
    var p = this.byId[m.piece];
    if (!p) return null;
    if (m.flip) return { p: p.index, slide: false, flip: true, dir: 0, steps: 0 };
    return m.slide ? { p: p.index, slide: true, dir: 0, steps: 0 } : { p: p.index, slide: false, dir: m.dir < 0 ? -1 : 1, steps: Math.max(1, Math.min(7, m.steps | 0)) };
  };

//@@SOLVER@@
  function describeMove(m) {
    if (m.slide) return 'Pull stick ' + m.piece;
    if (m.flip) return 'Flip wafer ' + m.piece;
    return 'Turn ring ' + m.piece + ' ' + (m.dir > 0 ? 'clockwise' : 'anticlockwise') + ', ' + m.steps + (m.steps === 1 ? ' click' : ' clicks');
  }

  return {
    STEP: STEP, GAP: GAP, TUBE: TUBE, FIZZ_RADIUS: FIZZ_RADIUS, LINK_KINDS: LINK_KINDS,
    wrap360: wrap360, angleDiff: angleDiff, angleTo: angleTo, isRing: isRing, isWafer: isWafer, waferBar: waferBar, linkKind: linkKind,
    linkPoint: linkPoint, rimGap: rimGap, rimDistance: rimDistance, segmentDistance: segmentDistance,
    closestOnSegment: closestOnSegment, sanitize: sanitize,
    Board: Board, solveBoard: solveBoard, analyse: analyse, neverLeaves: neverLeaves, carelessPlayer: carelessPlayer, starTargets: starTargets, describeMove: describeMove,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
