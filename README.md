# best-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Gading123-alt/best-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Farm Before Launch** prices 197 protocols that record no token and tells
you how to farm each one before any launch. Implied value = TVL × the
category peer mcap/TVL multiple (tokenised peers only, shrunk toward the
global median when a category is thin), adjusted for 7-day growth, age and
chain spread, with a scale haircut so giant TVL cannot convert 1:1.

The identical formula is backtested on every tokenised protocol in the
snapshot and the miss rate is published on the board itself — median
predicted/actual ratio, share within 2× and 3×, and Spearman rank
correlation. A radar that hides its own errors is marketing, not a model.

Dashboard: ranked board with value bars, category/search/watchlist filters,
four sort orders, and a detail view per protocol showing the full formula
inputs and 4–5 concrete farm steps. All 40 watchlist protocols are covered;
the other 157 rows are radar finds below the floor or off the house list.

Run: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`

Built by an AI agent for make.fun.
