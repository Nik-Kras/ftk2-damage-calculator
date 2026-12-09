import {
  ROLL_STATS, CHARACTER_KEYS, MAX_SLOTS, MAX_FOCUS, clamp,
  analyzeWeapon, defaultState, toSaveFile, fromSaveFile,
} from './calc.js';

const STATS = {
  str: { name: 'Strength', color: '#8A3B1E', tint: '#F2D6C6', d: 'M20 4 9 15M20 4h-5M20 4v5M7 13l4 4M5 19l3-3' },
  vit: { name: 'Vitality', color: '#9E2A2A', tint: '#F3D0CC', d: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z' },
  int: { name: 'Intelligence', color: '#2E4F8A', tint: '#D3DDF0', d: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z' },
  awa: { name: 'Awareness', color: '#3D6B3A', tint: '#D6E6CF', d: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  tal: { name: 'Talent', color: '#7A3F86', tint: '#E9D6EE', d: 'M9 18V5l11-2v13M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  spd: { name: 'Speed', color: '#8F5A12', tint: '#F3E0BE', d: 'M13 2 4 14h7l-1 8 9-12h-7z' },
  lck: { name: 'Luck', color: '#2F6B5E', tint: '#CFE6DF', d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' },
  focus: { name: 'Focus points', color: '#1F5F73', tint: '#CFE3EA', d: 'M12 2 20 12 12 22 4 12zM12 8 15 12 12 16 9 12z' },
};
const ICON = {
  person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  chevron: 'M6 9l6 6 6-6',
  crown: 'M3 18h18L20 8l-5 4-3-7-3 7-5-4z',
};

let state = defaultState();
let leaderboardFocus = 0;

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') node.className = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

function icon(d, { size = 20, stroke = 'currentColor', width = 2, fill = 'none' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: '0 0 24 24', fill, stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
    svg.setAttribute(k, v);
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

function statIcon(key, size = 36) {
  const s = STATS[key];
  const node = el('span', { class: 'stat-icon', style: `background:${s.tint};width:${size}px;height:${size}px` });
  node.append(icon(s.d, { size: size > 32 ? 20 : 18, stroke: s.color }));
  return node;
}

const numberValue = (input) => (input.value === '' ? '' : Number(input.value));
const letterOf = (index) => String.fromCharCode(65 + (index % 26));
const pct = (v) => (v >= 0.9995 ? '100%' : v < 0.0005 ? '0%' : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`);
const heatClass = (v) => `heat-${v >= 0.9995 ? 5 : Math.min(4, Math.floor(v / 0.2))}`;

function activeCharacter() {
  return state.characters.find((c) => c.id === state.active) ?? state.characters[0];
}

// Re-render a part of the page, keeping keyboard focus on the same control.
function keepFocus(render) {
  const key = document.activeElement?.dataset?.key;
  render();
  if (key) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus();
}

function say(message) {
  $('status').textContent = message;
}

/* Character */

function renderCharacter() {
  const ch = activeCharacter();
  $('char-tabs').replaceChildren(
    ...state.characters.map((c) =>
      el('button', {
        class: 'tab', type: 'button', role: 'tab', 'data-key': `tab-${c.id}`,
        'aria-selected': String(c.id === ch.id),
        onclick: () => { state.active = c.id; keepFocus(renderAll); },
      }, icon(ICON.person, { size: 18 }), el('span', { class: 'tab-name' }, c.name || 'Hero')),
    ),
    el('button', {
      class: 'add-tab', type: 'button', 'data-key': 'add-char',
      onclick: () => {
        const copy = { ...activeCharacter(), id: state.nextId++, name: `Hero ${state.characters.length + 1}` };
        state.characters.push(copy);
        state.active = copy.id;
        keepFocus(renderAll);
      },
    }, icon(ICON.plus, { size: 16, width: 2.6 }), 'Add'),
  );

  $('char-name').value = ch.name;
  $('char-remove').disabled = state.characters.length <= 1;

  $('char-stats').replaceChildren(
    ...CHARACTER_KEYS.map((key) =>
      el('label', { class: key === 'focus' ? 'stat focus' : 'stat' },
        statIcon(key),
        el('span', { class: 'stat-name' }, STATS[key].name),
        el('input', {
          type: 'number', inputmode: 'numeric', min: '0', max: String(key === 'focus' ? MAX_FOCUS : 100),
          value: String(ch[key]),
          oninput: (e) => {
            activeCharacter()[key] = numberValue(e.target);
            refreshStatOptions();
            renderResults();
          },
        }),
      ),
    ),
  );
}

$('char-name').addEventListener('input', (e) => {
  const ch = activeCharacter();
  ch.name = e.target.value;
  const tab = document.querySelector(`[data-key="tab-${ch.id}"] .tab-name`);
  if (tab) tab.textContent = ch.name || 'Hero';
  renderResults();
});

$('char-remove').addEventListener('click', () => {
  if (state.characters.length <= 1) return;
  state.characters = state.characters.filter((c) => c.id !== state.active);
  state.active = state.characters[0].id;
  renderAll();
  document.querySelector(`[data-key="tab-${state.active}"]`)?.focus();
});

/* Weapons */

function statOptionText(key) {
  return `${STATS[key].name} · ${clamp(activeCharacter()[key], 0, 100)}%`;
}

function refreshStatOptions() {
  for (const option of document.querySelectorAll('select.roll-stat option')) {
    option.textContent = statOptionText(option.value);
  }
}

function weaponCard(w, index) {
  const shown = w.shown !== false;
  const pipButtons = [];
  const slotsValue = el('strong', {}, String(w.slots));

  const setSlots = (n) => {
    w.slots = n;
    slotsValue.textContent = String(n);
    pipButtons.forEach((btn, i) => {
      btn.setAttribute('aria-checked', String(i + 1 === n));
      btn.firstChild.classList.toggle('on', i < n);
    });
    renderResults();
  };
  for (let n = 1; n <= MAX_SLOTS; n++) {
    pipButtons.push(el('button', {
      class: 'slot', type: 'button', role: 'radio', 'aria-checked': String(n === w.slots), 'aria-label': `${n} slots`,
      onclick: () => setSlots(n),
    }, el('span', { class: n <= w.slots ? 'pip on' : 'pip' })));
  }

  const iconHolder = el('span', { class: 'select-icon' }, statIcon(w.stat, 32));
  const select = el('select', {
    class: 'roll-stat', 'data-key': `stat-${w.id}`,
    onchange: (e) => {
      w.stat = e.target.value;
      iconHolder.replaceChildren(statIcon(w.stat, 32));
      renderResults();
    },
  }, ROLL_STATS.map((key) => el('option', { value: key }, statOptionText(key))));
  select.value = w.stat;

  return el('div', { class: shown ? 'card weapon' : 'card weapon is-hidden' },
    el('div', { class: 'weapon-head' },
      el('span', { class: 'badge' }, letterOf(index)),
      el('input', {
        class: 'weapon-name', type: 'text', 'aria-label': 'Weapon name', value: w.name, autocomplete: 'off',
        oninput: (e) => { w.name = e.target.value; renderResults(); },
      }),
      el('button', {
        class: 'icon-btn', type: 'button', 'aria-label': `Remove ${w.name || 'weapon'}`,
        disabled: state.weapons.length <= 1,
        onclick: () => {
          state.weapons = state.weapons.filter((x) => x.id !== w.id);
          renderWeapons();
          renderResults();
          document.querySelector('[data-key="add-weapon"]')?.focus();
        },
      }, icon(ICON.trash)),
    ),
    el('button', {
      class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(shown), 'data-key': `show-${w.id}`,
      onclick: () => { w.shown = !shown; keepFocus(() => { renderWeapons(); renderResults(); }); },
    }, el('span', { class: 'switch-track' }, el('span', { class: 'switch-thumb' })), shown ? 'In results' : 'Hidden from results'),
    el('label', { class: 'field-label' }, 'Rolls on',
      el('span', { class: 'select-wrap' }, iconHolder, select, el('span', { class: 'chevron' }, icon(ICON.chevron, { size: 16, stroke: '#5A3A22', width: 2.4 }))),
    ),
    el('div', { class: 'field-label' },
      el('span', { class: 'slot-label', id: `slots-${w.id}` }, 'Slots ', slotsValue),
      el('div', { class: 'slots', role: 'radiogroup', 'aria-labelledby': `slots-${w.id}` }, pipButtons),
    ),
    el('label', { class: 'field-label' }, 'Damage',
      el('span', { class: 'damage' },
        el('input', { type: 'number', inputmode: 'numeric', min: '0', 'aria-label': 'Min damage', value: String(w.min), oninput: (e) => { w.min = numberValue(e.target); renderResults(); } }),
        '–',
        el('input', { type: 'number', inputmode: 'numeric', min: '0', 'aria-label': 'Max damage', value: String(w.max), oninput: (e) => { w.max = numberValue(e.target); renderResults(); } }),
      ),
    ),
  );
}

function renderWeapons() {
  $('weapons').replaceChildren(
    ...state.weapons.map(weaponCard),
    el('button', {
      class: 'add-weapon', type: 'button', 'data-key': 'add-weapon',
      onclick: () => {
        state.weapons.push({ id: state.nextId++, name: `Weapon ${letterOf(state.weapons.length)}`, stat: 'str', slots: 3, min: 0, max: 10, shown: true });
        renderWeapons();
        renderResults();
        const inputs = document.querySelectorAll('.weapon-name');
        inputs[inputs.length - 1]?.select();
      },
    }, icon(ICON.plus, { size: 24, width: 2.4 }), 'Add weapon'),
  );
}

/* Results */

function renderResults() {
  const ch = activeCharacter();
  $('res-h').textContent = `3 · Results for ${ch.name || 'this hero'}`;

  const all = state.weapons.map((w, i) => ({ w, letter: letterOf(i) }));
  const shown = all.filter((x) => x.w.shown !== false).map((x) => ({ ...x, r: analyzeWeapon(x.w, ch, state.focusBonus) }));
  const hiddenCount = all.length - shown.length;
  $('shown-text').textContent = `Comparing ${shown.length} of ${all.length} weapons`;
  $('show-all').hidden = hiddenCount === 0;

  if (!shown.length) {
    $('results').replaceChildren(el('p', { class: 'empty' }, 'No weapons switched on. Turn one on in Weapons to see results.'));
    return;
  }

  const maxCols = Math.max(...shown.map((x) => x.r.columns.length));
  leaderboardFocus = Math.min(leaderboardFocus, maxCols - 1);
  const focusLabel = (f) => (f === 0 ? 'No Focus' : `${f} Focus`);
  const subtitle = (r, w) => `${STATS[w.stat].name} ${Math.round(r.chance * 100)}% · ${r.slots} slots`;

  const segmented = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Focus spent' },
    Array.from({ length: maxCols }, (_, f) => el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(f === leaderboardFocus), 'data-key': `lb-${f}`,
      onclick: () => { leaderboardFocus = f; keepFocus(renderResults); },
    }, focusLabel(f))),
  );

  const ranked = shown
    .map((x) => {
      const capped = leaderboardFocus > x.r.columns.length - 1;
      return { ...x, capped, col: x.r.columns[Math.min(leaderboardFocus, x.r.columns.length - 1)] };
    })
    .sort((a, b) => b.col.expected - a.col.expected);
  const top = Math.max(ranked[0].col.expected, 0.0001);

  const board = el('ol', { class: 'board' }, ranked.map((x, i) =>
    el('li', { class: i === 0 ? 'first' : '' },
      el('span', { class: 'rank' }, String(i + 1)),
      el('span', { class: 'badge' }, x.letter),
      el('span', { class: 'board-main' },
        el('span', { class: 'board-name' },
          el('strong', {}, x.w.name || 'Weapon'),
          el('span', {}, subtitle(x.r, x.w) + (x.capped ? ` · max ${x.r.columns.length - 1} Focus` : '')),
        ),
        el('span', { class: 'bar' }, el('span', { style: `width:${((x.col.expected / top) * 100).toFixed(1)}%` })),
      ),
      el('span', { class: 'board-value' },
        el('strong', {}, x.col.expected.toFixed(1)),
        el('span', {}, `perfect ${pct(x.col.perfect)}`),
      ),
    ),
  ));

  const matrices = shown.map((x) =>
    el('div', { class: 'card matrix-card' },
      el('div', { class: 'matrix-title' },
        el('span', { class: 'badge small' }, x.letter),
        el('h4', {}, x.w.name || 'Weapon'),
        el('span', { class: 'sub' }, subtitle(x.r, x.w)),
      ),
      el('table', { class: 'matrix' },
        el('thead', {}, el('tr', {},
          el('th', { scope: 'col' }, 'Deal'),
          x.r.columns.map((c) => el('th', { scope: 'col' }, c.focus === 0 ? 'None' : `+${c.focus}`)),
        )),
        el('tbody', {}, x.r.rows.map((row) => {
          const hits = row.minHits !== row.maxHits
            ? `${row.minHits}–${row.maxHits}/${x.r.slots} hit`
            : row.maxHits === x.r.slots ? 'perfect' : `${row.maxHits}/${x.r.slots} hit`;
          return el('tr', {},
            el('th', { scope: 'row' }, el('strong', {}, String(row.damage)), el('span', {}, hits)),
            row.chances.map((v) => el('td', { class: heatClass(v) }, pct(v))),
          );
        })),
      ),
    ),
  );

  $('results').replaceChildren(el('div', { class: 'results' },
    el('div', { class: 'card' },
      el('div', { class: 'board-head' },
        el('h3', {}, icon(ICON.crown, { fill: '#C9962B', stroke: '#7A5512', width: 1.5 }), 'Leaderboard · expected damage'),
        segmented,
      ),
      board,
    ),
    el('div', { class: 'matrix-head' },
      el('h3', {}, 'Chance to deal each damage'),
      el('span', {}, 'Each cell is the chance of exactly that damage. Rows: damage and slots hit. Columns: Focus spent. Darker = likelier.'),
    ),
    el('div', { class: 'matrix-grid' }, matrices),
  ));
}

$('show-all').addEventListener('click', () => {
  state.weapons.forEach((w) => { w.shown = true; });
  renderWeapons();
  renderResults();
});

/* Focus bonus */

function renderBonus() {
  state.focusBonus.forEach((b, i) => { $(`bonus-${i}`).value = String(b); });
}
[0, 1, 2].forEach((i) => {
  $(`bonus-${i}`).addEventListener('input', (e) => {
    state.focusBonus[i] = numberValue(e.target);
    renderResults();
  });
});

/* Import / export */

$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(toSaveFile(state), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: 'ftk2-calculator.json' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say('Saved ftk2-calculator.json');
});

$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    state = fromSaveFile(JSON.parse(await file.text()));
    leaderboardFocus = 0;
    renderAll();
    say(`Loaded ${file.name}`);
  } catch {
    say(`${file.name} is not a saved calculation.`);
  }
});

function renderAll() {
  renderCharacter();
  renderWeapons();
  renderResults();
  renderBonus();
}

renderAll();
