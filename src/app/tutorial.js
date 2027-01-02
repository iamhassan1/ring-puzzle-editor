/* ==========================================================================
   FIRST VISIT — build one tiny level by doing it. One thing to do at a time, the place to
   click glows, everything else waits, and "Do it for me" is always there.
   ========================================================================== */
const Tutorial = (() => {
  const A = { x: 50, y: 64 }, B = { x: 50, y: 37 };
  let i = -1, busy = false, nags = 0, aimed = null;
  const arc = () => cur().pieces.find(p => p.k === 'arc'), loop = () => cur().pieces.find(p => p.k === 'loop'), card = k => () => document.querySelector(`.card[data-key="${k}"]`);
  const around = p => { const s = toScreen(p.x, p.y), r = canvas.getBoundingClientRect(), d = (RING_R + 9) * view.scale; return { left: r.left + s.x - d, top: r.top + s.y - d, width: d * 2, height: d * 2 }; };
  // show: what glows. allow: what may be clicked. done: on this event, when this holds. auto: "Do it for me".
  const STEPS = [
    { text: 'First, a ring the player can turn. Click “Ring with a gap”.', show: card('arc'), on: 'tool', ok: () => ui.kind === 'arc', auto: () => pickCard('arc') },
    { text: 'Now click the glowing spot on the board.', show: () => around(A), board: true, spot: A, on: 'placed', ok: () => !!arc(), auto: () => { ui.kind = 'arc'; addPiece('arc', A.x, A.y); } },
    { text: 'A hoop will go on top of this ring. Turn the gap away from the top: click “Right” until the gap points down.', show: () => document.querySelector('#pieceBox [data-f="Right"]'), board: true, on: 'turned', ok: () => arc() && arc().g === 90, auto: () => { arc().g = 90; changed(); }, enter: () => { const p = arc(); ui.selection = new Set([p.id]); changed({ look: true }); } },
    { text: 'Good. Now something to rescue. Click “Closed ring”.', show: card('loop'), on: 'tool', ok: () => ui.kind === 'loop', auto: () => pickCard('loop') },
    { text: 'Put it on the glowing spot, above your ring.', show: () => around(B), board: true, spot: B, on: 'placed', ok: () => !!loop(), auto: () => { ui.kind = 'loop'; addPiece('loop', B.x, B.y); } },
    { text: 'They are not joined yet. Click “Hoop”.', show: card('hoop'), on: 'tool', ok: () => ui.kind === 'hoop', auto: () => { ui.selection = new Set(); pickCard('hoop'); } },
    { text: 'Click one ring, then the other ring.', show: () => { const a = around(A), b = around(B); return ui.from ? (ui.from === arc().id ? b : a) : { left: a.left, top: b.top, width: a.width, height: a.top + a.height - b.top }; }, board: true, on: 'joined', ok: () => cur().links.length > 0, auto: () => { join(arc().id, loop().id, 'hoop'); setTool('select'); } },
    { text: 'This bar always tells you if your level can be solved. If not, it says why. Yours can be solved!', show: () => $('status'), next: 'Nice' },
    { text: 'Time to test it. Click “Play”.', show: () => $('playBtn'), on: 'mode', ok: () => ui.mode === 'play', auto: () => setMode('play') },
    { text: 'Drag the lower ring round until its gap meets the gold hoop.', show: () => around(A), board: true, on: 'solved', ok: () => Play.solved, auto: () => { Play.showMe(); Play.showNext(); } },
  ];
  const step = () => STEPS[i];

  function welcome() {
    Count.visit(); const cv = el('canvas', { role: 'img', 'aria-label': 'A ring turns until its gap meets the hoop. The hoop opens and both rings fly off.' });
    openWindow('Welcome to the Gummy Rings level editor', [el('div', { class: 'guide' }, el('div', { class: 'film' }, cv), el('div', null, el('p', { class: 'lead' }, 'Turn a ring until its gap meets a hoop. The hoop opens. A ring that nothing holds flies off. Clear the board to win.'), el('p', null, 'Here you make your own levels. Want to build your first one? It takes about a minute.'), el('div', { class: 'col' }, el('button', { class: 'btn big', autofocus: true, onclick: () => { closeWindow(); start(); } }, icon('cap'), 'Show me how'), el('button', { class: 'btn', onclick: () => { seen(); closeWindow(); openExample(0, true); } }, icon('play'), 'Just play a level'), el('button', { class: 'btn quiet', onclick: () => { seen(); closeWindow(); } }, 'Skip, I’ll look around'))))], 'wide welcome');
    stopFilm = playFilm(cv, pieceInfo('arc').film, Math.min(300, innerWidth - 70), 250);
  }
  const seen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* private window */ } };
  function start() {
    seen(); Count.event('tutorial-started'); closeWindow(); if (ui.mode === 'play') setMode('build');
    const lv = emptyLevel('my-first-level', 'My first level'); addLevel(lv); i = 0; $('tour').hidden = false; document.body.classList.add('touring'); enter();
  }
  function enter() {
    const s = step(); nags = 0; busy = false; if (s.enter) s.enter(); const last = STEPS.length;
    $('tourCard').replaceChildren(pic('popsy_wave', 'mascot'), el('div', null, el('span', { class: 'count' }, `Step ${i + 1} of ${last}`), el('p', { id: 'tourText' }, s.text), el('p', { class: 'nag', id: 'tourNag', hidden: true }, s.next ? `Click “${s.next}” to go on.` : 'Click the glowing part.'), el('div', { class: 'row' }, s.next ? el('button', { class: 'btn small', onclick: go }, s.next, icon('next')) : el('button', { class: 'btn small quiet', onclick: () => { s.auto(); if (step() === s && s.on !== 'solved') on(s.on); } }, 'Do it for me'), el('button', { class: 'btn small quiet', onclick: () => stop(true) }, 'Skip the tutorial'))));
    announce(`Step ${i + 1}. ${s.text}`); requestRender(); follow(); aimed = null; aim(s);
  }
  // the part may not be drawn yet: follow() comes back here after each redraw until it is
  function aim(s) {
    const t = s.show(); if (!t) return; aimed = s;
    if (s.board) canvas.focus({ preventScroll: true }); follow(); if (!(t instanceof Element)) return;
    t.scrollIntoView({ block: 'nearest' }); const b = buttonOf(s, t); if (b) b.focus({ preventScroll: true }); follow();
  }
  function go() { if (i < 0) return; i++; if (i >= STEPS.length) finish(); else enter(); }
  function on(what) { const s = step(); if (!s || busy || s.on !== what || !s.ok()) { if (s) follow(); return; } busy = true; setTimeout(go, what === 'solved' ? 900 : 180); }
  function stop(skipped) { if (i < 0) return; i = -1; $('tour').hidden = true; document.body.classList.remove('touring'); setTool('select'); requestRender(); if (skipped) toast('You can start it again with “Tutorial” at the top.'); }
  function finish() {
    stop(false); Count.event('tutorial-finished');
    openWindow('You made a level!', [el('div', { class: 'guide' }, pic('popsy_cheer', 'hero'), el('div', null, el('p', { class: 'lead' }, 'You built it, checked it and solved it. The first level of the real game is just like this.'), el('p', null, 'But a level that can be solved is not always a level worth solving. The next question is: does it make the player think?'), el('div', { class: 'col' },
      el('button', { class: 'btn big', onclick: () => { closeWindow(); setMode('build'); openGuide('rod'); } }, 'Next: make it harder with a stick'), el('button', { class: 'btn', onclick: () => { closeWindow(); openExample(EXAMPLES.findIndex(e => e._group === 'plan'), true); } }, icon('play'), 'Play a level that needs a plan'), el('button', { class: 'btn', onclick: openDesign }, icon('bulb'), 'How I design levels'), el('button', { class: 'btn quiet', onclick: () => { closeWindow(); setMode('build'); } }, 'Build on my own'))))], 'wide');
  }
  const buttonOf = (s, t) => (s.next ? $('tourCard').querySelector('button') : t.matches('button') ? t : t.querySelector('button'));
  function rectOf(t) { return t instanceof Element ? t.getBoundingClientRect() : t; }
  function follow() {
    const s = step(); if (!s) return; const part = s.show(), t = rectOf(part); if (!t) return; if (aimed !== s) return aim(s);
    if (document.activeElement === document.body && part instanceof Element && !document.querySelector('dialog[open]')) { const b = buttonOf(s, part); if (b) b.focus({ preventScroll: true }); }   // the panel redrew itself under the keyboard
    const pad = 6, L = $('tourHole'), c = $('tourCard'), r = { l: t.left - pad, t: t.top - pad, w: t.width + pad * 2, h: t.height + pad * 2 };
    Object.assign(L.style, { left: r.l + 'px', top: r.t + 'px', width: r.w + 'px', height: r.h + 'px' }); const cw = c.offsetWidth, ch = c.offsetHeight, W = innerWidth, H = innerHeight;
    // beside the glowing part where there is room, never on top of it
    const spots = [[r.l + r.w + 16, r.t + r.h / 2 - ch / 2], [r.l - cw - 16, r.t + r.h / 2 - ch / 2], [r.l + r.w / 2 - cw / 2, r.t + r.h + 14], [r.l + r.w / 2 - cw / 2, r.t - ch - 14]], fits = spots.find(([x, y], k) => (k < 2 ? x >= 8 && x + cw <= W - 8 : y >= 8 && y + ch <= H - 8)) || [W - cw - 8, H - ch - 8];
    c.style.left = clamp(fits[0], 8, W - cw - 8) + 'px'; c.style.top = clamp(fits[1], 8, H - ch - 8) + 'px';
  }
  // While a step waits, only its own part answers. Anything else gets a friendly pointer, not silence.
  function guard(e) {
    const s = step(); if (!s || e.target.closest('#tour') || e.target.closest('dialog')) return; const t = s.show();
    if (!s.next && (t instanceof Element && (t === e.target || t.contains(e.target)) && !e.target.closest('.ask')) || (s.board && e.target === canvas)) return;
    e.preventDefault(); e.stopPropagation(); if (e.type === 'click') return; $('tourNag').hidden = false; const c = $('tourCard'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
  }
  for (const t of ['pointerdown', 'click']) window.addEventListener(t, guard, true);
  return { welcome, start, stop, on, follow, spot: () => (step() && step().spot) || null, get active() { return i >= 0; }, get index() { return i; } };
})();
