package com.marcadorelite.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import android.widget.ImageView;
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
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Marcador Elite - pantalla unica.
 *
 *  - Sin boton "Cargar": los partidos se piden solos al abrir la app.
 *  - "Resultados", "Actualizar" y el tema viven en un menu lateral.
 *  - Partidos agrupados por competicion, con los equipos a la izquierda
 *    y una tabla HT / FT a la derecha.
 *  - La tarjeta muestra UN solo marcador por mercado. Al tocar el partido
 *    se abre el analisis con las tres alternativas mas probables.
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

    /** Escudos ya descargados. 120 entradas caben de sobra para un dia. */
    private final LruCache<String, Bitmap> logoCache = new LruCache<>(120);

    /** 4 hilos: 16 partidos son 32 escudos y no conviene abrir 32 hilos. */
    private final ExecutorService logoPool = Executors.newFixedThreadPool(4);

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

    private int colBg() { return dark ? 0xFF0B0F14 : 0xFFF2F4F7; }
    private int colCard() { return dark ? 0xFF141A21 : 0xFFFFFFFF; }
    private int colText() { return dark ? 0xFFECEFF3 : 0xFF16181B; }
    private int colSub() { return dark ? 0xFF8C95A1 : 0xFF5F6672; }
    private int colAccent() { return dark ? 0xFF3DDC84 : 0xFF2F6FED; }
    private int colOk() { return dark ? 0xFF3DDC84 : 0xFF1E8E3E; }
    private int colBad() { return dark ? 0xFFFF8A80 : 0xFFD93025; }
    private int colLine() { return dark ? 0xFF232B34 : 0xFFE3E7EC; }
    private int colChip() { return dark ? 0xFF1E262F : 0xFFEDF0F4; }
    private int colHt() { return dark ? 0xFFFFB74D : 0xFFB26A00; }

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
        body.setPadding(dp(10), dp(10), dp(10), dp(28));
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

        // Agrupado por competicion, conservando el orden de llegada.
        Map<String, List<JSONObject>> groups = new LinkedHashMap<>();
        for (int i = 0; i < matches.length(); i++) {
            JSONObject m = matches.optJSONObject(i);
            if (m == null) continue;
            String key = str(m, "leagueName", "-") + "|" + str(m, "country", "");
            List<JSONObject> list = groups.get(key);
            if (list == null) {
                list = new ArrayList<>();
                groups.put(key, list);
            }
            list.add(m);
        }

        for (List<JSONObject> list : groups.values()) {
            body.addView(leagueGroup(list));
        }

        TextView foot = tv("Version " + version + "  ·  " + from, 11, colSub(), false);
        foot.setPadding(dp(4), dp(8), 0, 0);
        body.addView(foot);
    }

    /** Cabecera de competicion + sus partidos, todo en una tarjeta. */
    private View leagueGroup(List<JSONObject> list) {
        JSONObject first = list.get(0);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(colCard());
        g.setCornerRadius(dp(14));
        card.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, WRAP);
        lp.setMargins(0, 0, 0, dp(10));
        card.setLayoutParams(lp);

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(dp(14), dp(11), dp(14), dp(9));

        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.addView(tv(str(first, "leagueName", "-"), 15, colText(), true));
        String country = str(first, "country", "");
        if (!country.isEmpty()) names.addView(tv(country, 11, colSub(), false));

        TextView count = tv(String.valueOf(list.size()), 12, colSub(), true);
        count.setPadding(dp(9), dp(2), dp(9), dp(2));
        GradientDrawable chip = new GradientDrawable();
        chip.setColor(colChip());
        chip.setCornerRadius(dp(9));
        count.setBackground(chip);

        head.addView(names, new LinearLayout.LayoutParams(0, WRAP, 1f));
        head.addView(count);
        card.addView(head);

        for (int i = 0; i < list.size(); i++) {
            if (i > 0) card.addView(divider());
            card.addView(matchRow(list.get(i)));
        }
        return card;
    }

    /**
     * Tabla compacta: equipos a la izquierda, columnas HT y FT a la derecha.
     *
     *           15:00 · 12.6%      HT    FT
     *  [esc] Toulouse                0     1
     *  [esc] PSG                     0     2
     */
    private View matchRow(JSONObject m) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), dp(8), dp(14), dp(8));

        String htScore = str(m, "htScore", "-");
        String ftScore = str(m, "ftScore", "-");

        // Cabecera: hora y probabilidad a la izquierda, nombres de columna a la derecha
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);

        String time = localTime(str(m, "kickoff", ""));
        TextView meta = tv(time + "  ·  " + fmtPct(m.optDouble("ftProbability", 0)), 10, colSub(), false);
        head.addView(meta, new LinearLayout.LayoutParams(0, WRAP, 1f));
        head.addView(colLabel("HT", colHt()));
        head.addView(colLabel("FT", colAccent()));
        col.addView(head);

        col.addView(teamScoreRow(m, "home", "homeLogo", htScore, ftScore, 0));
        col.addView(teamScoreRow(m, "away", "awayLogo", htScore, ftScore, 1));

        // Premier League: consulta el motor EXACTUS canario. Otras ligas
        // conservan el analisis original hasta disponer de validacion propia.
        col.setOnClickListener(v -> {
            if ("E0".equals(str(m, "league", "")) && m.optLong("id", 0) > 0) {
                loadExactusExplanation(m);
            } else {
                showExplanation(m);
            }
        });
        return col;
    }

    /** Una fila de la tabla: escudo + nombre, y su gol en HT y en FT. */
    private View teamScoreRow(JSONObject m, String nameKey, String logoKey,
                              String htScore, String ftScore, int idx) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(3), 0, dp(3));

        LinearLayout team = new LinearLayout(this);
        team.setOrientation(LinearLayout.HORIZONTAL);
        team.setGravity(Gravity.CENTER_VERTICAL);

        ImageView logo = new ImageView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(20), dp(20));
        lp.setMargins(0, 0, dp(8), 0);
        logo.setLayoutParams(lp);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setImageDrawable(placeholder());

        team.addView(logo);
        team.addView(tv(str(m, nameKey, "?"), 14, colText(), false));

        row.addView(team, new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(scoreCell(scorePart(htScore, idx), colHt(), false));
        row.addView(scoreCell(scorePart(ftScore, idx), colAccent(), true));

        loadLogo(logo, str(m, logoKey, ""));
        return row;
    }

    private View scoreCell(String value, int color, boolean bold) {
        TextView t = tv(value, 16, color, bold);
        t.setGravity(Gravity.CENTER);
        t.setLayoutParams(new LinearLayout.LayoutParams(dp(38), WRAP));
        return t;
    }

    private View colLabel(String s, int color) {
        TextView t = tv(s, 10, color, true);
        t.setGravity(Gravity.CENTER);
        t.setLayoutParams(new LinearLayout.LayoutParams(dp(38), WRAP));
        return t;
    }

    /** "0-2" -> "0" (idx 0) o "2" (idx 1). */
    private String scorePart(String score, int idx) {
        if (score == null) return "-";
        String[] p = score.split("-");
        if (p.length != 2) return "-";
        return p[idx];
    }

    private View divider() {
        View v = new View(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, Math.max(1, dp(1)));
        lp.setMargins(dp(14), 0, dp(14), 0);
        v.setLayoutParams(lp);
        v.setBackgroundColor(colLine());
        return v;
    }

    /* ---------------------------------------------------------------- analisis */

    /**
     * Dialogo con el porque del pronostico.
     * La tarjeta muestra un solo marcador; aqui van las tres alternativas.
     */
    private void showExplanation(JSONObject m) {
        JSONObject ex = m.optJSONObject("explain");
        if (ex == null) return;

        Dialog d = new Dialog(this);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);

        ScrollView scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(colCard());
        bg.setCornerRadius(dp(16));
        box.setBackground(bg);
        box.setPadding(dp(18), dp(18), dp(18), dp(14));

        box.addView(tv(str(m, "home", "?") + "  vs  " + str(m, "away", "?"), 17, colText(), true));
        TextView sub = tv(str(m, "leagueName", ""), 12, colSub(), false);
        sub.setPadding(0, dp(2), 0, dp(6));
        box.addView(sub);

        box.addView(marketBlock("FINAL", ex.optJSONObject("ft")));
        box.addView(marketBlock("DESCANSO", ex.optJSONObject("ht")));

        box.addView(sectionTitle("Por que"));

        JSONArray lines = ex.optJSONArray("lines");
        if (lines != null) {
            for (int i = 0; i < lines.length(); i++) {
                TextView l = tv("\u2022  " + lines.optString(i), 12, colSub(), false);
                l.setPadding(0, dp(2), 0, dp(2));
                box.addView(l);
            }
        }

        box.addView(technicalBlock(ex.optJSONObject("inputs")));

        TextView close = tv("Cerrar", 14, colAccent(), true);
        close.setGravity(Gravity.END);
        close.setPadding(0, dp(16), 0, 0);
        close.setOnClickListener(v -> d.dismiss());
        box.addView(close);

        scroll.addView(box);
        d.setContentView(scroll);
        d.show();

        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawableResource(android.R.color.transparent);
            int width = (int) (getResources().getDisplayMetrics().widthPixels * 0.92);
            w.setLayout(width, WRAP);
        }
    }

    /**
     * Solicita EXACTUS solo para Premier League (E0). Si el Worker aun no
     * tiene desplegada la ruta canaria, la app conserva el analisis legacy.
     */
    private void loadExactusExplanation(JSONObject match) {
        long fixtureId = match.optLong("id", 0);
        if (fixtureId <= 0) {
            showExplanation(match);
            return;
        }
        android.app.ProgressDialog progress = new android.app.ProgressDialog(this);
        progress.setMessage("Calculando con EXACTUS...");
        progress.setCancelable(false);
        progress.show();
        getJson("/api/exactus/predict?fixture=" + fixtureId, (json, error) -> {
            if (isFinishing()) return;
            if (progress.isShowing()) progress.dismiss();
            if (error != null || json == null || !json.optBoolean("available", false)) {
                String reason = error != null ? error :
                    str(json, "reason", str(json, "message", "historial insuficiente"));
                android.widget.Toast.makeText(this,
                    "EXACTUS no disponible (" + reason + "). Se conserva el análisis actual.",
                    android.widget.Toast.LENGTH_LONG).show();
                showExplanation(match);
                return;
            }
            showExactusExplanation(match, json);
        });
    }

    /** Presenta los cinco marcadores de la distribucion EXACTUS, sin mezclar cuotas. */
    private void showExactusExplanation(JSONObject match, JSONObject result) {
        Dialog d = new Dialog(this);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        ScrollView scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(colCard());
        bg.setCornerRadius(dp(16));
        box.setBackground(bg);
        box.setPadding(dp(18), dp(18), dp(18), dp(14));
        box.addView(tv(str(match, "home", "?") + "  vs  " +
            str(match, "away", "?"), 18, colText(), true));
        box.addView(tv("EXACTUS · Dixon-Coles (rho = 0)", 12, colAccent(), true));
        box.addView(tv(str(match, "leagueName", "Premier League") + " · " +
            localTime(str(result, "kickoff", "")), 11, colSub(), false));

        JSONArray top = result.optJSONArray("top5");
        if (top != null) {
            for (int i = 0; i < top.length(); i++) {
                JSONObject item = top.optJSONObject(i);
                if (item == null) continue;
                double probability = item.optDouble("probability", 0) * 100.0;
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(0, dp(10), 0, dp(10));
                TextView rank = tv("#" + (i + 1), 12, colSub(), true);
                rank.setLayoutParams(new LinearLayout.LayoutParams(dp(34), WRAP));
                TextView scoreView = tv(str(item, "score", "-"), 20, colAccent(), true);
                scoreView.setLayoutParams(new LinearLayout.LayoutParams(0, WRAP, 1f));
                row.addView(rank);
                row.addView(scoreView);
                row.addView(tv(String.format(Locale.US, "%.2f%%", probability),
                    13, colText(), true));
                box.addView(row);
                if (i < top.length() - 1) box.addView(divider());
            }
        }

        JSONObject rates = result.optJSONObject("rates");
        if (rates != null) {
            box.addView(sectionTitle("Parámetros del modelo"));
            box.addView(techLine("Goles esperados",
                String.format(Locale.US, "%.2f - %.2f",
                    rates.optDouble("lambdaHome", 0), rates.optDouble("lambdaAway", 0))));
            box.addView(techLine("Historial previo",
                result.optInt("historyMatches", 0) + " partidos"));
            box.addView(techLine("Muestra local/visita",
                rates.optInt("homeMatches", 0) + " / " + rates.optInt("awayMatches", 0)));
        }

        box.addView(sectionTitle("Control estadístico"));
        box.addView(techLine("rho", "0 · valor por defecto validado"));
        box.addView(techLine("Masa omitida",
            String.format(Locale.US, "%.3f%%", result.optDouble("omittedMass", 0) * 100.0)));
        JSONArray seasons = result.optJSONArray("seasons");
        if (seasons != null) {
            StringBuilder seasonText = new StringBuilder();
            for (int i = 0; i < seasons.length(); i++) {
                if (i > 0) seasonText.append(", ");
                seasonText.append(seasons.optString(i));
            }
            box.addView(techLine("Temporadas", seasonText.toString()));
        }
        box.addView(tv("Motor experimental validado únicamente para Premier League. " +
            "Probabilidades estadísticas, no garantías.", 11, colSub(), false));
        TextView close = tv("Cerrar", 14, colAccent(), true);
        close.setGravity(Gravity.END);
        close.setPadding(0, dp(16), 0, 0);
        close.setOnClickListener(v -> d.dismiss());
        box.addView(close);
        scroll.addView(box);
        d.setContentView(scroll);
        d.show();
        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawableResource(android.R.color.transparent);
            int width = (int) (getResources().getDisplayMetrics().widthPixels * 0.92);
            w.setLayout(width, WRAP);
        }
    }

    /** Marcador elegido + las tres alternativas mas probables. */
    private View marketBlock(String label, JSONObject mk) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(0, dp(10), 0, dp(4));
        if (mk == null) return c;

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(tv(label, 11, colSub(), true), new LinearLayout.LayoutParams(0, WRAP, 1f));
        top.addView(tv(str(mk, "score", "-"), 20, colAccent(), true));
        top.addView(tv("  " + fmtPct(mk.optDouble("probability", 0)), 12, colSub(), false));
        c.addView(top);

        JSONArray alts = mk.optJSONArray("alternatives");
        if (alts != null && alts.length() > 0) {
            LinearLayout chips = new LinearLayout(this);
            chips.setOrientation(LinearLayout.HORIZONTAL);
            chips.setPadding(0, dp(8), 0, 0);
            for (int i = 0; i < alts.length(); i++) {
                JSONObject a = alts.optJSONObject(i);
                if (a == null) continue;
                chips.addView(chip(str(a, "score", "-") + "  " + fmtPct(a.optDouble("probability", 0))));
            }
            c.addView(chips);
        }
        return c;
    }

    private View chip(String text) {
        TextView t = tv(text, 11, colText(), false);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(6), dp(6), dp(6), dp(6));
        GradientDrawable g = new GradientDrawable();
        g.setColor(colChip());
        g.setCornerRadius(dp(8));
        t.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, WRAP, 1f);
        lp.setMargins(dp(2), 0, dp(2), 0);
        t.setLayoutParams(lp);
        return t;
    }

    /** Datos crudos, plegados por defecto. */
    private View technicalBlock(JSONObject in) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        if (in == null) return c;

        TextView toggle = tv("\u25B8  Ver datos tecnicos", 12, colAccent(), true);
        toggle.setPadding(0, dp(14), 0, dp(4));
        c.addView(toggle);

        LinearLayout detail = new LinearLayout(this);
        detail.setOrientation(LinearLayout.VERTICAL);
        detail.setVisibility(View.GONE);
        c.addView(detail);

        JSONObject league = in.optJSONObject("league");
        JSONObject home = in.optJSONObject("home");
        JSONObject away = in.optJSONObject("away");
        JSONObject half = in.optJSONObject("half");

        if (league != null) {
            detail.addView(techLine("Media liga",
                "local " + league.optDouble("avgHome", 0) + "  ·  visitante " + league.optDouble("avgAway", 0)));
        }
        if (home != null) {
            detail.addView(techLine("Local",
                home.optInt("played", 0) + " partidos  ·  marca " + home.optDouble("attack", 0)
                    + "  ·  encaja " + home.optDouble("defence", 0)));
        }
        if (away != null) {
            detail.addView(techLine("Visitante",
                away.optInt("played", 0) + " partidos  ·  marca " + away.optDouble("attack", 0)
                    + "  ·  encaja " + away.optDouble("defence", 0)));
        }
        if (half != null) {
            JSONObject hh = half.optJSONObject("home");
            JSONObject ha = half.optJSONObject("away");
            if (hh != null) {
                detail.addView(techLine("Local 1T",
                    hh.optInt("played", 0) + " partidos  ·  marca " + hh.optDouble("attack", 0)
                        + "  ·  encaja " + hh.optDouble("defence", 0)));
            }
            if (ha != null) {
                detail.addView(techLine("Visitante 1T",
                    ha.optInt("played", 0) + " partidos  ·  marca " + ha.optDouble("attack", 0)
                        + "  ·  encaja " + ha.optDouble("defence", 0)));
            }
        } else {
            detail.addView(techLine("Descanso", "sin datos: reparto fijo del 45%"));
        }

        toggle.setOnClickListener(v -> {
            boolean open = detail.getVisibility() == View.VISIBLE;
            detail.setVisibility(open ? View.GONE : View.VISIBLE);
            toggle.setText(open ? "\u25B8  Ver datos tecnicos" : "\u25BE  Ocultar datos tecnicos");
        });

        return c;
    }

    private View techLine(String label, String value) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(2), 0, dp(2));

        TextView l = tv(label, 11, colSub(), true);
        l.setLayoutParams(new LinearLayout.LayoutParams(dp(88), WRAP));
        row.addView(l);
        row.addView(tv(value, 11, colSub(), false), new LinearLayout.LayoutParams(0, WRAP, 1f));
        return row;
    }

    /* ---------------------------------------------------------------- escudos */

    /** Una linea de equipo: escudo + nombre. */
    private void bindTeam(LinearLayout parent, String name, String logoUrl) {
        LinearLayout line = new LinearLayout(this);
        line.setOrientation(LinearLayout.HORIZONTAL);
        line.setGravity(Gravity.CENTER_VERTICAL);

        ImageView logo = new ImageView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(20), dp(20));
        lp.setMargins(0, dp(2), dp(8), dp(2));
        logo.setLayoutParams(lp);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setImageDrawable(placeholder());

        line.addView(logo);
        line.addView(tv(name, 14, colText(), false));
        parent.addView(line);

        loadLogo(logo, logoUrl);
    }

    private GradientDrawable placeholder() {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(colChip());
        return g;
    }

    /**
     * Descarga el escudo en segundo plano y lo pinta en el hilo de UI.
     * El tag guarda la URL: si la vista ya se repinto con otro equipo,
     * la respuesta vieja se descarta en vez de pisar la imagen correcta.
     */
    private void loadLogo(ImageView iv, String url) {
        if (url == null || url.isEmpty()) return;

        Bitmap cached = logoCache.get(url);
        if (cached != null) {
            iv.setImageBitmap(cached);
            return;
        }

        iv.setTag(url);
        logoPool.execute(() -> {
            Bitmap bmp = null;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setRequestProperty("User-Agent", "Mozilla/5.0");
                InputStream in = c.getInputStream();
                bmp = BitmapFactory.decodeStream(in);
                in.close();
                c.disconnect();
            } catch (Exception ignored) {
                // Sin escudo se queda el circulo de relleno.
            }
            if (bmp == null) return;

            logoCache.put(url, bmp);
            final Bitmap b = bmp;
            runOnUiThread(() -> {
                if (url.equals(iv.getTag())) iv.setImageBitmap(b);
            });
        });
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
        row2.addView(statBox("FT", fmtPct(t.optDouble("pctFt", 0)), colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row2.addView(statBox("HT", fmtPct(t.optDouble("pctHt", 0)), colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row2.addView(statBox("Ambos", fmtPct(t.optDouble("pctBoth", 0)), colAccent()),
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
        top.addView(tv(fmtPct(d.optDouble("pctFt", 0)) + " FT", 13, colAccent(), true));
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
        row.addView(statBox("FT", fmtPct(r.optDouble("pctFt", 0)), colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(statBox("HT", fmtPct(r.optDouble("pctHt", 0)), colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(statBox("Ambos", fmtPct(r.optDouble("pctBoth", 0)), colAccent()),
            new LinearLayout.LayoutParams(0, WRAP, 1f));
        summary.addView(row);
        body.addView(summary);

        JSONArray results = r.optJSONArray("results");
        if (results == null || results.length() == 0) {
            body.addView(tv("Sin partidos guardados ese dia.", 14, colSub(), false));
            return;
        }

        // Mismo formato compacto: equipos a la izquierda, resultado a la derecha.
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setColor(colCard());
        g.setCornerRadius(dp(14));
        list.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, WRAP);
        lp.setMargins(0, 0, 0, dp(10));
        list.setLayoutParams(lp);

        int shown = 0;
        for (int i = 0; i < results.length(); i++) {
            JSONObject m = results.optJSONObject(i);
            if (m == null) continue;
            if (shown > 0) list.addView(divider());
            list.addView(resultRow(m));
            shown++;
        }
        body.addView(list);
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

    private View resultRow(JSONObject m) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(14), dp(9), dp(14), dp(9));

        LinearLayout teams = new LinearLayout(this);
        teams.setOrientation(LinearLayout.VERTICAL);
        bindTeam(teams, str(m, "home", "?"), str(m, "homeLogo", ""));
        bindTeam(teams, str(m, "away", "?"), str(m, "awayLogo", ""));

        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.END);

        String status = str(m, "status", "");

        if ("sin_resultado".equals(status)) {
            TextView t = tv("Pendiente", 12, colSub(), false);
            t.setGravity(Gravity.END);
            right.addView(t);
            right.addView(tv("pron " + str(m, "predFt", "-"), 10, colSub(), false));
        } else if ("sin_pronostico".equals(status)) {
            TextView t = tv("Sin pronostico", 12, colSub(), false);
            t.setGravity(Gravity.END);
            right.addView(t);
        } else {
            LinearLayout ftRow = new LinearLayout(this);
            ftRow.setOrientation(LinearLayout.HORIZONTAL);
            ftRow.setGravity(Gravity.END);
            TextView ft = tv(str(m, "realFt", "-"), 17, colText(), true);
            ftRow.addView(ft);
            ftRow.addView(badge(str(m, "ftStatus", "")));
            right.addView(ftRow);

            LinearLayout htRow = new LinearLayout(this);
            htRow.setOrientation(LinearLayout.HORIZONTAL);
            htRow.setGravity(Gravity.END);
            TextView ht = tv("HT " + str(m, "realHt", "-"), 11, colSub(), false);
            htRow.addView(ht);
            htRow.addView(badge(str(m, "htStatus", "sin_datos")));
            right.addView(htRow);

            TextView pron = tv("pron " + str(m, "predFt", "-"), 10, colSub(), false);
            pron.setGravity(Gravity.END);
            right.addView(pron);
        }

        row.addView(teams, new LinearLayout.LayoutParams(0, WRAP, 1f));
        row.addView(right, new LinearLayout.LayoutParams(WRAP, WRAP));
        return row;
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
        TextView t = tv(mark, 13, color, true);
        t.setPadding(dp(5), 0, 0, 0);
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
        if (bold) t.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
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
            SimpleDateFormat o = new SimpleDateFormat("HH:mm", Locale.getDefault());
            return o.format(d);
        } catch (Exception e) {
            return iso;
        }
    }

    private String fmtPct(double v) {
        return String.format(Locale.US, "%.1f%%", v);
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
