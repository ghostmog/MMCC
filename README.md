# MMCC

A character builder for that one superhero tabletop roleplaying game, using Open Game Content. 

**Screen sizes:** MMCC is gonna look bad on things that aren't a desktop display. A rework to make it better on phones and such is planned.

## Using it

Either download the repo and run the index.html, or use the web version here: https://ghostmog.github.io/MMCC/

A standalone application is planned soon.

- **Characters** are saved in your browser, on this device only. **Clearing this site's browser data deletes them**,
  including earlier versions. Use **Export** to back up or share a character as a `.json` file, and **Import** to
  load one.
- **New character**: start blank, or from an archetype.
- **Sheet**:
  - Drag a power's header to move it. Drag its corner to resize it. Drag the effects inside to rearrange them..
  - Click a power or effect header to hide it. Double-click a power's name to rename it.
- **Equipment** (Powers tab, under your powers): bought with points from the Equipment advantage.
- **Minions**: choose or create a minion on each Minion or Sidekick advantage, or Summon effect. Build, play and
  manage them on the Minions tab. Their budgets follow the hero's ranks.
- **Earlier versions** (⋯ menu): restore an older version of a character. Versions are saved when you open it, every
  ten minutes while you edit, and before big changes.
- **Recently deleted** (⋯ menu on the character list): restore characters deleted in the last 30 days.
- **Text size**: ⋯ menu, or Ctrl + / Ctrl −.
- **Keyboard shortcuts**: press **?**.

## Homebrew rules

Click **Homebrew rules…** on the character list to manage homebrew rules. You can modify/ban/add notes for tons of stuff, then share rules with other people as .json files.

Choose a character's rules from the **Rules** menu in its toolbar. Rule sets are saved on your device only.

## License

The game rules are Open Game Content under the Open Game License v1.0a. See [LICENSE.txt](LICENSE.txt) for the
license, the Open Game Content and Product Identity designations, and the copyright notices.

The Oswald font in `fonts/` is under the SIL Open Font License 1.1 ([fonts/OFL.txt](fonts/OFL.txt)). The Neutralinojs
client library in `js/vendor/` is under the MIT License
([js/vendor/neutralino.LICENSE.txt](js/vendor/neutralino.LICENSE.txt)).
