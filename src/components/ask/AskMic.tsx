/**
 * ── ميكروفونُ «ابحث أو اسأل» ─────────────────────────────────────────────────────
 *
 * كرةٌ واحدة: ضغطةٌ تبدأ الإملاء، وضغطةٌ أخرى (أو سكوتُ القارئ) تُنهيه. أثناء الاستماع تتحرك ثلاثةُ أعمدةٍ حول الكرة وتنبض هالتُها.
 *
 * الصوتُ يُفرَّغ داخل المتصفح بخدمة الكلام التي فيه، ولا يصلنا إلا النصّ. وحيث لا يُدعم الإملاء
 * (داخل التطبيق، أو متصفحٌ بلا خدمة) لا يظهر شيءٌ: لا زرَّ معطّلاً يَعِد بما لا يكون.
 */
import React, { useEffect } from "react";
import { Mic, Square } from "lucide-react";
import { useSpeechAsk } from "../../hooks/useSpeechAsk";

export default function AskMic({ onText, onProblem, onStart }: {
  onText: (text: string, final: boolean) => void;
  onProblem: (text: string) => void;
  onStart: () => void;
}) {
  const speech = useSpeechAsk(onText);
  useEffect(() => { onProblem(speech.problem); }, [speech.problem, onProblem]);
  if (!speech.supported) return null;
  /* ضغطةٌ تبدأ وضغطةٌ تنهي: ضغطةٌ طويلةٌ قليلاً كانت تُعدّ «رفعَ إصبع» فتنتهي الجلسةُ قبل أن تبدأ. */
  const toggle = () => { if (speech.preparing || speech.listening) speech.stop(); else { onStart(); speech.toggle(); } };
  return (
    <button
      data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل"
      type="button"
      className={`ask-mic${speech.listening ? " listening" : ""}`}
      aria-busy={speech.preparing}
      aria-pressed={speech.listening}
      aria-label={speech.preparing ? "جارٍ تهيئة الميكروفون، اضغط للإلغاء" : speech.listening ? "أوقف الاستماع" : "اسأل بصوتك"}
      title={speech.preparing ? "إلغاء التهيئة" : speech.listening ? "أوقف" : "اضغط وتكلّم"}
      onClick={toggle}
    >
      <span className="ask-mic-halo" aria-hidden="true" />
      <span className="ask-mic-wave" aria-hidden="true"><i /><i /><i /><i /></span>
      {speech.listening ? <Square aria-hidden /> : <Mic aria-hidden />}
    </button>
  );
}
