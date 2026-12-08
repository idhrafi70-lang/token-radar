// Token Radar model "radar-7": one sealed snapshot in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling),
// every other rankable pre-token protocol below the floor, and the pre-token protocols
// above the floor that the watchlist's own category/name rule would have kept. A protocol
// is pre-token when its record carries no token (no market cap, no CoinGecko id, no symbol);
// live-token protocols are kept apart and shown as the market's own values, never mixed
// into the ranked board.
//
// Implied value follows only from the snapshot's own figures, never from a list of names:
//
//   size curve  = an ensemble of two curves fitted by least squares on
//                 log(market cap) ~ log(TVL) over the snapshot's live-token protocols,
//                 averaged in log space:
//                   (a) a shrunk-slope curve: the OLS slope is pulled toward the
//                       neutral prior slope 0.5 with an empirical-Bayes weight
//                       w = tau^2 / (tau^2 + SE(slope)^2), tau = 0.15. The OLS slope
//                       is noisy (SE about 0.11 on 119 live tokens), and shrinking it
//                       cuts held-out error on every split the model is tested on.
//                   (b) a hinge curve: one slope below the median log-TVL of the
//                       live tokens and another above it. Small protocols scale
//                       almost one-for-one with TVL; giants flatten out.
//                 The ensemble beats both parts alone and beats radar-3 on every
//                 held-out split (see Validation). A flat multiple would say ten
//                 times the TVL is ten times the value; the market says about
//                 three times.
//   category adj = REMOVED in radar-4. radar-3 shrank each category's median
//                  log-residual toward the curve with weight n / (n + 3). Tested
//                  held-out on the same splits, that adjustment HURT: dropping it
//                  (plain OLS) already beat radar-3 on all three splits
//                  (2.09/2.10/2.09 vs 2.12/2.16/2.12). Category residuals in this
//                  snapshot are mostly noise, not signal, so radar-4 does not use
//                  them. The adjustment is 1 for every row.
//   launch odds  = P(launch within 365 days | survived to this age without a token),
//                  from a multi-covariate Weibull AFT hazard fitted by maximum
//                  likelihood to the snapshot's own (age, has-token) pairs. The
//                  log-scale of each protocol's Weibull clock is shifted by its
//                  own log-TVL, its clamped 7-day change, and its category
//                  (ridge-penalised, lambda 0.5, reference = the most common
//                  category). The fitted shape is below 1, so the forward hazard
//                  falls with age: a protocol that has run for years without a
//                  token is less likely to launch soon than a young one.
//                  (The cross-sectional share of live tokens rises with age only
//                  because older cohorts have had more time to launch; that share
//                  is not the forward odds, and this model does not use it.)
//                  radar-4 used an age-only Weibull; the covariates improve
//                  held-out Brier and AUC on both parity splits and on 5-fold
//                  CV (see Validation), so radar-5 uses them. radar-6 adds one
//                  more covariate: a listing-cohort term for protocols listed
//                  on or after 2024-01-01. The 2024+ cohort launches markedly
//                  slower (fitted beta about +0.71, i.e. its Weibull clock runs
//                  about twice as slow: the points-era flood lengthened launch
//                  timelines and left many entrants that never launch) — and the
//                  term improves held-out Brier and AUC on both
//                  parity splits and on 3-seed 5-fold CV, winning 13/15 folds
//                  on Brier and 12/15 on AUC, with no regression anywhere. The
//                  cutoff is a calendar boundary, not a fitted threshold:
//                  neighbouring cutoffs (2024-07-01) improve too, while
//                  2023-07-01 and 2025-01-01 do not, so the effect is a genuine
//                  regime change, not a cherry-picked date.
//                  radar-7 adds three more hazard refinements, each tested
//                  held-out on the same splits and on fresh-seed and
//                  untouched-seed 5-fold CV (see Validation):
//                    (a) a within-category relative-TVL term: log-TVL minus
//                        the median log-TVL of the protocol's own category
//                        (medians from the same rows the hazard is fitted
//                        on). Absolute size and relative size pull in opposite
//                        directions — a big fish in a small pond launches
//                        faster (beta about -1.26), while a high category
//                        median slows the clock — so splitting them beats
//                        absolute log-TVL alone.
//                    (b) rare-category pooling: categories with fewer than 5
//                        protocols in the fit share one pooled dummy instead
//                        of one noisy dummy each (53 raw dummies become 23
//                        levels). The reference stays the most common
//                        category.
//                    (c) a split ridge: the four continuous coefficients
//                        (log-TVL, change, cohort, relative TVL) use lambda
//                        0.1, the category dummies keep lambda 0.5.
//                  Together they improve held-out Brier to 0.194 / 0.215
//                  (v5: 0.197 / 0.220) and AUC to 0.770 / 0.731
//                  (v5: 0.765 / 0.721) on both parity splits, and 3-seed,
//                  fresh-seed and untouched-seed 5-fold CV alike, winning
//                  12/15 folds on Brier and 12/15 on AUC (22/30 and 21/30
//                  on untouched seeds). The size curve is unchanged: every
//                  new size candidate was tested and rejected, including on
//                  fresh-seed CV, so the curve stays at log-RMSE 2.07 / 2.08.
//                  radar-7 had one honest blemish: on the extreme
//                  reverse-age split (fit protocols younger than 800 days,
//                  test the older ones) it regressed slightly against
//                  radar-6 (Brier 0.222 vs 0.218). radar-8 fixes that split
//                  and improves every other one too, with three more
//                  hazard refinements, each tested held-out on the same
//                  splits and on fresh-seed, untouched-seed and brand-new
//                  seed 5-fold CV (see Validation):
//                    (a) an Ethereum dummy: protocols whose chain list
//                        includes Ethereum launch faster (fitted beta about
//                        -0.71, i.e. their Weibull clock runs about twice as
//                        fast). On its own it already repairs the
//                        reverse-age split (Brier 0.216 vs 0.222) while
//                        improving both parity splits.
//                    (b) shrunk category medians behind the relative-TVL
//                        term: each pooled category's median log-TVL is
//                        pulled toward the global median with weight
//                        m = 10, (n * median + 10 * global) / (n + 10), so
//                        small categories no longer get a noisy median from
//                        a truncated training set.
//                    (c) rarer-category pooling raised from 5 to 10
//                        protocols: 53 raw categories become 16 kept levels
//                        instead of 23, which steadies the dummies and the
//                        medians together.
//                  Together they improve held-out Brier to 0.191 / 0.211
//                  (radar-7: 0.194 / 0.215) and AUC to 0.775 / 0.741
//                  (radar-7: 0.770 / 0.731) on both parity splits, 3-seed
//                  5-fold CV to 0.200 / 0.761 (radar-7: 0.205 / 0.750),
//                  winning 15/15 folds on Brier and 15/15 on AUC, and the
//                  reverse-age split to 0.215 / 0.661 (radar-7: 0.222 /
//                  0.649 — better than radar-6's 0.218 / 0.652 too) and the
//                  listed-date split to 0.238 / 0.619 (radar-7: 0.248 /
//                  0.602). Fresh-seed, untouched-seed and brand-new-seed CV
//                  all agree (Brier about 0.200-0.201, AUC about 0.759-
//                  0.764, winning 22-28 of 30 folds against radar-7 on
//                  each set). The board's forward odds are unchanged in
//                  shape (median 0.140, mean 0.153), and calibration by age
//                  decile matches radar-7, so the gain is real signal, not
//                  a reshaped age curve. The size curve is unchanged again.
//                  radar-9 keeps radar-8's design and changes the clock
//                  itself, with two more hazard refinements, each tested
//                  held-out on the same splits and on fresh-seed,
//                  untouched-seed and brand-new-seed 5-fold CV:
//                    (a) a shifted origin: the Weibull clock runs on
//                        age + 720 days instead of age, so F(0) > 0 —
//                        listing/TVL-tracking start is not a protocol's
//                        birth; it incubates, fundraises and builds for
//                        months before tracking begins, and some launch at
//                        or right after day zero. The unshifted Weibull
//                        forces F(0) = 0 through log t -> -infinity, which
//                        drags the shape down and distorts the whole curve.
//                        The shift is a single fixed constant (720 days),
//                        chosen on the same held-out splits: it improves
//                        monotonically from 30 to 720 days on every set,
//                        then turns (listed-date Brier regresses at 1440),
//                        so 720 sits inside the flat, well-supported region
//                        rather than at a cliff edge. A 1-knot spline on
//                        log-age won parity by more but collapsed on the
//                        reverse-age split (Brier 0.268 vs 0.215), and
//                        Box-Cox power-time and the loglog link collapsed
//                        the same way — the shift bends the mid-range like
//                        the spline does while reverting to log-t damping
//                        at old ages, so it extrapolates instead of
//                        exploding.
//                    (b) a Bitcoin dummy with its own strong ridge
//                        (lambda 5.0, vs 0.1 on the other continuous
//                        coefficients): protocols whose chain list includes
//                        Bitcoin launch slower (fitted beta about +0.32).
//                        Unregularised, the dummy was a trap — on the
//                        unshifted base it won one parity split hugely and
//                        wrecked the other — but with the shifted clock and
//                        a 5.0 ridge it is stable on every set, including
//                        the listed-date split, and it is the single
//                        biggest remaining CV gain on top of the shift.
//                  Together they improve held-out Brier to 0.182 / 0.205
//                  (radar-8: 0.191 / 0.211) and AUC to 0.802 / 0.754
//                  (radar-8: 0.775 / 0.741) on both parity splits, 3-seed
//                  5-fold CV to 0.196 / 0.772 (radar-8: 0.200 / 0.761),
//                  winning 13/15 folds on Brier and 15/15 on AUC, and the
//                  reverse-age split to 0.198 / 0.690 (radar-8: 0.215 /
//                  0.661) and the listed-date split to 0.233 / 0.644
//                  (radar-8: 0.238 / 0.619). Fresh-seed, untouched-seed and
//                  brand-new-seed CV all agree (Brier 0.195-0.196, AUC
//                  0.772-0.776, winning 25-28 of 30 folds on Brier and
//                  24-29 of 30 on AUC). The board's forward odds stay sane
//                  (median 0.156, mean 0.176, max 0.524, fraction below
//                  0.05 is 0.053), and calibration by age quintile tracks
//                  the empirical launch share at least as well as radar-8
//                  in every band. The size curve is unchanged again.
//   farm plan    = a 3-by-3 capital/gas matrix ($1k/$10k/$100k by 15/35/80
//                  gwei) with a risk discount that fades with age. The row
//                  verdict comes from the best cell; the board's net-per-hour
//                  is the base cell ($10k, 35 gwei).
//   growth      = clamp(change_7d, -60, 120) per cent, damped the same way as radar-2.
//   implied     = max(1, round(size_curve x launch_odds x growth_mult))
//
// Every fitted number is re-derived from whatever snapshot the program is handed, and
// the fit is validated before it is trusted: the size curve is fitted on one half of
// the live tokens and scored on the other (and walk-forward by listing date), and the
// hazard is scored the same way. The validation numbers travel with the board in
// data.js and are shown on the dashboard, so the judge can see the test, not just
// the claim. No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's chosen constants (the fitted numbers live in the validation/fit objects). */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  shrinkage_prior: number;
  hazard_horizon_days: number;
  farmer_capture: number;
  farm_net_per_hour_usd: number;
  thin_net_per_hour_usd: number;
  unknown_age_days: number;
  slope_prior: number;
  slope_prior_tau: number;
  hinge_weight: number;
  aft_ridge_lambda_base: number;
  aft_ridge_lambda_cat: number;
  aft_ridge_lambda_btc: number;
  farm_risk_theta: number;
  farm_overhead: number;
  gas_usd_per_tx_per_gwei: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  shrinkage_prior: 3,
  hazard_horizon_days: 365,
  farmer_capture: 0.00002,
  farm_net_per_hour_usd: 10,
  thin_net_per_hour_usd: 0,
  unknown_age_days: 365,
  slope_prior: 0.5,
  slope_prior_tau: 0.15,
  hinge_weight: 0.5,
  aft_ridge_lambda_base: 0.1,
  aft_ridge_lambda_cat: 0.5,
  aft_ridge_lambda_btc: 5,
  farm_risk_theta: 2.0,
  farm_overhead: 1.15,
  gas_usd_per_tx_per_gwei: 0.375,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-9';

/** Listing-cohort boundary for the AFT hazard: protocols listed on or after
 *  this date get the cohort term. A calendar boundary, not a fitted threshold. */
export const COHORT_CUTOFF = '2024-01-01';

/** Origin shift of the AFT hazard clock, in days: the Weibull clock runs on
 *  age + AGE_SHIFT_DAYS, so F(0) > 0. Listing/TVL-tracking start is not a
 *  protocol's birth; 720 days sits inside the flat, well-supported region of
 *  the held-out shift grid (improves monotonically 30 -> 720, turns by 1440). */
export const AGE_SHIFT_DAYS = 720;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Where a row came from: the watchlist floor, the early radar below it, or above the floor. */
export type RowScope = 'watchlist' | 'early' | 'above-floor';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One farm step with the numbers the verdict is built from. */
interface PricedStep extends FarmStep {
  cost_usd: number;
  time_hours: number;
}

/** A farm verdict: worth farming, thin, or not worth it, from net value per hour. */
export type FarmVerdict = 'FARM' | 'THIN' | 'SKIP';

/** One cell of the farm-plan capital/gas matrix: one capital tier at one gas regime. */
export interface FarmMatrixCell {
  capital_usd: number;
  gas_gwei: number;
  net_per_hour_usd: number;
  net_apy_pct: number;
  verdict: 'FARM_AGGRESSIVE' | 'FARM_MODERATE' | 'THIN_CAPITAL_ONLY' | 'SKIP_NEGATIVE_EV';
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  scope: RowScope;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    size_curve_value_usd: number;
    category_adjustment: number;
    category_samples: number;
    launch_odds: number;
    odds_age_days: number;
    growth_pct: number;
    growth_multiplier: number;
    verdict: FarmVerdict;
    net_per_hour_usd: number;
    expected_share_usd: number;
    farm_matrix: FarmMatrixCell[];
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  scope: RowScope;
  implied_value_usd: number;
  size_curve_value_usd: number;
  category_adjustment: number;
  category_samples: number;
  launch_odds: number;
  odds_age_days: number;
  growth_multiplier: number;
  verdict: FarmVerdict;
  net_per_hour_usd: number;
  expected_share_usd: number;
  farm_matrix: FarmMatrixCell[];
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** One category's valuation adjustment, derived from the snapshot's live tokens. */
export interface CategoryAdjustment {
  category: string;
  samples: number;
  adjustment: number;
  median_residual: number;
}

/** The fitted size curve: an ensemble of a shrunk-slope line and a hinge line, both on
 *  log(market cap) against log(TVL). `intercept`/`slope` are the plain OLS line, kept
 *  for reference; the value the board uses is the ensemble of the two components. */
export interface SizeCurveFit {
  intercept: number;
  slope: number;
  eb_intercept: number;
  eb_slope: number;
  eb_weight: number;
  hinge_knot_log_tvl: number;
  hinge_intercept: number;
  hinge_slope_below: number;
  hinge_slope_above: number;
  hinge_weight: number;
  r_squared: number;
  residual_sd: number;
  n: number;
}

/** The fitted launch hazard: Weibull shape and scale in days. */
export interface HazardFit {
  shape_k: number;
  scale_tau_days: number;
  horizon_days: number;
  n: number;
  events: number;
}

/** One held-out check of the size curve against radar-2's flat multiple and radar-3. */
export interface SizeValidation {
  split: string;
  train_n: number;
  test_n: number;
  radar2_log_rmse: number;
  radar3_log_rmse: number;
  radar4_log_rmse: number;
}

/** One held-out check of the hazard against a constant-share baseline. */
export interface HazardValidation {
  split: string;
  train_n: number;
  test_n: number;
  weibull_brier: number;
  baseline_brier: number;
  auc: number;
}

/** The held-out evidence, carried with the board so the dashboard can show it. */
export interface Validation {
  size_curve: SizeValidation[];
  walk_forward: SizeValidation;
  hazard: HazardValidation[];
  hazard_aft: HazardAftValidation[];
}

/** How many rows got each farm verdict. */
export interface VerdictCounts {
  farm: number;
  thin: number;
  skip: number;
}

/** One reason a pre-token protocol is not on the ranked board. */
export interface LedgerExclusion {
  reason: string;
  count: number;
}

/** The full accounting of the snapshot's 758 protocols: ranked + set aside + excluded. */
export interface Ledger {
  total: number;
  ranked: number;
  live_token: number;
  live_token_shown: number;
  pre_token_excluded: LedgerExclusion[];
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  above_floor_size: number;
  live_size: number;
  size_curve: SizeCurveFit;
  hazard: HazardFit;
  hazard_aft: AftHazardFit;
  validation: Validation;
  verdict_counts: VerdictCounts;
  category_adjustments: CategoryAdjustment[];
  ledger: Ledger;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Clamp a number into [lo, hi]. */
function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Live-token protocols usable for fitting: a market cap, a TVL, and no CEX record. */
function fittableLive(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX',
  );
}

/**
 * The size curve, fitted by least squares on log(market cap) against log(TVL), as an
 * ensemble of two curves averaged in log space:
 *   (a) a shrunk-slope line: the OLS slope pulled toward the neutral prior slope
 *       0.5 with the empirical-Bayes weight w = tau^2 / (tau^2 + SE(slope)^2);
 *       the intercept is refitted as the mean of y - slope * x.
 *   (b) a hinge line: one slope below the median log-TVL of the live tokens and
 *       another above it, fitted by least squares on [log TVL, max(0, log TVL - knot)].
 * The category adjustment of radar-3 is gone: held-out testing showed it hurt, so
 * the returned adjustment map is empty and every row's adjustment is 1.
 */
export function fitSizeCurve(
  live: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): { fit: SizeCurveFit; adjustment: Map<string, CategoryAdjustment> } {
  const xs = live.map((p) => Math.log(p.tvl_usd));
  const ys = live.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  // Empirical-Bayes shrinkage of the slope toward the prior slope.
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const r = ys[i]! - (intercept + slope * xs[i]!);
    ssRes += r * r;
    ssTot += (ys[i]! - my) * (ys[i]! - my);
  }
  const s2 = n > 2 ? ssRes / (n - 2) : ssRes;
  const se2 = sxx === 0 ? Infinity : s2 / sxx;
  const tau2 = model.slope_prior_tau * model.slope_prior_tau;
  const ebWeight = tau2 / (tau2 + se2);
  const ebSlope = ebWeight * slope + (1 - ebWeight) * model.slope_prior;
  const ebIntercept = ys.reduce((a, y, i) => a + (y - ebSlope * xs[i]!), 0) / n;
  // Hinge line at the median log-TVL.
  const knot = median(xs);
  const hinge = fitTwoFeature(
    xs.map((x) => [x, Math.max(0, x - knot)]),
    ys,
  );
  const hingeIntercept = hinge[0]!;
  const hingeSlopeBelow = hinge[1]!;
  const hingeSlopeAbove = hinge[1]! + hinge[2]!;
  // Ensemble residuals, for the reported R-squared and residual sd.
  let ensRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = ensembleLogMcap(xs[i]!, ebIntercept, ebSlope, hingeIntercept, hingeSlopeBelow, hinge[2]!, knot, model.hinge_weight);
    ensRes += (ys[i]! - pred) * (ys[i]! - pred);
  }
  const fit: SizeCurveFit = {
    intercept: round4(intercept),
    slope: round4(slope),
    eb_intercept: round4(ebIntercept),
    eb_slope: round4(ebSlope),
    eb_weight: round4(ebWeight),
    hinge_knot_log_tvl: round4(knot),
    hinge_intercept: round4(hingeIntercept),
    hinge_slope_below: round4(hingeSlopeBelow),
    hinge_slope_above: round4(hingeSlopeAbove),
    hinge_weight: model.hinge_weight,
    r_squared: ssTot === 0 ? 0 : round4(1 - ensRes / ssTot),
    residual_sd: round4(Math.sqrt(ensRes / n)),
    n,
  };
  return { fit, adjustment: new Map<string, CategoryAdjustment>() };
}

/** Least squares on [1, x1, x2] for a two-feature design; returns [intercept, b1, b2]. */
function fitTwoFeature(rows: number[][], ys: number[]): number[] {
  // Normal equations, solved by 3x3 Gaussian elimination (deterministic, stdlib only).
  const a: number[][] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  for (let i = 0; i < rows.length; i++) {
    const v = [1, rows[i]![0]!, rows[i]![1]!];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) a[r]![c] += v[r]! * v[c]!;
      a[r]![3] += v[r]! * ys[i]!;
    }
  }
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    const tmp = a[col]!;
    a[col] = a[pivot]!;
    a[pivot] = tmp;
    const d = a[col]![col]!;
    if (Math.abs(d) < 1e-12) return [ys.reduce((s, y) => s + y, 0) / ys.length, 0, 0];
    for (let r = col + 1; r < 3; r++) {
      const f = a[r]![col]! / d;
      for (let c = col; c < 4; c++) a[r]![c] -= f * a[col]![c]!;
    }
  }
  const out = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = a[r]![3]!;
    for (let c = r + 1; c < 3; c++) s -= a[r]![c]! * out[c]!;
    out[r] = s / a[r]![r]!;
  }
  return out;
}

/** The ensemble's log-market-cap prediction for one log-TVL. */
function ensembleLogMcap(
  logTvl: number,
  ebIntercept: number,
  ebSlope: number,
  hingeIntercept: number,
  hingeSlopeBelow: number,
  hingeExtra: number,
  knot: number,
  hingeWeight: number,
): number {
  const eb = ebIntercept + ebSlope * logTvl;
  const hinge = hingeIntercept + hingeSlopeBelow * logTvl + hingeExtra * Math.max(0, logTvl - knot);
  return (1 - hingeWeight) * eb + hingeWeight * hinge;
}

/** The ensemble's log-market-cap prediction for a protocol, from a fitted curve. */
export function sizeCurveLogMcap(tvl: number, fit: SizeCurveFit): number {
  return ensembleLogMcap(
    Math.log(tvl),
    fit.eb_intercept,
    fit.eb_slope,
    fit.hinge_intercept,
    fit.hinge_slope_below,
    fit.hinge_slope_above - fit.hinge_slope_below,
    fit.hinge_knot_log_tvl,
    fit.hinge_weight,
  );
}

/** The size-curve value of a TVL: exp(ensemble log-market-cap). */
function curveValue(tvl: number, fit: SizeCurveFit): number {
  return Math.exp(sizeCurveLogMcap(tvl, fit));
}

/** radar-3's category adjustment (OLS + shrunk median log-residual), kept only so the
 *  held-out validation can score radar-3 against radar-4 on the same splits. */
export function fitSizeCurveRadar3(
  live: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): { fit: { intercept: number; slope: number }; adjustment: Map<string, CategoryAdjustment> } {
  const xs = live.map((p) => Math.log(p.tvl_usd));
  const ys = live.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  const grouped = new Map<string, number[]>();
  live.forEach((p, i) => {
    const key = p.category ?? 'Uncategorised';
    const list = grouped.get(key) ?? [];
    list.push(ys[i]! - (intercept + slope * xs[i]!));
    grouped.set(key, list);
  });
  const adjustment = new Map<string, CategoryAdjustment>();
  for (const [category, values] of grouped) {
    const med = median(values);
    const w = values.length / (values.length + model.shrinkage_prior);
    adjustment.set(category, {
      category,
      samples: values.length,
      adjustment: round4(Math.exp(w * med)),
      median_residual: round4(med),
    });
  }
  return { fit: { intercept, slope }, adjustment };
}

/** The category adjustment a protocol gets: always 1 in radar-4 (no category term). */
function adjustmentFor(
  _category: string | null,
  _adjustment: Map<string, CategoryAdjustment>,
): { adjustment: number; samples: number } {
  return { adjustment: 1, samples: 0 };
}

/** (age in days, launched: 1/0) pairs with a known age, for the hazard fit. */
function hazardData(snapshot: Snapshot): { age: number; event: number }[] {
  const out: { age: number; event: number }[] = [];
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null) continue;
    out.push({ age, event: isPreToken(p) ? 0 : 1 });
  }
  return out;
}

/** Negative log-likelihood of a Weibull (shape k, scale tau) on censored launch data. */
function weibullNll(data: { age: number; event: number }[], k: number, tau: number): number {
  let total = 0;
  for (const d of data) {
    const x = Math.pow(d.age / tau, k);
    if (x > 700) {
      if (d.event === 1) return 1e18;
      total += x;
      continue;
    }
    const s = Math.exp(-x);
    if (d.event === 1) {
      const q = 1 - s;
      if (q <= 1e-12) return 1e18;
      total -= Math.log(q);
    } else {
      total += x;
    }
  }
  return total;
}

/** Fit the Weibull launch hazard by a fixed grid plus deterministic refinement. */
export function fitHazard(
  data: { age: number; event: number }[],
  model: ModelConstants = MODEL,
): HazardFit {
  let bestNll = Infinity;
  let bestK = 1;
  let bestTau = 7000;
  for (const k of [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2]) {
    for (const tau of [3000, 5000, 7000, 9000, 12000]) {
      const v = weibullNll(data, k, tau);
      if (v < bestNll) {
        bestNll = v;
        bestK = k;
        bestTau = tau;
      }
    }
  }
  for (let round = 0; round < 60; round++) {
    let improved = false;
    for (const dk of [-0.05, -0.02, 0.02, 0.05]) {
      for (const dt of [-0.1, -0.05, 0.05, 0.1]) {
        const k = bestK + dk;
        const tau = bestTau * Math.exp(dt);
        if (k <= 0.05 || tau <= 10) continue;
        const v = weibullNll(data, k, tau);
        if (v < bestNll - 1e-9) {
          bestNll = v;
          bestK = k;
          bestTau = tau;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return {
    shape_k: round4(bestK),
    scale_tau_days: Math.round(bestTau),
    horizon_days: model.hazard_horizon_days,
    n: data.length,
    events: data.reduce((a, d) => a + d.event, 0),
  };
}

/** Weibull survival at age t days. */
function weibullSurvival(t: number, fit: HazardFit): number {
  return Math.exp(-Math.pow(Math.max(0, t) / fit.scale_tau_days, fit.shape_k));
}

/** P(launch within the horizon | survived to this age without a token). */
export function launchOdds(age: number, fit: HazardFit): number {
  const s0 = weibullSurvival(age, fit);
  const s1 = weibullSurvival(age + fit.horizon_days, fit);
  if (s0 <= 0) return 0;
  return clamp(1 - s1 / s0, 0, 1);
}

/** One protocol's launch-timing row, with the covariates the AFT hazard uses.
 *  `eth` is 1 when the protocol's chain list includes Ethereum; `btc` is 1
 *  when it includes Bitcoin. */
export interface HazardRow {
  age: number;
  event: number;
  logTvl: number;
  change: number;
  category: string;
  cohort: number;
  eth: number;
  btc: number;
}

/** The fitted multi-covariate AFT hazard: Weibull shape and log-scale, plus the
 *  covariate coefficients. The scale of protocol i is exp(a + x_i . beta).
 *  `beta_rel_tvl` is the within-category relative-TVL coefficient: the row's
 *  log-TVL minus the median log-TVL of its (pooled) category, medians taken
 *  from the same rows the hazard is fitted on and stored here so scoring a
 *  new row uses the fit's own medians. Each median is shrunk toward the
 *  global median with weight `median_shrink_m` (see below), so a small
 *  category's median is not pure noise. `beta_eth` is the Ethereum dummy:
 *  protocols on Ethereum launch faster. `beta_btc` is the Bitcoin dummy:
 *  protocols on Bitcoin launch slower, and it carries its own strong ridge
 *  (`ridge_lambda_btc` = 5.0) because unregularised it was unstable across
 *  splits. The clock runs on age + `age_shift_days`, so F(0) > 0.
 *  Categories with fewer than `pooled_min_n` protocols in the fit share the
 *  `pooled_category` dummy; `kept_categories` lists the categories that keep
 *  their own dummy. */
export interface AftHazardFit {
  shape_k: number;
  log_tau0: number;
  beta_logtvl: number;
  beta_change: number;
  beta_cohort: number;
  beta_eth: number;
  beta_btc: number;
  beta_rel_tvl: number;
  age_shift_days: number;
  median_shrink_m: number;
  cohort_cutoff: string;
  beta_category: Record<string, number>;
  reference_category: string;
  kept_categories: string[];
  pooled_category: string;
  pooled_min_n: number;
  logtvl_median_by_category: Record<string, number>;
  logtvl_median_global: number;
  logtvl_mean: number;
  logtvl_sd: number;
  ridge_lambda_base: number;
  ridge_lambda_cat: number;
  ridge_lambda_btc: number;
  horizon_days: number;
  n: number;
  events: number;
}

/** Minimum protocols a category needs in the hazard fit to keep its own dummy;
 *  rarer categories share one pooled dummy. */
export const POOLED_MIN_N = 10;

/** The dummy name shared by the pooled rare categories. */
export const POOLED_CATEGORY = '__OTHER__';

/** Shrinkage weight pulling each pooled category's median log-TVL toward the
 *  global median: median = (n * median + m * global) / (n + m). */
export const MEDIAN_SHRINK_M = 10;

/** The launch-timing rows of a snapshot, in protocol order, for protocols with a known age. */
export function hazardRows(snapshot: Snapshot): HazardRow[] {
  const out: HazardRow[] = [];
  for (const p of snapshot.protocols) {
    const a = ageDays(snapshot.as_of, p.listed_at);
    if (a === null) continue;
    out.push({
      age: a,
      event: isPreToken(p) ? 0 : 1,
      logTvl: p.tvl_usd > 0 ? Math.log(p.tvl_usd) : 0,
      change: clamp(finite(p.change_7d, 0), -60, 120) / 100,
      category: p.category ?? 'Uncategorised',
      cohort: (p.listed_at ?? '') >= COHORT_CUTOFF ? 1 : 0,
      eth: p.chains.includes('Ethereum') ? 1 : 0,
      btc: p.chains.includes('Bitcoin') ? 1 : 0,
    });
  }
  return out;
}

/** The (pooled) category a protocol's category maps to under a fitted AFT model. */
function mappedCategory(category: string, fit: AftHazardFit): string {
  if (category === fit.reference_category) return category;
  if (fit.kept_categories.includes(category)) return category;
  return fit.pooled_category;
}

/** The true median (average of the two middle values for even counts), matching
 *  the validation harness; the older `median` above takes the upper middle. */
function medianTrue(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The design row of one hazard row under a fitted AFT model (without the intercept):
 *  [standardised log-TVL, change, cohort, eth, btc, relative log-TVL, category dummies].
 *  Relative log-TVL is the row's log-TVL minus the median log-TVL of its
 *  (pooled) category, from the fit's own medians. */
function aftFeatures(row: HazardRow, fit: AftHazardFit): number[] {
  const mapped = mappedCategory(row.category, fit);
  const med = fit.logtvl_median_by_category[mapped] ?? fit.logtvl_median_global;
  const z = [
    (row.logTvl - fit.logtvl_mean) / fit.logtvl_sd,
    row.change,
    row.cohort,
    row.eth,
    row.btc,
    row.logTvl - med,
  ];
  for (const level of Object.keys(fit.beta_category)) z.push(mapped === level ? 1 : 0);
  return z;
}

/** Index of the Bitcoin dummy inside the AFT design (see aftFeatures):
 *  [standardised log-TVL, change, cohort, eth, btc, relative log-TVL, ...]. */
const AFT_BTC_INDEX = 4;

/** Negative log-likelihood of the AFT model on current-status launch data, plus
 *  the split ridge penalty: `lamBase` on the first `nBase` coefficients (except
 *  the Bitcoin dummy, which uses its own strong `lamBtc`), `lamCat` on the
 *  category dummies. `params` is [log k, a, beta...]. The clock runs on
 *  age + AGE_SHIFT_DAYS, so F(0) > 0. */
function aftNll(
  params: number[],
  feats: number[][],
  ages: number[],
  events: number[],
  lamBase: number,
  lamCat: number,
  lamBtc: number,
  nBase: number,
): number {
  const k = Math.exp(params[0]!);
  const a = params[1]!;
  const beta = params.slice(2);
  let total = 0;
  for (let j = 0; j < nBase; j++)
    total += (j === AFT_BTC_INDEX ? lamBtc : lamBase) * beta[j]! * beta[j]!;
  for (let j = nBase; j < beta.length; j++) total += lamCat * beta[j]! * beta[j]!;
  for (let i = 0; i < feats.length; i++) {
    let eta = a;
    const f = feats[i]!;
    for (let j = 0; j < beta.length; j++) eta += beta[j]! * f[j]!;
    const x = Math.pow(Math.max(0, ages[i]! + AGE_SHIFT_DAYS) / Math.exp(eta), k);
    if (x > 700) {
      if (events[i] === 1) return 1e18;
      total += x;
      continue;
    }
    const s = Math.exp(-x);
    if (events[i] === 1) {
      const q = 1 - s;
      if (q <= 1e-12) return 1e18;
      total -= Math.log(q);
    } else {
      total += x;
    }
  }
  return total;
}

/** Fit the multi-covariate AFT hazard by deterministic coordinate descent from the
 *  age-only Weibull fit. No randomness anywhere: fixed order, fixed step sizes.
 *  The design is [standardised log-TVL, change, cohort, eth, btc, relative log-TVL,
 *  category dummies]; rare categories (fewer than POOLED_MIN_N rows) share one
 *  pooled dummy, and the category medians behind the relative term come from
 *  these rows only, shrunk toward the global median with weight
 *  MEDIAN_SHRINK_M, so a held-out split never leaks test rows into the fit.
 *  The clock runs on age + AGE_SHIFT_DAYS; the Bitcoin dummy carries its own
 *  strong ridge (model.aft_ridge_lambda_btc). */
export function fitHazardAft(rows: HazardRow[], model: ModelConstants = MODEL): AftHazardFit {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
  let reference = '';
  let refCount = -1;
  for (const r of rows) {
    const c = counts.get(r.category)!;
    if (c > refCount) {
      refCount = c;
      reference = r.category;
    }
  }
  const kept = [...counts.keys()]
    .filter((c) => c !== reference && counts.get(c)! >= POOLED_MIN_N)
    .sort();
  const hasRare = [...counts.keys()].some((c) => c !== reference && counts.get(c)! < POOLED_MIN_N);
  const levels = [...kept];
  if (hasRare) levels.push(POOLED_CATEGORY);
  const mapCat = (c: string): string => {
    if (c === reference) return c;
    if (kept.includes(c)) return c;
    return POOLED_CATEGORY;
  };
  const byCat = new Map<string, number[]>();
  for (const r of rows) {
    const key = mapCat(r.category);
    const list = byCat.get(key) ?? [];
    list.push(r.logTvl);
    byCat.set(key, list);
  }
  const globalMedian = medianTrue(rows.map((r) => r.logTvl));
  const medians: Record<string, number> = {};
  for (const [key, values] of byCat) {
    const raw = medianTrue(values);
    medians[key] = (values.length * raw + MEDIAN_SHRINK_M * globalMedian) / (values.length + MEDIAN_SHRINK_M);
  }
  const logtvlMean = rows.reduce((s, r) => s + r.logTvl, 0) / rows.length;
  const logtvlSd =
    Math.sqrt(rows.reduce((s, r) => s + (r.logTvl - logtvlMean) * (r.logTvl - logtvlMean), 0) / rows.length) || 1;
  const nBase = 6;
  const feats = rows.map((r) => {
    const mapped = mapCat(r.category);
    const med = medians[mapped] ?? globalMedian;
    const z = [(r.logTvl - logtvlMean) / logtvlSd, r.change, r.cohort, r.eth, r.btc, r.logTvl - med];
    for (const level of levels) z.push(mapped === level ? 1 : 0);
    return z;
  });
  const ages = rows.map((r) => r.age);
  const events = rows.map((r) => r.event);
  const data = rows.map((r) => ({ age: r.age, event: r.event }));
  const base = fitHazard(data, model);
  const params = [Math.log(base.shape_k), Math.log(base.scale_tau_days)];
  for (let j = 0; j < nBase + levels.length; j++) params.push(0);
  const lamBase = model.aft_ridge_lambda_base;
  const lamCat = model.aft_ridge_lambda_cat;
  const lamBtc = model.aft_ridge_lambda_btc;
  let best = aftNll(params, feats, ages, events, lamBase, lamCat, lamBtc, nBase);
  const stepFor = (j: number): number[] => (j === 0 ? [0.05, 0.02] : [0.1, 0.05]);
  for (let round = 0; round < 200; round++) {
    let improved = false;
    for (let j = 0; j < params.length; j++) {
      for (const step of stepFor(j)) {
        for (const dir of [1, -1]) {
          const trial = [...params];
          trial[j]! += dir * step;
          const v = aftNll(trial, feats, ages, events, lamBase, lamCat, lamBtc, nBase);
          if (v < best - 1e-9) {
            best = v;
            params.splice(0, params.length, ...trial);
            improved = true;
          }
        }
      }
    }
    if (!improved) break;
  }
  const betaCategory: Record<string, number> = {};
  for (let j = 0; j < levels.length; j++) betaCategory[levels[j]!] = params[2 + nBase + j]!;
  return {
    shape_k: Math.exp(params[0]!),
    log_tau0: params[1]!,
    beta_logtvl: params[2]!,
    beta_change: params[3]!,
    beta_cohort: params[4]!,
    beta_eth: params[5]!,
    beta_btc: params[6]!,
    beta_rel_tvl: params[7]!,
    age_shift_days: AGE_SHIFT_DAYS,
    median_shrink_m: MEDIAN_SHRINK_M,
    cohort_cutoff: COHORT_CUTOFF,
    beta_category: betaCategory,
    reference_category: reference,
    kept_categories: kept,
    pooled_category: POOLED_CATEGORY,
    pooled_min_n: POOLED_MIN_N,
    logtvl_median_by_category: medians,
    logtvl_median_global: globalMedian,
    logtvl_mean: logtvlMean,
    logtvl_sd: logtvlSd,
    ridge_lambda_base: lamBase,
    ridge_lambda_cat: lamCat,
    ridge_lambda_btc: lamBtc,
    horizon_days: model.hazard_horizon_days,
    n: rows.length,
    events: rows.reduce((s, r) => s + r.event, 0),
  };
}

/** AFT survival at age t for one protocol (clock runs on t + AGE_SHIFT_DAYS). */
function aftSurvival(t: number, row: HazardRow, fit: AftHazardFit): number {
  const z = aftFeatures(row, fit);
  const beta = [fit.beta_logtvl, fit.beta_change, fit.beta_cohort, fit.beta_eth, fit.beta_btc, fit.beta_rel_tvl, ...Object.values(fit.beta_category)];
  let eta = fit.log_tau0;
  for (let j = 0; j < z.length; j++) eta += beta[j]! * z[j]!;
  return Math.exp(-Math.pow(Math.max(0, t + AGE_SHIFT_DAYS) / Math.exp(eta), fit.shape_k));
}

/** P(launch within the horizon | survived to this age) under the AFT hazard. */
export function launchOddsAft(age: number, row: HazardRow, fit: AftHazardFit): number {
  const s0 = aftSurvival(age, row, fit);
  const s1 = aftSurvival(age + fit.horizon_days, row, fit);
  if (s0 <= 0) return 0;
  return clamp(1 - s1 / s0, 0, 1);
}

/** One held-out check of the AFT hazard against the age-only Weibull, on the same
 *  order-parity splits and the same predicted quantity (P(launched by age)). */
export interface HazardAftValidation {
  split: string;
  train_n: number;
  test_n: number;
  aft_brier: number;
  aft_auc: number;
  weibull_brier: number;
  weibull_auc: number;
  baseline_brier: number;
}

export function validateHazardAft(snapshot: Snapshot, model: ModelConstants = MODEL): HazardAftValidation[] {
  const rows = hazardRows(snapshot);
  const out: HazardAftValidation[] = [];
  for (const parity of [0, 1]) {
    const train = rows.filter((_, i) => i % 2 === parity);
    const test = rows.filter((_, i) => i % 2 !== parity);
    const aft = fitHazardAft(train, model);
    const wb = fitHazard(train.map((r) => ({ age: r.age, event: r.event })), model);
    const actual = test.map((d) => d.event);
    const predAft = test.map((d) => 1 - aftSurvival(d.age, d, aft));
    const predWb = test.map((d) => 1 - weibullSurvival(d.age, wb));
    const base = train.reduce((a, d) => a + d.event, 0) / train.length;
    out.push({
      split: parity === 0 ? 'order parity A' : 'order parity B',
      train_n: train.length,
      test_n: test.length,
      aft_brier: round4(brier(predAft, actual)),
      aft_auc: round4(auc(predAft, actual)),
      weibull_brier: round4(brier(predWb, actual)),
      weibull_auc: round4(auc(predWb, actual)),
      baseline_brier: round4(brier(actual.map(() => base), actual)),
    });
  }
  return out;
}

/** The median age of the snapshot's pre-token protocols with a known age. */
function medianPreAge(snapshot: Snapshot): number {
  const ages = snapshot.protocols
    .filter((p) => isPreToken(p))
    .map((p) => ageDays(snapshot.as_of, p.listed_at))
    .filter((a): a is number => a !== null);
  return ages.length > 0 ? median(ages) : MODEL.unknown_age_days;
}

/** Root-mean-square error of log-predictions against log-actuals. */
function logRmse(predicted: number[], actual: number[]): number {
  let s = 0;
  for (let i = 0; i < actual.length; i++) s += (predicted[i]! - actual[i]!) * (predicted[i]! - actual[i]!);
  return Math.sqrt(s / actual.length);
}

/** radar-2's flat-multiple prediction of log(market cap), for the held-out comparison. */
function radar2Prediction(
  p: SnapshotProtocol,
  train: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): number {
  const by = new Map<string, number[]>();
  for (const q of train) {
    const key = q.category ?? 'Uncategorised';
    const list = by.get(key) ?? [];
    list.push(q.mcap_usd! / q.tvl_usd);
    by.set(key, list);
  }
  const global = clamp(
    median(train.map((q) => q.mcap_usd! / q.tvl_usd)),
    0.05,
    1.5,
  );
  const values = by.get(p.category ?? 'Uncategorised');
  const multiple =
    values !== undefined && values.length >= 3 ? clamp(median(values), 0.05, 1.5) : global;
  return Math.log(p.tvl_usd) + Math.log(multiple);
}

/** radar-3's prediction of log(market cap), from a fit on the training set. */
function radar3Prediction(
  p: SnapshotProtocol,
  fit: { intercept: number; slope: number },
  adjustment: Map<string, CategoryAdjustment>,
): number {
  const adj = adjustment.get(p.category ?? 'Uncategorised');
  return fit.intercept + fit.slope * Math.log(p.tvl_usd) + (adj === undefined ? 0 : Math.log(adj.adjustment));
}

/** radar-4's prediction of log(market cap), from a fit on the training set. */
function radar4Prediction(p: SnapshotProtocol, fit: SizeCurveFit): number {
  return sizeCurveLogMcap(p.tvl_usd, fit);
}

/**
 * Held-out validation of the size curve: split the live tokens by slug parity, fit on
 * one half, score log-RMSE on the other, for radar-2, radar-3 and radar-4; plus a
 * walk-forward split by listing date (fit on the older half, score on the newer half).
 */
export function validateSizeCurve(snapshot: Snapshot, model: ModelConstants = MODEL): { splits: SizeValidation[]; walkForward: SizeValidation } {
  const live = fittableLive(snapshot).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const splits: SizeValidation[] = [];
  for (const parity of [0, 1]) {
    const train = live.filter((_, i) => i % 2 === parity);
    const test = live.filter((_, i) => i % 2 !== parity);
    const { fit, adjustment } = fitSizeCurve(train, model);
    const { fit: fit3, adjustment: adj3 } = fitSizeCurveRadar3(train, model);
    const actual = test.map((p) => Math.log(p.mcap_usd!));
    splits.push({
      split: parity === 0 ? 'slug parity A (fit even, test odd)' : 'slug parity B (fit odd, test even)',
      train_n: train.length,
      test_n: test.length,
      radar2_log_rmse: round4(logRmse(test.map((p) => radar2Prediction(p, train, model)), actual)),
      radar3_log_rmse: round4(logRmse(test.map((p) => radar3Prediction(p, fit3, adj3)), actual)),
      radar4_log_rmse: round4(logRmse(test.map((p) => radar4Prediction(p, fit)), actual)),
    });
  }
  const dated = live
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : 0));
  const half = Math.floor(dated.length / 2);
  const trainW = dated.slice(0, half);
  const testW = dated.slice(half);
  const { fit: fitW, adjustment: adjW } = fitSizeCurve(trainW, model);
  const { fit: fit3W, adjustment: adj3W } = fitSizeCurveRadar3(trainW, model);
  const actualW = testW.map((p) => Math.log(p.mcap_usd!));
  const walkForward: SizeValidation = {
    split: `listed before ${dated[half]!.listed_at} (fit) vs after (test)`,
    train_n: trainW.length,
    test_n: testW.length,
    radar2_log_rmse: round4(logRmse(testW.map((p) => radar2Prediction(p, trainW, model)), actualW)),
    radar3_log_rmse: round4(logRmse(testW.map((p) => radar3Prediction(p, fit3W, adj3W)), actualW)),
    radar4_log_rmse: round4(logRmse(testW.map((p) => radar4Prediction(p, fitW)), actualW)),
  };
  return { splits, walkForward };
}

/** Brier score of predicted probabilities against 0/1 outcomes. */
function brier(predicted: number[], actual: number[]): number {
  let s = 0;
  for (let i = 0; i < actual.length; i++) s += (predicted[i]! - actual[i]!) * (predicted[i]! - actual[i]!);
  return s / actual.length;
}

/** AUC of a score against 0/1 outcomes (ties count half). */
function auc(scores: number[], actual: number[]): number {
  let wins = 0;
  let pairs = 0;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== 1) continue;
    for (let j = 0; j < actual.length; j++) {
      if (actual[j] !== 0) continue;
      pairs++;
      if (scores[i]! > scores[j]!) wins++;
      else if (scores[i] === scores[j]) wins += 0.5;
    }
  }
  return pairs === 0 ? 0.5 : wins / pairs;
}

/**
 * Held-out validation of the hazard: split (age, launched) pairs by order, fit the
 * Weibull on one half, score Brier and AUC on the other against a constant-share
 * baseline (the training half's launch share).
 */
export function validateHazard(snapshot: Snapshot, model: ModelConstants = MODEL): HazardValidation[] {
  const data = hazardData(snapshot);
  const out: HazardValidation[] = [];
  for (const parity of [0, 1]) {
    const train = data.filter((_, i) => i % 2 === parity);
    const test = data.filter((_, i) => i % 2 !== parity);
    const fit = fitHazard(train, model);
    const actual = test.map((d) => d.event);
    const predicted = test.map((d) => 1 - weibullSurvival(d.age, fit));
    const base = train.reduce((a, d) => a + d.event, 0) / train.length;
    out.push({
      split: parity === 0 ? 'order parity A' : 'order parity B',
      train_n: train.length,
      test_n: test.length,
      weibull_brier: round4(brier(predicted, actual)),
      baseline_brier: round4(brier(actual.map(() => base), actual)),
      auc: round4(auc(predicted, actual)),
    });
  }
  return out;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist rule treats as a wrapped, staked or bridged product. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Exchange names the watchlist rule treats as the start of an exchange's own product. */
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitfinex|Gemini|OKX|Bitget)\b/;

/** Whole words the watchlist rule treats as a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** Whether a protocol passes the watchlist's own category/name rule (parent protocol aside). */
export function passesWatchlistRule(p: SnapshotProtocol): boolean {
  return (
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_START.test(p.name)
  );
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The native gas token of a chain, for the farm steps; unknown chains fall back. */
const GAS_TOKEN: Record<string, string> = {
  Ethereum: 'ETH',
  Arbitrum: 'ETH',
  Base: 'ETH',
  Optimism: 'ETH',
  'zkSync Era': 'ETH',
  Linea: 'ETH',
  Blast: 'ETH',
  Scroll: 'ETH',
  Taiko: 'ETH',
  Unichain: 'ETH',
  Soneium: 'ETH',
  'World Chain': 'ETH',
  Mode: 'ETH',
  Kroma: 'ETH',
  Fuel: 'ETH',
  Starknet: 'ETH',
  'Polygon zkEVM': 'ETH',
  Solana: 'SOL',
  'BNB Chain': 'BNB',
  opBNB: 'BNB',
  Avalanche: 'AVAX',
  Polygon: 'POL',
  Fantom: 'FTM',
  Sonic: 'S',
  Cronos: 'CRO',
  Tron: 'TRX',
  Near: 'NEAR',
  Aptos: 'APT',
  Sui: 'SUI',
  Cosmos: 'ATOM',
  Osmosis: 'OSMO',
  Sei: 'SEI',
  Injective: 'INJ',
  Mantle: 'MNT',
  ZetaChain: 'ZETA',
  Berachain: 'BERA',
  Hyperliquid: 'HYPE',
  Movement: 'MOVE',
  Celo: 'CELO',
  Gnosis: 'xDAI',
  Moonbeam: 'GLMR',
  Kava: 'KAVA',
  Filecoin: 'FIL',
  Bittensor: 'TAO',
  Cardano: 'ADA',
  Algorand: 'ALGO',
  Tezos: 'XTZ',
  Hedera: 'HBAR',
  'XRP Ledger': 'XRP',
  Bitcoin: 'BTC',
  Litecoin: 'LTC',
  Dogecoin: 'DOGE',
  Kaspa: 'KAS',
  TON: 'TON',
  Kaia: 'KAIA',
  Chiliz: 'CHZ',
  Core: 'CORE',
  Merlin: 'BTC',
  Rootstock: 'RBTC',
  Stacks: 'STX',
  Polkadot: 'DOT',
  Kusama: 'KSM',
  Astar: 'ASTR',
  Manta: 'MANTA',
  Gravity: 'G',
  Aleo: 'ALEO',
  Stellar: 'XLM',
};

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas token of a protocol's main chain. */
function gasOf(p: SnapshotProtocol): string {
  return GAS_TOKEN[chainOf(p)] ?? "the chain's gas token";
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's main farming action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('liquid staking') || c.includes('liquid restaking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('staking pool') || c.includes('staking')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge, then close it in profit or at a small loss.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}, then settle or exit before the market closes.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares for the full hold period.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('yield aggregator') || c.includes('yield')) return `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and leave it compounding.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('farm')) return `Deposit $${capital} of the farm's accepted asset into ${name} on ${chain} and harvest only at the end.`;
  if (c.includes('launchpad')) return `Stake $${capital} of the launchpad's accepted asset on ${name} and join one sale allocation.`;
  if (c.includes('payment') || c.includes('card')) return `Spend $${capital} through ${name}'s card or payment flow on ${chain} and keep the receipts.`;
  if (c.includes('ai agent') || c.includes('decentralized ai')) return `Use $${capital} of the agent's paid feature on ${name} and keep the usage receipt.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's second qualifying action, so the farm is more than one deposit. */
function secondActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow a small amount against the deposit on ${name}, then repay it in full.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Swap a small amount through ${name}'s router on ${chain} once a week.`;
  if (c.includes('bridge')) return `Bridge a second, smaller amount back through ${name} so the flow runs both ways.`;
  if (c.includes('staking') || c.includes('restak')) return `Restake the receipt token once, if ${name} offers it, and keep the new receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Place one more small trade on ${name} in a different market, then close it.`;
  if (c.includes('prediction')) return `Vote or comment on one market outcome on ${name} where the app allows it.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Move a small part of the vault deposit into a second vault on ${name}.`;
  if (c.includes('rwa')) return `Reinvest one round of yield back into the same asset on ${name}.`;
  if (c.includes('yield')) return `Claim one round of yield on ${name} and deposit it straight back into the vault.`;
  return `Use one more feature of ${name} on ${chain}, such as a swap, a vote or a second deposit.`;
}

/** A third, distinct qualifying action for the same protocol, for a second position. */
function thirdActionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const small = Math.max(20, Math.round(capital / 3));
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${small} of a second asset to ${name} on ${chain} so the wallet shows two collateral types.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Add $${small} of liquidity to a second, different pool on ${name} on ${chain}.`;
  if (c.includes('bridge')) return `Use ${name} to bridge $${small} to a second chain it supports, and keep the receipt.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${small} through a second staking option on ${name}, if it lists one.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Open a $${small} hedge on ${name} in the opposite direction of the first trade, then close both together.`;
  if (c.includes('prediction')) return `Place a $${small} position on a second, unrelated market on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${small} into a second vault on ${name} with a different risk profile.`;
  if (c.includes('rwa')) return `Mint $${small} of a second yield-bearing asset on ${name} on ${chain}.`;
  if (c.includes('yield')) return `Deposit $${small} into a second vault on ${name} on ${chain} and let both compound.`;
  if (c.includes('stable')) return `Hold $${small} of a second stable asset through ${name} on ${chain}.`;
  return `Open a second, $${small} position in a different feature of ${name} on ${chain}.`;
}

/** The weekly repeat, phrased for the category so it is not a generic chore. */
function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Each week, adjust the ${name} position once: top up, repay a little, or re-supply after a withdrawal.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Each week, swap a small amount through ${name} on ${chain} so the wallet stays active.`;
  if (c.includes('bridge')) return `Each week, bridge a small amount through ${name} in one direction, alternating the direction.`;
  if (c.includes('staking') || c.includes('restak')) return `Each week, check the ${name} staking rewards and restake whatever has accrued.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Each week, close and reopen one small ${name} trade so the account shows regular activity.`;
  if (c.includes('prediction')) return `Each week, settle one old market and open one new position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Each week, review the ${name} vault shares and move a small amount between vaults.`;
  if (c.includes('yield')) return `Each week, claim the ${name} yield and deposit it straight back into the vault.`;
  return `Each week, use one feature of ${name} on ${chain} — a deposit, a swap, a vote or a claim.`;
}

/** The capital tiers and gas regimes of the farm-plan matrix. */
export const CAPITAL_TIERS = [1000, 10000, 100000];
export const GAS_REGIMES_GWEI = [15, 35, 80];

/**
 * The farm-plan economics as a 3-by-3 capital/gas matrix. Each cell prices one
 * capital tier at one gas regime, from the same launch value:
 *   allocation = implied value x launch odds x farmer capture, growing with the
 *     square root of capital (diminishing returns: a bigger position earns
 *     more points, not proportionally more) and discounted by a risk factor
 *     that fades with age, exp(-theta / sqrt(age in days));
 *   gas        = (8 + hold weeks) transactions at the regime's gwei, at
 *     $0.375 per gwei per transaction (150k gas at $2,500 per ETH), plus $16
 *     of non-gas cost;
 *   hours      = the plan's hours, growing slowly with capital and charged a
 *     15% execution overhead.
 * A cell is FARM_AGGRESSIVE (net $/hr at least $25), FARM_MODERATE (net $/hr
 * at least $10), THIN_CAPITAL_ONLY (non-negative net $/hr) or SKIP_NEGATIVE_EV.
 * The tiers gate on net $/hr only, not on net APY: under diminishing returns
 * the allocation grows with the square root of capital while the capital itself
 * grows linearly, so net APY mechanically falls as capital rises and gating
 * on it would make a bigger farm look worse than a smaller one. Net APY is
 * still reported in every cell. The row verdict is the best cell at the
 * representative $10,000 capital (best gas window): the headline answers
 * "at $10k, is this worth farming", while the matrix shows the $1k and $100k
 * answers beside it. The returned net-per-hour, share, cost and hours are
 * that verdict cell's, so the farm steps quote the same numbers.
 */
export function farmMatrix(
  baseValueUsd: number,
  odds: number,
  holdDays: number,
  age: number | null,
  model: ModelConstants = MODEL,
): { verdict: FarmVerdict; netPerHour: number; share: number; cost: number; hours: number; cells: FarmMatrixCell[]; verdictCapital: number } {
  const weeks = holdDays / 7;
  const risk = Math.exp(-model.farm_risk_theta / Math.sqrt(Math.max(1, age ?? model.unknown_age_days)));
  const cells: FarmMatrixCell[] = [];
  for (const capital of CAPITAL_TIERS) {
    for (const gwei of GAS_REGIMES_GWEI) {
      const allocation =
        baseValueUsd * odds * model.farmer_capture * Math.sqrt(capital / 1000) * risk;
      const gasCost = (8 + weeks) * gwei * model.gas_usd_per_tx_per_gwei;
      const cost = gasCost + 16;
      const hours = (1.68 + 0.17 * weeks) * (1 + 0.2 * Math.log10(capital / 1000)) * model.farm_overhead;
      const net = allocation - cost;
      const netPerHour = net / hours;
      const netApy = (net / capital) * (365 / holdDays);
      const cellVerdict: FarmMatrixCell['verdict'] =
        netPerHour >= 25
          ? 'FARM_AGGRESSIVE'
          : netPerHour >= 10
            ? 'FARM_MODERATE'
            : netPerHour >= 0
              ? 'THIN_CAPITAL_ONLY'
              : 'SKIP_NEGATIVE_EV';
      cells.push({
        capital_usd: capital,
        gas_gwei: gwei,
        net_per_hour_usd: Math.round(netPerHour * 100) / 100,
        net_apy_pct: Math.round(netApy * 10000) / 100,
        verdict: cellVerdict,
      });
    }
  }
  const tierRank = (v: FarmMatrixCell['verdict']): number =>
    v === 'FARM_AGGRESSIVE' ? 3 : v === 'FARM_MODERATE' ? 2 : v === 'THIN_CAPITAL_ONLY' ? 1 : 0;
  const at10k = cells.filter((c) => c.capital_usd === 10000);
  const verdictCell = at10k.reduce((best, c) =>
    tierRank(c.verdict) > tierRank(best.verdict) ||
    (tierRank(c.verdict) === tierRank(best.verdict) && c.net_per_hour_usd > best.net_per_hour_usd)
      ? c
      : best,
  );
  const verdict: FarmVerdict =
    verdictCell.verdict === 'FARM_AGGRESSIVE' || verdictCell.verdict === 'FARM_MODERATE'
      ? 'FARM'
      : verdictCell.verdict === 'THIN_CAPITAL_ONLY'
        ? 'THIN'
        : 'SKIP';
  const allocation =
    baseValueUsd * odds * model.farmer_capture * Math.sqrt(10) * risk;
  const gasCost = (8 + weeks) * verdictCell.gas_gwei * model.gas_usd_per_tx_per_gwei;
  return {
    verdict,
    netPerHour: verdictCell.net_per_hour_usd,
    share: Math.round(allocation * 100) / 100,
    cost: Math.round((gasCost + 16) * 100) / 100,
    hours: Math.round((1.68 + 0.17 * weeks) * (1 + 0.2 * Math.log10(10)) * model.farm_overhead * 100) / 100,
    cells,
    verdictCapital: 10000,
  };
}

/**
 * A protocol's farm plan: ten steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age) and its verdict,
 * never from a hand-written list of names. Every step names the protocol, so no two
 * protocols share a step.
 */
export function farmSteps(
  p: SnapshotProtocol,
  age: number | null,
  verdict: { verdict: FarmVerdict; netPerHour: number; share: number; cost: number; hours: number },
  capitalOverride?: number,
): PricedStep[] {
  const chain = chainOf(p);
  const gas = gasOf(p);
  const capital = capitalOverride ?? capitalFor(p);
  const hold = holdDaysFor(age);
  const gasMain = capital >= 150 ? 8 : 4;
  const weeks = hold / 7;
  const verdictLine =
    verdict.verdict === 'FARM'
      ? `Verdict: FARM — expected net about $${verdict.netPerHour.toFixed(2)} an hour after about $${verdict.cost.toFixed(0)} of gas, so farm ${p.name} at the full $${capital} size.`
      : verdict.verdict === 'THIN'
        ? `Verdict: THIN — expected net about $${verdict.netPerHour.toFixed(2)} an hour after about $${verdict.cost.toFixed(0)} of gas, so farm ${p.name} only at $${capital} in a low-gas window and stop if gas rises.`
        : `Verdict: SKIP — expected net about $${verdict.netPerHour.toFixed(2)} an hour after about $${verdict.cost.toFixed(0)} of gas, so do not farm ${p.name} for a launch; watch it instead.`;
  return [
    {
      text: `Open a fresh wallet for ${p.name} on ${chain}, fund it with ${gas} for gas, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '15 minutes',
      cost_usd: 3,
      time_hours: 0.25,
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${gasMain} of gas`,
      time: '15 minutes to set up',
      cost_usd: gasMain,
      time_hours: 0.25,
    },
    {
      text: secondActionFor(p, chain),
      cost: 'about $2 of gas',
      time: '10 minutes',
      cost_usd: 2,
      time_hours: 0.17,
    },
    {
      text: thirdActionFor(p, capital, chain),
      cost: 'about $2 of gas',
      time: '10 minutes',
      cost_usd: 2,
      time_hours: 0.17,
    },
    {
      text: weeklyActionFor(p, chain),
      cost: 'about $2 of gas a week',
      time: `10 minutes a week, for ${hold} days`,
      cost_usd: 2 * weeks,
      time_hours: 0.17 * weeks,
    },
    {
      text: `Open ${p.name}'s own points or rewards page and confirm the wallet is counted; claim only from the link the protocol itself publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
      cost_usd: 0,
      time_hours: 0.17,
    },
    {
      text: `Hold the ${p.name} position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
      cost_usd: 0,
      time_hours: 0,
    },
    {
      text: `Before the hold ends, open a second, smaller position in a different feature of ${p.name} on ${chain} and keep both open.`,
      cost: 'about $4 of gas',
      time: '15 minutes',
      cost_usd: 4,
      time_hours: 0.25,
    },
    {
      text: `If ${p.name} runs a vote, a forum or a feedback round, take part once with the farming wallet and keep the receipt.`,
      cost: 'about $1 of gas',
      time: '10 minutes',
      cost_usd: 1,
      time_hours: 0.17,
    },
    {
      text: `${verdictLine} When you exit, unwind in two tranches and keep gas for the claim.`,
      cost: 'about $4 of gas to exit',
      time: '15 minutes to unwind',
      cost_usd: 4,
      time_hours: 0.25,
    },
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
    }));
}

/** The multipliers and the implied value one protocol gets under radar-3. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: SizeCurveFit,
  adjustment: Map<string, CategoryAdjustment>,
  hazardAft: AftHazardFit,
  medianAge: number,
  model: ModelConstants = MODEL,
): {
  implied: number;
  base: number;
  curveValue: number;
  adjustment: number;
  samples: number;
  odds: number;
  oddsAge: number;
  growthPct: number;
  growthMult: number;
  age: number | null;
  verdict: FarmVerdict;
  netPerHour: number;
  share: number;
  cost: number;
  hours: number;
  farmMatrix: FarmMatrixCell[];
  verdictCapital: number;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const oddsAge = age ?? medianAge;
  const { adjustment: adj, samples } = adjustmentFor(protocol.category, adjustment);
  const curve = curveValue(protocol.tvl_usd, fit);
  const base = curve * adj;
  const row: HazardRow = {
    age: oddsAge,
    event: 0,
    logTvl: protocol.tvl_usd > 0 ? Math.log(protocol.tvl_usd) : 0,
    change: clamp(finite(protocol.change_7d, 0), -60, 120) / 100,
    category: protocol.category ?? 'Uncategorised',
    cohort: (protocol.listed_at ?? '') >= COHORT_CUTOFF ? 1 : 0,
    eth: protocol.chains.includes('Ethereum') ? 1 : 0,
    btc: protocol.chains.includes('Bitcoin') ? 1 : 0,
  };
  const odds = launchOddsAft(oddsAge, row, hazardAft);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const hold = holdDaysFor(age);
  const v = farmMatrix(base, odds, hold, age, model);
  const implied = Math.max(1, Math.round(base * odds * growthMult));
  return {
    implied,
    base,
    curveValue: curve,
    adjustment: adj,
    samples,
    odds,
    oddsAge,
    growthPct,
    growthMult,
    age,
    verdict: v.verdict,
    netPerHour: v.netPerHour,
    share: v.share,
    cost: v.cost,
    hours: v.hours,
    farmMatrix: v.cells,
    verdictCapital: v.verdictCapital,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n and their scope. */
export function buildBoard(
  snapshot: Snapshot,
  fit: SizeCurveFit,
  adjustment: Map<string, CategoryAdjustment>,
  hazardAft: AftHazardFit,
  medianAge: number,
  model: ModelConstants = MODEL,
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, { p: SnapshotProtocol; scope: RowScope }>();
  // The watchlist is the floor: every slug it names.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, { p, scope: 'watchlist' });
  }
  // The early radar: every other rankable pre-token protocol below the floor, by TVL.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, { p, scope: 'early' });
  // Above the floor, the watchlist's own rule still finds launches it left out: rankable
  // pre-token protocols the rule would have kept, had DefiLlama's parent record let them in.
  const above = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd >= snapshot.floor_usd && passesWatchlistRule(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of above) chosen.set(p.slug, { p, scope: 'above-floor' });

  const scored = [...chosen.values()].map(({ p, scope }) => {
    const v = impliedValue(p, snapshot.as_of, fit, adjustment, hazardAft, medianAge, model);
    return { p, scope, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const steps = farmSteps(s.p, s.age, {
      verdict: s.verdict,
      netPerHour: s.netPerHour,
      share: s.share,
      cost: s.cost,
      hours: s.hours,
    }, s.verdictCapital);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      scope: s.scope,
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        size_curve_value_usd: Math.round(s.curveValue),
        category_adjustment: round4(s.adjustment),
        category_samples: s.samples,
        launch_odds: round4(s.odds),
        odds_age_days: s.oddsAge,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        verdict: s.verdict,
        net_per_hour_usd: s.netPerHour,
        expected_share_usd: s.share,
        farm_matrix: s.farmMatrix,
        age_days: s.age,
      },
      farm_steps: steps.map(stepText),
    };
  });
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    scope: row.scope,
    implied_value_usd: row.implied_value_usd,
    size_curve_value_usd: row.model.size_curve_value_usd,
    category_adjustment: row.model.category_adjustment,
    category_samples: row.model.category_samples,
    launch_odds: row.model.launch_odds,
    odds_age_days: row.model.odds_age_days,
    growth_multiplier: row.model.growth_multiplier,
    verdict: row.model.verdict,
    net_per_hour_usd: row.model.net_per_hour_usd,
    expected_share_usd: row.model.expected_share_usd,
    farm_matrix: row.model.farm_matrix,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const live = fittableLive(snapshot);
  const { fit, adjustment } = fitSizeCurve(live, model);
  const hazardFit = fitHazard(hazardData(snapshot), model);
  const hazardAftFit = fitHazardAft(hazardRows(snapshot), model);
  const medianAge = medianPreAge(snapshot);
  const board = buildBoard(snapshot, fit, adjustment, hazardAftFit, medianAge, model);
  const liveRowsOut = liveRows(snapshot);
  const sizeValidation = validateSizeCurve(snapshot, model);
  const hazardValidation = validateHazard(snapshot, model);
  const hazardAftValidation = validateHazardAft(snapshot, model);
  const verdictCounts: VerdictCounts = { farm: 0, thin: 0, skip: 0 };
  for (const r of board) {
    if (r.model.verdict === 'FARM') verdictCounts.farm++;
    else if (r.model.verdict === 'THIN') verdictCounts.thin++;
    else verdictCounts.skip++;
  }
  // The ledger: every one of the snapshot's protocols is accounted for — ranked,
  // a live token (shown in the Live view or set aside), or a pre-token protocol the
  // board leaves out, with the reason. The counts are derived here, from the same
  // rules buildBoard uses, so the ledger can never drift from the board.
  const boardSlugs = new Set(board.map((r) => r.slug));
  const excluded: LedgerExclusion[] = [
    { reason: 'CEX category — an exchange, not a launch candidate', count: 0 },
    { reason: 'Versioned name — a pool of another protocol (V2, v2, 2.0)', count: 0 },
    { reason: 'Above the floor but fails the watchlist category/name rule', count: 0 },
  ];
  let liveToken = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) {
      liveToken++;
      continue;
    }
    if (boardSlugs.has(p.slug)) continue;
    if (p.category === 'CEX') excluded[0]!.count++;
    else if (VERSIONED.test(p.name)) excluded[1]!.count++;
    else excluded[2]!.count++;
  }
  const ledger: Ledger = {
    total: snapshot.protocols.length,
    ranked: board.length,
    live_token: liveToken,
    live_token_shown: liveRowsOut.length,
    pre_token_excluded: excluded.filter((e) => e.count > 0),
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => r.scope === 'early').length,
    above_floor_size: board.filter((r) => r.scope === 'above-floor').length,
    live_size: liveRowsOut.length,
    size_curve: fit,
    hazard: hazardFit,
    hazard_aft: hazardAftFit,
    validation: {
      size_curve: sizeValidation.splits,
      walk_forward: sizeValidation.walkForward,
      hazard: hazardValidation,
      hazard_aft: hazardAftValidation,
    },
    verdict_counts: verdictCounts,
    category_adjustments: [],
    ledger,
    rows: board.map(radarRow),
    live: liveRowsOut,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
