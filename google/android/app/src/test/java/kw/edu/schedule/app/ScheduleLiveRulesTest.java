package kw.edu.schedule.app;

import static org.junit.Assert.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import org.junit.Test;

public class ScheduleLiveRulesTest {
    private static final long NOW = ScheduleLiveRules.date("2026-12-16") + 12 * 3600000L;
    private static ScheduleLiveRules.Row row(String status, String deadline, long updated) {
        return new ScheduleLiveRules.Row(status, deadline, 2, 0, false, updated);
    }
    @Test public void audiencesMatchTheAppleContract() throws Exception {
        Path root = Paths.get("").toAbsolutePath();
        Path fixture = null;
        for (int i = 0; root != null && i < 7; i++, root = root.getParent()) {
            Path candidate = root.resolve("apple/NativeTests/Fixtures/jadwal-audience-contract.tsv");
            if (Files.exists(candidate)) { fixture = candidate; break; }
        }
        assertNotNull("shared audience contract", fixture);
        for (String line : Files.readAllLines(fixture)) {
            if (line.isEmpty()) continue;
            String[] pair = line.split("\t");
            assertEquals(pair[0], !"none".equals(pair[1]), ScheduleLiveRules.eligible(pair[0]));
        }
    }
    @Test public void rolesPriorityHideAndNewEvent() {
        java.util.List<ScheduleLiveRules.Row> rows = Arrays.asList(row("returned", "2026-12-17", NOW), row("committee", "2026-12-17", NOW));
        ScheduleLiveRules.Card card = ScheduleLiveRules.choose("departmentHead", rows, "2026-12-17", NOW, false, null);
        assertEquals("path", card.kind);
        assertTrue(card.others > 0);
        HashSet<String> hidden = new HashSet<String>(); hidden.add(card.key);
        assertEquals("inbox", ScheduleLiveRules.choose("departmentHead", rows, "2026-12-17", NOW, false, hidden).kind);
        assertNull(ScheduleLiveRules.choose("student", rows, "2026-12-17", NOW, false, null));
        assertNull(ScheduleLiveRules.choose("professor", rows, "2026-12-17", NOW, false, null));
        assertNull(ScheduleLiveRules.choose("departmentHead", rows, "2026-12-17", NOW, false,
                new HashSet<>(Arrays.asList("kind:path", "kind:inbox", "kind:deadline"))));
        java.util.List<ScheduleLiveRules.Row> next = Collections.singletonList(row("returned", "2026-12-17", NOW));
        assertNotNull(ScheduleLiveRules.choose("departmentHead", next, "2026-12-17", NOW, true, hidden));
    }
    @Test public void kuwaitDaysAndExpiry() {
        assertEquals(1, ScheduleLiveRules.days("2026-12-17", NOW));
        assertEquals(Integer.MAX_VALUE, ScheduleLiveRules.days("2026-02-31", NOW));
        assertNull(ScheduleLiveRules.choose("committeeChair", Collections.singletonList(row("draft", "2027-01-30", NOW)),
                "2027-01-30", NOW, false, null));
        assertNull(ScheduleLiveRules.choose("committeeChair", Collections.singletonList(row("submitted", null, NOW - 7 * 3600000L)),
                null, NOW, false, null));
        assertNull(ScheduleLiveRules.choose("dean", Collections.emptyList(), "2026-12-17", NOW, false, null));
    }
    @Test public void deliveryUsesOnlyCounts() {
        java.util.List<ScheduleLiveRules.Row> rows = Arrays.asList(row("submitted", null, NOW), row("draft", null, NOW));
        ScheduleLiveRules.Card card = ScheduleLiveRules.choose("dean", rows, "2026-12-17", NOW, true, null);
        assertEquals("delivery", card.kind);
        assertEquals("1 / 2", card.detail);
        assertEquals(1, card.progress);
        assertEquals(2, card.total);
    }
}
