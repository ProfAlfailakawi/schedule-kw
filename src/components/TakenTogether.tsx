/**
 * ── «تُؤخذ معاً»: أيُّ شعبةٍ تُفتح، ولماذا، ومتى ─────────────────────────────────
 *
 * وقبله ما نُسي: مقررٌ نزل قرينُه ولم يُنزَّل (src/utils/forgottenPairs.ts وForgottenPairs.tsx).
 * في «أدوات الجدول ← التخطيط» بجانب «كل المقررات». يجمع مجموعات الصحيفة وجدولَ الفصل وكشفَ التسجيل
 * المحفوظ على الجهاز والإحصائيةَ العامة، ويعرض الجواب وحده (src/components/SectionAdvice.tsx). قراءةٌ وحدها: لا يكتب شيئاً.
 * الحساب في src/utils/sectionAdvice.ts وsrc/utils/openingSets.ts.
 */
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Layers } from "lucide-react";
import { loadPlanFacts, NO_PLAN_FACTS, type PlanFacts } from "../utils/planFactsCache";
import { shortCourseName } from "../utils/planPeers";
import type { SlotRow } from "../utils/sameSlot";
import { useCourseSheets } from "./useCourseSheets";
import { openingSetsOf, stuckItems } from "../utils/openingSets";
import { needsOfReading, needsOfTrack, readEnrollment, type DemandNeed } from "../utils/enrollmentReport";
import { trackOf } from "../utils/collegeTrack";
import { FORGOTTEN_PREFIX, forgottenCourses } from "../utils/forgottenPairs";
import { sectionAdvice, slotsForMissing } from "../utils/sectionAdvice";
import SectionAdvice, { type NewSectionSeed } from "./SectionAdvice";
import { useIgnored, useOffering } from "./OpeningSets";
import "./taken-together.css";

/** لحظةُ الفتح: قطعتان تلتقيان. */
const Opening = () => <div className="tt-loading" role="status"><span className="tt-pieces" aria-hidden="true"><i /><i /></span>نجهّز «تُؤخذ معاً»…</div>;

export default function TakenTogether({ collegeId, collegeName = "", sectionId, termId, onOpenAppointment, onNewSection, onUploadReport }: { collegeId: number; collegeName?: string; sectionId: number; termId: number; onOpenAppointment?: (scheduleId: number) => void; onNewSection?: (seed: NewSectionSeed) => void; onUploadReport?: () => void }) {
  const sheets = useCourseSheets(sectionId);
  const [facts, setFacts] = useState<PlanFacts | null>(null);
  const [rows, setRows] = useState<SlotRow[] | null>(null);
  /* null: لم تُقرأ بعد. فارغة: لا إحصائيةَ عامة، فالحكمُ من الكشف وحده. */
  const [needs, setNeeds] = useState<DemandNeed[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFacts(null); setRows(null); setNeeds(null); setFailed(false);
    void loadPlanFacts(collegeId, sectionId).then(next => { if (live) setFacts(next || NO_PLAN_FACTS); });
    fetch(`/api/schedules?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : Promise.reject(new Error("rows"))))
      .then(data => { if (live) setRows(Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : []); })
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    /* إحصائيةُ الخريجين وحدها أقلُّ من الحاجة، فلا تكون سقفاً. */
    fetch(`/api/actual-demand?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : null))
      .then(reading => { if (live) setNeeds(reading?.plan?.hasGeneral ? needsOfTrack(needsOfReading(reading), trackOf(collegeName)) : []); })
      .catch(() => { if (live) setNeeds([]); });
    return () => { live = false; };
  }, [collegeId, collegeName, sectionId, termId]);

  const info = useMemo(() => {
    const map = new Map((sheets.courses || []).map(course => [Number(course.AdCourseId), { code: String(course.CourseCode || ""), name: String(course.CourseName || "") }] as const));
    return (id: number) => map.get(id);
  }, [sheets.courses]);
  const openings = useMemo(() => (facts && rows ? openingSetsOf(facts.unlockGroups, rows, info) : []), [facts, rows, info]);
  const stuck = useMemo(() => (facts && rows ? stuckItems(openings, facts.levelGroups, rows, info) : []), [facts, rows, info, openings]);
  const stored = useMemo(() => { try { return readEnrollment(window.localStorage, sectionId, termId); } catch { return null; } }, [sectionId, termId]);
  const report = useMemo(() => stored?.rows || [], [stored]);
  const { ignored, toggle } = useIgnored(sectionId, termId);
  const advice = useMemo(() => (facts && rows && needs && sheets.courses ? sectionAdvice({
    levelGroups: facts.levelGroups, unlockGroups: facts.unlockGroups, unleveled: facts.unleveled, rows, report, needs,
    courses: sheets.courses.map(course => ({ id: Number(course.AdCourseId), code: String(course.CourseCode || ""), name: String(course.CourseName || "") })),
    skip: new Set(stuck.filter(item => ignored.has(item.key)).map(item => [...item.courseIds].sort((a, b) => a - b).join(","))),
    stuck: stuck.filter(item => !ignored.has(item.key)),
  }) : null), [facts, rows, sheets.courses, report, needs, stuck, ignored]);
  const { offering, failed: unchecked } = useOffering(collegeId, sectionId, termId, true);
  const missing = useMemo(() => (facts && rows && offering ? forgottenCourses({ unlockGroups: facts.unlockGroups, levelGroups: facts.levelGroups, rows, info, offering }) : []), [facts, rows, info, offering]);
  const forgotten = useMemo(() => missing.filter(item => !ignored.has(item.key)), [missing, ignored]);
  const forgottenSlots = useMemo(() => (facts && rows ? slotsForMissing(forgotten.map(item => item.courseId), { levelGroups: facts.levelGroups, unlockGroups: facts.unlockGroups, rows, info, proposed: advice?.advice }) : new Map()), [facts, rows, info, forgotten, advice]);
  const nameOf = (id: number) => shortCourseName(info(id)?.name || info(id)?.code || `مقرر ${id}`);

  if (failed) return <div className="tt-none" role="alert"><AlertTriangle aria-hidden="true" /><p>تعذّرت قراءة جدول الفصل.</p><small>أغلق الأدوات وافتحها من جديد.</small></div>;
  if (facts && !facts.levelGroups.length && !facts.unlockGroups.length && !facts.unleveled?.length) {
    return <div className="tt-none"><Layers aria-hidden="true" /><p>لا توجد صحيفة معتمدة بمستويات لهذا القسم.</p><small>«تُؤخذ معاً» يُقرأ من مستويات المقررات الإجبارية في «مراجعة الصحيفة».</small></div>;
  }
  /* تُفتح مكتملةً: لا يصل المنسيُّ متأخراً فيدفع ما تحته. */
  if (!facts || !advice || (!offering && !unchecked)) return <Opening />;
  /* حالةُ طرحٍ لم تُقرأ لا تمحو ما تُجوهل من المنسيّ. */
  const alive = [...stuck.map(item => item.key), ...(offering ? missing.map(item => item.key) : [...ignored].filter(key => key.startsWith(FORGOTTEN_PREFIX)))];
  return (
    <SectionAdvice reading={advice} reportAt={stored?.at || ""} withDemand={Boolean(needs?.length)} onUpload={onUploadReport} onNew={onNewSection} onOpen={onOpenAppointment}
      onIgnore={keys => keys.forEach(key => toggle(key, alive))}
      forgotten={forgotten} forgottenSlots={forgottenSlots} unchecked={unchecked}
      ignored={[...stuck.filter(item => ignored.has(item.key)).map(item => ({ key: item.key, name: item.courseIds.map(nameOf).join(" ↔ ") })), ...missing.filter(item => ignored.has(item.key)).map(item => ({ key: item.key, name: `${item.name} بلا شعبة` }))]} onRestore={key => toggle(key, alive)}
      unleveled={(facts.unleveled || []).map(id => ({ key: String(id), name: nameOf(id) }))} />
  );
}
