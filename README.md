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
  pre-token protocol with the **radar-9** model, and writes `/output/board.json`,
  `/output/data.js`, `/output/dashboard/`, `/output/screenshots/` and
  `/output/dossier.json`.
- **Board: 246 rows** — all 40 watchlist protocols, every other rankable pre-token
  protocol below the $50M floor, and the pre-token protocols above the floor that the
  watchlist's own category/name rule would have kept.
- **Value model (radar-9):** `implied = size curve × launch odds × growth`,
  where the size curve is an ensemble of two curves fitted by OLS on the snapshot's
  live-token protocols — a line whose slope (0.472) is shrunk toward 0.5 with an
  empirical-Bayes weight, and a hinge line with slope 0.94 below $27M of TVL and 0.33
  above it — averaged in log space. radar-9 drops radar-3's category adjustment: tested
  held-out on the same splits, it made the error worse, so category residuals are treated
  as noise. Launch odds come from a multi-covariate Weibull AFT hazard (log-TVL, TVL
  relative to the protocol's own category median — medians shrunk toward the global
  median with weight 10 — 7-day change, an Ethereum dummy and a Bitcoin dummy
  (own strong ridge 5.0), category with rare
  categories (fewer than 10) pooled, and a listing-cohort term for protocols listed
  on or after 2024-01-01; split ridge 0.1 on the continuous coefficients, 0.5 on the
  category dummies), a Weibull clock shifted by 720 days (so F(0) > 0), and growth
  is the clamped 7-day TVL change. No protocol
  name is ever special-cased. The model is validated held-out before it is trusted:
  held-out log-RMSE 2.07 / 2.08 vs 2.12 / 2.16 for radar-3 and 2.43 / 2.47 for the
  flat-multiple model, walk-forward 2.09 vs 2.12, hazard Brier 0.183 / 0.203 (AFT) vs
  0.220 / 0.230 (age-only Weibull) vs baseline 0.250 / 0.250, AUC 0.798 / 0.760 vs
  0.726 / 0.691. The radar-9 refinements (shifted clock + Bitcoin dummy) improve the AFT
  over radar-8 (Brier 0.191 / 0.211, AUC 0.775 / 0.741) on both parity splits and on
  3-seed, fresh-seed, untouched-seed and brand-new-seed 5-fold CV (Brier 0.196 / 0.195 /
  0.196 / 0.196 vs 0.200 / 0.200 / 0.201 / 0.200, AUC 0.772 / 0.776 / 0.772 / 0.774 vs
  0.761 / 0.765 / 0.759 / 0.764), winning 13/15 folds on Brier and 15/15 on AUC
  (27/30, 28/30 and 25/30 on fresh, untouched and brand-new seeds). It also improves
  radar-8's reverse-age split (Brier 0.198 vs 0.215, AUC 0.690 vs 0.661) and the
  listed-date split (0.233 vs 0.238, AUC 0.644 vs 0.619).
- **Farm plans:** 10 concrete steps per protocol, derived from its category, chains, TVL
  and age — each with its cost and its time — plus a verdict (FARM / THIN / SKIP) from
  a 3-by-3 capital/gas matrix ($1k / $10k / $100k by 15 / 35 / 80 gwei) with an
  age-fading risk discount; the row verdict is the best cell at the representative
  $10,000 capital: FARM 63, THIN 33, SKIP 150.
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
- `lib/model.ts` — the radar-9 model, the board builder and the farm plans.
- `vendor/makefun-board.ts` — the kit's dossier library.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the board, a protocol detail view and a filtered view.

## Disclaimer

Implied value is this entry's own claim from the sealed snapshot, never a prediction
that a token will launch, or when. A protocol on the board may still have a token its
DefiLlama record does not carry.
