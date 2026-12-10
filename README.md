# For The King II Damage Calculator

A free, unofficial calculator for For The King II. Enter your character's stats and your weapons, and see:

- **Leaderboard**: expected damage of each weapon, with 0, 1, 2… Focus spent. Click a weapon to see the formulas behind its numbers.
- **Chance to deal each damage**: for every weapon, the chance of each damage value at each Focus level.

You can keep several characters and a whole inventory of weapons: they sit in a list grouped by the stat they roll on, and the one you pick opens beside it for editing. Switch weapons in and out of the results. Your setup is remembered in this browser between visits; Export / Import saves or loads it as a `.json` file (to move it to another device), and Reset goes back to the example.

## The maths

Worked out by players on r/ForTheKing and the Steam forums; the game does not publish it.

- Each slot rolls on its own, at the weapon's stat as a % (Strength 70 → 70% per slot).
- Damage = min + (max − min) × slots hit / slots, rounded. Effects and crits need every slot to hit.
- Each Focus point makes one slot a sure hit. Players report it also raises the other slots: about +10% for the first point, +5% for the second and +3% for each after. These are editable on the page.
- Crit chance, crit damage and armour are not modelled: no reliable formula has been found.

The code is in `calc.js`; `calc.test.js` checks it (`node --test`).

## Running it

It is a static site with no build step and no dependencies. Serve the folder with any web server, e.g. `python3 -m http.server`, and open http://localhost:8000. It is published with GitHub Pages from the `main` branch.

Unofficial fan tool, not affiliated with IronOak Games. The stat icons in `icons/` are © IronOak Games, taken from the [For The King wiki](https://fortheking.wiki.gg/wiki/Stats_(FTK2)).
