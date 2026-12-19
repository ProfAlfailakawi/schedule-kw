/**
 * ── السؤال من الشاشة: الطلبُ والذاكرةُ الصغيرة ───────────────────────────────────
 *
 * `run` يرسل الجملة إلى `/api/ask` ويحتفظ بجوابها. `live` سؤالٌ بالقواعد وحدها أثناء الكتابة
 * (لا يستدعي النموذجَ ولا يعرض «لم أفهم»)، وغيرُه سؤالٌ كامل بزرّ الإدخال أو من الميكروفون.
 *
 * ما يُحفظ على الجهاز نصُّ آخر ستة أسئلةٍ فقط (لا صوتَ ولا جواب)، وللقارئ أن يمسحها.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { AskAnswer } from "../../utils/askEngine";
import { safeStorage } from "../../utils/safeStorage";

const KEEP = 6;

export function useAsk(userId: number) {
  const storeKey = `schedule-ask-recent-${userId}`;
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const [recent, setRecent] = useState<string[]>(() => {
    try { const raw = JSON.parse(safeStorage.get(storeKey) || "[]"); return Array.isArray(raw) ? raw.filter(x => typeof x === "string").slice(0, KEEP) : []; } catch { return []; }
  });
  const controller = useRef<AbortController | null>(null);

  const remember = useCallback((text: string) => {
    setRecent(list => {
      const next = [text, ...list.filter(item => item !== text)].slice(0, KEEP);
      safeStorage.set(storeKey, JSON.stringify(next));
      return next;
    });
  }, [storeKey]);

  const forget = useCallback(() => { safeStorage.set(storeKey, "[]"); setRecent([]); }, [storeKey]);

  const clear = useCallback(() => { controller.current?.abort(); setAnswer(null); setAsking(false); setProblem(""); }, []);

  const run = useCallback(async (text: string, options: { live?: boolean } = {}) => {
    const q = text.trim();
    if (q.length < 2) return null;
    controller.current?.abort();
    const mine = new AbortController();
    controller.current = mine;
    setAsking(true); setProblem("");
    try {
      const response = await fetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: mine.signal,
        body: JSON.stringify({ q, live: Boolean(options.live) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        if (!options.live) setProblem(String(data?.error || "تعذّر الجواب الآن. جرّب بعد قليل."));
        return null;
      }
      /* أثناء الكتابة لا نعرض «لم أفهم»: القارئ لم يُنهِ جملته بعد. */
      if (options.live && data.kind === "unknown") { setAnswer(null); return null; }
      setAnswer(data as AskAnswer);
      if (!options.live && data.kind !== "unknown") remember(q);
      return data as AskAnswer;
    } catch (error: any) {
      if (error?.name !== "AbortError" && !options.live) setProblem("لا اتصال بالخادم.");
      return null;
    } finally {
      if (controller.current === mine) setAsking(false);
    }
  }, [remember]);

  useEffect(() => () => controller.current?.abort(), []);
  return { answer, asking, problem, recent, run, clear, forget, setAnswer };
}
