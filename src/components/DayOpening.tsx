import React, { useEffect, useMemo, useRef, useState } from "react";
import { AR, countOf } from "../utils/arabicCount";
import { OPENING_MS, OPENING_STILL_MS, writeOpeningOff, type OpeningMode } from "../utils/dayOpening";
import {
  backdropCity, hallLitAt, hallUsedBefore, openingAfterHours, openingClock, openingClockText, openingLastEnd, openingNightSky,
  openingNumbers, openingSky, openingSkyline, placeSkyline, SKY_WIN, windowAt, OPENING_DAWN, OPENING_DUSK,
  type OpeningHall, type OpeningLecture, type PlacedBuilding,
} from "../utils/dayOpeningScene";
import { screenStars } from "../utils/dayScreen";
import "../styles/day-opening.css";

/**
 * ── افتتاحية اليوم (FR-DSH-036، FR-DSH-038) ─────────────────────────────────
 *
 * أول دخولٍ إلى الرئيسية كل يوم: سماءٌ بدرجات «نبض القاعات» تجري من الفجر إلى
 * ساعة الآن، ومباني القسم أمامها تضيء نوافذها (كل نافذةٍ قاعة) كلما بدأت فيها
 * محاضرة، ثم ثلاثة أرقامٍ من اليوم، ثم تنسحب إلى اللوحة.
 *
 * وبعد آخر محاضرة لا تقول «0 قاعات مشغولة الآن»: تصير «ملخص اليوم» — يجري اليوم
 * كله، ثم يحلّ الليل بنجومه وقمره، وتنطفئ الأضواء واحدةً بعد أخرى، والأرقام:
 * محاضرات اليوم، وذروته، وساعة انتهائه.
 *
 * رسمٌ ثنائي الأبعاد (SVG) لا three.js: المجسّم وحده يزيد حمولة الرئيسية
 * بمئات الكيلوبايتات وثوانٍ من التهيئة على الهاتف، والافتتاحية لا تحتاج عمقاً
 * لتقول «هذه قاعاتك اليوم». تُحمَّل كسولاً، ولا شيء منها في حمولة اللوحة.
 *
 * لا تحجب شيئاً: الطبقة لا تلتقط المؤشر، وأيّ ضغطةٍ أو مفتاحٍ أو تمريرٍ يسحبها
 * فوراً ويصل إلى ما تحته. ولا تُطبع.
 */

const SWEEP_FROM = 320, SWEEP_MS = 3000;
/* «ملخص اليوم»: اليوم كله أسرع، ثم الليل، ثم تنطفئ الأضواء واحدةً بعد أخرى. */
const SUM_SWEEP_MS = 2100, SUM_NIGHT_MS = 700, SUM_OFF_MS = 1300;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const num = (value: number) => Math.round(value).toLocaleString("ar-KW-u-nu-latn");

/** حالة النافذة في رسمةٍ ما: مضاءة، أو أثرُ ما انتهى، أو مطفأة. */
export type WindowState = "lit" | "used" | "";

/** سماء الليل: نجومٌ ثابتة المواضع وهلالٌ هادئ؛ تظهر بقدر --dop-night. */
export function NightSky({ stars = 46 }: { stars?: number }) {
  const field = useMemo(() => screenStars(stars), [stars]);
  return <>
    <span className="dop-stars">{field.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2, animationDelay: `${s.delay}s` }} />)}</span>
    <i className="dop-moon" />
  </>;
}

/** الأفق: مباني القسم بنوافذها أمام مدينةٍ خافتة. يُرسم في الافتتاحية ووضع الشاشة معاً. */
export function OpeningSkyline({ placed, width, height, narrow, stateOf, maxPx = 1120 }: {
  placed: PlacedBuilding[]; width: number; height: number; narrow: boolean;
  stateOf: (hall: OpeningHall, rank: number) => WindowState; maxPx?: number;
}) {
  const { W, H } = SKY_WIN;
  /* أفقٌ عريض: مباني القسم في وسطه، ومدينةٌ خافتة خلفها تعطي العمق ولا تُضاء.
     على الهاتف المدينة أضيق والمباني أكبر: الأفق يملأ العرض ولا يصغر. */
  const vbW = Math.max(width + (narrow ? 70 : 160), narrow ? 210 : 440), vbH = Math.max(height, 90) + 22;
  const offset = (vbW - width) / 2, ground = vbH - 14;
  const city = useMemo(() => backdropCity(vbW, height), [vbW, height]);
  let rank = 0;
  return <svg className="dop-skyline" viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMax meet"
    style={{ width: `min(100%, ${Math.round(Math.min(maxPx, vbW * 2.4))}px)`, aspectRatio: `${vbW} / ${vbH}` }}>
    <defs>
      <filter id="dop-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.2" /></filter>
      <linearGradient id="dop-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1d3a33" /><stop offset="1" stopColor="#0c1d19" />
      </linearGradient>
    </defs>
    <g className="dop-city">{city.map((b, i) => <rect key={i} x={b.x} y={ground - b.h} width={b.w} height={b.h} rx="1.5" />)}</g>
    <rect x="0" y={ground} width={vbW} height={vbH - ground} className="dop-earth" />
    <line x1="0" x2={vbW} y1={ground} y2={ground} className="dop-ground" />
    {placed.map(p => {
      const x0 = offset + p.x, y0 = ground - p.height;
      return <g key={p.building.code}>
        <rect x={x0} y={y0} width={p.width} height={p.height} rx="2.5" className="dop-wall" fill="url(#dop-wall)" />
        <rect x={x0 - 2} y={y0} width={p.width + 4} height="4" rx="1.5" className="dop-roof" />
        <rect x={x0 + p.width / 2 - 5} y={ground - 10} width="10" height="10" rx="1.5" className="dop-door" />
        {p.building.halls.map((hall, i) => {
          const { x, y } = windowAt(p, i, x0, y0);
          const state = stateOf(hall, rank++);
          return <g key={hall.key} className={state === "lit" ? "is-lit" : state === "used" ? "is-used" : undefined}>
            {state === "lit" ? <rect x={x - 2} y={y - 2} width={W + 4} height={H + 4} rx="3" className="dop-halo" filter="url(#dop-glow)" /> : null}
            <rect x={x} y={y} width={W} height={H} rx="2" className="dop-win" />
          </g>;
        })}
      </g>;
    })}
  </svg>;
}

/** ترتيبٌ ثابت مبعثر لانطفاء الأضواء: لا من اليسار إلى اليمين كأنه مسح. */
const offOrder = (rank: number, total: number) => ((rank * 7 + 3) % Math.max(1, total)) / Math.max(1, total);

export function useNarrow(): boolean {
  return useMemo(() => { try { return window.matchMedia("(max-width: 560px)").matches; } catch { return false; } }, []);
}

/** الساعة كما تُكتب في الافتتاحية: الرقم كبيراً و«ص/م» ذهبيةً صغيرة. */
export function ClockFace({ minute }: { minute: number }) {
  const [clock, period] = openingClockText(minute).split(" ");
  return <><span>{clock}</span><small>{period}</small></>;
}

export default function DayOpening({ mode, today, dayLabel, onDone, replay = false }: {
  mode: Exclude<OpeningMode, "none">;
  today: readonly OpeningLecture[];
  dayLabel: string;
  onDone: () => void;
  /** «شاهدها» من بطاقة النبض: لا زرّ «لا تعرضها بعد اليوم» في إعادةٍ طلبها صاحبها. */
  replay?: boolean;
}) {
  const nowMinute = useMemo(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }, []);
  const summaryMode = useMemo(() => openingAfterHours(today, nowMinute), [today, nowMinute]);
  const lastEnd = useMemo(() => openingLastEnd(today), [today]);
  const target = summaryMode ? OPENING_DUSK : openingClock(nowMinute);
  const skyline = useMemo(() => placeSkyline(openingSkyline(today)), [today]);
  const numbers = useMemo(() => openingNumbers(today, nowMinute), [today, nowMinute]);
  const hallCount = useMemo(() => skyline.placed.reduce((n, p) => n + p.building.halls.length, 0), [skyline]);
  const still = mode === "still";
  const [minute, setMinute] = useState(still ? target : OPENING_DAWN);
  /* الملخص وحده: الليل يحلّ (0→1)، ثم الأضواء تنطفئ (0→1). */
  const [night, setNight] = useState(still && summaryMode ? 1 : 0);
  const [off, setOff] = useState(still && summaryMode ? 1 : 0);
  const [phase, setPhase] = useState<"in" | "on" | "out">(still ? "on" : "in");
  const done = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  /* الانسحاب: مرةً واحدة، بتلاشٍ قصير (ولا تلاشي لمن يفضّل حركةً أقل). */
  const withdraw = useRef<() => void>(() => undefined);
  withdraw.current = () => {
    if (done.current) return;
    done.current = true;
    if (still) { doneRef.current(); return; }
    setPhase("out");
    window.setTimeout(() => doneRef.current(), 620);
  };

  /* الساعة تجري من الفجر إلى الآن (أو إلى المساء في الملخص)، ثم تقف؛ وبعد المدة كلها تنسحب وحدها. */
  useEffect(() => {
    if (still) {
      const timer = window.setTimeout(() => withdraw.current(), OPENING_STILL_MS);
      return () => window.clearTimeout(timer);
    }
    let raf = 0;
    const t0 = performance.now();
    const sweep = summaryMode ? SUM_SWEEP_MS : SWEEP_MS;
    const end = SWEEP_FROM + sweep + (summaryMode ? SUM_NIGHT_MS + SUM_OFF_MS : 0);
    const step = (now: number) => {
      const t = now - t0;
      if (t > 40) setPhase(current => (current === "in" ? "on" : current));
      const u = clamp01((t - SWEEP_FROM) / sweep);
      setMinute(OPENING_DAWN + (target - OPENING_DAWN) * (summaryMode ? u : ease(u)));
      if (summaryMode) {
        setNight(ease(clamp01((t - SWEEP_FROM - sweep) / SUM_NIGHT_MS)));
        setOff(clamp01((t - SWEEP_FROM - sweep - SUM_NIGHT_MS * 0.6) / SUM_OFF_MS));
      }
      if (t < end) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const timer = window.setTimeout(() => withdraw.current(), OPENING_MS - 620 + (summaryMode ? 600 : 0));
    return () => { cancelAnimationFrame(raf); window.clearTimeout(timer); };
  }, [still, target, summaryMode]);

  /* أيّ ضغطةٍ أو مفتاحٍ أو تمريرٍ أو طباعة: تنسحب، والفعل يصل إلى ما تحتها. */
  useEffect(() => {
    const skip = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(".dop-off")) return;
      withdraw.current();
    };
    const opts = { capture: true, passive: true } as const;
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach(name => window.addEventListener(name, skip, opts));
    window.addEventListener("beforeprint", skip);
    return () => {
      events.forEach(name => window.removeEventListener(name, skip, opts));
      window.removeEventListener("beforeprint", skip);
    };
  }, []);

  const swept = minute >= target - 0.5;
  const sky = summaryMode && swept && night > 0 ? openingNightSky(night) : openingSky(minute);
  const settled = still || (summaryMode ? off >= 1 : swept);
  const t = clamp01((minute - OPENING_DAWN) / Math.max(1, OPENING_DUSK - OPENING_DAWN));
  const litNow = useMemo(() => {
    let count = 0;
    for (const p of skyline.placed) for (const hall of p.building.halls) if (hallLitAt(hall, minute)) count += 1;
    return count;
  }, [skyline, minute]);
  const lecturesSoFar = useMemo(() => today.filter(row => {
    const [h, m] = String(row.startTime || "").split(":").map(Number);
    return h * 60 + (m || 0) <= minute;
  }).length, [today, minute]);
  const peakShown = numbers.peak && (settled || minute >= numbers.peak.minute);

  /* في الملخص، بعد أن يجري اليوم: كل قاعةٍ عملت اليوم مضاءةٌ مع الغسق، ثم تنطفئ واحدةً بعد أخرى. */
  const stateOf = (hall: OpeningHall, rank: number): WindowState => {
    if (summaryMode && swept) {
      if (!hall.windows.length) return "";
      return offOrder(rank, hallCount) >= off ? "lit" : "used";
    }
    return hallLitAt(hall, minute) ? "lit" : hallUsedBefore(hall, minute) ? "used" : "";
  };

  const summary = summaryMode
    ? [
      `ملخص ${dayLabel}`,
      countOf(numbers.lectures, AR.lecture),
      numbers.peak ? `ذروة اليوم ${openingClockText(numbers.peak.minute)}` : "",
      lastEnd !== null ? `انتهى اليوم ${openingClockText(lastEnd)}` : "انتهى اليوم",
    ].filter(Boolean).join("، ")
    : [
      `افتتاحية ${dayLabel}`,
      countOf(numbers.lectures, AR.lecture),
      `${countOf(numbers.hallsNow, AR.room)} مشغولة الآن`,
      numbers.peak ? `ذروة اليوم ${openingClockText(numbers.peak.minute)}` : "",
    ].filter(Boolean).join("، ");

  const narrow = useNarrow();
  const clockMinute = summaryMode
    ? (swept ? nowMinute : Math.floor(minute / 5) * 5)
    : (settled ? target : Math.floor(minute / 5) * 5);
  const peakCell = <div className={peakShown ? "is-on" : ""}><dt><span className="dop-peak-n">ذروة اليوم</span>{numbers.peak && peakShown ? <span className="dop-peak-n"> · {countOf(numbers.peak.count, AR.lecture)}</span> : null}</dt>
    <dd>{numbers.peak && peakShown ? openingClockText(numbers.peak.minute) : "—"}</dd></div>;

  return <div className={`dop dop-${phase}${still ? " is-still" : ""}${summaryMode ? " is-summary" : ""}`} style={{
    ["--dop-top" as any]: sky.top, ["--dop-mid" as any]: sky.mid,
    ["--dop-sx" as any]: `${(88 - 76 * t).toFixed(2)}%`, ["--dop-sy" as any]: `${(50 - 36 * Math.sin(Math.PI * t)).toFixed(2)}%`,
    ["--dop-day" as any]: t.toFixed(3), ["--dop-night" as any]: night.toFixed(3),
  }}
    role="status" aria-live="polite" aria-label={summary}>
    <div className="dop-sky" aria-hidden="true">
      {summaryMode ? <NightSky /> : null}
      <i className="dop-sun" />
      <i className="dop-haze" />
    </div>
    <div className="dop-stage" aria-hidden="true">
      <p className="dop-kicker">{summaryMode ? <>ملخص اليوم <span className="dop-kicker-sep">·</span> {dayLabel}</> : dayLabel}</p>
      <p className="dop-clock"><ClockFace minute={clockMinute} /></p>
      <OpeningSkyline {...skyline} narrow={narrow} stateOf={stateOf} />
      <dl className={`dop-numbers${settled ? " is-settled" : ""}`}>
        <div><dt>محاضرات اليوم</dt><dd>{num(settled || summaryMode && swept ? numbers.lectures : lecturesSoFar)}</dd></div>
        {summaryMode ? <>
          {peakCell}
          <div className={`dop-ended${swept ? " is-on" : ""}`}><dt>انتهى اليوم</dt><dd>{lastEnd !== null && swept ? openingClockText(lastEnd) : "—"}</dd></div>
        </> : <>
          <div><dt>{settled ? "قاعات مشغولة الآن" : "قاعات مضاءة"}</dt><dd>{num(settled ? numbers.hallsNow : litNow)}</dd></div>
          {peakCell}
        </>}
      </dl>
    </div>
    <div className="dop-foot">
      <span aria-hidden="true">اضغط أي مكان للمتابعة</span>
      {replay ? null : <button type="button" className="dop-off" onClick={() => { writeOpeningOff(true); withdraw.current(); }}
        data-guide-ignore="يوقف افتتاحية اليوم على هذا الجهاز؛ تفضيلٌ محلي لا يغيّر بيانات">لا تعرضها بعد اليوم</button>}
    </div>
  </div>;
}
