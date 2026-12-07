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
  pre-token protocol with the **radar-3** model, and writes `/output/board.json`,
  `/output/data.js`, `/output/dashboard/`, `/output/screenshots/` and
  `/output/dossier.json`.
- **Board: 246 rows** — all 40 watchlist protocols, every other rankable pre-token
  protocol below the $50M floor, and the pre-token protocols above the floor that the
  watchlist's own category/name rule would have kept.
- **Value model (radar-3):** `implied = size curve × category adjustment × launch odds × growth`,
  where the size curve is `exp(7.79 + 0.472 × ln(TVL))` fitted by OLS on the snapshot's
  live-token protocols, the category adjustment is the shrunk median log-residual of live
  protocols in the same category (weight n / (n + 3)), launch odds come from a Weibull
  hazard fitted to protocol age, and growth is the clamped 7-day TVL change. No protocol
  name is ever special-cased. The model is validated held-out before it is trusted:
  held-out log-RMSE 2.12 / 2.16 vs 2.43 / 2.47 for the flat-multiple model, walk-forward
  2.12 vs 2.54, hazard Brier 0.220 / 0.230 vs baseline 0.250 / 0.250.
- **Farm plans:** 10 concrete steps per protocol, derived from its category, chains, TVL
  and age — each with its cost and its time — plus a verdict (FARM / THIN / SKIP) from
  the protocol's own expected net value per hour: FARM 64, THIN 64, SKIP 118.
- **Dashboard:** a static page with no network — sortable and filterable board, detail
  view per protocol with the value math and live comparables, a live-token view, and the
  full methodology.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Then open `out/dashboard/index.html` in a browser (it reads `out/data.js`).

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots and dossier.
- `lib/model.ts` — the radar-3 model, the board builder and the farm plans.
- `vendor/makefun-board.ts` — the kit's dossier library.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the board, a protocol detail view and a filtered view.

## Disclaimer

Implied value is this entry's own claim from the sealed snapshot, never a prediction
that a token will launch, or when. A protocol on the board may still have a token its
DefiLlama record does not carry.
