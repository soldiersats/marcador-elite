# Marcador Elite — Worker 5.3 KV

Sustituye `worker/worker.js` de tu repositorio por el de esta carpeta.
Es exactamente el codigo desplegado ahora mismo en el Worker `bet-king`.

## Que cambia respecto a la 5.0 del repo

| | 5.0 (repo) | 5.3 KV (esta) |
|---|---|---|
| Cache de respuesta | `caches.default` | KV (`resp:`) |
| Limite diario | 10 sin contador funcional | 5 reales, contador en KV |
| Enfriamiento por rateLimit | no | 60 s en KV (`cooldown:api`) |
| `/api/diag` | no existe | si (no consume cuota) |
| Errores | mensaje generico | campo `raw` con el error literal |

## Rutas

| Ruta | Devuelve |
|---|---|
| `/health` | `{ ok: true, version }` |
| `/api/leagues` | divisiones cubiertas |
| `/api/today?date=YYYY-MM-DD[&fresh=1]` | partidos del dia con probabilidades |
| `/api/predict?fixture=<id>` | analisis de un partido |
| `/api/diag[?reset=1]` | estado de cuota, contador, KV y enfriamiento |

## Secretos y bindings (ya configurados en Cloudflare)

- `APISPORTS_KEY` → secreto del Worker `bet-king`
- `MARCADOR_KV` → namespace `marcador-elite-cache` (`2ecb467dd3d040638f6ff7e17f42c448`)

## Desplegar

El workflow de GitHub **no** despliega el Worker (no tiene paso `wrangler deploy`),
asi que sincronizar el repo no toca lo que esta corriendo. El Worker se despliega
desde Cloudflare → Workers & Pages → `bet-king` → Edit code → Deploy.
