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

// Keep the iOS input open only during a repeat attempt. No recorder,
// destination, storage, network or transcript access. Keep only a peak flag.
export function watchInputLevel() {
  let closed = false;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let interval: number | undefined;
  let measured = false;
  let signal = false;
  const stop = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(interval);
    stream?.getTracks().forEach(track => track.stop());
    if (context) void context.close().catch(() => {});
  };
  try {
    const request = navigator.mediaDevices.getUserMedia({ audio: true });
    void request.then(input => {
      if (closed) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      stream = input;
      if (!context) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(input).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      interval = window.setInterval(() => {
        if (closed || context?.state !== "running" || !input.active) return;
        analyser.getFloatTimeDomainData(samples);
        measured = true;
        if (samples.some(value => Math.abs(value) > 0.01)) signal = true;
        samples.fill(0);
      }, 80);
    }).catch(stop);
    context = new window.AudioContext();
    void context.resume().catch(() => {});
  } catch { stop(); }
  return {
    stop,
    message: () => signal ? "وصل صوت إلى الميكروفون، لكن المتصفح لم يحوّله إلى نص."
      : measured ? "لم تُرصد إشارة صوتية واضحة من الميكروفون." : "",
  };
}

let startedOnIos = false;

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
    const started = performance.now();
    const trace = (name: string) => {
      if (debug) console.debug("[ask-mic]", debug, Math.round(performance.now() - started), "ms", name);
    };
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

    const level = ios && startedOnIos && navigator.mediaDevices?.getUserMedia
      ? watchInputLevel() : undefined;
    const noText = () => level?.message() || speechTimeout(stage);
    let ended = false;
    let text = "";
    let closing = false;
    let timer: number;
    let error = "";

    const finish = () => {
      if (recRef.current !== rec) return;
      window.clearTimeout(timer);
      level?.stop();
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
      level?.stop();
      if (ended) { finish(); return; }
      window.clearTimeout(timer);
      // Keep accepting final corrections until end. Bound the wait for broken engines.
      timer = window.setTimeout(() => {
        trace("end-timeout");
        try { rec.abort(); } catch { /* already closed */ }
        finish();
      }, 2000);
      try { rec.stop(); } catch { /* end may already be pending */ }
    };
    const expire = () => {
      trace(text ? "silence-timeout" : "no-result-timeout");
      if (!text) error = noText();
      close();
    };
    const arm = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, ms);
    };
    for (const [name, level] of Object.entries({
      audiostart: 2, soundstart: 3, speechstart: 4, speechend: 5, audioend: 0,
    })) {
      Object.assign(rec, { ["on" + name]: () => {
        if (recRef.current !== rec || closing) return;
        trace(name);
        stage = Math.max(stage, level);
        if (held || !ios) return;
        // Allow the native final result and end events to arrive before
        // requesting a stop. Bound engines that never finish on their own.
        if (name === "speechend" || name === "audioend") arm(1800);
        else if (name === "speechstart" && !text) arm(10000);
      } });
    }
    rec.onresult = event => {
      if (recRef.current !== rec) return;
      trace("result");
      const heard = readSpeechResults(event.results);
      if (!heard) { if (!text) stage = 6; return; }
      text = heard;
      if (!held && !closing) arm(ios && stage < 5 ? 3000 : 1800);
    };
    rec.onerror = event => {
      if (recRef.current !== rec) return;
      const code = String(event.error || "");
      trace("error:" + code);
      if (code === "no-speech" && !text) error = level?.message() || error || SPEECH_ERRORS[code];
      if (!error && code !== "aborted") error = SPEECH_ERRORS[code] || "انقطع الإملاء";
      if (held && !closing) text = "";
      close();
    };
    rec.onend = () => {
      trace("end");
      if (recRef.current !== rec) return;
      ended = true;
      level?.stop();
      if (held && !closing && text) return;
      if (!closing && !text && !error) error = noText();
      finish();
    };
    cancel.current = () => {
      window.clearTimeout(timer);
      if (recRef.current !== rec) return;
      level?.stop();
      recRef.current = null;
      requestStop.current = cancel.current = () => {};
      setPreparing(false);
      setListening(false);
      try { rec.abort(); } catch { /* already closed */ }
    };

    requestStop.current = () => {
      if (held && !text && !error) error = stage < 2
        ? "اضغط مطوّلًا حتى يبدأ الاستماع، ثم تكلّم." : noText();
      close();
    };
    setPreparing(true);
    if (held) {
      timer = window.setTimeout(() => {
        cancel.current();
        setProblem("انتهت مدة الاستماع. اضغط مطوّلًا للمحاولة مجددًا.");
      }, 60000);
    } else arm(10000);
    try {
      rec.start();
      if (ios) startedOnIos = true;
    } catch {
      error = "تعذّر البدء. اضغط على الميكروفون مرة أخرى.";
      finish();
    }
  }, []);

  useEffect(() => () => cancel.current(), []);
  return { supported, preparing, listening, problem, toggle: start, stop, cancel: () => cancel.current(), busy: () => Boolean(recRef.current) };
}
