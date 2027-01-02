/* ==========================================================================
   INPUT AND START
   ========================================================================== */
function pointOn(e) { const r = canvas.getBoundingClientRect(); return toBoard(e.clientX - r.left, e.clientY - r.top); }
const fingers = new Map(); let pinch = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button) return; fingers.set(e.pointerId, e); closeMenu(); canvas.focus({ preventScroll: true });
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: view.scale }; ui.mode === 'play' ? Play.up(true) : Build.up(); return; }
  try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* a scripted pointer */ } const q = pointOn(e); ui.mode === 'play' ? Play.down(q.x, q.y) : Build.down(q.x, q.y, e);
});
canvas.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; zoomBy(pinch.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d / view.scale); return; }
  const q = pointOn(e); ui.mode === 'play' ? Play.move(q.x, q.y) : Build.move(q.x, q.y, e);
});
const lift = cancelled => e => { const two = pinch; fingers.delete(e.pointerId); if (!fingers.size) pinch = null; if (two) return; ui.mode === 'play' ? Play.up(cancelled) : Build.up(); };
canvas.addEventListener('pointerup', lift(false)); canvas.addEventListener('pointercancel', lift(true)); canvas.addEventListener('pointerleave', () => Build.leave());
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (e.key === 'Escape') { if (!$('menu').hidden) { closeMenu(); $('moreBtn').focus(); } else if (Tutorial.active) Tutorial.stop(true); else if (ui.tool !== 'select') setTool('select'); else if (ui.mode === 'build') { ui.selection = new Set(); ui.link = -1; changed({ look: true }); } return; }
  if (!$('menu').hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const all = [...$('menu').querySelectorAll('button')], at = all.indexOf(document.activeElement); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); return; }
  if (typing || document.querySelector('dialog[open]')) return;
  if (mod && k === 'z') { e.preventDefault(); if (!Tutorial.active) e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); if (!Tutorial.active) redo(); return; }
  if (mod && k === 's') { e.preventDefault(); saveLevel(); return; }
  if (Tutorial.active && document.activeElement !== canvas) return;
  if (document.activeElement === canvas || document.activeElement === document.body) {
    if (ui.mode === 'play') { if (Play.key(e)) { e.preventDefault(); return; } }
    else {
      const p = onlySelected();
      if (e.key === ',' || e.key === '.') { e.preventDefault(); return Build.choose(e.key === '.' ? 1 : -1); }
      if (e.key.startsWith('Arrow') && ui.selection.size) { e.preventDefault(); const s = e.shiftKey ? 5 : 1, dx = e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, dy = e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0; cur().pieces.forEach(q => { if (ui.selection.has(q.id)) shift(q, clone(q), dx, dy); }); return changed(); }
      if (e.key === 'Enter' && ui.tool === 'place') { const s = Tutorial.spot() || freeSpot(); return void addPiece(ui.kind, s.x, s.y); }
      if (e.key === 'Enter' && ui.tool !== 'select' && p) { const m = isRing(p) ? { x: p.x + p.r, y: p.y } : centerOf(p); return Build.down(m.x, m.y, e); }
      if (k === 'r' && !mod && ui.selection.size) { cur().pieces.forEach(q => { if (ui.selection.has(q.id)) turnPiece(q, e.shiftKey ? -1 : 1); }); return changed(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !Tutorial.active) { e.preventDefault(); return removeSelected(); }
      if (mod && k === 'd' && p) { e.preventDefault(); return copySelected(); }
    }
  }
  if (Tutorial.active || mod) return;
  if (k === 'p') setMode(ui.mode === 'play' ? 'build' : 'play'); if (e.key === '0') fitView();
});

async function boot() {
  document.querySelectorAll('[data-i]').forEach(n => n.prepend(icon(n.dataset.i))); document.querySelectorAll('[data-pic]').forEach(n => { n.src = ART[n.dataset.pic]; }); $('favicon').href = ART.icon;
  await Promise.all([artReady, document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 14px Fredoka'), document.fonts.load('700 14px Nunito')]).catch(() => {}) : 0]);
  const back = restoreAutosave(); if (!back) { project.levels = [emptyLevel()]; project.current = 0; } resetHistory(); renderShelf();
  const click = (id, fn) => $(id).addEventListener('click', fn);
  click('undoBtn', undo); click('redoBtn', redo); click('buildBtn', () => setMode('build')); click('playBtn', () => setMode('play')); click('levelsBtn', openLevels); click('designBtn', openDesign); click('designLink', openDesign); click('tutorialBtn', () => Tutorial.start()); click('moreBtn', () => ($('menu').hidden ? openMenu() : closeMenu()));
  click('zoomIn', () => zoomBy(1.2)); click('zoomOut', () => zoomBy(1 / 1.2)); click('fitBtn', fitView); click('playUndo', () => Play.undo()); click('playAgain', () => Play.restart()); click('playHint', () => Play.askHint()); click('playShow', () => Play.showMe()); click('showNext', () => Play.showNext()); click('privacyBtn', openAbout);
  $('fileIn').addEventListener('change', e => { openFiles(e.target.files); e.target.value = ''; }); window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) openFiles(e.dataTransfer.files); });
  window.addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu, #moreBtn')) closeMenu(); });
  new ResizeObserver(resizeCanvas).observe($('stage')); window.addEventListener('resize', () => Tutorial.follow()); document.addEventListener('scroll', () => Tutorial.follow(), true); resizeCanvas(); changed({ keep: true }); Count.visit(); document.body.classList.add('ready');
  if (Count.wish === 'off' || Count.wish === 'on') toast(Count.mine ? 'Your visits in this browser are not counted now.' : 'Visits in this browser are counted again.', 'yes');
  let known = back; try { known = known || localStorage.getItem(SEEN_KEY); } catch (e) { /* private window */ } if (!known) Tutorial.welcome();
  window.GummyEditor = { project, ui, view, Rules, Solver, Play, Problems, Tutorial, Count, EXAMPLES, normalizeLevel, levelToJson, findProblems, openFiles, setMode, toScreen, cur, changed };
}
boot();
