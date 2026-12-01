package com.marcadorelite.app;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.*;

import org.json.*;

import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {

    private LinearLayout matches;
    private TextView status;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ExecutorService imgPool = Executors.newFixedThreadPool(4);
    private final Map<String, Bitmap> imgCache = new HashMap<>();

    @Override
    public void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.activity_main);
        matches = findViewById(R.id.matchesContainer);
        status = findViewById(R.id.statusText);
        ((TextView) findViewById(R.id.dateLabel)).setText(
                "PARTIDOS · " + new SimpleDateFormat("dd MMM yyyy", new Locale("es", "ES"))
                        .format(new Date()).toUpperCase());
        findViewById(R.id.refreshButton).setOnClickListener(v -> load());
        load();
    }

    private void load() {
        String base = BuildConfig.WORKER_BASE_URL;
        if (base == null || base.trim().isEmpty()) {
            status.setText("Falta configurar WORKER_BASE_URL en GitHub Actions y volver a compilar.");
            return;
        }
        status.setText("Consultando partidos y calculando probabilidades...");
        matches.removeAllViews();

        final String endpoint = base.trim().replaceAll("/+$", "") + "/api/today";

        executor.execute(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(endpoint).openConnection();
                c.setConnectTimeout(20000);
                c.setReadTimeout(30000);
                c.setRequestProperty("Accept", "application/json");
                int code = c.getResponseCode();
                Scanner sc = new Scanner(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream())
                        .useDelimiter("\\A");
                String body = sc.hasNext() ? sc.next() : "";
                c.disconnect();
                if (code < 200 || code >= 300) throw new Exception(body);

                JSONArray a = new JSONObject(body).optJSONArray("matches");

                runOnUiThread(() -> {
                    status.setText(a == null || a.length() == 0
                            ? "No hay partidos con datos suficientes para hoy."
                            : "Top " + a.length() + " · Ordenados por confianza estimada");
                    if (a != null) {
                        for (int i = 0; i < a.length(); i++) {
                            try { add(a.getJSONObject(i)); } catch (Exception ignored) {}
                        }
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> status.setText("Error al cargar: " + e.getMessage()));
            }
        });
    }

    private void add(JSONObject m) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(18, 16, 18, 16);
        card.setBackgroundColor(0xFF1B2921);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.setMargins(0, 0, 0, 14);
        card.setLayoutParams(p);

        String league = m.optString("leagueName", m.optString("league"));
        card.addView(txt(league + " · " + prettyKickoff(m.optString("kickoff")), 12, 0xFF9FB5A7, false));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, 10, 0, 10);

        LinearLayout left = teamBlock(m.optString("home"), m.optString("homeLogo"));
        LinearLayout right = teamBlock(m.optString("away"), m.optString("awayLogo"));

        TextView vs = txt("vs", 14, 0xFF9FB5A7, true);
        vs.setPadding(12, 0, 12, 0);

        row.addView(left, new LinearLayout.LayoutParams(0, -2, 1f));
        row.addView(vs);
        row.addView(right, new LinearLayout.LayoutParams(0, -2, 1f));
        card.addView(row);

        card.addView(txt("DESCANSO HT: " + val(m, "htScore") + " · " + val(m, "htProbability") + "%", 14, 0xFF78E5A6, true));
        card.addView(txt("FINAL FT: " + val(m, "ftScore") + " · " + val(m, "ftProbability") + "%", 14, 0xFF78E5A6, true));
        card.addView(txt("Confianza combinada: " + val(m, "confidence") + "%", 12, 0xFFB7C6BC, false));

        matches.addView(card);
    }

    private LinearLayout teamBlock(String name, String logo) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);

        ImageView iv = new ImageView(this);
        iv.setLayoutParams(new LinearLayout.LayoutParams(dp(40), dp(40)));
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        box.addView(iv);
        loadImage(logo, iv);

        TextView t = txt(name, 13, 0xFFFFFFFF, true);
        t.setGravity(Gravity.CENTER);
        box.addView(t);

        return box;
    }

    private void loadImage(String url, ImageView iv) {
        if (url == null || url.isEmpty() || url.equals("null")) return;
        Bitmap cached = imgCache.get(url);
        if (cached != null) { iv.setImageBitmap(cached); return; }

        imgPool.execute(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                Bitmap bmp = BitmapFactory.decodeStream(c.getInputStream());
                c.disconnect();
                if (bmp != null) {
                    synchronized (imgCache) { imgCache.put(url, bmp); }
                    runOnUiThread(() -> iv.setImageBitmap(bmp));
                }
            } catch (Exception ignored) {}
        });
    }

    private String prettyKickoff(String iso) {
        if (iso == null || iso.isEmpty() || iso.equals("null")) return "";
        try {
            Date d = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).parse(iso);
            return new SimpleDateFormat("dd/MM HH:mm", new Locale("es", "ES")).format(d);
        } catch (Exception e) {
            try {
                String s = iso.length() >= 19 ? iso.substring(0, 19) : iso;
                Date d = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).parse(s);
                return new SimpleDateFormat("dd/MM HH:mm", new Locale("es", "ES")).format(d);
            } catch (Exception e2) {
                return iso;
            }
        }
    }

    private String val(JSONObject m, String k) {
        String v = m.optString(k, "");
        return (v.isEmpty() || v.equals("null")) ? "—" : v;
    }

    private TextView txt(String s, int z, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(z);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setPadding(0, 4, 0, 4);
        return t;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        executor.shutdownNow();
        imgPool.shutdownNow();
    }
}
