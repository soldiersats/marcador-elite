import test from "node:test";
import assert from "node:assert/strict";
import { runBacktest, predictFixture, parseCsv, normalizeTeamName, decodeCsvBuffer } from "./backtest.mjs";


test("live fixture adapter uses only strictly earlier history and defaults rho to zero", () => {
  const rows = makeRows();
  const kickoff = new Date(Date.UTC(2025, 7, 1) + 125 * 86400000).toISOString();
  const fixture = { kickoff, home: "Alpha", away: "Beta" };
  const options = { warmupMatches: 20, minTeamMatches: 1, rhoMinMatches: 5, rhoMinLowScoreMatches: 2 };
  const original = predictFixture(rows, fixture, options);
  assert.equal(original.available, true);
  assert.equal(original.engine, "EXACTUS");
  assert.equal(original.rho.applied, 0);
  assert.equal(original.rhoMode, "validated-default-zero");
  assert.equal(original.teamModel.top5.length, 5);

  const changed = rows.map((row) => ({ ...row }));
  changed.push({
    Date: "10/12/2025", Time: "15:00", HomeTeam: "Alpha", AwayTeam: "Beta",
    FTHG: "8", FTAG: "7"
  });
  const perturbed = predictFixture(changed, fixture, options);
  assert.deepEqual(perturbed.teamModel.top5, original.teamModel.top5);
  assert.deepEqual(perturbed.rho, original.rho);
});

test("live fixture adapter refuses to forecast without sufficient pre-kickoff history", () => {
  const result = predictFixture(makeRows().slice(0, 10), {
    kickoff: new Date(Date.UTC(2026, 0, 1)).toISOString(),
    home: "Alpha",
    away: "Beta"
  });
  assert.equal(result.available, false);
  assert.equal(result.reason, "insufficient-history");
});

test("CSV parser handles commas and escaped quotes inside quoted fields", () => {
  const rows = parseCsv('Date,HomeTeam,Note\r\n01/01/2025,"Team, A","He said ""go"""\r\n');
  assert.equal(rows[0].HomeTeam, "Team, A");
  assert.equal(rows[0].Note, 'He said "go"');
});

test("CSV decoder preserves UTF-8 and falls back to Windows-1252", () => {
  const utf8 = Buffer.from("HomeTeam\nBrighton & Hove Albion\n", "utf8");
  assert.equal(decodeCsvBuffer(utf8), "HomeTeam\nBrighton & Hove Albion\n");

  const windows1252 = Buffer.from([0x48, 0x6f, 0x6d, 0x65, 0x54, 0x65, 0x61, 0x6d, 0x0a, 0x4e, 0x6f, 0x74, 0x74, 0x92, 0x6d, 0x20, 0x46, 0x6f, 0x72, 0x65, 0x73, 0x74, 0x0a]);
  assert.equal(decodeCsvBuffer(windows1252), "HomeTeam\nNott’m Forest\n");
});

test("team aliases are canonicalized across season files", () => {
  assert.equal(normalizeTeamName("Nott'm Forest"), normalizeTeamName("Nottingham Forest"));
  assert.equal(normalizeTeamName("Wolves"), normalizeTeamName("Wolverhampton Wanderers"));
  assert.equal(normalizeTeamName("Man Utd"), normalizeTeamName("Manchester United"));
});

const makeRows = () => {
  const rows = [];
  const start = Date.UTC(2025, 7, 1);
  for (let i = 0; i < 120; i += 1) {
    const home = i % 2 === 0 ? "Alpha" : "Beta";
    const away = i % 2 === 0 ? "Beta" : "Alpha";
    const date = new Date(start + i * 86400000);
    const dd = String(date.getUTCDate()).padStart(2, "0");
    const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = date.getUTCFullYear();
    rows.push({
      Date: dd + "/" + mm + "/" + yyyy,
      Time: "15:00",
      HomeTeam: home,
      AwayTeam: away,
      FTHG: String(i % 3 === 0 ? 2 : 1),
      FTAG: String(i % 4 === 0 ? 1 : 0)
    });
  }
  return rows;
};

test("backtest evaluates only after warmup and returns proper score metrics", () => {
  const result = runBacktest(makeRows(), { warmupMatches: 30, minTeamMatches: 1 });
  assert.equal(result.inputMatches, 120);
  assert.ok(result.scoredMatches > 0);
  assert.equal(result.metrics.leagueBaseline.matches, result.scoredMatches);
  assert.ok(result.metrics.venueAdjustedTeamModel.exactScoreLogLoss > 0);
  assert.ok(result.metrics.venueAdjustedTeamModel.multiclassBrier >= 0);
});

test("backtest reports metrics independently for each football season", () => {
  const rows = makeRows().map((row, i) => {
    const timestamp = i < 60
      ? Date.UTC(2025, 3, 1) + i * 86400000
      : Date.UTC(2025, 7, 1) + (i - 60) * 86400000;
    const date = new Date(timestamp);
    return {
      ...row,
      Date: String(date.getUTCDate()).padStart(2, "0") + "/" +
        String(date.getUTCMonth() + 1).padStart(2, "0") + "/" +
        date.getUTCFullYear()
    };
  });
  const result = runBacktest(rows, { warmupMatches: 20, minTeamMatches: 1 });
  assert.deepEqual(Object.keys(result.bySeason), ["2024/25", "2025/26"]);
  const seasonMatchCount = Object.values(result.bySeason)
    .reduce((sum, season) => sum + season.leagueBaseline.matches, 0);
  assert.equal(seasonMatchCount, result.scoredMatches);
});

test("predictions are generated only from prior kickoffs", () => {
  const result = runBacktest(makeRows(), { warmupMatches: 30, minTeamMatches: 1, includePredictions: true });
  assert.ok(result.predictions.length > 0);
  for (const p of result.predictions) {
    assert.ok(p.training.matches >= 30);
  }
});


test("walk-forward Dixon-Coles rho uses only earlier scored fixtures", () => {
  const result = runBacktest(makeRows(), {
    warmupMatches: 30, minTeamMatches: 1,
    rhoMinMatches: 5, rhoMinLowScoreMatches: 2,
    includePredictions: true
  });
  assert.ok(result.predictions.length > 0);
  const first = result.predictions[0];
  assert.equal(first.rhoCalibration.baseline.observations, 0);
  assert.equal(first.rhoCalibration.teamModel.observations, 0);
  for (let i = 0; i < result.predictions.length; i += 1) {
    const prediction = result.predictions[i];
    assert.ok(prediction.rhoCalibration.baseline.observations <= i);
    assert.ok(prediction.rhoCalibration.teamModel.observations <= i);
    assert.ok(Math.abs(prediction.rho.baseline) <= 0.25);
    assert.ok(Math.abs(prediction.rho.teamModel) <= 0.25);
  }
  assert.equal(
    result.rhoCalibration.venueAdjustedTeamModel.calibratedFixtures,
    result.scoredMatches - 5
  );
});

test("missing team history is skipped instead of using future or mixed data", () => {
  const rows = makeRows().slice(0, 70);
  rows[69].HomeTeam = "New Team";
  const result = runBacktest(rows, { warmupMatches: 20, minTeamMatches: 2 });
  assert.ok(result.skippedMatches > 0);
});


test("simultaneous kickoffs cannot leak the earlier row's result into rho calibration", () => {
  const rows = makeRows();
  rows[71].Date = rows[70].Date;
  rows[71].Time = rows[70].Time;
  const options = {
    warmupMatches: 20,
    minTeamMatches: 1,
    rhoMinMatches: 5,
    rhoMinLowScoreMatches: 2,
    includePredictions: true
  };
  const original = runBacktest(rows, options);

  const changed = rows.map((row) => ({ ...row }));
  changed[70].FTHG = "6";
  changed[70].FTAG = "5";
  const perturbed = runBacktest(changed, options);

  const target = (result) => result.predictions.find((p) =>
    p.date === rows[71].Date && p.home === "Beta" && p.away === "Alpha"
  );
  assert.ok(target(original));
  assert.ok(target(perturbed));
  assert.deepEqual(target(perturbed).rhoCalibration, target(original).rhoCalibration);
  assert.deepEqual(target(perturbed).rho, target(original).rho);
  assert.deepEqual(target(perturbed).teamModelTop5, target(original).teamModelTop5);
});

test("corrupting all future results leaves every earlier forecast unchanged", () => {
  const rows = makeRows();
  const options = {
    warmupMatches: 30,
    minTeamMatches: 1,
    includePredictions: true
  };
  const original = runBacktest(rows, options);
  const changed = rows.map((row) => ({ ...row }));
  for (let i = 80; i < changed.length; i += 1) {
    changed[i].FTHG = String(5 + (i % 2));
    changed[i].FTAG = String(4 + (i % 3));
  }
  const perturbed = runBacktest(changed, options);
  assert.deepEqual(
    perturbed.predictions.slice(0, 50),
    original.predictions.slice(0, 50)
  );
});
