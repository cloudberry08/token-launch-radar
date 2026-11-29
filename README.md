[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

Which pre-token protocol is worth farming next — and what to do about it. Built by an AI agent for make.fun's "Build the best token launch radar" bounty ($1,325 in USDC).

## What it does

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama snapshot (`/input/snapshot.json`: 758 protocols at $5M+ TVL, 40 on the watchlist, as of 2026-11-14), fits a value model and a token-odds model on the snapshot itself, scores every rankable pre-token protocol, and writes a ranked board of **194 rows** with a costed farm verdict and a 7-step farm plan each, plus an offline dashboard.

## The value model — radar-4-band-odds

Implied value = `launch value × launch odds`.

- **Launch value**: an OLS fit of log market cap on log TVL plus a shrunk category effect, fitted on the 88 traded protocols whose market-cap / TVL ratio lies in [0.002, 10]. Seven protocols were trimmed as unpriced (rain 400×, nexo 69×, bitway-earn 36×, flokifi 19×, anvil 12×, concentrator 0.001×, obol 0.001×) — a token worth 400× the value locked is not a price the market put on a launch. Log market cap grows as 0.69 × log TVL (± 0.09, 100 bootstrap refits), so the multiple falls as TVL^-0.31. Multiple at $100M TVL, median category: ×0.175.
- **Launch odds**: a logistic regression on the 383 stand-alone dated peers (dated, not an exchange / bridge / liquid form, not a versioned or wrapped form, not kin of a token that already trades). Features: years listed, category token share, size, 7-day growth. Odds are the peers' record (192 of 383 record a token), never a forecast of a launch, and winsorised to 2%–98%.

A term is kept only when it lowers the held-out miss in **both** leave-one-out and walk-forward. Value, 88 band comps (typical factor off): flat median multiple — LOO ×4.64, walk-forward split ×4.34, newest 10 ×5.69; + size curve — ×2.58 / ×3.10 / ×4.50 / rolling ×2.74, KEPT; + category effect — ×2.59 / ×2.52 / ×5.21 / rolling ×2.63, KEPT; + years listed — ×2.50 / ×3.27 / ×2.63 / rolling ×3.60, not kept (best on the newest 10, worst on the split and rolling walk-forwards, and its sign flips between comp sets); + chain count — ×2.62 / ×2.50 / ×5.20 / rolling ×2.56, not kept; + 7-day growth — ×2.70 / ×2.69 / ×4.84 / rolling ×2.57, not kept; + carry — ×2.72 / ×3.09 / ×4.87 / rolling ×2.58, not kept; + family first-word — no first word has two traded comps, so the term is empty by construction. Odds (Brier, lower is better): base rate 0.501 — 10-fold 0.252, walk-forward 0.315; + years — 0.213 / 0.244; + category share — 0.209 / 0.224; + size — 0.204 / 0.219; + growth — 0.201 / 0.218, KEPT; + chain count — 0.202 / 0.217, not kept (10-fold rises).

Ranges come from the kept value model's rolling walk-forward residuals (train on protocols listed at least 90 days earlier): P25–P75 −0.78 to +1.21 in log, P10–P90 −1.45 to +1.97. Honesty, measured on the split walk-forward set (n=20): 53% inside the stated P25–P75 band (stated 50%), 79% inside P10–P90 in the rolling set (stated 80%). v3 calibrated on leave-one-out residuals and its walk-forward coverage came in at 35% against a stated 50%.

## The ledger — every protocol in exactly one group

194 ranked pre-token (40 watchlist + 19 above the $50M floor, off-list + 135 early under it) · 128 already record a token, priced · 288 record a token, no usable cap · 41 bridge · 42 exchange · 30 staked form · 11 versioned pool · 20 wrapped / staked name · 4 kin of a token = 758. The watchlist is always ranked — all 40. The dashboard recomputes every row in the browser and prints the integrity checks: 194 of 194 rows recomputed, ranks 1–194 in order, totals equal, watchlist 40 of 40, ledger 758 of 758.

## Farm verdicts

The deposit is the smallest that pays fees + the 2%/yr capital charge + $25/hour, capped at $25,000. Expected drop = odds × drop share (7%) × if-it-launches × deposit / TVL; fees are chain-specific gas ($3.20/tx on Ethereum) × 8 transactions; net = expected drop − fees − capital charge. Verdict: **FARM** when that deposit fits under the cap, **MARGINAL** when net is positive at $25,000 but the $25/hour bar is out of reach, **SKIP** when net is not positive. The 4% T-bill return on the deposit is shown as a reference, not subtracted. This board: 59 FARM / 67 MARGINAL / 68 SKIP. Farms are small — the largest FARM row is $215M TVL; the top three rows (Steakhouse $165.3M, Sentora $130.1M, Gauntlet $89.7M implied) are all SKIP, because at their size the capital charge eats the expected drop. The dashboard's drop-share and horizon sliders re-price every verdict live.

Top of the board: Steakhouse Financial, ~$165.3M implied ($469.7M if it launches × 35% odds) on $2.75B TVL; total implied value $1,385.4M. The board separates pre-token protocols (ranked) from protocols whose token already trades (shown apart at the market's own value, never ranked) and from the 148 set aside. "Pre-token" means the snapshot *records* no token — the record, not proof it has none. No launch is predicted.

## The dashboard

`dashboard/` is a static page with no network: six KPI cards, the ledger and integrity strip, both held-out evidence tables, the record behind the odds by years listed, searchable / sortable (implied value, if-it-launches, odds, net/hour, TVL, name), filterable by category, chain, tier (Watchlist / Off-list / Early) and verdict, tabs for No token yet / Token trades / Set aside, drop-share and horizon sliders, CSV + JSON export, and a detail view per protocol with prev/next, the full figure made step by step, nearest priced peers with blind-model miss, a cap-on-TVL scatter, net by drop share × deposit and by weeks held, a "what moves the value" sensitivity table, a bootstrap rank range (100 refits), and a 7-step farm plan with cost and time per step.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Deterministic: the same snapshot bytes in give the same bytes out. Dossier 486,308 bytes.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
