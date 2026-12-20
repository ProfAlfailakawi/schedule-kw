/**
 * ── السؤال بالصوت ────────────────────────────────────────────────────────────
 *
 * يستعمل خدمةَ الكلام في المتصفّح نفسها التي تستعملها صفحةُ الأستاذ (voiceInputScript):
 * لا يُحفظ صوتٌ عندنا، والعربيةُ إملاءً. يظهر الميكروفون حيث يُدعم فقط (Safari وChrome)،
 * ويُوقف نفسه بعد جملةٍ واحدة: السؤال جملةٌ لا خطبة.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isIos } from "../utils/pushClient";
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

// WebKit audio state outlives the search dialog, even when React unmounts it.
let usedIosSpeech = false;

export function useSpeechAsk(onText: (text: string, final: boolean) => void) {
  /* داخل التطبيق لا زرّ للإملاء حتى يحمل الغلاف نصوص إذن الميكروفون والتعرّف على الكلام. */
  const supported = !isNativeApp() && Boolean(ctor());
  const [preparing, setPreparing] = useState(false);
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

    let text = "";
    let closing = false;
    let timer: number;
    let error = "";

    const finish = () => {
      if (recRef.current !== rec) return;
      window.clearTimeout(timer);
      recRef.current = null;
      setPreparing(false);
      setListening(false);
      requestStop.current = cancel.current = () => {};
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
    const ios = isIos();
    const launch = () => {
      if (recRef.current !== rec) return;
      window.clearTimeout(timer);
      setPreparing(false);
      setListening(true);
      timer = window.setTimeout(() => {
        trace("no-result-timeout");
        error = SPEECH_ERRORS["no-speech"];
        close();
      }, 10000);
      requestStop.current = close;
      try {
        rec.start();
        if (ios) usedIosSpeech = true;
      } catch {
        error = "تعذّر البدء";
        finish();
      }
    };
    cancel.current = () => {
      window.clearTimeout(timer);
      if (recRef.current !== rec) return;
      recRef.current = null;
      try { rec.abort(); } catch { /* already closed */ }
    };

    // Preserve the first user-initiated start. For subsequent iOS sessions,
    // reopen and release the input before handing it back to Web Speech.
    if (!ios || !usedIosSpeech || !navigator.mediaDevices?.getUserMedia) {
      launch();
      return;
    }
    setPreparing(true);
    requestStop.current = finish;
    timer = window.setTimeout(() => {
      error = "تعذّرت تهيئة الميكروفون. حاول مرة أخرى.";
      finish();
    }, 10000);
    trace("prepare");
    void navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      // Always release even if the dialog closed while permission was pending.
      for (const track of stream.getTracks()) track.stop();
      if (recRef.current !== rec) return;
      trace("released");
      window.clearTimeout(timer);
      timer = window.setTimeout(launch, 150);
    }, reason => {
      if (recRef.current !== rec) return;
      trace("prepare-error:" + reason?.name);
      if (reason?.name === "NotAllowedError") {
        error = SPEECH_ERRORS["not-allowed"];
        finish();
      } else {
        launch();
      }
    });
  }, []);

  useEffect(() => () => cancel.current(), []);
  return { supported, preparing, listening, problem, toggle: start, stop };
}
