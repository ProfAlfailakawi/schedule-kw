package kw.edu.schedule.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import kw.edu.glancekit.GlanceApp;
import kw.edu.glancekit.GlanceLimits;
import kw.edu.glancekit.GlanceState;
import kw.edu.glancekit.GlanceWidgetProvider;
import org.json.JSONObject;

/** This app's half of GlanceKit: where the week comes from and what the two widgets look like. A tap only opens the app. */
public final class ScheduleGlanceApp implements GlanceApp {
    private static final int[] ROW = {R.id.gw_row0, R.id.gw_row1, R.id.gw_row2, R.id.gw_row3, R.id.gw_row4};
    private static final int[] NAME = {R.id.gw_name0, R.id.gw_name1, R.id.gw_name2, R.id.gw_name3, R.id.gw_name4};
    private static final int[] THREAD = {R.id.gw_thread0, R.id.gw_thread1, R.id.gw_thread2, R.id.gw_thread3, R.id.gw_thread4};
    private static final int WIDE_DP = 220;
    private static final int SHORT_DP = 140;
    private static final int BOARD_DP = 250;

    @Override public String baseUrl() { return "https://" + MainActivity.APP_LINK_HOST; }
    @Override public String apiPath() { return "/api/widget"; }
    @Override public GlanceLimits limits() { return new GlanceLimits(24 * 60, 14 * 24 * 60); }
    /** A timetable is not a running thing: no half-hour polling. Its age is judged in {@link #render}. */
    @Override public boolean isActive(JSONObject reading) { return false; }
    @Override public long[] moments(JSONObject reading, long now) { return ScheduleGlance.moments(ScheduleGlance.parse(reading), now); }

    @Override
    @SuppressWarnings("unchecked")
    public Class<? extends GlanceWidgetProvider>[] providers() {
        return new Class[] {ScheduleNextWidget.class, ScheduleDayWidget.class};
    }

    @Override
    public RemoteViews render(Context context, Class<? extends GlanceWidgetProvider> provider, int widthDp, int heightDp, GlanceState state) {
        long now = System.currentTimeMillis();
        ScheduleGlance glance = ScheduleGlance.parse(state.reading);
        boolean english = glance != null ? glance.english : "en".equals(Locale.getDefault().getLanguage());
        boolean expired = now - state.checkedAt >= ScheduleGlance.EXPIRED_AFTER_MS;
        if (state.locked || glance == null || expired) return calm(context, english, state, expired);
        boolean old = now - state.checkedAt >= ScheduleGlance.OLD_AFTER_MS;
        int width = widthDp > 0 ? widthDp : 160;
        return provider == ScheduleDayWidget.class
            ? day(context, glance, width, heightDp, old, state.checkedAt, now)
            : next(context, glance, width, heightDp, old, state.checkedAt, now);
    }

    private static RemoteViews base(Context context, int layout, boolean english) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setInt(android.R.id.background, "setLayoutDirection", english ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL);
        views.setOnClickPendingIntent(android.R.id.background, open(context));
        return views;
    }

    /** Signed out, nothing to show, too old, or on a lock screen: words only. */
    private static RemoteViews calm(Context context, boolean english, GlanceState state, boolean expired) {
        RemoteViews views = base(context, R.layout.widget_schedule_calm, english);
        String words;
        if (state.locked) words = english ? "Open the app for your day" : "افتح التطبيق لتشوف يومك";
        else if (state.kind == GlanceState.Kind.SIGNED_OUT) words = english ? "Open the app and sign in to see your day here" : "افتح التطبيق وسجّل دخولك ليظهر يومك هنا";
        else if (state.kind == GlanceState.Kind.EMPTY) words = english ? "No timetable to show" : "لا جدول يُعرض هنا";
        else if (state.checkedAt > 0 && expired) words = english ? "Open the app to update your timetable" : "افتح التطبيق ليتحدّث جدولك";
        else words = english ? "Your timetable is on its way" : "جدولك في الطريق";
        views.setTextViewText(R.id.gw_title, english ? "My day" : "يومي");
        views.setTextViewText(R.id.gw_words, words);
        return views;
    }

    private static RemoteViews next(Context context, ScheduleGlance glance, int width, int height, boolean old, long checkedAt, long now) {
        boolean en = glance.english;
        boolean low = height > 0 && height < SHORT_DP;
        RemoteViews views = base(context, R.layout.widget_schedule_next, en);
        ScheduleGlance.Focus focus = glance.focus(now);
        views.setTextViewText(R.id.gw_title, focus != null && focus.running ? (en ? "Now" : "الآن") : (en ? "Next lecture" : "محاضرتي القادمة"));
        String big, support, note = "";
        if (focus == null) {
            big = en ? "Free" : "لا محاضرات";
            support = en ? "Nothing on your week" : "أسبوعك خالٍ";
        } else {
            ScheduleGlance.Lecture l = focus.lecture;
            big = ScheduleGlance.clock(focus.running ? l.end : l.start, en);
            support = l.code + (l.room.isEmpty() ? "" : (l.code.isEmpty() ? "" : " · ") + l.room);
            if (focus.running) note = en ? "Ends at" : "تنتهي";
            else if (focus.daysAhead == 1) note = en ? "Tomorrow" : "غداً";
            else if (focus.daysAhead > 1) note = (en ? ScheduleGlance.DAYS_EN : ScheduleGlance.DAYS_AR)[focus.weekday];
        }
        views.setTextViewText(R.id.gw_note, note);
        views.setViewVisibility(R.id.gw_note, note.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.gw_big, big);
        views.setTextColor(R.id.gw_big, context.getColor(old ? R.color.gw_dim : R.color.gw_gold));
        views.setTextViewText(R.id.gw_support, support);
        boolean thread = width >= WIDE_DP && !low;
        views.setViewVisibility(R.id.gw_thread, thread ? View.VISIBLE : View.GONE);
        if (thread) {
            List<ScheduleGlance.Lecture> today = glance.on(ScheduleGlance.weekday(now));
            views.setImageViewBitmap(R.id.gw_thread, thread(context, today, ScheduleGlance.minutes(now), span(today), width - 28, 30, false, old));
        }
        views.setViewVisibility(R.id.gw_time, old ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.gw_time, ScheduleGlance.updated(checkedAt, now, en));
        views.setContentDescription(android.R.id.background, (note + " " + big + " " + support + (old ? ". " + ScheduleGlance.updated(checkedAt, now, en) : "")).trim());
        return views;
    }

    private static RemoteViews day(Context context, ScheduleGlance glance, int width, int height, boolean old, long checkedAt, long now) {
        boolean en = glance.english;
        boolean board = height >= BOARD_DP;
        int today = ScheduleGlance.weekday(now);
        List<ScheduleGlance.Lecture> list = glance.on(today);
        RemoteViews views = base(context, board ? R.layout.widget_schedule_week : R.layout.widget_schedule_day, en);
        String count = today > 4 ? (en ? "Weekend" : "عطلة") : ScheduleGlance.count(list.size(), en);
        views.setTextViewText(R.id.gw_title, board ? (en ? "My week" : "أسبوعي") : (en ? "My day" : "يومي"));
        views.setTextViewText(R.id.gw_time, old ? ScheduleGlance.updated(checkedAt, now, en) : count);
        String spoken = count + (old ? ". " + ScheduleGlance.updated(checkedAt, now, en) : "");
        if (board) {
            List<ScheduleGlance.Lecture> all = new ArrayList<>();
            for (int d = 0; d < 5; d++) all.addAll(glance.on(d));
            int[] span = span(all);
            for (int d = 0; d < 5; d++) {
                views.setTextViewText(NAME[d], (en ? ScheduleGlance.DAYS_EN : ScheduleGlance.DAYS_AR)[d]);
                views.setTextColor(NAME[d], context.getColor(d == today ? R.color.gw_gold : R.color.gw_soft));
                views.setInt(ROW[d], "setBackgroundResource", d == today ? R.drawable.gw_today : 0);
                views.setImageViewBitmap(THREAD[d], thread(context, glance.on(d), d == today ? ScheduleGlance.minutes(now) : -1, span, width - 100, 24, false, old));
                views.setContentDescription(ROW[d], (en ? ScheduleGlance.DAYS_EN : ScheduleGlance.DAYS_AR)[d] + ", " + ScheduleGlance.count(glance.on(d).size(), en));
            }
        } else {
            views.setImageViewBitmap(R.id.gw_thread, thread(context, list, ScheduleGlance.minutes(now), span(list), width - 28, 48, true, old));
            ScheduleGlance.Focus focus = glance.focus(now);
            String line;
            if (focus != null && focus.daysAhead == 0) {
                ScheduleGlance.Lecture l = focus.lecture;
                line = (focus.running ? (en ? "Until " : "حتى ") + ScheduleGlance.clock(l.end, en) : ScheduleGlance.clock(l.start, en))
                    + " · " + (l.room.isEmpty() ? l.code : l.room);
            } else if (today > 4) line = en ? "Weekend" : "عطلة نهاية الأسبوع";
            else line = list.isEmpty() ? (en ? "No lectures today" : "لا محاضرات اليوم") : (en ? "Done for today" : "انتهت محاضرات اليوم");
            views.setTextViewText(R.id.gw_support, line);
            spoken += ". " + line;
        }
        views.setContentDescription(android.R.id.background, spoken);
        return views;
    }

    /** The minutes the two ends of the thread show: 08:00 to 16:00, widened to hold every lecture. */
    private static int[] span(List<ScheduleGlance.Lecture> lectures) {
        int from = 8 * 60, to = 16 * 60;
        for (ScheduleGlance.Lecture l : lectures) {
            from = Math.min(from, l.start / 60 * 60);
            to = Math.max(to, (l.end + 59) / 60 * 60);
        }
        return new int[] {from, to};
    }

    /** Capped so five of them stay well inside what a widget may carry. */
    private static android.graphics.Bitmap thread(Context context, List<ScheduleGlance.Lecture> lectures, int now, int[] span, int widthDp, int heightDp, boolean hours, boolean old) {
        float density = Math.min(context.getResources().getDisplayMetrics().density, 2f);
        return ScheduleThread.draw(lectures, now, span[0], span[1], Math.round(Math.max(Math.min(widthDp, 420), 80) * density),
            Math.round(heightDp * density), hours, density, old);
    }

    /** Just the app. Nothing is changed by a tap. */
    private static PendingIntent open(Context context) {
        Intent intent = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN);
        return PendingIntent.getActivity(context, 40, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
