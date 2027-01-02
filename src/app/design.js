/* ==========================================================================
   HOW I DESIGN LEVELS — the owner's page, about a minute to read. Every number on it is from the
   game's own level files and lab report (art-src/make-curve.py), not from this editor.
   ========================================================================== */
const CURVE = JSON.parse(document.getElementById('curve').textContent);      // [level, name, careless robot wins %, or null]
const NEW_PIECES = [[1, 'Rings'], [6, 'Sticks'], [11, 'Padlocks'], [16, 'Wafers'], [21, 'Cogs'], [26, 'One-way'], [41, 'Ice'], [46, 'Fizz'], [56, 'Sleepy'], [66, 'Hop']];

function curveChart() {
  const tip = el('p', { class: 'curvetip', 'aria-live': 'polite' }), rest = 'Point at a bar to see its level.', bars = el('div', { class: 'bars', role: 'img', tabindex: '0', 'aria-label': 'Bar chart, levels 1 to 100. The robot wins nearly always in levels 1 to 20, then less and less: 14 of 100 tries at level 60, and 7 of 100 at level 99. Use the left and right arrow keys to read each level.' });
  let at = -1; tip.textContent = rest;
  const show = i => { at = i; [...bars.children].forEach((b, k) => b.classList.toggle('on', k === i)); const c = CURVE[i]; tip.textContent = !c ? rest : `Level ${c[0]}, ${c[1]}: ${c[2] == null ? 'a teaching level, not measured' : `the robot wins ${c[2]} of 100 tries`}`; };
  CURVE.forEach(([, , pct]) => bars.append(el('span', { class: pct == null ? 'none' : '' }, el('i', { style: `height:${pct == null ? 0 : Math.max(2, pct)}%` }))));
  const find = e => { const r = bars.getBoundingClientRect(); show(clamp(Math.floor((e.clientX - r.left) / r.width * CURVE.length), 0, CURVE.length - 1)); };
  bars.addEventListener('pointermove', find); bars.addEventListener('pointerdown', find); bars.addEventListener('pointerleave', () => show(-1)); bars.addEventListener('blur', () => show(-1));
  bars.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); show(clamp(at + (e.key === 'ArrowRight' ? 1 : -1), 0, CURVE.length - 1)); });
  return el('figure', { class: 'curve' }, el('figcaption', null, el('b', null, 'How often the careless robot wins, level by level'), tip),
    el('div', { class: 'plot' }, el('div', { class: 'yaxis', 'aria-hidden': 'true' }, el('span', null, '100%'), el('span', null, '50%'), el('span', null, '0%')), bars),
    el('div', { class: 'xaxis', 'aria-hidden': 'true' }, el('span', null, 'Level 1'), el('span', null, '25'), el('span', null, '50'), el('span', null, '75'), el('span', null, '100')));
}

function openDesign() {
  Count.event('design-page-opened');
  const level = (n, text) => { const i = EXAMPLES.findIndex(e => e._n === n), e = EXAMPLES[i]; return el('div', { class: 'versus' }, thumb(el('canvas'), normalizeLevel(clone(e)), 150, 130), el('div', null, el('b', null, `Level ${n}: ${e.name}`), el('strong', null, `${CURVE[n - 1][2]} of 100`), el('p', null, text), el('button', { class: 'btn small', onclick: () => openExample(i, true) }, icon('play'), 'Play it'))); };
  const heard = (said, now) => el('li', null, el('q', null, said), el('span', null, now));
  openWindow('How I design levels', [el('div', { class: 'design' },
    el('p', { class: 'lead' }, 'A level is hard when a careless player fails it. Not when its solution is long.'),
    el('h2', null, '1. It started with a mistake'),
    el('p', null, 'An earlier version of the game had 100 levels, and every one could be solved. Then I played them. Not one made me think. On average they needed only 2 or 3 moves, and a wrong move cost nothing. So I chose a new rule, a move limit, and the levels were built again around it.'),
    el('h2', null, '2. A careless robot plays first'),
    el('p', null, 'The robot takes any ring that frees something now, and never plans ahead. It plays each level 4,000 times. If it nearly always wins, the level does not ask for thinking. These two levels are both solvable:'),
    el('div', { class: 'two' }, level(12, 'The robot always wins. Good for learning what a key does.'), level(99, 'The robot nearly always fails. You have to plan.')),
    el('h2', null, '3. The curve: easy, then thinking, with rests'),
    curveChart(),
    el('p', null, 'The first 20 levels forgive almost everything. After that, a hard level is followed by an easier one, so the player can rest. Only one new piece comes at a time:'),
    el('ol', { class: 'order' }, NEW_PIECES.map(([n, t]) => el('li', null, el('b', null, String(n)), t))),
    el('p', { class: 'small' }, 'Each new piece starts with a small teaching level, then gets levels to practise it, and then mixes with older pieces.'),
    el('h2', null, '4. What players told me'),
    el('ul', { class: 'heard' },
      heard('The levels are too easy.', 'Every level now has a move limit, so a wrong move costs something.'),
      heard('Now they are too difficult.', 'The early levels give at least 3 or 4 spare moves.'),
      heard('Nothing complex in the first 5 levels.', 'Levels 1 to 5 use only rings and hoops.'),
      heard('Teach me one thing, let me use it a lot, then make it harder, then mix it.', 'This is now the order for every new piece.')),
    el('p', { class: 'small' }, 'This was informal feedback from a few people, in my own words. It is not a study.'),
    el('h2', null, '5. What the robot can’t tell me'),
    el('p', null, 'If a level is fun. It finds levels that are too easy or too hard, but only people can show where they smile, stop or give up. That is what I want to study next.'),
    el('p', { class: 'role' }, el('b', null, 'My role: '), 'I direct the game and its design. I set the goals, choose the rules, play the results and decide what changes. AI tools did much of the coding and helped to build and measure the levels.'),
    el('div', { class: 'row' }, el('button', { class: 'btn big', onclick: () => { closeWindow(); if (ui.mode === 'play') setMode('build'); } }, icon('pen'), 'Now build your own')),
    el('p', { class: 'small' }, 'Numbers: the game’s own level test, with the moves the released game gives. The 13 levels without a bar are short teaching levels.'))], 'wide');
}
