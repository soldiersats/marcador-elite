package com.marcadorelite.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * MARCADOR ELITE - cliente Android del Worker 5.3 KV.
 *
 *   GET /api/today           -> dia de hoy en Europe/Berlin, servido desde KV si ya existe
 *   GET /api/today?fresh=1   -> fuerza recalculo (gasta 1 de las 5 llamadas diarias)
 *
 * La URL NUNCA se escribe aqui: sale de BuildConfig.WORKER_BASE_URL, que se rellena
 * al compilar con el secret WORKER_BASE_URL de GitHub Actions.
 */
public class MainActivity extends Activity {

    private static final String WORKER_VERSION_ESPERADA = "5.3 KV";

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");

    private TextView output;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        output = new TextView(this);
        output.setTextSize(14f);
        output.setPadding(32, 32, 32, 32);
        output.setText("Worker: " + baseUrl + "\n\nPulsa Cargar partidos.");

        Button load = new Button(this);
        load.setText("Cargar partidos");
        load.setOnClickListener(v -> load(false));

        Button fresh = new Button(this);
        fresh.setText("Forzar actualizacion (gasta cuota)");
        fresh.setOnClickListener(v -> load(true));

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.addView(load);
        layout.addView(fresh);
        layout.addView(output);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(layout);
        setContentView(scroll);
    }

    /**
     * Sin ?date=: el Worker calcula el dia con su propia zona horaria (Europe/Berlin).
     * Si mandaramos la fecha del movil, un telefono en otro huso pediria el dia equivocado.
     */
    private void load(final boolean fresh) {
        final String url = baseUrl + "/api/today" + (fresh ? "?fresh=1" : "");

        output.setText("Consultando " + url + " ...");

        new Thread(() -> {
            String text;
            try {
                text = httpGet(url);
            } catch (Exception e) {
                text = "ERROR DE RED: " + e.getClass().getSimpleName() + ": " + e.getMessage()
                        + "\n\nURL: " + url
                        + "\n\nComprueba que el movil tiene internet y que el Worker responde en "
                        + baseUrl + "/health";
            }
            final String result = text;
            runOnUiThread(() -> output.setText(result));
        }).start();
    }

    private String httpGet(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setRequestProperty("Accept", "application/json");

        int code = conn.getResponseCode();
        InputStream stream = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
        String body = readAll(stream);
        conn.disconnect();

        if (code < 200 || code >= 300) {
            return describeError(code, body);
        }
        return pretty(body);
    }

    private String describeError(int code, String body) {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP ").append(code).append("\n\n");

        boolean parsed = false;
        try {
            JSONObject err = new JSONObject(body);
            String error = err.optString("error");
            String message = err.optString("message");
            String raw = err.optString("raw");

            if (!error.isEmpty()) {
                sb.append("error: ").append(error).append('\n');
                parsed = true;
            }
            if (!message.isEmpty()) {
                sb.append("message: ").append(message).append('\n');
                parsed = true;
            }
            if (err.has("retryAfter")) {
                sb.append("reintenta en: ").append(err.optInt("retryAfter")).append(" s\n");
                parsed = true;
            }
            if (!raw.isEmpty()) {
                sb.append("raw: ").append(raw).append('\n');
                parsed = true;
            }
        } catch (Exception ignored) {
            // El cuerpo no era JSON: se muestra tal cual.
        }

        if (!parsed) sb.append(body);

        if (code == 429) {
            sb.append("\nEl Worker permite 5 llamadas diarias a API-Football. ")
              .append("Abre ").append(baseUrl).append("/api/diag en el navegador para ver el contador.");
        }
        return sb.toString();
    }

    private String pretty(String body) throws Exception {
        JSONObject root = new JSONObject(body);

        String version = root.optString("version");

        StringBuilder sb = new StringBuilder();
        sb.append("version: ").append(version);
        if (!WORKER_VERSION_ESPERADA.equals(version)) {
            sb.append("   (se esperaba ").append(WORKER_VERSION_ESPERADA).append(")");
        }
        sb.append('\n');
        sb.append("servedFrom: ").append(root.optString("servedFrom")).append('\n');
        sb.append("date: ").append(root.optString("date"))
          .append("  (").append(root.optString("timezone")).append(")\n");
        sb.append("matchesFound: ").append(root.optInt("matchesFound")).append('\n');
        sb.append("matchesSelected: ").append(root.optInt("matchesSelected")).append('\n');

        String cachedAt = root.optString("cachedAt");
        if (!cachedAt.isEmpty()) sb.append("cachedAt: ").append(cachedAt).append('\n');
        sb.append('\n');

        JSONArray matches = root.optJSONArray("matches");
        if (matches == null || matches.length() == 0) {
            sb.append("Sin partidos para hoy en las ligas cubiertas.");
            return sb.toString();
        }

        for (int i = 0; i < matches.length(); i++) {
            JSONObject m = matches.getJSONObject(i);

            sb.append(i + 1).append(". ")
              .append(m.optString("home")).append(" vs ").append(m.optString("away")).append('\n');
            sb.append("   ").append(m.optString("leagueName"))
              .append(" (").append(m.optString("country")).append(")\n");

            String kickoff = m.optString("kickoff");
            if (!kickoff.isEmpty()) {
                sb.append("   Hora: ").append(localTime(kickoff))
                  .append("   estado: ").append(m.optString("status", "-")).append('\n');
            }

            sb.append("   Marcador probable: ").append(m.optString("ftScore", "-"))
              .append("  (").append(m.optDouble("ftProbability", 0.0)).append("%)\n");

            String ht = m.optString("htScore");
            if (!ht.isEmpty()) {
                sb.append("   Descanso: ").append(ht)
                  .append("  (").append(m.optDouble("htProbability", 0.0)).append("%)\n");
            }

            // probHome/probDraw/probAway llegan como fraccion 0..1;
            // ftProbability y confidence ya vienen multiplicados por 100 en el Worker.
            sb.append("   1X2: ").append(pct(m.optDouble("probHome", 0.0)))
              .append(" / ").append(pct(m.optDouble("probDraw", 0.0)))
              .append(" / ").append(pct(m.optDouble("probAway", 0.0))).append('\n');

            sb.append("   confianza: ").append(m.optDouble("confidence", 0.0)).append("%\n\n");
        }
        return sb.toString();
    }

    private String localTime(String iso) {
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US);
            Date d = in.parse(iso);
            if (d == null) return iso;
            SimpleDateFormat out = new SimpleDateFormat("dd/MM HH:mm", Locale.getDefault());
            out.setTimeZone(TimeZone.getDefault());
            return out.format(d);
        } catch (Exception e) {
            return iso;
        }
    }

    private String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        BufferedReader reader = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line).append('\n');
        }
        reader.close();
        return sb.toString();
    }

    private String pct(double v) {
        return String.format(Locale.US, "%.1f%%", v * 100);
    }
}
