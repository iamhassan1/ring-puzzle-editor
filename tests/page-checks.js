// Loaded into the open page by hand: for every kind of fault, is it named, and does its button really mend it?
// fetch('tests/page-checks.js').then(r=>r.text()).then(t=>(0,eval)(t)) ; await pageChecks()
window.pageChecks = async () => {
  const G = GummyEditor, A = (id, x, y, g, o) => ({ id, k: 'arc', x, y, r: 10, g, c: 'blue', ...o }), L = (id, x, y, o) => ({ id, k: 'loop', x, y, r: 10, c: 'berry', ...o });
  const S = (id, x1, y1, x2, y2, ex, ey) => ({ id, k: 'rod', x1, y1, x2, y2, ex, ey, c: 'orange' }), W = (id, x, y, a0, a1) => ({ id, k: 'wafer', x, y, len: 16, a0, a1, c: 'orange' });
  const H = (a, b, t = 'hoop', o) => ({ a, b, t, ...o }), D = 27;
  const cases = {
    'no gap': [[L('A', 50, 64), L('B', 50, 37)], [H('A', 'B')]],
    'padlock without key': [[A('A', 50, 64, 90), L('B', 50, 37)], [H('A', 'B', 'lock')]],
    'key locked in': [[A('A', 50, 64, 90), L('B', 50, 37, { item: 'key' })], [H('A', 'B', 'lock')]],
    'key with no lock': [[A('A', 50, 64, 90, { item: 'key' }), L('B', 50, 37)], [H('A', 'B')]],
    'one-way fight on a cog': [[A('A', 50, 64, 90, { ow: 1 }), A('B', 50, 37, 270, { ow: 1 })], [H('A', 'B', 'gear')]],
    'everyone asleep': [[A('A', 50, 64, 90, { sleepy: true }), A('B', 50, 37, 270, { sleepy: true })], [H('A', 'B', 'gear')]],
    'sleepy without cog': [[A('A', 50, 64, 90, { sleepy: true }), L('B', 50, 37)], [H('A', 'B')]],
    'cog on closed ring': [[A('A', 50, 64, 90), L('B', 50, 37)], [H('A', 'B', 'gear')]],
    'gap starts on hoop': [[A('A', 50, 64, 270), L('B', 50, 37)], [H('A', 'B')]],
    'too far apart': [[A('A', 50, 90, 90), L('B', 50, 37)], [H('A', 'B')]],
    'overlap': [[A('A', 50, 50, 90), L('B', 50, 37)], [H('A', 'B')]],
    'loose ring': [[A('A', 50, 64, 90), L('B', 50, 37), L('C', 77, 64)], [H('A', 'B')]],
    'stick misses its ring': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 10, 100, 30, 100, 1, 0)], [H('A', 'B'), H('S', 'A')]],
    'stick holds nothing': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0)], [H('A', 'B')]],
    'stick sideways': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 0, 1)], [H('A', 'B'), H('S', 'A')]],
    'stick too short': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 50, 64, 51, 64, 1, 0)], [H('A', 'B')]],
    'two sticks block': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0), S('S2', 94, 64, 70, 64, -1, 0)], [H('A', 'B'), H('S', 'A')]],
    'wafer without stick': [[A('A', 50, 64, 90), L('B', 50, 37), W('W', 80, 64, 90, 0)], [H('A', 'B')]],
    'wafer out of the way': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0), W('W', 10, 10, 90, 0)], [H('A', 'B'), H('S', 'A')]],
    'wafer blocks both ways': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0), W('W', 74, 56, 90, 100)], [H('A', 'B'), H('S', 'A')]],
    'wafer same place': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0), W('W', 74, 56, 90, 90)], [H('A', 'B'), H('S', 'A')]],
    'hop to nowhere': [[A('A', 50, 64, 90, { nudge: 'Q' }), L('B', 50, 37)], [H('A', 'B')]],
    'gap between clicks': [[A('A', 50, 64, 100), L('B', 50, 37)], [H('A', 'B')]],
    'same name twice': [[A('A', 50, 64, 90), L('B', 50, 37), L('B', 77, 64)], [H('A', 'B')]],
    'hoop to missing piece': [[A('A', 50, 64, 90), L('B', 50, 37)], [H('A', 'B'), H('A', 'Z')]],
    'joined twice': [[A('A', 50, 64, 90), L('B', 50, 37)], [H('A', 'B'), H('B', 'A')]],
    'joined to itself': [[A('A', 50, 64, 90), L('B', 50, 37)], [H('A', 'B'), H('A', 'A')]],
    'wafer joined': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0), W('W', 74, 56, 90, 0)], [H('A', 'B'), H('S', 'A'), H('A', 'W')]],
    'frost on a stick': [[A('A', 50, 64, 90), L('B', 50, 37), S('S', 36, 64, 64, 64, 1, 0)], [H('A', 'B'), H('S', 'A', 'frost')]],
    'old captain': [[A('A', 50, 64, 90), L('B', 50, 37, { cap: true })], [H('A', 'B')]],
    'old caramel': [[A('A', 50, 64, 90, { cb: 4 }), L('B', 50, 37)], [H('A', 'B')]],
    'wall both sides': [[A('A', 50, 50, 90), L('B', 50, 23), L('C', 23, 50), L('E', 77, 50, { item: 'key' }), A('F', 77, 77, 90)], [H('A', 'B'), H('A', 'C', 'lock'), H('A', 'E', 'lock'), H('E', 'F')]],
  };
  const solve = lv => new Promise(ok => G.Solver.solve(lv, (r, done) => done !== false && !r.soFar && ok(r)));
  const answer = r => (r.solved ? 'solvable ' + r.par : r.impossible ? 'NOT solvable' : 'unsure'), out = [];
  for (const [name, [pieces, links]] of Object.entries(cases)) {
    let lv = JSON.parse(JSON.stringify({ id: 't', name, pieces, links })), r = await solve(lv), P = G.findProblems(lv, r).filter(p => p.sev !== 'tip'); const log = [`${answer(r)}: ${P.map(p => p.title).join(' + ') || 'NOTHING SAID'}`];
    if (/undefined|null|NaN/.test(JSON.stringify(P.map(p => [p.title, p.text, p.fix ? p.fix.label : ""])))) log.push('!! BAD TEXT');
    for (let i = 0; i < 6; i++) { const p = P.find(q => q.fix); if (!p) break; p.fix.change(lv); r = await solve(lv); P = G.findProblems(lv, r).filter(q => q.sev !== 'tip'); log.push(`[${p.fix.label}] ${answer(r)}${P.length ? ', left: ' + P.map(q => q.title).join(' + ') : ', clean'}`); }
    out.push(`${name}\n    ${log.join('\n    ')}`);
  }
  return out.join('\n');
};
// Builds with every card, by clicking the card and then the board, as a visitor does.
window.buildChecks = async () => {
  const G = GummyEditor, cv = document.getElementById('board') || document.querySelector('#stage canvas'), wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
  const tap = (x, y) => { const r = cv.getBoundingClientRect(), s = G.toScreen(x, y), o = { bubbles: true, cancelable: true, pointerId: 7, button: 0, pointerType: 'mouse', clientX: r.left + s.x, clientY: r.top + s.y }; cv.dispatchEvent(new PointerEvent('pointermove', o)); cv.dispatchEvent(new PointerEvent('pointerdown', o)); cv.dispatchEvent(new PointerEvent('pointerup', o)); };
  const card = async k => { document.querySelector(`.card[data-key="${k}"] .pick`).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await wait(30); }, toast = () => { const t = [...document.querySelectorAll('.toast')].pop(); return t ? t.firstChild.textContent : ''; };
  const fresh = () => { document.querySelectorAll('.toast').forEach(t => t.remove()); const lv = G.cur(); lv.pieces = []; lv.links = []; G.ui.selection = new Set(); G.changed(); };
  const see = async name => { await wait(700); out.push(`${name}: ${document.querySelector('#status strong').textContent} | pieces ${G.cur().pieces.length} links ${G.cur().links.map(l => l.t)} extras ${G.cur().pieces.map(p => ['item', 'ow', 'sleepy', 'fizz', 'nudge'].filter(k => p[k]).map(k => k + '=' + p[k])).flat()} ${toast() ? '| says: ' + toast() : ''}`); };
  const pair = async (second = 'loop') => { fresh(); await card('arc'); tap(50, 64); await card(second); tap(50, 37); };
  // refusals, on an empty board
  for (const k of ['hoop', 'lock', 'gear', 'frost', 'key', 'wafer', 'oneway', 'sleepy', 'fizz', 'hop', 'gem']) { fresh(); await card(k); out.push(`empty board, ${k}: "${toast()}"`); }
  await pair(); await card('hoop'); tap(50, 74); tap(50, 27); await see('hoop');
  await card('rod'); tap(50, 64); await see('stick'); await card('wafer'); tap(80, 64); await see('wafer');
  await pair(); await card('lock'); tap(50, 74); tap(50, 27); await see('padlock'); await card('key'); tap(50, 74); await see('key in the lock’s own ring');
  await pair(); await card('gear'); tap(50, 74); tap(50, 27); await see('cog to a closed ring');
  await pair('arc'); await card('gear'); tap(50, 74); tap(50, 27); await see('cog'); await card('sleepy'); tap(50, 74); await see('sleepy'); await card('oneway'); tap(50, 27); await see('one-way');
  await pair(); await card('frost'); tap(50, 74); tap(50, 27); await see('ice'); await card('fizz'); tap(50, 27); await see('fizz'); await card('hop'); tap(50, 74); await see('hop, only one ring turns'); await card('hop'); tap(50, 27); await see('hop'); await card('gem'); tap(50, 27); await see('pip'); await card('oneway'); tap(50, 27); await see('one-way on closed');
  fresh(); G.setMode('build');
  for (const b of document.querySelectorAll('.card .ask')) { b.click(); await wait(250); const d = document.querySelector('dialog[open]'); out.push(`guide ${b.closest('.card').dataset.key}: ${d ? d.textContent.trim().slice(0, 30) + ', ' + d.querySelectorAll('h3').length + ' parts' : 'DID NOT OPEN'}`); }
  const d = document.querySelector('dialog[open]'); d && d.close();
  return out.join('\n');
};
// The whole tutorial with "Do it for me", watching that the card never covers the glowing part.
window.tourCheck = async (upTo = 9) => {
  const W = ms => new Promise(r => setTimeout(r, ms)), T = GummyEditor.Tutorial, log = []; T.start();
  while (T.active && T.index < upTo) {
    await W(600); const i = T.index, c = document.querySelector('#tourCard').getBoundingClientRect(), q = document.querySelector('#tourHole').style, [l, t, w, k] = [q.left, q.top, q.width, q.height].map(parseFloat), h = { left: l, top: t, right: l + w, bottom: t + k }, clear = c.right <= h.left || c.left >= h.right || c.bottom <= h.top || c.top >= h.bottom;
    log.push(`${i + 1} ${clear ? 'ok' : 'COVERS'}${c.left < 0 || c.right > innerWidth || c.top < 0 || c.bottom > innerHeight ? ' OFFSCREEN' : ''}`);
    document.querySelector('#tourCard .row .btn').click(); for (let n = 0; T.index === i; n++) { if (n > 15) return log.join(', ') + ' STUCK at ' + (i + 1); await W(100); }
  }
  await W(600); return `${innerWidth}x${innerHeight}: ${log.join(', ')}; now at ${T.index + 1}`;
};
