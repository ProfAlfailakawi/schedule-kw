package kw.edu.schedule.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import kw.edu.livekit.LiveCalmPolicy;
import kw.edu.livekit.LiveChannels;
import kw.edu.livekit.LiveNotificationBuilder;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.text.ParsePosition;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Authenticated, foreground-only reads. Never forwards names or full server messages to notifications. */
final class ScheduleLiveNotice {
    static final String ORIGIN = "https://schedule-kw.com";
    private static final String CHANNEL = "schedule_approvals", ALERT = "schedule_approval_alerts";
    private static final int ID = 4821;

    static final class Reading {
        final String owner;
        final ScheduleLiveRules.Card card;
        Reading(String owner, ScheduleLiveRules.Card card) { this.owner = owner; this.card = card; }
    }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("schedule.live", Context.MODE_PRIVATE); }
    static boolean enabled(Context c) { return prefs(c).getBoolean("enabled", true); }
    static void setEnabled(Context c, boolean enabled) { prefs(c).edit().putBoolean("enabled", enabled).apply(); }
    static boolean asked(Context c) { return prefs(c).getBoolean("asked", false); }
    static void markAsked(Context c) { prefs(c).edit().putBoolean("asked", true).apply(); }
    static void cancel(Context c) { NotificationManagerCompat.from(c).cancel(ID); }

    private static JSONObject get(String path, String cookies) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(ORIGIN + path).openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000); conn.setReadTimeout(15000);
            conn.setRequestProperty("Cookie", cookies);
            conn.setRequestProperty("Accept", "application/json");
            conn.setUseCaches(false);
            int status = conn.getResponseCode();
            if (status == 401 || status == 403) return null;
            if (status != 200) throw new IllegalStateException("read failed");
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                for (int n; (n = in.read(buffer)) != -1;) {
                    if (out.size() + n > 8 * 1024 * 1024) throw new IllegalStateException("response too large");
                    out.write(buffer, 0, n);
                }
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { conn.disconnect(); }
    }

    // /api/terms returns an array, so use the same bounded reader with an array wrapper.
    private static JSONArray terms(String cookies) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(ORIGIN + "/api/terms").openConnection();
        try {
            conn.setInstanceFollowRedirects(false); conn.setConnectTimeout(15000); conn.setReadTimeout(15000);
            conn.setRequestProperty("Cookie", cookies); conn.setRequestProperty("Accept", "application/json");
            conn.setUseCaches(false);
            if (conn.getResponseCode() != 200) throw new IllegalStateException("terms unavailable");
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[8192];
                for (int n; (n = in.read(b)) != -1;) {
                    if (out.size() + n > 8 * 1024 * 1024) throw new IllegalStateException("response too large");
                    out.write(b, 0, n);
                }
                return new JSONArray(out.toString("UTF-8"));
            }
        } finally { conn.disconnect(); }
    }

    private static long timestamp(String value) {
        if (value == null || value.isEmpty()) return 0;
        for (String pattern : new String[]{"yyyy-MM-dd'T'HH:mm:ss.SSSX", "yyyy-MM-dd'T'HH:mm:ssX"}) {
            SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
            f.setLenient(false); ParsePosition p = new ParsePosition(0);
            java.util.Date d = f.parse(value, p);
            if (d != null && p.getIndex() == value.length()) return d.getTime();
        }
        return 0;
    }

    static Reading read(String cookies, Set<String> suppressed, Set<String> disabled) throws Exception {
        JSONObject me = get("/api/auth/me", cookies);
        JSONObject user = me == null ? null : me.optJSONObject("user");
        JSONObject role = me == null ? null : me.optJSONObject("role");
        if (user == null || role == null || user.optBoolean("IsDemo") || user.optBoolean("IsAdminUser")
                || user.optBoolean("IsRootAdmin") || user.optInt("SystemUserId") == 1
                || !ScheduleLiveRules.eligible(role.optString("id"))) return new Reading("", null);
        int id = user.optInt("SystemUserId");
        if (id <= 0) return new Reading("", null);
        JSONArray terms = terms(cookies); JSONObject term = null;
        for (int i = 0; i < terms.length(); i++) {
            JSONObject t = terms.optJSONObject(i);
            if (t != null && (term == null || (term.optBoolean("AdTermClosed") && !t.optBoolean("AdTermClosed"))
                    || (term.optBoolean("AdTermClosed") == t.optBoolean("AdTermClosed")
                        && t.optInt("AdTermId") > term.optInt("AdTermId")))) term = t;
        }
        if (term == null || term.optInt("AdTermId") <= 0) return new Reading(Integer.toString(id), null);
        JSONObject inbox = get("/api/approvals/inbox?termId=" + term.optInt("AdTermId"), cookies);
        if (inbox == null) return new Reading("", null);
        JSONArray raw = inbox.optJSONArray("rows");
        if (raw == null) throw new IllegalStateException("missing rows");
        ArrayList<ScheduleLiveRules.Row> rows = new ArrayList<>();
        for (int i = 0; i < raw.length(); i++) {
            JSONObject r = raw.optJSONObject(i); if (r == null) continue;
            JSONObject deadline = r.optJSONObject("deadline");
            rows.add(new ScheduleLiveRules.Row(r.optString("status"), deadline == null ? null : deadline.optString("effective"),
                    r.optInt("round"), r.optInt("pendingAdditions"),
                    r.has("extensionRequest") && !r.isNull("extensionRequest"), timestamp(r.optString("updatedAt"))));
        }
        String owner = Integer.toString(id);
        Set<String> hidden = new HashSet<>();
        for (String key : suppressed) if (key.startsWith(owner + ":")) hidden.add(key.substring(owner.length() + 1));
        for (String kind : disabled) hidden.add("kind:" + kind);
        return new Reading(owner, ScheduleLiveRules.choose(role.optString("id"), rows, inbox.optString("termDeadline"),
                System.currentTimeMillis(), !"ar".equals(Locale.getDefault().getLanguage()), hidden));
    }

    static void show(Context c, Reading r) {
        if (!enabled(c) || r.card == null) { cancel(c); return; }
        ScheduleLiveRules.Card card = r.card;
        Set<String> hidden = prefs(c).getStringSet("hidden", new HashSet<>());
        String event = r.owner + ":" + card.key;
        if (hidden.contains(event)) { cancel(c); return; }
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        boolean en = !"ar".equals(Locale.getDefault().getLanguage());
        LiveChannels.ensure(c, CHANNEL, ALERT, en ? "Schedule approvals" : "اعتمادات الجدول", en ? "Schedule alerts" : "تنبيهات الجدول");
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent hide = new Intent(c, ScheduleLiveHideReceiver.class).putExtra("event", event).putExtra("kind", card.kind);
        PendingIntent hideAction = PendingIntent.getBroadcast(c, 0, hide, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification base = LiveNotificationBuilder.build(c, CHANNEL, R.drawable.ic_schedule_live, "approval",
                card.title, card.detail, card.until, en, true);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(c, base)
                .setContentIntent(tap).setCategory(NotificationCompat.CATEGORY_STATUS)
                .addAction(0, en ? "Hide" : "إخفاء", hideAction);
        if (Build.VERSION.SDK_INT >= 36) builder.setRequestPromotedOngoing(true);
        if (card.others > 0) builder.setSubText(en ? "+" + card.others + " more" : "+" + card.others + " غيرها");
        if (card.total > 0) {
            int progress = Math.min(100, Math.max(0, 100 * card.progress / card.total));
            if (Build.VERSION.SDK_INT >= 36 && NotificationManagerCompat.from(c).canPostPromotedNotifications()) {
                builder.setStyle(new NotificationCompat.ProgressStyle()
                        .addProgressSegment(new NotificationCompat.ProgressStyle.Segment(100)).setProgress(progress))
                        .setRequestPromotedOngoing(true);
            } else builder.setProgress(100, progress, false);
        }
        Notification notice = builder.build();
        NotificationManagerCompat.from(c).notify(ID, notice);
    }

    static Set<String> hidden(Context c) { return new HashSet<>(prefs(c).getStringSet("hidden", new HashSet<>())); }
    static Set<String> disabled(Context c) { return new HashSet<>(prefs(c).getStringSet("disabled", new HashSet<>())); }
    static boolean validKind(String kind) { return kind != null && kind.matches("deadline|path|inbox|extension|delivery"); }
    static void setKind(Context c, String kind, boolean enabled) {
        if (!validKind(kind)) return;
        Set<String> kinds = disabled(c);
        if (enabled) kinds.remove(kind); else kinds.add(kind);
        prefs(c).edit().putStringSet("disabled", kinds).apply();
        if (!enabled) cancel(c);
    }
    static String suggestion(Context c) {
        for (String kind : new String[]{"path", "inbox", "extension", "deadline", "delivery"}) {
            if (!disabled(c).contains(kind) && LiveCalmPolicy.shouldOfferDisable(prefs(c).getInt("hides." + kind, 0),
                    prefs(c).getBoolean("asked." + kind, false))) return kind;
        }
        return "";
    }
    static void markSuggested(Context c, String kind) {
        if (validKind(kind)) prefs(c).edit().putBoolean("asked." + kind, true).apply();
    }

    static void hide(Context c, String event, String kind) {
        if (event == null || kind == null || !kind.matches("deadline|path|inbox|extension|delivery")) return;
        SharedPreferences p = prefs(c);
        Set<String> hidden = new HashSet<>(p.getStringSet("hidden", new HashSet<>()));
        if (!hidden.add(event)) { cancel(c); return; }
        p.edit().putStringSet("hidden", hidden).putInt("hides." + kind, p.getInt("hides." + kind, 0) + 1).apply();
        cancel(c);
    }
    private ScheduleLiveNotice() {}
}
