import test from "node:test";
import assert from "node:assert/strict";
import {
  poissonPmf,
  dixonColesTau,
  fitDixonColesRho,
  scorelineDistribution,
  weightedMeanBefore,
  shrinkToPrior,
  expectedGoals
} from "./engine.mjs";

test("Poisson probabilities sum to one over a sufficiently wide support", () => {
  for (const lambda of [0, 0.4, 1.2, 2.8, 5.5]) {
    const sum = Array.from({length: 41}, (_, k) => poissonPmf(k, lambda))
      .reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, String(lambda) + ": " + sum);
  }
});

test("Poisson rejects invalid rates and counts", () => {
  assert.throws(() => poissonPmf(1, -1), RangeError);
  assert.equal(poissonPmf(-1, 1), 0);
});

test("Dixon-Coles modifies only the four low-score cells", () => {
  const rho = -0.08, lh = 1.7, la = 0.9;
  assert.equal(dixonColesTau(2, 1, lh, la, rho), 1);
  assert.notEqual(dixonColesTau(0, 0, lh, la, rho), 1);
  assert.notEqual(dixonColesTau(1, 1, lh, la, rho), 1);
});


test("Dixon-Coles rho is estimated by likelihood from prequential low-score outcomes", () => {
  const lh = 1.4, la = 1.1, trueRho = -0.12, n = 5000;
  const poisson = (k, lambda) => poissonPmf(k, lambda);
  const cells = [
    { homeGoals: 0, awayGoals: 0, p: poisson(0, lh) * poisson(0, la) * (1 - lh * la * trueRho) },
    { homeGoals: 0, awayGoals: 1, p: poisson(0, lh) * poisson(1, la) * (1 + lh * trueRho) },
    { homeGoals: 1, awayGoals: 0, p: poisson(1, lh) * poisson(0, la) * (1 + la * trueRho) },
    { homeGoals: 1, awayGoals: 1, p: poisson(1, lh) * poisson(1, la) * (1 - trueRho) }
  ];
  const observations = [];
  for (const cell of cells) {
    const count = Math.round(n * cell.p);
    for (let i = 0; i < count; i += 1) observations.push({
      lambdaHome: lh, lambdaAway: la,
      homeGoals: cell.homeGoals, awayGoals: cell.awayGoals
    });
  }
  while (observations.length < n) observations.push({
    lambdaHome: lh, lambdaAway: la, homeGoals: 2, awayGoals: 0
  });
  const fit = fitDixonColesRho(observations, {
    minMatches: 80, minLowScoreMatches: 12,
    targetLambdaHome: lh, targetLambdaAway: la
  });
  assert.equal(fit.calibrated, true);
  assert.equal(fit.reason, "maximum-likelihood");
  assert.ok(Math.abs(fit.rho - trueRho) < 0.002, String(fit.rho));
});

test("Dixon-Coles calibration returns rho zero before enough past evidence exists", () => {
  const fit = fitDixonColesRho([
    { lambdaHome: 1.4, lambdaAway: 1.1, homeGoals: 0, awayGoals: 0 }
  ], { minMatches: 80 });
  assert.equal(fit.rho, 0);
  assert.equal(fit.calibrated, false);
  assert.equal(fit.reason, "insufficient-history");
});

test("scoreline distribution is normalized and ranks scores per fixture", () => {
  const homeFav = scorelineDistribution({lambdaHome: 2.2, lambdaAway: 0.55, rho: -0.06});
  const balanced = scorelineDistribution({lambdaHome: 1.15, lambdaAway: 1.1, rho: -0.06});
  assert.ok(Math.abs(homeFav.normalization - 1) < 1e-12);
  assert.ok(homeFav.topScores[0].score !== balanced.topScores[0].score);
  assert.ok(homeFav.topScores[0].home > homeFav.topScores[0].away);
  assert.ok(homeFav.tailToleranceMet);
});

test("Dixon-Coles rejects parameters that create invalid probabilities", () => {
  assert.throws(() => scorelineDistribution({lambdaHome: 3, lambdaAway: 3, rho: 0.25}), RangeError);
  assert.throws(() => scorelineDistribution({lambdaHome: 1, lambdaAway: 1, rho: 0.3}), RangeError);
});

test("weighted mean excludes observations at and after the prediction cutoff", () => {
  const cutoff = Date.parse("2025-01-10T00:00:00Z");
  const result = weightedMeanBefore([
    {date: "2025-01-01T00:00:00Z", value: 1},
    {date: "2025-01-09T00:00:00Z", value: 3},
    {date: "2025-01-10T00:00:00Z", value: 99},
    {date: "2025-01-11T00:00:00Z", value: 99}
  ], cutoff, 7);
  assert.equal(result.observations, 2);
  assert.ok(result.mean < 3);
});

test("shrinkage moves small samples toward the league prior", () => {
  assert.ok(shrinkToPrior(4, 2, 1.4, 8) < 4);
  assert.equal(shrinkToPrior(1.4, 0, 1.4, 8), 1.4);
});

test("expected goals respond to different attack and defence strengths", () => {
  const rates = expectedGoals({
    leagueHomeGoals: 1.5, leagueAwayGoals: 1.1,
    homeAttack: 1.5, homeDefence: 0.8,
    awayAttack: 0.7, awayDefence: 1.2
  });
  assert.ok(rates.lambdaHome > rates.lambdaAway);
});
