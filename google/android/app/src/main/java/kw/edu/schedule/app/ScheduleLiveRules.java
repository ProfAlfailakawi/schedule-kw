package kw.edu.schedule.app;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.Date;

/** Pure role and event rules shared with the iOS approval cards. No personal fields are retained. */
final class ScheduleLiveRules {
    private static final long DAY = 86400000L, HOUR = 3600000L;
    private static final TimeZone KUWAIT = TimeZone.getTimeZone("Asia/Kuwait");

    static final class Row {
        final String status, deadline;
        final int round, additions;
        final boolean extension;
        final long updated;
        Row(String status, String deadline, int round, int additions, boolean extension, long updated) {
            this.status = status; this.deadline = deadline; this.round = round;
            this.additions = additions; this.extension = extension; this.updated = updated;
        }
        boolean open() {
            return "draft".equals(status) || "drafting".equals(status) || "committee".equals(status)
                    || "head".equals(status) || "returned".equals(status);
        }
    }

    static final class Card {
        final String kind, key, title, detail;
        final int priority, rank;
        int others, progress = -1, total = 0;
        final long until;
        Card(String kind, String key, String title, String detail, int priority, int rank, long until) {
            this.kind = kind; this.key = key; this.title = title; this.detail = detail;
            this.priority = priority; this.rank = rank; this.until = until;
        }
    }

    static boolean eligible(String role) {
        return maker(role) || head(role) || registrar(role) || leader(role);
    }
    private static boolean maker(String r) { return "committeeChair".equals(r) || "standard".equals(r); }
    private static boolean head(String r) { return "departmentHead".equals(r); }
    private static boolean registrar(String r) { return "registrarHead".equals(r) || "collegeRegistrar".equals(r) || "registrarStaff".equals(r); }
    private static boolean leader(String r) { return "registrarDean".equals(r) || "dean".equals(r) || "viceDean".equals(r); }
    private static String text(boolean en, String ar, String english) { return en ? english : ar; }

    static long date(String value) {
        if (value == null || value.length() < 10) return 0;
        String day = value.substring(0, 10);
        if (!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return 0;
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setTimeZone(KUWAIT); f.setLenient(false);
        ParsePosition p = new ParsePosition(0);
        Date d = f.parse(day, p);
        return d == null || p.getIndex() != 10 ? 0 : d.getTime();
    }
    static int days(String value, long now) {
        long d = date(value);
        if (d == 0) return Integer.MAX_VALUE;
        long offset = KUWAIT.getOffset(now);
        return (int)(Math.floorDiv(d + offset, DAY) - Math.floorDiv(now + offset, DAY));
    }
    private static String dayKey(String value) { return value == null || value.length() < 10 ? "" : value.substring(0, 10); }

    static Card choose(String role, List<Row> rows, String termDeadline, long now, boolean en, java.util.Set<String> hidden) {
        if (!eligible(role) || rows == null || rows.isEmpty()) return null;
        List<Card> cards = new ArrayList<>();
        if (maker(role) || head(role)) {
            String nearest = null;
            int left = Integer.MAX_VALUE;
            Row returned = null, moving = null;
            boolean allAccepted = true;
            long lastAccepted = 0;
            int maxRound = 0;
            for (Row r : rows) {
                if (r.open()) {
                    String due = date(r.deadline) != 0 ? r.deadline : termDeadline;
                    int n = days(due, now);
                    if (n < left) { left = n; nearest = due; }
                }
                if ("returned".equals(r.status) && (returned == null || r.updated > returned.updated)) returned = r;
                if (("committee".equals(r.status) || "head".equals(r.status) || "submitted".equals(r.status))
                        && r.updated > 0 && r.updated <= now + 300000L && now - r.updated < 6 * HOUR
                        && (moving == null || "committee".equals(r.status))) moving = r;
                allAccepted &= "accepted".equals(r.status);
                lastAccepted = Math.max(lastAccepted, r.updated); maxRound = Math.max(maxRound, r.round);
            }
            if (left <= 7 && left >= -3 && nearest != null) {
                String detail = left < 0 ? text(en, "انتهى الموعد", "Past due")
                        : left == 0 ? text(en, "اليوم", "Today") : text(en, "الأيام المتبقية ", "Days left ") + left;
                cards.add(new Card("deadline", "deadline:" + dayKey(nearest) + ":" + (left < 0 ? "p" : left <= 3 ? "n" : "f"),
                        text(en, "موعد تسليم الجدول", "Schedule deadline"), detail, left <= 3 ? 200 : 100, 3, now + 90 * 60000L));
            }
            if (returned != null) cards.add(new Card("path", "path:returned:" + returned.round,
                    text(en, "أُعيد بملاحظات", "Returned for changes"), text(en, "عند اللجنة", "At committee"), 300, 0, now + 90 * 60000L));
            else if (moving != null) cards.add(new Card("path", "path:" + moving.status + ":" + moving.round,
                    text(en, "مسار الاعتماد", "Approval path"),
                    "committee".equals(moving.status) ? text(en, "عند رئيس القسم", "At department head") : text(en, "عند التسجيل", "At registrar"),
                    100, 0, Math.min(now + 90 * 60000L, moving.updated + 6 * HOUR)));
            else if (allAccepted && lastAccepted > 0 && lastAccepted <= now + 300000L && now - lastAccepted < 600000L)
                cards.add(new Card("path", "path:accepted:" + maxRound, text(en, "اعتُمد الجدول", "Schedule approved"),
                        text(en, "اكتمل الاعتماد", "Approval complete"), 100, 0, lastAccepted + 600000L));
        }
        if (head(role) || registrar(role)) {
            int waiting = 0, extensions = 0, delivered = 0, late = 0;
            long newest = 0, newestExtension = 0;
            for (Row r : rows) {
                boolean wait = head(role) ? "committee".equals(r.status) || r.additions > 0 : "submitted".equals(r.status);
                if (wait) { waiting++; newest = Math.max(newest, r.updated); }
                if (r.extension) { extensions++; newestExtension = Math.max(newestExtension, r.updated); }
                if ("submitted".equals(r.status) || "accepted".equals(r.status)) delivered++;
                // The caller supplies the server's late count separately when available.
            }
            if (waiting > 0) cards.add(new Card("inbox", "inbox:" + newest + ":" + waiting,
                    head(role) ? text(en, "توقيع ينتظرك", "Signature waiting") : text(en, "مراجعة تنتظرك", "Review waiting"),
                    text(en, "العدد ", "Count ") + waiting, 300, 1, now + 90 * 60000L));
            if (("registrarHead".equals(role) || "collegeRegistrar".equals(role)) && extensions > 0)
                cards.add(new Card("extension", "extension:" + newestExtension + ":" + extensions,
                        text(en, "طلبات تمديد", "Extension requests"), text(en, "العدد ", "Count ") + extensions, 300, 2, now + 90 * 60000L));
        }
        if (registrar(role) || leader(role)) {
            int left = days(termDeadline, now), delivered = 0;
            for (Row r : rows) if ("submitted".equals(r.status) || "accepted".equals(r.status)) delivered++;
            if (delivered < rows.size() && left <= 7 && left >= -3)
                cards.add(new Card("delivery", "delivery:" + dayKey(termDeadline),
                        text(en, "تسليم الجداول", "Schedule delivery"), delivered + " / " + rows.size(),
                        registrar(role) ? 200 : 100, 4, now + 90 * 60000L));
        }
        Card best = null;
        int visible = 0;
        for (Card c : cards) {
            if (hidden != null && (hidden.contains(c.key) || hidden.contains("kind:" + c.kind))) continue;
            visible++;
            if ("delivery".equals(c.kind)) {
                int delivered = 0;
                for (Row row : rows) if ("submitted".equals(row.status) || "accepted".equals(row.status)) delivered++;
                c.progress = delivered; c.total = rows.size();
            }
            if ("path".equals(c.kind) && c.key.startsWith("path:accepted:")) { c.progress = 3; c.total = 3; }
            if ("path".equals(c.kind) && c.key.startsWith("path:committee:")) { c.progress = 1; c.total = 3; }
            if ("path".equals(c.kind) && (c.key.startsWith("path:head:") || c.key.startsWith("path:submitted:"))) { c.progress = 2; c.total = 3; }
            if (best == null || c.priority > best.priority || (c.priority == best.priority && c.rank < best.rank)) best = c;
        }
        if (best != null) best.others = Math.max(0, visible - 1);
        return best;
    }
    private ScheduleLiveRules() {}
}
