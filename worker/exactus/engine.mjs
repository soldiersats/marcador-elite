/**
 * EXACTUS probability engine (v1 foundation).
 *
 * This module is deliberately independent from the production Worker until its
 * historical backtest passes. Inputs are expected-goal rates, not bookmaker odds.
 */

/** Poisson probability mass for an integer goal count. */
export function poissonPmf(k, lambda) {
  if (!Number.isInteger(k) || k < 0) return 0;
  if (!Number.isFinite(lambda) || lambda < 0) {
    throw new RangeError("lambda must be a finite non-negative number");
  }
  if (lambda === 0) return k === 0 ? 1 : 0;
  let logFactorial = 0;
  for (let i = 2; i <= k; i += 1) logFactorial += Math.log(i);
  return Math.exp(-lambda + k * Math.log(lambda) - logFactorial);
}

/** Dixon-Coles low-score correction. rho=0 is the independent Poisson model. */
export function dixonColesTau(homeGoals, awayGoals, lambdaHome, lambdaAway, rho) {
  if (![lambdaHome, lambdaAway, rho].every(Number.isFinite) ||
      lambdaHome < 0 || lambdaAway < 0) {
    throw new RangeError("Invalid Dixon-Coles parameters");
  }
  if (homeGoals === 0 && awayGoals === 0) return 1 - lambdaHome * lambdaAway * rho;
  if (homeGoals === 0 && awayGoals === 1) return 1 + lambdaHome * rho;
  if (homeGoals === 1 && awayGoals === 0) return 1 + lambdaAway * rho;
  if (homeGoals === 1 && awayGoals === 1) return 1 - rho;
  return 1;
}

function validateLambda(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > 8) {
    throw new RangeError(label + " must be between 0 and 8");
  }
}

/**
 * Builds a normalized scoreline distribution. The goal cap grows until the
 * omitted independent-Poisson tail is below tailTolerance (or maxGoals).
 */
export function scorelineDistribution({
  lambdaHome,
  lambdaAway,
  rho = 0,
  tailTolerance = 1e-9,
  maxGoals = 20
}) {
  validateLambda(lambdaHome, "lambdaHome");
  validateLambda(lambdaAway, "lambdaAway");
  if (!Number.isFinite(rho) || Math.abs(rho) > 0.25) {
    throw new RangeError("rho must be between -0.25 and 0.25");
  }
  if (!(tailTolerance > 0 && tailTolerance < 0.01)) {
    throw new RangeError("tailTolerance must be between 0 and 0.01");
  }
  if (!Number.isInteger(maxGoals) || maxGoals < 8 || maxGoals > 40) {
    throw new RangeError("maxGoals must be an integer between 8 and 40");
  }

  let cap = Math.min(maxGoals, Math.max(8, Math.ceil(Math.max(lambdaHome, lambdaAway) + 8)));
  const cumulativeMass = (lambda, limit) => {
    let sum = 0;
    for (let k = 0; k <= limit; k += 1) sum += poissonPmf(k, lambda);
    return sum;
  };
  while (cap < maxGoals &&
      1 - cumulativeMass(lambdaHome, cap) * cumulativeMass(lambdaAway, cap) > tailTolerance) {
    cap += 1;
  }
  const home = Array.from({ length: cap + 1 }, (_, k) => poissonPmf(k, lambdaHome));
  const away = Array.from({ length: cap + 1 }, (_, k) => poissonPmf(k, lambdaAway));
  const raw = [];
  let retainedMass = 0;

  for (let h = 0; h <= cap; h += 1) {
    for (let a = 0; a <= cap; a += 1) {
      const tau = dixonColesTau(h, a, lambdaHome, lambdaAway, rho);
      if (tau < 0) throw new RangeError("rho creates a negative low-score probability");
      const probability = home[h] * away[a] * tau;
      raw.push({ home: h, away: a, score: h + "-" + a, probability });
      retainedMass += probability;
    }
  }

  // The correction changes only four cells; normalize the retained support.
  if (!(retainedMass > 0) || !Number.isFinite(retainedMass)) {
    throw new Error("Invalid scoreline probability mass");
  }
  const scores = raw.map((entry) => ({
    ...entry,
    probability: entry.probability / retainedMass
  })).sort((a, b) => b.probability - a.probability);

  const independentHomeMass = home.reduce((sum, p) => sum + p, 0);
  const independentAwayMass = away.reduce((sum, p) => sum + p, 0);
  const omittedMass = 1 - independentHomeMass * independentAwayMass;
  return {
    lambdaHome,
    lambdaAway,
    rho,
    maxGoals: cap,
    omittedMass: Math.max(0, omittedMass),
    tailToleranceMet: omittedMass <= tailTolerance,
    normalization: scores.reduce((sum, item) => sum + item.probability, 0),
    topScores: scores.slice(0, 10),
    scores
  };
}


/**
 * Maximum-likelihood Dixon-Coles rho fit from prequential observations.
 * Each observation must contain lambdas produced before its match kickoff and
 * the subsequently observed goals. Only the four corrected scorelines
 * contribute to the rho likelihood ratio.
 */
export function fitDixonColesRho(observations, options = {}) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array");
  const minMatches = options.minMatches ?? 80;
  const minLowScoreMatches = options.minLowScoreMatches ?? 12;
  const maxAbsRho = options.maxAbsRho ?? 0.25;
  if (!Number.isInteger(minMatches) || minMatches < 1 ||
      !Number.isInteger(minLowScoreMatches) || minLowScoreMatches < 1 ||
      !Number.isFinite(maxAbsRho) || maxAbsRho <= 0 || maxAbsRho > 0.25) {
    throw new RangeError("Invalid Dixon-Coles calibration options");
  }

  const valid = observations.filter((o) =>
    Number.isFinite(o.lambdaHome) && o.lambdaHome > 0 &&
    Number.isFinite(o.lambdaAway) && o.lambdaAway > 0 &&
    Number.isInteger(o.homeGoals) && o.homeGoals >= 0 &&
    Number.isInteger(o.awayGoals) && o.awayGoals >= 0
  );
  const lowScores = valid.filter((o) =>
    o.homeGoals <= 1 && o.awayGoals <= 1
  );
  const result = (rho, reason, lower = -maxAbsRho, upper = maxAbsRho) => ({
    rho, observations: valid.length, lowScoreObservations: lowScores.length,
    calibrated: reason === "maximum-likelihood",
    reason, bounds: { lower, upper }
  });

  if (valid.length < minMatches) return result(0, "insufficient-history");
  if (lowScores.length < minLowScoreMatches) return result(0, "insufficient-low-scores");

  let lower = -maxAbsRho;
  let upper = maxAbsRho;
  for (const o of valid) {
    // Keep all four Dixon-Coles tau factors strictly positive for every
    // calibration observation and for the target fixture being forecast.
    lower = Math.max(lower, -1 / o.lambdaHome, -1 / o.lambdaAway);
    upper = Math.min(upper, 1 / (o.lambdaHome * o.lambdaAway), 1);
  }
  for (const key of ["targetLambdaHome", "targetLambdaAway"]) {
    const value = options[key];
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      throw new RangeError(key + " must be finite and positive");
    }
  }
  const targetHome = options.targetLambdaHome;
  const targetAway = options.targetLambdaAway;
  if (targetHome !== undefined) lower = Math.max(lower, -1 / targetHome);
  if (targetAway !== undefined) lower = Math.max(lower, -1 / targetAway);
  if (targetHome !== undefined && targetAway !== undefined) {
    upper = Math.min(upper, 1 / (targetHome * targetAway));
  }

  const epsilon = 1e-9;
  lower += epsilon;
  upper -= epsilon;
  if (!(lower < upper)) return result(0, "empty-feasible-interval", lower, upper);

  const derivative = (rho) => {
    let value = 0;
    for (const o of lowScores) {
      const h = o.lambdaHome, a = o.lambdaAway;
      if (o.homeGoals === 0 && o.awayGoals === 0) value -= h * a / (1 - h * a * rho);
      else if (o.homeGoals === 0 && o.awayGoals === 1) value += h / (1 + h * rho);
      else if (o.homeGoals === 1 && o.awayGoals === 0) value += a / (1 + a * rho);
      else if (o.homeGoals === 1 && o.awayGoals === 1) value -= 1 / (1 - rho);
    }
    return value;
  };

  const dLower = derivative(lower);
  const dUpper = derivative(upper);
  if (dLower <= 0) return result(lower, "maximum-likelihood", lower, upper);
  if (dUpper >= 0) return result(upper, "maximum-likelihood", lower, upper);

  // The log-likelihood is concave in rho over the feasible interval.
  let lo = lower, hi = upper;
  for (let i = 0; i < 100; i += 1) {
    const mid = (lo + hi) / 2;
    if (derivative(mid) > 0) lo = mid;
    else hi = mid;
  }
  return result((lo + hi) / 2, "maximum-likelihood", lower, upper);
}

/** Exponential time weights; observations at/after cutoff are never included. */
export function weightedMeanBefore(observations, cutoff, halfLifeDays) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array");
  if (!Number.isFinite(cutoff) || !(halfLifeDays > 0)) {
    throw new RangeError("Invalid cutoff or halfLifeDays");
  }
  let weightedTotal = 0;
  let weightTotal = 0;
  let count = 0;
  for (const item of observations) {
    const timestamp = Date.parse(item.date);
    if (!Number.isFinite(timestamp) || timestamp >= cutoff) continue;
    if (!Number.isFinite(item.value) || item.value < 0) continue;
    const ageDays = (cutoff - timestamp) / 86400000;
    const weight = Math.pow(0.5, ageDays / halfLifeDays);
    weightedTotal += item.value * weight;
    weightTotal += weight;
    count += 1;
  }
  return {
    mean: weightTotal ? weightedTotal / weightTotal : null,
    effectiveWeight: weightTotal,
    observations: count
  };
}

/** Empirical-Bayes style shrinkage toward a league prior. */
export function shrinkToPrior(sampleMean, sampleSize, priorMean, priorStrength = 8) {
  if (![sampleMean, sampleSize, priorMean, priorStrength].every(Number.isFinite) ||
      sampleMean < 0 || sampleSize < 0 || priorMean < 0 || priorStrength <= 0) {
    throw new RangeError("Invalid shrinkage inputs");
  }
  return (sampleSize * sampleMean + priorStrength * priorMean) /
    (sampleSize + priorStrength);
}

/** Constructs attack/defence expected-goal rates from dimensionless strengths. */
export function expectedGoals({
  leagueHomeGoals,
  leagueAwayGoals,
  homeAttack,
  homeDefence,
  awayAttack,
  awayDefence
}) {
  const values = [leagueHomeGoals, leagueAwayGoals, homeAttack, homeDefence, awayAttack, awayDefence];
  if (!values.every(Number.isFinite) || leagueHomeGoals <= 0 || leagueAwayGoals <= 0 ||
      [homeAttack, homeDefence, awayAttack, awayDefence].some((v) => v <= 0)) {
    throw new RangeError("Expected-goal inputs must be finite and positive");
  }
  return {
    lambdaHome: leagueHomeGoals * homeAttack * awayDefence,
    lambdaAway: leagueAwayGoals * awayAttack * homeDefence
  };
}
