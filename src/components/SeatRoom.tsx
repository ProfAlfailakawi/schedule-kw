/**
 * «قاعةٌ صغيرة»: الشعبةُ مرسومةً بمقاعدها، نقطةٌ لكل مقعد. الممتلئُ منها ملوّن، والشعبةُ الجديدة إطارُها متقطّع
 * وتمتلئ بمن لا مقعد لهم. مسارٌ واحد لكل لون، فلا يثقل الرسمُ مهما كثرت الشعب. رسمٌ وحده: الرقمُ مكتوبٌ معه.
 */
import React from "react";

const STEP = 8;
const MOST = 60;
/** نقاطٌ من مقعدٍ إلى آخر، صفاً صفاً. */
function dots(from: number, to: number, columns: number): string {
  let path = "";
  for (let at = from; at < to; at++) path += `M${(at % columns) * STEP + STEP / 2} ${Math.floor(at / columns) * STEP + STEP / 2}h.01`;
  return path;
}

export function SeatDots({ filled, seats }: { filled: number; seats: number }) {
  /* القاعةُ الكبيرة تُرسم بنسبتها. */
  const shown = Math.max(1, Math.min(MOST, Math.round(seats))), taken = Math.max(0, Math.min(shown, Math.round((filled / Math.max(1, seats)) * shown)));
  const columns = shown > 30 ? 10 : 5, width = columns * STEP, height = Math.ceil(shown / columns) * STEP;
  return (
    <svg className="sa-dots" viewBox={`0 0 ${width} ${height}`} style={{ "--sa-w": `${width}px`, "--sa-h": `${height}px` } as React.CSSProperties} aria-hidden="true">
      <path className="is-free" d={dots(taken, shown, columns)} />
      <path className="is-taken" d={dots(0, taken, columns)} />
    </svg>
  );
}

/** حلقةٌ حول الأيقونة: كم ممن يحتاج المقرر له مقعد. */
export function SeatRing({ share }: { share: number }) {
  return (
    <svg className="sa-ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="20.5" pathLength={100} />
      <circle cx="22" cy="22" r="20.5" pathLength={100} className="is-share" strokeDasharray={`${Math.round(Math.max(0, Math.min(1, share)) * 100)} 100`} />
    </svg>
  );
}
