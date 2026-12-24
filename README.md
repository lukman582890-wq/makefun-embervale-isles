# Embervale Isles

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/lukman582890-wq/makefun-embervale-isles/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/lukman582890-wq/makefun-embervale-isles/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

A tiny open-world adventure that runs entirely in your browser — no build
step, no libraries, no network requests, no asset files. Every tree, house,
slime and note of music is drawn and synthesized in code.

![Ember village](screenshots/1-village.jpg)

## The island

Embervale is one continuous 3800×2800 world with no loading screens:

- **Ember village** (south-west) — houses with smoking chimneys, a plaza,
  and villagers who wander, chat, and hand you the quest.
- **Pine forest** (north-west) — dense pines, berry bushes and glowing
  sunpetals hiding between the trees.
- **Mirror Lake** (centre-east) — yes, you can swim it. Slowly. There is a
  star shard in the middle.
- **Sunspill desert** (south-east) — cacti, rocks and Toro the smith.
- **Frostcap peaks** (north-east) — snow pines, Yuki the peak keeper, and
  the coldest beacon on the island.
- **Tidewatch shore** (south) — palms, shells and warm sand.

A full day passes every four minutes: dawn gold, clear noon, amber dusk,
deep blue night — and lit beacons glow against all of it.

## The quest

The island's three beacons went dark last winter.

1. Talk to **Elder Mira** in the village.
2. Gather **6 sunpetals** in the pine forest.
3. Bring them to **Sella** the herbalist for ember-oil.
4. Light the **Frostcap**, **Sunspill** and **Tidewatch** beacons.
5. Return to Mira as Embervale lights up again.

Along the way: 24 hidden **star shards** to hunt (Pip swears you cannot
find them all), slimes that hop at you on the paths, a golden objective
arrow, a live minimap, and villagers with something to say in every biome.

![Pine forest](screenshots/2-forest.jpg)
![Mirror Lake](screenshots/3-lake.jpg)
![Frostcap beacon](screenshots/4-beacon.jpg)

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Sprint |
| Click | Walk there (click a slime or yourself to swing) |
| J / Space | Swing your sword |
| E | Talk / light a beacon |
| P | Pause |
| M | Mute |
| R | Restart (from pause or the ending) |

## Run it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server 8080
# then visit http://localhost:8080/game/
```

Screenshot states are reachable as deep links: `game/index.html#shot1`
(village), `#shot2` (forest), `#shot3` (lake), `#shot4` (lit beacon).

## Layout

- `game/index.html` — the page (inline CSS, one canvas).
- `game/src/main.js` — game loop, quest chain, rendering, HUD, minimap.
- `game/src/world.js` — the island: biomes, paths, houses, NPCs, decor.
- `game/src/audio.js` — procedural WebAudio pad chords and sound effects.
- `main.ts` — hands `game/` and `screenshots/` in with a dossier
  (`MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `vendor/makefun-game.ts` — the make.fun game library, vendored as-is.

## License

MIT — see [LICENSE](LICENSE).
