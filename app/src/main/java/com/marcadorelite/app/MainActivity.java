package com.marcadorelite.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.InetAddress;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;

import okhttp3.Dns;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okhttp3.dnsoverhttps.DnsOverHttps;

public class MainActivity extends Activity {

    private static final String UA =
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");
    private TextView out;

    /* Cliente normal, con el DNS del sistema. Se usa para el diagnostico. */
    private final OkHttpClient plain = new OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build();

    /* Cliente con DoH: resuelve por HTTPS contra 1.1.1.1, saltandose el DNS del operador. */
    private final OkHttpClient client = buildClient();

    private OkHttpClient buildClient() {
        OkHttpClient.Builder b = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS);
        try {
            DnsOverHttps doh = new DnsOverHttps.Builder()
                .client(plain)
                .url(HttpUrl.get("https://1.1.1.1/dns-query"))
                .bootstrapDnsHosts(InetAddress.getByName("1.1.1.1"),
                                   InetAddress.getByName("1.0.0.1"))
                .build();
            b.dns(doh);
        } catch (Exception e) {
            b.dns(Dns.SYSTEM);
        }
        return b.build();
    }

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

        Button diag = new Button(this);
        diag.setText("Diagnostico de red");
        diag.setOnClickListener(v -> diagnose());

        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.addView(load);
        l.addView(fresh);
        l.addView(diag);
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
                t = "ERROR: " + e + "\n\nURL: " + url + "\n\nDNS del sistema: " + systemDns();
            }
            final String r = t;
            runOnUiThread(() -> out.setText(r));
        }).start();
    }

    /* Prueba 4 destinos con el cliente normal: dice donde se corta exactamente. */
    private void diagnose() {
        out.setText("Diagnosticando...");
        new Thread(() -> {
            StringBuilder sb = new StringBuilder();
            String[] urls = {
                "https://www.google.com/generate_204",
                "https://cloudflare.com/cdn-cgi/trace",
                baseUrl + "/health",
                baseUrl + "/api/today"
            };
            for (String u : urls) {
                sb.append(u).append('\n');
                try {
                    Request req = new Request.Builder().url(u).header("User-Agent", UA).build();
                    try (Response res = plain.newCall(req).execute()) {
                        sb.append("  OK ").append(res.code()).append('\n');
                    }
                } catch (Exception e) {
                    sb.append("  FALLO ").append(e.getClass().getSimpleName())
                      .append(": ").append(e.getMessage()).append('\n');
                }
                sb.append('\n');
            }
            sb.append("DNS sistema: ").append(systemDns()).append('\n');
            final String r = sb.toString();
            runOnUiThread(() -> out.setText(r));
        }).start();
    }

    private String systemDns() {
        try {
            String host = baseUrl.replace("https://", "").replaceAll("/.*$", "");
            StringBuilder sb = new StringBuilder();
            for (InetAddress a : InetAddress.getAllByName(host)) {
                sb.append(a.getHostAddress()).append(' ');
            }
            return sb.toString().trim();
        } catch (Exception e) {
            return "no resuelve (" + e.getClass().getSimpleName() + ")";
        }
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
            if (!res.isSuccessful()) return "HTTP " + res.code() + "\n\n" + text;
            return format(text);
        }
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
