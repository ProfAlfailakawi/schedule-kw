import { useEffect } from "react";

/**
 * ودجت أندرويد (google/android/GlanceKit): الصفحةُ صاحبةُ الجلسة تعطي الودجت مفتاحها وتسحبه.
 * المفتاحُ يُصنع ويُرسل من التطبيق نفسه ولا يمرّ بالصفحة، ولا يعبر هذا الجسرَ إلا رقمُ الحساب وصفتُه.
 */
type GlancePlugin = {
  enroll: (options: { owner: string; proof: Record<string, string>; headers: Record<string, string> }) => Promise<void>;
  clear: () => Promise<void>;
};

function glance(): GlancePlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string; Plugins?: { Glance?: GlancePlugin } } }).Capacitor;
  return cap?.getPlatform?.() === "android" ? cap.Plugins?.Glance ?? null : null;
}

/** عند كل خروج مؤكد. لا يُنادى لمجرد أن الخادم لم يُجب: الودجت تبقى على آخر قراءة. */
export function clearScheduleGlance(): void {
  void glance()?.clear().catch(() => undefined);
}

export function useScheduleGlance(userId: number, memberId: string, role: string, demo: boolean): void {
  useEffect(() => {
    const plugin = glance();
    if (!plugin || !userId) return;
    if (demo) { clearScheduleGlance(); return; }
    /* تكرارُه بلا كلفة: لا يُرسل شيءٌ إلا إذا وُضعت ودجت وتغيّر صاحبُها أو صفتُه أو مضى أسبوع. */
    const give = () => {
      if (!document.hidden) void plugin.enroll({ owner: `${userId}:${memberId}`, proof: { language: "ar", role }, headers: {} }).catch(() => undefined);
    };
    give();
    document.addEventListener("visibilitychange", give);
    return () => document.removeEventListener("visibilitychange", give);
  }, [userId, memberId, role, demo]);
}
