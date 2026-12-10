import {
  ROLL_STATS, CHARACTER_KEYS, MAX_SLOTS, MAX_FOCUS, clamp,
  analyzeWeapon, explainColumn, defaultState, toSaveFile, fromSaveFile,
} from './calc.js';

const STATS = {
  str: { name: 'Strength' },
  vit: { name: 'Vitality' },
  int: { name: 'Intelligence' },
  awa: { name: 'Awareness' },
  tal: { name: 'Talent' },
  spd: { name: 'Speed' },
  lck: { name: 'Luck' },
  focus: { name: 'Focus points' },
};
const ICON = {
  person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  chevron: 'M6 9l6 6 6-6',
  crown: 'M3 18h18L20 8l-5 4-3-7-3 7-5-4z',
};

const STORAGE_KEY = 'ftk2-calculator';

// Progress lives in this browser's localStorage. Storage can be blocked (private
// windows, strict settings); then the page still works, it just won't remember.
function loadSaved() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? fromSaveFile(JSON.parse(saved)) : defaultState();
  } catch {
    return defaultState();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaveFile(state)));
  } catch {
    // Storage unavailable or full: nothing to do, the page keeps working.
  }
}

let state = loadSaved();
let leaderboardFocus = 0;
const expanded = new Set();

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

// Original game icons from the For The King wiki, saved in icons/<stat>.png.
const ICON_FILES = new Set(['str', 'vit', 'int', 'awa', 'tal', 'spd', 'lck']);

function statIcon(key, size = 36) {
  if (!ICON_FILES.has(key)) return null;
  const node = el('span', { class: 'stat-icon', style: `width:${size}px;height:${size}px` });
  node.append(el('img', { src: `icons/${key}.png`, alt: '', width: String(size - 12), height: String(size - 12) }));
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

let selectedWeapon = null;

const weaponMeta = (w) => `${clamp(w.slots, 1, MAX_SLOTS)} slots · ${clamp(w.min, 0, 9999)}–${clamp(w.max, 0, 9999)} dmg`;

function rowFor(id) {
  return document.querySelector(`[data-key="row-w-${id}"]`);
}

// Scroll only the weapon list (not the page) so the row is in view below the sticky header.
function revealRow(id) {
  const row = rowFor(id);
  const list = row?.closest('.weapon-list');
  if (!list) return;
  const head = row.closest('.weapon-group').querySelector('.weapon-group-head').offsetHeight;
  const top = row.offsetTop - head;
  const bottom = row.offsetTop + row.offsetHeight;
  if (top < list.scrollTop) list.scrollTop = top;
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}

function weaponCard(w, index) {
  const shown = w.shown !== false;
  const pipButtons = [];
  const slotsValue = el('strong', {}, String(w.slots));
  const refreshMeta = () => {
    const meta = rowFor(w.id)?.querySelector('.weapon-row-meta');
    if (meta) meta.textContent = weaponMeta(w);
  };

  const setSlots = (n) => {
    w.slots = n;
    slotsValue.textContent = String(n);
    pipButtons.forEach((btn, i) => {
      btn.setAttribute('aria-checked', String(i + 1 === n));
      btn.firstChild.classList.toggle('on', i < n);
    });
    refreshMeta();
    renderResults();
  };
  for (let n = 1; n <= MAX_SLOTS; n++) {
    pipButtons.push(el('button', {
      class: 'slot', type: 'button', role: 'radio', 'aria-checked': String(n === w.slots), 'aria-label': `${n} slots`,
      onclick: () => setSlots(n),
    }, el('span', { class: n <= w.slots ? 'pip on' : 'pip' })));
  }

  const select = el('select', {
    class: 'roll-stat', 'data-key': `stat-${w.id}`,
    onchange: (e) => {
      w.stat = e.target.value;
      keepFocus(renderWeapons);
      renderResults();
    },
  }, ROLL_STATS.map((key) => el('option', { value: key }, statOptionText(key))));
  select.value = w.stat;

  return el('div', { class: shown ? 'card weapon' : 'card weapon is-hidden', id: 'weapon-details', 'aria-label': `${w.name || 'Weapon'} details` },
    el('div', { class: 'weapon-head' },
      el('span', { class: 'badge' }, letterOf(index)),
      el('input', {
        class: 'weapon-name', type: 'text', 'aria-label': 'Weapon name', value: w.name, autocomplete: 'off', 'data-key': `name-${w.id}`,
        oninput: (e) => {
          w.name = e.target.value;
          const label = rowFor(w.id)?.querySelector('.weapon-row-name');
          if (label) label.textContent = w.name || 'Weapon';
          renderResults();
        },
        onchange: renderWeaponList,
      }),
      el('button', {
        class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(shown), 'data-key': `show-${w.id}`,
        onclick: () => { w.shown = !shown; keepFocus(() => { renderWeapons(); renderResults(); }); },
      }, el('span', { class: 'switch-track' }, el('span', { class: 'switch-thumb' })), el('span', { class: 'switch-label' }, shown ? 'In results' : 'Hidden')),
      el('button', {
        class: 'icon-btn', type: 'button', 'aria-label': `Remove ${w.name || 'weapon'}`,
        disabled: state.weapons.length <= 1,
        onclick: () => {
          state.weapons = state.weapons.filter((x) => x.id !== w.id);
          selectedWeapon = null;
          renderWeapons();
          renderResults();
          document.querySelector('[data-key="add-weapon"]')?.focus();
        },
      }, icon(ICON.trash)),
    ),
    el('div', { class: 'weapon-fields' },
    el('label', { class: 'weapon-field rolls' }, el('span', { class: 'field-name' }, 'Rolls on'),
      el('span', { class: 'select-wrap' },
        el('span', { class: 'select-icon' }, statIcon(w.stat, 32)),
        select,
        el('span', { class: 'chevron' }, icon(ICON.chevron, { size: 16, stroke: '#5A3A22', width: 2.4 })),
      ),
    ),
    el('div', { class: 'weapon-field slots-field' },
      el('span', { class: 'field-name', id: `slots-${w.id}` }, 'Slots ', slotsValue),
      el('div', { class: 'slots', role: 'radiogroup', 'aria-labelledby': `slots-${w.id}` }, pipButtons),
    ),
    el('label', { class: 'weapon-field' }, el('span', { class: 'field-name' }, 'Damage'),
      el('span', { class: 'damage' },
        el('input', { type: 'number', inputmode: 'numeric', min: '0', 'aria-label': 'Min damage', value: String(w.min), oninput: (e) => { w.min = numberValue(e.target); refreshMeta(); renderResults(); } }),
        '–',
        el('input', { type: 'number', inputmode: 'numeric', min: '0', 'aria-label': 'Max damage', value: String(w.max), oninput: (e) => { w.max = numberValue(e.target); refreshMeta(); renderResults(); } }),
      ),
    ),
    ),
  );
}

function weaponGroups() {
  const indexed = state.weapons.map((w, index) => ({ w, index }));
  return ROLL_STATS
    .map((stat) => ({
      stat,
      items: indexed.filter((x) => x.w.stat === stat)
        .sort((a, b) => (a.w.name || '').localeCompare(b.w.name || '', undefined, { sensitivity: 'base' })),
    }))
    .filter((g) => g.items.length);
}

function weaponBrowser(groups) {
  const shownCount = state.weapons.filter((w) => w.shown !== false).length;
  return el('div', { class: 'card weapon-browser' },
    el('div', { class: 'weapon-toolbar' },
      el('span', {}, `${state.weapons.length} weapons · ${shownCount} in results`),
      el('button', {
        class: 'add-tab', type: 'button', 'data-key': 'add-weapon',
        onclick: () => {
          const w = { id: state.nextId++, name: `Weapon ${letterOf(state.weapons.length)}`, stat: 'str', slots: 3, min: 0, max: 10, shown: true };
          state.weapons.push(w);
          selectedWeapon = w.id;
          renderWeapons();
          renderResults();
          document.querySelector(`[data-key="name-${w.id}"]`)?.select();
        },
      }, icon(ICON.plus, { size: 16, width: 2.6 }), 'Add'),
    ),
    el('div', { class: 'weapon-list' },
      groups.map((g) => el('section', { class: 'weapon-group', 'aria-label': STATS[g.stat].name },
        el('h3', { class: 'weapon-group-head' }, statIcon(g.stat, 26), STATS[g.stat].name, el('span', {}, String(g.items.length))),
        el('ul', {}, g.items.map(({ w, index }) => {
          const shown = w.shown !== false;
          return el('li', {},
            el('button', {
              class: shown ? 'weapon-row' : 'weapon-row is-hidden', type: 'button', 'data-key': `row-w-${w.id}`,
              'aria-current': w.id === selectedWeapon ? 'true' : null, 'aria-controls': 'weapon-details',
              onclick: () => { selectedWeapon = w.id; keepFocus(renderWeapons); },
            },
              el('span', { class: 'badge small' }, letterOf(index)),
              el('span', { class: 'weapon-row-text' },
                el('span', { class: 'weapon-row-name' }, w.name || 'Weapon'),
                el('span', { class: 'weapon-row-meta' }, weaponMeta(w)),
              ),
              shown ? null : el('span', { class: 'hidden-tag' }, 'hidden'),
            ),
          );
        })),
      )),
    ),
  );
}

// Swap in a fresh list (re-sorted), keeping its scroll position, without touching the detail card.
function placeBrowser(browser, previousScroll) {
  const current = $('weapons').querySelector('.weapon-browser');
  if (current) current.replaceWith(browser); else $('weapons').prepend(browser);
  browser.querySelector('.weapon-list').scrollTop = previousScroll;
  revealRow(selectedWeapon);
}

function renderWeaponList() {
  const previousScroll = document.querySelector('.weapon-list')?.scrollTop ?? 0;
  keepFocus(() => placeBrowser(weaponBrowser(weaponGroups()), previousScroll));
}

function renderWeapons() {
  const groups = weaponGroups();
  if (!state.weapons.some((w) => w.id === selectedWeapon)) selectedWeapon = groups[0].items[0].w.id;
  const index = state.weapons.findIndex((w) => w.id === selectedWeapon);
  const previousScroll = document.querySelector('.weapon-list')?.scrollTop ?? 0;
  $('weapons').replaceChildren(weaponCard(state.weapons[index], index));
  placeBrowser(weaponBrowser(groups), previousScroll);
}

/* Results */

function renderResults() {
  save();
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
      el('button', {
        class: 'board-row', type: 'button', 'data-key': `row-${x.w.id}`,
        'aria-expanded': String(expanded.has(x.w.id)), 'aria-controls': `formulas-${x.w.id}`,
        onclick: () => {
          if (expanded.has(x.w.id)) expanded.delete(x.w.id); else expanded.add(x.w.id);
          keepFocus(renderResults);
        },
      },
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
      el('span', { class: 'chevron-cell' }, icon(ICON.chevron, { size: 18, width: 2.4 })),
      ),
      expanded.has(x.w.id) ? formulaPanel(x) : null,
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

function formulaPanel(x) {
  const e = explainColumn(x.r, x.col.focus);
  const stat = STATS[x.w.stat].name;
  const intro = e.focus
    ? `${e.focus} slot${e.focus > 1 ? 's' : ''} hit for sure (Focus). The other ${e.rolled} roll at ${e.slotChance}: ${stat} ${Math.round(x.r.chance * 100)}% + Focus bonus.`
    : `Each of the ${x.r.slots} slots rolls at ${e.slotChance} (${stat}).`;
  return el('div', { class: 'formulas', id: `formulas-${x.w.id}` },
    el('p', { class: 'formula-intro' }, intro),
    el('table', { class: 'formula-table' },
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Hits'),
        el('th', { scope: 'col' }, 'Chance'),
        el('th', { scope: 'col' }, 'Damage'),
      )),
      el('tbody', {}, e.lines.map((l) => el('tr', {},
        el('th', { scope: 'row' }, `${l.hits}/${x.r.slots}`),
        el('td', {}, el('code', {}, l.chanceText)),
        el('td', {}, el('code', {}, l.damageText)),
      ))),
    ),
    el('p', {}, el('strong', {}, 'Expected damage '), el('code', {}, e.expectedText)),
    el('p', { class: 'formula-note' }, 'Quick check, before rounding: min + (max − min) × average share of slots hit ', el('code', {}, e.quickText)),
  );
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

$('reset-btn').addEventListener('click', () => {
  if (!window.confirm('Replace all your characters and weapons with the example? Export first if you want to keep them.')) return;
  state = defaultState();
  leaderboardFocus = 0;
  expanded.clear();
  renderAll();
  say('Reset to the example.');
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
