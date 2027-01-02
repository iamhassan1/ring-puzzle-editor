# The chart on "How I design levels": how often the lab's careless robot wins each released level, with the moves
# the live game gives (one spare move fewer from level 21, never below the shortest line + 1).
# Reads ring-puzzle only. python art-src/make-curve.py <ring-puzzle folder>
import json, glob, os, sys
root = sys.argv[1]; rep = json.load(open(root + '/level-engine/campaign/report.json', encoding='utf8'))
by = {e['id']: e for e in (rep if isinstance(rep, list) else rep.get('levels') or list(rep.values())) if e}; out = []
for f in glob.glob(root + '/RingPuzzle/Assets/_Project/Levels/Chapter*/*.json'):
    d = json.load(open(f, encoding='utf8')); n = int(os.path.basename(f).split('-')[0]); s = (by.get(d['id']) or {}).get('spread'); new = bool(d.get('introduces'))
    spare = d['moves'] - d['par']; spare = max(1, spare - 1) if n >= 21 and not new else spare
    out.append([n, d['name'], round(s['sweeper'][spare] * 100) if s and s.get('sweeper') else None])
out.sort(); json.dump(out, open(os.path.join(os.path.dirname(__file__), '..', 'src', 'curve.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
g = [x for x in out if x[2] is not None]; print(len(out), len(g), 'none:', [x[0] for x in out if x[2] is None])
for a in range(0, 100, 20): v = [x[2] for x in g if a < x[0] <= a + 20]; print(a + 1, 'avg', sum(v) / len(v), 'min', min(v))
