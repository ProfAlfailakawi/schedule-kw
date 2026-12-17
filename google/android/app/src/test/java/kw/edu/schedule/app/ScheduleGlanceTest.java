package kw.edu.schedule.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class ScheduleGlanceTest {
    /** Sunday 2026-12-13 09:00 in Kuwait. */
    private static final long SUNDAY_9 = 1797141600000L;

    private static ScheduleGlance week() throws Exception {
        return ScheduleGlance.parse(new JSONObject("{\"english\":false,\"sections\":[],\"days\":["
            + "[{\"id\":2,\"code\":\"B\",\"room\":\"2\",\"start\":600,\"end\":660},{\"id\":1,\"code\":\"A\",\"room\":\"1\",\"start\":480,\"end\":570}],"
            + "[],[{\"id\":3,\"code\":\"C\",\"room\":\"\",\"start\":480,\"end\":540}],[],[]]}"));
    }

    @Test public void readsTheWeekInKuwaitTime() throws Exception {
        assertEquals(0, ScheduleGlance.weekday(SUNDAY_9));
        assertEquals(540, ScheduleGlance.minutes(SUNDAY_9));
        ScheduleGlance.Focus now = week().focus(SUNDAY_9);
        assertEquals("A", now.lecture.code);
        assertTrue(now.running);
    }

    @Test public void findsTheNextTeachingDay() throws Exception {
        ScheduleGlance.Focus next = week().focus(SUNDAY_9 + 3 * 3600_000L);
        assertEquals("C", next.lecture.code);
        assertEquals(2, next.daysAhead);
        // Thursday looks past the weekend to Sunday.
        assertEquals(3, week().focus(SUNDAY_9 + 4 * 86_400_000L).daysAhead);
    }

    @Test public void movesOnlyForward() throws Exception {
        for (long at : ScheduleGlance.moments(week(), SUNDAY_9)) assertTrue(at > SUNDAY_9);
    }

    @Test public void nothingToShow() throws Exception {
        assertNull(ScheduleGlance.parse(null));
        assertNull(ScheduleGlance.parse(new JSONObject()));
        assertNull(ScheduleGlance.parse(new JSONObject("{\"days\":[[],[],[],[],[]]}")).focus(SUNDAY_9));
    }
}
