import { parseFootballDataCsv, predictFixture } from "./live.mjs";

var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/worker.js
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var __defProp22 = Object.defineProperty;
var __name22 = /* @__PURE__ */ __name2((target, value) => __defProp22(target, "name", { value, configurable: true }), "__name");
var __defProp222 = Object.defineProperty;
var __name222 = /* @__PURE__ */ __name22((target, value) => __defProp222(target, "name", { value, configurable: true }), "__name");
var __defProp2222 = Object.defineProperty;
var __name2222 = /* @__PURE__ */ __name222((target, value) => __defProp2222(target, "name", { value, configurable: true }), "__name");
var __defProp22222 = Object.defineProperty;
var __name22222 = /* @__PURE__ */ __name2222((target, value) => __defProp22222(target, "name", { value, configurable: true }), "__name");
var __defProp222222 = Object.defineProperty;
var __name222222 = /* @__PURE__ */ __name22222((target, value) => __defProp222222(target, "name", { value, configurable: true }), "__name");
var __defProp2222222 = Object.defineProperty;
var __name2222222 = /* @__PURE__ */ __name222222((target, value) => __defProp2222222(target, "name", { value, configurable: true }), "__name");
var __defProp22222222 = Object.defineProperty;
var __name22222222 = /* @__PURE__ */ __name2222222((target, value) => __defProp22222222(target, "name", { value, configurable: true }), "__name");
var __defProp222222222 = Object.defineProperty;
var __name222222222 = /* @__PURE__ */ __name22222222((target, value) => __defProp222222222(target, "name", { value, configurable: true }), "__name");
var __defProp2222222222 = Object.defineProperty;
var __name2222222222 = /* @__PURE__ */ __name222222222((target, value) => __defProp2222222222(target, "name", { value, configurable: true }), "__name");
var VERSION = "5.8.0";
var FDCO = "https://www.football-data.co.uk/mmz4281";
var FDCO_NEW = "https://www.football-data.co.uk/new";
var API = "https://v3.football.api-sports.io";
var TZ = "Europe/Berlin";
var MAX_GOALS = 7;
var DC_RHO = 0;
var DECAY = 0.88;
var FORM_MATCHES = 20;
var SHRINK_TEAM_K = 6;
var DAILY_LIMIT = 5;
var FIXTURE_TTL = 43200;
var CSV_TTL = 43200;
var LEAGUES = [
  { code: "E0", api: 39, name: "Premier League", country: "England" },
  { code: "E1", api: 40, name: "Championship", country: "England" },
  { code: "E2", api: 41, name: "League One", country: "England" },
  { code: "E3", api: 42, name: "League Two", country: "England" }, { code: "FA", api: 45, name: "FA Cup", country: "England" }, { code: "EFLC", api: 48, name: "EFL Cup", country: "England" },
  { code: "EC", api: 43, name: "National League", country: "England" },
  { code: "SC0", api: 179, name: "Scottish Premiership", country: "Scotland" },
  { code: "SC1", api: 180, name: "Scottish Championship", country: "Scotland" },
  { code: "SC2", api: 181, name: "Scottish League One", country: "Scotland" },
  { code: "SC3", api: 182, name: "Scottish League Two", country: "Scotland" },
  { code: "D1", api: 78, name: "Bundesliga", country: "Germany" },
  { code: "D2", api: 79, name: "2. Bundesliga", country: "Germany" },
  { code: "I1", api: 135, name: "Serie A", country: "Italy" },
  { code: "I2", api: 136, name: "Serie B", country: "Italy" },
  { code: "SP1", api: 140, name: "La Liga", country: "Spain" },
  { code: "SP2", api: 141, name: "La Liga 2", country: "Spain" },
  { code: "F1", api: 61, name: "Ligue 1", country: "France" },
  { code: "F2", api: 62, name: "Ligue 2", country: "France" },
  { code: "N1", api: 88, name: "Eredivisie", country: "Netherlands" },
  { code: "B1", api: 144, name: "Belgian Pro League", country: "Belgium" },
  { code: "P1", api: 94, name: "Primeira Liga", country: "Portugal" },
  { code: "T1", api: 203, name: "Super Lig", country: "Turkey" },
  { code: "G1", api: 197, name: "Super League Greece", country: "Greece" },
  { code: "ARG", api: 128, name: "Liga Profesional", country: "Argentina" },
  { code: "AUT", api: 218, name: "Bundesliga", country: "Austria" },
  { code: "BRA", api: 71, name: "Serie A", country: "Brazil" },
  { code: "CHN", api: 169, name: "Super League", country: "China" },
  { code: "DNK", api: 119, name: "Superliga", country: "Denmark" },
  { code: "FIN", api: 244, name: "Veikkausliiga", country: "Finland" },
  { code: "IRL", api: 357, name: "Premier Division", country: "Ireland" },
  { code: "JPN", api: 98, name: "J1 League", country: "Japan" },
  { code: "MEX", api: 262, name: "Liga MX", country: "Mexico" },
  { code: "NOR", api: 103, name: "Eliteserien", country: "Norway" },
  { code: "POL", api: 106, name: "Ekstraklasa", country: "Poland" },
  { code: "ROU", api: 283, name: "Liga I", country: "Romania" },
  { code: "RUS", api: 235, name: "Premier League", country: "Russia" },
  { code: "SWE", api: 113, name: "Allsvenskan", country: "Sweden" },
  { code: "SWZ", api: 207, name: "Super League", country: "Switzerland" },
  { code: "USA", api: 253, name: "Major League Soccer", country: "USA" }
];
var BY_API = new Map(LEAGUES.map((l) => [l.api, l]));
var NEW_LEAGUES = /* @__PURE__ */ new Set(["ARG", "AUT", "BRA", "CHN", "DNK", "FIN", "IRL", "JPN", "MEX", "NOR", "POL", "ROU", "RUS", "SWE", "SWZ", "USA"]);
var ALIASES = {
  "manchester united": "Man United",
  "manchester city": "Man City",
  "newcastle": "Newcastle",
  "newcastle united": "Newcastle",
  "nottingham forest": "Nott'm Forest",
  "tottenham": "Tottenham",
  "wolverhampton wanderers": "Wolves",
  "wolves": "Wolves",
  "west ham": "West Ham",
  "west ham united": "West Ham",
  "brighton": "Brighton",
  "brighton & hove albion": "Brighton",
  "sheffield united": "Sheffield United",
  "sheffield wednesday": "Sheffield Weds",
  "queens park rangers": "QPR",
  "west bromwich albion": "West Brom",
  "west brom": "West Brom",
  "stoke": "Stoke",
  "stoke city": "Stoke",
  "swansea": "Swansea",
  "swansea city": "Swansea",
  "hull": "Hull",
  "hull city": "Hull",
  "cardiff": "Cardiff",
  "cardiff city": "Cardiff",
  "leeds": "Leeds",
  "leeds united": "Leeds",
  "norwich": "Norwich",
  "norwich city": "Norwich",
  "ipswich": "Ipswich",
  "ipswich town": "Ipswich",
  "blackburn": "Blackburn",
  "blackburn rovers": "Blackburn",
  "bolton": "Bolton",
  "bolton wanderers": "Bolton",
  "preston": "Preston",
  "preston north end": "Preston",
  "millwall": "Millwall",
  "middlesbrough": "Middlesbrough",
  "coventry": "Coventry",
  "coventry city": "Coventry",
  "liverpool": "Liverpool",
  "everton": "Everton",
  "arsenal": "Arsenal",
  "chelsea": "Chelsea",
  "aston villa": "Aston Villa",
  "crystal palace": "Crystal Palace",
  "bournemouth": "Bournemouth",
  "afc bournemouth": "Bournemouth",
  "burnley": "Burnley",
  "sunderland": "Sunderland",
  "fulham": "Fulham",
  "brentford": "Brentford",
  "luton": "Luton",
  "luton town": "Luton",
  "birmingham": "Birmingham",
  "birmingham city": "Birmingham",
  "derby": "Derby",
  "derby county": "Derby",
  "portsmouth": "Portsmouth",
  "southampton": "Southampton",
  "watford": "Watford",
  "reading": "Reading",
  "wigan": "Wigan",
  "wigan athletic": "Wigan",
  "barnsley": "Barnsley",
  "rotherham": "Rotherham",
  "rotherham united": "Rotherham",
  "doncaster": "Doncaster",
  "doncaster rovers": "Doncaster",
  "tranmere": "Tranmere",
  "tranmere rovers": "Tranmere",
  "bristol city": "Bristol City",
  "bristol rovers": "Bristol Rovers",
  "peterborough": "Peterborough",
  "peterborough united": "Peterborough",
  "oxford": "Oxford",
  "oxford united": "Oxford Utd",
  "cambridge": "Cambridge",
  "cambridge united": "Cambridge",
  "charlton": "Charlton",
  "charlton athletic": "Charlton",
  "milton keynes dons": "Milton Keynes Dons",
  "mk dons": "Milton Keynes Dons",
  "wrexham": "Wrexham",
  "stockport": "Stockport",
  "stockport county": "Stockport",
  "salford city": "Salford",
  "salford": "Salford",
  "forest green": "Forest Green",
  "forest green rovers": "Forest Green",
  "ac milan": "Milan",
  "milan": "Milan",
  "inter": "Inter",
  "internazionale": "Inter",
  "internazionale milano": "Inter",
  "juventus": "Juventus",
  "napoli": "Napoli",
  "roma": "Roma",
  "as roma": "Roma",
  "lazio": "Lazio",
  "atalanta": "Atalanta",
  "fiorentina": "Fiorentina",
  "torino": "Torino",
  "bologna": "Bologna",
  "udinese": "Udinese",
  "genoa": "Genoa",
  "cagliari": "Cagliari",
  "lecce": "Lecce",
  "verona": "Verona",
  "hellas verona": "Verona",
  "empoli": "Empoli",
  "parma": "Parma",
  "como": "Como",
  "venezia": "Venezia",
  "monza": "Monza",
  "sassuolo": "Sassuolo",
  "salernitana": "Salernitana",
  "frosinone": "Frosinone",
  "bayern munich": "Bayern Munich",
  "bayern": "Bayern Munich",
  "borussia dortmund": "Dortmund",
  "dortmund": "Dortmund",
  "rb leipzig": "RB Leipzig",
  "leipzig": "RB Leipzig",
  "bayer leverkusen": "Leverkusen",
  "leverkusen": "Leverkusen",
  "eintracht frankfurt": "Ein Frankfurt",
  "frankfurt": "Ein Frankfurt",
  "borussia monchengladbach": "M'gladbach",
  "monchengladbach": "M'gladbach",
  "werder bremen": "Werder Bremen",
  "wolfsburg": "Wolfsburg",
  "vfl wolfsburg": "Wolfsburg",
  "mainz": "Mainz",
  "mainz 05": "Mainz",
  "augsburg": "Augsburg",
  "freiburg": "Freiburg",
  "hoffenheim": "Hoffenheim",
  "union berlin": "Union Berlin",
  "stuttgart": "Stuttgart",
  "bochum": "Bochum",
  "heidenheim": "Heidenheim",
  "koln": "FC Koln",
  "cologne": "FC Koln",
  "1. fc koln": "FC Koln",
  "darmstadt": "Darmstadt",
  "paris saint germain": "Paris SG",
  "psg": "Paris SG",
  "marseille": "Marseille",
  "olympique marseille": "Marseille",
  "lyon": "Lyon",
  "olympique lyonnais": "Lyon",
  "monaco": "Monaco",
  "lille": "Lille",
  "nice": "Nice",
  "lens": "Lens",
  "rennes": "Rennes",
  "nantes": "Nantes",
  "strasbourg": "Strasbourg",
  "montpellier": "Montpellier",
  "toulouse": "Toulouse",
  "reims": "Reims",
  "brest": "Brest",
  "auxerre": "Auxerre",
  "angers": "Angers",
  "le havre": "Le Havre",
  "saint etienne": "St Etienne",
  "real madrid": "Real Madrid",
  "barcelona": "Barcelona",
  "atletico madrid": "Ath Madrid",
  "atletico": "Ath Madrid",
  "sevilla": "Sevilla",
  "real betis": "Betis",
  "betis": "Betis",
  "real sociedad": "Sociedad",
  "athletic bilbao": "Ath Bilbao",
  "athletic club": "Ath Bilbao",
  "valencia": "Valencia",
  "villarreal": "Villarreal",
  "girona": "Girona",
  "osasuna": "Osasuna",
  "celta vigo": "Celta",
  "celta": "Celta",
  "mallorca": "Mallorca",
  "rayo vallecano": "Vallecano",
  "getafe": "Getafe",
  "alaves": "Alaves",
  "las palmas": "Las Palmas",
  "espanyol": "Espanol",
  "leganes": "Leganes",
  "valladolid": "Valladolid",
  "elche": "Elche",
  "ajax": "Ajax",
  "psv": "PSV Eindhoven",
  "psv eindhoven": "PSV Eindhoven",
  "feyenoord": "Feyenoord",
  "az alkmaar": "AZ Alkmaar",
  "twente": "Twente",
  "utrecht": "Utrecht",
  "benfica": "Benfica",
  "porto": "Porto",
  "fc porto": "Porto",
  "sporting cp": "Sp Lisbon",
  "sporting lisbon": "Sp Lisbon",
  "braga": "Braga",
  "vitoria guimaraes": "Guimaraes",
  "galatasaray": "Galatasaray",
  "fenerbahce": "Fenerbahce",
  "besiktas": "Besiktas",
  "trabzonspor": "Trabzonspor",
  "olympiacos": "Olympiakos",
  "olympiakos": "Olympiakos",
  "panathinaikos": "Panathinaikos",
  "aek athens": "AEK",
  "paok": "PAOK",
  "celtic": "Celtic",
  "rangers": "Rangers",
  "club brugge": "Club Brugge",
  "anderlecht": "Anderlecht",
  "gent": "Gent",
  "genk": "Genk"
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store"
    }
  });
}
__name(json, "json");
__name2(json, "json");
__name22(json, "json");
__name222(json, "json");
__name2222(json, "json");
__name22222(json, "json");
__name222222(json, "json");
__name2222222(json, "json");
__name22222222(json, "json");
__name222222222(json, "json");
__name2222222222(json, "json");
function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|cf|sc|afc|ac|as|ss|ssc|us|cd|ud|sv|vfl|vfb|tsg|fsv|bk|if|ff|fk|sk)\b/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
__name(norm, "norm");
__name2(norm, "norm");
__name22(norm, "norm");
__name222(norm, "norm");
__name2222(norm, "norm");
__name22222(norm, "norm");
__name222222(norm, "norm");
__name2222222(norm, "norm");
__name22222222(norm, "norm");
__name222222222(norm, "norm");
__name2222222222(norm, "norm");
function resolveTeam(apiName) {
  return ALIASES[norm(apiName)] || apiName;
}
__name(resolveTeam, "resolveTeam");
__name2(resolveTeam, "resolveTeam");
__name22(resolveTeam, "resolveTeam");
__name222(resolveTeam, "resolveTeam");
__name2222(resolveTeam, "resolveTeam");
__name22222(resolveTeam, "resolveTeam");
__name222222(resolveTeam, "resolveTeam");
__name2222222(resolveTeam, "resolveTeam");
__name22222222(resolveTeam, "resolveTeam");
__name222222222(resolveTeam, "resolveTeam");
__name2222222222(resolveTeam, "resolveTeam");
function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(/* @__PURE__ */ new Date());
}
__name(todayISO, "todayISO");
__name2(todayISO, "todayISO");
__name22(todayISO, "todayISO");
__name222(todayISO, "todayISO");
__name2222(todayISO, "todayISO");
__name22222(todayISO, "todayISO");
__name222222(todayISO, "todayISO");
__name2222222(todayISO, "todayISO");
__name22222222(todayISO, "todayISO");
__name222222222(todayISO, "todayISO");
__name2222222222(todayISO, "todayISO");
function seasonCode(d) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const start = m >= 7 ? y : y - 1;
  return String(start % 100).padStart(2, "0") + String((start + 1) % 100).padStart(2, "0");
}
__name(seasonCode, "seasonCode");
__name2(seasonCode, "seasonCode");
__name22(seasonCode, "seasonCode");
__name222(seasonCode, "seasonCode");
__name2222(seasonCode, "seasonCode");
__name22222(seasonCode, "seasonCode");
__name222222(seasonCode, "seasonCode");
__name2222222(seasonCode, "seasonCode");
__name22222222(seasonCode, "seasonCode");
__name222222222(seasonCode, "seasonCode");
__name2222222222(seasonCode, "seasonCode");
function secondsUntilEndOfDayUTC() {
  const now = /* @__PURE__ */ new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return Math.max(600, Math.floor((end.getTime() - now.getTime()) / 1e3));
}
__name(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name2(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name22(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name2222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name22222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name222222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name2222222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name22222222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name222222222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
__name2222222222(secondsUntilEndOfDayUTC, "secondsUntilEndOfDayUTC");
var memCache = /* @__PURE__ */ new Map();
var KV_CSV = "csv:";
var KV_API = "api:";
var KV_COUNTER = "counter:";
var KV_RESP = "resp:";
var KV_PRED = "pred:";
var KV_COOLDOWN = "cooldown:api";
var COOLDOWN_SECONDS = 60;
async function kvGet(env, key, type) {
  if (!env.MARCADOR_KV) return null;
  try {
    return type ? await env.MARCADOR_KV.get(key, { type }) : await env.MARCADOR_KV.get(key);
  } catch (_) {
    return null;
  }
}
__name(kvGet, "kvGet");
__name2(kvGet, "kvGet");
__name22(kvGet, "kvGet");
__name222(kvGet, "kvGet");
__name2222(kvGet, "kvGet");
__name22222(kvGet, "kvGet");
__name222222(kvGet, "kvGet");
__name2222222(kvGet, "kvGet");
__name22222222(kvGet, "kvGet");
__name222222222(kvGet, "kvGet");
__name2222222222(kvGet, "kvGet");
async function kvPut(env, key, value, ttl) {
  if (!env.MARCADOR_KV) return;
  try {
    await env.MARCADOR_KV.put(key, value, ttl ? { expirationTtl: ttl } : void 0);
  } catch (_) {
  }
}
__name(kvPut, "kvPut");
__name2(kvPut, "kvPut");
__name22(kvPut, "kvPut");
__name222(kvPut, "kvPut");
__name2222(kvPut, "kvPut");
__name22222(kvPut, "kvPut");
__name222222(kvPut, "kvPut");
__name2222222(kvPut, "kvPut");
__name22222222(kvPut, "kvPut");
__name222222222(kvPut, "kvPut");
__name2222222222(kvPut, "kvPut");
async function fetchCsv(url, env) {
  if (memCache.has(url)) return memCache.get(url);
  const hit = await kvGet(env, KV_CSV + url);
  if (hit) {
    memCache.set(url, hit);
    return hit;
  }
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/csv,text/plain,*/*"
  };
  let txt = null;
  try {
    const res = await fetch(url, { headers, cf: { cacheTtl: CSV_TTL, cacheEverything: true } });
    if (res.ok) txt = await res.text();
  } catch (_) {
  }
  if (!txt || txt.length < 50) {
    try {
      const res = await fetch(url.replace(/^https:/, "http:"), { headers, cf: { cacheTtl: CSV_TTL, cacheEverything: true } });
      if (res.ok) txt = await res.text();
    } catch (_) {
    }
  }
  if (!txt || txt.length < 50) {
    memCache.set(url, null);
    return null;
  }
  memCache.set(url, txt);
  await kvPut(env, KV_CSV + url, txt, CSV_TTL);
  return txt;
}
__name(fetchCsv, "fetchCsv");
__name2(fetchCsv, "fetchCsv");
__name22(fetchCsv, "fetchCsv");
__name222(fetchCsv, "fetchCsv");
__name2222(fetchCsv, "fetchCsv");
__name22222(fetchCsv, "fetchCsv");
__name222222(fetchCsv, "fetchCsv");
__name2222222(fetchCsv, "fetchCsv");
__name22222222(fetchCsv, "fetchCsv");
__name222222222(fetchCsv, "fetchCsv");
__name2222222222(fetchCsv, "fetchCsv");
function parseCsvDate(s) {
  if (!s) return null;
  const t = String(s).trim();
  let m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2e3;
    const d = Number(m[1]), mo = Number(m[2]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return String(y) + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  return null;
}
__name(parseCsvDate, "parseCsvDate");
__name2(parseCsvDate, "parseCsvDate");
__name22(parseCsvDate, "parseCsvDate");
__name222(parseCsvDate, "parseCsvDate");
__name2222(parseCsvDate, "parseCsvDate");
__name22222(parseCsvDate, "parseCsvDate");
__name222222(parseCsvDate, "parseCsvDate");
__name2222222(parseCsvDate, "parseCsvDate");
function dayDiff(a, b) {
  const da = (/* @__PURE__ */ new Date(a + "T00:00:00Z")).getTime();
  const db = (/* @__PURE__ */ new Date(b + "T00:00:00Z")).getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 999;
  return Math.round(Math.abs(da - db) / 864e5);
}
__name(dayDiff, "dayDiff");
__name2(dayDiff, "dayDiff");
__name22(dayDiff, "dayDiff");
__name222(dayDiff, "dayDiff");
__name2222(dayDiff, "dayDiff");
__name22222(dayDiff, "dayDiff");
__name222222(dayDiff, "dayDiff");
__name2222222(dayDiff, "dayDiff");
function pickRowForDate(candidates, dateStr) {
  if (!candidates.length) return null;
  const dated = candidates.filter((r) => r.date);
  if (!dated.length) return candidates[candidates.length - 1];
  let best = null, bestDiff = 99;
  for (const r of dated) {
    const d = dayDiff(r.date, dateStr);
    if (d < bestDiff) {
      best = r;
      bestDiff = d;
    }
  }
  return bestDiff <= 1 ? best : null;
}
__name(pickRowForDate, "pickRowForDate");
__name2(pickRowForDate, "pickRowForDate");
__name22(pickRowForDate, "pickRowForDate");
__name222(pickRowForDate, "pickRowForDate");
__name2222(pickRowForDate, "pickRowForDate");
__name22222(pickRowForDate, "pickRowForDate");
__name222222(pickRowForDate, "pickRowForDate");
__name2222222(pickRowForDate, "pickRowForDate");
function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map((s) => s.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",");
    if (parts.length < 4) continue;
    const o = {};
    for (let j = 0; j < head.length; j++) o[head[j]] = parts[j] === void 0 ? "" : parts[j].trim();
    rows.push(o);
  }
  return rows;
}
__name(parseCsv, "parseCsv");
__name2(parseCsv, "parseCsv");
__name22(parseCsv, "parseCsv");
__name222(parseCsv, "parseCsv");
__name2222(parseCsv, "parseCsv");
__name22222(parseCsv, "parseCsv");
__name222222(parseCsv, "parseCsv");
__name2222222(parseCsv, "parseCsv");
__name22222222(parseCsv, "parseCsv");
__name222222222(parseCsv, "parseCsv");
__name2222222222(parseCsv, "parseCsv");
function normalizeRows(raw) {
  if (!raw.length) return [];
  const isNew = Object.prototype.hasOwnProperty.call(raw[0], "Home");
  const out = [];
  for (const r of raw) {
    const home = isNew ? r.Home : r.HomeTeam;
    const away = isNew ? r.Away : r.AwayTeam;
    const rawH = isNew ? r.HG : r.FTHG;
    const rawA = isNew ? r.AG : r.FTAG;
    if (!home || !away) continue;
    if (rawH === void 0 || rawH === "" || rawA === void 0 || rawA === "") continue;
    const fthg = Number(rawH);
    const ftag = Number(rawA);
    if (!Number.isFinite(fthg) || !Number.isFinite(ftag)) continue;
    const rawHH = isNew ? "" : r.HTHG;
    const rawHA = isNew ? "" : r.HTAG;
    const hthg = rawHH === void 0 || rawHH === "" ? null : Number(rawHH);
    const htag = rawHA === void 0 || rawHA === "" ? null : Number(rawHA);
    const rawXH = isNew ? "" : r.HxG;
    const rawXA = isNew ? "" : r.AxG;
    const hxg = rawXH === void 0 || rawXH === "" ? null : Number(rawXH);
    const axg = rawXA === void 0 || rawXA === "" ? null : Number(rawXA);
    out.push({
      date: parseCsvDate(r.Date),
      home,
      away,
      fthg,
      ftag,
      hthg: Number.isFinite(hthg) ? hthg : null,
      htag: Number.isFinite(htag) ? htag : null,
      hxg: Number.isFinite(hxg) ? hxg : null,
      axg: Number.isFinite(axg) ? axg : null
    });
  }
  return out;
}
__name(normalizeRows, "normalizeRows");
__name2(normalizeRows, "normalizeRows");
__name22(normalizeRows, "normalizeRows");
function rowFor(r, side) {
  if (side === "home") return r.hxg !== null && r.hxg !== void 0 ? r.hxg : r.fthg;
  return r.axg !== null && r.axg !== void 0 ? r.axg : r.ftag;
}
__name(rowFor, "rowFor");
__name2(rowFor, "rowFor");
__name22(rowFor, "rowFor");
__name222(normalizeRows, "normalizeRows");
__name2222(normalizeRows, "normalizeRows");
__name22222(normalizeRows, "normalizeRows");
__name222222(normalizeRows, "normalizeRows");
__name2222222(normalizeRows, "normalizeRows");
__name22222222(normalizeRows, "normalizeRows");
__name222222222(normalizeRows, "normalizeRows");
__name2222222222(normalizeRows, "normalizeRows");
var LOWER_LEAGUE = { E0: "E1", E1: "E2", E2: "E3", E3: "EC" };
function countTeam(rows, name) {
  const key = norm(name);
  let n = 0;
  for (const r of rows) if (norm(r.home) === key || norm(r.away) === key) n++;
  return n;
}
__name(countTeam, "countTeam");
__name2(countTeam, "countTeam");
__name22(countTeam, "countTeam");
__name222(countTeam, "countTeam");
async function withLowerLeague(league, date, env, rows, home, away) {
  const lowerCode = LOWER_LEAGUE[league.code];
  if (!lowerCode) return rows;
  if (countTeam(rows, home) >= MIN_VENUE_MATCHES && countTeam(rows, away) >= MIN_VENUE_MATCHES) return rows;
  try {
    const prev = new Date(date.getTime() - 365 * 864e5);
    const extra = await loadLeague(lowerCode, prev, env);
    for (const r of extra) r.lower = true;
    return rows.concat(extra);
  } catch (_) {
    return rows;
  }
}
__name(withLowerLeague, "withLowerLeague");
__name2(withLowerLeague, "withLowerLeague");
__name22(withLowerLeague, "withLowerLeague");
__name222(withLowerLeague, "withLowerLeague");
async function harvestRange(fromStr, toStr, env) {
  const key = env.PITCHAPI_KEY;
  if (!key) return { error: "missing_key" };
  const base = "https://api.pitchapi.dev/v1";
  const h = { "X-API-KEY": key };
  const start = new Date(fromStr + "T00:00:00Z");
  const end = new Date(toStr + "T00:00:00Z");
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return { error: "bad_dates" };
  const days = [];
  for (let d = new Date(start.getTime()); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  let sub = 0;
  const saved = [];
  for (const day of days) {
    if (sub >= 40) break;
    const r = await fetch(base + "/date/" + day, { headers: h });
    sub++;
    if (!r.ok) continue;
    const j = await r.json();
    const ms = (j.data && j.data.matches) || [];
    for (const m of ms) {
      const lg = m.league;
      const lgName = typeof lg === "string" ? lg : (lg && (lg.name || lg.title)) || "";
      if (!/premier league/i.test(lgName)) continue;
      if (sub >= 40) break;
      const rs = await fetch(base + "/matches/" + m.id + "/stats", { headers: h });
      sub++;
      if (!rs.ok) continue;
      const js = await rs.json();
      const d = js.data || {};
      const per = (d.periods || []).find((p) => p.period === "All");
      if (!per) continue;
      const g = (per.groups || []).find((x) => /expected goals/i.test(x.group_name || ""));
      if (!g) continue;
      const pick = (k) => { const it = (g.items || []).find((i) => i.key === k); return it ? { home: it.home, away: it.away } : null; };
      const rec = { id: m.id, date: day, league: lgName, home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name, score: [m.score_home, m.score_away], xg: pick("expected_goals"), xgnp: pick("expected_goals_non_penalty") };
      await env.MARCADOR_KV.put("xg:" + m.id, JSON.stringify(rec), { expirationTtl: 5184000 });
      saved.push(rec);
    }
  }
  return { from: fromStr, to: toStr, subrequests: sub, saved: saved.length };
}

async function harvestTick(env) {
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let cursor = await env.MARCADOR_KV.get("harvest:cursor");
  if (!cursor) cursor = "2025-08-01";
  if (cursor >= yesterday) {
    await harvestRange(yesterday, yesterday, env);
    return;
  }
  const start = new Date(cursor + "T00:00:00Z");
  const end = new Date(start.getTime() + 6 * 86400000);
  let endStr = end.toISOString().slice(0, 10);
  if (endStr > yesterday) endStr = yesterday;
  await harvestRange(cursor, endStr, env);
  const next = new Date(start.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  await env.MARCADOR_KV.put("harvest:cursor", next);
}

async function harvestXgRoute(url, env) {
  const key = env.PITCHAPI_KEY;
  if (!key) return { error: "missing_key" };
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to") || from;
  if (!from) return { error: "missing_from", usage: "?from=2025-08-01&to=2025-08-07" };
  const base = "https://api.pitchapi.dev/v1";
  const h = { "X-API-KEY": key };
  const start = new Date(from + "T00:00:00Z");
  const end = new Date(to + "T00:00:00Z");
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return { error: "bad_dates" };
  const days = [];
  for (let d = new Date(start.getTime()); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  if (days.length > 7) return { error: "range_too_long", max_days: 7, requested: days.length };

  let sub = 0;
  const saved = [];
  const leagues = new Set();
  for (const day of days) {
    if (sub >= 40) break;
    const r = await fetch(base + "/date/" + day, { headers: h });
    sub++;
    if (!r.ok) continue;
    const j = await r.json();
    const ms = (j.data && j.data.matches) || [];
    for (const m of ms) {
      const lg = m.league;
      const lgName = typeof lg === "string" ? lg : (lg && (lg.name || lg.title)) || "";
      if (!/premier league/i.test(lgName)) continue;
      leagues.add(lgName);
      if (sub >= 40) break;
      const rs = await fetch(base + "/matches/" + m.id + "/stats", { headers: h });
      sub++;
      if (!rs.ok) continue;
      const js = await rs.json();
      const d = js.data || {};
      const per = (d.periods || []).find((p) => p.period === "All");
      if (!per) continue;
      const g = (per.groups || []).find((x) => /expected goals/i.test(x.group_name || ""));
      if (!g) continue;
      const pick = (k) => { const it = (g.items || []).find((i) => i.key === k); return it ? { home: it.home, away: it.away } : null; };
      const rec = { id: m.id, date: day, league: lgName, home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name, score: [m.score_home, m.score_away], xg: pick("expected_goals"), xgnp: pick("expected_goals_non_penalty") };
      await env.MARCADOR_KV.put("xg:" + m.id, JSON.stringify(rec), { expirationTtl: 5184000 });
      saved.push(rec);
    }
  }
  return { from, to, days: days.length, subrequests: sub, saved: saved.length, leagues: Array.from(leagues), sample: saved.slice(0, 3) };
}
async function pitchTestRoute(url, env) {
  const key = env.PITCHAPI_KEY;
  if (!key) return { error: "missing_key", hint: "guarda PITCHAPI_KEY como secreto del Worker" };
  const dateStr = url.searchParams.get("date") || "2026-12-05";
  const base = "https://api.pitchapi.dev/v1";
  const h = { "X-API-KEY": key };
  const r = await fetch(base + "/date/" + dateStr, { headers: h });
  const quota = { limit: r.headers.get("X-Quota-Limit"), remaining: r.headers.get("X-Quota-Remaining"), reset: r.headers.get("X-Quota-Reset") };
  if (!r.ok) {
    let body = null;
    try { body = await r.json(); } catch (_) {}
    return { date: dateStr, status: r.status, quota, error: body && body.error ? body.error : null };
  }
  const j = await r.json();
  const matches = (j.data && j.data.matches) || [];
  const sample = matches.slice(0, 5).map((m) => ({ id: m.id, home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name, status: m.status, score: [m.score_home, m.score_away] }));
  let advanced = null;
  let lineups = null;
  if (matches.length) {
    const mid = matches[0].id;
    const ra = await fetch(base + "/matches/" + mid + "/advanced", { headers: h });
    advanced = { status: ra.status, ok: ra.ok };
    if (ra.ok) { try { const ja = await ra.json(); advanced.keys = Object.keys(ja.data || {}); advanced.full = JSON.stringify(ja.data || {}).slice(0, 2500); } catch (_) {} }
    const rl = await fetch(base + "/matches/" + mid + "/lineups", { headers: h });
    lineups = { status: rl.status, ok: rl.ok };
    if (rl.ok) { try { const jl = await rl.json(); lineups.confirmed = jl.data && jl.data.home ? jl.data.home.confirmed : null; } catch (_) {} }
  }
    let shots = null;
  let stats = null;
  if (matches.length) {
    const mid2 = matches[0].id;
    const rs = await fetch(base + "/matches/" + mid2 + "/shots", { headers: h });
    shots = { status: rs.status, ok: rs.ok };
    if (rs.ok) {
      try {
        const js = await rs.json();
        const arr = Array.isArray(js.data) ? js.data : (js.data && js.data.shots) || [];
        shots.count = arr.length; shots.rawKeys = Object.keys(js.data || {});
        shots.keys = arr.length ? Object.keys(arr[0]) : [];
        shots.sample = arr.slice(0, 2);
      } catch (_) {}
    }
    const rt = await fetch(base + "/matches/" + mid2 + "/stats", { headers: h });
    stats = { status: rt.status, ok: rt.ok };
    if (rt.ok) { try { const jt = await rt.json(); const d = jt.data || {}; const per = (d.periods || [])[0]; stats.periods = (d.periods || []).map((p) => p.period); stats.groups = ((per && per.groups) || []).map((g) => ({ name: g.group_name, items: (g.items || []).map((i) => i.key + " = " + i.title) })); } catch (_) {} }
  }
  return { date: dateStr, count: matches.length, quota, matchKeys: matches.length ? Object.keys(matches[0]) : [], sample, advanced, lineups, shots, stats };
}
async function loadCsvRoute(url, env) {
  const league = (url.searchParams.get("league") || "E0").toUpperCase();
  const dateStr = url.searchParams.get("date") || "2026-01-15";
  const d = new Date(dateStr + "T12:00:00Z");
  if (isNaN(d.getTime())) return { error: "bad_date", date: dateStr };
  const rows = await loadLeague(league, d, env);
  return { service: "MARCADOR ELITE", league, date: dateStr, season: seasonCode(d), rows: rows.length, sample: rows.slice(0, 2) };
}
async function loadLeague(code, date, env) {
  const url = NEW_LEAGUES.has(code) ? FDCO_NEW + "/" + code + ".csv" : FDCO + "/" + seasonCode(date) + "/" + code + ".csv";
  const txt = await fetchCsv(url, env);
  if (!txt) return [];
  return normalizeRows(parseCsv(txt));
}
__name(loadLeague, "loadLeague");
__name2(loadLeague, "loadLeague");
__name22(loadLeague, "loadLeague");
__name222(loadLeague, "loadLeague");
__name2222(loadLeague, "loadLeague");
__name22222(loadLeague, "loadLeague");
__name222222(loadLeague, "loadLeague");
__name2222222(loadLeague, "loadLeague");
__name22222222(loadLeague, "loadLeague");
__name222222222(loadLeague, "loadLeague");
__name2222222222(loadLeague, "loadLeague");
function pois(k, lambda) {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}
__name(pois, "pois");
__name2(pois, "pois");
__name22(pois, "pois");
__name222(pois, "pois");
__name2222(pois, "pois");
__name22222(pois, "pois");
__name222222(pois, "pois");
__name2222222(pois, "pois");
__name22222222(pois, "pois");
__name222222222(pois, "pois");
__name2222222222(pois, "pois");
var MIN_VENUE_MATCHES = 5;
function teamKey(rows, name) {
  const key = norm(name);
  const names = /* @__PURE__ */ new Set();
  let exact = false;
  for (const r of rows) {
    const h = norm(r.home);
    const a = norm(r.away);
    names.add(h);
    names.add(a);
    if (h === key || a === key) exact = true;
  }
  if (exact) return key;
  const tokens = key.split(" ").filter((t) => t.length >= 4);
  if (!tokens.length) return key;
  const cands = [];
  for (const n of names) {
    if (tokens.some((t) => n.split(" ").includes(t))) cands.push(n);
  }
  return cands.length === 1 ? cands[0] : key;
}
__name(teamKey, "teamKey");
__name2(teamKey, "teamKey");
__name22(teamKey, "teamKey");
var SHRINK_K = 8;
function pickValue(venueValue, venuePlayed, allValue, leagueValue) {
  const hasAll = allValue !== null && allValue !== void 0;
  const prior = hasAll ? allValue : leagueValue;
  if (venueValue !== null && venueValue !== void 0 && venuePlayed > 0) {
    const w = venuePlayed / (venuePlayed + SHRINK_K);
    return { v: w * venueValue + (1 - w) * prior, src: venuePlayed >= MIN_VENUE_MATCHES ? "venue" : "shrink" };
  }
  return { v: prior, src: hasAll ? "all" : "league" };
}
__name(pickValue, "pickValue");
__name2(pickValue, "pickValue");
__name22(pickValue, "pickValue");
__name222(pickValue, "pickValue");
function srcPhrase(src, played, allPlayed, venueWord) {
  if (src === "venue") return " " + venueWord + " (ultimos " + played + ")";
  if (src === "shrink") return " " + venueWord + " (" + played + ") mezclado con su media";
  if (src === "all") return " en sus ultimos " + allPlayed + " partidos";
  return " (media de la liga)";
}
__name(srcPhrase, "srcPhrase");
__name2(srcPhrase, "srcPhrase");
__name22(srcPhrase, "srcPhrase");
__name222(srcPhrase, "srcPhrase");
function teamForm(rows, teamName, beforeDate, limit) {
  const key = teamKey(rows, teamName);
  const mine = rows.filter((r) => norm(r.home) === key || norm(r.away) === key);
  const dated = mine.filter((r) => r.date);
  let played;
  if (dated.length) {
    played = dated.filter((r) => !beforeDate || r.date < beforeDate).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(-(limit || 10));
  } else {
    played = mine.slice(-(limit || 10));
  }
  let hg = 0, hc = 0, hn = 0, ag = 0, ac = 0, an = 0;
  let tg = 0, tc = 0, tn = 0;
  let hw = 0, aw = 0, tw = 0;
  for (let idx = 0; idx < played.length; idx++) {
    const r = played[idx];
    const w = Math.pow(DECAY, played.length - 1 - idx);
    const fh = rowFor(r, "home");
    const fa = rowFor(r, "away");
    if (norm(r.home) === key) {
      hg += fh * w;
      hc += fa * w;
      hn++;
      hw += w;
      tg += fh * w;
      tc += fa * w;
      tn++;
      tw += w;
    } else {
      ag += fa * w;
      ac += fh * w;
      an++;
      aw += w;
      tg += fa * w;
      tc += fh * w;
      tn++;
      tw += w;
    }
  }
  return {
    homePlayed: hn,
    homeFor: hw ? hg / hw : null,
    homeAgainst: hw ? hc / hw : null,
    awayPlayed: an,
    awayFor: aw ? ag / aw : null,
    awayAgainst: aw ? ac / aw : null,
    allPlayed: tn,
    allFor: tw ? tg / tw : null,
    allAgainst: tw ? tc / tw : null
  };
}
__name(teamForm, "teamForm");
__name2(teamForm, "teamForm");
__name22(teamForm, "teamForm");
__name222(teamForm, "teamForm");
__name2222(teamForm, "teamForm");
__name22222(teamForm, "teamForm");
__name222222(teamForm, "teamForm");
__name2222222(teamForm, "teamForm");
__name22222222(teamForm, "teamForm");
__name222222222(teamForm, "teamForm");
__name2222222222(teamForm, "teamForm");
function leagueAverage(rows, beforeDate) {
  const base = rows.filter((r) => !r.lower);
  let pool = beforeDate ? base.filter((r) => !r.date || r.date < beforeDate) : base;
  if (pool.length < 30) pool = base;
  if (!pool.length) return { home: 1.45, away: 1.2, xgPct: 0 };
  let h = 0, a = 0, withXg = 0;
  for (const r of pool) {
    h += rowFor(r, "home");
    a += rowFor(r, "away");
    if (r.hxg !== null && r.hxg !== void 0) withXg++;
  }
  return { home: h / pool.length, away: a / pool.length, xgPct: Math.round(withXg * 100 / pool.length) };
}
__name(leagueAverage, "leagueAverage");
__name2(leagueAverage, "leagueAverage");
__name22(leagueAverage, "leagueAverage");
__name222(leagueAverage, "leagueAverage");
__name2222(leagueAverage, "leagueAverage");
__name22222(leagueAverage, "leagueAverage");
__name222222(leagueAverage, "leagueAverage");
__name2222222(leagueAverage, "leagueAverage");
__name22222222(leagueAverage, "leagueAverage");
__name222222222(leagueAverage, "leagueAverage");
__name2222222222(leagueAverage, "leagueAverage");
function lambdas(rows, homeTeam, awayTeam, beforeDate) {
  const avg = leagueAverage(rows, beforeDate);
  const H = teamForm(rows, homeTeam, beforeDate, FORM_MATCHES);
  const A = teamForm(rows, awayTeam, beforeDate, FORM_MATCHES);
  const hA = pickValue(H.homeFor, H.homePlayed, H.allFor, avg.home);
  const hD = pickValue(H.homeAgainst, H.homePlayed, H.allAgainst, avg.away);
  const aA = pickValue(A.awayFor, A.awayPlayed, A.allFor, avg.away);
  const aD = pickValue(A.awayAgainst, A.awayPlayed, A.allAgainst, avg.home);
  const hAttack = hA.v, hDefence = hD.v, aAttack = aA.v, aDefence = aD.v;
  const nEv = Math.min(H.allPlayed || 0, A.allPlayed || 0, FORM_MATCHES);
  const wTeam = nEv / (nEv + SHRINK_TEAM_K);
  const lh = wTeam * ((hAttack + aDefence) / 2) + (1 - wTeam) * avg.home;
  const la = wTeam * ((aAttack + hDefence) / 2) + (1 - wTeam) * avg.away;
  const lhAlt = hAttack / avg.home * (aDefence / avg.away) * avg.home;
  const laAlt = aAttack / avg.away * (hDefence / avg.home) * avg.away;
  return {
    home: Math.max(0.15, Math.min(4.5, lh)),
    away: Math.max(0.15, Math.min(4.5, la)),
    lambdaAltHome: Math.max(0.15, Math.min(4.5, lhAlt)),
    lambdaAltAway: Math.max(0.15, Math.min(4.5, laAlt)),
    inputs: {
      avgHome: avg.home,
      avgAway: avg.away,
      xgPct: avg.xgPct ?? 0,
      teamWeight: +wTeam.toFixed(3),
      homePlayed: H.homePlayed,
      homeAllPlayed: H.allPlayed,
      homeSource: hA.src,
      homeDefenceSource: hD.src,
      homeAttack: hAttack,
      homeDefence: hDefence,
      awayPlayed: A.awayPlayed,
      awayAllPlayed: A.allPlayed,
      awaySource: aA.src,
      awayDefenceSource: aD.src,
      awayAttack: aAttack,
      awayDefence: aDefence
    }
  };
}
__name(lambdas, "lambdas");
__name2(lambdas, "lambdas");
__name22(lambdas, "lambdas");
__name222(lambdas, "lambdas");
__name2222(lambdas, "lambdas");
__name22222(lambdas, "lambdas");
__name222222(lambdas, "lambdas");
__name2222222(lambdas, "lambdas");
__name22222222(lambdas, "lambdas");
__name222222222(lambdas, "lambdas");
__name2222222222(lambdas, "lambdas");
function scoreMatrix(lh, la) {
  const m = [];
  let tot = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    m[i] = [];
    for (let j = 0; j <= MAX_GOALS; j++) {
      let v = pois(i, lh) * pois(j, la);
      let tau = 1;
      if (i === 0 && j === 0) tau = 1 - lh * la * DC_RHO;
      else if (i === 0 && j === 1) tau = 1 + lh * DC_RHO;
      else if (i === 1 && j === 0) tau = 1 + la * DC_RHO;
      else if (i === 1 && j === 1) tau = 1 - DC_RHO;
      v = Math.max(0, v * tau);
      m[i][j] = v;
      tot += v;
    }
  }
  if (tot > 0) {
    for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) m[i][j] = m[i][j] / tot;
  }
  return m;
}
__name(scoreMatrix, "scoreMatrix");
__name2(scoreMatrix, "scoreMatrix");
__name22(scoreMatrix, "scoreMatrix");
__name222(scoreMatrix, "scoreMatrix");
__name2222(scoreMatrix, "scoreMatrix");
__name22222(scoreMatrix, "scoreMatrix");
__name222222(scoreMatrix, "scoreMatrix");
__name2222222(scoreMatrix, "scoreMatrix");
__name22222222(scoreMatrix, "scoreMatrix");
__name222222222(scoreMatrix, "scoreMatrix");
__name2222222222(scoreMatrix, "scoreMatrix");
function outcomeProbs(m) {
  let h = 0, d = 0, a = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    for (let j = 0; j <= MAX_GOALS; j++) {
      if (i > j) h += m[i][j];
      else if (i === j) d += m[i][j];
      else a += m[i][j];
    }
  }
  return { home: h, draw: d, away: a };
}
__name(outcomeProbs, "outcomeProbs");
__name2(outcomeProbs, "outcomeProbs");
__name22(outcomeProbs, "outcomeProbs");
__name222(outcomeProbs, "outcomeProbs");
__name2222(outcomeProbs, "outcomeProbs");
__name22222(outcomeProbs, "outcomeProbs");
__name222222(outcomeProbs, "outcomeProbs");
__name2222222(outcomeProbs, "outcomeProbs");
__name22222222(outcomeProbs, "outcomeProbs");
__name222222222(outcomeProbs, "outcomeProbs");
__name2222222222(outcomeProbs, "outcomeProbs");
function topScores(m, n) {
  const list = [];
  for (let i = 0; i <= MAX_GOALS; i++) {
    for (let j = 0; j <= MAX_GOALS; j++) {
      list.push({ ft: i + "-" + j, p: m[i][j] });
    }
  }
  list.sort((x, y) => y.p - x.p);
  return list.slice(0, n);
}
__name(topScores, "topScores");
__name2(topScores, "topScores");
__name22(topScores, "topScores");
__name222(topScores, "topScores");
__name2222(topScores, "topScores");
__name22222(topScores, "topScores");
__name222222(topScores, "topScores");
__name2222222(topScores, "topScores");
__name22222222(topScores, "topScores");
__name222222222(topScores, "topScores");
__name2222222222(topScores, "topScores");
function topHtFt(lh1, la1, lh2, la2, n) {
  const list = [];
  for (let h1 = 0; h1 <= 4; h1++) {
    for (let a1 = 0; a1 <= 4; a1++) {
      const p1 = pois(h1, lh1) * pois(a1, la1);
      if (p1 < 1e-6) continue;
      for (let h2 = 0; h2 <= 4; h2++) {
        for (let a2 = 0; a2 <= 4; a2++) {
          const p = p1 * pois(h2, lh2) * pois(a2, la2);
          if (p < 1e-6) continue;
          list.push({ ht: h1 + "-" + a1, ft: h1 + h2 + "-" + (a1 + a2), p });
        }
      }
    }
  }
  list.sort((x, y) => y.p - x.p);
  return list.slice(0, n);
}
__name(topHtFt, "topHtFt");
__name2(topHtFt, "topHtFt");
__name22(topHtFt, "topHtFt");
__name222(topHtFt, "topHtFt");
__name2222(topHtFt, "topHtFt");
__name22222(topHtFt, "topHtFt");
__name222222(topHtFt, "topHtFt");
__name2222222(topHtFt, "topHtFt");
__name22222222(topHtFt, "topHtFt");
__name222222222(topHtFt, "topHtFt");
__name2222222222(topHtFt, "topHtFt");
var MAX_LAMBDA_HALF = 2.5;
var MIN_LAMBDA_HALF = 0.05;
function teamFormHt(rows, teamName, beforeDate, limit) {
  const key = teamKey(rows, teamName);
  const mine = rows.filter((r) => (norm(r.home) === key || norm(r.away) === key) && r.hthg !== null && r.htag !== null);
  const dated = mine.filter((r) => r.date);
  let played;
  if (dated.length) {
    played = dated.filter((r) => !beforeDate || r.date < beforeDate).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(-(limit || 10));
  } else {
    played = mine.slice(-(limit || 10));
  }
  let hg = 0, hc = 0, hn = 0, ag = 0, ac = 0, an = 0;
  let tg = 0, tc = 0, tn = 0;
  for (const r of played) {
    if (norm(r.home) === key) {
      hg += r.hthg;
      hc += r.htag;
      hn++;
      tg += r.hthg;
      tc += r.htag;
      tn++;
    } else {
      ag += r.htag;
      ac += r.hthg;
      an++;
      tg += r.htag;
      tc += r.hthg;
      tn++;
    }
  }
  return {
    homePlayed: hn,
    homeFor: hn ? hg / hn : null,
    homeAgainst: hn ? hc / hn : null,
    awayPlayed: an,
    awayFor: an ? ag / an : null,
    awayAgainst: an ? ac / an : null,
    allPlayed: tn,
    allFor: tn ? tg / tn : null,
    allAgainst: tn ? tc / tn : null
  };
}
__name(teamFormHt, "teamFormHt");
__name2(teamFormHt, "teamFormHt");
__name22(teamFormHt, "teamFormHt");
__name222(teamFormHt, "teamFormHt");
__name2222(teamFormHt, "teamFormHt");
__name22222(teamFormHt, "teamFormHt");
function leagueAverageHt(rows, beforeDate) {
  const withHt = rows.filter((r) => !r.lower && r.hthg !== null && r.htag !== null);
  let pool = beforeDate ? withHt.filter((r) => !r.date || r.date < beforeDate) : withHt;
  if (pool.length < 30) pool = withHt;
  if (!pool.length) return null;
  let h = 0, a = 0;
  for (const r of pool) {
    h += r.hthg;
    a += r.htag;
  }
  return { home: h / pool.length, away: a / pool.length };
}
__name(leagueAverageHt, "leagueAverageHt");
__name2(leagueAverageHt, "leagueAverageHt");
__name22(leagueAverageHt, "leagueAverageHt");
__name222(leagueAverageHt, "leagueAverageHt");
__name2222(leagueAverageHt, "leagueAverageHt");
__name22222(leagueAverageHt, "leagueAverageHt");
function lambdasHt(rows, homeTeam, awayTeam, beforeDate, lh, la) {
  const avgHt = leagueAverageHt(rows, beforeDate);
  if (!avgHt) return null;
  const H = teamFormHt(rows, homeTeam, beforeDate, FORM_MATCHES);
  const A = teamFormHt(rows, awayTeam, beforeDate, FORM_MATCHES);
  if (H.allPlayed === 0 || A.allPlayed === 0) return null;
  const hA = pickValue(H.homeFor, H.homePlayed, H.allFor, avgHt.home);
  const hD = pickValue(H.homeAgainst, H.homePlayed, H.allAgainst, avgHt.away);
  const aA = pickValue(A.awayFor, A.awayPlayed, A.allFor, avgHt.away);
  const aD = pickValue(A.awayAgainst, A.awayPlayed, A.allAgainst, avgHt.home);
  const hAttack = hA.v, hDefence = hD.v, aAttack = aA.v, aDefence = aD.v;
  let lhHt = 0.65 * ((hAttack + aDefence) / 2) + 0.35 * avgHt.home;
  let laHt = 0.65 * ((aAttack + hDefence) / 2) + 0.35 * avgHt.away;
  lhHt = Math.max(MIN_LAMBDA_HALF, Math.min(MAX_LAMBDA_HALF, lhHt));
  laHt = Math.max(MIN_LAMBDA_HALF, Math.min(MAX_LAMBDA_HALF, laHt));
  lhHt = Math.min(lhHt, Math.max(0, lh - MIN_LAMBDA_HALF));
  laHt = Math.min(laHt, Math.max(0, la - MIN_LAMBDA_HALF));
  return {
    home: lhHt,
    away: laHt,
    inputs: {
      homePlayed: H.homePlayed,
      homeAllPlayed: H.allPlayed,
      homeSource: hA.src,
      homeDefenceSource: hD.src,
      homeAttack: hAttack,
      homeDefence: hDefence,
      awayPlayed: A.awayPlayed,
      awayAllPlayed: A.allPlayed,
      awaySource: aA.src,
      awayDefenceSource: aD.src,
      awayAttack: aAttack,
      awayDefence: aDefence
    }
  };
}
__name(lambdasHt, "lambdasHt");
__name2(lambdasHt, "lambdasHt");
__name22(lambdasHt, "lambdasHt");
__name222(lambdasHt, "lambdasHt");
__name2222(lambdasHt, "lambdasHt");
__name22222(lambdasHt, "lambdasHt");
var adjCache = /* @__PURE__ */ new Map();
function fitLeague(rows, before) {
  const played = rows.filter((r) => r.date && (!before || r.date < before));
  if (played.length < 30) return null;
  const teams = /* @__PURE__ */ new Set();
  for (const r of played) {
    teams.add(r.home);
    teams.add(r.away);
  }
  if (teams.size < 4) return null;
  const alpha = /* @__PURE__ */ new Map();
  const beta = /* @__PURE__ */ new Map();
  for (const t of teams) {
    alpha.set(t, 1);
    beta.set(t, 1);
  }
  let gamma = 1.2;
  for (let it = 0; it < 40; it++) {
    const nA = /* @__PURE__ */ new Map(), dA = /* @__PURE__ */ new Map();
    for (const r of played) {
      const h = rowFor(r, "home"), a = rowFor(r, "away");
      nA.set(r.home, (nA.get(r.home) || 0) + h);
      dA.set(r.home, (dA.get(r.home) || 0) + beta.get(r.away) * gamma);
      nA.set(r.away, (nA.get(r.away) || 0) + a);
      dA.set(r.away, (dA.get(r.away) || 0) + beta.get(r.home));
    }
    for (const t of teams) {
      const d = dA.get(t) || 0;
      if (d > 0) alpha.set(t, (nA.get(t) || 0) / d);
    }
    const nB = /* @__PURE__ */ new Map(), dB = /* @__PURE__ */ new Map();
    for (const r of played) {
      const h = rowFor(r, "home"), a = rowFor(r, "away");
      nB.set(r.away, (nB.get(r.away) || 0) + h);
      dB.set(r.away, (dB.get(r.away) || 0) + alpha.get(r.home) * gamma);
      nB.set(r.home, (nB.get(r.home) || 0) + a);
      dB.set(r.home, (dB.get(r.home) || 0) + alpha.get(r.away));
    }
    for (const t of teams) {
      const d = dB.get(t) || 0;
      if (d > 0) beta.set(t, (nB.get(t) || 0) / d);
    }
    let nh = 0, dh = 0;
    for (const r of played) {
      nh += rowFor(r, "home");
      dh += alpha.get(r.home) * beta.get(r.away);
    }
    if (dh > 0) gamma = nh / dh;
  }
  return { alpha, beta, gamma };
}
__name(fitLeague, "fitLeague");
__name2(fitLeague, "fitLeague");
__name22(fitLeague, "fitLeague");
function adjustedLambdas(rows, homeTeam, awayTeam, beforeDate) {
  const first = rows[0] || {};
  const key = rows.length + "|" + (first.home || "") + "|" + (first.date || "") + "|" + (beforeDate || "");
  let fit = adjCache.get(key);
  if (fit === void 0) {
    fit = fitLeague(rows, beforeDate);
    adjCache.set(key, fit);
  }
  if (!fit) return null;
  const hk = teamKey(rows, homeTeam);
  const ak = teamKey(rows, awayTeam);
  if (!hk || !ak) return null;
  const aH = fit.alpha.get(hk), bH = fit.beta.get(hk);
  const aA = fit.alpha.get(ak), bA = fit.beta.get(ak);
  if (aH == null || bH == null || aA == null || bA == null) return null;
  return {
    home: Math.max(0.15, Math.min(4.5, aH * bA * fit.gamma)),
    away: Math.max(0.15, Math.min(4.5, aA * bH))
  };
}
__name(adjustedLambdas, "adjustedLambdas");
__name2(adjustedLambdas, "adjustedLambdas");
__name22(adjustedLambdas, "adjustedLambdas");
function analyse(rows, homeTeam, awayTeam, beforeDate) {
  const l = lambdas(rows, homeTeam, awayTeam, beforeDate);
  const m = scoreMatrix(l.home, l.away);
  const out = outcomeProbs(m);
  const adj = adjustedLambdas(rows, homeTeam, awayTeam, beforeDate);
  const half = lambdasHt(rows, homeTeam, awayTeam, beforeDate, l.home, l.away);
  const lh1 = half ? half.home : l.home * 0.45;
  const la1 = half ? half.away : l.away * 0.45;
  const lh2 = Math.max(0, l.home - lh1);
  const la2 = Math.max(0, l.away - la1);
  return {
    halfSource: half ? "per_team" : "share45",
    lambdaHomeHt: Number(lh1.toFixed(3)),
    lambdaAwayHt: Number(la1.toFixed(3)),
    inputs: {
      avgHome: l.inputs.avgHome,
      avgAway: l.inputs.avgAway,
      homePlayed: l.inputs.homePlayed,
      homeAttack: l.inputs.homeAttack,
      homeDefence: l.inputs.homeDefence,
      awayPlayed: l.inputs.awayPlayed,
      awayAttack: l.inputs.awayAttack,
      awayDefence: l.inputs.awayDefence,
      half: half ? half.inputs : null
    },
    lambdaHome: Number(l.home.toFixed(3)),
    lambdaAway: Number(l.away.toFixed(3)),
    lambdaAdjHome: adj ? Number(adj.home.toFixed(3)) : null,
    lambdaAdjAway: adj ? Number(adj.away.toFixed(3)) : null,
    probHome: Number(out.home.toFixed(4)),
    probDraw: Number(out.draw.toFixed(4)),
    probAway: Number(out.away.toFixed(4)),
    topFt: topScores(m, 25).map((s) => ({ ft: s.ft, p: Number(s.p.toFixed(4)) })),
    topHt: topScores(scoreMatrix(lh1, la1), 25).map((s) => ({ ht: s.ft, p: Number(s.p.toFixed(4)) })),
    topHtFt: topHtFt(lh1, la1, lh2, la2, 10).map((s) => ({ ht: s.ht, ft: s.ft, p: Number(s.p.toFixed(4)) }))
  };
}
__name(analyse, "analyse");
__name2(analyse, "analyse");
__name22(analyse, "analyse");
__name222(analyse, "analyse");
__name2222(analyse, "analyse");
__name22222(analyse, "analyse");
__name222222(analyse, "analyse");
__name2222222(analyse, "analyse");
__name22222222(analyse, "analyse");
__name222222222(analyse, "analyse");
__name2222222222(analyse, "analyse");
async function cooldownLeft(env) {
  const cd = await kvGet(env, KV_COOLDOWN, "json");
  if (!cd || !cd.until) return 0;
  const ms = Number(cd.until) - Date.now();
  return ms > 0 ? Math.ceil(ms / 1e3) : 0;
}
__name(cooldownLeft, "cooldownLeft");
__name2(cooldownLeft, "cooldownLeft");
__name22(cooldownLeft, "cooldownLeft");
__name222(cooldownLeft, "cooldownLeft");
__name2222(cooldownLeft, "cooldownLeft");
__name22222(cooldownLeft, "cooldownLeft");
__name222222(cooldownLeft, "cooldownLeft");
__name2222222(cooldownLeft, "cooldownLeft");
__name22222222(cooldownLeft, "cooldownLeft");
__name222222222(cooldownLeft, "cooldownLeft");
__name2222222222(cooldownLeft, "cooldownLeft");
async function startCooldown(env) {
  await kvPut(
    env,
    KV_COOLDOWN,
    JSON.stringify({ until: Date.now() + COOLDOWN_SECONDS * 1e3, at: (/* @__PURE__ */ new Date()).toISOString() }),
    COOLDOWN_SECONDS
  );
}
__name(startCooldown, "startCooldown");
__name2(startCooldown, "startCooldown");
__name22(startCooldown, "startCooldown");
__name222(startCooldown, "startCooldown");
__name2222(startCooldown, "startCooldown");
__name22222(startCooldown, "startCooldown");
__name222222(startCooldown, "startCooldown");
__name2222222(startCooldown, "startCooldown");
__name22222222(startCooldown, "startCooldown");
__name222222222(startCooldown, "startCooldown");
__name2222222222(startCooldown, "startCooldown");
async function apiGet(path, env, ttl = FIXTURE_TTL) {
  const cacheKey = KV_API + path;
  const cached = await kvGet(env, cacheKey, "json");
  if (cached && Array.isArray(cached.response)) return cached.response;
  const cd = await cooldownLeft(env);
  if (cd > 0) throw new Error("COOLDOWN:" + cd);
  const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const counterKey = KV_COUNTER + day;
  const used = Number(await kvGet(env, counterKey)) || 0;
  if (used >= DAILY_LIMIT) throw new Error("LIMITE_DIARIO");
  const apiKey = env.APISPORTS_KEY;
  if (!apiKey) throw new Error("Falta el secreto APISPORTS_KEY en el Worker");
  const res = await fetch(API + path, { headers: { "x-apisports-key": apiKey } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = JSON.stringify(body.errors || body).slice(0, 300);
    if (res.status === 429 || /rateLimit|Too many requests/i.test(detail)) await startCooldown(env);
    throw new Error("API-Football HTTP " + res.status + ": " + detail);
  }
  if (body.errors && Object.keys(body.errors).length) {
    const detail = JSON.stringify(body.errors).slice(0, 300);
    if (/rateLimit|Too many requests/i.test(detail)) await startCooldown(env);
    throw new Error("API-Football: " + detail);
  }
  const response = body.response || [];
  await kvPut(env, counterKey, String(used + 1), 172800);
  if (ttl > 0) await kvPut(env, cacheKey, JSON.stringify({ response }), ttl);
  return response;
}
__name(apiGet, "apiGet");
__name2(apiGet, "apiGet");
__name22(apiGet, "apiGet");
__name222(apiGet, "apiGet");
__name2222(apiGet, "apiGet");
__name22222(apiGet, "apiGet");
__name222222(apiGet, "apiGet");
__name2222222(apiGet, "apiGet");
__name22222222(apiGet, "apiGet");
__name222222222(apiGet, "apiGet");
__name2222222222(apiGet, "apiGet");
async function leaguesRoute() {
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    source: "football-data.co.uk",
    count: LEAGUES.length,
    leagues: LEAGUES.map((l) => ({ code: l.code, name: l.name, country: l.country, apiId: l.api }))
  };
}
__name(leaguesRoute, "leaguesRoute");
__name2(leaguesRoute, "leaguesRoute");
__name22(leaguesRoute, "leaguesRoute");
__name222(leaguesRoute, "leaguesRoute");
__name2222(leaguesRoute, "leaguesRoute");
__name22222(leaguesRoute, "leaguesRoute");
__name222222(leaguesRoute, "leaguesRoute");
__name2222222(leaguesRoute, "leaguesRoute");
__name22222222(leaguesRoute, "leaguesRoute");
__name222222222(leaguesRoute, "leaguesRoute");
__name2222222222(leaguesRoute, "leaguesRoute");
function fairOdd(p) {
  if (!p || p <= 0) return null;
  return Number((1 / p).toFixed(2));
}
__name(fairOdd, "fairOdd");
__name2(fairOdd, "fairOdd");
__name22(fairOdd, "fairOdd");
function buildExplain(a, htPick, ftPick, ftProb, useMarginal) {
  const i = a.inputs || {};
  const half = i.half || null;
  const r2 = /* @__PURE__ */ __name22222((v) => v === null || v === void 0 || Number.isNaN(v) ? null : Number(Number(v).toFixed(2)), "r2");
  const ftTop = (a.topFt || []).slice(0, 3).map((s) => ({ score: s.ft, probability: +(s.p * 100).toFixed(1) }));
  const htTop = (a.topHt || []).slice(0, 3).map((s) => ({ score: s.ht, probability: +(s.p * 100).toFixed(1) }));
  const htMarg = (a.topHt || []).find((s) => s.ht === htPick) || null;
  const htProbPct = htMarg ? +(htMarg.p * 100).toFixed(1) : null;
  const lines = [];
  lines.push("Goles esperados del partido: local " + a.lambdaHome + ", visitante " + a.lambdaAway + ".");
  lines.push("El local marca " + r2(i.homeAttack) + " por partido" + srcPhrase(i.homeSource, i.homePlayed, i.homeAllPlayed, "en casa") + " y el visitante encaja " + r2(i.awayDefence) + " por partido" + srcPhrase(i.awayDefenceSource, i.awayPlayed, i.awayAllPlayed, "fuera") + ".");
  lines.push("El visitante marca " + r2(i.awayAttack) + " por partido" + srcPhrase(i.awaySource, i.awayPlayed, i.awayAllPlayed, "fuera") + " y el local encaja " + r2(i.homeDefence) + " por partido" + srcPhrase(i.homeDefenceSource, i.homePlayed, i.homeAllPlayed, "en casa") + ".");
  lines.push("Media de la liga: " + r2(i.avgHome) + " goles del local y " + r2(i.avgAway) + " del visitante. Se mezcla 65% forma y 35% liga.");
  lines.push("Marcador final " + ftPick + " (" + +(ftProb * 100).toFixed(1) + "%). " + (useMarginal ? "Es el marcador mas probable por si solo." : "Se usa el final de la pareja HT/FT para que cuadre con el descanso."));
  if (half) {
    lines.push("Primera parte por equipo: local " + a.lambdaHomeHt + " y visitante " + a.lambdaAwayHt + " goles esperados.");
    lines.push("El local marca " + r2(half.homeAttack) + " antes del descanso" + srcPhrase(half.homeSource, half.homePlayed, half.homeAllPlayed, "en casa") + " y el visitante encaja " + r2(half.awayDefence) + srcPhrase(half.awayDefenceSource, half.awayPlayed, half.awayAllPlayed, "fuera") + ".");
  } else {
    lines.push("Sin datos de descanso suficientes: se reparte el 45% de los goles esperados a la primera parte.");
  }
  lines.push("Descanso " + htPick + (htProbPct !== null ? " (" + htProbPct + "%)." : "."));
  return {
    ft: {
      score: ftPick,
      probability: +(ftProb * 100).toFixed(1),
      source: useMarginal ? "marginal" : "joint",
      expectedHome: a.lambdaHome,
      expectedAway: a.lambdaAway,
      alternatives: ftTop
    },
    ht: {
      score: htPick,
      probability: htProbPct,
      source: a.halfSource,
      expectedHome: a.lambdaHomeHt,
      expectedAway: a.lambdaAwayHt,
      alternatives: htTop
    },
    inputs: {
      league: { avgHome: r2(i.avgHome), avgAway: r2(i.avgAway) },
      home: { played: i.homePlayed, attack: r2(i.homeAttack), defence: r2(i.homeDefence) },
      away: { played: i.awayPlayed, attack: r2(i.awayAttack), defence: r2(i.awayDefence) },
      half: half ? {
        home: { played: half.homePlayed, attack: r2(half.homeAttack), defence: r2(half.homeDefence) },
        away: { played: half.awayPlayed, attack: r2(half.awayAttack), defence: r2(half.awayDefence) }
      } : null
    },
    lines
  };
}
__name(buildExplain, "buildExplain");
__name2(buildExplain, "buildExplain");
__name22(buildExplain, "buildExplain");
__name222(buildExplain, "buildExplain");
__name2222(buildExplain, "buildExplain");
__name22222(buildExplain, "buildExplain");
var ODDS_SPORTS = {
  E0: "soccer_epl",
  E1: "soccer_efl_champ",
  D1: "soccer_germany_bundesliga",
  I1: "soccer_italy_serie_a",
  SP1: "soccer_spain_la_liga",
  F1: "soccer_france_ligue_one",
  N1: "soccer_netherlands_eredivisie",
  P1: "soccer_portugal_primeira_liga",
  B1: "soccer_belgium_first_div",
  T1: "soccer_turkey_super_lig",
  G1: "soccer_greece_super_league",
  SC0: "soccer_spl",
  BRA: "soccer_brazil_campeonato",
  USA: "soccer_usa_mls",
  MEX: "soccer_mexico_ligamx",
  JPN: "soccer_japan_j_league",
  ARG: "soccer_argentina_primera_division",
  SWE: "soccer_sweden_allsvenskan",
  POL: "soccer_poland_ekstraklasa", FA: "soccer_fa_cup", EFLC: "soccer_england_efl_cup"
};
var TEAM_ALIASES = {
  "wolves": "wolverhampton",
  "wolverhampton wanderers": "wolverhampton",
  "nottm forest": "nottingham",
  "nott'm forest": "nottingham",
  "nottingham forest": "nottingham",
  "man city": "manchester city",
  "man utd": "manchester united",
  "man united": "manchester united",
  "spurs": "tottenham",
  "tottenham hotspur": "tottenham",
  "brighton & hove albion": "brighton",
  "west ham united": "west ham",
  "leicester city": "leicester",
  "ipswich town": "ipswich",
  "luton town": "luton",
  "sheffield utd": "sheffield united",
  "afc bournemouth": "bournemouth",
  "newcastle united": "newcastle",
  "leeds united": "leeds",
  "norwich city": "norwich",
  "swansea city": "swansea",
  "cardiff city": "cardiff",
  "hull city": "hull",
  "stoke city": "stoke"
};
var WEAK_TOKENS = { city: 1, united: 1, town: 1, rovers: 1, wanderers: 1, albion: 1, athletic: 1, county: 1, park: 1, hotspur: 1, utd: 1 };

function oddsTeamKey(name) {
  const n = norm(name);
  return TEAM_ALIASES[n] || n;
}

function sameTeam(a, b) {
  const ka = oddsTeamKey(a);
  const kb = oddsTeamKey(b);
  if (ka === kb) return true;
  const ta = ka.split(" ").filter((t) => t.length >= 4 && !WEAK_TOKENS[t]);
  const tb = kb.split(" ").filter((t) => t.length >= 4 && !WEAK_TOKENS[t]);
  if (!ta.length || !tb.length) return ka === kb;
  return ta.some((t) => tb.includes(t));
}
__name(sameTeam, "sameTeam");
__name2(sameTeam, "sameTeam");
__name22(sameTeam, "sameTeam");
function findOdds(list, home, away, kickoff) {
  const t = kickoff ? new Date(kickoff).getTime() : null;
  let best = null;
  let bestDiff = Infinity;
  for (const o of list) {
    if (!sameTeam(o.home, home) || !sameTeam(o.away, away)) continue;
    if (!t || !o.time) return o;
    const diff = Math.abs(new Date(o.time).getTime() - t);
    if (diff < bestDiff) { bestDiff = diff; best = o; }
  }
  if (best && bestDiff <= 6 * 3600 * 1000) return best;
  return null;
}
__name(findOdds, "findOdds");
__name2(findOdds, "findOdds");
__name22(findOdds, "findOdds");
function pickBook(bookmakers) {
  if (!bookmakers || !bookmakers.length) return null;
  const x = bookmakers.find((b2) => /1x/i.test(b2.key) || /1x/i.test(b2.title || ""));
  const b = x || bookmakers[0];
  const h2h = (b.markets || []).find((m) => m.key === "h2h");
  if (!h2h) return null;
  const out = {};
  for (const o of h2h.outcomes || []) out[o.name] = o.price;
  return { key: b.key, title: b.title || b.key, prices: out };
}
__name(pickBook, "pickBook");
__name2(pickBook, "pickBook");
__name22(pickBook, "pickBook");
async function fetchOdds(sport, dateStr, env) {
  const key = env.ODDS_API_KEY;
  if (!key) return [];
  const cacheKey = "odds3:" + sport + ":" + dateStr;
  const cached = await kvGet(env, cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (_) {
    }
  }
  try {
    const u = "https://api.the-odds-api.com/v4/sports/" + sport + "/odds?apiKey=" + encodeURIComponent(key) + "&regions=eu&markets=h2h&oddsFormat=decimal";
    const res = await fetch(u);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    const out = [];
    for (const ev of data) {
      const book = pickBook(ev.bookmakers);
      if (!book) continue;
      out.push({
        eventId: ev.id ?? null,
        home: ev.home_team,
        away: ev.away_team,
        time: ev.commence_time,
        book: book.key,
        bookTitle: book.title,
        homeOdds: book.prices[ev.home_team] ?? null,
        drawOdds: book.prices["Draw"] ?? null,
        awayOdds: book.prices[ev.away_team] ?? null
      });
    }
    await kvPut(env, cacheKey, JSON.stringify(out), 43200);
    return out;
  } catch (_) {
    return [];
  }
}
__name(fetchOdds, "fetchOdds");
__name2(fetchOdds, "fetchOdds");
__name22(fetchOdds, "fetchOdds");
var TOP_SCORE_ODDS = 5;
function evOf(p, odds2) {
  return p > 0 && odds2 > 0 ? Number((p * odds2 - 1).toFixed(3)) : null;
}
__name(evOf, "evOf");
__name2(evOf, "evOf");
__name22(evOf, "evOf");
function marketLambdas(scores) {
  if (!scores) return null;
  let total = 0, home = 0, away = 0;
  for (const [k, price] of Object.entries(scores)) {
    if (!(price > 0)) continue;
    const mm = k.match(/^(\d+)-(\d+)$/);
    if (!mm) continue;
    const p = 1 / price;
    total += p;
    home += Number(mm[1]) * p;
    away += Number(mm[2]) * p;
  }
  if (!total) return null;
  return {
    home: Number((home / total).toFixed(2)),
    away: Number((away / total).toFixed(2))
  };
}
__name(marketLambdas, "marketLambdas");
__name2(marketLambdas, "marketLambdas");
__name22(marketLambdas, "marketLambdas");
function marketLambdasFrom1x2(pH, pD, pA) {
  if (!(pH > 0) || !(pD > 0) || !(pA > 0)) return null;
  const s = pH + pD + pA;
  const mH = pH / s, mD = pD / s, mA = pA / s;
  let best = null;
  for (let lh = 0.2; lh <= 3.6; lh += 0.2) {
    for (let la = 0.2; la <= 3.6; la += 0.2) {
      let H = 0, D = 0, A = 0;
      for (let i = 0; i <= MAX_GOALS; i++) {
        const pi = pois(i, lh);
        for (let j = 0; j <= MAX_GOALS; j++) {
          const p = pi * pois(j, la);
          if (i > j) H += p; else if (i === j) D += p; else A += p;
        }
      }
      const err = (H - mH) * (H - mH) + (D - mD) * (D - mD) + (A - mA) * (A - mA);
      if (!best || err < best.err) best = { lh, la, err };
    }
  }
  return best ? { home: Number(best.lh.toFixed(2)), away: Number(best.la.toFixed(2)) } : null;
}
function bookOddsFrom(m, hit, scores) {
  const ftMap = scores && scores.ft ? scores.ft : null;
  const htMap = scores && scores.ht ? scores.ht : null;
  const ftPrice = ftMap && m.ftScore ? ftMap[m.ftScore] ?? null : null;
  const htPrice = htMap && m.htScore ? htMap[m.htScore] ?? null : null;
  const ml = marketLambdas(ftMap);
  const lh = Number(m.lambdaHome) || 0;
  const la = Number(m.lambdaAway) || 0;
  const gap = ml ? {
    home: Number((ml.home - lh).toFixed(2)),
    away: Number((ml.away - la).toFixed(2)),
    total: Number((ml.home + ml.away - lh - la).toFixed(2))
  } : null;
  const lhAlt = Number(m.lambdaAltHome) || lh;
  const laAlt = Number(m.lambdaAltAway) || la;
  const gapAlt = ml ? {
    home: Number((ml.home - lhAlt).toFixed(2)),
    away: Number((ml.away - laAlt).toFixed(2)),
    total: Number((ml.home + ml.away - lhAlt - laAlt).toFixed(2))
  } : null;
  const lhAdj = Number(m.lambdaAdjHome) || lh;
  const laAdj = Number(m.lambdaAdjAway) || la;
  const gapAdj = ml ? {
    home: Number((ml.home - lhAdj).toFixed(2)),
    away: Number((ml.away - laAdj).toFixed(2)),
    total: Number((ml.home + ml.away - lhAdj - laAdj).toFixed(2))
  } : null;
  return {
    book: hit.book,
    bookTitle: hit.bookTitle,
    eventId: hit.eventId ?? null,
    ft: ftPrice,
    ht: htPrice,
    marketLambda: ml,
    lambdaGap: gap,
    lambdaGapAlt: gapAlt,
    lambdaAdj: { home: m.lambdaAdjHome ?? null, away: m.lambdaAdjAway ?? null },
    lambdaGapAdj: gapAdj,
    ev: {
      ft: evOf(m.ftProbability / 100, ftPrice),
      ht: evOf(m.htProbability / 100, htPrice)
    }
  };
}
__name(bookOddsFrom, "bookOddsFrom");
__name2(bookOddsFrom, "bookOddsFrom");
__name22(bookOddsFrom, "bookOddsFrom");
var SCORE_MARKET_FT = "correct_score";
var SCORE_MARKET_HT = "correct_score_h1";
var KV_HT_SCORE_OFF = "csht:off";
function scoreKey(name) {
  if (!name) return null;
  const s = String(name).trim();
  if (/^\d+-\d+$/.test(s)) return s;
  const m = s.match(/^(.+?):(\d+)\|(.+?):(\d+)$/);
  if (m) return m[2] + "-" + m[4];
  return null;
}
__name(scoreKey, "scoreKey");
__name2(scoreKey, "scoreKey");
__name22(scoreKey, "scoreKey");
async function fetchScoreMarket(sport, eventId, market, env) {
  const key = env.ODDS_API_KEY;
  if (!key) return null;
  try {
    const u = "https://api.the-odds-api.com/v4/sports/" + sport + "/events/" + encodeURIComponent(eventId) + "/odds?apiKey=" + encodeURIComponent(key) + "&regions=eu&markets=" + encodeURIComponent(market) + "&oddsFormat=decimal";
    const res = await fetch(u);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      if (/INVALID_MARKET|not supported/i.test(JSON.stringify(body))) return { invalid: true };
      return null;
    }
    const data = await res.json();
    const books = data && data.bookmakers || [];
    if (!books.length) return null;
    const withMarket = books.filter((b2) => (b2.markets || []).some((m) => m.key === market));
    if (!withMarket.length) return null;
    const b = withMarket.find((x) => /1x/i.test(x.key) || /1x/i.test(x.title || "")) || withMarket[0];
    const mk = (b.markets || []).find((m) => m.key === market);
    if (!mk) return null;
    const out = {};
    for (const o of mk.outcomes || []) {
      const k = scoreKey(o.name);
      if (k) out[k] = o.price;
    }
    return Object.keys(out).length ? out : null;
  } catch (_) {
    return null;
  }
}
__name(fetchScoreMarket, "fetchScoreMarket");
__name2(fetchScoreMarket, "fetchScoreMarket");
__name22(fetchScoreMarket, "fetchScoreMarket");
async function fetchScoreOdds(sport, eventId, env, withHt) {
  if (!env.ODDS_API_KEY || !sport || !eventId) return null;
  const cacheKey = "cs2:" + eventId;
  const cached = await kvGet(env, cacheKey);
  let out = null;
  if (cached) {
    try {
      out = JSON.parse(cached);
    } catch (_) {
    }
  }
  if (!out || !out.ft) {
    const ft = await fetchScoreMarket(sport, eventId, SCORE_MARKET_FT, env);
    if (!ft || ft.invalid) return null;
    out = { ft, ht: out && out.ht || null };
  }
  if (withHt && !out.ht) {
    const htOff = await kvGet(env, KV_HT_SCORE_OFF);
    if (!htOff) {
      const r2 = await fetchScoreMarket(sport, eventId, SCORE_MARKET_HT, env);
      if (r2 && r2.invalid) {
        await kvPut(env, KV_HT_SCORE_OFF, "1", 2592e3);
      } else if (r2) {
        out.ht = r2;
      }
    }
  }
  await kvPut(env, cacheKey, JSON.stringify(out), 43200);
  return out;
}
__name(fetchScoreOdds, "fetchScoreOdds");
__name2(fetchScoreOdds, "fetchScoreOdds");
__name22(fetchScoreOdds, "fetchScoreOdds");
async function attachOdds(matches, dateStr, env) {
  if (!env.ODDS_API_KEY) return;
  const byLeague = /* @__PURE__ */ new Map();
  for (const m of matches) {
    if (!ODDS_SPORTS[m.league]) continue;
    if (!byLeague.has(m.league)) byLeague.set(m.league, []);
    byLeague.get(m.league).push(m);
  }
  const codes = [...byLeague.keys()];
  if (!codes.length) return;
  const lists = await Promise.all(codes.map((c) => fetchOdds(ODDS_SPORTS[c], dateStr, env)));
  const matched = [];
  for (let i = 0; i < codes.length; i++) {
    const odds = lists[i];
    if (!odds || !odds.length) continue;
    for (const m of byLeague.get(codes[i])) {
      const hit = findOdds(odds, m.home, m.away, m.kickoff);
      if (!hit) continue;
      m.bookOdds = bookOddsFrom(m, hit, null);
      {
        const bk = pickBook(hit.bookmakers);
        if (bk && bk.prices) {
          const pD = bk.prices["Draw"];
          const pH = bk.prices[hit.home] !== undefined ? bk.prices[hit.home] : bk.prices["Home"];
          const pA = bk.prices[hit.away] !== undefined ? bk.prices[hit.away] : bk.prices["Away"];
          const mk = marketLambdasFrom1x2(pH, pD, pA);
          if (mk && isFinite(m.lambdaHome) && isFinite(m.lambdaAway)) {
            const lh = mk.home;
            const la = mk.away;
            const ts = topScores(scoreMatrix(lh, la), 25);
            if (ts && ts.length) {
              m.ftScorePureModel = m.ftScore;
              m.lambdaMarketHome = mk.home;
              m.lambdaMarketAway = mk.away;
              m.ftScore = ts[0].ft;
              m.ftProbability = Number((ts[0].p * 100).toFixed(1));
              m.ftSource = "market_1x2";
              if (m.explain && m.explain.ft) {
                m.explain.ft.model = { score: m.explain.ft.score, probability: m.explain.ft.probability, source: m.explain.ft.source };
                m.explain.ft.score = ts[0].ft;
                m.explain.ft.probability = Number((ts[0].p * 100).toFixed(1));
                m.explain.ft.source = "market_1x2";
                m.explain.ft.alternatives = ts.slice(1, 4).map((x) => ({ score: x.ft, probability: Number((x.p * 100).toFixed(1)) }));
              }
              m.topFt = ts.map((x) => ({ ft: x.ft, p: Number(x.p.toFixed(4)) }));
            }
          }
        }
      }
      matched.push({ m, sport: ODDS_SPORTS[codes[i]], hit });
    }
  }
  const top = matched.filter((x) => x.hit.eventId).sort((a, b) => (b.m.confidence || 0) - (a.m.confidence || 0)).slice(0, TOP_SCORE_ODDS);
  if (!top.length) return;
  const scoreLists = await Promise.all(top.map((x) => fetchScoreOdds(x.sport, x.hit.eventId, env, false)));
  for (let i = 0; i < top.length; i++) {
    const scores = scoreLists[i];
    if (!scores) continue;
    top[i].m.bookOdds = bookOddsFrom(top[i].m, top[i].hit, scores);
        if (scores && scores.ft && typeof scores.ft === "object") {
          const mm = top[i].m;
          let best = null;
          let tot = 0;
          for (const sc of Object.keys(scores.ft)) {
            const price = Number(scores.ft[sc]);
            if (!isFinite(price) || price <= 1) continue;
            const p = 1 / price;
            tot += p;
            if (!best || p > best.p) best = { sc, p };
          }
          if (best && tot > 0) {
            mm.ftScoreModel = mm.ftScore;
            mm.ftProbabilityModel = mm.ftProbability;
            mm.ftScore = best.sc;
            mm.ftProbability = +((best.p / tot) * 100).toFixed(1);
            mm.ftSource = "market";
            if (mm.explain && mm.explain.ft) {
              mm.explain.ft.model = { score: mm.explain.ft.score, probability: mm.explain.ft.probability, source: mm.explain.ft.source };
              mm.explain.ft.score = best.sc;
              mm.explain.ft.probability = Number(((best.p / tot) * 100).toFixed(1));
              mm.explain.ft.source = "market";
              const ranked = Object.keys(scores.ft).map((sc) => ({ sc, p: 1 / Number(scores.ft[sc]) })).filter((x) => isFinite(x.p) && x.p > 0).sort((a, b) => b.p - a.p);
              mm.explain.ft.alternatives = ranked.slice(1, 4).map((x) => ({ score: x.sc, probability: Number(((x.p / tot) * 100).toFixed(1)) }));
            }
          }
        }
  }
}
__name(attachOdds, "attachOdds");
__name2(attachOdds, "attachOdds");
__name22(attachOdds, "attachOdds");
async function scoreOddsRoute(url, env) {
  const league = url.searchParams.get("league");
  const eventId = url.searchParams.get("event");
  if (!league || !eventId) return { error: "faltan league o event" };
  const sport = ODDS_SPORTS[league];
  if (!sport) return { error: "league_not_mapped", league };
  const scores = await fetchScoreOdds(sport, eventId, env, true);
  if (!scores) return { error: "no_score_odds", league, event: eventId };
  const ft = url.searchParams.get("ft");
  const ht = url.searchParams.get("ht");
  const pft = Number(url.searchParams.get("pft") || 0);
  const pht = Number(url.searchParams.get("pht") || 0);
  const ftPrice = ft && scores.ft ? scores.ft[ft] ?? null : null;
  const htPrice = ht && scores.ht ? scores.ht[ht] ?? null : null;
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    league,
    event: eventId,
    ft: ftPrice !== null ? { score: ft, price: ftPrice, ev: evOf(pft / 100, ftPrice) } : null,
    ht: htPrice !== null ? { score: ht, price: htPrice, ev: evOf(pht / 100, htPrice) } : null,
    scores
  };
}
__name(scoreOddsRoute, "scoreOddsRoute");
__name2(scoreOddsRoute, "scoreOddsRoute");
__name22(scoreOddsRoute, "scoreOddsRoute");
async function oddsDiagRoute(url, env) {
  const key = env.ODDS_API_KEY;
  if (!key) return { error: "sin ODDS_API_KEY" };
  const sport = url.searchParams.get("sport");
  if (!sport) {
    const res2 = await fetch("https://api.the-odds-api.com/v4/sports/?apiKey=" + encodeURIComponent(key));
    const data2 = await res2.json();
    return { sports: Array.isArray(data2) ? data2.filter((s) => /soccer/.test(s.key)).map((s) => s.key) : data2 };
  }
  const markets = url.searchParams.get("markets") || "h2h";
  const eventId = url.searchParams.get("event");
  if (eventId) {
    const resEv = await fetch("https://api.the-odds-api.com/v4/sports/" + sport + "/events/" + encodeURIComponent(eventId) + "/odds?apiKey=" + encodeURIComponent(key) + "&regions=eu&markets=" + encodeURIComponent(markets) + "&oddsFormat=decimal");
    const remainingEv = resEv.headers.get("x-requests-remaining");
    const usedEv = resEv.headers.get("x-requests-used");
    const dataEv = await resEv.json().catch(() => ({}));
    if (!resEv.ok) return { status: resEv.status, remaining: remainingEv, used: usedEv, data: dataEv };
    const foundEv = /* @__PURE__ */ new Set();
    for (const b of dataEv && dataEv.bookmakers || []) {
      for (const m of b.markets || []) foundEv.add(m.key);
    }
    const booksEv = dataEv && dataEv.bookmakers || [];
    const b0 = booksEv.find((b) => /1x/i.test(b.key)) || booksEv[0];
    let sampleEv = null;
    if (b0) {
      sampleEv = {
        book: b0.key,
        markets: (b0.markets || []).map((m) => ({
          key: m.key,
          outcomes: (m.outcomes || []).length,
          first: (m.outcomes || []).slice(0, 6).map((o) => o.name + "=" + o.price)
        }))
      };
    }
    return { status: resEv.status, event: eventId, requested: markets, found: [...foundEv], remaining: remainingEv, used: usedEv, sample: sampleEv };
  }
  const res = await fetch("https://api.the-odds-api.com/v4/sports/" + sport + "/odds?apiKey=" + encodeURIComponent(key) + "&regions=eu&markets=" + encodeURIComponent(markets) + "&oddsFormat=decimal");
  const remaining = res.headers.get("x-requests-remaining");
  const used = res.headers.get("x-requests-used");
  const data = await res.json();
  if (!Array.isArray(data)) return { status: res.status, remaining, used, data };
  const books = /* @__PURE__ */ new Set();
  const found = /* @__PURE__ */ new Set();
  for (const ev of data) {
    for (const b of ev.bookmakers || []) {
      books.add(b.key);
      for (const m of b.markets || []) found.add(m.key);
    }
  }
  let sample = null;
  const ev0 = data[0];
  if (ev0) {
    const b0 = (ev0.bookmakers || []).find((b) => /1x/i.test(b.key)) || (ev0.bookmakers || [])[0];
    if (b0) {
      sample = {
        home: ev0.home_team,
        away: ev0.away_team,
        time: ev0.commence_time,
        book: b0.key,
        markets: (b0.markets || []).map((m) => ({
          key: m.key,
          outcomes: (m.outcomes || []).length,
          first: (m.outcomes || []).slice(0, 6).map((o) => o.name + "=" + o.price)
        }))
      };
    }
  }
  return {
    sport,
    requested: markets,
    found: [...found].sort(),
    events: data.length,
    bookmakers: [...books].sort(),
    has1xbet: [...books].some((b) => /1x/i.test(b)),
    remaining,
    used,
    sample
  };
}
__name(oddsDiagRoute, "oddsDiagRoute");
__name2(oddsDiagRoute, "oddsDiagRoute");
__name22(oddsDiagRoute, "oddsDiagRoute");
async function todayRoute(url, env) {
  const dateStr = url.searchParams.get("date") || todayISO();
  const date = /* @__PURE__ */ new Date(dateStr + "T12:00:00Z");
  if (Number.isNaN(date.getTime())) {
    return { error: "bad_date", message: "Usa ?date=YYYY-MM-DD" };
  }
  const fresh = url.searchParams.get("fresh") === "1";
  const respKey = KV_RESP + "today:" + dateStr;
  if (!fresh) {
    const cachedResp = await kvGet(env, respKey, "json");
    if (cachedResp && Array.isArray(cachedResp.matches)) {
      const predKey = KV_PRED + dateStr;
      const existing = await kvGet(env, predKey, "json");
      if (!existing) {
        await kvPut(env, predKey, JSON.stringify({
          date: dateStr,
          savedAt: cachedResp.cachedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
          matches: cachedResp.matches.map((mm) => ({
            id: mm.id,
            league: mm.league,
            home: mm.home,
            away: mm.away,
            homeCsv: mm.homeCsv,
            awayCsv: mm.awayCsv,
            htScore: mm.htScore,
            ftScore: mm.ftScore,
            jointProbability: mm.jointProbability,
            ftProbability: mm.ftProbability,
            confidence: mm.confidence,
            ftConfidence: mm.ftConfidence ?? null,
            ftConcentration: mm.ftConcentration ?? null,
            marketLambda: mm.bookOdds?.marketLambda ?? null,
            lambdaGap: mm.bookOdds?.lambdaGap ?? null,
            lambdaGapAlt: mm.bookOdds?.lambdaGapAlt ?? null,
            lambdaGapAdj: mm.bookOdds?.lambdaGapAdj ?? null
          }))
        }), 2592e3);
      }
      return Object.assign({}, cachedResp, { servedFrom: "kv" });
    }
  }
  const fixtures = await apiGet("/fixtures?date=" + dateStr, env);
  const found = fixtures.length;
  const selected = fixtures.filter((f) => { const lg = BY_API.get(f.league?.id); return Boolean(lg) && ["E0", "FA", "EFLC"].includes(lg.code); });
  const csvCache = /* @__PURE__ */ new Map();
  const matches = [];
  for (const f of selected) {
    const league = BY_API.get(f.league.id);
    const homeApi = f.teams?.home?.name || "";
    const awayApi = f.teams?.away?.name || "";
    if (!csvCache.has(league.code)) csvCache.set(league.code, await loadLeague(league.code === "FA" || league.code === "EFLC" ? "E0" : league.code, date, env));
    let rows = csvCache.get(league.code);
    const home = resolveTeam(homeApi);
    const away = resolveTeam(awayApi);
    rows = await withLowerLeague(league, date, env, rows, home, away);
    let analysis = null;
    if (rows.length) {
      try {
        analysis = analyse(rows, home, away, dateStr);
      } catch (_) {
        analysis = null;
      }
    }
    const bestHtFt = analysis?.topHtFt?.[0] || null;
    const bestFt = analysis?.topFt?.[0] || null;
    const confidence = analysis ? Math.max(analysis.probHome, analysis.probDraw, analysis.probAway) : 0;
    const joint = bestHtFt ? +(bestHtFt.p * 100).toFixed(1) : 0;
    const htPick = bestHtFt ? bestHtFt.ht : null;
    const htMarg = analysis?.topHt?.find((x) => x.ht === htPick) || null;
    const htProb = htMarg ? htMarg.p : 0;
    const marginalFt = bestFt ? bestFt.ft : null;
    const jointFt = bestHtFt ? bestHtFt.ft : null;
    const isCoherent = /* @__PURE__ */ __name222222((ht, ft) => {
      if (!ht || !ft) return true;
      const hp = ht.split("-").map(Number);
      const fp = ft.split("-").map(Number);
      if (hp.length !== 2 || fp.length !== 2 || hp.some(Number.isNaN) || fp.some(Number.isNaN)) return true;
      return fp[0] >= hp[0] && fp[1] >= hp[1];
    }, "isCoherent");
    const useMarginal = marginalFt !== null && isCoherent(htPick, marginalFt);
    const ftPick = useMarginal ? marginalFt : jointFt;
    const ftMarg = analysis?.topFt?.find((x) => x.ft === ftPick) || null;
    const ftProb = ftMarg ? ftMarg.p : bestHtFt ? bestHtFt.p : 0;
    const ftTop5 = (analysis?.topFt || []).slice(0, 5);
    const ftP1 = ftTop5[0] ? ftTop5[0].p : 0;
    const ftP2 = ftTop5[1] ? ftTop5[1].p : 0;
    const ftConfidence = ftP1 + ftP2 > 0 ? Number((ftP1 / (ftP1 + ftP2) * 100).toFixed(1)) : null;
    const ftConcentration = ftTop5.length ? Number((ftTop5.reduce((s, x) => s + x.p, 0) * 100).toFixed(1)) : null;
    const explain = analysis ? buildExplain(analysis, htPick, ftPick, ftProb, useMarginal) : null;
    const fairOdds = {
      ft: fairOdd(ftProb),
      ht: fairOdd(htProb)
    };
    matches.push({
      id: f.fixture?.id ?? null,
      league: league.code,
      leagueName: league.name,
      country: league.country,
      kickoff: f.fixture?.date ?? null,
      status: f.fixture?.status?.short ?? null,
      home: homeApi,
      away: awayApi,
      homeCsv: home,
      awayCsv: away,
      homeLogo: f.teams?.home?.logo ?? null,
      awayLogo: f.teams?.away?.logo ?? null,
      isCup: league.code === "FA" || league.code === "EFLC", cupPlEligible: !(league.code === "FA" || league.code === "EFLC") || rows.some((r) => norm(r.home) === norm(home) || norm(r.away) === norm(home) || norm(r.home) === norm(away) || norm(r.away) === norm(away)), hasStats: Boolean(analysis),
      htScore: htPick,
      ftScore: ftPick,
      htProbability: +(htProb * 100).toFixed(1),
      ftProbability: +(ftProb * 100).toFixed(1),
      ftSource: useMarginal ? "marginal" : "joint",
      explain,
      fairOdds,
      jointProbability: joint,
      ftConfidence,
      ftConcentration,
      confidence: +(confidence * 100).toFixed(1),
      ...analysis ? (({ probHome, probDraw, probAway, ...rest }) => rest)(analysis) : {}
    });
  }
  const visible = matches.filter((m) => m.hasStats && (!m.isCup || m.cupPlEligible));
  visible.sort((a, b) => b.confidence - a.confidence);
  await attachOdds(visible, dateStr, env);
  const payload = {
    service: "MARCADOR ELITE",
    version: VERSION,
    date: dateStr,
    timezone: TZ,
    matchesFound: found,
    matchesSelected: visible.length,
    servedFrom: "live",
    cachedAt: (/* @__PURE__ */ new Date()).toISOString(),
    note: "Solo se listan partidos de la Premier League (E0), FA Cup y EFL Cup; estas dos ultimas solo cuando juega al menos un equipo de la Premier League. El analisis usa el historico de E0; el marcador exacto procede del mercado (correct_score) cuando esta disponible y se liquida a 90 minutos.",
    matches: visible
  };
  await kvPut(env, respKey, JSON.stringify(payload), secondsUntilEndOfDayUTC());
  await kvPut(env, KV_PRED + dateStr, JSON.stringify({
    date: dateStr,
    savedAt: (/* @__PURE__ */ new Date()).toISOString(),
    matches: visible.map((mm) => ({
      id: mm.id,
      league: mm.league,
      home: mm.home,
      away: mm.away,
      homeCsv: mm.homeCsv,
      awayCsv: mm.awayCsv,
      htScore: mm.htScore,
      ftScore: mm.ftScore,
      jointProbability: mm.jointProbability,
      ftProbability: mm.ftProbability,
      confidence: mm.confidence,
      ftConfidence: mm.ftConfidence ?? null,
      ftConcentration: mm.ftConcentration ?? null,
      marketLambda: mm.bookOdds?.marketLambda ?? null,
      lambdaGap: mm.bookOdds?.lambdaGap ?? null,
      lambdaGapAlt: mm.bookOdds?.lambdaGapAlt ?? null,
      lambdaGapAdj: mm.bookOdds?.lambdaGapAdj ?? null
    }))
  }), 2592e3);
  return payload;
}
__name(todayRoute, "todayRoute");
__name2(todayRoute, "todayRoute");
__name22(todayRoute, "todayRoute");
__name222(todayRoute, "todayRoute");
__name2222(todayRoute, "todayRoute");
__name22222(todayRoute, "todayRoute");
__name222222(todayRoute, "todayRoute");
__name2222222(todayRoute, "todayRoute");
__name22222222(todayRoute, "todayRoute");
__name222222222(todayRoute, "todayRoute");
__name2222222222(todayRoute, "todayRoute");
async function predictRoute(url, env) {
  const id = url.searchParams.get("fixture");
  if (!id) return { error: "missing_fixture", message: "Usa ?fixture=<id>" };
  const fixtures = await apiGet("/fixtures?id=" + id, env);
  const f = fixtures[0];
  if (!f) return { error: "not_found", message: "No existe el partido " + id };
  const league = BY_API.get(f.league?.id);
  if (!league) {
    return {
      error: "league_not_covered",
      message: "La liga " + (f.league?.name || "") + " no esta cubierta por football-data.co.uk",
      leagueId: f.league?.id ?? null
    };
  }
  const date = new Date(f.fixture?.date || Date.now());
  const matchDate = date.toISOString().slice(0, 10);
  let rows = await loadLeague(league.code, date, env);
  const home = resolveTeam(f.teams?.home?.name || "");
  const away = resolveTeam(f.teams?.away?.name || "");
  rows = await withLowerLeague(league, date, env, rows, home, away);
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    fixture: Number(id),
    league: league.code,
    leagueName: league.name,
    country: league.country,
    kickoff: f.fixture?.date ?? null,
    home: f.teams?.home?.name ?? null,
    away: f.teams?.away?.name ?? null,
    homeCsv: home,
    awayCsv: away,
    homeLogo: f.teams?.home?.logo ?? null,
    awayLogo: f.teams?.away?.logo ?? null,
    historyRows: rows.length,
    ...rows.length ? analyse(rows, home, away, matchDate) : { error: "no_csv_data" }
  };
}
__name(predictRoute, "predictRoute");
__name2(predictRoute, "predictRoute");
__name22(predictRoute, "predictRoute");
__name222(predictRoute, "predictRoute");
__name2222(predictRoute, "predictRoute");
__name22222(predictRoute, "predictRoute");
__name222222(predictRoute, "predictRoute");
__name2222222(predictRoute, "predictRoute");
__name22222222(predictRoute, "predictRoute");
__name222222222(predictRoute, "predictRoute");
__name2222222222(predictRoute, "predictRoute");
async function diagRoute(url, env) {
  const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const counterKey = KV_COUNTER + day;
  const out = {
    service: "MARCADOR ELITE",
    version: VERSION,
    time: (/* @__PURE__ */ new Date()).toISOString(),
    checks: {}
  };
  out.checks.bindings = {
    APISPORTS_KEY: Boolean(env.APISPORTS_KEY),
    MARCADOR_KV: Boolean(env.MARCADOR_KV)
  };
  const cdLeft = await cooldownLeft(env);
  out.checks.cooldown = cdLeft > 0 ? { active: true, secondsLeft: cdLeft } : { active: false };
  const used = Number(await kvGet(env, counterKey)) || 0;
  if (url.searchParams.get("reset") === "1") {
    await kvPut(env, counterKey, "0", 172800);
    out.checks.localCounter = { day, used: 0, limit: DAILY_LIMIT, reset: true };
  } else {
    out.checks.localCounter = { day, used, limit: DAILY_LIMIT, remaining: Math.max(0, DAILY_LIMIT - used) };
  }
  if (url.searchParams.get("api") === "1") {
    try {
      const res = await fetch(API + "/status", { headers: { "x-apisports-key": env.APISPORTS_KEY || "" } });
      const body = await res.json().catch(() => ({}));
      const errs = body?.errors ?? null;
      const errTxt = errs ? JSON.stringify(errs) : "";
      if (res.status === 429 || /rateLimit|Too many requests/i.test(errTxt)) {
        await startCooldown(env);
      }
      const ok = res.ok && !(errs && Object.keys(errs).length);
      if (ok) {
        await kvPut(env, counterKey, String(used + 1), 172800);
        out.checks.localCounter.used = used + 1;
        out.checks.localCounter.remaining = Math.max(0, DAILY_LIMIT - (used + 1));
      }
      out.checks.apiFootball = {
        httpStatus: res.status,
        requests: body?.response?.requests ?? null,
        subscription: body?.response?.subscription ?? null,
        errors: errs
      };
    } catch (e) {
      out.checks.apiFootball = { error: String(e && e.message ? e.message : e) };
    }
  } else {
    out.checks.apiFootball = {
      skipped: true,
      hint: "anade ?api=1 para consultar API-Football (gasta 1 llamada del contador)"
    };
  }
  try {
    const list = await env.MARCADOR_KV.list({ limit: 50 });
    out.checks.kv = {
      totalKeysListed: list.keys.length,
      keys: list.keys.map((k) => k.name)
    };
  } catch (e) {
    out.checks.kv = { error: String(e && e.message ? e.message : e) };
  }
  return out;
}
__name(diagRoute, "diagRoute");
__name2(diagRoute, "diagRoute");
__name22(diagRoute, "diagRoute");
__name222(diagRoute, "diagRoute");
__name2222(diagRoute, "diagRoute");
__name22222(diagRoute, "diagRoute");
__name222222(diagRoute, "diagRoute");
__name2222222(diagRoute, "diagRoute");
__name22222222(diagRoute, "diagRoute");
__name222222222(diagRoute, "diagRoute");
__name2222222222(diagRoute, "diagRoute");
async function scoreRoute(url, env) {
  const dateStr = url.searchParams.get("date") || todayISO();
  const stored = await kvGet(env, KV_PRED + dateStr, "json");
  if (!stored || !Array.isArray(stored.matches)) {
    return { error: "no_predictions", message: "No hay predicciones guardadas para " + dateStr + ". Se guardan al llamar a /api/today." };
  }
  const date = /* @__PURE__ */ new Date(dateStr + "T12:00:00Z");
  const cache = /* @__PURE__ */ new Map();
  const results = [];
  let settled = 0, htSettled = 0, hitFt = 0, hitHt = 0, hitBoth = 0;
  for (const p of stored.matches) {
    if (!cache.has(p.league)) cache.set(p.league, await loadLeague(p.league, date, env));
    const rows = cache.get(p.league);
    const hk = norm(p.homeCsv || p.home);
    const ak = norm(p.awayCsv || p.away);
    if (!p.ftScore) {
      results.push({ home: p.home, away: p.away, league: p.league, status: "sin_pronostico" });
      continue;
    }
    const candidates = rows.filter((r) => norm(r.home) === hk && norm(r.away) === ak);
    const row = pickRowForDate(candidates, dateStr);
    if (!row) {
      results.push({
        home: p.home,
        away: p.away,
        league: p.league,
        status: "sin_resultado",
        reason: candidates.length ? "sin_resultado_para_esa_fecha" : "equipo_no_encontrado"
      });
      continue;
    }
    settled++;
    const realFt = row.fthg + "-" + row.ftag;
    const realHt = row.hthg === null || row.htag === null ? null : row.hthg + "-" + row.htag;
    const okFt = p.ftScore === realFt;
    const okHt = realHt === null ? null : p.htScore === realHt;
    const okBoth = okHt === null ? null : okFt && okHt;
    if (realHt !== null) htSettled++;
    if (okFt) hitFt++;
    if (okHt === true) hitHt++;
    if (okBoth === true) hitBoth++;
    results.push({
      home: p.home,
      away: p.away,
      league: p.league,
      matchDate: row.date,
      predHt: p.htScore,
      realHt,
      predFt: p.ftScore,
      realFt,
      jointProbability: p.jointProbability,
      confidence: p.confidence,
      ftProbability: p.ftProbability ?? null,
      ftConcentration: p.ftConcentration ?? null,
      htStatus: okHt === null ? "sin_datos" : okHt ? "acertado" : "fallado",
      ftStatus: okFt ? "acertado" : "fallado",
      okHt,
      okFt,
      okBoth
    });
  }
  const pct = /* @__PURE__ */ __name22222222((n) => settled ? +(n * 100 / settled).toFixed(1) : 0, "pct");
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    date: dateStr,
    savedAt: stored.savedAt ?? null,
    total: stored.matches.length,
    settled,
    htSettled,
    hitFt,
    hitHt,
    hitBoth,
    pctFt: pct(hitFt),
    pctHt: htSettled ? +(hitHt * 100 / htSettled).toFixed(1) : 0,
    pctBoth: pct(hitBoth),
    note: "settled = partidos con resultado en el CSV. El descanso solo existe en ligas de /mmz4281/.",
    results
  };
}
__name(scoreRoute, "scoreRoute");
__name2(scoreRoute, "scoreRoute");
__name22(scoreRoute, "scoreRoute");
__name222(scoreRoute, "scoreRoute");
__name2222(scoreRoute, "scoreRoute");
__name22222(scoreRoute, "scoreRoute");
__name222222(scoreRoute, "scoreRoute");
__name2222222(scoreRoute, "scoreRoute");
__name22222222(scoreRoute, "scoreRoute");
async function historyRoute(url, env) {
  const list = await env.MARCADOR_KV.list({ prefix: KV_PRED, limit: 1e3 });
  const names = (list.keys || []).map((k) => k.name).sort();
  const byDay = [];
  let total = 0, settled = 0, hitFt = 0, hitHt = 0, hitBoth = 0;
  for (const name of names) {
    const dateStr = name.slice(KV_PRED.length);
    const histKey = "hist:" + dateStr;
    let day = await kvGet(env, histKey, "json");
    if (!day) {
      day = await scoreRoute(new URL("https://local/api/score?date=" + dateStr), env);
      if (day && !day.error && day.total > 0 && day.settled === day.total) {
        await kvPut(env, histKey, JSON.stringify(day), 2592e3);
      }
    }
    if (!day || day.error) {
      byDay.push({ date: dateStr, status: "sin_datos" });
      continue;
    }
    total += day.total || 0;
    settled += day.settled || 0;
    hitFt += day.hitFt || 0;
    hitHt += day.hitHt || 0;
    hitBoth += day.hitBoth || 0;
    byDay.push({ date: dateStr, total: day.total, settled: day.settled, hitFt: day.hitFt, hitHt: day.hitHt, hitBoth: day.hitBoth, pctFt: day.pctFt, pctHt: day.pctHt, pctBoth: day.pctBoth });
  }
  const pct = /* @__PURE__ */ __name22222222((n) => settled ? +(n * 100 / settled).toFixed(1) : 0, "pct");
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    days: byDay.length,
    totals: { total, settled, hitFt, hitHt, hitBoth, pctFt: pct(hitFt), pctHt: pct(hitHt), pctBoth: pct(hitBoth) },
    byDay
  };
}
__name(historyRoute, "historyRoute");
__name2(historyRoute, "historyRoute");
__name22(historyRoute, "historyRoute");
__name222(historyRoute, "historyRoute");
__name2222(historyRoute, "historyRoute");
__name22222(historyRoute, "historyRoute");
__name222222(historyRoute, "historyRoute");
__name2222222(historyRoute, "historyRoute");
__name22222222(historyRoute, "historyRoute");
async function calibrationRoute(url, env) {
  const list = await env.MARCADOR_KV.list({ prefix: KV_PRED, limit: 1e3 });
  const names = (list.keys || []).map((k) => k.name).sort();
  const edges = [0, 7, 9, 11, 14, 100];
  const buckets = [];
  for (let i = 0; i < edges.length - 1; i++) {
    buckets.push({ lo: edges[i], hi: edges[i + 1], n: 0, hits: 0, sumP: 0, sumConc: 0, concN: 0 });
  }
  let settled = 0, hits = 0;
  for (const name of names) {
    const dateStr = name.slice(KV_PRED.length);
    const day = await scoreRoute(new URL("https://local/api/score?date=" + dateStr), env);
    if (!day || day.error) continue;
    for (const r2 of day.results || []) {
      if (r2.status) continue;
      if (r2.ftStatus === "sin_datos") continue;
      const p = Number(r2.ftProbability);
      if (!Number.isFinite(p)) continue;
      settled++;
      const ok = r2.ftStatus === "acertado";
      if (ok) hits++;
      for (const b of buckets) {
        if (p >= b.lo && p < b.hi) {
          b.n++;
          b.sumP += p;
          if (ok) b.hits++;
          if (r2.ftConcentration != null) {
            b.sumConc += r2.ftConcentration;
            b.concN++;
          }
          break;
        }
      }
    }
  }
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    days: names.length,
    settled,
    hits,
    hitRate: settled ? Number((hits * 100 / settled).toFixed(1)) : null,
    note: "Con menos de 200 partidos resueltos los tramos no son concluyentes.",
    buckets: buckets.map((b) => ({
      range: b.lo + "-" + b.hi,
      matches: b.n,
      predicted: b.n ? Number((b.sumP / b.n).toFixed(1)) : null,
      actual: b.n ? Number((b.hits * 100 / b.n).toFixed(1)) : null,
      gap: b.n ? Number((b.hits * 100 / b.n - b.sumP / b.n).toFixed(1)) : null,
      meanConcentration: b.concN ? Number((b.sumConc / b.concN).toFixed(1)) : null
    }))
  };
}
__name(calibrationRoute, "calibrationRoute");
__name2(calibrationRoute, "calibrationRoute");
__name22(calibrationRoute, "calibrationRoute");
async function compareRoute(url, env) {
  const n = Math.max(1, Math.min(50, Number(url.searchParams.get("n")) || 5));
  const list = await env.MARCADOR_KV.list({ prefix: KV_PRED, limit: 1e3 });
  const names = (list.keys || []).map((k) => k.name).sort();
  const acc = { conf: { picks: 0, htPicks: 0, bothPicks: 0, hitFt: 0, hitHt: 0, hitBoth: 0 }, joint: { picks: 0, htPicks: 0, bothPicks: 0, hitFt: 0, hitHt: 0, hitBoth: 0 } };
  const byDay = [];
  for (const name of names) {
    const dateStr = name.slice(KV_PRED.length);
    const day = await scoreRoute(new URL("https://local/api/score?date=" + dateStr), env);
    if (!day || day.error) continue;
    const settled = (day.results || []).filter((r) => !r.status);
    if (!settled.length) continue;
    const byConf = settled.slice().sort((a, b) => (b.confidence || 0) - (a.confidence || 0)).slice(0, n);
    const byJoint = settled.slice().sort((a, b) => (b.jointProbability || 0) - (a.jointProbability || 0)).slice(0, n);
    const count = /* @__PURE__ */ __name22222222((arr) => ({ picks: arr.length, htPicks: arr.filter((r) => r.okHt !== null).length, bothPicks: arr.filter((r) => r.okBoth !== null).length, hitFt: arr.filter((r) => r.okFt === true).length, hitHt: arr.filter((r) => r.okHt === true).length, hitBoth: arr.filter((r) => r.okBoth === true).length }), "count");
    const c = count(byConf), j = count(byJoint);
    for (const k of ["picks", "htPicks", "bothPicks", "hitFt", "hitHt", "hitBoth"]) {
      acc.conf[k] += c[k];
      acc.joint[k] += j[k];
    }
    byDay.push({ date: dateStr, settled: settled.length, confidence: c, jointProbability: j });
  }
  const pct = /* @__PURE__ */ __name22222222((h, p) => p ? +(h * 100 / p).toFixed(1) : 0, "pct");
  return {
    service: "MARCADOR ELITE",
    version: VERSION,
    n,
    days: byDay.length,
    byConfidence: Object.assign({}, acc.conf, { pctFt: pct(acc.conf.hitFt, acc.conf.picks), pctHt: pct(acc.conf.hitHt, acc.conf.htPicks), pctBoth: pct(acc.conf.hitBoth, acc.conf.bothPicks) }),
    byJointProbability: Object.assign({}, acc.joint, { pctFt: pct(acc.joint.hitFt, acc.joint.picks), pctHt: pct(acc.joint.hitHt, acc.joint.htPicks), pctBoth: pct(acc.joint.hitBoth, acc.joint.bothPicks) }),
    byDay
  };
}
__name(compareRoute, "compareRoute");
__name2(compareRoute, "compareRoute");
__name22(compareRoute, "compareRoute");
__name222(compareRoute, "compareRoute");
__name2222(compareRoute, "compareRoute");
__name22222(compareRoute, "compareRoute");
__name222222(compareRoute, "compareRoute");
__name2222222(compareRoute, "compareRoute");
__name22222222(compareRoute, "compareRoute");

function isValidFixtureId(value) {
  return /^\\d+$/.test(String(value ?? ""));
}
function seasonCodesForKickoff(kickoff) {
  const date = new Date(kickoff);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Invalid fixture kickoff");
  const year = date.getUTCFullYear();
  const start = date.getUTCMonth() >= 6 ? year : year - 1;
  return [start - 3, start - 2, start - 1, start].map((first) =>
    String(first).slice(-2) + String(first + 1).slice(-2)
  );
}
async function loadExactusSeason(season, env, optional = false) {
  const key = "exactus:football-data:E0:" + season;
  const cached = await kvGet(env, key);
  if (cached) return cached;
  const result = await fetch("https://www.football-data.co.uk/mmz4281/" + season + "/E0.csv");
  if (!result.ok) {
    if (optional && result.status === 404) return null;
    throw new Error("Football-Data CSV unavailable for season " + season + " (" + result.status + ")");
  }
  const csv = new TextDecoder("windows-1252").decode(await result.arrayBuffer());
  await kvPut(env, key, csv, 21600);
  return csv;
}
async function exactusPredictRoute(url, env) {
  const fixtureId = url.searchParams.get("fixture");
  if (!isValidFixtureId(fixtureId)) {
    return json({ error: "missing_fixture", message: "Usa /api/exactus/predict?fixture=<id>", engine: "EXACTUS" }, 400);
  }
  const metadata = await predictRoute(new URL("https://local/api/predict?fixture=" + encodeURIComponent(fixtureId)), env);
  if (metadata.error) return json({ ...metadata, engine: "EXACTUS", canary: true }, metadata.error === "not_found" ? 404 : 422);
  if (metadata.league !== "E0") {
    return json({
      error: "league_not_validated",
      message: "EXACTUS canary solo está validado para Premier League (E0).",
      league: metadata.league ?? null,
      engine: "EXACTUS"
    }, 422);
  }
  const seasons = seasonCodesForKickoff(metadata.kickoff);
  const csvFiles = await Promise.all(seasons.map((season, index) =>
    loadExactusSeason(season, env, index === seasons.length - 1)
  ));
  const availableSeasons = seasons.filter((season, index) => csvFiles[index] !== null);
  const rows = csvFiles.filter((csv) => csv !== null).flatMap((csv) => parseFootballDataCsv(csv));
  const prediction = predictFixture(rows, {
    kickoff: metadata.kickoff,
    home: metadata.homeCsv || metadata.home,
    away: metadata.awayCsv || metadata.away
  }, { warmupMatches: 60, minTeamMatches: 2, halfLifeDays: 180, shrinkK: 6 });
  return json({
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

var worker_default = {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(todayRoute(new URL("https://local/api/today"), env)); ctx.waitUntil(harvestTick(env));
  },
  async fetch(request, env) {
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
    try {
      switch (url.pathname.replace(/\/+$/, "") || "/") {
        case "/":
          return json({
            service: "MARCADOR ELITE",
            version: VERSION,
            endpoints: ["/health", "/api/leagues", "/api/today?date=YYYY-MM-DD", "/api/predict?fixture=<id>", "/api/score?date=YYYY-MM-DD", "/api/history", "/api/compare?n=5", "/api/diag"]
          });
        case "/health":
          return json({ ok: true, service: "MARCADOR ELITE", version: VERSION, time: (/* @__PURE__ */ new Date()).toISOString() });
        case "/api/leagues":
          return json(await leaguesRoute());
        case "/api/today":
          return json(await todayRoute(url, env));
        case "/api/predict":
          return json(await predictRoute(url, env));
        case "/api/exactus/predict":
          return exactusPredictRoute(url, env);
        case "/api/score":
          return json(await scoreRoute(url, env));
        case "/api/history":
          return json(await historyRoute(url, env));
        case "/api/compare":
          return json(await compareRoute(url, env));
        case "/api/diag":
          return json(await diagRoute(url, env));
        case "/api/oddsdiag":
          return json(await oddsDiagRoute(url, env));
        case "/api/scoreodds":
          return json(await scoreOddsRoute(url, env));
        case "/api/harvestxg": return json(await harvestXgRoute(url, env)); case "/api/pitchtest": return json(await pitchTestRoute(url, env)); case "/api/loadcsv": return json(await loadCsvRoute(url, env)); case "/api/calibration":
          return json(await calibrationRoute(url, env));
        default:
          return json({ error: "not_found", path: url.pathname }, 404);
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const cdMatch = /^COOLDOWN:(\d+)/.exec(msg);
      if (cdMatch) {
        const secs = Number(cdMatch[1]);
        return json({
          error: "rate_limited",
          message: "API-Football esta limitando las peticiones. Reintenta en " + secs + " s.",
          retryAfter: secs,
          raw: msg
        }, 429);
      }
      const daily = /LIMITE_DIARIO/.test(msg);
      const rate = /rateLimit|Too many requests|per minute/i.test(msg);
      return json({
        error: daily ? "daily_limit" : rate ? "rate_limited" : "internal",
        message: daily ? "Limite diario de " + DAILY_LIMIT + " consultas alcanzado. Vuelve manana o mira /api/diag." : rate ? "API-Football ha rechazado la peticion por limite de peticiones. Espera un minuto y reintenta." : msg,
        raw: msg
      }, daily || rate ? 429 : 500);
    }
  }
};
export {
  worker_default as default,
  isValidFixtureId,
  seasonCodesForKickoff
};
//# sourceMappingURL=worker.js.map
