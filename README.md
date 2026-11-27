# EXACT SCORE AI — Android MVP

This starter project includes an Android app, a Cloudflare Worker backend, and a GitHub Actions APK build workflow.

## Important
This is a prototype, not a finished production betting product. HT and FT probabilities are estimates from a simple Poisson model using home/away goals-for and goals-against averages. They are not guarantees and have not been validated through backtesting.

## A. Configure the statistics source
1. Create a Cloudflare account and a Worker.
2. Deploy `worker/worker.js` as the Worker script.
3. In Worker Settings > Variables and Secrets, create secret `APISPORTS_KEY` with your API-Football key.
4. Note the Worker URL, e.g. `https://your-worker.your-subdomain.workers.dev`.
5. Test `https://YOUR-WORKER/health` in your phone browser. It should return `{"ok":true,...}`.

The Worker fetches not-started fixtures for the current UTC date, requests team statistics for up to 10 fixtures, calculates HT/FT exact-score probabilities, and returns the top 10. This can use up to 21 API-Football requests per refresh. Avoid repeatedly refreshing on the free quota.

## B. Upload this project to GitHub
Create a repository, upload all files preserving folders, and commit to `main`.

In repository Settings > Secrets and variables > Actions, add repository secret:
- `WORKER_BASE_URL` = your full Cloudflare Worker URL.

Do NOT put your API-Football key in GitHub, Android source, or chat. It belongs only in Cloudflare Worker secret `APISPORTS_KEY`.

## C. Build the APK
Open GitHub > Actions > Build Android APK > Run workflow. When complete, download artifact `exact-score-ai-debug-apk`, extract it, and install `app-debug.apk` on Android. Allow installs from your browser/file manager if Android asks.

## Limitations
- Current prototype checks fixtures for the current UTC date.
- API plan coverage and quotas apply.
- If a league/team has no usable home/away averages, that match is skipped.
- Model does not yet incorporate injuries, lineups, weather, odds, or opponent-strength adjustment.
- Probabilities need historical backtesting and calibration before being relied upon.
