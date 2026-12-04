import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import { AR, countOf } from "../utils/arabicCount";
import {
  hallLitAt, hallUsedBefore, openingAfterHours, openingClockText, openingLastEnd, openingNumbers, openingSkyline, placeSkyline,
  type OpeningHall, type OpeningLecture,
} from "../utils/dayOpeningScene";
import { burnInDrift, kuwaitNow, kuwaitSun, kuwaitWeekend, screenSky, SCREEN_CURSOR_IDLE_MS, SCREEN_REFRESH_MS, type KuwaitNow } from "../utils/dayScreen";
import { ClockFace, NightSky, OpeningSkyline, useNarrow, type WindowState } from "./DayOpening";
import "../styles/day-opening.css";

/**
 * ── «وضع الشاشة» (FR-DSH-038) ────────────────────────────────────────────────
 *
 * افتتاحية اليوم حيّةً لشاشة بهو القسم: تبقى مفتوحة طوال اليوم. الساعة تدقّ بتوقيت
 * الكويت، والشمس تسير على قوسها من الشروق إلى الغروب الحقيقيين، ثم ليلٌ بنجومٍ
 * وقمر؛ والنوافذ تضيء وتخبو من محاضرات اليوم الحقيقية (تُجلب كل دقيقة)، والأرقام
 * معها. أرقامٌ فقط: لا اسم أستاذٍ ولا اسم قاعة يُكتب على الشاشة.
 *
 * للشاشة الدائمة: زرّ ملء الشاشة، ومنع إطفائها حين يسمح المتصفح، ومؤشرٌ يختفي إذا
 * سكن، وإزاحةٌ صغيرة بطيئة تحمي الشاشة من الاحتراق. ومن يفضّل حركةً أقل: لا وميض.
 */

interface ScreenData { today: OpeningLecture[]; weekend: boolean; empty: boolean }

const num = (value: number) => Math.round(value).toLocaleString("ar-KW-u-nu-latn");
const dayLabelOf = (at: Date) => new Intl.DateTimeFormat("ar-KW-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kuwait" }).format(at);
const minutesOf = (value: string) => { const [h, m] = String(value || "").split(":").map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : NaN; };

export default function DayScreen({ onExit }: { onExit?: () => void }) {
  const [now, setNow] = useState<KuwaitNow>(() => kuwaitNow());
  const [data, setData] = useState<ScreenData | null>(null);
  const [failed, setFailed] = useState(false);
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const reduced = useMemo(() => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } }, []);

  /* الساعة: تدقّ كل ثانية بتوقيت الكويت. */
  useEffect(() => {
    const id = window.setInterval(() => setNow(kuwaitNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  /* بيانات اليوم: الآن، ثم كل دقيقة، وعند العودة إلى الشاشة، وعند يومٍ جديد. الفشل يُبقي آخر ما وصل. */
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard");
      if (!response.ok) throw new Error(String(response.status));
      const body = await response.json();
      setData({ today: Array.isArray(body?.today) ? body.today : [], weekend: Boolean(body?.weekend), empty: Boolean(body?.home?.empty) });
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), SCREEN_REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);
  useEffect(() => { void load(); }, [now.day, load]);

  /* الشاشة لا تنطفئ ما دامت مفتوحة (حيث يسمح المتصفح)، ويُعاد الطلب كلما عادت مرئية. */
  useEffect(() => {
    let lock: any = null, alive = true;
    const request = async () => {
      try {
        const api = (navigator as any).wakeLock;
        if (!api || document.visibilityState !== "visible") return;
        lock = await api.request("screen");
        if (!alive) lock?.release?.();
      } catch { /* غير مسموح: لا بأس */ }
    };
    void request();
    const onVisible = () => { if (document.visibilityState === "visible") void request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { alive = false; document.removeEventListener("visibilitychange", onVisible); try { lock?.release?.(); } catch { /* لا شيء */ } };
  }, []);

  /* المؤشر وأزرار التحكم تختفي إذا سكن المؤشر، وتعود مع أي حركة. */
  useEffect(() => {
    let timer = 0;
    const wake = () => { setIdle(false); window.clearTimeout(timer); timer = window.setTimeout(() => setIdle(true), SCREEN_CURSOR_IDLE_MS); };
    wake();
    const events = ["pointermove", "pointerdown", "keydown", "touchstart"] as const;
    events.forEach(name => window.addEventListener(name, wake, { passive: true }));
    return () => { window.clearTimeout(timer); events.forEach(name => window.removeEventListener(name, wake)); };
  }, []);

  /* ملء الشاشة، و«Escape» خارجه يعود إلى الرئيسية. */
  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.fullscreenElement) onExit?.(); };
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", sync); window.removeEventListener("keydown", onKey); };
  }, [onExit]);
  const toggleFull = () => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void (root.current || document.documentElement).requestFullscreen?.();
    } catch { /* المتصفح لا يدعمه */ }
  };
  const canFull = typeof document !== "undefined" && Boolean(document.documentElement.requestFullscreen);

  const minute = now.minute;
  const sun = useMemo(() => kuwaitSun(now.day), [now.day]);
  const sky = screenSky(minute + now.second / 60, sun);
  /* عطلة الأسبوع: اللوحة تحمل فيها جدول الأحد، لا «اليوم»؛ فلا نافذة تُضاء. */
  const weekend = kuwaitWeekend(now) || Boolean(data?.weekend);
  const today = useMemo(() => (data && !data.empty ? data.today : []), [data]);
  const skyline = useMemo(() => placeSkyline(openingSkyline(today)), [today]);
  const numbers = useMemo(() => openingNumbers(today, minute), [today, minute]);
  const lastEnd = useMemo(() => openingLastEnd(today), [today]);
  const firstStart = useMemo(() => today.reduce((m, r) => { const s = minutesOf(r.startTime); return Number.isFinite(s) && s < m ? s : m; }, Infinity), [today]);
  const afterHours = !weekend && today.length > 0 && openingAfterHours(today, minute);
  const beforeHours = !weekend && today.length > 0 && minute < firstStart;
  const drift = burnInDrift(minute, reduced ? 0 : now.second);
  const dayLabel = dayLabelOf(now.date);

  const stateOf = (hall: OpeningHall): WindowState =>
    weekend ? "" : hallLitAt(hall, minute) ? "lit" : !afterHours && hallUsedBefore(hall, minute) ? "used" : "";

  const peakCell = <div className={numbers.peak ? "is-on" : ""}><dt><span className="dop-peak-n">ذروة اليوم</span>{numbers.peak ? <span className="dop-peak-n"> · {countOf(numbers.peak.count, AR.lecture)}</span> : null}</dt>
    <dd>{numbers.peak ? openingClockText(numbers.peak.minute) : "—"}</dd></div>;

  const live = weekend ? "الجمعة والسبت عطلة"
    : !today.length ? "لا محاضرات اليوم"
    : afterHours ? [countOf(numbers.lectures, AR.lecture), lastEnd !== null ? `انتهى اليوم ${openingClockText(lastEnd)}` : ""].filter(Boolean).join("، ")
    : [countOf(numbers.lectures, AR.lecture), `${countOf(numbers.hallsNow, AR.room)} مشغولة الآن`].join("، ");

  return <div ref={root} className={`dop dop-on is-screen${idle ? " is-idle" : ""}${sky.night >= 1 ? " is-night" : ""}`} style={{
    ["--dop-top" as any]: sky.top, ["--dop-mid" as any]: sky.mid,
    ["--dop-sx" as any]: `${(88 - 76 * (sky.sun ?? 0)).toFixed(2)}%`, ["--dop-sy" as any]: `${(50 - 36 * Math.sin(Math.PI * (sky.sun ?? 0))).toFixed(2)}%`,
    ["--dop-day" as any]: (sky.sun ?? 0).toFixed(3), ["--dop-night" as any]: sky.night.toFixed(3), ["--dop-sun-on" as any]: sky.sun === null ? 0 : 1,
  }}>
    <div className="dop-sky" aria-hidden="true">
      <NightSky stars={narrow ? 30 : 64} />
      <i className="dop-sun" />
      <i className="dop-haze" />
    </div>
    <div className="dop-stage" style={{ transform: `translate(${drift.x}px, ${drift.y}px)` }}>
      <p className="dop-kicker"><span className="dop-live-dot" aria-hidden="true" />{dayLabel}</p>
      <p className="dop-clock" aria-hidden="true"><ClockFace minute={minute} /></p>
      <h1 className="sr-only">وضع الشاشة: افتتاحية اليوم حيّة</h1>
      <p className="sr-only" role="status" aria-live="polite">{live}</p>
      <div aria-hidden="true" style={{ display: "contents" }}>
        <OpeningSkyline {...skyline} narrow={narrow} stateOf={stateOf} maxPx={1500} />
      </div>
      {weekend || !today.length
        ? <p className="dop-screen-note" aria-hidden="true">{weekend ? "الجمعة والسبت عطلة" : "لا محاضرات اليوم"}</p>
        : <dl className="dop-numbers is-settled" aria-hidden="true">
          <div><dt>محاضرات اليوم</dt><dd>{num(numbers.lectures)}</dd></div>
          {afterHours ? <>
            {peakCell}
            <div className="dop-ended is-on"><dt>انتهى اليوم</dt><dd>{lastEnd !== null ? openingClockText(lastEnd) : "—"}</dd></div>
          </> : beforeHours ? <>
            <div><dt>أول محاضرة</dt><dd>{openingClockText(firstStart)}</dd></div>
            {peakCell}
          </> : <>
            <div><dt>قاعات مشغولة الآن</dt><dd>{num(numbers.hallsNow)}</dd></div>
            {peakCell}
          </>}
        </dl>}
    </div>
    <div className="dop-screen-bar">
      {failed ? <span className="dop-screen-stale">يُعاد الاتصال… الأرقام من آخر تحديث</span> : null}
      {canFull ? <button type="button" className="dop-off dop-screen-btn" onClick={toggleFull} aria-pressed={full}
        data-guide-ignore="يملأ الشاشة بوضع الشاشة أو يخرج منه؛ عرضٌ لا يغيّر بيانات">
        {full ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}{full ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
      </button> : null}
      {onExit ? <button type="button" className="dop-off dop-screen-btn" onClick={() => { try { if (document.fullscreenElement) void document.exitFullscreen(); } catch { /* لا شيء */ } onExit(); }}
        data-guide-ignore="يغلق وضع الشاشة ويعود إلى الرئيسية؛ عرضٌ لا يغيّر بيانات">
        <X aria-hidden="true" />إغلاق
      </button> : null}
    </div>
  </div>;
}
