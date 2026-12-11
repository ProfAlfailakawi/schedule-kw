import TermSelect from "./TermSelect";
import SearchableSelect from "./SearchableSelect";
import { specialCourseIdsOf } from "../utils/specialNature";
import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildingNumberLabel } from "../utils/locationCollegePrefixes";
import { continuationIds } from "../utils/matrixRuns";
import { flushSync } from "react-dom";
import { isNarrowWorkspace } from "../utils/workspaceSize";
import {
  BookOpen, Building2, CalendarDays, Compass, ChevronDown, ChevronUp, ClipboardList, Clock3, LayoutList,
  CheckCircle2, History, Landmark, Printer, Scale, Search, SlidersHorizontal, Table2, UserPlus, UserRound, X,
  ShieldCheck, FileSpreadsheet, UsersRound, DoorOpen, TriangleAlert, Grid3x3, Network,
  Hash, Fingerprint, Mic, Hourglass, CalendarPlus,
} from "lucide-react";
import { ClipboardCheck } from "lucide-react";
import { resolveAsk, type AskAnswer, type AskOption } from "../utils/queryAsk";
import { buildReportInsights } from "../utils/reportInsights";
import { compactFilters, decodeReportState, readSeen, reportShareUrl, resultsFingerprint, writeSeen, type SavedReport, type SharedReportState } from "../utils/reportShare";
import { useSavedReports } from "../hooks/useSavedReports";
import { useSpeechAsk } from "../hooks/useSpeechAsk";
import QueryBrief from "./query/QueryBrief";
import QueryInsights from "./query/QueryInsights";
import QuerySaved from "./query/QuerySaved";
import QueryCompare, { type HistoryPoint } from "./query/QueryCompare";
import QueryPrintMenu from "./query/QueryPrintMenu";
import PrintTiles from "./query/PrintTiles";
import QueryEmptyWhy, { type EmptyWhyItem } from "./query/QueryEmptyWhy";
import QueryWhatIf, { type WhatIfRow } from "./query/QueryWhatIf";
import QueryExcluded from "./query/QueryExcluded";
import { whatIfMove } from "../utils/queryWhatIf";
import { excludedFromRooms } from "../utils/excludedRows";
import { writeSharedScope } from "../utils/sharedScope";
import { balanceSheet, courseLoadSheet, courseRoomSheet, directorySheets, downloadSheets, exportFileName, fairnessSheet, instructorSheet, occupancySheet, roomLoadSheet, timeSheet, visitingHistorySheet, visitingSheet, type ExportSheet } from "../utils/lensExport";
import { buildMorningBrief, type MorningBrief } from "../utils/morningBrief";
import { TRAIL_KIND_META, isTrailKind } from "../utils/activityTrail";
import { EmptyState, Field, GhostButton, MicroLoader, Notice, PageTitle, PrintLetterhead, PrintPortal, SecondaryButton } from "./ui";
import { APPROVAL_STATUS_LABEL } from "../utils/approvalWorkflow";
import type { ScheduleApprovalStatus } from "../types";
import { AdCollege, AdCourse, AdInstructor, AdSection, AdTerm, FSchedule, MasterBuilding, MasterRoom } from "../types";
import { runVisualTransition } from "../utils/visualTransition";
import { coerceScopeValues, resolveScopeSelection, singleDepartmentOf } from "../utils/scopeContext";
import { hidesCollege, hidesSection, scopeShape } from "../utils/scopeShape";
import { useScopedTerms } from "./useScopedTerms";
import { readSharedScope, resolveSharedScope, useSharedScope } from "../utils/sharedScope";
import { safeStorage } from "../utils/safeStorage";
import { siblingBranchScopes, type BranchScope } from "../utils/branchScope";
import { byArabic, sortByName, sortKey } from "../utils/sorting";
import { compareCourseSection } from "../utils/scheduleOrder";
import { showPwaPrintHelp } from "../utils/pwaPrintHelp";
import { clearPrintFit, fitPrintPages, packPrintLines, warmPrintFonts } from "../utils/printFit";
import { departmentFamily, sectionLabels } from "../utils/sectionLabel";
import { buildOccupancyHeat, type OccupancyHeat } from "../utils/occupancyHeat";
import { currentTermId, sortTermsNewest, termChronology, termIsArchive } from "../utils/termSequence";
import {
  buildVisitingHistoryModel, sortVisitingTerms, visitingHeatLevel, termSectionCount,
  type VisitingHistoryPerson, type VisitingHistoryYear,
} from "../utils/visitingHistory";
import { clockRangesOverlap, formatCompactDurationArabic, formatScheduleTimeRange, scheduleClockForDisplay, SCHEDULE_DAY_END, SCHEDULE_DAY_END_TIME, SCHEDULE_DAY_START, SCHEDULE_DAY_START_TIME, SCHEDULE_SLOT_MINUTES, SCHEDULE_DAY_SPAN } from "../utils/scheduleTime";
import { AR, countOf, nounFor, oblique } from "../utils/arabicCount";
import { summarizeVisitingTeaching, weeklyHours, type VisitingTeachingSummary } from "../utils/visitingTeaching";
import { HISTORICAL_FINALITY_LABEL } from "../utils/finality";
import { takeNotifyFocus } from "../utils/notifyFocus";
import { buildFairnessEngine } from "../utils/livingSchedule";
import { weeklyLoadOf } from "../utils/instructorRequestVerdict";
import { byRoom, byRoomLabel, byRoomPart } from "../utils/sorting";
import InstructorPicker from "./InstructorPicker";
import { departmentSiteScopes } from "../utils/instructorCourseLoad";
import AuthorityPdfReport, { AuthorityReport } from "./AuthorityPdfReport";
import { useVisitingLookup } from "../hooks/useVisitingLookup";
import VisitingBadge, { withVisitingSuffix } from "./VisitingBadge";
import PersonChips from "./PersonChips";
import { useTrainees } from "../utils/trainees";
import CourseRoomTypeBadge from "./CourseRoomTypeBadge";
import { roomTypeIn } from "../utils/roomTypeForSection";
import CompanionFacilityBadge from "./CompanionFacilityBadge";
import SubmissionDeadlines, { type DeadlineRow } from "./SubmissionDeadlines";
import { inboxAudience } from "../utils/inboxAudience";
import { usePageAwake } from "../utils/pageAwake";
import { onLiveSignal } from "../utils/livePulse";
import { roomIdentityKey, roomDisplay, resolveBuilding, resolveRoom } from "../utils/locationRegistry";
import { DnaRing } from "./dna";
import MeetingSlots from "./MeetingSlots";
import { instructorCourseLoad } from "../utils/instructorCourseLoad";
import { ApprovalDnaStepper, DeadlineDnaRing } from "./dna/scheduleDna";
import CourseTags from "./CourseTags";
import { courseOptionBadge, usePlanBadges } from "../utils/planBadges";
import { teachingHoursByInstructor } from "../utils/teachingLoad";
import { effectiveCourseHours } from "../utils/scheduleRegulations";
import { authorityCourseCode, authorityDepartmentCode } from "../utils/authorityAcademicCodes";
import ReportChoicePanel from "./ReportChoicePanel";
import { activeChoice, authorityChoicesWithSince, comprehensiveChoices, type AuthorityChoiceId, type ComprehensiveChoiceId } from "../utils/reportChoices";
import { SinceChips, SinceTruncatedWarning } from "./ChangesSinceBar";
import { kuwaitMomentLabel, sinceIsoFor, type ChangesSinceChoice } from "../utils/changesBaseline";
import { sinceSheetProps, type SinceSheet } from "../utils/changesSincePrint";
import PrintComprehensiveHead, { printIssueDate } from "./PrintComprehensiveHead";
import PrintStamp from "./PrintStamp";
import { buildReportStamp, type ReportStampClaim } from "../utils/reportStamp";
import { flushPendingReportStamps, sendReportStamp } from "../utils/reportStampClient";
const RegistrarReport = React.lazy(() => import("./RegistrarReport"));
import DecisionBoard, { type DecisionBoardPrintDepartment } from "./DecisionBoard";
import { instructorReportScope } from "../utils/instructorReportScope";
import { compactCampusLabels } from "../utils/campusChips";
import OccupancyHeatGrid from "./OccupancyHeatGrid";
import OccupancySlotPanel from "./OccupancySlotPanel";
import { canSeeDecisionBoard, decisionBoardScope } from "../utils/decisionBoardScope";
import { longestWaitMinutes } from "../utils/professorWeekShape";
import { RoomInsight, RoomInsightDrawer, WeekShapeDrawer } from "./ReportInsightDrawers";
import HallPulseLazy from "./hallPulse/HallPulseLazy";
import { isNativeApp } from "../utils/nativeApp";

/**
 * One question, seven lenses.
 *
 * The legacy screen carried ten modes, each with its own filter set, its own
 * layout and its own print path. They all answered the same question — "which
 * appointments match?" — and differed only in how the answer was grouped. This
 * page keeps one filter bar and one result set, and lets the lens decide the
 * shape of the answer. Every legacy route still opens on the lens it used to,
 * so deep links and permissions keep working unchanged.
 */
export type ReportMode =
  | "searchInstructor" | "searchRoom" | "searchTime" | "searchRoomTime" | "searchAdvanced"
  | "reportDepartment" | "reportInstructor" | "reportRoom" | "reportTime" | "reportRoomTime";

type VisitingTeachingData = {
  key: string;
  family: Array<{ collegeId: number; sectionId: number; collegeName: string; sectionName: string; allowed: boolean }>;
  complete: boolean;
  instructorIds: number[];
  instructors: AdInstructor[];
  rows: FSchedule[];
};
type Lens = "list" | "week" | "instructor" | "courseLoad" | "room" | "occupancy" | "roomInstructor" | "matrix" | "time" | "visiting" | "visitingHistory" | "fairness" | "balance" | "courseRoom" | "decision" | "registrar";
/* كل عدسةٍ لها ورقة: زرّ «طباعة هذا العرض» يظهر في كل عدسة، وعدسةٌ بلا ورقة كانت
   تخرج صفحةً بيضاء عنوانها «undefined» («المقررات × القاعات» و«لوحة القرار»).
   tests/report-print-menus-audit.ts يحرس ذلك. */
type PrintKind = Lens | "comprehensive" | "comprehensive-branch" | "morning" | null;

/* Safari is the one printing engine here that ignores `@page size` (so wide
   sheets meet portrait paper) — detected once, and only ever used to OFFER a
   remedy, never to change behaviour silently. */
const SAFARI_PRINT_ENGINE = typeof navigator !== "undefined"
  && /AppleWebKit/i.test(navigator.userAgent || "")
  && !/(Chrome|Chromium|CriOS|FxiOS|Edg|EdgiOS|OPR|Android)/i.test(navigator.userAgent || "");
/* Desktop Chromium honours @page landscape, but computes percentage widths
   against a slightly different printable box than Safari's proven rotated
   sheet. Stamp Chromium only so its logical comprehensive page can be pinned to
   the same physical A4 geometry without touching Safari by one pixel. */
const CHROMIUM_PRINT_ENGINE = typeof navigator !== "undefined"
  && /(Chrome|Chromium|Edg)\//i.test(navigator.userAgent || "")
  && !/(CriOS|EdgiOS|OPR|Android)/i.test(navigator.userAgent || "");
/* Chrome on iPhone/iPad is WebKit, not desktop Chromium. It therefore needs
   the SAME proven rotated-page geometry as Safari, but is deliberately stamped
   by its own UA branch so Safari's already-perfect path remains byte-for-byte
   untouched. */
const IOS_CHROME_PRINT_ENGINE = typeof navigator !== "undefined"
  && /CriOS/i.test(navigator.userAgent || "");

interface Props {
  mode: ReportMode;
  user?: { SystemUserId: number; IsAdminUser?: boolean };
  scopes?: any[];
  availableModes?: ReportMode[];
  /**
   * صفة صاحب الحساب.
   *
   * لا تحرس شيئاً — النطاق والصلاحيات على الخادم — لكنها تُقصّر القائمة على ما
   * يعني صاحبها. عشرُ عدساتٍ أمام عميدٍ يسأل سؤالاً واحداً ليست مرونةً، هي
   * تسعُ نوافذَ يفتحها ليعرف أنها ليست ما أراد.
   */
  roleId?: string;
  /** يملك صلاحية مساحة الجدول (الشاشة 7): تفاصيل القاعة وشكل الأسبوع من الخادم تتطلّبها. */
  canReadWorkspace?: boolean;
  /** من يملك الجدول (الشاشة ٧، لا صفةَ اطّلاعٍ فقط) يرى «افتحه في الجدول»، ويفتحه هذا الاستدعاء. */
  canSchedule?: boolean;
  onOpenSchedule?: () => void;
}

interface Filters {
  collegeId: number; sectionId: number; termId: number;
  instructorId: number; civil: string; instructorQuery: string;
  building: string; hall: string;
  courseId: number; courseCode: string;
  startTime: string; endTime: string;
  sun: boolean; mon: boolean; tue: boolean; wed: boolean; thr: boolean;
}

const fresh = (): Filters => ({
  collegeId: 0, sectionId: 0, termId: 0, instructorId: 0, civil: "", instructorQuery: "",
  building: "", hall: "", courseId: 0, courseCode: "",
  startTime: "", endTime: "", sun: false, mon: false, tue: false, wed: false, thr: false
});

const LENS_FOR_MODE: Record<ReportMode, Lens> = {
  searchInstructor: "instructor", reportInstructor: "instructor",
  searchRoom: "room", reportRoom: "room",
  searchTime: "time", reportTime: "time",
  searchRoomTime: "time", reportRoomTime: "time",
  searchAdvanced: "list", reportDepartment: "list"
};

/**
 * ── الرابط المشارَك (`?r=`) يُقرأ مرةً عند الفتح ────────────────────────────
 * ثم يُنزع من شريط العنوان: النطاقُ بعده نطاقُ القارئ، والتحديثُ لا يُعيده إلى الرابط.
 */
function takeSharedReport(): SharedReportState | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("r");
    if (!raw) return null;
    url.searchParams.delete("r");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    return decodeReportState(raw);
  } catch { return null; }
}

/** عدسةٌ طلبتها شاشةٌ أخرى قبل أن تفتح الاستعلامات (مثل «افحص جدول التسجيل» ← «مطابقة التسجيل»): تُقرأ مرة. */
function takeLensRequest(): string | undefined {
  try {
    const value = sessionStorage.getItem("schedule-report-lens") || "";
    if (value) sessionStorage.removeItem("schedule-report-lens");
    return value || undefined;
  } catch { return undefined; }
}

/** ما يكتبه البحث العام (قائمة الأوامر) قبل أن يفتح الاستعلامات: أستاذٌ أو قاعةٌ أو مقرر. */
type ReportPrefill = { instructorId?: number; courseId?: number; building?: string; hall?: string };
function takeReportPrefill(): ReportPrefill | null {
  try {
    const raw = sessionStorage.getItem("schedule-report-prefill");
    if (!raw) return null;
    sessionStorage.removeItem("schedule-report-prefill");
    const value = JSON.parse(raw) || {};
    return {
      instructorId: Number(value.instructorId) || undefined,
      courseId: Number(value.courseId) || undefined,
      building: String(value.building || "").trim() || undefined,
      hall: String(value.hall || "").trim() || undefined,
    };
  } catch { return null; }
}

/* نافذة الوقت تُطبَّق حين تكتمل وتصحّ: البداية قبل النهاية. وما سواها يُقال للقارئ ولا يُطبَّق. */
const clockMinutes = (value: string) => { const [h, m] = String(value || "").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
type TimeWindowState = "none" | "partial" | "inverted" | "ok";
const timeWindowState = (start: string, end: string): TimeWindowState =>
  !start && !end ? "none" : !start || !end ? "partial" : clockMinutes(start) >= clockMinutes(end) ? "inverted" : "ok";

/* عدساتٌ جوابها قائمةُ مواعيد: ملفّها من الخادم بمرشّحات الشاشة. وغيرها يُخرج جوابه هو (lensExport). */
const SERVER_EXCEL_LENSES = new Set<string>(["list", "week", "matrix", "decision"]);

/**
 * ── العدسات، وما تحمله كل واحدة ─────────────────────────────────────────────
 *
 * Every tab carried its own label twice: once as the word on it, and again as
 * the tooltip. A tooltip that repeats the label tells a first-time reader
 * nothing, and two of these words tell them nothing on their own either —
 * «العدالة» does not say what is being weighed, and «ميزان الأقسام» does not
 * say what is on the scales. The reader had to open them to find out.
 *
 * So each one now states what it holds, and that sentence is what hovering
 * shows. «العدالة» also gains the noun it was missing: it measures the spread
 * of weekly teaching load between staff, and nothing else.
 */
const LENSES: Array<{ id: Lens; label: string; hint: string; icon: React.ReactNode }> = [
  { id: "list", label: "الكل", hint: "كل مواعيد النطاق في قائمة واحدة", icon: <LayoutList /> },
  { id: "week", label: "الأسبوع", hint: "الأسبوع كشبكة أيام وأوقات", icon: <CalendarDays /> },
  { id: "instructor", label: "الأساتذة", hint: "مواعيد كل أستاذ وحمله الأسبوعي", icon: <UserRound /> },
  { id: "courseLoad", label: "المواد × المواقع", hint: "مواد كل أستاذ في البنين والبنات والجهراء وبقية المواقع", icon: <BookOpen /> },
  { id: "room", label: "القاعات", hint: "ما تشغله كل قاعة ومتى تفرغ", icon: <Building2 /> },
  { id: "occupancy", label: "نسبة الإشغال", hint: "كم محاضرة في كل يوم وساعة، ونسبة إشغال القاعات لكل يوم — للموقع أو لعائلة القسم كلها", icon: <Grid3x3 /> },
  { id: "roomInstructor", label: "القاعات والأساتذة", hint: "كل قاعة ومبناها وأساتذتها، وكل أستاذ والقاعات التي يدرّس فيها", icon: <Landmark /> },
  { id: "courseRoom", label: "المقررات × القاعات", hint: "مواعيد قاعتها لا يطابق نوعها نوع المقرر", icon: <DoorOpen /> },
  { id: "matrix", label: "القاعات × الأوقات", hint: "شبكة تقاطع كل قاعة مع كل وقت", icon: <Table2 /> },
  { id: "time", label: "الأوقات", hint: "توزّع المواعيد على ساعات اليوم", icon: <Clock3 /> },
  { id: "visiting", label: "المنتدبون", hint: "منتدبو الفصل الحالي أو المقارنة عبر كل الفصول", icon: <UserPlus /> },
  { id: "visitingHistory", label: "كل الفصول", hint: "المقارنة التاريخية للمنتدبين حسب عدد الفصول والشعب", icon: <History /> },
  { id: "fairness", label: "عدالة الحمل", hint: "تفاوت الحمل الأسبوعي بين الأساتذة", icon: <Scale /> },
  /* Main administrator only — see `shownLenses`. It is the one reading nobody
     else is allowed to see, so it must not appear as a locked door to them. */
  { id: "balance", label: "ميزان الأقسام", hint: "كل أقسام الفصل، قسمٌ في كل سطر", icon: <Landmark /> },
  /* K5: the planning tools, read-only, for the department head, the dean and above. */
  { id: "registrar", label: "مطابقة التسجيل", hint: "فحوصنا لملف التسجيل بتواريخها: ما زال من فروقه وما بقي", icon: <ClipboardCheck /> },
  { id: "decision", label: "لوحة القرار", hint: "التخطيط والتنبّؤ ومختبر القرار للقراءة: القسم لرئيسه، والكلية لعميدها", icon: <Compass /> }
];

/**
 * ── العدسات بحسب الصفة ──────────────────────────────────────────────────────
 *
 * ما أُخفي هنا لم يُمنع: الخادم لا يعرف هذه القائمة ولا يحتكم إليها، ومن طرق
 * مساراً بنفسه فالنطاق هو ما يردّه أو يُجيبه. هذه القائمة تجيب عن سؤالٍ آخر
 * تماماً: ماذا يفتح هذا الشخص أوّل ما يدخل؟
 *
 * والعميد يسأل سؤالاً واحداً — «أين وصلت الأقسام؟» — فيُفتح له ميزان الأقسام
 * ومعه ما يُكمله: عدالةُ الحمل والمنتدبون. والعميد المساعد يسأل أعمق درجة
 * فيُزاد الأساتذةُ والقاعات. وأمّا الصفات التي لا تُذكر هنا فترى القائمة
 * كاملةً كما كانت قبل هذه الإضافة، لأن تقصير القائمة قرارٌ يُتخذ لمن عُرف ما
 * يريد، لا عقوبةٌ تُعمَّم.
 */
const ROLE_LENSES: Record<string, Lens[]> = {
  /* العميدان يفتحان على الجداول نفسها — المعتمدة وحدها، يقصرها الخادم — ثم
     ما يُكمل الصورة. أسرعُ جوابٍ لمشغولٍ هو الجدولُ نفسه. */
  /* العميدان يفتحان على ميزان الأقسام: «أين وصلت الأقسام؟» سؤالُهما الأول،
     والقائمةُ — المعتمدة وحدها — تكون فارغةً قبل أن يعتمد التسجيل شيئاً، فشاشةٌ
     أولى فارغة لا تجيب أحداً. ثم الجداول نفسها وما يُكمل الصورة. */
  dean:           ["balance", "list", "week", "decision", "fairness", "courseLoad", "visiting"],
  viceDean:       ["balance", "list", "week", "decision", "fairness", "courseLoad", "visiting", "instructor", "room", "occupancy", "roomInstructor", "matrix", "courseRoom"],
  registrarDean:  ["balance", "list", "room", "occupancy", "roomInstructor", "matrix", "courseRoom"],
  registrarHead:  ["balance", "list", "room", "occupancy", "roomInstructor", "matrix", "courseRoom"],
  registrarStaff: ["balance", "list", "room", "occupancy", "roomInstructor", "courseRoom"],
  collegeRegistrar: ["balance", "list", "room", "occupancy", "roomInstructor", "matrix", "courseRoom"],
};

/**
 * ── أوّل عدسةٍ تُفتح ─────────────────────────────────────────────────────────
 *
 * المحفوظةُ أولاً إن كانت للصفة، ثم عدسةُ الشاشة التي فُتحت منها. والعميدان
 * حين يفتحان تقرير القسم أو البحث المتقدّم يبدآن بميزان الأقسام. وعدسةٌ لا
 * تملكها الصفة تُترجَم إلى أقرب ما تملكه (الوقت → المصفوفة لمن لا يملكه).
 */
function initialLensFor(roleId: string | undefined, mode: ReportMode, savedLens: unknown): Lens {
  const allowed = roleId ? ROLE_LENSES[roleId] : undefined;
  const fits = (lens: Lens) => !allowed || allowed.includes(lens) || (lens === "visitingHistory" && allowed.includes("visiting"));
  const wanted = LENS_FOR_MODE[mode] || "list";
  /* شاشةٌ لها سؤالها (الأساتذة، القاعات، الأوقات) تفتح عليه كما كانت. */
  const generic = mode === "reportDepartment" || mode === "searchAdvanced";
  if (!generic) {
    if (fits(wanted)) return wanted;
    if (wanted === "time" && fits("matrix")) return "matrix";
  }
  if (LENSES.some(item => item.id === savedLens) && fits(savedLens as Lens)) return savedLens as Lens;
  const deanReader = roleId === "dean" || roleId === "viceDean";
  if (deanReader && generic) return "balance";
  if (fits(wanted)) return wanted;
  return allowed?.[0] || "list";
}

const DAYS = [
  { key: "sun" as const, flag: "fsunday" as const, label: "الأحد" },
  { key: "mon" as const, flag: "fmonday" as const, label: "الاثنين" },
  { key: "tue" as const, flag: "ftuesday" as const, label: "الثلاثاء" },
  { key: "wed" as const, flag: "fwednesday" as const, label: "الأربعاء" },
  { key: "thr" as const, flag: "fthursday" as const, label: "الخميس" }
];

/** The teaching window every occupancy grid is measured against. */
const clock = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
const queryTimeOptions = () => Array.from(
  { length: Math.floor(SCHEDULE_DAY_SPAN / SCHEDULE_SLOT_MINUTES) + 1 },
  (_, index) => clock(SCHEDULE_DAY_START + index * SCHEDULE_SLOT_MINUTES)
);

function QueryTimeSelect({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <select
      className="query-time-24h"
      value={value}
      onChange={event => onChange(event.target.value)}
      aria-label={label}
      data-time-format="24h"
    >
      <option value="">--:--</option>
      {queryTimeOptions().map(option => <option key={`${label}-${option}`} value={option}>{scheduleClockForDisplay(option)}</option>)}
    </select>
  );
}

const num = (value: number) => Number(value || 0).toLocaleString("ar-KW-u-nu-latn");
/**
 * ── كم سطراً تتسع الورقة فعلاً ───────────────────────────────────────────────
 *
 * These counts were tuned against what a page LOOKED like, not against the
 * sheet it lands on, and the difference produced a blank page after every
 * printout. Measured: one list page of sixteen rows is 277.6mm tall, while the
 * paper offers 210mm in landscape and about 271mm in a portrait dialog with
 * default margins — so every logical page spilled a sliver onto a sheet of its
 * own, and the reader met a trail of near-empty pages.
 *
 * Each number below is now the measured maximum that fits a landscape sheet
 * with room to spare for long Arabic names (verified by rendering to PDF and
 * counting sheets: 10 rows fit, 11 spill). Portrait sheets keep their own,
 * larger budget. The layout, typography and every design decision are
 * untouched — only how many items are asked to stand on one page.
 */
const PAGE_ROWS = {
  /* Measured on real sheets at 297×210mm, then tuned so a page is FULL without
     ever spilling. The first pass fixed the spill and left some reports at 41%
     of the paper — which turns one page of content into three. Percentages
     below are the measured fill after this tuning. */
  list: 10,           // 93% full · 13.9mm a row, and rows wrap on long names
  instructorRows: 7,  // one teacher per sheet, deliberately — this report reads best that way
  roomOccupancy: 18,  // a heat row is 7.1mm and the sheet's furniture 62.6mm — twenty fit, eighteen fit with room for long hall names
  roomFree: 14,       // free-window blocks
  /* The directory is one room to a LINE now, not four little boxes to a line:
     measured at 7.4mm a row against 58.4mm of page furniture, so nineteen fit
     and the old box-era number would have spilled. */
  roomDirectory: 17,
  matrixLines: 4,     // a hall × hours band per line
  timeGroups: 10,     // 9.3mm a group
  fairnessRows: 11,   // the score block costs 122mm before a single row is drawn: 12 rows measured 211mm, 11 fit
  balanceRows: 14,    // 8.0mm a department
  visitingRows: 7,
  visitingHistoryRows: 11,
} as const;

/* التقرير الشامل يُقرأ بجانب ورقة التسجيل صفحةً بصفحة، وتلك تحمل ثمانية
   وعشرين صفاً: فالصف نفسه يقع في الصفحة نفسها من الورقتين، لموقعٍ واحد
   كان التقرير أو لكل الفروع. */
const COMPREHENSIVE_FIRST_PAGE_ROWS = 28;
const COMPREHENSIVE_NEXT_PAGE_ROWS = 28;
const minutes = (value: string) => { const [h, m] = String(value || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const duration = (row: FSchedule) => Math.max(0, minutes(row.fendtime) - minutes(row.fstarttime));
/**
 * The days of an appointment, as days.
 *
 * `fdetail` is a free-text field the legacy screen used for anything, and in
 * imported terms it often holds the day numbers — "1,3,5" — which is the one
 * thing this column must never show: a person reading a timetable does not
 * know that Sunday is 1. The flags are the truth, so they are read first, and
 * the free text is only used when it is genuinely a sentence.
 */
const dayFlags = (row: FSchedule) => DAYS.filter(day => (row as any)[day.flag]);
const dayText = (row: FSchedule) => {
  const named = dayFlags(row).map(day => day.label);
  if (named.length) return named.join(" · ");
  const detail = String(row.fdetail || "").trim();
  return /[\u0600-\u06FF]/.test(detail) ? detail : "";
};
/**
 * The days of a lecture, printed as days.
 *
 * A cell that simply held «الأحد · الاثنين» was wrapped by the browser at the
 * nearest opportunity, and Arabic offers no hyphen to soften it — so a narrow
 * column split «الأربعاء» into «الأر / بعاء». Each name is its own unbreakable
 * unit here and the separator is the only place a line may end, which is the
 * one break an Arabic reader would have made themselves.
 */
const dayCell = (row: FSchedule) => {
  const named = dayFlags(row).map(day => day.label);
  if (!named.length) {
    const detail = String(row.fdetail || "").trim();
    return /[\u0600-\u06FF]/.test(detail) ? detail : "";
  }
  return named.map((label, index) => (
    <React.Fragment key={label}>
      {index ? " · " : null}
      <bdi>{label}</bdi>
    </React.Fragment>
  ));
};
const share = (value: number, max: number) => `${Math.min(100, Math.round((value / Math.max(1, max)) * 100))}%`;


/**
 * Native selects expose even tiny data inconsistencies to the user. Imported
 * room/catalogue values can differ only by trailing spaces, bidi marks,
 * Unicode width, or Arabic/Persian digit forms; visually they are identical,
 * so a Set on the raw database string still rendered "9" twice. Normalize the
 * visible value once, and use the same canonical key everywhere a query filter
 * compares it.
 */
const cleanOptionText = (value: unknown) => String(value ?? "")
  .normalize("NFKC")
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F]/g, "")
  .replace(/\s+/g, " ")
  .trim();
const optionKey = (value: unknown) => cleanOptionText(value)
  .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
  .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
  .toLocaleLowerCase("ar");
const uniqueTextOptions = (values: unknown[]) => {
  const seen = new Set<string>();
  return values.reduce<string[]>((list, value) => {
    const label = cleanOptionText(value);
    const key = optionKey(label);
    if (!key || seen.has(key)) return list;
    seen.add(key);
    list.push(label);
    return list;
  }, []);
};
const dedupeVisibleOptions = <T,>(
  rows: T[],
  keyOf: (row: T) => string,
  selectedId: number,
  idOf: (row: T) => number,
) => {
  const visible = new Map<string, T>();
  rows.forEach(row => {
    const key = keyOf(row);
    if (!key) return;
    const existing = visible.get(key);
    if (!existing || (selectedId && idOf(row) === selectedId)) visible.set(key, row);
  });
  return Array.from(visible.values());
};

/**
 * The answer, drawn as light while the query runs.
 *
 * «جارٍ التحميل» in the middle of an empty pane says only that something is
 * happening; a list of placeholder rows says what is coming and holds the
 * scroll position steady when the real rows land in their place. Inert — no
 * data, no interaction.
 */
/**
 * بطاقة فصل واحد داخل سجل منتدب: الشعب التي أُسندت إليه فيه، بأسمائها.
 * تُستدعى من موضعين — خانة فصل بعينها، أو السجل كاملاً — فبقيت واحدة كي لا
 * يختلف ما يقرؤه المستخدم باختلاف الطريق الذي وصل منه.
 */
function VisitingHistoryTermCard({ term, courseById, courseNumberOf }: {
  /* المشروع لا يحمّل @types/react، فلا يعرف المدقّق أن «key» سمة محجوزة لرياكت
     ولا تصل إلى الخصائص. إعلانها هنا يُسكت الخطأ دون أن يستعملها أحد. */
  key?: string;
  term: VisitingHistoryPerson["terms"][number];
  courseById: Map<number, AdCourse>;
  courseNumberOf: (row: FSchedule | null | undefined, course?: AdCourse | null) => string;
}) {
  return (
    <section className="visiting-history-term">
      <header>
        <span><CheckCircle2 aria-hidden="true" /><strong>{term.termName}</strong></span>
        <b>{countOf(Number(term.sections || 0), AR.section)}</b>
      </header>
      {term.items?.length ? (
        <div className="visiting-history-sections">
          {term.items.map((item, itemIndex) => {
            const course = courseById.get(Number(item.courseId));
            const courseName = course?.CourseName || item.courseName || "مقرر";
            const courseCode = courseNumberOf(null, course);
            return (
              <span key={`${term.termId}-${item.scheduleId || itemIndex}`}>
                <b>شعبة {item.sectionCode || "—"}</b>
                <small>{courseCode ? `${courseCode} · ` : ""}{courseName}<CourseTags courseId={item.courseId} /></small>
              </span>
            );
          })}
        </div>
      ) : (
        <small className="visiting-history-no-sections">مسجل ضمن منتدبي هذا الفصل دون شعبة محفوظة في الجدول.</small>
      )}
    </section>
  );
}

function QuerySkeleton() {
  return (
    <div className="query-skeleton" role="status" aria-busy="true">
      <span className="sr-only">يجري تنفيذ الاستعلام</span>
      {Array.from({ length: 7 }).map((_, i) => (
        <div className="qsk-row" key={i} style={{ ["--i" as any]: i }}>
          <span className="qsk-rank" />
          <span className="qsk-core">
            <i className="qsk-line" style={{ width: `${58 - (i % 3) * 10}%` }} />
            <i className="qsk-line qsk-dim" style={{ width: `${34 + (i % 4) * 8}%` }} />
          </span>
          <span className="qsk-time" />
          <span className="qsk-tag" />
        </div>
      ))}
    </div>
  );
}

const formatBriefDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("ar-KW-u-nu-latn", { timeZone: "Asia/Kuwait", weekday: "long", day: "numeric", month: "long" }).format(date);
};

/** Rows shown before the phone fold in the appointment list (display only). */
const QUERY_PHONE_HEAD = 6;

export default function Reports({ mode, user, scopes = [], roleId, canReadWorkspace = false, canSchedule = false, onOpenSchedule }: Props) {
  const planBadges = usePlanBadges();
  const prefKey = `schedule-unified-prefs-${user?.SystemUserId || 0}`;
  const scopeOwner = Number(user?.SystemUserId || 0);
  let saved: any = {};
  try { saved = JSON.parse(localStorage.getItem(prefKey) || "{}"); } catch { /* first run */ }
  /* رابطٌ مشارَك أو تقريرٌ محفوظ، وما أرسله البحث العام: يُقرآن مرةً عند الفتح. */
  const sharedOnOpen = useRef<SharedReportState | null | undefined>(undefined);
  if (sharedOnOpen.current === undefined) sharedOnOpen.current = takeSharedReport();
  const prefillOnOpen = useRef<ReportPrefill | null | undefined>(undefined);
  if (prefillOnOpen.current === undefined) prefillOnOpen.current = takeReportPrefill();
  /* عدسةٌ طلبتها شاشةٌ أخرى: تُقرأ مرةً في مرجع (لا في مُهيّئ الحالة الذي قد يُستدعى مرتين). */
  const lensRequestOnOpen = useRef<string | null | undefined>(undefined);
  if (lensRequestOnOpen.current === undefined) lensRequestOnOpen.current = takeLensRequest() || null;
  /* القاعة من البحث العام تصل نصّاً (رمز المبنى والقاعة): تُترجم إلى السجل الرسمي حين يصل. */
  const pendingPlace = useRef<{ building?: string; hall?: string } | null>(
    prefillOnOpen.current?.building ? { building: prefillOnOpen.current.building, hall: prefillOnOpen.current.hall } : null,
  );

  const isDeanReader = roleId === "dean" || roleId === "viceDean";
  const [lens, setLens] = useState<Lens>(() => sharedOnOpen.current
    ? initialLensFor(roleId, "reportDepartment", sharedOnOpen.current.lens)
    : initialLensFor(roleId, mode, lensRequestOnOpen.current || saved.lens));
  const [colleges, setColleges] = useState<AdCollege[]>([]);
  const [sections, setSections] = useState<AdSection[]>([]);
  const [terms, setTerms] = useState<AdTerm[]>([]);
  const [instructors, setInstructors] = useState<AdInstructor[]>([]);
  const [visitingIds, setVisitingIds] = useState<Set<number>>(new Set());
  const [directoryVisitingIds, setDirectoryVisitingIds] = useState<Set<number>>(new Set());
  const isVisitingInstructor = (id: number) => visitingIds.has(Number(id)) || directoryVisitingIds.has(Number(id));
  const [visitingHistory, setVisitingHistory] = useState<{ terms: Array<{ termId: number; termName: string }>; people: VisitingHistoryPerson[]; family?: VisitingTeachingData["family"]; complete?: boolean; key?: string } | null>(null);
  const [visitingHistoryLoading, setVisitingHistoryLoading] = useState(false);
  /* استعلام المنتدبين يقرأ القسم العلمي عبر كلياته (لا الكلية المختارة وحدها).
     يُحفظ مع مفتاح النطاق الذي طُلب له، فلا يظهر ردٌّ قديم تحت قسمٍ جديد. */
  const [visitingTeaching, setVisitingTeaching] = useState<VisitingTeachingData | null>(null);
  const [visitingTeachingError, setVisitingTeachingError] = useState("");
  /* ── نافذة السنوات ────────────────────────────────────────────────────────
   * الأرشيف يكبر ولا يصغر: خمس عشرة سنة تعني ثلاثين فصلاً، ولو صُفّت كلها في
   * عرض واحد لصار كل عمود شريطاً لا يُقرأ. فالنافذة تُظهر أحدث ما يُقارَن به
   * فعلاً، وما قبلها يُطوى في عمود واحد يحمل مجموعه — لا يضيع، ويُفتح بضغطة.
   */
  const [historyWindow, setHistoryWindow] = useState<number>(6);
  const [openHistoryCell, setOpenHistoryCell] = useState<string | null>(null);
  /* ── القسم الواحد في مواقع الفرع ──────────────────────────────────────────
   * القسم يُدرَّس في الرئيسي والجهراء والفحيحيل، ولكل موقع كلية مستقلة وجدول
   * منشور في مكانه — وهذا هو الصواب في البيانات. لكن رئيس القسم يريد أحياناً
   * أن يرى قسمه كله في وثيقة واحدة، لا ثلاث وثائق يجمعها بيده.
   *
   * فالمواقع تُشتق هنا من القوائم المحمّلة أصلاً (الكليات والأقسام)، بلا نداء
   * جديد ولا حقل جديد: بادئة كود الموقع هي الفرع، والقسم الشقيق يُعرف برمزه.
   * ولا يظهر شيء من هذا لقسم لا وجود له إلا في موقع واحد.
   */
  const [branchRows, setBranchRows] = useState<Record<string, FSchedule[]>>({});
  const [branchCourses, setBranchCourses] = useState<AdCourse[]>([]);
  /* J1: courses of sister colleges that the read rows carry but the chosen
     department's catalogue does not — fetched once per section, gaps only. */
  const [scopeGapCourses, setScopeGapCourses] = useState<AdCourse[]>([]);
  const scopeGapSectionsTried = useRef<Set<number>>(new Set());
  const [branchDenied, setBranchDenied] = useState<string[]>([]);
  const [branchBusy, setBranchBusy] = useState(false);
  /* نطاق التقارير: الموقع المفتوح وحده (الافتراضي) أو مواقع الفرع كلها. */
  /* أي زر تقرير فتح قائمة نطاقه الآن — والقائمة تُغلق بالضغط خارجها. */
  const [scopeMenu, setScopeMenu] = useState<"comprehensive" | "authority" | "instructor" | null>(null);
  /* تقرير التغييرات نفسه، بعمود الرقم المدني بعد اسم المدرس — يختاره زرّ البطاقة بجانب الزر الأصلي. */
  const [authorityCivil, setAuthorityCivil] = useState(false);
  const [comprehensiveChoiceId, setComprehensiveChoiceId] = useState<ComprehensiveChoiceId | null>(null);
  const [authorityChoiceId, setAuthorityChoiceId] = useState<AuthorityChoiceId | "since" | null>(null);
  /* «منذ متى؟» تحت «تقرير تغييرات الجدول»: الوقتُ المختار، وورقتُه حين تُطبع (FR-RPT-063). */
  const [sinceChoice, setSinceChoice] = useState<ChangesSinceChoice>({ mode: "today" });
  const [sinceSheet, setSinceSheet] = useState<SinceSheet | null>(null);
  const [sinceTruncatedAt, setSinceTruncatedAt] = useState<string | null | undefined>(undefined);
  const [printRowsOverride, setPrintRowsOverride] = useState<FSchedule[] | null>(null);
  const [printCollegeOverride, setPrintCollegeOverride] = useState("");
  const [courses, setCourses] = useState<AdCourse[]>([]);
  const [all, setAll] = useState<FSchedule[]>([]);
  const [siteLoadRead, setSiteLoadRead] = useState<{ termId: number; rows: FSchedule[]; denied: string[]; loading: boolean } | null>(null);
  /* الطباعة الموفّرة للحبر: اختيارٌ يبقى (لكل متصفح)، ويقرؤه أمرُ الطباعة لحظتَه (المرجع لا الحال: الأمر متزامنٌ في اللمسة). */
  const [instructorScope, setInstructorScope] = useState<"college" | "all-colleges">("college");
  const [inkSave, setInkSave] = useState(() => safeStorage.get("schedule-print-ink") === "1");
  const inkRef = useRef(inkSave);
  inkRef.current = inkSave;
  const chooseInk = (on: boolean) => { inkRef.current = on; setInkSave(on); safeStorage.set("schedule-print-ink", on ? "1" : "0"); };
  const [expandedCourseRoomIds, setExpandedCourseRoomIds] = useState<Set<number>>(() => new Set());
  const [expandedCourseLoadIds, setExpandedCourseLoadIds] = useState<Set<number>>(() => new Set());
  /* صفةُ كل قسمٍ لمن يرى النهائيَّ وحده («accepted» | «historical»)، من ترويسة
     الخادم. فارغةٌ لغير العميدين. */
  const [finality, setFinality] = useState<Record<string, "accepted" | "historical">>({});
  /* لحظةُ آخر قراءةٍ ناجحة للنطاق — ليُحكم على «فارغ» بعد القراءة لا قبلها. */
  const [scopeReadAt, setScopeReadAt] = useState(0);
  const historicalScopeCount = useMemo(() => Object.values(finality).filter(value => value === "historical").length, [finality]);
  const [locationRegistry, setLocationRegistry] = useState<{buildings:MasterBuilding[];rooms:MasterRoom[];roomTypeScopes?:Record<string,number[]>}>({buildings:[],rooms:[]});
  const [filters, setFilters] = useState<Filters>(() => ({
    ...fresh(),
    ...(saved.filters || {}),
    // النطاق الأكاديمي (الكلية/القسم/الفصل) واحدٌ للمنتج كله ومحفوظٌ في موضعٍ
    // واحد (src/utils/sharedScope.ts) — لا نسخةَ منه في تفضيلات الاستعلامات.
    ...(({ collegeId, sectionId, termId }) => ({ collegeId, sectionId, termId }))(readSharedScope(scopeOwner)),
    instructorId: 0,
    instructorQuery: "",
    civil: "",
    building: cleanOptionText(saved.filters?.building || ""),
    hall: cleanOptionText(saved.filters?.hall || ""),
    /* الرابط المشارَك يحمل مرشّحاته كاملةً، وهو ما طلبه القارئ الآن. */
    ...(sharedOnOpen.current ? { ...fresh(), ...(sharedOnOpen.current.f || {}), collegeId: 0, sectionId: 0, termId: 0 } as Partial<Filters> : {}),
    ...(prefillOnOpen.current ? {
      instructorId: prefillOnOpen.current.instructorId || 0,
      courseId: prefillOnOpen.current.courseId || 0,
      building: "", hall: "",
    } : {}),
  }));
  /* وثيقة «كل الفروع» تضم صفوف أقسامٍ عدة: يُحكم على كل صفٍّ بكليته وقسمه (قائمة الفصل)،
     وإن لم تصل القائمة فبقائمة النطاق المختار إن كان الصفُّ من نطاقها. */
  const { isVisiting: lookupVisiting } = useVisitingLookup(filters.termId);
  /* وسومُ الشخص الموحّدة على الشاشة (PersonChips): الاسم ← «منتدب» ← «🎓 تدريب» — والطباعة لا تحمل وسماً جديداً. */
  const trainees = useTrainees(filters.collegeId, filters.sectionId, filters.termId);
  const personChips = (id: unknown, visiting = isVisitingInstructor(Number(id))) => <PersonChips visiting={visiting} trainee={trainees.has(Number(id))} />;
  const bookRowIsVisiting = (row: FSchedule) => lookupVisiting(row.AdInstructorId, row.AdCollegeId, row.AdSectionId)
    || (Number(row.AdCollegeId) === Number(filters.collegeId) && (!filters.sectionId || Number(row.AdSectionId) === Number(filters.sectionId)) && visitingIds.has(Number(row.AdInstructorId)));
  /* مرشّحات الشاشة كما هي، لملفّ Excel (N12). */
  const excelQuery = useMemo(() => {
    const query = new URLSearchParams();
    const put = (key: string, value: unknown) => { if (value !== undefined && value !== null && value !== "" && value !== 0 && value !== false) query.set(key, String(value)); };
    put("termId", filters.termId); put("collegeId", filters.collegeId); put("sectionId", filters.sectionId);
    put("instructorId", filters.instructorId); put("courseId", filters.courseId); put("courseCode", filters.courseCode);
    put("building", filters.building); put("hall", filters.hall); put("civil", filters.civil); put("instructorQuery", filters.instructorQuery.trim());
    if (timeWindowState(filters.startTime, filters.endTime) === "ok") { put("startTime", filters.startTime); put("endTime", filters.endTime); }
    (["sun", "mon", "tue", "wed", "thr"] as const).forEach(day => { if (filters[day]) query.set(day, "true"); });
    return query.toString();
  }, [filters]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [printKind, setPrintKind] = useState<Exclude<PrintKind, null>>(() => (LENSES.some(x => x.id === saved.lens) ? saved.lens : LENS_FOR_MODE[mode] || "list"));
  /**
   * ── حال الاعتماد، للوثيقة الرسمية ──────────────────────────────────────
   *
   * تُقرأ مع النطاق لا عند الطباعة: أمر الطباعة يجب أن يكون فورياً — وقراءةٌ
   * شبكيةٌ بينه وبين ‎window.print()‎ هي ما تجعل المتصفّح يتجاهل الأمر أصلاً،
   * وهو عطبٌ عانى منه هذا النظام من قبل. فالحال حاضرةٌ قبل أن تُطلب.
   *
   * وفشلُ القراءة ليس عائقاً: الوثيقة تُطبع كما كانت دائماً، بخاناتٍ فارغة
   * وبلا ختم. فتقريرٌ بلا ختمٍ خيرٌ من تقريرٍ لا يُطبع.
   */
  const [printApproval, setPrintApproval] = useState<PrintApproval | null>(null);
  const [changesAppendix, setChangesAppendix] = useState<ChangesAppendix | null>(null);
  /** حال الاعتماد لكل قسمٍ في الفصل — تُقرأ مرّةً لميزان الأقسام كله. */
  const [termApprovals, setTermApprovals] = useState<Map<number, BalanceApprovalState> | null>(null);
  /** الفصلُ نفسه كما تقرؤه لوحة «مواعيد التسليم» — شريطُ قراءةٍ فوق الميزان. */
  const [deadlineView, setDeadlineView] = useState<{ termId: number; termDeadline?: string; rows: DeadlineRow[] } | null>(null);
  const [appendixBusy, setAppendixBusy] = useState(false);
  const [authorityReport, setAuthorityReport] = useState<AuthorityReport | null>(null);
  /* تقرير التغييرات للقسم كله: تقرير لكل موقع، مرتبة كما تُقرأ — الموقع
     المفتوح أولاً — وتُطبع كوثيقة واحدة بترقيم متصل. */
  const [authorityBook, setAuthorityBook] = useState<Array<{ site: BranchScope; report: AuthorityReport }> | null>(null);
  const [authorityReportBusy, setAuthorityReportBusy] = useState(false);
  const [authorityReportAvailable, setAuthorityReportAvailable] = useState(false);
  /* معرّفُ وثيقة الهيئة القائمة: يُحمل في ختم ورقة «منذ متى؟» كما يُحمل في ختم ورقتها. */
  const [authorityDraftId, setAuthorityDraftId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(150);
  /* Phone-width fold of the appointment list (display only). Follows the viewport. */
  const [phoneFold, setPhoneFold] = useState(() => isNarrowWorkspace());
  useEffect(() => {
    const sync = () => setPhoneFold(isNarrowWorkspace());
    sync();
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("orientationchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [directorySide, setDirectorySide] = useState<"rooms" | "teachers">("rooms");
  const [selectedResultId, setSelectedResultId] = useState<number | null>(null);
  const [occupancy, setOccupancy] = useState<any>(null);
  const [occupancyLoading, setOccupancyLoading] = useState(false);
  const [roomDay, setRoomDay] = useState<number | "week">("week");
  /* عدسة القاعات: «شبكة» كما كانت، أو «مجسّم» (نبض القاعات) للقراءة فقط. */
  const [roomPulse, setRoomPulse] = useState(false);
  /** Which square of the occupancy grid the reader asked about. */
  const [roomPick, setRoomPick] = useState<{ room: string; roomId?: string; point: number | null } | null>(null);
  /* «شكل الأسبوع» لأستاذ، ونافذة قاعةٍ من «الأكثر استخداماً» في نسبة الإشغال. */
  const [weekShapeFor, setWeekShapeFor] = useState<string | null>(null);
  const [roomInsightFor, setRoomInsightFor] = useState<{ name: string; roomId?: string; code: string; hall: string; utilization: number; sessions: number; site?: string } | null>(null);
  /* نسبة الإشغال: الموقع المفتوح أو عائلة القسم كلها، والخانة التي فُتحت. */
  const [occupancyScope, setOccupancyScope] = useState<"site" | "family">("site");
  const [occupancyPick, setOccupancyPick] = useState<{ day: number; hour: number | null } | null>(null);
  const [familyRead, setFamilyRead] = useState<{ key: string; rows: FSchedule[]; denied: string[]; loading: boolean } | null>(null);
  const [ask, setAsk] = useState("");
  const [askNote, setAskNote] = useState<string | null>(null);

  const isPowerAdmin = Boolean(user?.IsAdminUser || user?.SystemUserId === 1);
  const termsRef = useRef<AdTerm[]>([]);
  termsRef.current = terms;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  /* تبدّل الشاشة (mode) يفتح عدستها — بالدالّة نفسها التي تعرف الصفة (N2/N11).
     أوّلُ تشغيلٍ يأخذ ما قرّرته `initialLensFor` (محفوظةً أو ميزاناً للعميدين)
     ولا يمحوه بعدسة الشاشة الخام — كان يفعل، فيفتح العميدُ على قائمةٍ فارغة. */
  const modeSeen = useRef(false);
  useEffect(() => {
    if (modeSeen.current) {
      /* شاشةٌ أخرى من قائمة الاستعلامات تبدأ من أولها كاختيار تقريرٍ آخر (selectLens):
         مرشّحات الشاشة السابقة ونتيجتها المفتوحة وقائمة طباعتها لا تنتقل. يبقى النطاق. */
      setFilters(prev => ({ ...fresh(), collegeId: prev.collegeId, sectionId: prev.sectionId, termId: prev.termId }));
      setSelectedResultId(null);
      setScopeMenu(null);
      /* البحث العام قد يفتح الاستعلامات وهي مفتوحة أصلاً (تبديل الشاشة لا يعيد بناءها). */
      const prefill = takeReportPrefill();
      if (prefill) {
        setFilters(prev => ({ ...prev, instructorId: prefill.instructorId || 0, courseId: prefill.courseId || 0, building: "", hall: "", instructorQuery: "", civil: "" }));
        pendingPlace.current = prefill.building ? { building: prefill.building, hall: prefill.hall } : null;
      }
    }
    /* العدسةُ المطلوبة تبقى لأول شاشةٍ تُفتح فعلاً (قد تُبنى الاستعلاماتُ بشاشةٍ ثم تتبدّل). */
    const asked = lensRequestOnOpen.current || takeLensRequest();
    if (modeSeen.current) lensRequestOnOpen.current = null;
    const nextLens = modeSeen.current ? initialLensFor(roleId, mode, asked) : lens;
    modeSeen.current = true;
    setLens(nextLens);
    setPrintKind(nextLens === "decision" ? "list" : nextLens);
  }, [mode]);
  useEffect(() => {
    // Persist the whole filter set, not just scope — every active chip
    // (instructor, course, civil id, time window, days) survives a reload and a
    // closed detail, matching the restore which already spreads all of them.
    // The academic scope is not part of it: that lives in the shared scope
    // (src/utils/sharedScope.ts), written only when the reader picks.
    const { collegeId: _college, sectionId: _section, termId: _term, ...rest } = filters;
    safeStorage.set(prefKey, JSON.stringify({ lens, filters: rest }));
  }, [prefKey, lens, filters]);
  /* ── الخروج من الاستعلامات يصفّرها ─────────────────────────────────────────
     ما حُفظ أعلاه يبقى لإعادة تحميل الصفحة وحدها. فإن غادر القارئ إلى شاشةٍ
     أخرى ثم عاد، فتحت الاستعلامات من أولها: بلا عدسةٍ سابقة ولا مرشّحٍ عالق
     (يومٌ أو أستاذٌ أو قاعة). والنطاق الأكاديمي المشترك، والتقارير المحفوظة،
     وموفّر الحبر تفضيلاتٌ في مواضعها، فلا تُمسّ. */
  useEffect(() => () => { safeStorage.remove(prefKey); }, [prefKey]);
  /* يكتب ما اختاره القارئ بيده في النطاق المشترك، ويضعه في المرشّحات. */
  const sharedScope = useSharedScope((incoming) => {
    if (!termsRef.current.length) return;
    const next = resolveSharedScope(incoming, { scopes, isAdmin: isPowerAdmin, colleges, sections, terms: termsRef.current, fallbackTermId: filtersRef.current.termId });
    setFilters(prev => ({ ...prev, ...next }));
  }, scopeOwner);
  const pickScope = (patch: { collegeId?: number; sectionId?: number; termId?: number }) => {
    sharedScope.pick(patch);
    setFilters(prev => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    /* نداءٌ واحد لحالات الفصل كله، لا نداءٌ لكل قسم: كليةٌ فيها عشرون قسماً
       كانت ستكلّف عشرين رحلةً في كل فتحةِ شاشة. ويُقرأ فقط حين تكون العدسة
       ميزانَ الأقسام — فمن ينظر في القاعات لا شأن له بحال الاعتماد. */
    if (lens !== "balance" || !filters.termId) { setTermApprovals(null); return; }
    const controller = new AbortController();
    /* الحالات لكل كليات النطاق، لا للكلية المختارة وحدها (N4): الميزان يعرض
       أقسام النطاق كله، وعميدٌ بكليتين لم يختر واحدةً كان يرى أقسام الثانية
       «قيد الإعداد» وهي معتمدة. والخادم يُصفّي بالنطاق. */
    const query = new URLSearchParams({ termId: String(filters.termId) });
    fetch(`/api/approvals/term?${query}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!data?.approvals) { setTermApprovals(null); return; }
        const entry = (row: any): [number, BalanceApprovalState] => [
          Number(row.AdSectionId),
          {
            status: row.status,
            /* التأخّر من الخادم، بالقاعدة الواحدة (src/utils/lateness.ts). */
            late: Boolean(row.late),
            round: Number(row.currentRound || 0),
            deadline: row.deadline?.effective,
            daysLeft: typeof row.deadline?.daysLeft === "number" ? row.deadline.daysLeft : undefined,
            sectionName: row.sectionName, collegeName: row.collegeName, collegeId: Number(row.AdCollegeId || 0),
          },
        ];
        setTermApprovals(new Map([...data.approvals.map(entry), ...(data.notStarted || []).map(entry)]));
        setDeadlineView({ termId: Number(filters.termId), termDeadline: data.termDeadline || undefined, rows: termDeadlineRows(data) });
      })
      .catch(() => setTermApprovals(null));
    return () => controller.abort();
  }, [lens, filters.termId]);

  useEffect(() => {
    const { collegeId, sectionId, termId } = filters;
    if (!collegeId || !sectionId || !termId) { setPrintApproval(null); return; }
    const controller = new AbortController();
    fetch(`/api/approvals?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!data?.approval) { setPrintApproval(null); return; }
        setPrintApproval({
          status: data.approval.status,
          statusLabel: data.statusLabel || "",
          round: Number(data.approval.currentRound || 0),
          signatures: data.approval.signatures || [],
          acceptedAt: (data.approval.rounds || []).map((round: any) => round.acceptedAt).filter(Boolean).pop(),
        });
      })
      .catch(() => setPrintApproval(null));
    return () => controller.abort();
  }, [filters.collegeId, filters.sectionId, filters.termId]);
  useEffect(() => {
    if(!filters.collegeId){ setLocationRegistry({buildings:[],rooms:[]}); return; }
    const controller=new AbortController();
    const qs=new URLSearchParams({collegeId:String(filters.collegeId)});
    if(filters.sectionId)qs.set("sectionId",String(filters.sectionId));
    /* الفصلُ يُحضر القاعات المستعارة المعتمدة أيضاً، فلا يضيع نوعُ قاعةٍ مستعارة من «المقررات × القاعات». */
    if(filters.termId)qs.set("termId",String(filters.termId));
    fetch(`/api/location-registry?${qs}`,{signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error("تعذر تحميل سجل المباني والقاعات");return response.json();})
      .then(data=>setLocationRegistry({buildings:Array.isArray(data.buildings)?data.buildings:[],rooms:Array.isArray(data.rooms)?data.rooms:[],roomTypeScopes:data.roomTypeScopes}))
      .catch(error=>{if(error?.name!=="AbortError")setError(String(error?.message||error));});
    return()=>controller.abort();
  },[filters.collegeId,filters.sectionId,filters.termId]);
  /* قاعةٌ وصلت من البحث العام نصّاً: تُترجم إلى معرّف السجل الرسمي متى وصل السجل. */
  useEffect(() => {
    const wanted = pendingPlace.current;
    if (!wanted?.building || !locationRegistry.buildings.length) return;
    const key = optionKey(wanted.building);
    const building = locationRegistry.buildings.find(item => optionKey(item.officialCode) === key || optionKey(buildingNumberLabel(item)) === key);
    if (!building) return;
    const room = wanted.hall ? locationRegistry.rooms.find(item => item.buildingId === building.id && optionKey(item.canonicalCode) === optionKey(wanted.hall)) : undefined;
    pendingPlace.current = null;
    setFilters(prev => ({ ...prev, building: building.id, hall: room?.id || "" }));
  }, [locationRegistry]);

  useEffect(() => {
    /* مستوى الكلية مقبول (N7): الخادم يجيزه لمن يغطّي الكلية كلها. */
    if(!filters.collegeId||!filters.termId){setVisitingIds(new Set());return;}
    const controller=new AbortController();
    const qs=new URLSearchParams({collegeId:String(filters.collegeId),termId:String(filters.termId)});
    if(filters.sectionId)qs.set("sectionId",String(filters.sectionId));
    fetch(`/api/reports/visiting-roster?${qs}`,{signal:controller.signal})
      .then(response=>response.ok?response.json():{instructorIds:[]})
      .then(data=>setVisitingIds(new Set((Array.isArray(data?.instructorIds)?data.instructorIds:[]).map(Number).filter(Boolean))))
      .catch(error=>{if(error?.name!=="AbortError")setVisitingIds(new Set());});
    return()=>controller.abort();
  },[filters.collegeId,filters.sectionId,filters.termId]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/delegates", { signal: controller.signal })
      .then(response => response.ok ? response.json() : { instructorIds: [] })
      .then(data => setDirectoryVisitingIds(new Set((Array.isArray(data?.instructorIds) ? data.instructorIds : []).map(Number).filter(Boolean))))
      .catch(error => { if (error?.name !== "AbortError") setDirectoryVisitingIds(new Set()); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const key=`${filters.collegeId}:${filters.sectionId}:${filters.termId}`;
    setVisitingTeaching(previous=>previous?.key===key?previous:null);
    setVisitingTeachingError("");
    if(lens!=="visiting"||!filters.collegeId||!filters.sectionId||!filters.termId)return;
    const controller=new AbortController();
    const qs=new URLSearchParams({collegeId:String(filters.collegeId),sectionId:String(filters.sectionId),termId:String(filters.termId)});
    fetch(`/api/reports/visiting-teaching?${qs}`,{signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error((await response.json().catch(()=>null))?.error||"تعذر تحميل تدريس المنتدبين عبر كليات القسم");return response.json();})
      .then(data=>setVisitingTeaching({
        key,
        family:Array.isArray(data?.family)?data.family:[],
        complete:data?.complete!==false,
        instructorIds:(Array.isArray(data?.instructorIds)?data.instructorIds:[]).map(Number).filter(Boolean),
        instructors:Array.isArray(data?.instructors)?data.instructors:[],
        rows:Array.isArray(data?.rows)?data.rows:[],
      }))
      .catch(error=>{if(error?.name!=="AbortError"){setVisitingTeaching(null);setVisitingTeachingError(String(error?.message||error));}});
    return()=>controller.abort();
  },[lens,filters.collegeId,filters.sectionId,filters.termId]);

  useEffect(() => {
    setVisitingHistory(previous=>previous?.key===`${filters.collegeId}:${filters.sectionId}`?previous:null);
    if(lens!=="visitingHistory"||!filters.collegeId){return;}
    const controller=new AbortController();
    const qs=new URLSearchParams({collegeId:String(filters.collegeId)});
    if(filters.sectionId)qs.set("sectionId",String(filters.sectionId));
    setVisitingHistoryLoading(true);
    fetch(`/api/reports/visiting-history?${qs}`,{signal:controller.signal})
      .then(response=>{if(!response.ok)throw new Error("تعذر تحميل تاريخ المنتدبين");return response.json();})
      .then(data=>setVisitingHistory({
        terms:Array.isArray(data?.terms)?data.terms:[],
        people:Array.isArray(data?.people)?data.people:[],
        family:Array.isArray(data?.family)?data.family:[],
        complete:data?.complete!==false,
        key:`${filters.collegeId}:${filters.sectionId}`,
      }))
      .catch(error=>{if(error?.name!=="AbortError"){setVisitingHistory(null);setError(String(error?.message||error));}})
      .finally(()=>{if(!controller.signal.aborted)setVisitingHistoryLoading(false);});
    return()=>controller.abort();
  },[lens,filters.collegeId,filters.sectionId]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const responses = await Promise.all(["colleges", "sections", "terms", "instructors", "courses"].map(x => fetch(`/api/${x}`)));
        if (responses.some(r => !r.ok)) throw new Error("تعذر تحميل البيانات");
        const data = await Promise.all(responses.map(r => r.json()));
        const sortedTerms = sortTermsNewest<AdTerm>(data[2]);
        setColleges(sortByName(data[0], (row: AdCollege) => row.AdCollegeName));
        setSections(sortByName(data[1], (row: AdSection) => row.AdSectionName));
        setTerms(sortedTerms);
        setInstructors(sortByName(data[3], (row: AdInstructor) => row.AdInstructorName));
        setCourses(sortByName(data[4], (row: AdCourse) => row.CourseName));
        // Keep the last academic workspace active after login/navigation. The
        // old code restored it in useState and then immediately zeroed it here,
        // which is why Reports looked like a first visit every time.
        /* الإشعار يفتح على قسمه (N16): يتقدّم على آخر نطاقٍ محفوظ، ثم يمرّ
           بالتصفية نفسها — فلا يفتح تركيزٌ ما لا يملكه القارئ. */
        const focus = takeNotifyFocus("reportDepartment");
        if (focus) {
          setFocusSectionId(focus.sectionId || 0);
          if (isDeanReader || roleId === "registrarDean") setLens("balance");
        }
        setFilters(prev => {
          /* الإشعار كتب هدفه في النطاق المشترك (takeNotifyFocus)، فيُقرأ منه. */
          const shared = sharedOnOpen.current;
          const stored = shared && (shared.c || shared.t)
            ? { collegeId: shared.c, sectionId: shared.s, termId: shared.t }
            : focus ? readSharedScope(scopeOwner) : { collegeId: prev.collegeId, sectionId: prev.sectionId, termId: prev.termId };
          /* فصلٌ محفوظٌ زال → الجاري تشغيلياً (لا أحدثُ فصلٍ قد يكون قيد الإعداد
             وفارغاً، كما في لوحة البداية)؛ ولا فصلَ محفوظاً → العميدان يفتحان على
             الفصل الجاري مباشرة: لا يُسألان عن فصلٍ قبل أن يريا شيئاً. */
          const fallbackTermId = stored.termId
            ? Number(currentTermId(sortedTerms as any) || sortedTerms[0]?.AdTermId || 0)
            : (roleId === "dean" || roleId === "viceDean") ? currentTermId(sortedTerms as any) : 0;
          const scoped = resolveSharedScope(stored, { scopes, isAdmin: isPowerAdmin, colleges: data[0], sections: data[1], terms: sortedTerms, fallbackTermId });
          return { ...prev, ...scoped };
        });
      } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    })();
  }, []);

  /** Once a department is chosen, its own courses replace the whole catalogue. */
  useEffect(() => {
    if (!filters.sectionId) return;
    let alive = true;
    fetch(`/api/courses?sectionId=${filters.sectionId}`)
      .then(response => (response.ok ? response.json() : null))
      .then(list => {
        if (!alive || !Array.isArray(list) || !list.length) return;
        setCourses(sortByName(list, (row: AdCourse) => row.CourseName));
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [filters.sectionId]);

  /**
   * The scope's rows, re-read when the scope changes — and when a colleague
   * changes the schedule underneath it.
   *
   * `pending` exists because switching department used to leave the previous
   * scope's answer on screen, complete with its count and a live print button,
   * until the new payload arrived — a report printed in that window carries the
   * wrong department's name over the right department's heading.
   */
  const [pending, setPending] = useState(false);
  const [liveNudge, setLiveNudge] = useState(false);
  /* التحديث بطلب القارئ: يعيد قراءة الميزان مع الصفوف، ولا شيء يتحرّك تحت يده قبل أن يطلب. */
  const [refreshTick, setRefreshTick] = useState(0);
  /* الإشارة الحية تسأل من جديد «هل لملف الهيئة نسخة؟» — سؤالٌ لا يغيّر ما على الشاشة. */
  const [authorityTick, setAuthorityTick] = useState(0);
  const reportEventsRef = useRef<(() => void) | null>(null);
  /**
   * ميزان الأقسام — every department of the term on one line each.
   *
   * Read only when the lens is opened, because it is the one reading that
   * deliberately steps outside the chosen scope, and only the main
   * administrator may ask for it at all.
   */
  const [balance, setBalance] = useState<any>(null);
  const [balanceSort, setBalanceSort] = useState<{ key: string; desc: boolean }>({ key: "rows", desc: true });
  /** القسم الذي فُتح عليه التقرير من إشعار — يُبرَز في الميزان (N16/N20). */
  const [focusSectionId, setFocusSectionId] = useState(0);
  const readScope = useCallback((signal?: AbortSignal, quiet = false) => {
    if (!filters.collegeId || !filters.termId) { setAll([]); return Promise.resolve(); }
    const query = new URLSearchParams({ termId: String(filters.termId) });
    if (filters.collegeId) query.set("collegeId", String(filters.collegeId));
    if (filters.sectionId) query.set("sectionId", String(filters.sectionId));
    if (!quiet) setPending(true);
    return fetch(`/api/schedules?${query}`, { signal })
      .then(response => {
        if (!response.ok) throw new Error("تعذر تحميل مواعيد النطاق الحالي");
        let nextFinality: Record<string, "accepted" | "historical"> = {};
        try { nextFinality = JSON.parse(response.headers.get("X-Schedule-Finality") || "{}") || {}; } catch { nextFinality = {}; }
        setFinality(nextFinality);
        return response.json();
      })
      .then(rows => {
        setAll(rows);
        setScopeReadAt(Date.now());
        setLiveNudge(false);
        // A read that worked is the end of the previous failure. The banner used
        // to be set three times and cleared never, so one hiccup pinned a red
        // notice to the screen for the rest of the session.
        setError(null);
      })
      .catch((e: any) => { if (e?.name !== "AbortError") setError(e.message); })
      .finally(() => { if (!quiet) setPending(false); });
  }, [filters.collegeId, filters.sectionId, filters.termId]);

  useEffect(() => {
    if (!filters.collegeId || !filters.termId) { setAll([]); return; }
    const controller = new AbortController();
    void readScope(controller.signal);
    return () => controller.abort();
  }, [readScope, filters.termId]);

  /**
   * A report is a photograph of a moving thing.
   *
   * The schedule workspace refreshes itself the moment anyone saves; this screen
   * did not, so a coordinator could print a departmental sheet from rows that
   * changed ten minutes ago while the schedule tab beside it showed the change
   * live. The same channel is used here — but a report is often mid-read or
   * mid-print, so nothing moves under the reader's hands: a quiet line offers
   * the refresh and the reader decides when to take it.
   */
  /* The balance lens exists only for the account that can act on it. */
  const shownLenses = useMemo(() => {
    const allowed = roleId ? ROLE_LENSES[roleId] : undefined;
    if (allowed) {
      /* الترتيب ترتيبُ الصفة لا ترتيبُ الجدول الأصلي: أوّلُ ما في القائمة هو
         ما يُفتح عليه، فيجب أن يكون الجواب لا مقدّمةً له. */
      return allowed
        .map(id => LENSES.find(item => item.id === id))
        .filter((item): item is typeof LENSES[number] => Boolean(item));
    }
    return LENSES.filter(item => item.id !== "visitingHistory" && (item.id !== "balance" || isPowerAdmin) && (item.id !== "decision" || canSeeDecisionBoard({ roleId, isPowerAdmin })));
  }, [isPowerAdmin, roleId]);
  const shownLensesRef = useRef(shownLenses);
  shownLensesRef.current = shownLenses;
  /* العدسة المختارة قد تكون محفوظةً من صفةٍ سابقة أو من قبل هذه الإضافة:
     تُردّ إلى أول ما هو متاح بدل أن تُعرض شاشةٌ فارغة بلا سبب ظاهر. */
  useEffect(() => {
    if (!shownLenses.length) return;
    if (shownLenses.some(item => item.id === lens)) return;
    /* «كل الفصول» وجهٌ ثانٍ لعدسة المنتدبين، يُبلغ من مفتاحها لا من شريط
       العدسات: من يملك «المنتدبين» يملكه (N7) — وكان يُردّ فوراً إلى الأولى. */
    if (lens === "visitingHistory" && shownLenses.some(item => item.id === "visiting")) return;
    setLens(shownLenses[0].id);
  }, [shownLenses, lens]);
  /* العميدان على قائمةٍ محفوظة ولا جدولَ معتمداً بعد: تُفتح الموازين مرّةً
     واحدة بدل شاشةٍ فارغة. مرّةً واحدة — من عاد إلى القائمة بنفسه لا يُردّ. */
  const autoBalanceDone = useRef(false);
  useEffect(() => {
    if (!isDeanReader || autoBalanceDone.current || !scopeReadAt) return;
    autoBalanceDone.current = true;
    if (lens === "list" && !all.length && shownLenses.some(item => item.id === "balance")) setLens("balance");
  }, [isDeanReader, scopeReadAt, lens, all.length, shownLenses]);
  useEffect(() => {
    if (lens !== "balance" || !filters.termId) return;
    const controller = new AbortController();
    fetch(`/api/reports/department-balance?termId=${filters.termId}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(data => { if (data) { setBalance(data); setError(null); } })
      .catch((e: any) => { if (e?.name !== "AbortError") setError("تعذّر قراءة ميزان الأقسام"); });
    return () => controller.abort();
  }, [lens, filters.termId, refreshTick]);

  const closeReportEvents = useCallback(() => {
    const stop = reportEventsRef.current;
    if (!stop) return;
    stop();
    reportEventsRef.current = null;
  }, []);
  /* Listening, not streaming: a report has no presence to show, so it never
     needed a line of its own held open — the tab's pulse (utils/livePulse.ts)
     says when a timetable changed anywhere, within seconds. The names stay,
     because printing pauses and resumes the listening by them. */
  const openReportEvents = useCallback(() => {
    if (reportEventsRef.current) return;
    reportEventsRef.current = onLiveSignal(["schedules"], () => {
      /* لا يتحرّك شيءٌ تحت يد القارئ (FR-RPT-032): كانت الإشارة تعيد قراءة الصفوف
         بهدوء فتمحو سطر «اضغط للتحديث» في اللحظة نفسها — فيتغيّر التقرير وهو يُقرأ
         أو يُطبع، ولا يعرف القارئ أنه تغيّر. فالسطر يبقى حتى يضغطه، والذي يُسأل
         الآن هو وجود ملف الهيئة وحده (زرّ التقرير لا يُبقى على شيءٍ زال). */
      setLiveNudge(true);
      setAuthorityTick(tick => tick + 1);
    });
  }, []);
  const refreshNow = useCallback(() => {
    setError(null);
    setRefreshTick(tick => tick + 1);
    void readScope();
  }, [readScope]);
  /* The listening sleeps with the tab (see pageAwake.ts); waking re-reads once
     so nothing saved during the sleep is missed. */
  const pageAwake = usePageAwake();
  const reportStreamOpenedBefore = useRef(false);
  useEffect(() => {
    if (!pageAwake) return;
    if (reportStreamOpenedBefore.current) void readScope(undefined, true);
    reportStreamOpenedBefore.current = true;
    openReportEvents();
    return closeReportEvents;
  }, [pageAwake, openReportEvents, closeReportEvents, readScope]);

  useEffect(() => {
    if (!sections.length || isPowerAdmin || !filters.collegeId) return;
    setFilters(prev => {
      const next = coerceScopeValues(scopes, prev.collegeId, prev.sectionId, false);
      if (next.collegeId === prev.collegeId && next.sectionId === prev.sectionId) return prev;
      return { ...prev, collegeId: next.collegeId, sectionId: next.sectionId };
    });
  }, [sections.length, scopes, isPowerAdmin, filters.collegeId]);

  const scopeState = resolveScopeSelection(scopes, filters.collegeId, isPowerAdmin);
  const baseScope = resolveScopeSelection(scopes, 0, isPowerAdmin);
  /* قسمٌ واحد في الكلية المختارة: لا منتقيَ للقسم، والقيمة تبقى في المرشّحات. */
  const soleDepartment = singleDepartmentOf(scopes, filters.collegeId, isPowerAdmin);
  const collegeOptions = useMemo(() => dedupeVisibleOptions(
    sortByName(isPowerAdmin ? colleges : colleges.filter(c => baseScope.collegeIds.includes(Number(c.AdCollegeId))), (c: AdCollege) => c.AdCollegeName),
    row => optionKey(row.AdCollegeName), filters.collegeId, row => Number(row.AdCollegeId),
  ), [colleges, isPowerAdmin, baseScope.collegeIds.join("|"), filters.collegeId]);
  /* تقرير العدالة مقيد بالقسم المختار: نظير القسم نفسه (رمز القسم) في كل
     موقع رسمي، ويشمل البنين والبنات عند وجود القسم فيهما. لا نجلب بقية
     أقسام الكلية حتى لو كان القارئ مشرفاً عاماً. */
  const siteLoadScopes = useMemo(() => {
    return departmentSiteScopes(sections, filters.sectionId);
  }, [sections, filters.sectionId]);
  const siteLoadScopeKey = siteLoadScopes.map(scope => `${scope.collegeId}:${scope.sectionId}`).join("|");
  useEffect(() => {
    if (lens !== "courseLoad" || !filters.termId || !siteLoadScopes.length) {
      if (lens === "courseLoad") setSiteLoadRead({ termId: filters.termId, rows: [], denied: [], loading: false });
      return;
    }
    const controller = new AbortController();
    const termId = filters.termId;
    setSiteLoadRead({ termId, rows: [], denied: [], loading: true });
    void Promise.all(siteLoadScopes.map(async ({ collegeId, sectionId }) => {
      try {
        const response = await fetch(`/api/schedules?termId=${termId}&collegeId=${collegeId}&sectionId=${sectionId}`, { signal: controller.signal });
        if (!response.ok) return { collegeId, rows: [] as FSchedule[], denied: true };
        const rows = await response.json() as FSchedule[];
        return { collegeId, rows: rows.filter(row => Number(row.AdCollegeId) === collegeId && Number(row.AdSectionId) === sectionId), denied: false };
      } catch { return { collegeId, rows: [] as FSchedule[], denied: true }; }
    })).then(parts => {
      if (controller.signal.aborted) return;
      setSiteLoadRead({ termId, rows: parts.flatMap(part => part.rows),
        denied: parts.filter(part => part.denied).map(part => collegeById.get(part.collegeId)?.AdCollegeName || String(part.collegeId)), loading: false });
    }).catch(() => { if (!controller.signal.aborted) setSiteLoadRead({ termId, rows: [], denied: [], loading: false }); });
    return () => controller.abort();
  }, [lens, filters.termId, siteLoadScopeKey, filters.sectionId]);

  /* ── عائلة القسم لنسبة الإشغال ──────────────────────────────────────────
     القسم نفسه في كل كلياته (departmentFamily — الموضع الوحيد لقاعدة العائلة).
     تُقرأ كل كليةٍ من /api/schedules، فالخادم يقصرها على صلاحية الحساب؛ وما
     رُدّ منها يُقال على الشاشة لا يُسكت عنه. */
  const familyScopes = useMemo(() => (
    filters.collegeId && filters.sectionId ? departmentFamily(sections, filters.collegeId, filters.sectionId) : []
  ), [sections, filters.collegeId, filters.sectionId]);
  const familyKey = `${filters.termId}|${familyScopes.map(scope => `${scope.collegeId}:${scope.sectionId}`).join("|")}`;
  /* وتُقرأ من جديد مع كل تحديثٍ لبيانات النطاق (`all`: الإشارة الحية وزرّ
     التحديث كلاهما يمرّ بـ readScope): عائلةٌ قُرئت مرةً لا تبقى على محاضراتٍ
     حُذفت أو نُقلت. وما قُرئ قبلُ يبقى ظاهراً أثناء القراءة، فلا تنطفئ الشبكة. */
  useEffect(() => {
    if (lens !== "occupancy" || occupancyScope !== "family" || !filters.termId || familyScopes.length < 2) return;
    const controller = new AbortController();
    const termId = filters.termId;
    setFamilyRead(previous => previous?.key === familyKey
      ? { ...previous, loading: true }
      : { key: familyKey, rows: [], denied: [], loading: true });
    void Promise.all(familyScopes.map(async ({ collegeId, sectionId }) => {
      try {
        const response = await fetch(`/api/schedules?termId=${termId}&collegeId=${collegeId}&sectionId=${sectionId}`, { signal: controller.signal });
        if (!response.ok) return { collegeId, rows: [] as FSchedule[], denied: true };
        const rows = await response.json() as FSchedule[];
        return { collegeId, rows: rows.filter(row => Number(row.AdCollegeId) === collegeId && Number(row.AdSectionId) === sectionId), denied: false };
      } catch { return { collegeId, rows: [] as FSchedule[], denied: true }; }
    })).then(parts => {
      if (controller.signal.aborted) return;
      setFamilyRead({ key: familyKey, rows: parts.flatMap(part => part.rows),
        denied: parts.filter(part => part.denied).map(part => collegeById.get(part.collegeId)?.AdCollegeName || String(part.collegeId)), loading: false });
    }).catch(() => { if (!controller.signal.aborted) setFamilyRead({ key: familyKey, rows: [], denied: [], loading: false }); });
    return () => controller.abort();
  }, [lens, occupancyScope, familyKey, all]);
  const sectionOptions = useMemo(() => dedupeVisibleOptions(
    sortByName(sections.filter(s => (!filters.collegeId || s.AdCollegeId === filters.collegeId) && (isPowerAdmin || scopeState.sectionIds.includes(Number(s.AdSectionId)))), (s: AdSection) => s.AdSectionName),
    row => `${Number(row.AdCollegeId) || 0}|${optionKey(row.AdSectionName)}`, filters.sectionId, row => Number(row.AdSectionId),
  ), [sections, filters.collegeId, filters.sectionId, isPowerAdmin, scopeState.sectionIds.join("|")]);
  const sectionOptionLabel = useMemo(() => sectionLabels(sectionOptions, colleges), [sectionOptions, colleges]);
  /* ── ورقة «لوحة القرار» ─────────────────────────────────────────────────
     كل قسمٍ في اللوحة يبلّغ بما يعرضه (DecisionBoard → onPrintData)، موسوماً
     بكليته وفصله؛ والورقة تأخذ أقسام النطاق الحالي وحدها وبترتيب اللوحة. */
  const [decisionPrintData, setDecisionPrintData] = useState<Record<string, DecisionBoardPrintDepartment>>({});
  const reportDecisionDepartment = useCallback((entry: DecisionBoardPrintDepartment) => {
    setDecisionPrintData(previous => ({ ...previous, [`${entry.collegeId}:${entry.termId}:${entry.sectionId}`]: entry }));
  }, []);
  const decisionPrintDepartments = useMemo(() => {
    const scope = decisionBoardScope({ roleId, isPowerAdmin, scopes }, { collegeId: filters.collegeId, sectionId: filters.sectionId, sections: sectionOptions });
    if (scope.kind === "none" || !filters.termId) return [] as DecisionBoardPrintDepartment[];
    return sectionOptions
      .filter(section => scope.sectionIds.includes(Number(section.AdSectionId)))
      .map(section => decisionPrintData[`${filters.collegeId}:${filters.termId}:${Number(section.AdSectionId)}`])
      .filter((entry): entry is DecisionBoardPrintDepartment => Boolean(entry));
  }, [decisionPrintData, roleId, isPowerAdmin, scopes, filters.collegeId, filters.sectionId, filters.termId, sectionOptions]);
  /**
   * A course can exist more than once in imported catalogues (different legacy
   * IDs / code variants) while carrying the exact same visible name inside the
   * same department.  The report selector is a human-facing list, so one
   * visible course must be one option.  Keep the department in the key to avoid
   * collapsing genuinely different departments when an administrator is
   * working across the college.
   */
  const courseIdentityKey = useCallback((row: AdCourse) => {
    const sectionId = Number(row.AdSectionId) || 0;
    const visibleName = optionKey(row.CourseName);
    const fallbackCode = optionKey(row.CourseCode);
    return `${sectionId}|${visibleName || fallbackCode}`;
  }, []);
  const rowLocation = useCallback((row: FSchedule) => {
    let building = row.buildingId ? locationRegistry.buildings.find(item => item.id === row.buildingId) : undefined;
    if (!building && row.AdRoomCode) {
      const resolved = resolveBuilding(locationRegistry, row.AdRoomCode, { collegeId:Number(row.AdCollegeId)||undefined, sectionId:Number(row.AdSectionId)||undefined });
      if (resolved.status === "CONFIRMED") building = resolved.value;
    }
    let room = row.roomId ? locationRegistry.rooms.find(item => item.id === row.roomId) : undefined;
    if (!room && building && row.AdRoomHall) {
      const resolved = resolveRoom(locationRegistry, row.AdRoomHall, building.id, { collegeId:Number(row.AdCollegeId)||undefined, sectionId:Number(row.AdSectionId)||undefined, buildingId:building.id });
      if (resolved.status === "CONFIRMED") room = resolved.value;
    }
    return { building, room };
  }, [locationRegistry]);
  const rowMatchesBuilding = useCallback((row: FSchedule, buildingId: string) => !buildingId || rowLocation(row).building?.id === buildingId, [rowLocation]);
  const rowMatchesRoom = useCallback((row: FSchedule, roomId: string) => !roomId || rowLocation(row).room?.id === roomId, [rowLocation]);
  const instructorById = useMemo(() => new Map(instructors.map(x => [x.AdInstructorId, x])), [instructors]);
  /* من لا يحقّ له الرقمَ المدني يصله الدليلُ بلا أرقامٍ لأحد (scope.ts): فوجودُ رقمٍ واحدٍ يعني أن القارئ يحقّ له. */
  const civilReadable = useMemo(() => instructors.some(x => Boolean(x.AdInstructorCivil)), [instructors]);
  /* ── J1: «—» مكان رمز المقرر و«6 س» لخمسة مقررات ─────────────────────────
     When a department is chosen its own courses replace the catalogue (below),
     but «كل الكليات» reads the sister colleges' rows too — and each college's
     department has its own course ids. Those rows found no course: their code
     printed «—» and their hours counted 0 in the load. The gaps are filled from
     the sections the rows actually belong to; the department's own entry wins. */
  const courseById = useMemo(() => new Map([...scopeGapCourses, ...courses].map(x => [x.AdCourseId, x])), [courses, scopeGapCourses]);
  /* وثيقة تضم مواقع الفرع تحتاج كتالوج كل موقع: المقرر نفسه له رقم مستقل في
     كل قسم، فبغير هذا الدمج تخرج أعمدة الوحدات والساعات والسعة فارغة. */
  const bookCourseById = useMemo(
    () => new Map([...courses, ...branchCourses].map(x => [x.AdCourseId, x])),
    [courses, branchCourses],
  );
  const collegeById = useMemo(() => new Map(colleges.map(x => [x.AdCollegeId, x])), [colleges]);
  const sectionById = useMemo(() => new Map(sections.map(x => [x.AdSectionId, x])), [sections]);
  /* ── رقم المقرر سبع خانات: الكلية ثم القسم ثم المقرر ─────────────────────
     الكتالوج يحفظ غالباً الخانات الثلاث، والقارئ يعرف المقرر برقم الهيئة الكامل
     (0109105). فكل رقم مقرر يُعرض في الاستعلامات يمرّ من هنا — انظر authorityCourseCode. */
  const departmentKeyBySection = useMemo(() => new Map(sections.map(item => [Number(item.AdSectionId), authorityDepartmentCode(collegeById.get(item.AdCollegeId)?.AdCollegeCode, item.AdSectionCode)])), [sections, collegeById]);
  const courseNumberOf = useCallback((row: FSchedule | null | undefined, course?: AdCourse | null) => {
    const owner = course || (row ? courseById.get(row.AdCourseId) : undefined);
    return authorityCourseCode(row?.CourseCodeSnapshot || owner?.CourseCode, departmentKeyBySection.get(Number(owner?.AdSectionId || row?.AdSectionId)));
  }, [courseById, departmentKeyBySection]);
  const termById = useMemo(() => new Map(terms.map(x => [x.AdTermId, x])), [terms]);
  const rowsForFacet = useCallback((omit:"course"|"instructor"|"building"|"room") => {
    let rows=[...all];
    if(filters.collegeId)rows=rows.filter(r=>Number(r.AdCollegeId)===Number(filters.collegeId));
    if(filters.sectionId)rows=rows.filter(r=>Number(r.AdSectionId)===Number(filters.sectionId));
    if(filters.termId)rows=rows.filter(r=>Number(r.AdTermId)===Number(filters.termId));
    if(omit!=="instructor"&&filters.instructorId)rows=rows.filter(r=>Number(r.AdInstructorId)===Number(filters.instructorId));
    if(omit!=="course"&&filters.courseId)rows=rows.filter(r=>Number(r.AdCourseId)===Number(filters.courseId));
    if(omit!=="course"&&filters.courseCode.trim())rows=rows.filter(r=>(r.CourseCodeSnapshot||courseById.get(r.AdCourseId)?.CourseCode||"")===filters.courseCode.trim()||courseNumberOf(r)===filters.courseCode.trim());
    if(omit!=="building"&&filters.building)rows=rows.filter(r=>rowMatchesBuilding(r,filters.building));
    if(omit!=="room"&&filters.hall)rows=rows.filter(r=>rowMatchesRoom(r,filters.hall));
    /* Arithmetic, not alphabetical: an unpadded «9:00» stored years ago sorts
       after «10:00» as a word, and used to fall out of its own filter. */
    if(timeWindowState(filters.startTime,filters.endTime)==="ok")rows=rows.filter(r=>clockRangesOverlap(r.fstarttime,r.fendtime,filters.startTime,filters.endTime));
    const chosenDays=DAYS.filter(day=>filters[day.key]);
    if(chosenDays.length)rows=rows.filter(r=>chosenDays.some(day=>Boolean((r as any)[day.flag])));
    return rows;
  },[all,filters,courseById,courseNumberOf,rowMatchesBuilding,rowMatchesRoom]);
  const courseOptions = useMemo(() => {
    // Cascading query logic: once a room/building is chosen, a course selector
    // must describe that physical context, not the whole department catalogue.
    const contextualRows = rowsForFacet("course");
    const allowedIds = new Set(contextualRows.map(row => Number(row.AdCourseId)).filter(Boolean));
    const source = courses.filter(c =>
      (!filters.sectionId || c.AdSectionId === filters.sectionId) &&
      (allowedIds.has(Number(c.AdCourseId)) || Number(c.AdCourseId) === Number(filters.courseId))
    );
    return dedupeVisibleOptions(
      sortByName(source, (c: AdCourse) => c.CourseName),
      row => courseIdentityKey(row), filters.courseId, row => Number(row.AdCourseId),
    );
  }, [courses, filters.sectionId, filters.building, filters.hall, filters.courseId, courseIdentityKey, rowsForFacet]);
  /* الفصول التي فيها بيانات للنطاق المختار، والحالي دائماً (useScopedTerms). */
  const scopedTerms = useScopedTerms<AdTerm>(terms, filters.collegeId, filters.sectionId, filters.termId, id => pickScope({ termId: id }));
  const termOptions = useMemo(() => dedupeVisibleOptions<AdTerm>(
    scopedTerms,
    row => optionKey(row.AdTermName), filters.termId, row => Number(row.AdTermId),
  ), [scopedTerms, filters.termId]);
  const instructorOptions = useMemo(() => {
    const allowed=new Set(rowsForFacet("instructor").map(row=>Number(row.AdInstructorId)).filter(Boolean));
    const source=instructors.filter(person=>allowed.has(Number(person.AdInstructorId))||Number(person.AdInstructorId)===Number(filters.instructorId));
    return sortByName(dedupeVisibleOptions<AdInstructor>(source,row=>optionKey(row.AdInstructorCivil)||optionKey(row.AdInstructorName),filters.instructorId,row=>Number(row.AdInstructorId)), row => row.AdInstructorName);
  }, [instructors, filters.instructorId, rowsForFacet]);
  const departmentInstructorIds = useMemo(() => Array.from(new Set(all.filter(row => (!filters.sectionId || Number(row.AdSectionId) === Number(filters.sectionId)) && (!filters.termId || Number(row.AdTermId) === Number(filters.termId))).map(row => Number(row.AdInstructorId)).filter(Boolean))), [all, filters.sectionId, filters.termId]);

  const buildings = useMemo(() => {
    const ids = new Set<string>();
    rowsForFacet("building").forEach(row => { const building=rowLocation(row).building; if(building?.active) ids.add(building.id); });
    if (filters.building) ids.add(filters.building);
    return locationRegistry.buildings.filter(item=>ids.has(item.id)).sort((a,b)=>byRoomPart(a.officialCode,b.officialCode));
  }, [locationRegistry.buildings, filters.building, rowLocation, rowsForFacet]);
  const halls = useMemo(() => {
    if(!filters.building)return [] as MasterRoom[];
    const ids = new Set<string>();
    rowsForFacet("room").filter(row=>rowMatchesBuilding(row,filters.building)).forEach(row=>{const room=rowLocation(row).room;if(room?.active)ids.add(room.id);});
    if(filters.hall)ids.add(filters.hall);
    return locationRegistry.rooms.filter(room=>room.buildingId===filters.building&&ids.has(room.id)).sort((a,b)=>byRoomPart(a.canonicalCode,b.canonicalCode));
  }, [locationRegistry.rooms, filters.building, filters.hall, rowLocation, rowMatchesBuilding, rowsForFacet]);

  /** One predicate serves every lens. Nothing is mode-specific any more. */
  /* المرشّحات كلها في دالةٍ واحدة تقبل «ما يُستثنى»: الشاشة تقرأ بها نتائجها، و«لماذا لا نتائج؟»
     تسأل بها «كم يبقى لو أُزيل هذا وحده؟»، والتقارير المحفوظة تحسب بها بصمة نتائجها. */
  const applyFiltersWith = useCallback((filters: Filters, omit: ReadonlySet<string>): FSchedule[] => {
    let rows = [...all];
    if (filters.collegeId) rows = rows.filter(s => s.AdCollegeId === filters.collegeId);
    if (filters.sectionId) rows = rows.filter(s => s.AdSectionId === filters.sectionId);
    if (filters.termId) rows = rows.filter(s => s.AdTermId === filters.termId);
    if (filters.instructorId && !omit.has("instructor")) rows = rows.filter(s => s.AdInstructorId === filters.instructorId);
    if (filters.civil.trim() && !omit.has("civil")) rows = rows.filter(s => (instructorById.get(s.AdInstructorId)?.AdInstructorCivil || "").includes(filters.civil.trim()));
    if (filters.instructorQuery.trim() && !omit.has("name")) {
      const raw = filters.instructorQuery.trim().replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
      const numberQuery = /^\d+$/.test(raw);
      const nameQuery = sortKey(raw).toLowerCase();
      rows = rows.filter(s => {
        const instructor = instructorById.get(s.AdInstructorId);
        return numberQuery
          ? String(instructor?.AdInstructorCivil || "").includes(raw)
          : sortKey(instructor?.AdInstructorName || "").toLowerCase().includes(nameQuery);
      });
    }
    if (filters.building && !omit.has("building")) rows = rows.filter(s => rowMatchesBuilding(s, filters.building));
    if (filters.hall && !omit.has("hall")) rows = rows.filter(s => rowMatchesRoom(s, filters.hall));
    if (timeWindowState(filters.startTime, filters.endTime) === "ok" && !omit.has("time")) {
      /* A lecture that lives entirely inside the window is the most obvious
         answer to "what is on between ten and twelve", and the old test — which
         only matched appointments straddling an endpoint — was the one shape
         that missed it. This is the same overlap rule the conflict detector
         uses: any shared minute counts, and touching edges do not. */
      rows = rows.filter(s => clockRangesOverlap(s.fstarttime, s.fendtime, filters.startTime, filters.endTime));
    }
    if (filters.courseId && !omit.has("course")) {
      const chosen = courseById.get(filters.courseId);
      const chosenIdentity = chosen ? courseIdentityKey(chosen) : "";
      rows = rows.filter(s => {
        if (!chosenIdentity) return Number(s.AdCourseId) === Number(filters.courseId);
        const rowCourse = courseById.get(s.AdCourseId);
        return rowCourse ? courseIdentityKey(rowCourse) === chosenIdentity : Number(s.AdCourseId) === Number(filters.courseId);
      });
    }
    if (filters.courseCode.trim() && !omit.has("code")) rows = rows.filter(s => (s.CourseCodeSnapshot || courseById.get(s.AdCourseId)?.CourseCode || "") === filters.courseCode.trim() || courseNumberOf(s) === filters.courseCode.trim());
    const chosenDays = DAYS.filter(day => filters[day.key]);
    if (chosenDays.length && !omit.has("days")) rows = rows.filter(s => chosenDays.some(day => (s as any)[day.flag]));
    return rows;
  }, [all, instructorById, courseById, courseIdentityKey, courseNumberOf, rowMatchesBuilding, rowMatchesRoom]);
  const NO_OMIT = useMemo(() => new Set<string>(), []);
  const results = useMemo(() => applyFiltersWith(filters, NO_OMIT).sort((a, b) => compareCourseSection(
      {courseCode:a.CourseCodeSnapshot||courseById.get(a.AdCourseId)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseById.get(a.AdCourseId)?.CourseName,id:a.id},
      {courseCode:b.CourseCodeSnapshot||courseById.get(b.AdCourseId)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseById.get(b.AdCourseId)?.CourseName,id:b.id},
    ) || String(a.fstarttime).localeCompare(String(b.fstarttime))), [applyFiltersWith, filters, NO_OMIT, courseById]);

  const set = (key: keyof Filters, value: any) => setFilters(prev => ({ ...prev, [key]: value }));
  const resetFilters = () => setFilters(prev => ({ ...fresh(), collegeId: prev.collegeId, sectionId: prev.sectionId, termId: prev.termId }));

  /**
   * Ask in plain Arabic.
   *
   * "قاعات فاضية الثلاثاء 10", "جدول د. سالم", "فراغات نورة الأحد", "ب-101" —
   * the sentence is parsed on the spot and turned into the filters and the lens
   * that answer it. Nothing is sent anywhere, so the answer appears as fast as
   * it can be typed, and every question stays reproducible.
   */
  /* ما يُسأل عنه: أساتذة النطاق ومقرراته وقاعات السجل الرسمي — لا الجامعة كلها. */
  const askContext = useMemo(() => {
    const inScope = new Set(all.map(row => Number(row.AdInstructorId)).filter(Boolean));
    return {
      instructors: instructors.filter(person => inScope.has(Number(person.AdInstructorId))).map(person => ({ id: Number(person.AdInstructorId), name: String(person.AdInstructorName || "") })),
      courses: courses.filter(course => !filters.sectionId || Number(course.AdSectionId) === Number(filters.sectionId))
        .map(course => ({ id: Number(course.AdCourseId), name: String(course.CourseName || ""), codes: [String(course.CourseCode || ""), courseNumberOf(null, course)].filter(Boolean) })),
      buildings: locationRegistry.buildings.flatMap(building => [{ id: building.id, code: building.officialCode }, { id: building.id, code: buildingNumberLabel(building) }]),
      rooms: locationRegistry.rooms.map(room => ({ id: room.id, code: room.canonicalCode, buildingId: room.buildingId })),
    };
  }, [all, instructors, courses, filters.sectionId, locationRegistry, courseNumberOf]);
  /* «افتحه في الجدول»: يأخذ صاحبَ الشاشة ٧ إلى الموعد نفسه في ورشة الجدول، بنطاقه (القراءةُ تبقى قراءة). */
  const openInSchedule = (row: FSchedule) => {
    if (!canSchedule || !onOpenSchedule) return;
    writeSharedScope({ collegeId: Number(row.AdCollegeId), sectionId: Number(row.AdSectionId), termId: Number(row.AdTermId) });
    try { sessionStorage.setItem("schedule-open-context-id", String(row.id)); } catch { /* يُفتح الجدول بلا تحديد */ }
    onOpenSchedule();
  };
  /* «لو نقلتُ…»: بطاقةٌ تُجيب بالأرقام (utils/queryWhatIf) ولا تغيّر شيئاً. */
  const [whatIf, setWhatIf] = useState<{ title: string; rows: WhatIfRow[]; missing: boolean } | null>(null);
  const courseNumberLabel = (code: string) => {
    const sample = all.find(row => courseNumberOf(row).endsWith(code));
    return sample ? courseNumberOf(sample) : code;
  };
  const askWhatIf = (code: string, day: number | null, time: string | null) => {
    const matches = whatIfMove({
      rows: all.filter(row => Number(row.AdCollegeId) === Number(filters.collegeId) && (!filters.sectionId || Number(row.AdSectionId) === Number(filters.sectionId)) && Number(row.AdTermId) === Number(filters.termId)),
      code, day, time,
      courseNumberOf: row => courseNumberOf(row), courseCodeOf: row => String(row.CourseCodeSnapshot || courseById.get(row.AdCourseId)?.CourseCode || ""),
      courseNameOf: row => String(row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || ""), roomKeyOf: row => roomIdentityKey(row),
      external: (occupancy?.rooms || []).flatMap((room: any) => (room.busy || []).map((slot: any) => ({ roomId: String(room.roomId || ""), day: slot.day, from: slot.from, to: slot.to, mine: Boolean(slot.mine) }))),
    });
    const title = `${code.length === 7 ? code : courseNumberLabel(code)} ← ${[day !== null ? DAYS[day].label : "", time || ""].filter(Boolean).join(" ")}`;
    setAskChoices(null); setAskFailed(false); setAskNote(null);
    setWhatIf({ title, missing: !matches.length, rows: matches.map(match => ({ ...match, name: String(match.row.AdCourseName || courseById.get(match.row.AdCourseId)?.CourseName || "—"), code: courseNumberOf(match.row) })) });
  };
  const [askChoices, setAskChoices] = useState<AskOption[] | null>(null);
  const [askFailed, setAskFailed] = useState(false);

  const applyAsk = (patch: AskOption["patch"], target: Lens, said: string[], roomDayNext: number | "week" | null) => {
    const next: Filters = { ...fresh(), collegeId: filters.collegeId, sectionId: filters.sectionId, termId: filters.termId };
    if (patch.day !== undefined) next[DAYS[patch.day].key] = true;
    if (patch.startTime) next.startTime = patch.startTime;
    if (patch.endTime) next.endTime = patch.endTime;
    if (patch.building) next.building = patch.building;
    if (patch.hall) next.hall = patch.hall;
    if (patch.instructorId) next.instructorId = patch.instructorId;
    if (patch.courseId) next.courseId = patch.courseId;
    if (patch.courseCode) next.courseCode = patch.courseCode;
    if (roomDayNext !== null) setRoomDay(roomDayNext);
    /* عدسةٌ لا تملكها الصفة تُردّ إلى الأولى المتاحة بدل شاشةٍ لا تُفتح. */
    const allowed = shownLensesRef.current.some(item => item.id === target) ? target : (shownLensesRef.current[0]?.id || "list");
    runVisualTransition(() => { setFilters(next); setLens(allowed); setPrintKind(allowed === "decision" ? "list" : allowed); setOpenGroup(null); });
    setAskChoices(null);
    setAskFailed(false);
    setAskNote(said.length ? `فهمت: ${said.join(" · ")}` : null);
  };

  /**
   * Ask in plain Arabic.
   *
   * The sentence is resolved against the screen's own data (src/utils/queryAsk.ts):
   * a teacher, a course by name or seven-digit number, a hall as «7/31». A name
   * that matches several people offers them as choices; a sentence that matches
   * nothing says so and changes nothing — it used to clear the filters silently.
   */
  const runAsk = (text: string) => {
    const answer: AskAnswer = resolveAsk(text, askContext);
    if (answer.kind === "whatif") { askWhatIf(answer.code, answer.day, answer.time); return; }
    setWhatIf(null);
    if (answer.kind === "unknown") { setAskChoices(null); setAskFailed(true); setAskNote(answer.hint); return; }
    if (answer.kind === "choose") {
      setAskFailed(false);
      setAskChoices(answer.options);
      setAskNote(`هل تقصد؟ «${answer.question}» يطابق أكثر من واحد — اختر:`);
      return;
    }
    applyAsk(answer.patch, answer.lens as Lens, answer.said, answer.roomDay);
  };

  /* السؤال بالصوت: الميكروفون حيث يُدعم، وجملةٌ واحدة تُكتب في الخانة ثم تُنفَّذ. */
  const speech = useSpeechAsk((text, final) => { setAsk(text); if (final && text) runAsk(text); });

  /**
   * Active, removable filters. Scope stays visible in the primary row; these
   * chips mirror only the optional filters hidden behind “more”, so a reader
   * can always see (and remove) what is narrowing the result set.
   */
  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  const selectedInstructor = filters.instructorId ? instructorById.get(filters.instructorId) : null;
  const selectedCourse = filters.courseId ? courseById.get(filters.courseId) : null;
  if (selectedInstructor) chips.push({ key: "instructor", label: `الأستاذ: ${withVisitingSuffix(selectedInstructor.AdInstructorName, isVisitingInstructor(selectedInstructor.AdInstructorId))}`, clear: () => set("instructorId", 0) });
  if (filters.civil) chips.push({ key: "civil", label: `الرقم المدني: ${filters.civil}`, clear: () => set("civil", "") });
  if (filters.instructorQuery) chips.push({ key: "instructor-query", label: `الأستاذ: ${filters.instructorQuery}`, clear: () => set("instructorQuery", "") });
  if (filters.building) chips.push({ key: "building", label: `المبنى: ${locationRegistry.buildings.find(b=>b.id===filters.building)?.officialCode||"رسمي"}`, clear: () => setFilters(prev => ({ ...prev, building: "", hall: "" })) });
  if (filters.hall) chips.push({ key: "hall", label: `القاعة: ${locationRegistry.rooms.find(r=>r.id===filters.hall)?.canonicalCode||"رسمية"}`, clear: () => set("hall", "") });
  if (selectedCourse) chips.push({ key: "course", label: `المقرر: ${selectedCourse.CourseName}`, clear: () => set("courseId", 0) });
  if (filters.courseCode) chips.push({ key: "course-code", label: `الرقم الأكاديمي: ${filters.courseCode}`, clear: () => set("courseCode", "") });
  if (timeWindowState(filters.startTime, filters.endTime) === "ok") chips.push({
    key: "time",
    label: `الفترة: ${formatScheduleTimeRange(filters.startTime, filters.endTime)}`,
    clear: () => setFilters(prev => ({ ...prev, startTime: "", endTime: "" }))
  });
  DAYS.filter(day => filters[day.key]).forEach(day => chips.push({
    key: `day-${day.key}`,
    label: `اليوم: ${day.label}`,
    clear: () => set(day.key, false)
  }));

  /* «لماذا لا نتائج؟»: لكل مرشّحٍ فعّال كم يبقى لو أُزيل وحده — يُحسب حين تفرغ الشاشة فقط. */
  const emptyWhy = useMemo((): EmptyWhyItem[] => {
    if (results.length || !all.length) return [];
    const defs: Array<{ key: string; omit: string[]; label: string; icon: React.ReactNode; active: boolean; clear: () => void }> = [
      { key: "instructor", omit: ["instructor"], label: selectedInstructor?.AdInstructorName || "", icon: <UserRound aria-hidden="true" />, active: Boolean(filters.instructorId), clear: () => set("instructorId", 0) },
      { key: "name", omit: ["name"], label: filters.instructorQuery, icon: <Search aria-hidden="true" />, active: Boolean(filters.instructorQuery.trim()), clear: () => set("instructorQuery", "") },
      { key: "civil", omit: ["civil"], label: filters.civil, icon: <Fingerprint aria-hidden="true" />, active: Boolean(filters.civil.trim()), clear: () => set("civil", "") },
      { key: "building", omit: ["building", "hall"], label: locationRegistry.buildings.find(item => item.id === filters.building)?.officialCode || "", icon: <Building2 aria-hidden="true" />, active: Boolean(filters.building), clear: () => setFilters(prev => ({ ...prev, building: "", hall: "" })) },
      { key: "hall", omit: ["hall"], label: locationRegistry.rooms.find(item => item.id === filters.hall)?.canonicalCode || "", icon: <DoorOpen aria-hidden="true" />, active: Boolean(filters.hall), clear: () => set("hall", "") },
      { key: "course", omit: ["course"], label: selectedCourse?.CourseName || "", icon: <BookOpen aria-hidden="true" />, active: Boolean(filters.courseId), clear: () => set("courseId", 0) },
      { key: "code", omit: ["code"], label: filters.courseCode, icon: <Hash aria-hidden="true" />, active: Boolean(filters.courseCode.trim()), clear: () => set("courseCode", "") },
      { key: "time", omit: ["time"], label: `${filters.startTime}–${filters.endTime}`, icon: <Clock3 aria-hidden="true" />, active: timeWindowState(filters.startTime, filters.endTime) === "ok", clear: () => setFilters(prev => ({ ...prev, startTime: "", endTime: "" })) },
      { key: "days", omit: ["days"], label: DAYS.filter(day => filters[day.key]).length === 1 ? DAYS.filter(day => filters[day.key])[0].label : DAYS.filter(day => filters[day.key]).map(day => day.label.replace(/^ال/, "").slice(0, 2)).join("·"), icon: <CalendarDays aria-hidden="true" />, active: DAYS.some(day => filters[day.key]), clear: () => setFilters(prev => ({ ...prev, sun: false, mon: false, tue: false, wed: false, thr: false })) },
    ];
    return defs.filter(def => def.active).map(def => ({ key: def.key, label: def.label, icon: def.icon, clear: def.clear, count: applyFiltersWith(filters, new Set(def.omit)).length }));
  }, [results.length, all.length, filters, applyFiltersWith, locationRegistry, selectedInstructor, selectedCourse]);

  const resultCollegeIds = [...new Set(results.map(row => Number(row.AdCollegeId || 0)).filter(Boolean))];
  const resultSectionIds = [...new Set(results.map(row => Number(row.AdSectionId || 0)).filter(Boolean))];
  const resolvedCollegeId = filters.collegeId || (resultCollegeIds.length === 1 ? resultCollegeIds[0] : 0);
  const resolvedSectionId = filters.sectionId || (resultSectionIds.length === 1 ? resultSectionIds[0] : 0);
  const collegeName = collegeById.get(resolvedCollegeId)?.AdCollegeName || (resultCollegeIds.length > 1 ? "عدة كليات" : "");
  const termName = termById.get(filters.termId)?.AdTermName || "";
  const section = sectionById.get(resolvedSectionId);
  const sectionName = section?.AdSectionName || (resultSectionIds.length > 1 ? "عدة أقسام" : "");
  const sectionCode = section?.AdSectionCode || "";
  const scopeLine = [
    termName,
    collegeName,
    sectionName
  ].filter(Boolean).join(" · ");

  /* مواقع هذا القسم داخل فرعه — الموقع المفتوح أولاً. القائمة فارغة لقسم لا
     نظير له في موقع آخر، وعندها لا يظهر أي شيء من هذه الطبقة على الشاشة. */
  const branchSites = useMemo<BranchScope[]>(() => {
    if (!resolvedCollegeId || !resolvedSectionId) return [];
    const sites = siblingBranchScopes({
      colleges: colleges as any,
      sections: sections as any,
      baseCollegeId: resolvedCollegeId,
      baseSectionId: resolvedSectionId,
    });
    return sites.length > 1 ? sites : [];
  }, [colleges, sections, resolvedCollegeId, resolvedSectionId]);
  const otherBranchSites = useMemo(() => branchSites.filter(site => !site.isBase), [branchSites]);

  /* صفوف المواقع الأخرى تُقرأ عند الحاجة فقط — أي حين يطلب القارئ وثيقة تضم
     الفروع — ومن نقاط النهاية نفسها التي تحرس الصلاحيات. موقع خارج صلاحية
     القارئ يُسمّى له صراحةً بدل أن يُحذف من الوثيقة بصمت. */
  /* وثيقة واحدة تحكمها قاعدة واحدة: كل موقع يدخلها بجدول قسمه كاملاً كما هو
     منشور، لا بنتيجة بحث. مرشّحات الشاشة تخص «التقرير الشامل» للموقع المفتوح
     وتبقى كما هي؛ أما وثيقة الفروع فهي الوثيقة الرسمية للقسم في مواقعه، ولو
     أخذ الموقعُ المفتوح نتيجةً مرشَّحة بينما تأخذ البقية جداولها كاملة لخرج
     مستند يقارن ما لا يُقارن. */
  const branchSiteGroups = useMemo(() => branchSites.map(site => ({
    site,
    rows: site.isBase ? all : (branchRows[`${site.collegeId}:${site.sectionId}`] || []),
  })), [branchSites, branchRows, all]);

  /* ── ختم الورقة الرسمية (utils/reportStamp) ──────────────────────────────
     يُبنى في كل رسمٍ من الصفوف التي ستُطبع فعلاً، فيكون في الذيل ساعةَ الأمر
     بلا انتظار؛ ويُرسل إلى الخادم حين تنتهي الطباعة. وما لا يصلح له ختم (ورقةٌ
     بلا قسمٍ محدد) يُطبع كما كان. */
  const stampOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const comprehensiveStamp = useMemo((): ReportStampClaim | null => {
    if (printKind !== "comprehensive" && printKind !== "comprehensive-branch") return null;
    const groups = printKind === "comprehensive-branch" ? branchSiteGroups.filter(group => group.rows.length) : [];
    if (groups.length > 1) {
      return buildReportStamp({
        kind: "comprehensive-branch",
        termId: filters.termId,
        sites: groups.map(group => ({ collegeId: group.site.collegeId, sectionId: group.site.sectionId })),
        wholeScope: true,
        rows: groups.flatMap(group => group.rows),
        courseById: bookCourseById,
      });
    }
    if (!filters.collegeId || !filters.sectionId || !filters.termId) return null;
    const printed = printRowsOverride || results;
    const scopeCount = all.filter(row => row.AdCollegeId === filters.collegeId && row.AdSectionId === filters.sectionId && row.AdTermId === filters.termId).length;
    return buildReportStamp({
      kind: "comprehensive",
      termId: filters.termId,
      sites: [{ collegeId: filters.collegeId, sectionId: filters.sectionId }],
      /* ورقةٌ بلا مرشّح يضيّقها: الموعد الذي يُضاف بعدها نقصٌ فيها. */
      wholeScope: !printRowsOverride && printed.length === scopeCount,
      rows: printed,
      courseById: printKind === "comprehensive-branch" ? bookCourseById : courseById,
    });
  }, [printKind, branchSiteGroups, filters.termId, filters.collegeId, filters.sectionId, printRowsOverride, results, all, courseById, bookCourseById]);
  const authorityStamp = useMemo((): ReportStampClaim | null => {
    const printed = (report: AuthorityReport) => report.rows.map(entry => entry.current).filter((row): row is FSchedule => Boolean(row));
    if (authorityBook?.length) {
      return buildReportStamp({
        kind: "authority-pdf",
        termId: filters.termId,
        sites: authorityBook.map(entry => ({ collegeId: entry.site.collegeId, sectionId: entry.site.sectionId })),
        draftIds: authorityBook.map(entry => entry.report.draftId),
        wholeScope: true,
        rows: authorityBook.flatMap(entry => printed(entry.report)),
        courseById: bookCourseById,
      });
    }
    /* ورقةُ «منذ متى؟»: صفوفُها ما تحرّك وحده، فلا تدّعي النطاقَ كلَّه (wholeScope). */
    if (!authorityReport && sinceSheet && filters.collegeId && filters.sectionId) {
      return buildReportStamp({
        kind: "authority-pdf",
        termId: filters.termId,
        sites: [{ collegeId: filters.collegeId, sectionId: filters.sectionId }],
        draftIds: authorityDraftId ? [authorityDraftId] : [],
        wholeScope: false,
        rows: printed(sinceSheet.report as unknown as AuthorityReport),
        courseById,
      });
    }
    if (!authorityReport || !filters.collegeId || !filters.sectionId) return null;
    return buildReportStamp({
      kind: "authority-pdf",
      termId: filters.termId,
      sites: [{ collegeId: filters.collegeId, sectionId: filters.sectionId }],
      draftIds: [authorityReport.draftId],
      wholeScope: true,
      rows: printed(authorityReport),
      courseById,
    });
  }, [authorityBook, authorityReport, sinceSheet, authorityDraftId, filters.termId, filters.collegeId, filters.sectionId, courseById, bookCourseById]);
  /* الختمُ الذي رُسم آخرَ مرة؛ أوامرُ الطباعة تقرؤه بعد رسمها المتزامن. */
  const stampRef = useRef<{ comprehensive: ReportStampClaim | null; authority: ReportStampClaim | null }>({ comprehensive: null, authority: null });
  stampRef.current = { comprehensive: comprehensiveStamp, authority: authorityStamp };
  const printedStampFor = (kind: string): ReportStampClaim | null =>
    kind === "authority-pdf" ? stampRef.current.authority
      : kind === "comprehensive" || kind === "comprehensive-branch" ? stampRef.current.comprehensive
      : null;
  useEffect(() => { flushPendingReportStamps(); }, []);

  const loadBranchRows = useCallback(async () => {
    if (!filters.termId || !otherBranchSites.length) return { rows: {} as Record<string, FSchedule[]>, denied: [] as string[] };
    setBranchBusy(true);
    const rows: Record<string, FSchedule[]> = {};
    const denied: string[] = [];
    const courseBag: AdCourse[] = [];
    try {
      await Promise.all(otherBranchSites.map(async site => {
        const key = `${site.collegeId}:${site.sectionId}`;
        const query = new URLSearchParams({ collegeId: String(site.collegeId), sectionId: String(site.sectionId), termId: String(filters.termId) });
        const [rowsResponse, coursesResponse] = await Promise.all([
          fetch(`/api/schedules?${query}`),
          fetch(`/api/courses?sectionId=${site.sectionId}`),
        ]);
        if (!rowsResponse.ok) { denied.push(site.siteLabel); return; }
        rows[key] = await rowsResponse.json();
        if (coursesResponse.ok) {
          const list = await coursesResponse.json();
          if (Array.isArray(list)) courseBag.push(...list);
        }
      }));
      setBranchRows(rows);
      setBranchDenied(denied);
      setBranchCourses(courseBag);
      return { rows, denied };
    } finally { setBranchBusy(false); }
  }, [filters.termId, otherBranchSites]);

  // --- grouped views -------------------------------------------------------

  const byInstructor = useMemo(() => {
    const groups = new Map<number, FSchedule[]>();
    results.forEach(row => groups.set(row.AdInstructorId, [...(groups.get(row.AdInstructorId) || []), row]));
    return [...groups.entries()]
      .map(([id, rows]) => ({
        id: String(id), name: instructorById.get(id)?.AdInstructorName || "بدون أستاذ",
        rows, count: rows.length,
        load: rows.reduce((total, row) => total + duration(row) * DAYS.filter(day => (row as any)[day.flag]).length, 0),
        /* J1: the hours beside a name are the teaching load (credit hours, each section once in its college), not contact minutes. */
        teaching: teachingHoursByInstructor(rows, new Map([...courseById.values()].map(course => [Number(course.AdCourseId), effectiveCourseHours(course)])), specialCourseIdsOf(courseById.values())).get(Number(id)) || 0,
        days: new Set(rows.flatMap(row => DAYS.filter(day => (row as any)[day.flag]).map(day => day.key))).size,
        /* أطول انتظارٍ بين محاضرتين في اليوم نفسه (ساعةٌ فأكثر). */
        gap: longestWaitMinutes(rows),
      }))
      .sort((a, b) => byArabic(a.name, b.name));
  }, [results, instructorById, courseById]);

  const visitingScopeKey = `${filters.collegeId}:${filters.sectionId}:${filters.termId}`;
  /* بيانات القسم عبر كلياته متى طُلبت للنطاق الظاهر نفسه؛ ومستوى الكلية (بلا
     قسم) يبقى على صفوف الكلية كما كان — ذاك استعلامٌ آخر لا عائلة له. */
  const familyTeaching = filters.sectionId && visitingTeaching?.key === visitingScopeKey ? visitingTeaching : null;
  const visitingTermGroups = useMemo(() => {
    const source = familyTeaching
      ? summarizeVisitingTeaching(familyTeaching.rows, familyTeaching.instructorIds)
      : summarizeVisitingTeaching(results, visitingIds);
    const people = new Map<number, AdInstructor>(familyTeaching ? familyTeaching.instructors.map(person => [Number(person.AdInstructorId), person]) : []);
    return source.map(summary => {
      const person = instructorById.get(summary.instructorId) || people.get(summary.instructorId);
      return {
        ...summary,
        id: summary.instructorId,
        name: person?.AdInstructorName || `منتدب ${summary.instructorId}`,
        civil: person?.AdInstructorCivil || "",
      };
    }).sort((a, b) => byArabic(a.name, b.name));
  }, [familyTeaching, results, visitingIds, instructorById]);
  /* موقع التدريس باسمه: «كلية التربية · الرياضيات». */
  const visitingPlaceLabel = (collegeId: number, sectionId: number) => {
    const member = familyTeaching?.family.find(item => item.collegeId === Number(collegeId) && item.sectionId === Number(sectionId));
    const college = member?.collegeName || colleges.find(item => Number(item.AdCollegeId) === Number(collegeId))?.AdCollegeName || "";
    const section = member?.sectionName || sections.find(item => Number(item.AdSectionId) === Number(sectionId))?.AdSectionName || "";
    return [college, section].filter(Boolean).join(" · ") || "—";
  };

  const visitingHistoryRows = useMemo(() => {
    const people = visitingHistory?.people || [];
    /* من انتُدب في فصلٍ مضى يبقى في السجل ولو خرج من دليل القسم أو من قائمة
       الأساتذة المحمّلة (FR-RPT-011): اسمه من السجل نفسه، وعلامة «لم يعد في دليل
       القسم» من الخادم (listedNow). ولا يُحتسب إلا فصلٌ حمل شعبة تدريس فعلية:
       اسمٌ في الكشف بلا شعبة ليس عبئاً ولا يضخّم المقارنة بعد سنوات. */
    return people
      .map(person => {
        const live = instructorById.get(Number(person.instructorId));
        const activeTerms = (person.terms || [])
          /* الشعبة الفريدة لا عدد المواعيد: محاضرة ومختبر لشعبة واحدة = شعبة. */
          .map(term => ({ ...term, sections: termSectionCount(term) }))
          .filter(term => Number(term.sections || 0) > 0);
        return {
          ...person,
          courses: new Set(activeTerms.flatMap(term => (term.items || []).map(item => Number(item.courseId))).filter(Boolean)).size || Number(person.courses || 0),
          name: live?.AdInstructorName || person.name,
          civil: live?.AdInstructorCivil || person.civil || "",
          terms: activeTerms,
          times: activeTerms.length,
          sections: activeTerms.reduce((sum, term) => sum + Number(term.sections || 0), 0),
        };
      })
      .filter(person => person.times > 0 && person.sections > 0)
      .sort((a, b) => byArabic(a.name, b.name));
  }, [visitingHistory, instructorById]);
  const visitingHistoryActiveTermIds = useMemo(() => new Set(
    visitingHistoryRows.flatMap(person => person.terms.map(term => Number(term.termId))).filter(Boolean)
  ), [visitingHistoryRows]);
  const visibleVisitingHistory = useMemo(() => visitingHistory ? {
    ...visitingHistory,
    terms: (visitingHistory.terms || []).filter(term => visitingHistoryActiveTermIds.has(Number(term.termId))),
    people: visitingHistoryRows,
  } : null, [visitingHistory, visitingHistoryActiveTermIds, visitingHistoryRows]);
  const historyModel = useMemo(
    () => buildVisitingHistoryModel(visibleVisitingHistory, historyWindow),
    [visibleVisitingHistory, historyWindow]
  );
  const maxVisitingSections = Math.max(1, ...visitingHistoryRows.map(person => Number(person.sections || 0)));
  /* لا يُعرض خيار «آخر ١٠ سنوات» على أرشيف عمره أربع سنوات: الخيار الذي لا
     يغيّر شيئاً يوهم القارئ أن هناك ما يُخفى عنه. */
  const historyYearChoices = useMemo(() => {
    const total = historyModel.totals.years;
    const options = [4, 6, 10].filter(value => value < total).map(value => ({ value, label: `آخر ${countOf(value, oblique(AR.year))}` }));
    return [...options, { value: 0, label: total ? `كل السنوات (${total.toLocaleString("ar-KW-u-nu-latn")})` : "كل السنوات" }];
  }, [historyModel.totals.years]);
  /* شعب القسم الفريدة في الفترة كلها — الرقم نفسه في صف «إجمالي القسم». */
  const visitingHistorySectionTotal = historyModel.totals.sections;
  /* حين يشترك منتدبان في فصل أو شعبة يختلف مجموع الأفراد عن إجمالي القسم؛
     فيُذكر الفرق بعنوانه بدل أن يُعرض أحدهما باسم الآخر. */
  const historyOverlapNote = historyModel.totals.personTerms !== historyModel.totals.terms || historyModel.totals.assignedSections !== historyModel.totals.sections
    ? `مجموع ما في صفوف المنتدبين: ${countOf(historyModel.totals.personTerms, AR.term)} انتداب و${countOf(historyModel.totals.assignedSections, AR.section)} مسندة؛ والإجمالي يعدّ الفصل والشعبة المشتركين مرة واحدة.`
    : "";

  const byTime = useMemo(() => {
    const groups = new Map<string, FSchedule[]>();
    results.forEach(row => groups.set(row.fstarttime, [...(groups.get(row.fstarttime) || []), row]));
    return [...groups.entries()]
      .map(([key, rows]) => {
        const courses = new Set(rows.map(row => Number(row.AdCourseId || 0)).filter(Boolean)).size;
        const instructors = new Set(rows.map(row => Number(row.AdInstructorId || 0)).filter(Boolean)).size;
        const rooms = [...new Map(rows.map(row => [roomIdentityKey(row), roomDisplay(row)] as const).filter(([key])=>Boolean(key))).values()].sort(byRoomLabel);
        const days = new Set(rows.flatMap(row => DAYS.filter(day => (row as any)[day.flag]).map(day => day.key))).size;
        return { key, rows, count: rows.length, courses, instructors, rooms, days };
      })
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [results]);

  /* ── عدالةُ الحمل: معادلةٌ واحدة (N6) ─────────────────────────────────
     كانت العدسة تحسب مؤشرها بمعادلةٍ خاصّة (انحراف الدقائق)، والميزانُ بمحرّك
     العدالة — فيقرأ العميدُ للقسم نفسه رقمين. وكانت «بدون أستاذ» و«هيئة
     تدريسية» تدخلان الحساب كأنهما شخصان. فصار المؤشر من المحرّك نفسه
     (buildFairnessEngine، يستثني غير الأشخاص)، و«متوسط النصاب» بالساعات
     المعتمدة (weeklyLoadOf) كما تقوله اللوائح. */
  const fairness = useMemo(() => {
    const engine = buildFairnessEngine(results, instructors);
    if (!engine.profiles.length) return null;
    const courseMap = new Map<number, AdCourse>(courses.map(course => [Number(course.AdCourseId), course] as [number, AdCourse]));
    const people = engine.profiles.map(profile => ({
      id: String(profile.id), name: profile.name, burden: profile.burden, load: profile.burden,
      hours: weeklyLoadOf(results.filter(row => Number(row.AdInstructorId) === Number(profile.id)), courseMap),
    }));
    const hours = people.map(person => person.hours);
    const average = hours.reduce((a, b) => a + b, 0) / hours.length;
    const spread = Math.max(...hours) - Math.min(...hours);
    return {
      score: engine.score, label: engine.label, average, spread,
      rows: people.map(person => ({ ...person, delta: person.hours - average })).sort((a, b) => b.burden - a.burden),
    };
  }, [results, instructors, courses]);

  const weekGrid = useMemo(() => DAYS.map(day => ({
    ...day,
    rows: results.filter(row => (row as any)[day.flag]).sort((a, b) => a.fstarttime.localeCompare(b.fstarttime))
  })), [results]);

  // --- room occupancy ------------------------------------------------------
  // A hall booked by another college is still busy, so occupancy is read from a
  // dedicated endpoint that sees the whole term but returns only times.
  useEffect(() => {
    /* يُقرأ متى اختير النطاق، لا في عدسة القاعات وحدها: «القاعات الفارغة الآن» فوق
       النتائج تقرؤه أيضاً. نداءٌ واحد للنطاق، بلا مقررٍ ولا أستاذٍ لغيره. */
    if (!filters.termId || !filters.collegeId) { setOccupancyLoading(false); setOccupancy(null); return; }
    const controller = new AbortController();
    const query = new URLSearchParams({ termId: String(filters.termId) });
    if (filters.collegeId) query.set("collegeId", String(filters.collegeId));
    if (filters.sectionId) query.set("sectionId", String(filters.sectionId));
    setOccupancyLoading(true);
    (async () => {
      try {
        const response = await fetch(`/api/reports/room-load?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("تعذر قراءة إشغال القاعات");
        setOccupancy(await response.json());
        setError(null);
      } catch (e: any) {
        if (e?.name !== "AbortError") { setOccupancy(null); if (lens === "room") setError(e.message); }
      } finally {
        if (!controller.signal.aborted) setOccupancyLoading(false);
      }
    })();
    return () => controller.abort();
  }, [filters.termId, filters.collegeId, filters.sectionId, refreshTick]);

  /**
   * The paper sheet, rebuilt.
   *
   * Departments have kept this table on paper for years and it is the right
   * shape for the question it answers: a hall down the side, the teaching hours
   * across the top, and every cell naming what occupies it. Reading a week from
   * a room's point of view — is F12 free at eleven, and if not, who is in it —
   * is not something a day column can answer, and it is the question a
   * timetable coordinator is asked most often.
   *
   * Each hall repeats once per group of days, exactly as the paper does, so the
   * Sunday/Tuesday/Thursday pattern and the Monday/Wednesday pattern each get
   * their own line rather than being folded together into an unreadable cell.
   */
  const [matrixBuilding, setMatrixBuilding] = useState("");
  const [matrixHall, setMatrixHall] = useState("");
  const matrix = useMemo(() => {
    const DAY_GROUPS: Array<{ id: string; label: string; days: number[] }> = [
      { id: "ste", label: "الأحد · الثلاثاء · الخميس", days: [0, 2, 4] },
      { id: "mw", label: "الاثنين · الأربعاء", days: [1, 3] },
    ];
    const placed = results.filter(row => row.fstarttime && row.fendtime && row.buildingId && row.roomId && row.locationStatus !== "PENDING_ROOM" && row.locationStatus !== "LOCATION_REVIEW_REQUIRED" && row.locationStatus !== "INVALID_HISTORICAL");
    if (!placed.length) return null;

    const usedBuildingIds = new Set(placed.map(row => String(row.buildingId)));
    const buildings = locationRegistry.buildings.filter(building => usedBuildingIds.has(building.id)).sort((a,b)=>byRoomPart(a.officialCode,b.officialCode));
    const scoped = placed.filter(row =>
      (!matrixBuilding || String(row.buildingId) === matrixBuilding) &&
      (!matrixHall || String(row.roomId) === matrixHall));

    /* الأعمدةُ تتّسع لموعدٍ خارج الدوام الشامل، فلا يختفي من الجدول. */
    const from = Math.min(SCHEDULE_DAY_START, ...scoped.map(row => Math.floor(minutes(row.fstarttime) / 60) * 60));
    const to = Math.max(SCHEDULE_DAY_END, ...scoped.map(row => minutes(row.fendtime)));
    const columns: number[] = [];
    for (let point = from; point < Math.max(to, from + 60); point += 60) columns.push(point);

    type Hall = { key: string; building: string; hall: string };
    const halls: Hall[] = [...new Map<string, Hall>(scoped.map(row => {
      const building = cleanOptionText(row.AdRoomCode);
      const hall = cleanOptionText(row.AdRoomHall);
      const key = roomIdentityKey(row);
      return [key, { key, building, hall }] as const;
    })).values()].sort((a, b) => byRoom(a.building, a.hall, b.building, b.hall));

    const lines = halls.flatMap(room => DAY_GROUPS.map(group => {
      const inRoom = scoped.filter(row =>
        roomIdentityKey(row) === room.key &&
        group.days.some(index => Boolean((row as any)[DAYS[index].flag])));
      const cells = columns.map(point => ({
        point,
        rows: inRoom.filter(row => minutes(row.fstarttime) < point + 60 && minutes(row.fendtime) > point),
      }));
      return { id: `${room.key}|${group.id}`, room, group, cells, used: inRoom.length };
    })).filter(line => line.used > 0);

    return { columns, lines, buildings, total: scoped.length };
  }, [results, matrixBuilding, matrixHall, locationRegistry.buildings]);

  /* مرشّحات الشاشة تحكم عدسة القاعات أيضاً (FR-RPT-002): المبنى والقاعة من السجل
     الرسمي، ومرشّحُ أستاذٍ أو مقررٍ يقصر القاعات على التي تقع فيها مواعيدُه.
     والوقت واليوم لا يُسقطان قاعة: هما سؤالُ «متى تفرغ»، والجواب في الشبكة نفسها. */
  const roomFilterIds = useMemo(() => {
    const narrowed = filters.instructorId || filters.courseId || filters.courseCode.trim() || filters.instructorQuery.trim() || filters.civil.trim();
    return narrowed ? new Set(results.map(row => String(row.roomId || "")).filter(Boolean)) : null;
  }, [results, filters.instructorId, filters.courseId, filters.courseCode, filters.instructorQuery, filters.civil]);
  const roomLoad = useMemo(() => {
    if (!occupancy?.rooms?.length) return null;
    const visibleRooms = occupancy.rooms.filter((room: any) =>
      (!filters.building || String(room.buildingId || "") === filters.building)
      && (!filters.hall || String(room.roomId || "") === filters.hall)
      && (!roomFilterIds || roomFilterIds.has(String(room.roomId || ""))));
    if (!visibleRooms.length) return { slots: [] as number[], rooms: [] as any[], totalRate: 0, days: [] as number[], hidden: occupancy.rooms.length };
    const allBusy = visibleRooms.flatMap((room: any) => room.busy || []);
    const dayStart = Math.min(SCHEDULE_DAY_START, ...allBusy.map((slot: any) => Math.floor(slot.from / 60) * 60));
    const dayEnd = Math.max(SCHEDULE_DAY_END, ...allBusy.map((slot: any) => slot.to));
    const slots: number[] = [];
    for (let point = dayStart; point < dayEnd; point += 60) slots.push(point);
    const days = roomDay === "week" ? [0, 1, 2, 3, 4] : [roomDay];
    const capacity = slots.length * days.length;

    const rooms = visibleRooms.map((room: any) => {
      const busy = (room.busy || []).filter((slot: any) => days.includes(slot.day));
      // One cell per hour: 0 = free, otherwise how many of the chosen days are taken.
      const cells = slots.map(point => {
        const taken = days.filter(day => busy.some((slot: any) => slot.day === day && slot.from < point + 60 && slot.to > point));
        const mine = days.some(day => busy.some((slot: any) => slot.day === day && slot.mine && slot.from < point + 60 && slot.to > point));
        return { point, taken: taken.length, mine };
      });
      const used = cells.reduce((total, cell) => total + cell.taken, 0);
      // Free windows are runs of untouched hours, and only worth naming at 60m+.
      const windows: Array<{ day: number; from: number; to: number }> = [];
      days.forEach(day => {
        let run: number | null = null;
        slots.forEach(point => {
          const free = !busy.some((slot: any) => slot.day === day && slot.from < point + 60 && slot.to > point);
          if (free && run === null) run = point;
          if (!free && run !== null) { windows.push({ day, from: run, to: point }); run = null; }
        });
        if (run !== null) windows.push({ day, from: run, to: dayEnd });
      });
      return {
        key: `${room.room}|${room.hall}`,
        name: `${room.room}/${room.hall}`,
        roomId: String(room.roomId || ""),
        mine: Boolean(room.mine),
        cells, windows,
        usedHours: used,
        rate: Math.round((used / Math.max(1, capacity)) * 100)
      };
    });
    const totalRate = Math.round(rooms.reduce((total: number, room: any) => total + room.rate, 0) / Math.max(1, rooms.length));
    /* The grid is a MAP of the estate, not a ranking of it: a reader looks up
       a hall by its number, so the rows run in room order — building then
       hall, numerically. It used to lead with the busiest room, which is why
       «9/F13» sat above «7/F31» and the sheet read as if it had no order at
       all. The occupancy share is still on every row for whoever wants it. */
    return { slots, rooms: rooms.sort((a: any, b: any) => byRoomLabel(a.name, b.name)), totalRate, days, hidden: occupancy.rooms.length - visibleRooms.length };
  }, [occupancy, roomDay, filters.building, filters.hall, roomFilterIds]);

  /* ── نسبة الإشغال (utils/occupancyHeat) ─────────────────────────────────
     الموقع يقرأ صفوف الاستعلام نفسها، بمرشّحاتها كبقية العدسات؛ والعائلة تقرأ
     القسم كاملاً في كل كلياته. والقاعة تُعرَّف بكليتها: «1/101» في البنين
     غير «1/101» في البنات. */
  const familyActive = occupancyScope === "family" && familyScopes.length > 1;
  const occupancyRows = familyActive ? (familyRead?.key === familyKey ? familyRead.rows : []) : results;
  const occupancyRoomKey = useCallback((row: FSchedule) => {
    const place = placeOfRow(row);
    return place === "بلا قاعة" ? "" : `${Number(row.AdCollegeId) || 0}|${place}`;
  }, []);
  const occupancyWanted = lens === "occupancy" || printKind === "occupancy";
  const occupancyHeat = useMemo(
    () => (occupancyWanted ? buildOccupancyHeat(occupancyRows, occupancyRoomKey) : null),
    [occupancyWanted, occupancyRows, occupancyRoomKey],
  );
  /* وفي العائلة شبكةٌ لكل كلية تحت الشبكة الجامعة: أين يقع الزحام بين المواقع. */
  const occupancySites = useMemo(() => {
    if (!occupancyWanted || !familyActive) return [] as Array<{ collegeId: number; label: string; heat: OccupancyHeat }>;
    return familyScopes.map(scope => ({
      collegeId: scope.collegeId,
      label: collegeById.get(scope.collegeId)?.AdCollegeName || `الكلية ${scope.collegeId}`,
      heat: buildOccupancyHeat(occupancyRows.filter(row => Number(row.AdCollegeId) === scope.collegeId && Number(row.AdSectionId) === scope.sectionId), occupancyRoomKey),
    })).filter(site => site.heat.lectures > 0);
  }, [occupancyWanted, familyActive, familyScopes, occupancyRows, occupancyRoomKey, collegeById]);
  /* القاعات الأكثر استخداماً في النطاق نفسه (الموقع أو عائلة القسم): ساعات
     إشغال القاعة ÷ ساعات اليوم الرسمية على خمسة أيام — الاستخدام التقديري. */
  const occupancyTopRooms = useMemo(() => {
    if (lens !== "occupancy") return [] as Array<{ key: string; name: string; roomId?: string; code: string; hall: string; collegeId: number; sessions: number; occupied: number; utilization: number }>;
    const rooms = new Map<string, { key: string; name: string; roomId?: string; code: string; hall: string; collegeId: number; sessions: number; occupied: number; utilization: number }>();
    occupancyRows.forEach(row => {
      const key = occupancyRoomKey(row);
      if (!key) return;
      const item = rooms.get(key) || { key, name: placeOfRow(row), roomId: row.roomId ? String(row.roomId) : undefined, code: String(row.AdRoomCode || "").trim(), hall: String(row.AdRoomHall || "").trim(), collegeId: Number(row.AdCollegeId) || 0, sessions: 0, occupied: 0, utilization: 0 };
      item.sessions += 1;
      item.occupied += Math.max(0, minutes(row.fendtime) - minutes(row.fstarttime)) * DAYS.filter(day => (row as any)[day.flag]).length;
      if (!item.roomId && row.roomId) item.roomId = String(row.roomId);
      rooms.set(key, item);
    });
    return [...rooms.values()]
      .map(item => ({ ...item, utilization: Math.round(Math.min(100, Math.max(0, item.occupied / Math.max(1, 5 * SCHEDULE_DAY_SPAN) * 100))) }))
      .sort((a, b) => b.occupied - a.occupied || byRoomLabel(a.name, b.name))
      .slice(0, 8);
  }, [lens, occupancyRows, occupancyRoomKey]);
  const occupancyScopeLabel = familyActive
    ? `عائلة القسم — ${familyScopes.map(scope => collegeById.get(scope.collegeId)?.AdCollegeName).filter(Boolean).join(" · ")}`
    : collegeName ? `الموقع — ${collegeName}` : "الموقع المفتوح";
  const occupancyCampusOrder = useMemo(() => familyScopes.map(scope => scope.collegeId), [familyScopes]);
  const closeOccupancyPick = useCallback(() => setOccupancyPick(null), []);
  /* العائلة قيد القراءة: لا طباعة لنسخةٍ نصفها قديم، ولا هيكلَ انتظارٍ فوق شبكةٍ معروضة. */
  const familyPending = familyActive && (!familyRead || familyRead.key !== familyKey || familyRead.loading);
  const familyFirstLoad = familyActive && (!familyRead || familyRead.key !== familyKey || (familyRead.loading && !familyRead.rows.length));

  /* ما لم يدخل حسابَ القاعات: يُقال بجانب العدّاد، فلا يثق القارئ برقمٍ ناقصٍ لا يعرف أنه ناقص. */
  const excludedRows = useMemo(
    () => (lens === "occupancy" ? excludedFromRooms(occupancyRows) : lens === "room" || lens === "matrix" ? excludedFromRooms(results) : []),
    [lens, occupancyRows, results],
  );

  // --- output --------------------------------------------------------------

  /** Every filter the screen is showing travels with the export, so the
   *  spreadsheet is the same answer in another format — not a wider one. */
  const queryString = () => {
    const params = new URLSearchParams();
    if (filters.termId) params.set("termId", String(filters.termId));
    if (filters.collegeId) params.set("collegeId", String(filters.collegeId));
    if (filters.sectionId) params.set("sectionId", String(filters.sectionId));
    if (filters.instructorId) params.set("instructorId", String(filters.instructorId));
    if (filters.building) params.set("building", filters.building);
    if (filters.hall) params.set("hall", filters.hall);
    if (filters.courseId) params.set("courseId", String(filters.courseId));
    if (filters.courseCode.trim()) params.set("courseCode", filters.courseCode.trim());
    if (filters.civil.trim()) params.set("civil", filters.civil.trim());
    if (timeWindowState(filters.startTime, filters.endTime) === "ok") {
      params.set("startTime", filters.startTime);
      params.set("endTime", filters.endTime);
    }
    DAYS.forEach(day => { if (filters[day.key]) params.set(day.key, "true"); });
    return params.toString();
  };
  useEffect(() => {
    if (!scopeMenu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event.type === "pointerdown" && (event.target as HTMLElement)?.closest?.(".query-report-action")) return;
      setScopeMenu(null);
    };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", close, true);
    return () => { document.removeEventListener("pointerdown", close, true); document.removeEventListener("keydown", close, true); };
  }, [scopeMenu]);

  /* خطوط الورقة تصل قبل أول طباعة: printFit يقيس الصفحة بها. */
  useEffect(() => { warmPrintFonts(); }, []);

  /**
   * الوثيقتان معاً.
   *
   * الملحق يُجلب أولاً وينتظر — ثم تُطلب الطباعة. والترتيب هنا ليس تفصيلاً:
   * أمر الطباعة يجب أن يخرج من نفس ضغطة الإصبع، وقراءةٌ شبكيةٌ بينهما تجعل
   * بعض المتصفّحات تتجاهل الأمر بصمت. فالشبكة تنتهي قبل أن يبدأ الطبع.
   *
   * وفشلُ الملحق لا يمنع الشامل: تُطبع الوثيقة الرسمية وحدها، لأن تقريراً
   * ناقصاً خيرٌ من تقريرٍ لا يخرج.
   */
  const printComprehensiveWithChanges = async () => {
    if (showPwaPrintHelp()) return;
    const { collegeId, sectionId, termId } = filters;
    if (!collegeId || !sectionId || !termId) { printReport("comprehensive"); return; }
    setAppendixBusy(true);
    let appendix: ChangesAppendix | null = null;
    try {
      const response = await fetch(`/api/reports/schedule-changes?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`);
      if (response.ok) {
        const data = await response.json();
        appendix = {
          summary: String(data.summary || ""),
          round: Number(data.round || 0),
          firstReview: Boolean(data.diff?.firstReview),
          counts: data.diff?.counts || { added: 0, removed: 0, changed: 0, unchanged: 0 },
          entries: data.diff?.entries || [],
        };
      }
    } catch { /* الشامل يُطبع وحده */ }
    setAppendixBusy(false);
    flushSync(() => { setChangesAppendix(appendix); });
    /* والرفع بعدها إلى `printReport` نفسها: هي التي تعرف متى انتهت الطباعة
       حقّاً — عند `afterprint` أو عند عودة القارئ إلى الصفحة — وقد تعلّمت ذلك
       من عطبٍ سابقٍ في هذا الملفّ بعينه. ومؤقّتٌ بثانيةٍ ونصف لا يعرفه. */
    printReport("comprehensive");
  };

  /**
   * ── أمرُ الطباعة: مسارٌ واحد لكل الأوراق ──────────────────────────────────
   *
   * كان في هذا الملف ثلاثُ نسخٍ من هذا المسار، وافترقت: نسختا «كل الفروع» وتقرير
   * التغييرات كانتا تنزعان هندسة الورقة حين يعود القارئ إلى الصفحة — وSafari على
   * iOS يُعيد الصفحة مرئيةً ومعاينةُ الطباعة ما زالت مفتوحة، فتنهار الترويسة.
   * فصارت كلها هنا، بسلوك النسخة الصحيحة:
   *
   * Safari/WebKit has a long-standing failure mode where an active EventSource
   * can make window.print() silently do nothing. Pause the live schedule stream
   * synchronously inside the same tap, commit the requested sheet synchronously,
   * then invoke the browser print command without RAF/timers/await.
   *
   * Two different things end here, and they must not end together.
   * Restoring the live stream is safe at any moment. STRIPPING THE PRINT
   * ATTRIBUTES IS NOT: a preview can still be open, and Safari re-lays the
   * preview out when the document changes — so a timer that cleared them
   * mid-preview re-flowed the sheets and produced the broken portrait
   * letterheads. The attributes now come off only when the printing is
   * really over: afterprint, or the moment the reader comes back to the
   * page. The timer restores the stream and nothing else.
   */
  const invokePrint = (kind: string, title: string) => {
    closeReportEvents();
    const printedStamp = printedStampFor(kind);
    const root = document.documentElement;
    const originalTitle = document.title;
    document.title = title;
    root.dataset.printKind = kind;
    /* موفّر الحبر: سمةٌ تلوّن الرسم بالرمادي ولا تمسّ قياساً واحداً (src/styles/59-print-ink.css). */
    if (inkRef.current) root.dataset.printInk = "1";
    /* ── ورقة واحدة لكل التقارير: عرضية ─────────────────────────────────
       Chrome asks for the landscape page through `@page`; Safari ignores that,
       so the sheet is painted rotated inside Safari's portrait page — geometry
       only, and invisible to every other engine. */
    if (SAFARI_PRINT_ENGINE || IOS_CHROME_PRINT_ENGINE) root.dataset.printRotate = "1";
    if (CHROMIUM_PRINT_ENGINE) root.dataset.printChromium = "1";
    /* ── الورقة تمتلئ ولا تُقصّ ───────────────────────────────────────────
       كل صفحةٍ تُكبَّر إلى أقصى ما تحمله ورقة A4، أو تُصغَّر حتى تدخلها كلها
       (src/utils/printFit.ts). تُقاس بعد سمات المحرّك أعلاه لأنها تغيّر هندسة
       الورقة، ومتزامنةً فلا تكسر شرط Safari أن يأتي الأمر في اللمسة نفسها. */
    fitPrintPages(document.getElementById("app-print-root") || document);
    let leftForPrint = false;
    let resumed = false;
    const clearPrintFlags = () => {
      delete root.dataset.printKind;
      delete root.dataset.printRotate;
      delete root.dataset.printChromium;
      delete root.dataset.printInk;
      /* وأحجامُ الصفحات معها: قِيست لهذه الطباعة، وطباعةٌ لاحقة من قائمة
         المتصفّح بعد تغيّر البيانات تخرج بالحجم المصمَّم لا بحجمٍ قديم. */
      clearPrintFit(document.getElementById("app-print-root") || document);
      /* وملحقُ التغييرات معها: هو جزءٌ من الوثيقة المعروضة، ونزعُه أثناء
         المعاينة يُسقطه من المطبوع أو يُعيد ترتيب الصفحات. */
      setPrintRowsOverride(null);
      setPrintCollegeOverride("");
      setChangesAppendix(null);
    };
    const resume = () => {
      if (resumed) return;
      resumed = true;
      /* الورقة خرجت: يُسجَّل ختمها الآن، لا قبل الأمر. */
      sendReportStamp(printedStamp);
      window.removeEventListener("afterprint", resume);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearPrintFlags();
      document.title = originalTitle;
      openReportEvents();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") leftForPrint = true;
      else if (leftForPrint) {
        /* iOS Safari can make the document visible while its print preview is
           still open. Resume live updates, but keep the landscape geometry
           until `afterprint`; clearing it here collapses the letterhead. */
        leftForPrint = false;
        document.title = originalTitle;
        openReportEvents();
      }
    };
    window.addEventListener("afterprint", resume, { once: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    let invoked = false;
    if (!invoked && SAFARI_PRINT_ENGINE && !isNativeApp() && typeof document.execCommand === "function") {
      try { invoked = document.execCommand("print"); } catch { invoked = false; }
    }
    if (!invoked) window.print();

    /* If a browser no-ops the print command, don't leave live updates paused —
       but leave the sheet exactly as the printer sees it.

       وملحقُ التغييرات يُرفع هنا أيضاً: متصفّحٌ ابتلع أمر الطباعة لا يبعث
       `afterprint` ولا يُخفي الصفحة، فلا شيء بعدها يرفع الملحق — فيبقى مركَّباً
       ويخرج مع أول طباعةٍ شاملةٍ بعده لم تطلبه. */
    window.setTimeout(() => {
      if (!leftForPrint && !resumed) {
        openReportEvents();
        document.title = originalTitle;
        setChangesAppendix(null);
        setPrintRowsOverride(null);
        setPrintCollegeOverride("");
      }
    }, 2500);
  };

  const REPORT_TITLES: Record<Exclude<PrintKind, null>, string> = {
    list: "نتائج الاستعلام", week: "الأسبوع", instructor: "تقرير الأستاذ", courseLoad: "توزيع المواد بين المواقع", room: "إشغال القاعات والفراغات", occupancy: "نسبة الإشغال", roomInstructor: "القاعات والأساتذة",
    matrix: "القاعات والأوقات", time: "الأوقات", visiting: "المنتدبون — الفصل الحالي",
    visitingHistory: "المنتدبون — كل الفصول", fairness: "عدالة توزيع العبء", balance: "ميزان الأقسام",
    courseRoom: "المقررات × القاعات", decision: "لوحة القرار", registrar: "مطابقة التسجيل",
    comprehensive: "تقرير الجدول الشامل", "comprehensive-branch": "تقرير الجدول الشامل — كل الفروع",
    morning: "موجز الصباح",
  };

  const printReport = (kind: Exclude<PrintKind, null> = lens, titleOverride?: string) => {
    if (showPwaPrintHelp()) return;
    closeReportEvents();
    /* ── لكل أمر طباعة وثيقته وحدها ────────────────────────────────────
       تقرير التغييرات يبقى في الذاكرة بعد فتحه مرة، ومنفذه يعيش بجانب منفذ
       التقارير. فقبل أي طباعة أخرى يُفرَّغ صراحةً: القارئ طلب وثيقة واحدة،
       فلا تخرج معها وثيقة لم يطلبها. */
    if (printKind !== kind || authorityReport || authorityBook) {
      flushSync(() => {
        setPrintKind(kind);
        setAuthorityReport(null);
        setAuthorityBook(null);
      });
    }
    invokePrint(kind, `القرار الأكاديمي · ${titleOverride || REPORT_TITLES[kind]}`);
  };

  /* أوراق التقريرين المركّبين: كل خيارٍ يصل إلى أمر الطباعة الذي كان يخرج به. */
  const reportChoiceContext = { collegeName, branchLabels: branchSites.map(site => site.siteLabel) };
  const comprehensiveList = comprehensiveChoices(reportChoiceContext);
  const authorityList = authorityChoicesWithSince(reportChoiceContext);
  const printComprehensiveChoice = (id: ComprehensiveChoiceId) => {
    setScopeMenu(null);
    switch (id) {
      case "site": printReport("comprehensive"); break;
      case "site-appendix": void printComprehensiveWithChanges(); break;
      case "branches": void printBranchComprehensive(); break;
    }
  };
  const printAuthorityChoice = (id: AuthorityChoiceId | "since") => {
    setScopeMenu(null);
    switch (id) {
      case "since": void printSinceReport(); break;
      case "site": void printAuthorityReport(false); break;
      case "branches": void printBranchAuthorityReport(false); break;
      case "site-civil": void printAuthorityReport(true); break;
      case "branches-civil": void printBranchAuthorityReport(true); break;
    }
  };

  /* يطبع تقرير الأستاذ من نطاق مستقل عن مرشحات العرض الحالية. كل قراءة تمر
     عبر /api/schedules، الذي يقصر الصفوف على صلاحيات الحساب قبل إرجاعها. */
  const printInstructorScope = async (scope: "college" | "all-colleges", collegeId = filters.collegeId) => {
    /* القائمة تُغلق أولاً في كل حال: ضغطةٌ لا تُغلقها ولا تطبع تبدو للقارئ زرّاً معطّلاً. */
    setScopeMenu(null);
    if (showPwaPrintHelp()) return;
    if (!filters.termId) { setError("اختر الفصل أولاً لطباعة تقرير الأستاذ."); return; }
    const instructorId = Number(filters.instructorId || 0);
    /* بلا أستاذٍ مختار يُطبع أساتذة العرض كلهم (src/utils/instructorReportScope.ts)
       — كان هذا رجوعاً صامتاً، وهو حال الشاشة أول ما تُفتح. */
    const who = instructorReportScope({
      instructorId,
      instructorQuery: filters.instructorQuery,
      viewInstructorIds: results.map(row => Number(row.AdInstructorId)),
      normalize: sortKey,
      nameOf: id => instructorById.get(id)?.AdInstructorName || "",
    });
    if ("reason" in who) { setError(who.reason); return; }
    setBranchBusy(true);
    setError(null);
    try {
      const targets = scope === "all-colleges"
        ? collegeOptions.map(college => ({ id: Number(college.AdCollegeId), name: college.AdCollegeName }))
        : [{ id: collegeId, name: collegeById.get(collegeId)?.AdCollegeName || "الكلية المحددة" }];
      const responses = await Promise.all(targets.map(async target => {
        const query = new URLSearchParams({ termId: String(filters.termId) });
        if (target.id) query.set("collegeId", String(target.id));
        const response = await fetch(`/api/schedules?${query}`);
        if (!response.ok) throw new Error("تعذرت قراءة جداول الأستاذ في النطاق المطلوب");
        return { target, rows: await response.json() as FSchedule[] };
      }));
      const matches = responses.flatMap(({ rows }) => rows).filter(who.matches);
      if (!matches.length) { setError("لا مواعيد للأساتذة المطلوبين في هذا النطاق."); return; }
      const chosenCollege = scope === "college" ? collegeById.get(collegeId)?.AdCollegeName || "" : "كل الكليات";
      const instructorName = instructorId ? instructorById.get(instructorId)?.AdInstructorName : who.label;
      const title = `تقرير الأستاذ — ${instructorName ? withVisitingSuffix(instructorName, !!instructorId && isVisitingInstructor(instructorId)) : "استعلام"} — ${scope === "college" ? chosenCollege : "كل الكليات"}`;
      flushSync(() => { setPrintRowsOverride(matches); setPrintCollegeOverride(chosenCollege); setPrintKind("instructor"); setAuthorityReport(null); setAuthorityBook(null); });
      printReport("instructor", title);
    } catch (e: any) {
      setError(e?.message || "تعذر إعداد تقرير الأستاذ");
    } finally { setBranchBusy(false); }
  };

  useEffect(() => {
    let cancelled = false;
    const { collegeId, sectionId, termId } = filters;
    if (!collegeId || !sectionId || !termId || all.length === 0) { setAuthorityReportAvailable(false); return; }
    const query = new URLSearchParams({ collegeId:String(collegeId), sectionId:String(sectionId), termId:String(termId), meta:"1" });
    fetch(`/api/reports/authority-pdf-diff?${query}`)
      .then(async response => response.ok ? response.json() : null)
      /* The report is a comparison document, not merely a red "changes exist"
         alarm. If a saved Authority-PDF baseline exists, keep the report button
         visible even when the current comparison happens to have zero changes;
         the report itself can then state that cleanly. Hiding it behind
         `hasChanges` made a valid report disappear from Query Center. */
      .then(data => { if (!cancelled) { setAuthorityReportAvailable(Boolean(data?.draftId)); setAuthorityDraftId(String(data?.draftId || "")); } })
      .catch(() => { if (!cancelled) setAuthorityReportAvailable(false); });
    return () => { cancelled = true; };
  }, [filters.collegeId, filters.sectionId, filters.termId, all.length, authorityTick]);

  /* الطباعة بعد القراءة: تُجلب البيانات أولاً ثم تُثبَّت الورقة ثم يُستدعى أمر الطباعة
     — من المسار الواحد نفسه (invokePrint). */
  const runPrint = (kind: string) => {
    const titles: Record<string, string> = {
      comprehensive: "تقرير الجدول الشامل",
      "comprehensive-branch": "تقرير الجدول الشامل — كل الفروع",
      "authority-pdf": "تقرير تغييرات الجدول",
    };
    invokePrint(kind, `القرار الأكاديمي · ${titles[kind] || "التقرير"}`);
  };

  const printBranchComprehensive = async () => {
    if (showPwaPrintHelp()) return;
    if (!branchSites.length) return;
    setError(null);
    const { denied } = await loadBranchRows();
    if (denied.length) setError(`لم تُدرج مواقع خارج صلاحياتك: ${denied.join("، ")}.`);
    flushSync(() => { setPrintKind("comprehensive-branch"); setAuthorityReport(null); setAuthorityBook(null); });
    runPrint("comprehensive-branch");
  };

  const printBranchAuthorityReport = async (civil = false) => {
    if (showPwaPrintHelp()) return;
    if (!branchSites.length || !filters.termId) return;
    setAuthorityReportBusy(true);
    setError(null);
    try {
      await loadBranchRows();
      const books: Array<{ site: BranchScope; report: AuthorityReport }> = [];
      const missing: string[] = [];
      for (const site of branchSites) {
        const query = new URLSearchParams({ collegeId: String(site.collegeId), sectionId: String(site.sectionId), termId: String(filters.termId) });
        const response = await fetch(`/api/reports/authority-pdf-diff?${query}`);
        if (!response.ok) { missing.push(site.siteLabel); continue; }
        books.push({ site, report: await response.json() as AuthorityReport });
      }
      if (!books.length) throw new Error("لا توجد نسخة PDF معتمدة محفوظة لأي من مواقع هذا القسم.");
      if (missing.length) setError(`مواقع بلا نسخة معتمدة محفوظة لم تُدرج: ${missing.join("، ")}.`);
      flushSync(() => { setAuthorityCivil(civil); setAuthorityReport(null); setAuthorityBook(books); });
      runPrint("authority-pdf");
    } catch (e: any) {
      setError(e?.message || "تعذر إعداد تقرير تغييرات الجدول لكل الفروع");
    } finally { setAuthorityReportBusy(false); }
  };

  /* ── «منذ متى؟»: الورقةُ الرسمية نفسها بما تغيّر منذ الوقت المختار ─────────
     البياناتُ من /api/reports/schedule-changes?since= كما تقرؤها شاشة «تغييرات
     الجدول»، وبالمحوّل نفسه (sinceSheetProps)؛ وتُطبع من المسار الواحد بختمها. */
  const printSinceReport = async () => {
    if (showPwaPrintHelp()) return;
    if (!filters.collegeId || !filters.sectionId || !filters.termId) {
      setError("اختر الفصل والكلية والقسم أولاً لفتح تقرير تغييرات الجدول.");
      return;
    }
    const since = sinceIsoFor(sinceChoice);
    if (!since) { setError("اختر يوماً ووقتاً صالحين."); return; }
    setAuthorityReportBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        collegeId: String(filters.collegeId),
        sectionId: String(filters.sectionId),
        termId: String(filters.termId),
        since,
      });
      const response = await fetch(`/api/reports/schedule-changes?${query}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر إعداد تقرير تغييرات الجدول");
      if (!data.since || !data.sincePrint) throw new Error("تعذر إعداد تقرير تغييرات الجدول");
      setSinceTruncatedAt(data.since.truncated ? (data.since.oldestAt || null) : undefined);
      closeReportEvents();
      flushSync(() => { setAuthorityCivil(false); setAuthorityBook(null); setAuthorityReport(null); setSinceSheet(sinceSheetProps(data.sincePrint, data.since)); });
      invokePrint("authority-pdf", `القرار الأكاديمي · تقرير تغييرات الجدول — ${sectionName || "القسم"}`);
    } catch (e: any) {
      setError(e?.message || "تعذر إعداد تقرير تغييرات الجدول");
    } finally {
      setAuthorityReportBusy(false);
    }
  };

  const printAuthorityReport = async (civil = false) => {
    if (showPwaPrintHelp()) return;
    if (!filters.collegeId || !filters.sectionId || !filters.termId) {
      setError("اختر الفصل والكلية والقسم أولاً لفتح تقرير تغييرات الجدول.");
      return;
    }
    setAuthorityReportBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        collegeId: String(filters.collegeId),
        sectionId: String(filters.sectionId),
        termId: String(filters.termId),
      });
      const response = await fetch(`/api/reports/authority-pdf-diff?${query}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر إعداد تقرير تغييرات الجدول");

      closeReportEvents();
      flushSync(() => { setAuthorityCivil(civil); setAuthorityBook(null); setAuthorityReport(data as AuthorityReport); });
      /* بحجمه المعتمد؛ ولا تُصغَّر منه إلا صفحةٌ كانت ستُقصّ (printFit). */
      invokePrint("authority-pdf", `القرار الأكاديمي · تقرير تغييرات الجدول — ${sectionName || "القسم"}`);
    } catch (e: any) {
      setError(e?.message || "تعذر إعداد تقرير تغييرات الجدول");
    } finally {
      setAuthorityReportBusy(false);
    }
  };

  const groups = lens === "instructor" ? byInstructor : [];
  const courseLoadRows = siteLoadRead?.termId === filters.termId && !siteLoadRead.loading ? siteLoadRead.rows : [];
  useEffect(() => {
    const missingSections = new Set<number>();
    for (const row of [...all, ...(printRowsOverride || []), ...courseLoadRows]) {
      const courseId = Number(row.AdCourseId || 0), sectionId = Number(row.AdSectionId || 0);
      if (courseId && sectionId && !courseById.has(courseId) && !scopeGapSectionsTried.current.has(sectionId)) missingSections.add(sectionId);
    }
    if (!missingSections.size) return;
    /* Each section is asked once (the ref), so no request is cancelled half-way. */
    missingSections.forEach(id => scopeGapSectionsTried.current.add(id));
    void Promise.all([...missingSections].map(id => fetch(`/api/courses?sectionId=${id}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : []))
      .catch(() => [])))
      .then(lists => {
        const found = lists.flat().filter((course: any) => course && Number(course.AdCourseId));
        if (found.length) setScopeGapCourses(previous => [...previous, ...found]);
      });
  }, [all, printRowsOverride, courseLoadRows, courseById]);
  const courseLoads = useMemo(() => instructorCourseLoad(courseLoadRows, instructorById, courseById, collegeById)
    .filter(person => (!filters.instructorId || person.instructorId === filters.instructorId)
      && (!filters.instructorQuery.trim() || sortKey(person.instructorName).toLowerCase().includes(sortKey(filters.instructorQuery.trim()).toLowerCase()))
      && (!filters.civil.trim() || String(instructorById.get(person.instructorId)?.AdInstructorCivil || "").includes(filters.civil.trim()))),
  [courseLoadRows, instructorById, courseById, collegeById, filters.instructorId, filters.instructorQuery, filters.civil]);
  const courseLoadMax = Math.max(1, ...courseLoads.map(person => person.courseCount));
  /* نوعُ المقرر يُقارَن بنوع القاعة المسجَّل لها؛ بلا نوعٍ في أيٍّ منهما لا مقارنة ولا مخالفة. */
  const roomTypeMismatches = useMemo(() => results.flatMap(row => {
    const wanted = String(courseById.get(row.AdCourseId)?.CourseRoomType || "").trim();
    const room = rowLocation(row).room;
    const actual = roomTypeIn(room as any, row.AdSectionId, locationRegistry.roomTypeScopes);
    return wanted && actual && wanted !== actual ? [{ row, wanted, actual, room: [row.AdRoomCode, room?.canonicalCode || row.AdRoomHall].filter(Boolean).join("/") }] : [];
  }).sort((a, b) => byArabic(String(a.row.AdCourseName || ""), String(b.row.AdCourseName || "")) || String(a.row.SCode).localeCompare(String(b.row.SCode), "en")),
  [results, courseById, rowLocation]);
  const roomTypeRoomCount = useMemo(() => new Set(roomTypeMismatches.map(item => roomIdentityKey(item.row) || item.room)).size, [roomTypeMismatches]);
  const roomTypeGroups = useMemo(() => {
    const byCourse = new Map<number, { courseId: number; name: string; code: string; items: typeof roomTypeMismatches }>();
    for (const item of roomTypeMismatches) {
      const id = Number(item.row.AdCourseId);
      const course = courseById.get(id);
      const group = byCourse.get(id) || { courseId: id, name: String(item.row.AdCourseName || course?.CourseName || ""), code: courseNumberOf(item.row, course), items: [] };
      group.items.push(item);
      byCourse.set(id, group);
    }
    return [...byCourse.values()].sort((a, b) => b.items.length - a.items.length || byArabic(a.name, b.name));
  }, [roomTypeMismatches, courseById, courseNumberOf]);
  const roomTeacherIndex = useMemo(() => roomInstructorDirectory(results, instructorById), [results, instructorById]);
  const maxLoad = Math.max(1, ...byInstructor.map(group => group.load));
  const maxSlot = Math.max(1, ...byTime.map(slot => slot.count));
  const selectedResult = selectedResultId === null ? null : results.find(row => row.id === selectedResultId) || null;
  const pickedCourse = selectedResult ? courseById.get(selectedResult.AdCourseId) : null;
  const pickedInstructor = selectedResult ? instructorById.get(selectedResult.AdInstructorId) : null;
  const selectedResultDetail = selectedResult ? (
    <>
      <div className="query-detail-backdrop no-print" onMouseDown={() => setSelectedResultId(null)} aria-hidden="true" />
      <aside
        className="occupancy-pick query-detail-panel no-print"
        id="query-result-detail-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`تفاصيل ${pickedCourse?.CourseName || selectedResult.AdCourseName || "الموعد"}`}
      >
        <header>
          <div><small>تفاصيل الموعد</small><div className="course-room-type-line"><strong>{pickedCourse?.CourseName || selectedResult.AdCourseName || "—"}<CourseTags courseId={selectedResult.AdCourseId} /></strong><CourseRoomTypeBadge type={pickedCourse?.CourseRoomType} compact/></div></div>
          <span className="occupancy-pick-count">الشعبة {selectedResult.SCode || "—"}</span>
          {canSchedule && onOpenSchedule ? <button type="button" data-guide-ignore="يفتح الجدول على هذا الموعد؛ لا يكتب شيئاً" onClick={() => openInSchedule(selectedResult)} aria-label="افتحه في الجدول" title="افتحه في الجدول"><CalendarPlus aria-hidden="true" /></button> : null}
          <button type="button" onClick={() => setSelectedResultId(null)} aria-label="إغلاق التفاصيل" title="إغلاق"><X aria-hidden="true" /></button>
        </header>
        <div className="occupancy-pick-rows">
          <article>
            <strong className="report-instructor-with-badge"><span className="rib-name">{pickedInstructor?.AdInstructorName || "بدون أستاذ"}</span>{personChips(selectedResult.AdInstructorId)}</strong>
            <span>{sectionById.get(selectedResult.AdSectionId)?.AdSectionName || "بدون قسم"}</span>
            <em>{dayText(selectedResult) || "بلا أيام"}</em>
            <time dir="ltr">{formatScheduleTimeRange(selectedResult.fstarttime, selectedResult.fendtime)}</time>
          </article>
          <article>
            <strong>{courseNumberOf(selectedResult, pickedCourse) || "بدون رمز"}</strong>
            <span>{collegeById.get(selectedResult.AdCollegeId)?.AdCollegeName || "بدون كلية"}</span>
            <em>{[selectedResult.AdRoomCode, selectedResult.AdRoomHall].filter(Boolean).join("/") || "بدون قاعة"}</em><CompanionFacilityBadge row={selectedResult} compact />
            <span>{selectedResult.fdetail || "لا توجد ملاحظات"}</span>
          </article>
        </div>
      </aside>
    </>
  ) : null;
  // The detail reads as a side panel, so the results list keeps its place and
  // its scroll. Escape closes it back to exactly where the reader left off.
  useEffect(() => {
    if (selectedResultId === null) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setSelectedResultId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedResultId]);
  useEffect(() => {
    setSelectedResultId(null);
  }, [lens]);
  // The room-occupancy reading is the same side panel; Escape closes it too.
  useEffect(() => {
    if (!roomPick) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setRoomPick(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [roomPick]);
  useEffect(() => {
    if (!occupancyPick) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOccupancyPick(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [occupancyPick]);

  /* على الهاتف تُفتح العدسات كلها: الشبكتان العريضتان تُسحبان أفقياً داخل إطارهما
     (query-wide-scroll) بدل نافذةٍ تقول «افتحه من الكمبيوتر». */
  const selectLens = (next: Lens) => {
    /* اختيار تقريرٍ آخر يبدأه من أوله، كما يفعل «اسأل» (applyAsk): مرشّحات
       التقرير السابق ونتيجته المفتوحة وقائمة طباعته لا تنتقل إليه. يبقى النطاق
       (الكلية والقسم والفصل). و«المنتدبون» و«كل الفصول» وجهان لتقريرٍ واحد. */
    const pair = new Set<Lens>(["visiting", "visitingHistory"]);
    const another = next !== lens && !(pair.has(next) && pair.has(lens));
    runVisualTransition(() => {
      if (another) {
        resetFilters();
        setSelectedResultId(null);
        setScopeMenu(null);
        setAskNote(null);
      }
      setLens(next);
      setPrintKind(next === "decision" ? "list" : next);
      setOpenGroup(null);
      setRoomPick(null);
      setOccupancyPick(null);
    });
  };

  /* شريط العدسات أطول من الشاشة: العدسة المختارة تُمرَّر إلى المنظور، وطرفا الشريط
     يُظلَّلان ما دام فيهما ما لا يُرى (data-more-start / data-more-end). */
  const lensStripRef = useRef<HTMLElement | null>(null);
  const [stripMore, setStripMore] = useState({ start: false, end: false });
  const measureStrip = useCallback(() => {
    const strip = lensStripRef.current;
    if (!strip) return;
    const max = strip.scrollWidth - strip.clientWidth;
    const offset = Math.abs(strip.scrollLeft);
    setStripMore(previous => {
      const next = { start: max > 2 && offset > 2, end: max > 2 && offset < max - 2 };
      return previous.start === next.start && previous.end === next.end ? previous : next;
    });
  }, []);
  useEffect(() => {
    const strip = lensStripRef.current;
    if (!strip) return;
    measureStrip();
    strip.addEventListener("scroll", measureStrip, { passive: true });
    window.addEventListener("resize", measureStrip, { passive: true });
    return () => { strip.removeEventListener("scroll", measureStrip); window.removeEventListener("resize", measureStrip); };
  }, [measureStrip, shownLenses.length]);
  useEffect(() => {
    const tab = document.getElementById(`query-lens-tab-${lens === "visitingHistory" ? "visiting" : lens}`);
    try { tab?.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch { /* jsdom */ }
    requestAnimationFrame(measureStrip);
  }, [lens, measureStrip]);

  const moveLensFocus = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = shownLenses.length - 1;
    let target = index;
    if (event.key === "Home") target = 0;
    else if (event.key === "End") target = last;
    else if (event.key === "ArrowLeft") target = index === last ? 0 : index + 1;
    else if (event.key === "ArrowRight") target = index === 0 ? last : index - 1;
    else return;
    event.preventDefault();
    const next = shownLenses[target];
    selectLens(next.id);
    requestAnimationFrame(() => document.getElementById(`query-lens-tab-${next.id}`)?.focus());
  };

  /* ── الجواب قبل العدسة (utils/reportInsights) ─────────────────────────── */
  const insights = useMemo(() => {
    if (!results.length) return null;
    const hours = teachingHoursByInstructor(results, new Map([...courseById.values()].map(course => [Number(course.AdCourseId), effectiveCourseHours(course)])), specialCourseIdsOf(courseById.values()));
    const people = new Set(buildFairnessEngine(results, instructors).profiles.map(profile => Number(profile.id)));
    return buildReportInsights({
      rows: results,
      teachingHours: hours,
      nameOf: id => instructorById.get(id)?.AdInstructorName || "",
      isPerson: id => people.has(id),
      rooms: roomLoad?.rooms?.length ? (occupancy?.rooms || [])
        .filter((room: any) => roomLoad.rooms.some((item: any) => item.roomId && item.roomId === String(room.roomId || "")))
        .map((room: any) => ({ name: `${room.room}/${room.hall}`, busy: room.busy || [] })) : null,
      now: new Date(),
    });
  }, [results, courseById, instructors, instructorById, occupancy, roomLoad]);
  const insightsShown = Boolean(insights && (lens === "list" || lens === "week" || lens === "instructor" || lens === "time" || lens === "room") && !pending && !loading);

  /* ── تقاريري والرابط (الخادم + utils/reportShare) ──────────────────────── */
  const savedStore = useSavedReports(scopeOwner);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const currentShareState = (): SharedReportState => ({ v: 1, lens, c: filters.collegeId, s: filters.sectionId, t: filters.termId, f: compactFilters(filters as any) });
  const filtersOfSaved = (state: SharedReportState): Filters => ({ ...fresh(), ...(state.f || {}), collegeId: state.c, sectionId: state.s, termId: state.t } as Filters);
  const inLoadedScope = (state: SharedReportState) => Boolean(scopeReadAt && state.c === filters.collegeId && state.s === filters.sectionId && state.t === filters.termId);
  /* ما تراقبه وتغيّرت نتائجه منذ آخر مرة رأيته: بصمةُ النتائج الآن ≠ بصمتها المحفوظة عندك. وما لم تره بعد يُعدّ قاعدةً لا تغيّراً. */
  const savedChanged = useMemo(() => {
    const out = new Set<string>();
    if (!scopeReadAt) return out;
    for (const item of savedStore.reports) {
      if (!item.watch || !inLoadedScope(item.state)) continue;
      const seen = readSeen(scopeOwner, item.id);
      const now = resultsFingerprint(applyFiltersWith(filtersOfSaved(item.state), NO_OMIT));
      if (seen === null) writeSeen(scopeOwner, item.id, now);
      else if (seen !== now) out.add(item.id);
    }
    return out;
  }, [savedStore.reports, scopeReadAt, applyFiltersWith, filters.collegeId, filters.sectionId, filters.termId]);
  const openSavedReport = (item: SavedReport) => {
    const state = item.state;
    const allowed = shownLenses.some(entry => entry.id === state.lens) ? state.lens as Lens : lens;
    if (state.c || state.s || state.t) pickScope({ collegeId: state.c, sectionId: state.s, termId: state.t });
    if (inLoadedScope(state)) writeSeen(scopeOwner, item.id, resultsFingerprint(applyFiltersWith(filtersOfSaved(state), NO_OMIT)));
    runVisualTransition(() => {
      setFilters(prev => ({ ...filtersOfSaved(state), collegeId: state.c || prev.collegeId, sectionId: state.s || prev.sectionId, termId: state.t || prev.termId }));
      setLens(allowed);
      setPrintKind(allowed === "decision" ? "list" : allowed);
    });
    setShareNote(null);
  };
  const saveCurrent = async (name: string, shared: boolean, watch: boolean) => {
    const state = currentShareState();
    const stored = await savedStore.save({ name, state, shared, watch });
    if (stored && watch && inLoadedScope(state)) writeSeen(scopeOwner, stored.id, resultsFingerprint(applyFiltersWith(filtersOfSaved(state), NO_OMIT)));
    return Boolean(stored);
  };
  const copyShareLink = async () => {
    const url = reportShareUrl(window.location.origin, window.location.pathname, currentShareState());
    /* على الهاتف تفتح قائمةُ المشاركة (واتساب وغيره) بدل النسخ فقط. */
    const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse && typeof navigator.share === "function") {
      try { await navigator.share({ url, title: REPORT_TITLES[lens] }); return true; } catch (error: any) { if (error?.name === "AbortError") return false; }
    }
    try { await navigator.clipboard.writeText(url); return true; } catch { setShareNote(url); return false; }
  };

  /* ── موجز الصباح (utils/morningBrief) ─────────────────────────────────── */
  const briefScopeKey = filters.collegeId && filters.sectionId && filters.termId ? `${filters.collegeId}:${filters.sectionId}:${filters.termId}` : "";
  const [briefOpen, setBriefOpen] = useState(false);
  const [brief, setBrief] = useState<{ key: string; loading: boolean; data: MorningBrief | null; error?: string } | null>(null);
  const briefLoadedKey = useRef("");
  const [briefTick, setBriefTick] = useState(0);
  /* يُقرأ مطويّاً ليظهر الشريط بأرقامه ويعرف القارئ من نظرةٍ إن كان في الصباح ما يستحق؛
     ولا يُفتح من تلقاء نفسه: الزحام عدوّ الوضوح. */
  useEffect(() => {
    if (!briefScopeKey || !scopeReadAt || briefLoadedKey.current === briefScopeKey) return;
    const controller = new AbortController();
    setBrief(previous => ({ key: briefScopeKey, loading: true, data: previous?.data || null }));
    const scopeQuery = `collegeId=${filters.collegeId}&sectionId=${filters.sectionId}&termId=${filters.termId}`;
    Promise.all([
      fetch("/api/activity-trail", { signal: controller.signal }).then(response => (response.ok ? response.json() : null)).catch(() => null),
      fetch(`/api/reports/schedule-changes?${scopeQuery}`, { signal: controller.signal }).then(response => (response.ok ? response.json() : null)).catch(() => null),
    ]).then(([trail, changes]) => {
      if (controller.signal.aborted) return;
      const data = buildMorningBrief({
        now: new Date(),
        scopeRowIds: new Set(all.map(row => Number(row.id))),
        scope: { collegeId: Number(filters.collegeId), sectionId: Number(filters.sectionId), termId: Number(filters.termId) },
        trail: Array.isArray(trail?.entries) ? trail.entries : [],
        kindLabel: kind => (isTrailKind(kind) ? TRAIL_KIND_META[kind].label : kind),
        approval: changes ? { statusLabel: String(changes.statusLabel || ""), round: Number(changes.round || 0) }
          : printApproval ? { statusLabel: printApproval.statusLabel || APPROVAL_STATUS_LABEL[printApproval.status] || "", round: printApproval.round } : null,
        deadline: changes?.deadline ? { date: changes.deadline.effective ? formatBriefDate(changes.deadline.effective) : undefined, daysLeft: changes.deadline.daysLeft } : null,
        blockers: Number(changes?.blockingConflicts || 0),
        regulationNotes: Array.isArray(changes?.regulationNotices) ? changes.regulationNotices.length : Number(changes?.regulationNotices?.count || 0),
        blockerItems: Array.isArray(changes?.reviewBlockers) ? changes.reviewBlockers : [],
        noteItems: Array.isArray(changes?.regulationNotices) ? changes.regulationNotices : [],
        changes: changes?.diff?.counts ? { added: Number(changes.diff.counts.added || 0), removed: Number(changes.diff.counts.removed || 0), changed: Number(changes.diff.counts.changed || 0) } : null,
      });
      briefLoadedKey.current = briefScopeKey;
      setBrief({ key: briefScopeKey, loading: false, data, error: changes ? undefined : "تعذّرت قراءة الاعتماد والموانع" });
    });
    return () => controller.abort();
  }, [briefScopeKey, scopeReadAt, all, printApproval, briefTick]);
  /* الجدول تغيّر: يُقرأ الموجز من جديد. */
  useEffect(() => { if (!liveNudge) return; briefLoadedKey.current = ""; setBriefTick(tick => tick + 1); }, [liveNudge]);

  /* ── المقارنة بنسخةٍ سابقة (نقاط تاريخ الجدول) ─────────────────────────── */
  const historyLens = lens === "fairness" || lens === "occupancy";
  const historyScopeKey = historyLens && !isDeanReader ? briefScopeKey : "";
  const [historyPoints, setHistoryPoints] = useState<{ key: string; points: HistoryPoint[] } | null>(null);
  const [historyPick, setHistoryPick] = useState<{ id: string; rows: FSchedule[] | null } | null>(null);
  useEffect(() => {
    if (!historyScopeKey || historyPoints?.key === historyScopeKey) return;
    const controller = new AbortController();
    fetch(`/api/reports/history-points?collegeId=${filters.collegeId}&sectionId=${filters.sectionId}&termId=${filters.termId}`, { signal: controller.signal })
      .then(response => (response.ok ? response.json() : { points: [] }))
      .then(data => setHistoryPoints({ key: historyScopeKey, points: Array.isArray(data?.points) ? data.points : [] }))
      .catch(error => { if (error?.name !== "AbortError") setHistoryPoints({ key: historyScopeKey, points: [] }); });
    return () => controller.abort();
  }, [historyScopeKey]);
  useEffect(() => { setHistoryPick(null); }, [briefScopeKey]);
  const pickHistoryPoint = (id: string) => {
    if (!id) { setHistoryPick(null); return; }
    setHistoryPick({ id, rows: null });
    fetch(`/api/reports/history-points/${encodeURIComponent(id)}`)
      .then(response => (response.ok ? response.json() : null))
      .then(data => setHistoryPick(current => current?.id === id ? { id, rows: Array.isArray(data?.rows) ? data.rows : [] } : current))
      .catch(() => setHistoryPick(current => current?.id === id ? { id, rows: [] } : current));
  };
  const historyCompare = useMemo(() => {
    if (!historyPick?.rows) return null;
    const before = historyPick.rows.filter(row => Number(row.AdCollegeId) === Number(filters.collegeId) && Number(row.AdSectionId) === Number(filters.sectionId));
    const now = all.filter(row => Number(row.AdCollegeId) === Number(filters.collegeId) && Number(row.AdSectionId) === Number(filters.sectionId));
    const fairBefore = buildFairnessEngine(before, instructors);
    const fairNow = buildFairnessEngine(now, instructors);
    const heatBefore = buildOccupancyHeat(before, occupancyRoomKey);
    const heatNow = buildOccupancyHeat(now, occupancyRoomKey);
    const counts = new Map<string, { before: number; now: number }>();
    const hours = new Set<number>();
    const add = (heat: OccupancyHeat, side: "before" | "now") => heat.days.forEach(day => day.cells.forEach(cell => {
      const key = `${day.index}:${cell.hour}`;
      const entry = counts.get(key) || { before: 0, now: 0 };
      entry[side] = cell.count;
      counts.set(key, entry);
      if (cell.count) hours.add(cell.hour);
    }));
    add(heatBefore, "before"); add(heatNow, "now");
    let added = 0, removed = 0, same = 0;
    const cells = [...counts.entries()].map(([key, value]) => {
      const [day, hour] = key.split(":").map(Number);
      if (value.now > value.before) added += value.now - value.before; else if (value.now < value.before) removed += value.before - value.now;
      same += Math.min(value.now, value.before);
      return { day, hour, ...value };
    });
    return {
      cells, hours: [...hours].sort((a, b) => a - b),
      summary: { added, removed, same, fairness: { before: fairBefore.profiles.length ? fairBefore.score : null, now: fairNow.profiles.length ? fairNow.score : null } },
    };
  }, [historyPick, all, instructors, filters.collegeId, filters.sectionId, occupancyRoomKey]);

  /* ── سطرُ النطاق للعدستين اللتين تتجاوزان القسم المختار ──────────────────
     الميزان واللوحة يعرضان أقساماً عدة، وكان سطرُهما يسمّي القسم المختار وحده —
     فيقرأ العميد «3 أقسام · تكنولوجيا التعليم». فيُقال ما يُعرض فعلاً. */
  const balanceScopeLabel = String(balance?.totals?.scopeLabel || "");
  const balanceScopeText = [termName, balanceScopeLabel === "الجامعة" ? "كل أقسام الجامعة" : balanceScopeLabel === "الكلية" ? `كل أقسام ${collegeName || "الكلية"}` : "كل الأقسام في نطاقك"].filter(Boolean).join(" · ");
  const decisionScopeText = [termName, collegeName, decisionPrintDepartments.length > 1 ? decisionPrintDepartments.map(entry => entry.name).join("، ") : sectionName].filter(Boolean).join(" · ");

  /* ── Excel بحسب العدسة (utils/lensExport) ─────────────────────────────── */
  const [exportBusy, setExportBusy] = useState(false);
  const exportLens = async () => {
    const scopeName = lens === "balance" ? (balance?.totals?.scopeLabel || collegeName) : sectionName || collegeName;
    let sheets: ExportSheet[] = [];
    switch (lens) {
      case "balance": sheets = [balanceSheet(mergeBalanceDepartments(balance?.departments || [], termApprovals || undefined), id => { const state = termApprovals?.get(id); return state ? (state.late ? "متأخّر" : balanceStatusLabel(state.status)) : ""; })]; break;
      case "fairness": if (fairness) sheets = [fairnessSheet(fairness)]; break;
      case "instructor": sheets = [instructorSheet(byInstructor)]; break;
      case "time": sheets = [timeSheet(byTime)]; break;
      case "room": if (roomLoad) sheets = [roomLoadSheet(roomLoad.rooms, day => DAYS[day]?.label || "", clock)]; break;
      case "occupancy": if (occupancyHeat) sheets = [occupancySheet(occupancyHeat, clock), ...occupancySites.map(site => ({ ...occupancySheet(site.heat, clock), name: site.label }))]; break;
      case "roomInstructor": sheets = directorySheets(roomTeacherIndex); break;
      case "courseRoom": sheets = [courseRoomSheet(roomTypeMismatches.map(item => ({ course: String(item.row.AdCourseName || courseById.get(item.row.AdCourseId)?.CourseName || ""), code: courseNumberOf(item.row), section: String(item.row.SCode || ""), room: item.room, wanted: item.wanted, actual: item.actual, teacher: instructorById.get(item.row.AdInstructorId)?.AdInstructorName || "" })))]; break;
      case "visiting": sheets = [visitingSheet(visitingTermGroups.map(group => ({ name: group.name, courses: group.courses, sections: group.sections, hours: weeklyHours(group.weeklyMinutes), places: group.places.map(place => visitingPlaceLabel(place.collegeId, place.sectionId)).join("، ") })))]; break;
      case "visitingHistory": sheets = [visitingHistorySheet(visibleVisitingHistory?.terms || [], visitingHistoryRows)]; break;
      case "courseLoad": sheets = [courseLoadSheet(courseLoads)]; break;
      default: return;
    }
    if (!sheets.length) return;
    setExportBusy(true);
    try { await downloadSheets(exportFileName([REPORT_TITLES[lens], scopeName, termName]), sheets); }
    catch { setError("تعذّر إنشاء ملف Excel لهذا العرض."); }
    finally { setExportBusy(false); }
  };

  const lensCountDescription =
    shownLenses.length === 10 ? "عشر عدسات" :
    shownLenses.length === 9 ? "تسع عدسات" :
    shownLenses.length === 8 ? "ثماني عدسات" :
    shownLenses.length === 7 ? "سبع عدسات" :
    countOf(shownLenses.length, AR.lens);

  return (
    <div className="content-stack query-page visual-minimal">
      <PageTitle eyebrow="الاستعلامات والتقارير" subtitle={`سؤال واحد · ${lensCountDescription}`}>مركز الاستعلام</PageTitle>

      {error ? (
        <Notice onDismiss={() => setError(null)}>
          {error}
          {/* A failure with no way forward is a dead end; one press retries the
              read that failed rather than making the reader reload the page. */}
          <button type="button" className="notice-retry" data-guide-ignore="إعادة قراءة النطاق بعد خطأ؛ قراءة فقط" onClick={refreshNow}>
            إعادة المحاولة
          </button>
        </Notice>
      ) : null}
      {liveNudge ? (
        <button type="button" className="query-live-nudge no-print" data-guide-ignore="تحديث التقرير بعد تغيّر الجدول؛ قراءة فقط" onClick={refreshNow}>
          <span className="query-live-dot" aria-hidden="true" />
          تغيّر الجدول بعد فتح هذا التقرير — اضغط للتحديث
        </button>
      ) : null}

      <section className="query-bar no-print" aria-label="نطاق السؤال">
        <div className="query-ask-row">
        <form
          className="query-ask"
          onSubmit={event => { event.preventDefault(); runAsk(ask); }}
          role="search"
        >
          <Search aria-hidden="true" />
          <input
            value={ask}
            onChange={event => setAsk(event.target.value)}
            onKeyDown={event => {
              // Implicit form submission is unreliable in a form whose only
              // other control is the clear button, so Enter is handled here.
              if (event.key !== "Enter") return;
              event.preventDefault();
              runAsk(event.currentTarget.value);
            }}
            placeholder="اسأل: قاعات فارغة الثلاثاء 10"
            title="أمثلة: جدول أحمد · 0109101 · 7/31 · الخميس 9"
            aria-label="اسأل بالعربية"
            aria-describedby={askNote ? "query-ask-note" : undefined}
            enterKeyHint="search"
          />
          {speech.supported ? (
            <button type="button" className={`query-mic${speech.listening ? " is-on" : ""}`} data-guide-ignore="السؤال بالصوت؛ يغيّر المرشحات فقط" onClick={speech.toggle} aria-pressed={speech.listening} aria-label="اسأل بصوتك" title={speech.problem || (speech.listening ? "أنصت…" : "اسأل بصوتك")}>
              <Mic aria-hidden="true" />
            </button>
          ) : null}
          {ask ? (
            <button type="button" data-guide-ignore="مسح السؤال والمرشحات الإضافية؛ يغيّر العرض فقط" onClick={() => { setAsk(""); setAskNote(null); setAskChoices(null); setAskFailed(false); resetFilters(); }} aria-label="مسح السؤال" title="مسح">
              <X />
            </button>
          ) : null}
        </form>
        <QuerySaved
          reports={savedStore.reports} changed={savedChanged} canShare={Boolean(filters.collegeId && filters.sectionId)} problem={savedStore.problem}
          onOpen={openSavedReport} onDelete={id => void savedStore.remove(id)} onSave={saveCurrent} onCopyLink={copyShareLink}
        />
        </div>
        {shareNote ? <p className="query-ask-note" role="status" dir="ltr">{shareNote}</p> : null}
        {whatIf ? <QueryWhatIf title={whatIf.title} rows={whatIf.rows} missing={whatIf.missing} onClose={() => setWhatIf(null)} onOpen={canSchedule && onOpenSchedule ? item => openInSchedule(item.row) : undefined} /> : null}
        {askNote ? <p className={`query-ask-note${askFailed ? " is-failed" : ""}`} id="query-ask-note" role={askFailed ? "alert" : "status"}>{askNote}</p> : null}
        {askChoices?.length ? (
          <div className="query-ask-choices" role="group" aria-label="هل تقصد؟">
            {askChoices.map(option => (
              <button key={`${option.label}-${option.patch.instructorId || option.patch.courseId || 0}`} type="button"
                data-guide-ignore="اختيار المقصود من السؤال يغيّر المرشحات فقط"
                onClick={() => applyAsk(option.patch, option.lens as Lens, [option.label], null)}>{option.label}</button>
            ))}
          </div>
        ) : null}

        <div className="query-scope query-primary-filters" data-count={3 - (hidesCollege(scopeShape(scopes, isPowerAdmin)) ? 1 : 0) - (soleDepartment !== null || hidesSection(scopeShape(scopes, isPowerAdmin)) ? 1 : 0) + (roleId === "departmentHead" && filters.termId && (filters.sectionId || soleDepartment) ? 1 : 0)} aria-label="المرشحات الأساسية">
          {hidesCollege(scopeShape(scopes, isPowerAdmin)) ? null : <Field label="الكلية">
            <select
              value={filters.collegeId || ""}
              onChange={event => {
                const id = Number(event.target.value) || 0;
                pickScope({ collegeId: id, sectionId: id && !isPowerAdmin ? (resolveScopeSelection(scopes, id, false).defaultSectionId || 0) : 0 });
              }}
            >
              <option value="">اختر الكلية</option>
              {collegeOptions.map(row => <option key={row.AdCollegeId} value={row.AdCollegeId}>{cleanOptionText(row.AdCollegeName)}</option>)}
            </select>
          </Field>}
          {soleDepartment === null && !hidesSection(scopeShape(scopes, isPowerAdmin)) ? (
            <Field label="القسم">
              <select value={filters.sectionId || ""} disabled={!filters.collegeId} onChange={event => pickScope({ sectionId: Number(event.target.value) || 0 })}>
                <option value="">كل الأقسام</option>
                {sectionOptions.map(row => <option key={row.AdSectionId} value={row.AdSectionId}>{cleanOptionText(sectionOptionLabel.get(row.AdSectionId) || row.AdSectionName)}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="الفصل">
            <TermSelect value={filters.termId || ""} onValueChange={id => pickScope({ termId: id })}>
              <option value="">اختر الفصل</option>
              {termOptions.map(row => <option key={row.AdTermId} value={row.AdTermId}>{cleanOptionText(row.AdTermName)}</option>)}
            </TermSelect>
          </Field>
          {roleId === "departmentHead" && filters.termId && (filters.sectionId || soleDepartment) ? <GhostButton
            type="button"
            data-guide-ignore="أداة قراءة فقط لرئيس القسم: تحسب مواعيد اجتماع الأساتذة ولا تغيّر الجدول"
            onClick={() => setMeetingOpen(true)}
            title="اعرف النوافذ الأسبوعية المشتركة لأساتذة القسم"
          ><UsersRound aria-hidden="true" /> متى نلتقي؟</GhostButton> : null}
          <GhostButton
            type="button"
            onClick={() => setMoreOpen(v => !v)}
            aria-expanded={moreOpen}
            aria-controls="query-more-filters"
            aria-label={`مرشحات إضافية${chips.length ? `، ${countOf(chips.length, AR.filter)} نشط` : ""}`}
            title="مرشحات إضافية"
          >
            <SlidersHorizontal aria-hidden="true" />
            المزيد
            {chips.length ? <b className="tool-count">{chips.length}</b> : null}
          </GhostButton>
        </div>

        {moreOpen ? (
          <div className="query-more query-advanced-filters" id="query-more-filters" role="group" aria-label="مرشحات إضافية">
            <Field label="الأستاذ أو الرقم المدني">
              <InstructorPicker
                value={filters.instructorId}
                onChange={(id) => setFilters(prev => ({ ...prev, instructorId: id, instructorQuery: "", civil: "" }))}
                instructors={instructorOptions}
                departmentIds={departmentInstructorIds}
                visitingIds={visitingIds}
                canCreate={false}
                collegeId={filters.collegeId}
                sectionId={filters.sectionId}
                termId={filters.termId}
                strictDepartmentOnly
              />
            </Field>
            <Field label="بحث بالاسم أو الرقم المدني">
              <input
                type="search"
                value={filters.instructorQuery}
                onChange={event => setFilters(prev => ({ ...prev, instructorQuery: event.target.value, instructorId: 0 }))}
                placeholder="جزء من الاسم، أو أرقام الرقم المدني"
                aria-label="بحث بالاسم أو الرقم المدني"
                inputMode="search"
                enterKeyHint="search"
              />
            </Field>
            <Field label="المبنى">
              <select value={filters.building} onChange={event => { set("building", event.target.value); set("hall", ""); }}>
                <option value="">الكل</option>
                {buildings.map(value => <option key={value.id} value={value.id}>{buildingNumberLabel(value)}</option>)}
              </select>
            </Field>
            <Field label="القاعة">
              <select value={filters.hall} onChange={event => set("hall", event.target.value)}>
                <option value="">الكل</option>
                {halls.map(value => <option key={value.id} value={value.id}>{value.canonicalCode}</option>)}
              </select>
            </Field>
            {/* Wrapped so the course can claim two columns of the filter grid:
                a 190px lane clipped «أسس نفسية لتكنولوجيا التعليم» to «أسس نفسية
                لتكنولوجيا التعل…», and a native select cannot wrap its way out.
                The title carries the whole name for the rare one that is longer
                still, so nothing is ever unreadable. */}
            <div className="field query-course-field">
              <label>المقرر</label>
              <SearchableSelect
                value={filters.courseId || ""}
                onChange={picked => set("courseId", Number(picked) || 0)}
                title={selectedCourse ? cleanOptionText(selectedCourse.CourseName) : "كل المقررات"}
                options={[{ value: "", label: "الكل" }, ...courseOptions.map(row => ({ value: row.AdCourseId, label: cleanOptionText(row.CourseName), badge: courseOptionBadge([Number(row.AdCourseId)], planBadges), hint: courseNumberOf(null, row) || undefined, keywords: [row.CourseCode, courseNumberOf(null, row)].filter(Boolean).join(" ") }))]}
                placeholder="الكل"
                ariaLabel="المقرر"
                searchPlaceholder="اكتب اسم المقرر أو رمزه"
              />
            </div>
            <div className="field query-period-field">
              <label>الفترة</label>
              <div className="time-pair query-period-pair">
                <label className="query-period-input"><span>من</span><QueryTimeSelect value={filters.startTime} onChange={value => set("startTime", value)} label="من" /></label>
                <label className="query-period-input"><span>إلى</span><QueryTimeSelect value={filters.endTime} onChange={value => set("endTime", value)} label="إلى" /></label>
              </div>
              {timeWindowState(filters.startTime, filters.endTime) === "partial" ? (
                <small className="query-period-hint" role="status">اختر {filters.startTime ? "«إلى»" : "«من»"} أيضاً لتفعيل الفترة.</small>
              ) : timeWindowState(filters.startTime, filters.endTime) === "inverted" ? (
                <small className="query-period-hint is-warn" role="alert">
                  البداية بعد النهاية، فلم تُطبَّق الفترة.{" "}
                  <button type="button" data-guide-ignore="تبديل بداية الفترة ونهايتها في المرشح؛ يغيّر العرض فقط" onClick={() => setFilters(prev => ({ ...prev, startTime: prev.endTime, endTime: prev.startTime }))}>بدّل الوقتين</button>
                </small>
              ) : null}
            </div>
            <div className="field wide">
              <label>الأيام</label>
              <div className="checkbox-row day-pills">
                {DAYS.map(day => (
                  <label key={day.key}>
                    <input type="checkbox" checked={filters[day.key]} onChange={event => set(day.key, event.target.checked)} />
                    <span>{day.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {chips.length ? (
          <div className="query-chips query-active-filters" aria-label="المرشحات النشطة" aria-live="polite">
            {chips.map(chip => (
              <span className="query-filter-chip" key={chip.key}>
                <span>{chip.label}</span>
                <button type="button" onClick={chip.clear} aria-label={`إزالة مرشح ${chip.label}`} title={`إزالة ${chip.label}`}>
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
            <button type="button" onClick={resetFilters} aria-label="مسح كل المرشحات الإضافية" title="مسح كل المرشحات"><X aria-hidden="true" /></button>
          </div>
        ) : null}

      </section>

      {/* ── موجز الصباح: شريطٌ بأيقوناتٍ وأرقام ── */}
      {briefScopeKey ? (
        <QueryBrief open={briefOpen} onToggle={() => setBriefOpen(open => !open)} loading={Boolean(brief?.loading)} data={brief?.data || null} error={brief?.error} canOpenRow={id => results.some(row => row.id === id)} onOpenRow={id => setSelectedResultId(id)} ink={inkSave} onPrint={on => { chooseInk(on); printReport("morning"); }} label={sectionName || "القسم"} />
      ) : null}

      <nav ref={lensStripRef as any} className="lens-strip no-print" role="tablist" aria-label="طريقة عرض النتائج" aria-orientation="horizontal" data-more-start={stripMore.start ? "1" : undefined} data-more-end={stripMore.end ? "1" : undefined}>
        {shownLenses.map((item, index) => {
          const active = lens === item.id || (item.id === "visiting" && lens === "visitingHistory");
          return (
            <button
              key={item.id}
              type="button"
              data-guide-ignore="تبويبات نتائج الاستعلام تغيّر طريقة العرض فقط ولا تنفذ إجراءً على البيانات"
              id={`query-lens-tab-${item.id}`}
              role="tab"
              className={active ? "active" : ""}
              aria-selected={active}
              aria-controls="query-lens-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => selectLens(item.id)}
              onKeyDown={event => moveLensFocus(event, index)}
              title={item.hint}
            >
              {React.cloneElement(item.icon as React.ReactElement, { "aria-hidden": true })}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {(roleId === "dean" || roleId === "viceDean") && lens !== "balance" ? (
        <p className="final-only-note no-print" role="note">
          <ShieldCheck aria-hidden="true" /> تُعرض الجداول المعتمدة من التسجيل فقط. القسم الذي لم يُعتمد بعد لا يظهر هنا — حالته في «ميزان الأقسام».
          {historicalScopeCount ? (
            <> وفي هذا الفصل المنتهي {countOf(historicalScopeCount, AR.department)} بصفة «{HISTORICAL_FINALITY_LABEL}»: جدولٌ دُرِّس فعلاً ولم يمرّ بدورة الاعتماد.</>
          ) : null}
        </p>
      ) : null}

      {lens === "visiting" || lens === "visitingHistory" ? (
        <div className="visiting-scope-switch no-print" role="group" aria-label="نطاق عرض المنتدبين">
          <button
            type="button"
            data-guide-ignore="تبديل نطاق المنتدبين إلى الفصل المحدد يغيّر العرض فقط ولا يعدّل البيانات"
            className={lens === "visiting" ? "active" : ""}
            aria-pressed={lens === "visiting"}
            onClick={() => selectLens("visiting")}
          >
            <UserPlus aria-hidden="true" />
            <span><b>منتدبو الفصل</b><small>{termName || "الفصل المحدد"}</small></span>
          </button>
          <button
            type="button"
            data-guide-ignore="تبديل نطاق المنتدبين إلى كل الفصول يغيّر العرض فقط ولا يعدّل البيانات"
            className={lens === "visitingHistory" ? "active" : ""}
            aria-pressed={lens === "visitingHistory"}
            onClick={() => selectLens("visitingHistory")}
          >
            <History aria-hidden="true" />
            <span><b>كل الفصول</b><small>مقارنة تاريخية للعدالة في الانتداب</small></span>
          </button>
        </div>
      ) : null}


      <section
        className="query-canvas"
        id="query-lens-panel"
        role="tabpanel"
        aria-labelledby={`query-lens-tab-${lens}`}
        tabIndex={0}
      >
        <header className="query-canvas-head no-print" data-lens={lens}>
          <div className="query-count" aria-live="polite" aria-atomic="true">
            {/* الميزان يعدّ الأقسام لا المواعيد المعتمدة: «0 موعد» فوق جدولٍ فيه أقسامٌ
                ومواعيد كان يقول للعميد شيئاً غير ما يراه تحته. */}
            {/* «0 موعد» فوق «لا نتائج» تكرارٌ للجواب نفسه (قاعدة إخفاء الفارغ). */}
            {(lens === "balance" ? Number(balance?.departments?.length || 0) : lens === "decision" ? decisionPrintDepartments.length : lens === "visitingHistory" ? visitingHistoryRows.length : lens === "visiting" ? visitingTermGroups.length : results.length) ? <>
            <b>{num(lens === "balance" ? Number(balance?.departments?.length || 0) : lens === "decision" ? decisionPrintDepartments.length : lens === "visitingHistory" ? visitingHistoryRows.length : lens === "visiting" ? visitingTermGroups.length : results.length)}</b>
            <span>{lens === "balance" || lens === "decision" ? nounFor(Number(lens === "balance" ? balance?.departments?.length || 0 : decisionPrintDepartments.length), AR.department) : lens === "visitingHistory" ? "منتدب تاريخي" : lens === "visiting" ? "منتدب" : "موعد"}</span>
            </> : null}
            {excludedRows.length ? <QueryExcluded items={excludedRows} courseName={item => String(item.row.AdCourseName || courseById.get(item.row.AdCourseId)?.CourseName || "—")} onOpen={canSchedule && onOpenSchedule ? item => openInSchedule(item.row) : undefined} /> : null}
            {lens === "courseLoad" ? <small>{termName} · {sectionName || "اختر القسم"} · المواقع التي يوجد فيها القسم</small>
              : lens === "balance" ? <small>{balanceScopeText}</small>
              : lens === "decision" ? <small>{decisionScopeText}</small>
              : scopeLine ? <small>{scopeLine}</small> : null}
          </div>
          {!pending && (results.length || (lens === "courseLoad" && courseLoads.length) || (lens === "balance" && balance) || (lens === "occupancy" && occupancyHeat?.lectures) || (authorityReportAvailable && all.length > 0)) ? <div className="query-canvas-actions">
            {/* نسبة الإشغال تطبع النطاق المختار: عائلة القسم لها محاضراتها ولو خلا الموقع المفتوح منها. */}
            {!results.length && lens === "occupancy" && occupancyHeat?.lectures ? (
              <QueryPrintMenu iconOnly ink={inkSave} disabled={familyPending} label="طباعة نسبة الإشغال" onPrint={on => { chooseInk(on); printReport("occupancy"); }} />
            ) : null}
            {/* نشرة الميزان تُطبع قبل أول موعدٍ معتمد أيضاً (N14). */}
            {!results.length && lens === "balance" && balance ? (
              <QueryPrintMenu iconOnly ink={inkSave} label="طباعة نشرة الميزان" onPrint={on => { chooseInk(on); printReport("balance"); }} />
            ) : null}
            {!results.length && (lens === "balance" ? Boolean(balance) : lens === "occupancy" ? Boolean(occupancyHeat?.lectures) : lens === "courseLoad" ? courseLoads.length > 0 : false) ? (
              <button type="button" className="query-print-icon has-label" data-guide-ignore="تنزيل ملف Excel لهذا العرض نفسه؛ قراءة فقط" onClick={() => void exportLens()} disabled={exportBusy} aria-label="تصدير Excel" title={`ملف «${REPORT_TITLES[lens]}» كما يظهر`}>
                <FileSpreadsheet aria-hidden="true" /><span>{exportBusy ? "يُجهّز…" : "Excel"}</span>
              </button>
            ) : null}
            {!results.length && lens === "courseLoad" && filters.sectionId && courseLoads.length ? <QueryPrintMenu iconOnly ink={inkSave} label="طباعة توزيع المواد بين المواقع" onPrint={on => { chooseInk(on); printReport("courseLoad"); }} /> : null}
            {results.length ? <>
              {lens === "courseLoad" ? (
                <QueryPrintMenu ink={inkSave} disabled={!filters.sectionId || siteLoadRead?.loading || !courseLoads.length} label="طباعة توزيع المواد بين المواقع" onPrint={on => { chooseInk(on); printReport("courseLoad"); }} />
              ) : lens === "instructor" ? (
                <div className="query-report-action">
                  <SecondaryButton type="button" className="query-print-icon has-label" data-guide-ignore="اختيار نطاق طباعة تقرير الأستاذ؛ قراءة فقط" aria-label="طباعة تقرير الأستاذ" aria-haspopup="menu" aria-expanded={scopeMenu === "instructor" || undefined} onClick={() => setScopeMenu(scopeMenu === "instructor" ? null : "instructor")} disabled={branchBusy} title="اختر نطاق تقرير الأستاذ للطباعة">
                    <Printer aria-hidden="true" /><span>طباعة</span>
                  </SecondaryButton>
                  {scopeMenu === "instructor" ? (
                    <div className="query-scope-menu" role="menu" aria-label="نطاق تقرير الأستاذ">
                      {filters.collegeId ? <button type="button" role="menuitemradio" aria-checked={(instructorScope === "college" && Boolean(filters.collegeId)) || undefined} data-guide-ignore="اختيار نطاق تقرير الأستاذ: الكلية الحالية؛ لا يطبع" onClick={() => setInstructorScope("college")}>الكلية المحددة حالياً<small>{collegeById.get(filters.collegeId)?.AdCollegeName || "الكلية المحددة"}</small></button> : null}
                      <button type="button" role="menuitemradio" aria-checked={instructorScope === "all-colleges" || !filters.collegeId} data-guide-ignore="اختيار نطاق تقرير الأستاذ: كل الكليات المسموحة؛ لا يطبع" onClick={() => setInstructorScope("all-colleges")}>الكل<small>ضمن صلاحيات حسابك</small></button>
                      <PrintTiles ink={inkSave} onPick={on => { chooseInk(on); void printInstructorScope(instructorScope === "college" && filters.collegeId ? "college" : "all-colleges", filters.collegeId); }} />
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <QueryPrintMenu ink={inkSave} disabled={lens === "occupancy" && familyPending} onPrint={on => { chooseInk(on); printReport(lens); }} />
                </>
              )}
              {/* ── تصدير Excel (N12) ────────────────────────────────────────
                  الملفّ بمرشّحات الشاشة نفسها، ومن قارئ الخادم نفسه: العميدان
                  يُصدّران النهائيَّ وحده، والرقمُ المدني لا يخرج لصفات الاطّلاع. */}
              {SERVER_EXCEL_LENSES.has(lens) ? (
                <a
                  className="query-print-icon has-label"
                  href={`/api/reports/excel/ListofTeacherCourseExcel?${excelQuery}`}
                  download
                  data-guide-ignore="تنزيل ملف Excel بمرشحات العرض الحالي؛ قراءة فقط ولا يغيّر بيانات الجدول"
                  aria-label="تصدير Excel"
                  title="قائمة المواعيد بمرشحات العرض الحالي"
                >
                  <FileSpreadsheet aria-hidden="true" /><span>Excel</span>
                </a>
              ) : (
                <button type="button" className="query-print-icon has-label" data-guide-ignore="تنزيل ملف Excel لهذا العرض نفسه؛ قراءة فقط" onClick={() => void exportLens()} disabled={exportBusy} aria-label="تصدير Excel" title={`ملف «${REPORT_TITLES[lens]}» كما يظهر`}>
                  <FileSpreadsheet aria-hidden="true" /><span>{exportBusy ? "يُجهّز…" : "Excel"}</span>
                </button>
              )}
              {/* ── السؤال يُطرح عند الضغط، لا قبله ────────────────────────────
                  زر لكل تقرير، ومفتاح دائم للنطاق: ثلاثة عناصر تشغل الشريط
                  طوال الوقت لأجل قرار يُتخذ لحظةَ الطباعة فقط. فصار الزر يسأل
                  حين يُضغط: أيّ ورقة؟ سطرٌ لكل ورقة واختيارٌ واحد (ReportChoicePanel). */}
              <div className="query-report-action">
                <SecondaryButton type="button" data-guide-ignore="طباعة التقرير الشامل بنطاقه المختار داخل مركز الاستعلامات" aria-haspopup aria-expanded={scopeMenu === "comprehensive" || undefined} onClick={() => setScopeMenu(scopeMenu === "comprehensive" ? null : "comprehensive")} disabled={branchBusy || appendixBusy} title="وثيقة القسم الرسمية بكل تفاصيل الجدول">
                  <Table2 aria-hidden="true" />{branchBusy ? "يجمع الفروع…" : appendixBusy ? "يجهّز الملحق…" : "التقرير الشامل"}
                </SecondaryButton>
                {scopeMenu === "comprehensive" ? (
                  <ReportChoicePanel title="التقرير الشامل" choices={comprehensiveList} active={activeChoice(comprehensiveList, comprehensiveChoiceId)} onChoose={setComprehensiveChoiceId} onPrint={printComprehensiveChoice} onInk={chooseInk} ink={inkSave} />
                ) : null}
              </div>
            </> : null}
            {!pending && authorityReportAvailable && all.length > 0 ? (
              <div className="query-report-action">
                <SecondaryButton type="button" data-guide-ignore="طباعة تقرير قراءة فقط داخل مركز الاستعلامات" aria-haspopup aria-expanded={scopeMenu === "authority" || undefined} onClick={() => setScopeMenu(scopeMenu === "authority" ? null : "authority")} disabled={authorityReportBusy} title="يقارن النسخة الأصلية المستوردة بالجدول الحالي ويعرض ما أضيف أو حُذف أو عُدّل">
                  <ClipboardList aria-hidden="true" />{authorityReportBusy ? "يجهّز التقرير…" : "تقرير تغييرات الجدول"}
                </SecondaryButton>
                {scopeMenu === "authority" ? (
                  <ReportChoicePanel
                    title="تقرير تغييرات الجدول"
                    choices={authorityList}
                    active={activeChoice(authorityList, authorityChoiceId)}
                    onChoose={setAuthorityChoiceId}
                    onPrint={printAuthorityChoice}
                    onInk={chooseInk}
                    ink={inkSave}
                    extra={activeChoice(authorityList, authorityChoiceId).id === "since" ? (
                      <div className="changes-since report-choice-since">
                        <SinceChips choice={sinceChoice} onChoose={choice => { setSinceChoice(choice); setSinceTruncatedAt(undefined); }} submitLabel="اعتمد الوقت" />
                        {sinceIsoFor(sinceChoice) ? <p className="report-choice-since-line">التغييرات منذ: {kuwaitMomentLabel(sinceIsoFor(sinceChoice) as string)}</p> : null}
                        {sinceTruncatedAt !== undefined ? <SinceTruncatedWarning oldestAt={sinceTruncatedAt} /> : null}
                      </div>
                    ) : null}
                  />
                ) : null}
              </div>
            ) : null}
          </div> : null}
        </header>

        {insightsShown && insights ? (
          <QueryInsights
            insights={insights}
            onHeaviest={() => applyAsk({ instructorId: insights.heaviest!.id }, "instructor", [insights.heaviest!.name], null)}
            onBusiest={() => applyAsk({ day: insights.busiest!.day, startTime: clock(insights.busiest!.hour), endTime: clock(insights.busiest!.hour + 60) }, "time", [insights.busiest!.dayLabel, insights.busiest!.label], null)}
            onFree={() => { const today = (insights.freeNow as any).day; setRoomDay(today); selectLens("room"); }}
          />
        ) : null}

        {historyLens && historyPoints?.key === historyScopeKey && historyPoints.points.length ? (
          <QueryCompare
            points={historyPoints.points} pickId={historyPick?.id || ""} onPick={pickHistoryPoint} loading={Boolean(historyPick && !historyPick.rows)}
            cells={historyCompare?.cells || null} hours={historyCompare?.hours || []} summary={historyCompare?.summary || null} kind={lens === "fairness" ? "fairness" : "occupancy"}
          />
        ) : null}

        {loading || pending || (lens === "visitingHistory" && visitingHistoryLoading) ? (
          <QuerySkeleton />
        ) : !results.length && lens !== "room" && lens !== "balance" && lens !== "visitingHistory" && lens !== "courseLoad" && lens !== "occupancy" ? (
          emptyWhy.length ? <QueryEmptyWhy items={emptyWhy} onResetAll={resetFilters} /> : <div className="query-empty">
            <EmptyState
              title={error ? "تعذّرت القراءة" : isDeanReader && !filters.collegeId ? "اختر الكلية" : isDeanReader ? "لا جدول معتمد بعد" : "لا نتائج"}
              detail={error ? "لم تصل بيانات النطاق — أعد المحاولة من الشريط أعلاه."
                /* عميدٌ بأكثر من كلية لم يختر واحدة: ليس «لم يُعتمد شيء» (N4). */
                : isDeanReader && !filters.collegeId ? "نطاقك يشمل أكثر من كلية. اختر كليةً من الشريط أعلاه لعرض جداولها، أو افتح «ميزان الأقسام» لترى أقسام النطاق كله."
                : isDeanReader ? "لم يعتمد التسجيلُ جدولَ أي قسمٍ في هذا النطاق حتى الآن. تابع التقدّم في «ميزان الأقسام»."
                : "خفّف المرشحات"}
            />
          </div>
        ) : lens === "list" ? (
          <>
          <div className="lens-list">
            {(() => {
            const listEls = results.slice(0, visibleLimit).map((row, index) => {
              const course = courseById.get(row.AdCourseId);
              const instructor = instructorById.get(row.AdInstructorId);
              const isSelected = selectedResultId === row.id;
              return (
                <article
                  key={row.id}
                  className={isSelected ? "is-selected" : undefined}
                  role="button"
                  tabIndex={0}
                  aria-expanded={isSelected}
                  aria-controls={isSelected ? "query-result-detail-panel" : undefined}
                  onClick={() => setSelectedResultId(current => current === row.id ? null : row.id)}
                  onKeyDown={event => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    setSelectedResultId(current => current === row.id ? null : row.id);
                  }}
                >
                  <span className="lens-index">{String(index + 1).padStart(2, "0")}</span>
                  <div className="lens-main">
                    <div className="course-room-type-line"><strong>{row.CourseNameSnapshot || row.AdCourseName || course?.CourseName}<CourseTags courseId={row.AdCourseId} /></strong><CourseRoomTypeBadge type={course?.CourseRoomType} compact/></div>
                    <div className="lens-tags">
                      <span className="code-chip">{courseNumberOf(row, course) || "—"}</span>
                      <span>{row.SCode}</span>
                      <span className="report-instructor-with-badge"><UserRound aria-hidden="true" />{instructor?.AdInstructorName || "—"}{personChips(row.AdInstructorId)}</span>
                      {finality[`${Number(row.AdCollegeId || 0)}:${Number(row.AdSectionId || 0)}`] === "historical"
                        ? <span className="finality-historical-chip" title="فصلٌ انتهى وقسمٌ لم يمرّ بدورة الاعتماد">{HISTORICAL_FINALITY_LABEL}</span>
                        : null}
                    </div>
                  </div>
                  <time dir="ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                  <span className="lens-room"><Building2 aria-hidden="true" />{row.AdRoomCode || "—"}/{row.AdRoomHall || "—"}<CompanionFacilityBadge row={row} compact /></span>
                  <span className="lens-days">
                    {dayFlags(row).length
                      ? dayFlags(row).map(day => <i key={day.key} title={day.label}>{day.label}</i>)
                      : <b>بلا أيام</b>}
                  </span>
                </article>
              );
            });
            /* Phones only: six rows, the rest behind a native disclosure (closed by default) — presentation, same pattern as the dashboard list. */
            return phoneFold && listEls.length > QUERY_PHONE_HEAD ? (
              <>
                {listEls.slice(0, QUERY_PHONE_HEAD)}
                <details className="agenda-rest">
                  <summary data-guide-ignore="طيّ بقية صفوف القائمة على الهاتف عرضٌ فقط">عرض الباقي ({(listEls.length - QUERY_PHONE_HEAD).toLocaleString("ar-KW-u-nu-latn")})</summary>
                  {listEls.slice(QUERY_PHONE_HEAD)}
                  {/* Inside the fold on phones: the rows «المزيد» loads land in this disclosure, so the control must live with them. */}
                  {results.length > visibleLimit ? (
                    <div className="lens-more"><SecondaryButton onClick={() => setVisibleLimit(v => v + 150)}>المزيد</SecondaryButton></div>
                  ) : null}
                </details>
              </>
            ) : listEls;
            })()}
            {results.length > visibleLimit && !phoneFold ? (
              <div className="lens-more"><SecondaryButton onClick={() => setVisibleLimit(v => v + 150)}>المزيد</SecondaryButton></div>
            ) : null}
          </div>
          </>
        ) : lens === "week" ? (
          <div className="lens-week">
            {/*
              The week, said in full.
              The column used to print an hour, a catalogue number and a room —
              which is the timetable with everything a person reads it for
              removed. Every row now names the course, who teaches it, and when
              it ends as well as when it begins.
            */}
            {weekGrid.map(day => (
              <section key={day.key}>
                <h3>{day.label}<b>{num(day.rows.length)}</b></h3>
                <div>
                  {day.rows.length ? day.rows.map(row => (
                    <article key={`${day.key}-${row.id}`}>
                      <time dir="ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                      <div>
                        <div className="course-room-type-line"><strong>{row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "—"}<CourseTags courseId={row.AdCourseId} /></strong><CourseRoomTypeBadge type={courseById.get(row.AdCourseId)?.CourseRoomType} compact/></div>
                        <span className="report-instructor-with-badge">{instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ"}{personChips(row.AdInstructorId)}</span>
                      </div>
                      <small>
                        <b>{courseNumberOf(row) || "—"}</b>
                        <span className="lens-week-room" dir="ltr">
                          {[row.AdRoomCode, row.AdRoomHall].filter(Boolean).join("/") || "—"}
                        </span>
                      </small>
                    </article>
                  )) : <p>لا مواعيد في هذا اليوم</p>}
                </div>
              </section>
            ))}
          </div>
        ) : lens === "matrix" ? (
          <div className="lens-matrix">
            <div className="matrix-controls no-print">
              <label>
                <span>المبنى</span>
                <select value={matrixBuilding} onChange={e => { setMatrixBuilding(e.target.value); setMatrixHall(""); }}>
                  <option value="">كل المباني</option>
                  {(matrix?.buildings || []).map(building => <option key={building.id} value={building.id}>{buildingNumberLabel(building)}</option>)}
                </select>
              </label>
              <label>
                <span>القاعة</span>
                <select value={matrixHall} onChange={e => setMatrixHall(e.target.value)}>
                  <option value="">كل القاعات</option>
                  {locationRegistry.rooms.filter(room => (!matrixBuilding || room.buildingId === matrixBuilding) && results.some(row => row.roomId === room.id)).sort((a,b)=>byRoomPart(a.canonicalCode,b.canonicalCode)).map(room => <option key={room.id} value={room.id}>{room.canonicalCode}</option>)}
                </select>
              </label>
              {matrix ? <span className="matrix-count">{countOf(matrix.lines.length, AR.row)} · {countOf(matrix.total, AR.appointment)}</span> : null}
            </div>
            {matrix && matrix.lines.length ? (
              <div className="matrix-scroll query-wide-scroll" data-wide-hint="اسحب أفقياً لرؤية كل الساعات">
                <table className="matrix-table">
                  <thead>
                    <tr>
                      <th className="matrix-corner">القاعة</th>
                      <th className="matrix-days">الأيام</th>
                      {matrix.columns.map(point => (
                        <th key={point} dir="ltr">{scheduleClockForDisplay(clock(point))}<i>{scheduleClockForDisplay(clock(point + 60))}</i></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.lines.map(line => (
                      <tr key={line.id}>
                        <th className="matrix-room">
                          <b>{line.room.hall || "—"}</b>
                          <small>{line.room.building}</small>
                        </th>
                        <td className="matrix-daygroup">{line.group.label}</td>
                        {(() => {
                          const continued = continuationIds(line.cells);
                          return line.cells.map((cell, cellIndex) => {
                            const more = continued[cellIndex];
                            const onlyContinued = cell.rows.length > 0 && cell.rows.every(row => more.has(String(row.id)));
                            return (
                              <td key={cell.point} className={`${cell.rows.length ? "taken" : ""}${onlyContinued ? " is-continued" : ""}`}>
                                {cell.rows.map(row => more.has(String(row.id)) ? (
                                  <span key={row.id} className="matrix-slot is-continued">
                                    <span className="sr-only">{`تتمة: ${row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "—"} · ${instructorById.get(row.AdInstructorId)?.AdInstructorName || "—"}`}</span>
                                  </span>
                                ) : (
                                  <span key={row.id} className="matrix-slot">
                                    <b>{row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "—"}<CourseTags courseId={row.AdCourseId} /></b>
                                    <em className="report-instructor-with-badge">{instructorById.get(row.AdInstructorId)?.AdInstructorName || "—"}{personChips(row.AdInstructorId)}</em>
                                    <i dir="ltr">{courseNumberOf(row) || "—"} · {row.SCode}</i>
                                  </span>
                                ))}
                              </td>
                            );
                          });
                        })()}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="query-empty"><EmptyState title="لا قاعات في هذا النطاق" /></div>
            )}
          </div>
        ) : lens === "room" && roomPulse && filters.collegeId && filters.termId ? (
          <div className="lens-rooms">
            <div className="occupancy-head no-print">
              <div className="hp-lens-switch" role="group" aria-label="شكل عرض القاعات">
                <button data-guide-ignore="يبدّل عدسة القاعات بين الشبكة والمجسّم؛ عرض فقط" type="button" aria-pressed={false} onClick={() => setRoomPulse(false)}>شبكة</button>
                <button data-guide-ignore="يبدّل عدسة القاعات بين الشبكة والمجسّم؛ عرض فقط" type="button" aria-pressed onClick={() => setRoomPulse(true)}>مجسّم</button>
              </div>
            </div>
            <HallPulseLazy
              context="report"
              collegeId={Number(filters.collegeId) || 0}
              sectionId={Number(filters.sectionId) || 0}
              termId={Number(filters.termId) || 0}
              rows={all}
              courses={courses}
            />
          </div>
        ) : lens === "room" ? (
          <div className="lens-rooms">
            <div className="occupancy-head no-print">
              {filters.collegeId && filters.termId ? (
                <div className="hp-lens-switch" role="group" aria-label="شكل عرض القاعات">
                  <button data-guide-ignore="يبدّل عدسة القاعات بين الشبكة والمجسّم؛ عرض فقط" type="button" aria-pressed onClick={() => setRoomPulse(false)}>شبكة</button>
                  <button data-guide-ignore="يبدّل عدسة القاعات بين الشبكة والمجسّم؛ عرض فقط" type="button" aria-pressed={false} onClick={() => setRoomPulse(true)} title="نبض القاعات: مجسّم يقرأ ملاءمة كل قاعة لشعبتها">مجسّم</button>
                </div>
              ) : null}
              <div className="occupancy-days">
                <button type="button" className={roomDay === "week" ? "active" : ""} aria-pressed={roomDay === "week"} onClick={() => setRoomDay("week")}>الأسبوع</button>
                {DAYS.map((day, index) => (
                  <button key={day.key} type="button" className={roomDay === index ? "active" : ""} aria-pressed={roomDay === index} onClick={() => setRoomDay(index)}>{day.label}</button>
                ))}
              </div>
              {roomLoad ? (
                <div className="occupancy-legend" aria-hidden="true">
                  <i data-level="0" /><i data-level="1" /><i data-level="3" /><i data-level="5" />
                  <span>{num(roomLoad.totalRate)}%</span>
                </div>
              ) : null}
            </div>
            {roomLoad?.hidden && roomLoad.rooms.length ? <p className="query-filter-note" role="status">تُعرض {countOf(roomLoad.rooms.length, AR.room)} من {countOf(roomLoad.rooms.length + roomLoad.hidden, AR.room)} بحسب المرشحات.</p> : null}
            {occupancyLoading && !roomLoad ? (
              <div className="occupancy-loading"><QuerySkeleton /></div>
            ) : roomLoad && !roomLoad.rooms.length ? (
              <div className="query-empty"><EmptyState title="لا قاعات تطابق المرشحات" detail="غيّر المبنى أو القاعة أو الأستاذ من «المزيد»، أو امسح المرشحات." /></div>
            ) : roomLoad ? (
              <div className="query-wide-scroll" data-wide-hint="اسحب أفقياً لرؤية كل الساعات"><div className="occupancy-grid" style={{ "--slots": roomLoad.slots.length } as React.CSSProperties}>
                <div className="occupancy-ruler">
                  <span />
                  {roomLoad.slots.map(point => <b key={point} dir="ltr">{String(Math.floor(point / 60)).padStart(2, "0")}</b>)}
                  <span />
                </div>
                {roomLoad.rooms.map((room: any) => (
                  <div key={room.key} className={`occupancy-row ${room.mine ? "mine" : ""} ${Number(room.rate) >= 60 ? "busy" : ""} ${roomPick?.room === room.name ? "picked" : ""}`}>
                    <button
                      type="button"
                      className="occupancy-name"
                      title={`كل مواعيد ${room.name}`}
                      aria-expanded={roomPick?.room === room.name && roomPick?.point == null}
                      aria-controls={roomPick?.room === room.name ? "query-room-detail" : undefined}
                      onClick={() => setRoomPick(current =>
                        current?.room === room.name && current?.point == null ? null : { room: room.name, roomId: room.roomId, point: null })}
                    >
                      {room.name}
                    </button>
                    {room.cells.map((cell: any) => (
                      <button
                        type="button"
                        key={cell.point}
                        data-level={Math.min(5, cell.taken)}
                        data-count={cell.taken}
                        data-mine={cell.mine ? "1" : undefined}
                        className={roomPick?.room === room.name && roomPick?.point === cell.point ? "picked" : ""}
                        title={`${room.name} · ${scheduleClockForDisplay(clock(cell.point))} · ${cell.taken ? `يوم ${cell.taken}` : "فارغة"}`}
                        aria-label={`${room.name} الساعة ${scheduleClockForDisplay(clock(cell.point))}، ${cell.taken ? `يوم ${cell.taken}` : "فارغة"}`}
                        aria-pressed={roomPick?.room === room.name && roomPick?.point === cell.point}
                        onClick={() => setRoomPick(current =>
                          current?.room === room.name && current?.point === cell.point
                            ? null
                            : { room: room.name, roomId: room.roomId, point: cell.point })}
                      />
                    ))}
                    <b className="occupancy-rate">{num(room.rate)}%</b>
                  </div>
                ))}
              </div></div>
            ) : (
              <div className="query-empty"><EmptyState title="لا بيانات إشغال" /></div>
            )}
            {/*
              A heat square is a question, so it should have an answer.
              The grid used to be a picture: it could show that an hour was busy
              and had no way to say who was in it. Clicking a square — or a room
              name — now opens exactly the appointments behind it.
            */}
            {roomPick ? (() => {
              /* القاعة بمعرّفها في السجل، والنصُّ لصفٍّ قديمٍ بلا معرّف: كتابةٌ مختلفة
                 لاسم القاعة نفسها كانت تُظهر حجز القسم نفسه «من قسم آخر». */
              const picked = results.filter(row => {
                const sameRoom = roomPick.roomId && row.roomId ? String(row.roomId) === roomPick.roomId : `${row.AdRoomCode}/${row.AdRoomHall}` === roomPick.room;
                if (!sameRoom) return false;
                if (roomPick.point == null) return true;
                const from = minutes(row.fstarttime), to = minutes(row.fendtime);
                const dayOk = roomDay === "week" || Boolean((row as any)[DAYS[roomDay as number].flag]);
                return dayOk && from < roomPick.point + 60 && to > roomPick.point;
              }).sort((a, b) => {
                const firstDay = (row: FSchedule) => {
                  const index = DAYS.findIndex(day => Boolean((row as any)[day.flag]));
                  return index < 0 ? DAYS.length : index;
                };
                return firstDay(a) - firstDay(b) ||
                  compareCourseSection(
                    {courseCode:a.CourseCodeSnapshot||courseById.get(a.AdCourseId)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseById.get(a.AdCourseId)?.CourseName,id:a.id},
                    {courseCode:b.CourseCodeSnapshot||courseById.get(b.AdCourseId)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseById.get(b.AdCourseId)?.CourseName,id:b.id},
                  ) || minutes(a.fstarttime)-minutes(b.fstarttime);
              });
              return (
                <>
                <div className="query-detail-backdrop no-print" onMouseDown={() => setRoomPick(null)} aria-hidden="true" />
                <div className="occupancy-pick query-detail-panel no-print" id="query-room-detail" role="dialog" aria-modal="true" aria-label={`تفاصيل إشغال ${roomPick.room}`}>
                  <header>
                    <div>
                      <small>{roomPick.point == null ? "كل مواعيد القاعة" : `الساعة ${scheduleClockForDisplay(clock(roomPick.point))}`}</small>
                      <strong>{roomPick.room}</strong>
                    </div>
                    <span className="occupancy-pick-count">{countOf(picked.length, AR.appointment)}</span>
                    <button type="button" data-guide-ignore="إغلاق تفاصيل إشغال القاعة فقط" onClick={() => setRoomPick(null)} aria-label="إغلاق" title="إغلاق"><X aria-hidden="true" /></button>
                  </header>
                  {picked.length ? (
                    <div className="occupancy-pick-rows">
                      {picked.map(row => (
                        <article key={row.id}>
                          <strong>{row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "—"}<CourseTags courseId={row.AdCourseId} /></strong>
                          <span className="report-instructor-with-badge"><span className="rib-name">{instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ"}</span>{personChips(row.AdInstructorId)}</span>
                          <em>{dayText(row)}</em>
                          <time dir="ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                        </article>
                      ))}
                    </div>
                  ) : (() => {
                    /**
                     * "Empty" and "not yours to see" are different answers.
                     *
                     * The heat grid is drawn from the whole campus on purpose —
                     * a hall booked by another college is genuinely busy — but
                     * this panel can only list the rows inside your own scope.
                     * When the square is dark and the list is empty, the honest
                     * sentence is "booked outside your scope", not "empty":
                     * telling a coordinator an occupied hall is free is exactly
                     * how a room gets double-booked.
                     */
                    const room = roomLoad?.rooms?.find((item: any) => item.name === roomPick.room);
                    const takenElsewhere = roomPick.point == null
                      ? Number(room?.cells?.reduce((sum: number, cell: any) => Math.max(sum, Number(cell.taken) || 0), 0) || 0)
                      : Number(room?.cells?.find((cell: any) => cell.point === roomPick.point)?.taken || 0);
                    /* حجزٌ من قسمك نفسه أخفته مرشّحاتُ الشاشة ليس «قسماً آخر»: الخادم
                       يعلّم ما لنطاقك (mine)، فيُقال ذلك ويُعرض طريقُ رؤيته. */
                    const mineHidden = roomPick.point == null
                      ? Boolean(room?.cells?.some((cell: any) => cell.mine))
                      : Boolean(room?.cells?.find((cell: any) => cell.point === roomPick.point)?.mine);
                    if (mineHidden) return (
                      <p className="occupancy-pick-external">
                        <b>محجوزة لقسمك</b>
                        {chips.length
                          ? <span>مواعيدها مخفية بالمرشحات الحالية.{" "}<button type="button" className="notice-retry" data-guide-ignore="مسح المرشحات الإضافية؛ يغيّر العرض فقط" onClick={() => { resetFilters(); }}>امسح المرشحات لتراها</button></span>
                          : <span>القاعة مشغولة بمواعيد من نطاقك في هذا الوقت.</span>}
                      </p>
                    );
                    if (takenElsewhere > 0) return (
                      <p className="occupancy-pick-external">
                        <b>محجوزة خارج نطاقك</b>
                        <span>
                          {roomPick.point == null ? "هذه القاعة مستخدمة" : "القاعة مشغولة في هذا الوقت"}
                          {` في ${num(takenElsewhere)} ${takenElsewhere === 1 ? "يوم" : "أيام"} من قسم آخر — التفاصيل لا تظهر خارج نطاقك، لكن الحجز قائم.`}
                        </span>
                      </p>
                    );
                    return <p className="occupancy-pick-empty">فارغة في هذا الوقت — لا يوجد أي حجز.</p>;
                  })()}
                  {/* القاعة كلها: من يستخدمها أكثر، ونوافذها المتاحة في الأسبوع (من الخادم، لمن يملك مساحة الجدول). */}
                  {roomPick.point == null && canReadWorkspace && filters.termId ? (() => {
                    const [code, ...rest] = roomPick.room.split("/");
                    return <React.Fragment key={roomPick.roomId || roomPick.room}><RoomInsight roomId={roomPick.roomId || undefined} code={code} hall={rest.join("/")} termId={filters.termId} /></React.Fragment>;
                  })() : null}
                </div>
                </>
              );
            })() : null}
            {roomLoad && roomDay !== "week" ? (
              <div className="occupancy-windows">
                {roomLoad.rooms
                  .filter((room: any) => room.windows.length)
                  .slice(0, 40)
                  .map((room: any) => (
                    <article key={room.key}>
                      <strong>{room.name}</strong>
                      <div>
                        {room.windows.map((window: any, index: number) => (
                          <time key={index} dir="ltr">{formatScheduleTimeRange(clock(window.from), clock(window.to))}</time>
                        ))}
                      </div>
                    </article>
                  ))}
              </div>
            ) : null}
          </div>
        ) : lens === "occupancy" ? (
          <div className="lens-occupancy">
            {/* نوعان: الموقع المفتوح (بنين مثلاً) بمرشّحات الاستعلام، وعائلة القسم
                كاملةً في كل كلياتها. قسمٌ في موقعٍ واحد لا عائلة له تُعرض. */}
            <div className="visiting-scope-switch occupancy-scope-switch no-print" role="group" aria-label="نطاق نسبة الإشغال">
              <button type="button" className={!familyActive ? "active" : ""} aria-pressed={!familyActive}
                data-guide-ignore="تبديل نسبة الإشغال إلى الموقع المفتوح يغيّر العرض فقط"
                onClick={() => { setOccupancyScope("site"); setOccupancyPick(null); }}>
                <Building2 aria-hidden="true" />
                <span><b>الموقع</b><small>{collegeName || "الموقع المفتوح"}</small></span>
              </button>
              <button type="button" className={familyActive ? "active" : ""} aria-pressed={familyActive}
                disabled={familyScopes.length < 2}
                data-guide-ignore="تبديل نسبة الإشغال إلى عائلة القسم كلها يغيّر العرض فقط"
                title={familyScopes.length < 2 ? "القسم في موقعٍ واحد، فلا عائلة له" : undefined}
                onClick={() => { setOccupancyScope("family"); setOccupancyPick(null); }}>
                <Network aria-hidden="true" />
                <span><b>عائلة القسم</b><small>{familyScopes.length > 1 ? familyScopes.map(scope => collegeById.get(scope.collegeId)?.AdCollegeName).filter(Boolean).join(" · ") : "القسم في موقعٍ واحد"}</small></span>
              </button>
            </div>
            {familyFirstLoad ? (
              <div className="occupancy-loading"><QuerySkeleton /></div>
            ) : occupancyHeat && occupancyHeat.lectures ? (
              <>
                {familyActive && familyRead?.denied.length ? <p className="course-load-partial" role="status">البيانات جزئية: تعذرت قراءة {familyRead.denied.join("، ")}</p> : null}
                <section className="occupancy-heat-card">
                  <header className="occupancy-heat-summary">
                    <span><b>{num(occupancyHeat.lectures)}</b> {nounFor(occupancyHeat.lectures, AR.lecture)}</span>
                    <span><b>{num(occupancyHeat.rooms)}</b> {nounFor(occupancyHeat.rooms, AR.room)}</span>
                    <span className="is-rate"><b>{num(occupancyHeat.rate)}%</b> إشغال الأسبوع</span>
                    {occupancyHeat.peak ? (
                      <span className="is-peak">الذروة {occupancyHeat.days[occupancyHeat.peak.day].label} <b dir="ltr">{scheduleClockForDisplay(clock(occupancyHeat.hours[occupancyHeat.peak.hour]))}</b> · {countOf(occupancyHeat.peak.count, AR.lecture)}</span>
                    ) : null}
                  </header>
                  <OccupancyHeatGrid heat={occupancyHeat} pick={occupancyPick && !occupancyPick.collegeId ? occupancyPick : null} onPick={setOccupancyPick} label={`نسبة الإشغال — ${occupancyScopeLabel}`} />
                  <p className="occupancy-heat-note">الرقم عدد المحاضرات في الساعة، والنسبة في طرف اليوم ساعاتُ القاعات المشغولة من {countOf(occupancyHeat.rooms, AR.room)} × {countOf(occupancyHeat.hours.length, AR.hour)}. اضغط مربعاً لترى محاضراته.</p>
                </section>
                {familyActive && occupancySites.length > 1 ? (
                  <div className="occupancy-heat-sites">
                    {occupancySites.map(site => (
                      <section key={site.collegeId} className="occupancy-heat-card is-site">
                        <header className="occupancy-heat-summary">
                          <strong>{site.label}</strong>
                          <span><b>{num(site.heat.lectures)}</b> {nounFor(site.heat.lectures, AR.lecture)}</span>
                          <span className="is-rate"><b>{num(site.heat.rate)}%</b></span>
                        </header>
                        <OccupancyHeatGrid heat={site.heat} compact collegeId={site.collegeId} pick={occupancyPick?.collegeId === site.collegeId ? occupancyPick : null} onPick={setOccupancyPick} label={`نسبة الإشغال — ${site.label}`} />
                      </section>
                    ))}
                  </div>
                ) : null}
                {occupancyTopRooms.length ? (
                  <section className="occupancy-heat-card rpt-top-rooms">
                    <header className="occupancy-heat-summary">
                      <strong><Building2 aria-hidden="true" /> الأكثر استخداماً</strong>
                      <span>استخدام تقديري</span>
                    </header>
                    <ol>
                      {occupancyTopRooms.map(room => {
                        const site = familyActive ? collegeById.get(room.collegeId)?.AdCollegeName || "" : "";
                        const body = (
                          <>
                            <Building2 aria-hidden="true" />
                            <span className="rpt-top-room-name"><bdi dir="ltr">{room.name}</bdi>{site ? <small>{site}</small> : null}</span>
                            <span className="rpt-meter" aria-hidden="true"><i style={{ width: `${room.utilization}%` }} /></span>
                            <b>{num(room.utilization)}%</b>
                            <small className="rpt-top-room-count">{countOf(room.sessions, AR.appointment)}</small>
                          </>
                        );
                        return (
                          <li key={room.key}>
                            <button
                              type="button"
                              data-guide-ignore="يفتح تفاصيل القاعة للقراءة فقط"
                              aria-haspopup="dialog"
                              aria-label={`${room.name}: استخدام تقديري ${room.utilization}%`}
                              onClick={() => setRoomInsightFor({ name: room.name, roomId: room.roomId, code: room.code, hall: room.hall, utilization: room.utilization, sessions: room.sessions, site: site || collegeName || undefined })}
                            >
                              {body}
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ) : null}
                {roomInsightFor ? (
                  <RoomInsightDrawer
                    room={roomInsightFor}
                    termId={filters.termId}
                    canReadWorkspace={canReadWorkspace}
                    onClose={() => setRoomInsightFor(null)}
                  />
                ) : null}
              </>
            ) : (
              <div className="query-empty"><EmptyState title="لا محاضرات في هذا النطاق" /></div>
            )}
            {occupancyPick && occupancyHeat ? (() => {
              const heat = occupancyPick.collegeId ? occupancySites.find(site => site.collegeId === occupancyPick.collegeId)?.heat : occupancyHeat;
              const day = heat?.days[occupancyPick.day];
              if (!heat || !day) return null;
              const cell = occupancyPick.hour == null ? null : day.cells.find(item => item.hour === occupancyPick.hour);
              const source = cell ? cell.rows : occupancyRows.filter(row => Boolean((row as any)[DAYS[occupancyPick.day].flag])
                && (!occupancyPick.collegeId || Number(row.AdCollegeId) === occupancyPick.collegeId));
              const rows = [...source].sort((a, b) => minutes(a.fstarttime) - minutes(b.fstarttime) || byArabic(a.AdCourseName || "", b.AdCourseName || ""));
              /* المحاضرات تحت مواقعها برقائق ترشيح (OccupancySlotPanel)؛ والموقع يُقال مرةً للمجموعة لا في كل صفّ. */
              const siteLabel = occupancyPick.collegeId ? occupancySites.find(site => site.collegeId === occupancyPick.collegeId)?.label : familyActive ? "عائلة القسم" : collegeName || undefined;
              return (
                <OccupancySlotPanel
                  key={`${occupancyPick.collegeId || 0}|${occupancyPick.day}|${occupancyPick.hour ?? "day"}`}
                  day={day.label}
                  range={cell ? `${scheduleClockForDisplay(clock(cell.hour))}–${scheduleClockForDisplay(clock(cell.hour + 60))}` : null}
                  rate={cell ? cell.rate : day.rate}
                  busyRooms={cell ? cell.rooms : null}
                  totalRooms={heat.rooms}
                  campusOrder={occupancyCampusOrder}
                  scopeLabel={siteLabel}
                  onClose={closeOccupancyPick}
                  rows={rows.map(row => ({
                    id: row.id,
                    course: row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "—",
                    badge: <CourseTags courseId={row.AdCourseId} />,
                    code: courseNumberOf(row) || "",
                    section: String(row.SCode || ""),
                    room: placeOfRow(row) === "بلا قاعة" ? "" : placeOfRow(row),
                    teacher: instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ",
                    visiting: isVisitingInstructor(row.AdInstructorId),
                    campusId: Number(row.AdCollegeId) || 0,
                    campusName: collegeById.get(Number(row.AdCollegeId))?.AdCollegeName || "",
                    start: scheduleClockForDisplay(row.fstarttime),
                    end: scheduleClockForDisplay(row.fendtime),
                  }))}
                />
              );
            })() : null}
          </div>
        ) : lens === "visiting" ? (
          <>
          {filters.sectionId && familyTeaching && !familyTeaching.complete ? (
            <div className="visiting-family-scope is-partial" role="alert"><span><strong>الأرقام غير مكتملة:</strong> لا تملك صلاحية {familyTeaching.family.filter(item => !item.allowed).map(item => [item.collegeName, item.sectionName].filter(Boolean).join(" · ")).join("، ")}، فلا تُحسب شعب المنتدبين وساعاتهم هناك.</span></div>
          ) : null}
          {visitingTeachingError ? <div className="visiting-family-scope is-partial" role="alert"><span><strong>{visitingTeachingError}</strong> — المعروض أدناه من الكلية المختارة وحدها وليس إجمالي القسم.</span></div> : null}
          {visitingTermGroups.length ? (
            <div className="lens-groups lens-visiting">
              {visitingTermGroups.map(group => (
                <article key={group.id} className={openGroup === `visiting-${group.id}` ? "open" : ""}>
                  <button
                    type="button"
                    data-guide-ignore="فتح مجموعة منتدب الفصل داخل التقرير فقط ولا يغير بيانات الجدول"
                    aria-expanded={openGroup === `visiting-${group.id}`}
                    aria-controls={`query-visiting-group-${group.id}`}
                    onClick={() => setOpenGroup(openGroup === `visiting-${group.id}` ? null : `visiting-${group.id}`)}
                  >
                    <span className="group-avatar"><UserPlus /></span>
                    <span className="visiting-card-identity">
                      <strong className="report-instructor-with-badge"><span className="rib-name">{group.name}</span>{personChips(group.id, directoryVisitingIds.has(Number(group.id)))}</strong>
                      <small className="visiting-card-places">
                        {countOf(group.courses, AR.course)}
                        {group.places.length > 1 || familyTeaching ? <> · {group.places.map(place => visitingPlaceLabel(place.collegeId, place.sectionId)).join("، ")}</> : null}
                      </small>
                    </span>
                    <span className="group-bar"><i style={{ width: share(group.sections, Math.max(1, ...visitingTermGroups.map(item => item.sections))) }} /></span>
                    <b className="visiting-card-load"><bdi>{countOf(group.sections, AR.section)}</bdi> · <bdi>{countOf(weeklyHours(group.weeklyMinutes), AR.hour)}</bdi> أسبوعياً</b>
                    <ChevronDown aria-hidden="true" />
                  </button>
                  {openGroup === `visiting-${group.id}` ? (
                    <div className="group-rows" id={`query-visiting-group-${group.id}`}>
                      {group.rows.map(row => (
                        <div key={`${row.AdCollegeId}-${row.id}`}>
                          <span className="code-chip">{courseNumberOf(row) || "—"}</span>
                          <span>{courseById.get(row.AdCourseId)?.CourseName || row.AdCourseName}<CourseTags courseId={row.AdCourseId} />{row.SCode ? <small> · شعبة <bdi>{row.SCode}</bdi></small> : null}</span>
                          <time dir="ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                          <small>{dayText(row)} · {row.AdRoomCode || "—"}/{row.AdRoomHall || "—"}</small>
                          <small className="visiting-row-place">{visitingPlaceLabel(row.AdCollegeId, row.AdSectionId)}</small>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          ) : (
            <div className="query-empty"><EmptyState title="لا يوجد منتدبون في هذا الفصل" detail="أضفهم من أداة المنتدبين داخل الجدول الدراسي، ثم سيظهر تقريرهم هنا." /></div>
          )}
          </>
        ) : lens === "visitingHistory" ? (
          visitingHistoryRows.length ? (
            <div className="lens-visiting-history">
              <section className="visiting-history-summary" aria-label="ملخص المقارنة التاريخية">
                <div>
                  <span>المقارنة عبر السنوات</span>
                  <strong>من انتُدب، ومتى، وكم شعبة</strong>
                  <p>كل سنة أكاديمية عمود واحد، وداخله الفصل الأول ثم الثاني ثم الصيفي إن وُجد. الرقم في الخانة = عدد الشعب. اضغط أي خانة لرؤية شعبها، أو اسم المنتدب لرؤية سجله كاملاً.</p>
                  {historyYearChoices.length > 1 ? (
                    <div className="visiting-history-window" role="group" aria-label="نطاق السنوات المعروضة">
                      {historyYearChoices.map(choice => (
                        <button
                          key={choice.value}
                          type="button"
                          data-guide-ignore="تغيير نطاق السنوات يغيّر العرض فقط ولا يمس البيانات"
                          className={historyWindow === choice.value ? "active" : ""}
                          aria-pressed={historyWindow === choice.value}
                          onClick={() => { setHistoryWindow(choice.value); setOpenHistoryCell(null); }}
                        >{choice.label}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="visiting-history-summary-facts">
                  <span><b>{num(visitingHistoryRows.length)}</b><small>{nounFor(visitingHistoryRows.length, AR.visitor)}</small></span>
                  <span><b>{num(historyModel.totals.years)}</b><small>{nounFor(historyModel.totals.years, AR.academicYear)}</small></span>
                  <span><b>{num(visitingHistorySectionTotal)}</b><small>{nounFor(visitingHistorySectionTotal, AR.section)} تاريخيًا</small></span>
                </div>
              </section>

              <div className="visiting-history-matrix-wrap">
                <table className="visiting-history-matrix">
                  <thead>
                    <tr>
                      <th scope="col" className="is-person">المنتدب</th>
                      <th scope="col" className="is-total">فصول<br />الانتداب</th>
                      <th scope="col" className="is-total">إجمالي<br />الشعب</th>
                      {historyModel.archive ? (
                        <th scope="col" className="is-archive">
                          <bdi dir="ltr">{historyModel.archive.label}</bdi>
                          <span>قبلها {countOf(historyModel.archive.yearCount, AR.year)}</span>
                        </th>
                      ) : null}
                      {historyModel.years.map(year => (
                        <th key={year.key} scope="col" className="is-year">
                          <bdi dir="ltr">{year.label}</bdi>
                          <span className="visiting-history-slots" style={{ gridTemplateColumns: `repeat(${year.slots.length}, minmax(0, 1fr))` }}>
                            {year.slots.map(slot => <small key={`${year.key}-${slot.key}`}>{slot.label}</small>)}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {historyModel.people.map((person, index) => {
                      const groupId = `visiting-history-${person.instructorId}`;
                      const openAll = openGroup === groupId;
                      const byTerm = new Map<number, VisitingHistoryPerson["terms"][number]>(
                        person.terms.map(term => [Number(term.termId), term])
                      );
                      const openTerm = openHistoryCell?.startsWith(`${person.instructorId}:`)
                        ? byTerm.get(Number(openHistoryCell.split(":")[1]))
                        : undefined;
                      const columnCount = 3 + historyModel.years.length + (historyModel.archive ? 1 : 0);
                      return (
                        <Fragment key={person.instructorId}>
                          <tr className={openAll || openTerm ? "is-open" : ""}>
                            <th scope="row" className="is-person">
                              <button
                                type="button"
                                data-guide-ignore="فتح السجل التاريخي للمنتدب للقراءة فقط"
                                aria-expanded={openAll}
                                aria-controls={`${groupId}-details`}
                                onClick={() => { setOpenGroup(openAll ? null : groupId); setOpenHistoryCell(null); }}
                              >
                                <span className="visiting-history-rank" aria-label={`الترتيب ${index + 1}`}>{num(index + 1)}</span>
                                <span className="visiting-history-person-name">
                                  <strong className="report-instructor-with-badge"><span className="rib-name">{person.name}</span><VisitingBadge compact /></strong>
                                  {person.civil ? <small dir="ltr">{person.civil}</small> : null}
                                  {person.listedNow === false ? <small className="visiting-history-left">لم يعد في دليل القسم</small> : null}
                                </span>
                                <ChevronDown aria-hidden="true" />
                              </button>
                            </th>
                            <td className="is-total"><b>{num(person.times)}</b><small>{nounFor(person.times, AR.term)}</small></td>
                            <td className="is-total is-sections">
                              <span className="visiting-history-meter" aria-hidden="true">
                                <i><b style={{ width: share(person.sections, maxVisitingSections) }} /></i>
                              </span>
                              <b>{num(person.sections)}</b><small>{nounFor(person.sections, AR.section)}</small>
                            </td>
                            {historyModel.archive ? (
                              <td className="is-archive">
                                {historyModel.archive.sectionsByPerson.get(Number(person.instructorId)) ? (
                                  <span className="visiting-history-archive-fact">
                                    <b>{num(historyModel.archive.sectionsByPerson.get(Number(person.instructorId)) || 0)}</b>
                                    <small>{countOf(historyModel.archive.termsByPerson.get(Number(person.instructorId)) || 0, AR.term)}</small>
                                  </span>
                                ) : <i className="visiting-history-cell is-empty" aria-label="بلا انتداب" />}
                              </td>
                            ) : null}
                            {historyModel.years.map(year => (
                              <td key={`${person.instructorId}-${year.key}`} className="is-year">
                                <span className="visiting-history-slots" style={{ gridTemplateColumns: `repeat(${year.slots.length}, minmax(0, 1fr))` }}>
                                  {year.slots.map(slot => {
                                    const cell = slot.term ? byTerm.get(Number(slot.term.termId)) : undefined;
                                    const sections = Number(cell?.sections || 0);
                                    const level = visitingHeatLevel(sections);
                                    const cellKey = `${person.instructorId}:${slot.term?.termId || 0}`;
                                    if (!level) return <i key={`${year.key}-${slot.key}`} className="visiting-history-cell is-empty" aria-hidden="true" />;
                                    return (
                                      <button
                                        key={`${year.key}-${slot.key}`}
                                        type="button"
                                        data-guide-ignore="فتح شعب هذا الفصل للقراءة فقط"
                                        className={`visiting-history-cell level-${level}${openHistoryCell === cellKey ? " is-active" : ""}`}
                                        aria-pressed={openHistoryCell === cellKey}
                                        title={`${cell?.termName || slot.term?.termName || ""} · ${countOf(sections, AR.section)}`}
                                        onClick={() => { setOpenHistoryCell(openHistoryCell === cellKey ? null : cellKey); setOpenGroup(null); }}
                                      >{num(sections)}</button>
                                    );
                                  })}
                                </span>
                              </td>
                            ))}
                          </tr>
                          {openTerm ? (
                            <tr className="visiting-history-drawer">
                              <td colSpan={columnCount}>
                                <div className="visiting-history-details">
                                  <VisitingHistoryTermCard term={openTerm} courseById={courseById} courseNumberOf={courseNumberOf} />
                                </div>
                              </td>
                            </tr>
                          ) : null}
                          {openAll ? (
                            <tr className="visiting-history-drawer">
                              <td colSpan={columnCount}>
                                <div className="visiting-history-details" id={`${groupId}-details`}>
                                  {sortVisitingTerms(person.terms).map(term => (
                                    <VisitingHistoryTermCard key={`${person.instructorId}-${term.termId}`} term={term} courseById={courseById} courseNumberOf={courseNumberOf} />
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" className="is-person">إجمالي القسم<small className="visiting-history-total-hint">فصول وشعب فريدة</small></th>
                      <td className="is-total" title="فصول القسم التي فيها انتداب، يُعدّ كل فصل مرة واحدة"><b>{num(historyModel.totals.terms)}</b><small>{nounFor(historyModel.totals.terms, AR.term)}</small></td>
                      <td className="is-total is-sections" title="شعب القسم المسندة لمنتدبين، تُعدّ كل شعبة مرة واحدة"><b>{num(historyModel.totals.sections)}</b><small>{nounFor(historyModel.totals.sections, AR.section)}</small></td>
                      {historyModel.archive ? (
                        <td className="is-archive"><b>{num(historyModel.archive.years.reduce((sum, year) => sum + year.sections, 0))}</b></td>
                      ) : null}
                      {historyModel.years.map(year => (
                        <td key={`total-${year.key}`} className="is-year">
                          <b>{num(year.sections)}</b>
                          <small>{countOf(year.people, AR.visitor)}</small>
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
              {historyOverlapNote ? <p className="visiting-history-overlap-note">{historyOverlapNote}</p> : null}
              {visitingHistory?.complete === false ? (
                <div className="visiting-family-scope is-partial" role="alert"><span><strong>السجل غير مكتمل:</strong> لا تملك صلاحية {(visitingHistory.family || []).filter(item => !item.allowed).map(item => [item.collegeName, item.sectionName].filter(Boolean).join(" · ")).join("، ")}، فلا يُحسب تدريس المنتدبين هناك.</span></div>
              ) : null}
            </div>
          ) : (
            <div className="query-empty"><EmptyState title="لا يوجد تاريخ منتدبين" detail="بعد حفظ منتدبي الفصول سيظهر هنا سجل المقارنة بين السنوات." /></div>
          )
        ) : lens === "courseRoom" ? (
          <div className="course-room-report">
            {roomTypeMismatches.length ? <>
              <div className="course-room-tiles" aria-label="ملخص عدم التطابق">
                <span className="is-alert"><TriangleAlert aria-hidden="true" /><b>{num(roomTypeMismatches.length)}</b><small>{nounFor(roomTypeMismatches.length, AR.appointment)}</small></span>
                <span><BookOpen aria-hidden="true" /><b>{num(roomTypeGroups.length)}</b><small>{nounFor(roomTypeGroups.length, AR.course)}</small></span>
                <span><DoorOpen aria-hidden="true" /><b>{num(roomTypeRoomCount)}</b><small>{nounFor(roomTypeRoomCount, AR.room)}</small></span>
              </div>
              <ul className="course-room-list">{roomTypeGroups.map(group => {
                const open = expandedCourseRoomIds.has(group.courseId);
                return <li key={group.courseId} className={open ? "is-open" : undefined}>
                  <button type="button" data-guide-ignore="إظهار شعب المقرر التي نوع قاعتها غير مناسب؛ للعرض فقط" className="course-room-head" aria-expanded={open} aria-controls={`course-room-${group.courseId}`}
                    onClick={() => setExpandedCourseRoomIds(previous => { const next = new Set(previous); if (next.has(group.courseId)) next.delete(group.courseId); else next.add(group.courseId); return next; })}>
                    <span className="course-room-name"><strong>{group.name}<CourseTags courseId={group.courseId} /></strong><bdi dir="ltr">{group.code}</bdi></span>
                    <span className="course-room-count">{num(group.items.length)}</span>
                    <ChevronDown aria-hidden="true" className="course-room-chevron" />
                  </button>
                  {open ? <ul id={`course-room-${group.courseId}`} className="course-room-sections">{group.items.map(({ row, wanted, actual, room }) => (
                    <li key={row.id}>
                      <span className="course-room-sec"><ClipboardList aria-hidden="true" /><bdi dir="ltr">{row.SCode}</bdi></span>
                      <span className="course-room-time"><Clock3 aria-hidden="true" /><bdi dir="ltr">{row.fstarttime}–{row.fendtime}</bdi><small>{DAYS.filter(day => row[day.flag]).map(day => day.label).join(" · ")}</small><small className="course-room-who report-instructor-with-badge"><UserRound aria-hidden="true" />{instructorById.get(row.AdInstructorId)?.AdInstructorName || "بلا أستاذ"}{personChips(row.AdInstructorId)}</small></span>
                      <span className="course-room-room"><DoorOpen aria-hidden="true" /><b dir="ltr">{room}</b><small>{actual} ← {wanted}</small></span>
                    </li>
                  ))}</ul> : null}
                </li>;
              })}</ul>
            </> : <EmptyState title="لا مخالفات" detail="كل قاعةٍ مسجَّل نوعُها تطابق نوعَ مقررها في هذا النطاق." />}
          </div>
        ) : lens === "courseLoad" ? (
          <div className="course-load-report">
            <div className="course-load-intro"><span><BookOpen aria-hidden="true" /></span><div><strong>توزيع المواد بين المواقع</strong>{sectionName ? <small>{sectionName}</small> : null}</div></div>
            {!filters.sectionId ? <div className="query-empty"><EmptyState title="اختر القسم أولاً" detail="يعرض التقرير أساتذة هذا القسم عبر المواقع الأخرى التي يوجد فيها القسم نفسه." /></div> : null}
            {siteLoadRead?.loading || siteLoadRead?.termId !== filters.termId ? <p role="status">يُجهّز توزيع المواقع…</p> : null}
            {siteLoadRead?.denied.length ? <p className="course-load-partial" role="status">البيانات جزئية: تعذرت قراءة {siteLoadRead.denied.join("، ")}</p> : null}
            {courseLoads.length ? <section className="course-load-college">
              <header><div><Landmark aria-hidden="true" /><h3>{countOf(courseLoads.length, AR.instructor)}</h3></div></header>
              <div className="course-load-list">{courseLoads.map(person => (
                <article key={person.instructorId} className={`course-load-row${expandedCourseLoadIds.has(person.instructorId) ? " is-expanded" : ""}`}>
                  <div className="course-load-person"><span className="course-load-avatar"><UserRound aria-hidden="true" /></span><div className="course-load-person-content"><button type="button" data-guide-ignore="إظهار توزيع مواد الأستاذ حسب الحرم" className="course-load-person-toggle report-instructor-with-badge" aria-expanded={expandedCourseLoadIds.has(person.instructorId)} aria-controls={`course-load-details-${person.instructorId}`} onClick={() => setExpandedCourseLoadIds(previous => { const next = new Set(previous); if (next.has(person.instructorId)) next.delete(person.instructorId); else next.add(person.instructorId); return next; })}>{person.instructorName}{personChips(person.instructorId)}<ChevronDown aria-hidden="true" className="course-load-person-chevron" /></button>{expandedCourseLoadIds.has(person.instructorId) ? <div id={`course-load-details-${person.instructorId}`} className="course-load-detail-list" role="list">{person.courseLocations.flatMap(course => course.sites.map(site => <div key={`${course.courseName}-${site.collegeId}`} className="course-load-detail-item" role="listitem"><span className="course-load-detail-course"><BookOpen aria-hidden="true" />{course.courseName}<CourseTags courseIds={course.courseIds} /></span><span className="course-load-detail-sections"><ClipboardList aria-hidden="true" /><b>{num(site.sectionCount)}</b><small>{nounFor(site.sectionCount, AR.section)}</small></span><span className="course-load-detail-site"><Building2 aria-hidden="true" />{site.siteName}</span></div>))}</div> : null}</div></div>
                  {!expandedCourseLoadIds.has(person.instructorId) ? <><div className="course-load-sites">{person.sites.map(site => <span key={site.collegeId} title={`${site.courses.join(" · ")} · ${countOf(site.sectionCount, AR.section)}`}><Building2 aria-hidden="true" />{site.siteName}<b>{num(site.courseCount)}</b></span>)}</div><div className="course-load-meter" aria-label={countOf(person.courseCount, AR.course)}><i style={{ width: share(person.courseCount, courseLoadMax) }} /></div><div className="course-load-facts"><b>{countOf(person.courseCount, AR.course)}</b><small>{countOf(person.sectionCount, AR.section)}</small></div></> : null}
                </article>
            ))}</div>
            </section> : filters.sectionId && !siteLoadRead?.loading ? <div className="query-empty"><EmptyState title={`لا توجد مواد لقسم ${sectionName || "القسم المحدد"} في المواقع المعنية لهذا الفصل`} /></div> : null}
          </div>
        ) : lens === "registrar" ? (
          <React.Suspense fallback={<MicroLoader label="يقرأ تقارير المطابقة…" />}>
            <RegistrarReport collegeId={Number(filters.collegeId) || 0} sectionId={Number(filters.sectionId) || 0} termId={Number(filters.termId) || 0} scopeLine={scopeLine} college={collegeName} canDelete={canSchedule} civilOf={civilReadable ? (id => String(instructorById.get(id)?.AdInstructorCivil || "")) : undefined} />
          </React.Suspense>
        ) : lens === "decision" ? (
          <DecisionBoard
            reader={{ roleId, isPowerAdmin, scopes }}
            collegeId={filters.collegeId}
            sectionId={filters.sectionId}
            termId={filters.termId}
            sections={sectionOptions}
            onPrintData={reportDecisionDepartment}
          />
        ) : lens === "roomInstructor" ? (
          <div className="room-teacher-report">
            <div className="room-teacher-switch" role="group" aria-label="اتجاه التقرير">
              <button type="button" data-guide-ignore="تبديل اتجاه التقرير بين القاعات والأساتذة للعرض فقط" className={directorySide === "rooms" ? "active" : ""} aria-pressed={directorySide === "rooms"} onClick={() => setDirectorySide("rooms")}><Building2 aria-hidden="true" /> القاعات <b>{num(roomTeacherIndex.rooms.length)}</b></button>
              <button type="button" data-guide-ignore="تبديل اتجاه التقرير بين الأساتذة والقاعات للعرض فقط" className={directorySide === "teachers" ? "active" : ""} aria-pressed={directorySide === "teachers"} onClick={() => setDirectorySide("teachers")}><UserRound aria-hidden="true" /> الأساتذة <b>{num(roomTeacherIndex.teachers.length)}</b></button>
            </div>
            <div className="room-teacher-cards">
              {directorySide === "rooms" ? roomTeacherIndex.rooms.map(room => (
                <article key={`${room.building}/${room.hall}`} className="room-teacher-card">
                  <div className="room-teacher-symbol"><Building2 aria-hidden="true" /></div>
                  <div className="room-teacher-content">
                    <small>مبنى <bdi dir="ltr">{room.building}</bdi></small>
                    <h3>قاعة <bdi dir="ltr">{room.hall}</bdi></h3>
                    <div className="room-teacher-tags">{[...room.teachers.entries()].sort((a,b) => byArabic(a[1],b[1])).map(([id,name]) => <span key={id}><UserRound aria-hidden="true" />{name}{personChips(id)}</span>)}</div>
                  </div>
                  <div className="room-teacher-count"><b>{countOf(room.teachers.size, AR.instructor)}</b></div>
                </article>
              )) : roomTeacherIndex.teachers.map(teacher => (
                <article key={teacher.id} className="room-teacher-card">
                  <div className="room-teacher-symbol"><UserRound aria-hidden="true" /></div>
                  <div className="room-teacher-content"><small>عضو هيئة التدريس</small><h3 className="report-instructor-with-badge">{teacher.name}{personChips(teacher.id)}</h3><div className="room-teacher-tags">{[...teacher.rooms.values()].sort((a,b) => byRoomLabel(`${a.building}/${a.hall}`,`${b.building}/${b.hall}`)).map(room => <span key={`${room.building}/${room.hall}`}><Building2 aria-hidden="true" /><bdi dir="ltr">{room.building} / {room.hall}</bdi></span>)}</div></div>
                  <div className="room-teacher-count"><b>{countOf(teacher.rooms.size, AR.room)}</b></div>
                </article>
              ))}
            </div>
          </div>
        ) : lens === "instructor" ? (
          <div className="lens-groups has-gap">
            {groups.map(group => (
              <article key={group.id} className={openGroup === group.id ? "open" : ""}>
                <button
                  type="button"
                  data-guide-ignore="فتح مجموعة الأستاذ داخل التقرير فقط؛ لا ينفذ إجراءً على البيانات"
                  aria-expanded={openGroup === group.id}
                  aria-controls={`query-instructor-group-${group.id}`}
                  onClick={() => setOpenGroup(openGroup === group.id ? null : group.id)}
                >
                  <span className="group-avatar"><UserRound /></span>
                  <strong className="report-instructor-with-badge"><span className="rib-name">{group.name}</span>{personChips(Number(group.id))}</strong>
                  <span className="group-bar"><i style={{ width: share(group.load, maxLoad) }} /></span>
                  <b>{num(group.count)}</b>
                  <em title="نصاب تدريسي: ساعات المقررات المعتمدة، والشعبة مرة واحدة">{num(group.teaching)}س</em>
                  <i className={`group-gap${group.gap >= 180 ? " is-warn" : ""}`} title="أطول فراغ بين محاضرتين في اليوم نفسه">
                    {group.gap ? <><Hourglass aria-hidden="true" />{formatCompactDurationArabic(group.gap)}</> : null}
                  </i>
                  <ChevronDown aria-hidden="true" />
                </button>
                {openGroup === group.id ? (
                  <div className="group-rows" id={`query-instructor-group-${group.id}`}>
                    <div className="group-week-action no-print">
                      <button
                        type="button"
                        data-guide-ignore="يفتح شكل أسبوع الأستاذ للقراءة فقط"
                        aria-haspopup="dialog"
                        onClick={() => setWeekShapeFor(group.id)}
                      >
                        <CalendarDays aria-hidden="true" />شكل الأسبوع
                      </button>
                      {group.gap ? <span className={group.gap >= 180 ? "is-warn" : ""}><Hourglass aria-hidden="true" />أطول فراغ <b>{formatCompactDurationArabic(group.gap)}</b></span> : <span>بلا فراغ طويل</span>}
                    </div>
                    {group.rows.map(row => (
                      <div key={row.id}>
                        <span className="code-chip">{courseNumberOf(row) || "—"}</span>
                        <span>{row.AdCourseName}<CourseTags courseId={row.AdCourseId} /></span>
                        <time dir="ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                        <small>{dayText(row)} <CompanionFacilityBadge row={row} compact /></small>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
            {weekShapeFor ? (() => {
              const group = groups.find(item => item.id === weekShapeFor);
              if (!group) return null;
              return (
                <React.Fragment key={group.id}>
                <WeekShapeDrawer
                  instructorId={Number(group.id)}
                  name={<>{group.name}{isVisitingInstructor(Number(group.id)) ? <> <VisitingBadge compact /></> : null}</>}
                  termId={filters.termId}
                  rows={group.rows}
                  canReadWorkspace={canReadWorkspace}
                  onClose={() => setWeekShapeFor(null)}
                />
                </React.Fragment>
              );
            })() : null}
          </div>
        ) : lens === "time" ? (
          <div className="lens-times">
            {byTime.map(slot => {
              const expanded = openGroup === slot.key;
              return (
                <article key={slot.key} className={expanded ? "open" : ""}>
                  <button
                    type="button"
                    className="lens-time-toggle"
                    data-guide-ignore="يفتح ملخص الوقت داخل مركز الاستعلام فقط ولا يغيّر بيانات الجدول"
                    aria-expanded={expanded}
                    aria-controls={`query-time-slot-${slot.key}`}
                    onClick={() => setOpenGroup(current => current === slot.key ? null : slot.key)}
                  >
                    <time dir="ltr">{scheduleClockForDisplay(slot.key)}</time>
                    <span className="slot-bar"><i style={{ width: share(slot.count, maxSlot) }} /></span>
                    <b>{num(slot.count)}</b>
                    <div className="slot-rooms">
                      {slot.rooms.slice(0, 4).map(room => <span key={room}>{room}</span>)}
                      {slot.rooms.length > 4 ? <span>+{num(slot.rooms.length - 4)}</span> : null}
                    </div>
                    <div className="time-slot-facts" aria-hidden="true">
                      <span>{countOf(slot.courses, AR.course)}</span>
                      <span>{countOf(slot.instructors, AR.instructor)}</span>
                      <span>{countOf(slot.days, AR.day)}</span>
                    </div>
                    <ChevronDown aria-hidden="true" />
                  </button>
                  {expanded ? (
                    <div className="time-slot-panel" id={`query-time-slot-${slot.key}`}>
                      <div className="time-slot-panel-head">
                        <div><strong>{scheduleClockForDisplay(slot.key)}</strong><small>{countOf(slot.count, AR.appointment)} · {countOf(slot.courses, AR.course)} · {countOf(slot.instructors, AR.instructor)}</small></div>
                        <span>{slot.rooms.length ? countOf(slot.rooms.length, AR.room) : "بدون قاعات"}</span>
                      </div>
                      <div className="time-slot-grid">
                        {slot.rows.map(row => {
                          const course = courseById.get(row.AdCourseId);
                          const instructor = instructorById.get(row.AdInstructorId);
                          return (
                            <button
                              type="button"
                              key={row.id}
                              className="time-slot-card"
                              data-guide-ignore="يفتح/يغلق بطاقة الموعد داخل مركز الاستعلام فقط ولا يغيّر بيانات الجدول"
                              onClick={() => setSelectedResultId(current => current === row.id ? null : row.id)}
                              aria-expanded={selectedResultId === row.id}
                              aria-controls="query-result-detail-panel"
                            >
                              <strong>{row.CourseNameSnapshot || row.AdCourseName || course?.CourseName || "—"}<CourseTags courseId={row.AdCourseId} /></strong>
                              <div>
                                <span className="code-chip">{courseNumberOf(row, course) || "—"}</span>
                                <span>شعبة {row.SCode || "—"}</span>
                              </div>
                              <small className="report-instructor-with-badge">{instructor?.AdInstructorName || "بدون أستاذ"}{personChips(row.AdInstructorId)}</small>
                              <em>{[row.AdRoomCode, row.AdRoomHall].filter(Boolean).join("/") || "بدون قاعة"}</em>
                              <i>{dayText(row) || "بلا أيام"}</i>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : lens === "balance" ? (
          <>
          {/* شريطُ الموعد لمن يراقب التسجيل أو الكلية وحده (inboxAudience) — لا للقسم. */}
          {deadlineView && deadlineView.termId === Number(filters.termId)
            && !termIsArchive(terms.find(row => Number(row.AdTermId) === Number(filters.termId)), terms)
            && inboxAudience(roleId, { powerAdmin: isPowerAdmin }).deadlinesPanel ? (
            <SubmissionDeadlines
              terms={terms.filter(row => Number(row.AdTermId) === Number(filters.termId)).map(row => ({ ...row, AdTermSubmissionDeadline: deadlineView.termDeadline }))}
              termId={Number(filters.termId)}
              onTermChange={() => undefined}
              rows={deadlineView.rows}
              canEdit={false}
              onChanged={() => undefined}
            />
          ) : null}
          <BalancePanel
            balance={balance}
            sort={balanceSort}
            onSort={setBalanceSort}
            num={num}
            approvals={termApprovals || undefined}
            focusSectionId={focusSectionId}
          />
          </>
        ) : fairness ? (
          <div className="lens-fairness">
            <div className="fairness-summary">
              <div className="fairness-score"><b>{num(fairness.score)}</b><small>/ 100</small></div>
              <div className="fairness-facts">
                <div><small>متوسط النصاب (ساعات معتمدة)</small><strong>{num(Math.round(fairness.average * 10) / 10)}</strong></div>
                <div><small>الفارق (ساعات معتمدة)</small><strong>{num(fairness.spread)}</strong></div>
                <div><small>أساتذة</small><strong>{num(fairness.rows.length)}</strong></div>
              </div>
            </div>
            {/* حلقاتُ الحمل: كل أستاذ حلقةٌ تمتلئ بساعاته قياساً بأثقل زملائه، ولونُها بُعدُه عن المتوسط —
                المثقل والخفيف يُريان من الشبكة قبل قراءة أي سطر. */}
            <div className="load-rings" role="list" aria-label="حمل كل أستاذ قياساً بالمتوسط">
              {(() => {
                const heaviest = Math.max(1, ...fairness.rows.map(person => person.hours));
                return [...fairness.rows].sort((x, y) => y.hours - x.hours).map(row => {
                  const ratio = fairness.average ? row.hours / fairness.average : 1;
                  const tone = ratio >= 1.3 ? "danger" : ratio >= 1.1 ? "warn" : ratio <= 0.6 ? "slate" : "accent";
                  return (
                    <div role="listitem" key={`ring-${row.id}`} className="load-ring" data-tone={tone}>
                      <DnaRing value={row.hours} max={heaviest} size={64} stroke={6} tone={tone} label={num(row.hours)}
                        ariaLabel={`${row.name}: ${countOf(row.hours, AR.hour)} معتمدة`} />
                      <span>{row.name}</span>
                    </div>
                  );
                });
              })()}
            </div>
            <div className="load-rings-key" aria-hidden="true">
              <span data-tone="accent">حول المتوسط</span><span data-tone="warn">أعلى منه</span><span data-tone="danger">مثقل</span><span data-tone="slate">خفيف</span>
            </div>
            <div className="fairness-rows">
              {fairness.rows.map(row => (
                <div key={row.id}>
                  <span className="report-instructor-with-badge">{row.name}{personChips(Number(row.id))}</span>
                  <i title="العبء: الأيام والفراغات والبكور والمساء والساعات"><b style={{ width: share(row.load, fairness.rows[0].load) }} /></i>
                  <em>{num(row.hours)} س.م</em>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="query-empty"><EmptyState title="لا بيانات كافية" /></div>
        )}
        {selectedResultDetail}
      </section>

      <PrintPortal>
        <PrintSheet
          kind={printKind}
          rows={printKind === "courseLoad" ? courseLoadRows.filter(row => courseLoads.some(person => person.instructorId === Number(row.AdInstructorId))) : printRowsOverride || results}
          fairness={fairness}
          matrix={matrix}
          roomLoad={roomLoad}
          roomDay={roomDay}
          balance={balance}
          visitingHistory={visibleVisitingHistory}
          scopeLine={printKind === "courseLoad" ? [termName, sectionName, "المواقع التي يوجد فيها القسم"].filter(Boolean).join(" · ")
            : printKind === "balance" ? balanceScopeText
            : printKind === "decision" ? decisionScopeText
            : printCollegeOverride ? [termName, printCollegeOverride].filter(Boolean).join(" · ") : scopeLine}
          collegeName={printKind === "courseLoad" ? sectionName || "القسم المحدد" : printCollegeOverride || collegeName}
          termName={termName}
          sectionName={sectionName}
          sectionCode={sectionCode}
          courseById={printKind === "comprehensive-branch" ? bookCourseById : courseById}
          departmentKeyBySection={departmentKeyBySection}
          instructorById={instructorById}
          collegeById={collegeById}
          showCollegeOnInstructorRows={printCollegeOverride === "كل الكليات" || printCollegeOverride === "كل الفروع"}
          visitingIds={visitingIds}
          visitingRows={familyTeaching ? familyTeaching.rows : undefined}
          visitingScopeNote={familyTeaching ? (familyTeaching.complete ? "" : "غير مكتمل: لا صلاحية على بعض كليات القسم") : ""}
          visitingScopeSites={familyTeaching?.complete ? familyTeaching.family.map(item => item.collegeName).filter(Boolean) : undefined}
          visitingPlace={visitingPlaceLabel}
          siteGroups={branchSiteGroups}
          /* ختم الاعتماد وتواقيعه لقسمٍ واحد: القسم المختار. ورقة «لوحة القرار» للعميد
             والمدير تضم أقسام الكلية كلها، فلو حملت ختم القسم المختار لوقّع على أقسامٍ
             لم تُعتمد. فلا تحمله إلا إن كانت أقسامها هي القسم المختار وحده. */
          approval={printKind === "decision" && !decisionPrintDepartments.every(entry => entry.sectionId === Number(filters.sectionId)) ? null : printApproval}
          stampCode={comprehensiveStamp?.code}
          stampOrigin={stampOrigin}
          changesAppendix={changesAppendix}
          balanceApprovals={termApprovals}
          occupancy={occupancyHeat ? { heat: occupancyHeat, sites: occupancySites, scopeLabel: occupancyScopeLabel } : null}
          courseRoom={printKind === "courseRoom" ? roomTypeMismatches : undefined}
          decision={printKind === "decision" ? decisionPrintDepartments : undefined}
          morning={printKind === "morning" ? brief?.data || null : null}
        />
      </PrintPortal>
      {meetingOpen && roleId === "departmentHead" ? <MeetingSlots
        instructors={instructorOptions.map(person => ({ AdInstructorId: person.AdInstructorId, AdInstructorName: person.AdInstructorName }))}
        scopeNarrowed
        termId={filters.termId}
        sectionId={filters.sectionId || soleDepartment || 0}
        onClose={() => setMeetingOpen(false)}
      /> : null}
      <PrintPortal className="authority-pdf-print-host">
        {/* إما تقرير موقع واحد، أو كتاب مواقع الفرع — لا يجتمعان في المنفذ. */}
        {authorityBook?.length ? (() => {
          /* ── وثيقة واحدة، لا ثلاث ملتصقة ────────────────────────────────
           * كان كل موقع يُطبع تقريراً كاملاً بترويسته. والقارئ يريد ورقة قسمه
           * كما تصدر من الجهة: صفوفاً متصلة بترتيب المستند، وبجانب كل صف اسم
           * موقعه. فتُدمج التقارير في تقرير واحد، وتُجمع أعداده، ويظهر عمود
           * «الموقع» — ولا وجود له في تقرير الموقع الواحد. */
          const merged = {
            ...authorityBook[0].report,
            counts: authorityBook.reduce((sum, entry) => ({
              added: sum.added + entry.report.counts.added,
              deleted: sum.deleted + entry.report.counts.deleted,
              changed: sum.changed + entry.report.counts.changed,
              unchanged: sum.unchanged + entry.report.counts.unchanged,
              review: sum.review + (entry.report.counts.review || 0),
            }), { added: 0, deleted: 0, changed: 0, unchanged: 0, review: 0 }),
            /* الرقاقة للفرع وحده: صفوف المقر الرئيسي تبقى بلا وسم — القاعدة
               نفسها المعمول بها في التقرير الشامل. */
            rows: authorityBook.flatMap(entry => entry.report.rows.map(row => ({ ...row, siteLabel: entry.site.isBase ? "" : entry.site.siteLabel }))),
          };
          return (
            <AuthorityPdfReport
              report={merged}
              termName={termName}
              collegeName={`${collegeName || "—"} — كل الفروع`}
              sectionName={sectionName}
              sectionCode={sectionCode}
              courseById={bookCourseById}
              departmentKeyBySection={departmentKeyBySection}
              instructorById={instructorById}
              visitingIds={visitingIds}
              isVisitingRow={bookRowIsVisiting}
              showSite
              showCivil={authorityCivil}
              approval={printApproval ? { line: approvalScopeLine(printApproval), status: printApproval.status } : null}
              stampCode={authorityStamp?.code}
              stampOrigin={stampOrigin}
            />
          );
        })() : authorityReport ? (
          <AuthorityPdfReport
            report={authorityReport}
            termName={termName}
            collegeName={collegeName}
            sectionName={sectionName}
            sectionCode={sectionCode}
            courseById={courseById}
            departmentKeyBySection={departmentKeyBySection}
            instructorById={instructorById}
            visitingIds={visitingIds}
            showCivil={authorityCivil}
            approval={printApproval ? { line: approvalScopeLine(printApproval), status: printApproval.status } : null}
            stampCode={authorityStamp?.code}
            stampOrigin={stampOrigin}
          />
        ) : sinceSheet ? (
          /* «منذ متى؟»: الورقةُ نفسها بصفوف الفترة، وسطرُ «التغييرات منذ: …» في ترويستها وحده. */
          <AuthorityPdfReport
            report={sinceSheet.report as unknown as AuthorityReport}
            termName={termName}
            collegeName={collegeName}
            sectionName={sectionName}
            sectionCode={sectionCode || sinceSheet.sectionCode}
            courseById={sinceSheet.courseById}
            departmentKeyBySection={sinceSheet.departmentKeyBySection}
            instructorById={sinceSheet.instructorById}
            visitingIds={sinceSheet.visitingIds}
            approval={printApproval ? { line: approvalScopeLine(printApproval), status: printApproval.status } : null}
            stampCode={authorityStamp?.code}
            stampOrigin={stampOrigin}
            periodLine={sinceSheet.periodLine}
          />
        ) : null}
      </PrintPortal>
    </div>
  );
}

/**
 * ميزان الأقسام — the comparison that was never on a screen.
 *
 * Every other report answers for one department, so the person who can see all
 * of them was comparing by eye: open the fairness lens, note the number, change
 * the department, repeat. Here each department is one line — what it carries,
 * who carries it, how evenly, and what is still blocking it — and the sorting
 * is the point, because the question is always "which one is the outlier".
 */
/** حالُ قسمٍ في عمود الاعتماد — «notStarted» لقسمٍ بلا سجلّ بعد. */
/** حالُ الفصل من /api/approvals/term بشكل سطر «مواعيد التسليم». */
function termDeadlineRows(data: any): DeadlineRow[] {
  const row = (item: any, record: boolean): DeadlineRow => ({
    collegeId: Number(item.AdCollegeId || 0), sectionId: Number(item.AdSectionId || 0),
    collegeName: String(item.collegeName || ""), sectionName: String(item.sectionName || ""),
    status: item.status, round: Number(item.currentRound || 0),
    /* سجلُّ اعتمادٍ قائم ليس «لم يبدأ»؛ وما لا سجلَّ له يحمل حاله من الخادم. */
    rowCount: record || item.status === "drafting" ? 1 : 0,
    deadline: item.deadline || { past: false, tone: "none" },
    late: Boolean(item.late),
    extensionRequest: item.extensionRequest, extensionBy: item.extensionBy, extensionAt: item.extensionAt,
  });
  return [...(data.approvals || []).map((item: any) => row(item, true)), ...(data.notStarted || []).map((item: any) => row(item, false))];
}

interface BalanceApprovalState {
  status: ScheduleApprovalStatus | "notStarted";
  late: boolean;
  round: number;
  deadline?: string;
  daysLeft?: number;
  sectionName?: string;
  collegeName?: string;
  collegeId?: number;
}

const formatBalanceDate = (iso: string) => {
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long" });
};

const balanceStatusLabel = (status: BalanceApprovalState["status"]) =>
  status === "notStarted" ? "لم يبدأ" : APPROVAL_STATUS_LABEL[status];

/**
 * صفوف الميزان: أقسامٌ لها مواعيد (من الخادم)، ومعها أقسامُ النطاق التي لم
 * تبدأ أو لم تكتب موعداً بعد (N3) — بأصفارٍ صريحة، لا غيابٍ صامت.
 */
export function mergeBalanceDepartments(departments: any[], approvals?: Map<number, BalanceApprovalState>): any[] {
  const list = [...(departments || [])];
  if (!approvals) return list;
  const present = new Set(list.map(item => Number(item.sectionId)));
  for (const [sectionId, state] of approvals) {
    if (present.has(sectionId) || !state.sectionName) continue;
    list.push({
      sectionId, sectionName: state.sectionName, collegeName: state.collegeName || "",
      rows: 0, instructors: 0, rooms: 0, morningPct: 0, eveningPct: 0, fairness: 0, quality: 0, conflicts: 0,
      empty: true,
    });
  }
  return list;
}

function BalancePanel({ balance, sort, onSort, num, approvals, focusSectionId = 0 }: {
  focusSectionId?: number;
  balance: any;
  sort: { key: string; desc: boolean };
  onSort: React.Dispatch<React.SetStateAction<{ key: string; desc: boolean }>>;
  num: (value: number) => string;
  /**
   * ── حال الاعتماد، بالقسم ───────────────────────────────────────────────
   *
   * هذه هي إضافة العميد كلها: عمودٌ واحد في جدولٍ يقرؤه أصلاً.
   *
   * ولم تُبنَ له لوحةٌ خاصّة عمداً. فسؤاله — «هل سلّمت الأقسام؟ ومن تأخّر؟» —
   * له صفٌّ واحد لكل قسم، وميزان الأقسام صفٌّ واحد لكل قسم. ولوحةٌ ثانية تقول
   * الشيء نفسه هي شاشةٌ تُصان مرّتين وتفترق عن أختها عند أول تعديل.
   */
  approvals?: Map<number, BalanceApprovalState>;
}) {
  const COLUMNS = [
    { key: "sectionName", label: "القسم العلمي" },
    ...(approvals ? [{ key: "approval", label: "الاعتماد" }] : []),
    { key: "rows", label: "المواعيد" },
    { key: "instructors", label: "الأساتذة" },
    { key: "rooms", label: "القاعات" },
    { key: "morningPct", label: "صباحي" },
    { key: "fairness", label: "العدالة" },
    { key: "quality", label: "الجودة" },
    { key: "conflicts", label: "موانع" },
  ];
  /* ترتيبٌ بالحال لا بالاسم: «متأخّر» أولاً لأنه أعجلُ ما في الجدول، ثم ما
     يُنتظر منه فعل، ثم ما اكتمل. والرقم يخدم الفرز وحده ولا يُعرض. */
  const APPROVAL_ORDER: Record<string, number> = {
    late: 0, notStarted: 1, drafting: 2, committee: 3, head: 4, returned: 5, submitted: 6, accepted: 7,
  };
  /* ── فرزٌ لا يبقى معلّقاً على عمودٍ زال ────────────────────────────────
   * عمودُ الاعتماد لا يظهر إلا حين تُقرأ الحالات، وقد تُخفق القراءة أو تتبدّل
   * العدسة. وكان الفرزُ يبقى عليه: فتختفي علامةُ الترتيب من كل رأسٍ ظاهر،
   * ويُعرض الجدول بترتيبٍ لا يُنسب إلى أحد — والقارئُ لا يعرف أن اختياره سقط. */
  const focusScrolled = useRef(false);
  useEffect(() => {
    if (sort.key === "approval" && !approvals) onSort({ key: "rows", desc: true });
  }, [approvals, sort.key, onSort]);

  const ordered = useMemo(() => {
    const list = mergeBalanceDepartments(balance?.departments || [], approvals);
    const direction = sort.desc ? -1 : 1;
    return list.sort((a: any, b: any) => {
      if (sort.key === "sectionName") return byArabic(a.sectionName, b.sectionName) * direction;
      if (sort.key === "approval") {
        const rank = (item: any) => {
          const state = approvals?.get(Number(item.sectionId));
          if (!state) return APPROVAL_ORDER.drafting;
          return state.late ? APPROVAL_ORDER.late : (APPROVAL_ORDER[state.status] ?? APPROVAL_ORDER.drafting);
        };
        return (rank(a) - rank(b)) * direction;
      }
      return (Number(a[sort.key]) - Number(b[sort.key])) * direction;
    });
  }, [balance, sort, approvals]);

  if (!balance) return <QuerySkeleton />;
  return (
    <div className="balance-lens">
      <header className="balance-head">
        <div>
          <span className="surface-kicker">ميزان الأقسام · {balance.termName}</span>
          <h3><bdi>{countOf(Number(balance.totals.departments || 0), AR.department)}</bdi>{Number(balance.totals.rows || 0) ? <> · <bdi>{countOf(Number(balance.totals.rows), AR.appointment)}</bdi></> : null}</h3>
        </div>
        {/* النطاقُ كما يقوله الخادم، وإلا «في نطاقك»: العميد لا يرى الجامعة (N5). */}
        {balance.totals.conflicts ? (
          <span className="balance-flag">موانع الاعتماد {balance.totals.scopeLabel ? `في ${balance.totals.scopeLabel}` : "في نطاقك"}: <bdi>{countOf(Number(balance.totals.conflicts), AR.blocker)}</bdi></span>
        ) : (
          <span className="balance-clear">لا موانع اعتماد {balance.totals.scopeLabel ? `في ${balance.totals.scopeLabel}` : "في نطاقك"}</span>
        )}
      </header>
      <p className="balance-note">يشمل الجداول قيد الإعداد — الأعداد هنا لما كُتب حتى الآن، معتمداً أو لم يُعتمد.</p>
      <div className="balance-scroll">
        <table className="balance-table">
          <thead>
            <tr>
              {COLUMNS.map(column => (
                <th key={column.key} aria-sort={sort.key === column.key ? (sort.desc ? "descending" : "ascending") : "none"}>
                  <button
                    type="button"
                    data-guide-ignore="فرز أعمدة ميزان الأقسام — عرضٌ لا فعل"
                    className={sort.key === column.key ? "sorted" : ""}
                    onClick={() => onSort(current =>
                      current.key === column.key ? { key: column.key, desc: !current.desc } : { key: column.key, desc: true })}
                  >
                    {column.label}
                    {sort.key === column.key ? <i aria-hidden="true">{sort.desc ? <ChevronDown /> : <ChevronUp />}</i> : null}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.map((item: any) => (
              <tr
                key={item.sectionId}
                className={[item.conflicts ? "has-conflicts" : "", Number(item.sectionId) === focusSectionId ? "is-focused" : ""].filter(Boolean).join(" ") || undefined}
                ref={Number(item.sectionId) === focusSectionId ? (node => { if (node && !focusScrolled.current) { focusScrolled.current = true; node.scrollIntoView({ block: "center" }); } }) : undefined}
              >
                <td>
                  <strong>{item.sectionName}</strong>
                  <small>{item.collegeName}</small>
                </td>
                {approvals ? (
                  <td className="balance-approval">
                    {(() => {
                      const state = approvals.get(Number(item.sectionId));
                      if (!state) return <span className="approval-chip" data-status="drafting">قيد الإعداد</span>;
                      const handedOver = state.status === "submitted" || state.status === "accepted" || state.status === "returned";
                      return (
                        <>
                          {state.status !== "notStarted" ? (
                            <span className="balance-relay">
                              <ApprovalDnaStepper status={state.status} round={state.round} />
                              {state.deadline && !handedOver ? (
                                <DeadlineDnaRing
                                  size={28}
                                  deadline={{ past: state.late, daysLeft: state.daysLeft, tone: state.late ? "past" : typeof state.daysLeft === "number" && state.daysLeft <= 7 ? "near" : "ok" }}
                                  label={state.late ? `انقضى الموعد ${formatBalanceDate(state.deadline)}` : typeof state.daysLeft === "number" ? `بقي ${countOf(state.daysLeft, AR.day, "اليوم آخر موعد")} · ${formatBalanceDate(state.deadline)}` : formatBalanceDate(state.deadline)}
                                />
                              ) : null}
                            </span>
                          ) : null}
                          <span className="approval-chip" data-status={state.late ? "late" : state.status}>
                            {state.late ? "متأخّر عن الموعد" : balanceStatusLabel(state.status)}
                          </span>
                          {state.round > 1 ? <small>الجولة {num(state.round)}</small> : null}
                          {state.deadline && !handedOver ? (
                            <small className="balance-deadline">
                              {state.late
                                ? <>انقضى الموعد <bdi>{formatBalanceDate(state.deadline)}</bdi></>
                                : typeof state.daysLeft === "number"
                                  ? <>بقي <bdi>{countOf(state.daysLeft, AR.day, "اليوم آخر موعد")}</bdi> · <bdi>{formatBalanceDate(state.deadline)}</bdi></>
                                  : <bdi>{formatBalanceDate(state.deadline)}</bdi>}
                            </small>
                          ) : null}
                        </>
                      );
                    })()}
                  </td>
                ) : null}
                <td data-label="المواعيد" data-cell="count" className={item.empty ? "balance-empty-dash" : undefined}>{item.empty ? "—" : num(item.rows)}</td>
                <td data-label="الأساتذة" data-cell="count" className={item.empty ? "balance-empty-dash" : undefined}>{item.empty ? "—" : num(item.instructors)}</td>
                {/* «(موثّقة 0)» لا يُكتب (قاعدة إخفاء الفارغ). */}
                <td data-label="القاعات" data-cell="count" className={item.empty ? "balance-empty-dash" : undefined}>{item.empty ? "—" : item.verifiedRooms
                  ? <>{num(item.rooms)} <small>(موثّقة {num(item.verifiedRooms)})</small></>
                  : num(item.rooms)}</td>
                {item.empty ? (
                  <td colSpan={4} className="balance-empty-cells"><small>لا مواعيد بعد</small></td>
                ) : (<>
                <td data-label="صباحي" data-cell="metric">
                  {/* Morning against evening as one bar, rather than two numbers
                      to subtract in your head. */}
                  <span className="balance-split" title={`صباحي ${item.morningPct}% · مسائي ${item.eveningPct}%`}>
                    <i style={{ width: `${item.morningPct}%` }} />
                  </span>
                  <b>{num(item.morningPct)}%</b>
                </td>
                <td data-label="العدالة" data-cell="metric">
                  <DnaRing className="balance-ring" value={Number(item.fairness)} size={34} stroke={3}
                    tone={item.fairness >= 78 ? "accent" : item.fairness >= 62 ? "warn" : "danger"}
                    label={num(item.fairness)} ariaLabel={`العدالة ${num(item.fairness)}`} />
                  {item.heaviest ? <small title="الأثقل حملاً">{item.heaviest}</small> : null}
                </td>
                <td data-label="الجودة" data-cell="metric">
                  <DnaRing className="balance-ring" value={Number(item.quality)} size={34} stroke={3}
                    tone={item.quality >= 85 ? "accent" : item.quality >= 70 ? "warn" : "danger"}
                    label={num(item.quality)} ariaLabel={`الجودة ${num(item.quality)}`} />
                </td>
                <td data-label="موانع" data-cell="metric">{item.conflicts ? <b className="balance-bad">{num(item.conflicts)}</b> : <span className="balance-ok">—</span>}</td>
                </>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Print the question that is on screen — not a catalogue of legacy reports.
 *
 * The inquiry centre already owns the information architecture: list, week,
 * instructors, rooms, room×time, times, fairness and the administrator's
 * department balance. Printing now follows that exact architecture. The only
 * extra document is the comprehensive schedule: it is the formal archival
 * sheet, and deliberately has a richer hierarchy than any on-screen lens.
 */
const placeOfRow = (row: FSchedule) =>
  [String(row.AdRoomCode || "").trim(), String(row.AdRoomHall || "").trim()].filter(Boolean).join("/") || "بلا قاعة";

/** A room is identified by its building and hall together; names come from the
 * same scoped schedule rows used by the other reports. Repeated lectures count
 * once per instructor/room pair. */
function roomInstructorDirectory(rows: FSchedule[], instructors: Map<number, AdInstructor>) {
  const rooms = new Map<string, { building: string; hall: string; teachers: Map<number, string>; appointments: number }>();
  const teachers = new Map<number, { id: number; name: string; rooms: Map<string, { building: string; hall: string }>; appointments: number }>();
  rows.forEach(row => {
    const building = cleanOptionText(row.AdRoomCode);
    const hall = cleanOptionText(row.AdRoomHall);
    const name = cleanOptionText(instructors.get(Number(row.AdInstructorId))?.AdInstructorName);
    if (!building || !hall || !name) return;
    const key = `${optionKey(building)}\u0000${optionKey(hall)}`;
    const id = Number(row.AdInstructorId);
    const room = rooms.get(key) || { building, hall, teachers: new Map<number, string>(), appointments: 0 };
    room.teachers.set(id, name); room.appointments++; rooms.set(key, room);
    const teacher = teachers.get(id) || { id, name, rooms: new Map<string, { building: string; hall: string }>(), appointments: 0 };
    teacher.rooms.set(key, { building, hall }); teacher.appointments++; teachers.set(id, teacher);
  });
  return {
    rooms: [...rooms.values()].sort((a, b) => byRoomLabel(`${a.building}/${a.hall}`, `${b.building}/${b.hall}`)),
    teachers: [...teachers.values()].sort((a, b) => byArabic(a.name, b.name) || a.id - b.id),
  };
}

function groupRows(rows: FSchedule[], keyOf: (row: FSchedule) => string) {
  const groups = new Map<string, FSchedule[]>();
  rows.forEach(row => {
    const key = keyOf(row) || "—";
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  });
  return [...groups.entries()]
    .map(([key, group]) => ({ key, rows: group }))
    .sort((a, b) => byRoomLabel(a.key, b.key));
}

function paginateComprehensiveRows(rows: FSchedule[]) {
  if (!rows.length) return [[]] as FSchedule[][];
  if (rows.length <= COMPREHENSIVE_FIRST_PAGE_ROWS) return [rows];
  const pages: FSchedule[][] = [rows.slice(0, COMPREHENSIVE_FIRST_PAGE_ROWS)];
  let cursor = COMPREHENSIVE_FIRST_PAGE_ROWS;
  while (cursor < rows.length) {
    pages.push(rows.slice(cursor, cursor + COMPREHENSIVE_NEXT_PAGE_ROWS));
    cursor += COMPREHENSIVE_NEXT_PAGE_ROWS;
  }
  return pages;
}

function paginateItems<T>(items: T[], size: number): T[][] {
  if (!items.length) return [];
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) pages.push(items.slice(index, index + size));
  return pages;
}

function PrintPageMeta({ page, total, college, date }: { page: number; total: number; college: string; date: string }) {
  return (
    <footer className="print-explicit-page-meta">
      <span>{college || "الجدول الأكاديمي"}</span>
      <bdi dir="ltr">{page} / {total}</bdi>
      <time dir="ltr">{date}</time>
    </footer>
  );
}

/**
 * ── الختم على الورقة ────────────────────────────────────────────────────────
 *
 * خانات التوقيع في هذه الوثيقة كانت فارغةً دائماً: خطٌّ وكلمة، يُوقَّع فوقهما
 * بالقلم. وهذا يكفي ما دام الموقِّع حاضراً والورقة طازجة — أمّا بعد شهرين، في
 * ملفٍّ فيه ثلاث نسخٍ من الجدول نفسه، فلا شيء في الورقة يقول أيُّها المعتمدة.
 *
 * فالوثيقة تحمل الآن ما يُطابَق به: اسمُ من وقّع، وتاريخُه، ورمزٌ قصير مشتقٌّ
 * من النسخة التي وُقّعت. ومن يمسك الورقة يستطيع أن يسأل النظام عنها.
 *
 * وما لم يُعتمد يقول عن نفسه ذلك: «نسخة غير معتمدة» مائلةً على كل صفحة. لأن
 * الخطر ليس أن تُطبع نسخةٌ قديمة — الخطر أن تنتشر وهي لا تُميَّز.
 */
interface PrintApproval {
  status: string;
  statusLabel: string;
  round: number;
  signatures: Array<{ stage: "committee" | "head"; userName: string; roleLabel: string; at: string; verifyCode: string; regulationNoticeCount?: number }>;
  acceptedAt?: string;
}

/**
 * ── ملحق التغييرات ──────────────────────────────────────────────────────────
 *
 * الوثيقتان اللتان يهتمّ بهما التسجيل والقسم في النهاية اثنتان: الشامل يعرض
 * الجدول كما هو الآن، والمعدَّل يعرض كيف وصل إلى هذه الصورة. ومن يمسك الأولى
 * وحدها يعرف ماذا صار، ولا يعرف ماذا كان — وهو السؤال الذي يُطرح حين يختلف
 * أحدٌ بعد شهرين.
 *
 * فيُطبعان وثيقةً واحدة: الشامل أولاً، وهذا خلفه. ورقةٌ واحدة تُوقَّع وتُحفظ
 * في الملف، وإليها يُرجع.
 */
interface ChangesAppendix {
  summary: string;
  round: number;
  firstReview: boolean;
  counts: { added: number; removed: number; changed: number; unchanged: number };
  entries: Array<{
    kind: "added" | "removed" | "changed";
    scheduleId: number;
    row: any;
    changes: Array<{ field: string; label: string; before: string; after: string }>;
  }>;
}

const APPENDIX_KIND_LABEL: Record<ChangesAppendix["entries"][number]["kind"], string> = {
  added: "مضاف", removed: "محذوف", changed: "معدّل",
};

/**
 * ── الملحق صفحاتٌ، لا صفحةٌ تُقصّ ──────────────────────────────────────────
 *
 * كان الملحق صفحةً واحدة مهما طال. وصفحة الشامل في Safari صندوقٌ ثابتٌ بارتفاع
 * الورقة يُخفي ما زاد عنه: فملحقٌ بأربعين تغييراً كان يخرج بنصفه، بلا تواقيع.
 * فصار يُرصّ صفحاتٍ بحسب طول تغييراته لا عددها — التغيير الذي يمسّ ثلاث خانات
 * يأخذ مكان ثلاثة أسطر — وكل صفحةٍ بترويستها وتواقيعها كصفحات الشامل.
 * الملخّص في الأولى وحدها. والملحق القصير يخرج صفحةً واحدة كما كان تماماً.
 */
/* مقيسةٌ على ورقة A4 عرضية بالحجم المصمَّم: سطر التغيير الواحد ٦٫٢ ملم، وكل
   خانةٍ إضافية في التغيير نفسه ٤٫٤ ملم، والأولى تحمل الملخّص. والصفحة الأقصر
   من هذا يكبّرها printFit حتى تمتلئ. */
const APPENDIX_FIRST_PAGE_LINES = 21;
const APPENDIX_NEXT_PAGE_LINES = 23;
const appendixLines = (entry: ChangesAppendix["entries"][number]) => 1 + Math.max(0, entry.changes.length - 1) * 0.7;

function PrintChangesAppendix({ appendix, collegeName, sectionName, termName, approval, stampCode, stampOrigin }: {
  appendix: ChangesAppendix;
  collegeName: string;
  sectionName: string;
  termName: string;
  approval?: PrintApproval | null;
  stampCode?: string | null;
  stampOrigin?: string;
}) {
  const pages = packPrintLines(appendix.entries, appendixLines, APPENDIX_FIRST_PAGE_LINES, APPENDIX_NEXT_PAGE_LINES);
  return (
    <>
      {pages.map((pageEntries, pageIndex) => (
        <section className="print-comprehensive-page print-changes-appendix" key={`appendix-${pageIndex + 1}`}>
          <header className="print-comprehensive-classic-head">
            <div className="print-comprehensive-head-top">
              <div className="print-comprehensive-title-block">
                <h1>ملحق: تغييرات الجدول</h1>
                <p>{sectionName || "—"} — {collegeName || "—"} — {termName || "—"}</p>
                {appendix.round > 1 ? <p className="print-approval-line">الجولة {appendix.round}</p> : null}
              </div>
            </div>
          </header>

          {pageIndex === 0 ? (
            <p className="print-changes-summary">
              {appendix.firstReview
                ? `جدولٌ جديد بـ${countOf(appendix.counts.added, oblique(AR.appointment))} — لا مراجعةَ سابقة يُقارن بها.`
                : `${appendix.summary}. ولم يتغيّر ${countOf(appendix.counts.unchanged, AR.appointment)}.`}
            </p>
          ) : null}

          {pageEntries.length ? (
            <div className="print-changes-grid" role="table" aria-label="تغييرات الجدول">
              <div className="print-changes-head" role="row">
                <div role="columnheader">النوع</div>
                <div role="columnheader">المقرر</div>
                <div role="columnheader">الشعبة</div>
                <div role="columnheader">ما تغيّر</div>
              </div>
              {pageEntries.map(entry => (
                <div className="print-changes-row" role="row" key={`${entry.kind}:${entry.scheduleId}`} data-kind={entry.kind}>
                  <div role="cell" className="print-changes-kind">{APPENDIX_KIND_LABEL[entry.kind]}</div>
                  <div role="cell" className="print-wrap">{entry.row?.AdCourseName || `موعد ${entry.scheduleId}`}</div>
                  <div role="cell" className="print-ltr">{entry.row?.SCode || "—"}</div>
                  <div role="cell" className="print-wrap print-changes-detail">
                    {entry.changes.length
                      ? entry.changes.map(change => (
                          <span key={change.field}>
                            <b>{change.label}:</b> {change.before} ← {change.after}
                          </span>
                        ))
                      : <span>—</span>}
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="print-empty">لم يتغيّر شيء منذ المراجعة الأخيرة.</p>}

          <footer className={`print-comprehensive-page-footer${pageIndex === pages.length - 1 && stampCode ? " has-print-stamp" : ""}`}>
            {pageIndex === pages.length - 1 ? <PrintSignatures approval={approval} /> : null}
            {pages.length > 1 || pageIndex === pages.length - 1 ? (
              <div className="print-comprehensive-legend-stack">
                {pageIndex === pages.length - 1 ? (
                  <div className="print-comprehensive-legend">
                    {DAYS.map((day, index) => <span key={day.key}>{index + 1}={day.label}</span>)}
                  </div>
                ) : null}
                <div className="print-comprehensive-page-number"><bdi dir="ltr">{pageIndex + 1} / {pages.length}</bdi></div>
              </div>
            ) : null}
            {pageIndex === pages.length - 1 && stampCode ? <PrintStamp code={stampCode} origin={stampOrigin} /> : null}
          </footer>
        </section>
      ))}
    </>
  );
}

const SIGNATURE_SLOTS: Array<{ stage: "committee" | "head" | "dean"; label: string }> = [
  { stage: "committee", label: "توقيع رئيس لجنة الجدول" },
  { stage: "head", label: "توقيع رئيس القسم العلمي" },
  { stage: "dean", label: "توقيع العميد" },
];

const printStamp = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
};

/**
 * خانات التوقيع: تُملأ بما ثبت، وتبقى خطّاً لما لم يثبت بعد.
 *
 * وخانة العميد تبقى خطّاً دائماً عن قصد — العميد لا يوقّع في هذا النظام، هو
 * يطّلع. فالورقة تحتفظ بخانته كما جرى العرف، ولا يدّعي النظام عنه شيئاً.
 */
function PrintSignatures({ approval }: { approval?: PrintApproval | null }) {
  return (
    <div className="print-comprehensive-signatures">
      {SIGNATURE_SLOTS.map(slot => {
        const signed = slot.stage === "dean" ? undefined : approval?.signatures.find(item => item.stage === slot.stage);
        return (
          <div key={slot.stage} data-signed={signed ? "true" : undefined}>
            <span>{slot.label}</span>
            {signed ? (
              <em className="print-signed">
                <b>{signed.userName}</b>
                <small>{printStamp(signed.at)} · رمز التحقّق {signed.verifyCode}</small>
                {signed.regulationNoticeCount
                  ? <small>وقّع مع علمه بـ{countOf(signed.regulationNoticeCount, oblique(AR.regulationNote))}</small>
                  : null}
              </em>
            ) : <i />}
          </div>
        );
      })}
    </div>
  );
}

/** سطر الحال في الترويسة: «معتمد» أو «قيد المراجعة، الجولة ٢». */
function approvalScopeLine(approval?: PrintApproval | null): string {
  if (!approval) return "";
  if (approval.status === "accepted") {
    return `معتمد من التسجيل${approval.acceptedAt ? ` بتاريخ ${printStamp(approval.acceptedAt)}` : ""}`;
  }
  if (approval.status === "submitted") return `قيد مراجعة التسجيل — الجولة ${approval.round}`;
  if (approval.status === "returned") return `مُرجَع بملاحظات — الجولة ${approval.round}`;
  return approval.statusLabel;
}

/**
 * ── الورقةُ تقول من وقّعها، أيّاً كانت ─────────────────────────────────────
 *
 * كانت خاناتُ التوقيع وعلامةُ «نسخة غير معتمدة» في التقرير الشامل وحده. وما
 * سواه — نتائجُ الاستعلام، والأسبوع، والقاعات، والأساتذة — يخرج من الطابعة
 * ورقةً بمواعيدَ بلا قائلٍ ولا حال: تُوزَّع على الأساتذة، وتُبنى عليها قرارات،
 * ولا شيء فيها يقول إنها مسوّدةٌ قد تتغيّر غداً، ولا من أقرّها إن أُقرّت.
 *
 * وهذا الغلافُ يجعل ذلك خاصّيةَ الطباعة نفسِها لا خاصّيةَ نوعٍ منها: كلُّ ورقةٍ
 * تحمل ختمَها وتواقيعها. والشاملُ يُستثنى لأنه يحملهما في كل صفحةٍ من صفحاته
 * أصلاً، فإضافتُهما إليه تكرار.
 */
function PrintSheet(props: React.ComponentProps<typeof PrintSheetBody>) {
  const { kind, approval } = props;
  if (!kind) return null;
  if (kind === "comprehensive" || kind === "comprehensive-branch") return <PrintSheetBody {...props} />;
  const committee = approval?.signatures.find(item => item.stage === "committee");
  const head = approval?.signatures.find(item => item.stage === "head");
  return (
    <div className="print-sheet-attested" data-approved={approval?.status === "accepted" ? "true" : undefined}>
      {/* ── على كلِّ ورقةٍ تخرج، لا على أُولاها ─────────────────────────────
          هذه الأوراق تُرقَّم صفحاتٍ، وصفحةٌ واحدةٌ تخرج من الرزمة بلا علامةٍ
          ولا توقيعٍ تُبطل الاحتياط كلَّه: هي التي تُصوَّر وتُوزَّع وحدَها.
          والثابتُ في الطباعة يتكرّر على كل صفحةٍ ماديّة، وهو ما تحتاجه ورقةٌ
          لا يعرف مُصيّرُها كم صفحةً ستصير. */}
      {approval && approval.status !== "accepted" ? (
        <div className="print-unapproved-mark" aria-hidden="true">نسخة غير معتمدة</div>
      ) : null}
      <PrintSheetBody {...props} />
      {/* وشريطٌ واحدٌ صغير، لا كتلةُ تواقيعَ بارتفاع ١٦ ملّيمتراً: تلك تُزاحم
          آخِرَ صفوف الصفحة أو تنزل وحدَها إلى صفحةٍ تاليةٍ فارغة. والمضمونُ
          هو هو — من وقّع، ومتى، وبأيِّ رمزٍ يُطابَق. */}
      <footer className="print-sheet-attestation">
        {approval ? <b data-status={approval.status}>{approvalScopeLine(approval)}</b> : null}
        {committee ? <span>لجنة الجدول: {committee.userName} · {printStamp(committee.at)} · {committee.verifyCode}</span> : null}
        {head ? <span>رئيس القسم: {head.userName} · {printStamp(head.at)} · {head.verifyCode}</span> : null}
        {!committee && !head ? <span>بلا توقيعٍ مُثبَت</span> : null}
      </footer>
    </div>
  );
}

function PrintSheetBody({ kind, rows, fairness, matrix, roomLoad, roomDay, balance, visitingHistory, scopeLine, collegeName, termName, sectionName, sectionCode, courseById, departmentKeyBySection, instructorById, collegeById, showCollegeOnInstructorRows, visitingIds, visitingRows, visitingScopeNote, visitingScopeSites, visitingPlace, siteGroups, approval, changesAppendix, balanceApprovals, stampCode, stampOrigin, occupancy, courseRoom, decision, morning }: {
  kind: PrintKind;
  rows: FSchedule[];
  fairness: any;
  matrix: any;
  roomLoad: any;
  roomDay: number | "week";
  balance: any;
  visitingHistory?: { terms: Array<{ termId: number; termName: string }>; people: VisitingHistoryPerson[]; complete?: boolean } | null;
  scopeLine: string;
  collegeName: string;
  termName: string;
  sectionName: string;
  sectionCode: string;
  courseById: Map<number, AdCourse>;
  /** مفتاح القسم ذو الخانات الأربع لكل قسم — يُبنى منه رقم المقرر السباعي. */
  departmentKeyBySection?: Map<number, string>;
  instructorById: Map<number, AdInstructor>;
  collegeById: Map<number, AdCollege>;
  showCollegeOnInstructorRows: boolean;
  visitingIds: Set<number>;
  /** صفوف تدريس المنتدبين عبر كليات القسم (استعلام المنتدبين وحده). */
  visitingRows?: FSchedule[];
  visitingScopeNote?: string;
  /** مواقع القسم (المنتدبون — الفصل الحالي): تُطبع وسوماً قصيرة لا جملةً طويلة. */
  visitingScopeSites?: string[];
  visitingPlace?: (collegeId: number, sectionId: number) => string;
  /** مواقع الفرع ومواعيد كل منها — تُمرَّر فقط لوثيقة «كل الفروع». */
  siteGroups?: Array<{ site: BranchScope; rows: FSchedule[] }>;
  /**
   * حال الاعتماد ساعةَ الطباعة.
   *
   * غيابها ليس خطأً: التقارير تُطبع في أي وقت، ومن فصلٍ لم تبدأ فيه الدورة.
   * وحين تغيب تُطبع الوثيقة كما كانت تماماً — خاناتُ توقيعٍ فارغة، بلا ختمٍ
   * ولا ادّعاء.
   */
  approval?: PrintApproval | null;
  /** يُطبع خلف الشامل حين يُطلب الاثنان معاً. غيابه هو الحال المعتادة. */
  changesAppendix?: ChangesAppendix | null;
  /** حال الاعتماد والموعد لكل قسم — لنشرة الميزان (N14). */
  balanceApprovals?: Map<number, BalanceApprovalState> | null;
  /** ختم الورقة (الشامل وحده): رمزُ النسخة المطبوعة، وأصلُ رابط التحقق. */
  stampCode?: string | null;
  stampOrigin?: string;
  /** نسبة الإشغال: الشبكة الجامعة، وفي العائلة شبكةٌ لكل كلية. */
  occupancy?: { heat: OccupancyHeat; sites: Array<{ collegeId: number; label: string; heat: OccupancyHeat }>; scopeLabel: string } | null;
  /** «المقررات × القاعات»: المواعيد التي لا يطابق نوعُ قاعتها نوعَ مقررها، كما تعرضها العدسة. */
  courseRoom?: Array<{ row: FSchedule; wanted: string; actual: string; room: string }>;
  /** «لوحة القرار»: ما يعرضه كل قسمٍ في اللوحة (DecisionBoard → onPrintData). */
  decision?: DecisionBoardPrintDepartment[];
  /** «موجز الصباح»: سطورُه وآخر الحركات (utils/morningBrief). */
  morning?: MorningBrief | null;
}) {
  if (!kind) return null;

  const distinctCourses = new Set(rows.map(row => row.AdCourseId).filter(Boolean)).size;
  const distinctInstructors = new Set(rows.map(row => row.AdInstructorId).filter(Boolean)).size;
  const titles: Record<Exclude<PrintKind, null>, string> = {
    list: "نتائج الاستعلام",
    week: "الأسبوع",
    instructor: "الأساتذة",
    courseLoad: "توزيع المواد بين المواقع",
    room: "إشغال القاعات والفراغات",
    occupancy: "نسبة الإشغال",
    roomInstructor: "القاعات والأساتذة",
    matrix: "القاعات × الأوقات",
    time: "الأوقات",
    visiting: "المنتدبون — الفصل الحالي",
    visitingHistory: "المنتدبون — كل الفصول",
    fairness: "عدالة توزيع العبء",
    morning: "موجز الصباح",
    balance: "نشرة المجلس — ميزان الأقسام",
    courseRoom: "المقررات × القاعات",
    decision: "لوحة القرار", registrar: "مطابقة التسجيل",
    comprehensive: "تقرير الجدول الشامل",
    "comprehensive-branch": "تقرير الجدول الشامل — كل الفروع",
  };
  const courseOf = (row: FSchedule) => {
    const current = courseById.get(row.AdCourseId);
    if (!current && !row.AdCourseName && !row.CourseNameSnapshot && !row.CourseCodeSnapshot) return undefined;
    return {
      ...(current || {}),
      AdCourseId: Number(row.AdCourseId),
      CourseName: row.CourseNameSnapshot || row.AdCourseName || current?.CourseName || "",
      /* رقم الهيئة السباعي لكل ورقة تُطبع، لا الخانات الثلاث المخزّنة (authorityCourseCode). */
      CourseCode: authorityCourseCode(row.CourseCodeSnapshot || current?.CourseCode, departmentKeyBySection?.get(Number(current?.AdSectionId || row.AdSectionId))),
    } as AdCourse;
  };
  const instructorOf = (row: FSchedule) => instructorById.get(row.AdInstructorId);
  const instructorPrintName = (row: FSchedule) => `${instructorOf(row)?.AdInstructorName || "بدون أستاذ"}${visitingIds.has(row.AdInstructorId) ? " · منتدب" : ""}`;
  const issued = new Date();
  const issueDate = `${String(issued.getDate()).padStart(2, "0")}/${String(issued.getMonth() + 1).padStart(2, "0")}/${issued.getFullYear()}`;
  /**
   * The official sheet's day column, written so an Arabic reader reads it in
   * order.
   *
   * The cell is `print-ltr` — the codes are a latin sequence and must stay one
   * unbroken run. Written ascending, «1,3,5» puts Sunday on the LEFT, so a
   * reader coming from the right meets Thursday first and the week reads
   * backwards. The sequence is emitted in reverse — «5,3,1» — which an ltr cell
   * paints with 1 on the right: the day the week starts on, where the eye
   * starts. The same convention the time column beside it already follows.
   */
  const dayCodeCell = (row: FSchedule) => dayFlags(row).map(day => String(DAYS.findIndex(candidate => candidate.flag === day.flag) + 1)).reverse().join(",") || "—";

  if (kind === "comprehensive" || kind === "comprehensive-branch") {
    /* ── وثيقة واحدة، ومواقع الفرع داخلها ────────────────────────────────────
     * التقرير الشامل وثيقة رسمية لها ترويسة وتواقيع ومفتاح أيام، وشكلها ليس
     * موضع اجتهاد. فالمواقع لا تُنتج تقريراً ثانياً بتنسيق مشابه: هي المُصيّر
     * نفسه، يعمل على مجموعة واحدة كما كان، أو على ثلاث حين يطلب القارئ قسمه
     * كله. الوثيقة أحادية الموقع تخرج مطابقة لما كانت حرفاً بحرف — لا عمود
     * زائد ولا سطر زائد — لأن ما يخص المواقع لا يُرسم إلا حين توجد مواقع.
     *
     * وكل موقع يبدأ صفحة جديدة بترويسته باسمه، بينما ترقيم الصفحات متصل عبر
     * الوثيقة كلها: مستند واحد يُسلَّم كاملاً، ونسخة مطبوعة يمكن فصلها بحسب
     * الموقع دون قطع صفحة في نصفها.
     */
    /* ترتيب كل قوائم المحاضرات واحد: رمز المقرر ثم الشعبة؛ موضع الاستيراد
       يبقى فاصلاً عند تطابقهما، ثم الوقت للصفوف التي لا تحمل موضعاً. */
    const importOrder = (row: FSchedule) => {
      const order = Number((row as any).sourceOrder);
      return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
    };
    const sortRows = (list: FSchedule[]) => [...list].sort((a, b) =>
      compareCourseSection(
        {courseCode:courseOf(a)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseOf(a)?.CourseName,id:a.id},
        {courseCode:courseOf(b)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseOf(b)?.CourseName,id:b.id},
      ) || importOrder(a) - importOrder(b) ||
      String(a.fstarttime).localeCompare(String(b.fstarttime)) ||
      Number(a.id) - Number(b.id)
    );
    /* ── الفروع داخل الوثيقة، لا ثلاث وثائق ملتصقة ──────────────────────────
     * كان كل موقع يبدأ بترويسته وصفحاته. والقارئ يريد جدول قسمه كما يقرؤه في
     * ورقة الجهة: صفوفاً متصلة بترتيبها، وبجانب كل صف اسمُ موقعه. فصار عموداً
     * واحداً اسمه «الموقع»، لا يُرسم أصلاً حين تكون الوثيقة لموقع واحد. */
    const siteOfRow = new Map<FSchedule, string>();
    const bookSites = kind === "comprehensive-branch" && siteGroups?.length
      ? siteGroups.filter(group => group.rows.length)
      : [];
    /* ── الرقاقة تقول «هذا ليس مقرّك» ────────────────────────────────────
     * وسمُ الموقع على كل صف من المقر الرئيسي لا يخبر القارئ بشيء: الوثيقة
     * وثيقته، والأصل أنها منه. فالرقاقة تُكتب على الاستثناء وحده — الجهراء
     * والفحيحيل — ويبقى الرئيسي بلا وسم، فيقفز الفرع للعين من أول نظرة. */
    bookSites.forEach(group => { if (!group.site.isBase) group.rows.forEach(row => siteOfRow.set(row, group.site.siteLabel)); });
    const showSite = bookSites.length > 1;
    const bookRows = showSite ? sortRows(bookSites.flatMap(group => group.rows)) : sortRows(rows);
    const totalRows = bookRows.length;
    const legendItems = DAYS.map((day, index) => `${index + 1}=${day.label}`);
    const pages = paginateComprehensiveRows(bookRows);
    const totalPages = pages.length;

    return (
      <div className={`print-report print-wide print-query-report print-comprehensive print-comprehensive-book${showSite ? " print-comprehensive-with-site" : ""} print-comprehensive-dense-rows`}>
        {totalRows ? (
          <div className="print-comprehensive-pages">
            {pages.map((pageRows, pageIndex) => {
              const bookPage = pageIndex + 1;
              return (
              <section
                className="print-comprehensive-page"
                key={`page-${pageIndex + 1}`}
                data-approval={approval?.status || "none"}
              >
                {/* ── نسخة غير معتمدة ───────────────────────────────────────
                    مائلةً على كل صفحة، لا على الأولى وحدها. الخطر ليس أن
                    تُطبع نسخةٌ قبل اعتمادها — الخطر أن تنتشر وهي لا تُميَّز،
                    فتُبنى عليها قراراتٌ وتُوزَّع على الأساتذة. وصفحةٌ واحدة
                    تخرج من الرزمة بلا علامةٍ تُبطل الاحتياط كله. */}
                {approval && approval.status !== "accepted" ? (
                  <div className="print-unapproved-mark" aria-hidden="true">نسخة غير معتمدة</div>
                ) : null}
                <PrintComprehensiveHead
                  title="تقرير القسم العلمي الشامل"
                  sectionCode={sectionCode}
                  sectionName={sectionName}
                  college={collegeName}
                  allSites={showSite}
                  approval={approval ? { line: approvalScopeLine(approval), status: approval.status } : null}
                  termName={termName || scopeLine}
                  issueDate={issueDate}
                />

                {/* شكل القسم كله قبل تفصيله: كم شعبة في كل موقع، مرة واحدة في
                    أول صفحة من الوثيقة، ولا وجود له في تقرير الموقع الواحد. */}
                {bookPage === 1 && showSite ? (
                  <div className="print-comprehensive-sites" role="note">
                    <span>مواقع القسم في هذا الفصل:</span>
                    {bookSites.map(site => (
                      <b key={site.site.siteLabel}>{site.site.siteLabel} · {countOf(site.rows.length, AR.lecture)}</b>
                    ))}
                  </div>
                ) : null}

                <div className="print-comprehensive-grid" role="table" aria-label="تفاصيل المقررات والجدول">
                  <div className="print-comprehensive-grid-row print-comprehensive-grid-head" role="row">
                    {[
                      "رمز المقرر",
                      "الشعبة",
                      "المقرر الدراسي",
                      "الوحدات",
                      "الساعات",
                      "السعة",
                      "الوقت",
                      "الأيام",
                      "المبنى",
                      "القاعة",
                      "أستاذ المقرر",
                      "الرقم المدني",
                    ].map(head => <div role="columnheader" key={head}>{head}</div>)}
                  </div>
                  <div className="print-comprehensive-grid-body" role="rowgroup">
                    {pageRows.map((row, index) => {
                      const course = courseOf(row);
                      const instructor = instructorOf(row);
                      return (
                        <div className="print-comprehensive-grid-row" role="row" key={row.id}>
                          <div role="cell" className="print-ltr print-course-id">{course?.CourseCode || "—"}</div>
                          <div role="cell" className="print-ltr">{row.SCode || "—"}</div>
                          {/* الموقع بطاقة بجانب اسم المقرر لا عموداً: العمود
                              يضيّق الجدول الرسمي كله لأجل كلمة. */}
                          <div role="cell" className="print-wrap print-course-name">
                            {row.CourseNameSnapshot || row.AdCourseName || course?.CourseName || "—"}
                            {showSite && siteOfRow.get(row) ? <span className="print-site-chip">{siteOfRow.get(row)}</span> : null}
                          </div>
                          <div role="cell" className="num print-course-units">{course?.CourseCredit ?? "—"}</div>
                          <div role="cell" className="num print-course-hours">{course ? (effectiveCourseHours(course) || "—") : "—"}</div>
                          <div role="cell" className="num print-course-capacity">{course?.MaxStudent ?? "—"}</div>
                          <div role="cell" className="print-ltr print-nowrap print-course-time">{row.fstarttime && row.fendtime ? formatScheduleTimeRange(row.fstarttime, row.fendtime) : "—"}</div>
                          <div role="cell" className="print-ltr">{dayCodeCell(row)}</div>
                          <div role="cell" className="print-ltr">{String(row.AdRoomCode || "").trim() || "—"}</div>
                          <div role="cell" className="print-ltr">{String(row.AdRoomHall || "").trim() || "—"}</div>
                          <div role="cell" className="print-wrap print-instructor-name">{instructorPrintName(row)}</div>
                          <div role="cell" className="print-ltr print-civil">{instructor?.AdInstructorCivil || "—"}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <footer className={`print-comprehensive-page-footer${stampCode ? " has-print-stamp" : ""}`}>
                  {!changesAppendix && bookPage === totalPages ? <PrintSignatures approval={approval} /> : null}
                  <div className="print-comprehensive-legend-stack">
                    <div className="print-comprehensive-legend">
                      {!changesAppendix && bookPage === totalPages ? legendItems.map(item => <span key={item}>{item}</span>) : null}
                    </div>
                    <div className="print-comprehensive-page-number"><bdi dir="ltr">{bookPage} / {totalPages}</bdi></div>
                  </div>
                  {(!changesAppendix && bookPage === totalPages && stampCode) ? <PrintStamp code={stampCode} origin={stampOrigin} /> : null}
                </footer>
              </section>
              );
            })}
            {changesAppendix ? (
              <PrintChangesAppendix
                appendix={changesAppendix}
                collegeName={collegeName}
                sectionName={sectionName}
                termName={termName || scopeLine}
                approval={approval}
                stampCode={stampCode}
                stampOrigin={stampOrigin}
              />
            ) : null}
          </div>
        ) : <p className="print-empty">لا توجد مواعيد ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  /* ── «المقررات × القاعات» ──────────────────────────────────────────────
     ورقة «نتائج الاستعلام» نفسها — الترويسة والسطور وأرقام الصفحات — لكن
     لمواعيد المخالفة وحدها، وتحت القاعة نوعُها ← النوع الذي يطلبه المقرر. */
  if (kind === "courseRoom") {
    const items = courseRoom || [];
    const pages = paginateItems(items, PAGE_ROWS.list);
    const courseCount = new Set(items.map(item => Number(item.row.AdCourseId))).size;
    return (
      <div className="print-report print-wide print-query-report print-query-list-report">
        {pages.length ? pages.map((pageItems, pageIndex) => (
          <section className="print-explicit-page" key={`course-room-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <div className="print-query-summaryline">
              <span><b>{items.length}</b> {nounFor(items.length, AR.appointment)}</span>
              <span><b>{courseCount}</b> {nounFor(courseCount, AR.course)}</span>
            </div>
            <div className="print-query-list">
              {pageItems.map(({ row, wanted, actual, room }, index) => {
                const course = courseOf(row);
                const serial = pageIndex * PAGE_ROWS.list + index + 1;
                return (
                  <article key={row.id}>
                    <span className="print-list-index">{String(serial).padStart(2, "0")}</span>
                    <div className="print-list-core">
                      <strong>{row.CourseNameSnapshot || row.AdCourseName || course?.CourseName || "—"}</strong>
                      <span><bdi className="print-ltr">{course?.CourseCode || "—"}</bdi><i>شعبة {row.SCode || "—"}</i><em>{instructorPrintName(row)}</em></span>
                    </div>
                    <time className="print-ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                    <span className="print-list-room"><bdi dir="ltr">{room || placeOfRow(row)}</bdi><br /><small>{actual} ← {wanted}</small></span>
                    <span className="print-days print-list-days">{dayCell(row)}</span>
                  </article>
                );
              })}
            </div>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا مخالفات: كل قاعةٍ مسجَّل نوعُها تطابق نوعَ مقررها في هذا النطاق.</p>}
      </div>
    );
  }

  /* ── «لوحة القرار» ─────────────────────────────────────────────────────
     ورقة «تقرير الأستاذ» نفسها — رأسُ مجموعةٍ وجدول — لكل قسم: عدّادُ عاجل/مهم/فرصة،
     ثم مقرراته المصنّفة كما تعرضها اللوحة. */
  if (kind === "decision") {
    const tierLabel: Record<string, string> = { urgent: "الخريجون", important: "ينقص", opportunity: "فائض" };
    const departments = decision || [];
    const pages = departments.flatMap(department => {
      const chunks = paginateItems(department.items, PAGE_ROWS.list);
      return (chunks.length ? chunks : [[]]).map(items => ({ department, items }));
    });
    return (
      <div className="print-report print-wide print-query-report print-query-groups-report">
        {pages.length ? pages.map(({ department, items }, pageIndex) => (
          <section className="print-explicit-page" key={`decision-${department.sectionId}-${pageIndex}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <section className="print-query-group">
              <header>
                <div><strong>{department.name}</strong></div>
                <span><b>{department.counts.urgent}</b> للخريجين</span><span><b>{department.counts.important}</b> ناقصة</span><span><b>{department.counts.opportunity}</b> فائضة</span>
              </header>
              {department.status !== "ready" ? <p className="print-empty">{department.status === "failed" ? "تعذّرت قراءة التخطيط لهذا القسم." : "لم تكتمل قراءة التخطيط لهذا القسم بعد."}</p>
                : items.length ? <table>
                  <colgroup><col style={{ width: "38%" }} /><col style={{ width: "10%" }} /><col style={{ width: "10%" }} /><col style={{ width: "13%" }} /><col style={{ width: "29%" }} /></colgroup>
                  <thead><tr><th>المقرر ورمزه</th><th>القائم</th><th>المطلوب</th><th>التصنيف</th><th>السبب</th></tr></thead>
                  <tbody>{items.map((item, index) => <tr key={`${item.code}-${index}`}>
                    <td className="print-course-block"><strong>{item.name || "—"}</strong><span><bdi className="print-ltr">{item.code || "—"}</bdi></span></td>
                    <td className="print-ltr">{item.existing}</td>
                    <td className="print-ltr">{item.required}</td>
                    <td>{tierLabel[item.tier] || item.tier}</td>
                    <td>{item.reason}{item.handled ? " · عولج" : ""}</td>
                  </tr>)}</tbody>
                </table>
                : <p className="print-empty">لا فرق بين الشعب والتخطيط لهذا القسم.</p>}
            </section>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا أقسام في نطاق لوحة القرار.</p>}
      </div>
    );
  }

  if (kind === "list") {
    const pages = paginateItems(rows, PAGE_ROWS.list);
    return (
      <div className="print-report print-wide print-query-report print-query-list-report">
        {pages.length ? pages.map((pageRows, pageIndex) => (
          <section className="print-explicit-page" key={`list-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <div className="print-query-summaryline">
              <span><b>{rows.length}</b> {nounFor(rows.length, AR.appointment)}</span>
              <span><b>{distinctCourses}</b> {nounFor(distinctCourses, AR.course)}</span>
              <span><b>{distinctInstructors}</b> {nounFor(distinctInstructors, AR.instructor)}</span>
            </div>
            <div className="print-query-list">
              {pageRows.map((row, index) => {
                const course = courseOf(row), instructor = instructorOf(row);
                const serial = pageIndex * PAGE_ROWS.list + index + 1;
                return (
                  <article key={row.id}>
                    <span className="print-list-index">{String(serial).padStart(2, "0")}</span>
                    <div className="print-list-core">
                      <strong>{row.CourseNameSnapshot || row.AdCourseName || course?.CourseName || "—"}</strong>
                      <span><bdi className="print-ltr">{course?.CourseCode || "—"}</bdi><i>شعبة {row.SCode || "—"}</i><em>{instructorPrintName(row)}</em></span>
                    </div>
                    <time className="print-ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</time>
                    <span className="print-list-room"><bdi dir="ltr">{placeOfRow(row)}</bdi><CompanionFacilityBadge row={row} compact /></span>
                    <span className="print-days print-list-days">{dayCell(row)}</span>
                  </article>
                );
              })}
            </div>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا توجد نتائج ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "week") {
    const dayBuckets = DAYS.map(day => ({
      ...day,
      rows: rows.filter(row => Boolean((row as any)[day.flag])).sort((a, b) => a.fstarttime.localeCompare(b.fstarttime)),
    }));
    const pageCount = Math.max(1, ...dayBuckets.map(day => Math.ceil(day.rows.length / 4)));
    return (
      <div className="print-report print-wide print-query-report print-query-week-report">
        {Array.from({ length: pageCount }, (_, pageIndex) => (
          <section className="print-explicit-page" key={`week-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <div className="print-query-week">
              {dayBuckets.map(day => {
                const dayRows = day.rows.slice(pageIndex * 4, pageIndex * 4 + 4);
                return (
                  <section key={day.key}>
                    <h2>{day.label}<b>{day.rows.length}</b></h2>
                    <div>
                      {dayRows.length ? dayRows.map(row => (
                        <article key={`${day.key}-${row.id}`}>
                          <time className="print-ltr"><b>{scheduleClockForDisplay(row.fstarttime)}</b><span>{scheduleClockForDisplay(row.fendtime)}</span></time>
                          <div><strong>{courseOf(row)?.CourseName || row.AdCourseName || "—"}</strong><span>{instructorPrintName(row)}</span></div>
                          <small><bdi className="print-ltr">{courseOf(row)?.CourseCode || "—"} · {row.SCode || "—"}</bdi><bdi className="print-ltr">{placeOfRow(row)}</bdi></small>
                        </article>
                      )) : <p>—</p>}
                    </div>
                  </section>
                );
              })}
            </div>
            <PrintPageMeta page={pageIndex + 1} total={pageCount} college={collegeName} date={issueDate} />
          </section>
        ))}
      </div>
    );
  }

  if (kind === "instructor") {
    /* One person = one id (J1): two instructors sharing a name used to merge into
       one page, and their load into one number. The visible key stays the name. */
    const nameOf = (row: FSchedule) => instructorOf(row)?.AdInstructorName || "بدون أستاذ";
    const groups = groupRows(rows, row => `${Number(row.AdInstructorId) || 0}\u0000${nameOf(row)}`)
      .map(group => ({ ...group, key: nameOf(group.rows[0]) }))
      .sort((a, b) => byArabic(a.key, b.key));
    /* النصاب بمعنى weeklyLoadOf/effectiveCourseHours: ساعات المقرر المعتمدة، والشعبة مرة واحدة في كليتها. */
    const courseHours = new Map([...courseById.values()].map(course => [Number(course.AdCourseId), effectiveCourseHours(course)]));
    const pages = groups.flatMap(group => paginateItems(group.rows, PAGE_ROWS.instructorRows).map(groupRows => ({ group, rows: groupRows })));
    return (
      <div className="print-report print-wide print-query-report print-query-groups-report">
        {pages.length ? pages.map((page, pageIndex) => {
          const instructor = instructorOf(page.group.rows[0]);
          const instructorId = Number(page.group.rows[0]?.AdInstructorId || 0);
          /* التقرير يعلن النصاب المعتمد (ساعات المقررات الفريدة)، لا مجموع دقائق الاتصال؛ صفّا المقرر/شعبته لا يضاعفان الساعات. */
          const load = teachingHoursByInstructor(page.group.rows, courseHours, specialCourseIdsOf(courseById.values())).get(instructorId) || 0;
          const days = new Set(page.group.rows.flatMap(row => dayFlags(row).map(day => day.key))).size;
          return (
            /* ورقة كل أستاذ تُملأ بحجمها هي (printFit): أستاذٌ بمحاضرتين لا يُطبع بخطّ أستاذٍ بسبع. */
            <section className="print-explicit-page" data-print-fit-group={`instructor:${instructorId}:${page.group.key}`} key={`${page.group.key}-${pageIndex}`}>
              <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
              <section className="print-query-group">
                <header>
                  <div><strong>{withVisitingSuffix(page.group.key, visitingIds.has(Number(page.group.rows[0]?.AdInstructorId)))}</strong>{instructor?.AdInstructorCivil ? <small className="print-ltr">{instructor.AdInstructorCivil}</small> : null}</div>
                  <span><b>{page.group.rows.length}</b> {nounFor(page.group.rows.length, AR.appointment)}</span><span><b>{Number.isInteger(load) ? load : num(load)}</b> س نصاب تدريسي</span><span><b>{days}</b> {nounFor(days, AR.day)}</span>
                </header>
                <table>
                  <colgroup><col style={{ width: "38%" }} /><col style={{ width: "10%" }} /><col style={{ width: "20%" }} /><col style={{ width: "19%" }} /><col style={{ width: "13%" }} /></colgroup>
                  <thead><tr><th>المقرر ورمزه</th><th>الشعبة</th><th>الأيام</th><th>الوقت</th><th>القاعة</th></tr></thead>
                  <tbody>{page.rows.map(row => <tr key={row.id}>
                    <td className="print-course-block"><strong>{courseOf(row)?.CourseName || row.AdCourseName || "—"}</strong><span><bdi className="print-ltr">{courseOf(row)?.CourseCode || "—"}</bdi></span></td>
                    <td className="print-ltr">{row.SCode || "—"}{showCollegeOnInstructorRows ? <small dir="rtl" className="print-visiting-place">{collegeById.get(Number(row.AdCollegeId))?.AdCollegeName || "كلية غير مسماة"}</small> : null}</td>
                    <td className="print-days">{dayCell(row)}</td>
                    <td className="print-ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</td>
                    <td className="print-instructor-venue-cell"><div className="print-instructor-venue"><bdi dir="ltr">{placeOfRow(row)}</bdi><CompanionFacilityBadge row={row} compact /></div></td>
                  </tr>)}</tbody>
                </table>
              </section>
              <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
            </section>
          );
        }) : <p className="print-empty">لا توجد بيانات أساتذة ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "courseLoad") {
    const list = instructorCourseLoad(rows, instructorById, courseById, collegeById);
    const pages = paginateItems(list, 9);
    return <div className="print-report print-wide print-query-report print-course-load-report">
      {pages.map((page, index) => <section className="print-explicit-page" key={`course-load-${index}`}>
        <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
        <div className="print-query-summaryline"><span>{countOf(list.length, AR.instructor)}</span></div>
        <table className="print-room-teacher-table print-course-load-table"><thead><tr><th>الأستاذ</th><th>المواقع وعدد المواد</th><th>الإجمالي</th></tr></thead><tbody>{page.map(person => <tr key={person.instructorId}>
          <th>{person.instructorName}{visitingIds.has(person.instructorId) ? " · منتدب" : ""}</th>
          <td>{person.sites.map(site => <span className="print-course-load-site" key={site.collegeId}><strong>{site.siteName}</strong> {countOf(site.courseCount, AR.course)}<small>{site.courses.join(" · ")}</small></span>)}</td>
          <td>{countOf(person.courseCount, AR.course)}<br />{countOf(person.sectionCount, AR.section)}</td>
        </tr>)}</tbody></table>
        <PrintPageMeta page={index + 1} total={pages.length} college={collegeName} date={issueDate} />
      </section>)}
    </div>;
  }

  if (kind === "roomInstructor") {
    const directory = roomInstructorDirectory(rows, instructorById);
    const roomPages = paginateItems(directory.rooms, 12);
    const teacherPages = paginateItems(directory.teachers, 12);
    const total = roomPages.length + teacherPages.length;
    const printList = (entries: Array<{ title: string; subtitle: string; names: string[] }>, title: string, page: number) => (
      <section className="print-explicit-page" data-print-fit-group={`room-instructor:${title}`} key={`${title}-${page}`}>
        <PrintLetterhead title={`القاعات والأساتذة — ${title}`} scope={scopeLine} college={collegeName} footer={false} />
        <div className="print-query-summaryline"><span>{countOf(directory.rooms.length, AR.room)}</span><span>{countOf(directory.teachers.length, AR.instructor)}</span></div>
        <table className="print-room-teacher-table"><thead><tr><th>{title === "حسب القاعة" ? "القاعة" : "الأستاذ"}</th><th>{title === "حسب القاعة" ? "المبنى" : "القاعات والمباني"}</th><th>{title === "حسب القاعة" ? "الأساتذة" : "العدد"}</th></tr></thead>
          <tbody>{entries.map(entry => <tr key={`${entry.title}/${entry.subtitle}`}><th>{entry.title}</th><td>{entry.subtitle}</td><td>{entry.names.join(" · ")}</td></tr>)}</tbody>
        </table>
        <PrintPageMeta page={page} total={total} college={collegeName} date={issueDate} />
      </section>
    );
    return <div className="print-report print-wide print-query-report print-room-teacher-report">
      {roomPages.map((page, index) => printList(page.map(room => ({ title: `قاعة ${room.hall}`, subtitle: `مبنى ${room.building}`, names: [...room.teachers.entries()].sort((a,b) => byArabic(a[1],b[1])).map(([id,name]) => `${name}${visitingIds.has(id) ? " · منتدب" : ""}`) })), "حسب القاعة", index + 1))}
      {teacherPages.map((page, index) => printList(page.map(teacher => ({ title: `${teacher.name}${visitingIds.has(teacher.id) ? " · منتدب" : ""}`, subtitle: [...teacher.rooms.values()].map(room => `${room.building}/${room.hall}`).join(" · "), names: [String(teacher.rooms.size)] })), "حسب الأستاذ", roomPages.length + index + 1))}
    </div>;
  }

  if (kind === "occupancy") {
    /* الورقة بيد شبكة إشغال القاعات نفسها (print-occupancy-table): مربعٌ لكل
       ساعة بدرجة زحامه، والرقم في قرصه، ونسبة اليوم في طرف سطره. والعائلة
       تبدأ بشبكتها الجامعة ثم ورقةٌ لكل كلية، فيُقرأ أين يقع الزحام بين المواقع. */
    const sheets = occupancy
      ? [{ key: "all", label: occupancy.scopeLabel, heat: occupancy.heat }, ...occupancy.sites.map(site => ({ key: `site-${site.collegeId}`, label: site.label, heat: site.heat }))]
          .filter(sheet => sheet.heat.lectures)
      : [];
    return (
      <div className="print-report print-wide print-query-report print-occupancy-heat-report">
        {sheets.length ? sheets.map((sheet, pageIndex) => {
          const heat = sheet.heat;
          return (
            <section className="print-explicit-page" key={sheet.key}>
              <PrintLetterhead title={titles[kind]} scope={`${scopeLine}${scopeLine ? " · " : ""}${sheet.label}`} college={collegeName} footer={false} />
              <div className="print-query-summaryline">
                <span><b>{heat.lectures}</b> {nounFor(heat.lectures, AR.lecture)}</span>
                <span><b>{heat.rooms}</b> {nounFor(heat.rooms, AR.room)}</span>
                <span><b>{heat.rate}</b>% إشغال الأسبوع</span>
                {heat.peak ? <span>الذروة {heat.days[heat.peak.day].label} <bdi dir="ltr">{scheduleClockForDisplay(clock(heat.hours[heat.peak.hour]))}</bdi> · <b>{heat.peak.count}</b> {nounFor(heat.peak.count, AR.lecture)}</span> : null}
              </div>
              <table className="print-occupancy-table print-occupancy-heat">
                <colgroup><col style={{ width: "10%" }} />{heat.hours.map(hour => <col key={hour} />)}<col style={{ width: "8%" }} /></colgroup>
                <thead><tr><th>اليوم</th>{heat.hours.map(hour => <th key={hour} className="print-ltr">{scheduleClockForDisplay(clock(hour))}</th>)}<th>الإشغال</th></tr></thead>
                <tbody>{heat.days.map(day => (
                  <tr key={day.index}>
                    <th>{day.label}</th>
                    {day.cells.map((cell, hourIndex) => (
                      <td key={cell.hour} className={`print-heat print-heat-${cell.level}${heat.peak?.day === day.index && heat.peak?.hour === hourIndex ? " print-heat-peak" : ""}`}>
                        {cell.count ? <span>{cell.count}</span> : null}
                      </td>
                    ))}
                    <td className="print-ltr"><strong>{day.rate}%</strong></td>
                  </tr>
                ))}</tbody>
              </table>
              <p className="print-occupancy-heat-note">
                الرقم في المربع عدد المحاضرات في تلك الساعة · الإشغال ساعاتُ القاعات المشغولة في اليوم من {countOf(heat.rooms, AR.room)} × {countOf(heat.hours.length, AR.hour)} · المربع الداكن أزحم
              </p>
              <PrintPageMeta page={pageIndex + 1} total={sheets.length} college={collegeName} date={issueDate} />
            </section>
          );
        }) : <p className="print-empty">لا محاضرات ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "room") {
    const selectedDayLabel = roomDay === "week" ? "الأسبوع" : DAYS[roomDay]?.label || "";
    const resultByRoom = new Map<string, FSchedule[]>();
    rows.forEach(row => {
      const key = placeOfRow(row);
      if (key === "بلا قاعة") return;
      const bucket = resultByRoom.get(key);
      if (bucket) bucket.push(row); else resultByRoom.set(key, [row]);
    });
    const roomPages = roomLoad?.rooms?.length ? paginateItems(roomLoad.rooms, PAGE_ROWS.roomOccupancy) : [];
    const freeRooms = roomDay !== "week" && roomLoad?.rooms?.length ? roomLoad.rooms.filter((room: any) => room.windows.length) : [];
    const freePages = paginateItems(freeRooms, PAGE_ROWS.roomFree);
    const directory = [...resultByRoom.entries()].sort(([a], [b]) => byRoomLabel(a, b));
    const directoryPages = paginateItems(directory, PAGE_ROWS.roomDirectory);
    const totalPages = roomPages.length + freePages.length + directoryPages.length;
    const scope = `${scopeLine}${scopeLine ? " · " : ""}${selectedDayLabel}`;
    return (
      <div className="print-report print-wide print-query-report print-room-occupancy-report">
        {totalPages ? (
          <>
            {roomPages.map((pageRooms: any[], pageIndex) => (
              <section className="print-explicit-page" data-print-fit-group="room-occupancy" key={`room-occupancy-${pageIndex + 1}`}>
                <PrintLetterhead title={titles[kind]} scope={scope} college={collegeName} footer={false} />
                <div className="print-query-summaryline">
                  <span><b>{roomLoad.rooms.length}</b> {nounFor(roomLoad.rooms.length, AR.room)}</span>
                  <span><b>{roomLoad.totalRate}</b>% متوسط الإشغال</span>
                  <span>المربع الداكن = إشغال أعلى</span>
                </div>
                <table className="print-occupancy-table">
                  <colgroup><col style={{ width: "12%" }} />{roomLoad.slots.map((point: number) => <col key={point} />)}<col style={{ width: "7%" }} /></colgroup>
                  <thead><tr><th>القاعة</th>{roomLoad.slots.map((point: number) => <th key={point} className="print-ltr">{scheduleClockForDisplay(clock(point))}</th>)}<th>الإشغال</th></tr></thead>
                  <tbody>{pageRooms.map((room: any) => <tr key={room.key}>
                    <th className="print-ltr">{room.name}</th>
                    {/* The number lives in its own element so the sheet can give
                        it the badge the screen gives it — this grid is the one
                        readers meet first, and it earns the extra care. */}
                    {room.cells.map((cell: any) => (
                      <td key={cell.point} className={`print-heat print-heat-${Math.min(5, cell.taken)}`}>
                        {cell.taken > 1 ? <span>{cell.taken}</span> : null}
                      </td>
                    ))}
                    <td className="print-ltr"><strong>{room.rate}%</strong></td>
                  </tr>)}</tbody>
                </table>
                <PrintPageMeta page={pageIndex + 1} total={totalPages} college={collegeName} date={issueDate} />
              </section>
            ))}
            {freePages.map((pageRooms: any[], freeIndex) => {
              const pageNumber = roomPages.length + freeIndex + 1;
              return (
                <section className="print-explicit-page" data-print-fit-group="room-free" key={`room-free-${freeIndex + 1}`}>
                  <PrintLetterhead title={`${titles[kind]} — الفترات المتاحة`} scope={scope} college={collegeName} footer={false} />
                  <section className="print-free-windows">
                    <h2>الفترات المتاحة</h2>
                    <div>{pageRooms.map((room: any) => (
                      <article key={room.key}><strong className="print-ltr">{room.name}</strong><span>{room.windows.map((window: any, index: number) => <time className="print-ltr" key={index}>{formatScheduleTimeRange(clock(window.from), clock(window.to))}</time>)}</span></article>
                    ))}</div>
                  </section>
                  <PrintPageMeta page={pageNumber} total={totalPages} college={collegeName} date={issueDate} />
                </section>
              );
            })}
            {directoryPages.map((pageEntries, directoryIndex) => {
              const pageNumber = roomPages.length + freePages.length + directoryIndex + 1;
              return (
                <section className="print-explicit-page" data-print-fit-group="room-directory" key={`room-directory-${directoryIndex + 1}`}>
                  <PrintLetterhead title={`${titles[kind]} — دليل القاعات`} scope={scope} college={collegeName} footer={false} />
                  {/* The directory used to be a field of small boxes in four
                      columns: on paper it read as scattered fragments rather
                      than a list you could run your eye down. It is the same
                      three facts, set as a proper table in the same hand as
                      the grid on the opening page — one room to a line, its
                      count and its weekly hours in their own columns. */}
                  <section className="print-room-directory">
                    <h2>مواعيد القاعات في نطاق الاستعلام</h2>
                    <table className="print-room-directory-table">
                      <thead>
                        <tr><th>القاعة</th><th>المواعيد</th><th>الساعات أسبوعياً</th><th>الأيام المشغولة</th></tr>
                      </thead>
                      <tbody>
                        {pageEntries.map(([room, roomRows]) => {
                          const hours = Math.round(roomRows.reduce((t, row) => t + duration(row) * Math.max(1, dayFlags(row).length), 0) / 60);
                          const days = new Set<string>();
                          roomRows.forEach(row => dayFlags(row).forEach(day => days.add(day.flag)));
                          return (
                            <tr key={room}>
                              <th className="print-ltr">{room}</th>
                              <td>{roomRows.length}</td>
                              <td>{hours}</td>
                              <td>{days.size}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </section>
                  <PrintPageMeta page={pageNumber} total={totalPages} college={collegeName} date={issueDate} />
                </section>
              );
            })}
          </>
        ) : <p className="print-empty">لا توجد بيانات إشغال للقاعات ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "matrix") {
    const pages = matrix?.lines?.length ? paginateItems(matrix.lines, PAGE_ROWS.matrixLines) : [];
    return (
      <div className="print-report print-wide print-query-report print-query-matrix-report">
        {pages.length ? pages.map((pageLines: any[], pageIndex) => (
          <section className="print-explicit-page" key={`matrix-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <table className="print-matrix-new">
              <colgroup><col style={{ width: "8%" }} /><col style={{ width: "11%" }} />{matrix.columns.map((point: number) => <col key={point} />)}</colgroup>
              <thead><tr><th>القاعة</th><th>الأيام</th>{matrix.columns.map((point: number) => <th key={point} className="print-ltr">{scheduleClockForDisplay(clock(point))}<small>{scheduleClockForDisplay(clock(point + 60))}</small></th>)}</tr></thead>
              <tbody>{pageLines.map((line: any) => <tr key={line.id}>
                <th><strong>{line.room.hall || "—"}</strong><small>{line.room.building}</small></th>
                <td>{line.group.label}</td>
                {line.cells.map((cell: any) => <td key={cell.point} className={cell.rows.length ? "taken" : ""}>{cell.rows.map((row: FSchedule) => <span className="print-matrix-slot" key={row.id}><b>{courseOf(row)?.CourseName || row.AdCourseName || "—"}</b><em>{instructorPrintName(row)}</em><i className="print-ltr">{courseOf(row)?.CourseCode || "—"} · {row.SCode || "—"}</i></span>)}</td>)}
              </tr>)}</tbody>
            </table>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا توجد قاعات × أوقات ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "morning") {
    /* ورقةٌ واحدة بأصناف الطباعة القائمة (الترويسة وجدول الاستعلام): سطورُ الموجز ثم آخر الحركات. */
    return (
      <div className="print-report print-wide print-query-report print-morning-report">
        <section className="print-explicit-page">
          <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
          {morning ? (
            <>
              <ul className="print-morning-lines">{morning.lines.map((line, index) => <li key={index} data-tone={line.tone}>{line.text}</li>)}</ul>
              {morning.moves.length ? (
                <table>
                  <thead><tr><th>الوقت</th><th>من</th><th>الحركة</th><th>الموعد</th></tr></thead>
                  <tbody>{morning.moves.map((move, index) => (
                    <tr key={`${move.at}-${index}`}><td className="print-ltr">{new Date(move.at).toLocaleString("ar-KW-u-nu-latn", { timeZone: "Asia/Kuwait", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}</td><td>{move.who}</td><td>{move.what}</td><td>{move.target}</td></tr>
                  ))}</tbody>
                </table>
              ) : null}
            </>
          ) : <p className="print-empty">افتح موجز الصباح أولاً ثم اطبعه.</p>}
          <PrintPageMeta page={1} total={1} college={collegeName} date={issueDate} />
        </section>
      </div>
    );
  }

  if (kind === "time") {
    const groups = groupRows(rows, row => row.fstarttime).sort((a, b) => a.key.localeCompare(b.key));
    const maxCount = Math.max(1, ...groups.map(group => group.rows.length));
    const pages = paginateItems(groups, PAGE_ROWS.timeGroups);
    return (
      <div className="print-report print-wide print-query-report print-time-report">
        {pages.length ? pages.map((pageGroups, pageIndex) => (
          <section className="print-explicit-page" key={`time-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <div className="print-time-list">{pageGroups.map(group => {
              const rooms = [...new Set(group.rows.map(row => placeOfRow(row)).filter(room => room !== "بلا قاعة"))];
              return <article key={group.key}>
                <time className="print-ltr">{group.key}</time>
                <i><b style={{ width: `${Math.round((group.rows.length / maxCount) * 100)}%` }} /></i>
                <strong>{group.rows.length}</strong>
                <div>{rooms.slice(0, 12).map(room => <span className="print-ltr" key={room}>{room}</span>)}</div>
              </article>;
            })}</div>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا توجد أوقات ضمن النطاق المحدد.</p>}
      </div>
    );
  }

  if (kind === "visiting") {
    const visitingCampuses = compactCampusLabels(visitingScopeSites || []);
    const teachingRows = visitingRows || rows.filter(row => visitingIds.has(Number(row.AdInstructorId)));
    const groups = groupRows(teachingRows, row => instructorOf(row)?.AdInstructorName || "منتدب");
    const pages = groups.flatMap(group => paginateItems(group.rows, PAGE_ROWS.visitingRows).map(groupRows => ({ group, rows: groupRows })));
    return (
      <div className="print-report print-wide print-query-report print-query-groups-report print-visiting-report">
        {pages.length ? pages.map((page, pageIndex) => {
          const instructor = instructorOf(page.group.rows[0]);
          /* الملخص من صفوف الأستاذ كلها وبحساب الشاشة نفسه: شعبٌ فريدة وساعات أسبوعية. */
          const summary = summarizeVisitingTeaching(page.group.rows, [Number(page.group.rows[0]?.AdInstructorId)])[0];
          const load = summary?.weeklyMinutes || 0;
          const days = new Set(page.group.rows.flatMap(row => dayFlags(row).map(day => day.key))).size;
          return (
            <section className="print-explicit-page" data-print-fit-group={`visiting:${page.group.key}`} key={`visiting-${page.group.key}-${pageIndex}`}>
              <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
              <section className="print-query-group">
                <header>
                  <div>
                    <strong>{withVisitingSuffix(page.group.key, true)}</strong>
                    {instructor?.AdInstructorCivil ? <small className="print-ltr">{instructor.AdInstructorCivil}</small> : null}
                  </div>
                  <span><b>{countOf(summary?.sections || 0, AR.section)} · {countOf(weeklyHours(load), AR.hour)} أسبوعياً</b></span>
                  <span><b>{days}</b> {nounFor(days, AR.day)}</span>
                  {/* المواقع سطرٌ مستقل تحت الاسم، وسومٌ قصيرة: الجملة الطويلة كانت تضغط الاسم كلمةً في كل سطر. */}
                  {visitingCampuses.chips.length ? <span className="print-visiting-scope print-visiting-campuses">
                    القسم في{visitingCampuses.base ? <> {visitingCampuses.base}</> : null}:
                    {visitingCampuses.chips.map(chip => <i key={chip}>{chip}</i>)}
                  </span> : visitingScopeNote ? <span className="print-visiting-scope print-visiting-campuses">{visitingScopeNote}</span> : null}
                </header>
                <table>
                  <colgroup><col style={{ width: "38%" }} /><col style={{ width: "20%" }} /><col style={{ width: "19%" }} /><col style={{ width: "13%" }} /><col style={{ width: "10%" }} /></colgroup>
                  <thead><tr><th>المقرر</th><th>الأيام</th><th>الوقت</th><th>القاعة</th><th>الشعبة</th></tr></thead>
                  <tbody>{page.rows.map(row => <tr key={row.id}>
                    <td className="print-course-block"><strong>{courseOf(row)?.CourseName || row.AdCourseName || "—"}</strong><span><bdi className="print-ltr">{courseOf(row)?.CourseCode || "—"}</bdi></span></td>
                    <td className="print-days">{dayCell(row)}</td>
                    <td className="print-ltr">{formatScheduleTimeRange(row.fstarttime, row.fendtime)}</td>
                    <td className="print-ltr">{placeOfRow(row)}</td>
                    <td className="print-ltr">{row.SCode || "—"}{visitingPlace && visitingRows ? <small className="print-visiting-place"> {visitingPlace(row.AdCollegeId, row.AdSectionId)}</small> : null}</td>
                  </tr>)}</tbody>
                </table>
              </section>
              <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
            </section>
          );
        }) : <p className="print-empty">لا يوجد منتدبون مسجلون في هذا الفصل.</p>}
      </div>
    );
  }

  if (kind === "visitingHistory") {
    /* الورقة والشاشة تقرآن النموذج نفسه: سنة أكاديمية = عمود، وداخله الفصول.
       عشر سنوات على الورقة الواحدة، وما زاد ينتقل إلى ورقة تالية تُعاد فيها
       أعمدة الهوية والمجاميع — أفضل من تصغير الخط حتى لا يُقرأ. */
    const model = buildVisitingHistoryModel(visitingHistory, 0);
    const sortedPeople = model.people;
    const historyYears = model.years;

    const peoplePages = sortedPeople.length ? paginateItems(sortedPeople, PAGE_ROWS.visitingHistoryRows) : [];
    const yearPages = historyYears.length ? paginateItems(historyYears, 10) : [[] as VisitingHistoryYear[]];
    const pages = peoplePages.flatMap((pagePeople, peoplePageIndex) =>
      yearPages.map((pageYears, yearPageIndex) => ({ pagePeople, pageYears, peoplePageIndex, yearPageIndex }))
    );

    return (
      <div className="print-report print-wide print-query-report print-visiting-history-report">
        {pages.length ? pages.map((page, pageIndex) => (
          <section className="print-explicit-page print-visiting-history-page" key={`visiting-history-page-${page.peoplePageIndex + 1}-${page.yearPageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <div className="print-query-summaryline print-history-summaryline">
              <span><b>{sortedPeople.length}</b> {nounFor(sortedPeople.length, AR.visitor)} فعلاً</span>
              <span><b>{model.totals.years}</b> {nounFor(model.totals.years, AR.academicYear)}</span>
              {yearPages.length > 1 ? <span>نطاق السنوات <b>{page.yearPageIndex + 1}</b> من <b>{yearPages.length}</b></span> : null}
              <span className="print-history-legend">داخل كل سنة: <b>الأول</b> ثم <b>الثاني</b> · الرقم = عدد الشعب · «إجمالي القسم» للفترة كلها بفصول وشعب فريدة</span>
              {model.totals.personTerms !== model.totals.terms || model.totals.assignedSections !== model.totals.sections ? <span>مجموع صفوف المنتدبين: <b>{countOf(model.totals.personTerms, AR.term)}</b> · <b>{countOf(model.totals.assignedSections, AR.section)}</b> مسندة</span> : null}
              {visitingHistory?.complete === false ? <span><b>غير مكتمل</b>: لا صلاحية على بعض كليات القسم</span> : null}
            </div>
            <table className="print-history-matrix">
              <colgroup>
                <col className="print-history-col-person" />
                <col className="print-history-col-terms" />
                <col className="print-history-col-sections" />
                {page.pageYears.map(year => <col key={`col-${year.key}`} className="print-history-col-year" />)}
              </colgroup>
              <thead>
                <tr>
                  <th className="print-history-head-person">المنتدب</th>
                  <th className="print-history-head-total">فصول<br />الانتداب</th>
                  <th className="print-history-head-total">إجمالي<br />الشعب</th>
                  {page.pageYears.map(year => (
                    <th key={year.key} className="print-history-year-head">
                      <bdi dir="ltr">{year.label}</bdi>
                      <span className="print-history-year-slots" style={{ gridTemplateColumns: `repeat(${year.slots.length}, minmax(0, 1fr))` }}>
                        {year.slots.map(slot => <small key={`${year.key}-${slot.key}`}>{slot.label}</small>)}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.pagePeople.map(person => {
                  const byTerm = new Map<number, VisitingHistoryPerson["terms"][number]>(person.terms.map(term => [Number(term.termId), term]));
                  return (
                    <tr key={person.instructorId}>
                      <td className="print-history-person-cell">
                        <strong>{withVisitingSuffix(person.name, true)}</strong>
                        {person.civil ? <small className="print-ltr">{person.civil}</small> : null}
                        {person.listedNow === false ? <small className="visiting-history-left">لم يعد في دليل القسم</small> : null}
                      </td>
                      <td className="print-history-total-cell"><strong>{person.times}</strong><small>{nounFor(person.times, AR.term)}</small></td>
                      <td className="print-history-total-cell is-sections"><strong>{person.sections}</strong><small>{nounFor(person.sections, AR.section)}</small></td>
                      {page.pageYears.map(year => (
                        <td key={`${person.instructorId}-${year.key}`} className="print-history-year-cell">
                          <span className="print-history-term-slots" style={{ gridTemplateColumns: `repeat(${year.slots.length}, minmax(0, 1fr))` }}>
                            {year.slots.map(slot => {
                              const cell = slot.term ? byTerm.get(Number(slot.term.termId)) : undefined;
                              const sections = Number(cell?.sections || 0);
                              const level = visitingHeatLevel(sections);
                              return (
                                <i key={`${person.instructorId}-${year.key}-${slot.key}`} className={`print-history-term-slot ${level ? `level-${level}` : "is-empty"}`}>
                                  {sections || ""}
                                </i>
                              );
                            })}
                          </span>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="print-history-person-cell"><strong>إجمالي القسم</strong><small>فصول وشعب فريدة</small></td>
                  <td className="print-history-total-cell"><strong>{model.totals.terms}</strong><small>{nounFor(model.totals.terms, AR.term)}</small></td>
                  <td className="print-history-total-cell is-sections"><strong>{model.totals.sections}</strong><small>{nounFor(model.totals.sections, AR.section)}</small></td>
                  {page.pageYears.map(year => (
                    <td key={`total-${year.key}`} className="print-history-year-cell is-total">
                      <strong>{year.sections}</strong><small>{countOf(year.people, AR.visitor)}</small>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا يوجد تاريخ فعلي للمنتدبين.</p>}
      </div>
    );
  }

  if (kind === "fairness") {
    /* ورقة العدالة عمودية: أحد عشر صفاً في الصفحة (PAGE_ROWS.fairnessRows) تتسع
       مع الترويسة وكتلة المؤشر وتذييل الصفحة وحدةً لا تنقسم؛ فـ39 أستاذاً أربع
       صفحات (11/11/11/6) بلا تذييل يتيم ولا ورقة فارغة. */
    const pages = fairness?.rows?.length ? paginateItems(fairness.rows, PAGE_ROWS.fairnessRows) : [];
    return (
      <div className="print-report print-wide print-query-report print-fairness-new">
        {pages.length ? pages.map((pageRows: any[], pageIndex) => (
          <section className="print-explicit-page" key={`fairness-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={scopeLine} college={collegeName} footer={false} />
            <section className="print-fairness-hero">
              <div><strong>{fairness.score}</strong><span>/ 100</span><small>مؤشر العدالة</small></div>
              <dl><div><dt>متوسط النصاب (ساعات معتمدة)</dt><dd>{Math.round(fairness.average * 10) / 10}</dd></div><div><dt>الفارق (ساعات معتمدة)</dt><dd>{fairness.spread}</dd></div><div><dt>الأساتذة</dt><dd>{fairness.rows.length}</dd></div></dl>
            </section>
            <div className="print-fairness-rows">
              {pageRows.map((row: any) => <div key={row.id}>
                <span>{withVisitingSuffix(row.name, visitingIds.has(Number(row.id)))}</span>
                <i><b style={{ width: `${Math.max(4, Math.round((row.load / Math.max(1, fairness.rows[0].load)) * 100))}%` }} /></i>
                <em>{row.hours} س.م</em>
                <small className="print-ltr">{row.delta > 0 ? "+" : ""}{Math.round(row.delta * 10) / 10}</small>
              </div>)}
            </div>
            {pageIndex === pages.length - 1 ? <div className="print-signatures"><div><span>منسق الجدول</span><i /></div><div><span>رئيس القسم العلمي</span><i /></div></div> : null}
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا توجد بيانات كافية لحساب العدالة.</p>}
      </div>
    );
  }

  if (kind === "balance") {
    /* نشرة المجلس (N14): تُطبع في أي وقت — ولو قبل أول اعتماد — وبعمود الاعتماد
       والموعد، وبأقسام النطاق التي لم تبدأ. فهي ما يُعرض على المجلس. */
    const approvals = balanceApprovals || undefined;
    const departments = mergeBalanceDepartments(balance?.departments || [], approvals);
    const pages = departments.length ? paginateItems(departments, PAGE_ROWS.balanceRows) : [];
    const stateOf = (item: any) => approvals?.get(Number(item.sectionId));
    return (
      <div className="print-report print-wide print-query-report print-balance-report">
        {pages.length ? pages.map((pageDepartments: any[], pageIndex) => (
          <section className="print-explicit-page" key={`balance-page-${pageIndex + 1}`}>
            <PrintLetterhead title={titles[kind]} scope={`${balance?.termName || termName || scopeLine} · صادرة في ${issueDate}`} college={collegeName} footer={false} />
            <div className="print-query-summaryline"><span>{countOf(departments.length, AR.department)}</span><span>{countOf(Number(balance?.totals?.rows || 0), AR.appointment)}</span><span>{countOf(Number(balance?.totals?.conflicts || 0), AR.blocker)}</span></div>
            <table>
              <thead><tr><th>القسم العلمي</th>{approvals ? <><th>الاعتماد</th><th>الموعد</th></> : null}<th>المواعيد</th><th>الأساتذة</th><th>القاعات</th><th>صباحي</th><th>العدالة</th><th>الجودة</th><th>موانع</th></tr></thead>
              <tbody>{pageDepartments.map((item: any) => {
                const state = stateOf(item);
                return <tr key={item.sectionId}>
                <td className="print-wrap"><strong>{item.sectionName}</strong><small>{item.collegeName}</small></td>
                {approvals ? <>
                  <td>{state ? (state.late ? "متأخّر عن الموعد" : balanceStatusLabel(state.status)) : "قيد الإعداد"}</td>
                  <td>{state?.deadline ? `${formatBalanceDate(state.deadline)}${typeof state.daysLeft === "number" && state.daysLeft >= 0 ? ` (بقي ${countOf(state.daysLeft, AR.day, "اليوم")})` : ""}` : "—"}</td>
                </> : null}
                <td>{item.rows}</td><td>{item.empty ? "—" : item.instructors}</td><td>{item.empty ? "—" : item.rooms}</td><td>{item.empty ? "—" : `${item.morningPct}%`}</td><td>{item.empty ? "—" : item.fairness}</td><td>{item.empty ? "—" : item.quality}</td><td>{item.conflicts || "—"}</td>
              </tr>;
              })}</tbody>
            </table>
            <PrintPageMeta page={pageIndex + 1} total={pages.length} college={collegeName} date={issueDate} />
          </section>
        )) : <p className="print-empty">لا توجد بيانات ميزان أقسام لهذا الفصل.</p>}
      </div>
    );
  }

  return null;
}
