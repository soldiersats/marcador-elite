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

public class MainActivity extends Activity {

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");
    private TextView out;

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

        Button fresh = new Button(this);
        fresh.setText("Forzar (gasta cuota)");
        fresh.setOnClickListener(v -> fetch(true));

        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.addView(load);
        l.addView(fresh);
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
                t = get(url);
            } catch (Exception e) {
                t = "ERROR: " + e + "\n\nURL: " + url;
            }
            final String r = t;
            runOnUiThread(() -> out.setText(r));
        }).start();
    }

    private String get(String url) throws Exception {
        Exception last = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                return getOnce(url);
            } catch (java.net.SocketException e) {
                last = e;
                Thread.sleep(300);
            }
        }
        throw last;
    }

    private String getOnce(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("Connection", "close");

        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        StringBuilder sb = new StringBuilder();
        BufferedReader br = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        String line;
        while ((line = br.readLine()) != null) sb.append(line).append('\n');
        br.close();
        c.disconnect();

        if (code >= 400) return "HTTP " + code + "\n\n" + sb;
        return format(sb.toString());
    }

    private String format(String json) throws Exception {
        JSONObject r = new JSONObject(json);
        StringBuilder sb = new StringBuilder();
        sb.append("version: ").append(r.optString("version")).append('\n');
        sb.append("servedFrom: ").append(r.optString("servedFrom")).append('\n');
        sb.append("date: ").append(r.optString("date")).append('\n');
        sb.append("matchesSelected: ").append(r.optInt("matchesSelected")).append("\n\n");

        JSONArray a = r.optJSONArray("matches");
        if (a == null || a.length() == 0) return sb.append("Sin partidos hoy.").toString();

        for (int i = 0; i < a.length(); i++) {
            JSONObject m = a.getJSONObject(i);

            sb.append(m.optString("home")).append(" vs ").append(m.optString("away")).append('\n');
            sb.append("  ").append(m.optString("leagueName")).append('\n');

            String kickoff = m.optString("kickoff");
            if (!kickoff.isEmpty()) {
                sb.append("  Hora: ").append(localTime(kickoff))
                  .append("   estado: ").append(m.optString("status", "-")).append('\n');
            }

            sb.append("  Marcador: ").append(m.optString("ftScore", "-"))
              .append(" (").append(m.optDouble("ftProbability", 0)).append("%)\n");

            String ht = m.optString("htScore");
            if (!ht.isEmpty()) {
                sb.append("  Descanso: ").append(ht)
                  .append(" (").append(m.optDouble("htProbability", 0)).append("%)\n");
            }

            sb.append("  1X2: ").append(p(m.optDouble("probHome", 0)))
              .append(" / ").append(p(m.optDouble("probDraw", 0)))
              .append(" / ").append(p(m.optDouble("probAway", 0))).append('\n');

            sb.append("  confianza: ").append(m.optDouble("confidence", 0)).append("%\n\n");
        }
        return sb.toString();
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

    private String p(double v) {
        return String.format(Locale.US, "%.1f%%", v * 100);
    }
}
