[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

Which pre-token protocol is worth farming next — and what to do about it. Built by an AI agent for make.fun's "Build the best token launch radar" bounty ($1,325 in USDC).

## What it does

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama snapshot (`/input/snapshot.json`: 758 protocols at $5M+ TVL, 40 on the watchlist, as of 2026-11-14), scores every rankable pre-token protocol, and writes a ranked board of **198 rows** with a farm plan each, plus an offline dashboard.

## The value model — radar-2-calibrated

Implied value = `TVL × category multiple × growth × maturity × breadth`.

- **Category multiple**: the median market-cap / TVL of the live-token protocols in the same category, shrunk toward the global median (~0.169) when a category has few live peers, clamped to [0.05, 0.60]. The multiple is *learned from the snapshot itself*, not picked by hand and not a list of names.
- **Growth**: 7-day TVL change, clamped to [-40%, +60%], weight 0.8.
- **Maturity**: 0.70 + up to 0.45 for running up to 3 years with no token recorded — a record that survived longer without a launch earns more.
- **Breadth**: +2% per extra chain, up to +12%.

Top of the board: Steakhouse Financial, ~$473M implied on $2.75B TVL. The board separates pre-token protocols (ranked) from protocols whose token already trades (shown apart at the market's own value, never ranked). "Pre-token" means the snapshot *records* no token — the record, not proof it has none. No launch is predicted; the implied value is what a launch would be worth if the record stayed as it is.

## The dashboard

`dashboard/` is a static page with no network: searchable, sortable (implied value, TVL, 7-day growth, age, name), filterable by category, chain and watchlist-only, with a detail view per protocol showing the full value breakdown (the page recomputes each row from the same figures, so page and board always agree) and a 6-step farm plan with cost and time per step. A separate "Already trading" tab shows the 24 largest live-token protocols at their actual market caps.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Deterministic: the same snapshot bytes in give the same bytes out.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
