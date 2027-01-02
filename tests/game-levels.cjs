// Replays and solves the released game's own levels (read only). node tests/game-levels.cjs <Levels folder> <chapter> [ms]
const fs = require('fs'), path = require('path'), R = require('./load.cjs');
const [, , root, ch, ms] = process.argv, dir = path.join(root, 'Chapter' + ch);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort((a, b) => parseInt(a) - parseInt(b))) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), b = new R.Board(d);
  const line = d.solution.every(m => b.apply(b.fromMove(m))) && b.isSolved() && d.solution.length === d.par;
  const r = R.analyse(d, { ms: +ms || 3000 });      // without the stored answer: the solver is on its own
  const s = R.starTargets(d.par, d.moves), stars = s.three === d.threeStar && s.two === d.twoStar;
  const wrong = !line || r.impossible || (r.solved && (r.exact ? r.par !== d.par : r.par < d.par));
  console.log(`${wrong ? 'WRONG' : 'ok   '} ${parseInt(f)} pieces ${d.pieces.length} game ${d.par} | ${r.solved ? (r.exact ? 'exact ' : 'at most ') + r.par : r.impossible ? 'IMPOSSIBLE ' + JSON.stringify(r.why) : 'unsure'} | ${r.ms}ms ${r.explored}${stars ? '' : ' (stars by level: ' + d.threeStar + '/' + d.twoStar + ' rule ' + s.three + '/' + s.two + ')'}`);
}
