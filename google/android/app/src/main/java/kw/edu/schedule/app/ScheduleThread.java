package kw.edu.schedule.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import java.util.List;

/**
 * «خيط اليوم», the app's own drawing (apple/ios/App/Shared/DayRibbon.swift): one thread read from right to left,
 * lectures strung on it, a knot every two hours and a brass needle where «now» is.
 */
final class ScheduleThread {
    private static final int BRASS = 0xFFC79B5F, GOLD = 0xFFE2BD76, JADE = 0xFF5FBFA6;

    private ScheduleThread() {}

    /** {@code now} is the minute of the day, or -1 for no needle. Sizes are in pixels. */
    static Bitmap draw(List<ScheduleGlance.Lecture> lectures, int now, int from, int to, int width, int height, boolean hours, float density, boolean old) {
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        float label = hours ? 12 * density : 0, mid = (height - label) / 2f, block = Math.max((height - label) * 0.52f, 7 * density);

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(density);
        paint.setColor(0x47FFFFFF);
        paint.setPathEffect(new DashPathEffect(new float[] {2 * density, 3 * density}, 0));
        Path thread = new Path();
        thread.moveTo(0, mid);
        thread.lineTo(width, mid);
        canvas.drawPath(thread, paint);
        paint.setPathEffect(null);
        paint.setStyle(Paint.Style.FILL);

        paint.setTextSize(9 * density);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.CENTER);
        for (int minute = from; minute <= to; minute += 120) {
            float x = x(minute, from, to, width);
            paint.setColor(0x66FFFFFF);
            canvas.drawCircle(x, mid, 1.5f * density, paint);
            if (hours) {
                paint.setColor(0x8CFFFFFF);
                canvas.drawText(String.valueOf(minute / 60), Math.min(Math.max(x, 6 * density), width - 6 * density), height - 2 * density, paint);
            }
        }
        for (ScheduleGlance.Lecture lecture : lectures) {
            float left = x(lecture.end, from, to, width), right = x(lecture.start, from, to, width);
            boolean done = now >= 0 && lecture.end <= now, running = now >= lecture.start && now < lecture.end;
            paint.setColor(old ? 0x66FFFFFF : done ? 0x59C79B5F : running ? JADE : BRASS);
            canvas.drawRoundRect(left, mid - block / 2, Math.max(right - 1.5f * density, left + 4 * density), mid + block / 2,
                3.5f * density, 3.5f * density, paint);
        }
        if (!old && now >= from && now <= to) {
            float x = Math.min(Math.max(x(now, from, to, width), 4 * density), width - 4 * density);
            paint.setColor(GOLD);
            canvas.drawRoundRect(x - density, 0, x + density, height - label, density, density, paint);
            canvas.drawCircle(x, 3 * density, 3 * density, paint);
        }
        return bitmap;
    }

    /** The morning is on the right. */
    private static float x(int minute, int from, int to, int width) {
        float fraction = (Math.min(Math.max(minute, from), to) - from) / (float) (to - from);
        return width - fraction * width;
    }
}
