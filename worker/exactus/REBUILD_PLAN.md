# EXACTUS — audit and rebuild plan

## Branch

`exactus/rebuild-engine-v1` (created from `main`). Production `main` and the deployed Cloudflare Worker are not changed by this branch.

## Current phase status

- [x] Isolated probability-engine foundation added under `worker/exactus/`.
- [x] Unit tests authored for the probability primitives.
- [x] GitHub Actions workflow added to run the Node test suite on this branch and relevant pull requests.
- [x] Execute CI and resolve any failures.
- [x] Add a pure live-fixture adapter from Football-Data CSV rows and API-style fixture metadata, with strict pre-kickoff filtering.\n- [ ] Build the production historical-data ingestion/cache pipeline for multiple seasons.
- [x] Run three-season chronological walk-forward backtest (2023/24–2025/26).
- [x] Estimate Dixon–Coles rho by maximum likelihood from prior prequential predictions only.
- [x] Enforce strict kickoff cutoffs in rho history, including simultaneous fixtures.
- [x] Add adversarial tests that perturb same-kickoff and future results.
- [x] Compare fitted rho with rho=0 using paired calendar-week block-bootstrap confidence intervals and multiplicity correction.
- [ ] Compare independent models and calibrate their ensemble.
- [ ] Integrate behind an explicit versioned Worker response contract (adapter exists; Worker route and historical data binding remain outstanding).
- [ ] Verify Android compatibility and deploy only after approval.

## Findings from the current Worker

1. **Dixon–Coles is disabled:** `DC_RHO = 0` means the low-score correction is mathematically inactive.
2. **Mixed target series:** `rowFor()` chooses xG where present and actual goals otherwise. These are different statistical targets and must not be silently mixed.
3. **Potential temporal leakage:** `leagueAverage()` falls back to the complete season pool when fewer than 30 pre-cutoff matches exist. `leagueAverageHt()` has the same pattern. This can expose later results to historical predictions.
4. **Fixed score support:** `MAX_GOALS = 7` truncates the score matrix and renormalizes the retained cells without reporting omitted tail probability.
5. **Market overwrites model output:** `attachOdds()` replaces the displayed FT pick with a 1X2-derived score and later may replace it with bookmaker correct-score prices. Statistical and market forecasts must be separately retained and labelled.
6. **Narrow fixture selection:** `todayRoute()` currently selects only `E0`, `FA`, and `EFLC`, despite a much larger league registry.
7. **CSV parser is fragile:** `parseCsv()` splits lines and commas directly, which does not correctly parse quoted CSV fields containing commas or escaped quotes.
8. **Missing-date history risk:** several historical filters retain rows with no date; such rows cannot be safely ordered relative to a prediction cutoff.
9. **Model auditability:** the current response exposes selected lambdas and top scores but does not persist the full probability distribution and a complete set of proper scoring metrics for robust calibration analysis.
10. **Source/deployment coupling:** `worker/worker.js` is a bundled/minified-style artifact. The rebuild should establish a maintainable source-module layout before replacing this file.

## App and build observations

- The Android app calls the existing Worker endpoints; this contract should remain stable during the statistical rebuild.
- The Android Gradle file declares OkHttp twice although the current MainActivity uses `HttpURLConnection`.
- The Android workflow currently triggers on pushes to `main`, not on this rebuild branch. The new engine workflow separately tests Node modules.
- Project metadata and visible labels still use the old “Marcador Elite” identity. Branding migration should be a separate, deliberate change, not mixed into model correctness work.
- The current Worker config includes an `ANTHROPIC_BASE_URL` variable, but the inspected prediction path does not use an Anthropic/Claude inference call.

## Target architecture

- **Data layer:** schema-aware ingestion, explicit source/target provenance, stable team IDs, match kickoff timestamps and strict as-of cutoffs.
- **Feature layer:** separate goals and xG tracks; venue splits; time decay; league/team priors; sample-size shrinkage; optional schedule-strength adjustments.
- **Independent models:** goals-based Dixon–Coles, xG-based model (only where coverage is adequate), and a transparent baseline. Add bivariate Poisson/Elo/boosting only when data coverage and out-of-sample gains justify them.
- **Ensemble:** combine complete scoreline distributions using weights learned only from prior validation windows. Do not choose the ensemble based on one attractive hit-rate metric.
- **Evaluation:** rolling-origin Log Loss, multiclass Brier score, calibration, Top-1/Top-3/Top-5 exact-score hit rates, goal MAE and comparison to league-average and market baselines.
- **Serving:** retain model-only output, market-only output and any ensemble as separate fields. Keep the Android-facing endpoint backward-compatible until migration is tested.

## Promotion gates

No model is promoted because it produces more varied scorelines or because a few examples look convincing. Promotion requires:
- no future-data leakage;
- reproducible tests;
- full probability mass accounting;
- temporal holdout performance against simple baselines;
- calibrated probabilities;
- stable output schema and Android compatibility.

The isolated engine now has a prequential Dixon–Coles rho estimator with strict same-kickoff exclusion, adversarial temporal-leakage tests, a three-season walk-forward evaluation and paired calendar-week bootstrap comparison against rho=0, including a correction for multiple metrics. A separate untouched competition/league holdout, broader probability calibration diagnostics, market benchmark and Android/Worker integration remain outstanding. No production deployment has been made.
