/**
 * ── السؤال بالصوت ────────────────────────────────────────────────────────────
 *
 * يستعمل خدمةَ الكلام في المتصفّح نفسها التي تستعملها صفحةُ الأستاذ (voiceInputScript):
 * لا يُحفظ صوتٌ عندنا، والعربيةُ إملاءً. يظهر الميكروفون حيث يُدعم فقط (Safari وChrome)،
 * ويُوقف نفسه بعد جملةٍ واحدة: السؤال جملةٌ لا خطبة.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isNativeApp } from "../utils/nativeApp";
import { toEnglishDigits } from "../utils/naturalQuery";

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((event: any) => void) | null; onerror: ((event: any) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};

const ctor = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

/** ٩:٣٠ و«9 : 30» ← 09:30، والأرقام الهندية عاديةً: كي يفهمها محلّل السؤال. */
export const speechToQuestion = (text: string) =>
  toEnglishDigits(text).replace(/[‎‏‪-‮⁦-⁩]/g, "").replace(/(\d{1,2})\s*[:：]\s*(\d{2})/g, "$1:$2").replace(/\s+/g, " ").trim();

export const SPEECH_ERRORS: Record<string, string> = {
  "not-allowed": "الميكروفون غير مسموح",
  "service-not-allowed": "الصوت غير مفعّل في المتصفح",
  "no-speech": "لم أسمع شيئاً",
  "audio-capture": "لا ميكروفون",
  network: "تعذّر الاتصال",
  "language-not-supported": "العربية غير مدعومة هنا",
};

// Explicit Web Inspector testing only. Never log transcripts or audio.
export function speechDebugLanguage() {
  if (typeof window === "undefined") return null;
  const lang = new URLSearchParams(window.location.search).get("speechDebug");
  return lang && ["ar-SA", "ar-KW", "ar-AE"].includes(lang) ? lang : null;
}

export function useSpeechAsk(onText: (text: string, final: boolean) => void) {
  /* داخل التطبيق لا زرّ للإملاء حتى يحمل الغلاف نصوص إذن الميكروفون والتعرّف على الكلام. */
  const supported = !isNativeApp() && Boolean(ctor());
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const callback = useRef(onText);
  callback.current = onText;

  const cancel = useRef<() => void>(() => {});
  const requestStop = useRef<() => void>(() => {});
  const stop = useCallback(() => requestStop.current(), []);

  const start = useCallback(() => {
    const Rec = ctor();
    if (!Rec || recRef.current) return;
    const rec = new Rec();
    const debug = speechDebugLanguage();
    const started = performance.now();
    const trace = (name: string) => {
      if (debug) console.debug("[ask-mic]", debug, Math.round(performance.now() - started), "ms", name);
    };
    if (debug) {
      for (const name of ["start", "audiostart", "soundstart", "speechstart"]) {
        Object.assign(rec, { ["on" + name]: () => trace(name) });
      }
    }
    rec.lang = debug || "ar-SA";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    recRef.current = rec;
    setProblem("");
    setListening(true);
    let text = "";
    let closing = false;
    let timer: number;
    let error = "";

    const finish = () => {
      if (recRef.current !== rec) return;
      window.clearTimeout(timer);
      recRef.current = null;
      setListening(false);
      if (text) callback.current(text, true);
      else if (error) setProblem(error);
    };
    const close = () => {
      if (recRef.current !== rec || closing) return;
      closing = true;
      window.clearTimeout(timer);
      // Keep accepting final corrections until end. Bound the wait for broken engines.
      timer = window.setTimeout(() => {
        trace("end-timeout");
        try { rec.abort(); } catch { /* already closed */ }
        finish();
      }, 2000);
      try { rec.stop(); } catch { /* end may already be pending */ }
    };
    requestStop.current = close;
    rec.onresult = event => {
      if (recRef.current !== rec) return;
      trace("result");
      let raw = "";
      for (let i = 0; i < event.results.length; i++) raw += event.results[i][0].transcript + " ";
      const heard = speechToQuestion(raw);
      if (!heard) return;
      text = heard;
      if (!closing) {
        window.clearTimeout(timer);
        timer = window.setTimeout(close, 1800);
      }
    };
    rec.onerror = event => {
      if (recRef.current !== rec) return;
      const code = String(event.error || "");
      trace("error:" + code);
      if (code !== "aborted") error = SPEECH_ERRORS[code] || "انقطع الإملاء";
      close();
    };
    rec.onend = () => { trace("end"); finish(); };
    timer = window.setTimeout(() => {
      trace("no-result-timeout");
      error = SPEECH_ERRORS["no-speech"];
      close();
    }, 10000);
    try { rec.start(); } catch { error = "تعذّر البدء"; finish(); }
    cancel.current = () => {
      window.clearTimeout(timer);
      if (recRef.current !== rec) return;
      recRef.current = null;
      try { rec.abort(); } catch { /* already closed */ }
    };
  }, []);

  useEffect(() => () => cancel.current(), []);
  return { supported, listening, problem, toggle: start, stop };
}
