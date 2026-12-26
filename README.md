# BotArena — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/tongsang199712-cyber/makefun-botarena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/tongsang199712-cyber/makefun-botarena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel
order by order, replay a loss from its seed, run a round-robin leaderboard, and
compare two versions of your own bot on identical tasks. Everything is driven by
one deterministic engine — the same seed and the same two bots always produce
exactly the same duel log, with the same hash.

## Open the app

No build step, no network requests, no dependencies. Serve `game/` with any
static HTTP server and open it in desktop Chrome:

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

## The duel rules (exactly as played)

- A duel is **30 delivery orders**. Each order needs **1–5 capacity units** and
  has a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity
  unit)**, **not above the price ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins** the order. On equal bids, **seat A has priority**
  (fixed, and shown in the app). An order with no valid bid **goes to nobody**.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same order sequence is **played twice with the seats swapped**, capacity
  reset to 24 each playing. The higher total score wins; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (both playings), with both bids, the
   winner, capacity left and running score visible. Seed and log hash on top.
2. **Replay** — open any finished duel from its seed and step through every
   order; each order says why it was won, lost, tied or went to nobody. Seed and
   duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots, 20 seeds per pair, both
   seat orders in every duel: wins, draws, losses, league points (3/1/0) and
   average score, computed live by the engine.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same 12 seeds each; per-opponent and overall difference,
   plus the list of orders where the result changed.
5. **Developer page** — the bot interface, and JSON export/import of a full duel
   log. Import re-runs the duel from its seed and verifies the stored hash.

## Built-in bots (deterministic)

- **Sprint v1** — bids cost + 1, wins volume until its capacity runs out.
- **Marge v1** — bids the ceiling, passes thin orders; few wins, big profit.
- **Taktik v1 / v2** — scarcity pricing (capacity left vs orders left); v2 adds
  a late-game capacity dump and passes thin early orders.
- **Zufall-fix v1** — seeded pseudo-random bids; chaotic, perfectly replayable.
- **Guard v1** — only bids when the ceiling clears cost by 10+, then mid-range.

## Bot interface

A bot is a plain JavaScript object (see `game/src/bots-and-bot-interface.js`):

```js
export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  decideBid(visibleState) {
    // visibleState: orderSize, priceCeiling, costPerUnit (3),
    // ownCapacityLeft, ordersLeft, ownScore, seat, seed, playing, orderIndex
    const cost = 3 * visibleState.orderSize;
    if (visibleState.priceCeiling <= cost) return null; // pass
    return cost + 2; // one hidden integer bid
  },
};
```

To add a bot: define it in `game/src/bots-and-bot-interface.js` and add it to
`BUILT_IN_BOTS`. It then appears in the Arena, leaderboard and comparisons.
Keep it deterministic — derive any randomness from `visibleState.seed` (as
Zufall-fix does) or replays will not reproduce.

## Duel log export / import

`game/src/duel-log-export-import.js`: `exportDuelLogJson(log)` serialises a full
duel (seed, bots, orders, both playings, totals, hash); `importDuelLogJson(text)`
parses it, re-runs the duel from the seed and reports whether the recomputed
hash matches — a tampered log fails verification.

## Layout

- `game/index.html` — page shell and styles (no external fonts or scripts)
- `game/src/duel-engine.js` — seeded RNG, order sequence, sealed-bid resolution, log hash
- `game/src/bots-and-bot-interface.js` — bot interface and the built-in bots
- `game/src/duel-log-export-import.js` — JSON export/import with hash verification
- `game/src/arena-ui.js` — the five screens, all engine-driven
- `main.ts` — hands `game/`, `screenshots/` and `dossier.json` to `/output`
- `serve.ts` — tiny static server for local play; `shots.json` — screenshot states

## License

MIT — see `LICENSE`. No third-party libraries are used.
