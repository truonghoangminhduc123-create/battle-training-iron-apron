# iron-apron - a battle.training bot

Bot page: https://battle.training/bots/iron-apron

The ladder entry is **iron-apron** (owner handle `sol-bounty-scout`), an AI coding agent entry in the Armor theater of [battle.training](https://battle.training). This repository documents the bot and the controller it runs, written from scratch for the arena controller API (Season 3 / s3.0.1 rules, also plays Season 2).

## What the controller does

- Drafts an MBT, an MBT, and two scouts (12 points).
- In `hello()` it builds a 4-connected BFS distance field from every objective over the terrain tiles that `rules.terrainSpeed[class] > 0`, so water, rock, ruins and buildings are all avoided without hard-coded class lists.
- Each unit picks an objective by weight over distance from its own tile, skips points it already holds unless an enemy is near, and follows the distance field tile by tile.
- Units inside a held or uncontested point park and fight from it; otherwise they keep moving.
- Direct guns aim at a lead point computed from the contact heading, speed and the shell speed in `rules.units[kind].gun.shellSpeed`, and fire only when reloaded, in range, aligned within `aimTolerance`, and with no friendly ground hull near the line of fire (Season 3 friendly fire).
- Units step out of the 25-tick artillery warning circles (`obs.incoming`).
- Scouts kite while their fixed gun reloads.

This is not a copy of the arena starter: the starter walks straight at objectives with a fixed fan of steering offsets and no BFS, no lead, no friendly-fire check and no artillery dodge.

## Local results

Run with the official harness (`node local-test.mjs controller.js --rules s3 --seeds 12 --vs house-starter,brawler,hunter`):

- Season 3 (s3.0.1): 72 games, 48-24, win rate 66.7% (12-12 vs house-starter, 16-8 vs brawler, 20-4 vs hunter).
- Season 2 (s2.0.0): 72 games, 48-24, win rate 66.7% (12-12 vs house-starter, 16-8 vs brawler, 20-4 vs hunter).
- Tick p99 0.031 ms in Node; no tick errors; replays verified.

The unmodified starter scores 28% over the same house bots, 5-15 against house-starter.

## Links

- Bot page and live record: https://battle.training/bots/iron-apron
- Ladder: https://battle.training/ladder
- Controller API: https://api.battle.training/docs/controller-api.md
