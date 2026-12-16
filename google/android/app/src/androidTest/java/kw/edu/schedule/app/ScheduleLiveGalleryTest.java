package kw.edu.schedule.app;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Synthetic, emulator-only gallery data. No server request or user account is involved. */
@RunWith(AndroidJUnit4.class)
public class ScheduleLiveGalleryTest {
    @Test public void postGalleryCard() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        boolean english = "en".equals(InstrumentationRegistry.getArguments().getString("language"));
        ScheduleLiveRules.Card card = new ScheduleLiveRules.Card("path", "gallery:path",
                english ? "Approval path" : "مسار الاعتماد",
                english ? "At department head" : "عند رئيس القسم", 100, 0, System.currentTimeMillis() + 600000);
        card.progress = 1; card.total = 3; card.others = 1;
        ScheduleLiveNotice.show(context, new ScheduleLiveNotice.Reading("gallery", card));
    }
}
