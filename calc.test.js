import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWeapon, explainColumn, focusBonus, fromSaveFile, toSaveFile, defaultState, FOCUS_BONUS } from './calc.js';

const hero = { str: 70, vit: 60, int: 40, awa: 75, tal: 45, spd: 50, lck: 40, focus: 3 };
const bonuses = FOCUS_BONUS;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('perfect roll without Focus is chance to the power of slots', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  close(r.columns[0].perfect, 0.7 ** 3);
});

test('expected damage averages the rounded damage of each hit count', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  // hits 0..3 deal 0, 4, 7, 11
  const want = 0.3 ** 3 * 0 + 3 * 0.7 * 0.3 ** 2 * 4 + 3 * 0.7 ** 2 * 0.3 * 7 + 0.7 ** 3 * 11;
  close(r.columns[0].expected, want);
});

test('each Focus point is a sure hit and raises the other slots by the bonus', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  close(r.columns[1].perfect, 0.8 ** 2); // 70% + 10%
  close(r.columns[2].perfect, 0.85); // 70% + 10% + 5%
  close(r.columns[3].perfect, 1);
});

test('Focus columns stop at the character\'s Focus or the slot count', () => {
  assert.equal(analyzeWeapon({ stat: 'str', slots: 2, min: 0, max: 8 }, hero, bonuses).columns.length, 3);
  assert.equal(analyzeWeapon({ stat: 'str', slots: 5, min: 0, max: 8 }, { ...hero, focus: 1 }, bonuses).columns.length, 2);
});

test('slot chance never goes above 100%', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 9 }, { ...hero, str: 95 }, bonuses);
  close(r.columns[1].perfect, 1);
});

test('each damage column of the matrix adds up to 100%', () => {
  const r = analyzeWeapon({ stat: 'awa', slots: 4, min: 3, max: 14 }, hero, bonuses);
  for (let f = 0; f < r.columns.length; f++) close(r.rows.reduce((s, row) => s + row.chances[f], 0), 1);
});

test('hit counts that round to the same damage share one row', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 2 }, hero, bonuses);
  // hits 0..3 deal 0, 1, 1, 2
  assert.deepEqual(r.rows.map((row) => [row.damage, row.minHits, row.maxHits]), [[2, 3, 3], [1, 1, 2], [0, 0, 0]]);
});

test('focus bonus adds the first, second, then the "each after" value', () => {
  assert.equal(focusBonus(0, bonuses), 0);
  assert.equal(focusBonus(1, bonuses), 10);
  assert.equal(focusBonus(4, bonuses), 21);
});

test('a saved file loads back to the same characters and weapons', () => {
  const state = defaultState();
  const loaded = fromSaveFile(JSON.parse(JSON.stringify(toSaveFile(state))));
  assert.deepEqual(loaded.characters.map((c) => c.name), ['Hero']);
  assert.deepEqual(loaded.weapons.map((w) => [w.name, w.max]), [['Broadsword', 11], ['Heavy Cannon', 18]]);
  assert.equal(loaded.active, loaded.characters[0].id);
});

test('a file that is not a saved calculation is refused', () => {
  assert.throws(() => fromSaveFile({}), /Not a saved calculation/);
  assert.throws(() => fromSaveFile({ app: 'ftk2-damage-calculator', characters: [], weapons: [] }));
});

test('loading a file clamps bad values', () => {
  const loaded = fromSaveFile({
    app: 'ftk2-damage-calculator',
    characters: [{ name: 'X', str: 500, focus: -3 }],
    weapons: [{ name: 'Y', stat: 'nope', slots: 9, min: -1, max: 5 }],
  });
  assert.equal(loaded.characters[0].str, 100);
  assert.equal(loaded.characters[0].focus, 0);
  assert.deepEqual([loaded.weapons[0].stat, loaded.weapons[0].slots, loaded.weapons[0].min], ['str', 5, 0]);
});

test('worked formulas show the numbers that produce each chance and damage', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  const e = explainColumn(r, 0);
  assert.equal(e.slotChance, '70%');
  assert.deepEqual(e.lines.map((l) => l.chanceText), ['0.70³ = 34.3%', '3 × 0.70² × 0.30 = 44.1%', '3 × 0.70 × 0.30² = 18.9%', '0.30³ = 2.7%']);
  assert.deepEqual(e.lines.map((l) => l.damageText), ['0 + (11 − 0) × 3/3 = 11', '0 + (11 − 0) × 2/3 = 7.33 → 7', '0 + (11 − 0) × 1/3 = 3.67 → 4', '0 + (11 − 0) × 0/3 = 0']);
  assert.equal(e.expectedText, '34.3% × 11 + 44.1% × 7 + 18.9% × 4 + 2.7% × 0 = 7.6');
  assert.equal(e.quickText, '0 + (11 − 0) × 0.70 = 7.7');
});

test('worked formulas with Focus count the sure hits and use the raised slot chance', () => {
  const r = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  const e = explainColumn(r, 1);
  assert.equal(e.slotChance, '80%');
  assert.deepEqual(e.lines.map((l) => l.hits), [3, 2, 1]);
  assert.equal(e.lines[0].chanceText, '0.80² = 64%');
  assert.equal(e.quickText, '0 + (11 − 0) × (1 + 2 × 0.80)/3 = 9.5');
  const all = analyzeWeapon({ stat: 'str', slots: 3, min: 0, max: 11 }, hero, bonuses);
  assert.equal(explainColumn(all, 3).lines[0].chanceText, '1 = 100%');
});
