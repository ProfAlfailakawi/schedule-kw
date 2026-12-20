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

const ctor = (scope?: Window): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null;
  const w = (scope ?? window) as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

/** ٩:٣٠ و«9 : 30» ← 09:30، والأرقام الهندية عاديةً: كي يفهمها محلّل السؤال. */
export const speechToQuestion = (text: string) =>
  toEnglishDigits(text).replace(/[‎‏‪-‮⁦-⁩]/g, "").replace(/(\d{1,2})\s*[:：]\s*(\d{2})/g, "$1:$2").replace(/\s+/g, " ").trim();

export const SPEECH_ERRORS: Record<string, string> = {
  "not-allowed": "الميكروفون غير مسموح",
  "service-not-allowed": "الصوت غير مفعّل في المتصفح",
  "no-speech": "لم يتعرّف المتصفح على الكلام. حاول مرة أخرى.",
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
let frameBlocked = false;

// Keep start() inside the tap. A fresh same-origin about:blank document
// gives WebKit a new recognition context without navigating the dashboard.
function newSession(Rec: new () => Recognition, isolate: boolean) {
  if (isolate && !frameBlocked && typeof document !== "undefined") {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = "جلسة التعرّف على الكلام";
    try {
      document.body.appendChild(frame);
      const Local = frame.contentWindow && ctor(frame.contentWindow);
      if (Local) return { rec: new Local(), frame };
    } catch { /* Embedding or recognition unavailable in this context. */ }
    frame.remove();
    frameBlocked = true;
  }
  return { rec: new Rec(), frame: null };
}

export function readSpeechResults(results: SpeechRecognitionResultList) {
  const parts: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const part = speechToQuestion(results[i][0]?.transcript || "");
    if (!part) continue;
    // Safari may return the same full sentence as a final and a live result.
    if (i && results[i - 1].isFinal && !results[i].isFinal && parts.at(-1) === part) continue;
    parts.push(part);
  }
  return speechToQuestion(parts.join(" "));
}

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
    const ios = isIos();
    const { rec, frame } = newSession(Rec, ios && usedIosSpeech);
    const debug = speechDebugLanguage();
    const started = performance.now();
    const trace = (name: string) => {
      if (debug) console.debug("[ask-mic]", debug, Math.round(performance.now() - started), "ms", name);
    };
    trace(frame ? "new-document" : "main-document");
    Object.assign(rec, { onstart: () => {
      if (recRef.current !== rec) return;
      trace("start");
      setPreparing(false);
      setListening(true);
    } });
    if (debug) {
      for (const name of ["audiostart", "soundstart", "speechstart", "speechend", "audioend"]) {
        Object.assign(rec, { ["on" + name]: () => trace(name) });
      }
    }
    rec.lang = debug || "ar-SA";
    rec.interimResults = true;
    rec.continuous = !frame;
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
      frame?.remove();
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
      const heard = readSpeechResults(event.results);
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
      if (frame && ["not-allowed", "service-not-allowed"].includes(code)) frameBlocked = true;
      if (!error && code !== "aborted") error = SPEECH_ERRORS[code] || "انقطع الإملاء";
      close();
    };
    rec.onend = () => {
      trace("end");
      if (!closing && !text && !error) error = "انتهى الاستماع دون وصول نص من المتصفح.";
      finish();
    };
    cancel.current = () => {
      window.clearTimeout(timer);
      if (recRef.current !== rec) return;
      recRef.current = null;
      try { rec.abort(); } catch { /* already closed */ }
      frame?.remove();
    };

    requestStop.current = close;
    setPreparing(true);
    timer = window.setTimeout(() => {
      trace("no-result-timeout");
      error = "انتهت مهلة الاستماع دون وصول نص. حاول مرة أخرى.";
      close();
    }, 10000);
    try {
      rec.start();
      if (ios) usedIosSpeech = true;
    } catch {
      if (frame) frameBlocked = true;
      error = "تعذّر البدء. اضغط على الميكروفون مرة أخرى.";
      finish();
    }
  }, []);

  useEffect(() => () => cancel.current(), []);
  return { supported, preparing, listening, problem, toggle: start, stop };
}
