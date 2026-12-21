/**
 * «يُفتح بها»: بطاقةٌ لكل مقررٍ تالٍ وما يُؤخذ معًا ليُفتح، ومقياسٌ يقول كم تركيبةً بلا تداخل.
 * تُعرض في «تُؤخذ معًا» كاملةً، وفي «افحص جدول التسجيل» وورقة «موعد» مختصرة. قراءةٌ وحدها؛ و«تجاهل» على هذا الجهاز.
 * الحساب في src/utils/openingSets.ts.
 */
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { getToastHost } from "./ui";
import { AlertTriangle, BellOff, BellRing, CheckCircle2, ChevronDown, CircleDashed, ExternalLink, GraduationCap, LockOpen, UsersRound, X, XCircle } from "lucide-react";
import { AR, countOf } from "../utils/arabicCount";
import { loadPlanFacts, NO_PLAN_FACTS, type PlanFacts } from "../utils/planFactsCache";
import { clashLines, openingKey, openingLine, openingSetsOf, readIgnored, stuckItems, TOGETHER_IGNORED_EVENT, writeIgnored, type OpeningSet, type OpeningState, type SaveNote, type StuckItem } from "../utils/openingSets";
import { SLOT_DAYS, type SlotRow } from "../utils/sameSlot";
import { shortCourseName } from "../utils/planPeers";
import { clockOf, type TogetherCourseInfo } from "../utils/takenTogether";

const storage = () => { try { return window.localStorage; } catch { return null; } };
const FACE: Record<OpeningState, typeof CheckCircle2> = { stuck: XCircle, some: AlertTriangle, clear: CheckCircle2, unoffered: CircleDashed };
const dayLabel = (key: string) => SLOT_DAYS.find(day => day.key === key)?.label || "";
const SHOWN = 3;

/** ما تُجوهل على هذا الجهاز، ويتجدد في كل مكانٍ يعرضه. */
export function useIgnored(sectionId: number, termId: number) {
  const [ignored, setIgnored] = useState<Set<string>>(() => readIgnored(storage(), sectionId, termId));
  useEffect(() => {
    const read = () => setIgnored(readIgnored(storage(), sectionId, termId));
    read();
    window.addEventListener(TOGETHER_IGNORED_EVENT, read);
    return () => window.removeEventListener(TOGETHER_IGNORED_EVENT, read);
  }, [sectionId, termId]);
  const toggle = (key: string, alive: readonly string[]) => {
    writeIgnored(storage(), sectionId, termId, key, !ignored.has(key), alive);
    window.dispatchEvent(new Event(TOGETHER_IGNORED_EVENT));
  };
  return { ignored, toggle };
}

/** ما بلا طريقٍ في صفوف الشاشة المفتوحة، بلا ما تُجوهل: عددُ شارة الشريط. */
export function useTogetherAlerts(collegeId: number, sectionId: number, termId: number, rows: readonly SlotRow[], info: (id: number) => TogetherCourseInfo | undefined, on: boolean) {
  const [facts, setFacts] = useState<PlanFacts>(NO_PLAN_FACTS);
  const { ignored } = useIgnored(sectionId, termId);
  useEffect(() => {
    setFacts(NO_PLAN_FACTS);
    if (!on || !sectionId) return;
    let live = true;
    void loadPlanFacts(collegeId, sectionId).then(next => { if (live) setFacts(next); });
    return () => { live = false; };
  }, [collegeId, sectionId, on]);
  const items = useMemo<StuckItem[]>(() => (on ? stuckItems(openingSetsOf(facts.unlockGroups, rows, info), facts.levelGroups, rows, info) : []), [facts, rows, info, on]);
  const count = useMemo(() => items.filter(item => !ignored.has(item.key)).length, [items, ignored]);
  return { facts, count };
}

/** شارةُ الشريط: لا تظهر إلا وعندها خبر. */
export function TogetherBadge({ count, onOpen }: { count: number; onOpen?: () => void }) {
  if (!count || !onOpen) return null;
  const label = `تُؤخذ معًا: ${countOf(count, AR.clash)} بلا بديل. لا يمنع الحفظ ولا التوقيع`;
  return (
    <button type="button" className="apb-badge apb-data-btn" data-tone="warning" onClick={onOpen} title={label} aria-label={label}
      data-guide-ignore="يفتح «تُؤخذ معًا» في أدوات الجدول؛ لا يغيّر شيئاً">
      <LockOpen aria-hidden="true" /><span>تُؤخذ معًا</span><b>{count}</b>
    </button>
  );
}

/** سطرُ ما بعد الحفظ: يطفو مع «تم الحفظ» حيث العين، لا في أعلى الصفحة. */
export function TogetherSaveNote({ note, onOpen, onClose }: { note: SaveNote; onOpen?: () => void; onClose: () => void }) {
  return createPortal(
    <div className={`os-save is-${note.tone}`} role="status">
      <LockOpen aria-hidden="true" /><span>{note.text}</span>
      {onOpen ? <button type="button" onClick={onOpen} title="افتح «تُؤخذ معًا»" aria-label="افتح «تُؤخذ معًا»" data-guide-ignore="يفتح «تُؤخذ معًا»؛ لا يغيّر شيئاً"><ExternalLink aria-hidden="true" /></button> : null}
      <button type="button" onClick={onClose} title="إغلاق" aria-label="إغلاق الملاحظة" data-guide-ignore="يغلق الملاحظة؛ لا يغيّر شيئاً"><X aria-hidden="true" /></button>
    </div>, getToastHost());
}

function Meter({ set }: { set: OpeningSet }) {
  const Face = FACE[set.state];
  const share = set.state === "clear" ? 100 : set.total ? (set.free / set.total) * 100 : 0;
  return (
    <span className="os-meter">
      <Face aria-hidden="true" />
      <i aria-hidden="true"><em style={{ inlineSize: `${share}%` }} /></i>
      <small>{openingLine(set)}</small>
    </span>
  );
}

/** في ورقة «موعد»: سطرٌ لكل ما يفتحه مقرر الموعد مع قرنائه. */
export function OpeningLines({ sets: all, courseId }: { sets: readonly OpeningSet[]; courseId: number }) {
  /* ما لم تُطرح قرائنُه لا يقول شيئاً عن هذا الوقت. */
  const sets = all.filter(set => set.state !== "unoffered");
  if (!sets.length) return null;
  return (
    <ul className="os-lines" aria-label="ما يُفتح بهذا المقرر مع غيره">
      {sets.map(set => {
        const others = set.courses.filter(course => course.id !== courseId).map(course => shortCourseName(course.name || course.code));
        return (
          <li key={set.key} className={`is-${set.state}`}>
            <p><LockOpen aria-hidden="true" />تفتح: <b>{set.nextName}</b></p>
            <small title={others.join("، ")}>مع {others.slice(0, 2).join(" و")}{others.length > 2 ? <> <bdi dir="ltr">+{others.length - 2}</bdi></> : null}</small>
            <Meter set={set} />
          </li>
        );
      })}
    </ul>
  );
}

export interface SeatHint { name: string; seats: number }

function Card({ set, seat, ignored, onIgnore, onOpen, children }: { key?: string | number; set: OpeningSet; seat?: SeatHint | null; ignored?: boolean; onIgnore?: () => void; onOpen?: (rowId: number) => void; children?: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const nameOf = (id: number) => { const course = set.courses.find(item => item.id === id); return shortCourseName(course?.name || course?.code || ""); };
  const lines = useMemo(() => clashLines(set.clashes), [set.clashes]);
  const clashes = all ? lines : lines.slice(0, SHOWN);
  return (
    <article className={`os-card is-${set.state}${ignored ? " is-ignored" : ""}`}>
      <header>
        <span className="os-lock" aria-hidden="true"><LockOpen /></span>
        <b>{set.nextName}</b>
        {onIgnore && set.state === "stuck" ? (
          <button type="button" className="os-ignore" aria-pressed={Boolean(ignored)} onClick={onIgnore} title={ignored ? "أعد التنبيه" : "تجاهل على هذا الجهاز"} aria-label={`${ignored ? "أعد التنبيه" : "تجاهل على هذا الجهاز"}: ${set.nextName}`}
            data-guide-ignore="يخفي هذا التنبيه من الشارة على هذا الجهاز؛ لا يغيّر الجدول">{ignored ? <BellRing aria-hidden="true" /> : <BellOff aria-hidden="true" />}</button>
        ) : null}
      </header>
      <ul className="os-from" aria-label="يُفتح بها معًا">
        {set.courses.map(course => <li key={course.id} className={course.sections.length ? "" : "is-off"} title={course.name}><span>{shortCourseName(course.name || course.code)}</span><b>{course.sections.length || "—"}</b></li>)}
      </ul>
      <Meter set={set} />
      {seat ? <p className="os-seat" title="أقلُّ مقررٍ مقاعدَ في كشف التسجيل"><UsersRound aria-hidden="true" />{seat.name} <b>{countOf(seat.seats, AR.seat)}</b></p> : null}
      {children}
      {clashes.length ? (
        <ul className="os-clashes">
          {clashes.map((clash, index) => (
            <li key={`${clash.a}-${clash.aSection}-${clash.b}-${clash.bSection}-${index}`}>
              <span><b>{nameOf(clash.a)}</b> <bdi dir="ltr">{clash.aSection}</bdi><em aria-hidden="true">↔</em><b>{nameOf(clash.b)}</b> <bdi dir="ltr">{clash.bSection}</bdi></span>
              {clash.when.map(at => <small key={`${at.days[0]}-${at.from}`}>{at.days.map(dayLabel).join(" و")} <bdi dir="ltr">{clockOf(at.from)}–{clockOf(at.to)}</bdi></small>)}
              {onOpen && clash.aRowId ? <button type="button" className="tt-open" onClick={() => onOpen(clash.aRowId)} aria-label={`افتح موعد ${nameOf(clash.a)}`} data-guide-ignore="يفتح الموعد المتداخل في محرّره؛ لا يحفظ شيئاً"><ExternalLink aria-hidden="true" /></button> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {lines.length > SHOWN ? <button type="button" className="os-more" aria-expanded={all} onClick={() => setAll(!all)} data-guide-ignore="يُظهر بقية التداخلات أو يطويها">{all ? "أقل" : <bdi dir="ltr">+{lines.length - SHOWN}</bdi>}</button> : null}
    </article>
  );
}

export default function OpeningSets({ sets, stuckLevels = [], nameOf, title, seatOf, ignored, onIgnore, onOpen, stripOf }: {
  sets: readonly OpeningSet[];
  /** أزواجُ المستوى الواحد بلا طريق: سطرٌ لكل زوج. */
  stuckLevels?: readonly StuckItem[];
  nameOf?: (id: number) => string;
  title: string;
  seatOf?: (set: OpeningSet) => SeatHint | null;
  ignored?: ReadonlySet<string>;
  onIgnore?: (key: string) => void;
  onOpen?: (rowId: number) => void;
  stripOf?: (set: OpeningSet) => React.ReactNode;
}) {
  const [showCalm, setShowCalm] = useState(false);
  if (!sets.length && !stuckLevels.length) return null;
  /* ما فيه خبرٌ يُعرض، والسليمُ وغيرُ المطروح مطويٌّ بعدده. */
  const loud = sets.filter(set => set.state === "stuck" || set.state === "some"), calm = sets.filter(set => !loud.includes(set));
  return (
    <section className="os" aria-label={title}>
      {sets.length ? <h4><LockOpen aria-hidden="true" />{title}</h4> : null}
      <div className="os-grid">
        {(showCalm ? [...loud, ...calm] : loud).map(set => { const key = openingKey(set); return <Card key={set.key} set={set} seat={seatOf?.(set)} ignored={ignored?.has(key)} onIgnore={onIgnore ? () => onIgnore(key) : undefined} onOpen={onOpen}>{stripOf?.(set)}</Card>; })}
      </div>
      {calm.length ? (
        <button type="button" className="os-more is-calm" aria-expanded={showCalm} onClick={() => setShowCalm(!showCalm)} data-guide-ignore="يُظهر ما بلا تداخل وما لم يُطرح أو يطويه؛ لا يغيّر شيئاً">
          <CheckCircle2 aria-hidden="true" />{loud.length ? "البقية" : "بلا تداخل أو غير مطروح"} <b>{calm.length}</b><ChevronDown aria-hidden="true" className={showCalm ? "is-open" : ""} />
        </button>
      ) : null}
      {stuckLevels.length && nameOf ? (
        <>
        <h4 className="is-stuck"><XCircle aria-hidden="true" />مستوى واحد، وكل الشعب متداخلة</h4>
        <ul className="os-levels" aria-label="مقررات المستوى الواحد بلا بديل">
          {stuckLevels.map(item => (
            <li key={item.key} className={ignored?.has(item.key) ? "is-ignored" : ""}>
              <GraduationCap aria-hidden="true" /><span><small>{item.title}</small><b>{item.courseIds.map(nameOf).map(shortCourseName).join(" ↔ ")}</b></span>
              {onIgnore ? <button type="button" className="os-ignore" aria-pressed={Boolean(ignored?.has(item.key))} onClick={() => onIgnore(item.key)} title={ignored?.has(item.key) ? "أعد التنبيه" : "تجاهل على هذا الجهاز"} aria-label={`${ignored?.has(item.key) ? "أعد التنبيه" : "تجاهل على هذا الجهاز"}: ${item.courseIds.map(nameOf).join(" و")}`} data-guide-ignore="يخفي هذا التنبيه من الشارة على هذا الجهاز؛ لا يغيّر الجدول">{ignored?.has(item.key) ? <BellRing aria-hidden="true" /> : <BellOff aria-hidden="true" />}</button> : null}
            </li>
          ))}
        </ul>
        </>
      ) : null}
    </section>
  );
}
