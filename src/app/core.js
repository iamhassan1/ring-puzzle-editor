/* ==========================================================================
   SETTINGS THE OWNER MAY CHANGE
   ========================================================================== */
// Visitor counting. Paste your GoatCounter code between the quotes: for https://gummy.goatcounter.com
// it is 'gummy'. Empty means nothing is counted and nothing is sent anywhere.
const GOATCOUNTER_CODE = 'mhassansajjad';

/* ==========================================================================
   SMALL HELPERS
   ========================================================================== */
const ART = JSON.parse(document.getElementById('art').textContent);
const EXAMPLES = JSON.parse(document.getElementById('examples').textContent);
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => { const n = Math.round(v * 100) / 100; return Object.is(n, -0) ? 0 : n; };
const rad = d => d * Math.PI / 180;
const clone = o => JSON.parse(JSON.stringify(o));
const isRing = p => p.k === 'loop' || p.k === 'arc';
const isRod = p => p.k === 'rod';
const isWafer = p => p.k === 'wafer';
const centerOf = p => (isRod(p) ? { x: (p.x1 + p.x2) / 2, y: (p.y1 + p.y2) / 2 } : { x: p.x, y: p.y });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(3)) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return n;
}
const pic = (name, cls) => el('img', { src: ART[name], alt: '', class: cls || null, draggable: 'false' });

const ICONS = {
  undo: '<path d="M6 4L2.5 7.5 6 11M3 7.5h6.5a3.5 3.5 0 0 1 0 7H7"/>', redo: '<path d="M10 4l3.5 3.5L10 11M13 7.5H6.500a3.500 3.500 0 0 0 0 7H9"/>',
  play: '<path d="M5 3l8 5-8 5z" fill="currentColor"/>', pen: '<path d="M10.500 3l2.500 2.500-7.500 7.500-3 .5.5-3z"/>', levels: '<path d="M2.500 2.500h4.500v4.500H2.500zM9 2.500h4.500v4.500H9zM2.500 9h4.500v4.500H2.500zM9 9h4.500v4.500H9z"/>',
  more: '<path d="M3 4.500h10M3 8h10M3 11.500h10"/>', cap: '<path d="M1.500 6L8 3l6.500 3L8 9zM4.500 7.500V11c2 1.500 5 1.500 7 0V7.500"/>', plus: '<path d="M8 3v10M3 8h10"/>', minus: '<path d="M3 8h10"/>',
  cw: '<path d="M13 8a5 5 0 1 1-1.500-3.500M13 2v3h-3"/>', ccw: '<path d="M3 8a5 5 0 1 0 1.500-3.500M3 2v3h3"/>', trash: '<path d="M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.6 9h5.800l.6-9"/>', copy: '<path d="M5.500 5.500h8v8h-8zM10.500 5.500v-3h-8v8h3"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>', check: '<path d="M3 8.500l3.300 3.300L13 5"/>', bulb: '<path d="M6 12.500h4M6.700 14.500h2.600M8 2a4 4 0 0 0-2.400 7.200c.6.5.9 1 .9 1.600h3c0-.6.300-1.100.9-1.600A4 4 0 0 0 8 2z"/>',
  next: '<path d="M6 3.500L10.500 8 6 12.500"/>', prev: '<path d="M10 3.500L5.500 8l4.500 4.500"/>', fit: '<path d="M2.500 6V2.500H6M10 2.500h3.500V6M13.500 10v3.500H10M6 13.500H2.500V10"/>', restart: '<path d="M3 8a5 5 0 1 0 1.500-3.500M3 2v3h3"/>', swap: '<path d="M3 5.500h9M9.500 3L12 5.500 9.500 8M13 10.500H4M6.500 8L4 10.500 6.500 13"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s;
}

/* ==========================================================================
   VISITOR COUNTING — GoatCounter, without its script: one small request per event,
   no cookies, nothing stored on the visitor's device. Never in the way if it fails.
   ========================================================================== */
const Count = (() => {
  const from = (new URLSearchParams(location.search).get('from') || '').replace(/[^\w-]/g, '').slice(0, 20);
  const on = /^[a-z0-9-]+$/i.test(GOATCOUNTER_CODE), local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:';
  // the owner's own visits: open the page once with ?count=off in each browser you use (?count=on turns it back)
  const wish = new URLSearchParams(location.search).get('count'); let mine = false;
  try { if (wish === 'off') localStorage.setItem('gummy.dont-count', '1'); if (wish === 'on') localStorage.removeItem('gummy.dont-count'); mine = !!localStorage.getItem('gummy.dont-count'); } catch (e) { /* private window */ }
  const said = new Set(), log = [];
  function send(name, event) {
    if (said.has(name)) return;            // each thing once per visit
    said.add(name); log.push(name);
    if (!on || local || mine || navigator.webdriver) return;
    const q = new URLSearchParams({ p: name + (from ? '-from-' + from : ''), t: name, s: String(screen.width), rnd: Math.random().toString(36).slice(2, 7) });
    if (event) q.set('e', 'true'); else if (document.referrer) q.set('r', document.referrer);
    const url = `https://${GOATCOUNTER_CODE}.goatcounter.com/count?${q}`;
    try { if (!navigator.sendBeacon || !navigator.sendBeacon(url)) new Image().src = url; } catch (e) { /* counting must never break the page */ }
  }
  return { on, log, mine, wish, visit: () => send('level-editor', false), event: name => send(name, true) };
})();

/* ==========================================================================
   LEVELS — kept in the shape the game reads from disk, plus a private uid.
   ========================================================================== */
const CANDY = { blue: '#0870D6', orange: '#F3A440', vanilla: '#FFF6E0', berry: '#F24168', lime: '#BAFF0C', aqua: '#00BAA6' };
const COLOUR_NAMES = { blue: 'Blueberry', orange: 'Orange', vanilla: 'Vanilla', berry: 'Berry', lime: 'Lime', aqua: 'Aqua' };
const OLD_COLOUR = { rose: 'berry', plum: 'berry', honey: 'orange', terra: 'orange', cream: 'vanilla', sky: 'blue', sage: 'lime', teal: 'aqua' };
const DEFAULT_SPARE = 4;      // what the game gives its first levels
const RING_R = 11, ROOM = 5;  // the game's own ring size and the room it leaves for a hoop
const HOOP_ROOM = { min: 4.99, max: 12.01 };

let uidSeq = 1;
const newUid = () => 'L' + Date.now().toString(36) + (uidSeq++).toString(36);
const emptyLevel = (id = 'my-level', name = 'My level') => ({ uid: newUid(), id, name, idea: '', teach: '', aha: '', tutorial: [], pieces: [], links: [], spare: DEFAULT_SPARE });
const numOr = (v, d) => (v === '' || v == null || !isFinite(+v) ? d : +v);

function normalizePiece(raw) {
  const k = ['loop', 'arc', 'rod', 'wafer'].includes(raw.k) ? raw.k : 'loop';
  const p = { id: String(raw.id ?? '').trim(), k, c: CANDY[raw.c] ? raw.c : OLD_COLOUR[raw.c] ?? (k === 'rod' || k === 'wafer' ? 'orange' : 'berry') };
  if (k === 'rod') return Object.assign(p, { x1: numOr(raw.x1, 20), y1: numOr(raw.y1, 60), x2: numOr(raw.x2, 80), y2: numOr(raw.y2, 60), ex: numOr(raw.ex, 1), ey: numOr(raw.ey, 0) });
  if (k === 'wafer') {
    Object.assign(p, { x: numOr(raw.x, 50), y: numOr(raw.y, 60), len: numOr(raw.len, 16), a0: numOr(raw.a0, 0), a1: numOr(raw.a1, 90) });
    if (raw.s) p.s = 1;
    return p;
  }
  Object.assign(p, { x: numOr(raw.x, 50), y: numOr(raw.y, 60), r: numOr(raw.r, RING_R) });
  if (k === 'arc') {
    p.g = numOr(raw.g, 0);
    if (+raw.cb > 0) p.cb = Math.round(+raw.cb);
    if (+raw.ow) p.ow = Math.sign(+raw.ow);
    if (raw.sleepy) p.sleepy = true;
  }
  if (raw.item === 'gem' || raw.item === 'key') p.item = raw.item;
  if (raw.fizz) { p.fizz = true; if (+raw.fr > 0) p.fr = +raw.fr; }
  if (raw.nudge) { p.nudge = String(raw.nudge); p.nd = +raw.nd < 0 ? -1 : 1; }
  if (raw.cap) p.cap = true;
  return p;
}

// what the page writes itself; any other field in a file is carried through untouched
const LEVEL_KEYS = new Set(['id', 'name', 'idea', 'difficulty', 'teach', 'aha', 'par', 'introduces', 'tutorial', 'pieces', 'links', 'solution', 'moves', 'threeStar', 'twoStar',
  'uid', 'file', 'extra', 'spare', 'starsAt', 'line', '_n', '_group', '_about']);

function normalizeLevel(raw, fileName) {
  const lv = emptyLevel();
  raw = Object.assign({}, raw.extra && typeof raw.extra === 'object' ? raw.extra : {}, raw);
  lv.id = String(raw.id ?? '').trim() || (fileName ? fileName.replace(/^\d+-/, '').replace(/\.json$/i, '') : 'level');
  lv.name = String(raw.name ?? lv.id);
  for (const k of ['idea', 'teach', 'aha']) lv[k] = String(raw[k] ?? '');
  lv.tutorial = Array.isArray(raw.tutorial) ? raw.tutorial.map(String) : [];
  if (raw.difficulty) lv.difficulty = String(raw.difficulty);
  if (raw.introduces) lv.introduces = String(raw.introduces);
  lv.pieces = (Array.isArray(raw.pieces) ? raw.pieces : []).filter(p => p && typeof p === 'object').map(normalizePiece);
  lv.links = (Array.isArray(raw.links) ? raw.links : []).map(l => (Array.isArray(l) ? { a: l[0], b: l[1], t: l[2], p: l[3] } : l))
    .filter(l => l && l.a != null && l.b != null)
    .map(l => { const o = { a: String(l.a), b: String(l.b), t: Rules.LINK_KINDS.includes(Rules.linkKind(l.t)) ? Rules.linkKind(l.t) : 'hoop' }; if (o.t === 'twin') o.p = String(l.p || 's'); return o; });
  // the move limit and the star targets are kept as "so many over the fewest", so they stay right when the board changes
  if (raw.spare != null) { lv.spare = clamp(Math.round(numOr(raw.spare, DEFAULT_SPARE)), 1, 99); if (raw.starsAt) lv.starsAt = clone(raw.starsAt); }
  else if (raw.moves > 0 && raw.par > 0) {
    lv.spare = Math.max(1, raw.moves - raw.par);
    const rule = Rules.starTargets(raw.par, raw.moves);
    if (raw.threeStar > 0 && (raw.threeStar !== rule.three || raw.twoStar !== rule.two)) lv.starsAt = { three: raw.threeStar - raw.par, two: raw.twoStar - raw.par };
  }
  const line = raw.line || raw.solution;
  if (Array.isArray(line) && line.length) lv.line = line.map(m => ({ piece: String(m.piece), slide: !!m.slide, flip: !!m.flip, dir: m.dir | 0, steps: m.steps | 0 }));
  const extra = {};
  for (const k of Object.keys(raw)) if (!LEVEL_KEYS.has(k)) extra[k] = raw[k];
  if (Object.keys(extra).length) lv.extra = extra;
  if (fileName) lv.file = fileName;
  return lv;
}

// Moves the player gets, and the most that still earn three and two stars, as the game counts them.
function budgetOf(lv, par) {
  const moves = par + lv.spare, s = lv.starsAt && lv.starsAt.three <= lv.spare ? Rules.starTargets(par, moves, par + lv.starsAt.three, par + lv.starsAt.two) : Rules.starTargets(par, moves);
  return { moves, three: s.three, two: s.two };
}

// The exact file the game reads.
function levelToJson(lv, result) {
  const solved = result && result.solved;
  const out = { id: lv.id, name: lv.name, idea: lv.idea };
  if (lv.difficulty) out.difficulty = lv.difficulty;
  Object.assign(out, { teach: lv.teach, aha: lv.aha, par: solved ? result.par : 0 });
  if (solved && result.par) { const b = budgetOf(lv, result.par); out.moves = b.moves; out.threeStar = b.three; out.twoStar = b.two; }
  if (lv.introduces) out.introduces = lv.introduces;
  out.tutorial = lv.tutorial.map(s => s.trim()).filter(Boolean);
  out.pieces = lv.pieces.map(p => {
    if (isRod(p)) return { id: p.id, k: 'rod', x1: r2(p.x1), y1: r2(p.y1), x2: r2(p.x2), y2: r2(p.y2), ex: r2(p.ex), ey: r2(p.ey), c: p.c };
    if (isWafer(p)) return { id: p.id, k: 'wafer', x: r2(p.x), y: r2(p.y), len: r2(p.len), a0: r2(Rules.wrap360(p.a0)), a1: r2(Rules.wrap360(p.a1)), s: p.s ? 1 : 0, c: p.c };
    const o = { id: p.id, k: p.k, x: r2(p.x), y: r2(p.y), r: r2(p.r) };
    if (p.k === 'arc') o.g = r2(Rules.wrap360(p.g));
    o.c = p.c;
    if (p.item) o.item = p.item;
    if (p.k === 'arc' && p.cb > 0) o.cb = p.cb;
    if (p.k === 'arc' && p.ow) o.ow = p.ow;
    if (p.k === 'arc' && p.sleepy) o.sleepy = true;
    if (p.fizz) { o.fizz = true; if (p.fr > 0) o.fr = r2(p.fr); }
    if (p.nudge) { o.nudge = p.nudge; o.nd = p.nd < 0 ? -1 : 1; }
    if (p.cap) o.cap = true;
    return o;
  });
  out.links = lv.links.map(l => (l.t === 'twin' ? { a: l.a, b: l.b, t: 'twin', p: l.p || 's' } : { a: l.a, b: l.b, t: l.t }));
  out.solution = solved ? result.path.map(m => ({ piece: m.piece, slide: !!m.slide, flip: !!m.flip, dir: m.dir || 0, steps: m.steps || 0 })) : [];
  if (lv.extra) Object.assign(out, lv.extra);
  return out;
}
const levelFileName = (lv, i) => `${String(i + 1).padStart(2, '0')}-${(lv.id || 'level').replace(/[^\w.-]+/g, '-')}.json`;
const levelText = (lv, result) => JSON.stringify(levelToJson(lv, result), null, 2) + '\n';

/* ==========================================================================
   STATE, UNDO, AUTOSAVE
   ========================================================================== */
// "knitknot" is the project's first name: it stays here so work saved by older versions still opens.
const STORAGE_KEY = 'knitknot.level-editor.v1', SEEN_KEY = 'gummy-rings.tutorial-seen';
const project = { name: 'My levels', levels: [], current: 0 };
const ui = { mode: 'build', tool: 'select', kind: null, from: null, selection: new Set(), link: -1, hover: null, snap: true, trickier: false };
const files = { dir: null, savedDir: null };
const cur = () => project.levels[project.current];
const pieceById = (lv, id) => lv.pieces.find(p => p.id === id);
const onlySelected = () => (ui.selection.size === 1 ? pieceById(cur(), [...ui.selection][0]) : null);

const history = { undo: [], redo: [], last: null, lastSel: [] };
const snapshot = () => JSON.stringify({ name: project.name, current: project.current, levels: project.levels });
function resetHistory() { history.undo = []; history.redo = []; history.last = snapshot(); history.lastSel = []; }
function commit() {
  const s = snapshot();
  if (s === history.last) return;
  history.undo.push({ state: history.last, sel: history.lastSel });
  if (history.undo.length > 150) history.undo.shift();
  history.redo = []; history.last = s; history.lastSel = [...ui.selection];
  autosave();
}
function travel(from, to) {
  const e = from.pop();
  if (!e) return false;
  to.push({ state: history.last, sel: [...ui.selection] });
  const o = JSON.parse(e.state);
  Object.assign(project, { name: o.name, levels: o.levels, current: clamp(o.current, 0, o.levels.length - 1) });
  ui.selection = new Set(e.sel.filter(id => pieceById(cur(), id))); ui.link = -1; ui.from = null;
  history.last = e.state; history.lastSel = [...ui.selection];
  autosave(); changed({ keep: true });
  return true;
}
function undo() { if (ui.mode === 'play') return Play.undo(); commit(); if (!travel(history.undo, history.redo)) toast('Nothing to undo.'); }
function redo() { if (ui.mode !== 'play' && !travel(history.redo, history.undo)) toast('Nothing to redo.'); }

let saveTimer = 0;
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, name: project.name, current: project.current, levels: project.levels, savedAt: Date.now() })); }
    catch (e) { toast('This browser could not save your work. Use More, then Download this level.', 'no'); }
  }, 300);
}
function restoreAutosave() {
  try {
    const o = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!o || !Array.isArray(o.levels) || !o.levels.length) return false;
    project.name = o.name || 'My levels';
    project.levels = o.levels.map(l => Object.assign(normalizeLevel(l), { uid: l.uid || newUid(), file: l.file }));
    project.current = clamp(o.current | 0, 0, project.levels.length - 1);
    return true;
  } catch (e) { return false; }
}

/* ==========================================================================
   SOLVER — runs beside the page, so editing never waits for it. The level on
   screen always goes first, and an answer is only shown for the exact board it was for.
   ========================================================================== */
const Solver = (() => {
  const cache = new Map();
  let worker = null, useWorker = true, job = null, queue = [], seq = 0;
  const keyOf = lv => JSON.stringify(Rules.sanitize(lv));
  const SRC = `self.onmessage = function (e) { var m = e.data, r;
    try { r = Rules.analyse(m.def, m.o, function (found) { found.soFar = true; self.postMessage({ id: m.id, r: found }); }); }
    catch (err) { r = { solved: false, error: String(err) }; }
    self.postMessage({ id: m.id, r: r, done: true }); };`;
  function spawn() {
    try {
      worker = new Worker(URL.createObjectURL(new Blob([$('rules').textContent + SRC], { type: 'text/javascript' })));
      worker.onmessage = e => { if (job && e.data.id === job.id) heard(e.data.r, e.data.done); };
      worker.onerror = () => { useWorker = false; worker = null; if (job) { queue.unshift(job); job = null; } pump(); };
    } catch (e) { useWorker = false; }
  }
  function drop() { if (worker) worker.terminate(); worker = null; job = null; }
  function heard(r, done) {
    const j = job;
    if (j.key) { cache.set(j.key, r); if (cache.size > 300) cache.delete(cache.keys().next().value); }
    if (done) job = null;
    j.tell(r, !!done);
    if (done) pump();
  }
  function pump() {
    if (job || !queue.length) return;
    job = queue.shift();
    if (useWorker && !worker) spawn();
    if (useWorker && worker) worker.postMessage({ id: job.id, def: job.def, o: job.o });
    else { const j = job; setTimeout(() => { let r; try { r = Rules.analyse(j.def, Object.assign({}, j.o, { ms: 1500 })); } catch (e) { r = { solved: false, error: String(e) }; } if (job === j) heard(r, true); }, 0); }
  }
  // tell(result, finished) may be called more than once: a first way out, then the final word
  function solve(lv, tell) {
    const key = keyOf(lv), had = cache.get(key);
    if (had && !had.soFar) { tell && tell(had, true); return; }
    if (job && job.key === key) { const t = job.tell; job.tell = (r, d) => { t(r, d); tell && tell(r, d); }; return; }
    if (job) drop();
    queue = [{ id: ++seq, key, def: Rules.sanitize(lv), o: { line: lv.line, ms: 9000, careless: -1 }, tell: tell || (() => {}) }];
    pump();
  }
  function from(lv, moves, tell) {
    if (job) { if (job.key) queue.push(job); drop(); }
    queue.unshift({ id: ++seq, key: null, def: Rules.sanitize(lv), o: { replay: moves, ms: 4000 }, tell });
    pump();
  }
  return { solve, from, peek: lv => cache.get(keyOf(lv)) || null, keyOf };
})();
const solved = lv => new Promise(res => Solver.solve(lv, (r, done) => { if (done) res(r); }));
