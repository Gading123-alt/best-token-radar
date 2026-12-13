# best-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot: every protocol that
records no token and is not a wrapped or staked product of a traded token is
ranked by an implied launch value calibrated on the snapshot itself — TVL
times the median market-cap/TVL multiple of same-category protocols whose
token already trades, adjusted for 7-day growth, years run without a token,
and chain spread. The dashboard is searchable, filterable and sortable, with
a detail view per protocol showing the model breakdown and a concrete farm
plan with budget and cadence. Protocols whose token already trades are shown
separately as the calibration set, never as farm targets.

## Run it

```sh
node main.ts --input /input/snapshot.json
```

Writes `board.json`, the `dashboard/` page with its data, `screenshots/` and
`dossier.json` to `/output` (or `$MAKEFUN_OUTPUT_DIR`).
