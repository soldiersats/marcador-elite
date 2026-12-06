# EXACTUS engine rebuild — phase 1

This folder contains the first isolated probability-engine foundation. It is intentionally not wired into the live Worker yet.

## Included

- Independent Poisson PMF.
- Dixon–Coles low-score correction with a maximum-likelihood rho estimator and strict prequential calibration history.
- Adaptive score support with a reported omitted-tail mass.
- Time-weighted historical means with a strict pre-kickoff cutoff.
- Shrinkage toward competition priors.
- Attack/defence strength to expected-goals conversion.
- Deterministic Node.js tests, including same-kickoff and future-result perturbation checks.
- Paired bootstrap comparison of fitted rho against rho=0 on identical forecasts.\n- Leakage-safe live fixture adapter (`predictFixture`) that builds rates and prequential rho evidence strictly before kickoff.

## Live fixture adapter\n\n`predictFixture(rows, fixture, options)` accepts Football-Data CSV rows plus `{ kickoff, home, away }` and returns the full score distribution. It refuses forecasts with insufficient history, excludes simultaneous/future kickoffs, and defaults to `rho=0`; fitted rho is exposed as experimental because the three-season comparison did not establish an overall probability-quality gain. This is a pure adapter and is not yet connected to the production Worker or its KV data pipeline.\n\n## Reproduce rho comparison

After downloading the historical backtest artifact:

```sh
node worker/exactus/rho-comparison.mjs backtest.json
```

The report includes paired calendar-week block-bootstrap confidence intervals for Top-1/3/5, exact-score log loss and multiclass Brier, plus a Bonferroni correction across the five metrics.

## Run tests

Requires Node.js 18 or newer:

```sh
node --test worker/exactus/engine.test.mjs
```

## Important modelling rules

1. The backtest estimates a separate Dixon–Coles rho for the league baseline and venue-adjusted model. It uses only prior fixtures whose goal intensities were themselves fitted before their kickoffs. Calibration starts after 80 such observations and at least 12 low-score outcomes; before that, rho remains zero.
2. Never mix observed goals and xG in the same feature series. Keep separate model inputs and evaluate the blend out of sample.
3. Never use matches at or after kickoff to calculate a prediction.
4. Bookmaker correct-score prices are a separate market baseline, not a replacement for the statistical prediction.
5. A normalized probability matrix is not proof of predictive quality. Promotion requires rolling-origin backtests, log loss, multiclass Brier score, calibration and comparison against simple baselines.
6. The production Worker and Android API contract remain unchanged in this phase.

## Next phase

Extend the calibration audit with temporal holdouts, rho stability and probability calibration diagnostics before integrating this engine into `worker/worker.js`.
