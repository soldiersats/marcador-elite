````markdown
# MARCADOR ÉLITE — Worker v6.4.1

Worker de estadísticas y predicciones de fútbol, más la app Android que lo consume.

- **Estadísticas:** CSV públicos de [football-data.co.uk](https://www.football-data.co.uk) — sin clave, sin cuota.
- **Calendario y cuotas:** [API-Football](https://www.api-football.com) — presupuesto de **5 llamadas/día** (`DAILY_LIMIT`).
- **Modelo:** Poisson bivariado con ajuste ataque/defensa por local/visitante, `MAX_GOALS = 7`, reparto del 45 % para el descanso cuando no hay datos de 1T.

Despliegue actual: `https://bet-king.marcador-elite.workers.dev` · `compatibility_date` 2026-11-27 · cron `0 6 * * *`.

---

## Novedades de la 6.4.1 — protección anti-429

El límite de API-Football que rompía la app era el **por minuto**, no el diario. La 6.4.1 añade tres mecanismos en `apiGet`:

| Mecanismo | Clave KV | Efecto |
|---|---|---|
| Candado por ruta | `lock:api:<path>` (30 s) | Solo una petición en vuelo por endpoint; las demás esperan y leen la caché |
| Respaldo *stale* | `stale:api:<path>` (7 días) | Ante 429, cooldown o límite diario se sirve la última respuesta buena en vez de un error |
| Cooldown global | `cooldown:api` (60 s) | Tras un 429 no se vuelve a llamar a la API durante un minuto |

El contador diario **no se incrementa** en llamadas fallidas.

> KV es *eventualmente consistente*: dos peticiones en regiones distintas pueden adquirir el candado a la vez. Reduce la ráfaga en más del 90 %, pero no es un mutex estricto. Para exclusión perfecta haría falta un Durable Object.

---

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/` | Índice de endpoints |
| GET | `/health` | Health check |
| GET | `/api/diag` | Diagnóstico: bindings, config, cooldown, contador y claves KV. Añade `?api=1` para probar API-Football (gasta 1 llamada) |
| GET | `/api/leagues` | Ligas cubiertas |
| GET | `/api/today?date=YYYY-MM-DD` | Partidos del día con análisis |
| GET | `/api/predict?fixture=<id>` | Análisis de un partido concreto |
| GET | `/api/history` | Histórico de aciertos por día |
| GET | `/api/score?date=YYYY-MM-DD` | Resultados reales de un día |
| GET | `/api/compare` | Comparativa de fuentes de marcador |
| GET | `/api/sourcecompare` | Comparativa modelo vs mercado |
| GET | `/api/scoreodds` | Cuotas del mercado de marcador exacto |
| GET | `/api/oddsdiag` | Diagnóstico de cuotas |
| GET | `/api/calibration` | Calibración del modelo |
| GET | `/api/harvestxg` | Recolección de xG |
| GET | `/api/loadcsv` | Fuerza la recarga de un CSV |
| GET | `/api/pitchtest` | Prueba de conexión con PitchAPI |

---

## Claves en KV (`MARCADOR_KV`)

| Prefijo | Uso | TTL |
|---|---|---|
| `counter:YYYY-MM-DD` | Contador diario de API-Football | 2 días |
| `api:<path>` | Respuestas de API-Football | 43 200 s |
| `stale:api:<path>` | Respaldo de esas respuestas | 7 días |
| `lock:api:<path>` | Candado de concurrencia | 30 s |
| `cooldown:api` | Bloqueo tras un 429 | 60 s |
| `csv:<url>` | CSV de football-data.co.uk | 43 200 s |
| `resp:<version>:today:<fecha>` | Respuesta completa de `/api/today` | corto |
| `pred:`, `hist:`, `xg:`, `xgday:`, `harvest:`, `cs2:`, `csht:`, `odds3:` | Cachés internas del modelo y del mercado | variable |

---

## Configuración del Worker

Bindings y secretos que debe tener el script:

| Nombre | Tipo | Valor |
|---|---|---|
| `MARCADOR_KV` | KV namespace | `2ecb467dd3d040638f6ff7e17f42c448` |
| `ANTHROPIC_BASE_URL` | Texto plano | `sk-gateway-key` |
| `APISPORTS_KEY` | Secreto | clave de API-Football |
| `ODDS_API_KEY` | Secreto | clave de The Odds API |
| `PITCHAPI_KEY` | Secreto | clave de PitchAPI |

Constantes relevantes: `DAILY_LIMIT = 5`, `FIXTURE_TTL = 43200`, `COOLDOWN_SECONDS = 60`, `MAX_GOALS = 7`, `TOP_SCORE_ODDS = 5`, `MIN_PICK_SAMPLE = 3`.

**Importante:** las variables de texto plano y los bindings se definen en el `wrangler.toml` del repo. Si añades una en el dashboard y no está en el archivo, el siguiente despliegue la borra. Los secretos, en cambio, se conservan entre despliegues.

```toml
name = "bet-king"
main = "worker/worker.js"
compatibility_date = "2026-11-27"

[vars]
ANTHROPIC_BASE_URL = "sk-gateway-key"

[[kv_namespaces]]
binding = "MARCADOR_KV"
id = "2ecb467dd3d040638f6ff7e17f42c448"
```

---

## Despliegue

### Desde GitHub (Workers Builds)

Repo `soldiersats/marcador-elite`, rama `main`, *root directory* `/`, comando `npx wrangler deploy`, sin build command.

Cada push a `main` dispara un build. Si falla:

- `The build token ... has been deleted or rolled` → regenerar el build token en **Settings → Builds**.
- `The entry-point file at "..." was not found` → la ruta de `main` en `wrangler.toml` no coincide con la del repo.
- `Authentication error [code: 10000]` → falta o caducó el token de API.

### Manual

```bash
wrangler kv namespace create MARCADOR_KV   # copia el id en wrangler.toml
wrangler secret put APISPORTS_KEY
wrangler secret put ODDS_API_KEY
wrangler secret put PITCHAPI_KEY
wrangler deploy
```

---

## Observabilidad

Workers Logs está activado al 100 % de muestreo (`observability.enabled = true`, `head_sampling_rate = 1`, `invocation_logs = true`). Cada petición queda registrada con su `console.log`, estado y errores, sin datos históricos previos a la activación.

---

## App Android

`MainActivity.java` — una sola pantalla, sin librerías de UI externas (solo Android + `org.json`).

- Sin botón «Cargar»: los partidos se piden solos al abrir.
- Menú lateral con *Partidos de hoy*, *Resultados*, *Actualizar* y *Tema claro/oscuro*.
- Partidos agrupados por competición; equipos a la izquierda, columnas HT y FT a la derecha.
- Al tocar un partido se abre el análisis con las tres alternativas más probables, cuotas justas, cuotas de casa y valor esperado.
- Escudos descargados en un pool de 4 hilos con `LruCache` de 120 entradas.

La URL del Worker entra por `BuildConfig.WORKER_BASE_URL`, generado desde la variable de entorno `WORKER_BASE_URL` (secret del workflow). En local cae por defecto en `https://bet-king.marcador-elite.workers.dev`.

### Correcciones aplicadas

- **OkHttp en uso real.** `httpGet` y `loadLogo` ya no usan `HttpURLConnection`: hay un `OkHttpClient` único con un `Dns` que filtra a IPv4 (con caída al listado completo si no hay ninguna). Esto es lo que evita el `Connection reset` con IPv6 de operador roto.
- **Filas 1/X/2 condicionales.** El Worker solo publica `ft` y `ht` en `fairOdds`, `bookOdds` y `ev`, así que esas filas se pintan únicamente si las claves existen (`hasAny`). En la tarjeta, la línea de cuotas cae a `FT`/`HT` cuando no hay 1X2.
- **429 tratado como tal.** `httpGet` lanza `HttpError` con el código y el `retryAfter` que envía el Worker; la pantalla de error muestra el mensaje del servidor y deja «Reintentar» bloqueado con cuenta atrás durante esos segundos.
- **Otros ajustes:** `drawerOpen` se reinicia al reconstruir la UI, `logoPool` y el pool de OkHttp se cierran en `onDestroy`, y tocar un partido sin `explain` avisa con un toast en vez de no hacer nada.
````
