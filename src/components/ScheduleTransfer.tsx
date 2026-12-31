import TermSelect from "./TermSelect";
import { VISITING_SUFFIX, withVisitingSuffix } from "./VisitingBadge";
import { useVisitingLookup } from "../hooks/useVisitingLookup";
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GraduationCap, AlertTriangle, ArrowLeft, ArrowLeftRight, Ban, BookOpen, Building2, Check, CheckCircle2, Clock, Copy, DoorClosed, Download, FileCheck, FileX, History, Layers, Link2, Pencil, Plus, RotateCcw, Search, ShieldAlert, Sparkles, Trash2, Upload, UserMinus, UserPlus, UsersRound, X, Library, ClipboardList, Replace, Compass, FolderOpen, BookMarked, FileSearch } from "lucide-react";
import { PrimaryButton, SecondaryButton, useDialogDismiss, visualConfirm } from "./ui";
import { settleRegulationException } from "./RegulationExceptionSheet";
import { validateCivilId } from "../utils/civilId";
import { numericText } from "../utils/digits";
import { AR, countOf, nounFor, oblique } from "../utils/arabicCount";
import { importRowKey, type ImportRow } from "./ImportPreviewTable";
import PagedImportPreview, { PageReviewWait, scrollToFirstImportIssue } from "./PagedImportPreview";
import ImportStatusBar from "./ImportStatusBar";
import { useImportPreflight } from "../hooks/useImportPreflight";
import { importGateSettled, importGateState } from "../utils/importGate";
import ImportNameFillPanel from "./ImportNameFillPanel";
import SchedulePublish from "./SchedulePublish";
const RegistrarPdfCheck = lazy(() => import("./RegistrarPdfCheck"));
const WhatChanged = lazy(() => import("./WhatChanged"));
import TAConversionPanel from "./TAConversionPanel";
import PlanSheetPublisher from "./PlanSheetPublisher";
import SectionPlan from "./SectionPlan";
import { blockingConflicts, placeholderInstructorIds } from "../utils/scheduleBlockers";
import { isAssignableInstructor } from "../utils/instructorStatus";
import { applyWithOverwriteConfirm } from "../utils/scopeOverwrite";
import { sortByName } from "../utils/sorting";
import { sortTermsNewest, termIsArchive } from "../utils/termSequence";
import { useScopedTerms } from "./useScopedTerms";
import { formatScheduleTimeRange } from "../utils/scheduleTime";
import { assignAuthoritySections, authoritySectionCodeLooksPlausible, withoutImportEvidence } from "../utils/authorityAcademicCodes";
import { daysApprovedForHours, effectiveCourseHours, patternsForHours, type DayKey as RegulationDayKey } from "../utils/scheduleRegulations";
import { applySmartFills, isPlaceholderValue, proposeSmartFills, type SmartFill } from "../utils/geminiScheduleLayer";
import { isCampusCollege } from "../utils/collegeTrack";
import { acceptedPdfSourceLabel, parseTermName, pdfTermAccepted } from "../utils/pdfTermRule";
import { interruptedImportMessage } from "../utils/importStreamFailure";
import { pageReviewIssues, pagesAwaitingReview, pagesWithUnreadCells, pagesLabel } from "../utils/importPageReview";
import { IMPORT_STAGES, importStageStates, noteImportPhase } from "../utils/importStages";

/**
 * Moving a term in, out, and off one person's shoulders.
 *
 * Three jobs that all mean "change many appointments at once", kept in one
 * place because they share the same discipline: nothing happens until the
 * consequence has been shown and accepted. Import previews what it would add
 * and what it cannot place; retiring a member of staff previews how many
 * appointments would change hands. The commit is a second, deliberate press.
 */

interface Instructor {
  AdInstructorId: number;
  AdInstructorName: string;
  AdInstructorCivil?: string;
  AdInstructorMobile?: string;
  AdInstructorStatus?: "retired" | "sabbatical" | null;
}

interface Props {
  collegeId: number;
  /** اسم الكلية المفتوحة — لتمييز موقع الفرع (الجهراء/الفحيحيل) عن الأساس. */
  collegeName?: string;
  sectionId: number;
  termId: number;
  instructors: Instructor[];
  /** Ids that actually teach in the open scope, so the list is short. */
  departmentIds: number[];
  /** Every term, so the roster can be started from another one. */
  terms: Array<{ AdTermId: number; AdTermName: string }>;
  onChanged: () => void;
  onSectionChange?: (sectionId: number) => void;
  onClose: () => void;
  /** يُفتح على لسانٍ بعينه (شارتا «التخطيط» و«الطلب الفعلي» في شريط الاعتماد). */
  initialTab?: ScheduleToolTab;
  /** «الصحيفة» في «نشر»: لرئيس لجنة الجدول والمدير — ليست مقيّدةً بالفصل. */
  canPublishSheets?: boolean;
  isAdmin?: boolean;
  /** ما تعرفه شاشة الجدول من شارات «منتدب» — لـ«تحويل هيئة التدريب». */
  visitingIds?: Iterable<number>;
  visitingRosterIds?: Iterable<number>;
  /** من يملك صلاحية استيراد PDF: وحده يرى «افحص جدول التسجيل» (قراءةٌ محضة). */
  canCheckRegistrarPdf?: boolean;
  /** يفتح موعداً وجده الفحص في جدول القسم. */
  onOpenAppointment?: (scheduleId: number) => void;
  /** «افتح شعبة»: موعدٌ جديد معبّأ بالمقرر والوقت المقترح. */
  onNewSection?: (seed: { courseId: number; days: string[]; start: string; end: string }) => void;
}

/* «محاكي الشعب» و«فرصة للتحسين» انتقلا إلى مركز الذكاء وحده («جرّب ← ماذا لو» وبطاقة «فرصة لتحسين الجدول»):
   أداةُ القرار لها بابٌ واحد، وأدواتُ البيانات للبيانات. */
type Tab = "export" | "import" | "check" | "whatChanged" | "publish" | "retire" | "visiting" | "roster" | "planning" | "courses" | "together" | "ta";
type ToolGroup = "planning" | "people" | "files";
/** مجموعةُ كل أداة: التخطيط (تخطيط الشعب، كل المقررات، تُؤخذ معاً، واستيرادُ مراجعة التخطيط)، الأساتذة، الملفات. */
const toolGroupOf = (tab: Tab, planningImport: boolean): ToolGroup =>
  tab === "planning" || tab === "courses" || tab === "together" || (tab === "import" && planningImport) ? "planning"
    : tab === "roster" || tab === "visiting" || tab === "retire" || tab === "ta" ? "people" : "files";
export type ScheduleToolTab = Tab;
const DepartmentRoster = lazy(() => import("./DepartmentRoster"));
/* 📚 «كل المقررات» بجانب التخطيط: كل مقررات الصحيفتين، و«− شعبة / + شعبة» بأثرٍ فوري (src/components/AllCourses.tsx). */
const AllCourses = lazy(() => import("./AllCourses"));
/* «تُؤخذ معاً» بجانب «كل المقررات»: مجموعاتُ المستوى في الصحائف وتداخلُ شعبها (src/components/TakenTogether.tsx). */
const TakenTogether = lazy(() => import("./TakenTogether"));
/* «ميزان المقرر» من كشف التسجيل المعتمد، فوق فحص ملف الجدول (src/components/EnrollmentScale.tsx). */
const EnrollmentScale = lazy(() => import("./EnrollmentScale"));
import ImportDryRun, { DryRunBaselineFailed, DryRunOffer } from "./ImportDryRun";
import { importDiff } from "../utils/importDiff";
import ImportCatalogueGaps, { type GapDecisions } from "./ImportCatalogueGaps";
import { gapKeyOf, withoutLinkedRowIssues } from "../utils/importCatalogueGaps";

export default function ScheduleTransfer({ collegeId, collegeName, sectionId, termId, instructors, departmentIds, terms, onChanged, onSectionChange, onClose, initialTab, canPublishSheets = false, isAdmin = false, visitingIds, visitingRosterIds, canCheckRegistrarPdf = false, onOpenAppointment, onNewSection }: Props) {
  useDialogDismiss(true, onClose);
  /* فصلٌ منتهٍ: لا استيراد ولا تخطيط شعب ولا استبدال ولا منتدبون — يُقرأ ويُصدَّر فقط، كي لا يُكتب في أرشيف. */
  const termEnded = termIsArchive(terms.find(term => Number(term.AdTermId) === Number(termId)) as any, terms as any);
  /* «التخطيط» أولاً (المالك 2026-11-14): النافذة تُفتح على «تخطيط الشعب»، إلا أن يُطلب لسانٌ بعينه أو يكون الفصل أرشيفاً. */
  const [tab, setTab] = useState<Tab>(() => initialTab || (termEnded ? "export" : "planning"));
  useEffect(() => { if (termEnded && tab !== "export" && tab !== "publish") setTab("export"); }, [termEnded, tab]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<any>(null);
  // Kept so a reviewer can ask for a sharper second reading of the same file.
  const [smartFile, setSmartFile] = useState<File | null>(null);
  /* ربطٌ اختاره المستخدم من ملخص النواقص: يبقى بعد إعادة قراءة الملف. */
  const gapLinks = useRef<{ file: File | null; links: Record<string, number> }>({ file: null, links: {} });
  // True only while the sharper reading is in flight, so the chip can say so
  // and refuse a second click that would spend another read for nothing.
  const [smartBusy, setSmartBusy] = useState(false);
  // Proposed cells wait here until a person approves them. Nothing is written
  // to the preview while this is set.
  const [smartProposal, setSmartProposal] = useState<{ fills: SmartFill[]; pages: number[]; conflicts: string[]; notes: string[]; token: string } | null>(null);
  /* A proposal belongs to ONE file. Carrying its own token — and being rendered
     only while that token is the file on screen — makes a stale card structurally
     impossible, instead of relying on every new-import path to remember to clear
     it. A second upload showed the first file's cells because one path forgot. */
  const smartToken = (file: File | null) => file ? `${file.name}|${file.size}|${file.lastModified}` : "";
  /* Which proposed cells the reviewer still wants. Keyed by row+field so the
     choice survives re-renders; everything starts chosen, and unticking is how
     a reading that looks wrong is refused without discarding the rest. */
  const [smartPicked, setSmartPicked] = useState<Set<string>>(new Set());
  const fillKey = (fill: SmartFill) => `${fill.rowIndex}:${fill.field}`;
  const [payload, setPayload] = useState<any>(null);
  const [xlsxPreview, setXlsxPreview] = useState<any>(null);
  const [xlsxDraft, setXlsxDraft] = useState("");
  /* أين نُشر كل صف: يُملأ من رد النشر، ويبقى على الشاشة حين يكون الجواب أكثر
     من موقع واحد — لأن وثيقة وُزِّعت على ثلاثة جداول لا تُغلق نافذتها بصمت. */
  /* ── ما بعد النشر ليس صفحةً أخرى ─────────────────────────────────────────
   * كان الضغط على «تعبئة ونشرها» يعيد صاحبه إلى نافذة النقل الصغيرة بتبويباتها
   * الخمسة، وكأن شيئاً لم يقع. والنشر خاتمة لا خطوة: تُعرض حصيلته وحدها — كم
   * موعداً نُشر، وفي أي موقع — ثم يُغلق الباب بيده هو. */
  const [publishReceipt, setPublishReceipt] = useState<{count:number;scopes:Array<{siteLabel:string;count:number}>;planning?:{existing:number;added:number;pending:number;removed:number}}|null>(null);
  /* مقررات نُسخت إلى كتالوج موقع آخر أثناء النشر: تُقال صراحةً، فإضافةُ سطرٍ
     إلى كتالوج قسمٍ لا تمرّ بلا خبر. */
  const [plantedCourses, setPlantedCourses] = useState<string[]>([]);
  const [importKind, setImportKind] = useState<"worksheet" | "authority-pdf">("worksheet");
  const [readProgress, setReadProgress] = useState<{ pct: number; message: string; notice?: string; seen?: string[] } | null>(null);
  /* Scanned pages whose missing printed lines the reviewer confirmed (importPageReview). */
  const [reviewedImportPages, setReviewedImportPages] = useState<number[]>([]);
  /* A PDF can prove that the open selector points at the wrong department.
     Keep that recovery explicit: the root admin may resolve/create the proven
     section, then the SAME file is retried under that section. */
  const [importSectionId, setImportSectionId] = useState(0);
  const [pdfScopeFix, setPdfScopeFix] = useState<any>(null);
  /* ملف PDF لفصلٍ لا يقبله الفصل المختار: يُعرض بطاقةً مصوّرة لا جملةً طويلة. */
  /* ملف إكسل/JSON لا يذكر فصله: يُسأل المستخدم من أي فصلٍ أُخذ، ثم تُطبَّق قاعدة الـPDF نفسها. */
  const [sourceTermAsk, setSourceTermAsk] = useState<{ file: File; choice: string } | null>(null);
  const [termMismatch, setTermMismatch] = useState<{ source: string; accepted: string; target: string } | null>(null);
  /* ── 🧪 تجربة بلا حفظ ── فصلٌ فيه جدول: الملف يُقرأ ويُقارن ولا يُكتب شيء حتى «طبّق». */
  const [termRows, setTermRows] = useState<any[] | null>(null);
  /* تعذّرت قراءة الجدول الحالي: يُقال ويُعاد، ولا يبقى المستخدم بلا فرقٍ ولا زرّ. */
  const [termRowsFailed, setTermRowsFailed] = useState(false);
  const [dryOffer, setDryOffer] = useState<{ file: File; targetSectionId: number } | null>(null);
  const [dryRunActive, setDryRunActive] = useState(false);
  const [dryApplied, setDryApplied] = useState<{ count: number; undoVersions: string[]; undone?: boolean } | null>(null);
  /* The quick-edit course picker needs the department's catalogue; fetched once
     the first time a PDF preview opens, never on plain Excel imports. */
  const [deptCourses, setDeptCourses] = useState<any[]>([]);
  const [fromId, setFromId] = useState(0);
  const [toId, setToId] = useState(0);
  const [retirePreview, setRetirePreview] = useState<number | null>(null);
  const [replacementCheck, setReplacementCheck] = useState<any>(null);
  const [replacementHistory, setReplacementHistory] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [roster, setRoster] = useState<number[]>([]);
  const [rosterLoaded, setRosterLoaded] = useState(false);
  const [rosterQuery, setRosterQuery] = useState("");
  const [copyFrom, setCopyFrom] = useState(0);
  // Note 1: a department adds its own delegates from right here, without needing
  // the college-wide instructor registry.
  const [newName, setNewName] = useState("");
  const [newCivil, setNewCivil] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [directoryPeople, setDirectoryPeople] = useState<Instructor[]>([]);
  const [directoryIds, setDirectoryIds] = useState<number[]>([]);
  const [editingDelegate, setEditingDelegate] = useState<number>(0);
  const [editName, setEditName] = useState("");
  const [editCivil, setEditCivil] = useState("");
  const [editMobile, setEditMobile] = useState("");
  const [copyPeople, setCopyPeople] = useState<Instructor[]>([]);
  const [copyIds, setCopyIds] = useState<number[]>([]);
  const [copySelected, setCopySelected] = useState<number[]>([]);

  React.useEffect(() => {
    if ((tab !== "visiting" && tab !== "import") || !collegeId || !sectionId || !termId) return;
    setRosterLoaded(false);
    const controller = new AbortController();
    const query = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
    const directoryQuery = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId) });
    Promise.all([
      fetch(`/api/visiting-roster?${query}`, { signal: controller.signal }).then(response => response.ok ? response.json() : { instructorIds: [] }),
      fetch(`/api/department-delegates?${directoryQuery}`, { signal: controller.signal }).then(response => response.ok ? response.json() : { instructorIds: [], instructors: [] }),
    ]).then(([termData, directoryData]) => {
      setRoster(termData.instructorIds || []);
      // Keep the delegate identities available on Import as well as Visiting.
      // The import table already knows which ids belong to the current-term roster;
      // it only needs the matching system person to render the tiny "منتدب" badge.
      setDirectoryIds(directoryData.instructorIds || []);
      setDirectoryPeople(sortByName(directoryData.instructors || [], (person: Instructor) => person.AdInstructorName));
      setRosterLoaded(true);
    }).catch(error => { if (error?.name !== "AbortError") setRosterLoaded(true); });
    return () => controller.abort();
  }, [tab, collegeId, sectionId, termId]);

  const saveRoster = async (ids: number[]) => {
    const previous = roster;
    const next = currentUnique(ids);
    setRoster(next);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/visiting-roster", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, termId, instructorIds: next })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر تحديث منتدبي هذا الفصل.");
      setRoster(Array.isArray(data.instructorIds) ? data.instructorIds : next);
      onChanged();
    } catch (e: any) {
      setRoster(previous);
      setError(e?.message || "تعذر تحديث منتدبي هذا الفصل.");
    } finally { setBusy(false); }
  };

  const currentUnique = (ids: number[]) => [...new Set(ids.map(Number).filter(Boolean))];
  const mergePeople = (base: Instructor[], extra: Instructor[]) => [...new Map([...base, ...extra].map(person => [Number(person.AdInstructorId), person])).values()];
  // Add to the department directory and, for convenience, to the open term.
  // Reusing a civil number from another department is valid; the server links
  // the same person instead of creating a duplicate identity.
  const addNewDelegate = async () => {
    const name = newName.trim(), civil = newCivil.trim();
    if (!name || !civil) { setError("اكتب اسم المنتدب ورقمه المدني."); return; }
    const check = validateCivilId(civil);
    if (!check.isValid) { setError(check.message || "رقم مدني غير صالح."); return; }
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/department-delegates/instructor", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, termId, AdInstructorCivil: civil, AdInstructorName: name, AdInstructorMobile: newMobile.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذّر إضافة المنتدب.");
      const person: Instructor = data.person;
      setNewName(""); setNewCivil(""); setNewMobile("");
      setDirectoryIds(data.instructorIds || currentUnique([...directoryIds, person.AdInstructorId]));
      setDirectoryPeople(current => sortByName(mergePeople(current, [person]), row => row.AdInstructorName));
      setRoster(data.roster || currentUnique([...roster, Number(person.AdInstructorId)]));
      onChanged();
    } catch (e: any) { setError(e.message || "تعذّر إضافة المنتدب."); }
    finally { setBusy(false); }
  };

  const saveDelegateEdit = async (id: number) => {
    const check = validateCivilId(editCivil);
    if (!check.isValid) { setError(check.message || "الرقم المدني غير صحيح."); return; }
    if (editName.trim().length < 3) { setError("اكتب اسم المنتدب كاملاً."); return; }
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/department-delegates/${id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, AdInstructorName: editName.trim(), AdInstructorCivil: editCivil, AdInstructorMobile: editMobile.trim() }),
      });
      const person = await response.json();
      if (!response.ok) throw new Error(person.error || "تعذر تعديل المنتدب.");
      setDirectoryPeople(current => sortByName(mergePeople(current.filter(row => row.AdInstructorId !== id), [person]), row => row.AdInstructorName));
      setEditingDelegate(0); onChanged();
    } catch (e: any) { setError(e.message || "تعذر تعديل المنتدب."); }
    finally { setBusy(false); }
  };

  const removeDelegate = async (id: number) => {
    if (!window.confirm("حذف المنتدب من قائمة منتدبي هذا القسم؟ لن يُحذف من النظام، ولن تتغير سجلات الفصول السابقة.")) return;
    setBusy(true); setError(null);
    try {
      const query = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
      const response = await fetch(`/api/department-delegates/${id}?${query}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر الحذف.");
      setDirectoryIds(data.instructorIds || []);
      setRoster(Array.isArray(data.roster) ? data.roster : current => current.filter(item => Number(item) !== Number(id)));
      setDirectoryPeople(current => current.filter(person => person.AdInstructorId !== id));
      if (editingDelegate === id) setEditingDelegate(0);
      onChanged();
    } catch (e: any) { setError(e.message || "تعذر الحذف."); }
    finally { setBusy(false); }
  };

  const loadCopyRoster = async (fromTermId: number) => {
    setCopyFrom(fromTermId); setCopyIds([]); setCopySelected([]); setCopyPeople([]);
    if (!fromTermId) return;
    try {
      const query = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(fromTermId) });
      const response = await fetch(`/api/visiting-roster?${query}`);
      const data = response.ok ? await response.json() : { instructorIds: [], instructors: [] };
      const ids = data.instructorIds || [];
      setCopyIds(ids); setCopySelected(ids); setCopyPeople(data.instructors || []);
    } catch { setError("تعذر قراءة منتدبي الفصل المختار."); }
  };

  const copyRoster = async () => {
    if (!copyFrom || !copySelected.length) return;
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/visiting-roster/copy", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, fromTermId: copyFrom, toTermId: termId, instructorIds: copySelected })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر النسخ");
      setRoster(data.instructorIds || []);
      // Copied people also become part of this department's permanent directory.
      const selectedPeople = copyPeople.filter(person => copySelected.includes(person.AdInstructorId));
      setDirectoryPeople(current => sortByName(mergePeople(current, selectedPeople), row => row.AdInstructorName));
      setDirectoryIds(current => currentUnique([...current, ...copySelected]));
      onChanged();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const scopeReady = Boolean(collegeId && sectionId && termId);
  /* جدولُ الفصل الحالي: به يُعرف أن الفصل ممتلئ فيُقرأ الملف «تجربةً بلا حفظ»، ويُقارن به. */
  const loadTermRows = useCallback(async () => {
    if (!scopeReady) { setTermRows(null); setTermRowsFailed(false); return; }
    try {
      const response = await fetch(`/api/schedules?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { credentials: "include" });
      if (!response.ok) throw new Error("baseline");
      const data = await response.json();
      const rows = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : null;
      if (!rows) throw new Error("baseline");
      setTermRows(rows); setTermRowsFailed(false);
    } catch { setTermRows(null); setTermRowsFailed(true); }
  }, [scopeReady, collegeId, sectionId, termId]);
  useEffect(() => { if (tab === "import") void loadTermRows(); }, [tab, loadTermRows]);
  const dryDiff = useMemo(() => (dryRunActive && Array.isArray(xlsxPreview?.rows) && termRows ? importDiff(termRows, xlsxPreview.rows) : null), [dryRunActive, xlsxPreview?.rows, termRows]);
  const undoDryApply = async () => {
    if (!dryApplied?.undoVersions.length) return;
    setBusy(true); setError(null);
    try {
      for (const versionId of dryApplied.undoVersions) {
        /* الاسترجاعُ بالطريق نفسه الذي يسأل قبل محو ما تغيّر بعد «طبّق» (scopeOverwrite.ts). */
        const done = await applyWithOverwriteConfirm("restore", async confirm => {
          const response = await fetch(`/api/intelligence/versions/${encodeURIComponent(versionId)}/restore`, { method: "POST", headers: { "x-schedule-confirm": confirm } });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw Object.assign(new Error(data?.error || "تعذّر التراجع"), { data });
          return data;
        }, options => visualConfirm(options));
        if (done === null) return;
      }
      setDryApplied(prev => (prev ? { ...prev, undone: true } : prev));
      onChanged(); void loadTermRows();
    } catch (e: any) { setError(e?.message || "تعذّر التراجع"); } finally { setBusy(false); }
  };
  const activeImportSectionId = importSectionId || sectionId;
  /* موقع الفرع لا يستورد لنفسه: للبنات صحيفةٌ واحدة تصدر من كلية البنات الأساس
   * ويوزّعها النظام على موقعَيها الفرعيين (القاعدة نفسها في collegeTrack). فالفرع
   * هو ما تعدّه تلك القاعدة موقعاً: مسار بنات واسم موقعٍ فرعي، والأساس هو اسمه
   * بلا مقطع الموقع أينما جاء («… - الجهراء - بنات» ← «… - بنات»). */
  const branchSite = isCampusCollege(String(collegeName || ""));
  const baseCollegeName = String(collegeName || "").replace(/\s*[-–]\s*(الجهراء|الفحيحيل)(?=\s*(?:[-–]|$))/g, "").trim() || "كلية التربية الأساسية";
  const named = (id: number) => instructors.find(x => x.AdInstructorId === id)?.AdInstructorName || "";
  /* «منتدب» في أي تبويب: القائمةُ الموحّدة (بقسم النقل وفصله) أو قائمة المنتدبين المحمّلة هنا، أيّهما عرفه. */
  const { isVisiting: lookupVisiting } = useVisitingLookup(termId);
  const visitingInDept = (id: unknown, deptSectionId: number = sectionId) =>
    lookupVisiting(id, collegeId, deptSectionId) || (deptSectionId === sectionId && roster.includes(Number(id)));
  /** يلحق «· منتدب» بكل اسمٍ لمنتدبٍ ورد داخل جملةٍ جاهزة (سجل الاستبدالات يحفظ أسماءه نصّاً). */
  const markVisitingNames = (text: string) => {
    let out = String(text || "");
    const names = [...new Set([...instructors, ...directoryPeople].filter(person => person.AdInstructorName && visitingInDept(person.AdInstructorId)).map(person => person.AdInstructorName))];
    names.filter(name => !names.some(other => other !== name && other.includes(name)))
      .forEach(name => { if (out.includes(name) && !out.includes(`${name}${VISITING_SUFFIX}`)) out = out.split(name).join(`${name}${VISITING_SUFFIX}`); });
    return out;
  };
  const sortedInstructors = useMemo(() => sortByName(instructors.filter(isAssignableInstructor), person => person.AdInstructorName), [instructors]);
  const directory = useMemo(() => {
    const pool = new Map([...instructors, ...directoryPeople].map(person => [Number(person.AdInstructorId), person]));
    return sortByName(directoryIds.map(id => pool.get(Number(id))).filter(Boolean) as Instructor[], person => person.AdInstructorName);
  }, [instructors, directoryPeople, directoryIds]);
  const visibleDirectory = useMemo(() => {
    const fold = (value: string) => String(value || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();
    const needle = fold(rosterQuery);
    if (!needle) return directory;
    const raw = rosterQuery.trim();
    return directory.filter(person => fold(person.AdInstructorName).includes(needle) || String(person.AdInstructorCivil || "").includes(raw));
  }, [directory, rosterQuery]);
  const departmentStaff = useMemo(() => sortByName(
    departmentIds.map(id => instructors.find(x => x.AdInstructorId === id)).filter(Boolean) as Instructor[],
    person => person.AdInstructorName,
  ), [departmentIds, instructors]);
  const sortedTerms = useMemo(() => sortTermsNewest(terms), [terms]);
  /* «انسخ من فصل»: فصولٌ للقسم فيها بيانات فقط — الفارغ القديم لا يُنسخ منه شيء. */
  const copyScopedTerms = useScopedTerms<{ AdTermId: number; AdTermName: string }>(terms, collegeId, sectionId, 0);
  const copySourceTerms = useMemo(() => sortTermsNewest(copyScopedTerms), [copyScopedTerms]);

  /* ── وما لا تراه المعاينة وحدها ─────────────────────────────────────────────
   *
   * الفحص الحيّ أعلاه يقارن صفوف المسودة ببعضها، وهو كل ما تملكه الشاشة. لكن
   * قاعةً يستعملها قسم آخر في الفصل نفسه حجزٌ حقيقي لا تراه المسودة، وبوابة
   * النشر تراه وترفض. فيبقى الزر ظاهراً حتى يُضغط ثم يُرفض.
   *
   * فتُسأل نقطة `import-preflight` — تُجري فحص البوابة نفسه على الفصل كله —
   * وتُستأنف عند كل تعديل، فلا تبقى ملاحظة قديمة عن صف أُصلح أو حُذف. وحتى
   * يصل جوابها عن الصفوف الحالية بالذات لا يُعرض زر النشر: قاعدة «لا يظهر إلا
   * وكل شيء مضبوط» تعني الانتظار لحظةً، لا الوعد ثم الرفض. */
  const previewRows = useMemo(() => (Array.isArray(xlsxPreview?.rows) ? xlsxPreview.rows as ImportRow[] : []), [xlsxPreview?.rows]);
  const preflight = useImportPreflight({
    /* كل استيرادٍ يمرّ بالبوابة نفسها عند الخادم — ملف PDF وورقة Excel و«نزّل الشعب» —
       فالفحص لها كلها؛ وأثناء قراءةٍ أدق الصفوف مجمّدة ستُستبدل، فلا يُسأل عنها. */
    enabled: Boolean(xlsxPreview) && !smartBusy, collegeId, sectionId: activeImportSectionId, termId, rows: previewRows,
    importLayout: importKind,
  });
  const termConflictsFresh = preflight.state === "done";
  /* «تعذّر الفحص» لا يحبس المستخدم: البوابة لا تنتظر بعده، لكن الشريط يقوله ولا يقول «اكتمل». */
  const publishGateSatisfied = preflight.state !== "pending";

  /* ── التعارض يُرى قبل الضغط، لا بعده ───────────────────────────────────────
   *
   * فحص المعاينة كان يسأل عن اكتمال كل صف وحده — مقرر، شعبة، أيام، وقت، مبنى،
   * قاعة، أستاذ — ولا يسأل قط عن علاقة صفين ببعضهما. فجدول فيه أستاذ محجوز
   * مرتين أو قاعة محجوزة مرتين كان يبدو نظيفاً تماماً، ويظهر زر «تعبئة ونشرها»
   * كأن كل شيء تمّ، حتى إذا ضُغط ردّ الخادم بالرفض وعندها فقط احمرّت الخلايا.
   *
   * الفحص نفسه الذي يرفض به الخادم يُقرأ هنا — `blockingConflicts` ذاتها، لا نسخة
   * منها — فلا يمكن أن يرى أحدهما تعارضاً يعمى عنه الآخر. والنتيجة تسقط على
   * الخليتين معاً وعلى الصفين كليهما، لأن الحجز المزدوج ليس خطأ صفٍّ واحد.
   *
   * وللصفوف هنا لا معرّفات بعد — لم تُحفظ — فتُعطى أرقام سطورها في المعاينة،
   * وهي نفسها الأرقام التي يراها المراجع في العمود الأول. */
  const previewConflicts = useMemo((): { notes: Record<string, string[]>; issues: string[] } => {
    const empty = { notes: {} as Record<string, string[]>, issues: [] as string[] };
    if (importKind !== "authority-pdf") return empty;
    const rows = Array.isArray(xlsxPreview?.rows) ? xlsxPreview.rows as ImportRow[] : [];
    if (rows.length < 2) return empty;
    const staged = rows.map((row, index) => ({ ...row, id: index + 1, AdTermId: termId })) as any[];
    /* «هيئة تدريسية» معنى مشترك لا شخص: صفّان يحملانها ليسا حجزاً مزدوجاً. */
    const placeholderIds = placeholderInstructorIds([...instructors, ...directoryPeople, ...((xlsxPreview?.resolvedInstructors || []) as any[])]);
    const blocking = blockingConflicts(staged, staged, { placeholderInstructorIds: placeholderIds });
    const notes: Record<string, string[]> = {};
    const issues: string[] = [];
    const place = (at: number, partner: number, message: string) => {
      const row = rows[at - 1];
      if (!row) return;
      const key = importRowKey(row);
      const text = `${message} مع الصف ${partner.toLocaleString("ar-KW-u-nu-latn")}`;
      notes[key] = [...new Set([...(notes[key] || []), text])];
    };
    blocking.forEach(item => {
      const a = Number(item.rowId), b = Number(item.otherId);
      place(a, b, item.message);
      place(b, a, item.message);
      issues.push(`الصفان ${a.toLocaleString("ar-KW-u-nu-latn")} و${b.toLocaleString("ar-KW-u-nu-latn")}: ${item.message}.`);
    });
    return { notes, issues: [...new Set(issues)] };
  }, [importKind, xlsxPreview?.rows, xlsxPreview?.resolvedInstructors, instructors, directoryPeople, termId]);

  /* ── الشكلُ المعدَّل يمرّ بمكتبة الأنماط، كما يمرّ موعدٌ جديد ──────────────────
     ما قُرئ من الوثيقة الرسمية كما هو سجلُّ الجامعة فيُنشر كما طُبع (كالموعد القائم الذي لم يتغيّر شكله).
     أما صفٌّ غيّر المراجعُ أيامه أو وقته بيده فاختيارُه هو: إن لم تكن أيامه نمطاً معتمداً لساعات المقرّر
     في مكتبة الأنماط لم يُنشر، كما لا يُحفظ موعدٌ جديدٌ بنمطٍ غير معتمد (المالك 2026-10-30). والسببُ يقع على
     خانة الأيام في صفّه — حمراءَ بسببها — لا في سطرٍ مخفيّ تحت زرٍّ اختفى. */
  const manualPatternIssues = useMemo(() => {
    const notes: Record<string, string[]> = {};
    const issues: string[] = [];
    const rows = Array.isArray(xlsxPreview?.rows) ? xlsxPreview.rows as ImportRow[] : [];
    rows.forEach((row, index) => {
      const touched = row.importEvidence?.days?.source === "MANUAL" || row.importEvidence?.time?.source === "MANUAL";
      if (!touched) return;
      const course = deptCourses.find((item: any) => Number(item.AdCourseId) === Number(row.AdCourseId));
      const hours = effectiveCourseHours(course);
      const days = (["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"] as RegulationDayKey[]).filter(day => Boolean(row[day]));
      if (!hours || !days.length || daysApprovedForHours(hours, days) !== false) return;
      /* «لساعات المقرر (3)» لا «بـ3 ساعات»: كلمةُ «ساعة» تنقل الملاحظةَ إلى خانة الوقت (importIssueField)، وموضعُها الأيام. */
      const text = `الأيام بعد التعديل ليست نمطاً معتمداً لساعات المقرر (${hours.toLocaleString("ar-KW-u-nu-latn")}) في مكتبة الأنماط — المعتمد: ${patternsForHours(hours).map(pattern => pattern.label).join(" أو ")}.`;
      notes[importRowKey(row)] = [text];
      issues.push(`الصف ${(index + 1).toLocaleString("ar-KW-u-nu-latn")}: ${text}`);
    });
    return { notes, issues };
  }, [xlsxPreview?.rows, deptCourses]);

  const importBlockingIssues = useMemo(() => {
    if (!xlsxPreview) return [] as string[];
    const sourceIssues=(Array.isArray(xlsxPreview.issues) ? xlsxPreview.issues : []).map((item: unknown) => String(item || "").trim()).filter(Boolean);
    /* PDF row blockers are derived LIVE below. Parser prose must not remain as
       a stale blocker after the reviewer fixes or deletes the affected row. */
    const issues = new Set<string>(importKind === "authority-pdf" ? sourceIssues.filter(issue => /^تحذير:/.test(issue)) : sourceIssues);
    const rows = Array.isArray(xlsxPreview.rows) ? xlsxPreview.rows as ImportRow[] : [];
    const hasDays = (row: ImportRow) => Boolean(row.fsunday || row.fmonday || row.ftuesday || row.fwednesday || row.fthursday);
    const minutes = (value: string) => { const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/); return match ? Number(match[1]) * 60 + Number(match[2]) : -1; };
    rows.forEach((row, index) => {
      const n = (index + 1).toLocaleString("ar-KW-u-nu-latn");
      if (!Number(row.AdCourseId)) issues.add(`الصف ${n}: المقرر غير محدد.`);
      const sectionValue=String(row.SCode||"").trim();
      if (importKind === "authority-pdf") {
        if (!authoritySectionCodeLooksPlausible(sectionValue)) issues.add(`الصف ${n}: رقم الشعبة غير صالح أو لم يُقرأ من ملف PDF.`);
      } else {
        const sectionNumber=Number(sectionValue);
        if (!/^\d{3}$/.test(sectionValue) || sectionNumber < 501) issues.add(`الصف ${n}: الشعبة يجب أن تكون ضمن تسلسل المقرر 501، 502، 503…`);
      }
      if (!hasDays(row)) issues.add(`الصف ${n}: أيام المحاضرة غير محددة.`);
      const start = minutes(row.fstarttime), end = minutes(row.fendtime);
      if (start < 0 || end <= start) issues.add(`الصف ${n}: الوقت غير مكتمل أو غير صالح.`);
      if (!row.buildingId) issues.add(`الصف ${n}: المبنى الرسمي غير محدد.`);
      if (!row.roomId && row.locationStatus !== "PENDING_ROOM") issues.add(`الصف ${n}: القاعة غير محددة.`);
      /* A name the reviewer picked by hand is settled. Cross-department
         teaching is legitimate, so it is visible — never a blocker. */
      const instructorChosenByHand = row.importEvidence?.instructor?.source === "MANUAL";
      if (!Number(row.AdInstructorId)||(importKind!=="authority-pdf"&&!instructorChosenByHand&&!departmentIds.includes(Number(row.AdInstructorId))&&!roster.includes(Number(row.AdInstructorId)))) issues.add(`الصف ${n}: أستاذ المقرر غير محدد أو غير مثبت ضمن القسم/منتدبي الفصل الحالي.`);
    });
    manualPatternIssues.issues.forEach(issue => issues.add(issue));
    /* حجز مزدوج لأستاذ أو قاعة يمنع النشر عند الخادم، فيمنع ظهور زر النشر هنا
       أيضاً. زرٌّ يظهر ثم يُرفض هو وعدٌ كاذب، لا مراجعة. */
    previewConflicts.issues.forEach(issue => issues.add(issue));
    preflight.issues.forEach(issue => issues.add(issue));
    /* ما يرفضه الحفظ في صفٍّ له ملاحظةٌ حيّة هنا لا يُعدّ مرتين. */
    const noted = new Set([...issues].map(issue => issue.match(/^الصف (\d+):/)?.[1]));
    preflight.rowChecks.forEach(check => { if (!noted.has(String(check.row))) issues.add(check.text); });
    if (importKind === "authority-pdf") (Array.isArray(xlsxPreview.saveIssues) ? xlsxPreview.saveIssues : []).forEach((issue: unknown) => { const text = String(issue || "").trim(); if (text) issues.add(text); });
    /* صفحة قُبلت بأسطر مطبوعة بلا صف تنتظر «راجعت الصفحة» قبل النشر. */
    if (importKind === "authority-pdf") pageReviewIssues(xlsxPreview.pageDiagnostics, reviewedImportPages).forEach(issue => issues.add(issue));
    return [...issues];
  }, [xlsxPreview, importKind, departmentIds, roster, previewConflicts, preflight.issues, preflight.rowChecks, reviewedImportPages, manualPatternIssues]);
  /* Server notes arrive as «السطر N: …» against the whole draft. They are moved
     onto the rows they name so the table can colour the offending cell, instead
     of printing the same sentence five times under a table that looks fine. */
  const serverRowIssues = useMemo(() => {
    const notes = Array.isArray(xlsxPreview?.saveIssues) ? xlsxPreview.saveIssues : [];
    const rows = Array.isArray(xlsxPreview?.rows) ? xlsxPreview.rows as ImportRow[] : [];
    const byRow: Record<string, string[]> = {};
    notes.forEach((note: unknown) => {
      const text = String(note || "").trim();
      const match = text.match(/^السطر\s+(\d+)\s*:\s*(.*)$/);
      if (!match) return;
      const row = rows[Number(match[1]) - 1];
      if (!row) return;
      const key = importRowKey(row);
      byRow[key] = [...new Set([...(byRow[key] || []), match[2].trim()])];
    });
    return byRow;
  }, [xlsxPreview]);
  /* الخلية الحمراء واحدة سواء جاء سببها من الخادم بعد رفضٍ أو من الفحص الحيّ
     قبله. المراجع لا يعنيه من اكتشف التعارض. */
  const previewRowIssues = useMemo(() => {
    const merged: Record<string, string[]> = { ...serverRowIssues };
    const live = [previewConflicts.notes, preflight.notes, manualPatternIssues.notes];
    live.forEach(source => Object.keys(source).forEach(key => {
      merged[key] = [...new Set([...(merged[key] || []), ...source[key]])];
    }));
    return merged;
  }, [serverRowIssues, previewConflicts, preflight.notes, manualPatternIssues]);

  const unplacedSaveIssues = useMemo(() => {
    const notes = Array.isArray(xlsxPreview?.saveIssues) ? xlsxPreview.saveIssues : [];
    /* تحذير الوثيقة («الملف يذكر فصلاً آخر») يمنع النشر ولا صف له، فإن لم
       يُكتب هنا اختفى الزر والشاشة كلها خضراء. */
    const warnings = importKind === "authority-pdf" && Array.isArray(xlsxPreview?.issues)
      ? xlsxPreview.issues.filter((issue: unknown) => /^تحذير:/.test(String(issue || "")))
      : [];
    return [...new Set([...warnings, ...notes].map((note: unknown) => String(note || "").trim()).filter((note: string) => note && !/^السطر\s+\d+\s*:/.test(note)))] as string[];
  }, [xlsxPreview, importKind]);

  /* An Authority PDF can legitimately end with ZERO live rows: deleting every
     imported row means “publish an empty timetable”, while the immutable
     baseline must still generate a report with every source row marked deleted. */
  const authorityBaselineCount = importKind === "authority-pdf" && Array.isArray(xlsxPreview?.baselineRows) ? xlsxPreview.baselineRows.length : 0;
  const importReady = Boolean((xlsxPreview?.rows?.length || authorityBaselineCount > 0) && importBlockingIssues.length === 0);
  /* مراجعة «نزّل الشعب» القادمة من تخطيط الشعب: هويةٌ مستقلة عن استيراد الملف/PDF، فلا يُخلط بينهما. */
  const fromPlanning = Boolean(xlsxPreview?.planning);
  /* العدّادات من الصفوف التي بقيت في الشاشة الآن: حذفُ المراجع لشعبةٍ مقترحة أو لموعدٍ حالي يظهر في الزر والحصيلة. */
  const planningRowsNow = (fromPlanning && Array.isArray(xlsxPreview?.rows) ? xlsxPreview.rows : []) as any[];
  const planningMeta = (() => {
    const existingNow = planningRowsNow.filter(row => row.planningOrigin === "existing").length;
    const newRows = planningRowsNow.filter(row => row.planningOrigin === "new");
    const originalExisting = Number(xlsxPreview?.planning?.existing || 0);
    const roomless = newRows.filter(row => !row.roomId && row.locationStatus !== "PENDING_ROOM");
    return { existing: existingNow, added: newRows.length, pending: roomless.length, removed: Math.max(0, originalExisting - existingNow), roomless: roomless.map(row => `${row.AdCourseName || ""} ${row.SCode || ""}`.trim()) };
  })();
  /* الحالة الواحدة التي يقرؤها الشريط وعلامات الصفحات وبطاقة «جاهز»: لا نتيجة قبل اكتمال الفحوص كلها. */
  const importGate = importGateState({
    readingStep: readProgress?.message || (smartBusy ? "قراءة أدق للصفحات المحددة" : ""),
    baselinePending: dryRunActive && !termRows && !termRowsFailed,
    baselineFailed: dryRunActive && termRowsFailed,
    preflight: preflight.state,
    issues: importBlockingIssues,
    hasContent: Boolean(xlsxPreview?.rows?.length || authorityBaselineCount > 0),
  });
  const importSettled = importGateSettled(importGate);
  const [issueJump, setIssueJump] = useState(0);
  const jumpToFirstIssue = () => { setIssueJump(value => value + 1); scrollToFirstImportIssue(); };
  /* Pages still waiting for «راجعت الصفحة» — named beside the publish button,
     which otherwise just disappears with no word about why. */
  const pagesPendingReview = importKind === "authority-pdf" ? pagesAwaitingReview(xlsxPreview?.pageDiagnostics, reviewedImportPages) : [];
  const confirmImportPage = (page: number) => setReviewedImportPages(prev => prev.includes(page) ? prev : [...prev, page]);
  /* ── كلُّ تغييرٍ على صفوف المعاينة يمرّ من بابٍ واحد ─────────────────────────
     تعديلٌ في الجدول، أو حذف، أو تعبئةُ الأسماء من ملفٍ ثانٍ أو من الجدول: ملاحظاتُ الخادم القديمة («السطر N:
     أستاذ المقرر غير صالح» من قراءة ملفٍ بلا أسماء) تُمحى لأن صفوفها تغيّرت، ويعيد الخادمُ فحصه عند الحفظ، ويعيد
     الفحصُ المسبق فحصَ التعارض الآن. كانت التعبئةُ وحدها لا تمرّ من هنا، فبقيت كلُّ الأسماء المعبّأة حمراء بلا خطأ
     وبقي النشرُ محجوباً بسببٍ زال (المالك 2026-10-30). */
  const commitPreviewRows = (next: ImportRow[], extra?: (prev: any) => Record<string, unknown>) => {
    if (!smartBusy) setError(null);
    setXlsxPreview((prev: any) => {
      if (!prev) return prev;
      // The visual lock is the first guard; this is the one
      // that actually protects the data if anything slips past it.
      if (smartBusy) return prev;
      const normalized = importKind === "authority-pdf" ? assignAuthoritySections(next) : next;
      const documentWarnings = (Array.isArray(prev.issues) ? prev.issues : []).filter((issue: string) => /^تحذير:/.test(String(issue)));
      // Any edit invalidates a previous server rejection: the
      // rows it named may no longer exist, so its notes must go.
      return { ...prev, ...(extra ? extra(prev) : {}), rows: normalized, count: normalized.length, issues: documentWarnings, saveIssues: undefined,
        valid: normalized.length > 0 || (Array.isArray(prev.baselineRows) && prev.baselineRows.length > 0) };
    });
  };
  /* Reviewing a scanned timetable is reading a PAGE, not a card. In a 620px
     sheet the table needed a second, horizontal scrollbar, and a plain mouse
     had to travel in two directions to read one row. While the PDF preview is
     open the sheet takes the page, and the table fits its width: one scroll,
     downward, the way the document itself is read. */
  /* مراجعة التخطيط لا تبقى تحت تبويبٍ آخر: من غادرها يعود إلى شاشةٍ نظيفة، فلا تظهر شعب التخطيط في «استيراد». */
  const goTab = (next: Tab) => { if (fromPlanning) { setXlsxPreview(null); setXlsxDraft(""); } setTab(next); };
  /* ── مجموعاتُ «أدوات الجدول» مطويّةً (المالك 2026-11-14): ثلاثةُ أزرار، ويُفتح تحتها صفُّ المجموعة المختارة وحدها.
     تُفتح تلقائياً مجموعةُ الأداة الحالية (فلا تختفي الأداة التي يعمل عليها)، ويفتح المستخدمُ غيرَها بنقرة دون أن يتبدّل المحتوى. */
  const activeToolGroup: ToolGroup = toolGroupOf(tab, fromPlanning);
  const [openToolGroup, setOpenToolGroup] = useState<ToolGroup>(activeToolGroup);
  useEffect(() => { setOpenToolGroup(activeToolGroup); }, [activeToolGroup]);
  const importPreviewOpen = tab === "import" && importKind === "authority-pdf" && Array.isArray(xlsxPreview?.rows) && !xlsxDraft;
  /* M1: استيراد PDF يأخذ الصفحة كلها — من أول قراءة الملف حتى المعاينة والنشر — لا ورقةً
     بعرض 880px تُمرَّر أفقياً. تبقى ورقةً عادية لبقية التبويبات. */
  const importFullPage = tab === "import" && !publishReceipt && (importPreviewOpen || (importKind === "authority-pdf" && (Boolean(readProgress) || Boolean(xlsxPreview))));

  const rotatedPdfGuidance = Boolean(error && /دوّر صفحات الجدول للوضع الأفقي/.test(error));
  const pdfReadinessSummary = useMemo(() => {
    if (importKind !== "authority-pdf" || !Array.isArray(xlsxPreview?.rows)) return null;
    const rows = xlsxPreview.rows as ImportRow[];
    const hasDays = (row: ImportRow) => Boolean(row.fsunday || row.fmonday || row.ftuesday || row.fwednesday || row.fthursday);
    const minutes = (value: string) => { const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/); return match ? Number(match[1]) * 60 + Number(match[2]) : -1; };
    const rowReady = (row: ImportRow) => {
      const start = minutes(row.fstarttime), end = minutes(row.fendtime);
      return Boolean(
        Number(row.AdCourseId) &&
        authoritySectionCodeLooksPlausible(row.SCode) &&
        hasDays(row) && start >= 0 && end > start &&
        row.buildingId && (row.roomId || row.locationStatus === "PENDING_ROOM") &&
        Number(row.AdInstructorId) &&
        /* الملاحظات نفسها التي تصبغ الخلية وتمنع النشر — من الخادم ومن فحص
           التعارض الحيّ — فلا تعدّ البطاقة «جاهزاً» صفاً يقول الجدول إنه أحمر. */
        !previewRowIssues[importRowKey(row)]?.length
      );
    };
    const ready = rows.filter(rowReady).length;
    const review = Math.max(0, rows.length - ready);
    const derived = rows.reduce((sum, row) => sum + Object.values(row.importEvidence || {}).filter((proof: any) => proof?.confidence === "CONFIRMED" && proof?.derived).length, 0);
    /* Only cells the SCAN could not read justify a second pass. A room left
       deliberately unassigned is a decision, not a failure — the page is
       correct as it stands, so it is neither re-read nor uploaded anywhere.
       importEvidence is what separates the two: it records what the reader
       could not resolve, independent of what the department chose to leave
       blank. */
    const troubledPages = pagesWithUnreadCells(rows as any);
    /* «للمراجعة» counts ROWS, but a row waits on a specific number of CELLS —
       and one row may be missing three. Showing only the row count made an
       apply look like it changed nothing. Counting both lets the card say what
       is actually left: «16 صفاً · 23 خانة». */
    const reviewCells = rows.reduce((sum, row) => sum + Object.values((row as any).importEvidence || {})
      .filter((proof: any) => proof?.confidence === "UNRESOLVED" || proof?.confidence === "REVIEW_REQUIRED").length, 0);
    return { ready, review, reviewCells, derived, troubledPages };
  }, [importKind, xlsxPreview?.rows, departmentIds, roster, previewRowIssues]);

  /* What a sharper reading could still fix: pages that carry an unresolved row
     AND have not already been re-read. When the approved engine left nothing
     open, this is empty and the offer never appears — a clean import must not
     invite an extra read, and a page is never sent twice. */
  /* ONE sharper reading per import — not one per page. Once it has run, the
     offer is gone for this file: every troubled page goes in that single pass,
     and whatever it could not resolve is the reviewer's to finish by hand. A
     fresh upload starts a fresh entitlement. */
  const smartUsed = Boolean(xlsxPreview?.smartRead);
  const smartPendingPages = useMemo(() => {
    if (smartUsed) return [] as number[];
    return pdfReadinessSummary?.troubledPages || [];
  }, [smartUsed, pdfReadinessSummary?.troubledPages]);

  const exportTerm = async (format: "xlsx" | "json" = "xlsx") => {
    const query = new URLSearchParams();
    if (collegeId) query.set("collegeId", String(collegeId));
    if (sectionId) query.set("sectionId", String(sectionId));
    if (termId) query.set("termId", String(termId));
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/schedules/export?${query}`);
      if (!response.ok) {
        let msg = "تعذر تصدير بيانات الجدول";
        try { const d = await response.json(); if (d.error) msg = d.error; } catch {}
        throw new Error(msg);
      }
      const data = await response.json();
      if (format === "xlsx") {
        const XLSX = await import("xlsx");
        const headers = ["رمز المقرر", "المقرر الدراسي", "الشعبة", "أستاذ المقرر", "الرقم المدني", "الأيام", "الوقت", "المبنى", "القاعة"];
        /* رقم المقرر في الملف سبع خانات كما تطبعه الهيئة (courseNumber)، لا الرمز المخزَّن. */
        const rows = (data.rows || []).map((r: any) => [
          r.courseNumber || r.courseCode || "",
          r.courseName || "",
          r.section || "",
          r.instructorName || "",
          r.instructorCivil || "",
          Array.isArray(r.days) ? r.days.join(" - ") : (r.days || ""),
          (r.start && r.end) ? formatScheduleTimeRange(r.start, r.end) : "",
          r.building || "",
          r.hall || "",
        ]);
        const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        (sheet as any)["!cols"] = [{ wch: 12 }, { wch: 30 }, { wch: 8 }, { wch: 22 }, { wch: 15 }, { wch: 22 }, { wch: 14 }, { wch: 9 }, { wch: 9 }];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, sheet, "الجدول الدراسي");
        /* فصل الملف مكتوبٌ فيه، فيُقرأ تلقائياً عند إعادة رفعه ولا يُسأل عنه. */
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["الفصل", data.scope?.term || ""]]), "معلومات الملف");
        const fileName = `جدول_${data.scope?.section || "القسم"}_${data.scope?.term || "الفصل"}.xlsx`.replace(/[\\/*?:"<>|]/g, "_");
        XLSX.writeFile(wb, fileName);
      } else {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.setAttribute("download", `schedule-${termId || "term"}.json`);
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => {
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        }, 1000);
      }
    } catch (e: any) {
      setError(e.message || "تعذر تصدير الجدول");
    } finally {
      setBusy(false);
    }
  };

  /**
   * The empty form, ready to hand to whoever fills timetables.
   *
   * One sheet with the exact columns the importer matches on, two example
   * rows written the way a person would write them, and a second sheet that
   * says the rules out loud. Generated on the user's machine — no download
   * from anywhere, no stale copy on a server.
   */
  const downloadTemplate = async () => {
    const XLSX = await import("xlsx");
    /* Reversed on purpose: with Arabic headers the sheet is read right to left,
       so the hall must be the FIRST column for the row to arrive in the order a
       person fills it in — course last is how the printed timetable reads too.
       The importer matches by header name, so order is presentation only. */
    const headers = ["القاعة", "المبنى", "الوقت", "الأيام", "الرقم المدني", "أستاذ المقرر", "الشعبة", "المقرر الدراسي", "رمز المقرر"];
    /* Placeholders, not people. Numbered names cannot be mistaken for a real
       instructor, and the civil id starts with 3 — a century Kuwait has not
       issued — so a sample row left in by accident fails validation instead of
       importing as somebody. */
    /* رقم المقرر سبع خانات (كلية 2 + قسم 2 + مقرر 3) كما يكتبه التصدير، لا الخانات الثلاث المخزَّنة. */
    const sample = [
      ["F10", "B9", "08:00-08:50", "الأحد - الثلاثاء", "300123100006", "اسم دكتور 1", "501", "اسم المقرر الأول", "0109101"],
      ["F12", "B9", "11:00-12:20", "الاثنين - الأربعاء", "", "اسم دكتور 2", "502", "اسم المقرر الثاني", "0109102"],
    ];
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...sample]);
    (sheet as any)["!cols"] = [{ wch: 9 }, { wch: 9 }, { wch: 13 }, { wch: 22 }, { wch: 15 }, { wch: 22 }, { wch: 8 }, { wch: 30 }, { wch: 12 }];
    const guide = XLSX.utils.aoa_to_sheet([
      ["كيف يفهم الاستيراد ملفك"],
      [""],
      ["المطابقة", "كل صف يُطابَق برقم المقرر (سبع خانات كما في ملف التصدير) داخل قسمك، والأستاذ بالرقم المدني أو بالاسم كما هو مسجل."],
      ["الأيام", "اكتب أسماء الأيام كما تنطقها: الأحد - الثلاثاء - الخميس. أي فاصل يصلح."],
      ["الوقت", "من-إلى بصيغة 24 ساعة: 08:00-09:20."],
      ["الصفوف الناقصة", "صف برمز غير معروف أو أستاذ غير معروف يظهر لك كملاحظة قبل أي حفظ — لا يُكتب شيء خفية."],
      ["ماذا يحدث بعد الرفع", "يُعرض الملف أولاً كحصيلة: كم صفاً فُهم وما المشاكل. بعد المراجعة يمكنك النشر مباشرة من أدوات الجدول. تقرير تغييرات نسخة PDF يوجد في مركز الاستعلامات والتقارير."],
    ]);
    (guide as any)["!cols"] = [{ wch: 16 }, { wch: 90 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "الجدول");
    XLSX.utils.book_append_sheet(wb, guide, "طريقة الاستخدام");
    XLSX.writeFile(wb, "نموذج-استيراد-الجدول.xlsx");
  };

  /** An Excel upload: parsed here, judged by the importer, saved as a draft. */
  /** صفوفٌ بشكل النموذج (من ملفٍ أو من «نزّل الشعب») تُعرض في شاشة المراجعة نفسها. */
  const previewWorksheetRows = async (rows: any[], fileName: string, editable = false, planning?: { existing: number; added: number; pending: number; existingKeys?: string[] }) => {
    setError(null); setXlsxPreview(null); setXlsxDraft(""); setImportKind("worksheet");
    setImportSectionId(0); setPdfScopeFix(null);
    /* ملف إكسل لفصلٍ فيه جدول: يُعرض فرقُه عن الجدول الحالي أولاً (تجربة بلا حفظ)؛ «نزّل الشعب» له حصيلتُه. */
    setDryOffer(null); setDryApplied(null); setDryRunActive(!planning && Boolean(termRows?.length));
    setSmartProposal(null); setSmartPicked(new Set()); setSmartFile(null); setPublishReceipt(null);
    setBusy(true);
    try {
      if (!rows.length) throw new Error("الورقة الأولى فارغة.");
      const response = await fetch("/api/intelligence/import-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, termId, rows }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذرت قراءة الملف");
      /* أصل كل صف (موعدٌ حالي أم شعبةٌ جديدة) يُوسم هنا؛ فالعدّادات والحصيلة تُحسب من الصفوف النهائية بعد حذف المراجع وتعديله، لا من لقطة الخادم. */
      const existingKeys = new Set(planning?.existingKeys || []);
      const sameOrder = Array.isArray(data.rows) && data.rows.length === rows.length;
      const tagged = Array.isArray(data.rows) ? data.rows.map((row: any, at: number) => {
        const origin = planning ? ((sameOrder ? at < planning.existing : existingKeys.has(`${Number(row.AdCourseId)}|${String(row.SCode)}`)) ? "existing" : "new") : undefined;
        /* موعدٌ حالي بلا قاعة (قرار القسم السابق «بانتظار التثبيت») يبقى كما هو. أما الشعبة المقترحة فلا تُجعل معلّقةً تلقائياً: القاعة إلزامية، و«بانتظار التثبيت» قرارٌ صريح يختاره القسم بنفسه من منتقي القاعة. */
        const keepPending = editable && origin === "existing" && !row.roomId && row.buildingId && row.locationStatus !== "PENDING_ROOM";
        return { ...row, ...(keepPending ? { locationStatus: "PENDING_ROOM" } : {}), ...(origin ? { planningOrigin: origin } : {}) };
      }) : data.rows;
      setXlsxPreview({ ...data, rows: tagged, fileName, editable, ...(editable ? { issues: [] } : {}), ...(planning ? { planning: { existing: planning.existing, added: planning.added, pending: planning.pending } } : {}) });
      /* منتقي المقرر في الجدول يحتاج مقررات القسم (يحمّلها مسار PDF وحده). */
      if (editable && !deptCourses.length) {
        try {
          const all = await (await fetch("/api/courses")).json();
          if (Array.isArray(all)) setDeptCourses(all.filter((c: any) => Number(c.AdCollegeId) === collegeId && Number(c.AdSectionId) === sectionId));
        } catch { /* المنتقي يعرض ما تيسّر */ }
      }
    } catch (e: any) {
      setError(e.message || "تعذرت قراءة الملف");
    } finally {
      setBusy(false);
    }
  };
  /** An Excel upload: parsed here, judged by the importer, saved as a draft. */
  const readExcel = async (file: File) => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      await previewWorksheetRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }) as any[], file.name);
    } catch (e: any) {
      setError(e.message || "تعذرت قراءة الملف");
    }
  };
  /* The deterministic reader above stays the default and runs first. A second,
     sharper reading is available only on request: nothing reaches Gemini
     without this call, and civil IDs are stripped server-side before it. */
  const readSmart = async (file: File, troubledPages: number[] = []) => {
    if (smartBusy) return;
    // The visual gate is first; this is the one that actually spends nothing.
    if (xlsxPreview?.smartRead) return;
    // Spend the entitlement on launch, not on outcome: nothing that happens
    // next can bring the offer back.
    setXlsxPreview((prev: any) => prev ? { ...prev, smartRead: true } : prev);
    setError(null); setBusy(true); setSmartBusy(true);
    const keptRows=(Array.isArray(xlsxPreview?.rows)?xlsxPreview.rows:[]) as ImportRow[];
    setReadProgress({ pct: 20, message: troubledPages.length
      ? `قراءة أدق للصفحات ${troubledPages.join("، ")}`
      : "قراءة أدق للصفحات المتعثرة" });
    try {
      const query=new URLSearchParams({collegeId:String(collegeId),sectionId:String(activeImportSectionId),termId:String(termId),mime:file.type||"application/octet-stream"});
      if(troubledPages.length)query.set("pages",troubledPages.join(","));
      /* Naming the rows that still have blanks makes the answer small, and a
         small answer is a fast one — the model transcribes a few cells instead
         of re-emitting rows nobody asked it to touch. */
      /* No steering hints travel with the request. Naming "the rows that
         matter" used section numbers the approved reader had misread on exactly
         those rows, and reading quality collapsed chasing them. The model reads
         each troubled page whole, exactly as in its best runs; choosing what to
         use is OUR layer's job. */
      const response=await fetch(`/api/intelligence/smart-import?${query}`,{
        method:"POST",
        headers:{"Content-Type":file.type||"application/octet-stream","x-file-name":encodeURIComponent(file.name)},
        body:await file.arrayBuffer(),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"تعذرت القراءة الأدق");
      const fresh=(Array.isArray(data.rows)?data.rows:[]) as ImportRow[];
      if(!fresh.length)throw new Error("لم تُستخرج صفوف من الصفحات المطلوبة في القراءة الأدق.");
      /* The approved engine's reading is the record. The sharper pass may only
         FILL cells that came back empty — it never replaces a row, a page, or a
         cell that was already read. Without a page list we fill nothing rather
         than risk overwriting a good table. */
      const readPages=(Array.isArray(data.pagesRead)?data.pagesRead:[]).map((page:any)=>Number(page)).filter(Boolean);
      const pages=readPages.length?readPages:troubledPages;
      const raw=proposeSmartFills(keptRows,fresh,pages);
      /* Last line of defence. Binding a placeholder is blocked server-side, but
         a stale deployment or a registry row literally named «هيئة تدريسية»
         would still surface one here — and a generic label must never be
         offered as if it were a person or a place. */
      const named=(fill:SmartFill)=>{
        if(fill.field==="AdInstructorId")return instructors.find((person:any)=>Number(person.AdInstructorId)===Number(fill.value))?.AdInstructorName||"";
        if(fill.field==="AdCourseId")return deptCourses.find((course:any)=>Number(course.AdCourseId)===Number(fill.value))?.CourseName||"";
        return fill.value;
      };
      const proposal={...raw,fills:raw.fills.filter(fill=>!isPlaceholderValue(named(fill)))};
      if(!proposal.fills.length){
        setError("القراءة الأدق لم تضف جديداً هذه المرة — ما تبقّى من خانات يحتاج تعبئة يدوية. جدولك لم يتغيّر.");
        // The page was looked at, so it is not offered again for nothing.
        // The entitlement is spent by USE, not by outcome: a pass that found
        // nothing still consumed its read.
        setXlsxPreview((prev:any)=>prev?{...prev,smartRead:true,smartPages:[...new Set([...(Array.isArray(prev?.smartPages)?prev.smartPages:[]),...pages])]}:prev);
        return;
      }
      // Nothing is written yet: the reviewer sees every proposed cell first.
      setSmartProposal({fills:proposal.fills,pages,conflicts:proposal.conflicts,notes:proposal.notes,token:smartToken(file)});
      setSmartPicked(new Set(proposal.fills.map(fill=>`${fill.rowIndex}:${fill.field}`)));
    } catch (e:any) {
      setError(e.message||"تعذرت القراءة الأدق");
    } finally {
      setBusy(false); setSmartBusy(false); setReadProgress(null);
    }
  };
  /** Approving writes exactly the ticked cells and nothing else. */
  const applySmartProposal = () => {
    if (!smartProposal) return;
    // Never write cells read from a file that is no longer the one on screen.
    if (smartProposal.token !== smartToken(smartFile)) { setSmartProposal(null); setSmartPicked(new Set()); return; }
    const chosen = smartProposal.fills.filter(fill => smartPicked.has(fillKey(fill)));
    if (!chosen.length) return;
    setXlsxPreview((prev: any) => {
      if (!prev) return prev;
      const rows = assignAuthoritySections(applySmartFills(prev.rows || [], chosen) as ImportRow[]);
      /* القراءة الأدق قراءةٌ للمستند، فتدخل خط الأساس — لكن في صفوفه الأصلية
         وحدها. استبدال الأساس بالصفوف الحالية كان يمحو منه ما حذفه المراجع أو
         عدّله قبلها، فيختفي الأحمر والذهبي من تقرير التغييرات. */
      const priorBaseline: any[] = Array.isArray(prev.baselineRows) ? prev.baselineRows : [];
      const baselineFills = chosen.flatMap(fill => {
        const target: any = (prev.rows || [])[fill.rowIndex];
        const at = target ? priorBaseline.findIndex(row => Number(row?.sourceOrder) === Number(target.sourceOrder)) : -1;
        return at >= 0 ? [{ ...fill, rowIndex: at }] : [];
      });
      const baselineRows = priorBaseline.length
        ? assignAuthoritySections(applySmartFills(priorBaseline, baselineFills) as ImportRow[]).map((row: any) => ({ ...row }))
        : rows.map((row: any) => ({ ...row }));
      return {
        ...prev,
        rows,
        baselineRows,
        // Conflicts are diagnostics, not import notes: they must not leak into
        // the preview's issue list either.
        issues: Array.isArray(prev.issues) ? prev.issues : [],
        count: rows.length,
        smartRead: true,
        smartFilled: Number(prev.smartFilled || 0) + chosen.length,
        smartPages: [...new Set([...(Array.isArray(prev.smartPages) ? prev.smartPages : []), ...smartProposal.pages])],
      };
    });
    setSmartProposal(null);
    setSmartPicked(new Set());
  };
  /** Declining leaves the approved reading exactly as it was. */
  const dismissSmartProposal = () => {
    setXlsxPreview((prev: any) => prev
      ? { ...prev, smartRead: true, smartPages: [...new Set([...(Array.isArray(prev.smartPages) ? prev.smartPages : []), ...(smartProposal?.pages || [])])] }
      : prev);
    setSmartProposal(null);
    setSmartPicked(new Set());
  };
  const readPdf = async (file: File, targetSectionId = sectionId, dry = Boolean(termRows?.length) && targetSectionId === sectionId, freshCourses = false) => {
    setError(null); setPdfScopeFix(null); setTermMismatch(null); setXlsxPreview(null); setXlsxDraft(""); setImportKind("authority-pdf"); setBusy(true); setReviewedImportPages([]);
    setDryOffer(null); setDryRunActive(false); setDryApplied(null);
    setSmartProposal(null); setSmartPicked(new Set()); setSmartFile(file);
    setReadProgress({ pct: 4, message: "يجهّز الملف للقراءة", seen: [] });
    try {
      const query=new URLSearchParams({collegeId:String(collegeId),sectionId:String(targetSectionId),termId:String(termId),...(dry?{dryRun:"1"}:{})});
      const payload=await file.arrayBuffer();
      /* A request that never reached the server, or a stream that broke before
         its result, is named for what it was (see importStreamFailure) instead
         of the one generic sentence that used to cover them all. */
      const response=await fetch(`/api/intelligence/pdf-import?${query}`,{
        method:"POST",
        headers:{"Content-Type":"application/octet-stream","Accept":"application/x-ndjson","x-file-name":encodeURIComponent(file.name)},
        body:payload,
      }).catch(()=>{throw new Error(interruptedImportMessage(0));});
      /* Reading a scan takes over a minute. The server streams one JSON object
         per line while it works, and the result on the last line, so the bar
         advances page by page instead of the button simply freezing. */
      const reader=response.body?.getReader();
      const decoder=new TextDecoder();
      let buffer="",data:any=null,failure:any=null;
      if(reader)for(;;){
        const {value,done}=await reader.read().catch(()=>({value:undefined,done:true}));
        if(done)break;
        buffer+=decoder.decode(value,{stream:true});
        let cut=buffer.indexOf("\n");
        while(cut>=0){
          const line=buffer.slice(0,cut).trim(); buffer=buffer.slice(cut+1); cut=buffer.indexOf("\n");
          if(!line)continue;
          let event:any; try{event=JSON.parse(line);}catch{continue;}
          if(event.type==="progress"){
            const total=Math.max(Number(event.pages)||0,1),page=Math.max(0,Number(event.page)||0);
            const phase=String(event.phase||"");
            /* Parallel OCR pages finish out of numeric order, so progress must
               represent completed work, not the physical page number. Reserve
               a small final slice for safe rescue/matching to avoid 100% while
               the server is still validating identities. */
            const pct=phase==="match"?97:phase==="rescue"
              ?Math.min(95,84+Math.round((page/total)*11))
              :phase==="read"?Math.min(84,16+Math.round((page/total)*68))
              :phase==="orient"?15
              :phase==="render"?Math.min(14,4+Math.round((page/total)*10)):4;
            const fallback=phase==="rescue"?"تدقيق دقيق للصفحات المحتاجة":phase==="match"?"مطابقة البيانات مع السجل الرسمي":phase==="render"?"تجهيز صفحات PDF للقراءة":"قراءة الجدول";
            /* A page the first reading could not read is named at once, not
               only when the whole file is refused minutes later. */
            setReadProgress(prev=>({pct,message:String(event.message||fallback),notice:event.notice?String(event.notice):undefined,seen:noteImportPhase(prev?.seen??[],phase)}));
          }
          else if(event.type==="done")data=event.result;
          else if(event.type==="error")failure=event;
        }
      }
      const offerScopeFix=(problem:any)=>{
        if(problem?.code!=="PDF_DEPARTMENT_MISMATCH"||!problem?.canBootstrapSection)return false;
        setPdfScopeFix({...problem,file,targetSectionId});
        setError(null);
        return true;
      };
      const offerTermMismatch=(problem:any)=>{
        if(problem?.code!=="PDF_TERM_MISMATCH"||!problem?.acceptedTerm)return false;
        setTermMismatch({source:String(problem.sourceTerm||""),accepted:String(problem.acceptedTerm),target:String(problem.targetTerm||"")});
        setError(null);
        return true;
      };
      /* فصلٌ فيه جدول: لا طريقٌ مسدود — عرضُ «تجربة بلا حفظ» على الملف نفسه. */
      const offerDryRun=(problem:any)=>{
        if(problem?.code!=="PDF_TARGET_TERM_OCCUPIED"||dry)return false;
        setDryOffer({file,targetSectionId});setError(null);return true;
      };
      if(failure){if(offerScopeFix(failure)||offerTermMismatch(failure)||offerDryRun(failure))return;throw new Error(String(failure?.error||failure||"تعذرت قراءة PDF"));}
      if(!data){const rest=buffer.trim();if(rest){try{const tail=JSON.parse(rest);data=tail.result||tail;}catch{/* no trailing json */}}}
      /* A refusal (an occupied term, a permission wall) arrives as one plain
         JSON object with no newline. Structured department mismatch stays on
         screen as an actionable recovery instead of a dead-end sentence. */
      if(data&&(data as any).error&&!(data as any).rows){if(offerScopeFix(data)||offerTermMismatch(data)||offerDryRun(data))return;throw new Error((data as any).error);}
      if(!data)throw new Error(interruptedImportMessage(response.status));
      const departmentKey=String(data.headerDepartment?.code||"");
      const heldLinks=gapLinks.current.file===file?gapLinks.current.links:{};
      const linkedLines=new Set<number>();
      const linkedRows=(Array.isArray(data.rows)?data.rows:[]).map((row:any,index:number)=>{
        const linked=heldLinks[gapKeyOf(row,departmentKey)];
        if(!linked)return row;
        linkedLines.add(index+1);
        const picked=Array.isArray(data.catalogueGaps?.choices)?data.catalogueGaps.choices.flatMap((item:any)=>item.candidates).find((item:any)=>item.AdCourseId===linked):null;
        return{...row,AdCourseId:linked,AdCourseName:String(picked?.name||""),importEvidence:{...(row.importEvidence||{}),course:{confidence:"CONFIRMED",score:100,source:"MANUAL",method:"USER_EDIT",derived:false,reason:"ثُبّتت هذه القيمة يدويًا في المعاينة."}}};
      });
      const linkedCodes=new Set(Object.keys(heldLinks));
      if(data.catalogueGaps)data.catalogueGaps={...data.catalogueGaps,choices:(data.catalogueGaps.choices||[]).filter((item:any)=>!linkedCodes.has(item.code))};
      const scannedRows=assignAuthoritySections(linkedRows);
      if(linkedLines.size&&Array.isArray(data.blockingIssues))data.blockingIssues=withoutLinkedRowIssues(data.blockingIssues,linkedLines);
      setDryRunActive(Boolean(data.dryRun));
      setImportSectionId(targetSectionId);
      setPdfScopeFix(null);
      setXlsxPreview({
        ...data,
        rows:scannedRows,
        baselineRows:scannedRows.map((row:any)=>({...row})),
        valid:Boolean(data.ready),count:Number(scannedRows.length),fileName:file.name,importLayout:"authority-pdf",
        /* ما يرفضه الخادم عند الحفظ يُرى من أول قراءة، على صفه، ويمنع زر
           النشر — لا «جاهز» أخضر ثم رفضٌ بعد الضغط. يُمحى مع أي تعديل كعادته،
           ويعيد الخادم فحصه عند الحفظ. */
        saveIssues:Array.isArray(data.blockingIssues)?data.blockingIssues.map((item:any)=>String(item||"").trim()).filter(Boolean):undefined,
        sourceBranchCode:String(data.headerBranch?.code||""),
        sourceBranchName:String(data.headerBranch?.name||""),
      });
      /* أُنشئ مقرر أو قسم: ما في هذا النداء من deptCourses قديم، فيُقرأ الكتالوج صراحةً. */
      if(freshCourses||!deptCourses.length){
        try{
          const all=await (await fetch("/api/courses")).json();
          if(Array.isArray(all))setDeptCourses(all.filter((c:any)=>Number(c.AdCollegeId)===collegeId&&Number(c.AdSectionId)===targetSectionId));
        }catch{/* the picker simply lists nothing until a retry */}
      }
    }catch(e:any){setError(e.message||"تعذرت قراءة PDF");}finally{setBusy(false);setReadProgress(null);}
  };

  const confirmCatalogueGaps = async (decisions: GapDecisions) => {
    if(!smartFile)return;
    setBusy(true);setError(null);
    try{
      if(decisions.create.length){
        const response=await fetch("/api/intelligence/pdf-import/create-courses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({gapsReceipt:xlsxPreview?.gapsReceipt,codes:decisions.create})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||"تعذرت إضافة المقررات");
      }
      gapLinks.current={file:smartFile,links:{...(gapLinks.current.file===smartFile?gapLinks.current.links:{}),...decisions.link}};
      await readPdf(smartFile,activeImportSectionId,dryRunActive,true);
    }catch(e:any){setError(e?.message||"تعذرت إضافة المقررات");}
    finally{setBusy(false);}
  };

  const resolvePdfDepartment = async () => {
    const fix=pdfScopeFix;if(!fix?.file)return;
    setBusy(true);setError(null);
    try{
      const query=new URLSearchParams({collegeId:String(collegeId),termId:String(termId)});
      const response=await fetch(`/api/intelligence/pdf-import/bootstrap-section?${query}`,{
        method:"POST",headers:{"Content-Type":"application/octet-stream","x-file-name":encodeURIComponent(fix.file.name)},body:await fix.file.arrayBuffer(),
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"تعذرت إضافة القسم من ملف PDF");
      const nextSectionId=Number(data?.section?.AdSectionId||0);
      if(!nextSectionId)throw new Error("تمت معالجة القسم لكن لم يصل رقم القسم الجديد.");
      setImportSectionId(nextSectionId);
      onSectionChange?.(nextSectionId);
      setPdfScopeFix(null);
      await readPdf(fix.file,nextSectionId,undefined,true);
    }catch(e:any){setError(e?.message||"تعذرت معالجة قسم ملف PDF");}
    finally{setBusy(false);}
  };

  const publishImportedDraft=async(id:string,replaceFilled=false)=>{
    const response=await fetch(`/api/intelligence/drafts/${encodeURIComponent(id)}/publish`,{method:"POST",headers:{"x-schedule-confirm":replaceFilled?"publish,replace-filled":"publish"}});
    const data=await response.json();
    if(!response.ok){
      /* ── الرفض يجب أن يُرى على الصف الذي سبّبه ──────────────────────────
       * كان رفض النشر يُرمى كنص واحد في أعلى النافذة، والجدول تحته كما هو:
       * لا خلية حمراء ولا إشارة. فمن ضغط «نشر» ثلاث مرات لم يكن مخطئاً —
       * الشاشة لم تقل له أين المشكلة أصلاً. الخادم يسمّي الصفوف في ردّه،
       * فتُنقل أسماؤها إلى الجدول ليصبغ الخلايا كما يفعل مع رفض الحفظ. */
      const serverIssues=Array.isArray(data.issues)
        ? [...new Set(data.issues.map((item:any)=>String(item||"").trim()).filter(Boolean))] as string[]
        : [];
      const rowIssues=data&&typeof data.rowIssues==="object"&&data.rowIssues?data.rowIssues as Record<string,string[]>:{};
      if(serverIssues.length||Object.keys(rowIssues).length){
        setXlsxPreview((prev:any)=>{
          if(!prev)return prev;
          const rows=Array.isArray(prev.rows)?prev.rows as ImportRow[]:[];
          /* الخادم يعرف الصف برقمه؛ الجدول يعرفه بهويته. تُترجم هنا مرة واحدة
             إلى الصيغة نفسها التي يفهمها ترقيم «السطر N». */
          const byId=Object.entries(rowIssues).flatMap(([id,notes])=>{
            const index=rows.findIndex(row=>Number((row as any).id)===Number(id));
            if(index<0)return [] as string[];
            return (Array.isArray(notes)?notes:[]).map(note=>`السطر ${index+1}: ${String(note||"").trim()}`);
          });
          const merged=[...new Set([...serverIssues,...byId])];
          return {...prev,saveIssues:merged,valid:false};
        });
      }
      throw new Error(data.error||data.issues?.[0]||"تعذر نشر الجدول");
    }
    /* ── قل للناس أين ذهب ما نشروه ────────────────────────────────────────
     * المستند المعتمد واحد ويحوي مواقع الفرع، والنشر يضع كل صف في قسمه في
     * موقعه — وهذا هو الصواب. لكن الشاشة كانت تصمت عنه، فمن استورد جدول
     * الإسلامية من الرئيسي بحث عن صفوف الجهراء في جدول الرئيسي ولم يجدها،
     * فبدا أن الاستيراد ابتلعها. الصمت هو العيب، لا التوزيع: النتيجة تُقال
     * الآن باسم كل موقع وعدد ما نُشر فيه. */
    const scopes=Array.isArray(data?.scopes)?data.scopes.filter((scope:any)=>scope&&scope.siteLabel):[];
    setPlantedCourses(Array.isArray(data?.plantedCourses)?data.plantedCourses.map((item:any)=>String(item||"")).filter(Boolean):[]);
    setXlsxDraft(`published:${id}`);onChanged();
    if(replaceFilled)setDryApplied({count:Number(data?.count||0),undoVersions:Array.isArray(data?.undoVersions)?data.undoVersions.map(String):[]});
    return scopes as Array<{siteLabel:string;count:number}>;
  };

  const saveExcelDraft = async (publishNow=false, replaceFilled=false) => {
    /* الفحص لم ينته: لا كتابة، ولو وصل الضغط من أي طريق. */
    if (!publishGateSatisfied) return;
    if (!importReady) {
      setError("أكمل ملاحظات المعاينة أولًا.");
      window.setTimeout(() => document.querySelector(".transfer-preview .import-preview-table-wrap, .transfer-preview .import-issues-fold, .transfer-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }), 40);
      return;
    }
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/intelligence/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(replaceFilled ? { "x-schedule-confirm": "replace-filled" } : {}) },
        body: JSON.stringify({
          collegeId, sectionId:activeImportSectionId, termId,
          source: "import",
          name: xlsxPreview.planning ? "نزّل الشعب (من تخطيط الشعب)" : `${importKind==="authority-pdf"?"نسخة PDF المعتمدة":"استيراد النموذج"} — ${xlsxPreview.fileName || ""}`.trim(),
          rows: xlsxPreview.rows,
          baselineRows:importKind==="authority-pdf"&&Array.isArray(xlsxPreview.baselineRows)?withoutImportEvidence(xlsxPreview.baselineRows):undefined,
          importLayout:importKind,
          sourceFileName:xlsxPreview.fileName,
          sourceBranchCode:importKind==="authority-pdf"?xlsxPreview.sourceBranchCode:undefined,
          sourceBranchName:importKind==="authority-pdf"?xlsxPreview.sourceBranchName:undefined,
          importReceipt:importKind==="authority-pdf"?xlsxPreview.importReceipt:undefined,
          /* The server checks these against the pages its receipt says need «راجعت الصفحة». */
          reviewedPages:importKind==="authority-pdf"?reviewedImportPages:undefined,
          previewIssues: importBlockingIssues,
          ...(replaceFilled ? { replaceFilled: true } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        /* The server re-validates every row (times inside the schedule day, the
           source-preserved PDF section, and a course/instructor that truly belongs
           to this department). When it refuses, it names the offending rows in `issues`.
           Surfacing them turns a blank "أكمل الحقول المطلوبة" — a message with
           nothing visibly wrong after the reviewer has cleared the preview — into
           an actionable list, so the reader can see exactly what still blocks the
           save instead of chasing a phantom error. */
        const serverIssues = Array.isArray(data.issues)
          ? [...new Set(data.issues.map((item: any) => String(item || "").trim()).filter(Boolean))]
          : [];
        if (serverIssues.length) {
          setXlsxPreview((prev: any) => prev ? { ...prev, issues: [...new Set([...(Array.isArray(prev.issues) ? prev.issues : []), ...serverIssues])], saveIssues: serverIssues, valid: false } : prev);
        }
        throw new Error(data.error || "تعذر حفظ المسودة");
      }
      const id=String(data.id||"");
      /* The draft is a step on the way to publishing, never a destination. If
         publishing fails the screen must keep the review — and its buttons —
         instead of announcing a saved draft the reader would read as done. */
      if(publishNow&&id&&replaceFilled){
        /* «طبّق» من التجربة: تبقى بطاقة الفرق على الشاشة ومعها «تراجع». */
        await publishImportedDraft(id,true);
      } else if(publishNow&&id){
        const scopes=await publishImportedDraft(id);
        /* لا عودة إلى النافذة الصغيرة ولا إلى جدول المعاينة: حصيلة النشر تحلّ
           محلّ الشاشة كلها، ومنها يُغلق. */
        const total=scopes.reduce((sum,scope)=>sum+Number(scope?.count||0),0)||Number(xlsxPreview?.count||0);
        setPublishReceipt({count:total,scopes});
        /* حصيلة «نزّل الشعب» تُعرَف بشعبها الجديدة ومواعيدها الباقية، لا بعنوان «نُشر الجدول». */
        if(xlsxPreview?.planning)setPublishReceipt(prev=>prev?{...prev,planning:planningMeta}:prev);
      } else {
        setXlsxDraft(id||"تم");
      }
    } catch (e: any) {
      setError(e.message || "تعذر حفظ المسودة");
      /* والرسالة لا تنفع إن كانت خارج الشاشة. */
      window.setTimeout(() => document.querySelector(".transfer-commit-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    } finally {
      setBusy(false);
    }
  };

  /** الفصل الذي يذكره الملف: JSON من scope.term، وإكسل من ورقة «معلومات الملف» ثم من اسمه. */
  const declaredTermOf = async (file: File): Promise<string> => {
    try {
      if (/\.xlsx?$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const info = wb.Sheets["معلومات الملف"];
        const cell = info ? XLSX.utils.sheet_to_json(info, { header: 1, defval: "" }) as any[][] : [];
        const found = cell.find(row => String(row?.[0] || "").trim() === "الفصل");
        if (found && parseTermName(String(found[1] || ""))) return String(found[1]);
        return file.name;
      }
      const data = JSON.parse(await file.text());
      return String(data?.scope?.term || "");
    } catch { return ""; }
  };
  const readFile = async (file: File, declaredName?: string) => {
    /* A new file starts a new review. Anything the sharper reading proposed for
       the previous file would otherwise still be on screen, offering cells that
       belong to a table that is no longer here. */
    setImportSectionId(0); setPdfScopeFix(null); setTermMismatch(null);
    setSmartProposal(null); setSmartPicked(new Set()); setSmartFile(null); setPublishReceipt(null);
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") { await readPdf(file); return; }
    /* كل ما يُرفع يمرّ بقاعدة الفصل نفسها (الفصل السابق/القريب فقط). الفصل يُقرأ من الملف إن ذكره، وإلا يُسأل عنه المستخدم. */
    const sourceName = declaredName ?? await declaredTermOf(file);
    const target = String(terms.find(term => Number(term.AdTermId) === Number(termId))?.AdTermName || "");
    if (acceptedPdfSourceLabel(target)) {
      const header = parseTermName(sourceName);
      if (!header) { setSourceTermAsk({ file, choice: "" }); return; }
      if (!pdfTermAccepted(header, target)) {
        setTermMismatch({ source: sourceName, accepted: acceptedPdfSourceLabel(target), target });
        setError(null); setSourceTermAsk(null);
        return;
      }
    }
    setSourceTermAsk(null);
    if (/\.xlsx?$/i.test(file.name)) { await readExcel(file); return; }
    setError(null); setPreview(null); setPayload(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const rows = Array.isArray(data?.rows) ? data.rows : Array.isArray(data) ? data : null;
      if (!rows) throw new Error("الملف لا يطابق صيغة تصدير الجدول.");
      setPayload(rows);
      await run(rows, false);
    } catch (e: any) {
      setError(e.message || "تعذر قراءة الملف");
    }
  };

  const run = async (rows: any[], commit: boolean) => {
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/schedules/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, sectionId, termId, rows, commit })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر الاستيراد");
      setPreview(data);
      if (commit) { onChanged(); }
    } catch (e: any) {
      setError(e.message || "تعذر الاستيراد");
    } finally {
      setBusy(false);
    }
  };

  const loadReplacementHistory = async () => {
    if (!scopeReady) return;
    try {
      const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
      const response = await fetch(`/api/schedules/replace-instructor/history?${q}`);
      if (response.ok) setReplacementHistory(await response.json());
    } catch {}
  };

  useEffect(() => {
    if (tab === "retire") void loadReplacementHistory();
  }, [tab, collegeId, sectionId, termId]);

  useEffect(() => {
    if (tab !== "retire" || !fromId || !scopeReady) { setReplacementCheck(null); setRetirePreview(null); return; }
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/schedules/replace-instructor", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fromInstructorId: fromId, toInstructorId: toId, collegeId, sectionId, termId, commit: false }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذر فحص التوافق");
        setReplacementCheck(data); setRetirePreview(Number(data.affected || 0)); setError(null);
      } catch (e: any) { setReplacementCheck(null); setError(e.message || "تعذر فحص التوافق"); }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [tab, fromId, toId, collegeId, sectionId, termId]);

  const undoReplacement = async (versionId: string) => {
    setBusy(true); setError(null);
    try {
      const done = await applyWithOverwriteConfirm("restore", async confirm => {
        const response = await fetch(`/api/intelligence/versions/${encodeURIComponent(versionId)}/restore`, { method: "POST", headers: { "x-schedule-confirm": confirm } });
        const data = await response.json();
        if (!response.ok) throw Object.assign(new Error(data.error || "تعذر التراجع"), { data });
        return data;
      }, options => visualConfirm(options));
      if (done === null) return;
      await loadReplacementHistory(); onChanged();
    } catch (e: any) { setError(e.message || "تعذر التراجع"); }
    finally { setBusy(false); }
  };

  const retire = async (commit: boolean) => {
    if (!fromId) { setError("اختر الأستاذ المراد استبداله."); return; }
    setBusy(true); setError(null);
    try {
      /* الاستبدالُ حفظٌ من القسم: تتالي الأستاذ البديل يفتح ورقةَ «المتابعة استثناءً» (409)، وبالموافقة يُعاد موسوماً. */
      const send = async (body: string) => {
        const response = await fetch("/api/schedules/replace-instructor", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        return { response, data: await response.json().catch(() => ({})) };
      };
      const sent = JSON.stringify({ fromInstructorId: fromId, toInstructorId: toId, collegeId, sectionId, termId, commit });
      let { response, data } = await send(sent);
      const settled = await settleRegulationException(response.status, data, sent, send);
      if (settled) ({ response, data } = settled.value);
      if (!response.ok) throw new Error(data.error || "تعذر التنفيذ");
      if (commit) {
        setRetirePreview(null); setReplacementCheck(null); setFromId(0); setToId(0); onChanged(); await loadReplacementHistory();
      } else { setRetirePreview(Number(data.affected || 0)); setReplacementCheck(data); }
    } catch (e: any) {
      setError(e.message || "تعذر التنفيذ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="transfer-backdrop no-print" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`transfer-sheet visual-minimal${importFullPage ? " is-page-wide is-full-page" : ""}`} role="dialog" aria-modal="true" aria-label="نقل الجدول">
        <header>
          <div>
            <h2>{termEnded ? "تصدير · نشر" : "أدوات الجدول"}</h2>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="إغلاق"><X /></button>
        </header>

        {/* التبويبات تختفي مع الحصيلة: الشاشة قالت ما جرى، ولا عودة إلى
            تبويبات النقل إلا بعد إغلاقها. */}
        {publishReceipt ? null : (
        <nav className={`transfer-tabs transfer-tabs--grouped${termEnded ? " is-ended" : ""}`} aria-label="أدوات الجدول">
          {/* ثلاثةُ أزرار مجموعات، والمفتوحةُ وحدها تُظهر أدواتها. الأزرارُ المطويّة تبقى في الصفحة مخفيّةً (hidden)
              حتى تجد جولةُ المرشد «نشر» وتضغطه برمجياً فتفتح مجموعتَه. الفصلُ الأرشيف: «الملفات» وحدها بلا صف مجموعات. */}
          {termEnded ? null : (
            <div className="transfer-group-switch" role="tablist" aria-label="مجموعات أدوات الجدول">
              {([
                { id: "planning", label: "التخطيط", Icon: Compass, count: 3 },
                { id: "people", label: "الأساتذة", Icon: GraduationCap, count: 4 },
                { id: "files", label: "الملفات", Icon: FolderOpen, count: termEnded || !canCheckRegistrarPdf ? 3 : 5 },
              ] as const).map(({ id, label, Icon, count }) => (
                <button key={id} type="button" role="tab" id={`transfer-group-tab-${id}`} aria-selected={openToolGroup === id} aria-controls={`transfer-group-${id}`}
                  className={`transfer-group-chip is-${id}${openToolGroup === id ? " on" : ""}${activeToolGroup === id ? " has-active" : ""}`}
                  onClick={() => setOpenToolGroup(id)}
                  data-guide-ignore="يفتح صفّ أدوات المجموعة المختارة فقط؛ لا يبدّل الأداة الحالية ولا يغيّر بياناً">
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                  <b aria-hidden="true">{count}</b>
                </button>
              ))}
            </div>
          )}
          {termEnded ? null : (
            <div className="transfer-tab-row is-planning" role="tabpanel" id="transfer-group-planning" aria-labelledby="transfer-group-tab-planning" hidden={openToolGroup !== "planning"}>
                {/* بترتيب العمل، وتحت كل اسمٍ سؤالُه: قبل بناء الجدول، ثم بعده، ثم المرجع. */}
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "planning" || (tab === "import" && fromPlanning) ? "active is-planning" : ""} onClick={() => goTab("planning")} title="تخطيط الشعب: كم شعبةً نحتاج، من الإحصائية وتاريخ القسم"><UsersRound /><span>تخطيط الشعب</span><small>كم شعبة نحتاج؟</small></button>
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "together" ? "active" : ""} onClick={() => goTab("together")} title="تُؤخذ معاً: ما نُسي، وما تعارض، وما امتلأ بعد التسجيل"><Layers /><span>تُؤخذ معاً</span><small>ما الذي نُسي؟</small></button>
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "courses" ? "active" : ""} onClick={() => goTab("courses")} title="كل المقررات: شعب كل مقرر ومقاعده ومن يحتاجه"><Library /><span>كل المقررات</span><small>وضع كل مقرر</small></button>
            </div>
          )}
          {termEnded ? null : (
            <div className="transfer-tab-row is-people" role="tabpanel" id="transfer-group-people" aria-labelledby="transfer-group-tab-people" hidden={openToolGroup !== "people"}>
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "roster" ? "active" : ""} onClick={() => goTab("roster")} title="الأساتذة: النصاب والدرجة والحالة"><GraduationCap />الأساتذة</button>
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "visiting" ? "active" : ""} onClick={() => goTab("visiting")} title="المنتدبون"><UserPlus />المنتدبون</button>
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "retire" ? "active" : ""} onClick={() => goTab("retire")} title="استبدال"><UserMinus />استبدال</button>
                <button type="button" data-guide-feature-id="schedule.tool.data" data-guide-tab="ta" className={tab === "ta" ? "active" : ""} onClick={() => goTab("ta")} title="تحويل مواعيد أعضاء هيئة التدريب إلى هيئة تدريسية أو أستاذ من القسم"><Replace />تحويل هيئة التدريب</button>
            </div>
          )}
          <div className="transfer-tab-row is-files" role="tabpanel" id="transfer-group-files" aria-labelledby="transfer-group-tab-files" hidden={!termEnded && openToolGroup !== "files"}>
              {termEnded ? null : (
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "import" && !fromPlanning ? "active" : ""} onClick={() => goTab("import")} title="استيراد"><Upload />استيراد</button>
              )}
              {termEnded || !canCheckRegistrarPdf ? null : (
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "check" ? "active" : ""} onClick={() => goTab("check")} title="افحص جدول التسجيل: يقارن ملفَّ التسجيل بجدولكم، ولا يغيّر فيه إلا أرقام الشعب لتطابق أرقامهم"><FileSearch />افحص جدول التسجيل</button>
              )}
              {termEnded || !canCheckRegistrarPdf ? null : (
                <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "whatChanged" ? "active" : ""} onClick={() => goTab("whatChanged")} title="ماذا غيّرنا؟ حصيلة تعديلات القسم في فترة"><History />ماذا غيّرنا؟</button>
              )}
              <button type="button" data-guide-feature-id="schedule.tool.data" className={tab === "export" ? "active" : ""} onClick={() => goTab("export")} title="تصدير"><Download />تصدير</button>
              <button type="button" data-guide-feature-id="schedule.tool.data" data-guide-tab="publish" className={tab === "publish" ? "active" : ""} onClick={() => goTab("publish")} title="نشر"><Link2 />نشر</button>
          </div>
        </nav>
        )}

        {publishReceipt ? (
          <div className="transfer-body">
            <div className="transfer-receipt" role="status" aria-live="polite">
              <span className="transfer-receipt-mark"><Check aria-hidden="true" /></span>
              {publishReceipt.planning ? (
                <>
                  <h3>نُزّلت الشعب</h3>
                  <p><b>{countOf(publishReceipt.planning.added, AR.section)}</b> من تخطيط الشعب صارت في الجدول، وبقيت مواعيد القسم الحالية ({countOf(publishReceipt.planning.existing, AR.appointment)}){publishReceipt.planning.removed ? <>، وأُزيل منها <b>{countOf(publishReceipt.planning.removed, AR.appointment)}</b> بحذفك لها في المراجعة</> : " كما هي"}. المجموع <b>{countOf(publishReceipt.count, AR.appointment)}</b>.</p>
                </>
              ) : (
                <>
                  <h3>نُشر الجدول</h3>
                  <p><b>{countOf(publishReceipt.count, AR.appointment)}</b> في مكانها من الجدول المعتمد.</p>
                </>
              )}
              {publishReceipt.scopes.length > 1 ? (
                <ul className="transfer-receipt-scopes">
                  {publishReceipt.scopes.map(scope => (
                    <li key={scope.siteLabel}><span>{scope.siteLabel}</span><b>{countOf(Number(scope.count||0), AR.appointment)}</b></li>
                  ))}
                </ul>
              ) : null}
              {plantedCourses.length ? (
                <div className="transfer-receipt-planted">
                  <strong>أُضيف إلى كتالوج القسم في موقعه، نقلاً عن كتالوج المقر:</strong>
                  <ul>{plantedCourses.slice(0,8).map(item => <li key={item}>{item}</li>)}</ul>
                </div>
              ) : null}
              <small>تقرير تغييرات الجدول متاح الآن في مركز الاستعلامات والتقارير{publishReceipt.scopes.length > 1 ? "، وجدول كل موقع يُفتح من كليته: الكلية ثم القسم نفسه" : ""}.</small>
              <PrimaryButton type="button" data-guide-ignore="إغلاق صندوق حصيلة النشر بعد اكتمالها؛ لا ينفذ ميزة تشغيلية" onClick={onClose}>تم</PrimaryButton>
            </div>
          </div>
        ) : (
        <>
        {!scopeReady ? (
          <p className="transfer-note"><AlertTriangle />اختر الكلية والقسم والفصل أولاً.</p>
        ) : null}
        {error && tab !== "visiting" ? rotatedPdfGuidance ? (
          <div className="transfer-orientation-guidance" role="alert">
            <span className="transfer-orientation-icon"><RotateCcw aria-hidden="true" /></span>
            <strong>دوّر صفحات الجدول للوضع الأفقي ثم أعد الرفع</strong>
          </div>
        ) : <p className="transfer-error"><AlertTriangle />{error}</p> : null}
        {tab==="import"&&sourceTermAsk?
          <div className="transfer-term-card" role="group" aria-label="فصل الملف">
            <header><AlertTriangle aria-hidden="true" /><strong>من أي فصلٍ أُخذ هذا الملف؟</strong></header>
            <p className="transfer-note">الملف لا يذكر فصله. اختر فصله ليُطبَّق عليه شرط الفصل المقبول نفسه المطبَّق على PDF.</p>
            <select aria-label="فصل الملف" value={sourceTermAsk.choice} onChange={event => setSourceTermAsk({ ...sourceTermAsk, choice: event.target.value })}>
              <option value="">اختر الفصل…</option>
              {sortedTerms.map(term => <option key={term.AdTermId} value={term.AdTermName}>{term.AdTermName}</option>)}
            </select>
            <SecondaryButton type="button" data-guide-ignore="اختيار فصل الملف قبل قراءته؛ لا يغيّر بيانات الجدول" disabled={!sourceTermAsk.choice || busy} onClick={() => void readFile(sourceTermAsk.file, sourceTermAsk.choice)}>متابعة</SecondaryButton>
          </div>:null}
        {tab==="import"&&termMismatch?
          <div className="transfer-term-card" role="alert">
            <header><Ban aria-hidden="true" /><strong>فصل غير مقبول</strong></header>
            <div className="ttc-flow">
              <div className="ttc-node is-bad"><FileX aria-hidden="true" /><small>ملفك</small><b>{termMismatch.source}</b></div>
              <ArrowLeft className="ttc-arrow" aria-hidden="true" />
              <div className="ttc-node is-good"><FileCheck aria-hidden="true" /><small>المقبول</small><b>{termMismatch.accepted}</b></div>
            </div>
            <footer><small>الفصل المختار</small><b>{termMismatch.target}</b><span>· لم يُستورد أي صف</span></footer>
          </div>:null}
        {tab==="import"&&pdfScopeFix?
          <div className="transfer-scope-fix" role="alert">
            <Building2 aria-hidden="true" />
            <div><strong>الملف يخص «{pdfScopeFix.suggestedSectionName||pdfScopeFix.sourceDepartment}»</strong><small>{pdfScopeFix.suggestedSectionId?"القسم موجود بالفعل في هذه الكلية؛ سأنقلك إليه وأعيد قراءة الملف نفسه.":`القسم ${String(pdfScopeFix.sourceDepartmentCode||"")} غير مسجل في هذه الكلية. يُضاف باسمه المطبوع ثم يُعاد الاستيراد.`}</small></div>
            <PrimaryButton type="button" data-guide-ignore="تصحيح نطاق استيراد جدول الـ PDF أو إنشاء القسم المطابق من ترويسة الملف ثم إعادة الاستيراد تلقائياً" onClick={()=>void resolvePdfDepartment()} disabled={busy}><Plus/>{pdfScopeFix.suggestedSectionId?"فتح القسم الصحيح وإعادة الاستيراد":"إضافة القسم وإعادة الاستيراد"}</PrimaryButton>
          </div>:null}

        <div className="transfer-body">
          {tab === "export" ? (
            <>
              {/* The paragraph listed five things the file contains, inside
                  brackets, in a sentence. They are a list — so they are drawn
                  as one, and the sentence keeps only what a list cannot say. */}
              <div className="tool-lede">
                <span className="tool-lede-mark"><Download aria-hidden="true" /></span>
                <div>
                  <strong>الفصل كاملاً، في ملف واحد</strong>
                  <ul className="tool-lede-chips">
                    <li><BookOpen aria-hidden="true" />المقررات</li>
                    <li><UsersRound aria-hidden="true" />الأساتذة</li>
                    <li><Clock aria-hidden="true" />الأوقات</li>
                    <li><Building2 aria-hidden="true" />القاعات</li>
                  </ul>
                </div>
              </div>
              <div className="transfer-import-actions">
                <PrimaryButton type="button" data-guide-feature-id="schedule.tool.data" onClick={() => void exportTerm("xlsx")} disabled={!scopeReady || busy}>
                  <Download /> {busy ? "جاري التصدير…" : "تصدير إلى ملف Excel (.xlsx)"}
                </PrimaryButton>
                <SecondaryButton type="button" onClick={() => void exportTerm("json")} disabled={!scopeReady || busy}>
                  <Download /> {busy ? "جاري التنزيل…" : "تنزيل ملف JSON"}
                </SecondaryButton>
              </div>
            </>
          ) : null}

          {tab === "import" && fromPlanning && xlsxPreview && !xlsxDraft.startsWith("published:") ? (
            <>
            <section className="tp-banner" aria-label="مراجعة نزّل الشعب">
              <span className="tp-mark" aria-hidden="true"><Layers /></span>
              <div>
                <span className="tp-kicker">من تخطيط الشعب · ليست استيراد ملف</span>
                <strong>مراجعة «نزّل الشعب»</strong>
                <p>
                  <b>{countOf(planningMeta.existing, AR.appointment)}</b> حالياً + <b>{countOf(planningMeta.added, AR.section)}</b> مقترحة. عدّل بـ«تعديل سريع» ثم انزل بها؛ النزول يستبدل جدول القسم بما تراه.
                  {planningMeta.removed > 0 ? <strong className="tp-removed"> حذفتَ {countOf(planningMeta.removed, AR.appointment)} حالياً، وستُزال من الجدول.</strong> : null}
                </p>
              </div>
              <SecondaryButton type="button" data-guide-ignore="يعود إلى شاشة تخطيط الشعب دون كتابة شيء في الجدول" onClick={() => goTab("planning")}>رجوع إلى التخطيط</SecondaryButton>
            </section>
            {planningMeta.roomless.length ? (
              <div className="tp-rooms" role="status">
                <span className="tp-rooms-mark" aria-hidden="true"><DoorClosed /></span>
                <div>
                  <strong>{countOf(planningMeta.roomless.length, AR.section)} بلا قاعة</strong>
                  <small>لم نجد لها قاعة خالية من قاعات القسم في ذلك الوقت. اختر قاعة كل منها بـ«تعديل سريع» لتنزل، أو اختر «بانتظار تثبيت القاعة» إن شئت.</small>
                  <span className="tp-rooms-chips">
                    {planningMeta.roomless.slice(0, 4).map(label => <i key={label}>{label}</i>)}
                    {planningMeta.roomless.length > 4 ? <i>+{planningMeta.roomless.length - 4}</i> : null}
                  </span>
                </div>
              </div>
            ) : null}
          </>
          ) : null}
          {tab === "import" && branchSite ? (
            <div className="transfer-branch-import" role="note" hidden={fromPlanning}>
              <span className="transfer-branch-import-mark"><Building2 aria-hidden="true" /></span>
              <div>
                <strong>الاستيراد يتم من «{baseCollegeName}»</strong>
                <p>هذا موقع فرع؛ والجدول المعتمد يصدر ملفاً واحداً من الكلية الأساس ويوزّعه النظام على مواقع البنات الثلاثة تلقائياً (الأساس · الجهراء · الفحيحيل). افتح «{baseCollegeName}» في مختار الكلية، واستورد من هناك مرة واحدة.</p>
              </div>
            </div>
          ) : null}
          {tab === "import" && !branchSite ? (
            <>
              {fromPlanning ? null : (<>
              <div className="transfer-import-hero">
                <span><Sparkles aria-hidden="true" /></span>
                <div>
                  <strong>المسار الأسهل</strong>
                  <ol className="transfer-import-steps" aria-label="نزّل النموذج، املؤه، ثم ارفعه؛ يطابق النظام البيانات ويجهزها للنشر تلقائياً. ويمكنك أيضاً نسخ جدول الجهة المعتمد من PDF إلى فصل فارغ.">
                    <li><i><Download aria-hidden="true" /></i><b>نزّل</b></li>
                    <li><i><Pencil aria-hidden="true" /></i><b>املأ</b></li>
                    <li><i><Upload aria-hidden="true" /></i><b>ارفع</b></li>
                    <li><i><CheckCircle2 aria-hidden="true" /></i><b>جاهز</b></li>
                  </ol>
                </div>
              </div>
              {/* فصلٌ فيه جدول: يُقال قبل الرفع أن الاستيراد هنا تجربةٌ بلا حفظ — لا رفضٌ بعد دقيقة قراءة. */}
              {termRows?.length && !dryOffer ? <DryRunOffer count={termRows.length} /> : null}
              {dryOffer ? <DryRunOffer count={termRows?.length ?? null} busy={busy} onTry={() => void readPdf(dryOffer.file, dryOffer.targetSectionId, true)} /> : null}
              {termRowsFailed ? <DryRunBaselineFailed busy={busy} onRetry={() => void loadTermRows()} /> : null}
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json,.xlsx,.xls,application/pdf,.pdf"
                className="transfer-file"
                aria-label="اختر ملف الجدول"
                onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file); event.target.value = ""; }}
              />
              <div className="transfer-import-actions">
                <PrimaryButton type="button" data-guide-ignore="تنزيل نموذج محلي لا يغير بيانات الجدول" onClick={() => void downloadTemplate()} disabled={busy} title="ملف جدول بيانات جاهز بالأعمدة الصحيحة وورقة شرح">
                  <Download />تحميل النموذج الافتراضي
                </PrimaryButton>
                <SecondaryButton type="button" data-guide-ignore="يفتح منتقي ملف محلي ومعاينة الاستيراد لها بوابة نشر مستقلة" onClick={() => fileRef.current?.click()} disabled={!scopeReady || busy}>
                  <Upload />رفع جدول بيانات أو PDF
                </SecondaryButton>
              </div>
              </>)}
              {readProgress ? (
                <div className="import-progress">
                  {/* Only the message is a live region: the stations are read on demand, not re-announced on every phase. */}
                  {readProgress.seen ? (
                    <ol className="import-stages" aria-label="مراحل قراءة الملف">
                      {importStageStates(readProgress.seen).map((state, i) => (
                        <li key={IMPORT_STAGES[i].key} data-state={state} aria-current={state === "current" ? "step" : undefined}>
                          <i className="import-stage-node" aria-hidden="true" />
                          <b>{IMPORT_STAGES[i].label}</b>
                          <em>{state === "done" ? "اكتملت" : state === "current" ? "جارية" : state === "skipped" ? "لم تلزم" : "لاحقة"}</em>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  <div className="import-progress-track"><i style={{ width: `${readProgress.pct}%` }} /></div>
                  <span role="status" aria-live="polite">{readProgress.message}</span>
                  {readProgress.notice ? <p className="import-progress-notice" role="status"><AlertTriangle aria-hidden="true" />{readProgress.notice}</p> : null}
                </div>
              ) : null}

              {/* While a sharper reading is in flight the table is frozen. The
                  rows to keep were captured when the request left, so an edit
                  made meanwhile would be silently overwritten by the merge. */}
              {xlsxPreview && dryDiff ? (
                <ImportDryRun diff={dryDiff} conflicts={termConflictsFresh ? preflight.issues.length : null}
                  applied={dryApplied ? { undone: dryApplied.undone } : null} />
              ) : null}
              {xlsxPreview ? (
                <div className={`transfer-preview${smartBusy ? " is-smart-locked" : ""}`} aria-busy={smartBusy}>
                  <div className="transfer-counts import-summary-cards">
                    <span className="understood"><b>{Number(xlsxPreview.count || 0).toLocaleString("ar-KW-u-nu-latn")}</b><small>{nounFor(Number(xlsxPreview.count || 0), fromPlanning ? AR.appointment : AR.row)}</small></span>
                    {importKind!=="authority-pdf"?<span className={xlsxPreview.issues?.length ? "warn" : ""}><b>{(xlsxPreview.issues?.length || 0).toLocaleString("ar-KW-u-nu-latn")}</b><small>{nounFor(xlsxPreview.issues?.length || 0, AR.note)}</small></span>:null}
                    {importKind==="authority-pdf"?<span className="pages"><b>{Number(xlsxPreview.pages||0).toLocaleString("ar-KW-u-nu-latn")}</b><small>{nounFor(Number(xlsxPreview.pages||0), AR.page)}</small></span>:null}
                    {importKind==="authority-pdf"&&pdfReadinessSummary?(importSettled
                      ?<span className="ready"><b>{pdfReadinessSummary.ready.toLocaleString("ar-KW-u-nu-latn")}</b><small>جاهز للنشر</small></span>
                      :<span className="is-checking"><b>…</b><small>يفحص</small></span>):null}
                    {/* One card, two units: the rows still waiting and the exact
                        number of blanks inside them — so filling two cells of a
                        three-blank row visibly moves the smaller number even
                        when the row rightly stays. The sharper reading's tally
                        rides underneath as its receipt. */}
                    {importKind==="authority-pdf"&&pdfReadinessSummary?.review?(
                      <span className="warn review-breakdown">
                        <b>{pdfReadinessSummary.review.toLocaleString("ar-KW-u-nu-latn")}</b>
                        <small>مقرراً للمراجعة</small>
                        <small className="review-units">
                          {pdfReadinessSummary.reviewCells?<em>ناقص: {countOf(pdfReadinessSummary.reviewCells, AR.slot)}</em>:null}
                          {Number(xlsxPreview.smartFilled||0)>0?<em className="filled">عُبّئت {Number(xlsxPreview.smartFilled).toLocaleString("ar-KW-u-nu-latn")} بالقراءة الأدق</em>:null}
                        </small>
                      </span>
                    ):null}
                  </div>
                  {/* The reading above is the approved engine's. Asking for a
                      sharper one is a deliberate click, never automatic. */}
                  {/* Offered only while it can still add something: pages that
                      read cleanly are never sent, and a page already re-read is
                      not offered twice. Nothing to gain ⇒ no chip at all. */}
                  {/* The moment it is pressed the offer is spent, so the chip
                      goes at once and the progress bar above carries the wait.
                      Keeping it on screen while busy made a one-use action look
                      like it was still available. */}
                  {importKind === "authority-pdf" && smartFile && !smartBusy && !smartUsed && smartPendingPages.length ? (
                    <div className="import-smart-retry">
                      <button
                        type="button"
                        className="import-smart-chip"
                        data-guide-ignore="إجراء اختياري داخل معاينة الاستيراد لإعادة قراءة الصفحات المتعثرة قراءةً أدق؛ ليس ميزة إرشاد مستقلة"
                        disabled={busy}
                        onClick={() => { const f = smartFile; if (f) void readSmart(f, smartPendingPages); }}
                        title={`قراءة أدق للصفحات ${smartPendingPages.join("، ")} فقط — الصفحات التي قُرئت بلا أخطاء تبقى كما هي ولا تُرسل. لا تُرسل الأرقام المدنية.`}
                      >
                        <Sparkles aria-hidden="true" />
                        <span>قراءة أدق · {pagesLabel(smartPendingPages)}</span>
                      </button>
                    </div>
                  ) : null}
                  {/* Every proposed cell, grouped by page, before one changes.
                      The token gate is what guarantees these cells belong to the
                      file currently on screen and not to the one before it. */}
                  {smartProposal && smartProposal.token === smartToken(smartFile) ? (
                    <div className="smart-proposal" role="group" aria-label="مقترح القراءة الأدق">
                      <div className="smart-proposal-head">
                        <Sparkles aria-hidden="true" />
                        <b>{countOf(smartProposal.fills.length, AR.cell)} ناقصة يمكن تعبئتها</b>
                        <small>لن يتغيّر شيء قبل موافقتك · اختر ما تثق به فقط · الخلايا المقروءة تبقى كما هي</small>
                        <span className="smart-proposal-toggle">
                          <button type="button" data-guide-ignore="تحديد كل الخلايا المقترحة داخل المعاينة" onClick={() => setSmartPicked(new Set(smartProposal.fills.map(fillKey)))} disabled={smartPicked.size === smartProposal.fills.length}>تحديد الكل</button>
                          <button type="button" data-guide-ignore="إلغاء تحديد الخلايا المقترحة داخل المعاينة" onClick={() => setSmartPicked(new Set())} disabled={!smartPicked.size}>إلغاء التحديد</button>
                        </span>
                      </div>
                      {/* Pages sit side by side so a long list reads as a few
                          short ones — the eye compares within a page, not down
                          a single column of thirty unrelated rows. */}
                      <div className="smart-proposal-grid">
                      {[...new Set<number>(smartProposal.fills.map(fill => Number(fill.page)))].sort((a, b) => a - b).map((page: number) => {
                        const pageFills = smartProposal.fills.filter(fill => fill.page === page);
                        const pagePicked = pageFills.filter(fill => smartPicked.has(fillKey(fill))).length;
                        return (
                        <div className="smart-proposal-page" key={page}>
                          <span className="smart-proposal-page-title">
                            صفحة {page.toLocaleString("ar-KW-u-nu-latn")}
                            <small>{pagePicked.toLocaleString("ar-KW-u-nu-latn")}/{pageFills.length.toLocaleString("ar-KW-u-nu-latn")}</small>
                          </span>
                          <ul>
                            {pageFills.slice(0, 40).map((fill, index) => {
                              const key = fillKey(fill);
                              const picked = smartPicked.has(key);
                              const shown = fill.field === "AdInstructorId"
                                ? withVisitingSuffix(instructors.find((person: any) => Number(person.AdInstructorId) === Number(fill.value))?.AdInstructorName || `أستاذ #${fill.value}`, visitingInDept(fill.value, activeImportSectionId))
                                : fill.field === "AdCourseId"
                                  ? (deptCourses.find((course: any) => Number(course.AdCourseId) === Number(fill.value))?.CourseName || `مقرر #${fill.value}`)
                                  : fill.value;
                              return (
                              <li key={`${page}-${key}-${index}`} className={picked ? "" : "is-off"}>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={picked}
                                    onChange={() => setSmartPicked(prev => {
                                      const next = new Set(prev);
                                      if (next.has(key)) next.delete(key); else next.add(key);
                                      return next;
                                    })}
                                  />
                                  <span className="smart-proposal-where">
                                    <b>{fill.course || "مقرر بلا اسم"}</b>
                                    {fill.section ? <small>شعبة {fill.section}</small> : null}
                                  </span>
                                  {/* Field, arrow and value are one unit so the
                                      answer never wraps away from its question.
                                      An identifier is not an answer either: the
                                      name the reviewer would recognise is shown. */}
                                  <span className="smart-proposal-change">
                                    <span className="smart-proposal-field">{fill.label}</span>
                                    <span className="smart-proposal-value">{shown}</span>
                                  </span>
                                </label>
                              </li>
                            );})}
                          </ul>
                        </div>
                      );})}
                      </div>
                      {/* The reviewer approves cells, not the reasoning behind
                          them. Why a candidate was distrusted, or what generic
                          label the page printed, is engine bookkeeping: it stays
                          in the server log and out of a decision screen where it
                          only reads as noise. */}

                      <div className="smart-proposal-actions">
                        <button type="button" className="smart-proposal-apply" data-guide-ignore="يطبق الخلايا المحددة داخل المعاينة فقط ولا ينشر شيئًا" onClick={applySmartProposal} disabled={busy || !smartPicked.size}>
                          {smartPicked.size ? `تطبيق ${countOf(smartPicked.size, AR.cell)}` : "لم تحدد شيئاً"}
                        </button>
                        <button type="button" className="smart-proposal-cancel" data-guide-ignore="يتجاهل مقترح القراءة الأدق ويُبقي المعاينة كما هي" onClick={dismissSmartProposal} disabled={busy}>
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {/* Once spent, the sharper reading leaves no chip behind at
                      all: a badge that still looks like the button invites the
                      click it is meant to prevent. Its result is already on the
                      table, and the «خلية عُبّئت» card records what it did. */}
                  {importKind === "authority-pdf" ? <div className="import-color-key" aria-label="تعريف ألوان المعاينة"><span className="derived"><i/>أخضر · مكتمل</span><span className="review"><i/>ذهبي · يحتاج مراجعة</span><span className="missing"><i/>أحمر · ناقص</span></div> : null}
                  {(importKind === "authority-pdf" || xlsxPreview.editable) ? (
                    <>
                      {/* The whole table, red on what the scan could not read,
                          and a quick edit + delete beside EVERY row. */}
                      {/* L4: ملف PDF الرسمي أو ورقة Excel — أيُّ استيرادٍ وصل بلا أسماء. */}
                      {importKind === "authority-pdf" || importKind === "worksheet" ? (
                        <ImportNameFillPanel
                          rows={xlsxPreview.rows as ImportRow[]}
                          /* من رُبطوا بالتعبئة يدخلون قائمة العرض (resolvedInstructors) كما يدخلها من
                             طابقهم الخادم، فلا تبقى خانةٌ صحيحة الاسم حمراء لأن صاحبها خارج القائمة. */
                          onRows={(next, filled) => commitPreviewRows(next as ImportRow[], prev => filled?.length ? { resolvedInstructors: [...new Map([...(Array.isArray(prev.resolvedInstructors) ? prev.resolvedInstructors : []), ...filled]
                              .map((person: any) => [Number(person.AdInstructorId), { AdInstructorId: Number(person.AdInstructorId), AdInstructorName: String(person.AdInstructorName || "") }])).values()] } : {})}
                          /* أهلُ القسم كما يقرؤهم قانون النشر نفسه (departmentInstructorIds من الخادم،
                             يشمل مواقع الفرع كلها) مع تاريخ القسم ومنتدبي الفصل — لا تاريخ هذا الموقع وحده. */
                          people={[...new Map([...instructors, ...directoryPeople, ...((Array.isArray(xlsxPreview.resolvedInstructors) ? xlsxPreview.resolvedInstructors : []) as any[])]
                            .filter(person => departmentIds.includes(Number(person.AdInstructorId)) || roster.includes(Number(person.AdInstructorId))
                              || (Array.isArray(xlsxPreview.departmentInstructorIds) && xlsxPreview.departmentInstructorIds.map(Number).includes(Number(person.AdInstructorId))))
                            .map(person => [Number(person.AdInstructorId), person])).values()] as any}
                          collegeId={collegeId} sectionId={activeImportSectionId} termId={termId} terms={terms}
                          courseName={id => String(deptCourses.find((course: any) => Number(course.AdCourseId) === id)?.CourseName || "")}
                        />
                      ) : null}
                      {importKind==="authority-pdf"&&xlsxPreview.catalogueGaps?<ImportCatalogueGaps key={String(xlsxPreview.importReceipt||"")} gaps={xlsxPreview.catalogueGaps} canCreate={Boolean(xlsxPreview.canCreateCourses)} canCreateSites={Boolean(xlsxPreview.canCreateSites)} busy={busy} onConfirm={decisions=>void confirmCatalogueGaps(decisions)} />:null}
                      <PagedImportPreview
                        key={String(xlsxPreview.importReceipt || xlsxPreview.fileName || "")}
                        rows={xlsxPreview.rows as ImportRow[]}
                        pageCount={Number(xlsxPreview.pages||0)}
                        pageDiagnostics={Array.isArray(xlsxPreview.pageDiagnostics)?xlsxPreview.pageDiagnostics:[]}
                        pageSummaries={Array.isArray(xlsxPreview.pageSummaries)?xlsxPreview.pageSummaries:[]}
                        reviewedPages={reviewedImportPages}
                        onReviewPage={confirmImportPage}
                        courses={deptCourses as any}
                        instructors={instructors as any}
                        departmentIds={departmentIds}
                        visitingIds={roster}
                        visitingPeople={directoryPeople as any}
                        matchedPeople={(Array.isArray(xlsxPreview.resolvedInstructors) ? xlsxPreview.resolvedInstructors : []) as any}
                        affiliatedIds={Array.isArray(xlsxPreview.departmentInstructorIds) ? xlsxPreview.departmentInstructorIds : []}
                        collegeId={collegeId}
                        sectionId={sectionId}
                        termId={termId}
                        rowIssues={previewRowIssues}
                        checking={!importSettled}
                        jumpToIssue={issueJump}
                        onRows={next => commitPreviewRows(next)}
                      />
                      {/* A note about a row belongs ON that row. Repeating the
                          same sentence once per line under a table that already
                          marks the cell in red is noise the reviewer has to read
                          five times to learn one thing. Only what cannot be
                          placed on a cell is written out here. */}
                      {Object.keys(previewRowIssues).length ? (
                        <p className="transfer-row-issues-note" role="alert">
                          <AlertTriangle />
                          {`${countOf(Object.keys(previewRowIssues).length, AR.row)} بحاجة إلى مراجعة · الخلايا المعنية مظللة بالأحمر داخل الجدول.`}
                        </p>
                      ) : null}
                      {unplacedSaveIssues.length ? (
                        <ul className="transfer-rejected" role="alert">
                          {unplacedSaveIssues.slice(0, 4).map((issue: string, index: number) => (
                            <li key={index}><span>{issue}</span></li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  ) : importBlockingIssues.length ? (
                    <ul className="transfer-rejected" data-import-issue="true">
                      {importBlockingIssues.slice(0, 8).map((issue: string, index: number) => (
                        <li key={index}><span>{issue}</span></li>
                      ))}
                      {importBlockingIssues.length > 8 ? <li className="muted">و{importBlockingIssues.length - 8} غيرها…</li> : null}
                    </ul>
                  ) : null}
                  {/* حصيلة النشر لها صندوقها الذي يحلّ محلّ الشاشة كلها، فلم
                      يبق هنا إلا خبر المسودة. */}
                  {xlsxDraft && !dryApplied ? (
                    <p className="transfer-done"><Check /> حُفظت المسودة داخل أدوات الجدول. يمكنك نشرها من هنا متى شئت.</p>
                  ) : (
                    /* بلا صفوف تختفي معاينة الصفحات، فيقف زرّ المراجعة في سطر الانتظار. */
                    <div className="transfer-import-commit" data-import-issue={pagesPendingReview.length ? "true" : undefined}>
                      <PageReviewWait pages={pagesPendingReview} onReviewPage={confirmImportPage} withButtons={!xlsxPreview?.rows?.length} />
                      {/* «حفظ كمسودة فقط» is gone on purpose: a saved draft
                          looks published to the person who saved it, and a
                          whole department's timetable stayed invisible because
                          of it. Review here, then publish — one road out. */}
                    </div>
                  )}
                </div>
              ) : null}

              {preview ? (
                <div className="transfer-preview">
                  <div className="transfer-counts">
                    <span><b>{Number(preview.ready ?? preview.added ?? 0).toLocaleString("ar-KW-u-nu-latn")}</b>{preview.preview ? "جاهز للإضافة" : "أُضيف"}</span>
                    <span className="warn"><b>{(preview.rejected?.length || 0).toLocaleString("ar-KW-u-nu-latn")}</b>مرفوض</span>
                  </div>
                  {preview.rejected?.length ? (
                    <ul className="transfer-rejected">
                      {preview.rejected.slice(0, 8).map((item: any, index: number) => (
                        <li key={index}><b>{item.label}</b><span>{item.reason}</span></li>
                      ))}
                      {preview.rejected.length > 8 ? <li className="muted">و{preview.rejected.length - 8} غيرها…</li> : null}
                    </ul>
                  ) : null}
                  {preview.preview && preview.ready ? (
                    <PrimaryButton type="button" onClick={() => payload && run(payload, true)} disabled={busy}>
                      {busy ? "يستورد…" : `أضف ${countOf(Number(preview.ready), oblique(AR.appointment))}`}
                    </PrimaryButton>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}

          {tab === "check" && canCheckRegistrarPdf && !termEnded ? (
            <Suspense fallback={<p className="transfer-note">جارٍ التحميل…</p>}>
              {collegeId && sectionId && termId ? <EnrollmentScale collegeId={collegeId} collegeName={String(collegeName || "")} sectionId={sectionId} termId={termId} termName={String(terms.find(term => Number(term.AdTermId) === Number(termId))?.AdTermName || "")} onOpenTogether={() => goTab("together")} /> : null}
              <RegistrarPdfCheck collegeId={collegeId} sectionId={sectionId} termId={termId} onClose={() => goTab("import")} onOpenAppointment={onOpenAppointment ? (id) => { onClose(); onOpenAppointment(id); } : undefined} />
            </Suspense>
          ) : null}

          {tab === "whatChanged" && canCheckRegistrarPdf && !termEnded ? (
            <Suspense fallback={<p className="transfer-note">جارٍ التحميل…</p>}>
              <WhatChanged collegeId={collegeId} sectionId={sectionId} termId={termId} scopeLabel={collegeName} />
            </Suspense>
          ) : null}

          {tab === "publish" ? (
            <>
              {/* بطاقةٌ واحدةٌ بزرٍّ بارز: كان هنا شرحٌ في بطاقة، وتحته زرٌّ رماديٌّ
                  صغير يكاد لا يُرى — والزرُّ هو الشيء الوحيد الذي جاء له القارئ. */}
              <div className="publish-hero">
                <span className="publish-hero-mark"><Link2 aria-hidden="true" /></span>
                <div className="publish-hero-copy">
                  <strong>نشر الجدول</strong>
                  <p>جدول القسم لمن يحمل الرابط، أو بطاقة لكل أستاذ يطلب منها تعديل جدوله.</p>
                </div>
                {termIsArchive(terms.find(row => Number(row.AdTermId) === Number(termId)), terms) ? null : <SchedulePublish collegeId={collegeId} sectionId={sectionId} termId={termId} appearance="primary" />}
              </div>
              {/* «الصحيفة»: رابطٌ رابعٌ للنشر، لرئيس لجنة الجدول والمدير — لا يرتبط بالفصل فيبقى في الأرشيف. */}
              {canPublishSheets ? (
                <section className="publish-sheet-card" aria-labelledby="publish-sheet-title" data-publish-kind="sheet">
                  <header className="publish-sheet-head">
                    <span className="publish-hero-mark"><BookMarked aria-hidden="true" /></span>
                    <strong id="publish-sheet-title">الصحيفة</strong>
                  </header>
                  <PlanSheetPublisher focusSectionId={Number(sectionId) || 0} isAdmin={isAdmin} />
                </section>
              ) : null}
            </>
          ) : null}

          {tab === "ta" ? (
            collegeId && sectionId && termId
              ? <TAConversionPanel embedded collegeId={collegeId} sectionId={sectionId} termId={termId}
                  instructors={instructors as any[]} visitingIds={visitingIds} visitingRosterIds={visitingRosterIds}
                  onClose={() => goTab("roster")} onChanged={onChanged} />
              : <p>اختر القسم والفصل أولاً.</p>
          ) : null}

          {tab === "planning" ? (
            collegeId && sectionId && termId
              ? <SectionPlan collegeId={collegeId} sectionId={sectionId} termId={termId} onReviewRows={(rows, meta) => { setTab("import"); void previewWorksheetRows(rows, "تخطيط الشعب", true, meta); }} />
              : <p>اختر القسم والفصل أولاً.</p>
          ) : null}

          {tab === "courses" ? (
            collegeId && sectionId && termId
              ? <Suspense fallback={<p>⏳</p>}><AllCourses collegeId={collegeId} sectionId={sectionId} termId={termId} onImportStats={() => setTab("planning")} /></Suspense>
              : <p>اختر القسم والفصل أولاً.</p>
          ) : null}

          {tab === "together" ? (
            collegeId && sectionId && termId
              ? <Suspense fallback={<div aria-busy="true" style={{ minBlockSize: 260 }} />}><TakenTogether collegeId={collegeId} collegeName={String(collegeName || "")} onUploadReport={canCheckRegistrarPdf ? () => goTab("check") : undefined} onNewSection={onNewSection && canCheckRegistrarPdf ? (seed) => { onClose(); onNewSection(seed); } : undefined} sectionId={sectionId} termId={termId} onOpenAppointment={onOpenAppointment ? (id) => { onClose(); onOpenAppointment(id); } : undefined} /></Suspense>
              : <p>اختر القسم والفصل أولاً.</p>
          ) : null}

          {tab === "roster" ? (
            collegeId && sectionId && termId
              ? <Suspense fallback={<p>⏳</p>}><DepartmentRoster collegeId={collegeId} sectionId={sectionId} termId={termId} /></Suspense>
              : <p>اختر القسم والفصل أولاً.</p>
          ) : null}

          {tab === "visiting" ? (
            <>
              <div className="tool-lede">
                <span className="tool-lede-mark"><UserPlus aria-hidden="true" /></span>
                <div>
                  <strong>منتدبو القسم</strong>
                  <ul className="tool-lede-chips">
                    <li><UsersRound aria-hidden="true" />قائمة واحدة للقسم في كل كلياته</li>
                    <li><Check aria-hidden="true" />اختيار مستقل لكل فصل</li>
                    <li><Copy aria-hidden="true" />نسخ بعضهم أو كلهم</li>
                  </ul>
                </div>
              </div>

              <div className="roster-copy roster-copy-rich">
                <TermSelect aria-label="انسخ من فصل" value={copyFrom || ""} onValueChange={id => void loadCopyRoster(id)}>
                  <option value="">انسخ من فصل…</option>
                  {copySourceTerms.filter(term => Number(term.AdTermId) !== termId).map(term => (
                    <option key={term.AdTermId} value={term.AdTermId}>{term.AdTermName}</option>
                  ))}
                </TermSelect>
                <SecondaryButton type="button" data-guide-ignore="نسخ منتدبي فصل بعد تحديدهم إجراء بيانات محلي داخل أداة المنتدبين" onClick={copyRoster} disabled={!copyFrom || !copySelected.length || busy}><Copy />انسخ المحدد</SecondaryButton>
              </div>
              {copyFrom ? <div className="roster-copy-picks">
                <header><strong>من سيتم نسخه؟</strong><button type="button" data-guide-ignore="تحديد الكل في قائمة نسخ المنتدبين لا يغير البيانات حتى الضغط على النسخ" onClick={()=>setCopySelected(copySelected.length===copyIds.length?[]:[...copyIds])}>{copySelected.length===copyIds.length&&copyIds.length?"إلغاء تحديد الكل":"تحديد الكل"}</button></header>
                {copyIds.length ? copyIds.map(id => { const person=copyPeople.find(item=>item.AdInstructorId===id)||directory.find(item=>item.AdInstructorId===id); const on=copySelected.includes(id); return <label key={id}><input type="checkbox" checked={on} onChange={()=>setCopySelected(current=>on?current.filter(x=>x!==id):[...current,id])}/><span>{person?.AdInstructorName||`منتدب ${id}`}</span></label>; }) : <small>لا يوجد منتدبون في هذا الفصل.</small>}
              </div> : null}

              <div className="roster-add">
                <div className="roster-add-head"><UserPlus aria-hidden="true" /><strong>أضف منتدباً لقائمة القسم</strong></div>
                {error && !editingDelegate ? <p className="transfer-error roster-local-error"><AlertTriangle />{error}</p> : null}
                <div className="roster-add-fields">
                  <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="اسم المنتدب" aria-label="اسم المنتدب الجديد" />
                  <input value={newCivil} onChange={e => setNewCivil(numericText(e.target.value).slice(0, 12))} onBlur={()=>{if(newCivil&& !validateCivilId(newCivil).isValid)setError(validateCivilId(newCivil).message||"الرقم المدني غير صحيح.");}} placeholder="12 رقمًا" inputMode="numeric" maxLength={12} aria-label="الرقم المدني للمنتدب الجديد" />
                  <input value={newMobile} onChange={e => setNewMobile(numericText(e.target.value).slice(0, 15))} placeholder="الجوّال (اختياري)" inputMode="tel" maxLength={15} aria-label="جوّال المنتدب الجديد" data-guide-ignore="حقل جوّال المنتدب داخل نموذج الإضافة نفسه" />
                  <PrimaryButton type="button" data-guide-ignore="إضافة منتدب إلى دليل القسم إجراء إداري واضح داخل أداة المنتدبين" onClick={addNewDelegate} disabled={busy || !newName.trim() || !newCivil.trim()}><Plus />أضف للقسم</PrimaryButton>
                </div>
                <small className="roster-rule-note">يمكن أن يكون المنتدب نفسه مسجلاً في أكثر من قسم، لكن لا يمكن إضافته مرتين داخل القسم نفسه.</small>
              </div>

              <label className="roster-search-box"><Search aria-hidden="true"/><input className="roster-search" value={rosterQuery} onChange={e => setRosterQuery(e.target.value)} placeholder="بحث سريع بالاسم أو الرقم المدني…" aria-label="بحث في منتدبي القسم" /></label>
              <div className="roster-directory-head"><div><strong>كل منتدبي القسم</strong><small>{directory.length.toLocaleString("ar-KW-u-nu-latn")} محفوظون للقسم · علامة الفصل لا تحذف الاسم من هذه القائمة</small></div></div>
              <div className="roster-directory">
                {visibleDirectory.map(person => {
                  const on=roster.includes(person.AdInstructorId),editing=editingDelegate===person.AdInstructorId;
                  return <article key={person.AdInstructorId} className={on?"is-term-on":""}>
                    {editing ? <div className="roster-edit-wrap">
                      {error ? <p className="transfer-error roster-local-error"><AlertTriangle />{error}</p> : null}
                      <div className="roster-edit-fields">
                      <input value={editName} onChange={e=>setEditName(e.target.value)} aria-label="تعديل اسم المنتدب"/>
                      <input value={editCivil} onChange={e=>setEditCivil(numericText(e.target.value).slice(0, 12))} onBlur={()=>{if(editCivil && !validateCivilId(editCivil).isValid)setError(validateCivilId(editCivil).message||"الرقم المدني غير صحيح.");}} placeholder="12 رقمًا" inputMode="numeric" maxLength={12} aria-label="تعديل الرقم المدني"/>
                      <input value={editMobile} onChange={e=>setEditMobile(numericText(e.target.value).slice(0, 15))} placeholder="الجوّال" inputMode="tel" maxLength={15} aria-label="تعديل جوّال المنتدب" data-guide-ignore="حقل جوّال المنتدب داخل نموذج التعديل نفسه"/>
                      <PrimaryButton type="button" data-guide-ignore="حفظ تعديل بيانات منتدب داخل أداة المنتدبين" onClick={()=>void saveDelegateEdit(person.AdInstructorId)} disabled={busy}>حفظ</PrimaryButton>
                      <SecondaryButton type="button" data-guide-ignore="إلغاء تحرير منتدب لا يغير البيانات" onClick={()=>{setEditingDelegate(0);setError(null);}} disabled={busy}>إلغاء</SecondaryButton>
                      </div>
                    </div> : <>
                      <button type="button" data-guide-ignore="تحديد عضوية المنتدب في الفصل الحالي إجراء واضح داخل أداة المنتدبين" className={`roster-term-toggle ${on?"on":""}`} onClick={()=>void saveRoster(on?roster.filter(id=>id!==person.AdInstructorId):[...roster,person.AdInstructorId])} aria-pressed={on}>
                        {on?<Check aria-hidden="true"/>:<Plus aria-hidden="true"/>}<span>{on?"يدرّس هذا الفصل":"أضفه لهذا الفصل"}</span>
                      </button>
                      <span className="instructor-identity"><b>{person.AdInstructorName}</b><small dir="ltr">{person.AdInstructorCivil||"—"}</small>{person.AdInstructorMobile ? null : <small className="roster-no-mobile">بلا جوّال — لن تصله بطاقته</small>}</span>
                      <div className="roster-row-actions">
                        <button type="button" data-guide-ignore="فتح تحرير المنتدب داخل صفه" onClick={()=>{setEditingDelegate(person.AdInstructorId);setEditName(person.AdInstructorName);setEditCivil(String(person.AdInstructorCivil||""));setEditMobile(String(person.AdInstructorMobile||""));setError(null);}} aria-label={`تعديل ${person.AdInstructorName}`} title="تعديل"><Pencil/></button>
                        <button type="button" data-guide-ignore="حذف المنتدب من دليل القسم له تأكيد مستقل قبل التنفيذ" className="danger" onClick={()=>void removeDelegate(person.AdInstructorId)} aria-label={`حذف ${person.AdInstructorName} من قائمة القسم`} title="حذف من قائمة القسم"><Trash2/></button>
                      </div>
                    </>}
                  </article>;
                })}
                {rosterLoaded && !visibleDirectory.length ? <p className="roster-empty">{rosterQuery.trim()?`لا منتدب يطابق «${rosterQuery.trim()}» في هذا القسم.`:"لا توجد قائمة منتدبين لهذا القسم بعد."}</p> : null}
              </div>
            </>
          ) : null}

          {tab === "retire" ? (
            <>
              <div className="tool-lede">
                <span className="tool-lede-mark"><UserMinus aria-hidden="true" /></span>
                <div>
                  <strong>أستاذ تقاعد أو تفرّغ</strong>
                  <ul className="tool-lede-chips">
                    <li><ArrowLeftRight aria-hidden="true" />تنتقل مواعيده إلى بديل</li>
                    <li><UserPlus aria-hidden="true" />أو تُترك لتوزَّع لاحقاً</li>
                  </ul>
                  {/* Kept as a sentence on purpose: it is a promise about what
                      will NOT happen, and a chip cannot make a promise. */}
                  <small>لا يُحذف أي موعد.</small>
                </div>
              </div>
              <div className="transfer-swap">
                <label>
                  <span>من</span>
                  <select value={fromId || ""} onChange={e => { setFromId(Number(e.target.value) || 0); setRetirePreview(null); }}>
                    <option value="">اختر الأستاذ</option>
                    {departmentStaff.map(person => (
                      <option key={person.AdInstructorId} value={person.AdInstructorId}>{withVisitingSuffix(person.AdInstructorName, visitingInDept(person.AdInstructorId))}</option>
                    ))}
                  </select>
                </label>
                <ArrowLeftRight aria-hidden="true" />
                <label>
                  <span>إلى</span>
                  <select value={toId || ""} onChange={e => setToId(Number(e.target.value) || 0)}>
                    <option value="">اتركها بلا أستاذ</option>
                    {sortedInstructors.map(person => (
                      <option key={person.AdInstructorId} value={person.AdInstructorId}>{withVisitingSuffix(person.AdInstructorName, visitingInDept(person.AdInstructorId))}</option>
                    ))}
                  </select>
                </label>
              </div>
              {fromId ? (
                <div className={`replacement-compatibility ${replacementCheck?.compatible === false ? "conflict" : replacementCheck?.compatible ? "ok" : "checking"}`}>
                  <span>{replacementCheck?.compatible === false ? <ShieldAlert /> : <CheckCircle2 />}</span>
                  <div>
                    <strong>{replacementCheck?.compatible === false ? "يوجد تعارض" : replacementCheck?.compatible ? "متوافق مع جميع المواعيد" : "نفحص المواعيد…"}</strong>
                    <small>{replacementCheck?.compatible === false ? (replacementCheck.reasons?.[0] || "الأستاذ البديل مرتبط بموعد متداخل.") : retirePreview != null ? `${countOf(retirePreview, AR.appointment)} ${nounFor(retirePreview, AR.willAffectVerb)}` : ""}</small>
                  </div>
                </div>
              ) : null}
              {replacementCheck?.reasons?.length ? <ul className="replacement-conflicts">{replacementCheck.reasons.slice(0,4).map((reason:string,index:number)=><li key={index}>{reason}</li>)}</ul> : null}
              {retirePreview != null && retirePreview > 0 ? (
                <PrimaryButton type="button" data-guide-ignore="تنفيذ استبدال أستاذ إجراء بيانات حساس وله فحص تعارض وتأكيد مستقل" onClick={() => retire(true)} disabled={busy || replacementCheck?.compatible === false} title={replacementCheck?.compatible === false ? (replacementCheck.reasons?.[0] || "يوجد تعارض") : undefined}>
                  {busy ? "ينفّذ…" : "نفّذ الاستبدال"}
                </PrimaryButton>
              ) : null}
              <section className="replacement-history">
                <header><History /><div><strong>سجل الاستبدالات</strong><small>يمكن التراجع عن آخر القرارات بأمان.</small></div></header>
                {replacementHistory.length ? replacementHistory.slice(0,8).map(item => (
                  <article key={item.id}><div><strong>{markVisitingNames(String(item.label).replace("قبل استبدال الأستاذ: ", ""))}</strong><small>{new Date(item.createdAt).toLocaleString("ar-KW-u-nu-latn")} · {item.userName}</small></div><SecondaryButton type="button" onClick={() => void undoReplacement(item.id)} disabled={busy}><RotateCcw />تراجع</SecondaryButton></article>
                )) : <p className="muted">لا توجد عمليات استبدال مسجلة لهذا الفصل.</p>}
              </section>
            </>
          ) : null}
        </div>
        </>
        )}
        {tab === "import" && !branchSite && !publishReceipt && (xlsxPreview || readProgress) ? (
          <ImportStatusBar
            state={importGate}
            planning={fromPlanning}
            blockedVerb={fromPlanning ? "تمنع النزول" : undefined}
            busy={busy}
            applyLabel={busy ? "يجهّز…" : dryDiff ? "طبّق" : fromPlanning ? <><Layers aria-hidden="true" /> {planningMeta.added > 0 ? `نزّل ${countOf(planningMeta.added, AR.section)} في الجدول` : "نزّل التعديلات في الجدول"}</> : importKind === "authority-pdf" && Number(xlsxPreview?.count || 0) === 0 ? "اعتماد حذف جميع مواعيد PDF ونشره" : `تعبئة ${countOf(Number(xlsxPreview?.count || 0), AR.appointment)} ونشرها`}
            confirmText={dryDiff ? `سيُستبدل جدول الفصل (${countOf(dryDiff.current, AR.section)}) بما في الملف (${countOf(dryDiff.incoming, AR.section)}). تُحفظ نسخةٌ قبله للتراجع.` : undefined}
            onApply={() => void saveExcelDraft(true, Boolean(dryDiff))}
            onJump={jumpToFirstIssue}
            onRetry={() => { if (importGate.kind === "baseline-failed") void loadTermRows(); else preflight.retry(); }}
            onClose={() => { if (fromPlanning) goTab("planning"); else { setXlsxPreview(null); setDryRunActive(false); setDryApplied(null); setXlsxDraft(""); setError(null); } }}
            applied={dryApplied ? { text: dryApplied.undone ? "عاد الجدول كما كان قبل التطبيق." : `طُبّق: ${countOf(dryApplied.count, AR.appointment)} في الجدول.`, onUndo: !dryApplied.undone && dryApplied.undoVersions.length ? () => void undoDryApply() : undefined } : null}
            message={error ? (
              /* الرسالة عند اليد التي تضغط، لا في أعلى نافذةٍ غاب عن الشاشة بعد جدول طويل. */
              <div className="transfer-commit-error" role="alert">
                <AlertTriangle aria-hidden="true" />
                <div>
                  <strong>{error}</strong>
                  {Object.keys(previewRowIssues).length ? <small>الخلايا المعنية مظللة بالأحمر داخل الجدول.</small> : null}
                </div>
              </div>
            ) : null}
          />
        ) : null}
      </section>
    </div>
  );
}
