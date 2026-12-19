/**
 * ── بطاقةُ الجواب ───────────────────────────────────────────────────────────────
 *
 * الجوابُ يُرسم قبل أن يُقرأ: رمزٌ يدلّ على نوعه، ورقمٌ كبيرٌ يتصاعد، وجملةٌ واحدة، ثم الشكلُ الذي
 * يناسب السؤال — حلقةٌ لنسبة القاعات، أعمدةٌ مرتّبة لمن هو الأكثر، تذاكرُ محاضراتٍ بأيامها،
 * شريطُ ساعاتٍ للفراغات. لا فقراتٍ ولا جداول. ولا يظهر شيءٌ لا يملكه الخادم في جوابه.
 *
 * هذا الملف لا يطلب شيئاً من الشبكة ولا يعرف الصلاحيات: يعرض ما أُعطيه ويُبلغ ما اختاره القارئ.
 */
import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowLeftRight, BookOpen, CalendarDays, ChartColumn, ChevronLeft, CircleHelp, Clock3, DoorOpen, Gauge, Moon, Pencil, Sparkles, TriangleAlert, Users } from "lucide-react";
import type { AskAnswer, AskIcon, AskLecture, AskTone } from "../../utils/askEngine";

const ICONS: Record<AskIcon, React.ComponentType<{ "aria-hidden"?: boolean }>> = {
  door: DoorOpen, users: Users, bars: ChartColumn, alert: TriangleAlert, clock: Clock3, book: BookOpen,
  gauge: Gauge, calendar: CalendarDays, sparkles: Sparkles, swap: ArrowLeftRight, question: CircleHelp, moon: Moon,
};
export const AskGlyph = ({ icon }: { icon: AskIcon }) => { const Glyph = ICONS[icon] || Sparkles; return <Glyph aria-hidden />; };

const reduced = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** رقمٌ يصعد من الصفر إلى قيمته في ثلثي ثانية؛ وما ليس رقماً صرفاً يظهر كما هو. */
function CountUp({ value }: { value: string }) {
  const target = /^\d{1,6}$/.test(value) ? Number(value) : null;
  const [shown, setShown] = useState(target === null || reduced() ? target : 0);
  useEffect(() => {
    if (target === null || reduced()) { setShown(target); return; }
    let frame = 0; const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 650);
      setShown(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return <>{target === null ? value : shown}</>;
}

/** حلقةُ نسبة: تمتلئ عند الظهور. */
function Ring({ value, max, tone, label }: { value: number; max: number; tone: AskTone; label: string }) {
  const [on, setOn] = useState(reduced());
  useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id); }, []);
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <figure className={`ask-ring ask-tone-${tone}`} aria-label={`${value} من ${max} ${label}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ask-ring-track" cx="50" cy="50" r="42" pathLength="100" />
        <circle className="ask-ring-arc" cx="50" cy="50" r="42" pathLength="100" strokeDasharray="100" strokeDashoffset={on ? 100 - ratio * 100 : 100} />
      </svg>
      <figcaption><b>{Math.round(ratio * 100)}<small>%</small></b><span>{label}</span></figcaption>
    </figure>
  );
}

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const mins = (clock: string) => { const [h, m] = String(clock).split(":").map(Number); return (h || 0) * 60 + (m || 0); };

function DayDots({ days }: { days: string[] }) {
  return (
    <span className="ask-days" aria-label={days.join("، ")}>
      {DAY_NAMES.map(name => <i key={name} className={days.includes(name) ? "on" : ""} title={name}>{name.slice(0, 2) === "ال" ? name.slice(2, 3) : name.slice(0, 1)}</i>)}
    </span>
  );
}

function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words[0] || "؟").slice(0, 1) + (words[1] ? words[1].slice(0, 1) : "");
}

function Tickets({ lectures }: { lectures: AskLecture[] }) {
  return (
    <ol className="ask-tickets">
      {lectures.map((lecture, index) => (
        <li key={`${lecture.id}-${index}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
          <time dir="ltr"><b>{lecture.start}</b><i aria-hidden="true" /><span>{lecture.end}</span></time>
          <div className="ask-ticket-body">
            <strong>{lecture.name || "مقرر"}{lecture.section ? <em>شعبة {lecture.section}</em> : null}</strong>
            <div className="ask-ticket-meta">
              {lecture.instructor ? <span className="ask-person"><i aria-hidden="true">{initials(lecture.instructor)}</i>{lecture.instructor}</span> : null}
              {lecture.room ? <span className="ask-room"><DoorOpen aria-hidden />{lecture.room}{lecture.hall ? `/${lecture.hall}` : ""}</span> : null}
            </div>
          </div>
          <DayDots days={lecture.days} />
        </li>
      ))}
    </ol>
  );
}

function RankBars({ bars }: { bars: NonNullable<AskAnswer["bars"]> }) {
  const [on, setOn] = useState(reduced());
  useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id); }, []);
  return (
    <ol className="ask-bars">
      {bars.map((bar, index) => (
        <li key={`${bar.label}-${index}`} className={index === 0 ? "top" : ""} style={{ transitionDelay: `${index * 70}ms` }}>
          <span className="ask-rank" aria-hidden="true">{index + 1}</span>
          <div className="ask-bar-copy"><strong>{bar.label}</strong>
            <span className="ask-bar-track"><span style={{ inlineSize: on ? `${Math.max(3, Math.round(bar.value * 100))}%` : "0%", transitionDelay: `${index * 70}ms` }} /></span>
          </div>
          <b dir="ltr">{bar.display}</b>
        </li>
      ))}
    </ol>
  );
}

function GapStrip({ gaps }: { gaps: NonNullable<AskAnswer["gaps"]> }) {
  const start = 8 * 60, span = 12 * 60;
  const days = DAY_NAMES.filter(name => gaps.some(g => g.day === name));
  return (
    <div className="ask-gaps" role="img" aria-label="الفراغات على ساعات اليوم">
      <div className="ask-gap-hours" aria-hidden="true">{[8, 10, 12, 14, 16, 18, 20].map(h => <span key={h} dir="ltr">{h}</span>)}</div>
      {days.map(day => (
        <div className="ask-gap-row" key={day}>
          <span>{day}</span>
          <div className="ask-gap-track">
            {gaps.filter(g => g.day === day).map((g, i) => (
              <i key={i} title={`${g.from}–${g.to}`} style={{ insetInlineStart: `${((mins(g.from) - start) / span) * 100}%`, inlineSize: `${(g.minutes / span) * 100}%` }}><b dir="ltr">{g.minutes}د</b></i>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export interface AskCardProps {
  answer: AskAnswer;
  /** تُقال حين جاء السؤال بالصوت: يظهر «سمعتُ» مع قلمٍ لتصحيحه. */
  heardByVoice?: boolean;
  /** هل للقارئ فتحُ هذه الشاشة؟ */
  canOpen: (view: NonNullable<AskAnswer["open"]>["view"]) => boolean;
  onOpen: (open: NonNullable<AskAnswer["open"]>) => void;
  onAsk: (text: string) => void;
  onEdit: () => void;
}

export default function AskCard({ answer, heardByVoice, canOpen, onOpen, onAsk, onEdit }: AskCardProps) {
  const tone: AskTone = answer.hero?.tone || answer.gauge?.tone || "plain";
  const open = answer.open && canOpen(answer.open.view) ? answer.open : null;
  return (
    <section className={`ask-card ask-tone-${tone} ask-kind-${answer.kind}`} aria-label="جواب السؤال" aria-live="polite">
      {heardByVoice ? (
        <button data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل" type="button" className="ask-heard" onClick={onEdit} title="صحّح ما سمعته">
          <span>سمعتُ</span><q>{answer.heard}</q><Pencil aria-hidden />
        </button>
      ) : null}

      <header className="ask-head">
        <span className="ask-orb"><AskGlyph icon={answer.icon} /></span>
        <div className="ask-head-copy">
          {answer.understood ? <small>{answer.understood}</small> : null}
          <p>{answer.sentence}</p>
        </div>
        {answer.gauge ? <Ring {...answer.gauge} />
          : answer.hero ? (
            <div className="ask-hero" aria-hidden="true">
              <b><CountUp value={answer.hero.value} /></b>
              {answer.hero.unit ? <span>{answer.hero.unit}</span> : null}
              {answer.hero.label ? <small>{answer.hero.label}</small> : null}
            </div>
          ) : null}
      </header>

      {answer.rooms?.length ? (
        <div className="ask-rooms">
          {answer.rooms.slice(0, 18).map((room, i) => (
            <span key={`${room.building}-${room.hall}`} style={{ animationDelay: `${Math.min(i, 12) * 28}ms` }}><DoorOpen aria-hidden /><b>{room.building}</b><small>{room.hall}</small></span>
          ))}
          {answer.rooms.length > 18 ? <span className="more">+{answer.rooms.length - 18}</span> : null}
        </div>
      ) : null}
      {answer.bars?.length ? <RankBars bars={answer.bars} /> : null}
      {answer.gaps?.length ? <GapStrip gaps={answer.gaps} /> : null}
      {answer.lectures?.length ? <Tickets lectures={answer.lectures} /> : null}

      {answer.choices?.length ? (
        <div className="ask-choices">
          {answer.choices.map(choice => (
            <button data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل" key={choice.ask} type="button" onClick={() => onAsk(choice.ask)}><BookOpen aria-hidden /><span>{choice.label}</span><ChevronLeft aria-hidden /></button>
          ))}
        </div>
      ) : null}

      {open ? (
        <footer className="ask-actions">
          <button data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل" type="button" className="ask-open" onClick={() => onOpen(open)}><span>افتح الشاشة</span><ArrowLeft aria-hidden /></button>
        </footer>
      ) : null}

      {answer.kind === "unknown" && answer.suggestions.length ? (
        <div className="ask-suggest" aria-label="أسئلة قريبة">
          {answer.suggestions.map(item => (
            <button data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل" key={item.text} type="button" onClick={() => onAsk(item.text)}><AskGlyph icon={item.icon} /><span>{item.text}</span></button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

