package kw.edu.schedule.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import kw.edu.glancekit.GlanceKit;

/** The app's only push handler: a data-only nudge that tells the widgets to read again. It shows nothing. */
public final class ScheduleFcmService extends FirebaseMessagingService {
    @Override public void onMessageReceived(RemoteMessage message) {
        GlanceKit.onMessage(getApplicationContext(), message.getData());
    }

    @Override public void onNewToken(String token) {
        GlanceKit.onNewToken(getApplicationContext());
    }
}
