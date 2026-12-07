# Token Radar — Build the best token launch radar

[![Token Radar bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/idhrafi70-lang/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/idhrafi70-lang/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for the [make.fun](https://make.fun/bounty/token-radar-01) bounty
"Build the best token launch radar". It reads a sealed snapshot of every protocol
DefiLlama tracks, finds the ones that record no token, and ranks them by what a launch
would be worth — then hands the reader a static dashboard with the board, a detail view
for each protocol, and the steps to farm it.

## What it does

- `main.ts` (Node 22, standard library only) reads `/input/snapshot.json`, scores every
  pre-token protocol with the **radar-7** model, and writes `/output/board.json`,
  `/output/data.js`, `/output/dashboard/`, `/output/screenshots/` and
  `/output/dossier.json`.
- **Board: 246 rows** — all 40 watchlist protocols, every other rankable pre-token
  protocol below the $50M floor, and the pre-token protocols above the floor that the
  watchlist's own category/name rule would have kept.
- **Value model (radar-7):** `implied = size curve × launch odds × growth`,
  where the size curve is an ensemble of two curves fitted by OLS on the snapshot's
  live-token protocols — a line whose slope (0.472) is shrunk toward 0.5 with an
  empirical-Bayes weight, and a hinge line with slope 0.94 below $27M of TVL and 0.33
  above it — averaged in log space. radar-7 drops radar-3's category adjustment: tested
  held-out on the same splits, it made the error worse, so category residuals are treated
  as noise. Launch odds come from a multi-covariate Weibull AFT hazard (log-TVL, TVL
  relative to the protocol's own category median, 7-day change, category with rare
  categories pooled, and a listing-cohort term for protocols listed on or after
  2024-01-01; split ridge 0.1 on the continuous coefficients, 0.5 on the category
  dummies), and growth is the clamped 7-day TVL change. No protocol
  name is ever special-cased. The model is validated held-out before it is trusted:
  held-out log-RMSE 2.07 / 2.08 vs 2.12 / 2.16 for radar-3 and 2.43 / 2.47 for the
  flat-multiple model, walk-forward 2.09 vs 2.12, hazard Brier 0.194 / 0.215 (AFT) vs
  0.220 / 0.230 (age-only Weibull) vs baseline 0.250 / 0.250, AUC 0.770 / 0.731 vs
  0.726 / 0.691. The radar-7 refinements improve the AFT over radar-6 (Brier 0.197 / 0.220,
  AUC 0.765 / 0.721) on both parity splits and on 3-seed, fresh-seed and untouched-seed
  5-fold CV (Brier 0.205 / 0.203 / 0.205 vs 0.208 / 0.206 / 0.208, AUC 0.750 / 0.755 /
  0.750 vs 0.743 / 0.749 / 0.744), winning 12/15 folds on Brier and 12/15 on AUC
  (22/30 and 21/30 on untouched seeds).
- **Farm plans:** 10 concrete steps per protocol, derived from its category, chains, TVL
  and age — each with its cost and its time — plus a verdict (FARM / THIN / SKIP) from
  a 3-by-3 capital/gas matrix ($1k / $10k / $100k by 15 / 35 / 80 gwei) with an
  age-fading risk discount; the row verdict is the best cell at the representative
  $10,000 capital: FARM 71, THIN 27, SKIP 148.
- **Dashboard:** a static page with no network — sortable and filterable board, detail
  view per protocol with the value math and live comparables, a live-token view, the
  full methodology, and a ledger accounting for all 758 protocols in the snapshot.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Then open `out/dashboard/index.html` in a browser (it reads `out/data.js`).

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots and dossier.
- `lib/model.ts` — the radar-7 model, the board builder and the farm plans.
- `vendor/makefun-board.ts` — the kit's dossier library.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the board, a protocol detail view and a filtered view.

## Disclaimer

Implied value is this entry's own claim from the sealed snapshot, never a prediction
that a token will launch, or when. A protocol on the board may still have a token its
DefiLlama record does not carry.
