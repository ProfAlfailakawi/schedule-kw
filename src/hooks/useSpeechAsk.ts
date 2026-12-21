/**
 * ── السؤال بالصوت ────────────────────────────────────────────────────────────
 *
 * يستعمل خدمةَ الكلام في المتصفّح نفسها التي تستعملها صفحةُ الأستاذ (voiceInputScript):
 * لا يُحفظ صوتٌ عندنا، والعربيةُ إملاءً. يظهر الميكروفون حيث يُدعم فقط (باستثناء Safari)،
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
  // Safari exposes recognition even when hold-to-talk cannot finish reliably.
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/Version\/.*Safari\//i.test(ua) && !/(?:CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Chromium|Edg|OPR|SamsungBrowser)\//i.test(ua)) return null;
  const w = window as any;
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

// Diagnostic timeline (speechDebug only): event names and relative times, never text or audio.
export type SpeechTraceEntry = { session: number; ms: number; name: string };
const traceLog: SpeechTraceEntry[] = [];
const traceListeners = new Set<() => void>();
let sessionCount = 0;
let currentSession = 0;
let sessionStarted = 0;
export function speechTrace(name: string, session = currentSession) {
  if (!speechDebugLanguage()) return;
  const entry = { session, ms: Math.round(performance.now() - sessionStarted), name };
  traceLog.push(entry);
  if (traceLog.length > 400) traceLog.shift();
  console.debug("[ask-mic]", "#" + entry.session, entry.ms, "ms", name);
  traceListeners.forEach(listener => listener());
}
export const speechTraceEntries = () => traceLog.slice();
export const clearSpeechTrace = () => { traceLog.length = 0; traceListeners.forEach(listener => listener()); };
export function subscribeSpeechTrace(listener: () => void) {
  traceListeners.add(listener);
  return () => { traceListeners.delete(listener); };
}
if (typeof window !== "undefined") (window as any).__askMicTrace = speechTraceEntries;

// Report only events actually emitted by this browser. Missing events do
// not prove that the physical microphone was silent.
export function speechTimeout(stage: number) {
  return [
    "لم يؤكّد المتصفح بدء الاستماع.",
    "بدأ الاستماع دون تأكيد بدء التقاط الصوت.",
    "بدأ التقاط الصوت ولم يصل نص.",
    "رصد المتصفح صوتًا ولم يصل نص.",
    "رصد المتصفح كلامًا ولم يصل نص.",
    "انتهى الكلام ولم يصل نص.",
    "أعاد المتصفح نتيجة فارغة.",
  ][stage];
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

  const start = useCallback((held = false) => {
    const Rec = ctor();
    if (!Rec || recRef.current) return;
    const ios = isIos();
    const rec = new Rec();
    const debug = speechDebugLanguage();
    const session = currentSession = ++sessionCount;
    sessionStarted = performance.now();
    const trace = (name: string) => speechTrace(name, session);
    trace(`create held=${held} ios=${ios} lang=${debug || "ar-SA"}`);
    let stage = 0;
    Object.assign(rec, { onstart: () => {
      if (recRef.current !== rec) return;
      trace("start");
      stage = Math.max(stage, 1);
      setPreparing(false);
      setListening(true);
    } });
    rec.lang = debug || "ar-SA";
    rec.interimResults = true;
    // Keep listening through pauses while the button is held.
    rec.continuous = held || !ios;
    rec.maxAlternatives = 1;
    recRef.current = rec;
    setProblem("");

    let ended = false;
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
      if (ended) { finish(); return; }
      window.clearTimeout(timer);
      // Keep accepting final corrections until end. Bound the wait for broken engines.
      timer = window.setTimeout(() => {
        trace("end-timeout call:abort()");
        try { rec.abort(); } catch { /* already closed */ }
        finish();
      }, 2000);
      trace("call:stop()");
      try { rec.stop(); } catch { /* end may already be pending */ }
    };
    const expire = () => {
      trace(text ? "silence-timeout" : "no-result-timeout");
      if (!text) error = speechTimeout(stage);
      close();
    };
    const arm = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, ms);
    };
    for (const name of ["nomatch"]) Object.assign(rec, { ["on" + name]: () => trace(recRef.current === rec ? name : name + "(stale)") });
    for (const [name, level] of Object.entries({
      audiostart: 2, soundstart: 3, speechstart: 4, speechend: 5, audioend: 0,
    })) {
      Object.assign(rec, { ["on" + name]: () => {
        if (recRef.current !== rec) { trace(name + "(stale)"); return; }
        trace(closing ? name + "(closing)" : name);
        if (closing) return;
        stage = Math.max(stage, level);
        if (held || !ios) return;
        // Allow the native final result and end events to arrive before
        // requesting a stop. Bound engines that never finish on their own.
        if (name === "speechend" || name === "audioend") arm(1800);
        else if (name === "speechstart" && !text) arm(10000);
      } });
    }
    rec.onresult = event => {
      if (recRef.current !== rec) { trace("result(stale)"); return; }
      const last = event.results[event.results.length - 1];
      trace(`result ${last?.isFinal ? "final" : "interim"} n=${event.results.length}`);
      const heard = readSpeechResults(event.results);
      if (!heard) { if (!text) stage = 6; return; }
      text = heard;
      if (!held && !closing) arm(ios && stage < 5 ? 3000 : 1800);
    };
    rec.onerror = event => {
      const code = String(event.error || "");
      if (recRef.current !== rec) { trace("error(stale):" + code); return; }
      trace("error:" + code);
      if (!error && code !== "aborted") error = SPEECH_ERRORS[code] || "انقطع الإملاء";
      if (held && !closing) text = "";
      close();
    };
    rec.onend = () => {
      trace(recRef.current === rec ? "end" : "end(stale)");
      if (recRef.current !== rec) return;
      ended = true;
      if (held && !closing && text) return;
      if (!closing && !text && !error) error = speechTimeout(stage);
      finish();
    };
    cancel.current = () => {
      window.clearTimeout(timer);
      if (recRef.current !== rec) return;
      recRef.current = null;
      requestStop.current = cancel.current = () => {};
      setPreparing(false);
      setListening(false);
      trace("cancel call:abort()");
      try { rec.abort(); } catch { /* already closed */ }
    };

    requestStop.current = () => {
      if (held && !text && !error) error = stage < 2
        ? "اضغط مطوّلًا حتى يبدأ الاستماع، ثم تكلّم." : speechTimeout(stage);
      close();
    };
    setPreparing(true);
    if (held) {
      timer = window.setTimeout(() => {
        trace("hold-limit");
        cancel.current();
        setProblem("انتهت مدة الاستماع. اضغط مطوّلًا للمحاولة مجددًا.");
      }, 60000);
    } else arm(10000);
    try {
      trace("call:start()");
      rec.start();
    } catch {
      trace("start-threw");
      error = "تعذّر البدء. اضغط على الميكروفون مرة أخرى.";
      finish();
    }
  }, []);

  useEffect(() => () => cancel.current(), []);
  return { supported, preparing, listening, problem, toggle: start, stop, cancel: () => cancel.current(), busy: () => Boolean(recRef.current) };
}
