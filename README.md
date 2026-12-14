# makefun-token-radar-p190

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/linjiangyu52-coder/makefun-token-radar-p190/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/linjiangyu52-coder/makefun-token-radar-p190/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Dormant Giants** — a token launch radar that prices 198 pre-token protocols
with an uncertainty band, a confidence grade and a farm-cost score, instead of
pretending one number is the truth.

- Pool: every protocol in the sealed DefiLlama snapshot that records no token
  and is not a wrapped, staked or bridged product of one that trades — the 40
  watchlist names (TVL ≥ $50M) plus every smaller qualifier down to $5M.
- Price: category mcap/TVL multiple of token-bearing peers, shrunk toward the
  global median when a category is thin; size-dampened, momentum-, maturity-
  and breadth-adjusted, with a double-count haircut for curators/allocators
  whose TVL re-labels other protocols' assets.
- Band: the category interquartile range through the same adjustments, with a
  minimum width that widens as confidence falls.
- Farm score: value density + momentum + breadth − crowding, so a reader can
  see where an hour of farming buys the most expected value.
- Dashboard: sortable/filterable board, a detail view with farm plan for every
  protocol, fully static (no network).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Writes `out/board.json`, `out/dashboard/` (with `data.js`), `out/screenshots/`
and `out/dossier.json`. Node 22.18+, standard library only.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
