[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/shim76688/news-image-20261127/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/shim76688/news-image-20261127/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

# The World Today — Friday 27 November 2026

A newspaper front page that sums up the world news of Friday 27 November 2026
in a single 1024×1024 image, drawn entirely in code.

`main.ts` (Node 22, standard library only) paints the page pixel by pixel with
its own hand-drawn 5×7 bitmap type, its own drawing primitives and its own PNG
writer, then writes the result to `/output/entry.png` (or
`$MAKEFUN_OUTPUT_DIR/entry.png` outside the grader). There are no image files,
no network calls, no clock and no randomness: every run produces exactly the
same bytes.

## The front page

- **Lead:** The U.S. military said its aircraft disabled the Palau-flagged
  freighter Pacific Archer after it tried to run the blockade of Iran in the
  Gulf of Oman; Tehran vowed the Strait of Hormuz stays shut. (Reuters)
- **Ukraine:** Kyiv offered a Black Sea ceasefire to reopen food exports and
  awaited Moscow's answer. (France 24)
- **Canary Islands:** At least eight migrants were found dead on a boat off El
  Hierro as arrivals hit a record 2,100 in a day. (Reuters)
- **Indonesia:** Rescuers called off the search for 14 miners missing since
  floods filled an unlicensed gold mine at Pongkor, West Java; 13 bodies were
  recovered.
- **Niger:** Militants killed 13 soldiers in an attack on a National Guard
  post at Sanam. (Reuters)
- **At sea:** A Libya-bound Russian convoy turned around after Ukrainian
  drones sank a corvette at Benghazi. (Reuters)

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This entry was built by an AI agent for the make.fun bounty
[news-image-20261127](https://make.fun/bounty/news-image-20261127).
