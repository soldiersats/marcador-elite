import {
  scorelineDistribution,
  weightedMeanBefore,
  shrinkToPrior
} from "./engine.mjs";

const TEAM_ALIASES = {
  "man utd": "manchester united", "man united": "manchester united",
  "man city": "manchester city", "nottm forest": "nottingham forest",
  "nott m forest": "nottingham forest", "wolves": "wolverhampton wanderers",
  "spurs": "tottenham hotspur", "tottenham": "tottenham hotspur",
  "newcastle utd": "newcastle united", "west brom": "west bromwich albion",
  "brighton": "brighton and hove albion"
};

export function normalizeTeamName(value) {
  const key = String(value ?? "").normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/&/g, " and ")
    .replace(/['’\x60]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return TEAM_ALIASES[key] ?? key;
}

export function parseFootballDataCsv(text) {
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
  if (rows.length < 2) return [];
  const headers = rows.shift().map((x) => x.trim().replace(/^\uFEFF/, ""));
  return rows.filter((r) => r.some((v) => v.trim() !== "")).map((values) => {
    const item = {};
    headers.forEach((h, i) => { item[h] = (values[i] ?? "").trim(); });
    return item;
  });
}

function kickoffOf(row) {
  const match = String(row.Date ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return NaN;
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
  const time = String(row.Time || "12:00").match(/^(\d{1,2}):(\d{2})$/);
  if (row.Time && !time) return NaN;
  const hour = time ? Number(time[1]) : 12, minute = time ? Number(time[2]) : 0;
  if (hour > 23 || minute > 59) return NaN;
  const value = Date.UTC(year, month - 1, day, hour, minute);
  const date = new Date(value);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day ? value : NaN;
}

function cleanRows(rows) {
  return rows.map((row, index) => ({
    index, kickoff: kickoffOf(row),
    home: normalizeTeamName(row.HomeTeam), away: normalizeTeamName(row.AwayTeam),
    homeGoals: row.FTHG === "" ? null : Number(row.FTHG),
    awayGoals: row.FTAG === "" ? null : Number(row.FTAG)
  })).filter((m) => Number.isFinite(m.kickoff) && m.home && m.away &&
    Number.isInteger(m.homeGoals) && m.homeGoals >= 0 &&
    Number.isInteger(m.awayGoals) && m.awayGoals >= 0)
    .sort((a, b) => a.kickoff - b.kickoff || a.index - b.index);
}

function venueStats(history, team, venue, cutoff, halfLifeDays) {
  const subset = history.filter((m) => m.kickoff < cutoff &&
    (venue === "home" ? m.home === team : m.away === team));
  const scored = venue === "home" ? "homeGoals" : "awayGoals";
  const conceded = venue === "home" ? "awayGoals" : "homeGoals";
  const values = (field) => subset.map((m) => ({
    date: new Date(m.kickoff).toISOString(), value: m[field]
  }));
  return {
    played: subset.length,
    scored: weightedMeanBefore(values(scored), cutoff, halfLifeDays).mean,
    conceded: weightedMeanBefore(values(conceded), cutoff, halfLifeDays).mean
  };
}

function fitRates(history, fixture, options) {
  const cutoff = fixture.kickoff;
  const halfLife = options.halfLifeDays ?? 180;
  const shrinkK = options.shrinkK ?? 6;
  const leagueHome = weightedMeanBefore(history.map((m) => ({
    date: new Date(m.kickoff).toISOString(), value: m.homeGoals
  })), cutoff, halfLife).mean;
  const leagueAway = weightedMeanBefore(history.map((m) => ({
    date: new Date(m.kickoff).toISOString(), value: m.awayGoals
  })), cutoff, halfLife).mean;
  if (!(leagueHome > 0) || !(leagueAway > 0)) return null;
  const home = venueStats(history, fixture.home, "home", cutoff, halfLife);
  const away = venueStats(history, fixture.away, "away", cutoff, halfLife);
  const minimum = options.minTeamMatches ?? 2;
  if (home.played < minimum || away.played < minimum ||
      !Number.isFinite(home.scored) || !Number.isFinite(home.conceded) ||
      !Number.isFinite(away.scored) || !Number.isFinite(away.conceded)) return null;
  const homeAttack = shrinkToPrior(home.scored, home.played, leagueHome, shrinkK) / leagueHome;
  const homeDefence = shrinkToPrior(home.conceded, home.played, leagueAway, shrinkK) / leagueAway;
  const awayAttack = shrinkToPrior(away.scored, away.played, leagueAway, shrinkK) / leagueAway;
  const awayDefence = shrinkToPrior(away.conceded, away.played, leagueHome, shrinkK) / leagueHome;
  return {
    leagueHome, leagueAway,
    lambdaHome: leagueHome * homeAttack * awayDefence,
    lambdaAway: leagueAway * awayAttack * homeDefence,
    homeMatches: home.played, awayMatches: away.played
  };
}

/** Production-safe EXACTUS prediction: strictly pre-kickoff, rho=0 by default. */
export function predictFixture(rows, fixture, options = {}) {
  if (!fixture || !Number.isFinite(Date.parse(fixture.kickoff)) ||
      !fixture.home || !fixture.away) {
    throw new TypeError("fixture requires ISO kickoff, home and away");
  }
  const kickoff = Date.parse(fixture.kickoff);
  const home = normalizeTeamName(fixture.home), away = normalizeTeamName(fixture.away);
  const matches = cleanRows(rows);
  const history = matches.filter((m) => m.kickoff < kickoff);
  const required = options.warmupMatches ?? 60;
  if (history.length < required) return {
    available: false, reason: "insufficient-history",
    historyMatches: history.length, requiredMatches: required
  };
  const rates = fitRates(history, { kickoff, home, away }, options);
  if (!rates) return {
    available: false, reason: "insufficient-team-history",
    historyMatches: history.length
  };
  const distribution = scorelineDistribution({
    lambdaHome: rates.lambdaHome, lambdaAway: rates.lambdaAway, rho: 0
  });
  return {
    available: true, engine: "EXACTUS", rho: 0,
    rhoMode: "validated-default-zero",
    kickoff: new Date(kickoff).toISOString(),
    home: fixture.home, away: fixture.away,
    historyMatches: history.length,
    rates,
    omittedMass: distribution.omittedMass,
    tailToleranceMet: distribution.tailToleranceMet,
    top5: distribution.topScores.slice(0, 5),
    distribution: distribution.scores
  };
}
