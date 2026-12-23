import React from "react";
import { FlaskConical } from "lucide-react";

/**
 * ── أيقونةُ العملي بجانب المقرر في «موعد» ──────────────────────────────────────────
 * أغلبُ المقررات طبيعةٌ واحدة، فلا سؤالَ ولا نصَّ لها: قارورةٌ هادئة وحدها. والقليلُ الذي فيه عمليٌّ يضغطها مرةً، فتتلوّن
 * وتقول «نظري + عملي»، ويُحفظ ذلك على المقرر مع أول شعبةٍ (createSpecialSection). `locked`: علامةٌ لا تُرفع من هنا
 * (من بيانات المقرر، أو له لقاءٌ عمليٌّ محفوظ) فتُعرض ولا تُضغط.
 */
export function LabToggle({ on, locked = false, busy = false, onToggle }: { on: boolean; locked?: boolean; busy?: boolean; onToggle: () => void }) {
  if (locked) {
    return <span className="lab-toggle is-on is-locked" title="مقرر نظري + عملي"><FlaskConical aria-hidden="true" /><span className="lab-toggle-word">نظري + عملي</span></span>;
  }
  return (
    <button type="button" className={`lab-toggle${on ? " is-on" : ""}`} aria-pressed={on} aria-label="نظري + عملي" disabled={busy} onClick={onToggle}
      title={on ? "اضغط ليعود المقرر نظرياً فقط" : "فيه عملي؟ اضغط لشعبة نظري + عملي"}
      data-guide-ignore="يجعل الشعبة نظرياً وعملياً أو يعيدها كما كانت؛ لا يحفظ شيئاً حتى تُحفظ الشعبة">
      <FlaskConical aria-hidden="true" /><span className="lab-toggle-word" aria-hidden="true">نظري + عملي</span>
    </button>
  );
}

export default LabToggle;
