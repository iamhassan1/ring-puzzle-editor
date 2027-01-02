// The solver skips positions that "play the same", and neverLeaves() claims proofs. Check both against
// a plain search of every position with the untouched rules, on random small boards. node tests/fold-proof.cjs [seed] [seconds]
const R = require('./load.cjs'); let seed = +process.argv[2] || 1; const until = Date.now() + (+process.argv[3] || 30) * 1000;
const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
function board() {
  const pieces = [], links = [], cols = 2 + rnd(2), rows = 1 + rnd(2);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const p = { id: 'R' + pieces.length, k: rnd(4) ? 'arc' : 'loop', x: 20 + x * 27, y: 20 + y * 27, r: 11, g: rnd(8) * 45 };
    if (p.k === 'arc' && !rnd(6)) p.ow = rnd(2) ? 1 : -1; if (!rnd(9)) p.fizz = true; if (!rnd(5)) p.item = 'key'; if (p.k === 'arc' && !rnd(5)) p.sleepy = true;
    pieces.push(p);
  }
  const at = (x, y) => pieces[y * cols + x], kinds = ['hoop', 'hoop', 'hoop', 'gear', 'frost', 'lock'];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x + 1 < cols && rnd(5)) links.push({ a: at(x, y).id, b: at(x + 1, y).id, t: kinds[rnd(6)] });
    if (y + 1 < rows && rnd(5)) links.push({ a: at(x, y).id, b: at(x, y + 1).id, t: kinds[rnd(6)] });
  }
  const rings = pieces.slice();
  if (!rnd(4)) { rings[0].nudge = rings[1].id; rings[0].nd = rnd(2) ? 1 : -1; }
  for (let n = rnd(3); n > 0; n--) { const r = rings[rnd(rings.length)], d = [[1, 0], [-1, 0], [0, 1], [0, -1]][rnd(4)], id = 'S' + n;
    pieces.push({ id, k: 'rod', x1: r.x - d[0] * 13, y1: r.y - d[1] * 13, x2: r.x + d[0] * 15, y2: r.y + d[1] * 15, ex: d[0], ey: d[1] });
    links.push({ a: id, b: r.id, t: rnd(7) ? 'hoop' : 'lock' }); }
  if (!rnd(3)) { const r = rings[rnd(rings.length)]; pieces.push({ id: 'W', k: 'wafer', x: r.x + 24, y: r.y - 8 * rnd(2), len: 16, a0: 90, a1: rnd(2) ? 0 : 270 }); }
  return { pieces, links };
}
function plain(def, cap) {           // every position, every touch, nothing folded
  const b = new R.Board(def), start = b.capture(), seen = new Set([b.positionKey() + b.keyOut + [...b.openA] + [...b.openB]]); let round = [start], d = 0;
  if (b.isSolved()) return 0;
  while (round.length) { const next = []; d++;
    for (const s of round) { b.restore(s); for (const g of b.gestures()) { b.restore(s); b.apply(g); if (b.isSolved()) return d; const k = b.positionKey() + b.keyOut + [...b.openA] + [...b.openB]; if (!seen.has(k)) { seen.add(k); next.push(b.capture()); } } if (seen.size > cap) return null; }
    round = next; }
  return -1;
}
let n = 0, bad = 0, skipped = 0, imp = 0, proofs = 0;
while (Date.now() < until && bad < 5) {
  const d = board(), truth = plain(d, 900); if (truth === null) { skipped++; continue; }
  const r = R.analyse(d, { ms: 20000 }), got = r.solved ? r.par : -1; n++; if (truth < 0) imp++; if (r.why && r.why.length) proofs++;
  let replay = true; if (r.solved) { const b = new R.Board(d); r.path.forEach(m => b.apply(b.fromMove(m))); replay = b.isSolved(); }
  if (got !== truth || !r.exact || !replay) { bad++; console.log('BAD truth', truth, 'got', got, r.exact, replay, JSON.stringify(r.why), JSON.stringify(d)); }
}
console.log(`seed ${process.argv[2]}: ${n} boards, ${imp} impossible (${proofs} explained at once), ${skipped} too big for the plain search, ${bad} wrong`);
process.exitCode = bad ? 1 : 0;
