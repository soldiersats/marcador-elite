package com.marcadorelite.app;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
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

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Dns;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

public class MainActivity extends Activity {

    private static final String UA =
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

    private static final int HT_COLOR = 0xFFFFB74D;
    private static final int FT_COLOR = 0xFF4FC3F7;

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");

    private boolean dark = true;
    private LinearLayout list;
    private TextView header;
    private Button themeBtn;

    private String lastToday;
    private String lastScore;

    private final Map<String, Bitmap> logos = new HashMap<>();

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

    private int cBg()    { return dark ? 0xFF101014 : 0xFFF2F3F5; }
    private int cCard()  { return dark ? 0xFF1B1B21 : 0xFFFFFFFF; }
    private int cStroke(){ return dark ? 0xFF2A2A33 : 0xFFDCDEE3; }
    private int cText()  { return dark ? 0xFFF5F5F7 : 0xFF1A1A1E; }
    private int cMuted() { return dark ? 0xFF9A9AA5 : 0xFF6B6B75; }

    private int dp(float v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable rounded(int fill, int stroke, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radius));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(cBg());
        root.setPadding(dp(12), dp(12), dp(12), 0);

        header = new TextView(this);
        header.setTextSize(12f);
        header.setTextColor(cMuted());
        header.setText("Cargando...");
        root.addView(header);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(0, dp(8), 0, dp(8));

        Button load = new Button(this);
        load.setText("Cargar");
        load.setOnClickListener(v -> fetch(false));

        Button refresh = new Button(this);
        refresh.setText("Resultados");
        refresh.setOnClickListener(v -> fetch(true));

        themeBtn = new Button(this);
        themeBtn.setText("Claro");
        themeBtn.setOnClickListener(v -> {
            dark = !dark;
            themeBtn.setText(dark ? "Claro" : "Oscuro");
            applyTheme(root);
            render();
        });

        bar.addView(load, new LinearLayout.LayoutParams(0, dp(44), 1f));
        bar.addView(refresh, new LinearLayout.LayoutParams(0, dp(44), 1f));
        bar.addView(themeBtn, new LinearLayout.LayoutParams(0, dp(44), 1f));
        root.addView(bar);

        list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(list);
        root.addView(scroll, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
        fetch(false);
    }

    private void applyTheme(View root) {
        root.setBackgroundColor(cBg());
        header.setTextColor(cMuted());
    }

    private void fetch(boolean fresh) {
        final String url = baseUrl + "/api/today" + (fresh ? "?fresh=1" : "");
        header.setText("Consultando...");

        new Thread(() -> {
            String today = null, score = null, err = null;
            try {
                today = get(url);
                String dateStr = new JSONObject(today).optString("date");
                if (!dateStr.isEmpty()) {
                    try {
                        score = get(baseUrl + "/api/score?date=" + dateStr);
                    } catch (Exception ignored) {
                    }
                }
            } catch (Exception e) {
                err = e.getClass().getSimpleName() + ": " + e.getMessage();
            }

            final String fToday = today, fScore = score, fErr = err;
            runOnUiThread(() -> {
                if (fErr != null) {
                    header.setText("Error de red");
                    list.removeAllViews();
                    list.addView(simpleText(fErr + "\n\n" + url, cText()));
                    return;
                }
                lastToday = fToday;
                lastScore = fScore;
                render();
            });
        }).start();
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

    private void render() {
        list.removeAllViews();
        if (lastToday == null) return;

        try {
            JSONObject r = new JSONObject(lastToday);

            Map<String, JSONObject> real = new HashMap<>();
            if (lastScore != null) {
                try {
                    JSONArray rs = new JSONObject(lastScore).optJSONArray("results");
                    if (rs != null) {
                        for (int i = 0; i < rs.length(); i++) {
                            JSONObject x = rs.getJSONObject(i);
                            if (x.has("realFt")) {
                                real.put(x.optString("home") + "|" + x.optString("away"), x);
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
            }

            header.setText(r.optString("version") + "  ·  " + r.optString("date")
                + "  ·  " + r.optInt("matchesSelected") + " partidos  ·  " + r.optString("servedFrom"));

            JSONArray a = r.optJSONArray("matches");
            if (a == null || a.length() == 0) {
                list.addView(simpleText("Sin partidos hoy.", cMuted()));
                return;
            }

            for (int i = 0; i < a.length(); i++) {
                JSONObject m = a.getJSONObject(i);
                JSONObject rr = real.get(m.optString("home") + "|" + m.optString("away"));
                list.addView(card(m, rr));
            }
        } catch (Exception e) {
            list.addView(simpleText("Error al leer la respuesta: " + e.getMessage(), cText()));
        }
    }

    private TextView simpleText(String s, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(color);
        t.setTextSize(13f);
        t.setPadding(dp(4), dp(8), dp(4), dp(8));
        return t;
    }

    private View card(JSONObject m, JSONObject real) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(12), dp(14), dp(12));
        card.setBackground(rounded(cCard(), cStroke(), 14));

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(10);
        card.setLayoutParams(lp);

        TextView top = new TextView(this);
        top.setText(m.optString("leagueName") + "  ·  " + localTime(m.optString("kickoff"))
            + "  ·  " + m.optString("status", "-"));
        top.setTextColor(cMuted());
        top.setTextSize(11f);
        card.addView(top);

        card.addView(teamRow(m.optString("homeLogo"), m.optString("home")));
        card.addView(teamRow(m.optString("awayLogo"), m.optString("away")));

        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        chips.setPadding(0, dp(10), 0, dp(6));

        chips.addView(chip("HT", m.optString("htScore", "-"), HT_COLOR));
        chips.addView(chip("FT", m.optString("ftScore", "-"), FT_COLOR));
        card.addView(chips);

        TextView conf = new TextView(this);
        conf.setText("confidence " + m.optDouble("confidence", 0) + "%"
            + "   ·   joint " + m.optDouble("jointProbability", 0) + "%");
        conf.setTextColor(cMuted());
        conf.setTextSize(11f);
        card.addView(conf);

        if (real != null) {
            boolean okHt = real.optBoolean("okHt");
            boolean okFt = real.optBoolean("okFt");

            TextView res = new TextView(this);
            res.setText("REAL   HT " + real.optString("realHt", "-")
                + "   FT " + real.optString("realFt", "-"));
            res.setTextColor(cText());
            res.setTextSize(12f);
            res.setPadding(0, dp(8), 0, 0);
            card.addView(res);

            TextView marks = new TextView(this);
            marks.setText((okHt ? "✔ HT acertado" : "✘ HT fallado")
                + "      " + (okFt ? "✔ FT acertado" : "✘ FT fallado"));
            marks.setTextColor(okHt || okFt ? 0xFF66BB6A : 0xFFEF5350);
            marks.setTextSize(12f);
            card.addView(marks);
        } else {
            TextView pend = new TextView(this);
            pend.setText("Resultado pendiente");
            pend.setTextColor(cMuted());
            pend.setTextSize(11f);
            pend.setPadding(0, dp(8), 0, 0);
            card.addView(pend);
        }

        return card;
    }

    private View teamRow(String logoUrl, String name) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(4), 0, 0);

        ImageView iv = new ImageView(this);
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(dp(24), dp(24));
        ilp.rightMargin = dp(10);
        iv.setLayoutParams(ilp);
        row.addView(iv);
        loadLogo(logoUrl, iv);

        TextView tv = new TextView(this);
        tv.setText(name);
        tv.setTextColor(cText());
        tv.setTextSize(15f);
        row.addView(tv);

        return row;
    }

    private View chip(String label, String value, int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.HORIZONTAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setPadding(dp(12), dp(8), dp(12), dp(8));

        GradientDrawable g = new GradientDrawable();
        g.setColor((color & 0x00FFFFFF) | 0x22000000);
        g.setCornerRadius(dp(10));
        g.setStroke(dp(1), color);
        box.setBackground(g);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(10);
        box.setLayoutParams(lp);

        TextView l = new TextView(this);
        l.setText(label + "  ");
        l.setTextColor(color);
        l.setTextSize(11f);
        box.addView(l);

        TextView v = new TextView(this);
        v.setText(value);
        v.setTextColor(cText());
        v.setTextSize(16f);
        box.addView(v);

        return box;
    }

    private void loadLogo(final String url, final ImageView iv) {
        if (url == null || url.isEmpty() || "null".equals(url)) return;

        Bitmap cached = logos.get(url);
        if (cached != null) {
            iv.setImageBitmap(cached);
            return;
        }

        Request req = new Request.Builder().url(url).header("User-Agent", UA).build();
        client.newCall(req).enqueue(new Callback() {
            @Override
            public void onFailure(Call call, java.io.IOException e) {
            }

            @Override
            public void onResponse(Call call, Response res) {
                try (ResponseBody body = res.body()) {
                    if (body == null) return;
                    InputStream in = body.byteStream();
                    final Bitmap bmp = BitmapFactory.decodeStream(in);
                    if (bmp == null) return;
                    logos.put(url, bmp);
                    runOnUiThread(() -> iv.setImageBitmap(bmp));
                } catch (Exception ignored) {
                }
            }
        });
    }

    private String localTime(String iso) {
        if (iso == null || iso.isEmpty() || "null".equals(iso)) return "--:--";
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
