/* ==========================================================================
   THE PAGE AROUND THE BOARD
   ========================================================================== */
function announce(t) { $('live').textContent = ''; setTimeout(() => { $('live').textContent = t; }, 30); }
function toast(text, kind, action) {
  const t = el('div', { class: 'toast ' + (kind || '') }, text, action && el('button', { class: 'link', onclick: () => { action[1](); t.remove(); } }, action[0]));
  const box = $('toasts'); while (box.children.length > 1) box.firstChild.remove(); box.append(t); announce(text); setTimeout(() => t.remove(), action ? 7000 : 4200);
}
// An action that can't be done: say why now, next to the board, and offer the thing it needs first.
function refuseBuild(text, needs) { toast(text, 'no', needs && [`Add a ${lower(pieceInfo(needs).name)}`, () => pickCard(needs)]); }

/* ---------- every edit ends here ---------- */
let solveTimer = 0, uiQueued = false;
function changed(o = {}) {
  if (!o.live && !o.look && !o.keep) commit();
  if (cur().links.length <= ui.link) ui.link = -1;
  if (!o.look) { clearTimeout(solveTimer); const lv = cur(); solveTimer = setTimeout(() => { if (cur() === lv && lv.pieces.length && lv.links.length) Solver.solve(lv, () => { if (cur() === lv) refreshUi(); }); }, o.live ? 160 : 20); }
  requestRender(); if (!uiQueued) { uiQueued = true; requestAnimationFrame(() => { uiQueued = false; refreshUi(o.live); }); }
}
function refreshUi(live) {
  Problems.refresh(); renderStatus(); if (!live) renderPanel(); if (ui.mode === 'play') Play.hud();
  $('undoBtn').disabled = ui.mode === 'play' ? false : !history.undo.length; $('redoBtn').disabled = ui.mode === 'play' || !history.redo.length; $('levelName').textContent = cur().name || 'My level';
  requestRender(); Tutorial.on('status');
}

/* ---------- the big answer: can this level be solved? ---------- */
function verdict() {
  const lv = cur(), r = Solver.peek(lv), stops = Problems.all.filter(p => p.sev === 'stop');
  if (!lv.pieces.length) return { k: 'idle', icon: 'popsy_wave', title: 'Empty board', text: 'Start with a ring that has a gap.', act: [['Add a ring', () => pickCard('arc')]] };
  if (!lv.links.length) return { k: 'idle', icon: 'popsy_idle', title: 'Nothing to solve yet', text: lv.pieces.length < 2 ? 'Put a second piece next to this one.' : 'Join two pieces with a hoop.', act: lv.pieces.length < 2 ? [['Add a closed ring', () => pickCard('loop')]] : [['Join them', () => pickCard('hoop')]] };
  if (!r) return { k: 'busy', icon: 'popsy_thinking', title: 'Checking…', text: 'Trying the moves for you.' };
  if (r.error) return { k: 'unsure', icon: 'popsy_thinking', title: 'Not checked', text: 'The checker stopped on this board. Undo the last change, or try playing it.' };
  if (r.solved) {
    const broken = stops[0], loose = Problems.all.find(p => p.sev === 'care');
    const t = r.exact ? `Solvable in ${plural(r.par, 'move')}` : 'Solvable';
    const text = broken ? broken.title + '.' : loose ? `But: ${lower(loose.title)}.` : r.exact ? thinkingLine(r) || 'That is the fewest moves. Now play it.' : r.soFar ? `One way takes ${plural(r.par, 'move')}. Looking for a shorter one…` : `The best way we found takes ${plural(r.par, 'move')}. There may be a shorter one.`;
    return { k: 'yes', icon: 'popsy_cheer', title: t, text, act: [['Show me how', () => { setMode('play'); Play.showMe(); }, 'quiet']] };
  }
  if (r.impossible) { const p = stops[0]; return { k: 'no', icon: 'popsy_sad', title: 'Not solvable yet', text: p ? p.title + '.' : 'Some pieces can never leave.', act: p && p.fix ? [[p.fix.label, () => applyFix(p)]] : [] }; }
  return { k: 'unsure', icon: 'popsy_thinking', title: 'Not sure yet', text: 'This board is too big to check every move. It may still be solvable. Try playing it.', act: [['Play it', () => setMode('play')]] };
}
let statusSig = '';
function renderStatus() {
  const v = verdict(), sig = JSON.stringify([v.k, v.title, v.text, v.act && v.act.map(a => a[0])]); if (sig === statusSig) { if (v.act) renderStatus.act = v.act; return; }
  const said = statusSig; statusSig = sig; renderStatus.act = v.act; const s = $('status'); s.className = 'status ' + v.k;
  s.replaceChildren(pic(v.icon, 'mascot'), el('div', { class: 'words' }, el('strong', null, v.title), el('span', null, v.text)), ...(v.act || []).map((a, i) => el('button', { class: 'btn ' + (a[2] || 'small'), onclick: () => renderStatus.act[i][1]() }, a[0])));
  if (said && v.k !== 'busy') announce(`${v.title}. ${v.text}`);
}
function applyFix(p) {
  const lv = cur(); p.fix.change(lv); ui.selection = new Set(p.ids.filter(id => pieceById(lv, id)).slice(0, 1)); ui.link = -1; changed(); toast(`Done: ${lower(p.fix.label)}.`, 'yes', ['Undo', undo]);
}

/* ---------- the shelf of pieces ---------- */
function pickCard(key) {
  if (ui.mode === 'play') setMode('build');
  const it = pieceInfo(key), lv = cur();
  if (ui.kind === key) return setTool('select');
  if (ui.kind) setTool('select');
  if (key === 'wafer' && !lv.pieces.some(isRod)) return refuseBuild('A wafer only blocks sticks. Put a stick on the board first.', 'rod');
  if (it.join && lv.pieces.length < 2) return refuseBuild(`${it.name} joins two pieces. Put ${lv.pieces.length ? 'one more' : 'two'} on the board first.`, 'arc');
  if (it.extra && !lv.pieces.some(isRing)) return refuseBuild('This goes on a ring. Put a ring on the board first.', 'arc');
  setTool(it.join ? 'join' : it.extra ? 'extra' : 'place', key);
  const p = onlySelected(); if (it.join && p && !isWafer(p) && !Tutorial.active) { ui.from = p.id; Build.setHint(); requestRender(); }
}
function renderShelf() {
  const card = it => {
    const cv = el('canvas'), node = el('div', { class: 'card', dataset: { key: it.key } },
      el('button', { class: 'pick', 'aria-pressed': 'false', onclick: e => { if (shelfDrag.justDragged) return; pickCard(it.key); if (e.detail === 0 && ui.tool === 'place' && !Tutorial.active) { const s = freeSpot(); addPiece(ui.kind, s.x, s.y); } } },
        el('span', { class: 'art' }, cv), el('span', { class: 'txt' }, el('b', null, it.name, it.also && el('i', null, ` (${it.also})`)), el('span', null, it.say))),
      el('button', { class: 'ask', 'aria-label': `How does “${it.name}” work?`, title: 'How does it work?', onclick: () => openGuide(it.key) }, '?'));
    thumb(cv, levelLike(CARD_ART[it.key]), 54, 46, 5);
    if (!it.join && !it.extra) node.querySelector('.pick').addEventListener('pointerdown', e => { if (e.button === 0 && e.pointerType !== 'touch') Object.assign(shelfDrag, { key: it.key, x: e.clientX, y: e.clientY, on: false, justDragged: false }); });
    return node;
  };
  $('shelfStart').replaceChildren(...PIECES.filter(p => p.start).map(card)); $('shelfMore').replaceChildren(...PIECES.filter(p => !p.start).map(card));
}
// Cards can also be dragged straight onto the board.
const shelfDrag = { key: null, on: false, justDragged: false };
window.addEventListener('pointermove', e => {
  if (!shelfDrag.key) return; if (!shelfDrag.on && Math.hypot(e.clientX - shelfDrag.x, e.clientY - shelfDrag.y) > 8) { shelfDrag.on = true; if (ui.kind !== shelfDrag.key) pickCard(shelfDrag.key); }
  if (shelfDrag.on) { const q = pointOn(e); Build.move(q.x, q.y, e); }
});
window.addEventListener('pointerup', e => { if (!shelfDrag.key) return; if (shelfDrag.on) { shelfDrag.justDragged = true; setTimeout(() => { shelfDrag.justDragged = false; }, 50); const r = canvas.getBoundingClientRect(); if (ui.tool === 'place' && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const q = Tutorial.spot() || pointOn(e); addPiece(ui.kind, q.x, q.y); } else setTool('select'); } shelfDrag.key = null; shelfDrag.on = false; });

/* ---------- the panel on the right: problems, then whatever is selected ---------- */
function renderPanel() {
  const host = $('panel'), lv = cur(), top = host.scrollTop, had = document.activeElement && host.contains(document.activeElement) ? document.activeElement.dataset.f : null, kids = [];
  if (ui.mode === 'play') { host.replaceChildren(playHelp()); return; }
  const real = Problems.all.filter(p => p.sev !== 'tip'), tips = Problems.all.filter(p => p.sev === 'tip');
  if (real.length) kids.push(el('section', { class: 'box problems', 'aria-label': 'Problems' }, el('h2', null, plural(real.length, 'thing') + ' to fix'), real.slice(0, 4).map(problemCard), real.length > 4 && el('p', { class: 'small' }, `And ${real.length - 4} more. Fix these first.`)));
  const p = onlySelected(), l = lv.links[ui.link];
  if (l) kids.push(linkPanel(lv, l)); else if (p) kids.push(piecePanel(lv, p)); else if (ui.selection.size > 1) kids.push(el('section', { class: 'box' }, el('h2', null, plural(ui.selection.size, 'piece') + ' selected'), el('div', { class: 'row' }, btn('copy', 'Copy', copySelected), btn('trash', 'Delete', removeSelected)))); else kids.push(nextPanel(lv));
  kids.push(levelPanel(lv, tips)); host.replaceChildren(...kids); host.scrollTop = top; if (had) { const f = host.querySelector(`[data-f="${CSS.escape(had)}"]`); f && f.focus({ preventScroll: true }); }
}
const btn = (ic, text, fn, cls) => el('button', { class: 'btn small ' + (cls || ''), dataset: { f: text }, onclick: fn }, icon(ic), text);
function problemCard(p) {
  return el('div', { class: 'problem ' + p.sev }, el('b', null, p.title), el('p', null, p.text), el('div', { class: 'row' }, p.fix && el('button', { class: 'btn small fix', onclick: () => applyFix(p) }, icon('check'), p.fix.label), p.ids.length > 0 && el('button', { class: 'btn small quiet', onclick: () => { ui.selection = new Set(p.ids.filter(id => pieceById(cur(), id))); ui.link = -1; view.fitted || fitView(); changed({ look: true }); } }, 'Show me where')));
}
function nextPanel(lv) {
  const joined = lv.links.length > 0, r = Solver.peek(lv), steps = [[lv.pieces.some(p => p.k === 'arc' || isRod(p)), 'Put down a ring with a gap'], [lv.pieces.length > 1, 'Add a second piece next to it'], [joined, 'Join them with a hoop'], [r && r.solved, 'Check the bar above: is it solvable?'], [lv.played, 'Play it']];
  const at = steps.findIndex(s => !s[0]);
  return el('section', { class: 'box' }, el('h2', null, at < 0 || at > 3 ? 'Now make it think' : 'What to do now'), at >= 0 && at <= 3 ? el('ol', { class: 'todo' }, steps.slice(0, 5).map((s, i) => el('li', { class: s[0] ? 'done' : i === at ? 'now' : '' }, s[1]))) : [el('p', null, 'A level that can be solved is not always worth solving. Try one of these:'), el('ul', { class: 'ideas' }, el('li', null, 'Put a stick through a ring, so something has to go first.'), el('li', null, 'Change a hoop into a padlock, and hide the key.'), el('li', null, 'Ask a friend to play it. Watch where they stop.'))], el('p', { class: 'small' }, 'Click any piece or hoop to change it.'));
}
const row = (label, ...kids) => el('div', { class: 'field' }, el('span', { class: 'lab' }, label), el('div', { class: 'row' }, ...kids));
const choice = (label, options, now, set) => row(label, el('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) => el('button', { class: v === now ? 'on' : '', 'aria-pressed': String(v === now), dataset: { f: label + t }, onclick: () => set(v) }, t))));
function numberIn(label, get, set, step = 1) { const i = el('input', { type: 'number', step, value: r2(get()), 'aria-label': label, dataset: { f: 'n' + label } }); i.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) { set(v); changed(); } else i.value = r2(get()); }); return el('label', { class: 'num' }, label, i); }

function piecePanel(lv, p) {
  const key = p.k, info = pieceInfo(key), edit = fn => () => { fn(p); changed(); }, kids = [], extra = (t, on) => () => { const why = setExtra(lv, p, t, on); if (why) refuseBuild(why); else changed(); };
  kids.push(el('header', null, el('h2', null, named(lv, p.id)), el('button', { class: 'ask', 'aria-label': 'How does it work?', onclick: () => openGuide(key) }, '?')), el('p', { class: 'small' }, info.say));
  if (key === 'arc') kids.push(row('Turn its gap', btn('ccw', 'Left', edit(() => turnPiece(p, -1)), 'turn'), btn('cw', 'Right', edit(() => turnPiece(p, 1)), 'turn')));
  if (key === 'rod') kids.push(row('Which way out', btn('cw', 'Turn', edit(() => turnPiece(p, 1))), btn('swap', 'Flip', edit(flipStick))), row('Length', btn('minus', 'Shorter', edit(() => grow(p, -4))), btn('plus', 'Longer', edit(() => grow(p, 4)))));
  if (key === 'wafer') kids.push(row('Starts', btn('swap', 'On its other side', edit(() => { if (p.s) delete p.s; else p.s = 1; }))), row('Turn it', btn('ccw', 'Left', edit(() => turnPiece(p, -1))), btn('cw', 'Right', edit(() => turnPiece(p, 1)))), row('Place', btn('fit', 'In front of the stick', () => { if (!placeWafer(lv, p)) return refuseBuild('There is no stick yet.', 'rod'); changed(); })));
  if (isRing(p)) {
    kids.push(choice('Has a gap', [[true, 'Yes'], [false, 'No']], key === 'arc', v => { if (v) { p.k = 'arc'; p.g = calmGap(lv, p); } else { p.k = 'loop'; for (const k of ['g', 'ow', 'sleepy', 'cb']) delete p[k]; } changed(); }));
    kids.push(row('Colour', Object.keys(CANDY).map(c => el('button', { class: 'dot' + (p.c === c ? ' on' : ''), style: `background:${CANDY[c]}`, 'aria-label': COLOUR_NAMES[c], title: COLOUR_NAMES[c], dataset: { f: c }, onclick: edit(() => { p.c = c; }) }))));
    kids.push(choice('Holds', [['', 'Nothing'], ['key', 'Key'], ['gem', 'Pip']], p.item || '', v => { extra(v || p.item || 'key', !!v)(); }));
    const on = key === 'arc' ? p.ow || p.sleepy || p.fizz || p.nudge : p.fizz || p.nudge, more = el('details', { class: 'more', open: !!on || ui.extrasOpen }, el('summary', null, 'Special powers')); more.addEventListener('toggle', () => { ui.extrasOpen = more.open; });
    if (key === 'arc') more.append(choice('One-way', [[0, 'Off'], [-1, '↺ Left'], [1, 'Right ↻']], p.ow || 0, v => extra('oneway', v)()), choice('Sleepy', [[false, 'Off'], [true, 'On']], !!p.sleepy, v => extra('sleepy', v)()));
    more.append(choice('Fizz', [[false, 'Off'], [true, 'On']], !!p.fizz, v => extra('fizz', v)()), choice('Hop', [[false, 'Off'], [true, 'On']], !!p.nudge, v => extra('hop', v)()));
    if (p.nudge) { const arcs = lv.pieces.filter(o => o !== p && o.k === 'arc'); more.append(row('Hop turns', el('select', { 'aria-label': 'Hop turns', onchange: e => { p.nudge = e.target.value; changed(); } }, arcs.map(o => el('option', { value: o.id, selected: o.id === p.nudge }, `Ring ${o.id}`))), el('div', { class: 'seg' }, [[-1, '↺'], [1, '↻']].map(([v, t]) => el('button', { class: (p.nd || 1) === v ? 'on' : '', 'aria-label': v < 0 ? 'Left' : 'Right', onclick: edit(() => { p.nd = v; }) }, t))))); }
    kids.push(more);
  }
  if (!isWafer(p)) {
    const mine = linksOn(lv, p.id); kids.push(el('div', { class: 'field' }, el('span', { class: 'lab' }, mine.length ? 'Joined to' : 'Not joined yet'), el('div', { class: 'row' }, mine.map(l => { const o = l.a === p.id ? l.b : l.a; return el('button', { class: 'chip', title: 'Change this join', onclick: () => { ui.link = lv.links.indexOf(l); ui.selection = new Set(); changed({ look: true }); } }, `${named(lv, o)} · ${lower(LINK_NAMES[l.t])}`); }), btn('plus', 'Join', () => pickCard('hoop')))));
  }
  kids.push(el('details', { class: 'more' }, el('summary', null, 'Exact numbers'), el('div', { class: 'nums' }, isRod(p) ? [['x1', 'Start x'], ['y1', 'Start y'], ['x2', 'End x'], ['y2', 'End y']].map(([k, t]) => numberIn(t, () => p[k], v => { p[k] = v; })) : [numberIn('x', () => p.x, v => { p.x = v; }), numberIn('y', () => p.y, v => { p.y = v; }), isRing(p) ? numberIn('Size', () => p.r, v => { p.r = clamp(v, 4, 60); }) : numberIn('Length', () => p.len, v => { p.len = clamp(v, 4, 60); })], p.fizz && numberIn('Fizz reach', () => p.fr || Rules.FIZZ_RADIUS, v => { p.fr = clamp(v, 5, 90); }))));
  kids.push(el('div', { class: 'row end' }, btn('copy', 'Copy', copySelected), btn('trash', 'Delete', removeSelected)));
  return el('section', { class: 'box', id: 'pieceBox' }, kids);
}
function grow(p, by) { const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1); if (len + by < 10) return; const e = rodEnds(p), t = { x: r2(e.tx + p.ex * by), y: r2(e.ty + p.ey * by) }; Object.assign(p, { x1: e.bx, y1: e.by, x2: t.x, y2: t.y }); }
function linkPanel(lv, l) {
  const a = pieceById(lv, l.a), b = pieceById(lv, l.b), rings = a && b && isRing(a) && isRing(b), kinds = rings ? ['hoop', 'lock', 'gear', 'frost'] : ['hoop', 'lock'];
  return el('section', { class: 'box' }, el('header', null, el('h2', null, LINK_NAMES[l.t]), pieceInfo(l.t) && el('button', { class: 'ask', 'aria-label': 'How does it work?', onclick: () => openGuide(l.t) }, '?')), el('p', { class: 'small' }, `Joins ${lower(named(lv, l.a))} and ${lower(named(lv, l.b))}.`), choice('Kind', kinds.map(k => [k, LINK_NAMES[k]]), l.t, k => join(l.a, l.b, k)), el('div', { class: 'row end' }, btn('trash', 'Take it off', removeSelected)));
}
function levelPanel(lv, tips) {
  const r = Solver.peek(lv), b = r && r.solved && r.par ? budgetOf(lv, r.par) : null, d = el('details', { class: 'box more', open: ui.levelOpen }, el('summary', null, 'Level settings')); d.addEventListener('toggle', () => { ui.levelOpen = d.open; });
  const text = (label, k, big) => { const i = el(big ? 'textarea' : 'input', { 'aria-label': label, dataset: { f: 'l' + k }, rows: big ? 2 : null }); i.value = lv[k]; i.addEventListener('change', () => { lv[k] = i.value; changed(); }); return el('label', { class: 'field' }, el('span', { class: 'lab' }, label), i); };
  d.append(text('Name', 'name'), el('div', { class: 'field' }, el('span', { class: 'lab' }, 'Spare moves for the player'), el('div', { class: 'row' }, btn('minus', 'Less', () => { lv.spare = Math.max(1, lv.spare - 1); delete lv.starsAt; changed(); }), el('b', { class: 'big' }, String(lv.spare)), btn('plus', 'More', () => { lv.spare = Math.min(30, lv.spare + 1); delete lv.starsAt; changed(); })), b && el('p', { class: 'small' }, `The player gets ${b.moves} moves. Three stars in ${b.three}, two stars in ${b.two}.`)),
    text('What should the player find out?', 'aha', true), text('Help text under the board', 'teach', true));
  if (tips.length) d.append(el('div', { class: 'field' }, el('span', { class: 'lab' }, 'Design tips'), tips.map(t => el('p', { class: 'small tip' }, el('b', null, t.title + '. '), t.text))));
  d.append(el('p', { class: 'small' }, `${plural(lv.pieces.length, 'piece')}, ${plural(lv.links.length, 'join')}.`)); return d;
}
function playHelp() {
  const lv = cur(); return el('section', { class: 'box' }, el('h2', null, 'How to play'), el('ul', { class: 'ideas' }, el('li', null, el('b', null, 'Drag a ring'), ' to turn it. When its gap comes to a hoop, the hoop opens.'), el('li', null, el('b', null, 'Tap a stick'), ' to pull it out.'), lv.pieces.some(isWafer) && el('li', null, el('b', null, 'Tap a wafer'), ' to swing it.'), el('li', null, 'Clear the board before your moves run out. One touch is one move. A touch that is refused is free.')), lv.teach && el('p', { class: 'small' }, 'Tip from the designer: ' + lv.teach), el('p', { class: 'small' }, 'Keyboard: comma and full stop choose a piece, left and right turn it, Enter lets go or taps.'));
}

/* ---------- build or play ---------- */
function setMode(mode) {
  if (mode === ui.mode) return; if (mode === 'play' && !cur().pieces.length) return refuseBuild('There is nothing to play yet. Put a ring on the board first.', 'arc');
  if (mode === 'play') { setTool('select'); ui.selection = new Set(); ui.link = -1; commit(); cur().played = undefined; Build.clearJoins(); }
  ui.mode = mode; document.body.dataset.mode = mode; for (const m of ['build', 'play']) $(m + 'Btn').setAttribute('aria-pressed', String(m === mode)); closeMenu();
  if (mode === 'play') { Play.enter(); if (!Solver.peek(cur())) Solver.solve(cur(), () => refreshUi()); } else Play.exit(); fitView(); refreshUi(); Tutorial.on('mode');
}

/* ---------- windows ---------- */
let stopFilm = null, closing = null;
function openWindow(title, kids, cls) {
  closeWindow(); const back = document.activeElement, d = el('dialog', { class: 'win ' + (cls || ''), 'aria-label': title }, el('header', null, el('h1', null, title), el('button', { class: 'btn quiet', 'aria-label': 'Close', onclick: () => closeWindow() }, icon('close'))), el('div', { class: 'inside' }, kids));
  d.addEventListener('click', e => { if (e.target === d) closeWindow(); }); d.addEventListener('cancel', e => { e.preventDefault(); closeWindow(); }); document.body.append(d); d.showModal(); closing = () => { d.close(); d.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); }; return d;
}
function closeWindow() { if (stopFilm) { stopFilm(); stopFilm = null; } if (closing) { const c = closing; closing = null; c(); } }

function openGuide(key) {
  const it = pieceInfo(key), cv = el('canvas', { role: 'img', 'aria-label': `A short film: ${it.say}` }), ex = EXAMPLES.findIndex(e => e._n === it.example), at = PIECES.indexOf(it);
  const part = (h, t) => [el('h3', null, h), el('p', null, t)];
  openWindow(it.name + (it.also ? ` (${it.also})` : ''), [el('div', { class: 'guide' }, el('div', { class: 'film' }, cv, el('button', { class: 'btn small', onclick: () => { closeWindow(); openExample(ex, true); } }, icon('play'), 'Play a level with it')), el('div', null, part('What it does', it.does), part('Use it', it.when), part('It needs', it.needs), part('Where it goes', it.where), el('h3', null, 'How to add it'), el('ol', null, it.how.map(h => el('li', null, h))), el('button', { class: 'btn', onclick: () => { closeWindow(); pickCard(key); } }, icon('plus'), 'Use it now'))),
    el('nav', { class: 'strip', 'aria-label': 'Other pieces' }, PIECES.map(p => el('button', { class: 'chip' + (p === it ? ' on' : ''), onclick: () => openGuide(p.key) }, p.name)))], 'wide');
  stopFilm = playFilm(cv, it.film, Math.min(330, innerWidth - 70), 250);
}

/* ---------- levels ---------- */
function openLevelAt(i) { project.current = i; ui.selection = new Set(); ui.link = -1; setTool('select'); if (ui.mode === 'play') Play.enter(); commit(); fitView(); changed({ keep: true }); }
function uniqueId(base) { const used = new Set(project.levels.map(l => l.id)); if (!used.has(base)) return base; for (let i = 2; ; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`; }
function addLevel(lv) { lv.id = uniqueId(lv.id); const empty = !cur() || (!cur().pieces.length && project.levels.length === 1); if (empty) { project.levels = [lv]; openLevelAt(0); } else { project.levels.push(lv); openLevelAt(project.levels.length - 1); } }
function newLevel() { closeWindow(); if (ui.mode === 'play') setMode('build'); const i = project.levels.findIndex(l => !l.pieces.length); if (i >= 0) openLevelAt(i); else addLevel(emptyLevel('my-level', 'My level ' + (project.levels.length + 1))); }
function openExample(i, play) { const e = EXAMPLES[i], had = project.levels.findIndex(l => l.from === e._n && l.id.startsWith(e.id)); if (ui.mode === 'play') setMode('build'); if (had >= 0) openLevelAt(had); else { const lv = normalizeLevel(clone(e)); lv.from = e._n; addLevel(lv); } closeWindow(); if (play) setMode('play'); }
function openLevels() {
  const pic_ = lv => thumb(el('canvas'), lv, 104, 92), ex = g => el('div', { class: 'tiles' }, EXAMPLES.map((e, i) => e._group === g && el('button', { class: 'tile', onclick: () => openExample(i, true) }, pic_(normalizeLevel(e)), el('b', null, e.name), el('span', null, e._about), el('i', null, `Level ${e._n} in the game`))));
  const mine = el('div', { class: 'tiles' }, el('button', { class: 'tile new', onclick: newLevel }, el('span', { class: 'plus' }, icon('plus')), el('b', null, 'New empty level')), project.levels.map((lv, i) => lv.pieces.length > 0 && el('div', { class: 'tile' + (i === project.current ? ' on' : '') }, el('button', { class: 'open', onclick: () => { closeWindow(); if (ui.mode === 'play') setMode('build'); openLevelAt(i); } }, pic_(lv), el('b', null, lv.name)), el('button', { class: 'bin', 'aria-label': `Delete ${lv.name}`, title: 'Delete', onclick: () => { project.levels.splice(i, 1); if (!project.levels.length) project.levels = [emptyLevel()]; project.current = clamp(project.current > i ? project.current - 1 : project.current, 0, project.levels.length - 1); ui.selection = new Set(); changed(); fitView(); closeWindow(); openLevels(); toast(`“${lv.name}” deleted.`, '', ['Undo', () => { closeWindow(); undo(); }]); } }, icon('trash')))));
  openWindow('Levels', [el('h2', null, 'Your levels'), mine, el('h2', null, 'From the game: first steps'), ex('first'), el('h2', null, 'From the game: one new piece each'), ex('piece'), el('h2', null, 'From the game: you need a plan'), ex('plan')], 'wide');
}

/* ---------- files ---------- */
function download(name, data, type) { const a = el('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: type || 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
async function saveLevel() { commit(); const lv = cur(), r = await solved(lv); download(levelFileName(lv, project.current), levelText(lv, r)); toast(r.solved ? 'Level downloaded.' : 'Level downloaded. It is not solvable yet.'); }
async function saveAll() { commit(); const out = []; toast('Checking every level first…'); for (let i = 0; i < project.levels.length; i++) { const lv = project.levels[i]; if (lv.pieces.length) out.push({ name: levelFileName(lv, i), text: levelText(lv, await solved(lv)) }); } download('gummy-rings-levels.zip', makeZip(out)); toast(`${plural(out.length, 'level')} downloaded.`); }
async function copyLevel() { commit(); const lv = cur(), text = levelText(lv, await solved(lv)); try { await navigator.clipboard.writeText(text); toast('Copied. You can paste it anywhere.'); } catch (e) { toast('This browser would not copy it. Use “Download this level”.', 'no'); } }
async function openFiles(listOf) {
  const good = [], bad = [];
  for (const f of [...listOf].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) try { const o = JSON.parse(await f.text()), many = Array.isArray(o) ? o : Array.isArray(o.levels) ? o.levels : [o]; for (const raw of many) { if (!raw || !Array.isArray(raw.pieces)) throw 0; const lv = normalizeLevel(raw, many.length === 1 ? f.name : null); delete lv.file; good.push(lv); } } catch (e) { bad.push(f.name); }
  if (good.length) { if (ui.mode === 'play') setMode('build'); const first = project.levels.length === 1 && !cur().pieces.length ? 0 : project.levels.length; if (!first) project.levels = []; good.forEach(lv => { lv.id = uniqueId(lv.id); project.levels.push(lv); }); openLevelAt(first); }
  toast(good.length ? `${plural(good.length, 'level')} opened.${bad.length ? ` Could not read ${bad.join(', ')}.` : ''}` : `This is not a Gummy Rings level: ${bad.join(', ') || 'no file'}.`, bad.length ? 'no' : 'yes');
}
// For the designer: work straight in the game's level folder.
async function openFolder() {
  let dir; try { dir = await showDirectoryPicker({ id: 'knitknot-levels', mode: 'readwrite' }); } catch (e) { return; }
  const got = [], bad = []; for await (const [name, h] of dir.entries()) if (h.kind === 'file' && /^\d+-.+\.json$/i.test(name)) got.push([name, h]); got.sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  const levels = []; for (const [name, h] of got) try { levels.push(normalizeLevel(JSON.parse(await (await h.getFile()).text()), name)); } catch (e) { bad.push(name); }
  if (!levels.length) return toast('There are no level files in this folder.', 'no'); files.dir = dir; project.levels = levels; project.name = dir.name; openLevelAt(0); toast(`${plural(levels.length, 'level')} opened from “${dir.name}”.${bad.length ? ` Could not read ${bad.join(', ')}.` : ''}`);
}
async function saveToFolder() {
  if (!files.dir) return; commit(); const lv = cur(); if (!lv.file) return toast('Only levels opened from the folder can be saved back. Download this one instead.', 'no');
  try { if (!(await ensurePermission(files.dir))) return toast('The browser did not allow saving.', 'no'); const r = await solved(lv), w = await (await files.dir.getFileHandle(lv.file)).createWritable(); await w.write(levelText(lv, r)); await w.close(); toast(`Saved ${lv.file}.${r.solved ? '' : ' It is not solvable yet.'}`); } catch (e) { toast('Could not save: ' + e.message, 'no'); }
}

/* ---------- the "More" menu ---------- */
function closeMenu() { const m = $('menu'); m.hidden = true; $('moreBtn').setAttribute('aria-expanded', 'false'); }
function openMenu() {
  const it = (t, fn) => el('button', { role: 'menuitem', onclick: () => { closeMenu(); fn(); } }, t), m = $('menu');
  m.replaceChildren(it('Explain the pieces', () => openGuide('arc')), it('Keyboard shortcuts', openKeys), el('hr'), it('Download this level', saveLevel), it('Download all levels', saveAll), it('Open a level file…', () => $('fileIn').click()), it('Copy this level as text', copyLevel), el('hr'), it(ui.snap ? '✓ Snap pieces into place' : 'Snap pieces into place', () => { ui.snap = !ui.snap; toast(ui.snap ? 'Pieces snap into place.' : 'Pieces go exactly where you drop them.'); }),
    ...(window.showDirectoryPicker ? [it('Open a level folder…', openFolder), files.dir && it('Save this level to the folder', saveToFolder)].filter(Boolean) : []), el('hr'), it('About and privacy', openAbout));
  m.hidden = false; $('moreBtn').setAttribute('aria-expanded', 'true'); m.firstChild.focus();
}
function openKeys() { const k = [['Undo, redo', 'Ctrl Z, Ctrl Y'], ['Choose a piece', ', and .'], ['Move it', 'Arrow keys (Shift: 5 steps)'], ['Turn its gap, or a stick', 'R'], ['Delete', 'Delete'], ['Copy', 'Ctrl D'], ['Cancel', 'Esc'], ['Build or play', 'P'], ['See the whole board', '0']]; openWindow('Keyboard shortcuts', [el('p', null, 'Click the board first, or reach it with Tab.'), el('table', null, k.map(([a, b]) => el('tr', null, el('td', null, a), el('td', null, el('kbd', null, b)))))]); }
function openAbout() { openWindow('About and privacy', [el('p', null, 'This is the level editor of Gummy Rings: Rotate Puzzle, a game with 100 levels and a move limit in place of a timer.'), el('p', null, 'A level that can be solved is not always a level worth solving. So the editor checks two things: can it be solved, and does a careless player solve it too. Only real players can say if it is fun.'), el('h3', null, 'Privacy'), el('p', null, 'Your levels stay in this browser. They are never sent anywhere.'), el('p', null, Count.on ? 'We count visits and a few clicks (tutorial started or finished, level played, level solved, design page opened) with GoatCounter. It uses no cookies and does not know who you are.' : 'This page counts nothing and uses no cookies.')]); }
