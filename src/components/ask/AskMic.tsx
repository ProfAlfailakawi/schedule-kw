/**
 * ── ميكروفونُ «ابحث أو اسأل» ─────────────────────────────────────────────────────
 *
 * كرةٌ واحدة: استمر بالضغط للإملاء وارفع إصبعك للإرسال. أثناء الاستماع تتحرك ثلاثةُ أعمدةٍ حول الكرة وتنبض هالتُها.
 *
 * الصوتُ يُفرَّغ داخل المتصفح بخدمة الكلام التي فيه، ولا يصلنا إلا النصّ. وحيث لا يُدعم الإملاء
 * (داخل التطبيق، أو متصفحٌ بلا خدمة) لا يظهر شيءٌ: لا زرَّ معطّلاً يَعِد بما لا يكون.
 */
import React, { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { useSpeechAsk } from "../../hooks/useSpeechAsk";

function HoldTimer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, []);
  return <div className="ask-hold-timer">
    <bdi dir="ltr" role="timer">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</bdi>
    <span>ارفع إصبعك للإرسال · اسحب بعيدًا للإلغاء</span>
  </div>;
}

export default function AskMic({ onText, onProblem, onStart }: {
  onText: (text: string, final: boolean) => void;
  onProblem: (text: string) => void;
  onStart: () => void;
}) {
  const speech = useSpeechAsk(onText);
  useEffect(() => { onProblem(speech.problem); }, [speech.problem, onProblem]);
  const [held, setHeld] = useState(false);
  const pointer = useRef<number | null>(null);
  const abort = useRef(speech.cancel);
  abort.current = speech.cancel;
  useEffect(() => {
    const cancel = () => { pointer.current = null; setHeld(false); abort.current(); };
    const hidden = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", cancel);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", cancel);
    };
  }, []);
  if (!speech.supported) return null;
  const outside = (event: React.PointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const margin = 36;
    return event.clientX < box.left - margin || event.clientX > box.right + margin
      || event.clientY < box.top - margin || event.clientY > box.bottom + margin;
  };
  const cancelPointer = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setHeld(false);
    speech.cancel();
  };
  const hint = speech.preparing ? "جارٍ تهيئة الميكروفون" : speech.listening
    ? "ارفع إصبعك للإرسال أو اسحبه بعيدًا للإلغاء" : "اضغط مطوّلًا وتكلّم، ثم ارفع إصبعك للإرسال";
  return (<>
    <button
      data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل"
      type="button"
      className={`ask-mic${speech.listening ? " listening" : ""}`}
      aria-busy={speech.preparing}
      aria-pressed={speech.listening}
      aria-label={hint}
      title={hint}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || pointer.current !== null || speech.busy()) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        setHeld(true);
        onStart();
        speech.toggle(true);
      }}
      onPointerMove={event => { if (pointer.current === event.pointerId && outside(event)) cancelPointer(event); }}
      onPointerCancel={cancelPointer}
      onLostPointerCapture={cancelPointer}
      onPointerUp={event => {
        if (pointer.current !== event.pointerId) return;
        if (outside(event)) return cancelPointer(event);
        pointer.current = null;
        setHeld(false);
        speech.stop();
      }}
      onClick={event => {
        // Keyboard and assistive activation only. A pointer click follows release.
        if (event.detail !== 0 || pointer.current !== null) return;
        if (speech.busy()) speech.stop();
        else { onStart(); speech.toggle(); }
      }}
    >
      <span className="ask-mic-halo" aria-hidden="true" />
      <span className="ask-mic-wave" aria-hidden="true"><i /><i /><i /><i /></span>
      {speech.listening ? <Square aria-hidden /> : <Mic aria-hidden />}
    </button>
    {held && speech.listening && <HoldTimer />}
  </>);
}
