# For The King 2 Damage Calculator

**Use it here: https://nik-kras.github.io/ftk2-damage-calculator/**

A free damage calculator for **For The King II** (For The King 2, FTK2). Enter your hero's stats and your weapons to see:

- **the chance of every damage roll**, with and without Focus;
- **expected damage** of each weapon, ranked on a leaderboard so you can compare weapons on the same hero;
- **the formulas behind every number**: click a weapon in the leaderboard to see how each chance and damage value is worked out.

![For The King 2 damage calculator](screenshot.png)

## What you can do

- Keep several characters (Strength, Vitality, Intelligence, Awareness, Talent, Speed, Luck and Focus points) and switch between them.
- Add your whole inventory of weapons: they are listed by the stat they roll on, and the one you pick opens beside the list for editing.
- Switch weapons in or out of the comparison.
- Your setup is remembered in your browser. Export saves it as a file; Import loads it back, e.g. on another device. Reset goes back to the example.

Nothing is sent anywhere: the page runs entirely in your browser, with no accounts, tracking or ads.

## How the maths works

The game does not publish its formulas; these were worked out by players on r/ForTheKing and the Steam forums.

- **Slot rolls.** Each slot rolls on its own, at the weapon's stat as a percentage: with Strength 70, each Strength slot hits 70% of the time. A 3-slot weapon hits all 3 slots with 0.70³ = 34.3%.
- **Damage.** Damage = min + (max − min) × slots hit / slots, rounded. A 0–11 weapon deals 0, 4, 7 or 11 for 0–3 hits.
- **Focus.** Each Focus point makes one slot a sure hit. Players report it also raises the other slots: +10% for the 1st point, +5% for the 2nd and +3% for each one after.
- **Expected damage** is the sum of chance × damage over every possible number of hits.
- **Perfect rolls.** Status effects and critical hits need every slot to hit.
- Crit chance, crit damage and armour are not modelled: no reliable formula has been found.

The maths is in [`calc.js`](calc.js) and is checked by [`calc.test.js`](calc.test.js) (`node --test`). If you find numbers that don't match the game, please open an issue.

## Running it yourself

A static site with no build step and no dependencies. Serve the folder with any web server, e.g. `python3 -m http.server`, and open http://localhost:8000. It is published with GitHub Pages from the `main` branch.

## Credits

Unofficial fan tool, not affiliated with IronOak Games. The stat icons in `icons/` are © IronOak Games, taken from the [For The King wiki](https://fortheking.wiki.gg/wiki/Stats_(FTK2)).
