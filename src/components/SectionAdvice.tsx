/**
 * «تُؤخذ معاً» كما تُرى: رقمٌ واحد، ثم سطرٌ لكل مقرر يحتاج شعبة: لماذا، ومتى تُنزَّل.
 * الضغطُ على السطر يفتح دليله (الشعب وامتلاؤها، والشعب المتداخلة بأوقاتها)، والوقتُ يفتح «موعد» معبّأً.
 * الشعبُ مرسومةٌ قاعاتٍ صغيرة (SeatRoom.tsx)، والجديدةُ منها تمتلئ بمن لا مقعد لهم في الإحصائية.
 * الشارات تحت الرقم تصفّيان القائمة. قراءةٌ وحدها. الحساب في src/utils/sectionAdvice.ts.
 */
import React, { useId, useState } from "react";
import { ArrowLeftRight, BellOff, BellRing, CheckCircle2, ChevronDown, FileSpreadsheet, Hourglass, Layers, LockOpen, Plus, Target, Upload, UsersRound } from "lucide-react";
import { AR, countOf, nounFor } from "../utils/arabicCount";
import type { ForgottenCourse } from "../utils/forgottenPairs";
import type { ClashLine } from "../utils/openingSets";
import { SLOT_DAYS, type SlotDay } from "../utils/sameSlot";
import type { AdviceReading, AdviceSlot, SectionAdvice as Advice } from "../utils/sectionAdvice";
import { clockOf } from "../utils/takenTogether";
import CourseTags from "./CourseTags";
import ForgottenPairs from "./ForgottenPairs";
import { SeatDots, SeatRing } from "./SeatRoom";
import "./section-advice.css";

export interface NewSectionSeed { courseId: number; days: SlotDay[]; start: string; end: string }
type Lens = "full" | "clash" | "watch" | "spare";
const LENS: Record<Lens, { Icon: typeof Layers; word: string }> = {
  full: { Icon: UsersRound, word: "ممتلئة" },
  clash: { Icon: Layers, word: "متعارضة" },
  watch: { Icon: Hourglass, word: "قاربت الامتلاء" },
  spare: { Icon: CheckCircle2, word: "تكفي" },
};
const CLASHES_SHOWN = 4;
const ROOMS_SHOWN = 4;
const daysLine = (days: readonly string[], name: "label" | "short" = "label") => SLOT_DAYS.filter(day => days.includes(day.key)).map(day => day[name]).join(" · ");
export const namesLine = (list: readonly string[]) => (list.length > 2 ? `${list.slice(0, 2).join(" و")} و${list.length - 2} غيرهما` : list.join(" و"));

/** السببُ بأقل الكلمات. */
function reasonOf(item: Advice) {
  if (item.reasons.includes("full")) {
    const base = item.sections === 1 ? "شعبته الوحيدة ممتلئة" : item.sections === 2 ? "شعبتاه ممتلئتان" : `شعبه الـ${item.sections} ممتلئة`;
    if (item.need !== null) return item.open > 1 ? `${countOf(item.left, AR.student)} بلا مقعد، ويحتاج ${item.open === 2 ? "شعبتين" : countOf(item.open, AR.section)}` : `${base}، و${countOf(item.left, AR.student)} بلا مقعد`;
    return item.open > 1 ? `${base}، ويحتاج ${item.open === 2 ? "شعبتين" : countOf(item.open, AR.section)}` : base;
  }
  return `يتعارض مع ${namesLine(item.peers.map(peer => peer.name))}${item.move ? `، انقل الشعبة ${item.move.section}` : ""}`;
}
/** مقاعدُ كل شعبةٍ جديدة ومن يملؤها؛ بلا رقمٍ معروف تبقى فارغة. */
function roomsOf(item: Advice): Array<{ filled: number; seats: number }> {
  const seats = item.sections && item.seats ? Math.round(item.seats / item.sections) : 25;
  return Array.from({ length: item.open }, (_, index) => ({ seats, filled: Math.max(0, Math.min(seats, item.left - index * seats)) }));
}

export function SlotChip({ item, slot, onNew }: { key?: string; item: Pick<Advice, "courseId" | "name">; slot: AdviceSlot | null; onNew: (seed: NewSectionSeed) => void }) {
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

/** النقلُ بدل الفتح: يفتح الموعد القائم ليُغيَّر وقتُه. */
function MoveChip({ item, onOpen }: { item: Advice; onOpen: (rowId: number) => void }) {
  const move = item.move!, slot = item.slots[0];
  return (
    <button type="button" className="sa-slot is-move" onClick={() => onOpen(move.rowId)} title={`افتح موعد الشعبة ${move.section} لتنقله`}
      aria-label={`افتح موعد ${item.name}، الشعبة ${move.section}، لتنقله${slot ? ` إلى ${daysLine(slot.days)} ${clockOf(slot.from)}` : ""}`}
      data-guide-ignore="يفتح الموعد القائم في محرّره ليُنقل؛ لا يحفظ شيئاً">
      <ArrowLeftRight aria-hidden="true" />
      {slot ? <span><small>{daysLine(slot.days, "short")}</small><b dir="ltr">{clockOf(slot.from)}</b></span> : <span><b>غيّر وقتها</b></span>}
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
  const rooms = roomsOf(item);
  const clashes = all ? item.clashes : item.clashes.slice(0, CLASHES_SHOWN);
  return (
    <div className="sa-proof">
      <p className="sa-code"><small dir="ltr">{item.code}</small><CourseTags courseId={item.courseId} /></p>
      {item.fills.length ? (
        <ul className="sa-rooms" aria-label={`${countOf(item.enrolled, AR.student)} في ${countOf(item.seats, AR.seat)}`}>
          {item.fills.map((fill, index) => {
            return <li key={`${fill.section}-${index}`} className={fill.enrolled >= fill.capacity ? "is-full" : ""}><small dir="ltr">{fill.section}</small><SeatDots filled={fill.enrolled} seats={fill.capacity} /><b dir="ltr">{fill.enrolled}/{fill.capacity}</b></li>;
          })}
          {rooms.slice(0, ROOMS_SHOWN).map((room, index) => <li key={`new-${index}`} className="is-new" style={{ "--sa-turn": index } as React.CSSProperties}><small>جديدة</small><SeatDots filled={room.filled} seats={room.seats} /><b dir="ltr">{room.filled ? `${room.filled}/${room.seats}` : room.seats}</b></li>)}
        </ul>
      ) : null}
      {item.need !== null && item.seats ? <p className="sa-fact"><Target aria-hidden="true" /><span>يحتاجه {countOf(item.need, AR.student)}، وله {countOf(item.seats, AR.seat)}</span></p> : null}
      {item.move ? <p className="sa-fact"><ArrowLeftRight aria-hidden="true" /><span>المقاعد تكفي من يحتاجه، فيكفي نقل الشعبة <bdi dir="ltr">{item.move.section}</bdi>{item.move.enrolled ? `، وفيها ${countOf(item.move.enrolled, AR.student)}` : ""}</span></p> : null}
      {item.waitlist ? <p className="sa-fact"><Hourglass aria-hidden="true" /><span>في الانتظار {countOf(item.waitlist, AR.student)}</span></p> : null}
      {item.reasons.includes("full") && item.peers.length ? <p className="sa-fact"><Layers aria-hidden="true" /><span>ويتعارض مع {namesLine(item.peers.map(peer => peer.name))}</span></p> : null}
      {item.reasons.includes("clash") && !item.allTimes ? <p className="sa-fact"><UsersRound aria-hidden="true" /><span>له شعبةٌ بلا تعارض، لكنها ممتلئة</span></p> : null}
      {clashes.length ? <div className="sa-clashes">{clashes.map(line => <Clash key={`${line.b}-${line.aSection}-${line.bSection}`} line={line} item={item} onOpen={onOpen} />)}</div> : null}
      {opens.length ? <p className="sa-fact"><LockOpen aria-hidden="true" /><span>وبسببه يتأخر {namesLine(opens)}</span></p> : null}
      {onNew && !item.move && item.slots.length > 1 ? <div className="sa-more-slots">{item.slots.slice(1).map(slot => <SlotChip key={`${slot.days.join()}${slot.from}`} item={item} slot={slot} onNew={onNew} />)}</div> : null}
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
          <i aria-hidden="true">{item.need !== null && item.seats ? <SeatRing share={item.seats / Math.max(1, item.need, item.seats)} /> : null}<Icon /></i>
          <span><b>{item.name}</b><small>{reasonOf(item)}</small></span>
          <ChevronDown aria-hidden="true" className="sa-turn" />
        </button>
        {item.move ? (onOpen ? <MoveChip item={item} onOpen={onOpen} /> : null) : onNew ? <SlotChip item={item} slot={item.slots[0] || null} onNew={onNew} /> : null}
      </div>
      <div id={id} hidden={!open}>{open ? <Proof item={item} onNew={onNew} onOpen={onOpen} onIgnore={onIgnore} /> : null}</div>
    </li>
  );
}

export interface QuietItem { key: string; name: string }
const NO_SLOTS: ReadonlyMap<number, AdviceSlot> = new Map();

export default function SectionAdvice({ reading, reportAt, withDemand = false, onUpload, onNew, onOpen, onIgnore, ignored = [], onRestore, unleveled = [], forgotten = [], forgottenSlots = NO_SLOTS, unchecked = false }: {
  reading: AdviceReading;
  /** متى رُفع الكشف؛ فارغٌ حين لا كشف على هذا الجهاز. */
  reportAt: string;
  /** حُسبت الإحصائيةُ العامة مع الكشف. */
  withDemand?: boolean;
  onUpload?: () => void;
  onNew?: (seed: NewSectionSeed) => void;
  onOpen?: (rowId: number) => void;
  onIgnore?: (keys: string[]) => void;
  ignored?: readonly QuietItem[];
  onRestore?: (key: string) => void;
  /** إجباريٌّ بلا مستوى في الصحيفة: لا يدخل حكم التعارض حتى يُكمَل. */
  unleveled?: readonly QuietItem[];
  /** لم يُنزَّل وما يُؤخذ معه في الجدول (src/utils/forgottenPairs.ts). */
  forgotten?: readonly ForgottenCourse[];
  forgottenSlots?: ReadonlyMap<number, AdviceSlot>;
  /** تعذّرت قراءة حالة الطرح: لم يُفحص المنسيّ. */
  unchecked?: boolean;
}) {
  const [lens, setLens] = useState<Lens | null>(null);
  const [quiet, setQuiet] = useState<"level" | "unleveled" | "ignored" | null>(null);
  const { advice, total, watch, spare } = reading;
  const date = reportAt ? new Date(reportAt) : null;
  const stamp = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long" }) : "";
  const counts: Record<Lens, number> = { full: advice.filter(item => item.reasons.includes("full")).length, clash: advice.filter(item => item.reasons.includes("clash")).length, watch: watch.length, spare: spare.length };
  const lenses = (["full", "clash", "watch", "spare"] as const).filter(key => counts[key]);
  /* مرشّحٌ فرغ (أُنزلت شعبتُه أو تُجوهل) يعود إلى الكل. */
  const active = lens && counts[lens] ? lens : null;
  const shown = active === "watch" || active === "spare" ? [] : active ? advice.filter(item => item.reasons.includes(active)) : advice;
  const quietItems = quiet === "unleveled" ? unleveled : quiet === "ignored" ? ignored : [];
  const pairs = forgotten.filter(item => item.kind === "opens"), sameLevel = forgotten.filter(item => item.kind === "level");
  const rooms = advice.flatMap(roomsOf);
  const Face = reportAt ? CheckCircle2 : FileSpreadsheet;
  return (
    <section className="sa" aria-label="تُؤخذ معاً: الشعب التي تحتاج فتحاً">
      <ForgottenPairs items={pairs} slots={forgottenSlots} onNew={onNew} onIgnore={onIgnore ? key => onIgnore([key]) : undefined} />
      <header className="sa-hero">
        {total ? <strong>{total}</strong> : <Face aria-hidden="true" className="sa-face" />}
        <div>
          <h4>{total ? `${nounFor(total, AR.section)} ${total === 2 ? "إضافيتان" : "إضافية"} ${reportAt ? "بعد التسجيل" : "لفكّ التعارض"}` : advice.length ? "لا شعبة إضافية، يكفي نقل موعد" : reportAt ? "لا تحتاج شعبة إضافية" : "ما الشعب الممتلئة؟"}</h4>
          <small>{stamp ? withDemand ? `كشف ${stamp} والإحصائية` : `كشف ${stamp}، بلا إحصائية` : advice.length ? "والممتلئة تظهر من كشف التسجيل" : "تظهر من كشف التسجيل"}</small>
        </div>
        {rooms.length ? <span className="sa-new" aria-hidden="true">{rooms.slice(0, 6).map((room, index) => <i key={index} style={{ "--sa-turn": index } as React.CSSProperties}><SeatDots filled={(room.filled / room.seats) * 25} seats={25} /></i>)}</span> : null}
        {!reportAt && onUpload ? <button type="button" className="sa-upload" onClick={onUpload} title="يُحفظ على هذا الجهاز وحده" aria-label="ارفع كشف التسجيل" data-guide-ignore="ينتقل إلى رفع كشف التسجيل في «افحص جدول التسجيل»؛ لا يغيّر شيئاً"><Upload aria-hidden="true" />ارفعه</button> : null}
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
      {active === "spare" ? <ul className="sa-list is-plain">{spare.map(course => <li key={course.code}><span>{course.name}<small>{course.left ? `باقٍ ${countOf(course.left, AR.student)}، زد مقاعد شعبة موجودة` : "امتلأت شعبه، ولا يحتاجه غير من فيها"}</small></span>{course.left ? <b dir="ltr">+{course.left}</b> : null}</li>)}</ul> : null}
      {unleveled.length || ignored.length || sameLevel.length || unchecked ? (
        <footer className="sa-quiet">
          {unchecked ? <p>تعذّر فحص ما لم يُنزَّل. أغلق الأدوات وافتحها من جديد.</p> : null}
          <div>
            {sameLevel.length ? <button type="button" aria-expanded={quiet === "level"} onClick={() => setQuiet(quiet === "level" ? null : "level")} data-guide-ignore="يُظهر ما لم يُنزَّل من مقررات المستوى أو يطويه؛ لا يغيّر شيئاً">{countOf(sameLevel.length, AR.course)} من المستوى نفسه بلا شعبة<ChevronDown aria-hidden="true" /></button> : null}
            {unleveled.length ? <button type="button" aria-expanded={quiet === "unleveled"} onClick={() => setQuiet(quiet === "unleveled" ? null : "unleveled")} data-guide-ignore="يُظهر المقررات التي لا مستوى لها أو يطويها؛ لا يغيّر شيئاً">{countOf(unleveled.length, AR.course)} بلا مستوى<ChevronDown aria-hidden="true" /></button> : null}
            {ignored.length ? <button type="button" aria-expanded={quiet === "ignored"} onClick={() => setQuiet(quiet === "ignored" ? null : "ignored")} data-guide-ignore="يُظهر ما تُجوهل على هذا الجهاز أو يطويه؛ لا يغيّر شيئاً">تجاهلت {ignored.length}<ChevronDown aria-hidden="true" /></button> : null}
          </div>
          {quiet === "level" && sameLevel.length ? (
            <ul className="sa-level">{sameLevel.map(item => (
              <li key={item.key}>
                <span>{item.name}<small>{item.level ? `المستوى ${item.level}` : ""}</small></span>
                {onIgnore ? <button type="button" onClick={() => onIgnore([item.key])} title="تجاهل" aria-label={`تجاهل: ${item.name}`} data-guide-ignore="يخفي هذا المقرر من القائمة على هذا الجهاز؛ لا يغيّر الجدول"><BellOff aria-hidden="true" /></button> : null}
                {onNew ? <SlotChip item={item} slot={forgottenSlots.get(item.courseId) || null} onNew={onNew} /> : null}
              </li>
            ))}</ul>
          ) : null}
          {quietItems.length ? (
            <>
              {quiet === "unleveled" ? <p>لا يُفحص تعارضها حتى يُكمَل مستواها في «مراجعة الصحيفة».</p> : null}
              <ul>{quietItems.map(row => <li key={row.key}><span>{row.name}</span>{quiet === "ignored" && onRestore ? <button type="button" onClick={() => onRestore(row.key)} aria-label={`أعد التنبيه: ${row.name}`} title="أعد التنبيه" data-guide-ignore="يعيد هذا التنبيه إلى الشاشة والشارة على هذا الجهاز"><BellRing aria-hidden="true" /></button> : null}</li>)}</ul>
            </>
          ) : null}
        </footer>
      ) : null}
    </section>
  );
}
