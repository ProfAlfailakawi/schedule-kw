package kw.edu.schedule.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.CookieManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

@CapacitorPlugin(name = "ScheduleLive", permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class ScheduleLivePlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicLong generation = new AtomicLong();

    @PluginMethod public void refresh(PluginCall call) {
        final long token = generation.incrementAndGet();
        getActivity().runOnUiThread(() -> {
            String cookies = CookieManager.getInstance().getCookie(ScheduleLiveNotice.ORIGIN);
            if (cookies == null || !ScheduleLiveNotice.enabled(getContext())) {
                ScheduleLiveNotice.cancel(getContext()); call.resolve(); return;
            }
            java.util.Set<String> hidden = ScheduleLiveNotice.hidden(getContext());
            java.util.Set<String> disabled = ScheduleLiveNotice.disabled(getContext());
            worker.execute(() -> {
                ScheduleLiveNotice.Reading reading = null;
                try { reading = ScheduleLiveNotice.read(cookies, hidden, disabled); } catch (Exception ignored) { }
                final ScheduleLiveNotice.Reading result = reading;
                getActivity().runOnUiThread(() -> {
                    if (generation.get() != token) { call.resolve(); return; }
                    if (result == null) { call.resolve(); return; } // Offline: let the existing card expire.
                    if (result.card == null) { ScheduleLiveNotice.cancel(getContext()); call.resolve(); return; }
                    if (Build.VERSION.SDK_INT >= 33
                            && getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        if (!ScheduleLiveNotice.asked(getContext())) {
                            ScheduleLiveNotice.markAsked(getContext());
                            requestPermissionForAlias("notifications", call, "permissionResult");
                        } else call.resolve();
                        return;
                    }
                    ScheduleLiveNotice.show(getContext(), result);
                    call.resolve();
                });
            });
        });
    }

    @PermissionCallback private void permissionResult(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) refresh(call);
        else call.resolve();
    }

    @PluginMethod public void clear(PluginCall call) {
        generation.incrementAndGet();
        ScheduleLiveNotice.cancel(getContext());
        call.resolve();
    }

    @PluginMethod public void settings(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", ScheduleLiveNotice.enabled(getContext()));
        result.put("disabled", new org.json.JSONArray(ScheduleLiveNotice.disabled(getContext())));
        result.put("suggestion", ScheduleLiveNotice.suggestion(getContext()));
        call.resolve(result);
    }

    @PluginMethod public void setEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled"));
        ScheduleLiveNotice.setEnabled(getContext(), enabled);
        if (!enabled) { generation.incrementAndGet(); ScheduleLiveNotice.cancel(getContext()); }
        call.resolve();
    }

    @PluginMethod public void setKind(PluginCall call) {
        ScheduleLiveNotice.setKind(getContext(), call.getString("kind"), Boolean.TRUE.equals(call.getBoolean("enabled")));
        generation.incrementAndGet();
        call.resolve();
    }

    @PluginMethod public void acknowledge(PluginCall call) {
        ScheduleLiveNotice.markSuggested(getContext(), call.getString("kind"));
        call.resolve();
    }

    @Override protected void handleOnDestroy() {
        generation.incrementAndGet();
        worker.shutdownNow();
        super.handleOnDestroy();
    }
}
