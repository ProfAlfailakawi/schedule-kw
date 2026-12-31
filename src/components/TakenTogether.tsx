/**
 * ── «تُؤخذ معاً»: كل مجموعات المستوى في صحائف القسم على شاشةٍ واحدة ─────────────────
 *
 * في «أدوات الجدول ← التخطيط» بجانب «كل المقررات». بطاقةٌ لكل مستوى في كل صحيفة: المقرراتُ رقائق،
 * وتحتها شريطُ الأسبوع يرسم أوقات شعبها، والتداخلُ أحمر. وتحت الشريط كلُّ تداخلٍ بسطرٍ واحد
 * وعلامةٌ تقول هل بقي للطالب توزيعٌ بلا تداخل. وبطاقةٌ رمادية أخيرة لإجباريٍّ بلا مستوى في صحيفته.
 * وفوق ذلك كلِّه الجواب: أيُّ شعبةٍ تُفتح ولماذا (src/components/SectionAdvice.tsx)، والتفاصيلُ مطويّة تحته.
 * قراءةٌ وحدها: لا يكتب شيئاً، وزرُّ السطر يفتح الموعد في محرّره. الحساب في src/utils/takenTogether.ts.
 */
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, CircleDashed, ExternalLink, Layers, Loader2, XCircle } from "lucide-react";
import { AR, countOf, nounFor } from "../utils/arabicCount";
import { loadPlanFacts, NO_PLAN_FACTS, type PlanFacts } from "../utils/planFactsCache";
import { SLOT_DAYS, type SlotRow } from "../utils/sameSlot";
import { clockOf, takenTogetherView, type TogetherCourse, type TogetherGroup } from "../utils/takenTogether";
import { useCourseSheets } from "./useCourseSheets";
import { openingSetsOf, stuckItems, type OpeningSet } from "../utils/openingSets";
import { readEnrollment } from "../utils/enrollmentReport";
import { sectionAdvice } from "../utils/sectionAdvice";
import SectionAdvice, { type NewSectionSeed } from "./SectionAdvice";
import OpeningSets, { useIgnored } from "./OpeningSets";
import { seatHintOf } from "../utils/reportCourses";
import "./taken-together.css";

const LANES = 6;
const dayLabel = (key: string) => SLOT_DAYS.find(day => day.key === key)?.label || "";

function Strip({ group, focus }: { group: TogetherGroup; focus: number | null }) {
  const meetings = group.courses.flatMap((course, lane) => course.sections.flatMap(section => section.meetings.map(meeting => ({ ...meeting, course, lane, section: section.code }))));
  if (!meetings.length) return <p className="tt-empty-strip"><CircleDashed aria-hidden="true" />لا شعبَ مطروحة لهذا المستوى في الفصل المفتوح</p>;
  const lo = Math.floor(Math.min(...meetings.map(m => m.from)) / 60) * 60, hi = Math.ceil(Math.max(...meetings.map(m => m.to)) / 60) * 60;
  const span = Math.max(60, hi - lo);
  const clashRows = new Set(group.pairs.flatMap(pair => pair.clashes.flatMap(clash => [clash.aRowId, clash.bRowId])));
  const width = 100 / Math.max(1, group.courses.length);
  return (
    <div className="tt-strip" role="img" aria-label={group.level ? `أوقات شعب المستوى ${group.level} في الأسبوع` : "أوقات الشعب في الأسبوع"}>
      <div className="tt-hours" aria-hidden="true"><span>{clockOf(lo)}</span><span>{clockOf(hi)}</span></div>
      {SLOT_DAYS.map(day => (
        <div key={day.key} className="tt-day">
          <b>{day.short}</b>
          <div className="tt-track">
            {meetings.filter(m => m.day === day.key).map((m, index) => (
              <i key={`${m.rowId}-${index}`}
                className={`tt-block tt-c${m.lane % LANES}${clashRows.has(m.rowId) ? " is-clash" : ""}${focus != null && focus !== m.course.id ? " is-dim" : ""}`}
                style={{ insetBlockStart: `${((m.from - lo) / span) * 100}%`, blockSize: `${Math.max(4, ((m.to - m.from) / span) * 100)}%`, insetInlineStart: `${m.lane * width}%`, inlineSize: `${width}%` }}
                title={`${m.course.code} · ش${m.section} · ${clockOf(m.from)}–${clockOf(m.to)}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Chip({ course, lane, on, onPick }: { key?: string | number; course: TogetherCourse; lane: number; on: boolean; onPick: () => void }) {
  const offered = course.sections.length > 0;
  return (
    <button type="button" className={`tt-chip tt-c${lane % LANES}${offered ? "" : " is-off"}${on ? " on" : ""}`} onClick={onPick} aria-pressed={on}
      title={`${course.name}${offered ? ` · ${countOf(course.sections.length, AR.section)}` : " · غير مطروح"}`}
      data-guide-ignore="يبرز أوقات هذا المقرر في شريط الأسبوع؛ لا يغيّر شيئاً">
      <i aria-hidden="true" /><b dir="ltr">{course.code || "—"}</b><span>{course.name}</span>
    </button>
  );
}

function GroupCard({ group, nameOf, onOpen }: { key?: string | number; group: TogetherGroup; nameOf: (id: number) => string; onOpen?: (rowId: number) => void }) {
  const [focus, setFocus] = useState<number | null>(null);
  const clashes = group.pairs.filter(pair => pair.clashes.length);
  return (
    <article className={`tt-card${group.clashCount ? " has-clash" : ""}`}>
      <header>
        <span className="tt-level"><small>المستوى</small><b>{group.level || "—"}</b></span>
        <div className="tt-head-meta">
          {group.planLabel ? <span className="tt-plan">{group.planLabel}</span> : null}
          <span className="tt-stat" title="مقررات"><BookOpen aria-hidden="true" />{group.courses.length}</span>
          <span className={`tt-stat${group.clashCount ? " is-clash" : " is-ok"}`} title="تداخلات">
            {group.clashCount ? <AlertTriangle aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}{group.clashCount}
          </span>
        </div>
      </header>
      <div className="tt-chips">
        {group.courses.map((course, lane) => <Chip key={course.id} course={course} lane={lane} on={focus === course.id} onPick={() => setFocus(focus === course.id ? null : course.id)} />)}
      </div>
      <Strip group={group} focus={focus} />
      {clashes.length ? (
        <ul className="tt-clashes">
          {clashes.flatMap(pair => pair.clashes.map((clash, index) => (
            <li key={`${pair.a}-${pair.b}-${index}`}>
              <AlertTriangle aria-hidden="true" className="tt-ico-clash" />
              <span className="tt-pair"><b>{nameOf(clash.a)}</b><small dir="ltr">ش{clash.aSection}</small><em aria-hidden="true">↔</em><b>{nameOf(clash.b)}</b><small dir="ltr">ش{clash.bSection}</small></span>
              <span className="tt-when">{dayLabel(clash.day)} <bdi dir="ltr">{clockOf(clash.from)}–{clockOf(clash.to)}</bdi></span>
              {index === 0 ? (pair.free
                ? <span className="tt-free is-ok" title="باقٍ توزيعٌ بلا تداخل"><CheckCircle2 aria-hidden="true" /></span>
                : <span className="tt-free is-stuck" title="كل التوزيعات متداخلة"><XCircle aria-hidden="true" /></span>) : <span className="tt-free" aria-hidden="true" />}
              {onOpen && clash.aRowId ? (
                <button type="button" className="tt-open" onClick={() => onOpen(clash.aRowId)} aria-label={`افتح موعد ${nameOf(clash.a)}`} data-guide-ignore="يفتح الموعد المتداخل في محرّره؛ لا يحفظ شيئاً">
                  <ExternalLink aria-hidden="true" />
                </button>
              ) : null}
            </li>
          )))}
        </ul>
      ) : null}
    </article>
  );
}

/** شريطُ الأسبوع نفسُه لمجموعةٍ تفتح مقرراً. */
const stripGroup = (set: OpeningSet): TogetherGroup => ({ key: set.key, level: 0, planLabel: "", courses: set.courses, pairs: set.pairs, clashCount: set.clashes.length });

export default function TakenTogether({ collegeId, sectionId, termId, onOpenAppointment, onNewSection, onUploadReport }: { collegeId: number; sectionId: number; termId: number; onOpenAppointment?: (scheduleId: number) => void; onNewSection?: (seed: NewSectionSeed) => void; onUploadReport?: () => void }) {
  const sheets = useCourseSheets(sectionId);
  const [facts, setFacts] = useState<PlanFacts | null>(null);
  const [rows, setRows] = useState<SlotRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    let live = true;
    setFacts(null); setRows(null); setFailed(false);
    void loadPlanFacts(collegeId, sectionId).then(next => { if (live) setFacts(next || NO_PLAN_FACTS); });
    fetch(`/api/schedules?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : Promise.reject(new Error("rows"))))
      .then(data => { if (live) setRows(Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : []); })
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [collegeId, sectionId, termId]);

  const info = useMemo(() => {
    const map = new Map((sheets.courses || []).map(course => [Number(course.AdCourseId), { code: String(course.CourseCode || ""), name: String(course.CourseName || "") }] as const));
    return (id: number) => map.get(id);
  }, [sheets.courses]);
  const view = useMemo(() => (facts && rows ? takenTogetherView(facts.levelGroups, facts.unleveled || [], rows, info) : null), [facts, rows, info]);
  const openings = useMemo(() => (facts && rows ? openingSetsOf(facts.unlockGroups, rows, info) : []), [facts, rows, info]);
  const stuck = useMemo(() => (facts && rows ? stuckItems(openings, facts.levelGroups, rows, info) : []), [facts, rows, info, openings]);
  const stored = useMemo(() => { try { return readEnrollment(window.localStorage, sectionId, termId); } catch { return null; } }, [sectionId, termId]);
  const report = useMemo(() => stored?.rows || [], [stored]);
  const { ignored, toggle } = useIgnored(sectionId, termId);
  const advice = useMemo(() => (facts && rows && sheets.courses ? sectionAdvice({
    levelGroups: facts.levelGroups, unlockGroups: facts.unlockGroups, unleveled: facts.unleveled, rows, report,
    courses: sheets.courses.map(course => ({ id: Number(course.AdCourseId), code: String(course.CourseCode || ""), name: String(course.CourseName || "") })),
    skip: new Set(stuck.filter(item => ignored.has(item.key)).map(item => [...item.courseIds].sort((a, b) => a - b).join(","))),
  }) : null), [facts, rows, sheets.courses, report, stuck, ignored]);
  const nameOf = (id: number) => info(id)?.name || info(id)?.code || `مقرر ${id}`;

  if (!view || !advice) return <div className="tt-loading" role="status"><Loader2 aria-hidden="true" className="tt-spin" />نجهّز «تُؤخذ معاً»…</div>;
  if (!view.groups.length && !view.unleveled.length && !openings.length && !advice.advice.length && !report.length) {
    return <div className="tt-none"><Layers aria-hidden="true" /><p>لا توجد صحيفة معتمدة بمستويات لهذا القسم.</p><small>«تُؤخذ معاً» يُقرأ من مستويات المقررات الإجبارية في «مراجعة الصحيفة».</small></div>;
  }
  return (
    <section className="tt" aria-label="تُؤخذ معاً">
      {failed ? <p className="tt-note"><AlertTriangle aria-hidden="true" />تعذّرت قراءة جدول الفصل، فالأوقات غير معروضة.</p> : null}
      {failed ? null : <SectionAdvice reading={advice} reportAt={stored?.at || ""} onUpload={onUploadReport} onNew={onNewSection} />}
      {view.groups.length || view.unleveled.length || openings.length ? (
        <button type="button" className="tt-more" aria-expanded={details} onClick={() => setDetails(!details)} data-guide-ignore="يُظهر المستويات وكل تداخلاتها أو يطويها؛ لا يغيّر شيئاً">
          <Layers aria-hidden="true" />المستويات وكل التداخلات<ChevronDown aria-hidden="true" className={details ? "is-open" : ""} />
        </button>
      ) : null}
      {details ? <>
      <div className="tt-summary">
        <span><Layers aria-hidden="true" /><b>{view.groups.length}</b><small>{nounFor(view.groups.length, AR.collection)}</small></span>
        <span><BookOpen aria-hidden="true" /><b>{view.courseCount}</b><small>{nounFor(view.courseCount, AR.course)}</small></span>
        <span className={view.clashCount ? "is-clash" : "is-ok"}>{view.clashCount ? <AlertTriangle aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}<b>{view.clashCount}</b><small>{nounFor(view.clashCount, AR.clash)}</small></span>
      </div>
      <OpeningSets title="تفتح مقرراً تالياً" sets={openings} stuckLevels={stuck.filter(item => item.kind === "level")} nameOf={nameOf} seatOf={set => seatHintOf(set, report)}
        ignored={ignored} onIgnore={key => toggle(key, stuck.map(item => item.key))} onOpen={onOpenAppointment}
        stripOf={set => (set.clashes.length ? <Strip group={stripGroup(set)} focus={null} /> : null)} />
      <div className="tt-grid">
        {view.groups.map(group => <GroupCard key={group.key} group={group} nameOf={nameOf} onOpen={onOpenAppointment} />)}
        {view.unleveled.length ? (
          <article className="tt-card is-unleveled">
            <header>
              <span className="tt-level"><small>المستوى</small><b>؟</b></span>
              <div className="tt-head-meta"><span className="tt-stat"><BookOpen aria-hidden="true" />{view.unleveled.length}</span></div>
            </header>
            <div className="tt-chips">{view.unleveled.map((course, lane) => <Chip key={course.id} course={course} lane={lane} on={false} onPick={() => undefined} />)}</div>
            <p className="tt-hint"><CircleDashed aria-hidden="true" />بلا مستوى في الصحيفة، فلا تدخل «تُؤخذ معاً». تُكمَل في «مراجعة الصحيفة».</p>
          </article>
        ) : null}
      </div>
      </> : null}
    </section>
  );
}
