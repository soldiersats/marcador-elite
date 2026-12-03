package com.marcadorelite.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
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

/**
 * Marcador Elite - pantalla unica.
 *
 * Cambios respecto a la version con botones:
 *  - No hay boton "Cargar": los partidos se piden solos al abrir la app.
 *  - "Resultados", "Actualizar" y el cambio de tema viven en un menu lateral.
 *  - El tema (claro/oscuro) se recuerda entre aperturas.
 *
 * No usa librerias externas: solo Android + org.json.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "marcador_elite";
    private static final String PREF_DARK = "tema_oscuro";
    private static final String PREF_DAY = "ultimo_dia";

    private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;
    private static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;

    private final String baseUrl = BuildConfig.WORKER_BASE_URL.replaceAll("/+$", "");

    private SharedPreferences prefs;
    private boolean dark;

    private FrameLayout root;
    private LinearLayout body;
    private TextView headerTitle;
    private TextView headerSub;

    private FrameLayout drawerOverlay;
    private LinearLayout drawerPanel;
    private View drawerScrim;
    private boolean drawerOpen;
    private int drawerWidthPx;

    private String screen = "today";
    private String resultsDate;

    private JSONObject todayJson;
    private JSONObject historyJson;
    private JSONObject scoreJson;

    /* ---------------------------------------------------------------- ciclo */

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        dark = prefs.getBoolean(PREF_DARK, false);
        // Se marca el dia antes de render(): si no, onResume lo veria distinto
        // y lanzaria una segunda peticion en la misma apertura.
        prefs.edit().putString(PREF_DAY, todayIso()).apply();
        buildUi();
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        String today = todayIso();
        String last = prefs.getString(PREF_DAY, "");
        if (!today.equals(last)) {
            prefs.edit().putString(PREF_DAY, today).apply();
            todayJson = null;
            historyJson = null;
            scoreJson = null;
            resultsDate = null;
            screen = "today";
            render();
        }
    }

    private String todayIso() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /* ---------------------------------------------------------------- colores */

    private int colBg() { return dark ? 0xFF0F1418 : 0xFFF2F4F7; }
    private int colCard() { return dark ? 0xFF1A2028 : 0xFFFFFFFF; }
    private int colText() { return dark ? 0xFFE7EAEE : 0xFF16181B; }
    private int colSub() { return dark ? 0xFF9BA3AE : 0xFF5F6672; }
    private int colAccent() { return dark ? 0xFF6EA8FF : 0xFF2F6FED; }
    private int colOk() { return dark ? 0xFF5BD68A : 0xFF1E8E3E; }
    private int colBad() { return dark ? 0xFFFF8A80 : 0xFFD93025; }
    private int colLine() { return dark ? 0xFF2A323C : 0xFFE3E7EC; }

    /* ---------------------------------------------------------------- construccion */

    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(colBg());

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setLayoutParams(new FrameLayout.LayoutParams(MATCH, MATCH));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(colCard());
        header.setPadding(dp(6), dp(10), dp(16), dp(10));
        header.setElevation(dp(3));

        TextView burger = tv("\u2630", 22, colText(), false);
        burger.setPadding(dp(14), dp(4), dp(14), dp(4));
        burger.setOnClickListener(v -> toggleDrawer(true));

        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        headerTitle = tv("Marcador Elite", 18, colText(), true);
        headerSub = tv("", 12, colSub(), false);
        titles.addView(headerTitle);
        titles.addView(headerSub);

        header.addView(burger);
        header.addView(titles, new LinearLayout.LayoutParams(0, WRAP, 1f));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(12), dp(12), dp(12), dp(28));
        scroll.addView(body);

        column.addView(header);
        column.addView(scroll, new LinearLayout.LayoutParams(MATCH, 0, 1f));
        root.addView(column);

        buildDrawer();
        setContentView(root);
    }

    private void buildDrawer() {
        drawerWidthPx = dp(284);

        drawerOverlay = new FrameLayout(this);
        drawerOverlay.setLayoutParams(new FrameLayout.LayoutParams(MATCH, MATCH));
        drawerOverlay.setVisibility(View.GONE);

        drawerScrim = new View(this);
        drawerScrim.setBackgroundColor(0x99000000);
        drawerScrim.setLayoutParams(new FrameLayout.LayoutParams(MATCH, MATCH));
        drawerScrim.setOnClickListener(v -> toggleDrawer(false));

        drawerPanel = new LinearLayout(this);
        drawerPanel.setOrientation(LinearLayout.VERTICAL);
        drawerPanel.setBackgroundColor(colCard());
        drawerPanel.setPadding(0, dp(26), 0, dp(16));
        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(drawerWidthPx, MATCH);
        plp.gravity = Gravity.START;
        drawerPanel.setLayoutParams(plp);
        drawerPanel.setTranslationX(-drawerWidthPx);

        TextView brand = tv("Marcador Elite", 20, colText(), true);
        brand.setPadding(dp(20), dp(6), dp(20), dp(2));
        TextView brandSub = tv("Menu", 12, colSub(), false);
        brandSub.setPadding(dp(20), 0, dp(20), dp(18));

        drawerPanel.addView(brand);
        drawerPanel.addView(brandSub);
        drawerPanel.addView(drawerItem("Partidos de hoy", () -> {
            toggleDrawer(false);
            screen = "today";
            resultsDate = null;
            render();
        }));
        drawerPanel.addView(drawerItem("Resultados", () -> {
            toggleDrawer(false);
            screen = "results";
            resultsDate = null;
            render();
        }));
        drawerPanel.addView(drawerItem("Actualizar", () -> {
            toggleDrawer(false);
            reload();
        }));
        drawerPanel.addView(drawerItem("Tema claro / oscuro", () -> {
            toggleDrawer(false);
            toggleTheme();
        }));

        drawerOverlay.addView(drawerScrim);
        drawerOverlay.addView(drawerPanel);
        root.addView(drawerOverlay);
    }

    private View drawerItem(String label, Runnable action) {
        TextView t = tv(label, 16, colText(), false);
        t.setPadding(dp(20), dp(14), dp(20), dp(14));
        t.setOnClickListener(v -> action.run());
        return t;
    }

    private void toggleDrawer(boolean open) {
        if (open == drawerOpen) return;
        drawerOpen = open;
        if (open) {
            drawerOverlay.setVisibility(View.VISIBLE);
            drawerPanel.setTranslationX(-drawerWidthPx);
            drawerPanel.animate().translationX(0f).setDuration(200).start();
            drawerScrim.setAlpha(0f);
            drawerScrim.animate().alpha(1f).setDuration(200).start();
        } else {
            drawerPanel.animate().translationX(-drawerWidthPx).setDuration(180).start();
            drawerScrim.animate().alpha(0f).setDuration(180)
                .withEndAction(() -> drawerOverlay.setVisibility(View.GONE)).start();
        }
    }

    private void toggleTheme() {
        dark = !dark;
        prefs.edit().putBoolean(PREF_DARK, dark).apply();
        buildUi();
        render();
    }

    /* ---------------------------------------------------------------- pantallas */

    private void reload() {
        todayJson = null;
        historyJson = null;
        scoreJson = null;
        render();
    }

    private void render() {
        body.removeAllViews();
        if ("results".equals(screen)) {
            headerTitle.setText("Resultados");
            if (resultsDate != null) {
                renderScoreDetail();
            } else if (historyJson == null) {
                loadHistory();
            } else {
                renderHistory();
            }
        } else {
            headerTitle.setText("Marcador Elite");
            if (todayJson == null) {
                loadToday();
            } else {
                renderToday();
            }
        }
    }

    /* ---------------------------------------------------------------- red */

    private interface JsonCallback {
        void onResult(JSONObject json, String error);
    }

    private void getJson(String path, JsonCallback cb) {
        new Thread(() -> {
            JSONObject json = null;
            String err = null;
            try {
                json = new JSONObject(httpGet(baseUrl + path));
            } catch (Exception e) {
                err = e.getClass().getSimpleName() + ": " + e.getMessage();
            }
            final JSONObject j = json;
            final String er = err;
            runOnUiThread(() -> cb.onResult(j, er));
        }).start();
    }

    private String httpGet(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(25000);
        conn.setRequestProperty("Accept", "application/json");

        int code = conn.getResponseCode();
        InputStream in = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
        String text = readAll(in);
        conn.disconnect();

        if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " " + text);
        return text;
    }

    private String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = r.readLine()) != null) sb.append(line).append('\n');
        r.close();
        return sb.toString();
    }

    /* ---------------------------------------------------------------- hoy */

    private void loadToday() {
        headerSub.setText("Cargando...");
        body.removeAllViews();
        body.addView(tv("Cargando partidos...", 14, colSub(), false));

        getJson("/api/today", (json, err) -> {
            if (err != null) {
                showError(err);
                return;
            }
            todayJson = json;
            render();
        });
    }

    private void renderToday() {
        body.removeAllViews();
        JSONObject r = todayJson;

        String version = r.optString("version", "-");
        String date = r.optString("date", "-");
        int n = r.optInt("matchesSelected", 0);
        String from = r.optString("servedFrom", "-");
        headerSub.setText(date + "  ·  " + n + " partidos  ·  " + from);

        JSONArray matches = r.optJSONArray("matches");
        if (matches == null || matches.length() == 0) {
            body.addView(tv("No hay partidos disponibles para hoy.", 14, colSub(), false));
            body.addView(tv("Version " + version, 11, colSub(), false));
            return;
        }

        for (int i = 0; i < matches.length(); i++) {
            JSONObject m = matches.optJSONObject(i);
            if (m != null) body.addView(matchCard(m));
        }

        TextView foot = tv("Version " + version + "  ·  " + from, 11, colSub(), false);
        foot.setPadding(dp(4), dp(8), 0, 0);
        body.addView(foot);
    }

    private View matchCard(JSONObject m) {
        LinearLayout c = card();

        c.addView(tv(str(m, "home", "?") + "  vs  " + str(m, "away", "?"), 16, colText(), true));

        String meta = str(m, "leagueName", "-")
            + "  ·  " + localTime(str(m, "kickoff", ""))
            + "  ·  " + str(m, "status", "-");
        TextView metaTv = tv(meta, 12, colSub(), false);
        metaTv.setPadding(0, dp(2), 0, dp(10));
        c.addView(metaTv);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.addView(scoreBox("DESCANSO", str(m, "htScore", "-"),
            m.optDouble("htProbability", 0), false), new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(scoreBox("FINAL", str(m, "ftScore", "-"),
            m.optDouble("ftProbability", 0), true), new LinearLayout.LayoutParams(0, WRAP, 1f));
        c.addView(row);

        LinearLayout probs = new LinearLayout(this);
        probs.setOrientation(LinearLayout.HORIZONTAL);
        probs.setPadding(0, dp(10), 0, 0);
        probs.addView(tv("1  " + pct(m.optDouble("probHome", 0)), 12, colSub(), false),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        probs.addView(tv("X  " + pct(m.optDouble("probDraw", 0)), 12, colSub(), false),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        probs.addView(tv("2  " + pct(m.optDouble("probAway", 0)), 12, colSub(), false),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        c.addView(probs);

        TextView conf = tv("Confianza " + m.optDouble("confidence", 0) + "%", 12, colAccent(), true);
        conf.setPadding(0, dp(6), 0, 0);
        c.addView(conf);

        return c;
    }

    private View scoreBox(String label, String score, double prob, boolean highlight) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);

        TextView l = tv(label, 10, colSub(), false);
        TextView s = tv(score == null || score.isEmpty() ? "-" : score, highlight ? 26 : 20,
            highlight ? colAccent() : colText(), true);
        TextView p = tv(prob > 0 ? String.format(Locale.US, "%.1f%%", prob) : "", 11, colSub(), false);

        box.addView(l);
        box.addView(s);
        box.addView(p);
        return box;
    }

    /* ---------------------------------------------------------------- resultados */

    private void loadHistory() {
        headerSub.setText("Cargando...");
        body.removeAllViews();
        body.addView(tv("Cargando resultados...", 14, colSub(), false));

        getJson("/api/history", (json, err) -> {
            if (err != null) {
                showError(err);
                return;
            }
            historyJson = json;
            render();
        });
    }

    private void renderHistory() {
        body.removeAllViews();
        JSONObject r = historyJson;

        JSONObject totals = r.optJSONObject("totals");
        int days = r.optInt("days", 0);
        headerSub.setText(days + " dias con pronosticos");

        if (totals != null) body.addView(totalsCard(totals));

        JSONArray byDay = r.optJSONArray("byDay");
        if (byDay == null || byDay.length() == 0) {
            body.addView(tv("Todavia no hay dias guardados.", 14, colSub(), false));
            return;
        }

        body.addView(sectionTitle("Por dia"));
        for (int i = byDay.length() - 1; i >= 0; i--) {
            JSONObject d = byDay.optJSONObject(i);
            if (d != null) body.addView(dayRow(d));
        }
    }

    private View totalsCard(JSONObject t) {
        LinearLayout c = card();
        c.addView(tv("Global", 13, colSub(), false));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(8), 0, 0);
        row.addView(statBox("Partidos", String.valueOf(t.optInt("total", 0)), colText()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(statBox("Con resultado", String.valueOf(t.optInt("settled", 0)), colText()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        c.addView(row);

        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        row2.setPadding(0, dp(10), 0, 0);
        row2.addView(statBox("FT", t.optDouble("pctFt", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row2.addView(statBox("HT", t.optDouble("pctHt", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row2.addView(statBox("Ambos", t.optDouble("pctBoth", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        c.addView(row2);

        return c;
    }

    private View statBox(String label, String value, int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.addView(tv(value, 18, color, true));
        box.addView(tv(label, 11, colSub(), false));
        return box;
    }

    private View dayRow(JSONObject d) {
        LinearLayout c = card();
        String date = d.optString("date", "-");

        if ("sin_datos".equals(d.optString("status"))) {
            c.addView(tv(date, 15, colText(), true));
            c.addView(tv("Sin datos", 12, colSub(), false));
            return c;
        }

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(tv(date, 15, colText(), true), new LinearLayout.LayoutParams(0, WRAP, 1f));
        top.addView(tv(d.optDouble("pctFt", 0) + "% FT", 13, colAccent(), true));
        c.addView(top);

        String detail = d.optInt("settled", 0) + " con resultado de " + d.optInt("total", 0)
            + "  ·  FT " + d.optInt("hitFt", 0)
            + "  ·  HT " + d.optInt("hitHt", 0);
        c.addView(tv(detail, 12, colSub(), false));

        c.setOnClickListener(v -> {
            resultsDate = date;
            scoreJson = null;
            render();
        });
        return c;
    }

    private void loadScore(String date) {
        headerSub.setText("Cargando " + date + "...");
        body.removeAllViews();
        body.addView(tv("Cargando resultados de " + date + "...", 14, colSub(), false));

        getJson("/api/score?date=" + date, (json, err) -> {
            if (err != null) {
                showError(err);
                return;
            }
            scoreJson = json;
            render();
        });
    }

    private void renderScoreDetail() {
        if (scoreJson == null) {
            loadScore(resultsDate);
            return;
        }

        body.removeAllViews();
        JSONObject r = scoreJson;

        if (r.has("error")) {
            headerSub.setText(resultsDate);
            body.addView(backRow());
            body.addView(tv(r.optString("message", "Sin datos para ese dia."), 14, colSub(), false));
            return;
        }

        headerSub.setText(resultsDate + "  ·  " + r.optInt("settled", 0) + " con resultado");
        body.addView(backRow());

        LinearLayout summary = card();
        summary.addView(tv("Resumen del dia", 13, colSub(), false));
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(8), 0, 0);
        row.addView(statBox("FT", r.optDouble("pctFt", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(statBox("HT", r.optDouble("pctHt", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(statBox("Ambos", r.optDouble("pctBoth", 0) + "%", colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        summary.addView(row);
        body.addView(summary);

        JSONArray results = r.optJSONArray("results");
        if (results == null || results.length() == 0) {
            body.addView(tv("Sin partidos guardados ese dia.", 14, colSub(), false));
            return;
        }

        for (int i = 0; i < results.length(); i++) {
            JSONObject m = results.optJSONObject(i);
            if (m != null) body.addView(resultCard(m));
        }
    }

    private View backRow() {
        TextView back = tv("\u2190  Volver", 14, colAccent(), true);
        back.setPadding(dp(4), dp(2), dp(4), dp(12));
        back.setOnClickListener(v -> {
            resultsDate = null;
            scoreJson = null;
            render();
        });
        return back;
    }

    private View resultCard(JSONObject m) {
        LinearLayout c = card();

        c.addView(tv(str(m, "home", "?") + "  vs  " + str(m, "away", "?"), 15, colText(), true));

        String status = str(m, "status", "");
        if ("sin_resultado".equals(status)) {
            c.addView(tv("Resultado pendiente", 12, colSub(), false));
            return c;
        }
        if ("sin_pronostico".equals(status)) {
            c.addView(tv("Sin pronostico guardado", 12, colSub(), false));
            return c;
        }

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(8), 0, 0);

        row.addView(resultColumn("PRONOSTICO",
            str(m, "predHt", "-"), str(m, "predFt", "-"), null, null),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(resultColumn("REAL",
            str(m, "realHt", "-"), str(m, "realFt", "-"),
            str(m, "htStatus", "sin_datos"), str(m, "ftStatus", "")),
            new LinearLayout.LayoutParams(0, WRAP, 1f));

        c.addView(row);
        return c;
    }

    private View resultColumn(String label, String ht, String ft, String htStatus, String ftStatus) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);

        box.addView(tv(label, 10, colSub(), false));

        LinearLayout htRow = new LinearLayout(this);
        htRow.setOrientation(LinearLayout.HORIZONTAL);
        htRow.setGravity(Gravity.CENTER_VERTICAL);
        htRow.addView(tv("HT " + ht, 14, colText(), true));
        if (htStatus != null) htRow.addView(badge(htStatus));
        box.addView(htRow);

        LinearLayout ftRow = new LinearLayout(this);
        ftRow.setOrientation(LinearLayout.HORIZONTAL);
        ftRow.setGravity(Gravity.CENTER_VERTICAL);
        ftRow.addView(tv("FT " + ft, 14, colText(), true));
        if (ftStatus != null) ftRow.addView(badge(ftStatus));
        box.addView(ftRow);

        return box;
    }

    private View badge(String status) {
        String mark;
        int color;
        if ("acertado".equals(status)) {
            mark = "  \u2713";
            color = colOk();
        } else if ("fallado".equals(status)) {
            mark = "  \u2717";
            color = colBad();
        } else {
            mark = "  \u2013";
            color = colSub();
        }
        TextView t = tv(mark, 14, color, true);
        t.setPadding(dp(6), 0, 0, 0);
        return t;
    }

    /* ---------------------------------------------------------------- utilidades */

    private void showError(String message) {
        body.removeAllViews();
        headerSub.setText("Error de conexion");
        body.addView(tv("No se pudo cargar.", 16, colText(), true));
        TextView detail = tv(message, 12, colSub(), false);
        detail.setPadding(0, dp(6), 0, dp(16));
        body.addView(detail);

        TextView retry = tv("Reintentar", 14, colAccent(), true);
        retry.setPadding(dp(4), dp(8), dp(4), dp(8));
        retry.setOnClickListener(v -> reload());
        body.addView(retry);
    }

    private View sectionTitle(String s) {
        TextView t = tv(s, 13, colSub(), true);
        t.setPadding(dp(4), dp(6), 0, dp(8));
        return t;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(colCard());
        g.setCornerRadius(dp(14));
        g.setStroke(dp(1), colLine());
        c.setBackground(g);
        c.setPadding(dp(14), dp(12), dp(14), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, WRAP);
        lp.setMargins(0, 0, 0, dp(10));
        c.setLayoutParams(lp);
        return c;
    }

    private TextView tv(String text, float sizeSp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(sizeSp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private String localTime(String iso) {
        if (iso == null || iso.isEmpty()) return "-";
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US);
            Date d = in.parse(iso);
            if (d == null) return iso;
            SimpleDateFormat o = new SimpleDateFormat("dd/MM HH:mm", Locale.getDefault());
            return o.format(d);
        } catch (Exception e) {
            return iso;
        }
    }

    private String pct(double v) {
        return String.format(Locale.US, "%.0f%%", v * 100);
    }

    /**
     * org.json devuelve la cadena "null" cuando el valor es JSON null.
     * Sin esto, un descanso desconocido se pintaba como "HT null".
     */
    private String str(JSONObject o, String key, String fallback) {
        if (o == null || o.isNull(key)) return fallback;
        String v = o.optString(key, fallback);
        if (v == null) return fallback;
        v = v.trim();
        return v.isEmpty() || "null".equals(v) ? fallback : v;
    }
}
