/* «وضع الوقفة» — iPhone Duo نصف مفتوح والمفصل أفقي (DuoStand.swift يعلّم <html data-duo-stand> ومكان المفصل).
   الجهاز قائمٌ على المكتب: النصف الأعلى يُقرأ من بعيد (المحاضرة الجارية أو التالية، بلا أزرار)، والأسفل لمسٌ
   كبير يقلّب محاضرات اليوم. طبقةٌ فوق الصفحة: لا تنقّل ولا تغيير، وبطيّ الجهاز تعود الصفحة كما كانت.
   البيانات صفوف «اليوم» في الرئيسية نفسها. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Radio } from "lucide-react";
import { formatCompactDurationArabic, scheduleClockForDisplay } from "../utils/scheduleTime";
import "../styles/duo-stand.css";

type Lecture = { id: number; instructorName: string; courseCode: string; courseName: string; startTime: string; endTime: string; roomCode: string; roomHall: string };

const subscribe = (notify: () => void) => {
  window.addEventListener("duo-stand", notify);
  return () => window.removeEventListener("duo-stand", notify);
};
const standing = () => document.documentElement.hasAttribute("data-duo-stand");

const minutes = (value: string) => { const [h, m] = String(value || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const place = (row: Lecture) => [row.roomCode, row.roomHall].filter(Boolean).join(" · ");

/** `now`: دقيقة الكويت. في العطلة الصفوف صفوف الأحد (كما تقول الرئيسية)، فلا «جارية» ولا «التالية بعد». */
export default function DuoStand({ lectures, now, weekend }: { lectures: Lecture[]; now: number; weekend: boolean }) {
  const active = useSyncExternalStore(subscribe, standing, () => false);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { if (!active) setPicked(null); }, [active]);
  if (!active) return null;

  const running = weekend ? undefined : lectures.find(row => minutes(row.startTime) <= now && minutes(row.endTime) > now);
  const upcoming = weekend ? lectures[0] : lectures.find(row => minutes(row.startTime) > now);
  const live = running || upcoming;
  const shown = lectures.find(row => row.id === picked) || live;
  const at = shown ? lectures.findIndex(row => row.id === shown.id) : -1;
  const isRunning = Boolean(shown && running && shown.id === running.id);
  const kicker = !shown ? "" :
    weekend ? "محاضرات الأحد" :
    isRunning ? `الجارية الآن · تنتهي بعد ${formatCompactDurationArabic(minutes(shown.endTime) - now)}` :
    minutes(shown.startTime) > now ? `بعد ${formatCompactDurationArabic(minutes(shown.startTime) - now)}` : "انتهت";
  const done = shown && isRunning ? (now - minutes(shown.startTime)) / Math.max(1, minutes(shown.endTime) - minutes(shown.startTime)) : 0;
  const range = (row: Lecture) => `${scheduleClockForDisplay(row.startTime)} – ${scheduleClockForDisplay(row.endTime)}`;

  return createPortal(
    <div className="duo-stand no-print" dir="rtl" role="region" aria-label="وضع الوقفة: محاضرات اليوم">
      <section className="duo-stand-show" aria-live="polite">
        {shown ? (
          <div key={shown.id}>
            <p data-running={isRunning || undefined}>{isRunning ? <Radio aria-hidden="true" /> : null}{kicker}</p>
            <h2>{shown.courseName || shown.courseCode}</h2>
            <bdi className="duo-stand-time" dir="ltr">{range(shown)}</bdi>
            <p className="duo-stand-where">{[place(shown), shown.instructorName].filter(Boolean).join(" — ")}</p>
            {isRunning ? <i className="duo-stand-progress" style={{ ["--done" as any]: done }} aria-hidden="true" /> : null}
          </div>
        ) : (
          <div><h2>{lectures.length ? "انتهت محاضرات اليوم" : "لا محاضرات اليوم"}</h2></div>
        )}
      </section>
      <section className="duo-stand-control">
        {lectures.length ? (
          <>
            <nav aria-label="تقليب المحاضرات">
              <button type="button" data-guide-ignore="يقلّب المعروض في وضع الوقفة فقط" disabled={at === 0} onClick={() => setPicked(lectures[at < 0 ? lectures.length - 1 : at - 1].id)}><ChevronRight aria-hidden="true" />السابقة</button>
              <button type="button" data-guide-ignore="يعيد المعروض إلى المحاضرة الجارية أو التالية" disabled={picked === null} onClick={() => setPicked(null)}>الآن</button>
              <button type="button" data-guide-ignore="يقلّب المعروض في وضع الوقفة فقط" disabled={at < 0 || at >= lectures.length - 1} onClick={() => setPicked(lectures[at + 1].id)}>التالية<ChevronLeft aria-hidden="true" /></button>
            </nav>
            <ul>
              {lectures.map(row => (
                <li key={row.id}>
                  <button type="button" data-guide-ignore="يعرض المحاضرة في أعلى وضع الوقفة فقط" aria-pressed={shown?.id === row.id} onClick={() => setPicked(row.id)}>
                    <bdi dir="ltr">{scheduleClockForDisplay(row.startTime)}</bdi>
                    <span><strong>{row.courseName || row.courseCode}</strong><small>{place(row)}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </div>,
    document.body,
  );
}
