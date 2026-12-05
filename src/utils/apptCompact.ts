import { useEffect, useState } from "react";

/**
 * «موعد جديد» المضغوط: «أسبوع الأستاذ» قسمٌ يُطوى داخل خطوة «متى؟» لا عمودٌ جانبي ولا شريطٌ سفلي.
 * القرار من العرض والارتفاع معاً: كل هاتف، والدوو مفتوحاً طولاً (≈669–820 عرضاً) وعرضاً (≈951–1000 عرضاً
 * بارتفاعٍ ≤ 860)، ونوافذ iPad الضيقة. iPad عرضاً (1024) والحاسوب يبقى لهما العمود الجانبي.
 */
export const APPT_COMPACT_QUERY = "(max-width: 899px), (max-width: 1023px) and (max-height: 860px)";

export function useApptCompact(): boolean {
  const read = () => typeof window !== "undefined" && Boolean(window.matchMedia?.(APPT_COMPACT_QUERY).matches);
  const [compact, setCompact] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia(APPT_COMPACT_QUERY);
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);
  return compact;
}
