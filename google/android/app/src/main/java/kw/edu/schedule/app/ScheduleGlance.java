package kw.edu.schedule.app;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The week the widgets keep (POST /api/widget/snapshot, src/server/scheduleWidget.ts): course codes, rooms and times only.
 * The rules follow apple/ios/App/Shared/ScheduleGlance.swift. No Android types, so the unit tests run it.
 */
final class ScheduleGlance {
    private static final long KUWAIT_MS = 3 * 3600_000L;
    private static final long DAY_MS = 86_400_000L;
    /** Lectures are planned ahead, so a day-old reading is still the timetable. */
    static final long OLD_AFTER_MS = DAY_MS;
    static final long EXPIRED_AFTER_MS = 14 * DAY_MS;
    static final String[] DAYS_AR = {"الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"};
    static final String[] DAYS_EN = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};

    static final class Lecture {
        String code = "", room = "";
        /** Minutes after Kuwait midnight. */
        int start, end;
    }

    /** The lecture that matters now: running, next today, or the first of the next teaching day. */
    static final class Focus {
        final Lecture lecture;
        final boolean running;
        /** 0 is today. */
        final int daysAhead;
        final int weekday;

        Focus(Lecture lecture, boolean running, int daysAhead, int weekday) {
            this.lecture = lecture;
            this.running = running;
            this.daysAhead = daysAhead;
            this.weekday = weekday;
        }
    }

    final boolean english;
    /** Sunday first, five teaching days. */
    final List<List<Lecture>> week = new ArrayList<>();

    private ScheduleGlance(boolean english) {
        this.english = english;
    }

    /** Null when there is nothing to show. */
    static ScheduleGlance parse(JSONObject json) {
        JSONArray days = json == null ? null : json.optJSONArray("days");
        if (days == null) return null;
        ScheduleGlance glance = new ScheduleGlance(json.optBoolean("english"));
        for (int d = 0; d < 5; d++) {
            List<Lecture> list = new ArrayList<>();
            JSONArray day = days.optJSONArray(d);
            for (int i = 0; day != null && i < day.length() && i < 40; i++) {
                JSONObject o = day.optJSONObject(i);
                if (o == null) continue;
                Lecture lecture = new Lecture();
                lecture.code = o.optString("code");
                lecture.room = o.optString("room");
                lecture.start = o.optInt("start", -1);
                lecture.end = o.optInt("end", -1);
                if (lecture.start >= 0 && lecture.end > lecture.start && lecture.end <= 24 * 60) list.add(lecture);
            }
            Collections.sort(list, (a, b) -> Integer.compare(a.start, b.start));
            glance.week.add(list);
        }
        return glance;
    }

    private static long day(long ms) {
        return Math.floorDiv(ms + KUWAIT_MS, DAY_MS);
    }

    /** Sunday = 0 … Saturday = 6, in Kuwait. */
    static int weekday(long ms) {
        return (int) Math.floorMod(day(ms) + 4, 7L);
    }

    static int minutes(long ms) {
        return (int) (Math.floorMod(ms + KUWAIT_MS, DAY_MS) / 60_000);
    }

    List<Lecture> on(int weekday) {
        return weekday < week.size() ? week.get(weekday) : Collections.<Lecture>emptyList();
    }

    Focus focus(long now) {
        int today = weekday(now), minute = minutes(now);
        for (int ahead = 0; ahead <= 7; ahead++) {
            int weekday = (today + ahead) % 7;
            for (Lecture lecture : on(weekday)) {
                if (ahead == 0 && lecture.end <= minute) continue;
                return new Focus(lecture, ahead == 0 && lecture.start <= minute, ahead, weekday);
            }
        }
        return null;
    }

    static String count(int n, boolean english) {
        if (english) return n == 1 ? "1 lecture" : n + " lectures";
        if (n == 0) return "لا محاضرات";
        if (n == 1) return "محاضرة واحدة";
        if (n == 2) return "محاضرتان";
        return n <= 10 ? n + " محاضرات" : n + " محاضرة";
    }

    static String clock(int minutes, boolean english) {
        int hour = (minutes / 60) % 24, twelve = hour % 12 == 0 ? 12 : hour % 12;
        String minute = (minutes % 60 < 10 ? "0" : "") + minutes % 60;
        return twelve + ":" + minute + " " + (english ? (hour < 12 ? "AM" : "PM") : (hour < 12 ? "ص" : "م"));
    }

    /** «آخر تحديث»: the time, or the weekday when it was not today. */
    static String updated(long at, long now, boolean english) {
        String when = day(at) == day(now) ? clock(minutes(at), english) : (english ? DAYS_EN : DAYS_AR)[weekday(at)];
        return (english ? "Updated " : "آخر تحديث ") + when;
    }

    /** The instants after {@code now} at which the words or the needle move by the clock alone. */
    static long[] moments(ScheduleGlance glance, long now) {
        List<Long> all = new ArrayList<>();
        long midnight = day(now) * DAY_MS - KUWAIT_MS;
        all.add(midnight + DAY_MS + 5 * 60_000L);
        List<Lecture> today = glance == null ? Collections.<Lecture>emptyList() : glance.on(weekday(now));
        int first = Integer.MAX_VALUE, last = 0;
        for (Lecture lecture : today) {
            all.add(midnight + lecture.start * 60_000L);
            all.add(midnight + lecture.end * 60_000L);
            first = Math.min(first, lecture.start);
            last = Math.max(last, lecture.end);
        }
        for (int minute = first - 60; minute < last; minute += 30) all.add(midnight + minute * 60_000L);
        return all.stream().filter(at -> at > now).mapToLong(Long::longValue).toArray();
    }
}
