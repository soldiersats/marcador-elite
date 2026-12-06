import legacyWorker from "./worker.js";
import { parseFootballDataCsv, predictFixture } from "./exactus/live.mjs";

const FOOTBALL_DATA = "https://www.football-data.co.uk/mmz4281";
const CSV_TTL_SECONDS = 21600;

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store"
    }
  });
}

export function isValidFixtureId(value) {
  return /^\d+$/.test(String(value ?? ""));
}

export function seasonCodesForKickoff(kickoff) {
  const date = new Date(kickoff);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Invalid fixture kickoff");
  const year = date.getUTCFullYear();
  const start = date.getUTCMonth() >= 6 ? year : year - 1;
  return [start - 3, start - 2, start - 1, start].map((first) =>
    String(first).slice(-2) + String(first + 1).slice(-2)
  );
}

async function loadSeason(season, env, optional = false) {
  const key = "exactus:football-data:E0:" + season;
  if (env.MARCADOR_KV) {
    const cached = await env.MARCADOR_KV.get(key);
    if (cached) return cached;
  }
  const result = await fetch(FOOTBALL_DATA + "/" + season + "/E0.csv");
  if (!result.ok) {
    if (optional && result.status === 404) return null;
    throw new Error("Football-Data CSV unavailable for season " + season + " (" + result.status + ")");
  }
  const csv = new TextDecoder("windows-1252").decode(await result.arrayBuffer());
  if (env.MARCADOR_KV) {
    await env.MARCADOR_KV.put(key, csv, { expirationTtl: CSV_TTL_SECONDS });
  }
  return csv;
}

async function exactusPredict(request, env) {
  const url = new URL(request.url);
  const fixtureId = url.searchParams.get("fixture");
  if (!isValidFixtureId(fixtureId)) {
    return response({ error: "missing_fixture", message: "Usa /api/exactus/predict?fixture=<id>" }, 400);
  }

  // Reuse the original fixture lookup, API quota controls, team aliases and metadata.
  const legacyUrl = new URL("/api/predict?fixture=" + encodeURIComponent(fixtureId), url.origin);
  const metadataResponse = await legacyWorker.fetch(new Request(legacyUrl), env);
  const metadata = await metadataResponse.json();
  if (!metadataResponse.ok || metadata.error) {
    return response({ ...metadata, engine: "EXACTUS", canary: true }, metadataResponse.status || 502);
  }
  if (metadata.league !== "E0") {
    return response({
      error: "league_not_validated",
      message: "EXACTUS canary solo está validado para Premier League (E0).",
      league: metadata.league ?? null,
      engine: "EXACTUS"
    }, 422);
  }

  const seasons = seasonCodesForKickoff(metadata.kickoff);
  const csvFiles = await Promise.all(seasons.map((season, index) =>
    loadSeason(season, env, index === seasons.length - 1)
  ));
  const availableSeasons = seasons.filter((season, index) => csvFiles[index] !== null);
  const rows = csvFiles.filter((csv) => csv !== null)
    .flatMap((csv) => parseFootballDataCsv(csv));
  const prediction = predictFixture(rows, {
    kickoff: metadata.kickoff,
    home: metadata.home,
    away: metadata.away
  }, { warmupMatches: 60, minTeamMatches: 2, halfLifeDays: 180, shrinkK: 6 });

  return response({
    service: "MARCADOR ELITE",
    engine: "EXACTUS",
    canary: true,
    production: false,
    version: "1.0.0",
    fixture: metadata.fixture,
    league: metadata.league,
    leagueName: metadata.leagueName,
    kickoff: metadata.kickoff,
    home: metadata.home,
    away: metadata.away,
    homeLogo: metadata.homeLogo,
    awayLogo: metadata.awayLogo,
    seasons: availableSeasons,
    requestedSeasons: seasons,
    sourceRows: rows.length,
    ...prediction
  });
}

export default {
  async scheduled(event, env, ctx) {
    return legacyWorker.scheduled?.(event, env, ctx);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "*"
        }
      });
    }
    if (url.pathname.replace(/\/+$/, "") === "/api/exactus/predict") {
      try {
        return await exactusPredict(request, env);
      } catch (error) {
        return response({
          error: "exactus_canary_failed",
          message: String(error?.message ?? error),
          engine: "EXACTUS",
          canary: true
        }, 502);
      }
    }
    return legacyWorker.fetch(request, env, ctx);
  }
};
