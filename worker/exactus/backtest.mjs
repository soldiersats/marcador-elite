import fs from "node:fs";
import {
  scorelineDistribution,
  fitDixonColesRho,
  weightedMeanBefore,
  shrinkToPrior
} from "./engine.mjs";

export function decodeCsvBuffer(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function readCsvFile(filePath) {
  return parseCsv(decodeCsvBuffer(fs.readFileSync(filePath)));
}

export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  if (rows.length < 2) throw new Error("CSV must contain a header and at least one row");
  const headers = rows.shift().map((x) => x.trim().replace(/^\uFEFF/, ""));
  return rows.filter((r) => r.some((v) => v.trim() !== "")).map((values) => {
    const item = {};
    headers.forEach((h, i) => { item[h] = (values[i] ?? "").trim(); });
    return item;
  });
}

function kickoffTimestamp(row) {
  const m = String(row.Date || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return NaN;
  const day = Number(m[1]), month = Number(m[2]), year = Number(m[3]);
  const time = String(row.Time || "12:00").match(/^(\d{1,2}):(\d{2})$/);
  if (row.Time && !time) return NaN;
  const hour = time ? Number(time[1]) : 12;
  const minute = time ? Number(time[2]) : 0;
  if (hour > 23 || minute > 59) return NaN;
  const timestamp = Date.UTC(year, month - 1, day, hour, minute);
  const date = new Date(timestamp);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return NaN;
  return timestamp;
}

const TEAM_ALIASES = {
  "man utd": "manchester united",
  "man united": "manchester united",
  "man city": "manchester city",
  "nottm forest": "nottingham forest",
  "nott m forest": "nottingham forest",
  "wolves": "wolverhampton wanderers",
  "spurs": "tottenham hotspur",
  "tottenham": "tottenham hotspur",
  "newcastle utd": "newcastle united",
  "west brom": "west bromwich albion",
  "brighton": "brighton and hove albion"
};

export function normalizeTeamName(value) {
  const key = String(value ?? "").normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’\`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return TEAM_ALIASES[key] ?? key;
}

function numberOrNull(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function seasonLabel(timestamp) {
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  const startYear = date.getUTCMonth() >= 6 ? year : year - 1;
  return startYear + "/" + String(startYear + 1).slice(-2);
}

function cleanMatches(rows) {
  const matches = rows.map((r, index) => ({
    index,
    date: r.Date,
    kickoff: kickoffTimestamp(r),
    season: seasonLabel(kickoffTimestamp(r)),
    home: normalizeTeamName(r.HomeTeam),
    away: normalizeTeamName(r.AwayTeam),
    homeName: r.HomeTeam,
    awayName: r.AwayTeam,
    homeGoals: numberOrNull(r.FTHG),
    awayGoals: numberOrNull(r.FTAG)
  })).filter((m) =>
    Number.isFinite(m.kickoff) && m.home && m.away &&
    Number.isInteger(m.homeGoals) && Number.isInteger(m.awayGoals) &&
    m.homeGoals >= 0 && m.awayGoals >= 0
  );
  matches.sort((a, b) => a.kickoff - b.kickoff || a.index - b.index);
  return matches;
}

function teamVenueStats(history, team, venue, cutoff, halfLifeDays) {
  const subset = history.filter((m) =>
    m.kickoff < cutoff && (venue === "home" ? m.home === team : m.away === team)
  );
  const forField = venue === "home" ? "homeGoals" : "awayGoals";
  const againstField = venue === "home" ? "awayGoals" : "homeGoals";
  const toObservations = (field) => subset.map((m) => ({
    date: new Date(m.kickoff).toISOString(),
    value: m[field]
  }));
  return {
    played: subset.length,
    scored: weightedMeanBefore(toObservations(forField), cutoff, halfLifeDays).mean,
    conceded: weightedMeanBefore(toObservations(againstField), cutoff, halfLifeDays).mean
  };
}

function fitRates(history, fixture, options = {}) {
  const cutoff = fixture.kickoff;
  const halfLifeDays = options.halfLifeDays ?? 180;
  const shrinkK = options.shrinkK ?? 6;
  const leagueHome = weightedMeanBefore(
    history.map((m) => ({ date: new Date(m.kickoff).toISOString(), value: m.homeGoals })),
    cutoff, halfLifeDays
  ).mean;
  const leagueAway = weightedMeanBefore(
    history.map((m) => ({ date: new Date(m.kickoff).toISOString(), value: m.awayGoals })),
    cutoff, halfLifeDays
  ).mean;
  if (!(leagueHome > 0) || !(leagueAway > 0)) return null;

  const home = teamVenueStats(history, fixture.home, "home", cutoff, halfLifeDays);
  const away = teamVenueStats(history, fixture.away, "away", cutoff, halfLifeDays);
  if (home.played < (options.minTeamMatches ?? 2) || away.played < (options.minTeamMatches ?? 2)) return null;

  const homeAttack = shrinkToPrior(home.scored, home.played, leagueHome, shrinkK) / leagueHome;
  const homeDefence = shrinkToPrior(home.conceded, home.played, leagueAway, shrinkK) / leagueAway;
  const awayAttack = shrinkToPrior(away.scored, away.played, leagueAway, shrinkK) / leagueAway;
  const awayDefence = shrinkToPrior(away.conceded, away.played, leagueHome, shrinkK) / leagueHome;

  return {
    leagueHome,
    leagueAway,
    homeAttack,
    homeDefence,
    awayAttack,
    awayDefence,
    lambdaHome: leagueHome * homeAttack * awayDefence,
    lambdaAway: leagueAway * awayAttack * homeDefence,
    homeMatches: home.played,
    awayMatches: away.played
  };
}

function metricsAccumulator() {
  return { count: 0, top1: 0, top3: 0, top5: 0, logLoss: 0, brier: 0, maeHome: 0, maeAway: 0, predictedHome: 0, predictedAway: 0 };
}

function addPrediction(metrics, distribution, actualHome, actualAway) {
  const actual = actualHome + "-" + actualAway;
  const ranked = distribution.scores;
  const scoreByKey = new Map(ranked.map((x) => [x.home + "-" + x.away, x]));
  const exact = scoreByKey.get(actual);
  const p = exact?.probability ?? 1e-15;
  const maxH = distribution.scores.reduce((best, x) => x.home > best ? x.home : best, 0);
  const maxA = distribution.scores.reduce((best, x) => x.away > best ? x.away : best, 0);
  let brier = 0;
  for (let h = 0; h <= maxH; h += 1) {
    for (let a = 0; a <= maxA; a += 1) {
      const item = scoreByKey.get(h + "-" + a);
      const forecast = item?.probability ?? 0;
      const observed = h === actualHome && a === actualAway ? 1 : 0;
      brier += (forecast - observed) ** 2;
    }
  }
  const topIndex = ranked.findIndex((x) => x.score === actual);
  metrics.count += 1;
  if (topIndex === 0) metrics.top1 += 1;
  if (topIndex >= 0 && topIndex < 3) metrics.top3 += 1;
  if (topIndex >= 0 && topIndex < 5) metrics.top5 += 1;
  metrics.logLoss += -Math.log(Math.max(p, 1e-15));
  metrics.brier += brier;
  metrics.maeHome += Math.abs(distribution.lambdaHome - actualHome);
  metrics.maeAway += Math.abs(distribution.lambdaAway - actualAway);
  metrics.predictedHome += distribution.lambdaHome;
  metrics.predictedAway += distribution.lambdaAway;
}

function finalize(metrics) {
  const n = metrics.count;
  if (!n) return { matches: 0 };
  return {
    matches: n,
    top1Rate: metrics.top1 / n,
    top3Rate: metrics.top3 / n,
    top5Rate: metrics.top5 / n,
    exactScoreLogLoss: metrics.logLoss / n,
    multiclassBrier: metrics.brier / n,
    homeGoalsMAE: metrics.maeHome / n,
    awayGoalsMAE: metrics.maeAway / n,
    meanPredictedHomeGoals: metrics.predictedHome / n,
    meanPredictedAwayGoals: metrics.predictedAway / n
  };
}


function rhoSummary(values) {
  if (!values.length) return {
    calibratedFixtures: 0, meanRho: 0, meanAppliedRho: 0,
    minRho: 0, maxRho: 0, lastRho: 0
  };
  const fitted = values.filter((x) => x.calibrated);
  const mean = (items) => items.length
    ? items.reduce((sum, x) => sum + x.rho, 0) / items.length
    : 0;
  return {
    calibratedFixtures: fitted.length,
    meanRho: mean(fitted),
    meanAppliedRho: mean(values),
    minRho: fitted.length ? Math.min(...fitted.map((x) => x.rho)) : 0,
    maxRho: fitted.length ? Math.max(...fitted.map((x) => x.rho)) : 0,
    lastRho: values[values.length - 1].rho,
    lastCalibrationSample: values[values.length - 1].observations,
    lastLowScoreSample: values[values.length - 1].lowScoreObservations
  };
}

export function runBacktest(rows, options = {}) {
  const matches = cleanMatches(rows);
  const warmup = options.warmupMatches ?? 60;
  const metrics = { baseline: metricsAccumulator(), teamModel: metricsAccumulator() };
  const bySeason = new Map();
  const rhoBySeason = new Map();
  const rhoHistory = { baseline: [], teamModel: [] };
  const rhoTrace = { baseline: [], teamModel: [] };
  const predictions = [];
  let skipped = 0;
  for (const fixture of matches) {
    const history = matches.filter((m) => m.kickoff < fixture.kickoff);
    if (history.length < warmup) { skipped += 1; continue; }
    const rates = fitRates(history, fixture, options);
    if (!rates) { skipped += 1; continue; }

    const baselineRho = fitDixonColesRho(
      rhoHistory.baseline.filter((observation) => observation.kickoff < fixture.kickoff), {
      minMatches: options.rhoMinMatches ?? 80,
      minLowScoreMatches: options.rhoMinLowScoreMatches ?? 12,
      maxAbsRho: options.rhoMaxAbs ?? 0.25,
      targetLambdaHome: rates.leagueHome,
      targetLambdaAway: rates.leagueAway
    });
    const teamRho = fitDixonColesRho(
      rhoHistory.teamModel.filter((observation) => observation.kickoff < fixture.kickoff), {
      minMatches: options.rhoMinMatches ?? 80,
      minLowScoreMatches: options.rhoMinLowScoreMatches ?? 12,
      maxAbsRho: options.rhoMaxAbs ?? 0.25,
      targetLambdaHome: rates.lambdaHome,
      targetLambdaAway: rates.lambdaAway
    });
    const baseline = scorelineDistribution({
      lambdaHome: rates.leagueHome,
      lambdaAway: rates.leagueAway,
      rho: baselineRho.rho
    });
    const teamModel = scorelineDistribution({
      lambdaHome: rates.lambdaHome,
      lambdaAway: rates.lambdaAway,
      rho: teamRho.rho
    });
    addPrediction(metrics.baseline, baseline, fixture.homeGoals, fixture.awayGoals);
    addPrediction(metrics.teamModel, teamModel, fixture.homeGoals, fixture.awayGoals);
    if (!bySeason.has(fixture.season)) bySeason.set(fixture.season, { baseline: metricsAccumulator(), teamModel: metricsAccumulator() });
    addPrediction(bySeason.get(fixture.season).baseline, baseline, fixture.homeGoals, fixture.awayGoals);
    addPrediction(bySeason.get(fixture.season).teamModel, teamModel, fixture.homeGoals, fixture.awayGoals);
    if (!rhoBySeason.has(fixture.season)) rhoBySeason.set(fixture.season, { baseline: [], teamModel: [] });
    rhoBySeason.get(fixture.season).baseline.push(baselineRho);
    rhoBySeason.get(fixture.season).teamModel.push(teamRho);
    rhoTrace.baseline.push(baselineRho);
    rhoTrace.teamModel.push(teamRho);
    // Add the just-observed outcome only after its own forecast has been made.
    // Its lambdas were fitted strictly before its kickoff, so it is valid
    // prequential calibration evidence for subsequent fixtures only.
    rhoHistory.baseline.push({
      kickoff: fixture.kickoff,
      lambdaHome: rates.leagueHome, lambdaAway: rates.leagueAway,
      homeGoals: fixture.homeGoals, awayGoals: fixture.awayGoals
    });
    rhoHistory.teamModel.push({
      kickoff: fixture.kickoff,
      lambdaHome: rates.lambdaHome, lambdaAway: rates.lambdaAway,
      homeGoals: fixture.homeGoals, awayGoals: fixture.awayGoals
    });
    if (options.includePredictions) {
      predictions.push({
        date: fixture.date, season: fixture.season, home: fixture.homeName, away: fixture.awayName,
        actual: fixture.homeGoals + "-" + fixture.awayGoals,
        baselineTop5: baseline.topScores.slice(0, 5),
        teamModelTop5: teamModel.topScores.slice(0, 5),
        lambdas: { home: rates.lambdaHome, away: rates.lambdaAway },
        rho: { baseline: baselineRho.rho, teamModel: teamRho.rho },
        rhoCalibration: { baseline: baselineRho, teamModel: teamRho },
        training: { matches: history.length, homeTeam: rates.homeMatches, awayTeam: rates.awayMatches }
      });
    }
  }
  return {
    competition: options.competition ?? "unknown",
    method: "chronological expanding-window with prequential Dixon-Coles rho calibration; strict kickoff cutoff",
    options: { warmupMatches: warmup, halfLifeDays: options.halfLifeDays ?? 180, shrinkK: options.shrinkK ?? 6, rhoMinMatches: options.rhoMinMatches ?? 80, rhoMinLowScoreMatches: options.rhoMinLowScoreMatches ?? 12, rhoMaxAbs: options.rhoMaxAbs ?? 0.25 },
    inputMatches: matches.length,
    scoredMatches: matches.length - skipped,
    skippedMatches: skipped,
    metrics: {
      leagueBaseline: finalize(metrics.baseline),
      venueAdjustedTeamModel: finalize(metrics.teamModel)
    },
    rhoCalibration: {
      leagueBaseline: rhoSummary(rhoTrace.baseline),
      venueAdjustedTeamModel: rhoSummary(rhoTrace.teamModel)
    },
    bySeason: Object.fromEntries([...bySeason.entries()].map(([season, value]) => [season, {
      leagueBaseline: finalize(value.baseline),
      venueAdjustedTeamModel: finalize(value.teamModel),
      rhoCalibration: {
        leagueBaseline: rhoSummary(rhoBySeason.get(season)?.baseline ?? []),
        venueAdjustedTeamModel: rhoSummary(rhoBySeason.get(season)?.teamModel ?? [])
      }
    }])),
    predictions
  };
}


/**
 * Produces a live forecast for one fixture from historical Football-Data rows.
 * The fixture must provide kickoff (ISO timestamp), home and away team names.
 * Historical outcomes at or after kickoff are excluded from both rates and rho.
 */
export function predictFixture(rows, fixture, options = {}) {
  if (!fixture || !Number.isFinite(Date.parse(fixture.kickoff)) ||
      !fixture.home || !fixture.away) {
    throw new TypeError("fixture requires an ISO kickoff, home and away team names");
  }
  const matches = cleanMatches(rows);
  const target = {
    kickoff: Date.parse(fixture.kickoff),
    home: normalizeTeamName(fixture.home),
    away: normalizeTeamName(fixture.away)
  };
  const history = matches.filter((match) => match.kickoff < target.kickoff);
  const warmup = options.warmupMatches ?? 60;
  if (history.length < warmup) {
    return { available: false, reason: "insufficient-history", historyMatches: history.length, requiredMatches: warmup };
  }

  const rates = fitRates(history, target, options);
  if (!rates) {
    return { available: false, reason: "insufficient-team-history", historyMatches: history.length };
  }

  // Reconstruct prequential calibration evidence: every historical match's
  // lambdas are fitted before its kickoff, then its result is added afterward.
  const rhoHistory = { baseline: [], teamModel: [] };
  for (const priorFixture of history) {
    const priorHistory = matches.filter((match) => match.kickoff < priorFixture.kickoff);
    if (priorHistory.length < warmup) continue;
    const priorRates = fitRates(priorHistory, priorFixture, options);
    if (!priorRates) continue;
    const observation = {
      kickoff: priorFixture.kickoff,
      homeGoals: priorFixture.homeGoals,
      awayGoals: priorFixture.awayGoals
    };
    rhoHistory.baseline.push({
      ...observation,
      lambdaHome: priorRates.leagueHome,
      lambdaAway: priorRates.leagueAway
    });
    rhoHistory.teamModel.push({
      ...observation,
      lambdaHome: priorRates.lambdaHome,
      lambdaAway: priorRates.lambdaAway
    });
  }

  const rhoOptions = {
    minMatches: options.rhoMinMatches ?? 80,
    minLowScoreMatches: options.rhoMinLowScoreMatches ?? 12,
    maxAbsRho: options.rhoMaxAbs ?? 0.25
  };
  const baselineRho = fitDixonColesRho(rhoHistory.baseline, {
    ...rhoOptions,
    targetLambdaHome: rates.leagueHome,
    targetLambdaAway: rates.leagueAway
  });
  const teamRho = fitDixonColesRho(rhoHistory.teamModel, {
    ...rhoOptions,
    targetLambdaHome: rates.lambdaHome,
    targetLambdaAway: rates.lambdaAway
  });

  // The backtest found no overall probability-quality gain from fitted rho.
  // Keep rho=0 as the serving default; expose fitted rho as an experiment.
  const useExperimentalRho = options.useExperimentalRho === true;
  const baseline = scorelineDistribution({
    lambdaHome: rates.leagueHome,
    lambdaAway: rates.leagueAway,
    rho: useExperimentalRho ? baselineRho.rho : 0
  });
  const teamModel = scorelineDistribution({
    lambdaHome: rates.lambdaHome,
    lambdaAway: rates.lambdaAway,
    rho: useExperimentalRho ? teamRho.rho : 0
  });

  return {
    available: true,
    engine: "EXACTUS",
    competition: options.competition ?? "E0",
    kickoff: new Date(target.kickoff).toISOString(),
    home: fixture.home,
    away: fixture.away,
    historyMatches: history.length,
    rates: {
      leagueHome: rates.leagueHome,
      leagueAway: rates.leagueAway,
      lambdaHome: rates.lambdaHome,
      lambdaAway: rates.lambdaAway,
      homeMatches: rates.homeMatches,
      awayMatches: rates.awayMatches
    },
    rho: {
      applied: useExperimentalRho ? teamRho.rho : 0,
      experimental: teamRho.rho,
      calibrated: teamRho.calibrated,
      reason: teamRho.reason,
      observations: teamRho.observations,
      lowScoreObservations: teamRho.lowScoreObservations,
      baselineExperimental: baselineRho.rho
    },
    rhoMode: useExperimentalRho ? "experimental-fitted" : "validated-default-zero",
    baseline: {
      lambdaHome: baseline.lambdaHome,
      lambdaAway: baseline.lambdaAway,
      rho: baseline.rho,
      omittedMass: baseline.omittedMass,
      top5: baseline.topScores.slice(0, 5)
    },
    teamModel: {
      lambdaHome: teamModel.lambdaHome,
      lambdaAway: teamModel.lambdaAway,
      rho: teamModel.rho,
      omittedMass: teamModel.omittedMass,
      top5: teamModel.topScores.slice(0, 5),
      distribution: teamModel.scores
    }
  };
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const files = process.argv.slice(2).filter((arg) => arg !== "--predictions");
  if (!files.length) {
    console.error("Usage: node worker/exactus/backtest.mjs season-1.csv season-2.csv [...season-N.csv] [--predictions]");
    process.exit(2);
  }
  const rows = files.flatMap((file) => readCsvFile(file));
  const result = runBacktest(rows, {
    competition: process.env.EXACTUS_COMPETITION ?? "E0",
    includePredictions: process.argv.includes("--predictions")
  });
  console.log(JSON.stringify({ ...result, sourceFiles: files }, null, 2));
}
