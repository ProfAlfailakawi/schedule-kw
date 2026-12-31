/**
 * «تُؤخذ معاً» كما تُرى: رقمٌ واحد، ثم سطرٌ لكل مقرر يحتاج شعبة: لماذا، ومتى تُنزَّل.
 * الضغطُ على السطر يفتح دليله (الشعب وامتلاؤها، والشعب المتداخلة بأوقاتها)، والوقتُ يفتح «موعد» معبّأً.
 * الشارتان تحت الرقم تصفّيان القائمة. قراءةٌ وحدها. الحساب في src/utils/sectionAdvice.ts.
 */
import React, { useId, useState } from "react";
import { BellOff, BellRing, CheckCircle2, ChevronDown, FileSpreadsheet, Hourglass, Layers, LockOpen, Plus, Upload, UsersRound } from "lucide-react";
import { AR, countOf, nounFor } from "../utils/arabicCount";
import type { ClashLine } from "../utils/openingSets";
import { SLOT_DAYS, type SlotDay } from "../utils/sameSlot";
import type { AdviceReading, AdviceSlot, SectionAdvice as Advice } from "../utils/sectionAdvice";
import { clockOf } from "../utils/takenTogether";
import CourseTags from "./CourseTags";
import "./section-advice.css";

export interface NewSectionSeed { courseId: number; days: SlotDay[]; start: string; end: string }
type Lens = "full" | "clash" | "watch";
const LENS: Record<Lens, { Icon: typeof Layers; word: string }> = {
  full: { Icon: UsersRound, word: "ممتلئة" },
  clash: { Icon: Layers, word: "متعارضة" },
  watch: { Icon: Hourglass, word: "قاربت الامتلاء" },
};
const CLASHES_SHOWN = 4;
const daysLine = (days: readonly string[], name: "label" | "short" = "label") => SLOT_DAYS.filter(day => days.includes(day.key)).map(day => day[name]).join(" · ");
const names = (list: readonly string[]) => (list.length > 2 ? `${list.slice(0, 2).join(" و")} و${list.length - 2} غيرهما` : list.join(" و"));

/** السببُ بأقل الكلمات. */
function reasonOf(item: Advice) {
  if (item.reasons.includes("full")) {
    const base = item.sections === 1 ? "شعبته الوحيدة ممتلئة" : item.sections === 2 ? "شعبتاه ممتلئتان" : `شعبه الـ${item.sections} ممتلئة`;
    return item.open > 1 ? `${base}، ويحتاج ${item.open === 2 ? "شعبتين" : countOf(item.open, AR.section)}` : base;
  }
  return `يتعارض مع ${names(item.peers.map(peer => peer.name))}`;
}

function SlotChip({ item, slot, onNew }: { key?: string; item: Advice; slot: AdviceSlot | null; onNew: (seed: NewSectionSeed) => void }) {
  return (
    <button type="button" className="sa-slot" onClick={() => onNew({ courseId: item.courseId, days: slot?.days || [], start: slot ? clockOf(slot.from) : "", end: slot ? clockOf(slot.to) : "" })}
      title={slot ? "أنزلها في هذا الوقت" : "لا وقت من أوقات القسم يناسب"}
      aria-label={slot ? `أنزل شعبة ${item.name}: ${daysLine(slot.days)} ${clockOf(slot.from)} إلى ${clockOf(slot.to)}` : `اختر وقت شعبة ${item.name}`}
      data-guide-ignore="يفتح «موعد» جديداً معبّأً بالمقرر والوقت المقترح؛ لا يحفظ شيئاً">
      <Plus aria-hidden="true" />
      {slot ? <span><small>{daysLine(slot.days, "short")}</small><b dir="ltr">{clockOf(slot.from)}</b></span> : <span><b>اختر وقتها</b></span>}
    </button>
  );
}

function Clash({ line, item, onOpen }: { key?: string; line: ClashLine; item: Advice; onOpen?: (rowId: number) => void }) {
  const peer = item.peers.find(other => other.id === line.b)?.name || "";
  const body = (
    <>
      <span><bdi dir="ltr">{line.aSection}</bdi><em aria-hidden="true">↔</em>{peer} <bdi dir="ltr">{line.bSection}</bdi></span>
      {line.when.map(at => <small key={`${at.days[0]}-${at.from}`}>{daysLine(at.days, "short")} <bdi dir="ltr">{clockOf(at.from)}–{clockOf(at.to)}</bdi></small>)}
    </>
  );
  return onOpen && line.aRowId
    ? <button type="button" onClick={() => onOpen(line.aRowId)} title="افتح هذا الموعد" aria-label={`افتح موعد ${item.name}، الشعبة ${line.aSection}: يتداخل مع ${peer}، الشعبة ${line.bSection}`} data-guide-ignore="يفتح الموعد المتداخل في محرّره؛ لا يحفظ شيئاً">{body}</button>
    : <p>{body}</p>;
}

/** الدليل: لا يُرى إلا لمن سأل «لماذا؟». */
function Proof({ item, onNew, onOpen, onIgnore }: { item: Advice; onNew?: (seed: NewSectionSeed) => void; onOpen?: (rowId: number) => void; onIgnore?: (keys: string[]) => void }) {
  const [all, setAll] = useState(false);
  const opens = [...new Set(item.peers.map(peer => peer.opens).filter(Boolean))];
  const clashes = all ? item.clashes : item.clashes.slice(0, CLASHES_SHOWN);
  return (
    <div className="sa-proof">
      <p className="sa-code"><small dir="ltr">{item.code}</small><CourseTags courseId={item.courseId} /></p>
      {item.fills.length ? (
        <ul className="sa-fills" aria-label={`${countOf(item.enrolled, AR.student)} في ${countOf(item.seats, AR.seat)}`}>
          {item.fills.map((fill, index) => {
            const share = Math.min(1, fill.enrolled / Math.max(1, fill.capacity));
            return <li key={`${fill.section}-${index}`} className={share >= 1 ? "is-full" : ""}><small dir="ltr">{fill.section}</small><i aria-hidden="true"><em style={{ inlineSize: `${share * 100}%` }} /></i><b dir="ltr">{fill.enrolled}/{fill.capacity}</b></li>;
          })}
        </ul>
      ) : null}
      {item.waitlist ? <p className="sa-fact"><Hourglass aria-hidden="true" /><span>في الانتظار {countOf(item.waitlist, AR.student)}</span></p> : null}
      {item.reasons.includes("full") && item.peers.length ? <p className="sa-fact"><Layers aria-hidden="true" /><span>ويتعارض مع {names(item.peers.map(peer => peer.name))}</span></p> : null}
      {item.reasons.includes("clash") && !item.allTimes ? <p className="sa-fact"><UsersRound aria-hidden="true" /><span>له شعبةٌ بلا تعارض، لكنها ممتلئة</span></p> : null}
      {clashes.length ? <div className="sa-clashes">{clashes.map(line => <Clash key={`${line.b}-${line.aSection}-${line.bSection}`} line={line} item={item} onOpen={onOpen} />)}</div> : null}
      {opens.length ? <p className="sa-fact"><LockOpen aria-hidden="true" /><span>وبسببه يتأخر {names(opens)}</span></p> : null}
      {onNew && item.slots.length > 1 ? <div className="sa-more-slots">{item.slots.slice(1).map(slot => <SlotChip key={`${slot.days.join()}${slot.from}`} item={item} slot={slot} onNew={onNew} />)}</div> : null}
      {item.clashes.length > CLASHES_SHOWN || (onIgnore && item.alerts.length) ? (
        <div className="sa-tail">
          {item.clashes.length > CLASHES_SHOWN ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} data-guide-ignore="يُظهر بقية الشعب المتداخلة أو يطويها؛ لا يغيّر شيئاً">{all ? "أقل" : <>البقية <bdi dir="ltr">{item.clashes.length - CLASHES_SHOWN}</bdi></>}</button> : null}
          {onIgnore && item.alerts.length ? <button type="button" onClick={() => onIgnore(item.alerts)} data-guide-ignore="يخفي هذا التعارض من الشاشة والشارة على هذا الجهاز؛ لا يغيّر الجدول"><BellOff aria-hidden="true" />تجاهل التعارض</button> : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ item, onNew, onOpen, onIgnore }: { key?: string; item: Advice; onNew?: (seed: NewSectionSeed) => void; onOpen?: (rowId: number) => void; onIgnore?: (keys: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const tone: Lens = item.reasons.includes("full") ? "full" : "clash";
  const { Icon } = LENS[tone];
  return (
    <li className={`sa-row is-${tone}${open ? " is-open" : ""}`}>
      <div className="sa-line">
        <button type="button" className="sa-why" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} data-guide-ignore="يُظهر دليل هذا المقرر أو يطويه؛ لا يغيّر شيئاً">
          <i aria-hidden="true"><Icon /></i>
          <span><b>{item.name}</b><small>{reasonOf(item)}</small></span>
          <ChevronDown aria-hidden="true" className="sa-turn" />
        </button>
        {onNew ? <SlotChip item={item} slot={item.slots[0] || null} onNew={onNew} /> : null}
      </div>
      <div id={id} hidden={!open}>{open ? <Proof item={item} onNew={onNew} onOpen={onOpen} onIgnore={onIgnore} /> : null}</div>
    </li>
  );
}

export interface QuietItem { key: string; name: string }

export default function SectionAdvice({ reading, reportAt, onUpload, onNew, onOpen, onIgnore, ignored = [], onRestore, unleveled = [] }: {
  reading: AdviceReading;
  /** متى رُفع الكشف؛ فارغٌ حين لا كشف على هذا الجهاز. */
  reportAt: string;
  onUpload?: () => void;
  onNew?: (seed: NewSectionSeed) => void;
  onOpen?: (rowId: number) => void;
  onIgnore?: (keys: string[]) => void;
  ignored?: readonly QuietItem[];
  onRestore?: (key: string) => void;
  /** إجباريٌّ بلا مستوى في الصحيفة: لا يدخل حكم التعارض حتى يُكمَل. */
  unleveled?: readonly QuietItem[];
}) {
  const [lens, setLens] = useState<Lens | null>(null);
  const [quiet, setQuiet] = useState<"unleveled" | "ignored" | null>(null);
  const { advice, total, watch } = reading;
  const date = reportAt ? new Date(reportAt) : null;
  const stamp = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long" }) : "";
  const counts: Record<Lens, number> = { full: advice.filter(item => item.reasons.includes("full")).length, clash: advice.filter(item => item.reasons.includes("clash")).length, watch: watch.length };
  const lenses = (["full", "clash", "watch"] as const).filter(key => counts[key]);
  /* مرشّحٌ فرغ (أُنزلت شعبتُه أو تُجوهل) يعود إلى الكل. */
  const active = lens && counts[lens] ? lens : null;
  const shown = active === "watch" ? [] : active ? advice.filter(item => item.reasons.includes(active)) : advice;
  const quietItems = quiet === "unleveled" ? unleveled : quiet === "ignored" ? ignored : [];
  const Face = reportAt ? CheckCircle2 : FileSpreadsheet;
  return (
    <section className="sa" aria-label="تُؤخذ معاً: الشعب التي تحتاج فتحاً">
      <header className="sa-hero">
        {total ? <strong>{total}</strong> : <Face aria-hidden="true" className="sa-face" />}
        <div>
          <h4>{total ? `${nounFor(total, AR.section)} ${total === 2 ? "جديدتان تُفتحان" : "جديدة تُفتح"}` : reportAt ? "لا تحتاج شعبة جديدة" : "أي شعبة تُفتح؟"}</h4>
          <small>{stamp ? `كشف التسجيل ${stamp}` : "ارفع كشف التسجيل لتظهر الشعب الممتلئة. يُحفظ على هذا الجهاز وحده"}</small>
        </div>
        {!reportAt && onUpload ? <button type="button" className="sa-upload" onClick={onUpload} data-guide-ignore="ينتقل إلى رفع كشف التسجيل في «افحص جدول التسجيل»؛ لا يغيّر شيئاً"><Upload aria-hidden="true" />ارفعه</button> : null}
      </header>
      {lenses.length > 1 || (lenses.length && !advice.length) ? (
        <div className="sa-lenses" role="group" aria-label="صفِّ القائمة">
          {lenses.map(key => {
            const { Icon, word } = LENS[key];
            return <button type="button" key={key} className={`is-${key}`} aria-pressed={active === key} onClick={() => setLens(active === key ? null : key)} data-guide-ignore="يصفّي القائمة؛ لا يغيّر شيئاً"><Icon aria-hidden="true" />{word}<b>{counts[key]}</b></button>;
          })}
        </div>
      ) : null}
      {shown.length ? <ul className="sa-list">{shown.map(item => <Row key={item.key} item={item} onNew={onNew} onOpen={onOpen} onIgnore={onIgnore} />)}</ul> : null}
      {active === "watch" ? <ul className="sa-list is-plain">{watch.map(course => <li key={course.code}><span>{course.name}</span><b>{course.left ? `باقٍ ${countOf(course.left, AR.seat)}` : "ممتلئ"}</b></li>)}</ul> : null}
      {unleveled.length || ignored.length ? (
        <footer className="sa-quiet">
          <div>
            {unleveled.length ? <button type="button" aria-expanded={quiet === "unleveled"} onClick={() => setQuiet(quiet === "unleveled" ? null : "unleveled")} data-guide-ignore="يُظهر المقررات التي لا مستوى لها أو يطويها؛ لا يغيّر شيئاً">{countOf(unleveled.length, AR.course)} بلا مستوى<ChevronDown aria-hidden="true" /></button> : null}
            {ignored.length ? <button type="button" aria-expanded={quiet === "ignored"} onClick={() => setQuiet(quiet === "ignored" ? null : "ignored")} data-guide-ignore="يُظهر ما تُجوهل على هذا الجهاز أو يطويه؛ لا يغيّر شيئاً">تجاهلت {ignored.length}<ChevronDown aria-hidden="true" /></button> : null}
          </div>
          {quietItems.length ? (
            <>
              {quiet === "unleveled" ? <p>لا يُفحص تعارضها حتى يُكمَل مستواها في «مراجعة الصحيفة».</p> : null}
              <ul>{quietItems.map(row => <li key={row.key}><span>{row.name}</span>{quiet === "ignored" && onRestore ? <button type="button" onClick={() => onRestore(row.key)} aria-label={`أعد التنبيه: ${row.name}`} title="أعد التنبيه" data-guide-ignore="يعيد هذا التعارض إلى الشاشة والشارة على هذا الجهاز"><BellRing aria-hidden="true" /></button> : null}</li>)}</ul>
            </>
          ) : null}
        </footer>
      ) : null}
    </section>
  );
}
