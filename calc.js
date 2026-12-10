// Combat roll maths for For The King II, as players have worked it out.
// Each slot rolls on its own at the stat's %. Each Focus point makes one slot a
// sure hit and raises the chance of the remaining slots (bonus is editable).
// Damage = min + (max - min) * hits / slots, rounded.

export const ROLL_STATS = ['str', 'int', 'awa', 'tal', 'spd', 'vit', 'lck'];
export const CHARACTER_KEYS = ['str', 'vit', 'int', 'awa', 'tal', 'spd', 'lck', 'focus'];
export const MAX_SLOTS = 5;
export const MAX_FOCUS = 20;
export const SAVE_FILE_APP = 'ftk2-damage-calculator';

export const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, Number(value) || 0));

export function focusBonus(focus, bonuses) {
  if (focus <= 0) return 0;
  const [first, second, after] = bonuses.map((b) => clamp(b, 0, 100));
  return first + (focus >= 2 ? second : 0) + (focus >= 3 ? (focus - 2) * after : 0);
}

function binomial(n, k) {
  let result = 1;
  for (let i = 0; i < k; i++) result = (result * (n - i)) / (i + 1);
  return result;
}

export function analyzeWeapon(weapon, character, bonuses) {
  const slots = Math.round(clamp(weapon.slots, 1, MAX_SLOTS));
  const min = clamp(weapon.min, 0, 9999);
  const max = Math.max(min, clamp(weapon.max, 0, 9999));
  const chance = clamp(character[weapon.stat], 0, 100) / 100;
  const focusMax = Math.min(Math.floor(clamp(character.focus, 0, MAX_FOCUS)), slots);
  const damageFor = (hits) => Math.round(min + ((max - min) * hits) / slots);

  const columns = [];
  for (let focus = 0; focus <= focusMax; focus++) {
    const p = Math.min(1, chance + focusBonus(focus, bonuses) / 100);
    const rolled = slots - focus;
    const dist = [];
    for (let hits = 0; hits <= slots; hits++) {
      const j = hits - focus;
      dist.push(j < 0 ? 0 : binomial(rolled, j) * p ** j * (1 - p) ** (rolled - j));
    }
    columns.push({
      focus,
      p,
      dist,
      expected: dist.reduce((sum, d, hits) => sum + d * damageFor(hits), 0),
      perfect: dist[slots],
    });
  }

  const rows = [];
  for (let hits = slots; hits >= 0; hits--) {
    const damage = damageFor(hits);
    const last = rows[rows.length - 1];
    if (last && last.damage === damage) {
      last.minHits = hits;
    } else {
      rows.push({ damage, minHits: hits, maxHits: hits });
    }
  }
  for (const row of rows) {
    row.chances = columns.map((col) => {
      let sum = 0;
      for (let h = row.minHits; h <= row.maxHits; h++) sum += col.dist[h];
      return sum;
    });
  }

  return { slots, chance, min, max, columns, rows, damageFor };
}

const SUPERSCRIPT = ['⁰', '¹', '²', '³', '⁴', '⁵'];
const num = (x, digits = 2) => (Number.isInteger(x) ? String(x) : x.toFixed(digits));
const percent = (x) => {
  const v = x * 100;
  return `${Number.isInteger(Math.round(v * 10) / 10) ? Math.round(v) : (Math.round(v * 10) / 10).toFixed(1)}%`;
};
const power = (base, exp) => (exp === 1 ? base : `${base}${SUPERSCRIPT[exp]}`);

// Worked formulas for one Focus column of analyzeWeapon's result, with the real numbers in.
export function explainColumn(analysis, focus) {
  const { slots, min, max, damageFor } = analysis;
  const col = analysis.columns[focus];
  const rolled = slots - focus;
  const hit = num(col.p), miss = num(1 - col.p);

  const lines = [];
  for (let hits = slots; hits >= focus; hits--) {
    const j = hits - focus;
    const raw = min + ((max - min) * hits) / slots;
    const damage = damageFor(hits);
    const coefficient = binomial(rolled, j);
    const terms = [];
    if (coefficient !== 1) terms.push(String(coefficient));
    if (j > 0) terms.push(power(hit, j));
    if (rolled - j > 0) terms.push(power(miss, rolled - j));
    const chance = col.dist[hits];
    lines.push({
      hits,
      damage,
      chance,
      damageText: `${min} + (${max} − ${min}) × ${hits}/${slots} = ${num(raw)}${Number.isInteger(raw) ? '' : ` → ${damage}`}`,
      chanceText: `${terms.length ? terms.join(' × ') : '1'} = ${percent(chance)}`,
    });
  }

  const averageHits = focus + rolled * col.p;
  return {
    slotChance: percent(col.p),
    focus,
    rolled,
    lines,
    expected: col.expected,
    expectedText: `${lines.map((l) => `${percent(l.chance)} × ${l.damage}`).join(' + ')} = ${num(col.expected, 1)}`,
    quickText: `${min} + (${max} − ${min}) × ${focus ? `(${focus} + ${rolled} × ${hit})` : hit}${focus ? `/${slots}` : ''} = ${num(min + ((max - min) * averageHits) / slots, 1)}`,
  };
}

export function defaultState() {
  return {
    nextId: 4,
    active: 3,
    focusBonus: [10, 5, 3],
    characters: [{ id: 3, name: 'Hero', str: 70, vit: 60, int: 40, awa: 75, tal: 45, spd: 50, lck: 40, focus: 3 }],
    weapons: [
      { id: 1, name: 'Broadsword', stat: 'str', slots: 3, min: 0, max: 11, shown: true },
      { id: 2, name: 'Heavy Cannon', stat: 'str', slots: 3, min: 0, max: 18, shown: true },
    ],
  };
}

export function toSaveFile(state) {
  return {
    app: SAVE_FILE_APP,
    version: 1,
    active: state.active,
    focusBonus: state.focusBonus.map((b) => clamp(b, 0, 100)),
    characters: state.characters.map((c) => {
      const out = { id: c.id, name: String(c.name) };
      for (const k of CHARACTER_KEYS) out[k] = clamp(c[k], 0, k === 'focus' ? MAX_FOCUS : 100);
      return out;
    }),
    weapons: state.weapons.map((w) => ({
      id: w.id,
      name: String(w.name),
      stat: w.stat,
      slots: Math.round(clamp(w.slots, 1, MAX_SLOTS)),
      min: clamp(w.min, 0, 9999),
      max: clamp(w.max, 0, 9999),
      shown: w.shown !== false,
    })),
  };
}

export function fromSaveFile(data) {
  const valid =
    data &&
    data.app === SAVE_FILE_APP &&
    Array.isArray(data.characters) &&
    Array.isArray(data.weapons) &&
    data.characters.length > 0 &&
    data.weapons.length > 0;
  if (!valid) throw new Error('Not a saved calculation');

  let id = 1;
  const characters = data.characters.map((c) => {
    const out = { id: id++, name: String(c.name ?? 'Hero') };
    for (const k of CHARACTER_KEYS) out[k] = clamp(c[k], 0, k === 'focus' ? MAX_FOCUS : 100);
    return out;
  });
  const activeIndex = Math.max(0, data.characters.findIndex((c) => c.id === data.active));
  const weapons = data.weapons.map((w) => ({
    id: id++,
    name: String(w.name ?? 'Weapon'),
    stat: ROLL_STATS.includes(w.stat) ? w.stat : 'str',
    slots: Math.round(clamp(w.slots, 1, MAX_SLOTS)),
    min: clamp(w.min, 0, 9999),
    max: clamp(w.max, 0, 9999),
    shown: w.shown !== false,
  }));
  const fb = Array.isArray(data.focusBonus) ? data.focusBonus : [10, 5, 3];
  return {
    nextId: id,
    active: characters[activeIndex].id,
    focusBonus: [0, 1, 2].map((i) => clamp(fb[i], 0, 100)),
    characters,
    weapons,
  };
}
