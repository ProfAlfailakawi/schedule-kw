/**
 * «افتح شعبة»: أولُ ما يُرى في «تُؤخذ معاً». رقمٌ واحد كبير، ثم بطاقةٌ لكل مقرر: شعبُه كما امتلأت،
 * والسببُ بأيقونة، ووقتٌ مقترح يفتح «موعد» معبّأً. قراءةٌ وحدها. الحساب في src/utils/sectionAdvice.ts.
 */
import React, { useState } from "react";
import { CalendarPlus, CheckCircle2, ChevronDown, FileSpreadsheet, Layers, LockOpen, PlusCircle, Upload, UsersRound } from "lucide-react";
import { AR, countOf, nounFor } from "../utils/arabicCount";
import { SLOT_DAYS, type SlotDay } from "../utils/sameSlot";
import type { AdviceReading, AdviceReason, AdviceSlot, SectionAdvice as Advice } from "../utils/sectionAdvice";
import { clockOf } from "../utils/takenTogether";
import CourseTags from "./CourseTags";
import "./section-advice.css";

export interface NewSectionSeed { courseId: number; days: SlotDay[]; start: string; end: string }
const REASON: Record<AdviceReason, { Icon: typeof Layers; word: string }> = {
  full: { Icon: UsersRound, word: "ممتلئة" },
  clash: { Icon: Layers, word: "متعارضة" },
};
const shortDay = (key: SlotDay) => SLOT_DAYS.find(day => day.key === key)?.label || "";
const daysLine = (slot: AdviceSlot) => SLOT_DAYS.filter(day => slot.days.includes(day.key)).map(day => shortDay(day.key)).join(" · ");

/** شعبُ المقرر أعمدةً صغيرة، كلٌّ بقدر امتلائها. */
function Fills({ item }: { item: Advice }) {
  if (!item.fills.length) return null;
  return (
    <div className="sa-fills">
      <div className="sa-tanks" role="img" aria-label={`${countOf(item.enrolled, AR.student)} من ${countOf(item.seats, AR.seat)}، والممتلئ ${countOf(item.fullSections, AR.section)} من ${item.sections}`}>
        {item.fills.map((fill, index) => {
          const share = Math.min(1, fill.enrolled / Math.max(1, fill.capacity));
          return <i key={`${fill.section}-${index}`} className={share >= 1 ? "is-full" : ""} title={`ش${fill.section} · ${fill.enrolled}/${fill.capacity}`}><em style={{ inlineSize: `${share * 100}%` }} /></i>;
        })}
      </div>
      <b dir="ltr">{item.enrolled}/{item.seats}</b>
    </div>
  );
}

function Why({ item }: { item: Advice }) {
  const opens = [...new Set(item.peers.map(peer => peer.opens).filter(Boolean))];
  return (
    <ul className="sa-why">
      {item.reasons.includes("full") ? <li className="is-full"><UsersRound aria-hidden="true" /><span>{item.sections === 1 ? "شعبته الوحيدة ممتلئة" : "كل شعبه ممتلئة"}{item.waitlist ? <>، وفي الانتظار <b>{item.waitlist}</b></> : null}</span></li> : null}
      {item.peers.length ? (
        <li className="is-clash"><Layers aria-hidden="true" />
          <span>{item.allTimes ? "كل أوقاته تتعارض مع" : "ما بقي فيه مقعد يتعارض مع"} {item.peers.map((peer, index) => <React.Fragment key={peer.id}>{index ? " و" : ""}<b>{peer.name}</b></React.Fragment>)}</span>
        </li>
      ) : null}
      {opens.length ? <li className="is-opens"><LockOpen aria-hidden="true" /><span>فيتأخر <b>{opens.join("، ")}</b></span></li> : null}
    </ul>
  );
}

function Card({ item, onNew }: { key?: string | number; item: Advice; onNew?: (seed: NewSectionSeed) => void }) {
  return (
    <article className="sa-card">
      <header>
        <div><h5>{item.name}</h5><p><small dir="ltr">{item.code}</small><CourseTags courseId={item.courseId} /></p></div>
        <span className="sa-open"><PlusCircle aria-hidden="true" />{countOf(item.open, AR.section)}</span>
      </header>
      <Fills item={item} />
      <Why item={item} />
      {item.slots.length ? (
        <div className="sa-slots">
          {item.slots.map(slot => {
            const body = <><CalendarPlus aria-hidden="true" /><span><small>{daysLine(slot)}</small><b dir="ltr">{clockOf(slot.from)} – {clockOf(slot.to)}</b></span></>;
            return onNew
              ? <button type="button" key={`${slot.days.join()}${slot.from}`} onClick={() => onNew({ courseId: item.courseId, days: slot.days, start: clockOf(slot.from), end: clockOf(slot.to) })}
                  aria-label={`أنزل شعبة ${item.name}: ${daysLine(slot)} ${clockOf(slot.from)} إلى ${clockOf(slot.to)}`} data-guide-ignore="يفتح «موعد» جديداً معبّأً بالمقرر والوقت المقترح؛ لا يحفظ شيئاً">{body}<em>أنزلها</em></button>
              : <p key={`${slot.days.join()}${slot.from}`}>{body}</p>;
          })}
        </div>
      ) : onNew ? (
        <div className="sa-slots">
          <button type="button" onClick={() => onNew({ courseId: item.courseId, days: [], start: "", end: "" })} aria-label={`اختر وقت شعبة ${item.name}`} data-guide-ignore="يفتح «موعد» جديداً بالمقرر وحده؛ لا يحفظ شيئاً">
            <CalendarPlus aria-hidden="true" /><span><small>لا وقت من أوقات القسم يناسب</small></span><em>اختر وقتها</em>
          </button>
        </div>
      ) : null}
    </article>
  );
}

export default function SectionAdvice({ reading, reportAt, onUpload, onNew }: {
  reading: AdviceReading;
  /** متى رُفع الكشف؛ فارغٌ حين لا كشف على هذا الجهاز. */
  reportAt: string;
  onUpload?: () => void;
  onNew?: (seed: NewSectionSeed) => void;
}) {
  const [showWatch, setShowWatch] = useState(false);
  const { advice, total, watch, settled } = reading;
  const date = reportAt ? new Date(reportAt) : null;
  const stamp = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long" }) : "";
  const tally = (["full", "clash"] as const).map(reason => ({ reason, count: advice.filter(item => item.reasons.includes(reason)).length })).filter(item => item.count);
  return (
    <section className="sa" aria-label="الشعب التي تحتاج فتحاً">
      <div className={`sa-hero${total ? "" : " is-calm"}`}>
        {total ? <strong>{total}</strong> : reportAt ? <CheckCircle2 aria-hidden="true" className="sa-ok" /> : <FileSpreadsheet aria-hidden="true" className="sa-ok" />}
        <div className="sa-lead">
          <h4>{total ? `${nounFor(total, AR.section)} ${total === 1 ? "جديدة تُفتح" : total === 2 ? "جديدتان تُفتحان" : "جديدة تُفتح"}` : reportAt ? "لا تحتاج شعبة جديدة" : "أي شعبة تُفتح؟"}</h4>
          {tally.length ? <ul className="sa-tally">{tally.map(({ reason, count }) => { const { Icon, word } = REASON[reason]; return <li key={reason} className={`is-${reason}`}><Icon aria-hidden="true" /><b>{count}</b>{word}</li>; })}</ul> : null}
          {stamp ? <small><FileSpreadsheet aria-hidden="true" />كشف التسجيل {stamp}</small> : null}
        </div>
      </div>
      {!reportAt ? (
        <div className="sa-upload">
          <p><b>ارفع كشف التسجيل لتظهر الشعب الممتلئة</b><small>يُحفظ على الجهاز الذي رُفع منه وحده</small></p>
          {onUpload ? <button type="button" onClick={onUpload} data-guide-ignore="ينتقل إلى رفع كشف التسجيل في «افحص جدول التسجيل»؛ لا يغيّر شيئاً"><Upload aria-hidden="true" />ارفعه</button> : null}
        </div>
      ) : null}
      {advice.length ? <div className="sa-grid">{advice.map(item => <Card key={item.key} item={item} onNew={onNew} />)}</div> : null}
      {settled.length ? <p className="sa-settled"><CheckCircle2 aria-hidden="true" /><span>كفاها ما أُضيف إلى الجدول: {settled.join("، ")}</span></p> : null}
      {watch.length ? (
        <div className="sa-watch">
          <button type="button" aria-expanded={showWatch} onClick={() => setShowWatch(!showWatch)} data-guide-ignore="يُظهر المقررات القريبة من الامتلاء أو يطويها؛ لا يغيّر شيئاً">
            <UsersRound aria-hidden="true" />قاربت الامتلاء <b>{watch.length}</b><ChevronDown aria-hidden="true" className={showWatch ? "is-open" : ""} />
          </button>
          {showWatch ? <ul>{watch.map(course => <li key={course.code}><span>{course.name}</span><b>{course.left ? `باقٍ ${countOf(course.left, AR.seat)}` : "ممتلئ"}</b></li>)}</ul> : null}
        </div>
      ) : null}
    </section>
  );
}
