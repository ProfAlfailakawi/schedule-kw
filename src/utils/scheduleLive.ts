import { useEffect } from "react";
import { useWindowsScheduleLive } from "./scheduleWindowsLive";

export type ScheduleLivePlugin = {
  refresh: () => Promise<void>;
  clear: () => Promise<void>;
  settings: () => Promise<{ enabled: boolean; disabled: string[]; suggestion: string }>;
  setEnabled: (options: { enabled: boolean }) => Promise<void>;
  setKind: (options: { kind: string; enabled: boolean }) => Promise<void>;
  acknowledge: (options: { kind: string }) => Promise<void>;
};

export function scheduleLive(): ScheduleLivePlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string; Plugins?: { ScheduleLive?: ScheduleLivePlugin } } }).Capacitor;
  return cap?.getPlatform?.() === "android" ? cap.Plugins?.ScheduleLive ?? null : null;
}

/** The native side reads the authenticated session itself. No role or inbox data crosses this bridge. */
export function useScheduleLive(ready: boolean, userId: number, role: string, demo: boolean) {
  useWindowsScheduleLive(ready, userId, role, demo);
  useEffect(() => {
    const plugin = scheduleLive();
    if (!plugin || !ready) return;
    const refresh = () => {
      if (!userId || demo) { void plugin.clear().catch(() => undefined); return; }
      if (!document.hidden) void plugin.refresh().catch(() => undefined);
    };
    // Clear the previous account's card before reading a new session, including on cold launch.
    let current = true;
    void plugin.clear().then(() => { if (current) refresh(); }).catch(() => undefined);
    const timer = window.setInterval(refresh, 10 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { current = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [ready, userId, role, demo]);
}
