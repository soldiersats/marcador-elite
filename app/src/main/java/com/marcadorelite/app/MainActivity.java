package com.marcadorelite.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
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

import java.net.Inet4Address;
import java.net.InetAddress;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.Dns;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Marcador Elite - pantalla unica.
 *
 *  - Sin boton "Cargar": los partidos se piden solos al abrir la app.
 *  - "Resultados", "Actualizar" y el tema viven en un menu lateral.
 *  - Partidos agrupados por competicion, con los equipos a la izquierda
 *    y el pronostico a la derecha (tarjetas compactas).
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
    private TextView drawerTitle;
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

    /**
     * Cliente HTTP unico para todo el Worker.
     *
     * Fuerza IPv4: algunos operadores anuncian IPv6 sin rutas validas y
     * HttpURLConnection no cae a IPv4, de ahi los "Connection reset" al
     * cargar /api/today. OkHttp si permite elegir la familia de direcciones.
     */
    private final OkHttpClient http = new OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .dns(hostname -> {
            List<InetAddress> all = Dns.SYSTEM.lookup(hostname);
            List<InetAddress> v4 = new ArrayList<>();
            for (InetAddress a : all) {
                if (a instanceof Inet4Address) v4.add(a);
            }
            return v4.isEmpty() ? all : v4;
        })
        .build();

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

    @Override
    protected void onDestroy() {
        super.onDestroy();
        logoPool.shutdownNow();
        http.dispatcher().executorService().shutdown();
        http.connectionPool().evictAll();
    }

    private String todayIso() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /* ---------------------------------------------------------------- colores */

    private int colBg() { return dark ? 0xFF0B1512 : 0xFFF6F8F7; }
    private int colCard() { return dark ? 0xFF12201B : 0xFFFFFFFF; }
    private int colText() { return dark ? 0xFFE6F1EC : 0xFF172B24; }
    private int colSub() { return dark ? 0xFF91A69C : 0xFF65786F; }
    private int colAccent() { return dark ? 0xFF3ECF8E : 0xFF159D68; }
    private int colOk() { return dark ? 0xFF3ECF8E : 0xFF16865B; }
    private int colBad() { return dark ? 0xFFFF8A80 : 0xFFD94C4C; }
    private int colLine() { return dark ? 0xFF263B32 : 0xFFE2EBE6; }
    private int colChip() { return dark ? 0xFF1D3028 : 0xFFECF5F0; }
    private int colHt() { return dark ? 0xFFF2C879 : 0xFF9A6A18; }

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
        headerTitle = tv("Partidos de hoy", 18, colText(), true);
        headerSub = tv("", 12, colSub(), false);
        titles.addView(headerTitle);
        titles.addView(headerSub);

        TextView refresh = tv("\u21BB", 24, colAccent(), true);
        refresh.setGravity(Gravity.CENTER);
        refresh.setPadding(dp(10), dp(4), dp(10), dp(4));
        refresh.setOnClickListener(v -> reload());

        // Icono vectorial dibujado: sol con rayos o luna creciente de trazo fino.
        ThemeToggleView themeButton = new ThemeToggleView();
        GradientDrawable themeBg = new GradientDrawable();
        themeBg.setShape(GradientDrawable.OVAL);
        themeBg.setColor(colChip());
        themeButton.setBackground(themeBg);
        themeButton.setContentDescription(dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro");
        themeButton.setOnClickListener(v -> toggleTheme());
        header.addView(burger);
        header.addView(titles, new LinearLayout.LayoutParams(0, WRAP, 1f));
        header.addView(refresh);
        LinearLayout.LayoutParams themeLp = new LinearLayout.LayoutParams(dp(40), dp(40));
        themeLp.leftMargin = dp(6);
        header.addView(themeButton, themeLp);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        final float[] pullStart = {-1f};
        scroll.setOnTouchListener((v, event) -> {
            if (event.getAction() == android.view.MotionEvent.ACTION_DOWN) {
                pullStart[0] = event.getY();
            } else if (event.getAction() == android.view.MotionEvent.ACTION_UP) {
                if (pullStart[0] >= 0 && scroll.getScrollY() == 0
                    && event.getY() - pullStart[0] > dp(88)) {
                    reload();
                }
                pullStart[0] = -1f;
            } else if (event.getAction() == android.view.MotionEvent.ACTION_CANCEL) {
                pullStart[0] = -1f;
            }
            return false;
        });
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(10), dp(10), dp(10), dp(28));
        scroll.addView(body);

        column.addView(header);
        column.addView(scroll, new LinearLayout.LayoutParams(MATCH, 0, 1f));
        root.addView(column);

        // El drawer se recrea oculto: el estado anterior ya no aplica.
        drawerOpen = false;
        buildDrawer();
        setContentView(root);
    }

    private String currentScreenTitle() {
        return "results".equals(screen) ? "Historial" : "Partidos de hoy";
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

        drawerTitle = tv(currentScreenTitle(), 20, colText(), true);
        drawerTitle.setPadding(dp(20), dp(6), dp(20), dp(2));
        TextView brandSub = tv("Navegación", 12, colSub(), false);
        brandSub.setPadding(dp(20), 0, dp(20), dp(18));

        drawerPanel.addView(drawerTitle);
        drawerPanel.addView(brandSub);
        drawerPanel.addView(drawerItem("Partidos de hoy", () -> {
            toggleDrawer(false);
            screen = "today";
            resultsDate = null;
            render();
        }));
        drawerPanel.addView(drawerItem("Historial", () -> {
            toggleDrawer(false);
            screen = "results";
            resultsDate = null;
            render();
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

    /** Icono limpio de tema: sol geométrico y luna creciente, sin glifos tipográficos. */
    private class ThemeToggleView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        ThemeToggleView() {
            super(MainActivity.this);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            float unit = dp(1);
            p.setColor(colAccent());
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(dp(2));
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);

            if (!dark) {
                canvas.drawCircle(cx, cy, 6.2f * unit, p);
                for (int i = 0; i < 8; i++) {
                    double a = Math.PI * i / 4.0;
                    float x1 = cx + 10f * unit * (float)Math.cos(a);
                    float y1 = cy + 10f * unit * (float)Math.sin(a);
                    float x2 = cx + 13f * unit * (float)Math.cos(a);
                    float y2 = cy + 13f * unit * (float)Math.sin(a);
                    canvas.drawLine(x1, y1, x2, y2, p);
                }
            } else {
                Path moon = new Path();
                moon.moveTo(cx + 5.8f * unit, cy - 10f * unit);
                moon.cubicTo(cx - 7.5f * unit, cy - 9f * unit,
                    cx - 8.5f * unit, cy + 8.5f * unit,
                    cx + 5.8f * unit, cy + 10f * unit);
                moon.cubicTo(cx - 1.2f * unit, cy + 4.8f * unit,
                    cx - 1.2f * unit, cy - 4.8f * unit,
                    cx + 5.8f * unit, cy - 10f * unit);
                canvas.drawPath(moon, p);
            }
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
        if (drawerTitle != null) drawerTitle.setText(currentScreenTitle());
        if ("results".equals(screen)) {
            headerTitle.setText("Historial");
            if (resultsDate != null) {
                renderScoreDetail();
            } else if (historyJson == null) {
                loadHistory();
            } else {
                renderHistory();
            }
        } else {
            headerTitle.setText("Partidos de hoy");
            if (todayJson == null) {
                loadToday();
            } else {
                renderToday();
            }
        }
    }
    /* ---------------------------------------------------------------- red */

    private interface JsonCallback {
        void onResult(JSONObject json, Exception error);
    }

    private void getJson(String path, JsonCallback cb) {
        new Thread(() -> {
            JSONObject json = null;
            Exception err = null;
            try {
                json = new JSONObject(httpGet(baseUrl + path));
            } catch (Exception e) {
                err = e;
            }
            final JSONObject j = json;
            final Exception er = err;
            runOnUiThread(() -> cb.onResult(j, er));
        }).start();
    }

    /** Error HTTP con su codigo y, si el Worker lo envia, los segundos de espera. */
    private static class HttpError extends Exception {
        final int code;
        final int retryAfter;
        final String body;

        HttpError(int code, int retryAfter, String body) {
            super("HTTP " + code);
            this.code = code;
            this.retryAfter = retryAfter;
            this.body = body;
        }
    }

    private String httpGet(String url) throws Exception {
        Request req = new Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .header("User-Agent", "MarcadorElite/1.0")
            .build();

        try (Response res = http.newCall(req).execute()) {
            ResponseBody rb = res.body();
            String text = rb == null ? "" : rb.string();
            if (!res.isSuccessful()) {
                throw new HttpError(res.code(), retryAfterOf(text), text);
            }
            return text;
        }
    }

    /** Lee retryAfter del JSON del Worker. Si no viene, un 429 espera 60 s. */
    private int retryAfterOf(String body) {
        try {
            JSONObject j = new JSONObject(body);
            int s = j.optInt("retryAfter", 0);
            if (s > 0) return s;
        } catch (Exception ignored) {
            // Cuerpo no JSON: se aplica el valor por defecto.
        }
        return 60;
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
        headerSub.setText(date + "  |  " + n + " partidos  |  " + from);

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

        TextView foot = tv("Version " + version + "  |  " + from, 11, colSub(), false);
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
     *           15:00 | 12.6%      HT    FT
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

        JSONObject bo = m.optJSONObject("bookOdds");

        String time = localTime(str(m, "kickoff", ""));
        String metaText = time + "  |  " + fmtPct(m.optDouble("ftProbability", 0))
            + "  |  justa " + fmtOdd(m.optJSONObject("fairOdds"), "ft");
        if (bo != null) {
            String bookFt = fmtOdd(bo, "ft");
            if (!"-".equals(bookFt)) {
                metaText += "  |  " + str(bo, "bookTitle", "Casa") + " " + bookFt;
            }
        }
        TextView meta = tv(metaText, 10, colSub(), false);
        head.addView(meta, new LinearLayout.LayoutParams(0, WRAP, 1f));
        head.addView(colLabel("HT", colHt()));
        head.addView(colLabel("FT", colAccent()));
        col.addView(head);

        col.addView(teamScoreRow(m, "home", "homeLogo", htScore, ftScore, 0));
        col.addView(teamScoreRow(m, "away", "awayLogo", htScore, ftScore, 1));

        // Recomendacion de goles totales del partido, debajo de los equipos.
        JSONObject lean = m.optJSONObject("totalGoalsLean");
        if (lean != null) {
            double p = lean.optDouble("probability", 0);
            boolean over = "over".equals(lean.optString("side", ""));
            String lineTxt = String.format(Locale.US, "%.1f", lean.optDouble("line", 2.5)).replace('.', ',');
            TextView goals = tv("Total goles " + (over ? "Más" : "Menos") + " (" + lineTxt + ") · " + fmtPct(p),
                10, colAccent(), false);
            goals.setPadding(0, dp(4), 0, 0);
            col.addView(goals);
        }

        // Cuotas de la casa, si el Worker las ha encontrado
        if (bo != null) {
            String line;
            if (hasAny(bo, "home", "draw", "away")) {
                line = str(bo, "bookTitle", "Casa") + "   "
                    + fmtOdd(bo, "home") + "  |  " + fmtOdd(bo, "draw") + "  |  " + fmtOdd(bo, "away");
            } else {
                line = str(bo, "bookTitle", "Casa") + "   FT " + fmtOdd(bo, "ft")
                    + "  |  HT " + fmtOdd(bo, "ht");
            }
            TextView odds = tv(line, 10, colSub(), false);
            odds.setGravity(Gravity.END);
            odds.setPadding(0, dp(4), 0, 0);
            col.addView(odds);
        }

        // Tocar el partido abre el analisis con las tres alternativas.
        col.setOnClickListener(v -> showExplanation(m));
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

        // Goles del equipo: Mas/Menos (1,5) con su probabilidad.
        double over15 = m.optDouble(nameKey + "GoalsOver15", -1);
        if (over15 >= 0) {
            boolean over = over15 >= 50;
            // Formato corto por equipo: +1,5 52%  /  -1,5 65%
            String label = (over ? "+" : "-") + "1,5 " + fmtPct(over ? over15 : 100 - over15);
            TextView g = tv(label, 9, over ? colAccent() : colSub(), false);
            g.setPadding(dp(6), 0, 0, 0);
            g.setSingleLine(true);
            team.addView(g);
        }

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
        if (ex == null) {
            toast("Este partido no trae analisis.");
            return;
        }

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
        box.addView(oddsBlock(m.optJSONObject("fairOdds"), m.optJSONObject("bookOdds")));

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

    /** Cuota justa implicita del modelo (1 / probabilidad) y, si hay, la de la casa. */
    private View oddsBlock(JSONObject o, JSONObject bo) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(0, dp(12), 0, dp(4));
        if (o == null) return c;

        c.addView(tv("CUOTA JUSTA", 11, colSub(), true));

        // El Worker solo publica ft y ht: la fila 1/X/2 se pinta si existe.
        if (hasAny(o, "home", "draw", "away")) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, dp(6), 0, 0);
            row.addView(oddCell("1", o, "home"));
            row.addView(oddCell("X", o, "draw"));
            row.addView(oddCell("2", o, "away"));
            c.addView(row);
        }

        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        row2.setPadding(0, dp(6), 0, 0);
        row2.addView(oddCell("FT", o, "ft"));
        row2.addView(oddCell("HT", o, "ht"));
        c.addView(row2);

        if (bo != null) {
            TextView lbl = tv(str(bo, "bookTitle", "Casa").toUpperCase(), 11, colSub(), true);
            lbl.setPadding(0, dp(12), 0, 0);
            c.addView(lbl);

            if (hasAny(bo, "home", "draw", "away")) {
                LinearLayout row3 = new LinearLayout(this);
                row3.setOrientation(LinearLayout.HORIZONTAL);
                row3.setPadding(0, dp(6), 0, 0);
                row3.addView(oddCell("1", bo, "home"));
                row3.addView(oddCell("X", bo, "draw"));
                row3.addView(oddCell("2", bo, "away"));
                c.addView(row3);
            }

            LinearLayout row4 = new LinearLayout(this);
            row4.setOrientation(LinearLayout.HORIZONTAL);
            row4.setPadding(0, dp(6), 0, 0);
            row4.addView(oddCell("FT", bo, "ft"));
            row4.addView(oddCell("HT", bo, "ht"));
            c.addView(row4);

            JSONObject ev = bo.optJSONObject("ev");
            if (ev != null) {
                TextView evl = tv("VALOR (EV)", 11, colSub(), true);
                evl.setPadding(0, dp(12), 0, 0);
                c.addView(evl);

                if (hasAny(ev, "home", "draw", "away")) {
                    LinearLayout row5 = new LinearLayout(this);
                    row5.setOrientation(LinearLayout.HORIZONTAL);
                    row5.setPadding(0, dp(6), 0, 0);
                    row5.addView(evCell("1", ev, "home"));
                    row5.addView(evCell("X", ev, "draw"));
                    row5.addView(evCell("2", ev, "away"));
                    c.addView(row5);
                }

                LinearLayout row6 = new LinearLayout(this);
                row6.setOrientation(LinearLayout.HORIZONTAL);
                row6.setPadding(0, dp(6), 0, 0);
                row6.addView(evCell("FT", ev, "ft"));
                row6.addView(evCell("HT", ev, "ht"));
                c.addView(row6);
            }
        }

        return c;
    }

    private View oddCell(String label, JSONObject o, String key) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setLayoutParams(new LinearLayout.LayoutParams(0, WRAP, 1f));
        box.addView(tv(fmtOdd(o, key), 15, colText(), true));
        box.addView(tv(label, 10, colSub(), false));
        return box;
    }

    /** Valor esperado: verde si es positivo, rojo si es negativo. */
    private View evCell(String label, JSONObject ev, String key) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setLayoutParams(new LinearLayout.LayoutParams(0, WRAP, 1f));

        boolean has = ev != null && !ev.isNull(key);
        double v = has ? ev.optDouble(key, 0) : 0;
        String text = has ? String.format(Locale.US, "%+.1f%%", v * 100) : "-";
        int color = has ? (v > 0 ? colOk() : colBad()) : colSub();

        box.addView(tv(text, 13, color, true));
        box.addView(tv(label, 10, colSub(), false));
        return box;
    }

    private String fmtOdd(JSONObject o, String key) {
        if (o == null || o.isNull(key)) return "-";
        double v = o.optDouble(key, 0);
        if (v <= 0) return "-";
        return String.format(Locale.US, "%.2f", v);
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
                "local " + league.optDouble("avgHome", 0) + "  |  visitante " + league.optDouble("avgAway", 0)));
        }
        if (home != null) {
            detail.addView(techLine("Local",
                home.optInt("played", 0) + " partidos  |  marca " + home.optDouble("attack", 0)
                    + "  |  encaja " + home.optDouble("defence", 0)));
        }
        if (away != null) {
            detail.addView(techLine("Visitante",
                away.optInt("played", 0) + " partidos  |  marca " + away.optDouble("attack", 0)
                    + "  |  encaja " + away.optDouble("defence", 0)));
        }
        if (half != null) {
            JSONObject hh = half.optJSONObject("home");
            JSONObject ha = half.optJSONObject("away");
            if (hh != null) {
                detail.addView(techLine("Local 1T",
                    hh.optInt("played", 0) + " partidos  |  marca " + hh.optDouble("attack", 0)
                        + "  |  encaja " + hh.optDouble("defence", 0)));
            }
            if (ha != null) {
                detail.addView(techLine("Visitante 1T",
                    ha.optInt("played", 0) + " partidos  |  marca " + ha.optDouble("attack", 0)
                        + "  |  encaja " + ha.optDouble("defence", 0)));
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
            Request req = new Request.Builder()
                .url(url)
                .header("User-Agent", "Mozilla/5.0")
                .build();
            try (Response res = http.newCall(req).execute()) {
                ResponseBody rb = res.body();
                if (res.isSuccessful() && rb != null) {
                    bmp = BitmapFactory.decodeStream(rb.byteStream());
                }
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
            + "  |  FT " + d.optInt("hitFt", 0)
            + "  |  HT " + d.optInt("hitHt", 0);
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

        headerSub.setText(resultsDate + "  |  " + r.optInt("settled", 0) + " con resultado");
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

    private void showError(Exception e) {
        body.removeAllViews();

        int code = e instanceof HttpError ? ((HttpError) e).code : 0;
        int wait = e instanceof HttpError ? ((HttpError) e).retryAfter : 0;
        boolean limited = code == 429;

        headerSub.setText(limited ? "Limite de peticiones" : "Error de conexion");
        body.addView(tv(limited ? "Demasiadas peticiones" : "No se pudo cargar.", 16, colText(), true));

        TextView detail = tv(describe(e), 12, colSub(), false);
        detail.setPadding(0, dp(6), 0, dp(16));
        body.addView(detail);

        TextView retry = tv("Reintentar", 14, colAccent(), true);
        retry.setPadding(dp(4), dp(8), dp(4), dp(8));
        retry.setOnClickListener(v -> reload());
        body.addView(retry);

        // En un 429 el boton queda bloqueado el tiempo que pida el servidor.
        if (limited && wait > 0) {
            retry.setEnabled(false);
            retry.setAlpha(0.4f);
            retry.setText("Reintentar en " + wait + " s");
            countdown(retry, wait);
        }
    }

    /** Baja el contador del boton segundo a segundo y lo reactiva al llegar a cero. */
    private void countdown(TextView retry, int seconds) {
        final Handler h = new Handler(Looper.getMainLooper());
        final int[] left = { seconds };
        Runnable tick = new Runnable() {
            @Override
            public void run() {
                if (retry.getParent() == null) return; // la vista ya no esta en pantalla
                left[0]--;
                if (left[0] <= 0) {
                    retry.setEnabled(true);
                    retry.setAlpha(1f);
                    retry.setText("Reintentar");
                } else {
                    retry.setText("Reintentar en " + left[0] + " s");
                    h.postDelayed(this, 1000);
                }
            }
        };
        h.postDelayed(tick, 1000);
    }

    /** Mensaje legible: usa el del Worker si viene en el JSON de error. */
    private String describe(Exception e) {
        if (e instanceof HttpError) {
            HttpError he = (HttpError) e;
            try {
                JSONObject j = new JSONObject(he.body);
                String msg = j.optString("message", "");
                if (!msg.isEmpty()) return msg;
            } catch (Exception ignored) {
                // Sin JSON: se usa el texto generico de abajo.
            }
            return he.code == 429
                ? "El servidor esta limitando las consultas. Espera un minuto."
                : "El servidor respondio " + he.code + ".";
        }
        String m = e.getMessage();
        return m == null || m.isEmpty() ? e.getClass().getSimpleName() : m;
    }

    private void toast(String msg) {
        android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_SHORT).show();
    }

    /** True si el objeto trae al menos una de esas claves con valor utilizable. */
    private boolean hasAny(JSONObject o, String... keys) {
        if (o == null) return false;
        for (String k : keys) {
            if (!o.isNull(k) && o.optDouble(k, 0) > 0) return true;
        }
        return false;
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
