import fs from "node:fs";
import { scorelineDistribution } from "./engine.mjs";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node worker/exactus/rho-comparison.mjs backtest.json");
  process.exit(2);
}

const report = JSON.parse(fs.readFileSync(input, "utf8"));
const rows = report.predictions ?? [];
if (!rows.length) throw new Error("Backtest JSON has no per-fixture predictions");

const metricNames = ["exactScoreLogLoss", "multiclassBrier", "top1", "top3", "top5"];
const paired = [];
const seasonRows = new Map();
const weekGroups = new Map();

function scoreMetrics(distribution, actual) {
  const index = distribution.scores.findIndex((item) => item.score === actual);
  const probability = index >= 0 ? distribution.scores[index].probability : 0;
  const sumSquares = distribution.scores.reduce(
    (sum, item) => sum + item.probability * item.probability, 0
  );
  return [
    -Math.log(Math.max(probability, 1e-15)),
    sumSquares - 2 * probability + 1,
    index === 0 ? 1 : 0,
    index >= 0 && index < 3 ? 1 : 0,
    index >= 0 && index < 5 ? 1 : 0
  ];
}

function mondayWeekKey(dateText) {
  const parts = String(dateText).split("/");
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(Number(part)))) {
    throw new Error("Invalid Football-Data date: " + dateText);
  }
  const [day, month, year] = parts.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - mondayOffset);
  return date.toISOString().slice(0, 10);
}

for (let index = 0; index < rows.length; index += 1) {
  const row = rows[index];
  const lambdaHome = row.lambdas?.home;
  const lambdaAway = row.lambdas?.away;
  const rho = row.rho?.teamModel;
  if (![lambdaHome, lambdaAway, rho].every(Number.isFinite)) {
    throw new Error("Missing model parameters in prediction row");
  }

  const zero = scorelineDistribution({ lambdaHome, lambdaAway, rho: 0 });
  const fitted = scorelineDistribution({ lambdaHome, lambdaAway, rho });
  const baselineMetrics = scoreMetrics(zero, row.actual);
  const fittedMetrics = scoreMetrics(fitted, row.actual);
  const weekKey = mondayWeekKey(row.date);
  paired.push({
    baselineMetrics,
    fittedMetrics,
    delta: fittedMetrics.map((value, i) => value - baselineMetrics[i]),
    weekKey,
    season: row.season
  });

  if (!seasonRows.has(row.season)) seasonRows.set(row.season, []);
  seasonRows.get(row.season).push(paired[index]);
  if (!weekGroups.has(weekKey)) weekGroups.set(weekKey, []);
  weekGroups.get(weekKey).push(index);
}

function summarize(items, field) {
  const result = {};
  for (let metric = 0; metric < metricNames.length; metric += 1) {
    result[metricNames[metric]] = items.reduce(
      (sum, item) => sum + item[field][metric], 0
    ) / items.length;
  }
  return result;
}

let state = 0x5eed1234;
function randomIndex(max) {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return Math.floor(((state >>> 0) / 4294967296) * max);
}
function quantile(sorted, probability) {
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const fraction = position - lower;
  return sorted[lower] * (1 - fraction) +
    sorted[Math.min(lower + 1, sorted.length - 1)] * fraction;
}

const groups = [...weekGroups.values()];
const replicates = 20000;
const sums = metricNames.map(() => new Float64Array(replicates));
for (let b = 0; b < replicates; b += 1) {
  const total = [0, 0, 0, 0, 0];
  let sampledMatches = 0;
  // Cluster bootstrap: resample whole Monday-to-Sunday match weeks, not
  // individual fixtures, to retain within-week dependence.
  for (let cluster = 0; cluster < groups.length; cluster += 1) {
    const group = groups[randomIndex(groups.length)];
    for (const index of group) {
      const delta = paired[index].delta;
      for (let metric = 0; metric < total.length; metric += 1) {
        total[metric] += delta[metric];
      }
      sampledMatches += 1;
    }
  }
  for (let metric = 0; metric < total.length; metric += 1) {
    sums[metric][b] = total[metric] / sampledMatches;
  }
}

const uncertainty = {};
for (let metric = 0; metric < metricNames.length; metric += 1) {
  const values = Array.from(sums[metric]).sort((a, b) => a - b);
  const below = values.filter((value) => value <= 0).length / replicates;
  const above = values.filter((value) => value >= 0).length / replicates;
  const p = Math.min(1, 2 * Math.min(below, above));
  uncertainty[metricNames[metric]] = {
    fittedMinusRhoZero: paired.reduce(
      (sum, row) => sum + row.delta[metric], 0
    ) / paired.length,
    pairedWeekBootstrap95CI: [
      quantile(values, 0.025),
      quantile(values, 0.975)
    ],
    twoSidedBootstrapPApprox: p,
    bonferroniPForFiveMetrics: Math.min(1, p * 5),
    replicates
  };
}

const bySeason = {};
for (const [season, items] of seasonRows) {
  bySeason[season] = {
    matches: items.length,
    rhoZero: summarize(items, "baselineMetrics"),
    fittedRho: summarize(items, "fittedMetrics")
  };
}

console.log(JSON.stringify({
  matches: rows.length,
  overall: {
    rhoZero: summarize(paired, "baselineMetrics"),
    fittedRho: summarize(paired, "fittedMetrics")
  },
  pairedUncertainty: {
    resamplingUnit: "calendar week (Monday-start)",
    clusters: groups.length,
    ...uncertainty
  },
  bySeason
}, null, 2));
