package kw.edu.schedule.app;

import android.content.Context;
import android.app.NotificationManager;
import java.io.File;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Synthetic, emulator-only gallery data. No server request or user account is involved. */
@RunWith(AndroidJUnit4.class)
public class ScheduleLiveGalleryTest {
    @Test public void postGalleryCard() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        boolean english = "en".equals(InstrumentationRegistry.getArguments().getString("language"));
        java.util.Locale.setDefault(english ? java.util.Locale.ENGLISH : java.util.Locale.forLanguageTag("ar"));
        ScheduleLiveRules.Card card = new ScheduleLiveRules.Card("path", "gallery:path",
                english ? "Approval path" : "مسار الاعتماد",
                english ? "At department head" : "عند رئيس القسم", 100, 0, System.currentTimeMillis() + 600000);
        card.progress = 1; card.total = 3; card.others = 1;
        ScheduleLiveNotice.show(context, new ScheduleLiveNotice.Reading("gallery", card));
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        boolean posted = false;
        for (int attempt = 0; attempt < 20 && !posted; attempt++) {
            for (android.service.notification.StatusBarNotification notice : notifications.getActiveNotifications()) {
                if (notice.getId() == 4821) posted = true;
            }
            if (!posted) Thread.sleep(100);
        }
        org.junit.Assert.assertTrue("Schedule notification must be posted", posted);
        File ready = new File(context.getFilesDir(), "gallery-ready");
        File finish = new File(context.getFilesDir(), "gallery-finish");
        org.junit.Assert.assertTrue(ready.createNewFile());
        for (int attempt = 0; attempt < 600 && !finish.exists(); attempt++) Thread.sleep(100);
        org.junit.Assert.assertTrue("Host captured the notification", finish.exists());
    }
}
