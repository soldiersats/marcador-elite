const VERSION = "5.0 CSV";
const FDCO = "https://www.football-data.co.uk/mmz4281";
const API = "https://v3.football.api-sports.io";
const TZ = "Europe/Berlin";

const LEAGUES = [
  { code: "E0", api: 39, name: "Premier League", country: "England" },
  { code: "E1", api: 40, name: "Championship", country: "England" },
  { code: "E2", api: 41, name: "League One", country: "England" },
  { code: "E3", api: 42, name: "League Two", country: "England" },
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
  { code: "T1", api: 203, name: "Süper Lig", country: "Turkey" },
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

const BY_API = new Map(LEAGUES.map(l => [l.api, l]));

const ALIASES = {
  "manchester united": "Man United", "manchester city": "Man City",
  "newcastle united": "Newcastle", "nottingham forest": "Nott'm Forest",
  "wolverhampton wanderers": "Wolves", "west ham united": "West Ham",
  "brighton & hove albion": "Brighton", "sheffield wednesday": "Sheffield Weds",
  "queens park rangers": "QPR", "west bromwich albion": "West Brom",
  "stoke city": "Stoke", "swansea city": "Swansea", "hull city": "Hull",
  "cardiff city": "Cardiff", "leeds united": "Leeds", "norwich city": "Norwich",
  "ipswich town": "Ipswich", "blackburn rovers": "Blackburn",
  "bolton wanderers": "Bolton", "preston north end": "Preston",
  "coventry city": "Coventry", "aston villa": "Aston Villa",
  "crystal palace": "Crystal Palace", "afc bournemouth": "Bournemouth",
  "luton town": "Luton", "birmingham city": "Birmingham", "derby county": "Derby",
  "wigan athletic": "Wigan", "rotherham united": "Rotherham",
  "doncaster rovers": "Doncaster", "tranmere rovers": "Tranmere",
  "bristol city": "Bristol City", "bristol rovers": "Bristol Rovers",
  "peterborough united": "Peterborough", "oxford united": "Oxford Utd",
  "cambridge united": "Cambridge", "charlton athletic": "Charlton",
  "milton keynes dons": "Milton Keynes Dons", "mk dons": "Milton Keynes Dons",
  "stockport county": "Stockport", "salford city": "Salford",
  "forest green rovers": "Forest Green", "ac milan": "Milan",
  "internazionale": "Inter", "internazionale milano": "Inter", "as roma": "Roma",
  "hellas verona": "Verona", "bayern munich": "Bayern Munich",
  "borussia dortmund": "Dortmund", "rb leipzig": "RB Leipzig",
  "bayer leverkusen": "Leverkusen", "eintracht frankfurt": "Ein Frankfurt",
  "borussia monchengladbach": "M'gladbach", "werder bremen": "Werder Bremen",
  "vfl wolfsburg": "Wolfsburg", "mainz 05": "Mainz", "union berlin": "Union Berlin",
  "1. fc koln": "FC Koln", "cologne": "FC Koln",
  "paris saint germain": "Paris SG", "olympique marseille": "Marseille",
  "olympique lyonnais": "Lyon", "saint etienne": "St Etienne",
  "real madrid": "Real Madrid", "atletico madrid": "Ath Madrid",
  "real betis": "Betis", "real sociedad": "Sociedad",
  "athletic bilbao": "Ath Bilbao", "athletic club": "Ath Bilbao",
  "celta vigo": "Celta", "rayo vallecano": "Vallecano", "las palmas": "Las Palmas",
  "psv eindhoven": "PSV Eindhoven", "az alkmaar": "AZ Alkmaar",
  "fc porto": "Porto", "sporting cp": "Sp Lisbon", "sporting lisbon": "Sp Lisbon",
  "vitoria guimaraes": "Guimaraes", "olympiacos": "Olympiakos",
  "aek athens": "AEK", "club brugge": "Club Brugge"
};

function json(d, s = 200) {
  return new Response(JSON.stringify(d, null, 2), {
    status: s,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" }
  });
}

function norm(s) {
  return String(s || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|sc|afc|ac|as|ss|ssc|us|cd|ud|sv|vfl|vfb|tsg|fsv|bk|if|ff|fk|sk)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function resolveTeam(n) { return ALIASES[norm(n)] || n; }

function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

function seasonCode(d) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const s = m >= 7 ? y : y - 1;
  return String(s % 100).padStart(2, "0") + String((s + 1) % 100).padStart(2, "0");
}

const mem = new Map();

async function fetchCsv(u) {
  if (mem.has(u)) return mem.get(u);
  const hit = await caches.default.match(u);
  if (hit) { const t = await hit.text(); mem.set(u, t); return t; }
  const r = await fetch(u, { cf: { cacheTtl: 43200, cacheEverything: true } });
  if (!r.ok) { mem.set(u, null); return null; }
  const t = await r.text(); mem.set(u, t); return t;
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map(s => s.trim());
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(",");
    if (p.length < head.length) continue;
    const o = {};
    for (let j = 0; j < head.length; j++) o[head[j]] = p[j].trim();
    out.push(o);
  }
  return out;
}

function normalizeRows(raw) {
  if (!raw.length) return [];
  const isNew = "Home" in raw[0];
  const out = [];
  for (const r of raw) {
    const home = isNew ? r.Home : r.HomeTeam;
    const away = isNew ? r.Away : r.AwayTeam;
    const fthg = Number(isNew ? r.HG : r.FTHG);
    const ftag = Number(isNew ? r.AG : r.FTAG);
    if (!home || !away || !Number.isFinite(fthg) || !Number.isFinite(ftag)) continue;
    out.push({ home, away, fthg, ftag });
  }
  return out;
}

async function loadLeague(code, date) {
  const urls = [`${FDCO}/${seasonCode(date)}/${code}.csv`, `${FDCO}/${date.getUTCFullYear()}/${code}.csv`];
  for (const u of urls) {
    const t = await fetchCsv(u);
    if (t) { const rows = normalizeRows(parseCsv(t)); if (rows.length) return rows; }
  }
  return [];
}

function pois(k, l) {
  if (l <= 0) return k === 0 ? 1 : 0;
  let p = Math.exp(-l);
  for (let i = 1; i <= k; i++) p *= l / i;
  return p;
}

function form(rows, team) {
  const k = norm(team);
  let hg = 0, hc = 0, hn = 0, ag = 0, ac = 0, an = 0;
  for (const r of rows) {
    if (norm(r.home) === k) { hg += r.fthg; hc += r.ftag; hn++; }
    else if (norm(r.away) === k) { ag += r.fthg; ac += r.ftag; an++; }
  }
  return { hf: hn ? hg / hn : null, ha: hn ? hc / hn : null, af: an ? ag / an : null, aa: an ? ac / an : null };
}

function analyse(rows, home, away) {
  let sh = 0, sa = 0;
  for (const r of rows) { sh += r.fthg; sa += r.ftag; }
  const avgH = rows.length ? sh / rows.length : 1.45;
  const avgA = rows.length ? sa / rows.length : 1.20;

  const H = form(rows, home), A = form(rows, away);
  const lh = Math.max(0.15, Math.min(4.5, 0.65 * (((H.hf ?? avgH) + (A.aa ?? avgH)) / 2) + 0.35 * avgH));
  const la = Math.max(0.15, Math.min(4.5, 0.65 * (((A.af ?? avgA) + (H.ha ?? avgA)) / 2) + 0.35 * avgA));

  const N = 7, m = [];
  for (let i = 0; i <= N; i++) { m[i] = []; for (let j = 0; j <= N; j++) m[i][j] = pois(i, lh) * pois(j, la); }

  let ph = 0, pd = 0, pa = 0;
  const ft = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    if (i > j) ph += m[i][j]; else if (i === j) pd += m[i][j]; else pa += m[i][j];
    ft.push({ ft: `${i}-${j}`, p: m[i][j] });
  }
  ft.sort((a, b) => b.p - a.p);

  const s1 = 0.45, lh1 = lh * s1, la1 = la * s1, lh2 = lh * (1 - s1), la2 = la * (1 - s1);
  const htft = [];
  for (let h1 = 0; h1 <= 4; h1++) for (let a1 = 0; a1 <= 4; a1++) {
    const p1 = pois(h1, lh1) * pois(a1, la1);
    if (p1 < 1e-6) continue;
    for (let h2 = 0; h2 <= 4; h2++) for (let a2 = 0; a2 <= 4; a2++) {
      const p = p1 * pois(h2, lh2) * pois(a2, la2);
      if (p < 1e-6) continue;
      htft.push({ ht: `${h1}-${a1}`, ft: `${h1 + h2}-${a1 + a2}`, p });
    }
  }
  htft.sort((a, b) => b.p - a.p);

  return {
    lambdaHome: +lh.toFixed(3), lambdaAway: +la.toFixed(3),
    probHome: +ph.toFixed(4), probDraw: +pd.toFixed(4), probAway: +pa.toFixed(4),
    topFt: ft.slice(0, 6).map(x => ({ ft: x.ft, p: +x.p.toFixed(4) })),
    topHtFt: htft.slice(0, 10).map(x => ({ ht: x.ht, ft: x.ft, p: +x.p.toFixed(4) }))
  };
}

async function apiGet(path, env) {
  if (!env.APISPORTS_KEY) throw new Error("Falta el secreto APISPORTS_KEY");
  const r = await fetch(`${API}${path}`, { headers: { "x-apisports-key": env.APISPORTS_KEY } });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`API-Football ${r.status}`);
  if (b.errors && Object.keys(b.errors).length) throw new Error(`API-Football: ${JSON.stringify(b.errors)}`);
  return b.response || [];
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" } });
    }

    try {
      if (path === "/health") return json({ ok: true, service: "MARCADOR ÉLITE", version: VERSION, time: new Date().toISOString() });

      if (path === "/api/leagues") return json({ service: "MARCADOR ÉLITE", version: VERSION, source: "football-data.co.uk", count: LEAGUES.length, leagues: LEAGUES });

      if (path === "/api/today") {
        const dateStr = url.searchParams.get("date") || todayISO();
        const date = new Date(`${dateStr}T12:00:00Z`);
        if (Number.isNaN(date.getTime())) return json({ error: "bad_date", message: "Usa ?date=YYYY-MM-DD" });

        const fixtures = await apiGet(`/fixtures?date=${dateStr}`, env);
        const selected = fixtures.filter(f => BY_API.has(f.league?.id));
        const cache = new Map(), matches = [];

        for (const f of selected) {
          const lg = BY_API.get(f.league.id);
          if (!cache.has(lg.code)) cache.set(lg.code, await loadLeague(lg.code, date));
          const rows = cache.get(lg.code);
          const home = resolveTeam(f.teams?.home?.name || "");
          const away = resolveTeam(f.teams?.away?.name || "");
          const a = rows.length ? analyse(rows, home, away) : null;

          matches.push({
            id: f.fixture?.id ?? null, league: lg.code, leagueName: lg.name, country: lg.country,
            kickoff: f.fixture?.date ?? null, status: f.fixture?.status?.short ?? null,
            home: f.teams?.home?.name ?? null, away: f.teams?.away?.name ?? null,
            homeCsv: home, awayCsv: away, hasStats: Boolean(a), ...(a || {})
          });
        }

        return json({
          service: "MARCADOR ÉLITE", version: VERSION, date: dateStr, timezone: TZ,
          matchesFound: fixtures.length, matchesSelected: matches.length,
          note: "Solo se listan partidos de ligas cubiertas por football-data.co.uk.",
          matches
        });
      }

      if (path === "/api/predict") {
        const id = url.searchParams.get("fixture");
        if (!id) return json({ error: "missing_fixture", message: "Usa ?fixture=<id>" });

        const f = (await apiGet(`/fixtures?id=${id}`, env))[0];
        if (!f) return json({ error: "not_found", message: `No existe el partido ${id}` });

        const lg = BY_API.get(f.league?.id);
        if (!lg) return json({ error: "league_not_covered", message: `Liga ${f.league?.name} no cubierta`, leagueId: f.league?.id ?? null });

        const rows = await loadLeague(lg.code, new Date(f.fixture.date));
        const home = resolveTeam(f.teams?.home?.name || "");
        const away = resolveTeam(f.teams?.away?.name || "");

        return json({
          service: "MARCADOR ÉLITE", version: VERSION, fixture: Number(id),
          league: lg.code, leagueName: lg.name, country: lg.country,
          kickoff: f.fixture?.date ?? null,
          home: f.teams?.home?.name ?? null, away: f.teams?.away?.name ?? null,
          homeCsv: home, awayCsv: away, historyRows: rows.length,
          ...(rows.length ? analyse(rows, home, away) : { error: "no_csv_data" })
        });
      }

      return json({ service: "MARCADOR ÉLITE", version: VERSION, endpoints: ["/health", "/api/leagues", "/api/today?date=YYYY-MM-DD", "/api/predict?fixture=<id>"] });
    } catch (err) {
      return json({ error: "internal", message: String(err?.message || err) }, 500);
    }
  }
}
