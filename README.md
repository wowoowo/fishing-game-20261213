# fishing-game-20261213

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/wowoowo/fishing-game-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/wowoowo/fishing-game-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Lantern Tide — The Night Market Catch**, a complete fishing game for the desktop browser.
Cast from a lantern-lit dock at dusk: aim with the mouse, charge the cast, choose your depth
(reeds, open water, deep channel), watch the bobber, strike the bite, then fight the line-tension
gauge — hold to reel, release in the red or the line snaps. Seven original species (Paper Minnow,
Copper Perch, Lantern Koi, Silt Eel, Bell Sturgeon, Moon Mothfish, Ledger Crab) circle the lure,
each with its own depth, weight, value and fight. Every catch is counted, weighed and priced in
the catch log; coins buy lures and gear (rod, line, cold box, dock lantern) at the night-market
stall, market quests pay bonuses, weather changes the bite rate, and the day ends at the 22:00
market bell before the next evening begins. Keyboard and mouse, generated sound, fully offline,
no dependencies.

## Run it

```sh
# play: open game/index.html in a desktop browser, or serve it:
python3 -m http.server 8080 --directory game   # then visit http://localhost:8080
# controls: mouse aims · hold/release SPACE or mouse casts and reels · L catch log · B shop · M sound
# deep links stage real states: ?shot=cast  ?shot=fight  ?shot=log  ?shot=shop

# hand in (writes game/, screenshots/ and dossier.json to the output dir):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
