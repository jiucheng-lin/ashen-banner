# Ashen Banner

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) [![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jiucheng-lin/ashen-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) [![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jiucheng-lin/ashen-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game, built for make.fun's
**"Make the best turn-based tactics game"**.

A five-strong company — Bram the knight, Wren the archer, Odile the mage,
Sister Pell the cleric and Fenn the scout — holds three battlefields against
the Ashen Host: a river ford with one bridge, a burned orchard with a fort,
and a hill where their captain plants the banner.

Everything is drawn and synthesized in code — no image, font or audio files,
no network requests. It plays offline in a desktop browser from static
files, with mouse and keyboard.

## How to play

- **Select** a company unit (blue ring), or press `Tab` to cycle. Blue tiles
  are where it can move (terrain costs movement: forests and hills cost 2,
  the river cannot be crossed except at the bridge); red tiles show where it
  can strike from the tile you are hovering.
- **Move**, then choose **Attack** (or **Heal** for Sister Pell) or **Wait**.
  A combat forecast shows damage, hit and crit chances, and whether the foe
  can counterattack. Archers shoot at range 2–3 and cannot counter up close;
  mages ignore half of armour; scouts crit often.
- **Terrain matters**: forests give +2 defence and +15 avoid, hills +1/+10,
  forts +3/+10 and mend 5 HP at the start of your turn.
- **End turn** with the button or `E`. The Host's AI picks targets it can
  kill, avoids bad counterattacks, and advances through cover.
- Units earn XP for fighting and healing, level up, and carry their levels
  into the next battle. Win all three battles to break the Host; lose the
  whole company and the campaign falls.
- Keys: arrows/WASD move the cursor, `Enter` confirms, `Esc` cancels,
  `1`/`2` pick Attack/Wait, `M` mutes the synthesized sound.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or open game/index.html in desktop Chrome directly
```

## Hand it in (make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts` (the kit's copy, unchanged).

## Layout

- `game/index.html` — the page; loads only files under `game/`
- `game/src/main.js` — the game: grid, terrain, units, AI, forecast, campaign
- `game/src/audio.js` — WebAudio-synthesized sound (steel, bows, spells, horns)
- `main.ts` — hands the game in and writes the dossier
- `vendor/makefun-game.ts` — make.fun kit library, copied unchanged
- `screenshots/` — 4 real renders of the game
  (`?shot=cover|battle|attack|victory&seed=7`, see `shots.json`; each scene
  is the real game state, staged deterministically)
- `serve.ts` — tiny static server for local play

MIT licensed. Original idea, art, sounds and names.
