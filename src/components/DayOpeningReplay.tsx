import React from "react";
import { MonitorPlay, Play } from "lucide-react";
import "../styles/day-opening-replay.css";

/**
 * ── «شاهدها» و«وضع الشاشة» (FR-DSH-038) ─────────────────────────────────────
 *
 * شريطٌ صغير فوق بطاقة «نبض القاعات» في الرئيسية: يعيد افتتاحية اليوم متى شاء
 * صاحبها (ولو رآها اليوم أو أوقفها: الإيقاف يمنع العرض التلقائي وحده)، ويفتح
 * «وضع الشاشة» لشاشة بهو القسم. لمن تظهر له الافتتاحية وحده (openingAllowed).
 */
export default function DayOpeningReplay({ onReplay, onScreen }: { onReplay?: () => void; onScreen?: () => void }) {
  if (!onReplay && !onScreen) return null;
  return <div className="dor" role="group" aria-label="افتتاحية اليوم">
    <span className="dor-label" aria-hidden="true"><i className="dor-sun" />افتتاحية اليوم</span>
    {onReplay ? <button type="button" className="dor-btn is-main" onClick={onReplay} title="شاهد افتتاحية اليوم الآن"
      data-guide-ignore="يعيد عرض افتتاحية اليوم الآن؛ عرضٌ لا يغيّر بيانات">
      <Play aria-hidden="true" /><span>شاهدها</span>
    </button> : null}
    {onScreen ? <button type="button" className="dor-btn" onClick={onScreen} title="وضع الشاشة: الافتتاحية حيّة طوال اليوم لشاشة بهو القسم"
      aria-label="وضع الشاشة" data-guide-ignore="يفتح وضع الشاشة: افتتاحية اليوم حيّة لشاشة البهو؛ عرضٌ لا يغيّر بيانات">
      <MonitorPlay aria-hidden="true" /><span className="dor-btn-text">وضع الشاشة</span>
    </button> : null}
  </div>;
}
