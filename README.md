# best-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**PRE-TOKEN PULSE — No coin yet. That's the point.**

A token launch radar over the sealed DefiLlama snapshot: of 758 protocols tracked,
342 record no token and 416 already trade. The board ranks 214 pre-token protocols
(the full 40-protocol watchlist plus every credible candidate below the $50M floor)
by an implied value derived only from the snapshot's own figures:

`implied = TVL × category multiple × growth factor × age factor × chain factor`

where the category multiple is the median market-cap/TVL of tokenised peers in the
same category, computed live from the snapshot (thin categories shrink to the global
median and say so), growth is the clamped 7-day TVL change, age is how long the
protocol has run while recording no token, and chains reward distribution.
Protocols whose token already trades are excluded from the board and used only as
pricing peers; wrapped/staked/bridge/CEX products are excluded beyond the watchlist.

The dashboard is sortable and filterable (search, category, chain, watchlist-only,
S/A tier), and every protocol opens a detail view with its full valuation breakdown
and a concrete farm plan: what to do, position size, cost and duration, tailored by
category (curator vaults, lending, DEXs, CDPs, derivatives, RWA…).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
python3 -m http.server 8080 --directory out/dashboard
# open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
