/**
 * ── ميكروفونُ «ابحث أو اسأل» ─────────────────────────────────────────────────────
 *
 * كرةٌ واحدة: ضغطةٌ تبدأ الإملاء، وضغطةٌ أخرى (أو سكوتُ القارئ) تُنهيه؛ ومن أبقى إصبعه عليها
 * تكلّم ما دام ضاغطاً وانتهى برفعه. أثناء الاستماع تتحرك ثلاثةُ أعمدةٍ حول الكرة وتنبض هالتُها.
 *
 * الصوتُ يُفرَّغ داخل المتصفح بخدمة الكلام التي فيه، ولا يصلنا إلا النصّ. وحيث لا يُدعم الإملاء
 * (داخل التطبيق، أو متصفحٌ بلا خدمة) لا يظهر شيءٌ: لا زرَّ معطّلاً يَعِد بما لا يكون.
 */
import React, { useEffect, useRef } from "react";
import { Mic, Square } from "lucide-react";
import { useSpeechAsk } from "../../hooks/useSpeechAsk";

export default function AskMic({ onText, onProblem, onStart }: {
  onText: (text: string, final: boolean) => void;
  onProblem: (text: string) => void;
  onStart: () => void;
}) {
  const speech = useSpeechAsk(onText);
  const downAt = useRef(0);
  useEffect(() => { onProblem(speech.problem); }, [speech.problem, onProblem]);
  if (!speech.supported) return null;
  const begin = () => { if (!speech.listening) { onStart(); speech.toggle(); } };
  return (
    <button
      data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل"
      type="button"
      className={`ask-mic${speech.listening ? " listening" : ""}`}
      aria-pressed={speech.listening}
      aria-label={speech.listening ? "أوقف الاستماع" : "اسأل بصوتك"}
      title={speech.listening ? "أوقف" : "اضغط وتكلّم"}
      onPointerDown={event => { if (event.pointerType !== "mouse" || event.button === 0) { downAt.current = Date.now(); begin(); } }}
      onPointerUp={() => { if (speech.listening && Date.now() - downAt.current > 600) speech.stop(); }}
      onKeyDown={event => { if (event.key === " " || event.key === "Enter") { event.preventDefault(); if (speech.listening) speech.stop(); else begin(); } }}
      onClick={event => { /* الضغطةُ بدأت عند pointerdown؛ هنا تُغلَق إن كانت ثانيةً */ if (event.detail > 0 && speech.listening && Date.now() - downAt.current > 600) speech.stop(); }}
    >
      <span className="ask-mic-halo" aria-hidden="true" />
      <span className="ask-mic-wave" aria-hidden="true"><i /><i /><i /><i /></span>
      {speech.listening ? <Square aria-hidden /> : <Mic aria-hidden />}
    </button>
  );
}
