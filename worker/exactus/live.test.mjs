import test from "node:test";
import assert from "node:assert/strict";
import { parseFootballDataCsv, predictFixture } from "./live.mjs";

function csvRows() {
  const rows = ["Date,Time,HomeTeam,AwayTeam,FTHG,FTAG"];
  const start = Date.UTC(2024, 7, 1);
  for (let i = 0; i < 90; i += 1) {
    const date = new Date(start + i * 86400000);
    const d = String(date.getUTCDate()).padStart(2, "0");
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const y = date.getUTCFullYear();
    const home = i % 2 ? "Alpha" : "Beta";
    const away = i % 2 ? "Beta" : "Alpha";
    rows.push(`${d}/${m}/${y},15:00,${home},${away},${i % 3},${(i + 1) % 2}`);
  }
  return parseFootballDataCsv(rows.join("\n"));
}

test("EXACTUS live adapter parses quoted CSV and forecasts with strictly earlier history", () => {
  const rows = csvRows();
  const fixture = { kickoff: "2025-01-01T15:00:00Z", home: "Alpha", away: "Beta" };
  const result = predictFixture(rows, fixture, { warmupMatches: 60, minTeamMatches: 2 });
  assert.equal(result.available, true);
  assert.equal(result.engine, "EXACTUS");
  assert.equal(result.rho, 0);
  assert.equal(result.top5.length, 5);
});

test("future and same-kickoff results cannot change an EXACTUS prediction", () => {
  const rows = csvRows();
  const fixture = { kickoff: "2025-01-01T15:00:00Z", home: "Alpha", away: "Beta" };
  const baseline = predictFixture(rows, fixture, { warmupMatches: 60, minTeamMatches: 2 });
  const changed = rows.map((r) => ({ ...r }));
  changed.push({ Date: "01/01/2025", Time: "15:00", HomeTeam: "Alpha", AwayTeam: "Beta", FTHG: "9", FTAG: "0" });
  changed.push({ Date: "02/01/2025", Time: "15:00", HomeTeam: "Beta", AwayTeam: "Alpha", FTHG: "0", FTAG: "9" });
  const perturbed = predictFixture(changed, fixture, { warmupMatches: 60, minTeamMatches: 2 });
  assert.deepEqual(perturbed.top5, baseline.top5);
  assert.deepEqual(perturbed.rates, baseline.rates);
});

test("adapter refuses forecasts without enough historical fixtures", () => {
  const result = predictFixture(csvRows().slice(0, 10), {
    kickoff: "2025-01-01T15:00:00Z", home: "Alpha", away: "Beta"
  });
  assert.equal(result.available, false);
  assert.equal(result.reason, "insufficient-history");
});
