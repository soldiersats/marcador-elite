// =============================================================================
// MARCADOR ELITE — bet-king Worker
// v6.0.0 — revisión del modelo de predicción de marcador exacto
//
// CAMBIOS respecto a v5.8.0 (resumen; detalle junto a cada función):
//
// 1. [MEJORAR] La predicción ya no usa solo la media aritmética simple de
//    ataque/defensa con doble suavizado (lambdas() original). Ahora se
//    combina con el ajuste iterativo de liga completa (adjustedLambdas,
//    estilo Dixon-Coles / MLE biproporcional) que ya estaba programado
//    pero nunca se usaba para predecir — solo como dato de comparación.
// 2. [MEJORAR] Se elimina el doble suavizado hacia la media de la liga:
//    ahora solo hay UN nivel de mezcla (pickValue sigue suavizando por
//    muestra dentro de baseLambdas; el segundo suavizado —wTeam hacia la
//    media de liga— se sustituye por la mezcla base+ajuste de liga, que es
//    la que de verdad aporta información nueva).
// 3. [MEJORAR] DC_RHO ya no está fijo en 0: se estima por liga a partir
//    del propio histórico (estimateRho), con un valor por defecto prudente
//    si aún no hay suficientes partidos.
// 4. [ELIMINAR] Ya no se sobreescribe en silencio el marcador del modelo
//    con el marcador implícito del mercado de apuestas. Ambos se calculan
//    y se devuelven por separado (modelScore/modelProbability vs
//    market.score/market.probability/market.source). Qué se muestra como
//    "ftScore" principal se controla explícitamente con
//    ?source=model|market o la variable de entorno PREFERRED_SCORE_SOURCE
//    (por defecto "model").
// 5. [CORRECCIÓN] El cálculo de EV comparaba, sin querer, la probabilidad
//    de mercado contra el precio de mercado (porque el marcador ya había
//    sido sobreescrito antes de calcular el EV). Ahora el EV compara
//    siempre la probabilidad del MODELO contra el precio de mercado, que
//    es lo único que tiene sentido para detectar valor.
// 6. [CORRECCIÓN] lambdaAltHome/lambdaAltAway nunca llegaban a bookOddsFrom
//    (analyse() no los exponía), así que lambdaGapAlt siempre era igual a
//    lambdaGap. Ahora lambdaBaseHome/Away y lambdaAdjHome/Away sí se
//    exponen y lambdaGapBase/lambdaGapAdj se calculan de verdad.
// 7. [AGREGAR] El pipeline de recolección de xG real (harvestTick /
//    harvestRange / harvestXgRoute, datos de pitchapi.dev) guardaba datos
//    en KV pero nunca se volvían a leer. Ahora se indexan por día
//    (xgday:<fecha>) y se incorporan automáticamente al cálculo de forma
//    de los equipos de Premier League (applyHarvestedXg).
// 8. [ELIMINAR/CONFIGURAR] El filtro de ligas servidas en /api/today
//    estaba fijo a ["E0","FA","EFLC"], dejando sin usar el resto del
//    catálogo de ~40 ligas. Ahora se lee de ENABLED_LEAGUES (variable de
//    entorno, lista separada por comas); por defecto se mantiene el mismo
//    comportamiento de hoy para no disparar tu consumo de API-Football.
// 9. [AGREGAR] Nueva ruta /api/sourcecompare: compara, sobre partidos ya
//    resueltos, qué fuente acertó más marcadores exactos (modelo propio,
//    lambda de mercado 1X2, o marcador exacto directo del mercado).
// 10.[AGREGAR] v6.1.0 — Bundesliga (D1) y La Liga (SP1) añadidas al listado
//    por defecto de ENABLED_LEAGUES, junto a E0/FA/EFLC. Ambas ya estaban
//    en LEAGUES, en ODDS_SPORTS y con alias de equipo en ALIASES desde la
//    v6.0.0; solo faltaba que el filtro de /api/today las dejara pasar.
//    No añade llamadas nuevas a API-Football (un solo /fixtures?date= ya
//    trae todas las ligas; el filtro es solo del lado del Worker), pero sí
//    puede sumar hasta 2 llamadas más a the-odds-api.com por día si hay
//    partidos en esas ligas con ODDS_API_KEY activa.
//
// Nota: este Worker NO usa Cloudflare Workers AI en ningún punto (no hay
// ningún env.AI.run ni modelo @cf/...). Si se agotó una cuota de
// "Cloudflare AI", no es este Worker quien la consume.
// =============================================================================
//
// v6.3.0 (esta edición)
// 11.[AGREGAR] Mercados de goles en cada partido (campo "goals" + campos planos
//    totalGoalsPick / homeGoalsPick / awayGoalsPick): goles TOTALES, goles del
//    LOCAL y goles del VISITANTE (esperados, valor más probable, probabilidad,
//    over/under, rango, portería a cero, ambos marcan). Salen de la misma matriz
//    Poisson/Dixon-Coles del marcador exacto, por lo que son coherentes con él.
// 12.[AGREGAR] UEFA Champions League (código "UCL", api 2) con FILTRO de ligas:
//    solo partidos con equipos de UCL_FILTER_LEAGUES (por defecto E0, D1, SP1).
//    Combina el histórico DOMÉSTICO de cada equipo con sus partidos de
//    Champions de la temporada (ver bloque "UEFA Champions League" abajo).
// 13.[AGREGAR] /api/score evalúa también los picks de goles (total, local,
//    visitante y over/under 2.5) y puntúa partidos de Champions.
// 14.[MEJORAR] norm() ahora memoiza (mismo resultado, mucho menos CPU).
// 15.[CORRECCIÓN] /api/score cargaba "FA"/"EFLC" como si fueran CSV propios
//    (no existen): ahora usa E0 igual que /api/today.
// 16.[CORRECCIÓN] v6.3.1 — mercado 1X2 (attachOdds). Tres fallos encadenados:
//    a) attachOdds llamaba pickBook(hit.bookmakers), pero fetchOdds no guarda
//       "bookmakers" en el evento: el bloque NUNCA se ejecutaba y m.market
//       quedaba siempre vacío (ahora usa homeOdds/drawOdds/awayOdds, que sí
//       existen en el evento).
//    b) marketLambdasFrom1x2 trataba CUOTAS como si fueran probabilidades
//       (con una cuota baja = favorito, la "probabilidad" salía MÁS baja). Ahora
//       convierte 1/cuota y quita el margen de la casa antes de ajustar.
//    c) sameTeam casaba equipos con UNA sola palabra en común (Real Madrid ~
//       Atlético de Madrid, Man City ~ Man United, Milan ~ Inter Milan). Ahora
//       exige que todas las palabras del nombre corto estén en el largo.
//    Efecto: m.market, lambdaGap y el EV ya se calculan de verdad. ftScore NO
//    cambia con la fuente por defecto ("model"); solo cambia con ?source=market.

//
// v6.4.0 — SIN MARCADORES INVENTADOS (quita el "1-1 en todos los partidos")
// 17.[CORRECCIÓN] Causa de los 1-1 en masa: cuando faltaba información de un
//    equipo (sin partidos en el CSV, nombre que no casa, Champions con equipos
//    desconocidos), el modelo rellenaba el hueco con la MEDIA de la liga
//    (Champions: uclUnknown -> 1.55 / 1.20 goles). Con lambdas cercanas a la
//    media, el marcador más probable de Poisson es SIEMPRE 1-1, y se mostraba
//    como si fuera un pronóstico real. Lo mismo pasaba con ?source=market,
//    porque el mercado 1X2 (ya funcionando desde v6.3.1) da lambdas parecidas.
// 18.[AGREGAR] Mínimo de datos: hace falta MIN_PICK_SAMPLE partidos previos en
//    AMBOS equipos (analysis.enoughData). Si no se llega, el partido sale con
//    htScore/ftScore = null, sinDatos = true y scoreStatus = "sin_datos"; no se
//    calcula ningún marcador, goles ni cuotas para él. /api/predict igual.
// 19.[CORRECCIÓN] La caché diaria de /api/today lleva ahora la versión en la
//    clave (resp:<versión>:today:<fecha>) para no servir respuestas viejas con
//    1-1 tras desplegar. Se mantiene todo lo de v6.3.1 (Champions, goles
//    totales/local/visitante/over-under y las 3 correcciones del mercado 1X2).
// NOTA: con ?source=market el marcador sale del mercado 1X2 y para partidos
//    parejos el marcador más probable de Poisson suele ser 1-1 (no es un fallo
//    de datos). Por eso la fuente por defecto sigue siendo "model".

var VERSION = "6.4.0";
var FDCO = "https://www.football-data.co.uk/mmz4281";
var FDCO_NEW = "https://www.football-data.co.uk/new";
var API = "https://v3.football.api-sports.io";
var TZ = "Europe/Berlin";
var MAX_GOALS = 7;
var DEFAULT_RHO = -0.1;
// Partidos previos mínimos en CADA equipo para publicar un marcador (si no, "sin datos").
var MIN_PICK_SAMPLE = 3;
var DECAY = 0.88;
var FORM_MATCHES = 20;
var SHRINK_TEAM_K = 6;
var DAILY_LIMIT = 5;
var FIXTURE_TTL = 43200;
var CSV_TTL = 43200;
var TOP_SCORE_ODDS = 5;

var LEAGUES = [
  { code: "E0", api: 39, name: "Premier League", country: "England" },
  { code: "E1", api: 40, name: "Championship", country: "England" },
  { code: "E2", api: 41, name: "League One", country: "England" },
  { code: "E3", api: 42, name: "League Two", country: "England" },
  { code: "FA", api: 45, name: "FA Cup", country: "England" },
  { code: "EFLC", api: 48, name: "EFL Cup", country: "England" },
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
  { code: "UCL", api: 2, name: "UEFA Champions League", country: "Europe" },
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
var NEW_LEAGUES = new Set(["ARG", "AUT", "BRA", "CHN", "DNK", "FIN", "IRL", "JPN", "MEX", "NOR", "POL", "ROU", "RUS", "SWE", "SWZ", "USA"]);

var ALIASES = {
  "manchester united": "Man United", "manchester city": "Man City", "newcastle": "Newcastle",
  "newcastle united": "Newcastle", "nottingham forest": "Nott'm Forest", "tottenham": "Tottenham",
  "wolverhampton wanderers": "Wolves", "wolves": "Wolves", "west ham": "West Ham",
  "west ham united": "West Ham", "brighton": "Brighton", "brighton & hove albion": "Brighton",
  "sheffield united": "Sheffield United", "sheffield wednesday": "Sheffield Weds",
  "queens park rangers": "QPR", "west bromwich albion": "West Brom", "west brom": "West Brom",
  "stoke": "Stoke", "stoke city": "Stoke", "swansea": "Swansea", "swansea city": "Swansea",
  "hull": "Hull", "hull city": "Hull", "cardiff": "Cardiff", "cardiff city": "Cardiff",
  "leeds": "Leeds", "leeds united": "Leeds", "norwich": "Norwich", "norwich city": "Norwich",
  "ipswich": "Ipswich", "ipswich town": "Ipswich", "blackburn": "Blackburn", "blackburn rovers": "Blackburn",
  "bolton": "Bolton", "bolton wanderers": "Bolton", "preston": "Preston", "preston north end": "Preston",
  "millwall": "Millwall", "middlesbrough": "Middlesbrough", "coventry": "Coventry", "coventry city": "Coventry",
  "liverpool": "Liverpool", "everton": "Everton", "arsenal": "Arsenal", "chelsea": "Chelsea",
  "aston villa": "Aston Villa", "crystal palace": "Crystal Palace", "bournemouth": "Bournemouth",
  "afc bournemouth": "Bournemouth", "burnley": "Burnley", "sunderland": "Sunderland", "fulham": "Fulham",
  "brentford": "Brentford", "luton": "Luton", "luton town": "Luton", "birmingham": "Birmingham",
  "birmingham city": "Birmingham", "derby": "Derby", "derby county": "Derby", "portsmouth": "Portsmouth",
  "southampton": "Southampton", "watford": "Watford", "reading": "Reading", "wigan": "Wigan",
  "wigan athletic": "Wigan", "barnsley": "Barnsley", "rotherham": "Rotherham", "rotherham united": "Rotherham",
  "doncaster": "Doncaster", "doncaster rovers": "Doncaster", "tranmere": "Tranmere", "tranmere rovers": "Tranmere",
  "bristol city": "Bristol City", "bristol rovers": "Bristol Rovers", "peterborough": "Peterborough",
  "peterborough united": "Peterborough", "oxford": "Oxford", "oxford united": "Oxford Utd",
  "cambridge": "Cambridge", "cambridge united": "Cambridge", "charlton": "Charlton", "charlton athletic": "Charlton",
  "milton keynes dons": "Milton Keynes Dons", "mk dons": "Milton Keynes Dons", "wrexham": "Wrexham",
  "stockport": "Stockport", "stockport county": "Stockport", "salford city": "Salford", "salford": "Salford",
  "forest green": "Forest Green", "forest green rovers": "Forest Green", "ac milan": "Milan", "milan": "Milan",
  "inter": "Inter", "internazionale": "Inter", "internazionale milano": "Inter", "juventus": "Juventus",
  "napoli": "Napoli", "roma": "Roma", "as roma": "Roma", "lazio": "Lazio", "atalanta": "Atalanta",
  "fiorentina": "Fiorentina", "torino": "Torino", "bologna": "Bologna", "udinese": "Udinese", "genoa": "Genoa",
  "cagliari": "Cagliari", "lecce": "Lecce", "verona": "Verona", "hellas verona": "Verona", "empoli": "Empoli",
  "parma": "Parma", "como": "Como", "venezia": "Venezia", "monza": "Monza", "sassuolo": "Sassuolo",
  "salernitana": "Salernitana", "frosinone": "Frosinone", "bayern munich": "Bayern Munich", "bayern": "Bayern Munich",
  "borussia dortmund": "Dortmund", "dortmund": "Dortmund", "rb leipzig": "RB Leipzig", "leipzig": "RB Leipzig",
  "bayer leverkusen": "Leverkusen", "leverkusen": "Leverkusen", "eintracht frankfurt": "Ein Frankfurt",
  "frankfurt": "Ein Frankfurt", "borussia monchengladbach": "M'gladbach", "monchengladbach": "M'gladbach",
  "werder bremen": "Werder Bremen", "wolfsburg": "Wolfsburg", "vfl wolfsburg": "Wolfsburg", "mainz": "Mainz",
  "mainz 05": "Mainz", "augsburg": "Augsburg", "freiburg": "Freiburg", "hoffenheim": "Hoffenheim",
  "union berlin": "Union Berlin", "stuttgart": "Stuttgart", "bochum": "Bochum", "heidenheim": "Heidenheim",
  "koln": "FC Koln", "cologne": "FC Koln", "1. fc koln": "FC Koln", "darmstadt": "Darmstadt",
  "paris saint germain": "Paris SG", "psg": "Paris SG", "marseille": "Marseille", "olympique marseille": "Marseille",
  "lyon": "Lyon", "olympique lyonnais": "Lyon", "monaco": "Monaco", "lille": "Lille", "nice": "Nice",
  "lens": "Lens", "rennes": "Rennes", "nantes": "Nantes", "strasbourg": "Strasbourg", "montpellier": "Montpellier",
  "toulouse": "Toulouse", "reims": "Reims", "brest": "Brest", "auxerre": "Auxerre", "angers": "Angers",
  "le havre": "Le Havre", "saint etienne": "St Etienne", "real madrid": "Real Madrid", "barcelona": "Barcelona",
  "atletico madrid": "Ath Madrid", "atletico": "Ath Madrid", "sevilla": "Sevilla", "real betis": "Betis",
  "betis": "Betis", "real sociedad": "Sociedad", "athletic bilbao": "Ath Bilbao", "athletic club": "Ath Bilbao",
  "valencia": "Valencia", "villarreal": "Villarreal", "girona": "Girona", "osasuna": "Osasuna",
  "celta vigo": "Celta", "celta": "Celta", "mallorca": "Mallorca", "rayo vallecano": "Vallecano",
  "getafe": "Getafe", "alaves": "Alaves", "las palmas": "Las Palmas", "espanyol": "Espanol", "leganes": "Leganes",
  "valladolid": "Valladolid", "elche": "Elche", "ajax": "Ajax", "psv": "PSV Eindhoven",
  "psv eindhoven": "PSV Eindhoven", "feyenoord": "Feyenoord", "az alkmaar": "AZ Alkmaar", "twente": "Twente",
  "utrecht": "Utrecht", "benfica": "Benfica", "porto": "Porto", "fc porto": "Porto", "sporting cp": "Sp Lisbon",
  "sporting lisbon": "Sp Lisbon", "braga": "Braga", "vitoria guimaraes": "Guimaraes", "galatasaray": "Galatasaray",
  "fenerbahce": "Fenerbahce", "besiktas": "Besiktas", "trabzonspor": "Trabzonspor", "olympiacos": "Olympiakos",
  "olympiakos": "Olympiakos", "panathinaikos": "Panathinaikos", "aek athens": "AEK", "paok": "PAOK",
  "celtic": "Celtic", "rangers": "Rangers", "club brugge": "Club Brugge", "anderlecht": "Anderlecht",
  "gent": "Gent", "genk": "Genk",
  "bayern munchen": "Bayern Munich", "olympiakos piraeus": "Olympiakos", "club brugge kv": "Club Brugge",
  "inter milan": "Inter", "sporting": "Sp Lisbon"
};

// --- utilidades básicas (sin cambios respecto a v5.8.0) ---------------------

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

var normCache = new Map();
function norm(s) {
  const raw = String(s || "");
  let v = normCache.get(raw);
  if (v === undefined) {
    v = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\b(fc|cf|sc|afc|ac|as|ss|ssc|us|cd|ud|sv|vfl|vfb|tsg|fsv|bk|if|ff|fk|sk)\b/g, " ")
      .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (normCache.size > 5000) normCache.clear();
    normCache.set(raw, v);
  }
  return v;
}

function resolveTeam(apiName) {
  return ALIASES[norm(apiName)] || apiName;
}

function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

function seasonCode(d) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const start = m >= 7 ? y : y - 1;
  return String(start % 100).padStart(2, "0") + String((start + 1) % 100).padStart(2, "0");
}

function secondsUntilEndOfDayUTC() {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return Math.max(600, Math.floor((end.getTime() - now.getTime()) / 1e3));
}

function enabledLeagueCodes(env) {
  const raw = (env.ENABLED_LEAGUES || "E0,FA,EFLC,D1,SP1,UCL").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  return raw.length ? raw : ["E0", "FA", "EFLC", "D1", "SP1", "UCL"];
}

function preferredSource(url, env) {
  const q = (url.searchParams.get("source") || "").toLowerCase();
  if (q === "market" || q === "model") return q;
  const e = String(env.PREFERRED_SCORE_SOURCE || "model").toLowerCase();
  return e === "market" ? "market" : "model";
}

// --- KV helpers --------------------------------------------------------------

var memCache = new Map();
var KV_CSV = "csv:";
var KV_API = "api:";
var KV_COUNTER = "counter:";
var KV_RESP = "resp:";
var KV_PRED = "pred:";
var KV_COOLDOWN = "cooldown:api";
var COOLDOWN_SECONDS = 60;
var XG_PREFIX = "xgday:";

async function kvGet(env, key, type) {
  if (!env.MARCADOR_KV) return null;
  try {
    return type ? await env.MARCADOR_KV.get(key, { type }) : await env.MARCADOR_KV.get(key);
  } catch (_) {
    return null;
  }
}

async function kvPut(env, key, value, ttl) {
  if (!env.MARCADOR_KV) return;
  try {
    await env.MARCADOR_KV.put(key, value, ttl ? { expirationTtl: ttl } : undefined);
  } catch (_) { /* no-op */ }
}

// --- carga de CSV histórico (sin cambios) -------------------------------------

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
  } catch (_) { /* no-op */ }
  if (!txt || txt.length < 50) {
    try {
      const res = await fetch(url.replace(/^https:/, "http:"), { headers, cf: { cacheTtl: CSV_TTL, cacheEverything: true } });
      if (res.ok) txt = await res.text();
    } catch (_) { /* no-op */ }
  }
  if (!txt || txt.length < 50) {
    memCache.set(url, null);
    return null;
  }
  memCache.set(url, txt);
  await kvPut(env, KV_CSV + url, txt, CSV_TTL);
  return txt;
}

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

function dayDiff(a, b) {
  const da = new Date(a + "T00:00:00Z").getTime();
  const db = new Date(b + "T00:00:00Z").getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 999;
  return Math.round(Math.abs(da - db) / 864e5);
}

function pickRowForDate(candidates, dateStr) {
  if (!candidates.length) return null;
  const dated = candidates.filter((r) => r.date);
  if (!dated.length) return candidates[candidates.length - 1];
  let best = null, bestDiff = 99;
  for (const r of dated) {
    const d = dayDiff(r.date, dateStr);
    if (d < bestDiff) { best = r; bestDiff = d; }
  }
  return bestDiff <= 1 ? best : null;
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map((s) => s.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",");
    if (parts.length < 4) continue;
    const o = {};
    for (let j = 0; j < head.length; j++) o[head[j]] = parts[j] === undefined ? "" : parts[j].trim();
    rows.push(o);
  }
  return rows;
}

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
    if (rawH === undefined || rawH === "" || rawA === undefined || rawA === "") continue;
    const fthg = Number(rawH);
    const ftag = Number(rawA);
    if (!Number.isFinite(fthg) || !Number.isFinite(ftag)) continue;
    const rawHH = isNew ? "" : r.HTHG;
    const rawHA = isNew ? "" : r.HTAG;
    const hthg = rawHH === undefined || rawHH === "" ? null : Number(rawHH);
    const htag = rawHA === undefined || rawHA === "" ? null : Number(rawHA);
    const rawXH = isNew ? "" : r.HxG;
    const rawXA = isNew ? "" : r.AxG;
    const hxg = rawXH === undefined || rawXH === "" ? null : Number(rawXH);
    const axg = rawXA === undefined || rawXA === "" ? null : Number(rawXA);
    out.push({
      date: parseCsvDate(r.Date), home, away, fthg, ftag,
      hthg: Number.isFinite(hthg) ? hthg : null,
      htag: Number.isFinite(htag) ? htag : null,
      hxg: Number.isFinite(hxg) ? hxg : null,
      axg: Number.isFinite(axg) ? axg : null
    });
  }
  return out;
}

function rowFor(r, side) {
  if (side === "home") return r.hxg !== null && r.hxg !== undefined ? r.hxg : r.fthg;
  return r.axg !== null && r.axg !== undefined ? r.axg : r.ftag;
}

// --- [AGREGAR] xG recolectado de pitchapi.dev: ahora SÍ se lee de vuelta -----
// Antes harvestTick/harvestRange/harvestXgRoute guardaban xG en KV bajo
// "xg:<id>" y nunca se volvía a leer. Ahora, además, se guarda indexado por
// día en "xgday:<fecha>" (un array con {home, away, date, xg, xgnp}) para
// poder construir un mapa de búsqueda barato y aplicarlo sobre las filas del
// CSV de Premier League cuando el CSV no trae HxG/AxG propios.

var xgMapCache = null; // { builtAt, map }
var XG_MAP_TTL_MS = 6 * 3600 * 1000;

async function appendXgDay(env, date, rec) {
  const key = XG_PREFIX + date;
  const raw = await kvGet(env, key);
  let arr = [];
  if (raw) {
    try { arr = JSON.parse(raw); } catch (_) { arr = []; }
  }
  const idx = arr.findIndex((x) => norm(x.home) === norm(rec.home) && norm(x.away) === norm(rec.away));
  const slim = { home: rec.home, away: rec.away, date: rec.date, xg: rec.xg, xgnp: rec.xgnp };
  if (idx >= 0) arr[idx] = slim; else arr.push(slim);
  await kvPut(env, key, JSON.stringify(arr), 5184e3);
}

async function buildXgMap(env) {
  if (xgMapCache && Date.now() - xgMapCache.builtAt < XG_MAP_TTL_MS) return xgMapCache.map;
  const map = new Map();
  if (!env.MARCADOR_KV) {
    xgMapCache = { builtAt: Date.now(), map };
    return map;
  }
  try {
    let cursor;
    do {
      const list = await env.MARCADOR_KV.list({ prefix: XG_PREFIX, cursor, limit: 1000 });
      for (const k of list.keys) {
        const raw = await env.MARCADOR_KV.get(k.name);
        if (!raw) continue;
        let arr;
        try { arr = JSON.parse(raw); } catch (_) { continue; }
        if (!Array.isArray(arr)) continue;
        for (const rec of arr) {
          if (!rec || !rec.home || !rec.away || !rec.date) continue;
          const hx = rec.xg && Number.isFinite(rec.xg.home) ? rec.xg.home : (rec.xgnp && Number.isFinite(rec.xgnp.home) ? rec.xgnp.home : null);
          const ax = rec.xg && Number.isFinite(rec.xg.away) ? rec.xg.away : (rec.xgnp && Number.isFinite(rec.xgnp.away) ? rec.xgnp.away : null);
          if (hx === null && ax === null) continue;
          map.set(rec.date + "|" + norm(rec.home) + "|" + norm(rec.away), { hxg: hx, axg: ax });
        }
      }
      cursor = list.list_complete ? null : list.cursor;
    } while (cursor);
  } catch (_) { /* seguimos sin mapa de xG si algo falla */ }
  xgMapCache = { builtAt: Date.now(), map };
  return map;
}

function applyHarvestedXg(rows, xgMap) {
  if (!xgMap || !xgMap.size) return rows;
  for (const r of rows) {
    if (!r.date) continue;
    if (r.hxg !== null && r.hxg !== undefined && r.axg !== null && r.axg !== undefined) continue;
    const hit = xgMap.get(r.date + "|" + norm(r.home) + "|" + norm(r.away));
    if (hit) {
      if (r.hxg === null || r.hxg === undefined) r.hxg = hit.hxg;
      if (r.axg === null || r.axg === undefined) r.axg = hit.axg;
    }
  }
  return rows;
}

var LOWER_LEAGUE = { E0: "E1", E1: "E2", E2: "E3", E3: "EC" };

function countTeam(rows, name) {
  const key = norm(name);
  let n = 0;
  for (const r of rows) if (norm(r.home) === key || norm(r.away) === key) n++;
  return n;
}

var MIN_VENUE_MATCHES = 5;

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

// --- harvesting de xG (pitchapi.dev) — igual que antes, + indexado por día --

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
      const pick = (k) => {
        const it = (g.items || []).find((i) => i.key === k);
        return it ? { home: it.home, away: it.away } : null;
      };
      const rec = {
        id: m.id, date: day, league: lgName,
        home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name,
        score: [m.score_home, m.score_away],
        xg: pick("expected_goals"), xgnp: pick("expected_goals_non_penalty")
      };
      await env.MARCADOR_KV.put("xg:" + m.id, JSON.stringify(rec), { expirationTtl: 5184e3 });
      await appendXgDay(env, day, rec);
      saved.push(rec);
    }
  }
  return { from: fromStr, to: toStr, subrequests: sub, saved: saved.length };
}

async function harvestTick(env) {
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  let cursor = await env.MARCADOR_KV.get("harvest:cursor");
  if (!cursor) cursor = "2025-08-01";
  if (cursor >= yesterday) {
    await harvestRange(yesterday, yesterday, env);
    return;
  }
  const start = new Date(cursor + "T00:00:00Z");
  const end = new Date(start.getTime() + 6 * 864e5);
  let endStr = end.toISOString().slice(0, 10);
  if (endStr > yesterday) endStr = yesterday;
  await harvestRange(cursor, endStr, env);
  const next = new Date(start.getTime() + 7 * 864e5).toISOString().slice(0, 10);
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
      const pick = (k) => {
        const it = (g.items || []).find((i) => i.key === k);
        return it ? { home: it.home, away: it.away } : null;
      };
      const rec = {
        id: m.id, date: day, league: lgName,
        home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name,
        score: [m.score_home, m.score_away],
        xg: pick("expected_goals"), xgnp: pick("expected_goals_non_penalty")
      };
      await env.MARCADOR_KV.put("xg:" + m.id, JSON.stringify(rec), { expirationTtl: 5184e3 });
      await appendXgDay(env, day, rec);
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
    try { body = await r.json(); } catch (_) { /* no-op */ }
    return { date: dateStr, status: r.status, quota, error: body && body.error ? body.error : null };
  }
  const j = await r.json();
  const matches = (j.data && j.data.matches) || [];
  const sample = matches.slice(0, 5).map((m) => ({ id: m.id, home: m.home_team && m.home_team.name, away: m.away_team && m.away_team.name, status: m.status, score: [m.score_home, m.score_away] }));
  return { date: dateStr, count: matches.length, quota, matchKeys: matches.length ? Object.keys(matches[0]) : [], sample };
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
  const rows = normalizeRows(parseCsv(txt));
  if (code === "E0") {
    const xgMap = await buildXgMap(env);
    applyHarvestedXg(rows, xgMap);
  }
  return rows;
}

// --- núcleo estadístico: Poisson, Dixon-Coles y ratings de equipo ------------

function pois(k, lambda) {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

function teamKey(rows, name) {
  const key = norm(name);
  const names = new Set();
  let exact = false;
  for (const r of rows) {
    const h = norm(r.home), a = norm(r.away);
    names.add(h); names.add(a);
    if (h === key || a === key) exact = true;
  }
  if (exact) return key;
  const tokens = key.split(" ").filter((t) => t.length >= 4);
  if (!tokens.length) return key;
  const cands = [];
  for (const n of names) if (tokens.some((t) => n.split(" ").includes(t))) cands.push(n);
  return cands.length === 1 ? cands[0] : key;
}

var SHRINK_K = 8;

function pickValue(venueValue, venuePlayed, allValue, leagueValue) {
  const hasAll = allValue !== null && allValue !== undefined;
  const prior = hasAll ? allValue : leagueValue;
  if (venueValue !== null && venueValue !== undefined && venuePlayed > 0) {
    const w = venuePlayed / (venuePlayed + SHRINK_K);
    return { v: w * venueValue + (1 - w) * prior, src: venuePlayed >= MIN_VENUE_MATCHES ? "venue" : "shrink" };
  }
  return { v: prior, src: hasAll ? "all" : "league" };
}

function srcPhrase(src, played, allPlayed, venueWord) {
  if (src === "venue") return " " + venueWord + " (ultimos " + played + ")";
  if (src === "shrink") return " " + venueWord + " (" + played + ") mezclado con su media";
  if (src === "all") return " en sus ultimos " + allPlayed + " partidos";
  return " (media de la liga)";
}

function teamForm(rows, teamName, beforeDate, limit) {
  const key = teamKey(rows, teamName);
  const mine = rows.filter((r) => norm(r.home) === key || norm(r.away) === key);
  const dated = mine.filter((r) => r.date);
  let played;
  if (dated.length) {
    played = dated.filter((r) => !beforeDate || r.date < beforeDate)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-(limit || 10));
  } else {
    played = mine.slice(-(limit || 10));
  }
  let hg = 0, hc = 0, hn = 0, ag = 0, ac = 0, an = 0, tg = 0, tc = 0, tn = 0, hw = 0, aw = 0;
  for (let idx = 0; idx < played.length; idx++) {
    const r = played[idx];
    const w = Math.pow(DECAY, played.length - 1 - idx);
    const fh = rowFor(r, "home"), fa = rowFor(r, "away");
    if (norm(r.home) === key) {
      hg += fh * w; hc += fa * w; hn++; hw += w; tg += fh * w; tc += fa * w; tn++;
    } else {
      ag += fa * w; ac += fh * w; an++; aw += w; tg += fa * w; tc += fh * w; tn++;
    }
  }
  return {
    homePlayed: hn, homeFor: hw ? hg / hw : null, homeAgainst: hw ? hc / hw : null,
    awayPlayed: an, awayFor: aw ? ag / aw : null, awayAgainst: aw ? ac / aw : null,
    allPlayed: tn, allFor: tn ? tg / (hw + aw || 1) : null, allAgainst: tn ? tc / (hw + aw || 1) : null
  };
}

function leagueAverage(rows, beforeDate) {
  const base = rows.filter((r) => !r.lower);
  let pool = beforeDate ? base.filter((r) => !r.date || r.date < beforeDate) : base;
  if (pool.length < 30) pool = base;
  if (!pool.length) return { home: 1.45, away: 1.2, xgPct: 0 };
  let h = 0, a = 0, withXg = 0;
  for (const r of pool) {
    h += rowFor(r, "home");
    a += rowFor(r, "away");
    if (r.hxg !== null && r.hxg !== undefined) withXg++;
  }
  return { home: h / pool.length, away: a / pool.length, xgPct: Math.round(withXg * 100 / pool.length) };
}

// --- [MEJORAR] estimación de ataque/defensa con UN solo nivel de suavizado --
// Antes: media aritmética (hAttack+aDefence)/2 mezclada OTRA VEZ con la media
// de liga (wTeam). El segundo suavizado comprimía casi cualquier partido
// hacia el promedio de liga, que es justo el escenario donde el 1-1 gana.
// Ahora: fórmula multiplicativa (fuerza relativa del equipo x fuerza
// relativa del rival), que es la forma estándar en modelos tipo Dixon-Coles
// / Maher, y solo se suaviza UNA vez (dentro de pickValue, por tamaño de
// muestra). Este valor sirve además de red de seguridad cuando no hay datos
// suficientes para el ajuste de liga completo (ver adjustedLambdas).
//
// [AGREGAR] v6.2.0 — señal de tendencia (forma corta vs. forma larga).
// teamForm() con decaimiento exponencial ya da más peso a lo reciente, pero
// sigue siendo UN solo promedio: si un equipo lleva muchos partidos en la
// temporada, una racha de 3-5 partidos muy buena o muy mala (una defensa
// que de pronto encaja mucho más, un ataque en estado de gracia) se diluye
// contra el resto del promedio y tarda en reflejarse. trendFactor() compara
// explícitamente los últimos TREND_MATCHES partidos contra la media más
// larga (FORM_MATCHES) y aplica un ajuste multiplicativo acotado (máximo
// +/-25%, y solo con al menos TREND_MIN_SAMPLE partidos en la ventana
// corta, para no reaccionar a 1-2 resultados sueltos) sobre el ataque y la
// defensa de cada equipo, antes de construir lambda.
var TREND_MATCHES = 5;
var TREND_MIN_SAMPLE = 3;
var TREND_CAP = 0.25;

function trendFactor(shortPlayed, shortAvg, longAvg) {
  if (shortPlayed < TREND_MIN_SAMPLE) return 1;
  if (!Number.isFinite(shortAvg) || !Number.isFinite(longAvg) || longAvg <= 0) return 1;
  const raw = shortAvg / longAvg;
  return Math.max(1 - TREND_CAP, Math.min(1 + TREND_CAP, raw));
}

function baseLambdas(rows, homeTeam, awayTeam, beforeDate) {
  const avg = leagueAverage(rows, beforeDate);
  const H = teamForm(rows, homeTeam, beforeDate, FORM_MATCHES);
  const A = teamForm(rows, awayTeam, beforeDate, FORM_MATCHES);
  const Hs = teamForm(rows, homeTeam, beforeDate, TREND_MATCHES);
  const As = teamForm(rows, awayTeam, beforeDate, TREND_MATCHES);
  const hA = pickValue(H.homeFor, H.homePlayed, H.allFor, avg.home);
  const hD = pickValue(H.homeAgainst, H.homePlayed, H.allAgainst, avg.away);
  const aA = pickValue(A.awayFor, A.awayPlayed, A.allFor, avg.away);
  const aD = pickValue(A.awayAgainst, A.awayPlayed, A.allAgainst, avg.home);
  const hAttackTrend = trendFactor(Hs.allPlayed, Hs.allFor, H.allFor);
  const hDefenceTrend = trendFactor(Hs.allPlayed, Hs.allAgainst, H.allAgainst);
  const aAttackTrend = trendFactor(As.allPlayed, As.allFor, A.allFor);
  const aDefenceTrend = trendFactor(As.allPlayed, As.allAgainst, A.allAgainst);
  const hAttack = hA.v * hAttackTrend, hDefence = hD.v * hDefenceTrend;
  const aAttack = aA.v * aAttackTrend, aDefence = aD.v * aDefenceTrend;
  const lh = (hAttack / avg.home) * (aDefence / avg.away) * avg.home;
  const la = (aAttack / avg.away) * (hDefence / avg.home) * avg.away;
  return {
    home: Math.max(0.15, Math.min(4.5, lh)),
    away: Math.max(0.15, Math.min(4.5, la)),
    inputs: {
      avgHome: avg.home, avgAway: avg.away, xgPct: avg.xgPct ?? 0,
      homePlayed: H.homePlayed, homeAllPlayed: H.allPlayed, homeSource: hA.src, homeDefenceSource: hD.src,
      homeAttack: hAttack, homeDefence: hDefence,
      homeAttackTrend: Number(hAttackTrend.toFixed(3)), homeDefenceTrend: Number(hDefenceTrend.toFixed(3)),
      awayPlayed: A.awayPlayed, awayAllPlayed: A.allPlayed, awaySource: aA.src, awayDefenceSource: aD.src,
      awayAttack: aAttack, awayDefence: aDefence,
      awayAttackTrend: Number(aAttackTrend.toFixed(3)), awayDefenceTrend: Number(aDefenceTrend.toFixed(3))
    }
  };
}

function scoreMatrix(lh, la, rho) {
  const r = Number.isFinite(rho) ? rho : 0;
  const m = [];
  let tot = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    m[i] = [];
    for (let j = 0; j <= MAX_GOALS; j++) {
      let v = pois(i, lh) * pois(j, la);
      let tau = 1;
      if (i === 0 && j === 0) tau = 1 - lh * la * r;
      else if (i === 0 && j === 1) tau = 1 + lh * r;
      else if (i === 1 && j === 0) tau = 1 + la * r;
      else if (i === 1 && j === 1) tau = 1 - r;
      v = Math.max(0, v * tau);
      m[i][j] = v;
      tot += v;
    }
  }
  if (tot > 0) for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) m[i][j] = m[i][j] / tot;
  return m;
}

function outcomeProbs(m) {
  let h = 0, d = 0, a = 0;
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    if (i > j) h += m[i][j]; else if (i === j) d += m[i][j]; else a += m[i][j];
  }
  return { home: h, draw: d, away: a };
}

// --- [AGREGAR] v6.3.0 — mercados de goles: totales, local y visitante --------
// Todo sale de la MISMA matriz de marcadores (Poisson + Dixon-Coles) que el
// marcador exacto, así que son coherentes entre sí: si el modelo ve 2-1 como
// marcador más probable, los goles totales/individuales se derivan de la misma
// distribución (marginales), no de un cálculo aparte. Probabilidades en %.
function goalMarkets(m, sample) {
  const N = MAX_GOALS;
  const tot = new Array(2 * N + 1).fill(0), hm = new Array(N + 1).fill(0), am = new Array(N + 1).fill(0);
  let btts = 0;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const p = m[i][j];
      tot[i + j] += p; hm[i] += p; am[j] += p;
      if (i > 0 && j > 0) btts += p;
    }
  }
  const pc = (x) => Number((x * 100).toFixed(1));
  const describe = (dist, lines) => {
    let exp = 0, bk = 0;
    for (let k = 0; k < dist.length; k++) { exp += k * dist[k]; if (dist[k] > dist[bk]) bk = k; }
    const over = {}, under = {};
    for (const L of lines) {
      let o = 0;
      for (let k = 0; k < dist.length; k++) if (k > L) o += dist[k];
      over[L] = pc(o); under[L] = pc(1 - o);
    }
    const top = dist.map((p, k) => ({ goals: k, p })).sort((a, b) => b.p - a.p).slice(0, 4)
      .map((x) => ({ goals: x.goals, probability: pc(x.p) }));
    return { expected: Number(exp.toFixed(2)), pick: bk, probability: pc(dist[bk]), top, over, under };
  };
  const total = describe(tot, [0.5, 1.5, 2.5, 3.5, 4.5]);
  let bw = 0;
  for (let k = 1; k < tot.length - 1; k++) if (tot[k] + tot[k + 1] > tot[bw] + tot[bw + 1]) bw = k;
  total.range = { label: bw + "-" + (bw + 1), probability: pc(tot[bw] + tot[bw + 1]) };
  total.lean = total.over["2.5"] >= 50
    ? { line: 2.5, side: "over", probability: total.over["2.5"] }
    : { line: 2.5, side: "under", probability: total.under["2.5"] };
  const home = describe(hm, [0.5, 1.5, 2.5]);
  home.scores = pc(1 - hm[0]);
  home.cleanSheet = pc(am[0]);
  const away = describe(am, [0.5, 1.5, 2.5]);
  away.scores = pc(1 - am[0]);
  away.cleanSheet = pc(hm[0]);
  const s = Number.isFinite(sample) ? sample : null;
  return {
    unit: "percent", total, home, away, btts: pc(btts),
    reliability: s === null ? null : { sample: s, level: s >= 10 ? "alta" : s >= 5 ? "media" : "baja" }
  };
}

function pushGoalLines(lines, a) {
  const g = a.goals;
  if (!g) return;
  const t = g.total, h = g.home, w = g.away;
  lines.push("Goles totales: esperados " + t.expected + "; lo mas probable " + t.pick + " (" + t.probability + "%); rango " + t.range.label + " (" + t.range.probability + "%); mas de 2.5: " + t.over["2.5"] + "%.");
  lines.push("Goles del local: esperados " + h.expected + "; lo mas probable " + h.pick + " (" + h.probability + "%); marca al menos 1 en el " + h.scores + "% de los casos.");
  lines.push("Goles del visitante: esperados " + w.expected + "; lo mas probable " + w.pick + " (" + w.probability + "%); marca al menos 1 en el " + w.scores + "% de los casos.");
  if (g.reliability) lines.push("Fiabilidad de los datos: " + g.reliability.level + " (" + g.reliability.sample + " partidos de muestra en el equipo con menos datos).");
}

function topScores(m, n) {
  const list = [];
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) list.push({ ft: i + "-" + j, p: m[i][j] });
  list.sort((x, y) => y.p - x.p);
  return list.slice(0, n);
}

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
          list.push({ ht: h1 + "-" + a1, ft: (h1 + h2) + "-" + (a1 + a2), p });
        }
      }
    }
  }
  list.sort((x, y) => y.p - x.p);
  return list.slice(0, n);
}

var MAX_LAMBDA_HALF = 2.5;
var MIN_LAMBDA_HALF = 0.05;

function teamFormHt(rows, teamName, beforeDate, limit) {
  const key = teamKey(rows, teamName);
  const mine = rows.filter((r) => (norm(r.home) === key || norm(r.away) === key) && r.hthg !== null && r.htag !== null);
  const dated = mine.filter((r) => r.date);
  let played;
  if (dated.length) {
    played = dated.filter((r) => !beforeDate || r.date < beforeDate)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-(limit || 10));
  } else {
    played = mine.slice(-(limit || 10));
  }
  let hg = 0, hc = 0, hn = 0, ag = 0, ac = 0, an = 0, tg = 0, tc = 0, tn = 0;
  for (const r of played) {
    if (norm(r.home) === key) { hg += r.hthg; hc += r.htag; hn++; tg += r.hthg; tc += r.htag; tn++; }
    else { ag += r.htag; ac += r.hthg; an++; tg += r.htag; tc += r.hthg; tn++; }
  }
  return {
    homePlayed: hn, homeFor: hn ? hg / hn : null, homeAgainst: hn ? hc / hn : null,
    awayPlayed: an, awayFor: an ? ag / an : null, awayAgainst: an ? ac / an : null,
    allPlayed: tn, allFor: tn ? tg / tn : null, allAgainst: tn ? tc / tn : null
  };
}

function leagueAverageHt(rows, beforeDate) {
  const withHt = rows.filter((r) => !r.lower && r.hthg !== null && r.htag !== null);
  let pool = beforeDate ? withHt.filter((r) => !r.date || r.date < beforeDate) : withHt;
  if (pool.length < 30) pool = withHt;
  if (!pool.length) return null;
  let h = 0, a = 0;
  for (const r of pool) { h += r.hthg; a += r.htag; }
  return { home: h / pool.length, away: a / pool.length };
}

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
    home: lhHt, away: laHt,
    inputs: {
      homePlayed: H.homePlayed, homeAllPlayed: H.allPlayed, homeSource: hA.src, homeDefenceSource: hD.src,
      homeAttack: hAttack, homeDefence: hDefence,
      awayPlayed: A.awayPlayed, awayAllPlayed: A.allPlayed, awaySource: aA.src, awayDefenceSource: aD.src,
      awayAttack: aAttack, awayDefence: aDefence
    }
  };
}

// --- ajuste iterativo de liga completa (ataque/defensa/local), ya existía ---
// pero antes solo se usaba como dato de comparación contra el mercado. Es,
// en esencia, una implementación casera del ajuste de máxima verosimilitud
// de Dixon-Coles (sin el decaimiento temporal que sí aplica baseLambdas).

var adjCache = new Map();

function fitLeague(rows, before) {
  const played = rows.filter((r) => r.date && (!before || r.date < before));
  if (played.length < 30) return null;
  const teams = new Set();
  for (const r of played) { teams.add(norm(r.home)); teams.add(norm(r.away)); }
  if (teams.size < 4) return null;
  const alpha = new Map(), beta = new Map();
  for (const t of teams) { alpha.set(t, 1); beta.set(t, 1); }
  let gamma = 1.2;
  // Importante: las claves de alpha/beta deben estar normalizadas con norm(),
  // porque adjustedLambdas() busca con teamKey() (que devuelve claves
  // normalizadas). Si aquí se usaran los nombres tal cual vienen del CSV
  // (con mayúsculas/acentos), la búsqueda de más abajo nunca encontraría
  // coincidencia y adjustedLambdas() devolvería null siempre, sin importar
  // cuántos partidos haya en el histórico.
  for (let it = 0; it < 40; it++) {
    const nA = new Map(), dA = new Map();
    for (const r of played) {
      const h = rowFor(r, "home"), a = rowFor(r, "away");
      const rh = norm(r.home), ra = norm(r.away);
      nA.set(rh, (nA.get(rh) || 0) + h);
      dA.set(rh, (dA.get(rh) || 0) + beta.get(ra) * gamma);
      nA.set(ra, (nA.get(ra) || 0) + a);
      dA.set(ra, (dA.get(ra) || 0) + beta.get(rh));
    }
    for (const t of teams) { const d = dA.get(t) || 0; if (d > 0) alpha.set(t, (nA.get(t) || 0) / d); }
    const nB = new Map(), dB = new Map();
    for (const r of played) {
      const h = rowFor(r, "home"), a = rowFor(r, "away");
      const rh = norm(r.home), ra = norm(r.away);
      nB.set(ra, (nB.get(ra) || 0) + h);
      dB.set(ra, (dB.get(ra) || 0) + alpha.get(rh) * gamma);
      nB.set(rh, (nB.get(rh) || 0) + a);
      dB.set(rh, (dB.get(rh) || 0) + alpha.get(ra));
    }
    for (const t of teams) { const d = dB.get(t) || 0; if (d > 0) beta.set(t, (nB.get(t) || 0) / d); }
    let nh = 0, dh = 0;
    for (const r of played) { nh += rowFor(r, "home"); dh += alpha.get(norm(r.home)) * beta.get(norm(r.away)); }
    if (dh > 0) gamma = nh / dh;
  }
  return { alpha, beta, gamma };
}

function adjustedLambdas(rows, homeTeam, awayTeam, beforeDate) {
  const first = rows[0] || {};
  const key = rows.length + "|" + (first.home || "") + "|" + (first.date || "") + "|" + (beforeDate || "");
  let fit = adjCache.get(key);
  if (fit === undefined) { fit = fitLeague(rows, beforeDate); adjCache.set(key, fit); }
  if (!fit) return null;
  const hk = teamKey(rows, homeTeam), ak = teamKey(rows, awayTeam);
  if (!hk || !ak) return null;
  const aH = fit.alpha.get(hk), bH = fit.beta.get(hk);
  const aA = fit.alpha.get(ak), bA = fit.beta.get(ak);
  if (aH == null || bH == null || aA == null || bA == null) return null;
  return {
    home: Math.max(0.15, Math.min(4.5, aH * bA * fit.gamma)),
    away: Math.max(0.15, Math.min(4.5, aA * bH))
  };
}

// --- [MEJORAR] combinación final de lambdas ----------------------------------
// En vez de descartar adjustedLambdas (el ajuste de liga completo), ahora es
// la fuente PRINCIPAL cuando hay datos suficientes para que converja; se
// mezcla con baseLambdas (que sí tiene decaimiento temporal y splits
// local/visitante) según cuántos partidos recientes tiene cada equipo: con
// pocos partidos, el ajuste de liga completo compensa mejor que una media
// simple; con más partidos, el detalle de baseLambdas pesa más.
function bestLambdas(rows, homeTeam, awayTeam, beforeDate) {
  const base = baseLambdas(rows, homeTeam, awayTeam, beforeDate);
  const adj = adjustedLambdas(rows, homeTeam, awayTeam, beforeDate);
  if (!adj) {
    return { home: base.home, away: base.away, source: "base_only", base, adjusted: null, inputs: Object.assign({}, base.inputs, { blendWeight: null }) };
  }
  const nEv = Math.min(base.inputs.homeAllPlayed || 0, base.inputs.awayAllPlayed || 0, FORM_MATCHES);
  const w = nEv / (nEv + SHRINK_TEAM_K);
  const home = Math.max(0.15, Math.min(4.5, w * base.home + (1 - w) * adj.home));
  const away = Math.max(0.15, Math.min(4.5, w * base.away + (1 - w) * adj.away));
  return { home, away, source: "base+adjusted", base, adjusted: adj, inputs: Object.assign({}, base.inputs, { blendWeight: Number(w.toFixed(3)) }) };
}

// --- [MEJORAR] rho de Dixon-Coles estimado por liga, no fijo en 0 -----------

var rhoCache = new Map();

function estimateRho(rows, avgHome, avgAway, beforeDate) {
  const base = rows.filter((r) => !r.lower && (!beforeDate || !r.date || r.date < beforeDate) && Number.isFinite(r.fthg) && Number.isFinite(r.ftag));
  if (base.length < 80) return DEFAULT_RHO;
  const counts = { "0-0": 0, "1-0": 0, "0-1": 0, "1-1": 0 };
  for (const r of base) {
    const k = r.fthg + "-" + r.ftag;
    if (k in counts) counts[k]++;
  }
  let bestRho = DEFAULT_RHO, bestLL = -Infinity;
  for (let rho = -0.3; rho <= 0.05; rho += 0.005) {
    let ll = 0;
    for (const key of Object.keys(counts)) {
      const obs = counts[key];
      if (!obs) continue;
      const [i, j] = key.split("-").map(Number);
      let p = pois(i, avgHome) * pois(j, avgAway);
      let tau = 1;
      if (i === 0 && j === 0) tau = 1 - avgHome * avgAway * rho;
      else if (i === 0 && j === 1) tau = 1 + avgHome * rho;
      else if (i === 1 && j === 0) tau = 1 + avgAway * rho;
      else if (i === 1 && j === 1) tau = 1 - rho;
      p = Math.max(1e-9, p * tau);
      ll += obs * Math.log(p);
    }
    if (ll > bestLL) { bestLL = ll; bestRho = rho; }
  }
  return bestRho;
}

function rhoFor(code, rows, avgHome, avgAway, beforeDate) {
  const cacheKey = code + "|" + (beforeDate || "");
  const hit = rhoCache.get(cacheKey);
  if (hit && Date.now() - hit.builtAt < 12 * 3600 * 1000) return hit.rho;
  const rho = estimateRho(rows, avgHome, avgAway, beforeDate);
  rhoCache.set(cacheKey, { builtAt: Date.now(), rho });
  return rho;
}

// --- análisis de un partido ---------------------------------------------------
// v6.3.0: la parte posterior al cálculo de lambdas se extrajo a assemble() para
// poder reutilizarla en la Champions League (cuyas lambdas salen de otro
// camino). Para ligas domésticas el resultado es idéntico al de v6.1.0 + "goals".

function assemble(lhome, laway, rho, half, meta) {
  const m = scoreMatrix(lhome, laway, rho);
  const out = outcomeProbs(m);
  const lh1 = half ? half.home : lhome * 0.45;
  const la1 = half ? half.away : laway * 0.45;
  const lh2 = Math.max(0, lhome - lh1);
  const la2 = Math.max(0, laway - la1);
  return {
    halfSource: half ? "per_team" : "share45",
    lambdaHomeHt: Number(lh1.toFixed(3)),
    lambdaAwayHt: Number(la1.toFixed(3)),
    rho: Number(rho.toFixed(3)),
    lambdaSource: meta.lambdaSource,
    inputs: meta.inputs,
    lambdaHome: Number(lhome.toFixed(3)),
    lambdaAway: Number(laway.toFixed(3)),
    lambdaBaseHome: Number(meta.base.home.toFixed(3)),
    lambdaBaseAway: Number(meta.base.away.toFixed(3)),
    lambdaAdjHome: meta.adjusted ? Number(meta.adjusted.home.toFixed(3)) : null,
    lambdaAdjAway: meta.adjusted ? Number(meta.adjusted.away.toFixed(3)) : null,
    probHome: Number(out.home.toFixed(4)),
    probDraw: Number(out.draw.toFixed(4)),
    probAway: Number(out.away.toFixed(4)),
    topFt: topScores(m, 25).map((s) => ({ ft: s.ft, p: Number(s.p.toFixed(4)) })),
    topHt: topScores(scoreMatrix(lh1, la1, 0), 25).map((s) => ({ ht: s.ft, p: Number(s.p.toFixed(4)) })),
    topHtFt: topHtFt(lh1, la1, lh2, la2, 10).map((s) => ({ ht: s.ht, ft: s.ft, p: Number(s.p.toFixed(4)) })),
    goals: goalMarkets(m, meta.sample),
    sample: Number.isFinite(meta.sample) ? meta.sample : 0,
    enoughData: (Number.isFinite(meta.sample) ? meta.sample : 0) >= MIN_PICK_SAMPLE
  };
}

function analyse(rows, homeTeam, awayTeam, beforeDate, leagueCode) {
  const avg = leagueAverage(rows, beforeDate);
  const l = bestLambdas(rows, homeTeam, awayTeam, beforeDate);
  const rho = rhoFor(leagueCode || "default", rows, avg.home, avg.away, beforeDate);
  const half = lambdasHt(rows, homeTeam, awayTeam, beforeDate, l.home, l.away);
  const sample = Math.min(l.inputs.homeAllPlayed || 0, l.inputs.awayAllPlayed || 0);
  return assemble(l.home, l.away, rho, half, {
    lambdaSource: l.source,
    inputs: Object.assign({}, l.inputs, { half: half ? half.inputs : null }),
    base: l.base, adjusted: l.adjusted, sample
  });
}

// --- cuota de API-Football / cooldown (sin cambios) --------------------------

async function cooldownLeft(env) {
  const cd = await kvGet(env, KV_COOLDOWN, "json");
  if (!cd || !cd.until) return 0;
  const ms = Number(cd.until) - Date.now();
  return ms > 0 ? Math.ceil(ms / 1e3) : 0;
}

async function startCooldown(env) {
  await kvPut(env, KV_COOLDOWN, JSON.stringify({ until: Date.now() + COOLDOWN_SECONDS * 1e3, at: new Date().toISOString() }), COOLDOWN_SECONDS);
}

async function apiGet(path, env, ttl = FIXTURE_TTL) {
  const cacheKey = KV_API + path;
  const cached = await kvGet(env, cacheKey, "json");
  if (cached && Array.isArray(cached.response)) return cached.response;
  const cd = await cooldownLeft(env);
  if (cd > 0) throw new Error("COOLDOWN:" + cd);
  const day = new Date().toISOString().slice(0, 10);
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

async function leaguesRoute() {
  return {
    service: "MARCADOR ELITE", version: VERSION, source: "football-data.co.uk",
    count: LEAGUES.length,
    leagues: LEAGUES.map((l) => ({ code: l.code, name: l.name, country: l.country, apiId: l.api }))
  };
}

function fairOdd(p) {
  if (!p || p <= 0) return null;
  return Number((1 / p).toFixed(2));
}

function buildExplain(a, htPick, ftPick, ftProb, useMarginal) {
  const i = a.inputs || {};
  const half = i.half || null;
  const r2 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Number(Number(v).toFixed(2)));
  const ftTop = (a.topFt || []).slice(0, 3).map((s) => ({ score: s.ft, probability: +(s.p * 100).toFixed(1) }));
  const htTop = (a.topHt || []).slice(0, 3).map((s) => ({ score: s.ht, probability: +(s.p * 100).toFixed(1) }));
  const htMarg = (a.topHt || []).find((s) => s.ht === htPick) || null;
  const htProbPct = htMarg ? +(htMarg.p * 100).toFixed(1) : null;
  const lines = [];
  lines.push("Goles esperados del partido: local " + a.lambdaHome + ", visitante " + a.lambdaAway + ".");
  if (i.ucl) {
    pushUclLines(lines, a);
  } else {
    lines.push("El local marca " + r2(i.homeAttack) + " por partido" + srcPhrase(i.homeSource, i.homePlayed, i.homeAllPlayed, "en casa") + " y el visitante encaja " + r2(i.awayDefence) + " por partido" + srcPhrase(i.awayDefenceSource, i.awayPlayed, i.awayAllPlayed, "fuera") + ".");
    lines.push("El visitante marca " + r2(i.awayAttack) + " por partido" + srcPhrase(i.awaySource, i.awayPlayed, i.awayAllPlayed, "fuera") + " y el local encaja " + r2(i.homeDefence) + " por partido" + srcPhrase(i.homeDefenceSource, i.homePlayed, i.homeAllPlayed, "en casa") + ".");
    lines.push("Media de la liga: " + r2(i.avgHome) + " goles del local y " + r2(i.avgAway) + " del visitante. Fuente del ajuste: " + a.lambdaSource + (Number.isFinite(i.blendWeight) ? " (peso del detalle por equipo: " + i.blendWeight + ")" : "") + ".");
  }
  lines.push("Marcador final " + ftPick + " (" + +(ftProb * 100).toFixed(1) + "%). " + (useMarginal ? "Es el marcador mas probable por si solo." : "Se usa el final de la pareja HT/FT para que cuadre con el descanso."));
  if (half) {
    lines.push("Primera parte por equipo: local " + a.lambdaHomeHt + " y visitante " + a.lambdaAwayHt + " goles esperados.");
    lines.push("El local marca " + r2(half.homeAttack) + " antes del descanso" + srcPhrase(half.homeSource, half.homePlayed, half.homeAllPlayed, "en casa") + " y el visitante encaja " + r2(half.awayDefence) + srcPhrase(half.awayDefenceSource, half.awayPlayed, half.awayAllPlayed, "fuera") + ".");
  } else {
    lines.push("Sin datos de descanso suficientes: se reparte el 45% de los goles esperados a la primera parte.");
  }
  lines.push("Descanso " + htPick + (htProbPct !== null ? " (" + htProbPct + "%)." : "."));
  pushGoalLines(lines, a);
  return {
    ft: { score: ftPick, probability: +(ftProb * 100).toFixed(1), source: useMarginal ? "marginal" : "joint", expectedHome: a.lambdaHome, expectedAway: a.lambdaAway, alternatives: ftTop },
    ht: { score: htPick, probability: htProbPct, source: a.halfSource, expectedHome: a.lambdaHomeHt, expectedAway: a.lambdaAwayHt, alternatives: htTop },
    inputs: i.ucl ? { ucl: i.uclSummary } : {
      league: { avgHome: r2(i.avgHome), avgAway: r2(i.avgAway) },
      home: { played: i.homePlayed, attack: r2(i.homeAttack), defence: r2(i.homeDefence) },
      away: { played: i.awayPlayed, attack: r2(i.awayAttack), defence: r2(i.awayDefence) },
      half: half ? { home: { played: half.homePlayed, attack: r2(half.homeAttack), defence: r2(half.homeDefence) }, away: { played: half.awayPlayed, attack: r2(half.awayAttack), defence: r2(half.awayDefence) } } : null
    },
    lines,
    goals: a.goals || null
  };
}

// --- cuotas de apuestas: mercado 1X2 y correct-score -------------------------

var ODDS_SPORTS = {
  E0: "soccer_epl", E1: "soccer_efl_champ", D1: "soccer_germany_bundesliga", I1: "soccer_italy_serie_a",
  SP1: "soccer_spain_la_liga", F1: "soccer_france_ligue_one", N1: "soccer_netherlands_eredivisie",
  P1: "soccer_portugal_primeira_liga", B1: "soccer_belgium_first_div", T1: "soccer_turkey_super_lig",
  G1: "soccer_greece_super_league", SC0: "soccer_spl", BRA: "soccer_brazil_campeonato", USA: "soccer_usa_mls",
  MEX: "soccer_mexico_ligamx", JPN: "soccer_japan_j_league", ARG: "soccer_argentina_primera_division",
  SWE: "soccer_sweden_allsvenskan", POL: "soccer_poland_ekstraklasa", FA: "soccer_fa_cup", EFLC: "soccer_england_efl_cup", UCL: "soccer_uefa_champs_league"
};

var TEAM_ALIASES = {
  "wolves": "wolverhampton", "wolverhampton wanderers": "wolverhampton", "nottm forest": "nottingham",
  "nott'm forest": "nottingham", "nottingham forest": "nottingham", "man city": "manchester city",
  "man utd": "manchester united", "man united": "manchester united", "spurs": "tottenham",
  "tottenham hotspur": "tottenham", "brighton & hove albion": "brighton", "west ham united": "west ham",
  "leicester city": "leicester", "ipswich town": "ipswich", "luton town": "luton", "sheffield utd": "sheffield united",
  "afc bournemouth": "bournemouth", "ac milan": "milan", "inter milan": "inter", "internazionale": "inter", "newcastle united": "newcastle", "leeds united": "leeds",
  "norwich city": "norwich", "swansea city": "swansea", "cardiff city": "cardiff", "hull city": "hull", "stoke city": "stoke"
};

var WEAK_TOKENS = { city: 1, united: 1, town: 1, rovers: 1, wanderers: 1, albion: 1, athletic: 1, county: 1, park: 1, hotspur: 1, utd: 1 };

function oddsTeamKey(name) {
  const n = norm(resolveTeam(name));
  return TEAM_ALIASES[n] || n;
}

function sameTeam(a, b) {
  const ka = oddsTeamKey(a), kb = oddsTeamKey(b);
  if (ka === kb) return true;
  // Inclusión completa: todas las palabras del nombre corto deben estar en el largo
  // ("newcastle" dentro de "newcastle united"), no basta con compartir una palabra.
  const ta = ka.split(" "), tb = kb.split(" ");
  const short = ta.length <= tb.length ? ta : tb;
  const long = ta.length <= tb.length ? tb : ta;
  if (short.length === long.length) return false;
  const strong = short.filter((t) => t.length >= 4 && !WEAK_TOKENS[t]);
  return strong.length > 0 && short.every((t) => long.includes(t));
}

function findOdds(list, home, away, kickoff) {
  const t = kickoff ? new Date(kickoff).getTime() : null;
  let best = null, bestDiff = Infinity;
  for (const o of list) {
    if (!sameTeam(o.home, home) || !sameTeam(o.away, away)) continue;
    if (!t || !o.time) return o;
    const diff = Math.abs(new Date(o.time).getTime() - t);
    if (diff < bestDiff) { bestDiff = diff; best = o; }
  }
  if (best && bestDiff <= 6 * 3600 * 1e3) return best;
  return null;
}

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

async function fetchOdds(sport, dateStr, env) {
  const key = env.ODDS_API_KEY;
  if (!key) return [];
  const cacheKey = "odds3:" + sport + ":" + dateStr;
  const cached = await kvGet(env, cacheKey);
  if (cached) { try { return JSON.parse(cached); } catch (_) { /* no-op */ } }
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
        eventId: ev.id ?? null, home: ev.home_team, away: ev.away_team, time: ev.commence_time,
        book: book.key, bookTitle: book.title,
        homeOdds: book.prices[ev.home_team] ?? null, drawOdds: book.prices["Draw"] ?? null, awayOdds: book.prices[ev.away_team] ?? null
      });
    }
    await kvPut(env, cacheKey, JSON.stringify(out), 43200);
    return out;
  } catch (_) {
    return [];
  }
}

function evOf(p, odds2) {
  return p > 0 && odds2 > 0 ? Number((p * odds2 - 1).toFixed(3)) : null;
}

function marketLambdasFrom1x2(oddsH, oddsD, oddsA) {
  // Recibe CUOTAS decimales (>1). Se invierten y se normaliza para quitar el
  // margen de la casa (proporcional): mH + mD + mA = 1.
  if (!(oddsH > 1) || !(oddsD > 1) || !(oddsA > 1)) return null;
  const iH = 1 / oddsH, iD = 1 / oddsD, iA = 1 / oddsA;
  const s = iH + iD + iA;
  const mH = iH / s, mD = iD / s, mA = iA / s;
  let best = null;
  // Antes: pasos de 0.2 (muy burdo). Ahora: pasos de 0.1 para un ajuste más
  // fino del lambda implícito en las cuotas 1X2.
  for (let lh = 0.2; lh <= 3.8; lh += 0.1) {
    for (let la = 0.2; la <= 3.8; la += 0.1) {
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

// --- [ELIMINAR] ya no se sobreescribe en silencio el marcador del modelo ----
// bookOddsFrom ahora solo calcula los datos de comparación (gap de lambda,
// EV) y nunca toca m.ftScore / m.ftProbability. El EV se calcula SIEMPRE
// contra la probabilidad del propio modelo (m.modelProbability), no contra
// la probabilidad de mercado (antes, por el orden de ejecución, se acababa
// comparando mercado contra mercado, lo que hacía el EV casi inútil).
function bookOddsFrom(m, hit, scores) {
  const ftMap = scores && scores.ft ? scores.ft : null;
  const htMap = scores && scores.ht ? scores.ht : null;
  const ftPrice = ftMap && m.modelScore ? ftMap[m.modelScore] ?? null : null;
  const htPrice = htMap && m.htScore ? htMap[m.htScore] ?? null : null;
  const lh = Number(m.lambdaHome) || 0;
  const la = Number(m.lambdaAway) || 0;
  const ml = m.market && Number.isFinite(m.market.lambdaHome) ? { home: m.market.lambdaHome, away: m.market.lambdaAway } : null;
  const gap = ml ? { home: Number((ml.home - lh).toFixed(2)), away: Number((ml.away - la).toFixed(2)), total: Number((ml.home + ml.away - lh - la).toFixed(2)) } : null;
  const lhBase = Number(m.lambdaBaseHome) || lh;
  const laBase = Number(m.lambdaBaseAway) || la;
  const gapBase = ml ? { home: Number((ml.home - lhBase).toFixed(2)), away: Number((ml.away - laBase).toFixed(2)) } : null;
  const lhAdj = m.lambdaAdjHome != null ? Number(m.lambdaAdjHome) : lh;
  const laAdj = m.lambdaAdjAway != null ? Number(m.lambdaAdjAway) : la;
  const gapAdj = ml && m.lambdaAdjHome != null ? { home: Number((ml.home - lhAdj).toFixed(2)), away: Number((ml.away - laAdj).toFixed(2)) } : null;
  return {
    book: hit.book, bookTitle: hit.bookTitle, eventId: hit.eventId ?? null,
    ft: ftPrice, ht: htPrice,
    marketLambda: ml, lambdaGap: gap, lambdaGapBase: gapBase, lambdaGapAdj: gapAdj,
    ev: { ft: evOf((m.modelProbability || 0) / 100, ftPrice), ht: evOf((m.htProbability || 0) / 100, htPrice) }
  };
}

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
    const books = (data && data.bookmakers) || [];
    if (!books.length) return null;
    const withMarket = books.filter((b2) => (b2.markets || []).some((m) => m.key === market));
    if (!withMarket.length) return null;
    const b = withMarket.find((x) => /1x/i.test(x.key) || /1x/i.test(x.title || "")) || withMarket[0];
    const mk = (b.markets || []).find((m) => m.key === market);
    if (!mk) return null;
    const out = {};
    for (const o of mk.outcomes || []) { const k = scoreKey(o.name); if (k) out[k] = o.price; }
    return Object.keys(out).length ? out : null;
  } catch (_) {
    return null;
  }
}

async function fetchScoreOdds(sport, eventId, env, withHt) {
  if (!env.ODDS_API_KEY || !sport || !eventId) return null;
  const cacheKey = "cs2:" + eventId;
  const cached = await kvGet(env, cacheKey);
  let out = null;
  if (cached) { try { out = JSON.parse(cached); } catch (_) { /* no-op */ } }
  if (!out || !out.ft) {
    const ft = await fetchScoreMarket(sport, eventId, SCORE_MARKET_FT, env);
    if (!ft || ft.invalid) return null;
    out = { ft, ht: (out && out.ht) || null };
  }
  if (withHt && !out.ht) {
    const htOff = await kvGet(env, KV_HT_SCORE_OFF);
    if (!htOff) {
      const r2 = await fetchScoreMarket(sport, eventId, SCORE_MARKET_HT, env);
      if (r2 && r2.invalid) await kvPut(env, KV_HT_SCORE_OFF, "1", 2592e3);
      else if (r2) out.ht = r2;
    }
  }
  await kvPut(env, cacheKey, JSON.stringify(out), 43200);
  return out;
}

// --- [ELIMINAR] sobreescritura silenciosa del marcador -----------------------
// Antes: attachOdds mutaba m.ftScore/m.ftProbability dos veces (una con el
// lambda implícito del 1X2, otra con el marcador exacto directo del
// mercado), sin dejar rastro de cuál era el pronóstico del propio modelo.
// Ahora: se calcula todo en m.market (nunca se toca m.ftScore/ftProbability
// aquí), y es withFeatured() quien decide, de forma explícita y visible,
// cuál de los dos se muestra como "ftScore" principal.
function withFeatured(m, preferred) {
  if (preferred === "market" && m.market && m.market.score) {
    m.ftScore = m.market.score;
    m.ftProbability = m.market.probability;
    m.ftSource = m.market.source;
    if (m.explain && m.explain.ft) {
      m.explain.ft.score = m.market.score;
      m.explain.ft.probability = m.market.probability;
      m.explain.ft.source = m.market.source;
      m.explain.ft.alternatives = m.market.alternatives || m.explain.ft.alternatives;
    }
  }
  // preferred === "model" (por defecto): no se toca nada, ftScore ya es la
  // salida del propio modelo calculada en analyse().
  return m;
}

async function attachOdds(matches, dateStr, env, preferred) {
  for (const m of matches) {
    m.modelScore = m.ftScore;
    m.modelProbability = m.ftProbability;
    m.market = null;
  }
  if (!env.ODDS_API_KEY) {
    for (const m of matches) withFeatured(m, preferred);
    return;
  }
  const byLeague = new Map();
  for (const m of matches) {
    if (!ODDS_SPORTS[m.league]) continue;
    if (!byLeague.has(m.league)) byLeague.set(m.league, []);
    byLeague.get(m.league).push(m);
  }
  const codes = [...byLeague.keys()];
  if (codes.length) {
    const lists = await Promise.all(codes.map((c) => fetchOdds(ODDS_SPORTS[c], dateStr, env)));
    for (let i = 0; i < codes.length; i++) {
      const odds = lists[i];
      if (!odds || !odds.length) continue;
      for (const m of byLeague.get(codes[i])) {
        const hit = findOdds(odds, m.home, m.away, m.kickoff);
        if (!hit) continue;
        m._oddsHit = hit;
        m._sport = ODDS_SPORTS[codes[i]];
        if (hit.homeOdds && hit.drawOdds && hit.awayOdds) {
          const mk = marketLambdasFrom1x2(hit.homeOdds, hit.drawOdds, hit.awayOdds);
          if (mk) {
            const ts = topScores(scoreMatrix(mk.home, mk.away, 0), 25);
            if (ts && ts.length) {
              m.market = {
                source: "market_1x2", lambdaHome: mk.home, lambdaAway: mk.away,
                score: ts[0].ft, probability: Number((ts[0].p * 100).toFixed(1)),
                alternatives: ts.slice(1, 4).map((x) => ({ score: x.ft, probability: Number((x.p * 100).toFixed(1)) })),
                book: hit.book, bookTitle: hit.bookTitle, eventId: hit.eventId ?? null
              };
            }
          }
        }
        m.bookOdds = bookOddsFrom(m, hit, null);
      }
    }
  }
  const withEvent = matches.filter((m) => m._oddsHit && m._oddsHit.eventId);
  const top = withEvent.slice().sort((a, b) => (b.confidence || 0) - (a.confidence || 0)).slice(0, TOP_SCORE_ODDS);
  if (top.length) {
    const scoreLists = await Promise.all(top.map((m) => fetchScoreOdds(m._sport, m._oddsHit.eventId, env, false)));
    for (let i = 0; i < top.length; i++) {
      const m = top[i];
      const scores = scoreLists[i];
      if (!scores) continue;
      m.bookOdds = bookOddsFrom(m, m._oddsHit, scores);
      if (scores.ft && typeof scores.ft === "object") {
        let best = null, tot = 0;
        for (const sc of Object.keys(scores.ft)) {
          const price = Number(scores.ft[sc]);
          if (!isFinite(price) || price <= 1) continue;
          const p = 1 / price;
          tot += p;
          if (!best || p > best.p) best = { sc, p };
        }
        if (best && tot > 0) {
          const ranked = Object.keys(scores.ft).map((sc) => ({ sc, p: 1 / Number(scores.ft[sc]) }))
            .filter((x) => isFinite(x.p) && x.p > 0).sort((a, b) => b.p - a.p);
          m.market = {
            source: "market_correct_score",
            lambdaHome: m.market ? m.market.lambdaHome : null,
            lambdaAway: m.market ? m.market.lambdaAway : null,
            score: best.sc, probability: Number((best.p / tot * 100).toFixed(1)),
            alternatives: ranked.slice(1, 4).map((x) => ({ score: x.sc, probability: Number((x.p / tot * 100).toFixed(1)) })),
            book: m._oddsHit.book, bookTitle: m._oddsHit.bookTitle, eventId: m._oddsHit.eventId ?? null
          };
        }
      }
    }
  }
  for (const m of matches) {
    withFeatured(m, preferred);
    delete m._oddsHit;
    delete m._sport;
  }
}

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
    service: "MARCADOR ELITE", version: VERSION, league, event: eventId,
    ft: ftPrice !== null ? { score: ft, price: ftPrice, ev: evOf(pft / 100, ftPrice) } : null,
    ht: htPrice !== null ? { score: ht, price: htPrice, ev: evOf(pht / 100, htPrice) } : null,
    scores
  };
}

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
    const foundEv = new Set();
    for (const b of (dataEv && dataEv.bookmakers) || []) for (const m of b.markets || []) foundEv.add(m.key);
    const booksEv = (dataEv && dataEv.bookmakers) || [];
    const b0 = booksEv.find((b) => /1x/i.test(b.key)) || booksEv[0];
    let sampleEv = null;
    if (b0) {
      sampleEv = { book: b0.key, markets: (b0.markets || []).map((m) => ({ key: m.key, outcomes: (m.outcomes || []).length, first: (m.outcomes || []).slice(0, 6).map((o) => o.name + "=" + o.price) })) };
    }
    return { status: resEv.status, event: eventId, requested: markets, found: [...foundEv], remaining: remainingEv, used: usedEv, sample: sampleEv };
  }
  const res = await fetch("https://api.the-odds-api.com/v4/sports/" + sport + "/odds?apiKey=" + encodeURIComponent(key) + "&regions=eu&markets=" + encodeURIComponent(markets) + "&oddsFormat=decimal");
  const remaining = res.headers.get("x-requests-remaining");
  const used = res.headers.get("x-requests-used");
  const data = await res.json();
  if (!Array.isArray(data)) return { status: res.status, remaining, used, data };
  const books = new Set(), found = new Set();
  for (const ev of data) for (const b of ev.bookmakers || []) { books.add(b.key); for (const m of b.markets || []) found.add(m.key); }
  let sample = null;
  const ev0 = data[0];
  if (ev0) {
    const b0 = (ev0.bookmakers || []).find((b) => /1x/i.test(b.key)) || (ev0.bookmakers || [])[0];
    if (b0) sample = { home: ev0.home_team, away: ev0.away_team, time: ev0.commence_time, book: b0.key, markets: (b0.markets || []).map((m) => ({ key: m.key, outcomes: (m.outcomes || []).length, first: (m.outcomes || []).slice(0, 6).map((o) => o.name + "=" + o.price) })) };
  }
  return { sport, requested: markets, found: [...found].sort(), events: data.length, bookmakers: [...books].sort(), has1xbet: [...books].some((b) => /1x/i.test(b)), remaining, used, sample };
}

// --- construcción y guardado del resumen diario ------------------------------

function toStoredMatch(mm) {
  return {
    id: mm.id, league: mm.league, home: mm.home, away: mm.away, homeCsv: mm.homeCsv, awayCsv: mm.awayCsv,
    htScore: mm.htScore, ftScore: mm.ftScore, sinDatos: Boolean(mm.sinDatos),
    modelScore: mm.modelScore ?? null, modelProbability: mm.modelProbability ?? null,
    marketScore: mm.market ? mm.market.score : null, marketProbability: mm.market ? mm.market.probability : null,
    marketSource: mm.market ? mm.market.source : null,
    marketLambdaHome: mm.market ? mm.market.lambdaHome : null, marketLambdaAway: mm.market ? mm.market.lambdaAway : null,
    jointProbability: mm.jointProbability, ftProbability: mm.ftProbability, confidence: mm.confidence,
    ftConfidence: mm.ftConfidence ?? null, ftConcentration: mm.ftConcentration ?? null,
    lambdaHome: mm.lambdaHome ?? null, lambdaAway: mm.lambdaAway ?? null,
    totalGoalsPick: mm.totalGoalsPick ?? null, totalGoalsProbability: mm.totalGoalsProbability ?? null,
    homeGoalsPick: mm.homeGoalsPick ?? null, homeGoalsProbability: mm.homeGoalsProbability ?? null,
    awayGoalsPick: mm.awayGoalsPick ?? null, awayGoalsProbability: mm.awayGoalsProbability ?? null,
    over25Probability: mm.goals ? mm.goals.total.over["2.5"] : null,
    lambdaGap: mm.bookOdds?.lambdaGap ?? null, lambdaGapBase: mm.bookOdds?.lambdaGapBase ?? null, lambdaGapAdj: mm.bookOdds?.lambdaGapAdj ?? null
  };
}

async function todayRoute(url, env) {
  const dateStr = url.searchParams.get("date") || todayISO();
  const date = new Date(dateStr + "T12:00:00Z");
  if (Number.isNaN(date.getTime())) return { error: "bad_date", message: "Usa ?date=YYYY-MM-DD" };
  const fresh = url.searchParams.get("fresh") === "1";
  const preferred = preferredSource(url, env);
  const respKey = KV_RESP + VERSION + ":today:" + dateStr;
  if (!fresh) {
    const cachedResp = await kvGet(env, respKey, "json");
    if (cachedResp && Array.isArray(cachedResp.matches)) {
      const predKey = KV_PRED + dateStr;
      const existing = await kvGet(env, predKey, "json");
      if (!existing) {
        await kvPut(env, predKey, JSON.stringify({ date: dateStr, savedAt: cachedResp.cachedAt ?? new Date().toISOString(), matches: cachedResp.matches.map(toStoredMatch) }), 2592e3);
      }
      return Object.assign({}, cachedResp, { servedFrom: "kv" });
    }
  }
  const enabled = enabledLeagueCodes(env);
  const fixtures = await apiGet("/fixtures?date=" + dateStr, env);
  const found = fixtures.length;
  const selected = fixtures.filter((f) => {
    const lg = BY_API.get(f.league?.id);
    return Boolean(lg) && enabled.includes(lg.code);
  });
  const csvCache = new Map();
  const matches = [];
  const uclCtx = makeUclContext(env, date, dateStr);
  for (const f of selected) {
    const league = BY_API.get(f.league.id);
    const homeApi = f.teams?.home?.name || "";
    const awayApi = f.teams?.away?.name || "";
    const csvLeagueCode = (league.code === "FA" || league.code === "EFLC") ? "E0" : league.code;
    const home = resolveTeam(homeApi);
    const away = resolveTeam(awayApi);
    let rows = [];
    let analysis = null;
    if (league.code === "UCL") {
      let u = null;
      try { u = await uclAnalysis(f, uclCtx, env, { filter: true }); } catch (_) { u = null; }
      if (u && u.skip) continue;
      analysis = u ? u.analysis : null;
    } else {
      if (!csvCache.has(league.code)) csvCache.set(league.code, await loadLeague(csvLeagueCode, date, env));
      rows = csvCache.get(league.code);
      rows = await withLowerLeague(league, date, env, rows, home, away);
      if (rows.length) {
        try { analysis = analyse(rows, home, away, dateStr, csvLeagueCode); } catch (_) { analysis = null; }
      }
    }
    // v6.4.0: sin datos suficientes NO se publica ningún marcador (ni 1-1 ni otro).
    const sample = analysis ? analysis.sample : 0;
    const sinDatos = !analysis || !analysis.enoughData;
    if (sinDatos) analysis = null;
    const bestHtFt = analysis?.topHtFt?.[0] || null;
    const bestFt = analysis?.topFt?.[0] || null;
    const confidence = analysis ? Math.max(analysis.probHome, analysis.probDraw, analysis.probAway) : 0;
    const joint = bestHtFt ? +(bestHtFt.p * 100).toFixed(1) : 0;
    const htPick = bestHtFt ? bestHtFt.ht : null;
    const htMarg = analysis?.topHt?.find((x) => x.ht === htPick) || null;
    const htProb = htMarg ? htMarg.p : 0;
    const marginalFt = bestFt ? bestFt.ft : null;
    const jointFt = bestHtFt ? bestHtFt.ft : null;
    const isCoherent = (ht, ft) => {
      if (!ht || !ft) return true;
      const hp = ht.split("-").map(Number);
      const fp = ft.split("-").map(Number);
      if (hp.length !== 2 || fp.length !== 2 || hp.some(Number.isNaN) || fp.some(Number.isNaN)) return true;
      return fp[0] >= hp[0] && fp[1] >= hp[1];
    };
    const useMarginal = marginalFt !== null && isCoherent(htPick, marginalFt);
    const ftPick = useMarginal ? marginalFt : jointFt;
    const ftMarg = analysis?.topFt?.find((x) => x.ft === ftPick) || null;
    const ftProb = ftMarg ? ftMarg.p : (bestHtFt ? bestHtFt.p : 0);
    const ftTop5 = (analysis?.topFt || []).slice(0, 5);
    const ftP1 = ftTop5[0] ? ftTop5[0].p : 0;
    const ftP2 = ftTop5[1] ? ftTop5[1].p : 0;
    const ftConfidence = ftP1 + ftP2 > 0 ? Number((ftP1 / (ftP1 + ftP2) * 100).toFixed(1)) : null;
    const ftConcentration = ftTop5.length ? Number((ftTop5.reduce((s, x) => s + x.p, 0) * 100).toFixed(1)) : null;
    const explain = analysis ? buildExplain(analysis, htPick, ftPick, ftProb, useMarginal) : null;
    const fairOdds = { ft: fairOdd(ftProb), ht: fairOdd(htProb) };
    matches.push({
      id: f.fixture?.id ?? null, league: league.code, leagueName: league.name, country: league.country,
      kickoff: f.fixture?.date ?? null, status: f.fixture?.status?.short ?? null,
      home: homeApi, away: awayApi, homeCsv: home, awayCsv: away,
      homeLogo: f.teams?.home?.logo ?? null, awayLogo: f.teams?.away?.logo ?? null,
      isCup: league.code === "FA" || league.code === "EFLC",
      cupPlEligible: !(league.code === "FA" || league.code === "EFLC") || rows.some((r) => norm(r.home) === norm(home) || norm(r.away) === norm(home) || norm(r.home) === norm(away) || norm(r.away) === norm(away)),
      hasStats: Boolean(analysis),
      sinDatos, scoreStatus: sinDatos ? "sin_datos" : "ok", sample,
      htScore: htPick, ftScore: ftPick,
      htProbability: +(htProb * 100).toFixed(1), ftProbability: +(ftProb * 100).toFixed(1),
      competition: league.code === "UCL" ? "UEFA Champions League" : league.name,
      totalGoalsPick: analysis ? analysis.goals.total.pick : null,
      totalGoalsProbability: analysis ? analysis.goals.total.probability : null,
      homeGoalsPick: analysis ? analysis.goals.home.pick : null,
      homeGoalsProbability: analysis ? analysis.goals.home.probability : null,
      awayGoalsPick: analysis ? analysis.goals.away.pick : null,
      awayGoalsProbability: analysis ? analysis.goals.away.probability : null,
      ftSource: useMarginal ? "marginal" : "joint",
      explain, fairOdds, jointProbability: joint, ftConfidence, ftConcentration,
      confidence: +(confidence * 100).toFixed(1),
      ...(analysis ? (({ probHome, probDraw, probAway, ...rest }) => rest)(analysis) : {})
    });
  }
  const visible = matches.filter((m) => !m.isCup || m.cupPlEligible);
  visible.sort((a, b) => b.confidence - a.confidence);
  await attachOdds(visible.filter((m) => !m.sinDatos), dateStr, env, preferred);
  const payload = {
    service: "MARCADOR ELITE", version: VERSION, date: dateStr, timezone: TZ,
    matchesFound: found, matchesSelected: visible.length, matchesSinDatos: visible.filter((m) => m.sinDatos).length, servedFrom: "live",
    cachedAt: new Date().toISOString(),
    scoreSource: preferred,
    enabledLeagues: enabled,
    note: "El analisis usa el historico de football-data.co.uk y, para Premier League, xG recolectado de pitchapi.dev cuando esta disponible. 'ftScore' muestra " + (preferred === "market" ? "el marcador implicito del mercado de apuestas" : "el marcador del modelo propio") + "; 'modelScore' y 'market.score' siempre contienen ambos por separado para comparar.",
    matches: visible
  };
  await kvPut(env, respKey, JSON.stringify(payload), secondsUntilEndOfDayUTC());
  await kvPut(env, KV_PRED + dateStr, JSON.stringify({ date: dateStr, savedAt: new Date().toISOString(), matches: visible.map(toStoredMatch) }), 2592e3);
  return payload;
}

async function predictRoute(url, env) {
  const id = url.searchParams.get("fixture");
  if (!id) return { error: "missing_fixture", message: "Usa ?fixture=<id>" };
  const fixtures = await apiGet("/fixtures?id=" + id, env);
  const f = fixtures[0];
  if (!f) return { error: "not_found", message: "No existe el partido " + id };
  const league = BY_API.get(f.league?.id);
  if (!league) return { error: "league_not_covered", message: "La liga " + (f.league?.name || "") + " no esta cubierta por football-data.co.uk", leagueId: f.league?.id ?? null };
  const date = new Date(f.fixture?.date || Date.now());
  const matchDate = date.toISOString().slice(0, 10);
  const csvLeagueCode = (league.code === "FA" || league.code === "EFLC") ? "E0" : league.code;
  const home = resolveTeam(f.teams?.home?.name || "");
  const away = resolveTeam(f.teams?.away?.name || "");
  if (league.code === "UCL") {
    const u = await uclAnalysis(f, makeUclContext(env, date, matchDate), env, { filter: false });
    const head = {
      service: "MARCADOR ELITE", version: VERSION, fixture: Number(id), league: league.code, leagueName: league.name, country: league.country,
      kickoff: f.fixture?.date ?? null, home: f.teams?.home?.name ?? null, away: f.teams?.away?.name ?? null,
      homeCsv: home, awayCsv: away, homeLogo: f.teams?.home?.logo ?? null, awayLogo: f.teams?.away?.logo ?? null
    };
    if (!u || !u.analysis || !u.analysis.enoughData) return Object.assign(head, sinDatosInfo(u && u.analysis));
    return Object.assign(head, u.analysis, { sinDatos: false, scoreStatus: "ok" });
  }
  let rows = await loadLeague(csvLeagueCode, date, env);
  rows = await withLowerLeague(league, date, env, rows, home, away);
  return {
    service: "MARCADOR ELITE", version: VERSION, fixture: Number(id), league: league.code, leagueName: league.name, country: league.country,
    kickoff: f.fixture?.date ?? null, home: f.teams?.home?.name ?? null, away: f.teams?.away?.name ?? null,
    homeCsv: home, awayCsv: away, homeLogo: f.teams?.home?.logo ?? null, awayLogo: f.teams?.away?.logo ?? null,
    historyRows: rows.length,
    ...predictBody(rows, home, away, matchDate, csvLeagueCode)
  };
}

function sinDatosInfo(a) {
  return {
    sinDatos: true, scoreStatus: "sin_datos", ftScore: null, htScore: null, sample: a ? a.sample : 0, minSample: MIN_PICK_SAMPLE,
    message: "Sin datos suficientes (se necesitan al menos " + MIN_PICK_SAMPLE + " partidos previos de cada equipo): no se publica marcador."
  };
}
function predictBody(rows, home, away, matchDate, code) {
  if (!rows.length) return Object.assign({ error: "no_csv_data" }, sinDatosInfo(null));
  const a = analyse(rows, home, away, matchDate, code);
  if (!a.enoughData) return sinDatosInfo(a);
  return Object.assign({ sinDatos: false, scoreStatus: "ok" }, a);
}

async function diagRoute(url, env) {
  const day = new Date().toISOString().slice(0, 10);
  const counterKey = KV_COUNTER + day;
  const out = { service: "MARCADOR ELITE", version: VERSION, time: new Date().toISOString(), checks: {} };
  out.checks.bindings = { APISPORTS_KEY: Boolean(env.APISPORTS_KEY), MARCADOR_KV: Boolean(env.MARCADOR_KV) };
  out.checks.config = { enabledLeagues: enabledLeagueCodes(env), preferredScoreSource: preferredSource(url, env) };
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
      if (res.status === 429 || /rateLimit|Too many requests/i.test(errTxt)) await startCooldown(env);
      const ok = res.ok && !(errs && Object.keys(errs).length);
      if (ok) {
        await kvPut(env, counterKey, String(used + 1), 172800);
        out.checks.localCounter.used = used + 1;
        out.checks.localCounter.remaining = Math.max(0, DAILY_LIMIT - (used + 1));
      }
      out.checks.apiFootball = { httpStatus: res.status, requests: body?.response?.requests ?? null, subscription: body?.response?.subscription ?? null, errors: errs };
    } catch (e) {
      out.checks.apiFootball = { error: String(e && e.message ? e.message : e) };
    }
  } else {
    out.checks.apiFootball = { skipped: true, hint: "anade ?api=1 para consultar API-Football (gasta 1 llamada del contador)" };
  }
  try {
    const list = await env.MARCADOR_KV.list({ limit: 50 });
    out.checks.kv = { totalKeysListed: list.keys.length, keys: list.keys.map((k) => k.name) };
  } catch (e) {
    out.checks.kv = { error: String(e && e.message ? e.message : e) };
  }
  return out;
}

async function scoreRoute(url, env) {
  const dateStr = url.searchParams.get("date") || todayISO();
  const stored = await kvGet(env, KV_PRED + dateStr, "json");
  if (!stored || !Array.isArray(stored.matches)) return { error: "no_predictions", message: "No hay predicciones guardadas para " + dateStr + ". Se guardan al llamar a /api/today." };
  const date = new Date(dateStr + "T12:00:00Z");
  const cache = new Map();
  const results = [];
  let settled = 0, htSettled = 0, hitFt = 0, hitHt = 0, hitBoth = 0;
  let gSettled = 0, hitTotal = 0, hitHomeG = 0, hitAwayG = 0, hitOver = 0, overSettled = 0;
  for (const p of stored.matches) {
    if (!cache.has(p.league)) cache.set(p.league, await rowsForScoring(p.league, date, dateStr, env));
    const rows = cache.get(p.league);
    const hk = norm(p.homeCsv || p.home), ak = norm(p.awayCsv || p.away);
    if (!p.ftScore) { results.push({ home: p.home, away: p.away, league: p.league, status: "sin_pronostico" }); continue; }
    const candidates = rows.filter((r) => norm(r.home) === hk && norm(r.away) === ak);
    const row = pickRowForDate(candidates, dateStr);
    if (!row) { results.push({ home: p.home, away: p.away, league: p.league, status: "sin_resultado", reason: candidates.length ? "sin_resultado_para_esa_fecha" : "equipo_no_encontrado" }); continue; }
    settled++;
    const realFt = row.fthg + "-" + row.ftag;
    const realHt = row.hthg === null || row.htag === null ? null : row.hthg + "-" + row.htag;
    const okFt = p.ftScore === realFt;
    const okHt = realHt === null ? null : p.htScore === realHt;
    const okBoth = okHt === null ? null : (okFt && okHt);
    if (realHt !== null) htSettled++;
    if (okFt) hitFt++;
    if (okHt === true) hitHt++;
    if (okBoth === true) hitBoth++;
    const realTotal = row.fthg + row.ftag;
    const okTotal = p.totalGoalsPick == null ? null : p.totalGoalsPick === realTotal;
    const okHomeG = p.homeGoalsPick == null ? null : p.homeGoalsPick === row.fthg;
    const okAwayG = p.awayGoalsPick == null ? null : p.awayGoalsPick === row.ftag;
    const okOver = p.over25Probability == null ? null : ((p.over25Probability >= 50) === (realTotal >= 3));
    if (okTotal !== null) { gSettled++; if (okTotal) hitTotal++; if (okHomeG) hitHomeG++; if (okAwayG) hitAwayG++; }
    if (okOver !== null) { overSettled++; if (okOver) hitOver++; }
    results.push({
      home: p.home, away: p.away, league: p.league, matchDate: row.date,
      predHt: p.htScore, realHt, predFt: p.ftScore, realFt,
      modelScore: p.modelScore ?? null, marketScore: p.marketScore ?? null, marketSource: p.marketSource ?? null,
      jointProbability: p.jointProbability, confidence: p.confidence, ftProbability: p.ftProbability ?? null, ftConcentration: p.ftConcentration ?? null,
      htStatus: okHt === null ? "sin_datos" : (okHt ? "acertado" : "fallado"), ftStatus: okFt ? "acertado" : "fallado",
      okHt, okFt, okBoth,
      goals: {
        realTotal, predTotal: p.totalGoalsPick ?? null, okTotal,
        realHome: row.fthg, predHome: p.homeGoalsPick ?? null, okHome: okHomeG,
        realAway: row.ftag, predAway: p.awayGoalsPick ?? null, okAway: okAwayG,
        over25Probability: p.over25Probability ?? null, okOver25Side: okOver
      }
    });
  }
  const pct = (n) => (settled ? +(n * 100 / settled).toFixed(1) : 0);
  return {
    service: "MARCADOR ELITE", version: VERSION, date: dateStr, savedAt: stored.savedAt ?? null,
    total: stored.matches.length, settled, htSettled, hitFt, hitHt, hitBoth,
    pctFt: pct(hitFt), pctHt: htSettled ? +(hitHt * 100 / htSettled).toFixed(1) : 0, pctBoth: pct(hitBoth),
    goals: {
      settled: gSettled, hitTotal, hitHome: hitHomeG, hitAway: hitAwayG,
      pctTotal: gSettled ? +(hitTotal * 100 / gSettled).toFixed(1) : null,
      pctHome: gSettled ? +(hitHomeG * 100 / gSettled).toFixed(1) : null,
      pctAway: gSettled ? +(hitAwayG * 100 / gSettled).toFixed(1) : null,
      over25Settled: overSettled, hitOver25Side: hitOver,
      pctOver25Side: overSettled ? +(hitOver * 100 / overSettled).toFixed(1) : null,
      note: "Acierto del valor mas probable de goles. Referencias ORIENTATIVAS (de memoria, no medidas con tus datos): total exacto ~25-30%, goles de un equipo ~35-45%, lado over/under 2.5 ~55-60%. Mide con tus propios dias en /api/score."
    },
    note: "settled = partidos con resultado en el CSV. El descanso solo existe en ligas de /mmz4281/.",
    results
  };
}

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
      if (day && !day.error && day.total > 0 && day.settled === day.total) await kvPut(env, histKey, JSON.stringify(day), 2592e3);
    }
    if (!day || day.error) { byDay.push({ date: dateStr, status: "sin_datos" }); continue; }
    total += day.total || 0; settled += day.settled || 0; hitFt += day.hitFt || 0; hitHt += day.hitHt || 0; hitBoth += day.hitBoth || 0;
    byDay.push({ date: dateStr, total: day.total, settled: day.settled, hitFt: day.hitFt, hitHt: day.hitHt, hitBoth: day.hitBoth, pctFt: day.pctFt, pctHt: day.pctHt, pctBoth: day.pctBoth });
  }
  const pct = (n) => (settled ? +(n * 100 / settled).toFixed(1) : 0);
  return { service: "MARCADOR ELITE", version: VERSION, days: byDay.length, totals: { total, settled, hitFt, hitHt, hitBoth, pctFt: pct(hitFt), pctHt: pct(hitHt), pctBoth: pct(hitBoth) }, byDay };
}

async function calibrationRoute(url, env) {
  const list = await env.MARCADOR_KV.list({ prefix: KV_PRED, limit: 1e3 });
  const names = (list.keys || []).map((k) => k.name).sort();
  const edges = [0, 7, 9, 11, 14, 100];
  const buckets = [];
  for (let i = 0; i < edges.length - 1; i++) buckets.push({ lo: edges[i], hi: edges[i + 1], n: 0, hits: 0, sumP: 0, sumConc: 0, concN: 0 });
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
          b.n++; b.sumP += p; if (ok) b.hits++;
          if (r2.ftConcentration != null) { b.sumConc += r2.ftConcentration; b.concN++; }
          break;
        }
      }
    }
  }
  return {
    service: "MARCADOR ELITE", version: VERSION, days: names.length, settled, hits,
    hitRate: settled ? Number((hits * 100 / settled).toFixed(1)) : null,
    note: "Con menos de 200 partidos resueltos los tramos no son concluyentes.",
    buckets: buckets.map((b) => ({ range: b.lo + "-" + b.hi, matches: b.n, predicted: b.n ? Number((b.sumP / b.n).toFixed(1)) : null, actual: b.n ? Number((b.hits * 100 / b.n).toFixed(1)) : null, gap: b.n ? Number((b.hits * 100 / b.n - b.sumP / b.n).toFixed(1)) : null, meanConcentration: b.concN ? Number((b.sumConc / b.concN).toFixed(1)) : null }))
  };
}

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
    const count = (arr) => ({ picks: arr.length, htPicks: arr.filter((r) => r.okHt !== null).length, bothPicks: arr.filter((r) => r.okBoth !== null).length, hitFt: arr.filter((r) => r.okFt === true).length, hitHt: arr.filter((r) => r.okHt === true).length, hitBoth: arr.filter((r) => r.okBoth === true).length });
    const c = count(byConf), j = count(byJoint);
    for (const k of ["picks", "htPicks", "bothPicks", "hitFt", "hitHt", "hitBoth"]) { acc.conf[k] += c[k]; acc.joint[k] += j[k]; }
    byDay.push({ date: dateStr, settled: settled.length, confidence: c, jointProbability: j });
  }
  const pct = (h, p) => (p ? +(h * 100 / p).toFixed(1) : 0);
  return {
    service: "MARCADOR ELITE", version: VERSION, n, days: byDay.length,
    byConfidence: Object.assign({}, acc.conf, { pctFt: pct(acc.conf.hitFt, acc.conf.picks), pctHt: pct(acc.conf.hitHt, acc.conf.htPicks), pctBoth: pct(acc.conf.hitBoth, acc.conf.bothPicks) }),
    byJointProbability: Object.assign({}, acc.joint, { pctFt: pct(acc.joint.hitFt, acc.joint.picks), pctHt: pct(acc.joint.hitHt, acc.joint.htPicks), pctBoth: pct(acc.joint.hitBoth, acc.joint.bothPicks) }),
    byDay
  };
}

// --- [AGREGAR] comparación empírica de fuentes de marcador -------------------
// Con los datos ya guardados por toStoredMatch (modelScore / marketScore /
// marketSource), esta ruta compara, sobre partidos ya resueltos, cuál fuente
// acierta más marcadores exactos: el modelo propio, el lambda implícito del
// mercado 1X2, o el marcador exacto directo del mercado "correct score".
// Asume Premier League (E0); si activas más ligas en ENABLED_LEAGUES, habría
// que cargar el CSV de la liga correspondiente por partido.
async function sourceCompareRoute(url, env) {
  const list = await env.MARCADOR_KV.list({ prefix: KV_PRED, limit: 1e3 });
  const names = (list.keys || []).map((k) => k.name).sort();
  const acc = { model: { n: 0, hit: 0 }, market1x2: { n: 0, hit: 0 }, marketCs: { n: 0, hit: 0 } };
  const cache = new Map();
  for (const name of names) {
    const dateStr = name.slice(KV_PRED.length);
    const stored = await kvGet(env, name, "json");
    if (!stored || !Array.isArray(stored.matches)) continue;
    if (!cache.has(dateStr)) cache.set(dateStr, await loadLeague("E0", new Date(dateStr + "T12:00:00Z"), env));
    const rows = cache.get(dateStr);
    for (const p of stored.matches) {
      if (!p.modelScore && !p.marketScore) continue;
      const hk = norm(p.homeCsv || p.home), ak = norm(p.awayCsv || p.away);
      const candidates = rows.filter((r) => norm(r.home) === hk && norm(r.away) === ak);
      const row = pickRowForDate(candidates, dateStr);
      if (!row) continue;
      const realFt = row.fthg + "-" + row.ftag;
      if (p.modelScore) { acc.model.n++; if (p.modelScore === realFt) acc.model.hit++; }
      if (p.marketSource === "market_1x2" && p.marketScore) { acc.market1x2.n++; if (p.marketScore === realFt) acc.market1x2.hit++; }
      if (p.marketSource === "market_correct_score" && p.marketScore) { acc.marketCs.n++; if (p.marketScore === realFt) acc.marketCs.hit++; }
    }
  }
  const pct = (a) => (a.n ? Number((a.hit * 100 / a.n).toFixed(1)) : null);
  return {
    service: "MARCADOR ELITE", version: VERSION,
    note: "Compara, sobre partidos ya resueltos, que fuente acierta mas marcadores exactos. Necesitas varios dias de /api/today guardados (con ODDS_API_KEY activa) para que sea representativo. Por ahora cubre Premier League (E0).",
    model: { matches: acc.model.n, hits: acc.model.hit, pct: pct(acc.model) },
    market1x2: { matches: acc.market1x2.n, hits: acc.market1x2.hit, pct: pct(acc.market1x2) },
    marketCorrectScore: { matches: acc.marketCs.n, hits: acc.marketCs.hit, pct: pct(acc.marketCs) }
  };
}

// =============================================================================
// [AGREGAR] v6.3.0 — UEFA Champions League con filtro de ligas
//
// Idea: la Champions no tiene CSV en football-data, así que cada equipo se
// valora con DOS fuentes y se combinan de forma bayesiana:
//   1) COMPETICIÓN DOMÉSTICA: ataque/defensa relativos a la media de SU liga
//      (mismos datos y misma forma con decaimiento y tendencia que ya usa el
//      Worker), multiplicados por un factor de nivel de liga.
//   2) COMPETICIÓN ACTUAL: los partidos de Champions ya jugados esta temporada
//      (API-Football, 1 sola llamada cacheada 12 h). Se compara lo que el
//      modelo doméstico habría esperado con lo que de verdad pasó y se corrige
//      cada equipo con un prior de UCL_PRIOR_K partidos (poca muestra = poco
//      ajuste; más partidos = más peso a lo visto en Champions).
//   3) Una calibración global ajusta el nivel de goles de la competición.
//
// FILTRO: solo se muestran partidos donde juegue al menos un equipo de las
// ligas de UCL_FILTER_LEAGUES (por defecto E0, D1, SP1 = Premier, Bundesliga y
// La Liga). UCL_FILTER_MODE=both exige que lo sean los dos.
//
// SUPUESTOS A REVISAR: los factores de nivel de liga (UCL_LEAGUE_FACTOR) son
// valores iniciales puestos a mano (no medidos); se pueden cambiar con la
// variable UCL_LEAGUE_FACTORS, p. ej. "E0=1,SP1=1,D1=0.98". No se modela la
// vuelta de eliminatorias, prórroga ni sedes neutrales (final).
// =============================================================================

var UCL_API_ID = 2;
var UCL_DEFAULT_DOMESTIC = ["E0", "SP1", "D1", "I1", "F1", "P1", "N1"];
var UCL_LEAGUE_FACTOR = { E0: 1.0, SP1: 1.0, D1: 0.98, I1: 0.97, F1: 0.93, P1: 0.9, N1: 0.88 };
var UCL_DEFAULT_FACTOR = 0.85;
var UCL_PRIOR_K = 4;
var UCL_AVG_K = 24;
var UCL_GLOBAL_K = 30;
var UCL_AVG_HOME = 1.55;
var UCL_AVG_AWAY = 1.2;
var UCL_MIN_DOMESTIC = 3;

function csvList(v, def) {
  const a = String(v || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  return a.length ? a : def;
}
function uclFilterCodes(env) { return csvList(env.UCL_FILTER_LEAGUES, ["E0", "D1", "SP1"]); }
function uclFilterMode(env) { return String(env.UCL_FILTER_MODE || "any").toLowerCase() === "both" ? "both" : "any"; }
function uclDomesticCodes(env) { return csvList(env.UCL_DOMESTIC_LEAGUES, UCL_DEFAULT_DOMESTIC); }
function uclFactor(code, env) {
  if (!code) return UCL_DEFAULT_FACTOR;
  for (const part of String(env.UCL_LEAGUE_FACTORS || "").split(",")) {
    const kv = part.split("=");
    if (kv.length === 2 && kv[0].trim().toUpperCase() === code && Number(kv[1]) > 0) return Number(kv[1]);
  }
  return UCL_LEAGUE_FACTOR[code] !== undefined ? UCL_LEAGUE_FACTOR[code] : UCL_DEFAULT_FACTOR;
}
function uclSeason(date) {
  const y = date.getUTCFullYear();
  return date.getUTCMonth() + 1 >= 7 ? y : y - 1;
}

function uclRowsFromFixtures(resp) {
  const rows = [];
  for (const f of resp || []) {
    const sc = f.score || {};
    const ft = sc.fulltime && sc.fulltime.home != null && sc.fulltime.away != null ? sc.fulltime : f.goals;
    if (!ft || ft.home == null || ft.away == null) continue;
    const ht = sc.halftime || {};
    rows.push({
      date: String((f.fixture && f.fixture.date) || "").slice(0, 10),
      home: resolveTeam((f.teams && f.teams.home && f.teams.home.name) || ""),
      away: resolveTeam((f.teams && f.teams.away && f.teams.away.name) || ""),
      fthg: Number(ft.home), ftag: Number(ft.away),
      hthg: ht.home != null ? Number(ht.home) : null, htag: ht.away != null ? Number(ht.away) : null,
      hxg: null, axg: null, ucl: true
    });
  }
  return rows.filter((r) => r.home && r.away && Number.isFinite(r.fthg) && Number.isFinite(r.ftag));
}

// Resultados de la Champions de la temporada (1 llamada, cacheada por apiGet).
async function loadUclRows(date, env) {
  try {
    const resp = await apiGet("/fixtures?league=" + UCL_API_ID + "&season=" + uclSeason(date) + "&status=FT-AET-PEN", env);
    return { rows: uclRowsFromFixtures(resp), ok: true };
  } catch (err) {
    return { rows: [], ok: false, error: String(err && err.message ? err.message : err).slice(0, 160) };
  }
}

// Resultados de UN día (para /api/score): caché corta para no quedarse con datos previos al partido.
async function loadUclDayRows(date, dateStr, env) {
  try {
    const resp = await apiGet("/fixtures?league=" + UCL_API_ID + "&season=" + uclSeason(date) + "&date=" + dateStr, env, 3600);
    return uclRowsFromFixtures(resp.filter((f) => ["FT", "AET", "PEN"].includes(f.fixture && f.fixture.status && f.fixture.status.short)));
  } catch (_) {
    return [];
  }
}

async function rowsForScoring(leagueCode, date, dateStr, env) {
  if (leagueCode === "UCL") return loadUclDayRows(date, dateStr, env);
  return loadLeague(leagueCode === "FA" || leagueCode === "EFLC" ? "E0" : leagueCode, date, env);
}

function makeUclContext(env, date, dateStr) {
  const ctx = { dateStr, leagueRows: new Map(), clP: null, sets: new WeakMap(), domCache: new Map() };
  ctx.rows = async (code) => {
    if (!ctx.leagueRows.has(code)) {
      let r = [];
      try { r = await loadLeague(code, date, env); } catch (_) { r = []; }
      ctx.leagueRows.set(code, r);
    }
    return ctx.leagueRows.get(code);
  };
  ctx.hasTeam = (rows, name) => {
    let s = ctx.sets.get(rows);
    if (!s) {
      s = new Set();
      for (const r of rows) { s.add(norm(r.home)); s.add(norm(r.away)); }
      ctx.sets.set(rows, s);
    }
    return s.has(norm(name));
  };
  // Coincidencia EXACTA tras norm()+alias (sin búsqueda difusa: evita que "Union Saint-Gilloise" caiga en "Union Berlin").
  ctx.leagueOf = async (name, codes) => {
    for (const c of codes) {
      const rows = await ctx.rows(c);
      if (rows.length && ctx.hasTeam(rows, name)) return c;
    }
    return null;
  };
  ctx.cl = () => { if (!ctx.clP) ctx.clP = loadUclRows(date, env); return ctx.clP; };
  ctx.dom = async (name) => {
    const key = norm(name);
    if (ctx.domCache.has(key)) return ctx.domCache.get(key);
    const code = await ctx.leagueOf(name, uclDomesticCodes(env));
    const d = code ? uclDomestic(await ctx.rows(code), name, dateStr, code, env) : uclUnknown(env);
    ctx.domCache.set(key, d);
    return d;
  };
  return ctx;
}

function uclUnknown(env) {
  const f = uclFactor(null, env);
  return { att: f, def: 1 / f, n: 0, code: null, factor: f, source: "unknown" };
}

// Ataque/defensa relativos a la media de la liga del equipo (todas sus jornadas, local+visitante).
function uclDomestic(rows, name, dateStr, code, env) {
  const f = uclFactor(code, env);
  const avg = leagueAverage(rows, dateStr);
  const per = (avg.home + avg.away) / 2;
  const F = teamForm(rows, name, dateStr, FORM_MATCHES);
  if (!per || !F.allPlayed || F.allPlayed < UCL_MIN_DOMESTIC) {
    return { att: f, def: 1 / f, n: F.allPlayed || 0, code, factor: f, source: "league_prior" };
  }
  const Hs = teamForm(rows, name, dateStr, TREND_MATCHES);
  const attRaw = (F.allFor / per) * trendFactor(Hs.allPlayed, Hs.allFor, F.allFor);
  const defRaw = (F.allAgainst / per) * trendFactor(Hs.allPlayed, Hs.allAgainst, F.allAgainst);
  const w = F.allPlayed / (F.allPlayed + SHRINK_TEAM_K);
  const att = w * attRaw + (1 - w);
  const def = w * defRaw + (1 - w);
  return { att: att * f, def: def / f, n: F.allPlayed, code, factor: f, source: "domestic" };
}

async function uclAnalysis(f, ctx, env, opts) {
  const home = resolveTeam((f.teams && f.teams.home && f.teams.home.name) || "");
  const away = resolveTeam((f.teams && f.teams.away && f.teams.away.name) || "");
  const filterCodes = uclFilterCodes(env), mode = uclFilterMode(env);
  const hF = await ctx.leagueOf(home, filterCodes);
  const aF = await ctx.leagueOf(away, filterCodes);
  const pass = mode === "both" ? Boolean(hF && aF) : Boolean(hF || aF);
  if (opts && opts.filter && !pass) return { skip: true, reason: "fuera_del_filtro" };

  const cl = await ctx.cl();
  const dateStr = ctx.dateStr;
  const pool = cl.rows.filter((r) => r.date && r.date < dateStr);
  const names = new Set([home, away]);
  for (const r of pool) { names.add(r.home); names.add(r.away); }
  const domMap = new Map();
  for (const n of names) domMap.set(norm(n), await ctx.dom(n));

  // nivel medio de goles de la competición (con prior hacia valores típicos)
  let sh = 0, sa = 0;
  for (const r of pool) { sh += r.fthg; sa += r.ftag; }
  const N = pool.length, wAvg = N / (N + UCL_AVG_K);
  const avg = {
    home: wAvg * (N ? sh / N : UCL_AVG_HOME) + (1 - wAvg) * UCL_AVG_HOME,
    away: wAvg * (N ? sa / N : UCL_AVG_AWAY) + (1 - wAvg) * UCL_AVG_AWAY
  };
  const lamDom = (hd, ad) => ({ home: avg.home * hd.att * ad.def, away: avg.away * ad.att * hd.def });
  const clampL = (v) => Math.max(0.15, Math.min(4.5, v));
  const clampF = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // calibración global: ¿el modelo doméstico acierta el nivel de goles en Champions?
  let obs = 0, exp = 0;
  for (const r of pool) {
    const l = lamDom(domMap.get(norm(r.home)), domMap.get(norm(r.away)));
    exp += l.home + l.away; obs += r.fthg + r.ftag;
  }
  const lamBar = N ? exp / N : 0;
  const cal = N ? clampF((obs + UCL_GLOBAL_K * lamBar) / (exp + UCL_GLOBAL_K * lamBar), 0.8, 1.25) : 1;

  // forma en la competición actual: observado vs esperado, con prior de UCL_PRIOR_K partidos
  const teamFactors = (name) => {
    const key = norm(name);
    let n = 0, Of = 0, Ef = 0, Oa = 0, Ea = 0;
    for (const r of pool) {
      const isH = norm(r.home) === key, isA = norm(r.away) === key;
      if (!isH && !isA) continue;
      const l = lamDom(domMap.get(norm(r.home)), domMap.get(norm(r.away)));
      n++;
      if (isH) { Ef += cal * l.home; Ea += cal * l.away; Of += r.fthg; Oa += r.ftag; }
      else { Ef += cal * l.away; Ea += cal * l.home; Of += r.ftag; Oa += r.fthg; }
    }
    if (!n) return { n: 0, att: 1, def: 1, gf: null, ga: null };
    const mf = Ef / n, ma = Ea / n;
    return {
      n, att: clampF((Of + UCL_PRIOR_K * mf) / (Ef + UCL_PRIOR_K * mf), 0.6, 1.6),
      def: clampF((Oa + UCL_PRIOR_K * ma) / (Ea + UCL_PRIOR_K * ma), 0.6, 1.6),
      gf: Number((Of / n).toFixed(2)), ga: Number((Oa / n).toFixed(2))
    };
  };
  const hd = domMap.get(norm(home)), ad = domMap.get(norm(away));
  const hf = teamFactors(home), af = teamFactors(away);
  const lh = clampL(cal * avg.home * hd.att * hf.att * ad.def * af.def);
  const la = clampL(cal * avg.away * ad.att * af.att * hd.def * hf.def);
  const base = { home: clampL(avg.home * hd.att * ad.def), away: clampL(avg.away * ad.att * hd.def) };
  const rho = rhoFor("UCL", pool, avg.home, avg.away, dateStr);
  const r2 = (v) => Number(Number(v).toFixed(2));
  const side = (d, t) => ({
    league: d.code, factor: d.factor, domesticPlayed: d.n, domesticSource: d.source,
    attack: r2(d.att), defence: r2(d.def), uclPlayed: t.n, uclGoalsFor: t.gf, uclGoalsAgainst: t.ga,
    uclAttackAdj: r2(t.att), uclDefenceAdj: r2(t.def)
  });
  const sample = Math.min(hd.n + hf.n, ad.n + af.n);
  const analysis = assemble(lh, la, rho, null, {
    lambdaSource: "ucl_domestic+ucl_form",
    inputs: {
      ucl: true, avgHome: avg.home, avgAway: avg.away,
      uclSummary: { uclMatchesUsed: N, calibration: r2(cal), avgHome: r2(avg.home), avgAway: r2(avg.away), home: side(hd, hf), away: side(ad, af) }
    },
    base, adjusted: null, sample
  });
  analysis.ucl = {
    homeLeague: hd.code, awayLeague: ad.code, filter: filterCodes, mode, passedFilter: pass,
    formSource: cl.ok ? (N ? "ucl_results" : "no_ucl_matches_yet") : "unavailable", formError: cl.ok ? null : cl.error
  };
  return { analysis };
}

function pushUclLines(lines, a) {
  const s = a.inputs.uclSummary;
  const one = (label, x) => label + " (" + (x.league || "liga no encontrada") + "): ataque " + x.attack + "x y defensa " + x.defence + "x respecto a la media de su liga (ya con factor de nivel " + x.factor + ")"
    + (x.uclPlayed ? "; en Champions lleva " + x.uclPlayed + " partidos, marca " + x.uclGoalsFor + " y encaja " + x.uclGoalsAgainst + " por partido (ajuste x" + x.uclAttackAdj + " ataque, x" + x.uclDefenceAdj + " defensa)." : "; aun sin partidos de Champions esta temporada.");
  lines.push(one("Local", s.home));
  lines.push(one("Visitante", s.away));
  lines.push("Media de la Champions: " + s.avgHome + " goles del local y " + s.avgAway + " del visitante (" + s.uclMatchesUsed + " partidos usados; calibracion x" + s.calibration + "). Fuente del ajuste: " + a.lambdaSource + ".");
}

// --- entrada del Worker -------------------------------------------------------

var worker_default = {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(todayRoute(new URL("https://local/api/today"), env));
    ctx.waitUntil(harvestTick(env));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" } });
    }
    try {
      switch (url.pathname.replace(/\/+$/, "") || "/") {
        case "/":
          return json({
            service: "MARCADOR ELITE", version: VERSION,
            endpoints: [
              "/health", "/api/leagues", "/api/today?date=YYYY-MM-DD&source=model|market",
              "/api/predict?fixture=<id>", "/api/score?date=YYYY-MM-DD", "/api/history",
              "/api/compare?n=5", "/api/sourcecompare", "/api/calibration", "/api/diag"
            ]
          });
        case "/health":
          return json({ ok: true, service: "MARCADOR ELITE", version: VERSION, time: new Date().toISOString() });
        case "/api/leagues":
          return json(await leaguesRoute());
        case "/api/today":
          return json(await todayRoute(url, env));
        case "/api/predict":
          return json(await predictRoute(url, env));
        case "/api/score":
          return json(await scoreRoute(url, env));
        case "/api/history":
          return json(await historyRoute(url, env));
        case "/api/compare":
          return json(await compareRoute(url, env));
        case "/api/sourcecompare":
          return json(await sourceCompareRoute(url, env));
        case "/api/diag":
          return json(await diagRoute(url, env));
        case "/api/oddsdiag":
          return json(await oddsDiagRoute(url, env));
        case "/api/scoreodds":
          return json(await scoreOddsRoute(url, env));
        case "/api/harvestxg":
          return json(await harvestXgRoute(url, env));
        case "/api/pitchtest":
          return json(await pitchTestRoute(url, env));
        case "/api/loadcsv":
          return json(await loadCsvRoute(url, env));
        case "/api/calibration":
          return json(await calibrationRoute(url, env));
        default:
          return json({ error: "not_found", path: url.pathname }, 404);
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const cdMatch = /^COOLDOWN:(\d+)/.exec(msg);
      if (cdMatch) {
        const secs = Number(cdMatch[1]);
        return json({ error: "rate_limited", message: "API-Football esta limitando las peticiones. Reintenta en " + secs + " s.", retryAfter: secs, raw: msg }, 429);
      }
      const daily = /LIMITE_DIARIO/.test(msg);
      const rate = /rateLimit|Too many requests|per minute/i.test(msg);
      return json({
        error: daily ? "daily_limit" : (rate ? "rate_limited" : "internal"),
        message: daily ? "Limite diario de " + DAILY_LIMIT + " consultas alcanzado. Vuelve manana o mira /api/diag." : (rate ? "API-Football ha rechazado la peticion por limite de peticiones. Espera un minuto y reintenta." : msg),
        raw: msg
      }, daily || rate ? 429 : 500);
    }
  }
};

export default worker_default;
