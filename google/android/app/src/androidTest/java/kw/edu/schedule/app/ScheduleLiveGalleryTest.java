package kw.edu.schedule.app;

import android.content.Context;
import android.app.NotificationManager;
import android.app.UiAutomation;
import android.graphics.Bitmap;
import java.io.FileOutputStream;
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
        UiAutomation automation = InstrumentationRegistry.getInstrumentation().getUiAutomation();
        android.accessibilityservice.AccessibilityServiceInfo info = automation.getServiceInfo();
        info.flags |= android.accessibilityservice.AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
                | android.accessibilityservice.AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS;
        automation.setServiceInfo(info);
        try (android.os.ParcelFileDescriptor.AutoCloseInputStream command = new android.os.ParcelFileDescriptor.AutoCloseInputStream(
                automation.executeShellCommand("cmd statusbar expand-notifications"))) {
            while (command.read() != -1) { /* wait for the shell command */ }
        }
        boolean visible = false;
        for (int attempt = 0; attempt < 30 && !visible; attempt++) {
            Thread.sleep(500);
            for (android.view.accessibility.AccessibilityWindowInfo window : automation.getWindows()) {
                android.view.accessibility.AccessibilityNodeInfo root = window.getRoot();
                if (root != null && !root.findAccessibilityNodeInfosByText(card.title).isEmpty()) visible = true;
            }
        }
        org.junit.Assert.assertTrue("Schedule card must be visible in notification shade", visible);
        Thread.sleep(750);
        Bitmap screenshot = automation.takeScreenshot();
        org.junit.Assert.assertNotNull("Capture notification shade", screenshot);
        String mode = (context.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES ? "dark" : "light";
        try (FileOutputStream out = context.openFileOutput("gallery-" + (english ? "en" : "ar") + "-" + mode + ".png", Context.MODE_PRIVATE)) {
            org.junit.Assert.assertTrue(screenshot.compress(Bitmap.CompressFormat.PNG, 100, out));
        } finally { screenshot.recycle(); }
    }
}
