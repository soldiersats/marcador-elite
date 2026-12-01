# Marcador Élite

## Worker

**Nombre:** `exact-score-ai-api`
**URL:** `https://exact-score-ai-api.marcador-elite.workers.dev`
**Versión:** `5.0 CSV`

### Rutas

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado y versión |
| GET | `/api/leagues` | Las 38 divisiones cubiertas |
| GET | `/api/today?date=YYYY-MM-DD` | Partidos del día con probabilidades |
| GET | `/api/predict?fixture=<id>` | Análisis de un partido |

### Ejemplo de `/api/today`

```json
{
  "service": "MARCADOR ÉLITE",
  "version": "5.0 CSV",
  "date": "2026-11-30",
  "timezone": "Europe/Berlin",
  "matchesFound": 179,
  "matchesSelected": 3,
  "note": "Solo se listan partidos de ligas cubiertas por football-data.co.uk.",
  "matches": [
    {
      "id": 1234567,
      "league": "E0",
      "leagueName": "Premier League",
      "country": "England",
      "kickoff": "2026-11-30T20:00:00+00:00",
      "status": "NS",
      "home": "Arsenal",
      "away": "Chelsea",
      "homeCsv": "Arsenal",
      "awayCsv": "Chelsea",
      "hasStats": true,
      "lambdaHome": 1.62,
      "lambdaAway": 1.08,
      "probHome": 0.4812,
      "probDraw": 0.2611,
      "probAway": 0.2577,
      "topFt": [
        { "ft": "1-0", "p": 0.0931 },
        { "ft": "2-1", "p": 0.0812 }
      ],
      "topHtFt": [
        { "ht": "1-0", "ft": "2-1", "p": 0.0431 },
        { "ht": "0-0", "ft": "1-0", "p": 0.0398 }
      ]
    }
  ]
}
