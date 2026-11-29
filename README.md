# MMCC

A character builder for a superhero tabletop roleplaying game, using Open Game Content. Build a hero effect by effect,
with every cost, power level limit and rule check worked out as you go, then play from the sheet: roll checks
and attacks, switch powers and array modes, and track damage and conditions.

It runs entirely in your browser. There's no server and no account, and nothing you make leaves your device.

**Screen sizes:** MMCC is currently best used on a desktop display. A large rework of the interface for other screen
sizes, including phones, is planned.

## Using it

Open the published page, or open `index.html` from a copy of this folder.

- **Characters** are saved in your browser, on this device only. **Clearing your browser's data for this site
  deletes them**, along with their earlier versions, so keep backups: **Export** saves a hero as a `.json` file (also
  the way to move it to another device or person) and **Import** brings one back.
- **New character** starts a blank hero, or one of the book's 15 power level 10 archetypes to customise.
- **The Sheet** is for play. On it:
  - drag a power by its header to move it, or by the grip in its corner to resize it (to a third, two thirds or
    all of the row, where there's room); drag the effects inside to rearrange them. None of this changes the build.
  - click a power's header, or an effect's, to fold it; double-click a power's name to rename it
  - turn on attack maneuvers (Accurate, Power, All-out and Defensive Attack), trading up to 2, or up to 5 with the
    matching advantage; the attacks, Dodge and Parry show the result
  - use extra effort, which adds the fatigue it costs, or press ⓘ for the full rules on it and on victory points
- **Equipment** (Powers tab, under your powers) is bought with the Equipment advantage's points: ready-made
  weapons, armor and gear from the catalog's Equipment filter, or vehicles and headquarters of your own design.
- **Allies**: a Minion or Sidekick advantage, or a Summon effect, can be built as a character of its own from
  the Sheet's Allies card; its budget follows the hero's rank.
- **Earlier versions** (⋯ menu) restores a character as it was: a version is kept when you open it, every ten
  minutes while you edit, and before big changes. **Recently deleted** (the character list's ⋯ menu) brings
  back a character deleted in the last 30 days.
- **Text size** (⋯ menu, or Ctrl + / Ctrl −) scales the whole interface. Press **?** for every keyboard shortcut.
- **Homebrew rules**: click **Homebrew rules…** on the character list. A rule set can:
  - change effect costs, ban effects or some of their options, and require flaws that don't lower the cost
  - stop a hero attacking while an effect is active, and shift movement speed ranks
  - disallow or reword general extras and flaws, and give them their own cost options
  - add new effects, including Impervious-style ones
  - replace movement distances with a speed table
  - replace damage conditions with an injury track (chart, statuses and dying checks)
  - hold rule notes for players

  Each character picks its rules from the **Rules** menu in its toolbar. Rule sets are saved on your device
  only. Share them by exporting them as `.json` files, which anyone can import.

The published app has no homebrew in it, only the core rules.

## Desktop app (planned)

A desktop app is planned, but there's no download yet: for now, use MMCC in your browser. This repository already has
the code and settings for it (`neutralino.config.json`), but not the [Neutralino](https://neutralino.js.org/) program
that runs it. In the desktop app, characters are saved as files in `characters/` and homebrew rules in `homebrew/`,
next to the app. Both folders are git-ignored, so your own heroes and house rules never end up in the repository.

## Publishing on GitHub Pages

The app is static files with no build step: push the repository, then go to **Settings → Pages** and deploy
from the `main` branch, `/ (root)` folder.

## Development

- `node tests/rules.test.js` runs the rules tests (Node 18+).
- Development mode is only for the desktop app (it needs the Neutralino program, saved here as `MMCC`), started
  with `./dev.sh`, which uses the development config (`neutralino.dev.config.json`). It turns on two shortcuts: **Ctrl+R** saves and reloads the app's files, and
  **Ctrl+Shift+R** saves and restarts it cold, with nothing cached, to check first-launch start-up. It also makes the
  web inspector available (closed at start; right-click → Inspect Element) and grants the one extra permission a
  restart needs. The status bar says "Development" while it's on. Everything the app prints is also saved to
  `dev.log` in this folder (git-ignored; each start gets a dated header, and it rolls over to `dev.log.1` past 1 MB).
  The shipped `neutralino.config.json` allows only the file and dialog calls the app makes.
- `node tools/mkdice.js` makes the dice sound (`sounds/dice-roll.wav`), which is generated entirely by that script.
- `js/mm/data.js` and `js/mm/text.js` hold the rules data, `js/mm/fulltext.js` the word-for-word rules text
  (shown in full in place of the app's own text wherever it has an entry), `js/mm/rules.js` the rules engine, `js/mm/homebrew.js`
  the homebrew rule-set format (described at the top of that file), `js/mm/brew-ui.js` the homebrew editor,
  and `js/mm/app.js` the character editor and sheet.

## License

The game rules are Open Game Content under the Open Game License v1.0a. See [LICENSE.txt](LICENSE.txt) for the
license, the Open Game Content and Product Identity designations, and the copyright notices.

The Oswald font in `fonts/` is under the SIL Open Font License 1.1 ([fonts/OFL.txt](fonts/OFL.txt)), and the
Neutralinojs client library in `js/vendor/` is under the MIT License
([js/vendor/neutralino.LICENSE.txt](js/vendor/neutralino.LICENSE.txt)).
