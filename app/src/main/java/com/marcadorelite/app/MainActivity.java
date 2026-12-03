package com.marcadorelite.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;

import okhttp3.Dns;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

public class MainActivity extends Activity {

    private static final String UA =
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");
    private TextView out;

    private final OkHttpClient client = new OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .dns(hostname -> {
            List<InetAddress> all = Dns.SYSTEM.lookup(hostname);
            List<InetAddress> v4 = new ArrayList<>();
            for (InetAddress a : all) {
                if (a instanceof Inet4Address) v4.add(a);
            }
            return v4.isEmpty() ? all : v4;
        })
        .build();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        out = new TextView(this);
        out.setTextSize(14f);
        out.setPadding(32, 32, 32, 32);
        out.setText("Worker: " + baseUrl);

        Button load = new Button(this);
        load.setText("Cargar partidos");
        load.setOnClickListener(v -> fetch(false));

        Button refresh = new Button(this);
        refresh.setText("Actualizar resultados");
        refresh.setOnClickListener(v -> fetch(true));

        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.addView(load);
        l.addView(refresh);
        l.addView(out);

        ScrollView s = new ScrollView(this);
        s.addView(l);
        setContentView(s);
    }

    private void fetch(boolean fresh) {
        final String url = baseUrl + "/api/today" + (fresh ? "?fresh=1" : "");
        out.setText("Consultando " + url + " ...");

        new Thread(() -> {
            String t;
            try {
                t = loadDay(url);
            } catch (Exception e) {
                t = "ERROR: " + e + "\n\nURL: " + url;
            }
            final String r = t;
            runOnUiThread(() -> out.setText(r));
        }).start();
    }

    /* Pide el dia y despues los resultados reales, y los mezcla. */
    private String loadDay(String url) throws Exception {
        String todayJson = get(url);

        String dateStr = null;
        try {
            dateStr = new JSONObject(todayJson).optString("date");
        } catch (Exception ignored) {
        }

        String scoreJson = null;
        if (dateStr != null && !dateStr.isEmpty()) {
            try {
                scoreJson = get(baseUrl + "/api/score?date=" + dateStr);
            } catch (Exception ignored) {
                /* Si falla, se muestran los partidos sin resultado */
            }
        }

        return format(todayJson, scoreJson);
    }

    private String get(String url) throws Exception {
        Request req = new Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .header("User-Agent", UA)
            .build();

        try (Response res = client.newCall(req).execute()) {
            ResponseBody body = res.body();
            String text = body == null ? "" : body.string();
            if (!res.isSuccessful()) throw new Exception("HTTP " + res.code());
            return text;
        }
    }

    private String format(String todayJson, String scoreJson) throws Exception {
        JSONObject r = new JSONObject(todayJson);

        /* Resultados reales indexados por "local|visitante" */
        Map<String, JSONObject> real = new HashMap<>();
        if (scoreJson != null) {
            try {
                JSONArray rs = new JSONObject(scoreJson).optJSONArray("results");
                if (rs != null) {
                    for (int i = 0; i < rs.length(); i++) {
                        JSONObject x = rs.getJSONObject(i);
                        if (x.has("realFt")) {
                            real.put(key(x.optString("home"), x.optString("away")), x);
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }

        StringBuilder sb = new StringBuilder();
        sb.append("version: ").append(r.optString("version")).append('\n');
        sb.append("servedFrom: ").append(r.optString("servedFrom")).append('\n');
        sb.append("date: ").append(r.optString("date")).append('\n');
        sb.append("matchesSelected: ").append(r.optInt("matchesSelected")).append("\n\n");

        JSONArray a = r.optJSONArray("matches");
        if (a == null || a.length() == 0) return sb.append("Sin partidos hoy.").toString();

        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.getJSONObject(i);
            String home = m.optString("home");
            String away = m.optString("away");

            sb.append(home).append(" vs ").append(away).append('\n');
            sb.append("  ").append(m.optString("leagueName")).append('\n');

            String kickoff = m.optString("kickoff");
            if (!kickoff.isEmpty()) {
                sb.append("  Hora: ").append(localTime(kickoff))
                  .append("   estado: ").append(m.optString("status", "-")).append('\n');
            }

            sb.append("  PREDICCION  HT: ").append(m.optString("htScore", "-"))
              .append("   FT: ").append(m.optString("ftScore", "-"))
              .append("   (").append(m.optDouble("jointProbability", 0)).append("%)\n");

            JSONObject rr = real.get(key(home, away));
            if (rr == null) {
                sb.append("  Resultado: pendiente\n\n");
                continue;
            }

            boolean okHt = rr.optBoolean("okHt");
            boolean okFt = rr.optBoolean("okFt");

            sb.append("  REAL        HT: ").append(rr.optString("realHt", "-"))
              .append("   FT: ").append(rr.optString("realFt", "-")).append('\n');
            sb.append("  ").append(okHt ? "[OK] HT acertado" : "[X] HT fallado")
              .append("   ").append(okFt ? "[OK] FT acertado" : "[X] FT fallado").append("\n\n");
        }
        return sb.toString();
    }

    private String key(String home, String away) {
        return home + "|" + away;
    }

    private String localTime(String iso) {
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US);
            Date d = in.parse(iso);
            if (d == null) return iso;
            SimpleDateFormat o = new SimpleDateFormat("dd/MM HH:mm", Locale.getDefault());
            o.setTimeZone(TimeZone.getDefault());
            return o.format(d);
        } catch (Exception e) {
            return iso;
        }
    }
}
