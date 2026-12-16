package kw.edu.schedule.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class ScheduleLiveHideReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        ScheduleLiveNotice.hide(context, intent.getStringExtra("event"), intent.getStringExtra("kind"));
    }
}
