/**
 * ── «ميزان المقرر» من كشف التسجيل المعتمد ──────────────────────────────────────
 *
 * في «أدوات الجدول ← الملفات ← افحص جدول التسجيل»، فوق فحص ملف الجدول. يُرفع الكشف (PDF الرسمي أو Excel أو CSV)
 * في أي وقت فتظهر الأرقام فوراً، ويُقارن تلقائياً بالإحصائية المحفوظة لـ«تخطيط الشعب».
 * أربعةُ أرقام في الأعلى، ثم ميزانٌ لكل مقرر مرتبٌ بالإلحاح، والسليمُ مطويٌّ بعدده.
 * يُحفظ آخرُ كشفٍ على هذا الجهاز ليقرأه «موعد»، ولا يكتب شيئاً في الجدول. الحساب في src/utils/enrollmentReport.ts.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronDown, CircleDashed, FileSpreadsheet, Layers, Loader2, PlusCircle, Upload, UsersRound } from "lucide-react";
import { courseScales, needsOfTrack, readEnrollment, rowsOfTrack, scaleTotals, writeEnrollment, parseEnrollmentSheet, type CourseScale, type DemandNeed, type EnrollRow, type StoredEnrollment } from "../utils/enrollmentReport";
import { AR, countOf, nounFor, oblique } from "../utils/arabicCount";
import { enrollmentScopeProblem, EnrollmentPdfError, extractEnrollmentItems, parseEnrollmentPdf } from "../utils/enrollmentPdf";
import { trackOf } from "../utils/collegeTrack";
import { loadPlanFacts, NO_PLAN_FACTS, type PlanFacts } from "../utils/planFactsCache";
import { openingSetsOf, reportSlotRows, type OpeningSet } from "../utils/openingSets";
import { reportIds, seatHintOf } from "../utils/reportCourses";
import OpeningSets from "./OpeningSets";
import { useCourseSheets } from "./useCourseSheets";
import { takenTogetherView } from "../utils/takenTogether";
import "./enrollment-scale.css";

const storage = () => (typeof window !== "undefined" ? window.localStorage : null);
const stamp = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ar-KW-u-nu-latn", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const VERDICT: Record<CourseScale["verdict"], { word: (scale: CourseScale) => string; Icon: typeof AlertTriangle }> = {
  open: { word: scale => `افتح ${countOf(scale.open, oblique(AR.section))}`, Icon: PlusCircle },
  full: { word: () => "ممتلئ", Icon: AlertTriangle },
  filling: { word: () => "يمتلئ", Icon: AlertTriangle },
  weak: { word: () => "ضعيف", Icon: CircleDashed },
  ok: { word: () => "سليم", Icon: CheckCircle2 },
};

function Scale({ scale, max }: { key?: string | number; scale: CourseScale; max: number }) {
  const pct = (value: number) => `${Math.min(100, (value / Math.max(1, max)) * 100)}%`;
  const face = VERDICT[scale.verdict];
  return (
    <li className={`es-row is-${scale.verdict}`}>
      <div className="es-name"><b>{scale.name || scale.code}</b><small dir="ltr">{scale.code}</small></div>
      <div className="es-bar" role="img" aria-label={`${scale.name || scale.code}: ${countOf(scale.enrolled, AR.student)} من ${countOf(scale.seats, AR.seat)}${scale.need != null ? `، والإحصائية ${scale.need}` : ""}`}>
        {scale.need != null ? <i className="es-need" style={{ inlineSize: pct(scale.need) }} /> : null}
        <i className="es-seats" style={{ inlineSize: pct(scale.seats) }} />
        <i className="es-fill" style={{ inlineSize: pct(scale.enrolled) }} />
      </div>
      <span className="es-verdict"><face.Icon aria-hidden="true" />{face.word(scale)}</span>
      <div className="es-nums">
        <span title="المسجلون من المقاعد"><UsersRound aria-hidden="true" /><bdi dir="ltr">{scale.enrolled}/{scale.seats}</bdi></span>
        {scale.need != null ? <span title="من يحتاجه في الإحصائية"><Layers aria-hidden="true" /><bdi dir="ltr">{scale.need}</bdi></span> : null}
        <span title="الشعب">ش <bdi dir="ltr">{scale.sections}</bdi>{scale.fullSections ? <em className="es-full"> · {scale.fullSections} ممتلئة</em> : null}</span>
        {scale.delta ? <span className={scale.delta > 0 ? "es-up" : "es-down"} title="منذ آخر رفع">{scale.delta > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}<bdi dir="ltr">{Math.abs(scale.delta)}</bdi></span> : null}
      </div>
    </li>
  );
}

export default function EnrollmentScale({ collegeId, collegeName = "", sectionId, termId, termName = "", onOpenTogether }: { collegeId: number; collegeName?: string; sectionId: number; termId: number; termName?: string; onOpenTogether?: () => void }) {
  const track = trackOf(collegeName);
  const [stored, setStored] = useState<StoredEnrollment | null>(() => readEnrollment(storage(), sectionId, termId));
  const [needs, setNeeds] = useState<DemandNeed[] | null>(null);
  const [clashes, setClashes] = useState<number | null>(null);
  const [facts, setFacts] = useState<PlanFacts>(NO_PLAN_FACTS);
  const sheets = useCourseSheets(sectionId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [department, setDepartment] = useState("");
  const [showOk, setShowOk] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { setStored(readEnrollment(storage(), sectionId, termId)); }, [sectionId, termId]);
  useEffect(() => {
    let live = true;
    fetch(`/api/actual-demand?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : null))
      .then(reading => {
        if (!live) return;
        const rows: any[] = Array.isArray(reading?.plan?.rows) ? reading.plan.rows : [];
        setNeeds(rows.map(row => ({ code: String(row.code || ""), name: String(row.name || ""), students: Number(row.students) || 0, graduates: Number(row.graduates) || 0, cap: Number(row.cap) || 0, track: row.track === "boys" || row.track === "girls" ? row.track : "" })));
        setDepartment(String(reading?.family?.key || ""));
      })
      .catch(() => { if (live) setNeeds([]); });
    Promise.all([
      loadPlanFacts(collegeId, sectionId),
      fetch(`/api/schedules?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" }).then(r => (r.ok ? r.json() : [])),
    ]).then(([facts, data]) => {
      if (!live) return;
      setFacts(facts);
      const rows = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : [];
      /* بلا مجموعاتٍ من الصحيفة لا يُقال «0»: «—» تعني لم يُحسب. */
      setClashes(facts.levelGroups.length ? takenTogetherView(facts.levelGroups, [], rows, () => undefined).clashCount : null);
    }).catch(() => { if (live) setClashes(null); });
    return () => { live = false; };
  }, [collegeId, sectionId, termId]);

  const scales = useMemo(() => (stored ? courseScales(stored.rows, needsOfTrack(needs || [], track), stored.previous?.rows || null) : []), [stored, needs, track]);
  const totals = useMemo(() => scaleTotals(scales), [scales]);
  const max = useMemo(() => Math.max(1, ...scales.map(s => Math.max(s.seats, s.enrolled, s.need || 0))), [scales]);
  /* «تفتح مقرراً تالياً» على مواعيد الكشف نفسه لا على جدولنا: ما يراه الطالب عند التسجيل. */
  const openings = useMemo<OpeningSet[]>(() => {
    if (!stored?.rows.some(row => row.meets?.length) || !facts.unlockGroups.length || !sheets.courses) return [];
    const catalogue = new Map(sheets.courses.map(course => [Number(course.AdCourseId), { id: Number(course.AdCourseId), code: String(course.CourseCode || ""), name: String(course.CourseName || "") }]));
    const needed = [...new Set<number>(facts.unlockGroups.flatMap(group => group.courseIds.map(Number)))].flatMap(id => catalogue.get(id) || []);
    const ids = reportIds(stored.rows, needed);
    return openingSetsOf(facts.unlockGroups, reportSlotRows(stored.rows, code => ids.get(code)), id => catalogue.get(id)).filter(set => set.state === "stuck" || set.state === "some");
  }, [stored, facts, sheets.courses]);
  const urgent = scales.filter(s => s.verdict !== "ok"), calm = scales.filter(s => s.verdict === "ok");

  const read = async (file: File) => {
    setBusy(true); setError(""); setWarnings([]);
    const keep = (rows: EnrollRow[], notes: string[]) => { setWarnings(notes); setStored(writeEnrollment(storage(), sectionId, termId, file.name, rows)); };
    try {
      if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        const report = parseEnrollmentPdf(await extractEnrollmentItems(await file.arrayBuffer()));
        const problem = enrollmentScopeProblem(report, { termName, department, track });
        if (problem) { setError(problem); return; }
        keep(report.rows, report.warnings);
        return;
      }
      const XLSX = await import("xlsx");
      const book = /\.csv$/i.test(file.name) ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string" }) : XLSX.read(await file.arrayBuffer(), { type: "array" });
      const grid: unknown[][] = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: "", raw: false });
      const sheet = parseEnrollmentSheet(grid);
      const labels: Record<string, string> = { code: "رقم المقرر", capacity: "السعة", enrolled: "المسجلون" };
      if (sheet.headerRow < 0 || !sheet.rows.length) { setError("لم أجد في الملف ترويسةً لكشف تسجيل (رقم المقرر، الشعبة، السعة، المسجلون)."); return; }
      if (sheet.missing.length) { setError(`لم أجد عمود: ${sheet.missing.map(key => labels[key]).join("، ")}. لم يُحسب الكشف ولم يُحفظ.`); return; }
      const rows = rowsOfTrack(sheet.rows, track);
      if (!rows.length) { setError("شعب هذا الكشف كلها للحرم الآخر. لم يُحفظ."); return; }
      keep(rows, []);
    } catch (problem) { setError(problem instanceof EnrollmentPdfError ? problem.message : "تعذّرت قراءة الملف. ارفع كشف التسجيل PDF أو Excel أو CSV."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };

  return (
    <section className="es" aria-label="ميزان المقرر من كشف التسجيل">
      <header className="es-head">
        <div className="es-title"><FileSpreadsheet aria-hidden="true" /><b>كشف التسجيل المعتمد</b>{stored ? <small>{stamp(stored.at)}</small> : null}</div>
        <label className={`es-upload${busy ? " is-busy" : ""}`} data-guide-ignore="يقرأ كشف المسجلين على هذا الجهاز ويعرض الميزان؛ لا يكتب في الجدول">
          {busy ? <Loader2 aria-hidden="true" className="es-spin" /> : <Upload aria-hidden="true" />}
          <span>{stored ? "ارفع كشفاً أحدث" : "ارفع الكشف"}</span>
          <input ref={input} type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv" onChange={event => { const file = event.target.files?.[0]; if (file) void read(file); }} />
        </label>
      </header>
      {error ? <p className="es-error"><AlertTriangle aria-hidden="true" />{error}</p> : null}
      {warnings.map(text => <p key={text} className="es-warn"><AlertTriangle aria-hidden="true" />{text}</p>)}
      {stored ? (
        <>
          <div className="es-tiles">
            <span className={totals.full ? "is-full" : ""}><AlertTriangle aria-hidden="true" /><b>{totals.full}</b><small>{nounFor(totals.full, AR.section)} ممتلئة</small></span>
            <span className={totals.filling ? "is-filling" : ""}><UsersRound aria-hidden="true" /><b>{totals.filling}</b><small>تمتلئ</small></span>
            <span className={totals.open ? "is-open" : ""}><PlusCircle aria-hidden="true" /><b>{totals.open}</b><small>افتح</small></span>
            <button type="button" className={clashes ? "is-clash" : ""} onClick={onOpenTogether} disabled={!onOpenTogether} data-guide-ignore="ينتقل إلى «تُؤخذ معًا» في التخطيط؛ لا يغيّر شيئاً">
              <Layers aria-hidden="true" /><b>{clashes ?? "—"}</b><small>تُؤخذ معًا متداخلة</small>
            </button>
          </div>
          {needs && !needs.length ? <p className="es-warn"><CircleDashed aria-hidden="true" />لا إحصائية محفوظة لهذا الفصل: ارفعها في «تخطيط الشعب» لتظهر المقارنة.</p> : null}
          <OpeningSets title="تفتح مقرراً تالياً، بمواعيد الكشف" sets={openings} seatOf={set => seatHintOf(set, stored.rows)} />
          <ul className="es-list">{urgent.map(scale => <Scale key={scale.code} scale={scale} max={max} />)}</ul>
          {calm.length ? (
            <>
              <button type="button" className="es-calm" aria-expanded={showOk} onClick={() => setShowOk(!showOk)} data-guide-ignore="يُظهر المقررات السليمة أو يطويها؛ لا يغيّر شيئاً">
                <CheckCircle2 aria-hidden="true" />سليم <b>{calm.length}</b><ChevronDown aria-hidden="true" className={showOk ? "is-open" : ""} />
              </button>
              {showOk ? <ul className="es-list">{calm.map(scale => <Scale key={scale.code} scale={scale} max={max} />)}</ul> : null}
            </>
          ) : null}
          <div className="es-legend" aria-hidden="true"><span><i className="es-k-fill" />المسجلون</span><span><i className="es-k-seats" />المقاعد</span><span><i className="es-k-need" />الإحصائية</span></div>
        </>
      ) : (
        <div className="es-empty"><FileSpreadsheet aria-hidden="true" /><small>ارفع كشف التسجيل (PDF أو Excel) في أي وقت، فيقارنه بالإحصائية ويظهر ميزان كل مقرر.</small></div>
      )}
    </section>
  );
}
