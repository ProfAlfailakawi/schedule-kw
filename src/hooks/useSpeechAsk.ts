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

export function useSpeechAsk(onText: (text: string, final: boolean) => void) {
  /* داخل التطبيق لا زرّ للإملاء حتى يحمل الغلاف نصوص إذن الميكروفون والتعرّف على الكلام. */
  const supported = !isNativeApp() && Boolean(ctor());
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const callback = useRef(onText);
  callback.current = onText;

  const lastText = useRef("");
  const delivered = useRef(false);
  const watchdog = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);
  const retried = useRef(false);
  /* نسخةٌ واحدةٌ تُعاد طوال عمر الصفحة: Safari على الآيفون يصمت في كل نسخةٍ جديدةٍ بعد الأولى
     («لم أسمع شيئاً» في المرة الثانية)، بينما يعيد تشغيلَ النسخة نفسها بلا مشكلة. */
  const shared = useRef<Recognition | null>(null);

  const stop = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    window.clearTimeout(watchdog.current);
    setListening(false);
    if (rec) { try { rec.stop(); } catch { /* أُغلق */ } }
  }, []);

  /** ما سُمع يُسلَّم مرةً واحدة عند الانتهاء، سواءٌ ختمه المتصفح أم سكت القارئ. */
  const finish = useCallback(() => {
    const text = lastText.current;
    if (text && !delivered.current) { delivered.current = true; callback.current(text, true); }
    stop();
  }, [stop]);

  const launch = useCallback((rec: Recognition) => {
    recRef.current = rec;
    startedAt.current = Date.now();
    setListening(true);
    window.clearTimeout(watchdog.current);
    watchdog.current = window.setTimeout(() => { if (!lastText.current) { stop(); setProblem("لم أسمع شيئاً"); } }, 10000);
    try { rec.start(); } catch { try { rec.abort(); } catch { /* */ } window.setTimeout(() => { try { rec.start(); } catch { stop(); setProblem("تعذّر البدء"); } }, 250); }
  }, [stop]);

  const start = useCallback(() => {
    const Rec = ctor();
    if (!Rec) return;
    if (recRef.current) { finish(); return; }
    setProblem(""); lastText.current = ""; delivered.current = false; retried.current = false;
    const rec = shared.current || new Rec();
    shared.current = rec;
    rec.lang = "ar-SA"; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    rec.onresult = event => {
      if (recRef.current !== rec) return;
      let text = "";
      for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript + " ";
      const heard = speechToQuestion(text);
      if (!heard) return;
      lastText.current = heard;
      callback.current(heard, false);
      window.clearTimeout(watchdog.current);
      watchdog.current = window.setTimeout(finish, 1800);   // سكوتٌ بعد كلام: ننهي بما سُمع
    };
    rec.onerror = event => {
      if (recRef.current !== rec) return;
      const code = String(event?.error || "");
      /* صمتٌ فوريٌّ بعد البدء علامةُ ميكروفونٍ لم يُفرج عنه بعد: نعيد مرةً واحدة. */
      if ((code === "no-speech" || code === "aborted" || code === "audio-capture") && !retried.current && Date.now() - startedAt.current < 2500) {
        retried.current = true; recRef.current = null;
        window.setTimeout(() => launch(rec), 300);
        return;
      }
      if (code !== "aborted") setProblem(lastText.current ? "" : (SPEECH_ERRORS[code] || "انقطع الإملاء"));
      finish();
    };
    rec.onend = () => { if (recRef.current === rec) finish(); };
    launch(rec);
  }, [finish, launch]);

  useEffect(() => () => { stop(); try { shared.current?.abort(); } catch { /* */ } }, [stop]);
  return { supported, listening, problem, toggle: start, stop: finish };
}
