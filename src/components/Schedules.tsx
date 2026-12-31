import PatternLibraryButton from "./PatternLibraryButton";
import WeekHeat from "./WeekHeat";
import { RoomsNowLine, RoomsRoomBoundary, RoomsTrackGrid, buildRoomsSlotGeo, objectId, type RoomsNowSource, type RoomsSlotHandlers } from "./RoomsBoard";
import RoomsExplorer, { needLabel, rowsOfRoom } from "./RoomsExplorer";
import RoomsBoardBar from "./RoomsBoardBar";
import { safeStorage } from "../utils/safeStorage";
import { parseRoomQuery } from "../utils/roomQuery";
import RoomsInfoBar from "./RoomsInfoBar";
import { occupancyPercent, type RxBuilding, type RxRoom } from "../utils/roomsExplorerModel";
import { roomFactsByKey, roomMatchesNeed, type RoomFacts } from "../utils/roomFacts";
import { WHY_META, whyNotCell } from "../utils/whyNot";
import WipeScheduleButton from "./WipeScheduleButton";
import { PATTERN_LIBRARY_CSS } from "../utils/patternLibraryView";
import { arabicMatchKey } from "../utils/arabicText";
import { trapFocusRef } from "../hooks/useFocusTrap";
import { buildBusyIndex, indexedBlockers } from "./SchedulePhysics/blockerIndex";
import TermSelect from "./TermSelect";
import React, { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { isPhoneDevice } from "../utils/workspaceSize";
import { isReadOnlyRole, roleDefinition } from "../utils/academicRoles";
import RowHistory from "./RowHistory";
import TrailStamp from "./trail/TrailStamp";
import { TimeField } from "./TimeField";
import {
  Activity,
  BookOpen,
  Check,
  UserRound,
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  BrainCircuit,
  Building2,
  CalendarDays,
  CircleAlert,
  ClipboardCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Edit2,
  Expand,
  Eye,
  GraduationCap,
  List as ListIcon,
  Move,
  EyeOff,
  Focus,
  GripVertical,
  History,
  History as PreviousValueIcon,
  HelpCircle,
  Inbox,
  Timer,
  Hourglass,
  CopyPlus,
  Lock,
  Layers,
  Palette,
  Printer,
  Undo2,
  Upload,
  CornerUpRight,
  ListChecks,
  ChevronDown,
  LayoutList,
  Lightbulb,
  MapPin,
  Contrast,
  MessageSquareText,
  Plus,
  Radio,
  ShieldAlert,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  DoorOpen,
  UsersRound,
  CalendarSearch,
  Replace,
  WandSparkles,
  X,
  Loader2,
  Magnet,
  ArrowUp,
  ArrowDown,
  FlaskConical,
  Ruler,
  Box,
} from "lucide-react";
import HallPulseLazy, { type HallPulseMove } from "./hallPulse/HallPulseLazy";
import BuildingExplorerLazy, { type ExplorerFocus } from "./hallPulse/BuildingExplorerLazy";
import { whatIfGuard } from "../utils/pulseWhatIf";
import { fingerprintFocusHref, openInApp, takePulseFocus, type PulseFocus } from "../utils/pulseLink";
import { DnaCount, DnaStatusHeader } from "./dna";
import RegistrarCheckNote, { undoRowIds } from "./RegistrarCheckNote";
import CourseRoomTypeBadge from "./CourseRoomTypeBadge";
import CompanionFacilityBadge from "./CompanionFacilityBadge";
import RoomSuggestionCards, { SuggestionEmpty, type ReplaceableSection } from "./RoomSuggestionCards";
import RoomSwapCard, { RoomSwapConfirmBody } from "./RoomSwapCard";
import { roomSwapBody, useRoomSwaps } from "./useRoomSwaps";
import type { RoomSwap } from "../utils/appointmentRoomSwap";
import AppointmentChecksPanel from "./AppointmentChecksPanel";
import ConflictTimeline, { DurationBar } from "./ConflictTimeline";
import { ChainSolveButton, chainFindable } from "./ChainSolveSheet";
import { chainOffered, type ChainSolveInput } from "../utils/chainSolve";
import { lectureSegments } from "../utils/lectureSegments";
import { travelSavedCard } from "../utils/saveTravel";
import ColleagueHoldNotice, { ColleaguePresenceChip } from "./ColleagueHoldNotice";
import { holdDraftFromForm, useScheduleHolds } from "../utils/scheduleHolds";
import { usePrintMounted } from "../utils/usePrintMounted";
import { createEntryMeter, sendEntryMeasure, type EntryMeter, type HelperName } from "../utils/appointmentMeasure";
import { useCourseReach } from "./CourseReach";
import { reachLocked, reachNote, shortCourseCode } from "../utils/courseReach";
import { byCourseNumber } from "../utils/sheetMembership";
import TeacherWeekPeek from "./TeacherWeekPeek";
import { forgetScheduleReads } from "../utils/scheduleReadFreshness";
import { useApptCompact } from "../utils/apptCompact";
import TeacherMiniWeek, { MiniWeekToggle, forgetMiniWeekRows, useMiniWeekEnabled, useWiderWeek, type MiniPick } from "./TeacherMiniWeek";
import LectureStickChips from "./LectureStickChips";
import { isFacultyPlaceholder } from "../utils/placeholderInstructor";
import RegulationPatternChips, { useAutofillFlash } from "./RegulationPatternChips";
import SpecialSectionBuilder, { type SpecialCheck, type SpecialMeeting } from "./SpecialSectionBuilder";
import { LabToggle } from "./LabToggle";
import { PracticalMark } from "./PracticalMark";
import { canBecomeLab, isPracticalRow, isSpecialNature, specialShapeSummary } from "../utils/specialNature";
import { appointmentSaveGaps, appointmentVerdict, missingAppointmentFields, type VerdictCheck } from "../utils/appointmentVerdict";
import { bestRegulationChoice, completeRegulation, completeSectionEnd, endIsDeliberate, patternLengthIssue, pickDay, sameScheduleShape, regulationChoiceFor, regulationChoicesForDay, regulationEnd, regulationFit, regulationHours, usualRegulationChoice, wheelLengths, daysOfRow, type RegulationChoice } from "../utils/appointmentRegulation";
import { fetchAlternatives, fetchSuggestions, forgetSuggestions, suggestionBody, type SuggestionReply } from "../utils/suggestionClient";
import { spellingTwinsOf } from "../utils/courseSpellingTwins";
import {
  Badge,
  EmptyState,
  Field,
  FormActions,
  GhostButton,
  IconAction,
  MetaPill,
  MicroLoader,
  Notice,
  PageTitle,
  PrimaryButton,
  PrintLetterhead,
  PrintPortal,
  SecondaryButton,
  Segmented,
  StatCard,
  Surface,
  visualConfirm,
} from "./ui";
import {
  AdCollege,
  AdCourse,
  AdInstructor,
  AdSection,
  AdTerm,
  FSchedule,
} from "../types";
import LivingScheduleLayer from "./LivingScheduleLayer";
import { openIntelligenceCard, peekScheduleEditHandoff, takeScheduleEditHandoff } from "../utils/intelligenceLink";
import HallBarterBoard, { type HallBarterReservationView } from "./HallBarterBoard";
import TeachingLoadNotice from "./TeachingLoadNotice";
import { loadNisabOf } from "../utils/teachingLoad";
import ApprovalBar from "./ApprovalBar";
import LocationPicker from "./LocationPicker";
import CompanionFacilityPicker from "./CompanionFacilityPicker";
import DaySubstitute from "./DaySubstitute";
import MeetingSlots from "./MeetingSlots";
import ScheduleExperienceLayer, {
  useScheduleExperience,
} from "./ScheduleExperienceLayer";
import SchedulePhysicsLayer from "./SchedulePhysics/SchedulePhysicsLayer";
import useSchedulePhysics from "./SchedulePhysics/useSchedulePhysics";
import {
  buildDecision,
  buildMoveCandidate,
  isSamePlacement,
  relatedness,
} from "./SchedulePhysics/physics";
import type {
  SchedulePhysicsDecision,
  SchedulePhysicsDropRequest,
  SchedulePhysicsTarget,
} from "./SchedulePhysics/types";
import {
  blankSchedule as blank,
  scheduleArabicDays as arabicDays,
  scheduleDays as days,
  scheduleFriendlyError as friendlyError,
  scheduleMinutes as mins,
  scheduleTimeFromMinutes as timeFromMins,
  type DayKey,
} from "./scheduleWorkspace";
import { coerceScopeValues, describeScopeSelection, resolveScopeSelection, singleDepartmentOf } from "../utils/scopeContext";
import { hidesCollege, hidesSection, scopeShape } from "../utils/scopeShape";
import { useScopedTerms } from "./useScopedTerms";
import { readSharedScope, resolveSharedScope, useSharedScope, writeSharedScope, type SharedScope } from "../utils/sharedScope";
import { runVisualTransition } from "../utils/visualTransition";
import { byArabic, byRoom, byRoomLabel, byRoomPart, sortByName } from "../utils/sorting";
import { compareCourseSection } from "../utils/scheduleOrder";
import { showPwaPrintHelp } from "../utils/pwaPrintHelp";
import { isTermClosed, previousYearSameTermName, sameTermName, sortTermsNewest, currentTermId, termIsArchive } from "../utils/termSequence";
import ScheduleReview from "./ScheduleReview";
import InstructorPicker from "./InstructorPicker";
import { VacantAssign, type SeatVerdict } from "./InstructorSeats";
import AppointmentQuickSwap from "./AppointmentQuickSwap";
import DuoBookEmpty, { type DuoBookRow } from "./DuoBook";
import CampusChip from "./CampusChip";
import { campusOf } from "../utils/campus";
import { quickSwapAfter, quickSwapMine, quickSwapSources, type QuickSwapSource } from "../utils/appointmentQuickSwap";
import SameSlotHint from "./SameSlotHint";
import EnrollmentLine from "./EnrollmentLine";
import { conflictSkipIds, sectionCodeKey } from "../utils/sameSlot";
import QuickCreatePopover, { type QuickDraft, type QuickSeed } from "./QuickCreatePopover";
import { nextCourseSectionCode } from "../utils/nextCourseSectionCode";
import { awaitingRegistrarNumber, mergeLedgers, mergeLedgersFromRows, type SectionNumberLedger } from "../utils/registrarNumbering";
import { TimeCounterPopover } from "./TimeCounter";
import CommandPalette, { type ScheduleCommand } from "./CommandPalette";
import OneLinePreview from "./OneLinePreview";
import { offerOneLine, oneLineCreateSeed, oneLinePlace, parseOneLineAppointment, type OneLineReading } from "../utils/oneLineAppointment";
import ScheduleViewsMenu, { SaveViewDialog } from "./ScheduleViewsMenu";
import {
  createLocalViewsStore,
  describeStaleScope,
  sameView,
  type ScheduleSavedView,
  type ScheduleViewDraft,
} from "../utils/scheduleViews";
import ScheduleTransfer, { type ScheduleToolTab } from "./ScheduleTransfer";
import SearchableSelect from "./SearchableSelect";
import { courseOptionBadge, usePlanBadges } from "../utils/planBadges";
import CourseTags from "./CourseTags";
import type { GapItem as SectionGapItem } from "../utils/sectionGap";
import VisitingBadge, { withVisitingSuffix } from "./VisitingBadge";
import PersonChips from "./PersonChips";
import { useTrainees } from "../utils/trainees";
import { weeklyLoadOf } from "../utils/instructorRequestVerdict";
import { useVisitingLookup } from "../hooks/useVisitingLookup";
import { usePageAwake } from "../utils/pageAwake";
import { onLiveSignal, onLiveState, setLiveScope, type LiveState } from "../utils/livePulse";
import { adviseDayPattern, daysApprovedForHours, ladderStartsForDays, DECISION_1913_LABEL, expectedMinutesForDay, isDecision1912Finding, reviewSchedule, type DayKey as RegDayKey } from "../utils/scheduleRegulations";
import { LadderStartHint } from "./LadderStartHint";
import { fastConflictScan, findConflicts, isBlockingConflict } from "../utils/scheduleIntelligence";
import { askRequestHold, type RequestHold } from "./RequestHoldSheet";
import type { RegulationExceptionIssue } from "../utils/regulationException";
import { askRegulationException, REGULATION_EXCEPTION_DECLINED, regulationIssuesOf, withRegulationException } from "./RegulationExceptionSheet";
import { rowClashReasons } from "../utils/scheduleBlockers";
import { placeholderInstructorIds } from "../utils/instructorIdentity";
import { fitsCoursePattern, teacherHeader, teacherRows } from "../utils/teacherMiniWeek";
import { applyWithOverwriteConfirm } from "../utils/scopeOverwrite";
import { historicalLocationNeedsReview, normalizeLocationToken, roomDisplay, roomIdentityKey } from "../utils/locationRegistry";
import { findRepairChain, type RepairChain } from "../utils/repairChain";
import type { CourseNature } from "../utils/courseNature";
import { courseLabel, instructorLabel } from "../utils/courseLabel";
import { AR, countOf, nounFor, oblique } from "../utils/arabicCount";
import { handoffNotice, takeHandoff, type RequestHandoff } from "../utils/requestHandoff";
import { changeFormPatch, openRowNotice, takeOpenRow, type RequestedChange } from "../utils/requestOpenRow";
import { sectionRequestNotice, takeSectionRequestHandoff, type SectionRequestHandoff } from "../utils/sectionRequestHandoff";
import { ACTUAL_DEMAND_HANDOFF_EVENT, actualDemandNotice, FOCUS_COURSE_EVENT, graduateImpactNote, takeActualDemandHandoff, takeFocusedCourse } from "../utils/actualDemandHandoff";
import { freshSectionOf, parseHoursIssue } from "../utils/hoursIssue";
import ChainSolveSheet from "./ChainSolveSheet";
import WeekLayerTools from "./WeekLayerTools";
import { TogetherSaveNote, useTogetherAlerts } from "./OpeningSets";
import { togetherSaveNote } from "../utils/openingSets";
import StudentPulse, { FitImpact, saveImpactOf, type BestTime, type SaveImpact } from "./StudentPulse";
import type { StudentFit } from "../utils/studentFit";
import { createPresenceClient, createPresencePainter, presenceHue, type PresencePeer } from "./schedulePresence";
import { claimWarmStart, scheduleWorkspaceUrl, warmStart } from "../utils/warmStart";
import { historicalDurationMinutes, pickHistoricalDayModel, type HistoricalTimeModel } from "../utils/advancedIntelligence";
import { setTelemetryScope, telemetryApi, telemetryBreadcrumb, telemetryError, telemetryGuide, telemetryOffline, telemetryTiming } from "../utils/clientTelemetry";
import { canQueueScheduleMutation, discardParkedMutation, enqueueScheduleMutation, flushOfflineScheduleQueue, offlineQueueCount, parkedMutations, queuedPseudoResponse, retryParkedMutation, setOfflineQueueOwner, subscribeOfflineQueue, subscribeParkedMutations, type ParkedMutation } from "../utils/offlineScheduleQueue";
import { GUIDE_ACTIONS, allAllowedGuideFeatures, canRunGuideAction, featureById, loadGuideProfile, masteryScore, recordFeatureEvent, evaluateGuideFriction, classifyGuideReason, ensureGuideJourney, advanceGuideJourney, completeGuideJourney, failGuideJourney, type GuideCommand } from "../guide/smartGuide";
/* The same six hues the stylesheet paints from, so a chip and the ring it
   refers to are the same colour. Red is absent on purpose: it belongs to
   conflicts, and a colleague is not one. */
const PRESENCE_HUES = [200, 262, 38, 96, 288, 178];
/* Rooms are read as an address, not as a word: building first, hall second,
   and each compared by its number — «7/31» before «8/22», «9» before «10». */
const byRoomIdentity = (a: { building?: string; hall?: string; label?: string }, b: { building?: string; hall?: string; label?: string }) =>
  byRoom(a.building || a.label || "", a.hall || "", b.building || b.label || "", b.hall || "") ||
  byRoomLabel(a.label || "", b.label || "");
import { buildWeekDensityPlan, courseHue, dayLoad as computeDayLoad, firstLast, patternForDay, peakConcurrency, pickLive, readableWeekDayWidth, readableWeekStripHourWidth, shouldUseWeekStrips } from "../utils/weekVisual";
import {
  formatScheduleTimeRange,
  scheduleClockForDisplay,
  SCHEDULE_DAY_END, SCHEDULE_DAY_LAST_MINUTE,
  SCHEDULE_DAY_END_TIME,
  SCHEDULE_CLOCK_END,
  SCHEDULE_CLOCK_END_TIME,
  SCHEDULE_DAY_START,
  SCHEDULE_DAY_START_TIME,
  SCHEDULE_SLOT_MINUTES,
  scheduleDayWindowMinutes,
  departmentHoursNote,
  withinUniversityDay,
} from "../utils/scheduleTime";
export type ScheduleMode = "schedule" | "copy";
interface Props {
  mode: ScheduleMode;
  user: any;
  scopes?: any[];
  permissions?: number[];
  /** مرحلة التوقيع التي يملكها صاحب الحساب في دورة الاعتماد، إن ملك واحدة. */
  signatureStage?: "committee" | "head" | null;
  canSign?: boolean;
  /**
   * هل صفةُ اللجنة مكتوبةٌ في الحساب؟
   *
   * `signatureStage` تسقط إلى «لجنة» حين لا تُعرف الصفة، والخادمُ لا يقبل ذلك
   * في تجميد الفصل المنتهي. فلو بُني الشريطُ عليها لَمَا رآه صاحبُ حسابٍ بلا
   * صفة — ثم يُردّ عند الحفظ بلا أن يفهم لماذا.
   */
  committeeEligible?: boolean;
  onNavigate?: (view:string) => void;
  /** يفتح «الاستعلامات والتقارير» بالشاشة التي يملك المستخدم إذنها. */
  onOpenQueryCentre?: () => void;
}
type EditorMode = "index" | "create" | "edit";
type CreateSeed = {
  day?: DayKey; start?: string; end?: string; roomCode?: string; roomHall?: string;
  /* ── بذرةٌ من وارد الأساتذة ────────────────────────────────────────────────
     الأستاذ يطلب مقرّراً جديداً، والقاعةُ والشعبةُ ليستا من اختياره. فكان
     الوارد يقول له «افتحها في الورشة» ويقف — وهو طريقٌ مسدودٌ يتركُ المنسّقَ
     يعيد كتابةَ ما قرأه للتوّ. هذه الحقولُ تحمل ما قاله الأستاذ فعلاً،
     ويبقى ما لم يقله فارغاً ينتظر قرار القسم. */
  courseId?: number; instructorId?: number;
  collegeId?: number; sectionId?: number; termId?: number;
  days?: DayKey[];
  /* «اكتب الموعد بسطرٍ واحد» (لوحة الأوامر): الشعبةُ التي كُتبت في السطر، أو التاليةُ المقترحة لمقرّره. */
  sectionCode?: string;
};
type DecisionFingerprint = { summary: string; before: string; after: string; place: string; quality: string; count: number; when: number };
/**
 * Run this after the thing the reader is actually waiting for.
 *
 * Opening a department fires six reads at once, and only one of them draws the
 * timetable: the other five are advisory — how each course is taught, the
 * department's start rhythm, settled drift, the instructors' inbox. They are
 * useful and none of them is on screen in the first moment, yet they left the
 * browser at the same instant as the board and competed with it for the network
 * and for the server's attention.
 *
 * So they wait for an idle moment. The timeout is the promise that "idle" never
 * means "never" on a busy screen, and the returned canceller keeps the effect's
 * cleanup honest.
 */
function whenIdle(run: () => void, timeout = 1500): () => void {
  const w = window as any;
  if (typeof w.requestIdleCallback === "function") {
    const id = w.requestIdleCallback(run, { timeout });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(run, 180);
  return () => window.clearTimeout(id);
}

/**
 * ── ذاكرة الفصول التي رآها القارئ في هذه الجلسة ─────────────────────────────
 *
 * Switching terms used to pay the network on every switch — including a switch
 * BACK to a term the reader was looking at two seconds earlier. The rows were
 * gone the moment the scope changed, so the board could only wait.
 *
 * This shelf keeps the last boards seen this session, keyed by reader and
 * scope. A switch to a shelved scope paints it instantly — no skeleton, no
 * wait — while the network read still fires exactly as before and silently
 * replaces the shelf copy when it lands. The reader sees their board at the
 * speed of a render; the truth still arrives at the speed of the wire.
 *
 * Why this cannot show a colleague's stale board for long, and cannot corrupt
 * anything even if it did: every entry is at most minutes old and is
 * revalidated the instant it is shown; the server refuses any write built on
 * an out-of-date row (`rev` optimistic concurrency); and the live channel
 * already announces every write to every open board. The shelf changes what
 * the reader WAITS for, never what the system believes.
 *
 * Module-level on purpose — it must survive leaving the schedule screen and
 * coming back. Capped LRU so an afternoon of browsing thirty terms holds the
 * dozen that matter and quietly forgets the rest.
 */
type ShelvedBoard = {
  rows: FSchedule[];
  instructors: AdInstructor[] | null;
  courses: AdCourse[] | null;
  visitingIds: number[] | null;
  visitingRosterIds?: number[] | null;
  at: number;
};
const boardShelf = new Map<string, ShelvedBoard>();
const BOARD_SHELF_CAP = 12;
const shelveBoard = (key: string, board: ShelvedBoard) => {
  boardShelf.delete(key);
  boardShelf.set(key, board);
  if (boardShelf.size > BOARD_SHELF_CAP) {
    const oldest = boardShelf.keys().next().value as string | undefined;
    if (oldest) boardShelf.delete(oldest);
  }
};

const AGENDA_PAGE_SIZE = 60;
const AGENDA_PHONE_HEAD = 6;

/* Hidden for now, deliberately not deleted. The data model/endpoints stay in
   place so team notes can be restored later without rebuilding the feature. */
const TEAM_NOTES_ENABLED = false;

/* «بديل اليوم» — one-day cancel/cover exceptions. Complete and working, held
   back until the department chooses to run day-level exceptions. Its sheet,
   its four server routes and the calendar's EXDATE support all stay in place;
   flipping this to `true` is the whole of switching it on. */
const DAY_SUBSTITUTE_ENABLED = false;

const SHORT_LECTURE_DAYS = new Set<DayKey>(["fsunday", "ftuesday", "fthursday"]);
const LONG_LECTURE_DAYS = new Set<DayKey>(["fmonday", "fwednesday"]);
const SHORT_LECTURE_MINUTES = 50;
const LONG_LECTURE_MINUTES = 80;

/**
 * Local timetable convention: Sun/Tue/Thu start on :00, Mon/Wed on :30.
 * It is guidance only — never a blocker. A coordinator may deliberately place
 * a lecture elsewhere, but the screen must say that the move departed from the
 * department's normal rhythm.
 */
const scheduleStartConventionNote = (row: Partial<FSchedule>): string | null => {
  const start = String(row.fstarttime || "").trim();
  const match = start.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const minute = Number(match[2]);
  const active = days.filter(day => Boolean((row as any)[day.key])).map(day => day.key as DayKey);
  if (!active.length) return null;
  const hasShortLectureDays = active.some(day => SHORT_LECTURE_DAYS.has(day));
  const hasLongLectureDays = active.some(day => LONG_LECTURE_DAYS.has(day));
  if (hasShortLectureDays && hasLongLectureDays) {
    return "ملاحظة التوقيت: الأيام المختارة تجمع نمطين زمنيين مختلفين. راجع سجل المقرر قبل تثبيت الوقت.";
  }
  const end = String(row.fendtime || "").trim();
  const endMatch = end.match(/^(\d{1,2}):(\d{2})$/);
  if (endMatch) {
    const startMinutes = Number(match[1]) * 60 + minute;
    const endMinutes = Number(endMatch[1]) * 60 + Number(endMatch[2]);
    const duration = endMinutes - startMinutes;
    const expected = hasLongLectureDays ? LONG_LECTURE_MINUTES : SHORT_LECTURE_MINUTES;
    if (duration > 0 && duration !== expected) {
      return `ملاحظة التوقيت: المدة المعتادة لهذا النمط ${countOf(expected, AR.minute)}، بينما المدة المدخلة ${countOf(duration, AR.minute)}. تنبيه فقط — راجع سجل المقرر إن كان له نمط تاريخي مختلف.`;
    }
  }
  return null;
};


const normalizeArabicDigits = (value: string) => String(value || "")
  .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
  .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));

const displayClockCompact = (value: string) => scheduleClockForDisplay(value);

const formatTermLabel = (value: number) => countOf(Number(value || 0), AR.term, "—");

const formatChangeLabel = (value: number) => countOf(Number(value || 0), AR.shift, "بلا تغيّر");

const formatLifeSummary = (terms: number, changes?: number | null) => {
  const parts = [formatTermLabel(terms)];
  if (changes !== undefined && changes !== null) parts.push(formatChangeLabel(Number(changes || 0)));
  return parts.filter(Boolean).join(" · ");
};

const isolateLtrText = (value: string) => `\u2066${String(value || "")}\u2069`;

type RegulationMetric = { kind: "minutes" | "meetings"; usual: number; current: number; delta: number; unit: string };
const parseRegulationMetric = (value: string): RegulationMetric | null => {
  const text = normalizeArabicDigits(String(value || ""));
  // The prose comes from countOf, so the unit follows the count's own form.
  let match = text.match(/المعتاد\s+(\d+)\s+(?:دقيقة|دقائق)[^\d]*[^\d]+(?:وهذا|والحالي|وهذه)\s+(\d+)/);
  if (match) {
    const usual = Number(match[1]);
    const current = Number(match[2]);
    if (Number.isFinite(usual) && Number.isFinite(current)) {
      return { kind: "minutes", usual, current, delta: current - usual, unit: "د" };
    }
  }
  match = text.match(/المعتاد\s+(?:(\d+)\s+(?:لقاءات|لقاءً|لقاء)|(لقاء واحد)|(لقاءان))[^\d]*[^\d]+(?:وهذا|والحالي|وهذه)\s+(\d+)/);
  if (match) {
    match = [match[0], match[1] ?? (match[2] ? "1" : "2"), match[4]] as unknown as RegExpMatchArray;
    const usual = Number(match[1]);
    const current = Number(match[2]);
    if (Number.isFinite(usual) && Number.isFinite(current)) {
      return { kind: "meetings", usual, current, delta: current - usual, unit: "لقاءات" };
    }
  }
  return null;
};

type DepartmentStartRhythm = HistoricalTimeModel;

/**
 * A reversal, written down rather than held in a closure.
 *
 * Storing the undo as the requests that would restore the previous state — and
 * not as a function — is what lets the day's log outlive a page reload.
 */
/* «وضع تجربة»: كل كتابة لا تُحاكى محلياً تُمنع بهذه العبارة، فلا يكتب شيءٌ في الجدول الحقيقي. */
export const PRACTICE_WRITE_BLOCKED = "أنت في «وضع تجربة»: هذا الإجراء يكتب في الجدول الحقيقي فلم يُنفَّذ. أنهِ التجربة أولاً ثم أعِده.";
/* طلبات POST تقرأ ولا تكتب (فحص التعارض وقراءات الشرح)؛ تبقى متاحة أثناء التجربة. */
export const PRACTICE_READ_POSTS = /^\/api\/(schedules\/check-conflicts|intelligence\/(conflict-solutions|why-not|why|ripple))(\/|\?|$)/;
export type UndoStep = { method: "POST" | "PUT" | "DELETE"; url: string; body?: any };
export type UndoEntry = { id: string; label: string; at: number; steps: UndoStep[]; usedAt?: number; scope?: { c: number; s: number; t: number } };
/** How long the floating bar stays; the log itself lasts until midnight. */
const UNDO_BAR_MS = 15_000;
const UNDO_LOG_LIMIT = 60;
const isToday = (at: number) => new Date(at).toDateString() === new Date().toDateString();
const undoClock = (at: number) =>
  new Date(at).toLocaleTimeString("ar-KW-u-nu-latn", { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" });

/**
 * One half-hour, in pixels.
 *
 * The grid used to position cards at 36px per half-hour while the CSS drew the
 * rows at 38px, so every appointment drifted two pixels lower than its own hour
 * and by the end of the afternoon sat a full row away from the time it claimed.
 * There is now one number, exported to the stylesheet as `--week-slot`, and the
 * row is tall enough for a card to say the course and the instructor in full
 * rather than truncating both to fit a line and a half.
 */
const SLOT_H = 56;

const normalizeArabicIndicDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

/**
 * ── اسم القاعة يُهجّى مرة واحدة في البرنامج كله ─────────────────────────────
 *
 * There were three spellings of the same room: the registry's, the server's
 * hall-barter key, and this one. Two of them disagreeing was enough to make an
 * approved barter reservation impossible to match. This one now strips the two
 * things a typed or pasted hall carries and the registry does not — the bidi
 * marks a right-to-left paste leaves behind, and the slash of «B9/F12» — and
 * then hands the rest to the registry's own normaliser, so NFKC and the two
 * Arabic digit sets are folded by the same code everywhere.
 */
const normalizeRoomToken = (value: unknown) =>
  normalizeLocationToken(String(value || "").replace(/[‎‏؜]/g, "").replace(/[\/]/g, ""));

const compactRoomLabel = (value: unknown) =>
  normalizeArabicIndicDigits(String(value || ""))
    .replace(/[‎‏؜]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const prettyBuildingLabel = (value: unknown) => {
  const token = normalizeRoomToken(value);
  if (!token) return "";
  const matched = token.match(/^([A-Z]+)(\d.*)$/);
  return matched ? `${matched[1]} ${matched[2]}` : compactRoomLabel(value) || token;
};

const prettyHallLabel = (value: unknown) => {
  const token = normalizeRoomToken(value);
  if (!token) return "";
  const matched = token.match(/^([A-Z]+)(\d.*)$/);
  return matched ? `${matched[1]}${matched[2]}` : compactRoomLabel(value) || token;
};

const roomIdentity = (buildingRaw: unknown, hallRaw: unknown) => {
  const buildingKey = normalizeRoomToken(buildingRaw);
  const hallKey = normalizeRoomToken(hallRaw);
  const building = prettyBuildingLabel(buildingRaw);
  const hall = prettyHallLabel(hallRaw);
  return {
    buildingKey,
    hallKey,
    key: `${buildingKey}|${hallKey}`,
    building,
    hall,
    label: [building, hall].filter(Boolean).join("/"),
  };
};

const displayRoomBadge = (room: { hall?: string; building?: string; label?: string }) => room.hall || room.building || room.label || "—";

const cleanWeekPlaceLabel = (value: string) => String(value || "")
  .replace(/[٠-٩۰-۹]/g, digit => String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit) % 10))
  .replace(/(?:^|[·•\/])\s*[0-9]+\s*[·•-]?\s*كلية\s*/g, match => match.startsWith("/") ? "/" : "")
  .replace(/(^|[·•\/])\s*كلية\s+/g, "$1")
  .replace(/\s*[·•]\s*/g, " · ")
  .replace(/\s{2,}/g, " ")
  .replace(/^\s*[·•-]\s*/, "")
  .trim();

const sameRoom = (
  left: { AdRoomCode?: unknown; AdRoomHall?: unknown },
  right: { AdRoomCode?: unknown; AdRoomHall?: unknown },
) => {
  const a = roomIdentity(left.AdRoomCode, left.AdRoomHall);
  const b = roomIdentity(right.AdRoomCode, right.AdRoomHall);
  return Boolean(a.buildingKey || a.hallKey) && a.key === b.key;
};

const physicsRoomKey = (room?: { code?: unknown; hall?: unknown } | null) =>
  room ? roomIdentity(room.code, room.hall).key : undefined;

const placementFieldKey = (day: DayKey, start: string, roomKey?: string) =>
  roomKey === undefined ? `${day}:${start}` : `${day}:${start}:${roomKey}`;

/**
 * The detail card, painted on the window rather than inside the grid.
 *
 * It opens above the lecture it describes and then measures itself: if it would
 * cross the top of the window it flips below, and if it would cross either side
 * it slides back in. Nothing it says can be clipped by a column, which was the
 * entire failure of the version it replaces.
 */
/**
 * اسم أستاذ موعدٍ من فصلٍ آخر (ظلُّ الفصل السابق). المنتدبُ يُعرف بفصل الصفّ نفسه وقسمه لا بقائمة
 * الفصل المعروض، فيسأل القائمةَ الموحّدة بفصل الصفّ.
 */
function GhostInstructorName({ row, name, fallbackCollegeId, fallbackSectionId }: {
  row: { AdInstructorId?: number; AdTermId?: number; AdCollegeId?: number; AdSectionId?: number };
  name?: string;
  fallbackCollegeId: number;
  fallbackSectionId: number;
}) {
  const { isVisiting } = useVisitingLookup(row.AdTermId);
  const visiting = isVisiting(row.AdInstructorId, row.AdCollegeId || fallbackCollegeId, row.AdSectionId || fallbackSectionId);
  return <>{name}{visiting ? <VisitingBadge compact /> : null}</>;
}

function WeekPeek({ anchor, title, who, code, section, days: dayText, from, to, room, hue, rowId, courseId }: {
  anchor: { x: number; y: number };
  title: string; who: string; code: string; section: string;
  days: string; from: string; to: string; room: string; hue?: number;
  /** «👣 آخر تعديل»: تُقرأ بعد توقّفٍ قصير، فتنمو البطاقةُ سطراً ويُعاد قياسُها. */
  rowId?: number;
  /** وسومُ المقرر في البطاقة العائمة: خليةُ الأسبوع أضيقُ من أن تحملها. */
  courseId?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ left: number; top: number } | null>(null);
  const [grown, setGrown] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const margin = 10;
    let left = anchor.x - rect.width / 2;
    let top = anchor.y - rect.height - 10;
    if (top < margin) top = anchor.y + 46;
    left = Math.max(margin, Math.min(window.innerWidth - rect.width - margin, left));
    top = Math.min(window.innerHeight - rect.height - margin, top);
    setBox({ left, top });
  }, [anchor.x, anchor.y, grown]);
  return (
    <div
      className="week-peek"
      ref={ref}
      role="tooltip"
      style={{
        ...(box ? { left: box.left, top: box.top } : { left: -9999, top: -9999 }),
        // The same course hue the card and the band wear — one colour identity
        // followed from the grid to the hover card, so the eye keeps its thread.
        ...(hue != null ? { ["--hue" as any]: hue } : null),
      }}
    >
      <strong>{title}<CourseTags courseId={courseId} /></strong>
      <em>{who}</em>
      <dl>
        <dt>الشعبة</dt><dd dir="ltr">{section} · {code}</dd>
        <dt>الأيام</dt><dd>{dayText || "بدون أيام"}</dd>
        <dt>الوقت</dt><dd dir="ltr">{formatScheduleTimeRange(from, to)}</dd>
        <dt>القاعة</dt><dd dir="ltr">{room || "—"}</dd>
      </dl>
      {rowId ? <TrailStamp rowId={rowId} onShown={() => setGrown(n => n + 1)} /> : null}
    </div>
  );
}

/**
 * The hover card, and why it owns its own state.
 *
 * Pointing at a lecture used to set state on the schedule screen itself. That
 * screen renders every card on the board, so brushing the pointer across a week
 * re-ran the whole board once per card the pointer touched — measured at 50–80ms
 * a hover on a term with 126 appointments, and it grows with the term. The
 * *recomputation* had already been memoised away; what remained was React
 * re-rendering several hundred cards to produce byte-identical output, purely so
 * a tooltip could move.
 *
 * The tooltip now keeps its own state behind an imperative handle. A card calls
 * `open`/`close` through a ref that never changes identity, so the board is not
 * re-rendered at all — only this component is. Everything the card shows is
 * still derived from live data, through `describe`, at the moment it is shown.
 */
export type WeekPeekHandle = {
  open(row: FSchedule, element: HTMLElement | null): void;
  close(rowId: number): void;
};

type PeekDescription = React.ComponentProps<typeof WeekPeek>;

const WeekPeekLayer = React.forwardRef<
  WeekPeekHandle,
  { describe: (row: FSchedule) => Omit<PeekDescription, "anchor"> }
>(function WeekPeekLayer({ describe }, ref) {
  const [peek, setPeek] = useState<{ row: FSchedule; x: number; y: number } | null>(null);
  React.useImperativeHandle(ref, () => ({
    open(row, element) {
      if (!element) return;
      const rect = element.getBoundingClientRect();
      setPeek({ row, x: rect.left + rect.width / 2, y: rect.top });
    },
    close(rowId) {
      setPeek(current => (current?.row.id === rowId ? null : current));
    },
  }), []);
  if (!peek) return null;
  return <WeekPeek anchor={{ x: peek.x, y: peek.y }} {...describe(peek.row)} rowId={Number(peek.row.id) || undefined} courseId={Number(peek.row.AdCourseId) || undefined} />;
});

/**
 * One lecture card, and the reason it is wrapped instead of rewritten.
 *
 * A board render used to rebuild every card: one keystroke in the quick search
 * cost 808 card renders on a 117-card term, and every square a dragged card
 * crossed cost another full set. The cards themselves had not changed — React
 * was rebuilding identical trees so that one of them could gain a class.
 *
 * `renderWeekCardBody` is therefore left exactly as it was, markup and all, and
 * only wrapped: this boundary re-runs it when — and only when — the card's
 * signature changes. The comparator looks at nothing else, so the drawing
 * closure may be stale; `weekCardSignature` is what makes that safe, and it is
 * written to include every value the body reads, visual or behavioural. When in
 * doubt a value belongs IN the signature: an over-full signature only costs a
 * render, while a missing one shows a stale card.
 */
const WeekCardBoundary = React.memo(
  function WeekCardBoundary({ draw }: { sig: string; draw: () => React.ReactElement }) {
    return draw();
  },
  (previous, next) => previous.sig === next.sig,
);

/**
 * The board, drawn as light before its data arrives.
 *
 * A schedule loads by fetching a term's rows, and for a beat the surface was
 * black — the reader could not tell «loading» from «empty». A skeleton in the
 * exact shape of the view about to appear (day columns, a list, a room grid)
 * turns that beat into a promise: this is where the week will be. Pure
 * presentation; it renders nothing but shimmering placeholders and reads no
 * scheduling state.
 */
/**
 * طلب «البصمة باب للنبض» يُقرأ مرةً واحدة لكل تركيبٍ لشاشة الجدول، قبل أن تقرأ
 * الشاشة نطاقها: يُكتب نطاقه في النطاق المشترك (فيُعرض على نطاق القارئ كما يُعرض
 * كل نطاقٍ محفوظ)، ثم يُفتح «مجسّم» عند القاعة واليوم والساعة.
 */
let pulseFocusSeen: { at: number; focus: PulseFocus | null } | null = null;
function pulseFocusAtMount(mode: string, userId: number): PulseFocus | null {
  if (mode !== "schedule" || typeof window === "undefined") return null;
  if (window.location.search.includes("view=pulse")) {
    const focus = takePulseFocus();
    if (focus) writeSharedScope({ collegeId: focus.collegeId, sectionId: focus.sectionId, termId: focus.termId }, { userId, source: "pulse-focus" });
    pulseFocusSeen = { at: Date.now(), focus };
  }
  /* يبقى الطلب حتى يطبّقه المجسّم (pulseFocusDone)، ودقيقةً على الأكثر: لا يعود مع زيارةٍ لاحقة. */
  return pulseFocusSeen && Date.now() - pulseFocusSeen.at < 60_000 ? pulseFocusSeen.focus : null;
}

const pulseFocusDone = () => { pulseFocusSeen = null; };

function ScheduleSkeleton({ viewMode }: { viewMode: "week" | "list" | "rooms" | "pulse" }) {
  if (viewMode === "list") {
    return (
      <div className="sched-skeleton sched-skeleton-list" role="status" aria-label="يجري تحميل المواعيد">
        {Array.from({ length: 7 }).map((_, i) => (
          <div className="sk-row" key={i} style={{ ["--i" as any]: i }}>
            <span className="sk-line" style={{ width: `${52 - (i % 3) * 9}%` }} />
            <span className="sk-line sk-dim" style={{ width: `${26 + (i % 4) * 6}%` }} />
            <span className="sk-chip" />
          </div>
        ))}
      </div>
    );
  }
  const cols = viewMode === "rooms" ? 6 : 5;
  return (
    <div className={`sched-skeleton sched-skeleton-week ${viewMode === "rooms" ? "is-rooms" : ""}`} role="status" aria-label="يجري تحميل الجدول">
      {Array.from({ length: cols }).map((_, c) => (
        <div className="sk-col" key={c} style={{ ["--i" as any]: c }}>
          <span className="sk-col-head" />
          {Array.from({ length: 3 + ((c * 2) % 3) }).map((_, r) => (
            <span
              className="sk-card"
              key={r}
              style={{ height: 34 + ((c * 17 + r * 29) % 52), ["--i" as any]: c + r }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

type RefusalReason = { kind: "room" | "instructor" | "cohort" | "other"; text: string; entity: string; state: string };

/**
 * One sentence of refusal, reduced to the fact it carries.
 *
 * The server says "القاعة B7/F31 مشغولة في نفس الوقت". The icon beside the line
 * already says "hall", so the words are noise and the code is the whole point.
 * Both refusal paths - the one the drag decides locally and the one the save
 * returns - run through here, so a wall reads the same however it was found.
 *
 * Soft notes are dropped on the way in. The server already refuses to block on
 * them, but they travelled in the same array, so an advisory could be the only
 * line under «تعذّر النقل» — a move to another hour answered with "this hall
 * has not been used for four terms", which is a remark about the past and not
 * a wall at all. An advisory belongs beside a move that succeeded, never in
 * place of one.
 */
/**
 * The only three things that may STOP a move: a room, an instructor, or a
 * cohort already booked at that time. Everything else the system knows — how
 * often a hall has been used, how a department usually behaves, how the day
 * looks afterwards — is a remark, and a remark never refuses anything.
 *
 * This is one predicate rather than a filter repeated per call site, because
 * an advisory that leaks into any one of them becomes «تعذّر النقل: هذه القاعة
 * لم تُستعمل منذ ٤ فصول» — a fact about the past standing in the way of the
 * present.
 */
/* ── ما يحمله باب النقل وحده ────────────────────────────────────────────────
   Days, time and hall — and nothing else. An undo step whose snapshot differs
   from the current row in any other editable field is not a move and must be
   restored whole. Bookkeeping fields are not edits. */
const UNDO_PLACEMENT_FIELDS = new Set(["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday", "fstarttime", "fendtime", "AdRoomCode", "AdRoomHall", "buildingId", "roomId", "locationStatus", "fdetail"]);
const UNDO_BOOKKEEPING_FIELDS = new Set(["id", "rev", "updatedAt", "updatedBy", "createdAt", "createdBy", "AdCourseName"]);
export const undoStepIsPlacementOnly = (snapshot: any, current: any): boolean => {
  if (!snapshot || !current) return false;
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  return Object.keys(snapshot).every(key =>
    UNDO_PLACEMENT_FIELDS.has(key) || UNDO_BOOKKEEPING_FIELDS.has(key) || same(snapshot[key], current[key]));
};

/* The user's law, and the server's own save gate, in one line — which now
   lives beside the conflict sweep (`isBlockingConflict` in scheduleIntelligence)
   so the board, the editor, the review and the server read one predicate. */
export { isBlockingConflict };

const condenseRefusalReasons = (items: Array<{ message?: string; detail?: string; type?: string; soft?: boolean; severity?: string }>): RefusalReason[] =>
  (items || []).filter(isBlockingConflict).slice(0, 3).map((item): RefusalReason => {
    const message = String(item?.message || "").replace(/[،,]/g, " ").replace(/\s+/g, " ").trim();
    const detail = String(item?.detail || "").replace(/\s+/g, " ").trim();
    const kind: RefusalReason["kind"] =
      item?.type === "room" || /قاعة|القاعة/.test(message) ? "room"
        : item?.type === "instructor" || /أستاذ|الأستاذ|هيئة|^د\./.test(message) ? "instructor"
          : item?.type === "cohort" || /طلاب|الطلاب|شعبة/.test(message) ? "cohort"
            : "other";

    /* The wall has a name, and it sits in one of two places: inside the message
       when the server names it ("القاعة B7/F31 مشغولة"), or in the detail when
       the message is only a state ("الأستاذ مرتبط بموعد آخر" + "مقدمة في
       تكنولوجيا · 10:00"). Reading both is what keeps the line short; stitching
       them and trimming the result is what made it long and truncated. */
    const named =
      /* A hall code carries a digit or a slash. Without that guard the capture
         happily takes the next word, and "القاعة محجوزة" names the hall
         "محجوزة". */
      message.match(/(?:^|\s)القاعة\s+(\S*[\d/]\S*)/)?.[1]
      || message.match(/(?:^|\s)(?:الأستاذ|أ\.|د\.)\s*(.+?)\s+(?:لديه|مرتبط|مشغول|محجوز)/)?.[1]
      || "";
    /* The detail leads with the other lecture's name and follows it with time
       and place after a separator. The name alone is the useful half. */
    const fromDetail = detail.split("·")[0].replace(/\s*[-—]\s*$/, "").trim();
    const entity = (named || fromDetail || message).trim();

    const state = kind === "room" ? "القاعة مشغولة"
      : kind === "instructor" ? "الأستاذ مشغول"
        : kind === "cohort" ? "تعارض طلاب"
          : "";
    /* Never print the state twice: if the name we found IS the message, the chip
       would only echo the line beside it. */
    const echo = !entity || entity === message || (state && entity.includes(state));
    return { kind, text: [message, detail].filter(Boolean).join(" — "),
      entity: echo ? message || detail : entity, state: echo ? "" : state };
  });


const scheduleLegendScrollMemory = new Map<string, number>();

function lectureAdvisoryFacts(message: string) {
  const match = message.match(/مدة المحاضرة\s+(.+?)\s+لا توافق اللائحة\s*\((.+?)\s+مع فاصل\s+(.+?)\s+بين المحاضرتين المتتاليتين\)/u);
  return match
    ? { actual: match[1], expected: match[2], gap: match[3] }
    : { actual: "مدة غير معتادة", expected: "راجع اللائحة", gap: "—" };
}

/**
 * A legend ribbon is a persistent control, not disposable render furniture.
 *
 * Defining this component inside Schedules made React see a NEW component type
 * on every state change. Pressing a chip or its eye therefore unmounted the
 * horizontal scroller and mounted it again at scrollLeft=0 — exactly the
 * "يردني للبداية" behaviour on long course/teacher/room lists. Keep the
 * component identity stable and remember each view+basis position across view
 * switches as well.
 */
function ScheduleLegendScroller({
  children,
  label,
  memoryKey,
  onWheel,
}: {
  children: React.ReactNode;
  label: string;
  memoryKey: string;
  onWheel: (event: React.WheelEvent<HTMLDivElement>) => void;
}) {
  const rail = useRef<HTMLDivElement | null>(null);
  const [reach, setReach] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const node = rail.current;
    if (!node) return;
    const offset = Math.abs(node.scrollLeft);
    const max = Math.max(0, node.scrollWidth - node.clientWidth);
    setReach({ start: offset > 4, end: max - offset > 4 });
  }, []);

  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    const restore = window.requestAnimationFrame(() => {
      const saved = scheduleLegendScrollMemory.get(memoryKey);
      if (typeof saved === "number") node.scrollLeft = saved;
      measure();
    });
    if (typeof ResizeObserver === "undefined") return () => window.cancelAnimationFrame(restore);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      window.cancelAnimationFrame(restore);
      observer.disconnect();
      scheduleLegendScrollMemory.set(memoryKey, node.scrollLeft);
    };
  }, [memoryKey, measure]);

  useEffect(() => { measure(); }, [children, measure]);

  const rememberAndMeasure = (node: HTMLDivElement) => {
    scheduleLegendScrollMemory.set(memoryKey, node.scrollLeft);
    measure();
  };
  const nudge = (direction: 1 | -1) => {
    const node = rail.current;
    if (!node) return;
    node.scrollBy({ left: direction * Math.max(160, node.clientWidth * 0.8), behavior: "smooth" });
  };

  return (
    <div className="week-legend-rail">
      <button
        type="button" className="week-legend-arrow" data-edge="start" hidden={!reach.start}
        data-guide-ignore="تمرير مفتاح الألوان أفقياً فقط" onClick={() => nudge(1)}
        aria-label="عرض ما قبله" title="عرض ما قبله"
      ><ChevronRight aria-hidden="true" /></button>
      <div
        className="week-legend-chips"
        ref={rail}
        onWheel={onWheel}
        onScroll={event => rememberAndMeasure(event.currentTarget)}
        title={label}
      >
        {children}
      </div>
      <button
        type="button" className="week-legend-arrow" data-edge="end" hidden={!reach.end}
        data-guide-ignore="تمرير مفتاح الألوان أفقياً فقط" onClick={() => nudge(-1)}
        aria-label="عرض ما بعده" title="عرض ما بعده"
      ><ChevronLeft aria-hidden="true" /></button>
    </div>
  );
}

/** مفتاح توقيت الموعد (المقرر · الأيام · البداية): يعرف به الإكمال اللائحي أن المستخدم مسّ الوقت. */
const timingKeyOf = (row: any) =>
  `${Number(row?.AdCourseId || 0)}|${["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"].map(key => row?.[key] ? 1 : 0).join("")}|${String(row?.fstarttime || "")}`;

/** وسمُ ملاحظة الخريجين قبل الحفظ (الطلب الفعلي): تُقال ولا تمنع. */
const GRADUATE_NOTE_TAG = "ملاحظة فقط · لا تمنع الحفظ";

export default function Schedules({ mode, user, scopes = [], permissions = [], signatureStage: approvalStage = null, canSign = true, committeeEligible = false, onNavigate, onOpenQueryCentre }: Props) {
  const prefsKey = `schedule-workspace-prefs-${user?.SystemUserId || 0}`;
  const lastSavedRef = useRef<any>(null);
  /** Where a press began, so a drag is never mistaken for a tap. */
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  // The row touched by the last write, so the grid can say "this one just
  // changed" for a few seconds instead of leaving the user to hunt for it.
  const [justChangedId, setJustChangedId] = useState<number | null>(null);
  /** A busy hall stays inspectable: availability is guidance, not a dead disabled button. */
  const [hallBusyPreview, setHallBusyPreview] = useState<string | null>(null);
  const lastSavedHydrated = useRef(false);
  /** آخر نطاقٍ اتّفقت عليه اللوحة والنطاق المشترك — ما يخالفه اختيارٌ يُكتب. */
  const syncedScope = useRef<SharedScope | null>(null);
  const workspaceReadyRef = useRef(false);
  const filterTermRef = useRef(0);
  let savedPrefs: any = {};
  try {
    savedPrefs = JSON.parse(localStorage.getItem(prefsKey) || "{}");
  } catch {}
  const [colleges, setColleges] = useState<AdCollege[]>([]),
    [sections, setSections] = useState<AdSection[]>([]),
    [terms, setTerms] = useState<AdTerm[]>([]),
    [courses, setCourses] = useState<AdCourse[]>([]),
    [instructors, setInstructors] = useState<AdInstructor[]>([]),
    [rows, setRows] = useState<FSchedule[]>([]);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  /* ما يطلبه طلبة «مساري» ولا تكفيه شعبه، بحسب رمز المقرر: علامةٌ صغيرة على شارة المقرر في مفتاح الألوان. */
  const [studentGaps, setStudentGaps] = useState<SectionGapItem[]>([]);
  const gapByCode = useMemo(() => new Map(studentGaps.map(item => [item.code, item])), [studentGaps]);
  const [planningGaps, setPlanningGaps] = useState<SectionGapItem[]>([]);
  const planGapByCode = useMemo(() => new Map(planningGaps.map(item => [item.code, item])), [planningGaps]);
  /* علامةُ «+N» لشارة المقرر في مفتاح الألوان (القائمة والأسبوع والقاعات): للمقررات وحدها، ولا شيء إن لم يكن نقص. */
  const needMark = (key: string) => {
    const need = key.startsWith("c:") ? gapByCode.get(key.slice(2).split("·")[0]) : undefined;
    return need ? <b className="week-legend-need" title={`يطلبها طلبة «مساري»: الموجود ${need.existing.toLocaleString("ar-KW-u-nu-latn")} والمطلوب ${need.required.toLocaleString("ar-KW-u-nu-latn")}`}>+{need.extra.toLocaleString("ar-KW-u-nu-latn")}</b> : null;
  };
  const [editor, setEditor] = useState<EditorMode>("index"),
    [editId, setEditId] = useState<number | null>(null),
    [form, setForm] = useState(blank()),
    [courseName, setCourseName] = useState(""),
    [error, setError] = useState<string | null>(null),
    [message, setMessage] = useState<string | null>(null),
    [saving, setSaving] = useState(false),
    /* A timetable is only valid when it is conflict-free. This is deliberately
       a rule, not a preference the reader can turn off. */
    [strictNoConflict] = useState(true),
    /* What a colour stands for. Three alphabets, not two: a room is the third
       thing a week is actually read by — «which hall is carrying this day» is
       a question the course and the instructor palettes cannot answer. */
    [hueBy, setHueBy] = useState<"course" | "instructor" | "room">(
      savedPrefs.hueBy === "instructor" ? "instructor" : savedPrefs.hueBy === "room" ? "room" : "course",
    ),
    /* The legend's current focus: the colour identities lit, everything else
       hushed. A set rather than a single key because the question a coordinator
       actually asks is comparative — «where do these two collide?» — and one
       lit course at a time cannot answer it. Its own state, deliberately
       separate from the x-ray so it can never alter what
       that means. */
    [hueFocus, setHueFocus] = useState<Set<string>>(() => new Set()),
    /* Layers folded away. Distinct from a focus on purpose: hushing asks «where
       are these two?», folding asks «what is left once these are out of the
       way?» — the second is how a crowded week is actually untangled. Nothing
       is deleted and nothing is filtered out of any count that matters; the
       strip keeps saying how many layers are folded and offers them back. */
    [hueHidden, setHueHidden] = useState<Set<string>>(() => new Set()),
    /* Measured, not guessed: at thirty-two courses the key is already 6.3×
       wider than the strip that holds it — six screens of sideways scrolling
       to find one name. Past a dozen the key needs a way to be asked. */
    [legendQuery, setLegendQuery] = useState(""),
    /* Cards moved in the last minute, keyed to the undo entry that reverses
       them — the pill each one wears is the undo, in place. */
    [recentMoves, setRecentMoves] = useState<Record<number, string>>({}),
    /* A fading dashed echo left where a card used to sit, so a move reads as a
       journey from one place to another and not a card that merely appeared. */
    [moveTraces, setMoveTraces] = useState<Array<{ key: string; dayKey: DayKey; top: number; height: number; label: string; roomKey: string; roomBuilding: string; roomHall: string; roomBuildingKey: string; roomHallKey: string; roomLabel: string; from: number; to: number }>>([]),
    /* Which day the rooms matrix is reading, and which rooms are pinned. */
    [matrixDay, setMatrixDay] = useState<DayKey | "week">("week"),
    [matrixBuildings, setMatrixBuildings] = useState<Set<string>>(new Set()),
    [matrixRooms, setMatrixRooms] = useState<Set<string>>(new Set()),
    [roomFilterQuery, setRoomFilterQuery] = useState(""),
    /* مستكشف القاعات: الموعد المحدد في شريط المعلومات، وطلبُ القفز إلى قاعةٍ بعد نقلٍ إليها. */
    [rxInfoId, setRxInfoId] = useState<number | null>(null),
    /* لوحة القاعات: طيُّ القاعات التي لا تناسب الحاجة المكتوبة في البحث (عرضٌ فقط). */
    [rxHideUnfit, setRxHideUnfit] = useState(false),
    [rxGoto, setRxGoto] = useState<{ key: string; n: number } | null>(null),
    /* «مجسّم» (نبض القاعات) لا يُستعاد من التفضيلات: يُفتح بطلبه، فلا تُحمَّل three.js عند كل دخول.
       وطلبه قد يأتي من «بصمة القسم» (src/utils/pulseLink.ts): القاعة واليوم والساعة. */
    [viewMode, setViewMode] = useState<"list" | "week" | "rooms" | "pulse">(
      pulseFocusAtMount(mode, Number(user?.SystemUserId || 0)) ? "pulse" : isPhoneDevice() ? "list" : savedPrefs.viewMode === "week" ? "week" : savedPrefs.viewMode === "rooms" ? "rooms" : "list",
    ),
    [conflicts, setConflicts] = useState<any[]>([]),
    [serverValidationIssues, setServerValidationIssues] = useState<string[]>([]),
    /* «النمط غير معتمد»: رسمٌ من الخادم (مكتبة الأنماط)، تنبيهٌ لا يمنع الحفظ. */
    [patternNotice, setPatternNotice] = useState(""),
    [lectureNotice, setLectureNotice] = useState(""),
    /* الطلب الفعلي: «يمسّ N خريجاً» — ملاحظةٌ قبل الحفظ لا تمنعه، وتصل ورقةَ الاستثناء إن ظهرت. */
    [graduateNotice, setGraduateNotice] = useState(""),
    /* «نبض الطلبة»: من يناسبه هذا الوقت ممن يحتاجون المقرر — من الطلب الفعلي، ملاحظةٌ لا تمنع. */
    [studentFit, setStudentFit] = useState<StudentFit | null>(null),
    /* «أفضل وقت» من أسبوع الأستاذ، وسطرُ أثر الحفظ («يناسب الخريجين 0٪ ← 94٪») لثوانٍ بعد حفظٍ ناجح. */
    [bestTime, setBestTime] = useState<BestTime | null>(null),
    [saveImpact, setSaveImpact] = useState<SaveImpact | null>(null),
    [graduateImpact, setGraduateImpact] = useState<{ graduates: number; pairs?: string[] } | null>(null),
    /* ما يُحفظ بتأكيدٍ صريح فقط (ملاحظتا المالك 10 و20): من فحص الخادم نفسه. */
    [regulationIssues, setRegulationIssues] = useState<RegulationExceptionIssue[]>([]),
    [checking, setChecking] = useState(false),
    [solutions, setSolutions] = useState<any[]>([]),
    [solving, setSolving] = useState(false),
    [focusMode, setFocusMode] = useState(false),
    [focusExitPending, setFocusExitPending] = useState(false),
    [presentationMode, setPresentationMode] = useState(false),
    [context, setContext] = useState<any>(null),
    [contextTab, setContextTab] = useState<"overview" | "analysis" | "context">("overview"),
    [contextLoading, setContextLoading] = useState(false),
    [contextSolutions, setContextSolutions] = useState<any[]>([]),
    [commentText, setCommentText] = useState(""),
    [xrayId, setXrayId] = useState<number | null>(null),
    [draggingId, setDraggingId] = useState<number | null>(null),
    [ripple, setRipple] = useState<any>(null),
    [replay, setReplay] = useState<any>(null),
    [replayLoading, setReplayLoading] = useState(false),
    [quickSearch, setQuickSearch] = useState(""),
    [visitingOnly, setVisitingOnly] = useState(false),
    [pendingOnly, setPendingOnly] = useState(false),
    [pendingNoticeVisible, setPendingNoticeVisible] = useState(false);
  const [decisionEditQueue, setDecisionEditQueue] = useState<{ ids: number[]; index: number } | null>(null);
  const [workspaceToolsOpen, setWorkspaceToolsOpen] = useState(false);
  /* الجوال: الكلية والقسم والفصل خلف سطرٍ واحد حتى تظهر الشبكة في الشاشة الأولى. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  /* الجوال: تفاصيلُ شريط الاعتماد (المِرقاة والعدّاد والشارات) مطويّةٌ افتراضياً لتظهر الشبكة أبكر؛ الحالةُ تُحفظ. */
  const [approvalCompact, setApprovalCompact] = useState<boolean>(() => safeStorage.get("schedule.mobile.approvalCompact") !== "0");
  const toggleApprovalCompact = () => setApprovalCompact(current => { const next = !current; safeStorage.set("schedule.mobile.approvalCompact", next ? "1" : "0"); return next; });
  const [mobileViewGate, setMobileViewGate] = useState<"list" | "week" | "rooms" | null>(null);
  const [phoneReadOnly, setPhoneReadOnly] = useState(() => isPhoneDevice());
  /* iPhone Duo، الشاشة الداخلية بالعرض: الأسبوع والقائمة معاً. الشرط نفسه في 81-duo-schedule.css. */
  const [duoWide, setDuoWide] = useState(false);
  const duoAnchor = useRef(0), duoWasWide = useRef(false), duoSelected = useRef(0);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("screen and (orientation:landscape) and (min-width:840px) and (max-width:1000px) and (min-height:500px) and (max-height:760px)");
    const sync = () => setDuoWide(mq.matches && document.documentElement.dataset.device === "duo");
    sync();
    /* «ما يضيع مكانك»: أولُ صفٍّ ظاهر يُحفظ مع عرض الشاشة التي قُرئ عليها؛ طيٌّ أو فتحٌ يغيّر العرض قبل
       أن يعاد الرسم، فلا يُكتب موضعٌ من تخطيطٍ آخر فوق المحفوظ. */
    let frame = 0, width = window.innerWidth;
    const remember = () => {
      if (frame || document.documentElement.dataset.device !== "duo") return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (window.innerWidth !== width) return;
        const card = Array.from(document.querySelectorAll<HTMLElement>(".schedule-page .agenda-card")).find(el => el.getBoundingClientRect().bottom > 80);
        duoAnchor.current = card && card !== document.querySelector(".schedule-page .agenda-card") ? Number(card.dataset.rowId) : 0;
      });
    };
    let settle = 0;
    const resized = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => { width = window.innerWidth; }, 600);
    };
    document.addEventListener("scroll", remember, true);
    window.addEventListener("resize", resized);
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      document.removeEventListener("scroll", remember, true);
      window.removeEventListener("resize", resized);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, []);
  /* كالحاسوب: صفحةٌ واحدة بعرض الشاشة، والعرض المختار (قائمة أو أسبوع أو قاعات أو مجسّم) وحده بالعرض كله. */
  const duoFull = duoWide && !phoneReadOnly;
  duoSelected.current = Number(context?.selected?.id || 0);
  useEffect(() => {
    if (duoWide === duoWasWide.current) return;
    duoWasWide.current = duoWide;
    const id = duoSelected.current || duoAnchor.current;
    if (!id) return;
    const t = window.setTimeout(() => {
      document.querySelector(`.schedule-page .agenda-card[data-row-id="${id}"]`)?.scrollIntoView({ block: duoSelected.current ? "center" : "start" });
    }, 350);
    return () => window.clearTimeout(t);
  }, [duoWide]);
  const [livingPanelOpen, setLivingPanelOpen] = useState(false);
  /* ── فصلٌ فارغ ليس طريقاً مسدوداً ───────────────────────────────────────
     «بداية الفصل» صارت بطاقةً في «مركز الذكاء ← جرّب»؛ الحالةُ الفارغة تفتحها
     هناك مباشرةً على النطاق نفسه. */
  const onLivingPanelOpenChange = useCallback((open: boolean) => {
    setLivingPanelOpen(open);
  }, []);
  const [returnNote] = useState(() => {
    const note = sessionStorage.getItem("schedule-return-note") || "";
    sessionStorage.removeItem("schedule-return-note");
    return note;
  });
  const [contextRelatedOpen, setContextRelatedOpen] = useState(false);
  const [contextCommentsOpen, setContextCommentsOpen] = useState(false);
  const rippleTimer = useRef<number | undefined>(undefined),
    rippleKey = useRef("");
  const replayAbortRef = useRef<AbortController | null>(null);
  const replayRequestSeqRef = useRef(0);
  /**
   * ── ليش انتقل هذا الموعد — بلا أن يسأل أحد ──────────────────────────────
   *
   * The archive can already answer this. The server replays the placement a
   * lecture was moved away from, sweeps the week as it stood that day, and
   * names whatever had taken the slot. It has been able to do that all along.
   *
   * The trouble was where the answer lived: select a lecture, switch to the
   * analysis tab, press «كيف وصل القرار إلى هذا الشكل؟», wait for the server,
   * then read down a timeline until a line explains itself. Five steps to a
   * fact that belongs in the first sentence — which is why the person who
   * built it did not remember it was there.
   *
   * So it moves to the front, under two rules. It costs nothing on the way in:
   * the fetch waits for an idle moment and aborts the instant the selection
   * changes, so the panel opens at the speed it always did. And it says
   * nothing unless the archive genuinely does — `reasonForMove` returns null
   * for a move that was somebody's preference, and a blank is the honest
   * rendering of that, not a reason invented to fill the line.
   *
   * The same fetch primes the full anatomy, so pressing the line opens the
   * timeline with no second request. Surfacing it made it faster, not slower.
   */
  /**
   * ── لماذا رُفض النقل — مرفوعاً فوق اللوحة ───────────────────────────────
   *
   * The refusal used to be one run-on string joined by «—» and printed into a
   * notice that lives INSIDE the horizontally scrolling board, so a reader saw
   * «تعذر النقل: القاعة B7/F31 مشغولة في نفس الوقت — القاعة B 7/F 31 مشغولة…»
   * clipped at the edge of the scroller, with the third reason off-screen
   * entirely and the first two saying the same thing twice.
   *
   * A refusal is the one moment the reader is owed the WHOLE answer: they just
   * tried to move a lecture and the system said no. So it is lifted out of the
   * scroller into a floating card, one line per distinct wall, each carrying
   * the icon of what kind of wall it is — a hall, a person, a cohort. The list
   * is already deduplicated upstream in buildDecision.
   */
  /* Squares the server has already refused for a given lecture, remembered for
     the session. Without this the board forgets a wall the moment the card
     returns home, and offers the same impossible square again on the next lift.
     Keyed by lecture so one card's wall is never drawn on another's board. */
  const refusedCells = useRef<Map<number, Set<string>>>(new Map());
  /**
   * Show a refusal the server returned, the same way a refusal the drag decided
   * locally is shown.
   *
   * These were two different experiences for one event: the local one got the
   * card with a mark per wall, the server one got a plain banner holding every
   * wall stitched into a single line. Returns false when the failure is not a
   * refusal at all, so ordinary errors keep the ordinary banner.
   */
  const presentMoveRefusal = useCallback((error: any, rowId: number, cell: string) => {
    const walls = Array.isArray(error?.conflicts)
      ? error.conflicts.map((item: any) => [item?.message, item?.detail].filter(Boolean).join(" — ")).filter(Boolean)
      : [];
    if (!walls.length) return false;
    const reasons = condenseRefusalReasons(error.conflicts);
    if (!reasons.length) return false;
    setRefusal({ reasons, summary: String(error?.message || "تعذّر هذا الموضع وفق قواعد الجدول.") });
    /* One utterance for the screen reader, not four. */
    setPhysicsNotice(`رفض النقل: ${walls.join(". ")}`);
    /* The square the server just refused must stop being drawn as available. */
    if (rowId && cell) {
      const known = refusedCells.current.get(rowId) || new Set<string>();
      known.add(cell);
      refusedCells.current.set(rowId, known);
      setPhysicsField(prev => ({ ...prev, [cell]: "impossible" }));
    }
    return true;
  }, []);

  const [refusal, setRefusal] = useState<{ reasons: Array<{ kind: "room" | "instructor" | "cohort" | "other"; text: string; entity: string; state: string }>; summary: string } | null>(null);
  /* A refusal is read in a couple of seconds and then it is only in the way.
     It leaves on its own, and any new attempt clears it sooner. */
  useEffect(() => {
    if (!refusal) return;
    const timer = window.setTimeout(() => setRefusal(null), 9000);
    return () => window.clearTimeout(timer);
  }, [refusal]);

  const [moveNote, setMoveNote] = useState<{ text: string; against?: string; moves: number } | null>(null);
  const moveNoteAbortRef = useRef<AbortController | null>(null);
  const moveNoteSeqRef = useRef(0);
  const replayPrimedRef = useRef<{ id: number; payload: any } | null>(null);
  const guideOperationRef = useRef<{ featureId:string; transactionId?:string; startedAt:number; task?:string; expected?:string } | null>(null);
  const normalReviewTrackedRef = useRef(false);
  const normalSearchTrackedRef = useRef<{query:string;startedAt:number;completed?:boolean} | null>(null);
  const practiceSnapshotRef = useRef<FSchedule[] | null>(null);
  const [practiceMode, setPracticeMode] = useState(false);
  /* يتجدّد بعد كل شعبةٍ خاصة تُحفظ: منشئُ الشعبة يبدأ فارغاً للتي بعدها (SpecialSectionBuilder). */
  const [specialRun, setSpecialRun] = useState(0);
  /* مقررٌ عاديٌّ ضغط المستخدمُ أيقونةَ عمليِّه في «موعد»: اختيارٌ على الشاشة وحدها، ويُحفظ على المقرر مع شعبته. */
  const [labPick, setLabPick] = useState(0);
  const [labBusy, setLabBusy] = useState(false);
  /* نطاق بدء التجربة، وهل تغيّر الجدول الحقيقي أثناءها (شارة هادئة بدل محو التجربة). */
  const practiceScopeRef = useRef("");
  const [practiceRealChanged, setPracticeRealChanged] = useState(false);
  /* مرآةٌ متزامنة للوضع: الطلبات غير المتزامنة تقرأ الحال الآن، لا حال لحظة إنشائها. */
  const practiceModeRef = useRef(false);
  practiceModeRef.current = practiceMode;
  const [guideGhostDiff, setGuideGhostDiff] = useState<null | { before:FSchedule; after:FSchedule; conflicts:number; summary:string }>(null);
  const emitGuideResult = useCallback((detail: { featureId:string; ok:boolean; signal?:string; final?:boolean; transactionId?:string; rollbackCommand?:GuideCommand; label?:string; retries?:number; stepCount?:number }) => {
    const operation = guideOperationRef.current;
    const startedAt = operation?.featureId === detail.featureId ? operation.startedAt : Date.now();
    window.dispatchEvent(new CustomEvent("schedule-smart-guide-action-result", { detail: { ...detail, durationMs: Math.max(0, Date.now() - startedAt) } }));
    if (detail.final !== false && operation?.featureId === detail.featureId) guideOperationRef.current = null;
  }, []);
  const isPowerAdmin = Boolean(user?.IsAdminUser || user?.SystemUserId === 1);
  /* من يعدّل الجدول: الإدارة، أو صاحب الشاشة 7 بصفةٍ غير قرائية داخل نطاقه
     (الفلاتر لا تعرض له غير نطاقه). الخادم يبقى الحَكَم على كل كتابة. */
  const canEditSchedule = isPowerAdmin || (permissions.includes(7) && !isReadOnlyRole(user?.Role));
  useEffect(() => () => {
    replayAbortRef.current?.abort();
    replayAbortRef.current = null;
  }, []);
  useEffect(() => {
    if (!rows.length) return;
    let request:any = null;
    try { request = JSON.parse(sessionStorage.getItem("schedule-guide-ghost-preview") || "null"); } catch {}
    if (!request || Date.now() - Number(request.createdAt || 0) > 10 * 60 * 1000) return;
    try { sessionStorage.removeItem("schedule-guide-ghost-preview"); } catch {}
    const before = rows.find(item => Number(item.id) === Number(request.id || request.before?.id || 0)) || request.before;
    const after = request.after;
    if (!before || !after) return;
    const issues = findConflicts([after], rows.filter(item => Number(item.id) !== Number(before.id)), { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()) });
    setGuideGhostDiff({ before, after, conflicts:issues.length, summary:issues.length ? `ستظهر في هذه المعاينة ${countOf(issues.length, AR.conflict)}.` : "لا يظهر تعارض مانع في هذه المعاينة." });
    setReviewFocus(new Set([Number(before.id)]));
    changeView("week");
  // one-shot handoff from «جرّب»; consumed once the real board is ready.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const pointer = window.matchMedia("(pointer: coarse)");
    const sync = () => setPhoneReadOnly(isPhoneDevice());
    sync();
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("orientationchange", sync);
    pointer.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      pointer.removeEventListener?.("change", sync);
    };
  }, []);
  const [filterCollege, setFilterCollege] = useState(0),
    [filterSection, setFilterSection] = useState(0),
    [filterTerm, setFilterTerm] = useState(0),
    /**
     * ── أي فصل تخصّ هذه الصفوف؟ ─────────────────────────────────────────
     *
     * The loader has always refused to PAINT an answer that arrives after the
     * reader moved on. What it never did is clear the board in the meantime,
     * and the skeleton only stood in when there were no rows at all — true on
     * the first load, false on every later one. So changing the term left the
     * previous term's lectures on screen, at full strength and fully live,
     * until the new read came back.
     *
     * A reader who does not notice the small «يقرأ الجدول…» can drag, edit or
     * delete one of them, believing they are working in the term named in the
     * header above. The write would land on the term the row really belongs
     * to — the one they thought they had left.
     *
     * So the rows now carry the scope they were read for, and the board is
     * shown only while that matches what is selected. The skeleton already
     * existed for exactly this beat; it simply was not asked.
     */
    [rowsScope, setRowsScope] = useState(""),
    [visibleLimit, setVisibleLimit] = useState(AGENDA_PAGE_SIZE);
  const activeScheduleWindow = useMemo(() => {
    const sectionId=Number(form.AdSectionId||filterSection||0);
    return scheduleDayWindowMinutes(sections.find(section=>Number(section.AdSectionId)===sectionId));
  },[sections,form.AdSectionId,filterSection]);
  useEffect(() => {
    setStartTimeLimitNotice("");
    setEndTimeLimitNotice("");
  }, [activeScheduleWindow.startTime, activeScheduleWindow.endTime]);
  const scopedTerms = useScopedTerms<AdTerm>(terms, filterCollege, filterSection, filterTerm, setFilterTerm);
  const [agendaNarrow, setAgendaNarrow] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 760px)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 760px)");
    if (!mq) return;
    const on = () => setAgendaNarrow(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const [departmentStartRhythm, setDepartmentStartRhythm] = useState<DepartmentStartRhythm | null>(null);
  const [formStartRhythm, setFormStartRhythm] = useState<DepartmentStartRhythm | null>(null);
  // Every room the department has ever used, plus rooms the coordinator chose
  // to pin. This is deliberately department-wide and term-independent: a room
  // disappearing merely because the term changed made the picker forget the
  // department's own history.
  const [departmentRooms, setDepartmentRooms] = useState<Array<{ building: string; hall: string }>>([]);
  const [copyCollege, setCopyCollege] = useState(0),
    [copySection, setCopySection] = useState(0),
    [copyFromTerm, setCopyFromTerm] = useState(0),
    [copyToTerm, setCopyToTerm] = useState(0),
    // The copy decision is made from the counts; the per-record list is hidden
    // until asked for, so the preview is not a wall of someone else's schedule.
    [copyListOpen, setCopyListOpen] = useState(false),
    [copyPreview, setCopyPreview] = useState<any | null>(null),
    [copyUndoPoint, setCopyUndoPoint] = useState<any | null>(null),
    [previewing, setPreviewing] = useState(false);
  /* قوائمُ الفصل في نماذج الإضافة والنسخ: القاعدةُ نفسها (فصولٌ فيها بيانات للنطاق + أحدثُ فصل). */
  const copyScopedTerms = useScopedTerms<AdTerm>(terms, copyCollege, copySection, 0);
  const formScopedTerms = useScopedTerms<AdTerm>(terms, form.AdCollegeId, form.AdSectionId, 0);
  const [physicsNotice, setPhysicsNotice] = useState(""),
    [undoPoint, setUndoPoint] = useState<any>(null),
    [pendingWriteIds, setPendingWriteIds] = useState<Set<number>>(() => new Set()),
    [, setDecisionFingerprint] = useState<DecisionFingerprint | null>(null),
    [historicalChoice, setHistoricalChoice] = useState<null | { dayLabel: string; picked: string; preferred: string; source: string }>(null),
    // What the server has said about squares the pointer has actually visited
    // during this drag. It refines the local reading; it does not replace it.
    [physicsField, setPhysicsField] = useState<Record<string, string>>({});
  /**
   * Several lectures carried at once.
   *
   * Moving a whole morning an hour later is one intention, and asking someone to
   * express it as six identical drags is asking them to do the computer's work.
   * The «نقل جماعي» toolbar button (or the palette command) arms selection;
   * from then on a tap picks and unpicks, and dragging any picked card carries
   * the set with the same offset.
   */
  const [picking, setPicking] = useState(false);
  const [multiSelect, setMultiSelect] = useState<Set<number>>(new Set());
  const toggleSelect = (id: number) =>
    setMultiSelect(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  /**
   * The card that says the rest.
   *
   * The old one was drawn inside the grid, and the grid clips its own contents,
   * so the name it existed to reveal was the first thing cut off at the edge of
   * a column. This one is measured against the window: it opens beside the card
   * it describes and steps back inside whichever edge it would have crossed.
   */
  /* The hover card lives in its own layer (see WeekPeekLayer): pointing at a
     lecture must not re-render the board that draws every lecture. These two
     handles never change identity, so the card handlers stay stable too. */
  const peekRef = useRef<WeekPeekHandle | null>(null);
  const openPeek = (row: FSchedule, element: HTMLElement | null) => peekRef.current?.open(row, element);
  const closePeek = (rowId: number) => peekRef.current?.close(rowId);

  /**
   * Painting a new appointment straight onto an empty column.
   *
   * Asking for a lecture from ten to half past eleven by opening a form and
   * typing two times is the long way round when the column is right there. A
   * stroke down the empty squares says the day, the hour and the length in one
   * gesture, and the form opens already knowing all three. A single tap is the
   * same stroke of one square, so nothing was taken away.
   */
  const [paint, setPaint] = useState<{ day: DayKey; from: string; to: string; roomCode?: string; roomHall?: string; trackKey?: string } | null>(null);
  const paintRef = useRef<{ day: DayKey; anchor: number; roomCode?: string; roomHall?: string; trackKey?: string } | null>(null);
  /* Where the stroke ended, held open as a card until it is answered or
     dismissed. Saving from here is a deliberate press like any other; nothing
     is written by the gesture itself. */
  const [quick, setQuick] = useState<QuickSeed | null>(null);
  /* «وقت إدخال المواعيد» للبطاقة السريعة أيضاً: يبدأ حين تُفتح، ويُرسل بعد حفظها الناجح وحده. */
  const quickMeter = useRef<EntryMeter | null>(null);
  /**
   * ── The invisible power layer ─────────────────────────────────────────────
   *
   * Everything below adds capability without adding furniture. A reader who
   * never presses a key sees the screen exactly as it was: no new toolbar, no
   * new panel, no badge on a lecture card. A reader who knows the keys reaches
   * the same functions the buttons reach — the same `changeView`, the same
   * `commitMove`, the same undo — because a second implementation of anything
   * here would be a second thing to keep true.
   */
  const viewsStore = useMemo(() => createLocalViewsStore(`schedule-views-${user?.SystemUserId || 0}`), [user?.SystemUserId]);
  const [savedViews, setSavedViews] = useState<ScheduleSavedView[]>(() => {
    try { return viewsStore.list(); } catch { return []; }
  });
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [viewDialog, setViewDialog] = useState<{ mode: "create" | "rename"; view?: ScheduleSavedView } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [offlinePending, setOfflinePending] = useState(() => offlineQueueCount());
  /**
   * ── التغييرات التي رفضها الخادم بعد عودة الاتصال ───────────────────────────
   *
   * They are taken out of the sync queue on purpose — a doomed write must not
   * pin the counter forever — and until now that was the end of them: written
   * to a shelf in browser storage that no screen in the product opened. The
   * person was told sync had finished while their change quietly ceased to
   * exist. This is the reader that shelf never had.
   */
  const [parked, setParked] = useState<ParkedMutation[]>(() => parkedMutations());
  const [parkedOpen, setParkedOpen] = useState(false);
  const [parkedBusy, setParkedBusy] = useState<string | null>(null);
  useEffect(() => subscribeParkedMutations(() => setParked(parkedMutations())), []);
  const syncFlushBusy = useRef(false);
  const [networkOnline, setNetworkOnline] = useState(() => navigator.onLine);
    /* The dock's search button has nothing of its own to search with — it brings
     the reader to the one field that already exists, rather than owning a
     second one that could disagree with it. */
  const searchRef = useRef<HTMLInputElement | null>(null);
  const xraySectionRef = useRef<HTMLElement | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  /**
   * Someone else changed this row while it was open.
   *
   * The versions log could always say what had happened; it could never stop it
   * happening, and the person whose work was overwritten was never told. The
   * write is now refused and both versions are put in front of the reader —
   * theirs, and the one actually in the database — with two plain choices and
   * no default, because choosing for them is exactly the thing that went wrong.
   */
  const [clash, setClash] = useState<{ current: FSchedule; yours: any } | null>(null);
  const paintOpen = useRef<((seed: { day: DayKey; start: string; end: string; x: number; y: number; roomCode?: string; roomHall?: string }) => void) | null>(null);
  useEffect(() => {
    const finish = (event: PointerEvent) => {
      const stroke = paintRef.current;
      paintRef.current = null;
      if (!stroke) return;
      setPaint(current => {
        if (current)
          paintOpen.current?.({
            day: current.day,
            start: current.from,
            end: current.to,
            // Where the hand let go — the card opens there rather than at some
            // fixed corner, so the answer appears where the question was asked.
            x: event.clientX,
            y: event.clientY,
            roomCode: current.roomCode,
            roomHall: current.roomHall,
          });
        return null;
      });
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, []);
  /** يقول سبب المنع ويعيد true إن كان «وضع تجربة» مفعّلاً؛ لكل مسار كتابة لا يُحاكى محلياً. */
  const refuseInPractice = () => {
    if (!practiceModeRef.current) return false;
    setMessage(null);
    setError(PRACTICE_WRITE_BLOCKED);
    return true;
  };
  const graduateNoteRef = useRef("");
  /** «سبقك زميل» لنقلٍ أو سحب: ما أُخذ بكلمات الخادم؛ والبديل يأتي مع ورقة الإصلاح التي تُفتح بعده. */
  const slotTakenWords = (failure: any) => `سبقك زميل ⏱️ ${String(failure?.issues?.[0]?.message || failure?.message || "أُخذ هذا الموضع قبل لحظات")}. لم يتغيّر شيء.`;
  const fetchJson = async (url: string, options?: RequestInit) => {
    const method = String(options?.method || "GET").toUpperCase();
    const mutating = method !== "GET" && method !== "HEAD";
    const queueable = mutating && canQueueScheduleMutation(url, method);
    const readRequest = !mutating;
    telemetryBreadcrumb(`${method} ${url.split("?")[0]}`);
    /* الحاجز الأخير لوضع التجربة: أيّ كتابةٍ فاتت حارسَها تُرفض هنا قبل الشبكة وقبل طابور ما دون الاتصال. */
    if (mutating && practiceModeRef.current && !PRACTICE_READ_POSTS.test(url)) throw new Error(PRACTICE_WRITE_BLOCKED);
    if (mutating && !navigator.onLine) {
      telemetryOffline("schedule.write.offline");
      if (queueable) {
        const queued = enqueueScheduleMutation(url, options || {});
        if (queued) return queuedPseudoResponse(queued);
      }
      throw new Error("أنت الآن دون اتصال. يمكنك متابعة ترتيب المواعيد الموجودة، أما الإنشاء الجديد فيحتاج عودة الاتصال.");
    }
    let res: Response | null = null;
    let lastError: any = null;
    const maxAttempts = readRequest ? 2 : 1;
    const started = performance.now();
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const timeout = new AbortController();
      const timeoutMs = readRequest && attempt === 1 ? 20_000 : 35_000;
      const timer = window.setTimeout(() => timeout.abort(), timeoutMs);
      try {
        res = await fetch(url, { ...options, credentials: options?.credentials || "include", signal: options?.signal ?? timeout.signal });
        telemetryApi(url.split("?")[0], performance.now() - started, res.status, res.ok);
        lastError = null;
        break;
      } catch (error: any) {
        lastError = error;
        const elapsed = performance.now() - started;
        telemetryError(url.split("?")[0], error, elapsed);
        const externalAbort = Boolean(options?.signal && options.signal.aborted);
        if (queueable && !externalAbort) {
          const queued = enqueueScheduleMutation(url, options || {});
          if (queued) {
            window.clearTimeout(timer);
            return queuedPseudoResponse(queued);
          }
        }
        const timedOut = error?.name === "AbortError" && timeout.signal.aborted;
        if (readRequest && timedOut && attempt < maxAttempts && !externalAbort) {
          window.clearTimeout(timer);
          continue;
        }
        if (timedOut) {
          throw new Error(readRequest
            ? "الخدمة أبطأ من المعتاد في قراءة هذا الجدول. أعدت المحاولة تلقائياً، لكن الرد لم يصل بعد. حدّث الصفحة أو أعد المحاولة بعد قليل."
            : "الخادم تأخر في تثبيت هذا التغيير. إن كانت العملية قابلة للمزامنة فقد حُفظت محلياً، وإلا فلم يُعتمد أي تغيير بعد.");
        }
        throw error;
      } finally {
        window.clearTimeout(timer);
      }
    }
    if (!res) throw lastError || new Error("تعذر الوصول إلى الخدمة حالياً.");
    const body = await res.text();
    let data: any = {};
    if (body) {
      try { data = JSON.parse(body); }
      catch {
        const parseError = new Error(res.ok ? "وصل رد غير متوقع من الخادم. أعد المحاولة بعد لحظات." : `الخادم مشغول حالياً (${res.status}). أعد المحاولة بعد قليل.`);
        telemetryError("response.parse", parseError, performance.now() - started);
        throw parseError;
      }
    }
    /* كتابةٌ ناجحة في الجدول: ما حُفظ من قراءاتٍ سابقة (لقطة عامل الخدمة والقراءة المسبقة) صار قديماً. */
    if (res.ok && mutating && url.startsWith("/api/schedules")) void forgetScheduleReads();
    /* ── مخالفةُ لائحةٍ لا تمنع: سؤالٌ صريح ثم الطلبُ نفسه (ملاحظتا المالك 10 و20) ──
       كلُّ حفظٍ من هذه الشاشة يمرّ من هنا: النموذج، والبطاقة السريعة، والسحب، وحجزُ الطلب. «تراجع» لا يكتب شيئاً. */
    const refusalIssues = mutating ? regulationIssuesOf(res.status, data) : null;
    if (refusalIssues) {
      const marked = withRegulationException(options?.body);
      const choice = marked ? await askRegulationException(refusalIssues, graduateNoteRef.current || undefined) : false;
      if (choice) return fetchJson(url, { ...options, body: withRegulationException(options?.body, choice.reason) || marked! });
      const declined: any = new Error(marked ? REGULATION_EXCEPTION_DECLINED : String(data.error || REGULATION_EXCEPTION_DECLINED));
      declined.code = data.code;
      declined.regulation = refusalIssues;
      throw declined;
    }
    if (!res.ok) {
      const failure: any = new Error(data.error || `تعذر إتمام العملية (${res.status}).`);
      /* The blockers the server listed are the whole substance of a refusal.
         Dropping them left the caller with one stitched sentence and no way to
         show a wall per line. */
      if (Array.isArray(data?.conflicts) && data.conflicts.length) failure.conflicts = data.conflicts;
      failure.status = res.status;
      if (data?.code) failure.code = data.code;
      if (Array.isArray(data?.issues)) failure.issues = data.issues;
      if (Array.isArray(data?.holds)) failure.holds = data.holds;
      if (Array.isArray(data?.changes)) failure.changes = data.changes;
      /* تعديلٌ بلا إصدار على صفٍّ له إصدار: لا يُترك خطأً خاماً؛ يُحدَّث الجدول بصمت فيعرف المستخدم ما تغيّر ويعيد المحاولة. */
      if (res.status === 409 && data?.code === "rev-required") {
        failure.message = "تغيّر هذا الموعد منذ فتحته؛ حدّثتُ الجدول. راجعه وأعد المحاولة.";
        void loadRowsRef.current?.({ silent: true })?.catch?.(() => undefined);
      }
      if (res.status === 409 && data?.conflict === "revision") {
        failure.revisionConflict = true;
        failure.current = data.current;
        failure.yours = data.yours;
      }
      throw failure;
    }
    return data;
  };
  /**
   * القسمُ صاحبُ القرار (A2): موعدٌ حجزه طلبُ أستاذٍ ينتظرك لا يقفل عليك — سؤالٌ واحدٌ
   * ثم تُعاد العمليةُ نفسُها (حفظاً أو حذفاً) متجاوزةً حجزَ ذلك الطلب وحده.
   */
  const withRequestHoldPrompt = async <T,>(send: (overrideRequestHolds?: string[]) => Promise<T>, verb = "التعديل", draft?: Partial<FSchedule>): Promise<T> => {
    try { return await send(); }
    catch (failure: any) {
      if (failure?.code !== "request-hold" || !Array.isArray(failure.holds) || !failure.holds.length) throw failure;
      const draftCourse = draft ? courseById.get(Number(draft.AdCourseId)) : undefined;
      const patternEnd = draft?.fstarttime ? regulationEnd(draftCourse, ["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"].filter(day => Boolean((draft as any)[day])) as any, draft.fstarttime) : "";
      const choice = await askRequestHold({ holds: failure.holds, verb, draft, patternEnd });
      if (!choice) throw new Error("لم يتغيّر شيء: الموعد ما زال محجوزاً للطلب.");
      /* «ثبّت الطلب» لبند تعديل: الموعدُ القائم هو الذي ينتقل — لا صفٌّ ثانٍ — فيُغلق البندُ كما لو اعتُمد. */
      const moved = choice === "fix" && draft ? (failure.holds as RequestHold[]).find(hold => hold.action === "change" && hold.rowId) : undefined;
      if (moved && editId !== moved.rowId) {
        const original = rows.find(row => Number(row.id) === Number(moved.rowId)) || null;
        const updated: any = await fetchJson(`/api/schedules/${moved.rowId}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...draft, id: undefined, SCode: moved.sectionCode, rev: moved.rowRev, overrideRequestHolds: [moved.requestId] }),
        });
        /* الحفظُ صار تعديلاً لا إضافة: يعود معه الصفُّ الأصلي ليستعيده «تراجع» بدل أن يحذفه. */
        return { ...updated, movedFromRow: original } as T;
      }
      if (choice === "reject") {
        const revisions = new Map<string, number>();
        for (const hold of failure.holds as RequestHold[]) {
          if (hold.itemIndex == null) continue;
          const decided: any = await fetchJson(`/api/instructor-requests/${hold.requestId}/decide`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemIndex: hold.itemIndex, itemId: hold.itemId, requestRevision: revisions.get(hold.requestId) ?? hold.requestRevision, state: "rejected", reasonCode: "department", note: "استخدم القسم هذا الوقت." }),
          });
          revisions.set(hold.requestId, Number(decided?.requestRevision));
        }
        return withRequestHoldPrompt(send, verb, draft);
      }
      return send([...new Set<string>(failure.holds.map((hold: any) => String(hold.requestId)))]);
    }
  };
  const deleteScheduleRow = async (id: number | string, rev?: number) => {
    /* الإصدار المرئي يُرسل مع الحذف (409 إن عُدّل بعده). */
    const hasRev = Number.isFinite(Number(rev)) && rev !== undefined;
    const result = await withRequestHoldPrompt(overrideRequestHolds => fetchJson(`/api/schedules/${id}`, overrideRequestHolds || hasRev
      ? { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(overrideRequestHolds ? { overrideRequestHolds } : {}), ...(hasRev ? { rev } : {}) }) }
      : { method: "DELETE" }), "الحذف");
    /* ذاكرةُ أسبوع الأستاذ تُنسي الصفَّ المحذوف فوراً: لا يُحسب في النصاب حتى الفتحة التالية. */
    forgetMiniWeekRows([id]);
    return result;
  };
  /**
   * The department's own courses, not the university's — added, not swapped in.
   *
   * Resolving a course id to a name needed the catalogue, and the catalogue was
   * fetched whole — fourteen hundred records to name the forty that belong to
   * the open department. Once a department is chosen its slice is fetched
   * instead, which is the same information at a fortieth of the weight.
   *
   * But the slice used to *replace* the catalogue, and that quietly emptied the
   * editor: open a lecture whose course or instructor belongs anywhere else and
   * the select had no option to match its value, so the course, its code and
   * the instructor all showed blank — the record looked erased, and touching
   * the course list then really did erase it. The slice is now merged over what
   * is already known, so a narrower view never removes a name the form still
   * has to display.
   */
  const mergeById = <T,>(current: T[], incoming: T[], id: (row: T) => number, name: (row: T) => string) => {
    const merged = new Map<number, T>(current.map(row => [id(row), row] as const));
    incoming.forEach(row => merged.set(id(row), row));
    return sortByName([...merged.values()], name as any);
  };
  const loadLookups = async () => {
    const [c, s, rawTerms] = await Promise.all([
      fetchJson("/api/colleges"),
      fetchJson("/api/sections"),
      fetchJson("/api/terms"),
    ]);
    const t = sortTermsNewest<AdTerm>(rawTerms);
    setColleges(sortByName(c, (row:any)=>row.AdCollegeName));
    setSections(sortByName(s, (row:any)=>row.AdSectionName));
    setTerms(t);
    return { colleges: c as AdCollege[], sections: s as AdSection[], terms: t as AdTerm[] };
  };

  // Room history follows the form's department while editing, otherwise the
  // department currently open on the board. Declared before the room helpers so
  // their dependency arrays never touch a later (TDZ) binding during render.
  const roomScopeCollegeId = Number((editor !== "index" ? form.AdCollegeId : 0) || filterCollege || 0);
  const roomScopeSectionId = Number((editor !== "index" ? form.AdSectionId : 0) || filterSection || 0);

  /**
   * What the campus actually contains, learned from the schedule.
   *
   * There is no room catalogue to read, but every appointment ever written
   * names a building and a hall, which is the same information seen from the
   * other side. Typing a building therefore offers the halls that exist in it
   * instead of leaving an empty box and a guess.
   */
  const estate = useMemo(() => {
    const map = new Map<string, { label: string; halls: Map<string, string> }>();
    // The endpoint already merges historical schedule rooms with explicitly
    // pinned rooms. Do not seed this from the current term: doing so was the
    // root cause of valid old rooms vanishing from the picker.
    departmentRooms.forEach(item => {
      const room = roomIdentity(item.building, item.hall);
      if (!room.buildingKey || !room.hallKey) return;
      if (!map.has(room.buildingKey)) map.set(room.buildingKey, { label: room.building, halls: new Map() });
      map.get(room.buildingKey)!.halls.set(room.hallKey, room.hall);
    });
    return map;
  }, [departmentRooms]);
  const buildingOptions = useMemo(() => [...estate.values()].map(item => item.label).sort(byRoomPart), [estate]);
  const hallOptions = useMemo(() => {
    const code = normalizeRoomToken(form.AdRoomCode);
    if (!code) return [] as string[];
    return [...(estate.get(code)?.halls.values() || [])].sort(byRoomPart);
  }, [estate, form.AdRoomCode]);
  /* The same reading, asked about any building rather than the form's — the
     quick card names its own building and needs the halls that go with it. */
  const hallsOf = useCallback(
    (building: string) => [...(estate.get(normalizeRoomToken(building))?.halls.values() || [])].sort(byRoomPart),
    [estate],
  );
  const roomKnown = useCallback((building: string, hall: string) => {
    const buildingKey = normalizeRoomToken(building);
    const hallKey = normalizeRoomToken(hall);
    if (!buildingKey || !hallKey) return false;
    return estate.get(buildingKey)?.halls.has(hallKey) === true;
  }, [estate]);


  /**
   * The next section number, offered rather than imposed.
   *
   * Sections of one course run 501, 502, 503. Typing that sequence by hand is
   * the kind of work a person should never be doing, but guessing wrong is
   * worse than not guessing — so the number is filled in only while the field
   * is still untouched for this course, and anything typed by hand wins.
   */
  /* ── رقمُ الشعبة من نطاق النموذج نفسه، لا من اللوحة وحدها (المالك 2026-11-08) ──────────
     كانت الشعبة الجديدة تُقترح من صفوف اللوحة المحمّلة: لوحةٌ لقسمٍ أو فصلٍ آخر، أو لم تُحدَّث بعد إضافةٍ من
     جهازٍ آخر، فلا ترى شعبة المقرّر 501 القائمة — فيُفتح «موعد جديد» وفيه «501» ويمنعه سقفُ الساعات لأنه
     يُحسب مع تلك الشعبة. يُقرأ الآن جدولُ نطاق النموذج (الكلية والقسم والفصل) عند فتحه، ويُضمّ إلى اللوحة. */
  const [formScopeRows, setFormScopeRows] = useState<{ key: string; rows: FSchedule[] }>({ key: "", rows: [] });
  const formScopeKey = editor !== "index" && Number(form.AdCollegeId) && Number(form.AdSectionId) && (Number(form.AdTermId) || filterTerm)
    ? `${Number(form.AdCollegeId)}|${Number(form.AdSectionId)}|${Number(form.AdTermId) || filterTerm}` : "";
  useEffect(() => {
    if (!formScopeKey) return;
    const [collegeId, sectionId, termId] = formScopeKey.split("|");
    let alive = true;
    fetchJson(`/api/schedules?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`)
      .then((data: any) => { if (alive && Array.isArray(data)) setFormScopeRows({ key: formScopeKey, rows: data }); })
      .catch(() => { /* اللوحة وحدها تبقى مصدر الاقتراح، والخادمُ يقول الرقم الحرّ إن منع. */ });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formScopeKey, editor]);
  /* ── سجلّ أرقام الفصل: رقمٌ حُذف لا يعود (registrarNumbering) ──────────────────
     يُقرأ لنطاق النموذج ولنطاق اللوحة، ويُضمّ إلى صفوفهما عند اقتراح الرقم التالي. */
  const [sectionLedgers, setSectionLedgers] = useState<Record<string, SectionNumberLedger>>({});
  const boardScopeKey = filterCollege && filterSection && filterTerm ? `${filterCollege}|${filterSection}|${filterTerm}` : "";
  /* السجلّ لا يُحفظ مرّةً ثم يُنسى: كلُّ تغيّرٍ في صفوف اللوحة (إضافةٌ وحذفٌ وتعديلٌ وتراجعٌ وعملياتٌ جماعية)
     يضمّ أرقامها إليه محلياً فوراً — فرقمٌ رأته اللوحة لا يعود بعد حذفه — ثم يُقرأ السجلّ من الخادم من جديد. */
  useEffect(() => {
    setSectionLedgers(previous => mergeLedgersFromRows(previous, [...rows, ...formScopeRows.rows]));
    const keys = [formScopeKey, boardScopeKey].filter(Boolean);
    let alive = true;
    for (const key of new Set(keys)) {
      const [collegeId, sectionId, termId] = key.split("|");
      fetchJson(`/api/schedules/section-numbers?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`)
        .then((data: any) => { if (alive && data?.courses) setSectionLedgers(previous => mergeLedgers(previous, key, data.courses)); })
        .catch(() => { /* بلا سجلّ يبقى الاقتراح من صفوف الجدول وحدها */ });
    }
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formScopeKey, boardScopeKey, rows, formScopeRows]);
  const ledgerForTerm = (termId: number): SectionNumberLedger => {
    const merged: SectionNumberLedger = {};
    for (const [key, ledger] of Object.entries(sectionLedgers)) {
      if (!key.endsWith(`|${termId}`)) continue;
      for (const [course, max] of Object.entries(ledger)) merged[course] = Math.max(merged[course] || 0, Number(max) || 0);
    }
    return merged;
  };
  /* «جديدة · بانتظار رقم التسجيل»: شعبةٌ بلا رقمٍ مرجعي في نطاقٍ يحمل أرقام التسجيل (لا في جدولٍ لم يُستورد منه قط). */
  const crnScopes = useMemo(() => new Set(rows.filter(row => String((row as any).referenceNumber || "").trim()).map(row => `${row.AdCollegeId}|${row.AdSectionId}|${row.AdTermId}`)), [rows]);
  const awaitingNumber = (row: FSchedule) => crnScopes.has(`${row.AdCollegeId}|${row.AdSectionId}|${row.AdTermId}`) && awaitingRegistrarNumber(row as any);
  const AwaitingBadge = ({ row }: { row: FSchedule }) => awaitingNumber(row)
    ? <span className="awaiting-crn" title="أُضيفت عندكم، ولم يظهر رقمها المرجعي في ملف التسجيل بعد">جديدة · بانتظار رقم التسجيل</span> : null;
  const boardRowsForCode = rows;
  const nextSectionCode = (courseId: number, termId: number, excludeId?: number | null) => {
    /* «rows» هنا: اللوحة + جدول نطاق النموذج حين وصل لنطاقه نفسه. */
    const rows = formScopeRows.key && formScopeRows.key === formScopeKey ? [...boardRowsForCode, ...formScopeRows.rows] : boardRowsForCode;
    return nextCourseSectionCode(rows, courseId, termId, excludeId, ledgerForTerm(termId));
  };

  const sectionAutofilled = useRef(false);
  /* وصل جدولُ النطاق بعد اختيار المقرّر: رقمٌ اقترحه النموذج (لم يكتبه أحد) يُصحَّح إلى الحرّ التالي. */
  useEffect(() => {
    if (editor !== "create" || !sectionAutofilled.current || !Number(form.AdCourseId) || formScopeRows.key !== formScopeKey) return;
    const suggested = nextSectionCode(Number(form.AdCourseId), Number(form.AdTermId) || filterTerm || 0, null);
    if (suggested && suggested !== String(form.SCode || "")) setForm(previous => ({ ...previous, SCode: suggested }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formScopeRows, editor, form.AdCourseId]);
  const sectionHint = useMemo(() => {
    const courseId = Number(form.AdCourseId || 0);
    if (!courseId) return undefined;
    const termId = Number(form.AdTermId) || filterTerm || 0;
    const taken = rows.filter(row => Number(row.AdCourseId) === courseId && Number(row.AdTermId) === termId).length;
    const suggested = nextSectionCode(courseId, termId, editId);
    return taken
      ? `عدد الشعب المسجّلة: ${taken.toLocaleString("ar-KW-u-nu-latn")} — الشعبة المقترحة: ${Number(suggested).toLocaleString("ar-KW-u-nu-latn")}`
      : `أول شعبة لهذا المقرر — الشعبة المقترحة: ${Number(suggested).toLocaleString("ar-KW-u-nu-latn")}`;
  }, [form.AdCourseId, form.AdTermId, filterTerm, rows, editId]);

  /** What the chosen days mean for the length of this lecture. */
  const dayPatternNote = useMemo(() => {
    const chosen = days.filter(day => (form as any)[day.key]).map(day => day.key as RegDayKey);
    const advice = adviseDayPattern(chosen, form.fstarttime, form.fendtime);
    return advice?.note;
  }, [form.fsunday, form.fmonday, form.ftuesday, form.fwednesday, form.fthursday, form.fstarttime, form.fendtime]);

  const [visitingIds, setVisitingIds] = useState<Set<number>>(new Set());
  /* من يُدرِّس هذا الفصل من المنتدبين؛ أما `visitingIds` فمن صفتُهم منتدب (دائمة) لتُرسم شارتهم. */
  const [visitingRosterIds, setVisitingRosterIds] = useState<Set<number>>(new Set());
  /* «منتدب» للنموذج المفتوح: القسمُ والفصلُ اللذان يحفظ فيهما النموذج قد يخالفان اللوحة المعروضة
     (المشرف يحرّر قسماً آخر)، فإن طابقاها فالقائمةُ المحمّلة مع اللوحة هي المرجع، وإلا فالقائمةُ الموحّدة. */
  const formLookupTerm = Number(form.AdTermId) || filterTerm;
  const { lookup: visitingLookupData, isVisiting: lookupVisiting } = useVisitingLookup(formLookupTerm);
  const formVisiting = (instructorId: unknown) => {
    const id = Number(instructorId) || 0;
    if (!id) return false;
    const college = Number(form.AdCollegeId) || filterCollege, section = Number(form.AdSectionId) || filterSection;
    if (college === Number(filterCollege) && section === Number(filterSection) && formLookupTerm === Number(filterTerm)) return visitingIds.has(id);
    return lookupVisiting(id, college, section);
  };

  // The roster is a term-membership list; this toolbar, however, filters the
  // timetable itself. Count only visitors who actually have at least one row in
  // the currently loaded board, so the chip can never promise "2 visitors" and
  // then open an empty timetable merely because two roster names have no
  // appointment yet.
  const scheduledVisitingIds = useMemo(() => {
    if (!visitingIds.size || !rows.length) return new Set<number>();
    const scheduledInstructorIds = new Set(rows.map(row => Number(row.AdInstructorId)).filter(Boolean));
    return new Set([...visitingIds].filter(id => scheduledInstructorIds.has(Number(id))));
  }, [rows, visitingIds]);
  useEffect(() => {
    if (visitingOnly && !scheduledVisitingIds.size) setVisitingOnly(false);
  }, [visitingOnly, scheduledVisitingIds]);

  /* منتدبو هذا الفصل في المنتقي: من اختيروا له، ومن له فيه موعدٌ قائم فعلاً. */
  const pickerVisitingRosterIds = useMemo(() => new Set([...visitingRosterIds, ...scheduledVisitingIds]), [visitingRosterIds, scheduledVisitingIds]);

  /** The department's own staff, ordered by how much of it they carry. */
  const departmentInstructorIds = useMemo(() => {
    const load = new Map<number, number>();
    rows.forEach(row => {
      const id = Number(row.AdInstructorId);
      if (id) load.set(id, (load.get(id) || 0) + 1);
    });
    const scheduled = [...load.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const scopedRoster = instructors.map(person => Number(person.AdInstructorId)).filter(Boolean);
    // The section roster is a department fact, not a current-term fact. A new
    // term may have zero rows and must still show every professor in the section.
    return [...new Set([...scheduled, ...scopedRoster, ...visitingRosterIds])];
  }, [rows, instructors, visitingRosterIds]);

  /**
   * A whole working day to change your mind.
   *
   * Every save here was final, which makes people hesitate before doing the
   * ordinary thing — and hesitation is what makes a tool feel heavy. So the
   * inverse of each change is kept: deleting what was created, restoring what
   * was edited, re-creating what was deleted, sending a moved card home.
   *
   * A minute was too short to be trusted — the coordinator notices the mistake
   * after the next three saves, not during. The reversal is therefore written
   * as plain request steps rather than a closure, which means it survives a
   * reload and can wait until the end of the day. The floating bar still leaves
   * after a few seconds so it never sits in the way; the day's log stays behind
   * it. Nothing carries over to tomorrow: a schedule someone has slept on is
   * not something to silently rewind.
   */
  const undoKey = `schedule-undo-log-${user?.SystemUserId || 0}`;
  const [undoLog, setUndoLog] = useState<UndoEntry[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(undoKey) || "[]");
      return Array.isArray(stored) ? stored.filter((item: UndoEntry) => item?.at && isToday(item.at)) : [];
    } catch { return []; }
  });
  const [undoBusy, setUndoBusy] = useState<string | null>(null);
  const [undoBarId, setUndoBarId] = useState<string | null>(null);
  const [undoLogOpen, setUndoLogOpen] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(undoKey, JSON.stringify(undoLog.slice(0, UNDO_LOG_LIMIT))); } catch {}
  }, [undoLog, undoKey]);
  // Yesterday's log is dropped as soon as the tab notices the date has changed.
  useEffect(() => {
    const prune = () => setUndoLog(current =>
      current.some(item => !isToday(item.at)) ? current.filter(item => isToday(item.at)) : current);
    const timer = window.setInterval(prune, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!undoBarId) return;
    const timer = window.setTimeout(() => setUndoBarId(null), UNDO_BAR_MS);
    return () => window.clearTimeout(timer);
  }, [undoBarId]);
  const pendingUndo = useMemo(() => undoLog.filter(item => !item.usedAt), [undoLog]);
  const undoEntryMeta = (entry: UndoEntry) => {
    const step = entry.steps[0] as any;
    const idMatch = String(step?.url || "").match(/\/api\/schedules\/(\d+)/);
    const affected = idMatch ? rows.find(r => r.id === Number(idMatch[1])) : null;
    const courseId = Number(affected?.AdCourseId || step?.body?.AdCourseId || 0);
    /* الأستاذُ هو صاحبُ الموعد الآن لا قبل التعديل: جسمُ خطوة التراجع يحمل الحالَ السابقة، فكان السجلُّ
       يذكر أستاذاً كان ثم رُفع عنه الموعد (وربما متقاعداً). فإن لم يبقَ الصفّ (حُذف) فجسمُ الخطوة هو آخرُ حالٍ له. */
    const instrId = Number(affected?.AdInstructorId || step?.body?.AdInstructorId || 0);
    const person = instructorById.get(instrId);
    const collegeId = Number(affected?.AdCollegeId || step?.body?.AdCollegeId || entry.scope?.c || 0);
    return {
      courseName: courseById.get(courseId)?.CourseName || affected?.AdCourseName || "",
      whoName: person?.AdInstructorName || "",
      visiting: Boolean(instrId && visitingIds.has(instrId)),
      retired: person?.AdInstructorStatus === "retired",
      campus: campusOf(colleges.find(college => Number(college.AdCollegeId) === collegeId)?.AdCollegeName),
    };
  };
  const printUndoReport = () => {
    if (typeof window === "undefined") return;
    if (showPwaPrintHelp()) return;
    const root=document.documentElement;
    root.dataset.printKind="change-log";
    const clear=()=>{delete root.dataset.printKind;window.removeEventListener("afterprint",clear);};
    window.addEventListener("afterprint",clear,{once:true});
    window.print();
    window.setTimeout(clear,2500);
  };
  /**
   * The day's log introduces itself once, then gets out of the way.
   *
   * A permanent labelled chip in the corner is a label a reader learns in the
   * first minute and then reads for the rest of the year. It says its name the
   * first time it appears on this browser, and afterwards it is the icon and the
   * count — the same target, a third of the ink.
   */
  const [logNamed, setLogNamed] = useState<boolean>(() => {
    try { return localStorage.getItem("schedule-log-named") === "1"; } catch { return false; }
  });
  useEffect(() => {
    if (logNamed || !pendingUndo.length) return;
    const timer = window.setTimeout(() => {
      setLogNamed(true);
      try { localStorage.setItem("schedule-log-named", "1"); } catch {}
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [logNamed, pendingUndo.length]);
  const undoAction = useMemo(
    () => (undoBarId ? undoLog.find(item => item.id === undoBarId && !item.usedAt) || null : null),
    [undoBarId, undoLog],
  );
  const runUndoEntry = async (entry: UndoEntry) => {
    if (showMobileReadOnlyGate()) return;
    if (refuseInPractice()) return;
    if (entry.usedAt || undoBusy) return;
    // Anything but the newest change may sit under later edits to the same row,
    // so what the reversal will actually do is stated plainly before it runs.
    const newest = pendingUndo[0];
    if (newest && newest.id !== entry.id && !(await visualConfirm({
      title: "تراجع عن تغيير أقدم",
      message: `«${entry.label}» ليس آخر تغيير.
التراجع عنه يعيد الصفوف المعنية إلى حالتها قبله ويلغي ما جرى عليها بعده.`,
      confirmLabel: "تراجع",
      tone: "warning",
    }))) return;
    /* السجل لكل مستخدم/يوم لا لكل نطاق: التراجع عن تغيير في قسم/فصل آخر يُرفض
       بكلمات واضحة بدل أن يكتب في نطاق لا يراه المستخدم الآن. */
    if (entry.scope && (Number(entry.scope.c) !== Number(filterCollege) || Number(entry.scope.s) !== Number(filterSection) || Number(entry.scope.t) !== Number(filterTerm))) {
      setError("هذا التغيير جرى في قسم أو فصل آخر. افتح ذلك النطاق ثم تراجع عنه من هناك.");
      return;
    }
    /* التراجع الأحدث يحمل الإصدار الذي أنتجه تغييرك (إصدار اللقطة + 1)؛ إن تقدّم
       الصف عنه فقد عدّله زميل بعدك، والكتابة فوقه كانت ستمحو تعديله بصمت. */
    if (newest && newest.id === entry.id) {
      const idOf = /^\/api\/schedules\/(\d+)$/;
      const overtaken = entry.steps.find(step => {
        if (step.method !== "PUT" || !step.body || !Number.isFinite(Number(step.body.rev))) return false;
        const match = idOf.exec(step.url);
        const live = match ? rows.find(item => Number(item.id) === Number(match[1])) : undefined;
        return Boolean(live) && Number(live!.rev || 0) > Number(step.body.rev) + 1;
      });
      if (overtaken) {
        setError("عُدّل هذا الموعد بعد تغييرك (ربما من زميل). حدّث الجدول وراجعه قبل التراجع كي لا يضيع تعديله.");
        return;
      }
    }
    setUndoBusy(entry.id);
    setError(null);
    try {
      /* An undo of moves goes back through the same atomic door the moves came
         in by — all restored or none, with the server judging conflicts. That
         door only carries a PLACEMENT (days, time, hall), so it is used only
         when a placement is all that changed. An editor edit — the instructor,
         the course, the section — used to go through it too: the time came
         back, the instructor did not, and the bar still said «تم التراجع».
         Such a step is now restored whole, against the row's current revision,
         and success is only announced when every step came back. */
      const scheduleStep = /^\/api\/schedules\/(\d+)$/;
      const currentOf = (step: UndoStep) => {
        const match = scheduleStep.exec(step.url);
        return match ? rows.find(item => Number(item.id) === Number(match[1])) : undefined;
      };
      const allPlacements = entry.steps.length > 0 &&
        entry.steps.every(step => step.method === "PUT" && scheduleStep.test(step.url) && step.body
          && undoStepIsPlacementOnly(step.body, currentOf(step)));
      if (allPlacements) {
        await fetchJson("/api/schedules/move-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            strict: false,
            moves: entry.steps.map(step => ({
              id: Number(scheduleStep.exec(step.url)![1]),
              rev: currentOf(step)?.rev,
              fields: {
                fsunday: Boolean(step.body.fsunday),
                fmonday: Boolean(step.body.fmonday),
                ftuesday: Boolean(step.body.ftuesday),
                fwednesday: Boolean(step.body.fwednesday),
                fthursday: Boolean(step.body.fthursday),
                fstarttime: step.body.fstarttime,
                fendtime: step.body.fendtime,
                AdRoomCode: step.body.AdRoomCode,
                AdRoomHall: step.body.AdRoomHall,
                buildingId: step.body.buildingId ?? null,
                roomId: step.body.roomId ?? null,
                locationStatus: step.body.locationStatus ?? null,
              },
            })),
          }),
        });
      } else {
        let restored = 0;
        try {
          for (const step of entry.steps) {
            const current = step.method === "PUT" ? currentOf(step) : undefined;
            /* The snapshot carries the revision it was taken at; the row has
               moved on since (that is what is being undone), so the restore is
               sent against the revision the coordinator is looking at now. */
            const body = current && step.body ? { ...step.body, rev: current.rev } : step.body;
            await fetchJson(step.url, {
              method: step.method,
              ...(body === undefined
                ? {}
                : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
            });
            restored += 1;
            if (step.method === "DELETE") forgetMiniWeekRows([Number(step.url.split("/").pop())]);
            const forgotten = /^\/api\/schedules\/lab-course\/(\d+)\/forget$/.exec(step.url);
            if (forgotten) markCourseLab(Number(forgotten[1]), false);
          }
        } catch (stepError: any) {
          await loadRows();
          throw new Error(restored
            ? `تراجعٌ ناقص: أُعيد ${countOf(restored, AR.change)} من ${countOf(entry.steps.length, oblique(AR.change))} — ${friendlyError(stepError)}`
            : friendlyError(stepError));
        }
      }
      setUndoLog(current => current.map(item => (item.id === entry.id ? { ...item, usedAt: Date.now() } : item)));
      if (undoBarId === entry.id) setUndoBarId(null);
      await loadRows();
      setMessage(`تم التراجع: ${entry.label}`);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setUndoBusy(null);
    }
  };
  const offerUndo = (label: string, steps: UndoStep[]) => {
    if (!steps.length) return "";
    const entry: UndoEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      label, at: Date.now(), steps,
      scope: { c: Number(filterCollege) || 0, s: Number(filterSection) || 0, t: Number(filterTerm) || 0 },
    };
    setUndoLog(current => [entry, ...current].slice(0, UNDO_LOG_LIMIT));
    setUndoBarId(entry.id);
    // The id goes back to the caller so the moved card itself can wear it.
    return entry.id;
  };
  /* Takes back an undo entry that was offered optimistically when the server then
     refuses the move — so a rejected move leaves no phantom undo bar or pill. */
  const revokeUndo = (id: string) => {
    if (!id) return;
    setUndoLog(current => current.filter(item => item.id !== id));
    setUndoBarId(current => (current === id ? null : current));
  };
  // A saved row, reduced to the one request that would put it back as it was.
  const restoreStep = (snapshot: FSchedule): UndoStep => {
    const body: any = { ...snapshot };
    delete body.id;
    delete body.AdCourseName;
    return { method: "PUT", url: `/api/schedules/${snapshot.id}`, body };
  };

  /**
   * What each course has habitually been, read from every term on record.
   *
   * Loaded once per department and reused by the editor, the review and the
   * suggestions — so the product stops treating "how this course is taught" as
   * something the coordinator must retype every term.
   */
  const [nature, setNature] = useState<Map<number, CourseNature>>(new Map());
  useEffect(() => {
    if (!filterSection) { setNature(new Map()); return; }
    let alive = true;
    const cancelIdle = whenIdle(() => {
    fetch(`/api/courses/nature?sectionId=${filterSection}`)
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!alive || !data?.nature) return;
        setNature(new Map(Object.entries(data.nature).map(([id, value]) => [Number(id), value as CourseNature])));
      })
      .catch(() => undefined);
    });
    return () => { alive = false; };
  }, [filterSection]);

  /**
   * Who is seconded to this department this term.
   *
   * The roster exists and is edited, but the schedule never read it, so the
   * distinction it records was invisible exactly where it matters — on the
   * timetable, beside the name. A seconded colleague is scheduled differently
   * from a permanent one, and a coordinator should not have to remember which
   * is which.
   */

  const [reviewOpen, setReviewOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  /* اللسانُ الذي تُفتح عليه «أدوات الجدول» (شارتا التخطيط والطلب الفعلي، و«استيراد» من الحالة الفارغة). */
  const [transferTab, setTransferTab] = useState<ScheduleToolTab | undefined>(undefined);
  /**
   * بديل اليوم — dated one-day facts over a lecture (cancel / cover).
   *
   * Built, tested and deliberately WITHDRAWN from the interface for now: the
   * department is not ready to run day-level exceptions, and a door nobody is
   * meant to open should not be visible. The component, its server routes and
   * the calendar's EXDATE support all remain intact and unreferenced from the
   * UI, so turning this flag to `true` is the whole of switching it on.
   * (Same pattern as TEAM_NOTES_ENABLED.)
   */
  const [dayToolRow, setDayToolRow] = useState<FSchedule | null>(null);
  /* متى نلتقي؟ — the committee-window finder over this term's own schedules. */
  const [meetingOpen, setMeetingOpen] = useState(false);
  /** Appointments the review asked to see; they glow until something else happens. */
  const [reviewFocus, setReviewFocus] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!reviewFocus.size) return;
    const timer = window.setTimeout(() => setReviewFocus(new Set()), 20000);
    return () => window.clearTimeout(timer);
  }, [reviewFocus]);
  // Every lecture is now always present as a real card.  Review therefore has
  // one job only: bring that existing card into view; there is no density band
  // to open and no alternate representation to reconcile.
  useEffect(() => {
    if (!reviewFocus.size || viewMode !== "week") return;
    const raf = window.requestAnimationFrame(() => window.setTimeout(() => {
      const card = document.querySelector<HTMLElement>(".week-event.review-flagged");
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60));
    return () => window.cancelAnimationFrame(raf);
  }, [reviewFocus, viewMode]);
  const [previousTermRows, setPreviousTermRows] = useState<FSchedule[]>([]);
  useEffect(() => {
    if (!reviewOpen || !filterTerm) return;
    const earlier = terms
      .map(term => Number(term.AdTermId) || 0)
      .filter(id => id < Number(filterTerm))
      .reduce((max, id) => Math.max(max, id), 0);
    if (!earlier) { setPreviousTermRows([]); return; }
    const query = new URLSearchParams({ termId: String(earlier) });
    if (filterCollege) query.set("collegeId", String(filterCollege));
    if (filterSection) query.set("sectionId", String(filterSection));
    fetch(`/api/schedules?${query}`)
      .then(response => (response.ok ? response.json() : []))
      .then(data => setPreviousTermRows(Array.isArray(data) ? data : []))
      .catch(() => setPreviousTermRows([]));
  }, [reviewOpen, filterTerm, filterCollege, filterSection, terms]);

  const [rowsLoading, setRowsLoading] = useState(false);
  /**
   * An empty scope should answer, not just be empty.
   *
   * "I chose a college, a department and a term and no schedule appeared" is
   * almost never a missing schedule — it is a scope that has none, while the
   * rows sit under a neighbouring department or an earlier term. Rather than
   * showing a blank page and letting someone hunt, the screen reads the term
   * once more without the department filter and says where the appointments
   * actually are, with a way to go straight there.
   */
  const [emptyElsewhere, setEmptyElsewhere] = useState<Array<{ sectionId: number; name: string; count: number }>>([]);
  /** Only the newest read may write the rows; a slower earlier one is discarded. */
  const rowsToken = useRef(0);
  const rowsAbort = useRef<AbortController | null>(null);
  const workspaceToken = useRef(0);
  const workspaceAbort = useRef<AbortController | null>(null);
  const workspaceFlight = useRef<{ token: number; stamp: string } | null>(null);
  /**
   * The scope this screen is looking at, readable from anywhere at any age.
   *
   * ── The board that emptied itself ─────────────────────────────────────────
   * The live channel's listener is registered once, when the workspace first
   * becomes ready, and its dependencies are deliberately narrow so the socket
   * is not torn down and rebuilt on every keystroke. That listener therefore
   * closed over the `loadRows` of that first render — and with it over the
   * college, department and term as they stood *then*, which on first paint is
   * whatever the server resolved before the reader chose anything.
   *
   * So the sequence the reader reported: drag a lecture, the write succeeds,
   * the server announces the change, the stale listener re-reads the schedule
   * of the FIRST scope, and `setRows` replaces this department's week with that
   * one's — usually empty. The board goes blank, nothing is wrong with the
   * data, and re-choosing the college and department fixes it because that path
   * calls the workspace read with the scope that is actually on screen.
   *
   * A ref cannot go stale. Every reader of the scope now goes through this one,
   * so a listener of any age asks for the department the reader is looking at.
   */
  const scopeRef = useRef({ collegeId: 0, sectionId: 0, termId: 0 });
  scopeRef.current = { collegeId: filterCollege, sectionId: filterSection, termId: filterTerm };
  useEffect(() => {
    setTelemetryScope({ collegeId: filterCollege, sectionId: filterSection, termId: filterTerm });
    telemetryBreadcrumb(`نطاق ${filterCollege}/${filterSection}/${filterTerm}`);
  }, [filterCollege, filterSection, filterTerm]);
  useEffect(() => { setOfflineQueueOwner(Number(user?.SystemUserId || 0)); setOfflinePending(offlineQueueCount()); }, [user?.SystemUserId]);
  useEffect(() => subscribeOfflineQueue(setOfflinePending), []);
  /**
   * The channel that says who else is on this board.
   *
   * Both objects are created once and never replaced: the client owns a
   * connection identity the server addresses by, and the painter owns the set
   * of marks currently written onto the DOM. Rebuilding either on a render
   * would orphan a live stream and leave its marks painted with nothing left
   * to erase them.
   */
  const presence = useMemo(() => createPresenceClient(Number(user?.SystemUserId || 0)), [user?.SystemUserId]);
  /* ورقةُ طباعة الجدول (ألفُ صفّ) لا تُركَّب إلا عند الطباعة. */
  const printSheetMounted = usePrintMounted();
  const presencePaint = useMemo(() => createPresencePainter(), []);
  const [peers, setPeers] = useState<PresencePeer[]>([]);
  /** Bumped whenever the live channel reports a write, so readings that depend
   *  on the whole university can refresh without anyone polling for them. */
  const [liveFeedSerial, setLiveFeedSerial] = useState(0);
  /* ── قفلُ الدورة كما يقرؤه الخادم ─────────────────────────────────────────
     يصل من شريط الاعتماد (`onLockChange`)، فتعرف الورشةُ أن الجدول عند
     التسجيل قبل أن تفتح محرّراً يقول «صالح للحفظ» ثم يرفضه الخادم. */
  const [approvalLock, setApprovalLock] = useState<string | null>(null);
  /* ضغطُ بطاقةٍ والجدولُ مقفل: السحبُ لا يبدأ، ويُقال لماذا بدل أن يبدو معطَّلاً. */
  const explainApprovalLock = () => { if (approvalLock) setPhysicsNotice(approvalLock); };
  useEffect(() => () => presence.dispose(), [presence]);
  /** `silent` refreshes without the reading indicator — the live channel uses
   *  it so a colleague's change slides in without the screen looking busy. */
  /**
   * The rows on screen were read for a scope. If that is not the scope now
   * selected, they are another term's board and must not be shown — never
   * mind touched. Empty stamp means nothing has loaded yet, which the
   * first-load branch already covers.
   */
  const rowsForeign = rowsScope !== "" && rowsScope !== `${filterCollege}|${filterSection}|${filterTerm}`;

  /**
   * ── جيران الفصل يوضعون على الرف قبل أن يُطلبوا ─────────────────────────────
   *
   * The shelf makes RETURNING to a term instant; this makes ARRIVING instant
   * for the switches people actually make. A coordinator browsing history
   * walks the term list in order — previous term, next term — so the moment
   * one board settles, its two chronological neighbours are read quietly in
   * the background and shelved. By the time the reader reaches for either,
   * it paints in a frame like any shelved board, and the network read that
   * follows is the same silent revalidation every shelf hit gets.
   *
   * Deliberately narrow: two neighbours only, never recursive (a prefetched
   * board does not prefetch ITS neighbours — only a board the reader actually
   * opened does), idle-scheduled within 900ms — the tape showed readers hop
   * every four to five seconds, so the shelf must be stocked inside two — and
   * aborted the moment the scope moves on, and
   * skipped entirely for anything already shelved. Failures are swallowed:
   * this is a courtesy, not a dependency, and the normal path is untouched.
   */
  useEffect(() => {
    const stamp = `${filterCollege}|${filterSection}|${filterTerm}`;
    if (!filterCollege || !filterSection || !filterTerm) return;
    if (rowsScope !== stamp) return;                       // the board itself must be settled
    if (!terms.length) return;
    const ordered = sortTermsNewest<AdTerm>(terms);
    const at = ordered.findIndex(term => Number(term.AdTermId) === filterTerm);
    if (at < 0) return;
    const neighbours = [ordered[at + 1], ordered[at - 1]]  // الأقدم مباشرة ثم الأحدث مباشرة
      .filter(Boolean)
      .map(term => Number(term!.AdTermId))
      .filter(termId => !boardShelf.has(shelfKey(`${filterCollege}|${filterSection}|${termId}`)));
    if (!neighbours.length) return;
    const controller = new AbortController();
    const cancelIdle = whenIdle(() => {
      void (async () => {
        for (const termId of neighbours) {
          if (controller.signal.aborted) return;
          try {
            const res = await fetch(`/api/schedules?collegeId=${filterCollege}&sectionId=${filterSection}&termId=${termId}`, { signal: controller.signal });
            if (!res.ok) continue;
            const rows = await res.json();
            if (!Array.isArray(rows)) continue;
            shelveBoard(shelfKey(`${filterCollege}|${filterSection}|${termId}`), {
              rows, instructors: null, courses: null, visitingIds: null, at: Date.now(),
            });
          } catch { /* a prefetch owes nobody an apology */ }
        }
      })();
    }, 900);
    return () => { cancelIdle(); controller.abort(); };
  }, [rowsScope, filterCollege, filterSection, filterTerm, terms]);

  const rowsScopeRef = useRef("");
  const shelfKey = (stamp: string) => `${Number(user?.SystemUserId || 0)}:${stamp}`;
  /* رفُّ اللوحة يتبع ما على الشاشة: حذفٌ أو إضافةٌ أو نقلٌ يصل الرفَّ أيضاً، فلا يعود النطاقُ بالموعد المحذوف حين يُرسم من الرفّ قبل الشبكة. */
  useEffect(() => {
    if (practiceMode || rowsLoading || !rowsScope || rowsScopeRef.current !== rowsScope) return;
    const key = shelfKey(rowsScope), prior = boardShelf.get(key);
    if (prior && prior.rows !== rows) boardShelf.set(key, { ...prior, rows });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const loadRows = async (opts?: { silent?: boolean }) => {
    const scope = scopeRef.current;
    const p = new URLSearchParams();
    if (scope.collegeId) p.set("collegeId", String(scope.collegeId));
    if (scope.sectionId) p.set("sectionId", String(scope.sectionId));
    if (scope.termId) p.set("termId", String(scope.termId));
    const stamp = `${scope.collegeId}|${scope.sectionId}|${scope.termId}`;
    const token = ++rowsToken.current;
    rowsAbort.current?.abort();
    const controller = new AbortController();
    rowsAbort.current = controller;
    // تحميلُ مساحةٍ لنطاقٍ آخر يُلغى (نتيجته لم تعد تخص ما على الشاشة)؛ أمّا لنفس
    // النطاق فيُترك يكمل، فهو من يجلب المدرّسين والمقررات.
    const inFlight = workspaceFlight.current;
    if (inFlight && inFlight.stamp && inFlight.stamp !== stamp) {
      workspaceToken.current += 1; workspaceAbort.current?.abort(); workspaceFlight.current = null;
    }
    /**
     * The previous term's rows leave the screen NOW, not when the new ones
     * arrive. Gating the board alone was not enough: the counters above it —
     * appointments shown, halls used, staff — are read from the same array,
     * so they went on quoting the term the reader had just left, and the
     * conflict chip with them. Emptying the array at the moment the scope
     * changes takes every one of them out together, and the skeleton that
     * already covers an empty board covers this too.
     *
     * Only on a real change of scope. A silent refresh of the same term must
     * not blank the board the reader is working in.
     */
    if (rowsScopeRef.current && rowsScopeRef.current !== stamp) {
      /* A scope seen earlier this session paints from the shelf in the same
         frame — the read below still fires and silently replaces it. Only a
         scope never seen clears to the skeleton. */
      const held = boardShelf.get(shelfKey(stamp));
      if (held) {
        setRows(held.rows);
        setRowsScope(stamp);
        rowsScopeRef.current = stamp;
      } else {
        rowsScopeRef.current = "";
        setRowsScope("");
        setRows([]);
      }
    }
    if (!opts?.silent) setRowsLoading(true);
    try {
      const data = await fetchJson(`/api/schedules${p.size ? `?${p}` : ""}`, { signal: controller.signal });
      /* القراءةُ تلي كلَّ تعديل (إسناد، نقل، تحويلٌ إلى «هيئة تدريسية»…): أسابيعُ الأساتذة المحفوظة في الذاكرة
         لا تعرف أن الصفّ غادر أستاذه أو تغيّر وقتُه، فتبقى تعرضه حتى يُغادَر الشاشة. تُنسى كلُّها فتُقرأ من جديد. */
      forgetMiniWeekRows();
      // Second guard, belt to the ref's braces: an answer that arrives after the
      // reader has moved to another department describes a board that is no
      // longer on screen, and must never be painted onto the one that is.
      const now = scopeRef.current;
      if (stamp !== `${now.collegeId}|${now.sectionId}|${now.termId}`) return;
      if (token === rowsToken.current) {
        setRows(data);
        setRowsScope(stamp);
        rowsScopeRef.current = stamp;
        /* Shelve rows without discarding the richer names a workspace read may
           already have put here for the same scope. */
        const prior = boardShelf.get(shelfKey(stamp));
        shelveBoard(shelfKey(stamp), {
          rows: data,
          instructors: prior?.instructors ?? null,
          courses: prior?.courses ?? null,
          visitingIds: prior?.visitingIds ?? null,
          visitingRosterIds: prior?.visitingRosterIds ?? null,
          at: Date.now(),
        });
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        /* A failed read must not leave the previous term's board standing in
           for one that never arrived. Drop the rows and stamp the scope, so
           the screen says «لا مواعيد» honestly instead of holding a skeleton
           for ever or showing somebody else's term. */
        if (token === rowsToken.current) { setRows([]); setRowsScope(stamp); rowsScopeRef.current = stamp; }
        throw error;
      }
    } finally {
      if (token === rowsToken.current && !workspaceFlight.current) setRowsLoading(false);
    }
  };
  useEffect(() => () => { rowsAbort.current?.abort(); workspaceAbort.current?.abort(); }, []);
  useEffect(() => {
    const down = () => { setNetworkOnline(false); telemetryOffline("schedule.network"); };
    const up = async () => {
      setNetworkOnline(true);
      const result = await flushOfflineScheduleQueue();
      setOfflinePending(result.remaining);
      if (result.done) {
        setPhysicsNotice(`تمت مزامنة ${countOf(result.done, oblique(AR.localChange))}.`);
        await loadRows({ silent: true }).catch(() => undefined);
      } else if (result.conflict) {
        setPhysicsNotice("عاد الاتصال؛ تم حفظ التغيير المتعارض للمراجعة خارج طابور المزامنة حتى لا يعلق العداد.");
      }
    };
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    if (navigator.onLine && offlineQueueCount()) void up();
    return () => { window.removeEventListener("offline", down); window.removeEventListener("online", up); };
  }, []);
  /* «اختر ما يُغلق» in section planning brings the course's appointments to the
     surface through the quick search the week already has — no second filter. */
  useEffect(() => {
    const focusCourse = (event: Event) => {
      const code = String((event as CustomEvent<{ code?: string }>).detail?.code || "").trim();
      if (!code) return;
      setViewMode("week");
      setQuickSearch(code);
    };
    window.addEventListener(FOCUS_COURSE_EVENT, focusCourse);
    /* «اختر ما يُغلق» من خارج الجدول: الرمز ينتظر في الجلسة ويُقرأ مرةً هنا. */
    const waiting = takeFocusedCourse();
    if (waiting) { setViewMode("week"); setQuickSearch(waiting); }
    return () => window.removeEventListener(FOCUS_COURSE_EVENT, focusCourse);
  }, []);
  /*
   * Fast sync pump: a transient campus-network hiccup should not leave the
   * schedule saying «بانتظار المزامنة» for minutes. While there is queued work
   * and the browser is online, retry quietly every 900ms. Only the rows are
   * refreshed after a successful flush; the board itself never blocks.
   */
  useEffect(() => {
    if (!networkOnline || !offlinePending) return;
    let cancelled = false;
    const pump = async () => {
      if (cancelled || syncFlushBusy.current || !navigator.onLine || !offlineQueueCount()) return;
      syncFlushBusy.current = true;
      try {
        const result = await flushOfflineScheduleQueue();
        if (cancelled) return;
        setOfflinePending(result.remaining);
        if (result.done) {
          setPhysicsNotice(result.remaining
            ? `ما زال بانتظار التثبيت: ${countOf(result.remaining, AR.change)}.`
            : "تم تثبيت التغييرات في الخلفية.");
          void loadRows({ silent: true }).catch(() => undefined);
        } else if (result.conflict) {
          setPhysicsNotice("تم إخراج تغيير متعارض من طابور المزامنة وحفظه للمراجعة؛ بقية التغييرات تستمر طبيعيًا.");
        }
      } finally {
        syncFlushBusy.current = false;
      }
    };
    void pump();
    const timer = window.setInterval(() => void pump(), 900);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [networkOnline, offlinePending]);
  /**
   * One request opens the whole department.
   *
   * The workspace read resolves the scope on the server — a coordinator's
   * account already names their department — and answers with the catalogues,
   * the term's rows, the department's own staff, courses and visiting roster in
   * a single round trip. The waterfall of six requests that used to precede
   * first paint is gone; on the campus connection each wait was the slow part.
   * If the one-shot endpoint is unavailable (an older server mid-deploy), the
   * same data is fetched the old way, piece by piece.
   */
  const appliedScope = useRef("");
  /**
   * The last answer this scope ever received, read straight from the service
   * worker's own shelf. It paints the whole board in a few milliseconds while
   * the network fetches the truth — and it lives in the very cache the logout
   * button already clears, so no new place holds schedule data.
   */
  const warmWorkspaceSnapshot = async (url: string) => {
    try {
      if (typeof caches === "undefined") return null;
      const names = (await caches.keys()).filter(name => name.startsWith("schedule-api-"));
      for (const name of names) {
        const hit = await (await caches.open(name)).match(url);
        if (hit) return await hit.json();
      }
      return null;
    } catch {
      return null;
    }
  };
  const loadWorkspace = async (
    collegeId: number,
    sectionId: number,
    termId: number,
    resolve = false,
    onContext?: (context: { collegeId: number; sectionId: number; termId: number }) => void,
  ) => {
    const uiStarted = performance.now();
    /* للمساحة مفتاحها ومقاطعها: تحديث صفوف صامت (بثّ مباشر) كان يلغي هذا التحميل
       فلا يصل المدرّسون والمقررات أبداً. صفوفٌ سابقة معلّقة تُبطَل هنا فقط كي لا
       تسبق صفوفَ المساحة الأحدث. */
    const token = ++workspaceToken.current;
    workspaceAbort.current?.abort();
    const controller = new AbortController();
    workspaceAbort.current = controller;
    workspaceFlight.current = { token, stamp: resolve ? "" : `${collegeId}|${sectionId}|${termId}` };
    rowsToken.current += 1;
    rowsAbort.current?.abort();
    setRowsLoading(true);
    const apply = (data: any) => {
      if (token !== workspaceToken.current) return null;
      const context = {
        collegeId: Number(data?.context?.collegeId ?? collegeId) || 0,
        sectionId: Number(data?.context?.sectionId ?? sectionId) || 0,
        termId: Number(data?.context?.termId ?? termId) || 0,
      };
      const nextScopeKey = `${context.collegeId}|${context.sectionId}|${context.termId}`;
      const firstPaintForScope = appliedScope.current !== nextScopeKey;
      appliedScope.current = nextScopeKey;
      /* The rows about to be painted belong to THIS scope. Stamping them here
         is what lets the board know, on the next scope change, that what it is
         holding is another term's — the plain `/api/schedules` path stamps them
         too, and both must agree or the guard reads a scope nothing came from. */
      setRowsScope(nextScopeKey);
      rowsScopeRef.current = nextScopeKey;
      if (Array.isArray(data?.colleges) && data.colleges.length) setColleges(sortByName(data.colleges, (row: any) => row.AdCollegeName));
      if (Array.isArray(data?.sections) && data.sections.length) setSections(sortByName(data.sections, (row: any) => row.AdSectionName));
      if (Array.isArray(data?.terms) && data.terms.length) setTerms(sortTermsNewest<AdTerm>(data.terms));
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      // A scope with no chosen section keeps the names it already knows —
      // parity with the old per-section lookups, which only ran once a
      // section was picked, so the editor never loses a name it must display.
      setInstructors(Array.isArray(data?.instructors) ? sortByName(data.instructors, (row: any) => row.AdInstructorName) : []);
      setCourses(Array.isArray(data?.courses) ? sortByName(data.courses, (row: any) => row.CourseName) : []);
      const rosterIds = (Array.isArray(data?.visitingInstructorIds) ? data.visitingInstructorIds : []).map(Number).filter(Boolean);
      const visiting = (Array.isArray(data?.visitingStatusIds) ? data.visitingStatusIds : rosterIds).map(Number).filter(Boolean);
      setVisitingIds(new Set(visiting));
      setVisitingRosterIds(new Set(rosterIds));
      shelveBoard(shelfKey(nextScopeKey), {
        rows: Array.isArray(data?.rows) ? data.rows : [],
        instructors: Array.isArray(data?.instructors) ? sortByName(data.instructors, (row: any) => row.AdInstructorName) : null,
        courses: Array.isArray(data?.courses) ? sortByName(data.courses, (row: any) => row.CourseName) : null,
        visitingIds: visiting,
        visitingRosterIds: rosterIds,
        at: Date.now(),
      });
      onContext?.(context);
      if (firstPaintForScope) requestAnimationFrame(() => telemetryTiming("schedule.ready", performance.now() - uiStarted));
      return context;
    };
    try {
      const url = scheduleWorkspaceUrl({ collegeId, sectionId, termId }, resolve);
      /**
       * ── ولماذا لم يكفِ إصلاح المسار الآخر ──────────────────────────────────
       *
       * Changing the term goes through THIS loader, not the plain one. The
       * plain `/api/schedules` path was taught to let go of the previous
       * term's rows the moment the scope changed; this path was not, and this
       * is the path a reader actually takes. So the board went on showing the
       * term they had just left — live, draggable, editable — until the new
       * read came back, which on production took seconds.
       *
       * Released here, before the request is even sent, and only when the
       * scope genuinely differs from the one already painted: a silent refresh
       * of the same term must not blank the board somebody is working in.
       */
      const requestedScope = `${collegeId}|${sectionId}|${termId}`;
      if (appliedScope.current && appliedScope.current !== requestedScope) {
        const held = boardShelf.get(shelfKey(requestedScope));
        if (held) {
          /* Instant paint of the shelved board — rows, and the names that came
             with them if a workspace read shelved them. The network read below
             proceeds untouched and replaces all of this on arrival. */
          setRows(held.rows);
          if (held.instructors) setInstructors(held.instructors);
          if (held.courses) setCourses(held.courses);
          if (held.visitingIds) setVisitingIds(new Set(held.visitingIds));
          if (held.visitingRosterIds) setVisitingRosterIds(new Set(held.visitingRosterIds));
          setRowsScope(requestedScope);
          rowsScopeRef.current = requestedScope;
          appliedScope.current = requestedScope;
        } else {
          appliedScope.current = "";
          rowsScopeRef.current = "";
          setRowsScope("");
          setRows([]);
        }
      }
      // The shelf answers first, the wire answers last: the snapshot paints the
      // board immediately and the network response quietly replaces it.
      let networkSettled = false;
      void warmWorkspaceSnapshot(url).then(snapshot => {
        if (!snapshot || networkSettled || token !== workspaceToken.current) return;
        apply(snapshot);
      });
      try {
        /* If this exact question was already asked before the board existed,
           its answer is either here or on its way — so take that instead of
           asking it a second time. */
        const warmed = claimWarmStart<any>(url);
        const early = warmed ? await warmed.catch(() => null) : null;
        if (early) {
          /* The warm answer paints at once, like the cached snapshot above, but
             it is never the final word: it may predate a colleague's save made
             before the live stream connected. A fresh read follows and replaces
             it on arrival (apply ignores it if the scope has moved on). */
          networkSettled = true;
          const context = apply(early);
          void fetchJson(url, { signal: controller.signal })
            .then(fresh => { apply(fresh); })
            .catch(() => undefined);
          return context;
        }
        const data = await fetchJson(url, { signal: controller.signal });
        networkSettled = true;
        return apply(data);
      } catch (workspaceError: any) {
        networkSettled = true;
        if (workspaceError?.name === "AbortError") return null;
        const rowsQuery = new URLSearchParams();
        if (collegeId) rowsQuery.set("collegeId", String(collegeId));
        if (sectionId) rowsQuery.set("sectionId", String(sectionId));
        if (termId) rowsQuery.set("termId", String(termId));
        const [lookup, rowsData, instructorsData, coursesData, roster] = await Promise.all([
          colleges.length ? Promise.resolve(null) : loadLookups(),
          fetchJson(`/api/schedules${rowsQuery.size ? `?${rowsQuery}` : ""}`, { signal: controller.signal }),
          sectionId ? fetchJson(`/api/instructors?sectionId=${sectionId}&termId=${termId || 0}`, { signal: controller.signal }).catch(() => []) : Promise.resolve([]),
          sectionId ? fetchJson(`/api/courses?sectionId=${sectionId}`, { signal: controller.signal }).catch(() => []) : Promise.resolve([]),
          collegeId && sectionId && termId
            ? fetchJson(`/api/visiting-roster?collegeId=${collegeId}&sectionId=${sectionId}&termId=${termId}`, { signal: controller.signal }).catch(() => null)
            : Promise.resolve(null),
        ]);
        const fallbackInstructorMap = new Map<number, any>();
        [...(Array.isArray(instructorsData) ? instructorsData : []), ...(Array.isArray(roster?.instructors) ? roster.instructors : [])]
          .forEach((person: any) => {
            const id = Number(person?.AdInstructorId || 0);
            if (id) fallbackInstructorMap.set(id, person);
          });
        const fallbackInstructors = Array.from(fallbackInstructorMap.values());
        return apply({
          context: { collegeId, sectionId, termId: termId || Number((lookup?.terms || terms)[0]?.AdTermId || 0) },
          rows: rowsData,
          instructors: fallbackInstructors,
          courses: coursesData,
          visitingInstructorIds: roster?.instructorIds || [],
          visitingStatusIds: roster?.instructorIds || [],
        });
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") throw error;
      return null;
    } finally {
      if (token === workspaceToken.current) { workspaceFlight.current = null; setRowsLoading(false); }
    }
  };
  useEffect(() => {
    setEditor("index");
    setEditId(null);
    setForm(blank());
    setCourseName("");
    setError(null);
    setMessage(null);
    setVisibleLimit(AGENDA_PAGE_SIZE);
    setCopyCollege(0);
    setCopySection(0);
    setCopyFromTerm(0);
    setCopyToTerm(0);
    setCopyPreview(null);
    setCopyUndoPoint(null);
    setWorkspaceReady(false);
    appliedScope.current = "";
    (async () => {
      try {
        let pref: any = {};
        try {
          pref = JSON.parse(localStorage.getItem(prefsKey) || "{}");
        } catch {}
        if (!lastSavedHydrated.current) {
          lastSavedHydrated.current = true;
          if (pref.lastSaved) lastSavedRef.current = pref.lastSaved;
        }
        /* النطاق الواحد لكل الشاشات (src/utils/sharedScope.ts) — لا نسخةَ منه
           في تفضيلات اللوحة. */
        const stored = readSharedScope(Number(user?.SystemUserId || 0));
        const savedCollege = stored.collegeId;
        const savedSection = stored.sectionId;
        const savedTerm = stored.termId;
        if (mode === "schedule") {
          setViewMode(pulseFocusAtMount(mode, Number(user?.SystemUserId || 0)) ? "pulse" : pref.viewMode === "week" ? "week" : pref.viewMode === "rooms" ? "rooms" : "list");
          /* The workspace read does not need the lookups: for a reader with a
             saved scope it is the same question either way. Sent now, it runs
             alongside them instead of after, and loadWorkspace claims it below
             (or rides the warm-up already in the air). */
          if (savedCollege && savedTerm) {
            void warmStart(scheduleWorkspaceUrl({ collegeId: savedCollege, sectionId: savedSection, termId: savedTerm })).catch(() => undefined);
          }
          const lookup = await loadLookups();

          // First visit still starts unselected. Once this user has chosen a
          // college/term, however, that last valid workspace is their landing
          // place on the next sign-in. The preference key is user-scoped, so a
          // shared machine never lets one account activate another account's
          // college or academic term.
          const scoped = resolveSharedScope(stored, { scopes, isAdmin: isPowerAdmin, colleges: lookup.colleges, sections: lookup.sections });
          let nextCollege = scoped.collegeId;
          let nextSection = scoped.sectionId;

          let nextTerm = savedTerm && lookup.terms.some(term => Number(term.AdTermId) === savedTerm) ? savedTerm : 0;
          // A previously saved term that was later removed should not strand the
          // user on an empty selector. Only stale saved state falls forward.
          if (savedTerm && !nextTerm) nextTerm = Number(lookup.terms[0]?.AdTermId || 0);
          /**
           * ── ولماذا لم يعد الفصل يُترك فارغاً حين يكون النطاق معروفاً ─────────
           *
           * A first visit used to leave the term unset on purpose — the reader
           * should say which term they mean rather than be shown one. That is
           * the right instinct for somebody with several colleges in front of
           * them and nothing to go on.
           *
           * It is the wrong outcome for a department account, and that is most
           * accounts. Their college and section are resolved for them from
           * their own scope a few lines above, so the program already knows
           * exactly whose schedule is being asked for — and then shows an empty
           * board anyway, because the one remaining field was left blank. The
           * server, asked with no term at all, would have answered with the
           * newest one; the screen simply never asked.
           *
           * So the term is filled in only when the rest of the scope is already
           * certain. A reader with no resolved department still chooses, exactly
           * as before — nothing is guessed on their behalf.
           *
           * The operational current term is resolved by the same explicit
           * close-state rule used by My Card and the server.
           */
          if (!nextTerm && nextCollege && nextSection) {
            const byNewest = sortTermsNewest(lookup.terms as any[]);
            nextTerm = currentTermId(lookup.terms as any[]) || Number(byNewest[0]?.AdTermId || 0);
          }

          /* ما رجعت إليه اللوحة بنفسها (قسمٌ خارج النطاق، فصلٌ جارٍ مفترض) ليس
             اختياراً للقارئ: يُعلَّم مُزامَناً فلا يُكتب فوق النطاق المشترك. */
          syncedScope.current = { collegeId: nextCollege, sectionId: nextSection, termId: nextTerm };
          setFilterCollege(nextCollege);
          setFilterSection(nextSection);
          setFilterTerm(nextTerm);
          setRows([]);
          setWorkspaceReady(true);
          return;
        }
        // The copy screen is a rare admin maintenance task; it keeps the
        // catalogue-by-catalogue read.
        const lookup = await loadLookups();
        const latestTermId = Number(lookup.terms[0]?.AdTermId || 0);
        let defaultCollege = savedCollege && lookup.colleges.some(c => c.AdCollegeId === savedCollege) ? savedCollege : 0;
        let defaultSection = savedSection && lookup.sections.some(sec => sec.AdSectionId === savedSection) ? savedSection : 0;
        if (isPowerAdmin) {
          if (!defaultCollege) defaultCollege = Number(lookup.sections[0]?.AdCollegeId || lookup.colleges[0]?.AdCollegeId || 0);
          if (!defaultSection || lookup.sections.find(sec => sec.AdSectionId === defaultSection)?.AdCollegeId !== defaultCollege)
            defaultSection = Number(lookup.sections.find(sec => sec.AdCollegeId === defaultCollege)?.AdSectionId || 0);
        } else {
          const scoped = coerceScopeValues(scopes, defaultCollege, defaultSection, false);
          defaultCollege = scoped.collegeId;
          defaultSection = scoped.sectionId;
        }
        setCopyCollege(0);
        setCopySection(0);
        setCopyToTerm(0);
        setCopyFromTerm(0);
      } catch (e: any) {
        setError(friendlyError(e));
      }
    })();
  }, [mode, user?.SystemUserId]);
  useEffect(() => {
    setDecisionFingerprint(null);
  }, [filterCollege, filterSection, filterTerm, viewMode]);

  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady) return;
    localStorage.setItem(
      prefsKey,
      JSON.stringify({
        viewMode,
        lastRoomCode: form.AdRoomCode || savedPrefs.lastRoomCode || "",
        lastRoomHall: form.AdRoomHall || savedPrefs.lastRoomHall || "",
        lastSaved: lastSavedRef.current || savedPrefs.lastSaved || null,
        strictNoConflict,
        hueBy,
      }),
    );
    setVisibleLimit(AGENDA_PAGE_SIZE);
  }, [
    filterCollege,
    filterSection,
    filterTerm,
    viewMode,
    strictNoConflict,
    hueBy,
    form.AdRoomCode,
    form.AdRoomHall,
    mode,
    prefsKey,
  ]);
  /* قسمٌ أُنهيت صحيفته السابقة: منتقي المقررات للفصل الجاري والقادم يعرض مقررات الجديدة وحدها،
     وفي الفصول السابقة يعرض القديمة والجديدة معاً. */
  const [endedPrevious, setEndedPrevious] = useState<{ sectionId: number; ids: Set<number> } | null>(null);
  useEffect(() => {
    const sid = Number(form.AdSectionId) || 0;
    if (!sid) { setEndedPrevious(null); return; }
    let alive = true;
    void fetch(`/api/plan-review/previous-ended?sectionId=${sid}`, { credentials: "include" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (alive) setEndedPrevious(data?.ended ? { sectionId: sid, ids: new Set<number>((data.courseIds || []).map(Number)) } : null); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [form.AdSectionId]);
  const formTermIsPast = useMemo(() => {
    const ordered = sortTermsNewest(terms);
    const current = currentTermId(terms as any[]) || Number(ordered[0]?.AdTermId || 0);
    const at = ordered.findIndex(term => Number(term.AdTermId) === Number(current));
    const mine = ordered.findIndex(term => Number(term.AdTermId) === Number(form.AdTermId));
    return at >= 0 && mine > at;
  }, [terms, form.AdTermId]);
  const planBadges = usePlanBadges();
  const formSections = useMemo(
      () =>
        sortByName(sections.filter(
          (s) => !form.AdCollegeId || s.AdCollegeId === form.AdCollegeId,
        ), (s: AdSection) => s.AdSectionName),
      [sections, form.AdCollegeId],
    ),
    formCourses = useMemo(
      () => sortByName(courses.filter((c) => c.AdSectionId === form.AdSectionId
        && (!endedPrevious || endedPrevious.sectionId !== Number(form.AdSectionId) || formTermIsPast || endedPrevious.ids.has(Number(c.AdCourseId)) || Number(c.AdCourseId) === Number(form.AdCourseId))), (c: AdCourse) => c.CourseName),
      [courses, form.AdSectionId, form.AdCourseId, endedPrevious, formTermIsPast],
    ),
    /* برقم المقرر تصاعدياً (src/utils/sheetMembership.ts) — الترتيبُ نفسه في كل قائمة مقررات. */
    courseNames = useMemo(
      () => Array.from(new Set<string>([...formCourses].sort(byCourseNumber((c: AdCourse) => c.CourseCode, (c: AdCourse) => c.CourseName)).map((c) => c.CourseName))),
      [formCourses],
    ),
    courseCodes = useMemo(
      () =>
        formCourses.filter((c) => !courseName || c.CourseName === courseName),
      [formCourses, courseName],
    );
  const filterCollegeScope = resolveScopeSelection(scopes, 0, isPowerAdmin);
  const filterColleges = isPowerAdmin ? colleges : colleges.filter((c) => filterCollegeScope.collegeIds.includes(Number(c.AdCollegeId)));
  const filterSections = sortByName(sections.filter(
      (s) => (!filterCollege || s.AdCollegeId === filterCollege) && (isPowerAdmin || resolveScopeSelection(scopes, filterCollege, false).sectionIds.includes(Number(s.AdSectionId))),
    ), (s: AdSection) => s.AdSectionName),
    copySections = sortByName(sections.filter(
      (s) => !copyCollege || s.AdCollegeId === copyCollege,
    ), (s: AdSection) => s.AdSectionName);
  const latestTermId = useMemo(() => Number(sortTermsNewest(terms)[0]?.AdTermId || 0), [terms]);
  useEffect(() => {
    if (!form.AdSectionId) return;
    if (formCourses.length) return;
    let alive = true;
    void fetch(`/api/courses?sectionId=${Number(form.AdSectionId)}&operational=1`, { credentials: "include" })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!alive || !Array.isArray(data) || !data.length) return;
        setCourses(current => {
          const merged = new Map(current.map(course => [Number(course.AdCourseId), course] as const));
          data.forEach((course: any) => merged.set(Number(course.AdCourseId), course));
          return sortByName([...merged.values()], (course: any) => course.CourseName);
        });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [form.AdSectionId, formCourses.length]);
  /* Stable lookup maps are essential here. Rebuilding them on every click made
     every dependent memo look changed and forced the week layout to start over. */
  const collegeById = useMemo(
      () => new Map<number, AdCollege>(colleges.map((v) => [v.AdCollegeId, v] as const)),
      [colleges],
    ),
    courseById = useMemo(
      () => new Map<number, AdCourse>(courses.map((v) => [v.AdCourseId, v] as const)),
      [courses],
    ),
    instructorById = useMemo(
      () => new Map<number, AdInstructor>(instructors.map((v) => [v.AdInstructorId, v] as const)),
      [instructors],
    ),
    selectedInstructor = instructorById.get(form.AdInstructorId);
  /** ساعاتُ المقرّر لسلسلة الإصلاح: بها تُحكم الشعبةُ كلُّها على مكتبة الأنماط حين يتغيّر يومُ لقاء. */
  const repairCourseHours = useCallback((row: FSchedule) => regulationHours(courseById.get(Number(row.AdCourseId))), [courseById]);

  /** One identity function drives the visible row set in list/week/rooms. */
  const hueKeyForRow = useCallback((row: FSchedule) => {
    if (hueBy === "instructor") {
      const name = instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ";
      return `i:${name}`;
    }
    if (hueBy === "room") {
      const place = roomIdentity(row.AdRoomCode, row.AdRoomHall).label || "بدون قاعة";
      return `r:${place}`;
    }
    const course = courseById.get(row.AdCourseId);
    const code = course?.CourseCode || row.AdCourseName || "—";
    const title = row.AdCourseName || course?.CourseName || code;
    return `c:${code}·${title}`;
  }, [hueBy, courseById, instructorById]);

  const changeView = useCallback((value: string) => {
    const requested = value === "week" ? "week" : value === "rooms" ? "rooms" : value === "pulse" ? "pulse" : "list";
    /* الهاتف: القائمة افتراضاً، والعروض الواسعة للقراءة؛ و«مجسّم» يُفتح عليه للقراءة بطلبه. */
    const next = phoneReadOnly ? (requested === "pulse" ? "pulse" : "list") : requested;
    /* «ماذا لو، باللمس» (FR-SCH-101): مغادرة «مجسّم» بنقلاتٍ لم تُحفظ تُسأل مرةً واحدة، والبقاء هو الاختيار الآمن. */
    if (viewMode === "pulse" && next !== "pulse" && whatIfGuard.unsaved > 0) {
      const count = whatIfGuard.unsaved;
      void visualConfirm({
        title: "لديك نقلات لم تُحفظ",
        message: `${countOf(count, { one: "نقلة", two: "نقلتان", few: "نقلات", many: "نقلة" })} في المجسّم لم تُحفظ بعد، وستُلغى إن غادرته الآن.`,
        confirmLabel: "غادر دون حفظ",
        cancelLabel: "ابقَ في المجسّم",
        tone: "warning",
        safeCancel: true,
      }).then(leave => { if (leave) { whatIfGuard.unsaved = 0; changeView(value); } });
      return;
    }

    // Any move between list / week / rooms starts clean: every filter from the
    // previous view is dropped so the next board never opens partially filtered.
    if (next !== viewMode) {
      setMatrixDay("week");
      setMatrixBuildings(new Set());
      setMatrixRooms(new Set());
      setRoomFilterQuery("");
      setHueFocus(new Set());
      setHueHidden(new Set());
      setLegendQuery("");
      setQuickSearch("");
      setVisitingOnly(false);
      setPendingOnly(false);
      setExpandedDay(null);
      setReviewFocus(new Set());
      setPicking(false);
      setMultiSelect(new Set());
      setPaint(null);
      setActiveViewId(null);
    }

    startTransition(() => setViewMode(next));
    setMobileViewGate(null);
  }, [phoneReadOnly, viewMode]);
  const guideViewStartedRef = useRef({ view:viewMode, at:Date.now() });
  useEffect(() => {
    if (guideViewStartedRef.current.view === viewMode) return;
    const now = Date.now();
    const featureId = viewMode === "rooms" ? "schedule.view.rooms" : viewMode === "week" ? "schedule.view.week" : "schedule.view.list";
    recordFeatureEvent(Number(user?.SystemUserId || 0), featureId, "completed", { durationMs: Math.max(1, now - guideViewStartedRef.current.at), stepCount:1 });
    guideViewStartedRef.current = { view:viewMode, at:now };
  }, [user?.SystemUserId, viewMode]);
  const showMobileReadOnlyGate = useCallback(() => {
    if (!phoneReadOnly || viewMode === "list") return false;
    setMobileViewGate(viewMode === "week" ? "week" : "rooms");
    return true;
  }, [phoneReadOnly, viewMode]);
  useEffect(() => {
    if (!phoneReadOnly) return;
    if (viewMode !== "list" && viewMode !== "pulse") startTransition(() => setViewMode("list"));
    setMobileViewGate(null);
    setFocusMode(false);
    setPresentationMode(false);
    setExpandedDay(null);
  }, [phoneReadOnly, viewMode]);
  const filterScope = resolveScopeSelection(scopes, filterCollege, isPowerAdmin);
  const formScope = resolveScopeSelection(scopes, form.AdCollegeId, isPowerAdmin);
  const copyScope = resolveScopeSelection(scopes, copyCollege, isPowerAdmin);
  const formScopeLabel = describeScopeSelection(colleges, sections, form.AdCollegeId || formScope.defaultCollegeId, form.AdSectionId || formScope.defaultSectionId);
  const filterScopeLabel = describeScopeSelection(colleges, sections, filterCollege || filterScope.defaultCollegeId, filterSection || filterScope.defaultSectionId);

  const [guideDetectedHelp, setGuideDetectedHelp] = useState<{ key?: string; featureId?: string; title: string; detail: string; level: "soft" | "strong" } | null>(null);
  const guideFailureTimesRef = useRef<number[]>([]);
  const [analysisScope, setAnalysisScope] = useState<"college" | "department">("college");
  const experience = useScheduleExperience({
    analysisScope,
    setAnalysisScope,
    rows,
    courses,
    instructors,
    terms,
    collegeId: filterCollege,
    sectionId: filterSection,
    termId: filterTerm,
    isPowerAdmin,
  });
  useEffect(() => {
    if (isPowerAdmin || !sections.length || !filterCollege) return;
    const next = coerceScopeValues(scopes, filterCollege, filterSection, false);
    /* تصحيحٌ إلى النطاق، لا اختيار: لا يُكتب في النطاق المشترك. */
    if (next.collegeId !== filterCollege || next.sectionId !== filterSection) {
      syncedScope.current = { ...(syncedScope.current || { termId: filterTerm }), collegeId: next.collegeId, sectionId: next.sectionId };
    }
    if (next.collegeId !== filterCollege) setFilterCollege(next.collegeId);
    if (next.sectionId !== filterSection) setFilterSection(next.sectionId);
  }, [isPowerAdmin, sections.length, scopes, filterCollege, filterSection]);

  /* ── النطاق المشترك (src/utils/sharedScope.ts) ──────────────────────────
   * كل تغيّرٍ في منتقيات اللوحة بعد تهيئتها — منتقٍ، حفظٌ في نطاقٍ آخر تتبعه
   * اللوحة، عرضٌ محفوظ، قسمٌ مقترح — هو اختيارٌ للقارئ فيُكتب؛ ويُكتب منه ما
   * تغيّر وحده، فافتراضُ اللوحة في حقلٍ لا يمحو اختياره في غيره. وتغيّرٌ من
   * شاشةٍ أخرى أو لسانٍ آخر يُعرض على النطاق ثم يُتبع. */
  const sharedScope = useSharedScope((incoming) => {
    if (mode !== "schedule" || !workspaceReadyRef.current) return;
    const next = resolveSharedScope(incoming, { scopes, isAdmin: isPowerAdmin, colleges, sections, terms, fallbackTermId: filterTermRef.current });
    syncedScope.current = next;
    setFilterCollege(next.collegeId);
    setFilterSection(next.sectionId);
    setFilterTerm(next.termId);
  }, Number(user?.SystemUserId || 0));
  useEffect(() => {
    filterTermRef.current = filterTerm;
    workspaceReadyRef.current = workspaceReady;
    if (mode !== "schedule" || !workspaceReady) return;
    const synced = syncedScope.current;
    const current = { collegeId: filterCollege, sectionId: filterSection, termId: filterTerm };
    syncedScope.current = current;
    if (!synced) return;
    const patch: Partial<SharedScope> = {};
    if (current.collegeId !== synced.collegeId) { patch.collegeId = current.collegeId; patch.sectionId = current.sectionId; }
    else if (current.sectionId !== synced.sectionId) patch.sectionId = current.sectionId;
    if (current.termId !== synced.termId) patch.termId = current.termId;
    if (Object.keys(patch).length) sharedScope.pick(patch);
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm]);

  /*
   * The clock the department has actually used over the last ten academic
   * years. This is working knowledge for drag/drop, not another dashboard.
   * If history is thin, the long-standing 1-3-5/:00 and 2-4/:30 convention is
   * the safe fallback; either way it is advice, never a save restriction.
   */
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady || !filterCollege) {
      setDepartmentStartRhythm(null);
      return;
    }
    let alive = true;
    const query = new URLSearchParams({ collegeId: String(filterCollege), sectionId: String(filterSection || 0), termId: String(filterTerm || 0) });
    const cancelIdle = whenIdle(() => {
      void fetch(`/api/intelligence/department-start-rhythm?${query}`, { credentials: "include" })
        .then(response => (response.ok ? response.json() : null))
        .then(data => { if (alive) setDepartmentStartRhythm(data?.department?.days ? data : null); })
        .catch(() => { if (alive) setDepartmentStartRhythm(null); });
    });
    return () => { alive = false; cancelIdle(); };
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm, liveFeedSerial]);

  // The editor may be pointed at another department by an administrator. Never
  // reuse the visible board's history for that form: either read the form's own
  // section or fall back to the institutional convention while it loads.
  useEffect(() => {
    if (mode !== "schedule" || editor === "index" || !form.AdCollegeId || !form.AdSectionId) {
      setFormStartRhythm(null);
      return;
    }
    if (Number(form.AdCollegeId) === Number(filterCollege) && Number(form.AdSectionId) === Number(filterSection) && Number(form.AdTermId || filterTerm) === Number(filterTerm)) {
      setFormStartRhythm(departmentStartRhythm);
      return;
    }
    let alive = true;
    const query = new URLSearchParams({ collegeId: String(form.AdCollegeId), sectionId: String(form.AdSectionId), termId: String(form.AdTermId || 0) });
    void fetch(`/api/intelligence/department-start-rhythm?${query}`, { credentials: "include" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (alive) setFormStartRhythm(data?.department?.days ? data : null); })
      .catch(() => { if (alive) setFormStartRhythm(null); });
    return () => { alive = false; };
  }, [mode, editor, form.AdCollegeId, form.AdSectionId, form.AdTermId, filterCollege, filterSection, filterTerm, departmentStartRhythm, liveFeedSerial]);

  // Room suggestions come only from the confirmed Master Registry. Administrators may
  // edit another department while viewing this board, so the form's scope wins
  // while the editor is open.
  useEffect(() => {
    if (mode !== "schedule" || !roomScopeCollegeId || !roomScopeSectionId) {
      setDepartmentRooms([]);
      return;
    }
    let alive = true;
    const query = new URLSearchParams({ collegeId: String(roomScopeCollegeId), sectionId: String(roomScopeSectionId) });
    void fetch(`/api/department-rooms?${query}`, { credentials: "include" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("room-history")))
      .then(data => { if (alive) setDepartmentRooms(Array.isArray(data?.rooms) ? data.rooms : []); })
      .catch(() => { if (alive) setDepartmentRooms([]); });
    return () => { alive = false; };
  }, [mode, roomScopeCollegeId, roomScopeSectionId, liveFeedSerial]);

  const historicalChoiceResolver = useRef<((decision: "picked" | "preferred" | "cancel") => void) | null>(null);
  const askHistoricalTimeChoice = useCallback((data: { dayLabel: string; picked: string; preferred: string; source: string }) =>
    new Promise<"picked" | "preferred" | "cancel">(resolve => {
      historicalChoiceResolver.current?.("cancel");
      historicalChoiceResolver.current = resolve;
      setHistoricalChoice(data);
    }), []);
  const settleHistoricalTimeChoice = useCallback((decision: "picked" | "preferred" | "cancel") => {
    const resolve = historicalChoiceResolver.current;
    historicalChoiceResolver.current = null;
    setHistoricalChoice(null);
    resolve?.(decision);
  }, []);
  useEffect(() => () => {
    historicalChoiceResolver.current?.("cancel");
    historicalChoiceResolver.current = null;
  }, []);
  useEffect(() => {
    if (!historicalChoice) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") settleHistoricalTimeChoice("cancel"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historicalChoice, settleHistoricalTimeChoice]);

  const historicalReadingFor = useCallback((row: Partial<FSchedule>, day: DayKey) => {
    const rowCollege = Number(row.AdCollegeId || 0), rowSection = Number(row.AdSectionId || 0), rowTerm = Number(row.AdTermId || 0);
    const boardMatch = rowCollege === Number(filterCollege) && rowSection === Number(filterSection) && (!rowTerm || !filterTerm || rowTerm === Number(filterTerm));
    const formMatch = rowCollege === Number(form.AdCollegeId || 0) && rowSection === Number(form.AdSectionId || 0) && (!rowTerm || !form.AdTermId || rowTerm === Number(form.AdTermId));
    const model = boardMatch ? departmentStartRhythm : formMatch ? formStartRhythm : null;
    return pickHistoricalDayModel(model, row, day);
  }, [departmentStartRhythm, formStartRhythm, filterCollege, filterSection, filterTerm, form.AdCollegeId, form.AdSectionId, form.AdTermId]);

  const expectedStartMinuteForDay = useCallback((row: Partial<FSchedule>, day: DayKey) => {
    const learned = historicalReadingFor(row, day).data;
    if (learned && learned.samples >= 3 && learned.share >= 0.55) return learned.minute;
    // Institutional fallback only when history has no reliable opinion.
    if (SHORT_LECTURE_DAYS.has(day)) return 0;
    if (LONG_LECTURE_DAYS.has(day)) return 30;
    return null;
  }, [historicalReadingFor]);

  /**
   * The end time follows the department's own repeated duration first. If that
   * history is too thin, use the institution's 50-minute Sun/Tue/Thu and
   * 80-minute Mon/Wed rhythm. This is what makes typing 09:00 with
   * Sun/Tue/Thu immediately become 09:50 without asking for a second value.
   */
  const expectedDurationForDay = useCallback((row: Partial<FSchedule>, day: DayKey) => {
    return historicalDurationMinutes(historicalReadingFor(row, day).data, day);
  }, [historicalReadingFor]);
  const expectedDurationForSelection = useCallback((row: Partial<FSchedule>) => {
    const active = days.filter(day => Boolean((row as any)[day.key])).map(day => day.key as DayKey);
    if (!active.length) return 0;
    const durations = active.map(day => expectedDurationForDay(row, day)).filter(value => value > 0);
    if (!durations.length) return 0;
    // A mixed 1-3-5 / 2-4 pattern cannot share one end time. Do not invent an
    // average: retain the current value and let the existing mixed-day note say
    // why. For a normal family, use the duration most often supported.
    const unique = [...new Set(durations)];
    if (unique.length > 1) return 0;
    return unique[0];
  }, [expectedDurationForDay]);
  const autoEndFor = useCallback((row: Partial<FSchedule>, start: string) => {
    if (!start) return "";
    const duration = expectedDurationForSelection({ ...row, fstarttime: start });
    return duration > 0 ? timeFromMins(Math.min(SCHEDULE_CLOCK_END, mins(start) + duration)) : String(row.fendtime || "");
  }, [expectedDurationForSelection]);

  const preferredStartForDrop = useCallback((row: Partial<FSchedule>, day: DayKey, picked: string) => {
    const expectedMinute = expectedStartMinuteForDay(row, day);
    const match = String(picked || "").match(/^(\d{1,2}):(\d{2})$/);
    if (expectedMinute == null || !match) return picked;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (minute === expectedMinute) return picked;
    return `${String(hour).padStart(2, "0")}:${String(expectedMinute).padStart(2, "0")}`;
  }, [expectedStartMinuteForDay]);

  const historicalTimingNote = useCallback((row: Partial<FSchedule>): string | null => {
    const active = days.filter(day => Boolean((row as any)[day.key]));
    if (!active.length || !row.fstarttime) return null;
    const start = String(row.fstarttime || "").slice(0, 5);
    const end = String(row.fendtime || "").slice(0, 5);
    const startMinutes = mins(start), endMinutes = mins(end);
    const duration = endMinutes > startMinutes ? endMinutes - startMinutes : 0;

    /**
     * A large course can have many perfectly normal clocks. "Most common" is
     * not the same as "only normal". A start/duration is accepted when the
     * course itself has repeated evidence for it over the ten-year window.
     * Instructor identity is deliberately absent from this decision.
     */
    const isSupported = (samples: number, share: number) =>
      samples >= 4 || (samples >= 2 && share >= 0.06);

    for (const day of active) {
      const reading = historicalReadingFor(row, day.key as DayKey);
      const learned = reading.data;
      const courseBased = reading.basis === "course-pattern" || reading.basis === "course";

      if (courseBased && learned && learned.samples >= 4) {
        const exactStart = (learned.starts || []).find(item => item.time === start);
        const acceptedStart = Boolean(exactStart && isSupported(exactStart.samples, exactStart.share));

        const exactDuration = duration > 0
          ? (learned.durations || []).find(item => Number(item.minutes) === duration)
          : null;
        const acceptedDuration = !duration || Boolean(exactDuration && isSupported(exactDuration.samples, exactDuration.share));

        // If both values are established in this course's own history there is
        // nothing useful to tell the user, even when another start is #1.
        if (acceptedStart && acceptedDuration) continue;

        if (!acceptedStart && learned.samples >= 8 && (learned.starts || []).length) {
          const normalStarts = (learned.starts || [])
            .filter(item => isSupported(item.samples, item.share))
            .slice(0, 5)
            .map(item => displayClockCompact(item.time));
          if (normalStarts.length) {
            return `سجل المقرر نفسه خلال 10 سنوات لا يُظهر ${day.label} عند ${isolateLtrText(start)} ضمن أوقاته المتكررة. الأوقات المثبتة تاريخياً لهذا المقرر تشمل ${normalStarts.map(isolateLtrText).join("، ")}. راجع اللائحة إن كان هذا الاستثناء مقصوداً.`;
          }
        }

        if (!acceptedDuration && duration > 0 && learned.durationSamples >= 6 && (learned.durations || []).length) {
          const normalDurations = (learned.durations || [])
            .filter(item => isSupported(item.samples, item.share))
            .slice(0, 4)
            .map(item => countOf(item.minutes, AR.minute));
          if (normalDurations.length) {
            return `مدة ${countOf(duration, oblique(AR.minute))} غير مثبتة بما يكفي في سجل هذا المقرر على ${day.label}. المدد المتكررة تاريخياً: ${normalDurations.join("، ")}.`;
          }
        }

        // Course history exists but is not decisive: silence is safer than a
        // weak warning. The regulation layer below still performs its own check.
        continue;
      }
    }

    // With no reliable course-specific history, only a real institutional
    // duration mismatch deserves a note. We do not invent a preferred start.
    if (duration > 0) {
      const selectedKeys = active.map(item => item.key as RegDayKey);
      const institutional = adviseDayPattern(selectedKeys, start, end);
      if (institutional?.family === "mixed") return institutional.note;
      if (institutional?.changed) {
        return `${institutional.note} الفترة المدخلة ${isolateLtrText(formatScheduleTimeRange(start, end))}.`;
      }
    }
    return null;
  }, [historicalReadingFor]);

  const chooseHistoricalDropTime = useCallback(async (row: Partial<FSchedule>, day: DayKey, picked: string) => {
    const preferred = preferredStartForDrop(row, day, picked);
    if (preferred === picked) return picked;
    const dayLabel = days.find(item => item.key === day)?.label || "هذا اليوم";
    const reading = historicalReadingFor(row, day);
    const source = reading.data
      ? (reading.basis === "course-pattern" ? "المقرر + نمط الأيام" : reading.basis === "course" ? "سجل المقرر" : reading.basis === "pattern" ? "نمط الأيام" : "سجل القسم الحديث")
      : "القاعدة المؤسسية";
    const decision = await askHistoricalTimeChoice({ dayLabel, picked, preferred, source });
    if (decision === "cancel") return null;
    return decision === "picked" ? picked : preferred;
  }, [preferredStartForDrop, historicalReadingFor, askHistoricalTimeChoice]);
  useEffect(() => {
    if (mode !== "copy" || isPowerAdmin || !sections.length) return;
    const next = coerceScopeValues(scopes, copyCollege, copySection, false);
    if (next.collegeId !== copyCollege) setCopyCollege(next.collegeId);
    if (next.sectionId !== copySection) setCopySection(next.sectionId);
  }, [mode, isPowerAdmin, sections.length, scopes, copyCollege, copySection]);
  const markPendingWrites = useCallback((ids: number[], pending: boolean) => {
    if (!ids.length) return;
    setPendingWriteIds((current) => {
      const next = new Set(current);
      ids.forEach((id) => {
        if (pending) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  }, []);
  const stampDecisionFingerprint = useCallback((payload: DecisionFingerprint | null) => {
    setDecisionFingerprint(payload);
  }, []);

  /** الطلبُ الذي جاءت منه الإضافةُ المفتوحة، إن جاءت من وارد الأساتذة. */
  const pendingHandoff = useRef<RequestHandoff | null>(null);
  /** صورةُ النموذج لحظة فتحه: ما خالفها لم يُحفظ بعد (انظر requestClose). */
  const editorSnapshot = useRef<string | null>(null);
  const editBaseline = useRef<FSchedule | null>(null);
  /* أيامٌ بُذرت من خانة مرسومة (لم تُختر نمطاً) تُكمل حين يُعرف المقرر. */
  const daysSeeded = useRef(false);
  const timingCourseKey = useRef(0);
  /* تجاوزٌ متعمَّد لنمط اللائحة (نهاية/مدة/أيام بيد المستخدم) — وحده يوقف الإكمال الآلي. */
  const [timingOverride, setTimingOverride] = useState(false);
  /** رقمُ آخر بحثٍ عن القاعة المعتادة: كلُّ فتحٍ أو إغلاقٍ للمحرّر يُبطل ما قبله. */
  const usualRoomLookup = useRef(0);
  /* «مقترح دراسي» من الوارد: الوقتُ المطلوب ينتظر فتحَ نموذج الموعد الأصلي (src/utils/requestOpenRow.ts). */
  const openRowChange = useRef<{ rowId: number; change: RequestedChange } | null>(null);
  /** «طلب شعبة» من الإرشاد فتح هذه الإضافة (src/utils/sectionRequestHandoff.ts): يُربط بها ما يُحفظ. */
  const pendingSectionRequest = useRef<SectionRequestHandoff | null>(null);

  /* ── كل ما يخص موعداً واحداً يُمحى معه ───────────────────────────────────
   * نتائج الفحص، والاقتراحات، وملاحظات اللائحة، والاستعارة، والطلب الذي جاء
   * منه — كانت تبقى بعد الإغلاق فيفتح الموعد التالي وفيه «تعارض أستاذ» لأستاذٍ
   * لم يُختر، أو اقتراحات لقاعة موعد سابق. فتح جديد / فتح تعديل / إغلاق: كلها
   * تمرّ من هنا (A5). */
  const clearEditorTransients = () => {
    setLabPick(0);
    setError(null);
    setConflicts([]);
    setSolutions([]);
    setServerValidationIssues([]);
    setPatternNotice("");
    setLectureNotice("");
    /* أثرُ الموعد السابق على الخريجين لا يبقى في محرّرٍ جديد ولا يصل ورقةَ الاستثناء. */
    setGraduateNotice("");
    graduateNoteRef.current = "";
    setStudentFit(null); setGraduateImpact(null); setBestTime(null);
    usualRoomLookup.current += 1;
    setChecking(false);
    editorSnapshot.current = null;
    setSlotTaken(null);
    setRoomIdeas(null); setRoomIdeasNote(""); setRoomIdeasReason(undefined); setRoomReplaceable([]);
    setSlotIdeas(null); setSlotIdeasNote(""); setSlotIdeasReason(undefined); setSlotReplaceable([]);
    setAlternatives(null);
    setRegulationAlternatives([]);
    setTimingOverride(false);
    daysSeeded.current = false;
    usualDismissed.current = "";
    timingOpenedKey.current = "";
    setBorrowOpen(false); setBorrowMsg(""); setBorrowRooms([]);
    setRoomOwner(null);
    setTimeCounterOpen(false); setStartTimeLimitNotice(""); setEndTimeLimitNotice("");
    lastCheckFormKey.current = "";
    /* «طلب شعبة» يخصّ المحرّرَ الذي فُتح له وحده: إغلاقُه أو فتحُ غيره يمحوه، فلا يُربط بالطلب موعدٌ لا يخصّه. */
    pendingSectionRequest.current = null;
  };
  /* The department a new appointment opens in — one rule for every door, so the
     palette's one-line reading matches the courses of the very department the
     editor will open on (openCreate below, «اكتب الموعد بسطرٍ واحد»). */
  const createScope = () => {
    // Scope is inherited only when the user has explicitly activated the
    // board. Never revive a saved college/term behind an empty selector.
    const preferredCollege = Number(filterCollege) || 0;
    const preferredSection = Number(filterSection) || 0;
    const scoped = preferredCollege ? coerceScopeValues(scopes, preferredCollege, preferredSection, isPowerAdmin) : { collegeId: 0, sectionId: 0 };
    return {
      collegeId: scoped.collegeId,
      sectionId: scoped.sectionId || (scoped.collegeId ? resolveScopeSelection(scopes, scoped.collegeId, isPowerAdmin).defaultSectionId || 0 : 0),
      termId: Number(filterTerm) || 0,
    };
  };
  /* القفل يمنع التعديل كما يمنع الإضافة: يُقال السبب بالعبارة نفسها بدل محرّرٍ يُفتح ليُرفض عند الحفظ. */
  const lockRefusesEdit = () => {
    if (!approvalLock) return false;
    setMessage(null); setError(approvalLock);
    return true;
  };
  const openCreate = (seed?: CreateSeed) => {
      if (showMobileReadOnlyGate()) return;
      /* كلُّ أبواب الإضافة تمرّ من هنا — الزرّ والخانة الفارغة والأوامر —
         فيُقال السببُ هنا مرّةً واحدة بدل محرّرٍ يُفتح ليُرفض. */
      if (approvalLock) { setMessage(null); setError(approvalLock); return; }
      clearEditorTransients();
      setMessage(null);
      /* ── الجديد يفتح نظيفاً (A5) ─────────────────────────────────────────
       * كان النموذج يرث آخر ما حُفظ (الأستاذ، القاعة، الأيام، الوقت) فيُفتح
       * وفيه بقايا موعد سابق ويُفحص عليها قبل أن يختار المستخدم شيئاً. يبقى
       * النطاق وحده (الكلية/القسم/الفصل)؛ والإدخال المتتابع بعد حفظٍ ناجح له
       * بابه الصريح (continueCreating) لا هذا الباب. */
      const next = blank();
      const scope = createScope();
      next.AdCollegeId = scope.collegeId;
      next.AdSectionId = scope.sectionId;
      next.AdTermId = scope.termId;
      // Started from an empty square in the week: its day decides the timetable
      // duration (50 minutes on Sun/Tue/Thu, 80 on Mon/Wed).
      if (seed?.day) {
        days.forEach(day => { (next as any)[day.key] = day.key === seed.day; });
      }
      /* أيامٌ كاملةٌ من طلب أستاذ: يختار أكثر من يوم، فلا تُقصّ إلى واحد. */
      if (seed?.days?.length) {
        days.forEach(day => { (next as any)[day.key] = seed.days!.includes(day.key as DayKey); });
      }
      /* النطاقُ والمقرّرُ والأستاذ من الطلب، حين جاءت البذرةُ منه. ولا تُبذر
         قاعةٌ ولا شعبة: هما قرارُ القسم، وبذرُهما بقيمةٍ افتراضيةٍ يُنتج صفّاً
         ناقصاً يكتشفه أحدٌ بعد شهر. */
      if (seed?.collegeId) next.AdCollegeId = seed.collegeId;
      if (seed?.sectionId) next.AdSectionId = seed.sectionId;
      if (seed?.termId) next.AdTermId = seed.termId;
      if (seed?.instructorId) next.AdInstructorId = seed.instructorId;
      if (seed?.courseId) {
        next.AdCourseId = seed.courseId;
        /* ── وما لم يقله الأستاذُ يبقى فارغاً ──────────────────────────────
         *
         * النموذجُ يرث آخِرَ ما حُفظ — ومنه المبنى والقاعةُ ورقمُ الشعبة —
         * وهو تسهيلٌ صحيحٌ لمن يضيف مواعيدَ متتابعةً بيده. لكنه هنا نقيضُ
         * المقصود: إضافةٌ جاءت من طلب أستاذٍ يُفترض أن تنتظر قرارَ القسم في
         * قاعتها، فتُفتح وقاعةُ موعدٍ سابقٍ لا علاقة لها بها مكتوبةٌ فيها،
         * فتُحفظ هناك سهواً.
         *
         * فتُمحى كلُّها: القرارُ الذي لم يُتَّخذ يُعرض فارغاً، لا مملوءاً
         * بقيمةٍ ورثها النموذجُ من عملٍ آخر.
         */
        next.AdRoomCode = "";
        next.AdRoomHall = "";
        next.roomId = undefined;
        next.buildingId = undefined;
        next.locationStatus = undefined;
        next.SCode = "";
      }
      /* شعبةٌ قالها السطرُ صراحةً — أو اقترحها لمقرّره كما يقترحها اختيارُ المقرر في المحرر. */
      if (seed?.sectionCode) next.SCode = seed.sectionCode;
      // Location is never seeded from a raw string. The user selects a canonical registry record below.
      if (seed?.start) {
        next.fstarttime = seed.start;
        const seededMinutes = seed.day ? expectedMinutesForDay(seed.day as RegDayKey) : 50;
        next.fendtime = seed.end && mins(seed.end) > mins(seed.start)
          ? seed.end
          : timeFromMins(Math.min(SCHEDULE_DAY_LAST_MINUTE, mins(seed.start) + seededMinutes));
      }
      // A tap paints one cell, which follows the selected day family.
      if (seed?.end && seed.start && mins(seed.end) - mins(seed.start) <= 30) {
        next.fendtime = timeFromMins(Math.min(SCHEDULE_DAY_LAST_MINUTE, mins(seed.start) + (seed.day ? expectedMinutesForDay(seed.day as RegDayKey) : 50)));
      }
      setForm(next);
      /* يومُ خانةٍ مرسومة لم يختره المستخدم نمطاً: يُكمل نمطَ المقرر حين يُعرف (completeRegulation). */
      daysSeeded.current = Boolean(seed?.day && !seed?.days?.length);
      setCourseName(seed?.courseId ? (courseById.get(Number(seed.courseId))?.CourseName || "") : "");
      setEditId(null);
      setEditor("create");
    },
    openEdit = (row: FSchedule) => {
      if (showMobileReadOnlyGate() || lockRefusesEdit()) return;
      /* التعديل يحمّل هذا الموعد وحده، بلا أثرٍ من موعد سابق. */
      clearEditorTransients();
      setMessage(null);
      setEditId(row.id);
      const { id: _id, AdCourseName: name, ...rowValues } = row;
      const values = { ...rowValues };
      // Imported/legacy rows can occasionally carry a course without a section
      // number. Editing must never open with an inexplicably empty section: use
      // the next free number only when the stored row truly has none.
      if (!String(values.SCode || "").trim() && Number(values.AdCourseId)) {
        values.SCode = nextSectionCode(Number(values.AdCourseId), Number(values.AdTermId) || filterTerm || 0, row.id);
        sectionAutofilled.current = true;
      } else {
        sectionAutofilled.current = false;
      }
      setForm(values);
      /* الأصل لمقياس «تغيّر شيء» هو الموعد المحفوظ لا ما فُتح به النموذج: بديلٌ مقترح
         يُفتح معبّأً فيكون النموذج مختلفاً عن المحفوظ فيُضيء الحفظ ويُسأل عند الإغلاق. */
      /* الأصل يمرّ بمرجعٍ من openEditAlternative وحده (يُستهلك هنا): توقيع openEdit يبقى موعداً واحداً. */
      const savedRow = editBaseline.current;
      editBaseline.current = null;
      if (savedRow) {
        const { id: _sid, AdCourseName: _sname, ...savedValues } = savedRow as any;
        if (!String(savedValues.SCode || "").trim()) savedValues.SCode = values.SCode;
        editorSnapshot.current = editorFormKey(savedValues);
      }
      /* التعديل لا يُكمَل آلياً عند الفتح: الموعد المحفوظ يبقى كما هو حتى يمسّ المستخدم أيامه أو وقته. */
      timingOpenedKey.current = timingKeyOf(values);
      setCourseName(name || courseById.get(row.AdCourseId)?.CourseName || "");
      // A row open in someone's form is the quietest way to lose a change: it
      // looks untouched on every other screen right up until the save.
      presence.send({ editing: { rowId: row.id, rev: Number((row as any).rev || 0) } });
      setEditor("edit");
    },
    openDecisionRows = (queue: FSchedule[]) => {
      const ids = [...new Set(queue.map(row => Number(row.id)).filter(Boolean))];
      if (!ids.length) return;
      setDecisionEditQueue({ ids, index: 0 });
      const first = rows.find(row => row.id === ids[0]) || queue[0];
      if (first) openEdit(first);
    },
    back = () => {
      setDecisionEditQueue(null);
      setEditor("index");
      presence.send({ editing: null });
      setEditId(null);
      clearEditorTransients();
      /* طلبُ أستاذٍ فُتح ثم أُغلق دون حفظ لا يلحق بالموعد التالي. */
      pendingHandoff.current = null;
      /* وكذلك «طلب شعبة» أُغلق محرّرُه دون حفظ: لا يُربط به موعدٌ يُضاف بعده لسببٍ آخر. */
      pendingSectionRequest.current = null;
      setForm(blank());
      setCourseName("");
    };
  /**
   * ── إدخال متتابع ───────────────────────────────────────────────────────────
   *
   * A term is entered a hundred appointments at a time, and they arrive in
   * runs: one course, sections 501, 502, 503 — same college, same department,
   * same term, usually the same lecturer and the same hall, at a different
   * hour each. The old flow closed the editor on every save, so the person
   * re-opened it and re-chose the same five things a hundred times over.
   *
   * A successful creation now leaves the editor standing with that run already
   * filled in and the next section number chosen, so only what genuinely
   * differs is left to type.
   *
   * The hour is deliberately the one field cleared. Two sections on the same
   * lecturer in the same hall at the same hour is a double booking, so keeping
   * the time would open every new appointment already in conflict — and the
   * hour is the thing the person is reading off the sheet anyway. Everything
   * kept here is safe to keep: neither a lecturer nor a hall nor a set of days
   * can collide until an hour is given.
   *
   * The section number is taken from the row that was just saved, not from
   * `rows` — the board has only just been told about it.
   */
  const continueCreating = (justSaved: any) => {
    const courseId = Number(justSaved?.AdCourseId || 0);
    const termId = Number(justSaved?.AdTermId || 0);
    const savedCode = Number(String(justSaved?.SCode || "").trim());
    const suggested = Number(nextSectionCode(courseId, termId, null));
    const nextCode = Number.isFinite(savedCode) && savedCode >= 501
      ? String(Math.max(Number.isFinite(suggested) ? suggested : 0, savedCode + 1))
      : nextSectionCode(courseId, termId, null);
    setForm({
      ...blank(),
      AdCollegeId: Number(justSaved?.AdCollegeId || 0),
      AdSectionId: Number(justSaved?.AdSectionId || 0),
      AdTermId: termId,
      AdCourseId: courseId,
      SCode: nextCode,
      AdInstructorId: Number(justSaved?.AdInstructorId || 0),
      buildingId: justSaved?.buildingId,
      roomId: justSaved?.roomId,
      AdRoomCode: justSaved?.AdRoomCode || "",
      AdRoomHall: justSaved?.AdRoomHall || "",
      locationStatus: justSaved?.locationStatus,
      fsunday: Boolean(justSaved?.fsunday),
      fmonday: Boolean(justSaved?.fmonday),
      ftuesday: Boolean(justSaved?.ftuesday),
      fwednesday: Boolean(justSaved?.fwednesday),
      fthursday: Boolean(justSaved?.fthursday),
      fstarttime: "",
      fendtime: "",
    });
    setCourseName(courseById.get(courseId)?.CourseName || "");
    setEditId(null);
    clearEditorTransients();
    /* The number was offered, not typed — so changing the course still moves it. */
    sectionAutofilled.current = true;
    setEditor("create");
    /* The hour is the only empty field left, so that is where the cursor
       belongs — the next appointment starts with a keystroke, not a hunt. */
    requestAnimationFrame(() => {
      const hour = document.querySelector<HTMLInputElement>('[data-guide-editor-field="time"]');
      hour?.focus();
      /* الساعةُ القديمة تبقى ظاهرةً لحظةً قبل أن يُفرغها النموذج: تُحدَّد كلُّها، فأولُ رقمٍ يُكتب يحلّ محلها. */
      hour?.select();
    });
  };
  /* ── لا يضيع إدخالٌ بضغطة Esc (المراجعة 2026-11-14، البند 5) ─────────────────────
     صورةُ النموذج لحظةَ فتحه (أو بعد كل حفظٍ متتابع) — وما خالفها «تغييرٌ لم يُحفظ»: ✕ وEsc و«تراجع»
     تسأل قبل أن تُغلق، وزرُّ الحفظ في «تعديل» لا يُضيء قبل أن يتغيّر شيء (البند 10). */
  const editorFormKey = (value: Partial<FSchedule>) => JSON.stringify([
    value.AdCollegeId, value.AdSectionId, value.AdTermId, value.AdCourseId, String(value.SCode || ""), value.AdInstructorId,
    ...days.map(day => Boolean((value as any)[day.key])), value.fstarttime || "", value.fendtime || "",
    value.AdRoomCode || "", value.AdRoomHall || "", value.roomId || "", value.locationStatus || "", (value as any).companionRoomId || "",
    Boolean((value as any).practical),
  ]);
  const editorDirty = editor !== "index" && editorSnapshot.current !== null && editorSnapshot.current !== editorFormKey(form);
  /* أولُ صورةٍ يرسمها المحرّر بعد فتحه — قبل أن يكمل الإكمالُ الآلي شيئاً — هي الأصل. */
  useEffect(() => {
    if (editor !== "index" && editorSnapshot.current === null) editorSnapshot.current = editorFormKey(form);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editId, form]);
  const closingEditor = useRef(false);
  const requestClose = async () => {
    if (closingEditor.current || saving) return;
    if (editorDirty) {
      closingEditor.current = true;
      try {
        const leave = await visualConfirm({
          title: editor === "edit" ? "إغلاق دون حفظ التعديل؟" : "إغلاق الموعد دون حفظ؟",
          message: "ما أدخلته لم يُحفظ بعد، وسيُفقد إن أغلقت الآن.",
          confirmLabel: "أغلق دون حفظ",
          cancelLabel: "أكمل الإدخال",
          tone: "danger",
          compact: true,
        });
        if (!leave) return;
        // التخلي الصريح عن «موعد جديد» وحده يمحو مسودته؛ إغلاق تعديلٍ لا يلمسها.
        if (editor === "create") clearDraft();
      } finally {
        closingEditor.current = false;
      }
    }
    back();
  };
  /* ── مسودةٌ لا تضيع (فكرة المراجعة 2026-11-14) ───────────────────────────────────────
     ما يُكتب في «موعد جديد» يُحفظ على هذا الجهاز لحظةً بلحظة، فإن أُغلق المتصفح أو انقطع الاتصال عُرضت عند الفتح
     التالي شريحةٌ واحدة: «استعد». الإغلاقُ المقصود (تأكيد «أغلق دون حفظ») والحفظُ الناجح يمحوانها — فلا يبقى إلا ما ضاع. */
  const draftKey = `schedule-appt-draft:${Number(user?.SystemUserId || 0)}`;
  type DraftSnapshot = { form: Partial<FSchedule>; courseName: string; at: number; timingOverride?: boolean };
  const readDraft = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(draftKey) || "null");
      return saved && Number(saved.at) > Date.now() - 24 * 3600_000 && saved.form?.AdCourseId ? saved as DraftSnapshot : null;
    } catch { return null; }
  };
  const clearDraft = () => { try { window.localStorage.removeItem(draftKey); } catch { /* التخزين قد يغيب */ } };
  const [draftOffer, setDraftOffer] = useState<DraftSnapshot | null>(null);
  useEffect(() => { setDraftOffer(editor === "create" ? readDraft() : null); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editId]);
  useEffect(() => {
    if (editor !== "create" || !editorDirty || !form.AdCourseId) return;
    /* مسودةٌ معروضة لم يُجب عنها بعد لا تُكتب فوقها: اختيار مقررٍ جديد كان يمحوها بصمت. */
    if (draftOffer) return;
    try { window.localStorage.setItem(draftKey, JSON.stringify({ form, courseName, at: Date.now(), timingOverride })); } catch { /* ممتلئ أو محجوب */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editorDirty, form, courseName, timingOverride, draftOffer]);
  /** نطاقٌ بكلمات: «الكلية · القسم · الفصل» لمسودةٍ أو لنموذج. */
  const scopeLabelOf = (f: Partial<FSchedule>) => [
    colleges.find(item => Number(item.AdCollegeId) === Number(f.AdCollegeId))?.AdCollegeName,
    sections.find(item => Number(item.AdSectionId) === Number(f.AdSectionId))?.AdSectionName,
    terms.find(item => Number(item.AdTermId) === Number(f.AdTermId))?.AdTermName,
  ].filter(Boolean).join(" · ");
  const draftScopeDiffers = (draft: Partial<FSchedule> | undefined) => Boolean(draft) && (
    Number(draft!.AdCollegeId || 0) !== Number(form.AdCollegeId || 0)
    || Number(draft!.AdSectionId || 0) !== Number(form.AdSectionId || 0)
    || Number(draft!.AdTermId || 0) !== Number(form.AdTermId || 0));
  const restoreDraft = async () => {
    if (!draftOffer) return;
    const differs = draftScopeDiffers(draftOffer.form);
    if (editorDirty && !(await visualConfirm({
      title: "استبدال ما كتبته بالمسودة؟",
      message: "ما أدخلته الآن في هذا النموذج سيُستبدل بالمسودة المحفوظة.",
      confirmLabel: "استعد المسودة", cancelLabel: "أبقِ ما كتبت", tone: "warning", compact: true,
    }))) return;
    setForm({ ...blank(), ...draftOffer.form });
    setCourseName(draftOffer.courseName || courseById.get(Number(draftOffer.form.AdCourseId))?.CourseName || "");
    sectionAutofilled.current = false;
    /* التجاوز المتعمَّد يعود كما كان: بدونه يعيد الإكمال اللائحي الأيام والنهاية فتصير «أحد فقط 50د» أحد/ثلاثاء/خميس. */
    const course = courseById.get(Number(draftOffer.form.AdCourseId || 0));
    const draftDays = days.filter(item => Boolean((draftOffer.form as any)[item.key])).map(item => item.key as RegDayKey);
    setTimingOverride(draftOffer.timingOverride ?? (regulationFit(course, draftDays, String(draftOffer.form.fstarttime || ""), String(draftOffer.form.fendtime || "")) === "off"));
    timingCourseKey.current = Number(draftOffer.form.AdCourseId) || 0;
    daysSeeded.current = false;
    setDraftOffer(null);
    if (differs) setMessage(`استُعيدت المسودة بنطاقها: ${scopeLabelOf(draftOffer.form)}.`);
  };
  const dropDraft = () => { clearDraft(); setDraftOffer(null); };
  /* The Escape listener is registered once; these keep it from asking an old
     render whether an editor is open. */
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const backRef = useRef<(() => void) | null>(null);
  backRef.current = () => { void requestClose(); };
  const revealHallOccupant = (occupant: FSchedule) => {
    const rowId = Number(occupant?.id || 0);
    if (!rowId) return;
    setHallBusyPreview(null);
    back();
    setQuickSearch("");
    setViewMode("week");
    setReviewFocus(new Set([rowId]));
    let attempts = 0;
    const seek = () => {
      window.requestAnimationFrame(() => {
        const card = document.querySelector<HTMLElement>(`.week-event[data-row-id="${rowId}"], [data-row-id="${rowId}"]`);
        if (!card && attempts++ < 30) { window.setTimeout(seek, 35); return; }
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
          card.setAttribute("data-hall-reveal", "true");
          window.setTimeout(() => card.removeAttribute("data-hall-reveal"), 2200);
        }
        window.setTimeout(() => { void openContext(occupant); }, card ? 260 : 0);
      });
    };
    seek();
  };
  /**
   * «افتح الموعد» من فحص جدول التسجيل: الموعدُ قد لا يكون مرسوماً — القائمةُ تعرض أوّل
   * صفحةٍ منها، والبحثُ والمفتاحُ و«المنتدبون فقط» و«بانتظار التثبيت» تخفي غيرها. فيُكشف
   * أولاً كما يكشف «من يشغل القاعة؟» (revealHallOccupant): تُرفع المرشّحات التي تخفيه،
   * ويُفتح الأسبوع حيث كل موعدٍ مرسوم، ثم يُنتظر بطاقته حتى تُرسم فيُمرَّر إليها وتُميَّز.
   */
  const revealAppointment = (rowId: number) => {
    if (!rowId || !rows.some(row => Number(row.id) === rowId)) return;
    back();
    setQuickSearch("");
    setHueHidden(new Set());
    setVisitingOnly(false);
    setPendingOnly(false);
    setVisibleLimit(limit => Math.max(limit, rows.length));
    setViewMode("week");
    setReviewFocus(new Set([rowId]));
    let attempts = 0;
    const seek = () => {
      window.requestAnimationFrame(() => {
        const weekReady = Boolean(document.querySelector(".week-surface"));
        const card = weekReady ? document.querySelector<HTMLElement>(`.week-event[data-row-id="${rowId}"], [data-row-id="${rowId}"]`) : null;
        if (!card && attempts++ < 30) { window.setTimeout(seek, 35); return; }
        if (!card) return;
        card.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        card.classList.add("changes-row-focus");
        window.setTimeout(() => card.classList.remove("changes-row-focus"), 1800);
      });
    };
    seek();
  };
  const setNumber = (key: keyof typeof form, raw: string) =>
    setForm((prev) => ({ ...prev, [key]: Number(raw) || 0 }));
  const englishDigits = (v: string) => /^\d*$/.test(normalizeArabicDigits(v));
  /**
   * The scope a painted appointment is filed under.
   *
   * The grid a stroke was drawn on already belongs to one college, one
   * department and one term — that is what makes it *this* grid. The card
   * therefore never asks again; it reads the open scope, falls back to the last
   * save the way the full form does, and lets the scope rules have the last
   * word so a coordinator can never file a lecture outside their own remit.
   */
  const quickScope = () => {
    const last = lastSavedRef.current || savedPrefs.lastSaved || null;
    const stored = readSharedScope(Number(user?.SystemUserId || 0));
    const preferredCollege =
      filterCollege || Number(last?.AdCollegeId) || stored.collegeId || filterScope.defaultCollegeId || 0;
    const preferredSection =
      filterSection || Number(last?.AdSectionId) || stored.sectionId || 0;
    const scoped = coerceScopeValues(scopes, preferredCollege, preferredSection, isPowerAdmin);
    const sectionId =
      scoped.sectionId || resolveScopeSelection(scopes, scoped.collegeId, isPowerAdmin).defaultSectionId || 0;
    return {
      collegeId: scoped.collegeId,
      sectionId,
      termId: filterTerm || Number(last?.AdTermId) || latestTermId || 0,
    };
  };
  /* The courses the card may offer: the department's own, which is the only set
     a lecture on this grid can be drawn from. */
  const quickCourses = useMemo(
    () => courses.filter(c => c.AdSectionId === quickScope().sectionId),
    [courses, filterSection, filterCollege, filterTerm, scopes, isPowerAdmin],
  );
  // The paint gesture ends on a window listener registered once, so it reaches
  // the card through a ref rather than by re-binding on every render.
  paintOpen.current = (seed) => {
    setQuickError(null);
    // Nothing to choose from is not a card, it is a dead end — the full editor
    // can still fetch and explain, so the stroke goes there instead.
    if (!quickCourses.length || !instructors.length) { openCreate(seed); return; }
    /* «موعد جديد» يُفتح نظيفاً (A5): لا أستاذ ولا قاعة من موعدٍ سابق — اليوم والوقت
       من الرسم وحدهما، والقاعة فقط إن رُسم في عمود قاعةٍ بعينها. */
    quickMeter.current = createEntryMeter("create");
    quickMeter.current.mark("quick-card");
    setQuick({
      day: seed.day,
      dayLabel: days.find(d => d.key === seed.day)?.label || "",
      start: seed.start,
      end: seed.end,
      x: seed.x,
      y: seed.y,
      instructorId: 0,
      room: String(seed.roomCode ?? ""),
      hall: String(seed.roomHall ?? ""),
    });
  };
  /**
   * What the browser can already tell about a painted hour.
   *
   * Modest on purpose, exactly like the drag field: it names only what is
   * certainly true of rows already on screen — this instructor or this hall
   * busy across the same minutes — and leaves every subtler judgement to the
   * server, which stays the only thing that can refuse a save.
   */
  const quickConflict = (draft: QuickDraft, day: DayKey): string | null => {
    const from = mins(draft.start), to = mins(draft.end);
    if (to <= from) return "وقت النهاية يجب أن يكون بعد وقت البداية.";
    if (!withinUniversityDay(from, to)) return `الوقت خارج الدوام الشامل (${formatScheduleTimeRange(SCHEDULE_DAY_START_TIME, SCHEDULE_DAY_END_TIME)}).`;
    const busy = rows.find(r =>
      Boolean((r as any)[day]) &&
      mins(r.fstarttime) < to && mins(r.fendtime) > from &&
      ((draft.instructorId && r.AdInstructorId === draft.instructorId) ||
        (draft.roomId && String(r.roomId || "") === String(draft.roomId))));
    if (!busy) return null;
    const what = busy.AdCourseName || courseById.get(busy.AdCourseId)?.CourseName || "موعد آخر";
    const why = draft.instructorId && busy.AdInstructorId === draft.instructorId ? "الأستاذ مرتبط بـ" : "القاعة محجوزة لـ";
    return `${why}${what} ${formatScheduleTimeRange(busy.fstarttime, busy.fendtime)}`;
  };
  const selectedFormDays = days.filter(d=>Boolean(form[d.key]));
  /* إضاءةٌ قصيرة على الأيام والنهاية حين يكملهما النمط آلياً — يرى المستخدم ما تغيّر. */
  const [autofillFlash, flashAutofill] = useAutofillFlash();
  /* أفرغ المستخدم الأيام بيده: لا يُعاد النمط المعتاد حتى يتغيّر المقرر أو البداية. */
  const usualDismissed = useRef("");
  /* مفتاح التوقيت لحظة فتح «تعديل»: لا إكمال حتى يتغيّر. */
  const timingOpenedKey = useRef("");
  /* شرائح البدائل اللائحية لليوم المضغوط (B1). */
  const [regulationAlternatives, setRegulationAlternatives] = useState<RegulationChoice[]>([]);
  /* مفتاح القيم التي فُحصت آخر مرة: تحديثٌ حيّ للجدول يعيد الفحص بصمت، وتغييرُ
     النموذج وحده يُظهر «يفحص». */
  const lastCheckFormKey = useRef("");
  /* ── الاستعارة داخل المحرر، بلا مغادرة ────────────────────────────────────
   * صاحب الجدول عالقٌ في وضع موعد: لا قاعة له في هذا الوقت. لا يريد أن
   * تُقذف أمامه شاشةٌ عملاقة تقطع عمله — يريد أن يستعير هنا، ويكمل. فالتلميح
   * يفتح لوحةً صغيرة أسفله: القاعات المتاحة للاستعارة في يومه ووقته، بزرّ
   * «اطلب» يرسل الطلب في مكانه، ثم يواصل جدوله؛ وتظهر القاعة في مختاره بعد
   * الموافقة. لا انتقال، ولا شاشة تملأ العين. */
  const [borrowOpen, setBorrowOpen] = useState(false);
  const [borrowBusy, setBorrowBusy] = useState(false);
  const [borrowMsg, setBorrowMsg] = useState("");
  const [borrowRooms, setBorrowRooms] = useState<any[]>([]);
  const [borrowQuery, setBorrowQuery] = useState("");
  const [borrowDay, setBorrowDay] = useState("");
  const [borrowBuilding, setBorrowBuilding] = useState("");
  const [borrowDept, setBorrowDept] = useState("");
  /** رمزا مبنى وقاعة ← سجلُّهما الرسمي (المعرّفان) في نطاق النموذج؛ null إن لم يكونا في السجل. */
  const resolveRegistryRoom = async (building: string, hall: string, scope: Partial<FSchedule> = form): Promise<Partial<FSchedule> | null> => {
    try {
      const q = new URLSearchParams({ collegeId: String(scope.AdCollegeId || 0), sectionId: String(scope.AdSectionId || 0) });
      if (scope.AdTermId) q.set("termId", String(scope.AdTermId));
      const response = await fetch(`/api/location-registry?${q}`, { credentials: "include" });
      if (!response.ok) return null;
      const data = await response.json();
      const code = (text: unknown) => String(text ?? "").trim().toUpperCase();
      const b = (Array.isArray(data?.buildings) ? data.buildings : []).find((item: any) => code(item.officialCode) === code(building));
      const r = b ? (Array.isArray(data?.rooms) ? data.rooms : []).find((item: any) => item.buildingId === b.id && code(item.canonicalCode) === code(hall)) : null;
      return b && r ? { buildingId: b.id, roomId: r.id, AdRoomCode: b.officialCode, AdRoomHall: r.canonicalCode, locationStatus: "VERIFIED" } : null;
    } catch { return null; }
  };
  /** يفتح تعديل موعدٍ ممتلئاً ببديلٍ مقترح: المعرّفان يُحلّان مع الرمزين معاً، والأصل هو المحفوظ. */
  const openEditAlternative = async (row: FSchedule, patch: Partial<FSchedule>) => {
    let merged: Partial<FSchedule> = { ...patch };
    if ((patch.AdRoomCode || patch.AdRoomHall) && !(patch as any).roomId) {
      const registry = await resolveRegistryRoom(String(patch.AdRoomCode || ""), String(patch.AdRoomHall || ""), row);
      merged = registry
        ? { ...merged, ...registry }
        : { ...merged, buildingId: undefined, roomId: undefined, locationStatus: undefined };
    }
    editBaseline.current = row;
    openEdit({ ...row, ...merged, id: row.id } as FSchedule);
  };
  const openBorrow = async () => {
    studioMark("borrow");
    const next = !borrowOpen;
    setBorrowOpen(next);
    if (!next) return;
    setBorrowBusy(true); setBorrowMsg(""); setBorrowRooms([]); setBorrowQuery(""); setBorrowDay(""); setBorrowBuilding(""); setBorrowDept("");
    try {
      const q = new URLSearchParams({ collegeId: String(form.AdCollegeId || 0), sectionId: String(form.AdSectionId || 0), termId: String(form.AdTermId || 0) });
      const response = await fetch(`/api/hall-barter?${q}`, { credentials: "include" });
      const data = await response.json().catch(() => ({}));
      const dayKeys = new Set(selectedFormDays.map((d: any) => d.key));
      const start = form.fstarttime, end = form.fendtime;
      const covers = (o: any) => (!start || !end) ? true : (String(o.startTime) <= start && String(o.endTime) >= end);
      const ops = (Array.isArray(data?.opportunities) ? data.opportunities : [])
        .filter((o: any) => (dayKeys.size ? dayKeys.has(o.day) : true) && covers(o));
      const seen = new Set<string>(); const list: any[] = [];
      for (const o of ops) { const k = String(o.roomId || `${o.roomCode}${o.roomHall}`); if (seen.has(k)) continue; seen.add(k); list.push(o); }
      setBorrowRooms(list);
    } catch { setBorrowRooms([]); } finally { setBorrowBusy(false); }
  };
  const requestBorrow = async (op: any) => {
    if (refuseInPractice()) return;
    setBorrowBusy(true);
    try {
      const response = await fetch("/api/hall-barter/requests", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ collegeId: form.AdCollegeId, sectionId: form.AdSectionId, termId: form.AdTermId, opportunityId: op.id }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "تعذر إرسال الطلب");
      setBorrowMsg(`أُرسل طلب استعارة ${op.roomCode}/${op.roomHall} إلى ${op.ownerSectionName}. تظهر في مختار القاعة بعد الموافقة — واصل جدولك.`);
      setBorrowRooms(list => list.filter(x => x.id !== op.id));
    } catch (e: any) { setBorrowMsg(e?.message || "تعذر إرسال الطلب"); } finally { setBorrowBusy(false); }
  };
  /* Clicking the start-time field brings the shared wheel counter to it, the
     same one the quick-add card opens on, instead of leaving the editor with a
     bare native time input. */
  const [timeCounterOpen, setTimeCounterOpen] = useState(false);
  const [startTimeLimitNotice, setStartTimeLimitNotice] = useState("");
  const [endTimeLimitNotice, setEndTimeLimitNotice] = useState("");
  const timeCounterAnchor = useRef<HTMLDivElement | null>(null);
  /**
   * Three proposed placements, ranked.
   *
   * The days and the length of the lecture are the question; the answer is a
   * time and a hall that leave the instructor the least idle time and the
   * shortest walk. Asking is explicit — nothing is computed while typing, and
   * nothing is written until a suggestion is chosen.
   */
  /**
   * Whose hall is this?
   *
   * Asked from the room alone, so the answer arrives while the room is being
   * typed rather than after the day and the time are filled in. It is a
   * warning, never a block: booking another department's hall is sometimes
   * exactly what was intended — it just should never happen by accident.
   */
  const [roomOwner, setRoomOwner] = useState<any>(null);
  useEffect(() => {
    const room = String(form.AdRoomCode || "").trim();
    const hall = String(form.AdRoomHall || "").trim();
    if (!room || !hall || !form.AdCollegeId || !form.AdSectionId) { setRoomOwner(null); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({
          room, hall,
          collegeId: String(form.AdCollegeId),
          sectionId: String(form.AdSectionId)
        });
        const response = await fetch(`/api/rooms/owner?${query}`, { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        setRoomOwner(data?.owner || null);
      } catch { /* an aborted lookup is the normal case while typing */ }
    }, 320);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [form.AdRoomCode, form.AdRoomHall, form.AdCollegeId, form.AdSectionId]);

  const roomIdeasKey = `${form.AdTermId}|${form.AdCollegeId}|${form.AdSectionId}|${form.AdCourseId}|${form.SCode}|${form.fstarttime}|${form.fendtime}|${days.map(d => (form as any)[d.key] ? 1 : 0).join("")}|${form.AdInstructorId}`;
  const currentSuggestionKey = useRef(roomIdeasKey);
  currentSuggestionKey.current = roomIdeasKey;
  const [slotIdeas, setSlotIdeas] = useState<any[] | null>(null);
  const [slotIdeasNote, setSlotIdeasNote] = useState("");
  const [slotIdeasReason, setSlotIdeasReason] = useState<SuggestionReply["reason"]>(undefined);
  const [slotBusy, setSlotBusy] = useState(false);
  /* 🔄 خانات «هيئة تدريسية» المطابقة تماماً في «اقترح لي وقتاً وقاعة» (موعدٌ جديد لأستاذٍ حقيقي). */
  const [slotReplaceable, setSlotReplaceable] = useState<ReplaceableSection[]>([]);
  /* المدة التي يُسأل بها «وقت وقاعة»: مدة الموعد إن كُتبت، وإلا مدة نمط اللائحة
     للأيام المختارة، وإلا عادة القسم — لا 60 دقيقة ثابتة لا تطابق أي نمط. */
  const suggestionDuration = () => {
    if (form.fstarttime && form.fendtime && mins(form.fendtime) > mins(form.fstarttime)) return mins(form.fendtime) - mins(form.fstarttime);
    const choice = regulationChoiceFor(courseById.get(Number(form.AdCourseId || 0)), daysOfRow(form as any));
    return choice?.minutes || expectedDurationForSelection(form) || 50;
  };
  /* «اقترح لي وقتاً وقاعة» · «اقترح قاعة متاحة» · «اقترح بديلاً آمناً»: محرّكٌ واحد
     (suggestionClient ← /api/schedules/suggest-slots)، والردّ الفارغ يحمل سببه. */
  const askForSlots = async () => {
    studioMark("suggest-slots");
    const requestedKey = roomIdeasKey;
    setSlotBusy(true);
    setSlotIdeas(null);
    setSlotIdeasNote("");
    setSlotIdeasReason(undefined);
    try {
      const data = await fetchSuggestions(suggestionBody({ ...form, excludeId: editId || 0, instructorRequestId: pendingHandoff.current?.requestId }, "slot", suggestionDuration()));
      if (currentSuggestionKey.current !== requestedKey) return;
      setSlotIdeasNote(String(data.note || ""));
      setSlotIdeasReason(data.reason);
      setSlotReplaceable(editor === "create" && Number(form.AdInstructorId || 0) ? data.replaceable : []);
      setSlotIdeas(data.slots);
    } catch (e: any) {
      if (currentSuggestionKey.current !== requestedKey) return;
      setError(friendlyError(e));
      setSlotIdeas([]);
    } finally {
      setSlotBusy(false);
    }
  };
  /* «اقترح قاعة»: اليوم والوقت محسومان، فيُسأل الخادم بالقاعدة نفسها التي
     يجيب بها «اقترح لي وقتاً وقاعة» — لكن عند هذه الخانة وحدها — عن قاعات
     القسم كلها (في كل مبانيه، والمستعارة المعتمدة) الخالية فيها. يظهر حتى
     والقاعة «بانتظار التثبيت» أو مختارة، فهو بالضبط ما يحتاجه صفٌّ مستورد. */
  const [roomIdeas, setRoomIdeas] = useState<any[] | null>(null);
  const [roomIdeasNote, setRoomIdeasNote] = useState("");
  const [roomIdeasReason, setRoomIdeasReason] = useState<SuggestionReply["reason"]>(undefined);
  const [roomReplaceable, setRoomReplaceable] = useState<ReplaceableSection[]>([]);
  const [roomIdeasBusy, setRoomIdeasBusy] = useState(false);
  const [alternatives, setAlternatives] = useState<SuggestionReply | null>(null);
  useEffect(() => { setRoomIdeas(null); setSlotIdeas(null); setRoomIdeasNote(""); setSlotIdeasNote(""); setRoomReplaceable([]); setSlotReplaceable([]); setAlternatives(null); }, [roomIdeasKey]);
  /* اقتراحٌ محفوظ في الذاكرة القصيرة لا يبقى بعد تغيّر الجدول. */
  useEffect(() => { forgetSuggestions(); }, [rows]);
  const askForRooms = async () => {
    studioMark("room-suggest");
    if (roomIdeas) { setRoomIdeas(null); return; }
    const requestedKey = roomIdeasKey;
    setRoomIdeasNote("");
    setRoomIdeasReason(undefined);
    setRoomIdeasBusy(true);
    try {
      const data = await fetchSuggestions(suggestionBody({ ...form, excludeId: editId || 0, instructorRequestId: pendingHandoff.current?.requestId }, "room"));
      if (currentSuggestionKey.current !== requestedKey) return;
      setRoomIdeasNote(String(data.note || ""));
      setRoomIdeasReason(data.reason);
      setRoomReplaceable(editor === "create" && Number(form.AdInstructorId || 0) ? data.replaceable : []);
      setRoomIdeas(data.slots);
    } catch (e: any) {
      if (currentSuggestionKey.current !== requestedKey) return;
      setError(friendlyError(e));
      setRoomIdeas([]);
    } finally {
      setRoomIdeasBusy(false);
    }
  };
  /* اختيار اقتراح يملأ الوقت والقاعة الرسمية والمرفق المرافق معاً — فلا يبقى
     «المقرر يتطلب مرفقاً» بعد اختيار اقتراحٍ وجد له المحرّك مرفقاً متاحاً. */
  const takeSlot = (slot: any) => {
    setRoomIdeas(null);
    setForm(prev => ({
      ...prev, fstarttime: slot.start || prev.fstarttime, fendtime: slot.end || prev.fendtime,
      ...(slot.roomId&&slot.buildingId?{buildingId:slot.buildingId,roomId:slot.roomId,AdRoomCode:slot.room,AdRoomHall:slot.hall,locationStatus:"VERIFIED" as const}:{}),
      ...(slot.companionRoomId?{companionRoomId:slot.companionRoomId,companionRoomLabel:slot.companionRoomLabel||""}:{}),
    }));
    setSlotIdeas(null);
    setAlternatives(null);
  };
  /* ── «أفضل وقت» يبحث عن القاعة أيضاً (المراجعة 2026-11-14) ───────────────────────────────
     الضغطة تضع الأيام والبداية والنهاية كخانات الأسبوع، ثم تسأل محرّك الاقتراح نفسه («اقترح قاعة») عن قاعةٍ خالية
     في ذلك الوقت — القاعة والأستاذ والمرفق والانتقال كلها — وتضع الأولى. إن كانت القاعة المختارة خاليةً فيه بقيت،
     وإن لم توجد قاعةٌ بقي الوقتُ وحده ويقول الفحص الحيّ ما يخصّ القاعة. لا رقمَ قاعةٍ في الزرّ ولا في سطرٍ إضافي:
     تظهر القاعة في خطوة «أين؟» كأي اختيار. */
  const [bestBusy, setBestBusy] = useState(false);
  /* ── «سبقك زميل ⏱️» ──────────────────────────────────────────────────────────
     الخادم يعيد 409 برمز slot-taken حين يأخذ كاتبٌ آخر القاعة أو الأستاذ بين الفحص والكتابة. النموذج يبقى كما هو،
     ويُقال ما أُخذ ومتى، ويُعرض بديلان جاهزان من محرّك الاقتراح نفسه — لا خطأ عامٌّ ولا بدء من الصفر. */
  /* «حلّ بسلسلة»: ورقة تقترح نقل مواعيد أخرى تُخلي المكان للمسوّدة (src/utils/chainSolve). */
  const [chainOpen, setChainOpen] = useState(false);
  const [slotTaken, setSlotTaken] = useState<{ what: string; when: string; options: any[]; loading: boolean } | null>(null);
  const handleSlotTaken = async (failure: any, attempted: Partial<FSchedule>) => {
    const issues: any[] = Array.isArray(failure?.issues) ? failure.issues : [];
    const first = issues[0] || {};
    const what = String(first.message || failure?.message || "أُخذ هذا الوقت");
    const when = attempted.fstarttime && attempted.fendtime ? `${arabicDays(attempted as any)} · ${formatScheduleTimeRange(attempted.fstarttime, attempted.fendtime)}` : "";
    setSlotTaken({ what, when, options: [], loading: true });
    try {
      const data = await fetchSuggestions(suggestionBody({ ...attempted, excludeId: editId || 0, instructorRequestId: pendingHandoff.current?.requestId }, "slot", suggestionDuration()));
      setSlotTaken(current => current ? { ...current, options: (data.slots || []).slice(0, 2), loading: false } : current);
    } catch {
      setSlotTaken(current => current ? { ...current, loading: false } : current);
    }
  };
  const pickBestTime = async (best: BestTime) => {
    pickFromMiniWeek({ day: best.day as RegDayKey, days: best.days as RegDayKey[], start: best.start, end: best.end });
    const courseId = Number(form.AdCourseId || 0);
    const clickInstructor = Number(form.AdInstructorId || 0), clickRoom = String(form.roomId || ""), clickCode = String(form.AdRoomCode || ""), clickHall = String(form.AdRoomHall || "");
    const bestDaysKey = days.map(day => best.days.includes(day.key as RegDayKey) ? "1" : "0").join("");
    setBestBusy(true);
    try {
      const timed: any = { ...form, fstarttime: best.start, fendtime: best.end };
      days.forEach(day => { timed[day.key] = best.days.includes(day.key); });
      const reply = await fetchSuggestions(suggestionBody({ ...timed, excludeId: editor === "edit" ? editId || 0 : 0, instructorRequestId: pendingHandoff.current?.requestId }, "room"));
      const free = reply.slots.filter(slot => slot.roomId && slot.buildingId);
      if (!free.length || (form.roomId && free.some(slot => slot.roomId === form.roomId))) return;
      const first = free[0];
      /* بين الضغطة والرد قد يختار المستخدم قاعةً أو أستاذاً أو يغيّر الأيام: لا نكتب فوق اختياره. */
      setForm(previous => Number(previous.AdInstructorId || 0) !== clickInstructor
        || String(previous.roomId || "") !== clickRoom || String(previous.AdRoomCode || "") !== clickCode || String(previous.AdRoomHall || "") !== clickHall
        || days.map(day => (previous as any)[day.key] ? "1" : "0").join("") !== bestDaysKey
        || Number(previous.AdCourseId || 0) !== courseId || previous.fstarttime !== best.start ? previous : {
        ...previous, buildingId: first.buildingId, roomId: first.roomId, AdRoomCode: first.room, AdRoomHall: first.hall, locationStatus: "VERIFIED" as const,
        ...(first.companionRoomId ? { companionRoomId: first.companionRoomId, companionRoomLabel: first.companionRoomLabel || "" } : {}),
      });
    } catch { /* بلا قاعة: يبقى الوقت وحده */ } finally { setBestBusy(false); }
  };
  /* 🔄 إسناد الأستاذ إلى شعبة «هيئة تدريسية» القائمة للمقرر نفسه بدل موعدٍ جديد:
     تعديل صفٍّ واحد عبر بوابة الحفظ نفسها (PUT)، مسجَّل، وبزرّ تراجع. */
  const [replaceBusy, setReplaceBusy] = useState(false);
  /* ── 🔄 «هيئة تدريسية»: إسناد · تبديل · استبدال — طلبٌ واحد ذرّي (G3) ──────
     الخادم (/api/schedules/placeholder-action) يفحص كل خطوة بمساري الحفظ والتعديل
     على الأسبوع كما سيصير، ثم يكتب الشعبة والموعد الجديد معاً أو لا شيء، ويعيد
     خطوات التراجع. هنا: تأكيدٌ بصورة «قبل/بعد»، ثم ضغطة واحدة. */
  /* `source`: الموعد الذي يُبحث له — النموذج الكامل افتراضاً، أو مسوّدة «موعد جديد» السريع. */
  const placeholderAction = async (section: ReplaceableSection, action: "assign" | "swap" | "replace", source?: { appointment: Partial<FSchedule>; done: () => void }) => {
    if (refuseInPractice()) return;
    const draft: any = source?.appointment || form;
    const target = rows.find(row => Number(row.id) === Number(section.rowId));
    const teacherId = Number(draft.AdInstructorId || 0);
    if (!target || !teacherId) { setError("اختر الأستاذ أولاً."); return; }
    if (action !== "assign" && (!draft.AdCourseId || !String(draft.SCode || "").trim())) { setError("أكمل المقرر والشعبة أولاً."); return; }
    const teacher = instructorById.get(teacherId)?.AdInstructorName || "الأستاذ";
    const where = `${target.AdRoomCode}/${target.AdRoomHall} · ${formatScheduleTimeRange(target.fstarttime, target.fendtime)}`;
    const students = section.radar ? ` في رادار التسجيل ${countOf(section.radar.seated, AR.student)} على ${countOf(section.radar.sections, AR.section)} لهذا المقرر — انقل المتأثرين قبل التغيير.` : "";
    setReplaceBusy(true);
    try {
      let swapTo: any = null;
      if (action === "swap") {
        const { id: _id, AdCourseName: _name, ...values } = target as any;
        const reply = await fetchSuggestions(suggestionBody({ ...values, excludeId: target.id }, "room"));
        const other = reply.slots.find(slot => String(slot.roomId || "") !== String(target.roomId || "") && !(slot.room === target.AdRoomCode && slot.hall === target.AdRoomHall));
        if (!other) { setError(`لا قاعة حرّة لنقل الشعبة ${target.SCode || ""} إليها في الوقت نفسه.`); return; }
        swapTo = { buildingId: other.buildingId, roomId: other.roomId, AdRoomCode: other.room, AdRoomHall: other.hall };
      }
      const message = action === "assign"
        ? `قبل: شعبة ${target.SCode || ""} «هيئة تدريسية» · ${where}\nبعد: الشعبة نفسها لـ ${teacher} — لا يُنشأ موعد جديد.`
        : action === "swap"
          ? `قبل: شعبة ${target.SCode || ""} «هيئة تدريسية» · ${where}\nبعد: تنتقل إلى ${swapTo.AdRoomCode}/${swapTo.AdRoomHall}، ويُحفظ موعد ${teacher} في قاعتها.`
          : `قبل: شعبة ${target.SCode || ""} «هيئة تدريسية» · ${where}\nبعد: تُحذف، ويُحفظ موعد ${teacher} في قاعتها.${students}`;
      const confirmed = await visualConfirm({
        title: action === "assign" ? "خذ موعدها" : action === "swap" ? "بدّل الخانة" : "احذفها وخذ مكانها",
        message: message + (action !== "replace" && students ? `\n${students}` : "") + "\nتُنفَّذ الخطوتان معاً أو لا شيء، ويمكنك التراجع.",
        confirmLabel: action === "assign" ? "خذ موعدها" : action === "swap" ? "بدّل واحفظ" : "احذفها واحفظ",
        ...(action === "replace" ? { tone: "danger" as const } : {}),
        compact: true,
      });
      if (!confirmed) return;
      /* حجزُ طلب أستاذ ينتظر القسم يُسأل عنه بالسؤال نفسه الذي يسأله الحفظ والحذف (A2). */
      const result: any = await withRequestHoldPrompt(overrideRequestHolds => fetchJson("/api/schedules/placeholder-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, placeholderId: target.id, placeholderRev: (target as any).rev, appointment: { ...draft, AdInstructorId: teacherId }, swapTo, ...(overrideRequestHolds ? { overrideRequestHolds } : {}) }),
      }), action === "assign" ? "الإسناد" : action === "swap" ? "التبديل" : "الاستبدال");
      offerUndo(action === "assign" ? `إسناد شعبة ${target.SCode || ""}` : action === "swap" ? `تبديل قاعة شعبة ${target.SCode || ""}` : `استبدال شعبة ${target.SCode || ""}`, Array.isArray(result?.undo) ? result.undo : []);
      forgetSuggestions();
      await loadRows({ silent: true });
      markChanged(Number(result?.createdId || target.id));
      /* الإسناد/التبديل/الاستبدال استهلك مسودة «موعد جديد»: لو بقيت لعُرضت للاستعادة وأنشأت نسخةً مكررة. */
      if (!source && editor === "create") clearDraft();
      if (source) source.done(); else back();
      requestAnimationFrame(() => setMessage(action === "assign" ? `أُسندت الشعبة ${target.SCode || ""} إلى ${teacher} — لم يُنشأ موعد جديد.` : action === "swap" ? `نُقلت الشعبة ${target.SCode || ""} وحُفظ موعد ${teacher} في قاعتها.` : `استُبدلت الشعبة ${target.SCode || ""} بموعد ${teacher}.`));
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setReplaceBusy(false);
    }
  };


  /* ── 🔁 «بدّل القاعتين»: نقلُ الشعبة الأخرى بالبوابة الذرّية نفسها (move-batch) ثم أخذُ موعدك قاعتَها ──
     الخادم حكم على الشعبتين بمانع الحفظ قبل العرض؛ وهنا تأكيدٌ بصورة «قبل/بعد»، وتنفيذٌ بتراجع.
     يعيد true إن نُقلت الشعبة الأخرى، فيضع المستدعي القاعة في موعده (النموذج الكامل أو «موعد جديد»). */
  const [roomSwapBusy, setRoomSwapBusy] = useState(false);
  const [roomSwapNonce, setRoomSwapNonce] = useState(0);
  const applyRoomSwapMove = async (swap: RoomSwap, mineLabel?: string): Promise<boolean> => {
    if (refuseInPractice()) return false;
    const before = rows.find(row => Number(row.id) === Number(swap.other.rowId));
    if (!before) { setError("تغيّر الجدول؛ أعد البحث عن التبديل."); return false; }
    /* المعاينةُ هي المحفوظ: الصفّ كما رآه الخادم عند الاقتراح (النسخة والقاعة والوقت) أو لا نقل. */
    const sameRoom = (swap.other.from.roomId && before.roomId) ? String(swap.other.from.roomId) === String(before.roomId)
      : normalizeRoomToken(before.AdRoomCode) === normalizeRoomToken(swap.other.from.room) && normalizeRoomToken(before.AdRoomHall) === normalizeRoomToken(swap.other.from.hall);
    const sameTime = before.fstarttime === swap.other.start && before.fendtime === swap.other.end && swap.other.days.every(day => Boolean((before as any)[day]));
    if ((swap.other.rev !== undefined && Number(before.rev || 0) !== Number(swap.other.rev)) || !sameRoom || !sameTime) {
      setError("تغيّر هذا الموعد بعد الاقتراح؛ لم يُنقل شيء. أعد البحث عن التبديل.");
      setRoomSwapNonce(count => count + 1);
      return false;
    }
    const hallText = (hall: { room: string; hall: string } | null) => (hall ? `${hall.room}/${hall.hall}` : "بلا قاعة");
    const name = swap.other.courseName || "الشعبة الأخرى";
    const confirmed = await visualConfirm({
      title: "بدّل القاعتين",
      message: `الشعبة ${swap.other.scode} من ${name}: ${hallText(swap.other.from)} ← ${hallText(swap.other.to)}. موعدك: ${hallText(swap.mine.from)} ← ${hallText(swap.mine.to)}.`,
      body: <RoomSwapConfirmBody swap={swap} mineLabel={mineLabel} />,
      confirmLabel: "بدّل القاعتين",
      tone: "info",
    });
    if (!confirmed) return false;
    setRoomSwapBusy(true);
    try {
      const to = swap.other.to;
      const outcome: any = await fetchJson("/api/schedules/move-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strict: false,
          moves: [{ id: before.id, rev: before.rev, fields: { AdRoomCode: to.room, AdRoomHall: to.hall, buildingId: to.buildingId ?? null, roomId: to.roomId ?? null, locationStatus: "VERIFIED" } }],
        }),
      });
      if (Array.isArray(outcome?.rows) && outcome.rows.length) {
        const confirmedRows = new Map<number, FSchedule>(outcome.rows.map((item: FSchedule) => [item.id, item]));
        setRows(current => current.map(item => confirmedRows.get(item.id) || item));
      }
      offerUndo(`تبديل قاعة شعبة ${swap.other.scode} من ${name}`, [restoreStep(before)]);
      forgetSuggestions();
      markChanged(before.id);
      requestAnimationFrame(() => setMessage(`نُقلت الشعبة ${swap.other.scode} إلى ${to.room}/${to.hall} — موعدك يأخذ ${swap.mine.to.room}/${swap.mine.to.hall} عند الحفظ.`));
      return true;
    } catch (e: any) {
      setError(friendlyError(e));
      return false;
    } finally {
      setRoomSwapBusy(false);
    }
  };

  /**
   * What the regulation would say about this appointment, said while it is
   * still being written.
   *
   * The articles were only ever read over a finished term — the approval review
   * — so a coordinator learned that a lecture breaks م.8 long after they had
   * left the form. The same reading now runs on the draft, against the rest of
   * the scope so the context rules (an instructor's day, a course's habit) mean
   * what they mean, and reports only what is true of THIS appointment.
   *
   * It is advice and it stays advice: nothing here can disable the save. A
   * department that knows why it is departing from the article should not have
   * to argue with a form about it — it should simply be told, once, plainly.
   */
  const editorReviewFindings = useMemo(() => {
    if (editor === "index") return [];
    if (!form.AdCourseId || !form.fstarttime || !form.fendtime) return [];
    if (!days.some(d => Boolean((form as any)[d.key]))) return [];
    if (mins(form.fendtime) <= mins(form.fstarttime)) return [];
    const draftId = editId || -1;
    const draft = { ...(form as any), id: draftId, AdCourseName: courseName || undefined } as FSchedule;
    const around = rows.filter(row => row.id !== draftId && Number(row.AdTermId) === Number(form.AdTermId));
    try {
      return reviewSchedule({
        rows: [...around, draft],
        courses: courseById,
        instructors: instructorById,
        nature,
      }).filter(finding => finding.rowIds.includes(draftId));
    } catch {
      return [];
    }
  }, [
    editor, editId, courseName, rows, courseById, instructorById, nature,
    form.AdCourseId, form.AdInstructorId, form.AdTermId, form.SCode,
    form.fstarttime, form.fendtime, form.AdRoomCode, form.AdRoomHall,
    form.fsunday, form.fmonday, form.ftuesday, form.fwednesday, form.fthursday,
  ]);
  const editorRegulation = useMemo(() => editorReviewFindings.filter(finding => isDecision1912Finding(finding) && finding.approvalEffect === "block"), [editorReviewFindings]);
  const editorSupplementalReview = useMemo(() => editorReviewFindings.filter(finding => !isDecision1912Finding(finding)), [editorReviewFindings]);
  const timeRangeInvalid = Boolean(form.fstarttime&&form.fendtime)&&mins(form.fendtime)<=mins(form.fstarttime);
  /* موعدٌ محفوظ لم يتغيّر وقته لا يُردّ بحدّ اليوم عند تعديل قاعته أو أستاذه، كما يفعل الخادم (keptTime). */
  const savedForm = editor === "edit" ? rows.find(row => row.id === editId) : undefined;
  const savedTimeKept = Boolean(savedForm) && savedForm!.fstarttime === form.fstarttime && savedForm!.fendtime === form.fendtime;
  const outsideTeachingDay = Boolean(form.fstarttime && form.fendtime) && !timeRangeInvalid && !savedTimeKept &&
    !withinUniversityDay(mins(form.fstarttime), mins(form.fendtime));
  /* قرار المالك 2026-11-05: استثناءُ دوام القسم تنبيهٌ لا يمنع هنا؛ ويومُ الجامعة (08:00–20:00) فوقه يمنع الحفظ. */
  const departmentHours = Boolean(form.fstarttime && form.fendtime) && !timeRangeInvalid ? departmentHoursNote(mins(form.fstarttime), mins(form.fendtime), activeScheduleWindow) : "";
  const validationIssues=[
    !selectedFormDays.length?"يجب اختيار يوم واحد على الأقل للمحاضرة.":"",
    timeRangeInvalid?"وقت النهاية يجب أن يكون بعد وقت البداية.":"",
    outsideTeachingDay?`وقت المحاضرة يجب أن يكون ضمن الدوام الشامل (${SCHEDULE_DAY_START_TIME}–${SCHEDULE_DAY_END_TIME}).`:"",
    ...serverValidationIssues,
  ].filter(Boolean);
  const editorTimingNote = historicalTimingNote(form);
  const planningSectionCountNotice = (() => {
    const course = courseById.get(Number(form.AdCourseId || 0));
    if (!course) return "";
    const target = planGapByCode.get(String(course.CourseCode || "").trim());
    if (!target || target.required < 1) return "";
    const alreadyScheduled = rows.filter(row => Number(row.AdCourseId) === Number(course.AdCourseId)
      && Number(row.AdTermId) === Number(form.AdTermId)
      && Number(row.id) !== Number(editor === "edit" ? editId || 0 : 0)).length;
    const projected = alreadyScheduled + 1;
    return projected > target.required
      ? `تنبيه تخطيطي: بعد هذا الموعد يصبح للمقرر ${countOf(projected, AR.section)}، بينما العدد المطلوب في التخطيط ${countOf(target.required, AR.section)}. يمكنك الحفظ، لكن راجع الحاجة قبل الاعتماد.`
      : "";
  })();
  const formDurationMinutes = form.fstarttime && form.fendtime ? Math.max(0, mins(form.fendtime) - mins(form.fstarttime)) : 0;
  const currentInstructorName = instructorById.get(Number(form.AdInstructorId || 0))?.AdInstructorName || "";
  const currentRoomLabel = form.AdRoomCode && form.AdRoomHall ? `${form.AdRoomCode}/${form.AdRoomHall}` : "";
  const selectedDaySummary = selectedFormDays.map(day => day.label).join(" / ");
  const hallAvailabilityReady = Boolean(selectedFormDays.length && form.fstarttime && form.fendtime && !timeRangeInvalid);
  /* «بدّل القاعتين»: يُسأل الخادم حين يكتمل الموعد؛ ولا بطاقةَ إلا إن كان له تبديلٌ آمن. */
  const roomSwapIdeas = useRoomSwaps(editor !== "index" && hallAvailabilityReady && !practiceMode ? roomSwapBody(form as any, editor === "edit" ? Number(editId || 0) : 0) : null, `${rows.length}:${roomSwapNonce}`);
  const takeRoomSwap = async (swap: RoomSwap) => {
    const signature = JSON.stringify(roomSwapBody(form as any, editor === "edit" ? Number(editId || 0) : 0));
    if (!(await applyRoomSwapMove(swap, courseById.get(Number(form.AdCourseId || 0))?.CourseName))) return;
    setForm(current => {
      /* غيّر المستخدم المقرر أو الوقت أو القاعة أثناء التأكيد: لا تُكتب قاعةُ تبديلٍ لموعدٍ آخر (والنقلُ تمّ وفيه تراجع). */
      if (JSON.stringify(roomSwapBody(current as any, editor === "edit" ? Number(editId || 0) : 0)) !== signature) return current;
      const to = swap.mine.to;
      const buildingChanged = String(to.buildingId || "") !== String(current.buildingId || "");
      return {
        ...current, buildingId: to.buildingId, roomId: to.roomId, AdRoomCode: to.room, AdRoomHall: to.hall, locationStatus: "VERIFIED" as const,
        ...(buildingChanged ? { companionRoomId: "", companionRoomLabel: "" } : {}),
      };
    });
    setRoomIdeas(null);
  };
  const hallAvailability = useMemo(() => {
    const building = normalizeRoomToken(form.AdRoomCode);
    const start = form.fstarttime ? mins(form.fstarttime) : 0;
    const end = form.fendtime ? mins(form.fendtime) : 0;
    return hallOptions.map(hall => {
      const hallKey = normalizeRoomToken(hall);
      const occupants = hallAvailabilityReady ? rows.filter(row => {
        if (editId && Number(row.id) === Number(editId)) return false;
        if (form.AdTermId && row.AdTermId && Number(row.AdTermId) !== Number(form.AdTermId)) return false;
        if (normalizeRoomToken(row.AdRoomCode) !== building || normalizeRoomToken(row.AdRoomHall) !== hallKey) return false;
        const sharesDay = selectedFormDays.some(day => Boolean((row as any)[day.key]));
        if (!sharesDay) return false;
        const otherStart = mins(row.fstarttime);
        const otherEnd = mins(row.fendtime);
        return otherStart < end && otherEnd > start;
      }) : [];
      return { hall, occupied: occupants.length > 0, occupants };
      /* Free halls lead — that is what this chooser is for — and within each
         group the halls run in their own numeric order. */
    }).sort((a, b) => Number(a.occupied) - Number(b.occupied) || byRoomPart(a.hall, b.hall));
  }, [hallOptions, hallAvailabilityReady, rows, editId, form.AdRoomCode, form.AdTermId, form.fstarttime, form.fendtime, selectedFormDays]);
  const availableHallCount = hallAvailability.filter(item => !item.occupied).length;
  const busyHallCount = hallAvailability.filter(item => item.occupied).length;
  const editorConflictCards = useMemo(() => {
    const seenTurnarounds = new Set<string>();
    const uniqueConflicts = conflicts.filter((conflict: any) => {
      if (conflict.type !== "doorway") return true;
      const key = `${String(conflict.message || "").trim()}|${String(conflict.detail || "").replace(/\s+/g, " ").trim()}`;
      if (seenTurnarounds.has(key)) return false;
      seenTurnarounds.add(key);
      return true;
    });
    return uniqueConflicts.map((conflict: any, index: number) => {
    const other = rows.find(row => Number(row.id) === Number(conflict.otherId || conflict.rowId || -1));
    const detail = String(conflict?.detail || "").replace(/\s+/g, " ").trim();
    const isScope = conflict.type === "roomScope";
    const isRoom = conflict.type === "room" || isScope || conflict.type === "hallBarter" || conflict.type === "hallBarterWindow";
    const isInstructor = conflict.type === "instructor";
    /* ── مانع أم تنبيه ────────────────────────────────────────────────────
     * One truth, and it is the same one the save button already obeys: a card
     * is a blocker when it is a high-severity clash or an exact duplicate.
     * Everything else — a hall that belongs to another department, a tight
     * transfer between campuses, a turnaround too short for the door, a
     * cohort note, the department's own rhythm, a line from its memory — is
     * advice, and the timetable is saved with it on screen.
     *
     * The card used to say «مانع» on every one of them except the hall-scope
     * note, and paint it in the blocking red. So a soft warning that never
     * stopped anything — «انتقال ضيّق بين الحرم الرئيسي والجهراء» — read as a
     * refusal, which is how people learn to stop reading the colour entirely.
     */
    const blocks = isBlockingConflict(conflict) && !conflict.holdRequestId;
    const typeLabel = isRoom ? (isScope ? "نطاق القاعة" : "تعارض قاعة")
      : isInstructor ? "تعارض أستاذ"
        : conflict.type === "duplicate" ? "تكرار"
          : conflict.type === "sectionTwice" ? "الشعبة مرتين"
          : conflict.type === "coreq" ? "المقرن"
          : conflict.type === "travel" ? "انتقال بين المواقع"
            : conflict.type === "doorway" ? "الفاصل بين المحاضرتين"
              : conflict.type === "cohort" ? "تعارض على الطلاب"
                : conflict.type === "rhythm" ? "إيقاع القسم"
                  : conflict.type === "memory" ? "ذاكرة القسم"
                    : "ملاحظة";
    const statusLabel = conflict.holdRequestId ? "حجز طلب" : blocks ? "مانع" : "تنبيه";
    const currentStart = form.fstarttime ? mins(form.fstarttime) : null;
    const currentEnd = form.fendtime ? mins(form.fendtime) : null;
    const otherStart = other?.fstarttime ? mins(other.fstarttime) : null;
    const otherEnd = other?.fendtime ? mins(other.fendtime) : null;
    const hasTimeline = currentStart != null && currentEnd != null && otherStart != null && otherEnd != null;
    const axisStart = hasTimeline ? Math.min(currentStart as number, otherStart as number) : null;
    const axisEnd = hasTimeline ? Math.max(currentEnd as number, otherEnd as number) : null;
    const axisSpan = hasTimeline ? Math.max(30, (axisEnd as number) - (axisStart as number)) : 0;
    const toPct = (value: number) => hasTimeline ? ((value - (axisStart as number)) / axisSpan) * 100 : 0;
    const overlapStart = hasTimeline ? Math.max(currentStart as number, otherStart as number) : null;
    const overlapEnd = hasTimeline ? Math.min(currentEnd as number, otherEnd as number) : null;
    const overlap = overlapStart != null && overlapEnd != null && overlapEnd > overlapStart
      ? { start: toPct(overlapStart), width: Math.max(toPct(overlapEnd) - toPct(overlapStart), 6) }
      : null;
    const otherCourse = other?.AdCourseName || (other ? courseById.get(Number(other.AdCourseId || 0))?.CourseName : "") || "";
    const roomLabel = currentRoomLabel || (other?.AdRoomCode && other?.AdRoomHall ? `${other.AdRoomCode}/${other.AdRoomHall}` : "");
    /* Who else is standing here. A room card that says only «القاعة مشغولة»
       states the verdict and withholds the reason — the reader still has to go
       hunting for what is occupying it. This is the booking on the other side
       of the clash, named the way a person would name it: the course, its
       section, whose lecture it is, and the hour. When the other appointment
       belongs to a department outside this reader's scope there is no row to
       name, and the server's own sentence — «يوجد حجز متداخل خارج نطاق العرض
       الحالي» — is already the honest answer, so it is left to speak. */
    const otherBooking = other
      ? [
          otherCourse || "موعد آخر",
          other.SCode ? `شعبة ${other.SCode}` : "",
          withVisitingSuffix(instructorById.get(Number(other.AdInstructorId || 0))?.AdInstructorName || "", Boolean(other.AdInstructorId) && formVisiting(other.AdInstructorId)),
          formatScheduleTimeRange(other.fstarttime, other.fendtime),
        ].filter(Boolean).join(" · ")
      : "";
    let title = conflict.message || (blocks ? "يوجد مانع للحفظ" : "ملاحظة تستحق الانتباه");
    let titleSecondary = "";
    let summary = detail;
    if (isInstructor) {
      const instructorTitleName = currentInstructorName || other?.AdInstructorName || title.replace(/^الأستاذ\s*/, "").replace(/\s*لديه.*$/, "") || "—";
      const instructorTitleId = currentInstructorName ? form.AdInstructorId : other?.AdInstructorId;
      title = `الأستاذ: ${withVisitingSuffix(instructorTitleName, Boolean(instructorTitleId) && formVisiting(instructorTitleId))}`;
      titleSecondary = "لديه محاضرة متداخلة";
      summary = otherBooking || detail;
    } else if (conflict.type === "room") {
      title = `القاعة ${roomLabel || "—"} محجوزة`;
      titleSecondary = "لموعد آخر في نفس الوقت";
      summary = otherBooking || detail;
    } else if (isScope) {
      title = conflict.message || `القاعة ${roomLabel || "—"} خارج النطاق`;
      summary = detail || "القاعة تخص نطاقاً آخر؛ المتابعة ممكنة بعد المراجعة.";
    } else if (conflict.type === "duplicate") {
      title = "يوجد موعد مطابق تماماً";
      titleSecondary = "لنفس المقرر والشعبة";
      summary = detail || "نفس الأيام ونفس الوقت.";
    } else if (conflict.type === "sectionTwice") {
      /* قاعدة المالك 2026-09-27: قاعتان أو أستاذان يميّزان الصفّين، فليس هذا
         تعارضاً ماديّاً — يُقال بما يختلف فيه، ويُحفظ الموعد معه. */
      title = conflict.message || "الشعبة نفسها في مكانين في الوقت نفسه";
      titleSecondary = "تنبيه لا يمنع الحفظ";
      summary = detail || "الشعبة نفسها مسجّلة مرتين بالأيام والوقت نفسيهما.";
    } else if (conflict.type === "hallBarter") {
      title = `القاعة ${roomLabel || "—"} محجوزة رقمياً`;
      titleSecondary = "عبر استعارة القاعات";
      summary = detail;
    } else if (conflict.type === "hallBarterWindow") {
      title = conflict.message || "الموعد يتجاوز نافذة الاستعارة";
      summary = detail;
    }
    const lines = hasTimeline ? [
      {
        label: isInstructor ? (otherCourse || "محاضرة أخرى") : "الحجز الآخر",
        range: formatScheduleTimeRange(other?.fstarttime, other?.fendtime),
        start: toPct(otherStart as number),
        width: Math.max(toPct(otherEnd as number) - toPct(otherStart as number), 8),
        tone: "other",
      },
      {
        label: "المقرر الحالي",
        range: formatScheduleTimeRange(form.fstarttime, form.fendtime),
        start: toPct(currentStart as number),
        width: Math.max(toPct(currentEnd as number) - toPct(currentStart as number), 8),
        tone: "current",
      },
    ] : [];
    return {
      source: conflict,
      id: `${conflict.type}-${conflict.rowId || conflict.otherId || index}`,
      /* The blocking red is reserved for what actually blocks. A hall-scope
         note keeps its brass; every other advisory takes the warning tone. */
      toneClass: isScope ? "decision-card--scope"
        : blocks ? "decision-card--danger"
          : "decision-card--warning",
      /* Carried out of here so the group above the card can be coloured and
         opened by what it actually holds, instead of guessing from its title. */
      blocks,
      typeLabel,
      statusLabel,
      icon: isRoom ? "room" : isInstructor ? "teacher" : "stack",
      title,
      titleSecondary,
      summary,
      supporting: selectedDaySummary || (other ? arabicDays(other) : ""),
      axisStart: axisStart != null ? displayClockCompact(timeFromMins(axisStart)) : "",
      axisEnd: axisEnd != null ? displayClockCompact(timeFromMins(axisEnd)) : "",
      overlap,
      overlapMinutes: overlapStart != null && overlapEnd != null && overlapEnd > overlapStart ? overlapEnd - overlapStart : 0,
      lines,
    };
    });
  }, [conflicts, rows, form.fstarttime, form.fendtime, currentInstructorName, currentRoomLabel, selectedDaySummary, courseById, visitingIds, visitingLookupData, form.AdInstructorId, form.AdCollegeId, form.AdSectionId, form.AdTermId]);
  const editorTimingVisualDays = useMemo(() => {
    const startMinute = String(form.fstarttime || "").match(/^(\d{1,2}):(\d{2})$/) ? Number(String(form.fstarttime || "").split(":")[1]) : null;
    return days.map(day => {
      const active = Boolean((form as any)[day.key]);
      const expectedMinute = active ? expectedStartMinuteForDay(form, day.key as DayKey) : null;
      let state: "inactive" | "match" | "off" | "active" = active ? "active" : "inactive";
      if (active && startMinute != null && expectedMinute != null) state = startMinute === expectedMinute ? "match" : "off";
      const preferredStart = active && form.fstarttime ? preferredStartForDrop(form, day.key as DayKey, String(form.fstarttime || "")) : "";
      const cue = active ? displayClockCompact(preferredStart || String(form.fstarttime || "")) : "—";
      const icon = !active ? "inactive" : state === "match" ? "match" : "off";
      return { key: day.key, label: day.label, state, cue, icon, active };
    });
  }, [form, expectedStartMinuteForDay, preferredStartForDrop]);
  const editorTimingReviewCard = useMemo(() => {
    const historicalFindings = editorSupplementalReview.filter(finding => finding.source === "history");
    const details = historicalFindings
      .map(finding => String(finding.detail || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (editorTimingNote) {
      const timingDetail = String(editorTimingNote).replace(/^ملاحظة التوقيت:\s*/, "").replace(/\s+/g, " ").trim();
      if (timingDetail) details.push(timingDetail);
    }
    const uniqueDetails = [...new Set(details)];
    if (!uniqueDetails.length) return null;
    return {
      rule: "historical-course-pattern",
      article: "سجل المقرر + اللائحة",
      severity: "low",
      source: "history",
      approvalEffect: "note",
      title: "خارج المعتاد تاريخياً",
      detail: uniqueDetails.join(" — "),
      rowIds: editId ? [editId] : [],
      icon: "history",
      sourceLabel: "السجل التاريخي",
    };
  }, [editorTimingNote, editorSupplementalReview, editId]);
  const editorRegulationCards = useMemo(() => editorRegulation.map((finding, index) => {
    const detail = String(finding.detail || "").replace(/\s+/g, " ").trim();
    const ruleIcon = finding.rule === "rotation" ? "history" : finding.rule === "consecutive-sections" ? "idea" : finding.rule === "sections-same-hour" ? "room" : index % 2 ? "room" : "idea";
    return {
      ...finding,
      detail,
      icon: ruleIcon,
      metric: parseRegulationMetric(`${finding.title} ${detail}`),
      currentDurationLabel: formDurationMinutes ? `${formDurationMinutes.toLocaleString("ar-KW-u-nu-latn")} د` : "—",
      selectedDaysLabel: selectedFormDays.length ? selectedFormDays.length.toLocaleString("ar-KW-u-nu-latn") : "0",
    };
  }), [editorRegulation, formDurationMinutes, selectedFormDays.length]);
  const editorSupplementalCards = useMemo(() => {
    // Historical timing is one concept. Never show two cards for the same draft.
    const cards = editorSupplementalReview
      .filter(finding => finding.source !== "history")
      .map((finding, index) => ({
        ...finding,
        detail: String(finding.detail || "").replace(/\s+/g, " ").trim(),
        icon: index % 2 ? "room" : "idea",
        sourceLabel: finding.source === "department" ? "قرار القسم" : "جاهزية الاعتماد",
      }));
    return editorTimingReviewCard ? [editorTimingReviewCard, ...cards] : cards;
  }, [editorSupplementalReview, editorTimingReviewCard]);
  const editorRoomConflictCards = useMemo(() => editorConflictCards.filter(card => card.typeLabel === "تعارض قاعة" || card.typeLabel === "نطاق القاعة"), [editorConflictCards]);
  const editorInstructorConflictCards = useMemo(() => editorConflictCards.filter(card => card.typeLabel === "تعارض أستاذ"), [editorConflictCards]);
  /* An exact duplicate refuses the save exactly as a double booking does, and
     it used to be filed under a group called «ملاحظة» — a blocker wearing the
     word for advice. It gets the name of what it is. */
  const editorDuplicateConflictCards = useMemo(() => editorConflictCards.filter(card => card.typeLabel === "تكرار"), [editorConflictCards]);
  const editorGenericConflictCards = useMemo(() => editorConflictCards.filter(card => card.typeLabel !== "تعارض قاعة" && card.typeLabel !== "نطاق القاعة" && card.typeLabel !== "تعارض أستاذ" && card.typeLabel !== "تكرار"), [editorConflictCards]);
  const hasEditorDecisionAccordions = Boolean(editorRoomConflictCards.length || editorInstructorConflictCards.length || editorDuplicateConflictCards.length || editorRegulation.length || editorSupplementalCards.length || editorGenericConflictCards.length);
  /**
   * ── المجموعة تقول ما بداخلها قبل أن تُفتح ──────────────────────────────
   *
   * A row reading «تعارض أستاذ · ملاحظة واحدة», closed, in the same grey as
   * every other row, is the one thing standing between a person and the reason
   * their save was refused — and it asks for a click first. A group now wears
   * the colour of the worst thing inside it, and a group that holds a blocker
   * opens itself: what stops the work is never one interaction away.
   *
   * `open` here is the initial state, not a lock — collapsing it by hand
   * stays collapsed, because React only re-applies the attribute when the
   * value itself changes.
   */
  const accordionTone = (cards: any[]) =>
    cards.some(card => card.blocks) ? "decision-accordion--blocking"
      : cards.length ? "decision-accordion--warning" : "";
  const renderEditorConflictCard = (card: any) => (
    <article key={card.id} className={`decision-card ${card.toneClass}`}>
      <div className="decision-card-topline">
        <span className="decision-card-kicker">{card.typeLabel}</span>
        <em className="decision-card-flag">{card.statusLabel}</em>
      </div>
      <div className="decision-card-hero">
        <div className="decision-card-body">
          <strong className="decision-card-title">{card.title}</strong>
          {card.titleSecondary ? <strong className="decision-card-title decision-card-title--sub">{card.titleSecondary}</strong> : null}
          {card.summary ? <p className="decision-card-copy">{card.summary}</p> : null}
          {card.supporting ? <span className="decision-card-support">{card.supporting}</span> : null}
        </div>
        <div className="decision-card-icon" aria-hidden="true">
          {card.icon === "room" ? <Building2 /> : card.icon === "teacher" ? <UsersRound /> : <Layers />}
        </div>
      </div>
      {card.lines.length ? (
        <div className="decision-compare" aria-hidden="true">
          <div className="decision-compare-axis"><span dir="ltr">{card.axisStart}</span><span dir="ltr">{card.axisEnd}</span></div>
          <div className="decision-compare-tracks">
            {card.lines.map((line: any) => (
              <div key={`${card.id}-${line.label}`} className={`decision-line decision-line--${line.tone}`}>
                <div className="decision-line-head"><span>{line.label}</span><b dir="ltr">{line.range}</b></div>
                <div className="decision-line-track">
                  <span className="decision-line-bar" style={{ insetInlineStart: `${line.start}%`, inlineSize: `${line.width}%` }} />
                  {card.overlap ? <span className="decision-line-overlap" style={{ insetInlineStart: `${card.overlap.start}%`, inlineSize: `${card.overlap.width}%` }} /> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
  /* The keystroke updates the input; the two-hundred-card grid follows a beat
     behind. Deferring the query keeps typing at the keyboard's speed instead of
     the layout's — React drops the stale in-between renders entirely. */
  const pendingOwnRows=useMemo(()=>rows.filter(row=>row.locationStatus==="PENDING_ROOM"&&(!user?.AdInstructorId||Number(row.AdInstructorId)===Number(user.AdInstructorId))),[rows,user?.AdInstructorId]);
  useEffect(()=>{
    if(isPowerAdmin||!user?.AdInstructorId||!filterTerm||!pendingOwnRows.length)return;
    const key=`pending-room-notice:${user.SystemUserId}:${filterTerm}`;
    if(sessionStorage.getItem(key))return;
    sessionStorage.setItem(key,"1");setPendingNoticeVisible(true);
  },[isPowerAdmin,user?.AdInstructorId,user?.SystemUserId,filterTerm,pendingOwnRows.length]);
  const deferredSearch = useDeferredValue(quickSearch);
  const filteredRows=useMemo(()=>{
    const q=arabicMatchKey(deferredSearch);
    let source=pendingOnly?rows.filter(r=>r.locationStatus==="PENDING_ROOM"&&(!user?.AdInstructorId||Number(r.AdInstructorId)===Number(user.AdInstructorId))):rows;
    if(visitingOnly)source=source.filter(r=>scheduledVisitingIds.has(Number(r.AdInstructorId)));
    const visible=q?source.filter(r=>{const c=courseById.get(r.AdCourseId),i=instructorById.get(r.AdInstructorId);return[r.AdCourseName,c?.CourseName,c?.CourseCode,r.SCode,i?.AdInstructorName,i?.AdInstructorCivil,r.AdRoomCode,r.AdRoomHall,arabicDays(r)].map(arabicMatchKey).join(" ").includes(q)}):[...source];
    return visible.sort((a,b)=>compareCourseSection(
      {courseCode:courseById.get(a.AdCourseId)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseById.get(a.AdCourseId)?.CourseName,id:a.id},
      {courseCode:courseById.get(b.AdCourseId)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseById.get(b.AdCourseId)?.CourseName,id:b.id},
    )||mins(a.fstarttime)-mins(b.fstarttime));
  },[rows,deferredSearch,courseById,instructorById,pendingOnly,visitingOnly,scheduledVisitingIds,user?.AdInstructorId]);

  /**
   * The legend is a shared filter, not three unrelated paint effects.
   * Every projection renders from the same filtered set.
   */
  const displayRows = useMemo(() => filteredRows.filter(row => {
    const key = hueKeyForRow(row);
    if (hueHidden.has(key)) return false;
    if (hueFocus.size && !hueFocus.has(key)) return false;
    return true;
  }), [filteredRows, hueKeyForRow, hueHidden, hueFocus]);

  /**
   * The inspector's reading order.
   *
   * Previous/next follows what a coordinator means by "next" in a timetable:
   * first teaching day, then start time, then course identity. It deliberately
   * uses the currently visible result set, so a search remains a coherent
   * sequence instead of unexpectedly jumping to a hidden appointment.
   */
  const contextSequence = useMemo(() => {
    const firstDay = (row: FSchedule) => {
      const index = days.findIndex(day => Boolean((row as any)[day.key]));
      return index < 0 ? days.length : index;
    };
    return displayRows.slice().sort((a, b) =>
      firstDay(a) - firstDay(b) ||
      compareCourseSection(
        {courseCode:courseById.get(a.AdCourseId)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseById.get(a.AdCourseId)?.CourseName,id:a.id},
        {courseCode:courseById.get(b.AdCourseId)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseById.get(b.AdCourseId)?.CourseName,id:b.id},
      ) || mins(a.fstarttime)-mins(b.fstarttime),
    );
  }, [displayRows, courseById]);
  const schedulePrintRows = useMemo(() => {
    const firstDay = (row: FSchedule) => {
      const index = days.findIndex(day => Boolean((row as any)[day.key]));
      return index < 0 ? days.length : index;
    };
    return filteredRows.slice().sort((a, b) =>
      firstDay(a) - firstDay(b) ||
      compareCourseSection(
        {courseCode:courseById.get(a.AdCourseId)?.CourseCode,sectionCode:a.SCode,courseName:a.AdCourseName||courseById.get(a.AdCourseId)?.CourseName,id:a.id},
        {courseCode:courseById.get(b.AdCourseId)?.CourseCode,sectionCode:b.SCode,courseName:b.AdCourseName||courseById.get(b.AdCourseId)?.CourseName,id:b.id},
      ) || mins(a.fstarttime)-mins(b.fstarttime),
    );
  }, [filteredRows, courseById]);
  /**
   * The shapes this course is allowed to take.
   *
   * Read from the course's own weekly hours, so the answer is about this course
   * and not about lectures in general. Applying one rewrites the days and the
   * end time together, which is the only way a move between day families can
   * leave the course still adding up to its credit hours.
   */
  const courseNature = nature.get(Number(form.AdCourseId) || 0) || null;
  /* ── اللائحة في الإدخال (B1/B3) ─────────────────────────────────────────
     مصدرٌ واحد: appointmentRegulation ← patternsForHours (قرار 1913/2016) — هو
     نفسه ما يقرأ به فحص الاعتماد وحكم طلبات الأساتذة. */
  const storedFormCourse = courseById.get(Number(form.AdCourseId) || 0);
  const labPicked = editor === "create" && !practiceMode && Boolean(storedFormCourse) && labPick === Number(storedFormCourse!.AdCourseId) && canBecomeLab(storedFormCourse);
  const formCourse = useMemo(() => labPicked && storedFormCourse ? { ...storedFormCourse, CourseSpecialNature: true } : storedFormCourse, [storedFormCourse, labPicked]);
  /* مقررٌ بطبيعةٍ خاصة (نظري + عملي) يُنشأ موعدُه بمنشئ الشعبة: الأيامُ ومدةُ كل يوم، ثم أين العملي، وحفظٌ واحد (SpecialSectionBuilder). */
  const specialMode = editor === "create" && isSpecialNature(formCourse) && !practiceMode;
  const formDays = daysOfRow(form as any);
  /* علامةٌ من بيانات المقرر، أو لها لقاءٌ عمليٌّ في الجدول المعروض: تُعرض ولا تُرفع من هنا (والخادمُ يفحص بقية الفصول). */
  const labLocked = isSpecialNature(storedFormCourse) && (storedFormCourse!.CourseLabFromSection !== true
    || rows.some(row => Number(row.AdCourseId) === Number(storedFormCourse!.AdCourseId) && isPracticalRow(row)));
  const labOffered = editor === "create" && !practiceMode && (isSpecialNature(storedFormCourse) || canBecomeLab(storedFormCourse));
  /* ما اختير للنظري قبل الضغط (أيامُه ووقتُه وقاعتُه) ينتقل إلى المنشئ بدل أن يُعاد. */
  const theorySeed = labPicked && formDays.length && form.fstarttime && form.fendtime ? {
    days: formDays as RegDayKey[], start: String(form.fstarttime), minutes: mins(String(form.fendtime)) - mins(String(form.fstarttime)),
    place: { AdRoomCode: form.AdRoomCode, AdRoomHall: form.AdRoomHall, buildingId: form.buildingId, roomId: form.roomId, locationStatus: form.locationStatus, companionRoomId: form.companionRoomId, companionRoomLabel: form.companionRoomLabel },
  } : null;
  const markCourseLab = (courseId: number, on: boolean) => setCourses(current => current.map(course => {
    if (Number(course.AdCourseId) !== courseId) return course;
    const { CourseSpecialNature: _mark, CourseLabFromSection: _from, ...plain } = course;
    return on ? { ...plain, CourseSpecialNature: true, CourseLabFromSection: true } : plain;
  }));
  const toggleLab = async () => {
    const courseId = Number(storedFormCourse?.AdCourseId || 0);
    if (!courseId || labBusy) return;
    if (!isSpecialNature(storedFormCourse)) { setLabPick(current => current === courseId ? 0 : courseId); return; }
    if (showMobileReadOnlyGate() || refuseInPractice()) return;
    setLabBusy(true); setError(null);
    try { await fetchJson(`/api/schedules/lab-course/${courseId}/forget`, { method: "POST" }); setLabPick(0); markCourseLab(courseId, false); }
    catch (issue: any) { setError(friendlyError(issue)); }
    finally { setLabBusy(false); }
  };
  /* G5: اسمٌ له إملاءٌ آخر في مقررات القسم نفسه → اقتراح دمج (لا حذف). */
  const courseSpellingTwins = useMemo(() => spellingTwinsOf(courseName, courseNames), [courseName, courseNames]);
  /* الشريحةُ المضيئة تقول ما في النموذج فعلاً: يومٌ منفرد بطولٍ آخر ليس «اثنين · 170د» (كانت تضيء والنهاية 08:30). */
  const formRegulationSpan = form.fstarttime && form.fendtime ? mins(String(form.fendtime)) - mins(String(form.fstarttime)) : 0;
  const formRegulationChoice = useMemo(() => regulationChoiceFor(formCourse, formDays, formRegulationSpan), [formCourse, formDays.join("+"), formRegulationSpan]);
  /* شقيقاتُ الشعبة نفسها (المقرر + رقمها القانوني) غير الصفّ المُحرَّر: حكمُ النمط يراها كما يراها الخادم. */
  const formSiblings = useMemo(() => {
    const code = sectionCodeKey(form.SCode);
    if (!formCourse || !code) return [] as FSchedule[];
    return formScopeRows.rows.filter(row => Number(row.AdCourseId) === Number(form.AdCourseId) && sectionCodeKey(row.SCode) === code && Number(row.id) !== Number(editId || 0));
  }, [formScopeRows.rows, form.AdCourseId, form.SCode, editId, formCourse]);
  const formRegulationFit = regulationFit(formCourse, formDays, String(form.fstarttime || ""), String(form.fendtime || ""), formSiblings as any);
  const formRegulationChips = useMemo(() => {
    const pool = [...(formRegulationChoice ? [formRegulationChoice] : []), ...regulationAlternatives,
      ...(formDays.length ? regulationChoicesForDay(formCourse, formDays[0]) : [])];
    const seen = new Set<string>();
    /* كتلةُ اليوم الواحد شريحةٌ واحدة (يوم النمط الأول)، لا «أحد · 170د» و«ثلاثاء · 170د» معاً. */
    return pool.filter(choice => { const key = choice.days.length === 1 ? `block:${choice.minutes}` : choice.days.join("+") + choice.minutes; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 4);
  }, [formRegulationChoice, regulationAlternatives, formCourse, formDays.join("+")]);
  /** أيامٌ جرت بها عادة القسم لهذا المقرر: المرصودة عبر الفصول، ثم شعبُه القائمة في اللوحة. */
  const usualDaysFor = (courseId: number) => {
    if (!courseId) return [];
    const habit = (nature.get(courseId)?.dayPatterns || []).map(pattern => ({ days: pattern.days, count: pattern.count }));
    const live = rows.filter(row => Number(row.AdCourseId) === courseId && Number(row.id) !== Number(editId || 0)).map(row => ({ days: daysOfRow(row as any) }));
    return [...habit, ...live];
  };
  /** النهاية من البداية: دقائق نمط اللائحة أولاً، ثم عادة القسم. */
  const endForStart = (row: Partial<FSchedule>, start: string) => {
    const course = courseById.get(Number(row.AdCourseId || 0));
    const span = row.fstarttime && row.fendtime ? mins(String(row.fendtime)) - mins(String(row.fstarttime)) : 0;
    const library = completeSectionEnd(course, daysOfRow(row as any), start, span);
    if (library) return library;
    /* موعدٌ لا نمطَ يقرؤه (لقاءٌ منفرد مثلاً) يبقى طولُه: البدايةُ تنقله ولا تعيد تشكيله. */
    return span > 0 && regulationHours(course) > 0 ? timeFromMins(Math.min(SCHEDULE_CLOCK_END, mins(start) + span)) : autoEndFor(row, start);
  };
  const formSpan = form.fstarttime && form.fendtime ? mins(String(form.fendtime)) - mins(String(form.fstarttime)) : 0;
  /* البدايةُ من الحقل أو من «البداية حسب اللائحة»: الطريقُ نفسه، فتُحسب النهاية كما لو كُتبت باليد. */
  const applyFormStart = (start: string) => {
    setStartTimeLimitNotice("");
    /* قرار المالك 2026-11-08: البدايةُ على أي يوم تحسب النهاية من ساعات المقرّر والنمط والأيام دائماً،
       ولو سبقها تجاوزٌ أو طولٌ قديم (كانت «اثنين · 170د» + 08:00 ← 08:30). ما لا نمطَ له يحفظ طوله. */
    const patterned = Boolean(start && completeSectionEnd(formCourse, formDays, start, formSpan));
    if (patterned) { setTimingOverride(false); flashAutofill(); }
    /* مسحُ البداية لا يحسب نهايةً من لا شيء (كانت 01:20)، ولا تُبقي نهايةً محسوبةً من بدايةٍ ذهبت:
       تُمسح معها إلا نهايةً كتبها صاحبها عمداً (المراجعة 2026-11-14، البند 2). */
    setForm((p) => ({ ...p, fstarttime: start, fendtime: !start ? (timingOverride ? p.fendtime : "") : patterned ? endForStart(p, start) : timingOverride ? shiftedEnd(p, start) : endForStart(p, start) }));
  };
  const chooseFormDay = (day: RegDayKey, checked: boolean) => {
    const result = pickDay(formCourse, formDays, day, checked, formSpan);
    /* يومٌ يُضغط قبل اختيار مقررٍ له ساعات ليس قرار نمط: يُكمل نمطَه المعتاد حين يُعرف المقرر
       (الأحد ← أحد·ثلاثاء·خميس، لا «أحد · 170د» لأن يوماً واحداً صادف نمط الكتلة). */
    daysSeeded.current = !regulationHours(formCourse);
    usualDismissed.current = result.days.length ? "" : `${Number(form.AdCourseId) || 0}|${form.fstarttime || ""}`;
    if (result.applied && checked) flashAutofill();
    /* أيامٌ لا تطابق نمطاً لمقررٍ له ساعات = تجاوزٌ متعمَّد؛ وإلا فالإكمال الآلي يبقى حارساً. */
    setTimingOverride(Boolean(regulationHours(formCourse) && result.days.length > 1 && !result.applied));
    setRegulationAlternatives(result.alternatives);
    setForm(previous => {
      const next: any = { ...previous };
      days.forEach(item => { next[item.key] = result.days.includes(item.key as RegDayKey); });
      if (next.fstarttime) {
        const end = endForStart(next, next.fstarttime);
        if (end) next.fendtime = end;
      }
      return next;
    });
  };
  /* N3: «+» أو «قبلها/بعدها» في جدول الأستاذ المصغّر يملأ أيام النمط والبداية والنهاية،
     و«قبلها/بعدها» يقترح قاعة المحاضرة الملاصقة (أو مبناها) ما لم تُختر قاعة. الحكم يفحص كأي اختيار. */
  /* «الجدول الدراسي» من قائمة الموعد: الموعد الذي يُعرض أسبوع صاحبه كاملاً (عرضٌ فقط). */
  const [weekPeek, setWeekPeek] = useState<FSchedule | null>(null);
  /* «مستكشف المباني» (FR-SCH-105): لمسُ مكان الشعبة يفتح مبناها على دورها وقاعتها — للقراءة، في الورشة وحدها. */
  const [explorerAt, setExplorerAt] = useState<ExplorerFocus | null>(null);
  const openExplorerAt = (row: FSchedule, event: React.SyntheticEvent) => {
    event.stopPropagation();
    setExplorerAt({ building: String(row.AdRoomCode || ""), hall: String(row.AdRoomHall || "") });
  };
  const weekPeekOk = (row: FSchedule) => Number(row.AdInstructorId) > 0 && !isFacultyPlaceholderId(Number(row.AdInstructorId)) && !practiceMode;
  const miniWeekWindow = useMemo(() => ({ start: activeScheduleWindow.start, end: activeScheduleWindow.end }), [activeScheduleWindow.start, activeScheduleWindow.end]);
  const isFacultyPlaceholderId = (id: number) => isFacultyPlaceholder(instructorById.get(id) as any);
  /* جدول الأستاذ المصغّر: مفتاح إظهار/إخفاء يُتذكَّر لكل مستخدم على هذا الجهاز. */
  const [miniWeekEnabled, setMiniWeekEnabled] = useMiniWeekEnabled(Number(user?.SystemUserId || 0));
  const editorOriginalRow = useMemo(() => editor === "edit" ? rows.find(row => Number(row.id) === Number(editId)) || null : null, [editor, editId, rows]);
  const pickFromMiniWeek = (pick: MiniPick) => {
    /* من أين جاء الاختيار: «لاصق بمحاضرتي»، أم رسمٌ على الأسبوع، أم خانةٌ (ذهبيةٌ أو عادية). */
    const from = typeof document !== "undefined" ? document.activeElement : null;
    if (from?.closest?.(".lecture-stick")) studioMark("stick");
    else if (typeof document !== "undefined" && document.querySelector(".mini-week.is-drawing")) studioMark("week-draw");
    else { studioMark("week-pick"); if (from?.closest?.(".mini-week-target.is-golden")) studioMark("golden"); }
    daysSeeded.current = false;
    /* موضعٌ خارج نمط المقرر (قبلها/بعدها على أيام محاضرةٍ بنمطٍ آخر) يبقى كما اختير تجاوزاً صريحاً:
       ما فُحص هو ما يُحفظ، ولا يضيف الإكمال اللائحي يوماً لم يُفحص. */
    setTimingOverride(!fitsCoursePattern(formCourse, { days: pick.days, start: mins(pick.start), end: mins(pick.end) }));
    setRegulationAlternatives(regulationChoicesForDay(formCourse, pick.day).filter(choice => choice.days.join("+") !== pick.days.join("+")));
    setForm(previous => {
      const next: any = { ...previous };
      days.forEach(item => { next[item.key] = pick.days.includes(item.key as RegDayKey); });
      next.fstarttime = pick.start;
      next.fendtime = pick.end || endForStart(next, pick.start) || next.fendtime;
      const room = pick.room;
      const sameBuilding = !next.buildingId || String(next.buildingId) === String(room?.buildingId || "");
      if (room?.buildingId && !next.roomId && next.locationStatus !== "PENDING_ROOM" && sameBuilding && (room.roomId || !next.buildingId)) {
        const buildingChanged = String(room.buildingId) !== String(next.buildingId || "");
        Object.assign(next, room, buildingChanged ? { companionRoomId: "", companionRoomLabel: "" } : {});
      }
      return next;
    });
  };
  const applyRegulationChoice = (choice: RegulationChoice) => {
    studioMark("pattern");
    daysSeeded.current = false;
    setTimingOverride(false);
    setForm(previous => {
      const next: any = { ...previous };
      days.forEach(day => { next[day.key] = choice.days.includes(day.key as RegDayKey); });
      // Every meeting starts at the same hour (م.8/9); the pattern sets the length.
      const start = next.fstarttime || "";
      if (start) next.fendtime = timeFromMins(Math.min(SCHEDULE_CLOCK_END, mins(start) + choice.minutes));
      return next;
    });
  };
  /* ── «تجاوز الساعات» لا يقع سهواً (ملاحظة المالك 2026-10-29) ─────────────────
     كان الإكمال اللائحي يجري عند ضغط يومٍ أو كتابة البداية وحدهما؛ فخانةٌ مرسومة ثم
     مقررٌ يُختار بعدها، أو عجلة الوقت التي تحفظ المدة السابقة، تتركان أياماً ومدةً
     تزيد على ساعات المقرر (أحد·ثلاثاء·خميس × 80د = «5 ساعات تقريباً»). الآن: أي
     تغيّر في المقرر أو الأيام أو البداية يكمل النمط ونهايته (completeRegulation)،
     إلا حين يتجاوزه المستخدم عمداً (نهاية بيده، مدة بالعجلة، أيام خارج النمط) —
     وحينها فقط يظهر التنبيه ومعه «طبّق النمط المعتمد». */
  useEffect(() => {
    if (editor === "index" || timingOverride || pendingHandoff.current?.requestId) return;
    const key = timingKeyOf(form);
    if (editor === "edit" && timingOpenedKey.current && key === timingOpenedKey.current) return;
    timingOpenedKey.current = "";
    /* بدايةٌ بلا يوم (كتابةً أو بالعجلة): النمط المعتاد لهذا المقرر يكمل الأيام والنهاية. */
    const usual = formDays.length || !form.fstarttime || usualDismissed.current === `${Number(form.AdCourseId) || 0}|${form.fstarttime}`
      ? null : usualRegulationChoice(formCourse, usualDaysFor(Number(form.AdCourseId) || 0));
    /* مقررٌ جديد يعيد قراءة الأيام بساعاته؛ أما تغيّرُ البداية أو اليوم فلا يبدّل أياماً اختارها صاحبُها. */
    const courseKey = Number(form.AdCourseId) || 0;
    const keepDays = timingCourseKey.current === courseKey;
    timingCourseKey.current = courseKey;
    const completed = completeRegulation(formCourse, formDays, String(form.fstarttime || ""), { fresh: daysSeeded.current, usual, minutes: formSpan, keepDays });
    if (!completed) return;
    daysSeeded.current = false;
    const sameDays = completed.days.join("+") === formDays.join("+");
    const sameEnd = !completed.end || completed.end === String(form.fendtime || "");
    if (sameDays && sameEnd) return;
    flashAutofill();
    if (!sameDays) setRegulationAlternatives(regulationChoicesForDay(formCourse, completed.days[0]).filter(choice => choice.id !== completed.applied.id));
    setForm(previous => {
      const next: any = { ...previous };
      days.forEach(item => { next[item.key] = completed.days.includes(item.key as RegDayKey); });
      if (completed.end) next.fendtime = completed.end;
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, timingOverride, formCourse, formDays.join("+"), form.fstarttime]);
  const patternOverridden = regulationHours(formCourse) > 0 && formRegulationFit === "off";
  /* «طبّق النمط المعتمد»: ضغطةٌ واحدة تعيد الأيام والنهاية إلى النمط وتُنهي التجاوز. */
  const applyApprovedPattern = () => {
    const choice = bestRegulationChoice(formCourse, formDays);
    if (choice) applyRegulationChoice(choice);
  };
  /* البداية تتحرك والمدة لا تتغيّر حين يكون التجاوز متعمَّداً. */
  const shiftedEnd = (row: Partial<FSchedule>, start: string) => {
    const span = row.fstarttime && row.fendtime ? mins(String(row.fendtime)) - mins(String(row.fstarttime)) : 0;
    return span > 0 ? timeFromMins(Math.min(SCHEDULE_CLOCK_END, mins(start) + span)) : endForStart(row, start);
  };
  /* ── حكمٌ واحد للنموذج (A6) ───────────────────────────────────────────────
     الشريط «صحّح قبل الحفظ» ولوحة «فحص موانع الحفظ» وزرّ الحفظ يقرؤون هذا وحده،
     ولا يُفحص فيه حقلٌ لم يُختر (A5). */
  const companionRequired = Boolean(String(formCourse?.CourseCompanionRoomType || "").trim());
  /* «لم نصل بعد»: تنبيهٌ أصفر في لوحة الفحص — لا يمنع الحفظ أبداً — وبجانبه «افتحه للطرح». */
  const formReachScope = {
    collegeId: Number(form.AdCollegeId || filterCollege || 0),
    sectionId: Number(formCourse?.AdSectionId || form.AdSectionId || filterSection || 0),
    termId: Number(form.AdTermId || filterTerm || 0),
  };
  const formReach = useCourseReach(editor !== "index" ? formReachScope.collegeId : 0, formReachScope.sectionId, formReachScope.termId);
  const formReachVerdict = formReach.data?.courses?.[Number(form.AdCourseId || 0)] || null;
  /* «🎓 تدريب» بجانب «منتدب» في نموذج الموعد (الملخّص والأسبوع المصغّر): مَن طلبُه في النطاق بصفة مرحلة التدريب. */
  const formTrainees = useTrainees(editor !== "index" ? formReachScope.collegeId : 0, Number(form.AdSectionId || filterSection || 0), formReachScope.termId);
  const formReachNote = reachNote(formReachVerdict);
  const editorVerdict = appointmentVerdict({
    form: form as any,
    validationIssues,
    conflicts,
    checking,
    companionRequired,
    /* موعدٌ قائم لم يتغيّر شكله (الأيام والوقت كما حُفظت) — تغيّرت قاعتُه أو أستاذُه وحدهما — لا يُمنع بطولٍ قديم:
       القاعدةُ نفسُها التي يتخطّى بها الخادم (sameScheduleShape ← unchangedShape). */
    regulation: editor === "edit" && sameScheduleShape((editorOriginalRow || formScopeRows.rows.find(row => Number(row.id) === Number(editId))) as any, form as any) ? "unknown" : formRegulationFit,
    /* سطرٌ واحد يقول النهاية الصحيحة (المالك 2026-11-08)، ومعه «طبّق النمط» في شريط الموانع. */
    regulationIssues,
    regulationNote: patternLengthIssue(formCourse, formDays, String(form.fstarttime || ""), String(form.fendtime || "")) || "أيام الموعد أو مدته ليست نمطاً معتمداً لساعات المقرر.",
    notes: [
      ...editorSupplementalCards.map(card => ({ kind: "time" as const, text: String(card.title || ""), detail: String(card.detail || "") || undefined })),
      ...(formReachNote ? [{ kind: "section" as const, text: formReachNote }] : []),
      ...(departmentHours ? [{ kind: "time" as const, text: departmentHours }] : []),
    ],
  });
  /* ── مانعٌ له إصلاحٌ بضغطة (المالك 2026-11-08) ───────────────────────────────────
     • النهاية تخالف النمط ← «طبّق النمط» (الأيام والنهاية من المكتبة).
     • الشعبة نفسها أخذت ساعاتها والموعدُ وحده يتّسع ← الخادم يقول الرقم الحرّ التالي، فيُعرض «شعبة جديدة N»
       وسطرٌ قصير يقول السبب. من قصد الإضافة إلى الشعبة القائمة يبقى المنعُ (القاعدة)، و«بديل» يقترح غيره. */
  const editorRegulationBlocked = editorVerdict.notes.some(item => item.id === "regulation") && regulationHours(formCourse) > 0;
  /* الأرقامُ من قارئٍ واحد (src/utils/hoursIssue.ts) يفهم «ساعة واحدة» و«ساعتان» و«12 ساعة»، لا من تعبيرٍ منسوخ. */
  const editorUnderIssue = editorVerdict.blockers.map(item => parseHoursIssue(item.text)).find(issue => issue?.kind === "under");
  const editorUnderHours = editorUnderIssue?.kind === "under" ? ["", String(editorUnderIssue.got), String(editorUnderIssue.need)] as const : null;
  const editorOverIssue = parseHoursIssue(editorVerdict.blockers[0]?.text || "");
  const editorOverHours = editorOverIssue?.kind === "over" ? ["", String(editorOverIssue.hours), String(editorOverIssue.total)] as const : null;
  const editorFreshSection = editorVerdict.blockers.map(item => freshSectionOf(item.text)).find(Boolean) || "";
  /* موعدٌ ينتهي بعد نهاية الدوام الشامل: آخرُ بدايةٍ من سُلّم اللائحة تتّسع لمدّته بضغطة (المراجعة 2026-11-14، البند 3) —
     «730» تُقرأ 19:30 فتنتهي 20:20؛ والإصلاح 19:00 لا أن يُترك المستخدم يحسب. */
  const editorFitStart = (() => {
    if (!editorVerdict.blockers.some(item => /ضمن الدوام الشامل/.test(item.text)) || !(formSpan > 0)) return "";
    const last = mins(SCHEDULE_DAY_END_TIME), first = mins(SCHEDULE_DAY_START_TIME);
    const fits = ladderStartsForDays(formDays as RegDayKey[], undefined, undefined, formSpan).filter(time => mins(time) >= first && mins(time) + formSpan <= last).sort();
    return fits.length ? fits[fits.length - 1] : "";
  })();
  const editorBlockerLine = (text: string) => {
    if (!/لشعبة جديدة: \d+/.test(text)) return text;
    const counted = /نفسها: (.+?) — لشعبة جديدة/.exec(text)?.[1];
    return `الشعبة ${String(form.SCode || "")} أخذت ساعاتها المعتمدة${counted ? ` (${counted})` : ""}.`;
  };
  const useFreshSection = () => {
    if (!editorFreshSection) return;
    sectionAutofilled.current = false;
    setForm(previous => ({ ...previous, SCode: editorFreshSection }));
  };
  const [altBusy, setAltBusy] = useState(false);
  /* «بديل» ينزل إلى قسم «بدائل آمنة» في النموذج بسلاسة، ويضعه في التركيز ويضيئه لحظة. */
  const alternativesRef = useRef<HTMLElement | null>(null);
  const [altJump, setAltJump] = useState(0);
  const goToAlternatives = () => { studioMark("alternative"); void askAlternatives(); setAltJump(value => value + 1); };
  useEffect(() => {
    if (!altJump) return;
    const node = alternativesRef.current;
    if (!node) return;
    /* على الشاشة الضيّقة تغطي لوحةُ الفحص النموذج: تنطوي أولاً ليُرى «بدائل آمنة». */
    if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 1100px)").matches) setStudioChecksOpen(false);
    const reduce = typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    node.focus({ preventScroll: true });
    node.classList.remove("is-flash");
    void node.offsetWidth;
    node.classList.add("is-flash");
    const timer = window.setTimeout(() => node.classList.remove("is-flash"), 1800);
    return () => window.clearTimeout(timer);
  }, [altJump]);
  const askAlternatives = async () => {
    const requestedKey = roomIdeasKey;
    setAltBusy(true);
    setAlternatives(null);
    try {
      const reply = await fetchAlternatives({ ...form, excludeId: editId || 0, instructorRequestId: pendingHandoff.current?.requestId }, suggestionDuration());
      if (currentSuggestionKey.current !== requestedKey) return;
      setAlternatives(reply);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setAltBusy(false);
    }
  };


  const weekInstructors = useMemo(() => {
    const seen = new Map<number, string>();
    filteredRows.forEach(row => {
      const id = Number(row.AdInstructorId);
      if (id && !seen.has(id)) seen.set(id, instructorById.get(id)?.AdInstructorName || `أستاذ ${id}`);
    });
    return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => byArabic(a.name, b.name));
  }, [filteredRows, instructorById]);
  const weekBuildings = useMemo(
    () => [...new Map(filteredRows
      .map(row => roomIdentity(row.AdRoomCode, row.AdRoomHall))
      .filter(room => room.buildingKey)
      .map(room => [room.buildingKey, room.building] as const)).values()].sort(byRoomPart),
    [filteredRows]
  );

  /* «اقترح بديلاً آمناً» في المحرر يسأل محرّك الاقتراح الواحد (askAlternatives)؛
     conflict-solutions يبقى لبطاقة السياق وحدها. */
  const openContext = async (row: FSchedule) => {
    replayAbortRef.current?.abort();
    replayAbortRef.current = null;
    replayRequestSeqRef.current += 1;
    setReplayLoading(false);
    setContextLoading(true);
    setContextTab("overview");
    setCommentText("");
    setContextSolutions([]);
    setReplay(null);
    moveNoteAbortRef.current?.abort();
    moveNoteAbortRef.current = null;
    moveNoteSeqRef.current += 1;
    replayPrimedRef.current = null;
    setMoveNote(null);
    setContextRelatedOpen(false);
    setContextCommentsOpen(false);
    try {
      const d = await fetchJson(`/api/intelligence/context/${row.id}`);
      setContext(d);
      if (d?.conflicts?.length) {
        try {
          const sx = await fetchJson("/api/intelligence/conflict-solutions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...d.selected, id: d.selected.id }),
          });
          setContextSolutions((sx.solutions || []).slice(0, 3));
        } catch {
          setContextSolutions([]);
        }
      }
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setContextLoading(false);
    }
  };
  const contextSequenceIndex = context?.selected?.id
    ? contextSequence.findIndex(row => row.id === context.selected.id)
    : -1;
  const previousContextRow = contextSequenceIndex > 0
    ? contextSequence[contextSequenceIndex - 1]
    : null;
  const nextContextRow = contextSequenceIndex >= 0 && contextSequenceIndex < contextSequence.length - 1
    ? contextSequence[contextSequenceIndex + 1]
    : null;
  const closeReplay = () => {
    replayAbortRef.current?.abort();
    replayAbortRef.current = null;
    replayRequestSeqRef.current += 1;
    setReplayLoading(false);
    setReplay(null);
  };
  useEffect(() => {
    const row = context?.selected;
    if (!row?.id) { setMoveNote(null); return; }
    let cancelled = false;
    const seq = ++moveNoteSeqRef.current;
    const cancelIdle = whenIdle(() => {
      if (cancelled || seq !== moveNoteSeqRef.current) return;
      const controller = new AbortController();
      moveNoteAbortRef.current = controller;
      void (async () => {
        try {
          const payload = await fetchJson(`/api/intelligence/replay/${row.id}`, { signal: controller.signal });
          if (cancelled || seq !== moveNoteSeqRef.current) return;
          const events: any[] = Array.isArray(payload?.events) ? payload.events : [];
          replayPrimedRef.current = { id: row.id, payload };
          const moves = events.filter(event => event?.type === "move").length;
          /* The most recent move that the archive can actually explain — an
             older one is true but stale, and the reader is asking about now. */
          const spoken = [...events].reverse().find(event => event?.why);
          setMoveNote(spoken ? { text: String(spoken.why), against: spoken.whyAgainst || undefined, moves } : null);
        } catch {
          /* Silence. A failed lookup and an unexplained move look the same to
             the reader, and neither is worth a line of apology in the panel. */
        } finally {
          if (moveNoteAbortRef.current === controller) moveNoteAbortRef.current = null;
        }
      })();
    }, 2000);
    return () => {
      cancelled = true;
      cancelIdle();
      moveNoteAbortRef.current?.abort();
      moveNoteAbortRef.current = null;
    };
  }, [context?.selected?.id]);

  const loadReplay = async (row: FSchedule) => {
    replayAbortRef.current?.abort();
    const controller = new AbortController();
    replayAbortRef.current = controller;
    const requestSeq = ++replayRequestSeqRef.current;
    let timeoutReached = false;
    const timeoutId = window.setTimeout(() => { timeoutReached = true; controller.abort(); }, 6500);
    const currentPlace = [row.AdRoomCode, row.AdRoomHall].filter(Boolean).join("/") || "بدون قاعة";
    const currentDays = arabicDays(row) || "بدون أيام";
    const currentTime = formatScheduleTimeRange(row.fstarttime, row.fendtime);
    /* Already fetched while the panel sat idle — open on what we hold. */
    const primed = replayPrimedRef.current;
    if (primed && primed.id === row.id && primed.payload) {
      window.clearTimeout(timeoutId);
      controller.abort();
      setReplay({
        ...primed.payload,
        title: primed.payload?.title || row.AdCourseName || "الموعد الحالي",
        subtitle: primed.payload?.subtitle || `${currentDays} · ${currentTime} · ${currentPlace}`,
        summary: primed.payload?.summary || "تمت قراءة السجل التاريخي لهذا الموعد.",
        events: Array.isArray(primed.payload?.events) ? primed.payload.events : [],
        currentFacts: { days: currentDays, time: currentTime, place: currentPlace },
        emptyMessage: primed.payload?.emptyMessage || "لا توجد تغييرات تاريخية موثّقة لهذا الموعد حتى الآن.",
      });
      setReplayLoading(false);
      return;
    }
    setReplayLoading(true);
    setReplay({
      title: row.AdCourseName || "الموعد الحالي",
      subtitle: `${currentDays} · ${currentTime} · ${currentPlace}`,
      summary: "هذه قراءة فورية من الموعد الحالي. أستكمل الآن السجل التاريخي في الخلفية.",
      events: [],
      currentFacts: { days: currentDays, time: currentTime, place: currentPlace },
      emptyMessage: "القراءة الحالية جاهزة، ولم يصل بعد سجل تغييرات تاريخي موثّق لهذا الموعد.",
    });
    try {
      const payload = await fetchJson(`/api/intelligence/replay/${row.id}`, { signal: controller.signal });
      if (requestSeq !== replayRequestSeqRef.current) return;
      setReplay({
        ...payload,
        title: payload?.title || row.AdCourseName || "الموعد الحالي",
        subtitle: payload?.subtitle || `${currentDays} · ${currentTime} · ${currentPlace}`,
        summary: payload?.summary || "تمت قراءة السجل التاريخي لهذا الموعد.",
        events: Array.isArray(payload?.events) ? payload.events : [],
        currentFacts: { days: currentDays, time: currentTime, place: currentPlace },
        emptyMessage: payload?.emptyMessage || "لا توجد تغييرات تاريخية موثّقة لهذا الموعد حتى الآن. الوضع الحالي ظاهر أدناه بدل ترك الشاشة فارغة.",
      });
    } catch (e: any) {
      if (requestSeq !== replayRequestSeqRef.current) return;
      if (controller.signal.aborted && !timeoutReached) return;
      setReplay((current: any) => ({
        ...(current || {}),
        error: timeoutReached ? "انتهت مهلة جلب السجل التاريخي." : friendlyError(e),
        emptyMessage: timeoutReached
          ? "لم يصل السجل التاريخي خلال المهلة المحددة. أبقيت القراءة الحالية جاهزة ويمكنك إعادة المحاولة."
          : "تعذر جلب السجل التاريخي الآن. أبقيت بيانات الموعد الحالية ظاهرة ولم يتغير شيء في الجدول.",
        events: current?.events || [],
      }));
    } finally {
      window.clearTimeout(timeoutId);
      if (requestSeq === replayRequestSeqRef.current) {
        if (replayAbortRef.current === controller) replayAbortRef.current = null;
        setReplayLoading(false);
      }
    }
  };
  const clearRipple = () => {
    if (rippleTimer.current) window.clearTimeout(rippleTimer.current);
    rippleTimer.current = undefined;
    rippleKey.current = "";
    setDraggingId(null);
    setRipple(null);
  };
  const beginRipple = (row: FSchedule) => {
    setDraggingId(row.id);
    setRipple({
      loading: true,
      rowId: row.id,
      headline: "حرّك الموعد فوق أي خانة… وسأريك المستقبل قبل الإفلات",
      effects: [],
      candidate: null,
    });
  };
  const previewRipple = (
    row: FSchedule,
    targetDay: DayKey,
    targetStart: string,
  ) => {
    const key = `${row.id}:${targetDay}:${targetStart}`;
    if (rippleKey.current === key) return;
    rippleKey.current = key;
    if (rippleTimer.current) window.clearTimeout(rippleTimer.current);
    setRipple((p: any) => ({
      ...p,
      loading: true,
      rowId: row.id,
      targetDay,
      targetStart,
    }));
    rippleTimer.current = window.setTimeout(async () => {
      try {
        const data = await fetchJson(`/api/intelligence/ripple/${row.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetDay, targetStart }),
        });
        if (rippleKey.current === key)
          setRipple({
            ...data,
            loading: false,
            rowId: row.id,
            targetDay,
            targetStart,
          });
      } catch {
        if (rippleKey.current === key)
          setRipple((p: any) => ({
            ...p,
            loading: false,
            headline: "تعذر حساب الأثر اللحظي لهذه الخانة",
          }));
      }
    }, 170);
  };
  const rhythmSwitchForTarget = (row: FSchedule, day: DayKey) => {
    const carriedDays = days.filter(item => Boolean((row as any)[item.key])).map(item => item.key as DayKey);
    return carriedDays.length > 1 && !carriedDays.includes(day) ? patternForDay(day) : null;
  };

  const buildPhysicsTargetCandidate = (row: FSchedule, target: Pick<SchedulePhysicsTarget, "day" | "start" | "room">) => {
    const candidate = buildMoveCandidate(row, target);
    const rhythmSwitch = rhythmSwitchForTarget(row, target.day as DayKey);
    if (rhythmSwitch) {
      days.forEach(item => { (candidate as any)[item.key] = rhythmSwitch.includes(item.key as DayKey); });
      const originalDuration = Math.max(0, mins(row.fendtime) - mins(row.fstarttime));
      if (originalDuration <= 100) {
        candidate.fendtime = timeFromMins(Math.min(SCHEDULE_DAY_LAST_MINUTE, mins(candidate.fstarttime) + expectedMinutesForDay(target.day as RegDayKey)));
      }
    }
    if (target.room) {
      candidate.AdRoomCode = target.room.code;
      candidate.AdRoomHall = target.room.hall;
    }
    return candidate;
  };

  /* فهرس الانشغال يُبنى مرةً لكل تغيّر في الصفوف: السؤال «هل تتعارض هذه الخانة؟» يمسح صفوف الأستاذ والقاعة وحدهما
     لا الجدول كلَّه (SchedulePhysics/blockerIndex). الحكم مطابقٌ للمسح الكامل القديم، يثبته اختبار. */
  const busyIndex = useMemo(() => buildBusyIndex(rows, row => {
    const identity = roomIdentity(row.AdRoomCode, row.AdRoomHall);
    return identity.buildingKey || identity.hallKey ? identity.key : "";
  }, mins), [rows]);
  const localPhysicsBlockers = useCallback((source: FSchedule, probe: FSchedule) => {
    const identity = (probe.AdRoomCode || probe.AdRoomHall) ? roomIdentity(probe.AdRoomCode, probe.AdRoomHall) : null;
    const probeRoomKey = identity && (identity.buildingKey || identity.hallKey) ? identity.key : "";
    return indexedBlockers(busyIndex, source, probe, probeRoomKey, mins, other =>
      `${other.AdCourseName || courseById.get(other.AdCourseId)?.CourseName || "موعد آخر"} · ${formatScheduleTimeRange(other.fstarttime, other.fendtime)}`);
  }, [busyIndex, courseById]);

  const evaluatePhysicsTarget = async (
    row: FSchedule,
    target: SchedulePhysicsTarget,
    signal: AbortSignal,
  ): Promise<SchedulePhysicsDecision> => {
    const candidate = buildPhysicsTargetCandidate(row, target),
      payload: any = { ...candidate };
    delete payload.id;
    delete payload.AdCourseName;
    const key = `${row.id}:${target.day}:${target.start}:${physicsRoomKey(target.room) ?? "week"}`;
    const [rippleResult, whyResult, conflictResult] = await Promise.allSettled([
      fetchJson(`/api/intelligence/ripple/${row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetDay: target.day,
          targetStart: target.start,
        }),
        signal,
      }),
      fetchJson("/api/intelligence/why", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId: row.id, candidate }),
        signal,
      }),
      fetchJson("/api/schedules/check-conflicts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, excludeId: row.id }),
        signal,
      }),
    ]);
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const rippleData =
        rippleResult.status === "fulfilled" ? rippleResult.value : null,
      whyData = whyResult.status === "fulfilled" ? whyResult.value : null,
      conflictData =
        conflictResult.status === "fulfilled" ? conflictResult.value : null;
    const conflicts = Array.isArray(conflictData?.conflicts)
      ? conflictData.conflicts
      : [];
    if (!rippleData && !whyData && !conflictData)
      throw new Error("لا توجد بيانات كافية");
    let decision = buildDecision(
      key,
      rippleData,
      whyData,
      null,
      conflicts,
      false,
    );
    if (
      decision.quality === "suboptimal" ||
      decision.quality === "impossible"
    ) {
      try {
        const whyNotData = await fetchJson("/api/intelligence/why-not", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rowId: row.id,
            candidate,
            question: "لماذا هذا الموضع أقل تفضيلاً؟",
          }),
          signal,
        });
        if (!signal.aborted)
          decision = buildDecision(
            key,
            rippleData,
            whyData,
            whyNotData,
            conflicts,
            false,
          );
      } catch (e: any) {
        if (signal.aborted || e?.name === "AbortError") throw e;
      }
    }
    const timingNote = historicalTimingNote(candidate);
    if (timingNote) {
      decision = {
        ...decision,
        summary: decision.hardBlocked ? decision.summary : `${decision.summary} ${timingNote}`,
        reasons: [timingNote, ...decision.reasons.filter(reason => reason !== timingNote)].slice(0, 4),
        tradeoffs: [timingNote, ...decision.tradeoffs.filter(reason => reason !== timingNote)].slice(0, 3),
      };
    }
    /* حماية الخريجين: من ردّ فحص الموعد نفسه — لا طلبَ ثانياً (src/components/SchedulePhysics/GraduateRead.tsx). */
    if (conflictData && (conflictData.graduateImpact || conflictData.studentFit))
      decision = { ...decision, graduates: { impact: conflictData.graduateImpact || null, fit: conflictData.studentFit || null } };
    return decision;
  };
  const addComment = async () => {
    if (!context?.selected?.id || !commentText.trim()) return;
    if (refuseInPractice()) return;
    try {
      const c = await fetchJson(
        `/api/intelligence/comments/${context.selected.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: commentText }),
        },
      );
      setContext((p: any) => ({ ...p, comments: [c, ...(p.comments || [])] }));
      setCommentText("");
    } catch (e: any) {
      setError(friendlyError(e));
    }
  };
  const resolveComment = async (comment: any) => {
    if (refuseInPractice()) return;
    try {
      await fetchJson(
        `/api/intelligence/comments/${context.selected.id}/${comment.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: !comment.resolved }),
        },
      );
      setContext((p: any) => ({
        ...p,
        comments: p.comments.map((x: any) =>
          x.id === comment.id ? { ...x, resolved: !x.resolved } : x,
        ),
      }));
    } catch (e: any) {
      setError(friendlyError(e));
    }
  };
  useEffect(
    () => () => {
      if (rippleTimer.current) window.clearTimeout(rippleTimer.current);
    },
    [],
  );
  useEffect(() => {
    const modeName = presentationMode
      ? "presentation"
      : focusMode
        ? "focus"
        : "";
    if (modeName) document.documentElement.dataset.scheduleWorkspace = modeName;
    else delete document.documentElement.dataset.scheduleWorkspace;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setHallBusyPreview(null);
        // The editor is a whole page, not a drawer, so it has no close of its
        // own; Escape is the habit every other editor in the program already
        // answers to, and it must answer here too.
        if (editorRef.current !== "index") { backRef.current?.(); return; }
        setContext(null);
        if (focusMode) {
          // Leaving focus is transactional: if a drag/write is settling, keep
          // the focused canvas mounted until its verdict/conflict layer has had
          // a chance to render above the same board.
          setFocusExitPending(true);
        }
        if (presentationMode) setPresentationMode(false);
        setXrayId(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      delete document.documentElement.dataset.scheduleWorkspace;
      window.removeEventListener("keydown", key);
    };
  }, [focusMode, presentationMode]);
  useEffect(() => {
    if (mode !== "schedule" || !colleges.length) return;
    const command = sessionStorage.getItem("schedule-command");
    if (!command) return;
    sessionStorage.removeItem("schedule-command");
    if (command === "new") openCreate();
    if (command === "focus") {
      // Focus magnifies the current workspace. It must never change the active
      // projection or discard room/day filters.
      setPresentationMode(false);
      setFocusMode(true);
    }
    if (command === "presentation") {
      setPresentationMode(true);
      setViewMode("week");
    }
  }, [mode, colleges.length]);
  useEffect(() => {
    if (mode !== "schedule" || !rows.length) return;
    const raw = sessionStorage.getItem("schedule-open-context-id");
    if (!raw) return;
    const id = Number(raw);
    const row = rows.find((r) => r.id === id);
    if (row) {
      sessionStorage.removeItem("schedule-open-context-id");
      void openContext(row);
    }
  }, [mode, rows.length]);
  /* ── عودةٌ من «مركز الذكاء» إلى نموذج الموعد ────────────────────────────
     «افتح الموعد الأصلي» في غرفة القرار، و«افتح في نموذج التعديل» في مساعد السياق:
     يفتحان هنا كما كانا يفتحان من نافذة «مركز القرار» — الموعدُ وحده، أو طابورُ
     المواعيد المتداخلة معه، أو الموعدُ ممتلئاً بالبديل المقترح قبل الحفظ. */
  useEffect(() => {
    if (mode !== "schedule" || !rows.length || !peekScheduleEditHandoff()) return;
    const handoff = takeScheduleEditHandoff();
    if (!handoff) return;
    const queue = handoff.ids.map(id => rows.find(row => Number(row.id) === Number(id))).filter(Boolean) as FSchedule[];
    if (!queue.length) return;
    if (handoff.candidate) void openEditAlternative(queue[0], handoff.candidate as Partial<FSchedule>);
    else if (queue.length > 1) openDecisionRows(queue);
    else openEdit(queue[0]);
  }, [mode, rows.length]);
  /* ── بذرةٌ من وارد الأساتذة ───────────────────────────────────────────────
   *
   * إضافةٌ طلبها أستاذ: المقرّرُ والأيامُ والوقتُ من طلبه، والشعبةُ والقاعةُ
   * قرارُ القسم. فيُفتح النموذجُ نصفَ ممتلئ، ويُقال للمنسّق من أين جاء —
   * فنموذجٌ ممتلئٌ بلا تفسير يجعل القارئ يظنّ أنه فتحه بنفسه ونسي.
   *
   * ويُنتظر الكتالوجُ لا الصفوف: البذرةُ تحمل مقرّراً يُعرض باسمه، وفتحُها
   * قبل وصول أسماء المقرّرات يُظهر النموذجَ برقمٍ بلا اسم. أما الصفوفُ فقد
   * تكون فارغةً بحقّ — قسمٌ لم يُبنَ جدولُه بعد هو أوّلُ من يحتاج هذا.
   */
  useEffect(() => {
    if (mode !== "schedule" || !courses.length) return;
    const handoff = takeHandoff();
    if (!handoff) return;
    /* يُحتفظ به حتى يُحفظ الصفُّ فيُسجَّل القرار: بذرةٌ تُزرع ولا يُسجَّل
       قرارُها تترك البندَ معلّقاً في وارد الأساتذة إلى الأبد، وزرُّه يُنشئ
       الإضافةَ نفسَها مرّةً بعد مرّة. */
    pendingHandoff.current = handoff;
    openCreate({
      courseId: handoff.courseId,
      instructorId: handoff.instructorId,
      collegeId: handoff.collegeId,
      sectionId: handoff.sectionId,
      termId: handoff.termId,
      days: handoff.days as DayKey[],
      start: handoff.start,
      end: handoff.end,
    });
    // Preserve decisions made in the quick card; otherwise "more details"
    // silently discards the section and selected official location.
    setForm(current => ({
      ...current,
      ...(handoff.scode ? { SCode: handoff.scode } : {}),
      ...(handoff.buildingId ? { buildingId: handoff.buildingId, AdRoomCode: handoff.room || "" } : {}),
      ...(handoff.locationStatus === "PENDING_ROOM"
        ? { roomId: undefined, AdRoomHall: "", locationStatus: "PENDING_ROOM" as const }
        : handoff.roomId
          ? { roomId: handoff.roomId, AdRoomHall: handoff.hall || "", locationStatus: "VERIFIED" as const }
          : {}),
    }));
    setMessage(handoffNotice(handoff));
  }, [mode, courses.length]);
  /* ── الفحص الحيّ: مصدرٌ واحد، شبه فوري (A6/A7) ─────────────────────────────
   * يُجاب أولاً من الجدول المحمّل (بلا طلب)، ثم يحلّ حكم الخادم محلّه — وهو
   * الحكم نفسه الذي تُقرأ منه اللوحة والشريط وزرّ الحفظ (appointmentVerdict).
   * • كل حقل يغيّر الحكم في المفاتيح أدناه — ومنها المرفق المرافق والمبنى
   *   والقاعة الرسمية: كان غيابها يُبقي «المقرر يتطلب مرفقاً» بعد اختياره (A3).
   * • تحديثٌ حيّ للجدول (حفظ زميل) يعيد الفحص بصمت دون «يفحص» ودون مسح الحكم.
   * • ذاكرة قصيرة لكل مجموعة قيم: الرجوع إلى قيمٍ فُحصت للتو فوري. */
  const checkPayloadKey = JSON.stringify({
    AdCollegeId: form.AdCollegeId, AdSectionId: form.AdSectionId, AdTermId: form.AdTermId, AdCourseId: form.AdCourseId,
    SCode: form.SCode, AdInstructorId: form.AdInstructorId,
    fsunday: form.fsunday, fmonday: form.fmonday, ftuesday: form.ftuesday, fwednesday: form.fwednesday, fthursday: form.fthursday,
    fstarttime: form.fstarttime, fendtime: form.fendtime, AdRoomCode: form.AdRoomCode, AdRoomHall: form.AdRoomHall,
    buildingId: form.buildingId, roomId: form.roomId, locationStatus: form.locationStatus, companionRoomId: form.companionRoomId || "",
    excludeId: editId || 0,
  });
  /* ── بذرةٌ من «طلب شعبة»: المقرر والحرم والفصل من الطلب، والموعدُ والقاعةُ والأستاذ قرارُ اللجنة ── */
  useEffect(() => {
    if (mode !== "schedule" || !courses.length) return;
    const seed = takeSectionRequestHandoff();
    if (!seed) return;
    openCreate({ courseId: seed.courseId, collegeId: seed.collegeId, sectionId: seed.sectionId, termId: seed.termId });
    /* بعد openCreate: فتحُ المحرّر يمحو البذرةَ السابقة (clearEditorTransients)، وهذه بذرتُه هو. */
    pendingSectionRequest.current = seed;
    setMessage(sectionRequestNotice(seed));
  }, [mode, courses.length]);
  /* ── بذرةٌ من «الطلب الفعلي»: مقررٌ يحتاجه الطلبة ولا شعبة له — المقرر والكلية والفصل، والباقي قرارُ اللجنة ──
     و«عالج» من تنبيه الطلب الفعلي في شريط الاعتماد يُرسل حدثاً: تُقرأ البذرة في مكانها بلا إعادة تحميل. */
  const [actualDemandTick, setActualDemandTick] = useState(0);
  useEffect(() => {
    const bump = () => setActualDemandTick(value => value + 1);
    window.addEventListener(ACTUAL_DEMAND_HANDOFF_EVENT, bump);
    return () => window.removeEventListener(ACTUAL_DEMAND_HANDOFF_EVENT, bump);
  }, []);
  useEffect(() => {
    if (mode !== "schedule" || !courses.length) return;
    const seed = takeActualDemandHandoff();
    if (!seed) return;
    openCreate({ courseId: seed.courseId, collegeId: seed.collegeId, sectionId: seed.sectionId, termId: seed.termId });
    setMessage(actualDemandNotice(seed));
  }, [mode, courses.length, actualDemandTick]);
  const checkCache = useRef(new Map<string, { at: number; data: any }>());
  useEffect(() => { checkCache.current.clear(); }, [rows]);
  useEffect(() => {
    setSolutions([]);
    if (
      editor === "index" ||
      !form.AdTermId ||
      !form.fstarttime ||
      !form.fendtime ||
      timeRangeInvalid ||
      !days.some((d) => form[d.key])
    ) {
      setConflicts([]);
      setServerValidationIssues([]);
      setPatternNotice("");
      setLectureNotice("");
      setRegulationIssues([]);
      setGraduateNotice("");
      graduateNoteRef.current = "";
      setStudentFit(null); setGraduateImpact(null);
      setChecking(false);
      lastCheckFormKey.current = "";
      return;
    }
    const formChanged = lastCheckFormKey.current !== checkPayloadKey;
    lastCheckFormKey.current = checkPayloadKey;
    const apply = (data: any) => {
      setConflicts(data.conflicts || []);
      setServerValidationIssues(Array.isArray(data.validationIssues) ? data.validationIssues : []);
      setPatternNotice(typeof data.patternNotice === "string" ? data.patternNotice : "");
      setLectureNotice(typeof data.lectureNotice === "string" ? data.lectureNotice : "");
      setRegulationIssues(Array.isArray(data.regulation) ? data.regulation : []);
      const impact = Number(data.graduateImpact?.graduates) > 0 ? graduateImpactNote(Number(data.graduateImpact.graduates)) : "";
      setGraduateNotice(impact);
      graduateNoteRef.current = impact;
      setStudentFit(data.studentFit && typeof data.studentFit === "object" ? data.studentFit as StudentFit : null);
      setGraduateImpact(Number(data.graduateImpact?.graduates) > 0 ? data.graduateImpact : null);
    };
    const cached = checkCache.current.get(checkPayloadKey);
    if (cached && Date.now() - cached.at < 20_000) { apply(cached.data); setChecking(false); return; }
    if (formChanged) {
      // The board already in memory answers first: a same-department collision
      // lights up the instant a day or an hour is touched, with no request.
      const candidate: any = { ...form, id: editId || -900001 };
      /* «هيئة تدريسية» ليست شخصاً هنا أيضاً: الحكم نفسه الذي يقوله الخادم بعد لحظة. */
      setConflicts(findConflicts([candidate], editId ? rows.filter(row => row.id !== editId) : rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()) }));
      setServerValidationIssues([]);
      setChecking(true);
    }
    const controller = new AbortController(),
      timer = window.setTimeout(async () => {
        try {
          const data = await fetchJson("/api/schedules/check-conflicts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...form, excludeId: editId || 0, instructorRequestId: pendingHandoff.current?.requestId }),
            signal: controller.signal,
          });
          checkCache.current.set(checkPayloadKey, { at: Date.now(), data });
          if (checkCache.current.size > 40) checkCache.current.delete(checkCache.current.keys().next().value as string);
          apply(data);
          setChecking(false);
        } catch (e: any) {
          if (e?.name !== "AbortError") { setError(friendlyError(e)); setChecking(false); }
        }
      }, formChanged ? 160 : 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [editor, checkPayloadKey, rows, timeRangeInvalid]);
  // The last successful save becomes the starting point for the next one: same
  // term, same scope, same instructor, same room, same days. Only the identity
  // of the appointment itself starts blank.
  /* «تُؤخذ معاً» بعد الحفظ: يُقرأ من صفوف الشاشة، فيزول وحده إن حُلّ التداخل قبل انقضائه. */
  const togetherInfo = useCallback((id: number) => { const course = courseById.get(id); return course ? { code: String(course.CourseCode || ""), name: String(course.CourseName || "") } : undefined; }, [courseById]);
  const together = useTogetherAlerts(Number(filterCollege) || 0, Number(filterSection) || 0, Number(filterTerm) || 0, rows, togetherInfo, mode === "schedule" && !practiceMode && !rowsForeign);
  const [togetherSavedId, setTogetherSavedId] = useState<number | null>(null);
  const togetherNote = useMemo(() => (togetherSavedId ? togetherSaveNote(togetherSavedId, together.facts, rows, togetherInfo) : null), [togetherSavedId, together.facts, rows, togetherInfo]);
  const openTogether = () => { if (!showMobileReadOnlyGate() && !refuseInPractice()) { setTogetherSavedId(null); setTransferTab("together"); setTransferOpen(true); } };
  const markChanged = (id: number | null | undefined) => {
    if (!id) return;
    setTogetherSavedId(Number(id));
    window.setTimeout(() => setTogetherSavedId((current) => (current === Number(id) ? null : current)), 12000);
    setJustChangedId(Number(id));
    window.setTimeout(() => setJustChangedId((current) => (current === Number(id) ? null : current)), 6000);
  };
  const traceBatch = useRef(0);
  /* Records the spots a set of moved cards vacated and clears them after a beat,
     so the grid briefly shows both where each card landed (the brass ring) and
     where it came from (a fading dashed echo) — a move reads as a journey rather
     than a card that merely appeared somewhere new (Notes 7 & 16). */
  const leaveMoveTraces = (moves: Array<{ before: FSchedule; after: FSchedule }>) => {
    const traces: Array<{ key: string; dayKey: DayKey; top: number; height: number; label: string; roomKey: string; roomBuilding: string; roomHall: string; roomBuildingKey: string; roomHallKey: string; roomLabel: string; from: number; to: number }> = [];
    moves.forEach(({ before, after }) => {
      const sourceRoom = roomIdentity(before.AdRoomCode, before.AdRoomHall);
      const from = mins(before.fstarttime), to = mins(before.fendtime);
      days.forEach((d) => {
        if (!Boolean((before as any)[d.key])) return;
        // No echo where nothing moved. "Moved" has to include a change of hall:
        // carrying a lecture from F6 to F7 at the same hour is exactly the move
        // the reader said left no trace, and the old test — same day, same start
        // — called it a card that had stayed put.
        const sameRoom = roomIdentityKey(before) === roomIdentityKey(after);
        if (Boolean((after as any)[d.key]) && before.fstarttime === after.fstarttime && sameRoom) return;
        traces.push({
          key: `${d.key}-${sourceRoom.key}-${before.id}-${before.fstarttime}`,
          dayKey: d.key as DayKey,
          top: ((from - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H,
          height: Math.max(SLOT_H - 4, ((to - from) / SCHEDULE_SLOT_MINUTES) * SLOT_H - 3),
          label: before.AdCourseName || courseById.get(before.AdCourseId)?.CourseName || "الموعد",
          roomKey: sourceRoom.key,
          roomBuilding: sourceRoom.building,
          roomHall: sourceRoom.hall,
          roomBuildingKey: sourceRoom.buildingKey,
          roomHallKey: sourceRoom.hallKey,
          roomLabel: sourceRoom.label,
          from,
          to,
        });
      });
    });
    if (!traces.length) return;
    const batch = ++traceBatch.current;
    setMoveTraces(traces);
    // Held as long as the destination's halo, so the two marks are on screen
    // together for the whole time the eye needs to join them.
    window.setTimeout(() => { if (traceBatch.current === batch) setMoveTraces([]); }, 7000);
  };

  const rememberSave = (row: any) => {
    lastSavedRef.current = {
      AdCollegeId: row.AdCollegeId, AdSectionId: row.AdSectionId, AdTermId: row.AdTermId,
      AdInstructorId: row.AdInstructorId, AdRoomCode: row.AdRoomCode, AdRoomHall: row.AdRoomHall, buildingId: row.buildingId, roomId: row.roomId, locationStatus: row.locationStatus,
      fstarttime: row.fstarttime, fendtime: row.fendtime,
      fsunday: row.fsunday, fmonday: row.fmonday, ftuesday: row.ftuesday,
      fwednesday: row.fwednesday, fthursday: row.fthursday
    };
  };

  /* حارس إعادة الدخول: ضغطتان متتاليتان (أو Enter ثم زر) أثناء تأكيد حذف الـPDF
     أو اشتقاق القاعة كانتا تبدآن حفظين؛ `saving` لا يصير true إلا بعد هذه الانتظارات. */
  const savingGuard = useRef(false);
  const formLive = useRef(form);
  formLive.current = form;
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingGuard.current) return;
    savingGuard.current = true;
    try { await saveCore(); }
    finally { savingGuard.current = false; }
  };
  const saveCore = async () => {
    if (showMobileReadOnlyGate()) return;
    /* مقررٌ خاص: الحفظُ من منشئ الشعبة وحده؛ Enter في حقلٍ من النموذج لا يكتب صفاً ناقصاً. */
    if (specialMode) return;
    setError(null);
    setSlotTaken(null);
    setMessage(null);
    /* القاعة تُقبل في الحكم برمزها وقاعتها، والخادم يريد معرّفيها: إن كان الرمزان في
       السجل اشتُقّ المعرّفان هنا بدل أن يفشل الحفظ بلا حقلٍ أحمر. */
    let form: Partial<FSchedule> & typeof formLive.current = formLive.current;
    if (form.AdRoomCode && form.AdRoomHall && (!form.buildingId || (!form.roomId && form.locationStatus !== "PENDING_ROOM"))) {
      const registry = await resolveRegistryRoom(String(form.AdRoomCode), String(form.AdRoomHall), form);
      if (registry) { form = { ...form, ...registry } as typeof form; setForm(current => ({ ...current, ...registry })); }
      else { setError("القاعة المكتوبة غير مسجّلة في سجل المباني؛ اخترها من قائمة القاعات."); return; }
    }
    /* الحكم الواحد appointmentSaveGaps: الشريط وزرّ الحفظ وsave() يتفقون على ما ينقص فعلاً. */
    const gaps = appointmentSaveGaps(form as any);
    if (!form.AdCollegeId || !form.AdSectionId || !form.AdTermId || (gaps.length && !(gaps.length === 1 && gaps[0] === "days"))) {
      setError("الرجاء إدخال الحقول المطلوبة بالأحمر");
      return;
    }
    if (!englishDigits(form.SCode)) { setError("الشعبة يجب أن تحتوي على أرقام فقط"); return; }
    if (!selectedFormDays.length) { setError("يجب اختيار يوم واحد على الأقل للمحاضرة."); return; }
    if (editorVerdict.blockers.length) { setError(editorVerdict.blockers[0].text || "لا يمكن الحفظ قبل معالجة التعارضات."); return; }
    const protectedPdfRow = editor === "edit" ? rows.find(row => row.id === editId) : null;
    if (protectedPdfRow && protectedPdfRow.sourceOrder !== undefined && Number(protectedPdfRow.sourceOrder) < 1_000_000 && Number(protectedPdfRow.AdCourseId) !== Number(form.AdCourseId)) {
      const remove = await visualConfirm({
        title: "اسم المقرر محمي وفق لائحة الجدول",
        message: "أنت تقوم بتبديل اسم المقرر الوارد في ملف PDF المعتمد، وهذا مخالف للائحة نظام الجدول. لا يمكن تغيير اسم المادة، لكن يمكنك حذفها كاملة ثم إضافة مقرر جديد. هل تريد حذف المادة الآن؟",
        confirmLabel: "حذف المادة",
        cancelLabel: "العودة دون تغيير",
        tone: "danger",
      });
      if (!remove) return;
      setSaving(true);
      try {
        await deleteScheduleRow(protectedPdfRow.id);
        setRows(current => current.filter(row => row.id !== protectedPdfRow.id));
        setMessage("تم حذف المادة. يمكنك الآن إضافة المقرر الجديد، وسيظهر في تقرير المقارنة برقمه المرجعي فارغاً.");
        back();
      } catch (issue: any) { setError(issue?.message || "تعذر حذف المادة"); }
      finally { setSaving(false); }
      return;
    }
    if (practiceMode) {
      const before = editor === "edit" ? rows.find((row) => row.id === editId) : null;
      const practiceId = editor === "edit" ? Number(editId || 0) : -Math.max(1, Date.now() % 1_000_000_000);
      const nextRow = { ...(before || blank()), ...form, id: practiceId, AdCourseName: courseById.get(form.AdCourseId)?.CourseName || before?.AdCourseName || "" } as FSchedule;
      setRows(current => editor === "edit" ? current.map(item => item.id === practiceId ? nextRow : item) : [...current, nextRow].sort((a,b)=>a.id-b.id));
      setMessage("تم تطبيق التغيير داخل «وضع تجربة» فقط. لم يتغير جدولك الحقيقي.");
      if (editor === "create") clearDraft();
      setPhysicsNotice("تجربة آمنة · لا حفظ على الخادم");
      if (guideOperationRef.current?.featureId === "schedule.practice") emitGuideResult({ featureId:"schedule.practice", ok:true, signal:"schedule.practice.changed" });
      else recordFeatureEvent(Number(user?.SystemUserId || 0), "schedule.practice", "completed", { stepCount: 1 });
      back();
      return;
    }
    const saveStartedAt = Date.now();
    let carriedNotice = "";
    const guideOpAtSave = guideOperationRef.current;
    const trackedSaveFeatures:string[] = [];
    setSaving(true);
    try {
      const url =
        editor === "edit" ? `/api/schedules/${editId}` : "/api/schedules";
      const before = editor === "edit" ? rows.find((row) => row.id === editId) : null;
      if (before) {
        const dayChanged = days.some(dayItem => Boolean((before as any)[dayItem.key]) !== Boolean((form as any)[dayItem.key]));
        const timeChanged = dayChanged || String(before.fstarttime || "") !== String(form.fstarttime || "") || String(before.fendtime || "") !== String(form.fendtime || "");
        const courseChanged = Number(before.AdCourseId || 0) !== Number(form.AdCourseId || 0);
        const instructorChanged = Number(before.AdInstructorId || 0) !== Number(form.AdInstructorId || 0);
        const roomChanged = String(before.AdRoomCode || "") !== String(form.AdRoomCode || "") || String(before.AdRoomHall || "") !== String(form.AdRoomHall || "");
        if (timeChanged) trackedSaveFeatures.push("schedule.action.change-time");
        if (courseChanged) trackedSaveFeatures.push("schedule.action.change-course");
        if (instructorChanged) trackedSaveFeatures.push("schedule.action.change-instructor");
        if (roomChanged) trackedSaveFeatures.push("schedule.action.move-room");
        trackedSaveFeatures.forEach(featureId => {
          if (guideOpAtSave?.featureId === featureId) return;
          const trackingUserId = Number(user?.SystemUserId || 0);
          recordFeatureEvent(trackingUserId, featureId, "attempt");
          recordFeatureEvent(trackingUserId, featureId, "started");
          const journeyId = featureId === "schedule.action.change-time" ? "journey.schedule.change-time" : featureId === "schedule.action.change-course" ? "journey.schedule.change-course" : featureId === "schedule.action.change-instructor" ? "journey.schedule.change-instructor" : "journey.schedule.move-room";
          ensureGuideJourney(trackingUserId, journeyId);
          advanceGuideJourney(trackingUserId, journeyId, "schedule.row.selected");
          advanceGuideJourney(trackingUserId, journeyId, "schedule.editor.open");
          if (featureId === "schedule.action.change-time") advanceGuideJourney(trackingUserId, journeyId, "schedule.time.changed");
          else if (featureId === "schedule.action.change-course") advanceGuideJourney(trackingUserId, journeyId, "schedule.course.changed");
          else if (featureId === "schedule.action.change-instructor") advanceGuideJourney(trackingUserId, journeyId, "schedule.instructor.changed");
          else advanceGuideJourney(trackingUserId, journeyId, "schedule.move.destination.selected");
        });
      }
      const handoffForSave = pendingHandoff.current;
      const applyingRequest = editor !== "edit" && handoffForSave
        && Number(form.AdCourseId) === handoffForSave.courseId && Number(form.AdInstructorId) === handoffForSave.instructorId
        && Number(form.AdTermId) === handoffForSave.termId && Number(form.AdCollegeId) === handoffForSave.collegeId
        && Number(form.AdSectionId) === handoffForSave.sectionId;
      const saved = applyingRequest ? await (async () => {
        const result = await fetchJson(`/api/instructor-requests/${handoffForSave!.requestId}/apply`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
            itemIndex: handoffForSave!.itemIndex, requestRevision: handoffForSave!.requestRevision, add: { courseId: form.AdCourseId, scode: form.SCode,
              start: form.fstarttime, end: form.fendtime, room: form.AdRoomCode, hall: form.AdRoomHall,
              /* الأيامُ كما اختارها المنسّق في النموذج: كانت تُهمل فيُكتب ما طلبه الأستاذ ويقول النموذجُ غيره. */
              days: (["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"] as const).filter(day => Boolean((form as any)[day])),
              buildingId: form.buildingId, roomId: form.roomId, locationStatus: form.locationStatus, companionRoomId: form.companionRoomId || handoffForSave!.companionRoomId } }),
        });
        pendingHandoff.current = null;
        const id = result.items?.[handoffForSave!.itemIndex]?.decision?.scheduleId;
        return result.appliedRows?.find((row: FSchedule) => Number(row.id) === Number(id)) || null;
      })() : await (async () => {
        const send = (overrideRequestHolds?: string[]) => fetchJson(url, {
          method: editor === "edit" ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          // The revision this editor opened. The server compares it and refuses
          // rather than overwriting a change someone else made meanwhile.
          body: JSON.stringify({ ...form, rev: editor === "edit" ? rows.find(row => row.id === editId)?.rev : undefined, ...(overrideRequestHolds ? { overrideRequestHolds } : {}) }),
        });
        return withRequestHoldPrompt(send, "الحفظ", form as Partial<FSchedule>);
      })();
      let guideUndoId = "";
      /* «ثبّت الطلب» عدّل موعداً قائماً: ليس إضافة، فلا حذفَ للتراجع ولا ربطَ كصفٍّ جديد. */
      const movedExisting = Boolean(saved && typeof saved === "object" && "movedFromRow" in saved);
      const movedFromRow: any = movedExisting ? (saved as any).movedFromRow : null;
      if (movedExisting) delete (saved as any).movedFromRow;
      /* بندٌ ثبّته هذا الحفظ: «تراجع» بالتعديل يعيد الصف ثم الطلب؛ وتراجع الحذف يعيده الخادم مع الحذف. */
      const requestFix: Array<{ requestId: string; scheduleId: number }> = (saved as any)?.requestFix || [];
      if (saved && typeof saved === "object") delete (saved as any).requestFix;
      const reopenSteps: UndoStep[] = requestFix.map(fix => ({ method: "POST", url: `/api/instructor-requests/${fix.requestId}/reopen-fixed`, body: { scheduleId: fix.scheduleId } }));
      const reopenLabel = requestFix.length ? " · ويعود الطلب مفتوحاً" : "";
      if (movedExisting) {
        if (movedFromRow) {
          const { id: _id, AdCourseName: _name, ...previousValues } = movedFromRow;
          guideUndoId = offerUndo(
            `نقل ${movedFromRow.AdCourseName || courseById.get(movedFromRow.AdCourseId)?.CourseName || "موعد"}${reopenLabel}`,
            [{ method: "PUT", url: `/api/schedules/${movedFromRow.id}`, body: { ...previousValues, rev: (saved as any)?.rev } }, ...reopenSteps],
          );
        }
      } else if (editor === "edit" && before) {
        const { id: _id, AdCourseName: _name, ...previousValues } = before as any;
        guideUndoId = offerUndo(
          `تعديل ${before.AdCourseName || courseById.get(before.AdCourseId)?.CourseName || "موعد"}${reopenLabel}`,
          [{ method: "PUT", url: `/api/schedules/${editId}`, body: previousValues }, ...reopenSteps],
        );
      } else if (editor !== "edit") {
        const createdId = Number(saved?.id || 0);
        if (createdId) {
          guideUndoId = offerUndo(
            `إضافة ${courseById.get(form.AdCourseId)?.CourseName || "موعد"}${reopenLabel}`,
            [{ method: "DELETE", url: `/api/schedules/${createdId}` }],
          );
        }
      }
      /* ── إغلاقُ البند الذي جاءت منه هذه الإضافة ────────────────────────
       *
       * الحفظُ وقع فعلاً، فيُسجَّل القرارُ بعده ومعه معرّفُ الصفّ الذي أنتجه.
       * وترتيبُهما هو المهمّ: قرارٌ يُسجَّل قبل الحفظ يقول للأستاذ إن طلبه
       * نُفِّذ وقد لا يكون — وهو الحارسُ نفسُه المفروض في الخادم.
       *
       * وإخفاقُ التسجيل لا يُسقط الحفظ: الصفُّ في الجدول، والبندُ يبقى
       * معلّقاً في الوارد ليُغلق بيد المنسّق. وإخفاءُ الخطأ هنا أسوأ من
       * إظهاره، لأن البندَ سيبدو منتهياً وليس كذلك.
       */
      const handoff = pendingHandoff.current;
      const createdRowId = movedExisting ? 0 : Number(saved?.id || 0);
      /* ويُشترط أن يكون المحفوظُ هو المطلوبَ نفسَه: من يفتح البذرةَ ثم يتركها
         ويضيف موعداً آخرَ بيده كان سيُغلق بها بندَ الأستاذ على صفٍّ لا يخصّه. */
      const matchesHandoff = Boolean(handoff)
        && Number(form.AdCourseId || 0) === Number(handoff!.courseId)
        && Number(form.AdTermId || 0) === Number(handoff!.termId)
        && Number(form.AdInstructorId || 0) === Number(handoff!.instructorId);
      /* المقرّرُ والأستاذُ والفصلُ كما طُلب، لكن في كليةٍ أو قسمٍ غير الذي طلبه الأستاذ: التثبيتُ الذرّي (/apply)
         لم يُستعمل، والخادمُ لا يسجّل «ثُبّت» على موقعٍ آخر (FR-REQ-025). كان يُرسل قراراً بلا ختم الطلب ولا هويّة البند
         فيُردّ دائماً؛ فيُقال الآن صراحةً إن الموعد حُفظ وبندَ الأستاذ باقٍ في الوارد ليُقرَّر فيه. */
      if (handoff && matchesHandoff && editor !== "edit" && createdRowId) {
        pendingHandoff.current = null;
        /* لا يُكتب الآن: «الشعبة التالية» تمسح الخطأ في اللحظة نفسها (clearEditorTransients)، فيُرفع في finally بعدها. */
        carriedNotice = "حُفظ الموعد في موقعٍ غير الذي طلبه الأستاذ، فبقي طلبه معلّقاً في «رغبات الأساتذة». ثبّته أو ارفضه من هناك.";
      }
      /* الطلبُ عن موعدٍ واحد: من غيّر المقرر أو الأستاذ وحفظ لا يورّث الطلبَ لما بعده (يُبقي الإكمال الآلي مطفأً ويُرسل رقم الطلب للفحص). */
      if (handoff && editor !== "edit" && createdRowId) pendingHandoff.current = null;
      /* الشعبةُ التي فُتحت لطلب الإرشاد تُربط به بعد الحفظ: المقررُ والفصلُ نفساهما، وإلا فهي إضافةٌ أخرى. */
      const sectionSeed = pendingSectionRequest.current;
      if (sectionSeed && editor !== "edit" && createdRowId && Number(form.AdCourseId || 0) === sectionSeed.courseId && Number(form.AdTermId || 0) === sectionSeed.termId) {
        pendingSectionRequest.current = null;
        void fetch(`/api/section-requests/${encodeURIComponent(sectionSeed.requestId)}/link`, {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scheduleIds: [createdRowId] }),
        }).then(response => { if (!response.ok) throw new Error("حُفظ الموعد لكن تعذّر ربطه بطلب الإرشاد. اربطه من بطاقة الطلب في كشف التسجيل."); }).catch(issue => setError(issue.message));
      }
      rememberSave(form);
      /* المسودة تخص «موعد جديد» وحده: حفظُ تعديلٍ لا يمسّها، فلا تضيع مسودةٌ نجت من انقطاعٍ لأن المستخدم عدّل صفاً آخر قبلها. */
      if (editor === "create") clearDraft();
      markChanged(editor === "edit" ? editId : Number(saved?.id || 0) || null);
      // Follow the save: the list jumps to the scope the row was filed under so
      // the user always sees what they just did.
      if (form.AdCollegeId && form.AdCollegeId !== filterCollege) setFilterCollege(form.AdCollegeId);
      if (form.AdSectionId && form.AdSectionId !== filterSection) setFilterSection(form.AdSectionId);
      if (form.AdTermId && form.AdTermId !== filterTerm) setFilterTerm(form.AdTermId);
      // The server already answered with the authoritative row — place it on
      // the board directly instead of re-reading the whole scope. The board
      // updates the same instant the save button releases.
      const savedRow = saved && typeof saved === "object" && Number(saved.id) ? (saved as FSchedule) : null;
      const scopeUnchanged =
        (!form.AdCollegeId || form.AdCollegeId === filterCollege) &&
        (!form.AdSectionId || form.AdSectionId === filterSection) &&
        (!form.AdTermId || form.AdTermId === filterTerm);
      if (savedRow && scopeUnchanged) {
        setRows(current => {
          const exists = current.some(item => item.id === savedRow.id);
          const next = exists
            ? current.map(item => (item.id === savedRow.id ? savedRow : item))
            : [...current, savedRow];
          return next.sort((a, b) => a.id - b.id);
        });
      } else if (scopeUnchanged) {
        await loadRows();
      }
      // A save filed under another scope: the filters just moved, and the
      // scope effect reloads that workspace on its own — nothing to do here.
      const queuedOffline = Boolean((saved as any)?.queuedOffline);
      const keepCreating = editor !== "edit" && !queuedOffline && !movedExisting;
      setMessage(
        queuedOffline ? "حُفظ التعديل محلياً وسيُزامن عند عودة الاتصال."
          : movedExisting ? "نُقل الموعد القائم وثُبّت الطلب" : editor === "edit" ? "تم حفظ التعديل"
            : "تم إنشاء الموعد · الشعبة التالية جاهزة",
      );
      setPhysicsNotice([queuedOffline ? "بانتظار المزامنة" : "", editorTimingNote || ""].filter(Boolean).join(" · "));
      /* أثرُ الحفظ على من يحتاجون المقرر: سطرٌ واحد لثوانٍ، لا يُمحى بفتح «الشعبة التالية» (لا يمرّ من clearEditorTransients). */
      const impact = queuedOffline ? null : saveImpactOf(studentFit);
      setSaveImpact(impact);
      if (impact) window.setTimeout(() => setSaveImpact(current => current === impact ? null : current), 9000);
      sendEntryMeasure(studioMeter.current?.finish() ?? null);
      studioMeter.current = keepCreating ? createEntryMeter("create") : null;
      const guideOp = guideOperationRef.current;
      trackedSaveFeatures.forEach(featureId => {
        if (guideOp?.featureId === featureId) return;
        const trackingUserId = Number(user?.SystemUserId || 0);
        recordFeatureEvent(trackingUserId, featureId, "completed", { durationMs:Date.now()-saveStartedAt, stepCount:4, retries:0 });
        const journeyId = featureId === "schedule.action.change-time" ? "journey.schedule.change-time" : featureId === "schedule.action.change-course" ? "journey.schedule.change-course" : featureId === "schedule.action.change-instructor" ? "journey.schedule.change-instructor" : "journey.schedule.move-room";
        advanceGuideJourney(trackingUserId, journeyId, featureId === "schedule.action.move-room" ? "schedule.move.completed" : "schedule.edit.completed");
        completeGuideJourney(trackingUserId, journeyId);
      });
      if (guideOp && (guideOp.featureId === "schedule.action.change-time" || guideOp.featureId === "schedule.action.change-course" || guideOp.featureId === "schedule.action.change-instructor")) {
        emitGuideResult({
          featureId: guideOp.featureId,
          ok: true,
          signal: "schedule.edit.completed",
          transactionId: guideOp.transactionId,
          rollbackCommand: guideUndoId ? { scope:"schedule", type:"undoById", value:guideUndoId } : undefined,
          label: editor === "edit" ? "تعديل المقرر" : "إضافة الموعد",
          stepCount: 4,
        });
      }
      if (!queuedOffline && editor === "edit" && decisionEditQueue && decisionEditQueue.ids[decisionEditQueue.index] === Number(editId)) {
        const nextIndex = decisionEditQueue.index + 1;
        const nextId = decisionEditQueue.ids[nextIndex];
        if (nextId) {
          const nextRow = rows.find(row => row.id === nextId);
          if (nextRow) {
            setDecisionEditQueue({ ...decisionEditQueue, index: nextIndex });
            openEdit(nextRow);
            requestAnimationFrame(() => setMessage(`تم الحفظ · التالي ${nextIndex + 1} من ${decisionEditQueue.ids.length}`));
            return;
          }
        }
        setDecisionEditQueue(null);
        back();
        requestAnimationFrame(() => setMessage("تمت معالجة جميع المواعيد المرتبطة بهذه المشكلة."));
        return;
      }
      /* A hundred appointments are entered in one sitting: the editor stays
         open on the same run, with the next section number already chosen. */
      if (keepCreating) { travelSavedCard(`${courseName || "الموعد"}${form.SCode ? ` · ${form.SCode}` : ""}`); continueCreating(savedRow || form); return; }
      back();
    } catch (e: any) {
      const guideOp = guideOperationRef.current;
      trackedSaveFeatures.forEach(featureId => {
        if (guideOp?.featureId === featureId) return;
        const trackingUserId = Number(user?.SystemUserId || 0);
        recordFeatureEvent(trackingUserId, featureId, "failed", { durationMs:Date.now()-saveStartedAt, stepCount:4, retries:1 });
        const journeyId = featureId === "schedule.action.change-time" ? "journey.schedule.change-time" : featureId === "schedule.action.change-course" ? "journey.schedule.change-course" : featureId === "schedule.action.change-instructor" ? "journey.schedule.change-instructor" : "journey.schedule.move-room";
        failGuideJourney(trackingUserId, journeyId, featureId === "schedule.action.move-room" ? "schedule.move.failed" : "schedule.edit.failed");
      });
      if (guideOp && (guideOp.featureId === "schedule.action.change-time" || guideOp.featureId === "schedule.action.change-course" || guideOp.featureId === "schedule.action.change-instructor")) {
        emitGuideResult({ featureId:guideOp.featureId, ok:false, signal:"schedule.edit.failed", transactionId:guideOp.transactionId });
      }
      // The row moved on under this editor: hand back both versions instead of
      // flattening the refusal into a sentence.
      if (e?.revisionConflict) { setClash({ current: e.current, yours: e.yours }); return; }
      if (e?.code === "slot-taken") { void handleSlotTaken(e, form); return; }
      setError(friendlyError(e));
    } finally {
      setSaving(false);
      if (carriedNotice) setError(carriedNotice);
    }
  };
  /* ── شعبةٌ بطبيعةٍ خاصة: الفحصُ الجافّ ثم الحفظُ الواحد ───────────────────────────────────────────
     الجسمُ نفسُه للاثنين (النطاق، المقرر، الشعبة، الأستاذ، اللقاءات). الفحصُ لا يكتب ويقول التعارضَ قبل الحفظ؛ والحفظُ يمرّ
     من fetchJson فتُسأل مخالفاتُ اللائحة وحجوزُ الطلبات كما في كل حفظٍ من هذه الشاشة، ثم تعود «الشعبة التالية» جاهزة. */
  const specialBody = (meetings: SpecialMeeting[], extra: Record<string, unknown> = {}) => JSON.stringify({
    AdCollegeId: form.AdCollegeId, AdSectionId: form.AdSectionId, AdTermId: form.AdTermId, AdCourseId: form.AdCourseId,
    SCode: form.SCode, AdInstructorId: form.AdInstructorId, meetings, ...(labPicked ? { markLab: true } : {}), ...extra,
  });
  const checkSpecialSection = async (meetings: SpecialMeeting[]): Promise<SpecialCheck> => {
    try {
      const reply: any = await fetchJson("/api/schedules/special-section", { method: "POST", headers: { "Content-Type": "application/json" }, body: specialBody(meetings, { dryRun: true }) });
      return { ok: true, notes: (Array.isArray(reply?.regulation) ? reply.regulation : []).map((issue: any) => String(issue?.text || "")).filter(Boolean) };
    } catch (issue: any) { return { ok: false, error: friendlyError(issue) }; }
  };
  const saveSpecialSection = async (meetings: SpecialMeeting[]) => {
    if (showMobileReadOnlyGate() || refuseInPractice()) return;
    setError(null); setMessage(null); setSaving(true);
    try {
      const saved: any = await withRequestHoldPrompt(overrideRequestHolds => fetchJson("/api/schedules/special-section", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: specialBody(meetings, overrideRequestHolds ? { overrideRequestHolds } : {}),
      }), "الحفظ", form as Partial<FSchedule>);
      const created: FSchedule[] = Array.isArray(saved?.rows) ? saved.rows : [];
      if (!created.length) throw new Error("لم يُحفظ شيء.");
      const name = courseById.get(Number(form.AdCourseId))?.CourseName || "شعبة";
      if (saved?.labMarked) { markCourseLab(Number(form.AdCourseId), true); setLabPick(0); }
      offerUndo(`إضافة ${name} · شعبة ${form.SCode} (نظري + عملي)`, Array.isArray(saved?.undo) ? saved.undo : created.map(row => ({ method: "DELETE" as const, url: `/api/schedules/${row.id}` })));
      clearDraft();
      markChanged(created.find(row => isPracticalRow(row))?.id || created[0].id);
      if (form.AdCollegeId && form.AdCollegeId !== filterCollege) setFilterCollege(form.AdCollegeId);
      if (form.AdSectionId && form.AdSectionId !== filterSection) setFilterSection(form.AdSectionId);
      if (form.AdTermId && form.AdTermId !== filterTerm) setFilterTerm(form.AdTermId);
      const scopeUnchanged = (!form.AdCollegeId || form.AdCollegeId === filterCollege) && (!form.AdSectionId || form.AdSectionId === filterSection) && (!form.AdTermId || form.AdTermId === filterTerm);
      if (scopeUnchanged) setRows(current => [...current.filter(item => !created.some(row => row.id === item.id)), ...created].sort((a, b) => a.id - b.id));
      setMessage(`تم إنشاء الشعبة ${form.SCode} · ${specialShapeSummary(created as any[])} · الشعبة التالية جاهزة`);
      travelSavedCard(`${name} · ${form.SCode}`);
      setSpecialRun(run => run + 1);
      continueCreating(created[0]);
    } catch (issue: any) {
      const fresh = issue?.code === "section-exists" ? /\((\d{3,4})\)\.?\s*$/.exec(String(issue?.message || ""))?.[1] : "";
      if (fresh) setForm(current => ({ ...current, SCode: fresh }));
      setError(friendlyError(issue));
    } finally { setSaving(false); }
  };
  /**
   * Saving the card that was drawn on the grid.
   *
   * It writes through the very same door as the full form — one POST, the same
   * server rules, the same undo entry, the same "this one just changed" ring —
   * so an appointment created in two seconds is in every respect the same
   * record as one created in two minutes. A refusal is said on the card itself
   * and the card stays open, because the fastest fix for a busy hall is the
   * field that is already under the reader's hand.
   */
  const createQuick = async (draft: QuickDraft) => {
    if (showMobileReadOnlyGate()) return;
    if (refuseInPractice()) return;
    if (!quick) return;
    setQuickError(null);
    const scope = quickScope();
    if (!scope.collegeId || !scope.sectionId || !scope.termId) {
      setQuickError("اختر الكلية والقسم والفصل من الشريط أعلى الجدول أولاً.");
      return;
    }
    const payload: any = {
      ...blank(),
      AdCollegeId: scope.collegeId,
      AdSectionId: scope.sectionId,
      AdTermId: scope.termId,
      AdCourseId: draft.courseId,
      SCode: draft.scode.trim(),
      AdInstructorId: draft.instructorId,
      fstarttime: draft.start,
      fendtime: draft.end,
      AdRoomCode: draft.room.trim(),
      AdRoomHall: draft.hall.trim(),
      buildingId: draft.buildingId,
      roomId: draft.roomId,
      locationStatus: draft.locationStatus,
      /* المرفق المرافق كان يسقط هنا فيُرفض حفظ مقرر الاستوديو من البطاقة السريعة. */
      companionRoomId: draft.companionRoomId || "",
      companionRoomLabel: draft.companionRoomLabel || "",
    };
    (draft.days?.length ? draft.days : [quick.day]).forEach(day => { payload[day] = true; });
    setSaving(true);
    try {
      /* حجز طلب أستاذ يُسأل عنه كما في المحرر الكامل (A2). */
      const saved: any = await withRequestHoldPrompt(overrideRequestHolds => fetchJson("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, ...(overrideRequestHolds ? { overrideRequestHolds } : {}) }),
      }), "الإضافة");
      const createdId = Number(saved?.id || 0);
      if (createdId)
        offerUndo(
          `إضافة ${courseById.get(draft.courseId)?.CourseName || "موعد"}`,
          [{ method: "DELETE", url: `/api/schedules/${createdId}` }],
        );
      rememberSave(payload);
      markChanged(createdId || null);
      const savedRow = saved && typeof saved === "object" && createdId ? (saved as FSchedule) : null;
      const scopeUnchanged =
        (!filterCollege || filterCollege === scope.collegeId) &&
        (!filterSection || filterSection === scope.sectionId) &&
        (!filterTerm || filterTerm === scope.termId);
      if (savedRow && scopeUnchanged) {
        setRows(current =>
          (current.some(item => item.id === savedRow.id)
            ? current.map(item => (item.id === savedRow.id ? savedRow : item))
            : [...current, savedRow]
          ).sort((a, b) => a.id - b.id));
      } else {
        // Filed somewhere the board is not currently looking: follow it there.
        if (scope.collegeId !== filterCollege) setFilterCollege(scope.collegeId);
        if (scope.sectionId !== filterSection) setFilterSection(scope.sectionId);
        if (scope.termId !== filterTerm) setFilterTerm(scope.termId);
        if (scopeUnchanged) await loadRows();
      }
      sendEntryMeasure(quickMeter.current?.finish() ?? null);
      quickMeter.current = null;
      setQuick(null);
      setMessage("تم حفظ الموعد");
      const timingNote = historicalTimingNote(payload);
      setPhysicsNotice(timingNote || "");
    } catch (e: any) {
      setQuickError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };
  /* «تفاصيل أكثر»: the same draft, handed to the full editor without losing a
     keystroke — the card is a shortcut through the form, never a smaller one. */
  const expandQuick = (draft: QuickDraft) => {
    if (showMobileReadOnlyGate()) { setQuick(null); return; }
    if (!quick) return;
    const seedDay = quick.day, start = draft.start, end = draft.end;
    setQuick(null);
    openCreate({ day: seedDay, ...(draft.days?.length ? { days: draft.days } : {}), start, end });
    /* بطاقةٌ بلا مقرر: يومها المرسوم لم يُختر نمطاً بعد، فيُكمل حين يُختار المقرر في المحرر الكامل. */
    if (!draft.courseId) daysSeeded.current = true;
    setForm(prev => ({
      ...prev,
      AdCourseId: draft.courseId || prev.AdCourseId,
      SCode: draft.scode.trim() || prev.SCode,
      AdInstructorId: draft.instructorId || prev.AdInstructorId,
      AdRoomCode: draft.room.trim() || prev.AdRoomCode,
      AdRoomHall: draft.hall.trim() || prev.AdRoomHall,
      buildingId: draft.buildingId || prev.buildingId,
      roomId: draft.roomId || prev.roomId,
      locationStatus: draft.locationStatus || prev.locationStatus,
      companionRoomId: draft.companionRoomId || prev.companionRoomId,
      companionRoomLabel: draft.companionRoomLabel || prev.companionRoomLabel,
    }));
    if (draft.courseId) setCourseName(courseById.get(draft.courseId)?.CourseName || "");
    if (draft.lab && draft.courseId) setLabPick(draft.courseId);
    /* مدةٌ اختارها المنسّق بالعجلة في البطاقة السريعة تبقى تجاوزاً متعمَّداً في المحرر الكامل. */
    if (regulationFit(courseById.get(Number(draft.courseId || 0)), draft.days?.length ? draft.days as RegDayKey[] : [seedDay as RegDayKey], start, end) === "off") setTimingOverride(true);
  };
  const remove = async (id: number) => {
    if (showMobileReadOnlyGate()) return;
    if (!canEditSchedule || (termFrozen && !practiceMode) || approvalLock) { setError(approvalLock || (termFrozen ? "الفصل مجمَّد؛ لا يمكن حذف المواعيد." : "ليست لديك صلاحية حذف المواعيد.")); return; }
    if (!(await visualConfirm({
      title: practiceMode ? "حذف من التجربة الآمنة" : "حذف الموعد",
      message: practiceMode ? "سيُحذف هذا الموعد من التجربة الآمنة فقط دون المساس بالجدول الحقيقي." : "سيُحذف هذا الموعد من الجدول الحالي.",
      confirmLabel: practiceMode ? "حذف تجريبي" : "حذف",
      tone: "danger",
      compact: true,
    }))) return;
    if (practiceMode) {
      setRows(current => current.filter(item => item.id !== id));
      forgetMiniWeekRows([id]);
      setMessage("تم الحذف داخل «وضع تجربة» فقط. لم يتغير جدولك الحقيقي.");
      if (guideOperationRef.current?.featureId === "schedule.practice") emitGuideResult({ featureId:"schedule.practice", ok:true, signal:"schedule.practice.changed" });
      else recordFeatureEvent(Number(user?.SystemUserId || 0), "schedule.practice", "completed", { stepCount: 1 });
      return;
    }
    setError(null);
    const before = rows.find((row) => row.id === id);
    // The card leaves the board the moment the choice is confirmed; the network
    // follows behind it, and a refusal puts the card back exactly where it was.
    if (before) setRows(current => current.filter(item => item.id !== id));
    try {
      await deleteScheduleRow(id, (before as any)?.rev);
      if (before) {
        const { id: _id, AdCourseName: _name, ...values } = before as any;
        offerUndo(
          `حذف ${before.AdCourseName || courseById.get(before.AdCourseId)?.CourseName || "موعد"}`,
          [{ method: "POST", url: "/api/schedules", body: values }],
        );
      }
      if (!before) await loadRows({ silent: true });
    } catch (e: any) {
      /* الصفّ لم يعد موجوداً (حذفه زميل): هذا هو المطلوب أصلاً، فيبقى غائباً ويُحدَّث الجدول بصمت. */
      if (e?.status === 404) {
        forgetMiniWeekRows([id]);
        setMessage("هذا الموعد محذوف مسبقاً.");
        void loadRows({ silent: true }).catch(() => undefined);
        return;
      }
      if (before) setRows(current =>
        current.some(item => item.id === id) ? current : [...current, before].sort((a, b) => a.id - b.id));
      setError(friendlyError(e));
    }
  };
  useEffect(() => {
    if (mode !== "schedule" || rowsLoading || rows.length || !filterTerm) { setEmptyElsewhere([]); return; }
    // A coordinator with one department has no "elsewhere" to be told about,
    // so the wider probe is a read that can never show anything — skip it.
    if (!isPowerAdmin && scopes.length <= 1) { setEmptyElsewhere([]); return; }
    const controller = new AbortController();
    (async () => {
      try {
        const query = new URLSearchParams({ termId: String(filterTerm) });
        if (filterCollege) query.set("collegeId", String(filterCollege));
        const response = await fetch(`/api/schedules?${query}`, { signal: controller.signal });
        if (!response.ok) return;
        const wider: FSchedule[] = await response.json();
        const counts = new Map<number, number>();
        wider.forEach(row => counts.set(Number(row.AdSectionId), (counts.get(Number(row.AdSectionId)) || 0) + 1));
        setEmptyElsewhere(
          [...counts.entries()]
            .filter(([id]) => id && id !== filterSection)
            .map(([sectionId, count]) => ({
              sectionId,
              name: sections.find(item => item.AdSectionId === sectionId)?.AdSectionName || `قسم ${sectionId}`,
              count
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 6)
        );
      } catch { /* an aborted probe is the normal case while switching scope */ }
    })();
    return () => controller.abort();
  }, [mode, rowsLoading, rows.length, filterTerm, filterCollege, filterSection, sections]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await loadRows();
    } catch (e: any) {
      setError(friendlyError(e));
    }
  };
  /**
   * The scope applies itself.
   *
   * Choosing a college, a department and a term and then having to press a
   * button was a step with no decision in it — and when the read was slow, the
   * press and the result drifted so far apart that the screen looked broken.
   * The selection is the request now, debounced so dragging through a long list
   * of departments does not fire one read per option.
   */
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady) return;
    if (!filterCollege || !filterTerm) {
      appliedScope.current = "";
      setRows([]);
      return;
    }
    if (appliedScope.current === `${filterCollege}|${filterSection}|${filterTerm}`) return;
    const timer = window.setTimeout(() => {
      setError(null);
      loadWorkspace(filterCollege, filterSection, filterTerm).catch((error: any) => setError(friendlyError(error)));
    }, 90);
    return () => window.clearTimeout(timer);
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm]);
  useEffect(() => {
    if (
      mode !== "copy" ||
      !copyCollege ||
      !copySection ||
      !copyFromTerm ||
      !copyToTerm
    ) {
      setCopyPreview(null);
      return;
    }
    const controller = new AbortController(),
      timer = window.setTimeout(async () => {
        setPreviewing(true);
        try {
          const p = new URLSearchParams({
            collegeId: String(copyCollege),
            sectionId: String(copySection),
            fromTermId: String(copyFromTerm),
            toTermId: String(copyToTerm),
          });
          setCopyPreview(
            await fetchJson(`/api/schedules/copy-preview?${p}`, {
              signal: controller.signal,
            }),
          );
        } catch (e: any) {
          if (e?.name !== "AbortError") {
            setCopyPreview(null);
            setError(friendlyError(e));
          }
        } finally {
          setPreviewing(false);
        }
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, copyCollege, copySection, copyFromTerm, copyToTerm]);
  const copySchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (refuseInPractice()) return;
    setError(null);
    setMessage(null);
    if (!copyCollege || !copySection || !copyFromTerm || !copyToTerm) {
      setError("الرجاء إدخال الحقول المطلوبة بالأحمر");
      return;
    }
    setSaving(true);
    try {
      const data = await fetchJson("/api/schedules/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          AdCollegeId: copyCollege,
          AdSectionId: copySection,
          fromTermId: copyFromTerm,
          toTermId: copyToTerm,
        }),
      });
      setMessage(`تم نسخ ${countOf(data.count ?? 0, AR.record)} بنجاح`);
      setCopyUndoPoint(data.undoVersion || null);
      setCopyPreview(null);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };
  const undoCopy = async () => {
    if (!copyUndoPoint?.id) return;
    if (refuseInPractice()) return;
    if (!(await visualConfirm({
      title: "استرجاع ما قبل النسخ",
      message: "سيتم استرجاع جدول الفصل الوجهة إلى حالته قبل آخر عملية نسخ.",
      confirmLabel: "استرجاع",
      tone: "warning",
    }))) return;
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      const data = await applyWithOverwriteConfirm("restore",
        confirm => fetchJson(`/api/intelligence/versions/${copyUndoPoint.id}/restore`, {
          method: "POST",
          headers: { "x-schedule-confirm": confirm },
        }),
        options => visualConfirm(options));
      if (data === null) return;
      setCopyUndoPoint(null);
      setCopyPreview(null);
      setMessage(`تم التراجع عن آخر عملية نسخ واسترجاع ${countOf(data.count ?? 0, AR.record)}.`);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };
  /**
   * A drop is a move.
   *
   * The previous build answered a drag with a modal that asked the coordinator
   * to approve the thing they had just done with their hand, and building a
   * timetable became a hundred confirmations. So the gesture now means what it
   * looks like: the card lands, the change is written, and the move joins the
   * day's undo log in case the hand was wrong. Nothing is lost by being
   * decisive when the decision is reversible.
   *
   * Refusal is reserved for what genuinely cannot be saved. A real clash — the
   * same instructor or the same hall in the same hour — sends the card home and
   * says which lecture it collided with, by name, in Arabic.
   */
  const describeConflict = (list: any[]) => {
    const lines = list
      .slice(0, 3)
      .map((item: any) => [item?.message, item?.detail].filter(Boolean).join(" — "))
      .filter(Boolean);
    return lines.join(" · ") || "هذا الموضع يسبب تعارضاً فلا يمكن حفظه.";
  };

  /**
   * The warning that arrives before the refusal.
   *
   * The guarantee against two people overwriting each other has not changed and
   * does not live here: the row's revision travels with the write, the server
   * compares it inside the transaction, and a stale one comes back as a
   * conflict. That is correct, and it is also late — it fires after a person
   * has already committed to a change.
   *
   * This says the same thing a second earlier, in words, and then gets out of
   * the way. It never blocks a write, never locks a row, and is never the thing
   * that decides. If presence is wrong — a colleague whose tab froze, a stream
   * that dropped — the worst it can do is mention someone who has already left.
   */
  const warnIfHeldElsewhere = useCallback((ids: number[]) => {
    for (const id of ids) {
      const holder = presence.claimant(id);
      if (!holder) continue;
      setPhysicsNotice(holder.holding
        ? `${holder.name} يحمل هذا الموعد الآن — إن تعارض التعديلان فسيُرفض الأحدث.`
        : `${holder.name} يعدّل هذا الموعد الآن — إن تعارض التعديلان فسيُرفض الأحدث.`);
      return true;
    }
    return false;
  }, [presence]);

  /* ── النقلُ بالسحب يحسب النهاية من النمط (المالك 2026-11-08) ───────────────────────
     بدايةٌ جديدة على أي يوم ← النهايةُ من ساعات المقرّر والنمط والأيام (regulationEnd، الحكمُ الواحد نفسه):
     الطولُ المعتمد يبقى كما هو، وطولٌ قديمٌ خارج المكتبة (75د) يعود إلى النمط بدل أن يُنقل فيمنعه الخادم. */
  const patternedMove = <T extends Partial<FSchedule>,>(candidate: T, before?: Partial<FSchedule>): T => {
    /* نقلُ القاعة وحدها (البداية والأيام كما هي) لا يمسّ الطول: الموعدُ القائم يبقى كما هو (A6). */
    if (before && before.fstarttime === candidate.fstarttime && daysOfRow(before as any).join("+") === daysOfRow(candidate as any).join("+")) return candidate;
    const course = courseById.get(Number(candidate.AdCourseId || 0));
    const span = candidate.fstarttime && candidate.fendtime ? mins(String(candidate.fendtime)) - mins(String(candidate.fstarttime)) : 0;
    const end = candidate.fstarttime ? regulationEnd(course, daysOfRow(candidate as any), String(candidate.fstarttime), span, true) : "";
    return end && end !== candidate.fendtime ? { ...candidate, fendtime: end } : candidate;
  };
  const commitMove = async (request: SchedulePhysicsDropRequest) => {
    if (showMobileReadOnlyGate()) return;
    if (dragBlocked) { if (approvalLock) setPhysicsNotice(approvalLock); else setPhysicsNotice(termFrozen ? "الفصل مجمَّد؛ لا يمكن نقل المواعيد." : "ليست لديك صلاحية تعديل الجدول."); return; }
    const { row, target } = request;
    const day = target.day as DayKey;
    const pickedStart = target.start;
    const chosenStart = await chooseHistoricalDropTime(row, day, pickedStart);
    if (!chosenStart) {
      setPhysicsNotice("");
      return;
    }
    const effectiveTarget = chosenStart === pickedStart ? target : { ...target, start: chosenStart };
    // A whole selection travels together, keeping the shape it already had.
    const party = multiSelect.has(row.id)
      ? rows.filter(item => multiSelect.has(item.id))
      : [row];
    warnIfHeldElsewhere(party.map(item => item.id));
    const shift = mins(effectiveTarget.start) - mins(row.fstarttime);
    const sourceDay = (days.find(d => Boolean(row[d.key]))?.key || day) as DayKey;
    const dayChanged = sourceDay !== day;

    /**
     * Crossing rhythms is a real move, asked out loud.
     *
     * A Sunday-Tuesday-Thursday lecture dropped on Monday is not asking to
     * teach four days — it is asking to live on the other rhythm. When the
     * carried card has several days and the target day is outside them, the
     * whole day-set switches to the target's pattern (1-3-5 ⇄ 2-4), and its
     * duration follows the 50/80-minute family after one confirmation.
     */
    const carriedDays = days.filter(d => Boolean(row[d.key])).map(d => d.key as DayKey);
    const rhythmSwitch = rhythmSwitchForTarget(row, day);
    if (rhythmSwitch) {
      const fromLabels = carriedDays.map(k => days.find(d => d.key === k)?.label).join(" - ");
      const toLabels = rhythmSwitch.map(k => days.find(d => d.key === k)?.label).join(" - ");
      const title = row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "المحاضرة";
      if (!(await visualConfirm({ title: `تحويل نمط «${title}»`, message: `تُدرَّس ${fromLabels}.
نقلها إلى ${days.find(d => d.key === day)?.label} يحوّل أيامها كلها إلى نمط ${toLabels} ويضبط مدة اللقاء تلقائياً حسب اليوم.`, confirmLabel: "تحويل", tone: "warning" }))) {
        setPhysicsNotice("");
        return;
      }
    }

    const moves = party.map(item => {
      const singleDay = days.filter(d => Boolean(item[d.key])).length === 1;
      const start = item.id === row.id ? effectiveTarget.start : timeFromMins(mins(item.fstarttime) + shift);
      const candidate = buildMoveCandidate(item, { day, start });
      // Only the carried card changes day; the rest keep theirs and shift in time.
      if (item.id !== row.id && singleDay && dayChanged) {
        days.forEach(d => { (candidate as any)[d.key] = Boolean(item[d.key]); });
      }
      // The carried multi-day card takes the whole target rhythm.
      if (item.id === row.id && rhythmSwitch) {
        days.forEach(d => { (candidate as any)[d.key] = rhythmSwitch.includes(d.key as DayKey); });
        const originalDuration = Math.max(0, mins(item.fendtime) - mins(item.fstarttime));
        if (originalDuration <= 100) {
          candidate.fendtime = timeFromMins(Math.min(SCHEDULE_DAY_LAST_MINUTE, mins(candidate.fstarttime) + expectedMinutesForDay(day as RegDayKey)));
        }
      }
      return { before: item, after: patternedMove(candidate, item) };
    });
    const moveTimingNotes = [...new Set(
      moves.map(move => historicalTimingNote(move.after)).filter((note): note is string => Boolean(note)),
    )];
    const leadAfter = moves.find(move => move.before.id === row.id)?.after || moves[0]?.after || row;
    const motionSignature = {
      before: `${arabicDays(row) || "بلا يوم"} · ${formatScheduleTimeRange(row.fstarttime, row.fendtime)}`,
      after: `${arabicDays(leadAfter) || (days.find(d => d.key === day)?.label || day)} · ${formatScheduleTimeRange(leadAfter.fstarttime, leadAfter.fendtime)}`,
      place: [leadAfter.AdRoomCode, leadAfter.AdRoomHall].filter(Boolean).join("/") || "بلا قاعة",
      partyCount: party.length,
    };

    // Anything that would land outside the day is not a move, it is a mistake.
    const outside = moves.find(m => mins(m.after.fstarttime) < gridWindow.start || mins(m.after.fendtime) > gridWindow.end);
    if (outside) {
      setPhysicsNotice("");
      setError("هذا الموضع يخرج عن ساعات اليوم؛ لم يتغير شيء.");
      return;
    }

    if (practiceMode) {
      const patched = new Map(moves.map(move => [move.before.id, move.after]));
      setRows(current => current.map(item => patched.get(item.id) || item));
      markChanged(row.id);
      leaveMoveTraces(moves);
      setPhysicsNotice("وضع تجربة · النقل محلي ومؤقت");
      setMessage("نجحت التجربة. لم يتغير جدولك الحقيقي.");
      if (guideOperationRef.current?.featureId === "schedule.practice") emitGuideResult({ featureId:"schedule.practice", ok:true, signal:"schedule.practice.changed" });
      else recordFeatureEvent(Number(user?.SystemUserId || 0), "schedule.practice", "completed", { stepCount: 1 });
      return;
    }

    const moveStartedAt = Date.now();
    const guideMoveActive = guideOperationRef.current?.featureId === "schedule.action.move-room";
    const guideUserId = Number(user?.SystemUserId || 0);
    recordFeatureEvent(guideUserId, "schedule.action.move-room", "attempt");
    recordFeatureEvent(guideUserId, "schedule.action.move-room", "started");
    if (!guideMoveActive) {
      ensureGuideJourney(guideUserId, "journey.schedule.move-room");
      advanceGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.row.selected");
      if (viewMode === "rooms") advanceGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.view.rooms.active");
      advanceGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.move.destination.selected");
      advanceGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.move.verified");
    }
    setSaving(true);
    setError(null);
    markPendingWrites(moves.map(move => move.before.id), true);
    try {
      /**
       * One atomic request instead of "check, then N separate PUTs".
       *
       * The old shape had two windows for disaster: the check could pass while
       * another user was writing, and a dropped connection mid-loop left the
       * party half-moved. Now the server re-checks every candidate itself —
       * treating the travelling party as already moved, so a sibling about to
       * vacate its slot is not a clash — and commits the whole party in one
       * batch. Either every card lands or none do; a refusal arrives as plain
       * words and the grid snaps back to exactly what the server holds.
       */
      const moveFields = (after: FSchedule) => ({
        fsunday: Boolean((after as any).fsunday),
        fmonday: Boolean((after as any).fmonday),
        ftuesday: Boolean((after as any).ftuesday),
        fwednesday: Boolean((after as any).fwednesday),
        fthursday: Boolean((after as any).fthursday),
        fstarttime: after.fstarttime,
        fendtime: after.fendtime,
      });
      // The grid answers immediately; the network catches up behind it.
      const patched = new Map(moves.map(m => [m.before.id, m.after]));
      setRows(current => current.map(item => patched.get(item.id) || item));

      // Optimistic feedback — the "just moved" ring and the undo pill appear the
      // instant the card lands, not after the network answers. On a slow campus
      // link the old order left the moved card looking untouched for a long
      // moment and its undo icon arriving late (Note 8/15). Everything here is
      // rolled back below if the server refuses the move.
      markChanged(row.id);
      leaveMoveTraces(moves);
      setPhysicsNotice(moveTimingNotes.join(" · "));

      // Cleanup (Post-Move): Remove large status cards/banners at the top of the screen
      // (Decision Cards/Timing Notes inside the editor) after a move operation
      // to reduce visual pollution.
      if (editor !== "index") {
        setDecisionEditQueue(null);
        back();
      }

      const label = days.find(d => d.key === day)?.label || "";
      const movedIds = moves.map(m => m.before.id);
      const undoId = offerUndo(
        moves.length > 1
          ? `نُقل ${countOf(moves.length, AR.appointment)} إلى ${label} ${scheduleClockForDisplay(effectiveTarget.start)}`
          : `نُقل ${row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "الموعد"} إلى ${label} ${scheduleClockForDisplay(effectiveTarget.start)}`,
        moves.map(move => restoreStep(move.before)),
      );
      stampDecisionFingerprint({
        summary: request.decision?.summary || (moves.length > 1 ? `نقل جماعي إلى ${label} ${scheduleClockForDisplay(effectiveTarget.start)}` : `نقل إلى ${label} ${scheduleClockForDisplay(effectiveTarget.start)}`),
        before: motionSignature.before,
        after: motionSignature.after,
        place: motionSignature.place,
        quality: request.decision?.quality || "good",
        count: motionSignature.partyCount,
        when: Date.now(),
      });
      let undoTimer: number | undefined;
      if (undoId) {
        /* The moved cards wear their own undo for a minute. */
        setRecentMoves(current => {
          const next = { ...current };
          movedIds.forEach(id => { next[id] = undoId; });
          return next;
        });
        undoTimer = window.setTimeout(() => {
          setRecentMoves(current => {
            const next = { ...current };
            movedIds.forEach(id => { if (next[id] === undoId) delete next[id]; });
            return next;
          });
        }, 60_000);
      }

      try {
        const outcome = await fetchJson("/api/schedules/move-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            strict: strictNoConflict,
            moves: moves.map(move => ({ id: move.before.id, fields: moveFields(move.after), rev: move.before.rev })),
          }),
        });
        // The confirmation already carries the written rows — settle them in
        // place instead of re-reading the whole scope after every drag.
        if (outcome?.queuedOffline) {
          setPhysicsNotice([moveTimingNotes.join(" · "), "حُفظ النقل محلياً · بانتظار المزامنة"].filter(Boolean).join(" · "));
        } else if (Array.isArray(outcome?.rows) && outcome.rows.length) {
          const confirmed = new Map<number, FSchedule>(outcome.rows.map((item: FSchedule) => [item.id, item]));
          setRows(current => current.map(item => confirmed.get(item.id) || item));
        }
        const guideOp = guideOperationRef.current;
        if (guideOp?.featureId === "schedule.action.move-room") {
          emitGuideResult({
            featureId:"schedule.action.move-room",
            ok:true,
            signal:"schedule.move.completed",
            transactionId:guideOp.transactionId,
            rollbackCommand:undoId ? { scope:"schedule", type:"undoById", value:undoId } : undefined,
            label:moves.length > 1 ? "نقل جماعي" : "نقل المقرر",
            stepCount:5,
          });
        } else {
          recordFeatureEvent(guideUserId, "schedule.action.move-room", "completed", { durationMs:Date.now()-moveStartedAt, stepCount:5, retries:0 });
          if (!guideMoveActive) {
            advanceGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.move.completed");
            completeGuideJourney(guideUserId, "journey.schedule.move-room");
          }
        }
      } catch (refusal) {
        // Nothing was written — put the grid back, and take back the optimistic
        // marker and undo so a refused move leaves no trace of having happened.
        const restore = new Map(moves.map(m => [m.before.id, m.before]));
        setRows(current => current.map(item => restore.get(item.id) || item));
        setJustChangedId(current => (current === Number(row.id) ? null : current));
        setMoveTraces([]);
        if (undoId) {
          if (undoTimer !== undefined) window.clearTimeout(undoTimer);
          setRecentMoves(current => {
            const next = { ...current };
            movedIds.forEach(id => { if (next[id] === undoId) delete next[id]; });
            return next;
          });
          revokeUndo(undoId);
        }
        setPhysicsNotice("");
        throw refusal;
      }
    } catch (e: any) {
      const guideOp = guideOperationRef.current;
      if (guideOp?.featureId === "schedule.action.move-room") emitGuideResult({ featureId:"schedule.action.move-room", ok:false, signal:"schedule.move.failed", transactionId:guideOp.transactionId });
      else {
        recordFeatureEvent(guideUserId, "schedule.action.move-room", "failed", { durationMs:Date.now()-moveStartedAt, stepCount:5, retries:Math.max(0,guideFailureTimesRef.current.length) });
        if (!guideMoveActive) failGuideJourney(guideUserId, "journey.schedule.move-room", "schedule.move.failed");
      }
      telemetryGuide("journey|schedule.action.move-room|5|commit|failed");
      // A refusal to overwrite is a decision to hand back, not a message to show.
      if (e?.revisionConflict) setClash({ current: e.current, yours: null });
      else {
        if (e?.code === "slot-taken") setError(slotTakenWords(e));
        else if (!presentMoveRefusal(e, Number(row?.id || 0), placementFieldKey(day, chosenStart, undefined))) setError(friendlyError(e));
        /*
         * A refusal that only says "no" leaves the reader exactly where they
         * were, holding the same card and the same problem. The engine that
         * can answer "then where?" already exists, so a blocked drop asks it
         * immediately and offers the chain — the refusal and its way out arrive
         * together rather than one of them never arriving at all.
         */
        window.setTimeout(() => {
          try {
            const chain = findRepairChain(row, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
            if (chain) { setRepairReason("تعذّر هذا الموضع — إليك أقرب بديل"); setRepair(chain); }
          } catch { /* a suggestion is a courtesy; never a second failure */ }
        }, 0);
      }
      void loadRows({ silent: true });
    } finally {
      markPendingWrites(moves.map(move => move.before.id), false);
      setSaving(false);
    }
  };

  /**
   * The matrix's move: same day, new hour and-or new room.
   *
   * Deliberately the same shape as commitMove — conflict gate first (strict
   * mode makes every conflict a wall), optimistic grid, one PUT per row, an
   * undo entry, and the moved card wearing its own way back for a minute.
   */
  const commitRoomMove = async (row: FSchedule, day: DayKey, start: string, building: string, hall: string) => {
    if (showMobileReadOnlyGate()) return;
    if (dragBlocked) { setPhysicsNotice(approvalLock || (termFrozen ? "الفصل مجمَّد؛ لا يمكن نقل المواعيد." : "ليست لديك صلاحية تعديل الجدول.")); return; }
    start = await chooseHistoricalDropTime(row, day, start);
    if (!start) {
      setPhysicsNotice("");
      return;
    }
    const rhythmSwitch = rhythmSwitchForTarget(row, day);
    if (rhythmSwitch) {
      const carriedDays = days.filter(item => Boolean((row as any)[item.key])).map(item => item.key as DayKey);
      const fromLabels = carriedDays.map(key => days.find(item => item.key === key)?.label).join(" - ");
      const toLabels = rhythmSwitch.map(key => days.find(item => item.key === key)?.label).join(" - ");
      const title = row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "المحاضرة";
      if (!(await visualConfirm({
        title: `تحويل نمط «${title}»`,
        message: `تُدرَّس ${fromLabels}.
نقلها إلى ${days.find(item => item.key === day)?.label} يحوّل أيامها كلها إلى نمط ${toLabels} ويضبط مدة اللقاء تلقائياً حسب اليوم.`,
        confirmLabel: "تحويل",
        tone: "warning",
      }))) {
        setPhysicsNotice("");
        return;
      }
    }
    const target: SchedulePhysicsTarget = {
      day, start,
      label: days.find(item => item.key === day)?.label || "",
      room: { code: building, hall },
    };
    const after = patternedMove(buildPhysicsTargetCandidate(row, target), row);
    /* ── القاعة الهدف بهويتها، لا باسمها وحده ──────────────────────────────
       الصفّ الموثّق يحمل معرّف قاعته القديمة، فإن أُرسل الاسم الجديد وحده
       عاد الخادم فحسم المكان من المعرّف القديم. فتُرسل هوية القاعة الهدف كما
       يعرفها صفٌّ موثّقٌ فيها على اللوحة، أو تُفرَّغ صراحةً ليحسمها الخادم من
       الاسم. */
    const targetHallKey = roomIdentity(after.AdRoomCode, after.AdRoomHall).key;
    const hallChanged = roomIdentity(row.AdRoomCode, row.AdRoomHall).key !== targetHallKey;
    const knownTargetHall = hallChanged
      ? rows.find(item => item.roomId && item.locationStatus === "VERIFIED" && roomIdentity(item.AdRoomCode, item.AdRoomHall).key === targetHallKey)
      : undefined;
    const targetLocation: Record<string, unknown> = !hallChanged ? {}
      : knownTargetHall
        ? { buildingId: knownTargetHall.buildingId, roomId: knownTargetHall.roomId, locationStatus: "VERIFIED" }
        : { buildingId: null, roomId: null, locationStatus: null };
    if (knownTargetHall) Object.assign(after, { buildingId: knownTargetHall.buildingId, roomId: knownTargetHall.roomId, locationStatus: "VERIFIED" });
    const unchanged =
      row.fstarttime === after.fstarttime && row.fendtime === after.fendtime &&
      roomIdentity(row.AdRoomCode, row.AdRoomHall).key === roomIdentity(after.AdRoomCode, after.AdRoomHall).key &&
      days.every(item => Boolean((row as any)[item.key]) === Boolean((after as any)[item.key]));
    if (unchanged) return;
    warnIfHeldElsewhere([row.id]);
    const dayPatternChanged = days.some(item => Boolean((row as any)[item.key]) !== Boolean((after as any)[item.key]));
    const roomMoveTimingNote = (row.fstarttime !== after.fstarttime || dayPatternChanged) ? historicalTimingNote(after) : null;
    if (practiceModeRef.current) {
      // التجربة تنقل في النسخة المؤقتة وحدها، كما يفعل السحب في الأسبوع.
      setRows(current => current.map(item => (item.id === row.id ? after : item)));
      markChanged(row.id);
      leaveMoveTraces([{ before: row, after }]);
      setPhysicsNotice("وضع تجربة · النقل محلي ومؤقت");
      setMessage("نجحت التجربة. لم يتغير جدولك الحقيقي.");
      return;
    }
    setSaving(true);
    setError(null);
    markPendingWrites([row.id], true);
    try {
      /* Same atomic door the week drag uses: server-side re-check + one write. */
      setRows(current => current.map(item => (item.id === row.id ? after : item)));

      // Optimistic feedback first — marker and undo pill land with the card, not
      // after the network answers, and are rolled back on refusal (Note 8/15).
      markChanged(row.id);
      // A room move is a move: it earns the same pair of marks as a week drag —
      // the brass halo where the lecture landed, and the dashed echo where it
      // used to be. Carrying a lecture from F6 to F7 said nothing at all before
      // this line; now it reads exactly like every other move in the program.
      leaveMoveTraces([{ before: row, after }]);
      setPhysicsNotice(roomMoveTimingNote || "");
      const place = [building, hall].filter(Boolean).join("/") || "بلا قاعة";
      const undoId = offerUndo(
        `نُقل ${row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "الموعد"} إلى ${place} ${start}`,
        [restoreStep(row)],
      );
      stampDecisionFingerprint({
        summary: `نقل داخل المباني والقاعات إلى ${place} ${start}`,
        before: `${arabicDays(row) || "بلا يوم"} · ${formatScheduleTimeRange(row.fstarttime, row.fendtime)}`,
        after: `${arabicDays(after) || (days.find(d => d.key === day)?.label || day)} · ${formatScheduleTimeRange(after.fstarttime, after.fendtime)}`,
        place,
        quality: "good",
        count: 1,
        when: Date.now(),
      });
      let undoTimer: number | undefined;
      if (undoId) {
        setRecentMoves(current => ({ ...current, [row.id]: undoId }));
        undoTimer = window.setTimeout(() => {
          setRecentMoves(current => {
            if (current[row.id] !== undoId) return current;
            const next = { ...current };
            delete next[row.id];
            return next;
          });
        }, 60_000);
      }

      try {
        const outcome = await fetchJson("/api/schedules/move-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            strict: strictNoConflict,
            moves: [{
              id: row.id,
              rev: row.rev,
              fields: {
                fsunday: Boolean((after as any).fsunday),
                fmonday: Boolean((after as any).fmonday),
                ftuesday: Boolean((after as any).ftuesday),
                fwednesday: Boolean((after as any).fwednesday),
                fthursday: Boolean((after as any).fthursday),
                fstarttime: after.fstarttime,
                fendtime: after.fendtime,
                AdRoomCode: after.AdRoomCode,
                AdRoomHall: after.AdRoomHall,
                ...targetLocation,
              },
            }],
          }),
        });
        // Settle the server's own row in place — no follow-up read.
        if (Array.isArray(outcome?.rows) && outcome.rows.length) {
          const confirmed = new Map<number, FSchedule>(outcome.rows.map((item: FSchedule) => [item.id, item]));
          setRows(current => current.map(item => confirmed.get(item.id) || item));
        }
      } catch (refusal) {
        setRows(current => current.map(item => (item.id === row.id ? row : item)));
        setJustChangedId(current => (current === Number(row.id) ? null : current));
        if (roomMoveTimingNote) setPhysicsNotice("");
        if (undoId) {
          if (undoTimer !== undefined) window.clearTimeout(undoTimer);
          setRecentMoves(current => {
            if (current[row.id] !== undoId) return current;
            const next = { ...current };
            delete next[row.id];
            return next;
          });
          revokeUndo(undoId);
        }
        // The source echo is optimistic just like the moved card. A refused
        // room drop must erase it too, otherwise the board claims a journey
        // that never happened.
        setMoveTraces([]);
        throw refusal;
      }
    } catch (e: any) {
      // A refusal to overwrite is a decision to hand back, not a message to show.
      if (e?.revisionConflict) setClash({ current: e.current, yours: null });
      else {
        if (e?.code === "slot-taken") setError(slotTakenWords(e));
        else if (!presentMoveRefusal(e, Number(row?.id || 0), placementFieldKey(day, start, physicsRoomKey({ code: building, hall })))) setError(friendlyError(e));
        /*
         * A refusal that only says "no" leaves the reader exactly where they
         * were, holding the same card and the same problem. The engine that
         * can answer "then where?" already exists, so a blocked drop asks it
         * immediately and offers the chain — the refusal and its way out arrive
         * together rather than one of them never arriving at all.
         */
        window.setTimeout(() => {
          try {
            const chain = findRepairChain(row, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
            if (chain) { setRepairReason("تعذّر هذا الموضع — إليك أقرب بديل"); setRepair(chain); }
          } catch { /* a suggestion is a courtesy; never a second failure */ }
        }, 0);
      }
      void loadRows({ silent: true });
    } finally {
      markPendingWrites([row.id], false);
      setSaving(false);
    }
  };

  /**
   * «نبض القاعات»: نقل شعبةٍ أو خطة يومٍ كاملة إلى قاعاتٍ أخرى.
   *
   * ليس باباً جديداً للكتابة: هو باب النقل نفسه (/api/schedules/move-batch) الذي
   * يستعمله السحب في الأسبوع والقاعات — يعيد الخادم فحص كل نقلة، ويعامل الشعب
   * المنقولة معاً كأنها انتقلت (فالسلسلة «تُفرغ قاعة ثم تملؤها» تمرّ)، ويكتبها
   * دفعةً واحدة أو يرفضها كلها. ويُقدَّم التراجع كأي نقل.
   */
  const commitHallPulseMoves = async (moves: HallPulseMove[]): Promise<boolean> => {
    if (!moves.length) return false;
    if (dragBlocked) { setError(approvalLock || (termFrozen ? "الفصل مجمَّد؛ لا يمكن نقل المواعيد." : "ليست لديك صلاحية تعديل الجدول.")); return false; }
    const pairs = moves.map(move => {
      const before = rows.find(item => Number(item.id) === Number(move.sessionId));
      if (!before) return null;
      const location = move.roomId
        ? { roomId: move.roomId, buildingId: move.buildingId, locationStatus: "VERIFIED" as const }
        : { roomId: undefined, buildingId: undefined, locationStatus: undefined };
      return { before, after: { ...before, AdRoomCode: move.building, AdRoomHall: move.hall, ...location } as FSchedule, move };
    }).filter((pair): pair is { before: FSchedule; after: FSchedule; move: HallPulseMove } => Boolean(pair));
    if (pairs.length !== moves.length) { setError("تغيّر الجدول أثناء العرض؛ لم يُنقل شيء. أعد المحاولة."); return false; }
    const patched = new Map(pairs.map(pair => [pair.before.id, pair.after]));
    const originals = new Map(pairs.map(pair => [pair.before.id, pair.before]));
    if (practiceModeRef.current) {
      setRows(current => current.map(item => patched.get(item.id) || item));
      markChanged(pairs[0].before.id);
      leaveMoveTraces(pairs);
      setPhysicsNotice("وضع تجربة · النقل محلي ومؤقت");
      setMessage("نجحت التجربة. لم يتغير جدولك الحقيقي.");
      return true;
    }
    const ids = pairs.map(pair => pair.before.id);
    setSaving(true);
    setError(null);
    markPendingWrites(ids, true);
    setRows(current => current.map(item => patched.get(item.id) || item));
    try {
      const outcome = await fetchJson("/api/schedules/move-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strict: strictNoConflict,
          moves: pairs.map(({ before, move }) => ({
            id: before.id,
            rev: before.rev,
            fields: {
              AdRoomCode: move.building,
              AdRoomHall: move.hall,
              ...(move.roomId
                ? { buildingId: move.buildingId || null, roomId: move.roomId, locationStatus: "VERIFIED" }
                : { buildingId: null, roomId: null, locationStatus: null }),
            },
          })),
        }),
      });
      if (Array.isArray(outcome?.rows) && outcome.rows.length) {
        const confirmed = new Map<number, FSchedule>(outcome.rows.map((item: FSchedule) => [item.id, item]));
        setRows(current => current.map(item => confirmed.get(item.id) || item));
      }
      markChanged(ids[0]);
      leaveMoveTraces(pairs);
      offerUndo(pairs.length === 1
        ? `نُقل ${pairs[0].before.AdCourseName || "الموعد"} إلى ${[pairs[0].move.building, pairs[0].move.hall].filter(Boolean).join("/")}`
        : `نُقلت ${countOf(pairs.length, AR.section)} إلى قاعات أنسب`, pairs.map(pair => restoreStep(pair.before)));
      setMessage(pairs.length === 1 ? "حُفظ النقل." : `حُفظ نقلُ ${countOf(pairs.length, AR.section)} دفعةً واحدة.`);
      return true;
    } catch (e: any) {
      setRows(current => current.map(item => originals.get(item.id) || item));
      if (e?.revisionConflict) setClash({ current: e.current, yours: null });
      else setError(e?.code === "slot-taken" ? slotTakenWords(e) : friendlyError(e));
      void loadRows({ silent: true });
      return false;
    } finally {
      markPendingWrites(ids, false);
      setSaving(false);
    }
  };
  /* «في البصمة»: من لوحة القاعة إلى حلقتها في بصمة القسم. البصمة لأصحاب جدول القسم
     وهم أصحاب هذه الشاشة نفسها، فلا يصل إليها هنا من لا يراها. */
  const openFingerprintAt = useCallback((hall: string) => {
    if (!filterCollege || !filterSection || !filterTerm) return;
    openInApp(fingerprintFocusHref({ collegeId: Number(filterCollege), sectionId: Number(filterSection), termId: Number(filterTerm) }, hall));
  }, [filterCollege, filterSection, filterTerm]);
  const pulseInstructorName = useCallback((id: number) => instructorById.get(id)?.AdInstructorName || "", [instructorById]);

  const undoPhysicsDecision = async () => {
    if (showMobileReadOnlyGate()) return;
    if (refuseInPractice()) return;
    if (!isPowerAdmin || !undoPoint) return;
    if (
      !(await visualConfirm({
        title: undoPoint.decisionLabel || "استرجاع قرار النقل",
        message: "سيحفظ النظام نقطة أمان جديدة قبل التراجع.",
        confirmLabel: "استرجاع",
        tone: "warning",
      }))
    )
      return;
    try {
      setSaving(true);
      const d = await applyWithOverwriteConfirm("decision-undo",
        confirm => fetchJson(
          `/api/intelligence/safety-net/${undoPoint.id}/undo`,
          { method: "POST", headers: { "x-schedule-confirm": confirm } },
        ),
        options => visualConfirm(options));
      if (d === null) return;
      setUndoPoint(null);
      setPhysicsNotice("");
      setMessage(d.message || "تم استرجاع القرار السابق.");
      await loadRows();
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };
  const weekRows = displayRows;
  /**
   * The minute the grid believes it is.
   *
   * A wall clock rather than a timer: the first tick is aligned to the next
   * minute boundary, so the marker moves when the minute actually changes
   * instead of at some random fraction of a minute after the page opened.
   */
  const [nowMinutes, setNowMinutes] = useState(() => {
    const at = new Date();
    return at.getHours() * 60 + at.getMinutes();
  });
  useEffect(() => {
    let interval: number | undefined;
    const read = () => {
      const at = new Date();
      setNowMinutes(at.getHours() * 60 + at.getMinutes());
    };
    const at = new Date();
    const toNextMinute = (60 - at.getSeconds()) * 1000 - at.getMilliseconds();
    const timeout = window.setTimeout(() => {
      read();
      interval = window.setInterval(read, 60_000);
    }, toNextMinute);
    return () => {
      window.clearTimeout(timeout);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, []);
  /**
   * ── «الآن» على الأسبوع ──────────────────────────────────────────────────
   *
   * The rooms matrix has had a now-marker for a while; the week board — the
   * screen people actually live in — has never had one. Opening it between two
   * lectures told you everything about the week and nothing about the minute.
   *
   * Two conditions gate it, and both matter. It is drawn **only in today's
   * column**, because in a weekly grid the other four days are not happening —
   * a rule stretched across all five would say something false about Tuesday.
   * And it is drawn **only while the term on screen is the operational current term**,
   * because a line labelled «الآن» over a schedule from 2019 is worse than no
   * line at all. The same explicit close-state rule drives this screen, My Card,
   * and the server so a future planning term cannot steal the marker.
   */
  /** A finished term keeps its schedule, but loses the tools that only make
   *  sense while teaching is still ahead. */
  const termIsRunning = useMemo(
    () => Number(filterTerm) > 0 && Number(filterTerm) === currentTermId(terms as any[]),
    [terms, filterTerm],
  );
  const selectedTermClosed = useMemo(
    () => !termIsRunning && isTermClosed(terms.find(term => term.AdTermId === filterTerm), terms),
    [terms, filterTerm, termIsRunning],
  );

  /* ── الفصلُ المُجمَّد ────────────────────────────────────────────────────
   *
   * غيرُ «المنتهي» أعلاه. ذاك مشتقٌّ ولو لم يُعلنه أحد — كلُّ فصلٍ ليس الأحدثَ
   * منتهٍ عنده — وهو صالحٌ لإخفاء أدواتٍ لا معنى لها في الماضي.
   *
   * وهذا هو العلَمُ الصريحُ وحدَه: ما ضغط عليه المنسّقُ بيده في شاشة الفصول.
   * وهو الذي يمنع الكتابةَ في الخادم، فيقرؤه هنا بالقاعدة نفسِها — وإلا قال
   * الشريطُ «مجمَّد» عن فصلٍ يُقبل فيه الحفظ، أو سكت عن فصلٍ يُردّ فيه. */
  const termFrozen = useMemo(() => {
    const term = terms.find(row => Number(row.AdTermId) === Number(filterTerm));
    /* وبالقاعدة التي يحرس بها الخادمُ نفسُه: صفةٌ مكتوبة، لا صفةٌ يُسقط
       إليها الغياب. */
    return term?.AdTermClosed === true && !committeeEligible;
  }, [terms, filterTerm, committeeEligible]);

  /**
   * Whether the live "now" line belongs on this board.
   *
   * The end matters and the start does not. A clock on a term that finished in
   * 2019 is a false statement, so an ended term never gets one — that is the
   * whole point. But a term whose default start has not quite arrived is still
   * the term being taught: teaching commonly begins a few days either side of
   * the usual date, and hiding the line for that week would be wrong in the
   * ordinary case to be right in none.
   *
   * The window arithmetic itself moved to utils/termSequence, which is where
   * the rest of the product asks the same question.
   */
  /**
   * Which column, if any, is today.
   *
   * Friday and Saturday are not taught, so they return null — which is how the
   * marker takes the weekend off rather than parking itself on Thursday.
   * Recomputed each minute so the column hands over at midnight.
   */
  const todayKey = useMemo<DayKey | null>(() => {
    const byWeekday: Record<number, DayKey> = {
      0: "fsunday", 1: "fmonday", 2: "ftuesday", 3: "fwednesday", 4: "fthursday",
    };
    return byWeekday[new Date().getDay()] ?? null;
  }, [nowMinutes]);
  /**
   * The two appointments the hour cares about: the one under way and the one
   * after it.
   *
   * The list is the section's whole week in one column, not a day in order, so
   * a "now" rule drawn across it would divide nothing. What a reader actually
   * asks on opening the page is narrower — what is running, and what is next —
   * and that is answerable without disturbing the order at all: at most two
   * cards out of several hundred carry a mark, and on a weekend, none do.
   */
  // كخط «الآن» في الأسبوع: الوسمان للفصل الجاري وحده، لا لفصلٍ مضى أو لم يبدأ.
  const liveNow = useMemo(
    () => pickLive(filteredRows as any, termIsRunning ? todayKey : null, nowMinutes),
    [filteredRows, termIsRunning, todayKey, nowMinutes],
  );
  /**
   * How heavily each day is actually taught, as a share of the heaviest day.
   *
   * A count answers "how many" and stops there — six lectures spread across a
   * morning and six stacked into ninety minutes are the same number and not
   * remotely the same day. Taught minutes say which is which, so the strip can
   * show the pressure before the day is opened.
   */
  const dayLoad = useMemo(() => computeDayLoad(weekRows as any), [weekRows]);
  /**
   * ── الشبكة تتّسع لما فيها ───────────────────────────────────────────────
   *
   * This was fixed at 08:00–20:00. A lecture outside that window was not
   * filtered out — it was POSITIONED outside the grid and then clipped away by
   * the surface's own `overflow`, so it existed, it counted in every total, it
   * blocked its hall, and it was invisible. A coordinator looking for it would
   * search the week and conclude it had been deleted.
   *
   * The teaching day is still 08:00–20:00 and every rule that guards it is
   * unchanged: a lecture cannot be CREATED outside it. But a schedule imported
   * from a decade of legacy data can already contain one, and a grid that
   * silently hides a row it is displaying the totals for is lying.
   *
   * So the window is the union of the teaching day and whatever the data
   * actually holds, snapped outward to whole slots. In the ordinary case that
   * is exactly 08:00–20:00 and nothing changes; in the case that was broken,
   * the missing cards appear.
   */
  const gridWindow = useMemo(() => {
    const bounds=scheduleDayWindowMinutes(sections.find(section=>Number(section.AdSectionId)===Number(filterSection)));
    let start = bounds.start, end = bounds.end;
    for (const row of weekRows as FSchedule[]) {
      const from = mins(row.fstarttime), to = mins(row.fendtime);
      if (Number.isFinite(from) && from < start) start = from;
      if (Number.isFinite(to) && to > end) end = to;
    }
    const snapDown = (value: number) => Math.floor(value / SCHEDULE_SLOT_MINUTES) * SCHEDULE_SLOT_MINUTES;
    const snapUp = (value: number) => Math.ceil(value / SCHEDULE_SLOT_MINUTES) * SCHEDULE_SLOT_MINUTES;
    return { start: Math.max(0, snapDown(start)), end: Math.min(24 * 60, snapUp(end)) };
  }, [weekRows,sections,filterSection]);
  /** Where the line sits inside a day column, in pixels from its top. */
  const nowOffset = useMemo(() => {
    if (!todayKey || !termIsRunning) return null;
    if (nowMinutes < gridWindow.start || nowMinutes > gridWindow.end) return null;
    return ((nowMinutes - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H;
  }, [todayKey, termIsRunning, nowMinutes, gridWindow]);

  /**
   * The rooms matrix, computed once per change of data — not once per render.
   *
   * This screen used to build its room map, sort it through the Arabic
   * collator, and then RE-FILTER every appointment once per room row, all
   * inside the render body. Ten rooms against a hundred appointments meant a
   * thousand comparisons plus a full Intl sort — and it ran again on every
   * hover, because hovering a card sets peek state. That is the whole reason
   * the most beautiful screen was the slowest one.
   *
   * Now the day's rows are indexed into a room→rows map in one pass, the sort
   * happens once, and a hover re-renders without recomputing anything.
   */
  const roomsMatrix = useMemo(() => {
    const displayDays = matrixDay === "week"
      ? days
      : days.filter(day => day.key === matrixDay);
    const roomsSeen = new Map<string, {
      key: string;
      building: string;
      hall: string;
      roomCode: string;
      roomHall: string;
      buildingKey: string;
      hallKey: string;
      label: string;
    }>();
    displayRows.forEach(row => {
      const room = roomIdentity(row.AdRoomCode, row.AdRoomHall);
      if (!room.buildingKey && !room.hallKey) return;
      if (!roomsSeen.has(room.key)) {
        roomsSeen.set(room.key, {
          key: room.key,
          building: room.building,
          hall: room.hall,
          roomCode: String(row.AdRoomCode ?? "").trim(),
          roomHall: String(row.AdRoomHall ?? "").trim(),
          buildingKey: room.buildingKey,
          hallKey: room.hallKey,
          label: room.label,
        });
      }
    });
    const allRooms = [...roomsSeen.values()].sort(byRoomIdentity);
    const buildingCounts = new Map<string, number>();
    allRooms.forEach(room => buildingCounts.set(room.buildingKey, (buildingCounts.get(room.buildingKey) || 0) + 1));
    const allBuildings = [...new Map(allRooms
      .filter(room => room.buildingKey)
      .map(room => [room.buildingKey, { key: room.buildingKey, label: room.building, count: buildingCounts.get(room.buildingKey) || 0 }] as const)
    ).values()].sort((a, b) => byRoomPart(a.label, b.label));
    // One pass builds every room/day bucket. The full-week view therefore
    // costs one O(rows × five-days) index, not five complete room renders.
    const byDayRoom = new Map<string, FSchedule[]>();
    const noRoomByDay = new Map<DayKey, FSchedule[]>();
    const roomCounts = new Map<string, number>();
    displayRows.forEach(row => {
      if (!row.fstarttime || !row.fendtime || mins(row.fendtime) <= mins(row.fstarttime)) return;
      const room = roomIdentity(row.AdRoomCode, row.AdRoomHall);
      days.forEach(day => {
        if (!Boolean((row as any)[day.key])) return;
        if (!room.buildingKey && !room.hallKey) {
          const homeless = noRoomByDay.get(day.key as DayKey);
          if (homeless) homeless.push(row); else noRoomByDay.set(day.key as DayKey, [row]);
          return;
        }
        const dayKey = `${day.key}|${room.key}`;
        const bucket = byDayRoom.get(dayKey);
        if (bucket) bucket.push(row); else byDayRoom.set(dayKey, [row]);
        roomCounts.set(room.key, (roomCounts.get(room.key) || 0) + 1);
      });
    });
    /* One room/day can contain genuine clashes.  Those clashes must grow the
       row vertically instead of sitting on top of one another or forcing the
       time axis to lie about duration.  The horizontal coordinate remains the
       real clock; only a local vertical lane is added when two cards overlap. */
    const layoutTrackRows = (trackRows: FSchedule[]) => {
      const laneEnds: number[] = [];
      const items = trackRows
        .slice()
        .sort((a, b) => mins(a.fstarttime) - mins(b.fstarttime) || mins(a.fendtime) - mins(b.fendtime))
        .map(row => {
          const from = mins(row.fstarttime);
          const to = mins(row.fendtime);
          let lane = laneEnds.findIndex(endAt => endAt <= from);
          if (lane < 0) { lane = laneEnds.length; laneEnds.push(to); }
          else laneEnds[lane] = to;
          return { row, lane };
        });
      return { items, lanes: Math.max(1, laneEnds.length) };
    };
    const byDayRoomLayout = new Map<string, { items: Array<{ row: FSchedule; lane: number }>; lanes: number }>();
    byDayRoom.forEach((trackRows, key) => byDayRoomLayout.set(key, layoutTrackRows(trackRows)));
    const noRoomLayout = new Map<DayKey, { items: Array<{ row: FSchedule; lane: number }>; lanes: number }>();
    noRoomByDay.forEach((trackRows, key) => noRoomLayout.set(key, layoutTrackRows(trackRows)));
    const hourMarks: number[] = [];
    for (let m = gridWindow.start; m <= gridWindow.end; m += 60) hourMarks.push(m);
    if (hourMarks[hourMarks.length - 1] !== gridWindow.end) hourMarks.push(gridWindow.end);
    return {
      displayDays,
      allRooms,
      allBuildings,
      byDayRoom,
      byDayRoomLayout,
      noRoomLayout,
      noRoomByDay,
      roomCounts,
      hourMarks,
      span: Math.max(60, gridWindow.end - gridWindow.start),
    };
  }, [displayRows, matrixDay, gridWindow]);
  useEffect(() => {
    const allowed = new Set(
      roomsMatrix.allRooms
        .filter(room => !matrixBuildings.size || matrixBuildings.has(room.buildingKey))
        .map(room => room.key),
    );
    setMatrixRooms(current => {
      if (!current.size) return current;
      const next = new Set([...current].filter(key => allowed.has(key)));
      return next.size === current.size ? current : next;
    });
  }, [roomsMatrix.allRooms, matrixBuildings]);
  /* نموذجُ مستكشف القاعات (RoomsExplorer): إشغالُ كل قاعةٍ ومبنى ومجالاتُ أيامها، يُحسب مرةً لكل تغيّر في المواعيد. */
  /* سعةُ القاعات ونوعها من سجل المواقع نفسه (/api/location-registry، المستعمل في المحرر): طلبٌ واحد لكل نطاق
     عند فتح عرض القاعات، لا طلبَ لكل قاعة. فشلُه يترك الحقائق مجهولة فلا يُحذف شيءٌ ولا يُطبع رقمٌ مخترع. */
  const [rxFacts, setRxFacts] = useState<Map<string, RoomFacts>>(() => new Map());
  useEffect(() => {
    if (viewMode !== "rooms") return;
    const controller = new AbortController();
    const query = new URLSearchParams({ collegeId: String(filterCollege || 0), sectionId: String(filterSection || 0) });
    if (filterTerm) query.set("termId", String(filterTerm));
    fetch(`/api/location-registry?${query}`, { credentials: "include", signal: controller.signal })
      .then(response => (response.ok ? response.json() : null))
      .then(data => { if (data) setRxFacts(roomFactsByKey(data, (building, hall) => roomIdentity(building, hall).key, filterSection || 0)); })
      .catch(() => { /* إلغاءٌ أو انقطاع: تبقى الحقائق كما كانت */ });
    return () => controller.abort();
  }, [viewMode, filterCollege, filterSection, filterTerm]);
  const RX_NO_BUILDING_KEY = "__no-building__";
  const rxModel = useMemo(() => {
    const rooms: RxRoom[] = roomsMatrix.allRooms.map(room => {
      const ids = new Set<number>();
      const perDay = days.map(day => (roomsMatrix.byDayRoom.get(`${day.key}|${room.key}`) || []).map(row => {
        ids.add(row.id);
        return { from: mins(row.fstarttime), to: mins(row.fendtime) };
      }));
      return {
        key: room.key, buildingKey: room.buildingKey, label: displayRoomBadge(room), building: room.building,
        perDay, occupancy: occupancyPercent(perDay, gridWindow.start, gridWindow.end), lectures: ids.size,
        capacity: rxFacts.get(room.key)?.capacity ?? null, roomType: rxFacts.get(room.key)?.roomType || "",
      };
    });
    const buildings: RxBuilding[] = roomsMatrix.allBuildings.map(building => {
      const own = rooms.filter(room => room.buildingKey === building.key);
      return {
        key: building.key, label: building.label, roomCount: own.length,
        occupancy: own.length ? Math.round(own.reduce((sum, room) => sum + room.occupancy, 0) / own.length) : 0,
      };
    });
    /* قاعةٌ لها اسمٌ بلا مبنى (رمز المبنى فارغ) تُحجَب من الاستكشاف إن لم تكن لها مجموعة: «بلا مبنى» تجمعها. */
    const knownBuildings = new Set(buildings.map(item => item.key));
    const orphans = rooms.filter(room => !knownBuildings.has(room.buildingKey));
    if (orphans.length) {
      orphans.forEach(room => { room.buildingKey = RX_NO_BUILDING_KEY; });
      buildings.push({ key: RX_NO_BUILDING_KEY, label: "بلا مبنى", roomCount: orphans.length, occupancy: Math.round(orphans.reduce((sum, room) => sum + room.occupancy, 0) / orphans.length) });
    }
    const homeless = new Set<number>();
    roomsMatrix.noRoomByDay.forEach(list => list.forEach(row => homeless.add(row.id)));
    return { rooms, buildings, noRoomCount: homeless.size };
  }, [roomsMatrix, gridWindow, rxFacts]);
  /* The ladder is the window's own, not the constant's. It already declared
     `gridWindow` as its dependency and then ignored it — so a window that grew
     to hold an early or late lecture produced a card with nowhere to stand. */
  const timeSlots = useMemo(
    () => Array.from({ length: Math.round((gridWindow.end - gridWindow.start) / SCHEDULE_SLOT_MINUTES) }, (_, i) =>
      timeFromMins(gridWindow.start + i * SCHEDULE_SLOT_MINUTES),
    ),
    [gridWindow],
  );
  const [expandedDay, setExpandedDay] = useState<DayKey | null>(null);
  const previousBoardViewRef = useRef(viewMode);
  useEffect(() => {
    const previous = previousBoardViewRef.current;
    if (previous === viewMode) return;
    previousBoardViewRef.current = viewMode;

    // Week and rooms are separate canvases. A room/building/day selection from
    // one projection must never leak into the other and make the next board look
    // partially filtered on arrival.
    if (viewMode === "week") {
      setMatrixDay("week");
      setMatrixBuildings(new Set());
      setMatrixRooms(new Set());
    } else if (viewMode === "rooms") {
      setExpandedDay(null);
      setReviewFocus(new Set());
      setMultiSelect(new Set());
      setPicking(false);
    }
  }, [viewMode]);
  const [hallBarterReservations, setHallBarterReservations] = useState<HallBarterReservationView[]>([]);
  useEffect(() => { setHallBarterReservations([]); }, [filterCollege, filterSection, filterTerm]);

  /* ── طلبٌ ينتظر قراراً لا ينام خلف زر ─────────────────────────────────────
   *
   * الطلب يصل إلى قسمٍ لا يعرف أنه وصل: لوحة الاستعارة تسكن داخل «المزيد»،
   * ومن لا يفتحها لا يرى شيئاً — فيبقى زميله ينتظر جواباً لا يأتي.
   *
   * فصار عدد الطلبات التي تنتظر قرار هذا القسم يُقرأ مع الشاشة نفسها، لا مع
   * فتح اللوحة، ويُعلن في شريط ثابت أسفل الجدول ينبض نبضة هادئة حتى يُقرأ،
   * وضغطُه يفتح اللوحة على الطلب مباشرة. ويتجدد مع كل حركة في القناة الحية،
   * فلا يحتاج أحدٌ إلى تحديث الصفحة ليعرف أن أحداً يستأذنه.
   */
  const [barterInbox, setBarterInbox] = useState(0);
  const [barterOpenSignal, setBarterOpenSignal] = useState(0);
  /* ── والجواب يُبلَّغ كما بُلِّغ الطلب ────────────────────────────────────
     من أرسل طلباً ينتظر جواباً، وكان عليه أن يفتح اللوحة كل مرة ليعرف هل
     وُوفق. فصار القرار — قبولاً أو رفضاً — يصله في الشريط نفسه، مرةً واحدة
     ثم يُطوى: ما قرأه لا يُعاد عليه، ولو حُدِّثت الصفحة. */
  const barterSeenKey = "schedule-hall-barter-seen-decisions";
  const [barterDecisions, setBarterDecisions] = useState<Array<{ id: string; status: string; label: string; window: string }>>([]);
  const readBarterSeen = () => {
    try { const raw = JSON.parse(localStorage.getItem(barterSeenKey) || "[]"); return new Set(Array.isArray(raw) ? raw.map(String) : []); }
    catch { return new Set<string>(); }
  };
  const dismissBarterDecisions = () => {
    const seen = readBarterSeen();
    barterDecisions.forEach(row => seen.add(row.id));
    try { localStorage.setItem(barterSeenKey, JSON.stringify([...seen].slice(-200))); } catch {}
    setBarterDecisions([]);
  };
  useEffect(() => {
    let cancelled = false;
    if (mode !== "schedule" || !filterCollege || !filterSection || !filterTerm) { setBarterInbox(0); setBarterDecisions([]); return; }
    const query = new URLSearchParams({ collegeId: String(filterCollege), sectionId: String(filterSection), termId: String(filterTerm) });
    fetch(`/api/hall-barter?${query}`, { credentials: "include" })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (cancelled) return;
        const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
        setBarterInbox(incoming.filter((row: any) => row?.status === "pending").length);
        const seen = readBarterSeen();
        const outgoing = Array.isArray(data?.outgoing) ? data.outgoing : [];
        setBarterDecisions(outgoing
          .filter((row: any) => (row?.status === "approved" || row?.status === "rejected") && !seen.has(String(row.id)))
          .map((row: any) => ({
            id: String(row.id),
            status: String(row.status),
            label: `${row.ownerSectionName || "القسم المضيف"} · ${row.roomCode || ""}/${row.roomHall || ""}`,
            window: `${row.dayLabel || ""} ${formatScheduleTimeRange(row.startTime, row.endTime)}`.trim(),
          })));
      })
      .catch(() => { if (!cancelled) { setBarterInbox(0); setBarterDecisions([]); } });
    return () => { cancelled = true; };
  }, [mode, filterCollege, filterSection, filterTerm, liveFeedSerial]);

  /**
   * The board's own description of itself.
   *
   * Only what a reader would expect to find again: the scope, which board is
   * showing, what the colours mean, which layers are folded, what the search
   * box holds. Deliberately not: the lecture under the pointer, a half-made
   * selection, an open dialog, the undo log, the scroll offset. A view is where
   * you were standing, not what you happened to be doing.
   */
  const captureView = useCallback((name: string): ScheduleViewDraft => ({
    name,
    scope: { collegeId: filterCollege, sectionId: filterSection, termId: filterTerm },
    display: {
      viewMode: viewMode as any,
      hueBy,
      // مفتاح «نقش» أُزيل من الواجهة؛ الحقل يبقى في شكل العرض المحفوظ ويُكتب مطفأً.
      colorBlind: false,
      expandedDay: expandedDay || null,
      matrixDay: String(matrixDay),
    },
    filters: {
      quickSearch,
      hueFocus: [...hueFocus],
      hueHidden: [...hueHidden],
      matrixBuildings: [...matrixBuildings],
      matrixRooms: [...matrixRooms],
    },
  }), [filterCollege, filterSection, filterTerm, viewMode, hueBy, expandedDay, matrixDay, quickSearch, hueFocus, hueHidden, matrixBuildings, matrixRooms]);

  const activeView = useMemo(
    () => savedViews.find(view => view.id === activeViewId) || null,
    [savedViews, activeViewId],
  );
  /* The dot's whole meaning: the board no longer matches what was saved. */
  const viewDirty = useMemo(
    // عرضٌ قديم حُفظ و«نقش» مفعّل لا يُعدّ مختلفاً لأجله وحده.
    () => Boolean(activeView) && !sameView(captureView(activeView!.name), { ...activeView!, display: { ...activeView!.display, colorBlind: false } }),
    [activeView, captureView],
  );

  const applyView = useCallback((view: ScheduleSavedView) => {
    /* «ماذا لو، باللمس» (FR-SCH-101): عرضٌ محفوظ يبدّل العرض أو النطاق، فيُسأل عن النقلات التي لم تُحفظ كما في «changeView». */
    if (viewMode === "pulse" && whatIfGuard.unsaved > 0) {
      const count = whatIfGuard.unsaved;
      void visualConfirm({
        title: "لديك نقلات لم تُحفظ",
        message: `${countOf(count, { one: "نقلة", two: "نقلتان", few: "نقلات", many: "نقلة" })} في المجسّم لم تُحفظ بعد، وستُلغى إن فتحت عرضاً محفوظاً الآن.`,
        confirmLabel: "افتح العرض دون حفظ",
        cancelLabel: "ابقَ في المجسّم",
        tone: "warning",
        safeCancel: true,
      }).then(leave => { if (leave) { whatIfGuard.unsaved = 0; applyView(view); } });
      return;
    }
    const stale = describeStaleScope(view, {
      colleges: colleges.map(item => item.AdCollegeId),
      sections: sections.map(item => item.AdSectionId),
      terms: terms.map(item => Number(item.AdTermId)),
    });
    // A scope that has since been archived is said out loud, and whatever is
    // still reachable is opened anyway — never a silent empty board.
    if (view.scope.collegeId) setFilterCollege(view.scope.collegeId);
    if (view.scope.sectionId) setFilterSection(view.scope.sectionId);
    if (view.scope.termId) setFilterTerm(view.scope.termId);
    startTransition(() => setViewMode(view.display.viewMode));
    setHueBy(view.display.hueBy);
    setExpandedDay((view.display.expandedDay as DayKey) || null);
    setMatrixDay((view.display.matrixDay as any) || "week");
    setQuickSearch(view.filters.quickSearch);
    setHueFocus(new Set(view.filters.hueFocus.slice(0, 1)));
    setHueHidden(new Set(view.filters.hueHidden));
    setMatrixBuildings(new Set(view.filters.matrixBuildings || []));
    setMatrixRooms(new Set(view.filters.matrixRooms));
    setActiveViewId(view.id);
    setMessage(stale ? stale : `فُتح العرض: ${view.name}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colleges, sections, terms, viewMode]);

  const saveCurrentView = useCallback((name: string) => {
    const created = viewsStore.create(captureView(name));
    setSavedViews(viewsStore.list());
    setActiveViewId(created.id);
    setMessage(`حُفظ العرض: ${created.name}`);
  }, [viewsStore, captureView]);

  /**
   * Week means week on first entry — on every screen size.
   *
   * A previous phone optimisation auto-opened today's column, which made the
   * «الأسبوع» view arrive already filtered to one day. Day focus now happens
   * only after an explicit press on a day header or the «اليوم» control.
   */

  /*
   * Phone keeps the dense boards safe.
   *
   * The list view is now editable on the phone, so only the week canvas and the
   * room matrix stay behind the explanatory gate. Their gestures still mean
   * drag, move and spatial comparison, which are easy to trigger by mistake on
   * a touch screen.
   */
  useEffect(() => {
    if (!phoneReadOnly || mode !== "schedule" || typeof document === "undefined") return;
    const root = document.querySelector<HTMLElement>(".schedule-page");
    if (!root) return;
    const insideCanvas = (event: Event) => {
      const target = event.target as HTMLElement | null;
      return Boolean(target?.closest(".rooms-surface, .week-surface"));
    };
    const stopStart = (event: Event) => {
      if (!insideCanvas(event)) return;
      event.stopPropagation();
    };
    const explain = (event: Event) => {
      if (!insideCanvas(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setMobileViewGate(viewMode === "week" ? "week" : viewMode === "rooms" ? "rooms" : "list");
    };
    const explainKey = (event: KeyboardEvent) => {
      if (!insideCanvas(event)) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      setMobileViewGate(viewMode === "week" ? "week" : viewMode === "rooms" ? "rooms" : "list");
    };
    root.addEventListener("pointerdown", stopStart, true);
    root.addEventListener("click", explain, true);
    root.addEventListener("dblclick", explain, true);
    root.addEventListener("dragstart", explain, true);
    root.addEventListener("drop", explain, true);
    root.addEventListener("contextmenu", explain, true);
    root.addEventListener("keydown", explainKey, true);
    return () => {
      root.removeEventListener("pointerdown", stopStart, true);
      root.removeEventListener("click", explain, true);
      root.removeEventListener("dblclick", explain, true);
      root.removeEventListener("dragstart", explain, true);
      root.removeEventListener("drop", explain, true);
      root.removeEventListener("contextmenu", explain, true);
      root.removeEventListener("keydown", explainKey, true);
    };
  }, [phoneReadOnly, mode, viewMode]);
  /** How many appointments each day actually carries — every day gets a count. */
  const dayCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    days.forEach(day => { counts[day.key] = 0; });
    weekRows.forEach(row => days.forEach(day => { if ((row as any)[day.key]) counts[day.key] += 1; }));
    return counts;
  }, [weekRows]);
  /**
   * The lectures the week cannot draw.
   *
   * A row with no day, or with no hour, exists in the data and nowhere on the
   * grid — so it is invisible exactly when it most needs attention. They are
   * gathered into a column of their own beside the week; dragging one onto a
   * square is how it joins the timetable.
   */
  const unplaced = useMemo(
    () => weekRows.filter(row =>
      !days.some(day => Boolean((row as any)[day.key])) ||
      !row.fstarttime || !row.fendtime || mins(row.fendtime) <= mins(row.fstarttime)),
    [weekRows],
  );

  /**
   * Week layout: one lane assignment per day, then every card widens.
   *
   * The old version grouped a day into chains of overlap and judged the chain
   * as a whole, so an ordinary Wednesday — eighteen lectures, never more than
   * two at once — became a single scrolling list of catalogue numbers, because
   * one lecture touched the next which touched the next. The chain is not the
   * measure of density; the moment is.
   *
   * So this is the calendar algorithm proper. Overlapping appointments get
   * columns, and then each one expands to the right over every column that
   * happens to be free for its own hour. A lecture with nobody beside it takes
   * the whole width even when the day around it is busy, and only the genuinely
   * concurrent hour is split — which is what a person means when they say a
   * timetable is readable.
   */
  const weekLayout = useMemo(() => {
    type Placed = { row: FSchedule; top: number; height: number; lane: number; span: number; lanes: number };
    const layout: Record<string, { items: Placed[]; busiest: number }> = {};

    const geometry = (row: FSchedule) => ({
      top: ((mins(row.fstarttime) - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H,
      height: Math.max(SLOT_H - 4, ((mins(row.fendtime) - mins(row.fstarttime)) / SCHEDULE_SLOT_MINUTES) * SLOT_H - 3),
    });

    for (const day of days) {
      const all = weekRows
        .filter((item) => Boolean(item[day.key]) && item.fstarttime && item.fendtime && mins(item.fendtime) > mins(item.fstarttime))
        .slice()
        .sort((a, b) => mins(a.fstarttime) - mins(b.fstarttime) || mins(b.fendtime) - mins(a.fendtime));

      // Long workshops stay in the exact same horizontal card language as
      // every other lecture.  A previous rail treatment removed them from the
      // lane geometry and printed them vertically; that saved paper only by
      // creating a second reading system.  The adaptive day width below is the
      // place where density is solved now, so duration never changes identity.
      const items = all;

      // Chains of overlap define who competes for columns…
      const groups: FSchedule[][] = [];
      let current: FSchedule[] = [];
      let currentEnd = -1;
      for (const item of items) {
        if (current.length && mins(item.fstarttime) >= currentEnd) {
          groups.push(current); current = []; currentEnd = -1;
        }
        current.push(item);
        currentEnd = Math.max(currentEnd, mins(item.fendtime));
      }
      if (current.length) groups.push(current);

      const placed: Placed[] = [];
      const busiest = Math.max(1, peakConcurrency(all.map(item => ({ start: mins(item.fstarttime), end: mins(item.fendtime) }))));
      for (const group of groups) {
        // …greedy column assignment inside the chain…
        const columns: FSchedule[][] = [];
        for (const item of group) {
          const from = mins(item.fstarttime), to = mins(item.fendtime);
          let index = columns.findIndex(column =>
            column.every(other => mins(other.fendtime) <= from || mins(other.fstarttime) >= to));
          if (index < 0) { index = columns.length; columns.push([]); }
          columns[index].push(item);
        }
        const lanes = Math.max(1, columns.length);

        for (let lane = 0; lane < columns.length; lane++) {
          for (const item of columns[lane]) {
            const from = mins(item.fstarttime), to = mins(item.fendtime);
            // …and then the card takes every neighbouring column that is free
            // for exactly its own hour.
            let span = 1;
            for (let probe = lane + 1; probe < columns.length; probe++) {
              const clash = columns[probe].some(other => mins(other.fstarttime) < to && mins(other.fendtime) > from);
              if (clash) break;
              span += 1;
            }
            placed.push({ row: item, ...geometry(item), lane, span, lanes });
          }
        }
      }
      layout[day.key] = { items: placed, busiest };
    }
    return layout;
  }, [weekRows, gridWindow]);

  /**
   * Dense weeks stay literal.
   *
   * Every lecture remains a real card in the overview.  Crowding is solved by
   * giving the affected day enough horizontal paper for its actual peak lanes,
   * then making that wider canvas deliberately navigable.  We never replace a
   * lecture with a summary, rotate its text or shrink its identity into
   * microtype.
   */
  const weekDensity = useMemo(
    () => buildWeekDensityPlan(days.map(day => ({ key: day.key as DayKey, peak: weekLayout[day.key]?.busiest || 1 }))),
    [weekLayout],
  );

  /**
   * Where a card sits across the width of its day.
   *
   * The day owns enough paper for every lane to keep its readable floor.  The
   * same lane geometry is used in overview and focus; focus simply gives that
   * one day all of the width it needs instead of changing the card language.
   */
  const laneStyle = (placed: { lane: number; span: number; lanes: number }): React.CSSProperties => {
    if (placed.lanes <= 1) return {};
    const unit = `(100% / ${placed.lanes})`;
    return {
      insetInlineStart: `calc(${placed.lane} * ${unit} + 1px)`,
      insetInlineEnd: "auto",
      width: `calc(${placed.span} * ${unit} - 2px)`,
      zIndex: 20 + placed.lane,
    };
  };
  const weekGridStyle = useMemo(() => {
    const style: React.CSSProperties & Record<string, string | number> = {
      ["--week-overview-width"]: `${weekDensity.totalWidth}px`,
    };
    weekDensity.days.forEach((day, index) => {
      style[`--week-day-${index}`] = `${day.width}px`;
    });
    const focusPeak = expandedDay ? (weekLayout[expandedDay]?.busiest || 1) : 1;
    style["--week-focus-width"] = `${readableWeekDayWidth(focusPeak)}px`;
    return style;
  }, [weekDensity, expandedDay, weekLayout]);
  const weekStripConfig = useMemo(() => {
    const durations = weekRows
      .map(row => mins(row.fendtime) - mins(row.fstarttime))
      .filter(duration => Number.isFinite(duration) && duration > 0);
    const minDuration = durations.length ? Math.min(...durations) : 50;
    const hourWidth = readableWeekStripHourWidth(minDuration);
    // The configured section end is the default ruler boundary; legacy rows
    // outside it still expand the scale so they remain visible for review.
    const visualEnd = gridWindow.end;
    const terminalPad = 0;
    // Only the final academic hour gets a little more paper. 19:00–20:00 is
    // 14px wider than the other hours, but 20:00 stays a hard boundary.
    const terminalHourBonus = 86;
    const terminalHourStart = Math.max(gridWindow.start, visualEnd - 30);
    const spanMinutes = Math.max(SCHEDULE_SLOT_MINUTES, visualEnd - gridWindow.start);
    const timeWidth = Math.round((spanMinutes / 60) * hourWidth) + terminalHourBonus;
    const timelineWidth = timeWidth;
    const labelWidth = 96;
    // The identity is now a literal single-line row, so density can be paid for
    // by geometry rather than typography.
    const laneHeight = 38;
    const cardHeight = 27;
    const compactTwoLineHeight = 36;
    const gutter = 4;
    const canvasWidth = labelWidth + timelineWidth;
    const peaks = days.map(day => ({ peak: weekLayout[day.key]?.busiest || 1 }));
    const dense = shouldUseWeekStrips(peaks, weekDensity.totalWidth);
    return { minDuration, hourWidth, visualEnd, terminalPad, terminalHourBonus, terminalHourStart, spanMinutes, timeWidth, timelineWidth, labelWidth, laneHeight, cardHeight, compactTwoLineHeight, gutter, canvasWidth, dense };
  }, [weekRows, gridWindow, weekLayout, weekDensity.totalWidth]);
  const denseWeekStrips = weekStripConfig.dense && !experience.ghostEnabled;
  const weekStripStyle = useMemo(() => ({
    ["--week-overview-width" as any]: `${weekStripConfig.canvasWidth}px`,
    ["--week-strip-canvas" as any]: `${weekStripConfig.canvasWidth}px`,
    ["--week-strip-label" as any]: `${weekStripConfig.labelWidth}px`,
    ["--week-strip-timeline" as any]: `${weekStripConfig.timelineWidth}px`,
    ["--week-strip-lane" as any]: `${weekStripConfig.laneHeight}px`,
    ["--week-strip-card" as any]: `${weekStripConfig.cardHeight}px`,
    ["--week-strip-hour" as any]: `${weekStripConfig.hourWidth}px`,
    ["--week-strip-terminal-pad" as any]: `${weekStripConfig.terminalPad}px`,
  }) as React.CSSProperties, [weekStripConfig]);

  const weekTopScrollRef = useRef<HTMLDivElement | null>(null);
  const weekRulerScrollRef = useRef<HTMLDivElement | null>(null);
  const weekMainScrollRef = useRef<HTMLDivElement | null>(null);
  const roomsRulerScrollRef = useRef<HTMLDivElement | null>(null);
  const roomsMainScrollRef = useRef<HTMLDivElement | null>(null);
  /*
   * One timeline, several scrollers.
   *
   * Week and Rooms both draw a single horizontal timeline across stacked
   * surfaces: a slim proxy scrollbar above, a sticky hour ruler, and the grid
   * itself. They have to move as one — but they are *not* interchangeable.
   * The grid reserves a scrollbar gutter the ruler does not, so its scrollable
   * range is about a dozen pixels longer. Mirroring an offset a shorter
   * surface cannot reach makes the browser clamp it silently.
   *
   * The previous mirror handed "ownership" to whichever surface scrolled last
   * and released it on a 150ms timer. That is the bug the user filmed: the
   * clamped follower kept its own, shorter offset, and the first scroll event
   * that arrived after the timer expired — the tail of a trackpad fling, a
   * scrollbar reflow, anything — made the follower the new owner and wrote its
   * clamped offset back into the surface the hand had just dragged. The grid
   * drifted to the right on its own after the gesture had ended.
   *
   * So ownership is not timed any more; it is not needed at all. Every
   * programmatic write remembers the offset the follower *actually landed on*,
   * and the scroll event that write provokes is recognised by that offset and
   * dropped. A mirrored surface can therefore never become a source, and no
   * clamped value can ever travel back upstream. Only a hand moves the grid.
   */
  /**
   * Horizontal scroll synchronization without jitter, echoes, or feedback loops.
   *
   * When multiple scrollers share the same timeline (top scroller, sticky ruler, main grid),
   * programmatic writes to target.scrollLeft trigger asynchronous browser scroll events.
   * While one surface is actively scrolling, all programmatic scroll events arriving on
   * follower surfaces are recognized as driven updates and ignored immediately.
   * This ensures a strictly one-way flow: user gesture -> driver -> followers, with ZERO oscillation.
   */
  const activeScrollerRef = useRef<HTMLElement | null>(null);
  const scrollLockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollLockTimeoutRef.current) clearTimeout(scrollLockTimeoutRef.current);
    };
  }, []);

  const claimScroller = (element: HTMLElement | null) => {
    if (element) activeScrollerRef.current = element;
  };

  const mirrorHorizontalScroll = (source: HTMLElement | null | undefined, targets: Array<HTMLElement | null>) => {
    if (!source) return;

    // If another surface is currently driving the gesture, any event arriving on
    // this surface is an echo from our own programmatic assignment.
    // Drop it immediately so it never writes back upstream or starts a feedback oscillation.
    if (activeScrollerRef.current && activeScrollerRef.current !== source) {
      return;
    }

    activeScrollerRef.current = source;
    if (scrollLockTimeoutRef.current) {
      clearTimeout(scrollLockTimeoutRef.current);
    }
    scrollLockTimeoutRef.current = setTimeout(() => {
      activeScrollerRef.current = null;
      scrollLockTimeoutRef.current = null;
    }, 120);

    const value = source.scrollLeft;
    for (const target of targets) {
      if (!target || target === source) continue;
      if (Math.abs(target.scrollLeft - value) > 0.5) {
        target.scrollLeft = value;
      }
    }
  };
  const syncWeekScroll = (source: "top" | "ruler" | "main", _value?: number) => {
    const element = source === "top"
      ? weekTopScrollRef.current
      : source === "ruler"
        ? weekRulerScrollRef.current
        : weekMainScrollRef.current;
    mirrorHorizontalScroll(element, [weekTopScrollRef.current, weekRulerScrollRef.current, weekMainScrollRef.current]);
  };
  const syncRoomsScroll = (source: "ruler" | "main", _value?: number, from?: HTMLElement | null) => {
    /* في المقارنة تُرسم عدة أسابيع، لكل منها شريطُها وجسمُه متجاوران: يُزامَن الزوجُ الذي أصدر الحدث لا آخرُ زوجٍ رُكّب. */
    const element = from || (source === "ruler" ? roomsRulerScrollRef.current : roomsMainScrollRef.current);
    const mate = from ? (source === "ruler" ? from.nextElementSibling : from.previousElementSibling) as HTMLElement | null : null;
    if (from && mate) { mirrorHorizontalScroll(element, source === "ruler" ? [element, mate] : [mate, element]); return; }
    mirrorHorizontalScroll(element, [roomsRulerScrollRef.current, roomsMainScrollRef.current]);
  };

  const weekStripHourMarks = useMemo(() => {
    const marks: number[] = [];
    for (let mark = gridWindow.start; mark <= weekStripConfig.visualEnd; mark += 60) marks.push(mark);
    if (marks[marks.length - 1] !== weekStripConfig.visualEnd) marks.push(weekStripConfig.visualEnd);
    return marks;
  }, [gridWindow.start, weekStripConfig.visualEnd]);
  const weekStripOffset = (minutesAt: number) => {
    const clamped = Math.max(gridWindow.start, Math.min(weekStripConfig.visualEnd, minutesAt));
    const base = ((clamped - gridWindow.start) / 60) * weekStripConfig.hourWidth;
    if (clamped <= weekStripConfig.terminalHourStart) return base;
    return base + ((clamped - weekStripConfig.terminalHourStart) / 30) * weekStripConfig.terminalHourBonus;
  };
  const weekStripSpanWidth = (from: number, to: number) =>
    Math.max(2, weekStripOffset(to) - weekStripOffset(from));
  const weekStripDayHeight = (peak: number) => {
    const lanes = Math.max(1, peak);
    return Math.max(
      72,
      weekStripConfig.gutter * 2 + weekStripConfig.compactTwoLineHeight + Math.max(0, lanes - 1) * weekStripConfig.laneHeight,
    );
  };
  const estimateArabicInlineWidth = (value: string, pxPerGlyph: number) => {
    let width = 0;
    for (const ch of String(value || "")) {
      if (/\s/.test(ch)) width += pxPerGlyph * 0.48;
      else if (/[.،,:;·—\-]/.test(ch)) width += pxPerGlyph * 0.55;
      else if (/[0-9]/.test(ch)) width += pxPerGlyph * 0.72;
      else width += pxPerGlyph;
    }
    return width;
  };
  const weekStripIdentityMode = (row: FSchedule, title: string, instructor: string, code: string) => {
    const from = Math.max(gridWindow.start, mins(row.fstarttime));
    const rawTo = mins(row.fendtime);
    const to = Math.min(weekStripConfig.visualEnd, rawTo);
    const inset = 4;
    const naturalWidth = Math.max(2, weekStripSpanWidth(from, to) - inset * 2);
    const available = naturalWidth - 12;
    // Conservative estimate: if this says "single", the three identities have
    // genuine breathing room. Otherwise the instructor receives its own line.
    const oneLineNeed =
      estimateArabicInlineWidth(title, 6.15) +
      estimateArabicInlineWidth(instructor, 5.15) +
      estimateArabicInlineWidth(code, 5.1) +
      43;
    // Terminal-hour exception: after 19:00 the visual tail is intentionally
    // non-linear. Give the code extra collision clearance there only; if the
    // three identities still fit they stay on one line, otherwise the existing
    // adaptive two-line nameplate takes over instead of letting code touch text.
    const terminalClearance = from >= 19 * 60 ? 18 : 0;
    return oneLineNeed + terminalClearance <= available ? "single" : "double";
  };

  const weekStripCodeRow = (row: FSchedule, title: string, code: string, mode: "single" | "double") => {
    if (mode !== "double") return "headline" as const;
    const from = Math.max(gridWindow.start, mins(row.fstarttime));
    const to = Math.min(weekStripConfig.visualEnd, mins(row.fendtime));
    const naturalWidth = Math.max(2, weekStripSpanWidth(from, to) - 8);
    const availableHeadline = naturalWidth - 14;
    const headlineNeed = estimateArabicInlineWidth(title, 6.05) + estimateArabicInlineWidth(code, 5.1) + 18;
    // On a genuinely tight card the catalogue code is secondary identity. Put
    // it beside the instructor, giving the Arabic course title the full first
    // row instead of letting two identities compete for the same pixels.
    return headlineNeed > availableHeadline ? "secondary" as const : "headline" as const;
  };

  const weekStripCardStyle = (placed: { row: FSchedule; lane: number }, identityMode: "single" | "double" = "single"): React.CSSProperties => {
    const from = Math.max(gridWindow.start, mins(placed.row.fstarttime));
    const rawTo = mins(placed.row.fendtime);
    const to = Math.min(weekStripConfig.visualEnd, rawTo);
    const inset = 4;
    const naturalWidth = Math.max(2, weekStripSpanWidth(from, to) - inset * 2);
    const renderedHeight = identityMode === "double"
      ? weekStripConfig.compactTwoLineHeight
      : weekStripConfig.cardHeight;
    const centeredTop = weekStripConfig.gutter
      + placed.lane * weekStripConfig.laneHeight
      + Math.max(0, Math.floor((weekStripConfig.laneHeight - renderedHeight) / 2));
    return {
      insetInlineStart: `${weekStripOffset(from) + inset}px`,
      insetInlineEnd: "auto",
      top: `${centeredTop}px`,
      width: `${naturalWidth}px`,
      height: `${renderedHeight}px`,
      zIndex: 20 + placed.lane,
    };
  };

  /**
   * A single week card. Shared by ordinary hours and by opened days.
   *
   * What it says, and in what order, is the whole argument of this screen. A
   * coordinator reads a timetable looking for a subject and a colleague, never
   * for a catalogue number — so the course name leads, the instructor follows,
   * and the code is demoted to a small mark that identifies the card without
   * competing with it. Nothing is clipped: the card is as tall as its lecture,
   * and the lines it cannot fit are dropped whole rather than cut in half.
   */
  const renderWeekCardBody = (r: FSchedule, d: { key: DayKey; label: string }, style: React.CSSProperties, widthShare = 1) => {
    const c = courseById.get(r.AdCourseId);
    const i = instructorById.get(r.AdInstructorId);
    const code = c?.CourseCode || r.AdCourseName || "—";
    const title = r.AdCourseName || c?.CourseName || code;
    const roomType = String(c?.CourseRoomType || "").trim();
    const label = { text: title, shortened: false };
    const who = i?.AdInstructorName || "بدون أستاذ";
    const place = cleanWeekPlaceLabel(placeOf(r));
    /* Computed once: the card wears it as colour, and — when the reader has
       asked for it — as a weave keyed to the same number. */
    const cardHue = hueFor(code, title, i?.AdInstructorName, placeOf(r));
    // The drag lives on pointerdown. Recording where the press began has to be
    // merged with it rather than declared after it — a second onPointerDown prop
    // silently replaces the first, which is exactly how dragging was lost.
    const rowPending = pendingWriteIds.has(r.id);
    const denseIdentityMode = denseWeekStrips ? weekStripIdentityMode(r, title, who, String(code)) : "single";
    const denseCodeRow = denseWeekStrips ? weekStripCodeRow(r, title, String(code), denseIdentityMode) : "headline";
    const classicCodeSecondary = !denseWeekStrips && (
      widthShare < .86 || estimateArabicInlineWidth(title, 6.1) + estimateArabicInlineWidth(String(code), 5.1) > 126
    );
    const grip = rowPending ? {} : physics.bindEvent(r, d.key);
    return (
      <article
        {...grip}
        draggable={!physics.supported && !rowPending && !dragBlocked}
        onDragStart={(e) => {
          if (approvalLock) { e.preventDefault(); setPhysicsNotice(approvalLock); return; }
          e.dataTransfer.setData("text/schedule-id", String(r.id));
          e.dataTransfer.effectAllowed = "move";
          beginRipple(r);
        }}
        onDragEnd={clearRipple}
        onPointerDown={(e) => {
          pressOrigin.current = { x: e.clientX, y: e.clientY }; explainApprovalLock();
          if (rowPending) {
            setPhysicsNotice("هذا الموعد ما زال بانتظار تثبيت نقله السابق. يمكنك سحب بقية المواعيد الآن، ثم العودة إليه بعد اكتمال الحفظ.");
            return;
          }
          grip.onPointerDown?.(e);
        }}
        onClick={(e) => {
          // A drag ends in a click too; only a press that stayed put means "open".
          // Geometry alone was not enough — a card nudged five pixels and settled
          // back still read as a click and opened the whole lecture on top of a
          // move. The drag itself is now asked whether it just happened.
          if (physics.didDrag() || physicsActive || rowPending) return;
          const from = pressOrigin.current;
          if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
          if (picking) { toggleSelect(r.id); return; }
          // Clicking a lecture opens its reading panel — understand before edit,
          // and never leave the board. Editing is one press away inside the panel.
          void openContext(r);
        }}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter") { void openContext(r); return; }
          // Space lifts the lecture into the keyboard's hands. Enter keeps the
          // meaning it always had, so nothing a reader already knows changes.
          if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); pickUpWithKeyboard(r); }
        }}
        aria-label={`${title} · ${code} · شعبة ${r.SCode || "—"} · ${withVisitingSuffix(who, visitingIds.has(r.AdInstructorId))} · ${arabicDays(r) || "بلا أيام"} · ${formatScheduleTimeRange(r.fstarttime, r.fendtime)}${place ? ` · قاعة ${place}` : ""}${(r as any).practical === true ? " · عملي" : ""}${liveClash.ids.has(r.id) ? " · يوجد تعارض" : ""}`}
        data-row-id={r.id}
        data-practical={(r as any).practical === true ? "true" : undefined}
        /* «أشر لي» describes what it is pointed at. Without this the card fell
           back to the generic "an interactive element" sentence, which is the
           least useful thing to say about the object the whole screen is made
           of. */
        data-guide-description="بطاقة موعد داخل الجدول: اضغطها لقراءة الموعد وتحليله، أو اسحبها إلى يوم أو ساعة أو قاعة أخرى لنقلها بعد فحص التعارض."
        data-code-row={classicCodeSecondary ? "secondary" : undefined}
        className={`week-event ${xrayClass(r)} ${physicsRelationClass(r)} ${draggingId === r.id ? "ripple-source" : ""} ${physicsActive && physicsOrigin?.id === r.id ? "physics-source-lift" : ""} ${justChangedId === r.id ? "just-changed" : ""} ${reviewFocus.has(r.id) ? "review-flagged" : ""} ${multiSelect.has(r.id) ? "week-picked" : ""} ${liveClash.ids.has(r.id) ? "live-clash" : ""} ${outsideClash.notes[r.id] ? "live-clash-outside" : ""} ${keyMove?.rowId === r.id ? "week-keymove-source" : ""} ${hueFocusClass(r)}`}
        style={{ ...style, ["--hue" as any]: cardHue }}
        onPointerEnter={(e) => { if (!physicsActive) openPeek(r, e.currentTarget); }}
        onPointerLeave={() => closePeek(r.id)}
        onFocus={(e) => openPeek(r, e.currentTarget)}
        onBlur={() => closePeek(r.id)}
      >
        <GripVertical data-physics-handle="true" className="week-drag-handle" />
        {denseWeekStrips ? (
          <div
            className="week-identity-line"
            data-mode={denseIdentityMode}
            data-code-row={denseCodeRow}
            data-terminal-stack={denseIdentityMode === "double" && mins(r.fstarttime) >= 19 * 60 ? "true" : undefined}
          >
            <span className="week-course-title-wrap"><strong className="week-title" data-short={label.shortened ? "true" : undefined}>{label.text}</strong><CourseRoomTypeBadge type={roomType} compact/>{(r as any).practical === true ? <PracticalMark compact /> : null}</span>
            <span className="week-who" title={who}>{who}{visitingIds.has(r.AdInstructorId) ? <VisitingBadge compact /> : null}</span>
            <em className="week-code" dir="ltr">{code}</em>
          </div>
        ) : (
          <>
            <span className="week-course-title-wrap"><strong className="week-title" data-short={label.shortened ? "true" : undefined}>{label.text}</strong><CourseRoomTypeBadge type={roomType} compact/>{(r as any).practical === true ? <PracticalMark compact /> : null}</span>
            <span className="week-who" title={who}>{who}{visitingIds.has(r.AdInstructorId) ? <VisitingBadge compact /> : null}</span>
            <small className="week-when"><time dir="ltr">{formatScheduleTimeRange(r.fstarttime, r.fendtime)}</time>{place ? <i>{place}</i> : null}</small>
            <em className="week-code" dir="ltr">{code}</em>
          </>
        )}
        {(() => {
          /* The card that just landed says so, and carries its own way back:
             one press undoes exactly this move — no hunting through a log. */
          const undoId = recentMoves[r.id];
          const entry = undoId ? undoLog.find(item => item.id === undoId && !item.usedAt) : null;
          if (!entry) return null;
          return (
            <button
              type="button"
              className="week-moved-pill"
              data-guide-target="schedule.undo"
              title={`${entry.label} — اضغط للتراجع`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                void runUndoEntry(entry);
                setRecentMoves(current => {
                  const next = { ...current };
                  delete next[r.id];
                  return next;
                });
              }}
            >
              <Undo2 aria-hidden="true" />تراجع
            </button>
          );
        })()}
      </article>
    );
  };

  /**
   * Everything a card's drawing depends on, flattened into one string.
   *
   * Two kinds of value live here. The obvious kind is what the card *shows* —
   * its course, its hour, its hue, its classes, its geometry. The second kind is
   * what its *handlers read*: `picking` decides whether a press selects or
   * opens, and the drag engine is switched off by view, mode and keyboard-carry.
   * A stale handler acting on a stale flag would be a far worse bug than a
   * missed render, so those are in the signature too.
   *
   * Sets and maps are never serialised whole: what matters to THIS card is its
   * own membership, and that is what is read.
   */
  const weekCardSignature = (r: FSchedule, d: { key: DayKey; label: string }, style: React.CSSProperties, widthShare: number) => {
    const c = courseById.get(r.AdCourseId);
    const i = instructorById.get(r.AdInstructorId);
    const code = c?.CourseCode || r.AdCourseName || "—";
    const title = r.AdCourseName || c?.CourseName || code;
    const who = i?.AdInstructorName || "بدون أستاذ";
    const rowPending = pendingWriteIds.has(r.id);
    const denseIdentityMode = denseWeekStrips ? weekStripIdentityMode(r, title, who, String(code)) : "single";
    const undoId = recentMoves[r.id];
    return [
      // board-wide: anything that changes how every card draws or behaves
      denseWeekStrips, hueBy, picking, physicsActive, physics.supported, dragBlocked,
      mode, editor, viewMode, presentationMode, keyMove?.rowId ?? "",
      // the row itself
      r.id, (r as any).rev ?? 0, r.AdCourseId, r.AdInstructorId, r.SCode,
      r.fstarttime, r.fendtime, r.AdRoomCode, r.AdRoomHall, r.AdCourseName,
      r.fsunday, r.fmonday, r.ftuesday, r.fwednesday, r.fthursday, (r as any).practical === true,
      // what the row resolves to
      code, title, String(c?.CourseRoomType||""), who, placeOf(r), hueFor(code, title, i?.AdInstructorName, placeOf(r)),
      // geometry and layout mode
      d.key, widthShare, denseIdentityMode,
      denseWeekStrips ? weekStripCodeRow(r, title, String(code), denseIdentityMode) : "headline",
      style.insetInlineStart, style.insetInlineEnd, style.top, style.width, style.height, style.zIndex,
      // this row's membership of every live set
      rowPending, draggingId === r.id, physicsOrigin?.id === r.id, justChangedId === r.id,
      reviewFocus.has(r.id), multiSelect.has(r.id), liveClash.ids.has(r.id),
      visitingIds.has(r.AdInstructorId), undoId || "",
      undoId ? String(Boolean(undoLog.find(item => item.id === undoId && !item.usedAt))) : "",
      // the class helpers already encode x-ray, relation and hue focus
      xrayClass(r), physicsRelationClass(r), hueFocusClass(r),
    ].join("\u0001");
  };

  const renderWeekCard = (r: FSchedule, d: { key: DayKey; label: string }, style: React.CSSProperties, widthShare = 1) => (
    <WeekCardBoundary
      key={`${d.key}-${r.id}`}
      sig={weekCardSignature(r, d, style, widthShare)}
      draw={() => renderWeekCardBody(r, d, style, widthShare)}
    />
  );
  /** One switch decides what colour answers: "which course?" or "whose?" */
  /** «مبنى/قاعة», or the honest absence of one — one spelling, used everywhere. */
  const placeOf = (r: FSchedule) => { const primary=roomIdentity(r.AdRoomCode,r.AdRoomHall).label || "بدون قاعة"; return r.companionRoomId && r.companionRoomLabel ? `${primary} · ${r.companionRoomType || "مرفق"}: ${r.companionRoomLabel}` : primary; };
  const hueFor = (code: string, title: string, instructorName?: string, room?: string) =>
    hueBy === "instructor"
      ? courseHue(instructorName || "بدون أستاذ", "")
      : hueBy === "room"
        ? courseHue(room || "بدون قاعة", "")
        : courseHue(code, title);

  /**
   * What a card's colour actually stands for.
   *
   * The hue is a hash of exactly these inputs, so the legend derives its swatch
   * from the same call rather than guessing — a chip can never show a colour the
   * grid does not use. The key is prefixed by mode because the two modes are
   * different alphabets: a focus held across the switch would be meaningless.
   */
  const hueIdentity = (r: FSchedule) => {
    if (hueBy === "instructor") {
      const name = instructorById.get(r.AdInstructorId)?.AdInstructorName || "بدون أستاذ";
      return { key: `i:${name}`, label: firstLast(name), hue: courseHue(name, ""), visiting: visitingIds.has(Number(r.AdInstructorId)) };
    }
    if (hueBy === "room") {
      const place = cleanWeekPlaceLabel(placeOf(r));
      return { key: `r:${place}`, label: place, hue: courseHue(place, ""), visiting: false };
    }
    const course = courseById.get(r.AdCourseId);
    const code = course?.CourseCode || r.AdCourseName || "—";
    const title = r.AdCourseName || course?.CourseName || code;
    return { key: `c:${code}·${title}`, label: title, hue: courseHue(code, title), visiting: false };
  };
  /** نصُّ الشريحة للعنوان وقارئ الشاشة: اسم الأستاذ ولاحقة «منتدب» إن كان منتدباً. */
  const legendText = (item: { label: string; visiting?: boolean }) => withVisitingSuffix(item.label, Boolean(item.visiting));

  /* The key to the week's colours, built from what is actually on screen and
     ordered by weight, so the course a reader is most likely hunting sits
     first. Rebuilt only when the rows or the colour's meaning change. */
  const hueLegend = useMemo(() => {
    const seen = new Map<string, { key: string; label: string; hue: number; count: number; visiting: boolean }>();
    filteredRows.forEach(r => {
      const id = hueIdentity(r);
      const found = seen.get(id.key);
      if (found) found.count += 1;
      else seen.set(id.key, { ...id, count: 1 });
    });
    return [...seen.values()].sort((a, b) => byArabic(a.label, b.label) || b.count - a.count);
  }, [filteredRows, hueBy, courseById, instructorById, visitingIds]);

  /* Arabic is written with and without its diacritics and with three shapes of
     alef, so a raw substring match makes the reader spell a name exactly as the
     catalogue happens to store it. Folding both sides means «الاذاعة» finds
     «الإذاعة». */
  const foldArabic = (value: string) =>
    String(value || "")
      .replace(/[ً-ْٰـ]/g, "")
      .replace(/[إأآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase()
      .trim();

  const legendShown = useMemo(() => {
    const needle = foldArabic(legendQuery);
    if (!needle) return hueLegend;
    return hueLegend.filter(item => foldArabic(item.label).includes(needle));
  }, [hueLegend, legendQuery]);

  /* The search only earns its place once the strip overflows; below that the
     chips are all visible and a box would be furniture. */
  const legendSearchable = hueLegend.length > 12;

  /* A focus is only meaningful against the rows it was chosen from: when the
     scope or the colour's meaning changes, the old key names nothing.
     The tools panel is no longer part of this: the key stands on its own now,
     so a focus can always be lifted from the same place it was set — the trap
     that made this reset necessary cannot occur. */
  useEffect(() => {
    setHueFocus(new Set());
    setHueHidden(new Set());
    setLegendQuery("");
  }, [hueBy, filterTerm, filterSection, filterCollege]);

  /* Applied to a card or a band while the legend holds a focus. Additive and
     self-contained — it neither reads nor writes the lens or the x-ray, so
     whatever those two mean is exactly what they meant before. */
  const hueFocusClass = (r: FSchedule) => {
    const key = hueKeyForRow(r);
    /* A folded layer wins over a focus: asking for a card to be out of the way
       and asking for it to be lit are contradictory, and the fold is the more
       recent, more deliberate instruction. */
    if (hueHidden.has(key)) return "hue-folded";
    // A pressed legend identity is a real view filter. Keeping every other
    // card merely dimmed made the rooms board look unchanged and forced the
    // reader to visually re-filter it themselves. Multiple pressed identities
    // remain additive; "عرض الكل" clears the set.
    return !hueFocus.size ? "" : hueFocus.has(key) ? "hue-lit" : "hue-folded";
  };

  /**
   * The list is a list, not a canvas. A folded legend identity must therefore
   * leave the list completely — the week and rooms can hide cards in-place,
   * but keeping hidden rows in the agenda left blank numbering/counts and made
   * the filter look broken. Build the agenda from the same hue identity the
   * three views share, so course / instructor / room filtering is identical.
   */
  const agendaRows = displayRows;
  /* Folding a layer away, and unfolding it. Presentation only — the row is on
     the board, in every count and every conflict scan, merely not drawn. */
  const toggleHueHidden = (key: string) =>
    setHueHidden(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  /* A single identity is the active visual filter. Choosing a different
     instructor, course, or room replaces the previous choice; choosing it
     again clears the filter. */
  const toggleHueFocus = (key: string) =>
    setHueFocus(current => current.has(key) ? new Set() : new Set([key]));

  /* Changing the identity family (professor/course/room) invalidates the
     selected key from the previous family. Start the new filter cleanly. */
  const changeHueBasis = (basis: "course" | "instructor" | "room") => {
    if (basis === hueBy) return;
    setHueBy(basis);
    setHueFocus(new Set());
  };

  /**
   * Arrows, because not every desk has a trackpad.
   *
   * The ribbon scrolls by wheel and by drag, but a plain two-button mouse has
   * neither a horizontal wheel nor a swipe — and the fade at the edge says
   * "there is more" without offering any way to reach it. These two buttons are
   * that way. They appear only while the ribbon actually overflows, and each
   * press moves it by most of a screenful so a long key can be crossed in a few
   * clicks.
   */


  /** A normal mouse wheel moves long filter ribbons horizontally on desktop. */
  const horizontalWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    const node = event.currentTarget;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || node.scrollWidth <= node.clientWidth) return;
    event.preventDefault();
    node.scrollLeft += event.deltaY;
  };

  /**
   * Colour as information.
   *
   * Every course keeps the same hue everywhere it appears, derived from its
   * code, so the eye can trace one course across five days without reading a
   * single word — and five concurrent lectures separate instantly. Red is never
   * assigned; it stays reserved for conflicts.
   */
  /* Colour assignment lives in utils/weekVisual — pure, shared, and under
     test. The comment on it there explains the FNV mixing and why the name
     joins the code. */

  const xraySelected = xrayId
    ? filteredRows.find((r) => r.id === xrayId) || null
    : null;
  useEffect(() => {
    if (!xraySelected || viewMode !== "list") return;
    const id = window.requestAnimationFrame(() => {
      xraySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(id);
  }, [xraySelected, viewMode]);
  const xraySharedDay = (a: FSchedule, b: FSchedule) =>
    days.some((d) => Boolean(a[d.key]) && Boolean(b[d.key]));
  const xrayTimeConnected = (a: FSchedule, b: FSchedule) => {
    if (!xraySharedDay(a, b)) return false;
    const gap = Math.max(
      0,
      Math.max(mins(a.fstarttime), mins(b.fstarttime)) -
        Math.min(mins(a.fendtime), mins(b.fendtime)),
    );
    return gap <= 30;
  };
  const xrayClass = (r: FSchedule) => {
    if (!xraySelected) return "";
    if (r.id === xraySelected.id) return "xray-origin";
    const rel: string[] = [];
    if (r.AdInstructorId === xraySelected.AdInstructorId) rel.push("professor");
    if (r.AdCourseId === xraySelected.AdCourseId) rel.push("course");
    if (sameRoom(r, xraySelected)) rel.push("room");
    if (xraySharedDay(r, xraySelected)) rel.push("day");
    if (xrayTimeConnected(r, xraySelected)) rel.push("time");
    return rel.length
      ? `xray-related ${rel.map((x) => `xray-${x}`).join(" ")}`
      : "xray-dim";
  };

  /**
   * The first answer during a drag is local and therefore instant.
   *
   * The server still refines it with the full university scope, but the card
   * no longer waits for three round trips before saying whether the visible
   * lecturer/room slot is free. This also protects a very quick drop: a known
   * local blocker can reject it before the remote explanation arrives.
   */
  const previewPhysicsTarget = (row: FSchedule, target: SchedulePhysicsTarget): SchedulePhysicsDecision => {
    const candidate = buildPhysicsTargetCandidate(row, target);
    const before = localPhysicsBlockers(row, row).length;
    const blockers = localPhysicsBlockers(row, candidate);
    const delta = blockers.length - before;
    const timingNote = historicalTimingNote(candidate);
    const targetLoad = rows.filter(item =>
      days.some(day => Boolean((candidate as any)[day.key]) && Boolean((item as any)[day.key])) &&
      mins(item.fstarttime) < mins(candidate.fendtime) && mins(item.fendtime) > mins(candidate.fstarttime)
    ).length;
    const ripple = {
      headline: blockers.length
        ? "غير متاح مبدئيًا — يوجد حجز ظاهر في هذا الموضع."
        : timingNote
          ? "الموضع متاح، لكنه خارج توقيت الأيام المعتاد."
          : "متاح مبدئيًا — أتأكد الآن من أثره على النطاق الكامل.",
      delta: {
        conflicts: delta,
        professorGap: 0,
        quality: blockers.length ? -4 : delta < 0 ? 3 : 0,
        dayPressure: Math.max(0, targetLoad - 1) * 4,
      },
      effects: blockers.length
        ? blockers.slice(0, 2).map(item => ({ tone: "warn", text: `${item.message} — ${item.detail}` }))
        : timingNote
          ? [
              { tone: "warn", text: timingNote },
              { tone: "good", text: "لا يظهر مانع في القاعة أو الأستاذ ضمن الجدول الحالي." },
            ]
          : [{ tone: "good", text: "لا يظهر مانع في القاعة أو الأستاذ ضمن الجدول الحالي." }],
    };
    const key = `${row.id}:${target.day}:${target.start}:${physicsRoomKey(target.room) ?? "week"}`;
    return buildDecision(
      key,
      ripple,
      null,
      null,
      blockers as any,
      blockers.length > 0,
      blockers[0] ? `${blockers[0].message} — ${blockers[0].detail}` : "",
    );
  };
  const confirmPhysicsTarget = async (
    row: FSchedule,
    target: SchedulePhysicsTarget,
    signal: AbortSignal,
  ): Promise<SchedulePhysicsDecision> => {
    const candidate = buildPhysicsTargetCandidate(row, target);
    const payload: any = { ...candidate };
    delete payload.id;
    delete payload.AdCourseName;
    const response = await fetchJson("/api/schedules/check-conflicts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, excludeId: row.id }),
      signal,
    });
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const conflicts = Array.isArray(response?.conflicts) ? response.conflicts : [];
    const local = previewPhysicsTarget(row, target);
    const key = `${row.id}:${Number((row as any).rev || 0)}:${Number(row.AdInstructorId || 0)}:${target.day}:${target.start}:${physicsRoomKey(target.room) ?? "week"}`;
    /* `item?.blocking !== false` was the wall that refused every green cell:
       no server conflict carries a `blocking` field at all, so the test was
       true for EVERY item — a hall's history, a rhythm remark, a travel note —
       and a drop with «لا يوجد تعارض» on its own card still bounced home. One
       predicate decides what may stop a move, the same one the refusal card
       and the classifier already use. */
    const blocking = conflicts.filter(isBlockingConflict);
    const decision = !conflicts.length ? { ...local, key, loading: false } : buildDecision(
      key,
      local.ripple,
      null,
      null,
      conflicts,
      blocking.length > 0,
      blocking[0] ? [blocking[0]?.message, blocking[0]?.detail].filter(Boolean).join(" — ") : "",
    );
    /* حماية الخريجين: من ردّ الفحص نفسه — المسار الفوري والمسار الغني يحملانه معاً (GraduateRead). */
    return response?.graduateImpact || response?.studentFit
      ? { ...decision, graduates: { impact: response.graduateImpact || null, fit: response.studentFit || null } }
      : decision;
  };

  /* Declared ahead of the drag layer because the drag layer reads it: while the
     keyboard holds a lecture, the pointer layer is off. */
  type KeyboardMove = { rowId: number; day: DayKey; start: string };
  const [keyMove, setKeyMove] = useState<KeyboardMove | null>(null);
  /* من لا يملك الكتابة (دور قراءة) أو فصلٌ مجمَّد أو جدولٌ عند التسجيل: لا رفعَ
     ولا رسمَ متفائلاً ثم تراجعاً؛ نفس الشرط يدخل توقيع البطاقة كي لا تبقى قابلة
     للسحب بعد وصول القفل ولا تبقى جامدة بعد زواله. */
  const dragBlocked = Boolean(approvalLock) || !canEditSchedule || (termFrozen && !practiceMode);
  const physics = useSchedulePhysics({
    disabled:
      mode !== "schedule" ||
      editor !== "index" ||
      (viewMode !== "week" && viewMode !== "rooms") ||
      presentationMode ||
      // The registrar holds the timetable: nothing may be lifted until it is
      // returned or accepted (the same reason the server gives, via ApprovalBar).
      dragBlocked ||
      // One card, one hand: while the keyboard is carrying a lecture the
      // pointer layer is switched off entirely, so a stray press cannot pick up
      // a second copy of the same thing.
      Boolean(keyMove),
    // Week only: keep the accepted physics constants, but never let a newly
    // measured RTL target pull the card opposite to the user's live X motion.
    preservePointerDirectionX: viewMode === "week",
    previewTarget: previewPhysicsTarget,
    confirmTarget: confirmPhysicsTarget,
    evaluateTarget: evaluatePhysicsTarget,
    onStart: (row) => {
      setPhysicsNotice("");
      /* A refusal describes the attempt that just failed. Lifting another card
         starts a new question, so the old answer must go - it was standing over
         three later moves and describing none of them. */
      setRefusal(null);
      const known = refusedCells.current.get(Number(row.id));
      setPhysicsField(known ? Object.fromEntries([...known].map(cell => [cell, "impossible"])) : {});
      setError(null);
      // Colleagues learn the card is in the air the moment it leaves the board,
      // not when it lands — which is the only window in which knowing helps.
      presence.send({ holding: { rowId: row.id, rev: Number((row as any).rev || 0) }, cell: null });
      beginRipple(row);
    },
    onDecision: (decision, target) => {
      if (!target || !decision) return;
      // Fired on target change, never per pixel — so this cannot flood the beat.
      presence.send({ cell: { day: target.day, start: target.start,
        ...((target as any).room ? { room: `${(target as any).room.code}|${(target as any).room.hall}` } : {}) } });
      setPhysicsField((prev) => {
        const cell = placementFieldKey(target.day as DayKey, target.start, physicsRoomKey(target.room));
        /* A local "impossible" is trustworthy - it saw the clash itself. A local
           "good" is only an absence of evidence, so it is not painted onto the
           trail until the server confirms it. */
        if (decision.loading && (decision.quality === "excellent" || decision.quality === "good")) return prev;
        return { ...prev, [cell]: decision.quality };
      });
      const base = decision.ripple || {};
      setRipple({
        ...base,
        loading: Boolean(decision.loading),
        rowId: Number(decision.key.split(":")[0]) || 0,
        targetDay: target.day,
        targetStart: target.start,
        headline: decision.summary,
        effects:
          base.effects ||
          decision.reasons.map((text) => ({
            tone:
              decision.quality === "suboptimal"
                ? "warn"
                : decision.quality === "excellent" ||
                    decision.quality === "good"
                  ? "good"
                  : "neutral",
            text,
          })),
      });
    },
    onDropRequest: (request) => {
      clearRipple();
      setRefusal(null);
      setPhysicsField({});
      presence.send({ holding: null, cell: null });
      const room = (request.target as any)?.room as { code: string; hall: string } | undefined;
      if (room) {
        // The rooms board: the square names a hall, so the landing carries one.
        void commitRoomMove(request.row, request.target.day as DayKey, request.target.start, room.code, room.hall);
        return;
      }
      if (isSamePlacement(request.row, request.sourceDay, request.target)) {
        setPhysicsNotice("");
        return;
      }
      void commitMove(request);
    },
    onCancel: () => {
      clearRipple();
      setPhysicsField({});
      presence.send({ holding: null, cell: null });
      setPhysicsNotice("تم إلغاء السحب دون حفظ أي تغيير.");
    },
    onInvalid: (decision, target) => {
      clearRipple();
      /* A refusal is the ground truth about that square. Wiping the whole field
         used to erase it too, so the square went back to looking available the
         moment the card returned - and a second attempt met the same wall. The
         refused square is kept, marked impossible, and it stays that way for
         the rest of the session. */
      const refusedRow = Number(decision?.key?.split(":")[0]) || 0;
      const refusedCell = target
        ? placementFieldKey(target.day as DayKey, target.start, physicsRoomKey((target as any).room))
        : "";
      if (refusedRow && refusedCell) {
        const known = refusedCells.current.get(refusedRow) || new Set<string>();
        known.add(refusedCell);
        refusedCells.current.set(refusedRow, known);
      }
      setPhysicsField(refusedCell ? { [refusedCell]: "impossible" } : {});
      presence.send({ holding: null, cell: null });
      /* The structured blockers, not the sentences built from them: the pieces
         are what make a short line possible. */
      const raw = Array.isArray(decision?.conflicts) && decision.conflicts.length
        ? decision.conflicts
        : (decision?.reasons || []).map((text: string) => ({ message: String(text) }));
      const list = condenseRefusalReasons(raw as any);
      const summary = decision?.summary || "هذا الموضع غير متاح وفق قواعد الجدول.";
      /* No blocking wall left after filtering means nothing actually refused
         this move — only advice did. Falling back to the decision summary here
         used to reprint that advice under «تعذّر النقل», which is how a remark
         about a hall's history ended up reading as a refusal. */
      if (list.length) setRefusal({ reasons: list, summary });
      else { setRefusal(null); setPhysicsNotice(summary); }
      /* The screen-reader line stays a sentence — one utterance, not four. */
      setPhysicsNotice(`رفض النقل: ${list.map(item => item.text).join(". ") || summary}`);
    },
  });
  const focusGeometryRef = useRef(focusMode);
  useEffect(() => {
    if (focusGeometryRef.current === focusMode) return;
    // Focus changes only the shell, but that still changes viewport geometry.
    // A pointer session must never carry source/target rects across that switch.
    // Cancel once, then every new gesture is measured from the current canvas.
    physics.cancel();
    clearRipple();
    setPhysicsField({});
    presence.send({ holding: null, cell: null });
    focusGeometryRef.current = focusMode;
  }, [focusMode, physics.cancel, presence]);

  /* Focus no longer accumulates feedback behind the fullscreen board. A stale
     success is cleared on entry; feedback produced while focused is rendered
     in the compact stack below and expires after it has been read. */
  useEffect(() => {
    if (focusMode) setMessage(null);
  }, [focusMode]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 5200);
    return () => window.clearTimeout(timer);
  }, [message]);

  const physicsOrigin = physics.state.row;
  /**
   * Whether a card is in the air.
   *
   * This used to be read as `physics.state.active` — a field the drag state has
   * never had (SchedulePhysics/types.ts declares `phase`, not `active`), and one
   * the compiler could not catch because the hook's return type degrades to
   * `any` at this call site. Every read was `undefined`, so the fan's Escape
   * guard never saw a live drag and the edge-autoscroll effect below returned on
   * its first line and never ran at all.
   */
  const physicsActive = Boolean(
    physicsOrigin &&
    physics.state.phase !== "idle" &&
    physics.state.phase !== "armed",
  );
  useEffect(() => {
    if (!focusExitPending) return;
    if (!focusMode) { setFocusExitPending(false); return; }

    // First cancel any live/armed gesture. The physics layer is portal-based;
    // keeping focus mounted here prevents its verdict from appearing against a
    // different geometry while the gesture is unwinding.
    if (physics.state.phase !== "idle") {
      physics.cancel();
      clearRipple();
      setPhysicsField({});
      presence.send({ holding: null, cell: null });
      return;
    }

    // Writes can finish a few frames after pointer-up and may surface a revision
    // clash. Give that response a short settlement window; if a clash appears,
    // focus stays mounted until the dialog is resolved, so the dialog is truly
    // above the focused board rather than "outside" it.
    if (pendingWriteIds.size || clash) return;
    const timer = window.setTimeout(() => {
      if (pendingWriteIds.size || clash) return;
      setFocusMode(false);
      setFocusExitPending(false);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [focusExitPending, focusMode, physics.state.phase, physics.cancel, pendingWriteIds.size, clash, presence]);
  /**
   * The grid walks with the drag.
   *
   * A lecture at eight in the morning could never reach seven in the evening
   * in one gesture — the pointer hit the window's edge and stopped. While a
   * drag is live, holding the pointer inside the last ~48px of the viewport's
   * top or bottom scrolls the page, and near the surface's side edges scrolls
   * the week sideways; speed grows the deeper into the edge the pointer sits.
   */
  useEffect(() => {
    if (!physicsActive) return;
    let pointerX = -1, pointerY = -1, frame = 0;
    const surface = document.querySelector<HTMLElement>(".week-scroll-main, .rooms-main-scroll") || document.querySelector<HTMLElement>(".week-surface");
    const EDGE = 48, TOP_GUARD = 72, MAX_STEP = 24;
    const follow = (event: PointerEvent) => { pointerX = event.clientX; pointerY = event.clientY; };
    const tick = () => {
      if (pointerY >= 0) {
        const vh = window.innerHeight;
        if (pointerY < TOP_GUARD + EDGE) {
          window.scrollBy(0, -Math.ceil(MAX_STEP * Math.min(1, (TOP_GUARD + EDGE - pointerY) / EDGE)));
        } else if (pointerY > vh - EDGE) {
          window.scrollBy(0, Math.ceil(MAX_STEP * Math.min(1, (pointerY - (vh - EDGE)) / EDGE)));
        }
        if (surface) {
          const rect = surface.getBoundingClientRect();
          let scrolledHorizontally = false;
          if (pointerX < rect.left + EDGE && pointerX > rect.left - 8) {
            surface.scrollBy(-Math.ceil(MAX_STEP * Math.min(1, (rect.left + EDGE - pointerX) / EDGE)), 0);
            scrolledHorizontally = true;
          } else if (pointerX > rect.right - EDGE && pointerX < rect.right + 8) {
            surface.scrollBy(Math.ceil(MAX_STEP * Math.min(1, (pointerX - (rect.right - EDGE)) / EDGE)), 0);
            scrolledHorizontally = true;
          }
          // Horizontal auto-scroll moves the slot rectangles under a stationary
          // pointer. Refresh the existing hit-test in BOTH week and rooms so
          // magnetism never keeps pulling toward the pre-scroll rectangle.
          // This preserves the current spring/damping/magnetism values; only
          // the target geometry is kept current while the canvas itself moves.
          if (scrolledHorizontally) physics.refreshTarget();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", follow, { passive: true });
    frame = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", follow);
      cancelAnimationFrame(frame);
    };
  }, [physicsActive, physics.refreshTarget]);
  /**
   * The watchdog over a drag that never ended.
   *
   * Every ordinary ending — a drop, an escape, a refusal — clears the carried
   * state on its way out. An extraordinary one does not: a tab switched
   * mid-flight pauses the animation frame that would have finished the settle,
   * so the gesture simply stops, and the screen goes on believing a card is
   * still in the air. That belief is not cosmetic — it is the flag the live
   * channel reads to decide the reader is busy, so a schedule that thinks it is
   * mid-drag stops accepting a colleague's changes entirely, silently, until
   * the page is reloaded.
   *
   * So: if the physics has been at rest for a beat while this screen still
   * thinks a card is travelling, the belief is wrong and is dropped. The delay
   * is what keeps it from firing inside the first frame of a real drag.
   */
  useEffect(() => {
    if (!physics.supported || !draggingId || physics.state.phase !== "idle") return;
    const timer = window.setTimeout(() => clearRipple(), 500);
    return () => window.clearTimeout(timer);
  }, [physics.supported, physics.state.phase, draggingId]);
  /**
   * One compact before/after sentence, built from the same live target the
   * physics layer is judging. It replaces the generic drag hint in-place, so
   * the grid never jumps and no second floating panel competes with the
   * existing verdict HUD.
   */
  const dragComparison = useMemo(() => {
    const row = physics.state.row;
    const target = physics.state.target;
    if (!row || !target) return null;
    const candidate: any = buildPhysicsTargetCandidate(row, target);
    const targetRoom = (target as any)?.room as { code?: string; hall?: string } | undefined;
    const place = targetRoom
      ? ([targetRoom.code, targetRoom.hall].filter(Boolean).join("/") || "بلا قاعة")
      : ([row.AdRoomCode, row.AdRoomHall].filter(Boolean).join("/") || "بلا قاعة");
    const partyCount = multiSelect.has(row.id) ? multiSelect.size : 1;
    return {
      before: `${arabicDays(row) || "بلا يوم"} · ${formatScheduleTimeRange(row.fstarttime, row.fendtime)}`,
      after: `${arabicDays(candidate) || target.label} · ${formatScheduleTimeRange(candidate.fstarttime, candidate.fendtime)}`,
      place,
      partyCount,
    };
  }, [
    physics.state.row,
    physics.state.target?.day,
    physics.state.target?.start,
    physics.state.target?.label,
    multiSelect,
  ]);
  /**
   * The grid answers the held card.
   *
   * While a lecture is carried, the appointments that sit where it would land
   * step aside — the ones above lift, the ones below settle — so the space it
   * is about to occupy is visible before the finger lets go. Nothing is moved
   * in the data; this is the same reasoning the decision panel is doing, said
   * in motion instead of in numbers.
   */
  const displacedByDrag = useMemo(() => {
    const target = physics.state.target;
    const carried = physics.state.row;
    if (!target || !carried) return new Map<number, "up" | "down">();
    const span = Math.max(30, mins(carried.fendtime) - mins(carried.fstarttime));
    const from = mins(target.start);
    const to = from + span;
    const shifts = new Map<number, "up" | "down">();
    for (const row of weekRows) {
      if (row.id === carried.id) continue;
      if (!(row as any)[target.day]) continue;
      const start = mins(row.fstarttime);
      const end = mins(row.fendtime);
      if (start >= to || end <= from) continue;
      shifts.set(row.id, start < from ? "up" : "down");
    }
    return shifts;
  }, [physics.state.target, physics.state.row, weekRows]);

  const physicsRelationClass = (r: FSchedule) => {
    if (!physicsActive || !physicsOrigin) return "";
    if (r.id === physicsOrigin.id) return "physics-origin";
    const shift = displacedByDrag.get(r.id);
    if (shift) return `physics-displaced physics-shift-${shift}`;
    const rel = relatedness(r, physicsOrigin),
      tags = Object.entries(rel)
        .filter(([, v]) => v)
        .map(([k]) => `physics-rel-${k}`);
    return tags.length ? `physics-related ${tags.join(" ")}` : "physics-dim";
  };
  /**
   * Where this lecture would sit best, shown while it is still in the air.
   *
   * The grid already says "here is bad" once the pointer arrives. Saying "here
   * are the three best" before the pointer goes anywhere turns a search into a
   * choice. The scoring is deliberately local and instant — no request, no
   * waiting — and only counts things that are certainly true: a clash with the
   * same instructor or the same hall, the gap it leaves in the instructor's
   * day, and whether the length matches what the day expects.
   */
  /**
   * The whole week judged at the moment the card leaves the grid.
   *
   * Waiting for the pointer to arrive before saying "not here" makes the search
   * a guessing game: the coordinator drags across four squares, is refused four
   * times, and learns the rule one refusal at a time. So every square is judged
   * at once, the instant the card is lifted — the ones that cannot take it are
   * shaded and say why, and the three best are ranked.
   *
   * This is a local reading and it stays modest about it: it refuses only what
   * is certainly true from data already on screen — the same instructor or the
   * same hall already busy in that hour, or a lecture too long to finish before
   * the grid ends. Everything subtler stays the server's judgement when the
   * pointer actually arrives, and the server remains the only thing that can
   * block a save.
   */
  const dragFieldIdle = physics.state.phase === "idle" || physics.state.phase === "armed";
  const dragField = useMemo(() => {
    const blocked = new Map<string, string>();
    const tier = new Map<string, "free" | "room" | "blocked">();
    const suggestions: Array<{ day: DayKey; start: string; score: number; roomKey?: string }> = [];
    const carried = physics.state.row;
    // «armed» ضغطةٌ لم تصر سحباً (نقرةٌ تفتح الموعد غالباً): لا نحسب الحقل لها، بل حين يبدأ السحب فعلاً.
    if (!carried || dragFieldIdle) return { blocked, tier, suggestions };

    const instructorRows = rows.filter(item =>
      item.id !== carried.id && Boolean(carried.AdInstructorId) && item.AdInstructorId === carried.AdInstructorId);
    const roomTargets = new Map<string, { key: string; code: string; hall: string }>();
    if (viewMode === "rooms") {
      rows.forEach(item => {
        const identity = roomIdentity(item.AdRoomCode, item.AdRoomHall);
        if (!identity.buildingKey && !identity.hallKey) return;
        if (!roomTargets.has(identity.key)) {
          roomTargets.set(identity.key, {
            key: identity.key,
            code: String(item.AdRoomCode ?? "").trim(),
            hall: String(item.AdRoomHall ?? "").trim(),
          });
        }
      });
      if (rows.some(item => {
        const identity = roomIdentity(item.AdRoomCode, item.AdRoomHall);
        return !identity.buildingKey && !identity.hallKey;
      })) roomTargets.set("|", { key: "|", code: "", hall: "" });
    }

    const scoreAt = (day: DayKey, from: number, to: number) => {
      let score = 100;
      const sameDay = instructorRows
        .filter(item => Boolean((item as any)[day]))
        .map(item => ({ from: mins(item.fstarttime), to: mins(item.fendtime) }));
      if (sameDay.length) {
        const nearest = Math.min(...sameDay.map(other =>
          other.to <= from ? from - other.to : other.from >= to ? other.from - to : 0));
        score -= Math.min(40, Math.round(nearest / 15) * 4);
      } else {
        score -= 12;
      }
      // The regulation gives 50 minutes on Sun/Tue/Thu and 80 on Mon/Wed.
      if (to - from !== expectedMinutesForDay(day as RegDayKey)) score -= 18;
      if (from < 8 * 60 || from >= 14 * 60) score -= 8;
      return score;
    };

    const readTarget = (day: DayKey, slot: string, room?: { key: string; code: string; hall: string }) => {
      const key = placementFieldKey(day, slot, room?.key);
      const from = mins(slot);
      const target: SchedulePhysicsTarget = {
        day, start: slot, label: days.find(item => item.key === day)?.label || "",
        ...(room ? { room: { code: room.code, hall: room.hall } } : {}),
      };
      const candidate = buildPhysicsTargetCandidate(carried, target);
      /* Measure the lecture the way the MOVE will actually shape it.
         A move between day families rewrites the length — fifty minutes on
         Sun/Tue/Thu, eighty on Mon/Wed — so testing the carried length against
         the end of the day painted the last columns red while the move itself
         succeeded and the card correctly read «متاح». The paint and the verdict
         now measure the same appointment. */
      const to = Math.max(mins(candidate.fendtime), from + 1);
      if (to > gridWindow.end) {
        blocked.set(key, "المحاضرة أطول من الوقت المتبقي في هذا اليوم");
        tier.set(key, "blocked");
        return;
      }
      const blockers = localPhysicsBlockers(carried, candidate);
      const instructorClash = blockers.find(item => item.type === "instructor");
      const roomClash = blockers.find(item => item.type === "room");
      if (instructorClash) {
        blocked.set(key, `${instructorClash.message} — ${instructorClash.detail}`);
        tier.set(key, "blocked");
        return;
      }
      if (roomClash) {
        blocked.set(key, `${roomClash.message} — ${roomClash.detail}`);
        // In week view an occupied current room means "this hour can work in a
        // different room". On the rooms board the square IS that exact room,
        // so an occupied square is a wall, never an amber invitation.
        tier.set(key, viewMode === "rooms" ? "blocked" : "room");
        return;
      }
      tier.set(key, "free");
      suggestions.push({ day, start: slot, score: scoreAt(day, from, to), ...(room ? { roomKey: room.key } : {}) });
    };

    for (const day of days) {
      for (const slot of timeSlots) {
        if (viewMode === "rooms") {
          roomTargets.forEach(room => readTarget(day.key as DayKey, slot, room));
        } else {
          readTarget(day.key as DayKey, slot);
        }
      }
    }
    suggestions.sort((a, b) => b.score - a.score);
    return { blocked, tier, suggestions: suggestions.slice(0, 3) };
  }, [physics.state.row, dragFieldIdle, rows, viewMode, timeSlots, gridWindow, localPhysicsBlockers]);
  const dragSuggestions = dragField.suggestions;
  const suggestionRank = useMemo(() => {
    const map = new Map<string, number>();
    dragSuggestions.forEach((item, index) => map.set(placementFieldKey(item.day, item.start, item.roomKey), index + 1));
    return map;
  }, [dragSuggestions]);
  /** Why this square cannot take the carried card, for its tooltip. */
  /**
   * ── The decision field ────────────────────────────────────────────────────
   *
   * The engine that judges a placement already exists; it just never spoke
   * until the card was already in the air. So a coordinator learned that
   * eleven o'clock was a bad idea by dragging there, reading the verdict, and
   * dragging back — the answer arrived after the question had been acted on.
   *
   * Opening a lecture's reading panel now asks the same engine about the whole
   * week at once, and the empty squares answer in place: where this lecture
   * would sit well, where it would sit badly, and where it cannot sit at all.
   * The reasoning is identical to the one the drag uses — the same instructor,
   * the same hall, the same day-end, the same closeness-to-their-other-lectures
   * scoring — because it is the same code path, only asked earlier.
   *
   * It is deliberately a *reading*: it paints nothing over the lectures
   * themselves, adds no control, and disappears the moment the panel closes or
   * a real drag begins, when the live evaluation takes over.
   */
  type PlacementReading = { tier: "excellent" | "good" | "fair" | "blocked"; why: string };
  /**
   * One reading of one placement — the single source of truth for "how good
   * would this lecture be here?".
   *
   * Both surfaces that ask the question ahead of time go through this: the
   * decision field that paints the whole week when a lecture is opened, and the
   * keyboard move that reports each step as the arrows walk it around. Neither
   * owns a copy of the reasoning, so the two can never disagree — and neither
   * competes with the live drag, which asks the server and therefore knows more.
   */
  const readPlacement = useCallback((row: FSchedule, day: DayKey, slot: string): PlacementReading => {
    const span = Math.max(30, mins(row.fendtime) - mins(row.fstarttime));
    const from = mins(slot);
    const to = from + span;
    const nameOf = (item: FSchedule) =>
      item.AdCourseName || courseById.get(item.AdCourseId)?.CourseName || "موعد آخر";
    if (to > gridWindow.end)
      return { tier: "blocked", why: "المحاضرة أطول من الوقت المتبقي في هذا اليوم" };
    const clash = (test: (item: FSchedule) => boolean) =>
      rows.find(item =>
        item.id !== row.id && test(item) && (item as any)[day] &&
        mins(item.fstarttime) < to && mins(item.fendtime) > from);
    const busyInstructor = row.AdInstructorId
      ? clash(item => item.AdInstructorId === row.AdInstructorId) : undefined;
    if (busyInstructor)
      return { tier: "blocked", why: `الأستاذ مرتبط بـ${nameOf(busyInstructor)} ${scheduleClockForDisplay(busyInstructor.fstarttime)}` };
    const busyHall = row.AdRoomCode
      ? clash(item => sameRoom(item, row)) : undefined;
    if (busyHall)
      return { tier: "blocked", why: `القاعة محجوزة لـ${nameOf(busyHall)} ${scheduleClockForDisplay(busyHall.fstarttime)}` };

    /* Same scoring the drag uses, in the same order of importance. */
    let score = 100;
    const reasons: string[] = [];
    const sameDay = rows
      .filter(item => item.id !== row.id && row.AdInstructorId && item.AdInstructorId === row.AdInstructorId && (item as any)[day])
      .map(item => ({ from: mins(item.fstarttime), to: mins(item.fendtime) }));
    if (sameDay.length) {
      const nearest = Math.min(...sameDay.map(other =>
        other.to <= from ? from - other.to : other.from >= to ? other.from - to : 0));
      score -= Math.min(40, Math.round(nearest / 15) * 4);
      reasons.push(nearest === 0 ? "ملاصق لمحاضرة أخرى للأستاذ" : `فراغ ${countOf(nearest, AR.minute)} عن أقرب محاضرة للأستاذ`);
    } else {
      score -= 12;
      reasons.push("يوم جديد للأستاذ — يكلّف انتقالاً");
    }
    const label = days.find(d => d.key === day)?.label || "";
    // مصدرٌ واحد مع اللائحة والسحب: 50 دقيقة للأحد/الثلاثاء/الخميس و80 للاثنين/الأربعاء.
    const expected = expectedMinutesForDay(day as RegDayKey);
    if (span !== expected) { score -= 18; reasons.push(`طول غير معتاد ليوم ${label}`); }
    if (from < 8 * 60 || from >= 14 * 60) { score -= 8; reasons.push("خارج ذروة اليوم الدراسي"); }
    const tier = score >= 88 ? "excellent" : score >= 70 ? "good" : "fair";
    return {
      tier,
      why: `${tier === "excellent" ? "ممتاز" : tier === "good" ? "جيد" : "ممكن بتنازل"} — ${reasons.join(" · ")}`,
    };
  }, [rows, gridWindow, courseById]);

  const decisionField = useMemo(() => {
    const field = new Map<string, PlacementReading>();
    const row: FSchedule | null =
      viewMode === "week" && !physicsActive && !saving && context?.selected
        ? rows.find(item => item.id === context.selected.id) || null
        : null;
    if (!row || !row.fstarttime || !row.fendtime) return field;
    const carriedDays = days.filter(d => Boolean((row as any)[d.key])).map(d => d.key as DayKey);
    for (const day of days) {
      for (const slot of timeSlots) {
        if (carriedDays.includes(day.key as DayKey) && slot === row.fstarttime) continue;
        field.set(`${day.key}:${slot}`, readPlacement(row, day.key as DayKey, slot));
      }
    }
    return field;
  }, [viewMode, physicsActive, saving, context?.selected?.id, rows, timeSlots, readPlacement]);

  /**
   * ── Keyboard move ─────────────────────────────────────────────────────────
   *
   * A second road to the same place, never a second engine. Space picks a
   * focused lecture up, the arrows walk it, Enter puts it down through
   * `commitMove` — the identical function the pointer uses, so the conflict
   * rules, the optimistic paint, the undo entry and the live broadcast are all
   * literally the same code.
   *
   * The two roads are mutually exclusive on purpose. While a lecture is held by
   * the keyboard the drag layer is switched off, so a stray pointer cannot pick
   * up a second copy of the same card; and a lecture already in the air under a
   * pointer cannot be picked up by Space. One card, one hand, always.
   */
  const keyMoveRow = useMemo(
    () => (keyMove ? rows.find(row => row.id === keyMove.rowId) || null : null),
    [keyMove, rows],
  );
  const keyMoveReading = useMemo(
    () => (keyMove && keyMoveRow ? readPlacement(keyMoveRow, keyMove.day, keyMove.start) : null),
    [keyMove, keyMoveRow, readPlacement],
  );
  /* What a screen reader is told, and the only announcement this mode makes. */
  const [keyMoveSay, setKeyMoveSay] = useState("");

  const pickUpWithKeyboard = useCallback((row: FSchedule) => {
    if (dragBlocked) { if (approvalLock) setPhysicsNotice(approvalLock); return; }
    if (!canEditSchedule || saving) return;
    if (physics.state.phase !== "idle") return;      // a pointer already holds something
    if (viewMode !== "week") {
      // Space على بطاقة القاعات كان صامتاً: القاعة هدفٌ مكانيٌّ لا تبلغه الأسهم، فنقول ذلك.
      setPhysicsNotice("في عرض القاعات يُنقل الموعد بالسحب (فأرة أو إصبع). النقل بالمفاتيح متاح في العرض الأسبوعي.");
      return;
    }
    const day = (days.find(d => Boolean((row as any)[d.key]))?.key || "fsunday") as DayKey;
    setKeyMove({ rowId: row.id, day, start: row.fstarttime });
    presence.send({ holding: { rowId: row.id, rev: Number((row as any).rev || 0) },
      cell: { day, start: row.fstarttime } });
    const title = row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "الموعد";
    setKeyMoveSay(`تم التقاط ${title}. استخدم الأسهم للتحريك، Enter للتنفيذ، Esc للإلغاء.`);
  }, [dragBlocked, approvalLock, canEditSchedule, saving, physics.state.phase, viewMode, courseById, presence]);

  const cancelKeyboardMove = useCallback(() => {
    setKeyMove(null);
    presence.send({ holding: null, cell: null });
    setKeyMoveSay("أُلغي النقل؛ لم يتغير شيء.");
  }, [presence]);

  const stepKeyboardMove = useCallback((axis: "time" | "day", delta: number) => {
    setKeyMove(current => {
      if (!current) return current;
      const announce = (next: { day: DayKey; start: string }) => {
        presence.send({ cell: { day: next.day, start: next.start } });
        return next;
      };
      if (axis === "time") {
        const next = mins(current.start) + delta * SCHEDULE_SLOT_MINUTES;
        if (next < gridWindow.start || next > gridWindow.end - SCHEDULE_SLOT_MINUTES) return current;
        return announce({ ...current, start: timeFromMins(next) });
      }
      const index = days.findIndex(d => d.key === current.day);
      const target = index + delta;
      if (target < 0 || target >= days.length) return current;
      return announce({ ...current, day: days[target].key as DayKey });
    });
  }, [gridWindow, presence]);

  const commitKeyboardMove = useCallback(() => {
    if (!keyMove || !keyMoveRow) return;
    if (keyMoveReading?.tier === "blocked") {
      setKeyMoveSay(`غير متاح — ${keyMoveReading.why}`);
      return;
    }
    const sourceDay = (days.find(d => Boolean((keyMoveRow as any)[d.key]))?.key || keyMove.day) as DayKey;
    const label = days.find(d => d.key === keyMove.day)?.label || "";
    setKeyMove(null);
    presence.send({ holding: null, cell: null });
    // لا نعلن «تم» قبل أن يؤكد الخادم: الإعلان الحقيقي يأتي من رسالة النجاح/الخطأ نفسها.
    setKeyMoveSay(`جارٍ نقل الموعد إلى ${label} ${scheduleClockForDisplay(keyMove.start)}.`);
    // The same door as a drag: same checks, same undo, same broadcast.
    void commitMove({
      row: keyMoveRow,
      sourceDay: sourceDay as any,
      target: { day: keyMove.day as any, start: keyMove.start, label },
      decision: null,
    } as any);
  }, [keyMove, keyMoveRow, keyMoveReading]);

  /* بطاقةٌ محمولة لم يعد لها صف (حذفه زميل/بدّلت العرض أو النطاق): تُترك فوراً،
     وإلا بقيت طبقة المؤشر مطفأة والتقاط المفاتيح يبتلع الأسهم وEnter في الصفحة. */
  useEffect(() => {
    if (!keyMove) return;
    if (!keyMoveRow || viewMode !== "week" || editor !== "index") {
      setKeyMove(null);
      presence.send({ holding: null, cell: null });
      setKeyMoveSay("أُلغي النقل؛ لم يعد الموعد متاحاً هنا.");
    }
  }, [keyMove, keyMoveRow, viewMode, editor, presence]);
  useEffect(() => { setKeyMove(null); }, [filterCollege, filterSection, filterTerm]);

  /* The arrows belong to the held card and to nothing else while it is held. */
  useEffect(() => {
    if (!keyMove) return;
    const rtl = document.documentElement.dir !== "ltr";
    const onKey = (event: KeyboardEvent) => {
      const element = document.activeElement as HTMLElement | null;
      if (element && (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.isContentEditable)) return;
      switch (event.key) {
        case "ArrowUp": event.preventDefault(); stepKeyboardMove("time", -1); return;
        case "ArrowDown": event.preventDefault(); stepKeyboardMove("time", 1); return;
        // The columns are read in the page's own direction: in Arabic the day
        // to the visual left is the LATER day, so the arrows follow the grid
        // rather than an assumption about which way "next" points.
        case "ArrowLeft": event.preventDefault(); stepKeyboardMove("day", rtl ? 1 : -1); return;
        case "ArrowRight": event.preventDefault(); stepKeyboardMove("day", rtl ? -1 : 1); return;
        case "Enter": event.preventDefault(); commitKeyboardMove(); return;
        case "Escape": event.preventDefault(); event.stopPropagation(); cancelKeyboardMove(); return;
        case " ": case "Spacebar": event.preventDefault(); cancelKeyboardMove(); return;
        default: return;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [keyMove, stepKeyboardMove, commitKeyboardMove, cancelKeyboardMove]);

  /* A held card announces where it now points, once per step. */
  useEffect(() => {
    if (!keyMove || !keyMoveReading) return;
    const label = days.find(d => d.key === keyMove.day)?.label || "";
    setKeyMoveSay(`${label} ${scheduleClockForDisplay(keyMove.start)} — ${keyMoveReading.why}`);
  }, [keyMove?.day, keyMove?.start, keyMoveReading?.why]);

  const slotBlockReason = (day: DayKey, start: string) => dragField.blocked.get(`${day}:${start}`) || "";
  /* The field's own class and sentence for a square. A live drag always wins:
     the moment a card is actually carried, the server-backed evaluation is the
     better answer and this reading steps aside. */
  const decisionSlot = (day: DayKey, start: string) => decisionField.get(`${day}:${start}`) || null;

  /**
   * @param room  "code|hall" on the rooms board, nothing on the week grid.
   *
   * The room is not optional decoration. A square on the week grid is named by
   * a day and an hour, and that pair is unique. On the rooms board the SAME
   * pair exists once per hall — measured on the live board, «الأحد 08:00»
   * belongs to ten different squares — so a target matched on day and hour
   * alone lit all ten at once. The week highlighted one square under the
   * pointer; the rooms board lit a whole column across rooms the card was
   * nowhere near, and that is the entire difference in how the two felt.
   */
  const physicsSlotClass = (day: DayKey, start: string, room?: string) => {
    const roomKey = room === undefined
      ? undefined
      : (() => {
          const [code = "", hall = ""] = room.split("|");
          return roomIdentity(code, hall).key;
        })();
    const key = placementFieldKey(day, start, roomKey);
    const rank = suggestionRank.get(key);
    // Lifting the card shades every square the local reading has ruled out, so
    // the shape of what is free is visible before the pointer goes anywhere.
    // Where the server has since given a verdict for a square the pointer
    // actually visited, that verdict wins — it knows rules this reading cannot.
    const sampled = physicsField[key] || (dragField.blocked.has(key) ? "impossible" : "");
    const shade = dragField.tier.get(key);
    const target = physics.state.target;
    const targetRoomKey = physicsRoomKey(target?.room);
    const active =
      target?.day === day &&
      target?.start === start &&
      (roomKey === undefined ? targetRoomKey === undefined : targetRoomKey === roomKey);
    /* A green square is a promise the save will succeed, so it is withheld
       until the server has actually said so. While the verdict is in flight the
       target reads as "under review" - never as approval. */
    const live = physics.state.decision?.quality || sampled || "unknown";
    const awaiting = Boolean(physics.state.decision?.loading);
    const quality = active
      ? (awaiting && (live === "excellent" || live === "good") ? "pending" : live)
      : sampled || "";
    return `${active ? `physics-target physics-${quality}` : ""} ${sampled ? `gravity-slot gravity-${sampled}` : ""} ${shade ? `field-tier tier-${shade}` : ""} ${rank ? `suggested-slot suggested-${rank}` : ""}`.trim();
  };
  /* لوحة القاعات (RoomsBoard.tsx): هندسةُ المربّعات تُحسب مرةً لكل نافذةٍ زمنية، ومعالجاتُها في مرجعٍ ثابتٍ يُحدَّث كل تصيير
     فلا تتقادم داخل المربّعات المحفوظة، وإسقاطُ البطاقة كذلك. */
  const roomsSlotGeo = useMemo(() => {
    const timelineWidth = weekStripConfig.timelineWidth;
    const pctAt = (minutesAt: number) => (weekStripOffset(minutesAt) / timelineWidth) * 100;
    const spanAt = (from: number, to: number) => Math.max(0.18, ((weekStripOffset(to) - weekStripOffset(from)) / timelineWidth) * 100);
    return buildRoomsSlotGeo(timeSlots, mins, pctAt, spanAt, SCHEDULE_SLOT_MINUTES, SCHEDULE_DAY_END_TIME);
  }, [timeSlots, weekStripConfig, gridWindow]);
  const roomsSlotHandlers = useRef<RoomsSlotHandlers>({ down: () => undefined, enter: () => undefined });
  roomsSlotHandlers.current = {
    down: (e, at) => {
      if (physicsActive || e.target !== e.currentTarget || e.button !== 0) return;
      paintRef.current = { day: at.day as DayKey, anchor: mins(at.slot), roomCode: at.roomCode, roomHall: at.roomHall, trackKey: at.trackKey };
      setPaint({ day: at.day as DayKey, from: at.slot, to: timeFromMins(mins(at.slot) + SCHEDULE_SLOT_MINUTES), roomCode: at.roomCode, roomHall: at.roomHall, trackKey: at.trackKey });
    },
    enter: at => {
      if (physicsActive) return;
      const stroke = paintRef.current;
      if (!stroke || stroke.day !== at.day || stroke.trackKey !== at.trackKey) return;
      const here = mins(at.slot);
      setPaint({
        day: at.day as DayKey,
        from: timeFromMins(Math.min(stroke.anchor, here)),
        to: timeFromMins(Math.max(stroke.anchor, here) + SCHEDULE_SLOT_MINUTES),
        roomCode: at.roomCode, roomHall: at.roomHall, trackKey: at.trackKey,
      });
    },
  };
  const roomsDropRef = useRef<(building: string, hall: string, day: DayKey) => (e: React.DragEvent<HTMLDivElement>) => Promise<void>>(() => async () => undefined);
  const roomsNowRef = useRef<RoomsNowSource>({ minutes: 0, start: 0, end: 0, pct: () => 0, clock: () => "" });
  /**
   * The live radar: collisions and regulation notes, read on every change.
   *
   * Both readings are local and instant — no request, no debounce — so the
   * numbers in the toolbar are always the numbers on the board. The clash scan
   * knows the combined-delivery exemption the server knows, and the notes are
   * the same review the approval sheet prints, run quietly on the open scope.
   * The colliding cards themselves wear the ring in every view.
   */
  const boardPlaceholderIds = useMemo(() => placeholderInstructorIds(instructorById.values()), [instructorById]);
  const localClash = useMemo(() => fastConflictScan(filteredRows, { placeholderInstructorIds: boardPlaceholderIds }), [filteredRows, boardPlaceholderIds]);
  /**
   * ── التعارض مع خارج النطاق، على اللوحة نفسها ────────────────────────────
   *
   * The scan above is instant because it reads what the browser already holds
   * — and the browser holds one scope. A lecture of another department in the
   * same hall at the same hour therefore produced no ring at all, and the
   * refusal only surfaced later, when someone opened that appointment to save
   * it. The engine was never scope-blind; the board was.
   *
   * The server answers the half the board cannot see — the ids of rows here
   * that collide with something elsewhere, and one sentence per row saying
   * with whom. It is asked once per scope and re-asked when the rows change,
   * never per keystroke, and a failure is silent: the board falls back to what
   * it can prove by itself rather than claiming a clean schedule.
   */
  const [outsideClash, setOutsideClash] = useState<{ ids: number[]; pairs: number; notes: Record<number, string> }>({ ids: [], pairs: 0, notes: {} });
  useEffect(() => {
    if (!filterCollege || !filterTerm) { setOutsideClash({ ids: [], pairs: 0, notes: {} }); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ collegeId: String(filterCollege), termId: String(filterTerm) });
        if (filterSection) query.set("sectionId", String(filterSection));
        const data = await fetchJson(`/api/schedules/outside-clashes?${query.toString()}`, { signal: controller.signal });
        setOutsideClash({
          ids: Array.isArray(data?.ids) ? data.ids.map(Number).filter(Boolean) : [],
          pairs: Number(data?.pairs || 0),
          notes: data?.notes && typeof data.notes === "object" ? data.notes : {},
        });
      } catch (issue: any) {
        if (issue?.name !== "AbortError") setOutsideClash({ ids: [], pairs: 0, notes: {} });
      }
    }, 400);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [filterCollege, filterSection, filterTerm, rows]);
  /* One reading for every view: the week, the halls board, the list, the
     radar count and the command palette all read `liveClash`, so the two
     halves are joined here once instead of at each of them. */
  /* سببُ الحلقة يُكتب على الصفّ (rowClashReasons): يحتاج الصفَّ المقابل باسمه. */
  const clashRowById = useMemo(() => new Map(filteredRows.map(row => [Number(row.id), row] as const)), [filteredRows]);
  const liveClash = useMemo(() => {
    if (!outsideClash.ids.length) return localClash;
    const ids = new Set(localClash.ids);
    outsideClash.ids.forEach(id => ids.add(id));
    return { ...localClash, ids, pairs: localClash.pairs + outsideClash.pairs };
  }, [localClash, outsideClash]);
  /**
   * What changed under the settled schedule while nobody was looking.
   *
   * Asked for once per department and re-asked only when the live feed says
   * some schedule somewhere was written. It is silent by construction: the
   * state is null until the server has something to report, and the strip below
   * does not exist at all until then. A banner that is always present is a
   * banner nobody reads.
   */
  const [drift, setDrift] = useState<any>(null);
  const [driftOpen, setDriftOpen] = useState(false);
  /* The department's learned rhythm is deliberately NOT shown. It is working
     knowledge, not a headline: the engine already obeys it, and a person who
     breaks it is told at the moment they break it. Reading the habit back at
     someone who has kept it for ten years tells them nothing they do not know
     and costs a permanent strip on their board. */
  /** What the department's own instructors have said, and not yet been answered. */
  const [inbox, setInbox] = useState<any[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady || !filterCollege) { setDrift(null); return; }
    let alive = true;
    const cancelIdle = whenIdle(() => {
      /* The term being read goes with the question: a settled term's drift is
         only worth saying while that term is the one on screen. */
      void fetch(`/api/intelligence/settled-drift?collegeId=${filterCollege}&sectionId=${filterSection}&termId=${filterTerm || 0}`,
        { credentials: "include" })
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
          if (!alive) return;
          setDrift(data?.watching && data.total ? data : null);
        })
        .catch(() => undefined);
    });
    return () => { alive = false; cancelIdle(); };
    // liveFeedSerial changes when the live channel reports a write anywhere.
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm, liveFeedSerial]);
  const loadInbox = useCallback(() => {
    if (mode !== "schedule" || !workspaceReady || !filterCollege || !filterTerm) { setInbox([]); return; }
    void fetch(`/api/schedules/staff-inbox?collegeId=${filterCollege}&sectionId=${filterSection}&termId=${filterTerm}`,
      { credentials: "include" })
      .then(response => (response.ok ? response.json() : []))
      .then(data => setInbox(Array.isArray(data) ? data : []))
      .catch(() => undefined);
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm]);
  /* The inbox is read on arrival, but it is not what the reader opened the
     department to see — so it waits its turn behind the board. A direct call
     (after answering a note) still runs immediately through loadInbox itself. */
  useEffect(() => whenIdle(loadInbox), [loadInbox]);

  /**
   * ── The command registry ──────────────────────────────────────────────────
   *
   * One list, one place. Every entry names a function that already exists on
   * this screen and calls it — nothing here re-implements a behaviour, so a
   * command can never drift from the button that does the same thing. A command
   * that is not possible right now says so by being dimmed; one that makes no
   * sense at all is simply absent.
   */
  /**
   * ── أصلح بأقل أثر ─────────────────────────────────────────────────────────
   *
   * The chain is searched, shown whole, and only then written — as one atomic
   * batch through the same door a drag uses, so either every card in it lands
   * or none does. Nothing here decides anything: the sheet states the cost in
   * plain numbers and waits.
   */
  const [repair, setRepair] = useState<RepairChain | null>(null);
  const [repairReason, setRepairReason] = useState<string>("");
  const [repairing, setRepairing] = useState(false);

  const proposeRepair = useCallback(() => {
    const first = rows.find(row => liveClash.ids.has(row.id));
    if (!first) { setMessage("لا يوجد تداخل في هذا النطاق."); return; }
    setRepairing(true);
    // The search is synchronous and bounded; a frame is yielded first so the
    // press feels answered rather than frozen.
    window.setTimeout(() => {
      try {
        const chain = findRepairChain(first, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
        if (!chain) setMessage("لم أجد سلسلة إصلاح لا تُنشئ تعارضاً جديداً. جرّب تحرير قاعة أو ساعة أولاً.");
        else { setRepairReason("سلسلة إصلاح مقترحة"); setRepair(chain); }
      } finally {
        setRepairing(false);
      }
    }, 0);
  }, [rows, liveClash]);

  const applyRepair = useCallback(async () => {
    if (!repair) return;
    if (refuseInPractice()) return;
    setSaving(true);
    setError(null);
    try {
      const payload = repair.moves.map(move => ({
        id: move.id,
        rev: move.before.rev,
        fields: {
          fsunday: move.days.includes("fsunday"), fmonday: move.days.includes("fmonday"),
          ftuesday: move.days.includes("ftuesday"), fwednesday: move.days.includes("fwednesday"),
          fthursday: move.days.includes("fthursday"),
          fstarttime: move.start, fendtime: move.end,
          buildingId: move.buildingId, roomId: move.roomId, locationStatus: "VERIFIED",
          AdRoomCode: move.roomCode, AdRoomHall: move.roomHall,
        },
      }));
      const outcome = await fetchJson("/api/schedules/move-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strict: strictNoConflict, moves: payload }),
      });
      if (Array.isArray(outcome?.rows) && outcome.rows.length) {
        const written = new Map<number, FSchedule>(outcome.rows.map((row: FSchedule) => [row.id, row]));
        setRows(current => current.map(row => written.get(row.id) || row));
      }
      // Every card in the chain wears the same marks a hand-made move wears.
      repair.moves.forEach(move => markChanged(move.id));
      leaveMoveTraces(repair.moves.map(move => ({
        before: move.before,
        after: { ...move.before, fstarttime: move.start, fendtime: move.end,
          buildingId: move.buildingId, roomId: move.roomId, locationStatus: "VERIFIED",
          AdRoomCode: move.roomCode, AdRoomHall: move.roomHall } as FSchedule,
      })));
      offerUndo(
        `إصلاح بسلسلة ${countOf(repair.moves.length, oblique(AR.move))}`,
        repair.moves.map(move => restoreStep(move.before)),
      );
      setRepair(null);
      setMessage(`نُفِّذت السلسلة — ${countOf(repair.moves.length, AR.move)}، والتداخل من ${repair.before} إلى ${repair.after}.`);
    } catch (e: any) {
      if (e?.revisionConflict) setClash({ current: e.current, yours: null });
      else if (!presentMoveRefusal(e, 0, "")) setError(friendlyError(e));
      void loadRows({ silent: true });
    } finally {
      setSaving(false);
    }
  }, [repair, strictNoConflict]);

  /* أوامر اللوحة تقرأ أحدث الدوال من مرجع: القائمة مذكّرة (useMemo) فلا تُغلق على
     نسخةٍ قديمة تتجاوز قفل الاعتماد أو تعمل على صفوفٍ بائدة. */
  const liveCmd = useRef<any>({});
  liveCmd.current = { openCreate, runUndoEntry, proposeRepair, pickUp: pickUpWithKeyboard, rows };
  const commands = useMemo<ScheduleCommand[]>(() => {
    const inWeek = viewMode === "week";
    const list: ScheduleCommand[] = [
      { id: "view.list", group: "التنقل", label: "عرض القائمة", keywords: ["list", "قائمة"], icon: <LayoutList />, execute: () => changeView("list") },
      { id: "view.week", group: "التنقل", label: "عرض الأسبوع", keywords: ["week", "اسبوع", "شبكة"], icon: <CalendarDays />, execute: () => changeView("week") },
      { id: "view.rooms", group: "التنقل", label: "عرض المباني والقاعات", keywords: ["rooms", "قاعات", "مبنى"], icon: <MapPin />, execute: () => changeView("rooms") },
      {
        id: "view.today", group: "التنقل", label: "افتح يوم اليوم وحده",
        keywords: ["today", "اليوم"], icon: <Focus />, enabled: Boolean(todayKey),
        execute: () => { if (!inWeek) changeView("week"); setExpandedDay(current => (current === todayKey ? null : todayKey)); },
      },
      { id: "search.focus", group: "التنقل", label: "البحث في الجدول", keywords: ["search", "بحث"], shortcut: "/", icon: <Search />, execute: () => { searchRef.current?.scrollIntoView({ block: "center" }); searchRef.current?.focus(); } },
      { id: "schedule.create", group: "الجدول", label: "إضافة موعد", keywords: ["add", "new", "اضافة", "جديد"], icon: <Plus />, execute: () => liveCmd.current.openCreate() },
      {
        id: "schedule.undo", group: "الجدول", label: "التراجع عن آخر تغيير",
        keywords: ["undo", "تراجع"], shortcut: "Ctrl+Z", icon: <Undo2 />,
        enabled: pendingUndo.length > 0,
        execute: () => { const entry = pendingUndo[0]; if (entry) void liveCmd.current.runUndoEntry(entry); },
      },
      {
        id: "schedule.pick", group: "الجدول", label: picking ? "إنهاء النقل الجماعي" : "نقل جماعي: اختر عدة مواعيد ثم اسحبها معاً",
        keywords: ["group", "multi", "جماعي", "مجموعة", "تحديد"], icon: <Layers />,
        enabled: viewMode === "week",
        execute: () => { setPicking(v => !v); setMultiSelect(new Set()); },
      },
      { id: "schedule.log", group: "الجدول", label: "سجل تغييرات اليوم", keywords: ["history", "سجل"], icon: <History />, enabled: pendingUndo.length > 0, execute: () => setUndoLogOpen(true) },
      {
        id: "schedule.clash", group: "الجدول", label: "الانتقال إلى التداخل",
        keywords: ["conflict", "تعارض", "تداخل"], icon: <AlertTriangle />, enabled: liveClash.pairs > 0,
        execute: () => { changeView("week"); setReviewFocus(new Set([...liveClash.ids])); },
      },
      {
        id: "schedule.keymove", group: "الجدول", label: "نقل المحاضرة بلوحة المفاتيح",
        keywords: ["keyboard", "كيبورد", "لوحة", "نقل", "اسهم"],
        icon: <GripVertical />, shortcut: "Space",
        enabled: viewMode === "week" && Boolean(context?.selected),
        execute: () => {
          const row = liveCmd.current.rows.find((item: FSchedule) => item.id === context?.selected?.id);
          if (row) liveCmd.current.pickUp(row);
        },
      },
      {
        id: "schedule.repair", group: "الجدول", label: "أصلح التداخل بأقل أثر",
        keywords: ["repair", "fix", "اصلاح", "تعارض", "تداخل", "سلسلة"],
        icon: <WandSparkles />, enabled: liveClash.pairs > 0 && !repairing,
        execute: () => liveCmd.current.proposeRepair(),
      },
      { id: "schedule.review", group: "الجدول", label: "مراجعة الاعتماد", keywords: ["review", "اعتماد", "مراجعة"], icon: <ClipboardCheck />, execute: () => setReviewOpen(true) },
      { id: "schedule.focus", group: "العرض", label: focusMode ? "إنهاء التركيز" : "وضع التركيز", keywords: ["focus", "تركيز"], icon: <Focus />, execute: () => { physics.cancel(); setFocusMode(!focusMode); setPresentationMode(false); } },
      { id: "schedule.present", group: "العرض", label: presentationMode ? "إنهاء العرض" : "وضع العرض", keywords: ["present", "عرض", "شاشة"], icon: <Expand />, execute: () => {
        const root = document.documentElement;
        const entering = !presentationMode;
        /* ملء الشاشة اختياري للمتصفح. WKWebView/Android WebView يعرضان السينما داخل التطبيق؛
           استدعاء Fullscreen API من القشرة الأصلية قد يغادر شاشة التطبيق. */
        if (entering && !root.hasAttribute("data-native-shell") && document.fullscreenEnabled && !document.fullscreenElement) {
          void root.requestFullscreen?.().catch(() => undefined);
        }
        setPresentationMode(entering);
        setFocusMode(false);
        if (entering) changeView("week");
      } },
      { id: "hue.course", group: "العرض", label: "التلوين حسب المقرر", keywords: ["colour", "color", "لون", "مقرر"], icon: <Palette />, enabled: hueBy !== "course", execute: () => changeHueBasis("course") },
      { id: "hue.instructor", group: "العرض", label: "التلوين حسب الأستاذ", keywords: ["colour", "color", "لون", "استاذ"], icon: <Palette />, enabled: hueBy !== "instructor", execute: () => changeHueBasis("instructor") },
      { id: "hue.room", group: "العرض", label: "التلوين حسب القاعة", keywords: ["colour", "color", "لون", "قاعة"], icon: <Palette />, enabled: hueBy !== "room", execute: () => changeHueBasis("room") },
      { id: "hue.reset", group: "العرض", label: "إظهار كل الطبقات", keywords: ["reset", "اظهار", "طبقات"], icon: <Eye />, enabled: hueHidden.size > 0 || hueFocus.size > 0, execute: () => { setHueHidden(new Set()); setHueFocus(new Set()); } },
      { id: "views.save", group: "العروض المحفوظة", label: "حفظ العرض الحالي", keywords: ["save", "view", "حفظ", "عرض"], icon: <Bookmark />, execute: () => setViewDialog({ mode: "create" }) },
    ];
    const guideRoot = Boolean(user?.IsRootAdmin || user?.SystemUserId === 1);
    const guideSession = { permissions, root: guideRoot, admin: isPowerAdmin };
    const paletteCovered = new Set(["schedule.view.list","schedule.view.week","schedule.view.rooms","schedule.tool.review"]);
    const allowedRegistry = allAllowedGuideFeatures(permissions, guideRoot, isPowerAdmin);
    allowedRegistry.forEach(feature => {
      const action = GUIDE_ACTIONS.find(item => item.featureId === feature.id) || null;
      if (action && !canRunGuideAction(action, guideSession)) return;
      if (feature.view === "schedules" && action && !paletteCovered.has(feature.id) && action.risk !== "sensitive") {
        const command = action.prepare || action.command;
        if (command) {
          const needsSelection=["schedule.action.change-time","schedule.action.change-course","schedule.action.change-instructor","schedule.action.find-room"].includes(feature.id);
          list.push({
            id:`guide.${feature.id}`,
            group:"المرشد",
            label:feature.title,
            keywords:[...feature.keywords,"مرشد","كيف"],
            icon:<Sparkles />,
            enabled:needsSelection ? Boolean(context?.selected?.id) : true,
            execute:()=>{ window.dispatchEvent(new CustomEvent("schedule-smart-guide-command",{detail:{...command,featureId:feature.id}})); },
          });
        }
      } else if (feature.view && feature.view !== "schedules" && onNavigate && feature.id.startsWith("page.")) {
        list.push({
          id:`guide.navigate.${feature.id}`,
          group:"وجهات المرشد",
          label:`فتح ${feature.title}`,
          keywords:[...feature.keywords,"افتح","انتقل","كيف"],
          icon:<Sparkles />,
          execute:()=>onNavigate(feature.view!),
        });
      }
    });
    if (activeView) {
      list.push(
        { id: "views.update", group: "العروض المحفوظة", label: `تحديث «${activeView.name}»`, keywords: ["update", "تحديث"], icon: <Bookmark />, enabled: viewDirty, execute: () => { viewsStore.update(activeView.id, captureView(activeView.name)); setSavedViews(viewsStore.list()); setMessage("حُدِّث العرض"); } },
        { id: "views.restore", group: "العروض المحفوظة", label: `العودة إلى «${activeView.name}»`, keywords: ["restore", "استرجاع"], icon: <Undo2 />, enabled: viewDirty, execute: () => applyView(activeView) },
      );
    }
    savedViews.forEach(view => {
      list.push({
        id: `views.open.${view.id}`,
        group: "العروض المحفوظة",
        label: `فتح: ${view.name}`,
        keywords: ["view", "عرض", view.name],
        icon: view.favorite ? <Sparkles /> : <Bookmark />,
        execute: () => applyView(view),
      });
    });
    // Read-only accounts keep every reading command and lose only the writing
    // ones — the palette must never offer a door the account cannot open.
    const writes = new Set(["schedule.create", "schedule.pick", "schedule.undo", "schedule.clash", "schedule.keymove", "schedule.repair"]);
    const phoneWrites = new Set(["schedule.pick", "schedule.keymove", "schedule.repair"]);
    const phoneHiddenViews = new Set(["view.week", "view.rooms", "view.today", "schedule.clash", "schedule.focus", "schedule.present"]);
    return list.map(command => {
      if (phoneReadOnly && (phoneWrites.has(command.id) || phoneHiddenViews.has(command.id))) return { ...command, visible: false };
      return canEditSchedule || !writes.has(command.id) ? command : { ...command, visible: false };
    });
  }, [approvalLock, repairing, viewMode, todayKey, picking, pendingUndo, liveClash, focusMode, presentationMode, hueBy, hueHidden, hueFocus, savedViews, activeView, viewDirty, isPowerAdmin, canEditSchedule, phoneReadOnly, context?.selected?.id, changeView, applyView, captureView, viewsStore, permissions, onNavigate, user?.IsRootAdmin, user?.SystemUserId]);

  /* ── «اكتب الموعد بسطرٍ واحد» ───────────────────────────────────────────────
   *
   * The palette reads a typed line against what this screen already holds —
   * the courses of the department a new appointment opens in, and the staff
   * its picker offers (no retired or sabbatical member, no visitor outside this
   * term's roster) — and offers one command above the list. It opens the same
   * openCreate every other door uses with what it understood filled in; the
   * editor and its live checks take it from there, and nothing is saved here.
   * Offered exactly where «إضافة موعد» is: never a door the account cannot
   * open. The reading itself is src/utils/oneLineAppointment.ts.
   */
  const oneLineScope = createScope();
  const oneLineCourses = useMemo(
    () => (oneLineScope.sectionId ? courses.filter(course => Number(course.AdSectionId) === oneLineScope.sectionId) : courses),
    [courses, oneLineScope.sectionId],
  );
  const oneLineStaff = useMemo(
    () => instructors.filter(person => {
      if (person.AdInstructorStatus === "retired" || person.AdInstructorStatus === "sabbatical") return false;
      const id = Number(person.AdInstructorId);
      return !(visitingIds.has(id) && !pickerVisitingRosterIds.has(id));
    }),
    [instructors, visitingIds, pickerVisitingRosterIds],
  );
  const oneLineDay = scheduleDayWindowMinutes(sections.find(section => Number(section.AdSectionId) === oneLineScope.sectionId));
  const oneLineOffered = commands.some(command => command.id === "schedule.create" && command.visible !== false);
  const openOneLine = async (reading: OneLineReading, suggested: string) => {
    const scope = createScope();
    const course = reading.seed.courseId ? courseById.get(reading.seed.courseId) : undefined;
    /* لوحةٌ بلا قسمٍ مختار: المقرّرُ المفهوم يحمل قسمَه، ما دام في صلاحية الحساب. */
    const home = !scope.sectionId && course ? coerceScopeValues(scopes, Number(course.AdCollegeId), Number(course.AdSectionId), isPowerAdmin) : null;
    const homed = home && home.sectionId === Number(course?.AdSectionId) ? home : null;
    const seed: CreateSeed = { ...oneLineCreateSeed(reading, suggested), ...(homed ? { collegeId: homed.collegeId, sectionId: homed.sectionId } : {}) };
    studioOneLinePending.current = true;
    openCreate(seed);
    /* شعبةٌ كُتبت تبقى كما كُتبت؛ والمقترحةُ تتبع المقرر إن غُيّر، كما في المحرر. */
    sectionAutofilled.current = !reading.seed.sectionCode && Boolean(seed.sectionCode);
    /* نهايةٌ كُتبت في السطر مدةٌ متعمَّدة، كمدة البطاقة السريعة (expandQuick): لا يعيد الإكمالُ اللائحي
       كتابتها، ويُرى تنبيهُ التجاوز ومعه «طبّق النمط المعتمد». وبدايةٌ وحدها يُكملها النمط. */
    if (seed.start && seed.end && seed.days?.length && regulationFit(courseById.get(Number(seed.courseId || 0)), seed.days as RegDayKey[], seed.start, seed.end) === "off") setTimingOverride(true);
    /* القاعة من القائمة التي يعرضها منتقي المحرر نفسه، لا من نصٍّ مكتوب: سجلٌّ رسميٌّ وحيد أو لا شيء. */
    const { roomCode, roomHall } = reading.seed;
    const collegeId = homed?.collegeId || scope.collegeId, sectionId = homed?.sectionId || scope.sectionId;
    if ((!roomCode && !roomHall) || !collegeId || !sectionId) return;
    const query = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId) });
    if (scope.termId) query.set("termId", String(scope.termId));
    const registry = await fetch(`/api/location-registry?${query}`, { credentials: "include" })
      .then(response => (response.ok ? response.json() : null))
      .catch(() => null);
    await new Promise(resolve => window.setTimeout(resolve, 0));
    if (editorRef.current !== "create") return;
    const found = oneLinePlace(registry, roomCode, roomHall, { collegeId, sectionId });
    if (found) {
      setForm(current => (current.buildingId || current.roomId || current.locationStatus || Number(current.AdCourseId || 0) !== Number(seed.courseId || 0)
        ? current
        : { ...current, ...found.place }));
    }
    if (!found) setMessage(`لم أجد ${isolateLtrText(reading.parts.room || "")} في قاعات قسمك؛ اختر المبنى والقاعة من القائمة.`);
    else if (roomHall && !found.hallFound) setMessage(`اختير المبنى ${isolateLtrText(found.place.AdRoomCode)}، أما القاعة ${isolateLtrText(roomHall)} فليست بين قاعاته المتاحة لقسمك؛ اخترها من القائمة.`);
  };
  const oneLineCommands = (query: string, listed: number): ScheduleCommand[] => {
    if (!oneLineOffered) return [];
    const reading = parseOneLineAppointment(query, {
      courses: oneLineCourses,
      instructors: oneLineStaff,
      window: { start: oneLineDay.startTime, end: oneLineDay.endTime },
    });
    if (!offerOneLine(reading, listed)) return [];
    const courseId = Number(reading.seed.courseId || 0);
    const suggested = courseId && !reading.seed.sectionCode ? nextSectionCode(courseId, oneLineScope.termId, null) : "";
    return [{
      id: "schedule.one-line",
      group: "موعد جديد",
      label: "أنشئ هذا الموعد",
      icon: <WandSparkles />,
      preview: <OneLinePreview reading={reading} suggestedSection={suggested} />,
      execute: () => openOneLine(reading, suggested),
    }];
  };

  /**
   * ── One keyboard, one place ───────────────────────────────────────────────
   *
   * Every shortcut on this screen is decided here, in one listener, with one
   * order of precedence — so a key can never mean two things at once and a new
   * one cannot be added by scattering another listener somewhere else.
   *
   * It never steals a keystroke from a field, a dialog, or a drag in flight.
   */
  const shortcutsBlocked = useCallback(() => {
    const element = document.activeElement as HTMLElement | null;
    if (element) {
      const tag = element.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || element.isContentEditable) return true;
    }
    if (editor !== "index") return true;
    if (physics.state.phase !== "idle") return true;
    if (viewDialog || reviewOpen || transferOpen || undoLogOpen) return true;
    return false;
  }, [editor, physics.state.phase, viewDialog, reviewOpen, transferOpen, undoLogOpen]);

  useEffect(() => {
    if (mode !== "schedule") return;
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      // The palette's own key works even from inside a field: it is the way out.
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(value => !value);
        return;
      }
      if (paletteOpen) return;
      if (meta && event.key.toLowerCase() === "z" && !event.shiftKey) {
        if (editor !== "index" || !pendingUndo.length) return;
        // الرجوع العام لا يلتقط ضغطة داخل حقل (بحث/نموذج) ولا مع أي نافذة مفتوحة:
        // هناك ⌘Z تعني تراجع الكتابة، لا إلغاء آخر حفظ على الخادم.
        if (shortcutsBlocked() || document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
        event.preventDefault();
        void runUndoEntry(pendingUndo[0]);
        return;
      }
      if (shortcutsBlocked()) return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.scrollIntoView({ block: "center" });
        searchRef.current?.focus();
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen(value => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, paletteOpen, editor, pendingUndo, shortcutsBlocked]);

  /* ── ⌘K الأولى للوحة هذه الشاشة ─────────────────────────────────────────────
   * The shell's «بحث شامل» answers ⌘K on every screen, and on this one the same
   * key opened both. The palette was drawn on top, yet the shell's field took
   * the focus 30ms later — so every key typed, every arrow and Enter went to the
   * search hidden beneath it, and a command run from here left that search
   * covering the editor it had just opened. So the first ⌘K is taken here, in
   * the capture phase ahead of the shell; a second ⌘K while the palette is open
   * still passes through, closing it (the handler above) and opening «بحث شامل»
   * — exactly what that second press did before. Nothing is taken away. */
  useEffect(() => {
    if (mode !== "schedule" || paletteOpen) return;
    const firstPress = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      event.stopPropagation();
      setPaletteOpen(true);
    };
    window.addEventListener("keydown", firstPress, true);
    return () => window.removeEventListener("keydown", firstPress, true);
  }, [mode, paletteOpen]);

  const conflictIds = liveClash.ids;
  /**
   * The living board: a colleague saves, your screen already knows.
   *
   * One server-sent event per change, answered with a quiet scoped re-read —
   * no spinner, no refresh button, and never while a card is being dragged or
   * the editor holds unsaved work; those moments queue the refresh and it runs
   * the instant the hands are free.
   */
  const [liveFeed, setLiveFeed] = useState(false);
  const liveRefreshPending = useRef(false);
  const liveBusy = useRef(false);
  useEffect(() => {
    liveBusy.current = saving || editor !== "index" || Boolean(physicsActive) || Boolean(draggingId);
  }, [saving, editor, physicsActive, draggingId]);
  /* The stream sleeps with the tab (see pageAwake.ts): an open stream is billed
     server time, and a board nobody is looking at has nothing to show. */
  const pageAwake = usePageAwake();
  const liveStreamOpenedBefore = useRef(false);
  /**
   * ── الخيطُ يُفتح حين يكون معك أحد ─────────────────────────────────────────
   *
   * Alone on a board there is no presence to draw and nobody to race for a
   * card, and a stream held open for nobody was the largest line on the bill.
   * The tab's pulse (utils/livePulse.ts) asks who else is on this board: the
   * stream opens the moment the answer is "someone", and closes half a minute
   * after it becomes "no one" — long enough that a colleague reloading their
   * page does not make the line flicker. In between, the pulse carries the
   * news: a change made anywhere reaches this board within seconds, by the same
   * quiet scoped re-read the stream would have asked for.
   */
  const [liveState, setLiveState] = useState<LiveState>({ company: 0, connected: false, peers: [], team: null });
  useEffect(() => onLiveState(setLiveState), []);
  const [liveShared, setLiveShared] = useState(false);
  useEffect(() => {
    if (liveState.company > 0) { setLiveShared(true); return; }
    const timer = window.setTimeout(() => setLiveShared(false), 30_000);
    return () => window.clearTimeout(timer);
  }, [liveState.company]);
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady) return;
    setLiveScope({ collegeId: filterCollege, sectionId: filterSection, termId: filterTerm });
    return () => setLiveScope(null);
  }, [mode, workspaceReady, filterCollege, filterSection, filterTerm]);
  /* The newest change the stream itself delivered. A pulse repeating it is
     not news; one reporting something later is (a change made while the
     stream was reconnecting, or before it opened). */
  const lastStreamChange = useRef(0);
  const loadRowsRef = useRef(loadRows);
  loadRowsRef.current = loadRows;
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady) return;
    let retry = 0;
    const refresh = () => {
      window.clearTimeout(retry);
      if (liveBusy.current) {
        // Re-armed for the same reason as the stream's own refresh below: the
        // companion effect only runs when the work state changes.
        liveRefreshPending.current = true;
        retry = window.setTimeout(refresh, 1200);
        return;
      }
      liveRefreshPending.current = false;
      // التجربة محلية: قراءة الصفوف الحية كانت تمحوها بصمت. نكتفي بشارة «تغيّر الجدول الحقيقي».
      if (practiceModeRef.current) { setPracticeRealChanged(true); return; }
      void loadRowsRef.current({ silent: true }).catch(() => undefined);
    };
    const stop = onLiveSignal(["schedules"], ({ changedAt }) => {
      if (changedAt <= lastStreamChange.current) return;
      refresh();
      setLiveFeedSerial(current => current + 1);
    });
    return () => { window.clearTimeout(retry); stop(); };
  }, [mode, workspaceReady]);
  useEffect(() => {
    if (mode !== "schedule" || !workspaceReady || !pageAwake || !liveShared || typeof EventSource === "undefined") return;
    let refreshTimer = 0;
    /* The scope goes on the URL so the server knows which board this stream is
       watching from the first byte. It is read from the ref, not the filter
       state, because the effect deliberately does not re-run when the scope
       changes — the stream stays open and a beat announces the move instead. */
    const at = scopeRef.current;
    const source = new EventSource(
      `/api/schedules/events?conn=${encodeURIComponent(presence.connId)}` +
      `&college=${at.collegeId}&section=${at.sectionId}&term=${at.termId}`);
    source.addEventListener("presence", event => {
      try { presence.ingest(JSON.parse((event as MessageEvent).data)); } catch { /* a malformed frame is not news */ }
    });
    /* Hovered-cell presence comes from ONE delegated, passive listener. The
       slot's own onPointerEnter belongs to the drag-to-paint quick-create
       stroke, and adding to it risks arming a stroke nobody asked for. */
    let lastCell = "";
    const onOver = (event: PointerEvent) => {
      // A pointer that is not a mouse has no hover — a finger only ever
      // "hovers" the thing it is already pressing.
      if (event.pointerType !== "mouse") return;
      const slot = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-physics-slot="true"]');
      const day = slot?.dataset.physicsDay || "";
      const start = slot?.dataset.physicsStart || "";
      const room = slot?.dataset.physicsRoom;
      const key = `${day}|${start}|${room || ""}`;
      if (key === lastCell) return;
      lastCell = key;
      presence.send({ cell: day && start ? { day, start, ...(room ? { room } : {}) } : null });
    };
    document.addEventListener("pointerover", onOver, { passive: true });
    const onHide = () => presence.leave();
    window.addEventListener("pagehide", onHide);
    const refreshQuietly = () => {
      if (liveBusy.current) {
        // Deferred, and deliberately re-armed: the companion effect below only
        // runs when saving/editor/drag actually change, so a refresh that
        // arrived while the reader was mid-gesture could sit pending forever if
        // nothing changed afterwards — the live channel would go quietly deaf.
        liveRefreshPending.current = true;
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(refreshQuietly, 1200);
        return;
      }
      liveRefreshPending.current = false;
      if (practiceModeRef.current) { setPracticeRealChanged(true); return; }
      void loadRows({ silent: true }).catch(() => undefined);
    };
    source.addEventListener("schedules", event => {
      try {
        const changedAt = Number(JSON.parse((event as MessageEvent).data)?.changedAt) || 0;
        lastStreamChange.current = Math.max(lastStreamChange.current, changedAt);
      } catch { /* the refresh below does not depend on the time */ }
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(refreshQuietly, 250);
      setLiveFeedSerial(current => current + 1);
    });
    /* Waking from a sleep missed whatever colleagues saved meanwhile — one quiet
       re-read on the first open after a sleep closes that gap. */
    const wokeFromSleep = liveStreamOpenedBefore.current;
    let caughtUp = false;
    source.onopen = () => {
      setLiveFeed(true);
      liveStreamOpenedBefore.current = true;
      presence.resend();
      if (wokeFromSleep && !caughtUp) { caughtUp = true; refreshQuietly(); }
    };
    source.onerror = () => setLiveFeed(false);
    return () => {
      window.clearTimeout(refreshTimer);
      document.removeEventListener("pointerover", onOver);
      window.removeEventListener("pagehide", onHide);
      presence.leave();
      presencePaint.clear();
      source.close();
      setLiveFeed(false);
      // No line, nobody seen: colleagues' chips go with the stream instead of
      // staying on screen as if they were still being watched.
      const now = scopeRef.current;
      presence.ingest({ scope: `${now.collegeId}:${now.sectionId}:${now.termId}`, peers: [] });
    };
  }, [mode, workspaceReady, pageAwake, liveShared]);
  /* Who is here is the only part of presence allowed to be React state — it
     changes when someone arrives or leaves, not when they move. */
  useEffect(() => presence.onRoster(setPeers), [presence]);
  useEffect(() => presence.onFrame(presencePaint.paint), [presence, presencePaint]);
  /* Changing college, section or term is walking to a different board. */
  useEffect(() => {
    presence.setScope({ collegeId: filterCollege, sectionId: filterSection, termId: filterTerm });
    presencePaint.clear();
  }, [presence, presencePaint, filterCollege, filterSection, filterTerm]);
  /* A remounted view has a fresh DOM with none of the marks on it. */
  useEffect(() => { presencePaint.paint(presence.peers()); });
  // A refresh that arrived mid-work runs as soon as the work lets go.
  useEffect(() => {
    if (!liveRefreshPending.current) return;
    if (saving || editor !== "index" || physicsActive || draggingId) return;
    liveRefreshPending.current = false;
    void loadRows({ silent: true }).catch(() => undefined);
  }, [saving, editor, physicsActive, draggingId]);
  /**
   * The settled-term sheet.
   *
   * Deliberately a reading, not a workspace: it names what changed and who
   * changed it, and stops. Nothing here edits a term the department has closed
   * — reopening one is a decision a person makes on the board, with all the
   * ordinary checks, not a button on a warning.
   */
  const driftSheet = drift && driftOpen ? (
    <div className="drift-sheet-backdrop no-print" role="presentation" onClick={() => setDriftOpen(false)}>
      <section
        ref={trapFocusRef}
        className="drift-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`ما تغيّر تحت ${drift.term?.name || "الفصل المعتمد"}`}
        onClick={event => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="drift-eyebrow">فصل معتمد · لم يعد أحد يعدّله</p>
            <h2>{drift.term?.name || "الفصل المعتمد"}</h2>
          </div>
          <button type="button" onClick={() => setDriftOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button>
        </header>
        <p className="drift-headline">{drift.headline}</p>
        <ul className="drift-list">
          {drift.findings.map((item: any) => (
            <li key={`${item.rowId}:${item.otherId}`} className={item.foreign ? "drift-foreign" : ""}>
              <div className="drift-row">
                <strong>{item.name}</strong>
                <time dir="ltr">{scheduleClockForDisplay(item.time)}</time>
                {item.room ? <span className="drift-room">{item.room}</span> : null}
              </div>
              <p>{item.detail}</p>
              {item.foreign ? (
                <p className="drift-source">
                  {item.otherName ? `المصدر: ${item.otherName}` : "المصدر خارج نطاق عرضك"}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        <footer>{drift.limit}</footer>
      </section>
    </div>
  ) : null;

  /**
   * The tray.
   *
   * Every note is pinned to the lecture it is about, so answering one is the
   * ordinary act of opening that lecture — there is no second workflow here and
   * nothing that edits a schedule from inside a message. «فهمت» resolves the
   * note through the same endpoint the appointment panel already uses.
   */
  const inboxTray = inbox.length && inboxOpen ? (
    <div className="drift-sheet-backdrop no-print" role="presentation" onClick={() => setInboxOpen(false)}>
      <section
        ref={trapFocusRef}
        className="drift-sheet inbox-sheet"
        role="dialog" aria-modal="true" aria-label="رسائل الأساتذة"
        onClick={event => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="drift-eyebrow">وصلت من بطاقات الأساتذة</p>
            <h2>{countOf(inbox.length, AR.message)} تنتظر</h2>
          </div>
          <button type="button" onClick={() => setInboxOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button>
        </header>
        <ul className="drift-list">
          {inbox.map((note: any) => (
            <li key={note.id} className={note.kind === "apology" ? "inbox-apology" : ""}>
              <div className="drift-row">
                <strong>{note.from}</strong>
                {note.course ? <span className="drift-room">{note.course}</span> : null}
                {note.time ? <time dir="ltr">{scheduleClockForDisplay(note.time)}</time> : null}
              </div>
              <p>{note.text}</p>
              <div className="inbox-actions">
                <button
                  type="button"
                  onClick={() => {
                    const row = rows.find(item => item.id === note.scheduleId);
                    setInboxOpen(false);
                    if (row) { setViewMode("week"); setReviewFocus(new Set([row.id])); openContext(row); }
                  }}
                >افتح الموعد</button>
                <button
                  type="button"
                  className="inbox-done"
                  data-guide-ignore="حسم رسالة أستاذ في صندوق الرسائل فقط؛ لا يغيّر الجدول"
                  onClick={() => {
                    if (refuseInPractice()) return;
                    setInbox(current => current.filter(item => item.id !== note.id));
                    // The route that already resolves a note from the
                    // appointment panel. A second one would be a second truth.
                    void fetch(`/api/intelligence/comments/${note.scheduleId}/${encodeURIComponent(note.id)}`, {
                      method: "PUT", headers: { "Content-Type": "application/json" },
                      credentials: "include", body: JSON.stringify({ resolved: true }),
                    }).catch(loadInbox);
                  }}
                >عولجت</button>
              </div>
            </li>
          ))}
        </ul>
        <footer>الرسالة ملاحظة بجانب الموعد؛ لا تغيّر الجدول بنفسها ولا تحجز شيئاً.</footer>
      </section>
    </div>
  ) : null;

  const liveNotes = useMemo(() => {
    if (!filteredRows.length) return [];
    try {
      /* نسبةُ الفترتين (م.7/2) تخصّ القسمَ كاملاً، والمعروضُ هنا قد يكون جزءاً منه
         بعد الفلترة؛ فلا تُطفئ شارةَ «سليم». مكانُها مراجعةُ الاعتماد وشاشةُ التغييرات. */
      return reviewSchedule({ rows: filteredRows, courses: courseById, instructors: instructorById, nature })
        .filter(finding => finding.rule !== "period-balance");
    } catch {
      return [];
    }
  }, [filteredRows, courseById, instructorById, nature]);

  const [presentConflictsOnly, setPresentConflictsOnly] = useState(false);

  // The workspace mode lives on <html> so the shell can clear its chrome for
  // focus and presentation without every screen knowing about it.
  useEffect(() => {
    const root = document.documentElement;
    const mode = presentationMode ? "presentation" : focusMode ? "focus" : "";
    if (mode) root.dataset.scheduleWorkspace = mode;
    else delete root.dataset.scheduleWorkspace;
    return () => { delete root.dataset.scheduleWorkspace; };
  }, [focusMode, presentationMode]);

  // Leave browser fullscreen only when the schedule presentation is closed.
  // Native shells keep the presentation inside their WebView.
  useEffect(() => {
    if (typeof document === "undefined" || presentationMode) return;
    const root = document.documentElement;
    if (!root.hasAttribute("data-native-shell") && document.fullscreenElement === root) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }, [presentationMode]);

  const CinemaView = () => (
    <Surface className="schedule-cinema">
      <div className="cinema-head">
        <div>
          <span>عرض الجدول</span>
          <h2>
            {terms.find((t) => t.AdTermId === filterTerm)?.AdTermName ||
              "الجدول الدراسي"}
          </h2>
          <p>
            {sections.find((s) => s.AdSectionId === filterSection)
              ?.AdSectionName || "عرض الاجتماع"}{" "}
            · {countOf(filteredRows.length, AR.appointment)}
          </p>
        </div>
        <div className="cinema-tools">
          {conflictIds.size ? (
            <button
              type="button"
              className={presentConflictsOnly ? "active" : ""}
              onClick={() => setPresentConflictsOnly(v => !v)}
              title="عرض المواعيد التي تحتاج تحقق فقط"
            >
              <AlertTriangle />
              <span>تحتاج تحقق</span>
              <b>{conflictIds.size}</b>
            </button>
          ) : null}
          <button type="button" onClick={() => setPresentationMode(false)} title="إنهاء العرض" aria-label="إنهاء العرض">
            <X />
          </button>
        </div>
      </div>
      <div className="cinema-timeline">
        {days.map((day) => {
          const items = [...filteredRows]
            .filter((r) => Boolean(r[day.key]))
            .filter((r) => !presentConflictsOnly || conflictIds.has(r.id))
            .sort((a, b) => mins(a.fstarttime) - mins(b.fstarttime));
          return (
            <section key={day.key} className="cinema-day">
              <header>
                <span>{day.short}</span>
                <strong>{day.label}</strong>
                <small>{countOf(items.length, AR.appointment)}</small>
              </header>
              <div className="cinema-day-track">
                {items.length ? (
                  items.map((r) => {
                    const c = courseById.get(r.AdCourseId),
                      i = instructorById.get(r.AdInstructorId);
                    return (
                      <article
                        key={r.id}
                        className={`${xrayClass(r)} ${conflictIds.has(r.id) ? "conflict" : ""}`}
                        onClick={() => void openContext(r)}
                      >
                        <time dir="ltr">
                          <b>{scheduleClockForDisplay(r.fstarttime)}</b><span>-</span><small>{scheduleClockForDisplay(r.fendtime)}</small>
                        </time>
                        <i />
                        <div>
                          <strong>
                            {c?.CourseCode || "—"} ·{" "}
                            {r.AdCourseName || c?.CourseName || "مقرر"}<CourseTags courseId={r.AdCourseId} />
                          </strong>
                          <span>{i?.AdInstructorName || "بدون أستاذ"}{visitingIds.has(r.AdInstructorId) ? <VisitingBadge compact /> : null}</span>
                          <small>
                            شعبة {r.SCode} · {r.AdRoomCode || "—"}/
                            {r.AdRoomHall || "—"}
                          </small>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <p className="cinema-empty">لا توجد محاضرات</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </Surface>
  );
  const copyView = (
      <div className="content-stack copy-page">
<PageTitle
          eyebrow="أداة إدارية ذكية"
          subtitle="معاينة كاملة قبل التنفيذ"
        >
          نسخ جدول فصل دراسي
        </PageTitle>
        {error ? <Notice>{error}<button type="button" className="inline-guide-explain no-print" onClick={() => window.dispatchEvent(new CustomEvent("schedule-smart-guide-open", { detail: { hint: { key: "schedule:error:explain", title: "سأوضح سبب المشكلة", detail: error, level: "strong" }, context: { currentFeatureId: "schedule.action.move-room", whatHappens: error } } }))}>اشرح السبب</button></Notice> : null}
        {message ? <Notice type="success">{message}</Notice> : null}
        <Surface className="copy-workspace">
          <div className="form-intro">
            <span>
              <ArrowLeftRight />
            </span>
            <div>
              <strong>من فصل إلى فصل</strong>
              <p>نطاق · مصدر · وجهة</p>
            </div>
          </div>
          <form onSubmit={copySchedule}>
            {copyScope.lockCollege && singleDepartmentOf(scopes, copyCollege, isPowerAdmin) !== null ? <div className="scope-inline-note"><strong>النطاق الجاهز</strong><span>{describeScopeSelection(colleges, sections, copyCollege, copySection)}</span></div> : null}
            <div className="form-grid">
              {!copyScope.lockCollege ? <Field label="الكلية" required>
                <select
                  value={copyCollege || ""}
                  onChange={(e) => {
                    const id = Number(e.target.value) || 0;
                    setCopyCollege(id);
                    setCopySection(isPowerAdmin ? (sections.find(sec=>sec.AdCollegeId===id)?.AdSectionId||0) : (resolveScopeSelection(scopes, id, false).defaultSectionId || 0));
                  }}
                  required
                >
                  <option value="">اختر ...</option>
                  {colleges.map((c) => (
                    <option key={c.AdCollegeId} value={c.AdCollegeId}>{c.AdCollegeName}</option>
                  ))}
                </select>
              </Field> : null}
              {singleDepartmentOf(scopes, copyCollege, isPowerAdmin) === null ? <Field label="القسم العلمي" required>
                <select
                  value={copySection || ""}
                  disabled={!copyCollege}
                  onChange={(e) => setCopySection(Number(e.target.value) || 0)}
                  required
                >
                  <option value="">اختر ...</option>
                  {copySections.map((section) => (
                    <option key={section.AdSectionId} value={section.AdSectionId}>{section.AdSectionName}</option>
                  ))}
                </select>
              </Field> : null}
              <Field label="الفصل المصدر" required>
                <TermSelect
                  value={copyFromTerm || ""}
                  onValueChange={(id) => setCopyFromTerm(id)}
                  required
                >
                  <option value="">اختر ...</option>
                  {copyScopedTerms.map((t) => (
                    <option key={t.AdTermId} value={t.AdTermId}>
                      {t.AdTermName}
                    </option>
                  ))}
                </TermSelect>
              </Field>
              <Field label="الفصل الوجهة" required>
                <TermSelect
                  value={copyToTerm || ""}
                  onValueChange={(id) => {
                    const to = id;
                    setCopyToTerm(to);
                    /* A new term is usually last year's same semester with light
                       edits, so an EMPTY source is worth filling in for the
                       reader. But it was filled in every time — including over
                       a source they had just chosen by hand: pick «الفصل الأول
                       2017/2018», then pick a destination, and the source you
                       chose was silently replaced. A suggestion may only speak
                       into a blank; once a person has answered, the answer
                       stands. */
                    if (copyFromTerm) return;
                    const destName = terms.find((t) => t.AdTermId === to)?.AdTermName;
                    const wantName = previousYearSameTermName(destName);
                    const match = wantName ? terms.find((t) => sameTermName(t.AdTermName, wantName)) : null;
                    if (match) setCopyFromTerm(match.AdTermId);
                  }}
                  required
                >
                  <option value="">اختر ...</option>
                  {copyScopedTerms.map((t) => (
                    <option key={t.AdTermId} value={t.AdTermId}>
                      {t.AdTermName}
                    </option>
                  ))}
                </TermSelect>
              </Field>
            </div>
            <div className="copy-preview">
              {previewing ? (
                <div className="preview-state">جاري تجهيز المعاينة...</div>
              ) : copyPreview ? (
                <>
                  <div className="preview-summary">
                    <StatCard
                      icon={<Table2 />}
                      value={copyPreview.sourceCount}
                      label="سجل في المصدر"
                    />
                    <StatCard
                      icon={
                        copyPreview.targetCount ? (
                          <AlertTriangle />
                        ) : (
                          <CheckCircle2 />
                        )
                      }
                      value={copyPreview.targetCount}
                      label="سجل موجود في الوجهة"
                    />
                  </div>
                  {copyPreview.targetCount ? (
                    <div className="copy-warning">
                      <AlertTriangle />
                      <div>
                        <strong>الفصل الوجهة يحتوي جدولاً</strong>
                        <span>
                          {/* الخادم يرفض النسخ إلى فصلٍ فيه مواعيد، فالقاعدة تُقال كما هي. */}
                          لا يُنسخ إلى فصلٍ فيه مواعيد؛ اختر فصلاً وجهةً فارغاً، أو أفرِغ هذا الفصل أولاً.
                        </span>
                      </div>
                    </div>
                  ) : null}
                  {copyPreview.sourceIssues?.length ? (
                    <Notice>{copyPreview.sourceIssues.join(" · ")}</Notice>
                  ) : null}
                  {copyPreview.preview?.length ? (
                    <button
                      type="button"
                      className="preview-list-toggle"
                      onClick={() => setCopyListOpen((v) => !v)}
                      aria-expanded={copyListOpen}
                    >
                      <ListChecks aria-hidden="true" />
                      {copyListOpen ? "إخفاء السجلات" : "عرض السجلات (اختياري)"}
                      <ChevronDown aria-hidden="true" style={{ transform: copyListOpen ? "rotate(180deg)" : undefined }} />
                    </button>
                  ) : null}
                  {copyListOpen ? (
                    <div className="preview-list">
                      {copyPreview.preview.map((x: any) => (
                        <article key={x.id}>
                          <span className="code-chip">{x.courseCode}</span>
                          <div>
                            <strong>{x.courseName}<CourseTags courseId={x.courseId} /></strong>
                            {/* Note 28: the instructor name is noise in a copy preview
                                — the copy is by course/section, not by teacher. */}
                            <small>شعبة {x.sectionCode}</small>
                          </div>
                          <span dir="ltr">{x.time}</span>
                          <span>{x.room}</span>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="preview-state">
                  <Sparkles />
                  اختر الحقول الأربعة لعرض معاينة النسخ.
                </div>
              )}
            </div>
            <div className="form-actions copy-safe-actions">
              <PrimaryButton
                type="submit"
                disabled={
                  saving ||
                  user.SystemUserId !== 1 ||
                  Boolean(copyPreview && !copyPreview.canCopy)
                }
              >
                <Sparkles /> تنفيذ النسخ
              </PrimaryButton>
              {copyUndoPoint ? (
                <SecondaryButton type="button" onClick={undoCopy} disabled={saving}>
                  <History /> تراجع عن آخر نسخ
                </SecondaryButton>
              ) : null}
            </div>
          </form>
        </Surface>
      </div>
    );
  /* ── «موعد جديد» بالتصميم الجديد (المالك 2026-10-30) ───────────────────────────
     أربعة أسئلة: ماذا؟ من؟ متى؟ أين؟ — المقرر والأستاذ ينطويان سطراً بعد الاختيار
     ويُفتحان بـ«تغيير»؛ شريطُ حفظٍ ثابت بملخّصٍ وحالةٍ واحدة؛ لوحةُ الفحص تنسدل من
     اليسار عند الطلب (ومن الأسفل على الهاتف)؛ و«أسبوع الأستاذ» يلتصق بجانب «متى؟».
     كلُّ ما كان في النموذج باقٍ في مكانه الجديد — لم تُحذف ميزة. */
  const [studioCourseOpen, setStudioCourseOpen] = useState(false);
  const [studioTeacherOpen, setStudioTeacherOpen] = useState(false);
  const [studioScopeOpen, setStudioScopeOpen] = useState(false);
  const [studioChecksOpen, setStudioChecksOpen] = useState(false);
  const studioGridRef = useRef<HTMLDivElement | null>(null);
  const studioTimeRef = useRef<HTMLElement | null>(null);
  const [studioWeekOffset, setStudioWeekOffset] = useState(0);
  const studioOpenRequest = useRef<"" | "course" | "instructor">("");
  useEffect(() => {
    const request = studioOpenRequest.current;
    studioOpenRequest.current = "";
    setStudioCourseOpen(request === "course");
    setStudioTeacherOpen(request === "instructor");
    setStudioScopeOpen(false);
    setStudioChecksOpen(false);
  }, [editor, editId]);
  /* «أسبوع الأستاذ» يبدأ بمحاذاة رأس «متى؟» ثم يلتصق بأعلى الشاشة مع التمرير. */
  useEffect(() => {
    if (editor === "index") return;
    const grid = studioGridRef.current, step = studioTimeRef.current;
    if (!grid || !step) return;
    const measure = () => setStudioWeekOffset(Math.max(0, Math.round(step.getBoundingClientRect().top - grid.getBoundingClientRect().top)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    observer.observe(step);
    return () => observer.disconnect();
  }, [editor]);
  /* ── «وقت إدخال المواعيد»: كم يأخذ الموعد، وكم مرةً اصطدم بمانع، وأيّ مساعدٍ أعان — بلا اسمٍ ولا محتوى ── */
  const studioMeter = useRef<EntryMeter | null>(null);
  /* موعدٌ فُتح من «اكتب الموعد بسطرٍ واحد» يُحسب لذلك المساعد. */
  const studioOneLinePending = useRef(false);
  useEffect(() => {
    studioMeter.current = editor === "index" ? null : createEntryMeter(editor === "edit" ? "edit" : "create");
    if (studioOneLinePending.current) {
      studioOneLinePending.current = false;
      studioMeter.current?.mark("one-line");
    }
  }, [editor, editId]);
  const studioMark = (helper: HelperName) => { studioMeter.current?.mark(helper); };
  /* لوحة الفحص تأخذ التركيز حين تنفتح، وتعيده إلى زرّ الحالة حين تنطوي. */
  const studioDrawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const studioStatusRef = useRef<HTMLButtonElement | null>(null);
  const studioDrawerWasOpen = useRef(false);
  useEffect(() => {
    if (studioChecksOpen) {
      studioDrawerWasOpen.current = true;
      window.requestAnimationFrame(() => studioDrawerCloseRef.current?.focus({ preventScroll: true }));
    } else if (studioDrawerWasOpen.current) {
      studioDrawerWasOpen.current = false;
      studioStatusRef.current?.focus({ preventScroll: true });
    }
  }, [studioChecksOpen]);
  /* Esc يطوي لوحة الفحص أولاً، ولا يغلق النموذج من تحتها. */
  useEffect(() => {
    if (!studioChecksOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setStudioChecksOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [studioChecksOpen]);
  const studioTermId = Number(form.AdTermId || filterTerm || 0);
  const studioTeacherId = Number(form.AdInstructorId || 0);
  /* النصاب في سطر الأستاذ حين يكون «أسبوعه» مطفأً (وإلا قاله الأسبوع نفسه). */
  const studioWider = useWiderWeek(miniWeekEnabled ? 0 : studioTeacherId, studioTermId, rows);
  const studioLoad = !miniWeekEnabled && studioTeacherId && !isFacultyPlaceholderId(studioTeacherId)
    ? teacherHeader(teacherRows([...rows, ...studioWider], studioTeacherId, studioTermId, editor === "edit" ? Number(editId || 0) : 0), courseById, form, loadNisabOf(instructorById.get(studioTeacherId)).nisab, editorOriginalRow)
    : null;
  /* «كالمعتاد» يعرف المحجوز: يقول «هذا الوقت لشعبة 01» قبل أن يملأ (المالك 2026-10-30). */
  const studioUsualTaken = useMemo(() => {
    const seed = courseNature?.suggestion;
    const courseId = Number(form.AdCourseId || 0);
    if (!seed || !courseId) return null;
    const start = mins(String(seed.start || "")), end = mins(String(seed.end || ""));
    if (!(end > start)) return null;
    return rows.find(row => Number(row.AdCourseId) === courseId && Number(row.AdTermId) === studioTermId
      && Number(row.id) !== Number(editId || 0)
      && (seed.days as readonly string[]).some(day => Boolean((row as any)[day]))
      && mins(String(row.fstarttime || "")) < end && mins(String(row.fendtime || "")) > start) || null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseNature, rows, form.AdCourseId, studioTermId, editId]);
  const studioMissing = missingAppointmentFields(form as any);
  /* ── «حارس الزملاء»: من يبني موعداً معك الآن يُرى، وخانتك محجوزةٌ له دقيقتين (تنبيهٌ لا منع) ── */
  const studioPlaceholderIds = useMemo(() => (instructors as any[]).filter(person => isFacultyPlaceholder(person)).map(person => Number(person.AdInstructorId)), [instructors]);
  /* ── الشاغر وعضو التدريب داخل الموعد (مثل المقترح الدراسي) ──
     «شاغر» وقائمة متدرّبي القسم شريحتان تحت المنتقي؛ ولموعدٍ محفوظٍ شاغر «أسند إلى…» يمرّ بمسار الإسناد القائم نفسه. */
  const seatVacantId = useMemo(() => {
    const dept = new Set((departmentInstructorIds as number[]).map(Number));
    return studioPlaceholderIds.find(id => dept.has(id)) ?? studioPlaceholderIds[0] ?? 0;
  }, [studioPlaceholderIds, departmentInstructorIds]);
  const [seatPick, setSeatPick] = useState(0);
  const seatAssignRow = editor === "edit" && editorOriginalRow && studioPlaceholderIds.includes(Number(editorOriginalRow.AdInstructorId)) && !practiceMode ? editorOriginalRow : null;
  useEffect(() => { setSeatPick(0); }, [editId, editor]);
  const seatVerdict = useMemo<SeatVerdict | null>(() => {
    if (!seatAssignRow || !seatPick) return null;
    const rest = rows.filter(row => Number(row.id) !== Number(seatAssignRow.id));
    const clash = findConflicts([{ ...seatAssignRow, AdInstructorId: seatPick } as FSchedule], rest, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()) })
      .find(issue => issue.type === "instructor");
    const mine = rest.filter(row => Number(row.AdInstructorId) === seatPick && Number(row.AdTermId) === Number(seatAssignRow.AdTermId));
    const now = weeklyLoadOf(mine, courseById);
    const after = weeklyLoadOf([...mine, seatAssignRow], courseById);
    const limit = loadNisabOf(instructorById.get(seatPick)).nisab;
    return { free: !clash, clashWith: clash?.message, load: { now, after, limit: Number.isFinite(Number(limit)) ? Number(limit) : null } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatAssignRow, seatPick, rows, instructorById, courseById]);
  /* الإسناد: الموعد المحفوظ نفسه يُسند للأستاذ المختار — طلبٌ ذرّيٌّ واحد بتأكيدٍ وتراجع (placeholderAction «assign»). */
  const assignVacantTo = async (row: FSchedule, teacherId: number) => {
    if (!teacherId) return;
    await placeholderAction(
      { rowId: Number(row.id), room: String(row.AdRoomCode || ""), hall: String(row.AdRoomHall || ""), start: row.fstarttime, end: row.fendtime, courseId: Number(row.AdCourseId), sameCourse: true },
      "assign", { appointment: { ...row, AdInstructorId: teacherId } as Partial<FSchedule>, done: () => { setSeatPick(0); back(); } });
  };
  /* ── 🔁 التبديل السريع: شعبُ المقرر عند مدرّبٍ أو شاغرةً تنتقل إلى الأستاذ المختار (بوقتها أو بوقت موعدي) ── */
  const quickSwapMineNow = useMemo(() => quickSwapMine(form), [form]);
  const quickSwapList = useMemo(() => quickSwapSources({
    rows, teacherId: Number(form.AdInstructorId) || 0, sectionId: Number(form.AdSectionId || filterSection) || 0, termId: studioTermId, courseId: Number(form.AdCourseId) || 0,
    editId: editor === "edit" ? Number(editId || 0) : 0, traineeIds: formTrainees, placeholderIds: new Set(studioPlaceholderIds), mine: quickSwapMineNow,
  }), [rows, form.AdInstructorId, form.AdCourseId, form.AdSectionId, filterSection, studioTermId, editor, editId, formTrainees, studioPlaceholderIds, quickSwapMineNow]);
  const applyQuickSwap = async (source: QuickSwapSource, mode: "its" | "mine"): Promise<boolean> => {
    if (refuseInPractice()) return false;
    if (mode === "mine" && !source.sameCourse) return false;
    const teacherId = Number(form.AdInstructorId) || 0;
    const before = rows.find(row => Number(row.id) === source.rowId);
    if (!teacherId || !before) { setError("تغيّر الجدول؛ أعد فتح التبديل السريع."); return false; }
    setReplaceBusy(true);
    try {
      const after: any = quickSwapAfter(before, teacherId, mode, quickSwapMineNow);
      const { id: _id, AdCourseName: _name, ...body } = after;
      const saved: any = await withRequestHoldPrompt(overrideRequestHolds => fetchJson(`/api/schedules/${before.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, rev: (before as any).rev, ...(overrideRequestHolds ? { overrideRequestHolds } : {}) }),
      }), "التبديل", after);
      /* «ثبّت الطلب» قد يُعدّل صفاً آخر قائماً بدل هذه الشعبة: التراجع والرسالة من الصفّ الذي تغيّر فعلاً. */
      const changed: FSchedule = saved?.movedFromRow || before;
      offerUndo(`نقل شعبة ${changed.SCode || ""} إلى ${instructorById.get(teacherId)?.AdInstructorName || "الأستاذ"}`, [restoreStep(changed)]);
      forgetSuggestions();
      await loadRows({ silent: true });
      markChanged(Number(saved?.id || changed.id));
      /* «بوقتي» استهلكت موعداً يُبنى الآن: تبقى مسودتُه فتُنشئ نسخةً مكررة. */
      if (mode === "mine" && source.sameCourse && editor === "create") { clearDraft(); back(); }
      requestAnimationFrame(() => setMessage(`انتقلت الشعبة ${changed.SCode || ""} إلى ${instructorById.get(teacherId)?.AdInstructorName || "الأستاذ"}.`));
      return true;
    } catch (e: any) {
      setError(friendlyError(e));
      return false;
    } finally {
      setReplaceBusy(false);
    }
  };
  const studioHolds = useScheduleHolds({
    enabled: editor !== "index",
    termId: Number(form.AdTermId || 0),
    collegeId: Number(form.AdCollegeId || 0),
    sectionId: Number(form.AdSectionId || 0),
    draft: holdDraftFromForm(form as any),
    editId: editor === "edit" ? Number(editId || 0) || null : null,
    ignoreInstructorIds: studioPlaceholderIds,
  });
  /* «التقاطع الذهبي»: القاعة المختارة تُرسم فوق أسبوع الأستاذ، وما يناسب الاثنين يلمع. */
  const studioRoom = useMemo(() => form.AdRoomCode && form.AdRoomHall ? { code: String(form.AdRoomCode), hall: String(form.AdRoomHall) } : null, [form.AdRoomCode, form.AdRoomHall]);
  const studioCourseDone = Boolean(Number(form.AdCourseId || 0) && courseName);
  const studioTeacherDone = Boolean(studioTeacherId);
  const studioCourseExpanded = !studioCourseDone || studioCourseOpen;
  const studioTeacherExpanded = !studioTeacherDone || studioTeacherOpen;
  const studioScopeMissing = !Number(form.AdCollegeId || 0) || !Number(form.AdSectionId || 0) || !Number(form.AdTermId || 0);
  const studioScopeExpanded = studioScopeMissing || studioScopeOpen;
  const studioTermName = String(terms.find(term => Number(term.AdTermId) === Number(form.AdTermId))?.AdTermName || "");
  const studioBlockers = editorVerdict.blockers.length, studioNotes = editorVerdict.notes.length;
  const studioTone = approvalLock ? "locked" : studioBlockers ? "block" : checking ? "checking" : studioMissing.length ? "missing" : studioNotes ? "warn" : "ok";
  const studioDuration = form.fstarttime && form.fendtime ? Math.max(0, mins(String(form.fendtime)) - mins(String(form.fstarttime))) : 0;
  const studioEndByPattern = Boolean(form.fendtime) && !timingOverride && regulationHours(formCourse) > 0 && formRegulationFit !== "off";
  const studioWeekShown = miniWeekEnabled && !(studioTeacherId && isFacultyPlaceholderId(studioTeacherId));
  /* المساحة المضغوطة (هاتف، دوو مفتوح طولاً وعرضاً): «أسبوع الأستاذ» قسمٌ مطويّ داخل «متى؟»، لا عمودٌ يطفو فوق الخطوات. */
  const apptCompact = useApptCompact();
  const [studioWeekOpen, setStudioWeekOpen] = useState(false);
  const studioWeekReal = Boolean(miniWeekEnabled && Number(form.AdInstructorId || 0) && !isFacultyPlaceholderId(Number(form.AdInstructorId)));
  const renderStudioWeek = (inline: boolean) => (
    <TeacherMiniWeek
      teacherId={Number(form.AdInstructorId)}
      teacherName={instructorById.get(Number(form.AdInstructorId))?.AdInstructorName || ""}
      nisab={loadNisabOf(instructorById.get(Number(form.AdInstructorId))).nisab}
      overtime={loadNisabOf(instructorById.get(Number(form.AdInstructorId))).overtime}
      limited={loadNisabOf(instructorById.get(Number(form.AdInstructorId))).limited}
      visiting={formVisiting(form.AdInstructorId)}
      trainee={formTrainees.has(Number(form.AdInstructorId))}
      rows={rows}
      termId={Number(form.AdTermId || filterTerm || 0)}
      collegeId={Number(form.AdCollegeId || 0)}
      sectionId={Number(form.AdSectionId || 0)}
      excludeId={editor === "edit" ? Number(editId || 0) : 0}
      original={editorOriginalRow}
      draft={form}
      verdict={editorVerdict}
      course={formCourse}
      courses={courseById}
      collegeNames={new Map(colleges.map(college => [Number(college.AdCollegeId), college.AdCollegeName]))}
      window={miniWeekWindow}
      userId={Number(user?.SystemUserId || 0)}
      onPick={pickFromMiniWeek}
      usual={courseNature && courseNature.confidence !== "low" && courseNature.suggestion && daysApprovedForHours(regulationHours(formCourse), courseNature.suggestion.days as RegDayKey[]) !== false ? { days: courseNature.suggestion.days, start: courseNature.suggestion.start } : null}
      dockable={!inline}
      inline={inline}
      autoCollapse={studioChecksOpen || timeCounterOpen}
      room={studioRoom}
      onBestFit={setBestTime}
    />
  );
  const studioOriginal = editor === "edit" ? editorOriginalRow : null;
  const studioChanged = studioOriginal ? {
    course: Number(studioOriginal.AdCourseId) !== Number(form.AdCourseId) || String(studioOriginal.SCode || "") !== String(form.SCode || ""),
    teacher: Number(studioOriginal.AdInstructorId) !== Number(form.AdInstructorId),
    days: days.some(day => Boolean((studioOriginal as any)[day.key]) !== Boolean(form[day.key])),
    time: String(studioOriginal.fstarttime || "") !== String(form.fstarttime || "") || String(studioOriginal.fendtime || "") !== String(form.fendtime || ""),
    room: String(studioOriginal.AdRoomCode || "") !== String(form.AdRoomCode || "") || String(studioOriginal.AdRoomHall || "") !== String(form.AdRoomHall || ""),
  } : null;
  /* «كان: …» من الصف المحفوظ — نقطة صغيرة بجانب عنوان الخطوة (الأيام · الوقت · القاعة) وعلى ملخّص المقرر. */
  const studioWas = studioOriginal ? {
    days: days.filter(day => Boolean((studioOriginal as any)[day.key])).map(day => day.label).join(" · ") || "بلا أيام",
    time: studioOriginal.fstarttime && studioOriginal.fendtime ? formatScheduleTimeRange(studioOriginal.fstarttime, studioOriginal.fendtime) : "بلا وقت",
    room: studioOriginal.AdRoomCode ? `${studioOriginal.AdRoomCode}${studioOriginal.AdRoomHall ? `/${studioOriginal.AdRoomHall}` : ""}` : "بلا قاعة",
  } : null;
  const studioTimeWas = studioChanged && (studioChanged.days || studioChanged.time) && studioWas
    ? `كان: ${[studioChanged.days ? studioWas.days : "", studioChanged.time ? studioWas.time : ""].filter(Boolean).join(" · ")}` : "";
  const studioRoomWas = studioChanged?.room && studioWas ? `كان: ${studioWas.room}` : "";
  const studioWasMark = (was: string, key: string) => was ? <span className="appt-was is-changed" data-changed={key} aria-label={`تغيّر — ${was}`} title={was}><PreviousValueIcon aria-hidden="true" /><span className="appt-was-label">سابقًا</span><bdi>{was}</bdi></span> : null;
  /* ── الترتيب الإلزامي (المالك 2026-10-30): النطاق ← المقرر ← الأستاذ ← الوقت ← المكان ── */
  const studioTimeDone = Boolean(selectedFormDays.length && form.fstarttime && form.fendtime);
  const studioCourseLocked = studioScopeMissing;
  const studioTeacherLocked = studioCourseLocked || !studioCourseDone;
  const studioTimeLocked = studioTeacherLocked || !studioTeacherDone;
  const studioPlaceLocked = studioTimeLocked || !studioTimeDone;
  const studioTimeSeed = [arabicDays(form), form.fstarttime && form.fendtime ? formatScheduleTimeRange(form.fstarttime, form.fendtime) : ""].filter(Boolean).join(" · ");
  const studioRoomSeed = form.AdRoomCode && form.AdRoomHall ? `${form.AdRoomCode}/${form.AdRoomHall}` : "";
  /* انطواء حقيقي: الملخّص والجسم كلاهما مُركَّب دائماً داخل شبكتَي صفٍّ (0fr↔1fr)؛ المطويّ منهما inert فلا يُركَّز ولا يُقرأ. */
  const studioFold = (key: string, expanded: boolean, done: boolean, body: React.ReactNode, summary: React.ReactNode) => (
    <>
      <div className={`appt-fold-sum${!expanded && done ? " is-open" : ""}`} data-fold-sum={key} inert={expanded || !done} aria-hidden={expanded || !done}>{summary}</div>
      <div className={`appt-fold-body${expanded ? " is-open" : ""}`} data-fold={key} data-appt-step={key} inert={!expanded} aria-hidden={!expanded}>{body}</div>
    </>
  );
  const studioLockedStep = (key: string, num: React.ReactNode, title: string, waits: string, seed = "", ref?: React.Ref<HTMLElement>) => (
    <section className="schedule-form-section appt-step is-locked" aria-label={`${title} — ${waits}`} aria-disabled="true" data-appt-step={key} ref={ref as any}>
      {/* بلا ترويسةٍ وسيطة (أقلّ عناصر): الرقم والسؤال والقفل أبناءٌ مباشرون ويصفّهم flex في 70-appointment-redesign.css */}
      <span className="appt-num">{num}</span>
      <div className="appt-q"><strong>{title}</strong><small>{seed ? <><bdi>{seed}</bdi> · </> : null}{waits}</small></div>
      <Lock aria-hidden="true" className="appt-lock" />
    </section>
  );
  /* حين يُجاب سؤالٌ في «موعد جديد» ينطوي، ويُسلَّم المؤشر للسؤال التالي — بلا قفزٍ عند الفتح. */
  const studioDoneNow = { scope: !studioScopeMissing, course: studioCourseDone, teacher: studioTeacherDone, time: studioTimeDone };
  const studioDonePrev = useRef(studioDoneNow);
  const studioDoneKey = `${editor}|${editId || 0}`;
  const studioDoneOpenedKey = useRef(studioDoneKey);
  useEffect(() => {
    const prev = studioDonePrev.current;
    studioDonePrev.current = studioDoneNow;
    if (studioDoneOpenedKey.current !== studioDoneKey) { studioDoneOpenedKey.current = studioDoneKey; return; }
    if (editor !== "create") return;
    const next = !prev.scope && studioDoneNow.scope ? "course" : !prev.course && studioDoneNow.course ? "teacher" : !prev.teacher && studioDoneNow.teacher ? "time" : !prev.time && studioDoneNow.time ? "place" : "";
    if (!next) return;
    window.requestAnimationFrame(() => {
      const step = document.querySelector<HTMLElement>(`.schedule-editor.is-studio [data-appt-step="${next}"]`);
      if (!step) return;
      const reduce = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      /* «أين؟» كانت تُرسم خلف شريط الحفظ اللاصق بلا تمرير: تُنزَل إلى منتصف الشاشة (و scroll-padding-bottom في CSS يحفظ لها مكاناً فوق الشريط). */
      step.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: next === "place" ? "center" : "nearest" });
      if (next === "place") return;
      const target = step.querySelector<HTMLElement>(next === "course" ? 'button[aria-label="المقرر الدراسي"]' : next === "teacher" ? ".instructor-trigger" : ".day-pills input");
      target?.focus({ preventScroll: true });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioDoneKey, studioDoneNow.scope, studioDoneNow.course, studioDoneNow.teacher, studioDoneNow.time]);
  /* التركيز يتبع الانطواء: «تغيير» يفتح الجسم ويُسلَّم التركيز لحقله، و«تم» يطويه ويعود التركيز إلى «تغيير» في ملخّصه (المطويّ inert فلا يبقى فيه). */
  const foldFocusPrev = useRef({ course: studioCourseOpen, teacher: studioTeacherOpen });
  useEffect(() => {
    const prev = foldFocusPrev.current;
    foldFocusPrev.current = { course: studioCourseOpen, teacher: studioTeacherOpen };
    const move = (key: "course" | "teacher", opened: boolean) => window.requestAnimationFrame(() => {
      const fold = document.querySelector<HTMLElement>(`.schedule-editor.is-studio .appt-fold-body[data-fold="${key}"]`);
      const target = opened
        ? fold?.querySelector<HTMLElement>(key === "course" ? 'button[aria-label="المقرر الدراسي"]' : ".instructor-trigger")
        : document.querySelector<HTMLElement>(`.schedule-editor.is-studio .appt-fold-sum[data-fold-sum="${key}"] .appt-link`);
      target?.focus({ preventScroll: true });
    });
    if (prev.course !== studioCourseOpen) move("course", studioCourseOpen);
    if (prev.teacher !== studioTeacherOpen) move("teacher", studioTeacherOpen);
  }, [studioCourseOpen, studioTeacherOpen]);
  useEffect(() => { studioMeter.current?.blocked(editorVerdict.blockers.length > 0); }, [editorVerdict.blockers.length > 0]);
  const [studioHelpersOpen, setStudioHelpersOpen] = useState(false);
  /* «نبض الطلبة» داخل «مساعدات»: يُفتح بالطلب، ويُفتح من نفسه حين يكون أثرُه حرجاً على الخريجين. */
  const [studioPulseOpen, setStudioPulseOpen] = useState(false);
  /* خيط التقدّم: خمس خطوات (النطاق · المقرر · الأستاذ · الوقت · المكان) — يملأ بقدر ما اكتمل منها. */
  const studioProgress = [!studioScopeMissing, studioCourseDone, studioTeacherDone, studioTimeDone, studioTimeDone && !studioMissing.includes("القاعة")].filter(Boolean).length / 5;
  const studioChip = (done: boolean, changed?: boolean) => `appt-chip${done ? "" : " is-missing"}${changed ? " is-changed" : ""}`;
  const studioInitial = String(selectedInstructor?.AdInstructorName || "").replace(/^(د\.|أ\.|م\.)\s*/, "").trim().charAt(0) || "؟";
  const studioScopeText = [formScopeLabel, studioTermName].filter(Boolean).join(" · ") || "اختر الكلية والقسم والفصل";
  /* «حلّ بسلسلة»: مدخلُ المحرّك من النموذج، وفحصٌ مسبق فلا يظهر الزرّ إلا إذا وُجدت سلسلةٌ فعلاً (قرار المالك). */
  const chainInputNow = (): ChainSolveInput => ({
    draft: {
      courseId: Number(form.AdCourseId || 0) || undefined,
      courseName,
      courseCode: String(formCourse?.CourseCode || ""),
      sectionCode: String(form.SCode || ""),
      instructorId: Number(form.AdInstructorId || 0) || undefined,
      room: { buildingId: form.buildingId, roomId: form.roomId, code: String(form.AdRoomCode || ""), hall: String(form.AdRoomHall || "") },
      days: formDays as any,
      start: String(form.fstarttime || ""),
      end: String(form.fendtime || ""),
      editId: editor === "edit" ? Number(editId || 0) || undefined : undefined,
    },
    rows: [...new Map([...rows, ...formScopeRows.rows].filter(row => Number(row.AdTermId) === Number(form.AdTermId)).map(row => [Number(row.id), row] as const)).values()],
    conflicts,
    scope: { collegeId: Number(form.AdCollegeId || 0), sectionId: Number(form.AdSectionId || 0), termId: Number(form.AdTermId || 0) },
    frozen: termFrozen,
    approvalLocked: Boolean(approvalLock),
    heldRowIds: [...pendingWriteIds, ...peers.flatMap((peer: any) => [peer.holding?.rowId, peer.editing?.rowId]).filter((id: any) => Number(id) > 0)].map(Number),
    holds: studioHolds.holds.map((hold: any) => ({ days: hold.days, start: hold.start, end: hold.end, roomCode: hold.roomCode, roomHall: hold.roomHall, instructorId: hold.instructorId, editId: hold.editId })),
    placeholderInstructorIds: studioPlaceholderIds,
    courseHours: repairCourseHours,
    courseOf: row => courseById.get(Number(row.AdCourseId)) as any,
  });
  const chainInputRef = useRef(chainInputNow);
  chainInputRef.current = chainInputNow;
  const chainAsked = chainOffered(editorVerdict);
  const chainProbeKey = chainAsked ? JSON.stringify([form.AdTermId, form.AdCollegeId, form.AdSectionId, form.AdCourseId, form.AdInstructorId, form.AdRoomCode, form.AdRoomHall, formDays, form.fstarttime, form.fendtime, editor, editId,
    editorVerdict.blockers.map(item => item.text)]) : "";
  const [chainFound, setChainFound] = useState<{ key: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!chainProbeKey) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      chainFindable(chainInputRef.current())
        .then(ok => { if (!cancelled) setChainFound({ key: chainProbeKey, ok }); })
        .catch(() => { if (!cancelled) setChainFound({ key: chainProbeKey, ok: false }); });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [chainProbeKey, rows]);
  const chainShown = chainAsked && chainFound?.key === chainProbeKey && chainFound.ok;
  const editorView = (
      <div className={`content-stack editor-page schedule-editor is-studio${studioChecksOpen ? " is-checks-open" : ""}`} data-tone={studioTone} data-ctype={String(formCourse?.CourseTeachingMode || "")} style={{ ["--appt-p" as any]: studioProgress }}>
        {/* The way out, at the top where the eye already is. */}
        <button
          type="button"
          className="drawer-close schedule-editor-close no-print"
          onClick={() => void requestClose()}
          data-guide-ignore="يغلق محرّر الموعد، ويسأل قبل الإغلاق إن كان فيه ما لم يُحفظ؛ لا يحفظ شيئاً"
          aria-label="إغلاق بدون حفظ"
          title="إغلاق بدون حفظ (Esc)"
        >
          <X aria-hidden="true" />
        </button>
        <PageTitle
          eyebrow="الجدول الدراسي"
          subtitle={
            <span className="appt-scope">
              <Building2 aria-hidden="true" />
              <span className="appt-scope-text" title={studioScopeText}>{studioScopeText}</span>
              <ColleaguePresenceChip holds={studioHolds.holds} collegeId={Number(form.AdCollegeId || 0)} sectionId={Number(form.AdSectionId || 0)} />
              {!studioScopeMissing ? (
                <button type="button" className="appt-link" aria-expanded={studioScopeExpanded} onClick={() => setStudioScopeOpen(open => !open)}
                  data-guide-ignore="يُظهر حقول الكلية والقسم والفصل لتغيير نطاق الموعد أو يطويها؛ لا يحفظ شيئاً">
                  {studioScopeExpanded ? "تم" : "تغيير"}
                </button>
              ) : null}
            </span>
          }
        >
          {editor === "create" ? "موعد جديد" : <>تعديل موعد <span className="appt-edit-tag"><Edit2 aria-hidden="true" />تعديل</span></>}
        </PageTitle>
        <span className="appt-esc" aria-hidden="true"><kbd>Esc</kbd> للإغلاق</span>
        {error ? <div className="schedule-editor-error" role="alert"><AlertTriangle aria-hidden="true" />{error}</div> : null}
        {slotTaken ? (
          <div className="schedule-editor-error slot-taken-notice" role="alert">
            <AlertTriangle aria-hidden="true" />
            <div>
              <strong>سبقك زميل ⏱️</strong>
              <span> {slotTaken.what}{slotTaken.when ? ` — ${slotTaken.when}` : ""}. لم يضِع ما كتبته.</span>
              {slotTaken.loading ? <small> أبحث عن بديلين…</small> : slotTaken.options.length ? (
                <span className="slot-taken-options">
                  {slotTaken.options.map((slot: any, index: number) => (
                    <button key={`${slot.start}-${slot.room}-${slot.hall}-${index}`} type="button" className="btn btn-secondary" onClick={() => { takeSlot(slot); setSlotTaken(null); }} data-guide-ignore="يملأ النموذج بهذا البديل بعد أن سبقك زميل؛ لا يحفظ شيئاً">
                      <bdi dir="ltr">{formatScheduleTimeRange(slot.start, slot.end)}</bdi>{slot.room || slot.hall ? <> · <bdi>{slot.room}/{slot.hall}</bdi></> : null}
                    </button>
                  ))}
                </span>
              ) : <small> اضغط «اقترح لي وقتاً وقاعة» لبدائل.</small>}
              <button type="button" className="appt-link" onClick={() => setSlotTaken(null)} data-guide-ignore="يخفي تنبيه «سبقك زميل»؛ لا يغيّر النموذج">إخفاء</button>
            </div>
          </div>
        ) : null}
        {/* The editor no longer closes after a creation, so the confirmation has
            to be readable where the person is still standing. */}
        {message ? <Notice type="success">{message}</Notice> : null}
        {saveImpact ? <FitImpact impact={saveImpact} /> : null}
        {togetherNote ? <TogetherSaveNote note={togetherNote} onClose={() => setTogetherSavedId(null)} /> : null}
        {editor === "create" && draftOffer ? (() => {
          const minutesAgo = Math.max(0, Math.round((Date.now() - draftOffer.at) / 60000));
          const ago = minutesAgo < 1 ? "الآن" : minutesAgo < 60 ? `قبل ${minutesAgo} د` : `قبل ${Math.round(minutesAgo / 60)} س`;
          const detail = [draftOffer.courseName || courseById.get(Number(draftOffer.form.AdCourseId))?.CourseName, draftOffer.form.SCode ? `شعبة ${draftOffer.form.SCode}` : "", draftScopeDiffers(draftOffer.form) ? `نطاق آخر: ${scopeLabelOf(draftOffer.form)}` : ""].filter(Boolean).join(" · ");
          return (
            <div className="appt-draft" role="status" aria-label="مسودة لم تُحفظ">
              <span className="appt-draft-mark" aria-hidden="true"><History /></span>
              <span className="appt-draft-copy"><b>مسودة · {ago}</b><small>{detail}</small></span>
              <button type="button" className="appt-draft-restore" onClick={() => { void restoreDraft(); }}
                data-guide-ignore="يعيد ما كُتب في «موعد جديد» قبل أن يُغلق دون حفظ؛ لا يحفظ شيئاً">استعد</button>
              <button type="button" className="appt-draft-drop" aria-label="تجاهل المسودة" title="تجاهل المسودة" onClick={dropDraft}
                data-guide-ignore="يمحو المسودة المحفوظة على هذا الجهاز؛ لا يمسّ الجدول"><X aria-hidden="true" /></button>
            </div>
          );
        })() : null}
        <div className={`schedule-editor-grid appt-layout${studioWeekShown && !apptCompact ? " has-week" : ""}${apptCompact ? " is-compact" : ""}`} ref={studioGridRef}
          style={{ ["--appt-week-offset" as any]: `${studioWeekOffset}px` }}>
          <Surface className="form-card smart-form appt-form">
            <form onSubmit={save}>
              <div className="schedule-form-sections appt-steps">
                {studioScopeExpanded ? (
                <section className="schedule-form-section appt-step appt-scope-step" aria-label="النطاق">
                  <header className="appt-step-head"><span className="appt-num is-icon"><Building2 aria-hidden="true" /></span><div className="appt-q"><strong>النطاق</strong><small>الكلية والقسم والفصل</small></div></header>
                  <div className="form-grid appt-fields">
                {!formScope.lockCollege ? <Field label="الكلية" required>
                  <select value={form.AdCollegeId || ""} onChange={(e) => { const id=Number(e.target.value)||0; /* نطاقٌ آخر: لا يبقى أستاذُ القسم السابق ولا قاعتُه (المراجعة 2026-11-14، البند 9). */ setForm(p=>({...p,AdCollegeId:id,AdSectionId:resolveScopeSelection(scopes,id,isPowerAdmin).defaultSectionId||0,AdCourseId:0,SCode:"",AdInstructorId:0,AdRoomCode:"",AdRoomHall:"",buildingId:undefined,roomId:undefined,locationStatus:undefined,companionRoomId:"",companionRoomLabel:""})); setCourseName(""); }} required>
                    <option value="">اختر ...</option>{colleges.map(c=><option key={c.AdCollegeId} value={c.AdCollegeId}>{c.AdCollegeName}</option>)}
                  </select>
                </Field> : null}
                {singleDepartmentOf(scopes, form.AdCollegeId, isPowerAdmin) === null ? <Field label="القسم العلمي" required>
                  <select value={form.AdSectionId || ""} disabled={!form.AdCollegeId} onChange={(e)=>{const id=Number(e.target.value)||0;setForm(p=>({...p,AdSectionId:id,AdCourseId:0,SCode:"",AdInstructorId:0,AdRoomCode:"",AdRoomHall:"",buildingId:undefined,roomId:undefined,locationStatus:undefined,companionRoomId:"",companionRoomLabel:""}));setCourseName("");}} required>
                    <option value="">اختر ...</option>{formSections.map(s=><option key={s.AdSectionId} value={s.AdSectionId}>{s.AdSectionName}</option>)}
                  </select>
                </Field> : null}
                <Field label="الفصل الدراسي" required>
                  <TermSelect
                    value={form.AdTermId || ""}
                    onValueChange={(id) => setNumber("AdTermId", String(id))}
                    required
                  >
                    <option value="">اختر ...</option>
                    {formScopedTerms.concat(terms.filter((t) => Number(t.AdTermId) === Number(form.AdTermId) && !formScopedTerms.some((x) => Number(x.AdTermId) === Number(t.AdTermId)))).map((t) => (
                      <option key={t.AdTermId} value={t.AdTermId}>
                        {t.AdTermName}
                      </option>
                    ))}
                  </TermSelect>
                </Field>
                  </div>
                </section>
                ) : null}
                {studioCourseLocked ? studioLockedStep("course", 1, "ماذا؟ المقرر", "يُفتح بعد اختيار الكلية والقسم والفصل") : studioFold("course", studioCourseExpanded, studioCourseDone, (
                <section className="schedule-form-section appt-step" aria-label="المقرر">
                  <header className="appt-step-head">
                    <span className="appt-num">1</span>
                    <div className="appt-q"><strong>ماذا؟ المقرر</strong><small>اكتب حرفين من اسمه أو رمزه</small></div>
                    {studioCourseDone ? <button type="button" className="appt-link" onClick={() => setStudioCourseOpen(false)}
                      data-guide-ignore="يطوي حقول المقرر سطراً واحداً بعد الاختيار؛ لا يغيّر شيئاً">تم</button> : null}
                  </header>
                  <div className="form-grid appt-fields appt-fields-3">
                <Field label="المقرر الدراسي" required>
                  <SearchableSelect
                    guideField="course-name"
                    ariaLabel="المقرر الدراسي"
                    value={courseName}
                    disabled={!form.AdSectionId}
                    onChange={(name) => {
                      // إعادة اختيار الاسم نفسه ليست تغييراً: لا يُصفَّر المقرر ولا تُعاد الأيام والنهاية ولا المرفق.
                      if (String(name) === courseName && Number(form.AdCourseId) > 0) return;
                      setCourseName(String(name));
                      setForm((p) => ({ ...p, AdCourseId: 0, companionRoomId:"", companionRoomLabel:"" }));
                    }}
                    options={courseNames.map((name) => { const ids = formCourses.filter((c) => c.CourseName === name).map((c) => Number(c.AdCourseId)); return { value: name, label: name, badge: courseOptionBadge(ids, planBadges, { reachLocked: ids.some(id => reachLocked(formReach.data?.courses?.[id])) }), chips: formCourses.some(c => c.CourseName === name && isSpecialNature(c)) ? <PracticalMark compact label="نظري + عملي" /> : undefined, hint: shortCourseCode(formCourses.find((c) => c.CourseName === name)?.CourseCode) || undefined, keywords: formCourses.filter((c) => c.CourseName === name).map((c) => String(c.CourseCode || "")).join(" ") }; })}
                    searchPlaceholder="اكتب اسم المقرر"
                    required
                  />
                  {courseSpellingTwins.length ? (
                    <small className="course-twin-hint" role="status" title="الاسمان إملاءٌ واحد لمقرر واحد غالباً؛ الدمج من «فحص المقررات المكررة» في مراجعة الصحيفة، ولا يُحذف شيء دون تأكيد.">
                      <AlertTriangle aria-hidden="true" /><span>إملاء آخر: «{courseSpellingTwins[0]}»</span><b>اقتراح دمج</b>
                    </small>
                  ) : null}
                  {!courseNames.length && form.AdSectionId ? <small className="field-inline-hint">لا تظهر مقررات لهذا القسم بعد. جرّبتُ الآن الجلب المباشر للقسم الحالي؛ إن استمرت القائمة فارغة فراجع بيانات المقررات في القسم نفسه.</small> : null}
                </Field>
                <Field label="رمز المقرر الدراسي" required>
                  <SearchableSelect
                    value={form.AdCourseId || ""}
                    disabled={!courseName}
                    autoSingle
                    ariaLabel="رمز المقرر الدراسي"
                    onChange={(picked) => {
                      const courseId = Number(picked) || 0;
                      // الرمز نفسه: لا شيء يتغير (الشعبة المكتوبة يدوياً تبقى، والأيام والنهاية كما حُفظت).
                      if (courseId && courseId === Number(form.AdCourseId || 0)) return;
                      setForm((p) => {
                        const previousCourseId = Number(p.AdCourseId) || 0;
                        const next = { ...p, AdCourseId: courseId, ...(courseId!==Number(p.AdCourseId||0)?{companionRoomId:"",companionRoomLabel:""}:{}) };
                        // The same assistance applies while editing. Opening an
                        // existing appointment keeps its saved section number;
                        // changing the course (or fixing an empty section) fills
                        // the next free section automatically.
                        const courseChanged = Boolean(courseId && courseId !== previousCourseId);
                        if (courseId && (courseChanged || !p.SCode || sectionAutofilled.current)) {
                          next.SCode = nextSectionCode(courseId, Number(p.AdTermId) || filterTerm || 0, editId);
                          sectionAutofilled.current = true;
                        }
                        return next;
                      });
                    }}
                    options={courseCodes.map((c) => ({ value: c.AdCourseId, label: String(c.CourseCode), badge: planBadges[Number(c.AdCourseId)] || undefined }))}
                    searchPlaceholder="اكتب الرمز"
                    required
                  />
                </Field>
                <Field
                  label={<span className="field-label-line"><span className="field-label-required-inline">الشعبة <span className="required" aria-hidden="true">*</span></span>{sectionHint ? <small className="field-inline-hint">{sectionHint}</small> : null}</span>}
                >
                  <input
                    value={form.SCode}
                    maxLength={20}
                    inputMode="numeric"
                    onChange={(e) => {
                      sectionAutofilled.current = false;
                      const value = normalizeArabicDigits(e.target.value);
                      if (englishDigits(value)) setForm((p) => ({ ...p, SCode: value }));
                    }}
                    required
                  />
                </Field>
                  </div>
                </section>
                ), (
                <div className={`appt-sumrow${studioChanged?.course ? " is-changed" : ""}`} aria-label={studioChanged?.course ? "المقرر — تغيّر" : "المقرر"} title={studioChanged?.course && studioOriginal ? `كان: شعبة ${String(studioOriginal.SCode || "")}` : undefined}>
                  <span className="appt-num is-done"><Check aria-hidden="true" /></span>
                  <span className="appt-kv"><span className="k">المقرر</span><span className="v">{courseName}<CourseTags courseId={form.AdCourseId} reach={formReachVerdict} /></span></span>
                  {labOffered ? <LabToggle on={isSpecialNature(formCourse)} locked={labLocked} busy={labBusy || saving} onToggle={() => void toggleLab()} /> : null}
                  {formCourse?.CourseCode ? <span className="appt-tag is-muted" dir="ltr">{String(formCourse.CourseCode)}</span> : null}
                  {courseSpellingTwins.length ? <span className="appt-tag is-warn" title={`إملاء آخر: «${courseSpellingTwins[0]}» — الدمج من «فحص المقررات المكررة» في مراجعة الصحيفة`}><AlertTriangle aria-hidden="true" />إملاء آخر</span> : null}
                  <span className="appt-sumrow-end">
                    <label className="appt-secchip" title={sectionHint ? String(sectionHint) : "رقم الشعبة"}>
                      <span>شعبة</span>
                      <input
                        value={form.SCode}
                        maxLength={20}
                        inputMode="numeric"
                        aria-label="الشعبة"
                        size={4}
                        onChange={(e) => {
                          sectionAutofilled.current = false;
                          const value = normalizeArabicDigits(e.target.value);
                          if (englishDigits(value)) setForm((p) => ({ ...p, SCode: value }));
                        }}
                        required
                      />
                      <Edit2 aria-hidden="true" />
                    </label>
                    <button type="button" className="appt-link" onClick={() => setStudioCourseOpen(true)}
                      data-guide-ignore="يفتح حقول المقرر والرمز والشعبة لتغييرها؛ لا يحفظ شيئاً">تغيير</button>
                  </span>
                </div>
                ))}
                {studioTeacherLocked ? studioLockedStep("teacher", 2, "من؟ الأستاذ", "يُفتح بعد اختيار المقرر") : studioFold("teacher", studioTeacherExpanded, studioTeacherDone, (
                <section className="schedule-form-section appt-step" aria-label="الأستاذ">
                  <header className="appt-step-head">
                    <span className="appt-num">2</span>
                    <div className="appt-q"><strong>من؟ الأستاذ</strong><small>أساتذة القسم والمنتدبون إليه</small></div>
                  {studioTeacherId && isFacultyPlaceholderId(studioTeacherId) ? null : <div className="instructor-tools"><MiniWeekToggle enabled={miniWeekEnabled} onChange={setMiniWeekEnabled} /></div>}
                    {studioTeacherDone ? <button type="button" className="appt-link" onClick={() => setStudioTeacherOpen(false)}
                      data-guide-ignore="يطوي حقل الأستاذ سطراً واحداً بعد الاختيار؛ لا يغيّر شيئاً">تم</button> : null}
                  </header>
                  <Field label="أستاذ المقرر" required>
                  <div data-guide-editor-field="instructor">
                  <InstructorPicker
                    value={Number(form.AdInstructorId) || 0}
                    onChange={(id) => { setForm((p) => ({ ...p, AdInstructorId: id })); if (id) setStudioTeacherOpen(false); }}
                    instructors={instructors as any}
                    departmentIds={departmentInstructorIds}
                    visitingIds={visitingIds}
                    visitingRosterIds={pickerVisitingRosterIds}
                    onCreated={(person) =>
                      setInstructors((current: any[]) =>
                        sortByName([...current, person], (row: any) => row.AdInstructorName))
                    }
                    onSelected={(person) => {
                      setInstructors((current: any[]) =>
                        mergeById(current, [person], row => Number(row.AdInstructorId), row => row.AdInstructorName));
                    }}
                    collegeId={Number(form.AdCollegeId) || filterCollege}
                    sectionId={Number(form.AdSectionId) || filterSection}
                    termId={Number(form.AdTermId) || filterTerm}
                    strictDepartmentOnly
                  />
                  </div>
                  </Field>
                </section>
                ), (
                <div className={`appt-sumrow${studioChanged?.teacher ? " is-changed" : ""}`} aria-label={studioChanged?.teacher ? "الأستاذ — تغيّر" : "الأستاذ"}>
                  <span className="appt-num is-done"><Check aria-hidden="true" /></span>
                  <span className="appt-avatar" aria-hidden="true">{studioInitial}</span>
                  <span className="appt-kv"><span className="k">الأستاذ</span><span className="v">{selectedInstructor?.AdInstructorName || ""}</span></span>
                  <PersonChips visiting={formVisiting(form.AdInstructorId)} trainee={formTrainees.has(Number(form.AdInstructorId))} />
                  {studioLoad ? <span className="appt-tag is-info" title="النصاب الآن ثم بعد هذا الموعد">النصاب <bdi dir="ltr">{studioLoad.loadNow}</bdi> ← <bdi dir="ltr">{studioLoad.loadAfter}</bdi></span> : null}
                  <span className="appt-sumrow-end">
                  {studioTeacherId && isFacultyPlaceholderId(studioTeacherId) ? null : <div className="instructor-tools"><MiniWeekToggle enabled={miniWeekEnabled} onChange={setMiniWeekEnabled} /></div>}
                    <button type="button" className="appt-link" onClick={() => setStudioTeacherOpen(true)}
                      data-guide-ignore="يفتح حقل الأستاذ لتغييره؛ لا يحفظ شيئاً">تغيير</button>
                  </span>
                </div>
                ))}
                {seatAssignRow ? (
                  <VacantAssign
                    picker={<InstructorPicker
                      value={seatPick}
                      onChange={setSeatPick}
                      instructors={(instructors as any[]).filter(person => !isFacultyPlaceholderId(Number(person.AdInstructorId))) as any}
                      departmentIds={departmentInstructorIds}
                      visitingIds={visitingIds}
                      visitingRosterIds={pickerVisitingRosterIds}
                      canCreate={false}
                      collegeId={Number(form.AdCollegeId) || filterCollege}
                      sectionId={Number(form.AdSectionId) || filterSection}
                      termId={Number(form.AdTermId) || filterTerm}
                      strictDepartmentOnly
                      emptyLabel="أسند إلى…"
                      hidePlaceholder
                    />}
                    pickedName={instructorById.get(seatPick)?.AdInstructorName || ""}
                    pickedVisiting={visitingIds.has(seatPick)}
                    pickedTrainee={formTrainees.has(seatPick)}
                    verdict={seatVerdict}
                    busy={replaceBusy}
                    onClear={() => setSeatPick(0)}
                    onAssign={() => void assignVacantTo(seatAssignRow, seatPick)}
                  />
                ) : null}
                {studioTimeLocked ? studioLockedStep("time", 3, "متى؟ الأيام والوقت", "يُفتح بعد اختيار الأستاذ", studioTimeSeed, studioTimeRef) : specialMode && formCourse ? (
                  <SpecialSectionBuilder
                    key={`${form.AdCourseId}:${specialRun}`}
                    course={formCourse}
                    scode={String(form.SCode || "")}
                    busy={saving}
                    collegeId={Number(form.AdCollegeId || 0)} sectionId={Number(form.AdSectionId || 0)} termId={Number(form.AdTermId || 0)}
                    theoryInstructorId={Number(form.AdInstructorId || 0)}
                    seed={theorySeed}
                    onCheck={checkSpecialSection}
                    onSave={saveSpecialSection}
                  />
                ) : (
                <section className="schedule-form-section appt-step is-time" aria-label="الأيام والوقت" ref={studioTimeRef} data-appt-step="time">
                  <header className="appt-step-head">
                    <span className="appt-num">3</span>
                    <div className="appt-q"><strong>متى؟ الأيام والوقت</strong><small>اختر الأيام أو نمطاً من اللائحة، ثم البداية</small></div>
                    {studioWasMark(studioTimeWas, "time")}
                    <AppointmentQuickSwap sources={quickSwapList} hasMine={Boolean(quickSwapMineNow)} mine={quickSwapMineNow} teacherId={studioTeacherId}
                      teacherName={String(selectedInstructor?.AdInstructorName || "")} teacherVisiting={formVisiting(studioTeacherId)} ownerName={id => String(instructorById.get(id)?.AdInstructorName || "")}
                      busy={replaceBusy} onApply={applyQuickSwap} />
                  </header>
                {apptCompact && studioWeekReal ? (
                  <div className={`appt-week-fold${studioWeekOpen ? " is-open" : ""}`}>
                    <button type="button" className="appt-week-toggle" aria-expanded={studioWeekOpen} aria-controls="appt-week-fold-body"
                      onClick={() => setStudioWeekOpen(open => !open)}
                      data-guide-ignore="يعرض أسبوع الأستاذ داخل خطوة الوقت أو يطويه؛ لا يغيّر الموعد">
                      <CalendarDays aria-hidden="true" />
                      <span>{studioWeekOpen ? "أخفِ أسبوع الأستاذ" : "اعرض أسبوع الأستاذ"}</span>
                      <ChevronDown aria-hidden="true" className="appt-week-toggle-caret" />
                    </button>
                    <div className="appt-week-fold-body" id="appt-week-fold-body" inert={!studioWeekOpen} aria-hidden={!studioWeekOpen}>
                      <div className="appt-week-fold-inner">{renderStudioWeek(true)}</div>
                    </div>
                  </div>
                ) : null}
                <Field label="الأيام" hint={formRegulationChips.length ? undefined : dayPatternNote}>
                  <div className={`checkbox-row day-pills${autofillFlash ? " is-autofilled" : ""}`}>
                    {days.map((d) => (
                      <label key={d.key}>
                        <input
                          type="checkbox"
                          checked={Boolean(form[d.key])}
                          onChange={(e) => chooseFormDay(d.key as RegDayKey, e.target.checked)}
                        />
                        <span>{d.label}</span>
                      </label>
                    ))}
                  </div>
                  <RegulationPatternChips
                    choices={formRegulationChips}
                    activeId={formRegulationChoice?.id}
                    fit={formRegulationFit}
                    onPick={applyRegulationChoice}
                    onApplyBest={patternOverridden ? applyApprovedPattern : undefined}
                    autofilled={autofillFlash}
                  />
                </Field>
                {editor === "edit" && isSpecialNature(formCourse) ? (
                  <label className="course-special-toggle ssb-edit-practical">
                    <input type="checkbox" checked={Boolean((form as any).practical)} onChange={event => setForm(current => ({ ...current, practical: event.target.checked }))}
                      aria-label="هذا اللقاء هو العملي من الشعبة" data-guide-ignore="يعلّم هذا اللقاء بأنه العملي من الشعبة؛ لا يحفظ شيئاً حتى تحفظ الموعد" />
                    <span><PracticalMark />هذا اللقاء هو العملي من الشعبة</span>
                  </label>
                ) : null}
                  <div className="form-grid appt-fields appt-time-fields">
                <Field label="بداية الوقت" required>
                  <div className="schedule-time-control" dir="ltr" ref={timeCounterAnchor}>
                    <TimeField
                      data-guide-editor-field="time"
                      onFocus={() => setStartTimeLimitNotice("")}
                     
          min={SCHEDULE_DAY_START_TIME}
          max={SCHEDULE_DAY_END_TIME}
                      value={form.fstarttime}
                      suggestions={ladderStartsForDays(formDays as RegDayKey[], undefined, undefined, formSpan)}
                      onOutOfRange={(limit) => {
                        const boundary = limit === "max" ? SCHEDULE_DAY_END_TIME : SCHEDULE_DAY_START_TIME;
                        setStartTimeLimitNotice(`${limit === "max" ? "ينتهي الدوام" : "يبدأ الدوام"} عند ${scheduleClockForDisplay(boundary)}.`);
                      }}
                      onChange={(e) => applyFormStart(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="schedule-time-counter-toggle"
                      aria-label="عدّاد الوقت"
                      aria-expanded={timeCounterOpen}
                      data-guide-ignore="زر يفتح عجلة الوقت المساعدة على حقل البداية نفسه؛ الحقل يبقى مُدخلاً مباشراً ولا يحتاج خطوة إرشاد مستقلة"
                      onClick={() => {
                        if (!timeCounterOpen) {
                          studioMark("wheel");
                          /* العجلة تُرى كاملةً فوق شريط الحفظ (البند 11). */
                          window.setTimeout(() => document.querySelector<HTMLElement>(".schedule-editor .time-counter-pop")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
                        }
                        setTimeCounterOpen((open) => !open);
                      }}
                    >
                      <Clock3 aria-hidden="true" />
                    </button>
                  </div>
                  <LadderStartHint days={formDays as RegDayKey[]} start={String(form.fstarttime || "")} length={formSpan} onPick={applyFormStart} />
                  {startTimeLimitNotice ? <small className="schedule-time-limit-note" role="status">{startTimeLimitNotice}</small> : null}
                  {timeCounterOpen ? (
                    <TimeCounterPopover
                      anchor={timeCounterAnchor.current}
                      start={form.fstarttime || SCHEDULE_DAY_START_TIME}
                      end={form.fendtime || form.fstarttime || SCHEDULE_DAY_START_TIME}
                      preferredDuration={formRegulationChoice?.minutes || expectedDurationForSelection(form)}
                      minTime={SCHEDULE_DAY_START_TIME}
                      maxTime={SCHEDULE_DAY_END_TIME}
                      endLimit={SCHEDULE_CLOCK_END_TIME}
                      lengths={wheelLengths(formCourse, formDays as RegDayKey[])}
                      onChange={(next) => {
                        /* العجلة تحفظ المدة: تحريك الساعة يعيد النهاية إلى النمط، وتغيير «المدة» تجاوزٌ متعمَّد.
                           المدة السابقة كما ترسمها العجلة نفسها (30د على الأقل، ومن 08:00 حين تكون البداية فارغة):
                           كان أول دوران للساعة في نموذجٍ جديد يُقرأ «تغيير مدة» (0 ← 30د) فيوقف الإكمال
                           ويترك 09:00–09:30 «خارج اللائحة» — السبب الجذري لملاحظة المالك في مسار العجلة. */
                        const shownStart = form.fstarttime || SCHEDULE_DAY_START_TIME;
                        const shownEnd = form.fendtime || form.fstarttime || SCHEDULE_DAY_START_TIME;
                        const spanBefore = Math.max(30, mins(shownEnd) - mins(shownStart));
                        const lengthChanged = mins(next.end) - mins(next.start) !== spanBefore;
                        const patterned = Boolean(completeSectionEnd(formCourse, formDays, next.start));
                        if (patterned) { setTimingOverride(false); flashAutofill(); }
                        if (lengthChanged && !patterned) setTimingOverride(regulationFit(formCourse, formDays, next.start, next.end) === "off" && regulationHours(formCourse) > 0);
                        setForm((p) => ({ ...p, fstarttime: next.start, fendtime: patterned ? (completeSectionEnd(formCourse, formDays, next.start) || next.end) : next.end }));
                      }}
                      onClose={() => setTimeCounterOpen(false)}
                    />
                  ) : null}
                </Field>
                <Field label={<span className="appt-label-row">نهاية الوقت</span>} required>
                  <div className={`schedule-time-control${autofillFlash ? " is-autofilled" : ""}`} dir="ltr">
                    {studioEndByPattern ? <span className="appt-pattern-mark" role="img" aria-label="النهاية حسب النمط" title="حسب النمط"><Ruler aria-hidden="true" /></span> : null}
                    <TimeField
                     
          min={SCHEDULE_DAY_START_TIME}
          max="23:59"
                      value={form.fendtime}
                      onFocus={() => setEndTimeLimitNotice("")}
                      onOutOfRange={(limit) => {
                        const boundary = limit === "max" ? SCHEDULE_DAY_END_TIME : SCHEDULE_DAY_START_TIME;
                        setEndTimeLimitNotice(`${limit === "max" ? "ينتهي الدوام" : "يبدأ الدوام"} عند ${scheduleClockForDisplay(boundary)}.`);
                      }}
                      onChange={(e) => {
                        setEndTimeLimitNotice("");
                        const end = e.target.value;
                        /* نهايةٌ بيد المستخدم لا تطابق النمط = تجاوزٌ متعمَّد (التنبيه + «طبّق النمط المعتمد»). */
                        setTimingOverride(regulationHours(formCourse) > 0 && (regulationFit(formCourse, formDays, String(form.fstarttime || ""), end) === "off" || endIsDeliberate(formCourse, formDays, String(form.fstarttime || ""), end)));
                        setForm((p) => ({ ...p, fendtime: end }));
                      }}
                      required
                    />
                  </div>
                  {endTimeLimitNotice ? <small className="schedule-time-limit-note" role="status">{endTimeLimitNotice}</small> : null}
                  {departmentHours ? <small className="schedule-time-limit-note" role="status">{departmentHours} — تنبيه فقط</small> : null}
                </Field>
                <div className="field appt-duration">
                  <span className="appt-duration-label">المدة</span>
                  <div className="appt-duration-value"><bdi dir="ltr">{studioDuration ? studioDuration : "—"}</bdi>{studioDuration ? <small>د</small> : null}<DurationBar segments={lectureSegments(studioDuration)} />
                  <SameSlotHint rows={rows} courseOf={(id: number) => courseById.get(id)} instructorName={(id: number) => instructorById.get(id)?.AdInstructorName || ""}
                    days={selectedFormDays.map(d => d.key as any)} start={String(form.fstarttime || "")} end={String(form.fendtime || "")}
                    excludeId={editId} {...conflictSkipIds(conflicts, isBlockingConflict)}
                    courseId={Number(form.AdCourseId) || undefined} sectionId={Number(form.AdSectionId) || filterSection || undefined} termId={Number(form.AdTermId) || filterTerm || undefined}
                    collegeId={Number(form.AdCollegeId) || filterCollege || undefined} scode={String(form.SCode || "")} dayWindow={activeScheduleWindow} />
                  </div>
                </div>
                  </div>
                  <EnrollmentLine sectionId={Number(form.AdSectionId) || filterSection || undefined} termId={Number(form.AdTermId) || filterTerm || undefined}
                    courseCode={String(courseById.get(Number(form.AdCourseId))?.CourseCode || "")} sectionCode={String(form.SCode || "")} />
                  {editorVerdict.blockers.length?<div className={`editor-validation-strip${editorUnderHours || editorOverHours ? " is-hours" : ""}`} role="alert" aria-label={editorVerdict.blockers[0].text}>
                    {editorUnderHours ? <>
                      <Timer aria-hidden="true" className="appt-inline-mark" />
                      <span className="appt-inline-text">ساعات الشعبة ناقصة</span>
                      <bdi className="appt-hours-figure" dir="ltr">{editorUnderHours[1]}<span>/</span>{editorUnderHours[2]} <small>د</small></bdi>
                    </> : editorOverHours ? <>
                      <Timer aria-hidden="true" className="appt-inline-mark" />
                      <span className="appt-inline-text">ساعات الشعبة زائدة</span>
                      <bdi className="appt-hours-figure" dir="ltr">{editorOverHours[2]}<span>/</span>{editorOverHours[1]} <small>س</small></bdi>
                    </> : <ConflictTimeline card={editorConflictCards.find((item: any) => item.source === editorVerdict.blockers[0].conflict)} text={editorBlockerLine(editorVerdict.blockers[0].text)} />}
                    <div className={`appt-inline-actions${!editorUnderHours && !editorOverHours && chainShown && editorVerdict.blockers.length === 1 ? " is-pair" : ""}`}>
                    {editorVerdict.blockers.length > 1 ? <button type="button" className="appt-inline-more" onClick={() => setStudioChecksOpen(true)}
                      data-guide-ignore="يفتح لوحة الفحص على بقية الموانع؛ لا يحفظ شيئاً"><bdi dir="ltr">+{editorVerdict.blockers.length - 1}</bdi></button> : null}
                    {editorUnderHours && labOffered && !specialMode ? <button type="button" className="appt-inline-alt lab-hint" onClick={() => void toggleLab()}
                      data-guide-ignore="يجعل ما اخترته نظرياً ويفتح إدخال العملي لبقية الساعات؛ لا يحفظ شيئاً"><FlaskConical aria-hidden="true" />الباقي عملي؟</button> : null}
                    {editorFreshSection ? <button type="button" className="appt-inline-alt is-fix" onClick={useFreshSection}
                      data-guide-ignore="يغيّر رقم الشعبة إلى الرقم الحرّ التالي لهذا المقرر فيزول مانع الساعات؛ لا يحفظ شيئاً"><Plus aria-hidden="true" />شعبة جديدة <bdi dir="ltr">{editorFreshSection}</bdi></button> : null}
                    {editorFitStart ? <button type="button" className="appt-inline-alt is-fix" onClick={() => { setForm(previous => ({ ...previous, fstarttime: editorFitStart, fendtime: endForStart(previous, editorFitStart) })); flashAutofill(); }}
                      data-guide-ignore="يقدّم بداية الموعد إلى آخر بدايةٍ من سُلّم اللائحة تنتهي ضمن الدوام الشامل؛ لا يحفظ شيئاً"><Clock3 aria-hidden="true" />ابدأ <bdi dir="ltr">{editorFitStart}</bdi></button> : null}
                    {editorRegulationBlocked && !patternOverridden ? <button type="button" className="appt-inline-alt is-fix" onClick={applyApprovedPattern}
                      data-guide-ignore="يعيد الأيام والنهاية إلى النمط المعتمد لساعات المقرر؛ لا يحفظ شيئاً"><Ruler aria-hidden="true" />طبّق النمط</button> : null}
                    {editorUnderHours ? <button type="button" className="appt-inline-alt is-fix" onClick={() => {
                      const end = completeSectionEnd(formCourse, formDays, String(form.fstarttime || ""));
                      if (end) { setTimingOverride(false); setForm(previous => ({ ...previous, fendtime: end })); flashAutofill(); }
                    }} data-guide-ignore="يكمل نهاية الموعد وفق ساعات المقرر والأيام المختارة؛ لا يحفظ شيئاً"><Ruler aria-hidden="true" />أكمل النمط</button> : null}
                    <button type="button" className="appt-inline-alt" onClick={() => goToAlternatives()} disabled={altBusy}
                      data-guide-ignore="يطلب بديلاً آمناً من محرك الاقتراح الموحد وينزل إليه في النموذج؛ لا يحفظ شيئاً">{altBusy ? "…" : "بديل"}</button>
                    {chainShown ? <ChainSolveButton onOpen={() => setChainOpen(true)} data-guide-ignore="يفتح ورقة «حلّ بسلسلة» لمعاينة نقلات مقترحة؛ لا يكتب شيئاً قبل التطبيق" /> : null}
                    </div>
                  </div>:null}
                  <ColleagueHoldNotice clashes={studioHolds.clashes} instructorName={id => instructorById.get(Number(id))?.AdInstructorName} />
                  {studioTimeDone && (studioPulseOpen || (studentFit?.graduates?.percent != null && studentFit.graduates.percent < 60) || Number((graduateImpact as any)?.graduates || 0) > 0) ? <StudentPulse fit={studentFit} graduateImpact={graduateImpact}
                    best={bestTime && (bestTime.start !== String(form.fstarttime || "") || bestTime.days.join() !== formDays.join()) ? bestTime : null}
                    bestBusy={bestBusy} currentDays={formDays} onPickBest={best => void pickBestTime(best)} loading={checking} showEmpty /> : null}
                  <div className={`appt-helpers ${studioHelpersOpen ? "is-open" : "is-closed"}`} role="group" aria-label="مساعدات الوقت"
                    onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
                      const box = event.currentTarget;
                      if (event.key === "Escape" && studioHelpersOpen) { event.stopPropagation(); setStudioHelpersOpen(false); box.querySelector<HTMLElement>(".appt-helpers-menu")?.focus(); return; }
                      if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key) || !studioHelpersOpen) return;
                      const items = [...box.querySelectorAll<HTMLElement>("button:not([disabled])")].filter(item => item.offsetParent !== null);
                      const at = items.indexOf(document.activeElement as HTMLElement); if (at < 0) return;
                      event.preventDefault();
                      items[(at + (event.key === "ArrowDown" || event.key === "ArrowLeft" ? 1 : -1) + items.length) % items.length]?.focus();
                    }}>
                    <button type="button" className="appt-helpers-menu" aria-haspopup="true" aria-expanded={studioHelpersOpen} onClick={() => setStudioHelpersOpen(open => !open)}
                      data-guide-ignore="يفتح قائمة مساعدات الوقت (اقترح لي وقتاً وقاعة · لاصق بمحاضرتي) أو يطويها؛ لا يغيّر الموعد">
                      <Sparkles aria-hidden="true" />مساعدات<ChevronDown aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="slot-advisor-ask"
                      onClick={(event) => { setStudioHelpersOpen(false); (askForSlots as any)(event); }}
                      disabled={slotBusy || !selectedFormDays.length}
                      title={selectedFormDays.length ? "اقترح أفضل ثلاث خانات" : "اختر الأيام أولاً"}
                      data-guide-ignore="يطلب من محرك الاقتراح أفضل ثلاث خانات وقتٍ وقاعة ويعرضها دون أن يغيّر الموعد؛ لا يحفظ شيئاً"
                    >
                      <Sparkles aria-hidden="true" />
                      {slotBusy ? "أبحث…" : "اقترح لي وقتاً وقاعة"}
                    </button>
                    <button type="button" className="appt-helper appt-pulse-toggle" aria-pressed={studioPulseOpen} disabled={!studioTimeDone}
                      onClick={() => setStudioPulseOpen(open => !open)}
                      data-guide-ignore="يفتح بطاقة «نبض الطلبة» أو يطويها؛ لا يغيّر الموعد">
                      <GraduationCap aria-hidden="true" />نبض الطلبة
                    </button>
                    {courseNature && courseNature.confidence !== "low" ? (
                      /* «املأ كالمعتاد» لا يعبّئ نمطاً خارج مكتبة الأنماط: التاريخُ اقتراحٌ لا يخالف اللائحة (المالك 2026-10-30). */
                      courseNature.suggestion && daysApprovedForHours(regulationHours(formCourse), courseNature.suggestion.days as RegDayKey[]) !== false ? (
                        <button
                          type="button"
                          className={`appt-helper appt-usual${studioUsualTaken ? " is-taken" : ""}`}
                          title={`كما يُدرَّس هذا المقرر عادةً: ${courseNature.summary} · من ${countOf(courseNature.terms, oblique(AR.term))} · ${countOf(courseNature.observations, AR.section)}${courseNature.sectionsPerTerm > 1 ? ` · عادةً ${countOf(courseNature.sectionsPerTerm, AR.section)} في الفصل` : ""}${studioUsualTaken ? ` · هذا الوقت لشعبة ${studioUsualTaken.SCode || "أخرى"}` : ""}`}
                        data-guide-target="schedule.action.quick-fill"
                        data-guide-title="املأ كالمعتاد"
                        data-guide-description="يعبّئ الأيام والوقت والمكان من النمط المعتاد لهذا المقرر لتختصر الإدخال اليدوي، ثم تراجع القيم قبل الحفظ."
                        onClick={() => {
                          studioMark("usual");
                          const seed = courseNature.suggestion!;
                          /* أيامُ العادة نمطٌ معتمد (وإلا لم يظهر الزر)، وطولُها من مكتبة الأنماط: عادةٌ بطولٍ آخر
                             تُعبَّأ بطول اللائحة، ولا تصير تجاوزاً متعمَّداً (المالك 2026-10-30). */
                          daysSeeded.current = false;
                          const seedEnd = regulationFit(formCourse, seed.days as RegDayKey[], seed.start, seed.end) === "off"
                            ? (regulationEnd(formCourse, seed.days as RegDayKey[], seed.start) || seed.end) : seed.end;
                          setTimingOverride(regulationFit(formCourse, seed.days as RegDayKey[], seed.start, seedEnd) === "off");
                          /* القاعة المعتادة تُكتب بمعرّفيها الرسميين، لا برمزها وحده (المراجعة 2026-11-14، البند 2):
                             كان الشريط يقول 901A02/301 والمختار يبقى على قاعةٍ سابقة، أو يُرفض الحفظ «بالأحمر» بلا أحمر.
                             قاعةٌ معتادة لم تعد في السجل الرسمي لا تُكتب: يختار المستخدم غيرها. */
                          const usualRoom = seed.building && seed.hall ? { building: String(seed.building), hall: String(seed.hall) } : null;
                          setForm(previous => {
                            const next: any = { ...previous };
                            days.forEach(day => { next[day.key] = seed.days.includes(day.key as any); });
                            next.fstarttime = seed.start;
                            next.fendtime = seedEnd;
                            if (usualRoom) Object.assign(next, { AdRoomCode: "", AdRoomHall: "", buildingId: undefined, roomId: undefined, locationStatus: undefined, companionRoomId: "", companionRoomLabel: "" });
                            if (seed.instructorId && !next.AdInstructorId) next.AdInstructorId = seed.instructorId;
                            return next;
                          });
                          /* الجوابُ لهذا المحرّر وهذا النطاق وحدهما: إغلاقُه أو فتحُ غيره أو تغييرُ الكلية/القسم/الفصل يُسقطه. */
                          const lookup = ++usualRoomLookup.current;
                          const scope = `${form.AdCollegeId}|${form.AdSectionId}|${form.AdTermId}`;
                          if (usualRoom) void resolveRegistryRoom(usualRoom.building, usualRoom.hall).then(found => {
                            if (!found || lookup !== usualRoomLookup.current) return;
                            setForm(previous => previous.roomId || previous.AdRoomCode || `${previous.AdCollegeId}|${previous.AdSectionId}|${previous.AdTermId}` !== scope ? previous : { ...previous, ...found });
                          });
                        }}
                        >
                          <History aria-hidden="true" />
                          <span>املأ كالمعتاد</span>
                          <small>{studioUsualTaken ? `هذا الوقت لشعبة ${studioUsualTaken.SCode || "أخرى"}` : courseNature.summary}</small>
                        </button>
                      ) : (
                        <span className="appt-helper is-static" title={`من ${countOf(courseNature.terms, oblique(AR.term))} · ${countOf(courseNature.observations, AR.section)}`}>
                          <History aria-hidden="true" /><span>كما يُدرَّس عادةً</span><small>{courseNature.summary}</small>
                        </span>
                      )
                    ) : null}
                {Number(form.AdInstructorId || 0) && !isFacultyPlaceholderId(Number(form.AdInstructorId)) ? (
                  <LectureStickChips
                    teacherId={Number(form.AdInstructorId)}
                    rows={rows}
                    termId={Number(form.AdTermId || filterTerm || 0)}
                    collegeId={Number(form.AdCollegeId || 0)}
                    excludeId={editor === "edit" ? Number(editId || 0) : 0}
                    course={formCourse}
                    courses={courseById}
                    window={miniWeekWindow}
                    draft={form}
                    original={editor === "edit" ? editorOriginalRow : null}
                    onPick={pickFromMiniWeek}
                  />
                ) : null}
                  </div>
                  <div className="slot-advisor appt-tray-slot">
                    {slotIdeas ? (
                      slotIdeas.length || slotReplaceable.length ? (
                        <RoomSuggestionCards variant="slot" suggestions={slotIdeas} onSelect={takeSlot} label="أفضل الأوقات والقاعات"
                          replaceable={slotReplaceable} replaceBusy={replaceBusy}
                          onReplaceable={(section, action) => void placeholderAction(section, action)} />
                      ) : (
                        <SuggestionEmpty reason={slotIdeasReason} note={slotIdeasNote || "لا توجد خانة خالية بهذه الأيام والمدة."} />
                      )
                    ) : null}
                  </div>
                  {/* ── «بدائل آمنة» داخل النموذج: «بديل» في لوحة الفحص ينزل إليها بسلاسة ويضيئها. */}
                  {altBusy || alternatives ? (
                    <section ref={alternativesRef} id="appointment-alternatives" tabIndex={-1} className="appointment-alternatives" aria-label="بدائل آمنة" aria-busy={altBusy}>
                      <header className="appointment-alternatives-head">
                        <span className="appointment-alternatives-mark" aria-hidden="true"><WandSparkles /></span>
                        <b>بدائل آمنة</b>
                        {altBusy ? <Loader2 className="checks-spin" aria-label="يبحث" /> : null}
                        <button type="button" className="appointment-alternatives-close" aria-label="إغلاق البدائل" onClick={() => setAlternatives(null)}
                          data-guide-ignore="يغلق قائمة البدائل الآمنة؛ لا يغيّر الموعد"><X aria-hidden="true" /></button>
                      </header>
                      {alternatives ? (
                        alternatives.slots.length || (editor === "create" && Number(form.AdInstructorId || 0) && alternatives.replaceable.length)
                          ? <RoomSuggestionCards variant="slot" suggestions={alternatives.slots} onSelect={takeSlot} label="أوقات وقاعات بلا تعارض"
                              replaceable={editor === "create" && Number(form.AdInstructorId || 0) ? alternatives.replaceable : []} replaceBusy={replaceBusy}
                              onReplaceable={(section, action) => void placeholderAction(section, action)} />
                          : <SuggestionEmpty reason={alternatives.reason} note={alternatives.note} />
                      ) : <div className="appointment-alternatives-skeleton" aria-hidden="true"><i /><i /><i /></div>}
                    </section>
                  ) : null}
                </section>
                )}
                {specialMode ? null : studioPlaceLocked ? studioLockedStep("place", 4, "أين؟ المبنى والقاعة", "يُفتح بعد الأيام والوقت", studioRoomSeed) : (
                <section className="schedule-form-section appt-step is-place" aria-label="المكان" data-appt-step="place">
                  <header className="appt-step-head">
                    <span className="appt-num">4</span>
                    <div className="appt-q"><strong>أين؟ المبنى والقاعة</strong><small>قاعات القسم، والمشتركة، والمستعارة المعتمدة</small></div>
                    {studioWasMark(studioRoomWas, "room")}
                  </header>
                  <div className="form-grid appt-place">
                <LocationPicker
                  collegeId={Number(form.AdCollegeId||0)}
                  sectionId={Number(form.AdSectionId||0)}
                  termId={Number(form.AdTermId||0)}
                  showDepartmentHistory={false}
                  value={form}
                  courseRoomType={String(courseById.get(Number(form.AdCourseId||0))?.CourseRoomType||"")}
                  courseTeachingMode={String(courseById.get(Number(form.AdCourseId||0))?.CourseTeachingMode||"")}
                  seatsNeeded={Number(courseById.get(Number(form.AdCourseId||0))?.MaxStudent||0)}
                  onChange={(patch)=>{setForm(current=>{
                    /* المرفق المرافق يتبع الموقع: يُمحى فقط إن تغيّر المبنى فعلاً — لا عند كل
                       تطبيعٍ للموقع، وإلا فتح تعديلُ موعدٍ سليم ومرفقُه ممحوّ (A3). */
                    const buildingChanged = "buildingId" in patch && String(patch.buildingId || "") !== String(current.buildingId || "");
                    return {...current,...patch,...(buildingChanged?{companionRoomId:"",companionRoomLabel:""}:{})};
                  });}}
                  showRaw={editor==="edit"}
                  hallAction={hallAvailabilityReady && Number(form.AdSectionId||0) ? (
                    <div className="room-suggest">
                      <button
                        type="button"
                        className={`room-suggest-ask${roomIdeas ? " open" : ""}`}
                        onClick={() => void askForRooms()}
                        disabled={roomIdeasBusy}
                        aria-expanded={Boolean(roomIdeas)}
                        title="ابحث في كل قاعات القسم عن قاعة خالية في هذه الأيام وهذا الوقت"
                        data-guide-ignore="يقترح قاعة خالية من قاعات القسم في الأيام والوقت المحددين؛ لا يحفظ شيئاً حتى تختار"
                      >
                        <Sparkles aria-hidden="true" />
                        <span>{roomIdeasBusy ? "أبحث…" : "اقترح قاعة متاحة"}</span>
                      </button>
                      {roomIdeas ? (
                        roomIdeas.length || roomReplaceable.length ? (
                          <RoomSuggestionCards suggestions={roomIdeas} onSelect={takeSlot} label="قاعات متاحة في هذا الوقت"
                            replaceable={roomReplaceable} replaceBusy={replaceBusy}
                            onReplaceable={(section, action) => void placeholderAction(section, action)} />
                        ) : (
                          <SuggestionEmpty reason={roomIdeasReason} note={roomIdeasNote || "لا توجد قاعة خالية من قاعات القسم في هذا الوقت."} />
                        )
                      ) : null}
                      <RoomSwapCard swaps={roomSwapIdeas} busy={roomSwapBusy} mineLabel={courseById.get(Number(form.AdCourseId || 0))?.CourseName || "موعدك"} onApply={swap => void takeRoomSwap(swap)} />
                    </div>
                  ) : null}
                />
                <CompanionFacilityPicker
                  course={courseById.get(Number(form.AdCourseId||0))}
                  form={form}
                  excludeId={editor==="edit"?Number(editId||0):undefined}
                  onChange={patch=>{setForm(current=>({...current,...patch}));}}
                />
                {/* ── جسرٌ إلى الاستعارة، حين تكون عالقاً وحده ────────────────
                    حدّدتَ اليوم والوقت ولم تجد قاعةً تختارها؟ سطرٌ هادئ واحد
                    يعرض عليك استعارة قاعة من قسم آخر، ويفتح اللوحة على مكانها.
                    يظهر في هذه الحال وحدها، ويغيب فور اختيار القاعة — لا زحمة
                    في نموذجٍ مكتظ أصلاً. */}
                {/* يكفي أن تكون بدأت تحديد الموعد (يومٌ أو وقت) ولم تختر قاعة
                    بعد؛ فالجسر يظهر مبكراً بجانب القاعة ويغيب فور اختيارها. */}
                {Number(form.AdTermId||0) && Number(form.AdCollegeId||0) && Number(form.AdSectionId||0)
                  && (selectedFormDays.length || form.fstarttime || form.fendtime)
                  && !form.roomId && form.locationStatus !== "PENDING_ROOM" ? (
                  <div className="schedule-borrow">
                    <button
                      type="button"
                      className={`schedule-borrow-hint${borrowOpen ? " open" : ""}`}
                      aria-expanded={borrowOpen}
                      data-guide-ignore="يفتح استعارةً مصغّرة داخل المحرر حين لم تُختر قاعة بعد؛ لا يحجز بنفسه ولا يغادر الشاشة"
                      onClick={() => void openBorrow()}
                    >
                      <ArrowLeftRight aria-hidden="true" />
                      <span>لم تجد قاعة متاحة في هذا الوقت؟ <b>استعِر قاعة من قسم آخر</b></span>
                      <ChevronDown className="schedule-borrow-chevron" aria-hidden="true" />
                    </button>
                    {borrowOpen ? (
                      <div className="schedule-borrow-panel">
                        {borrowBusy && !borrowRooms.length ? <p className="schedule-borrow-empty">يبحث عن قاعات متاحة…</p> : null}
                        {!borrowBusy && !borrowRooms.length && !borrowMsg ? <p className="schedule-borrow-empty">لا قاعة متاحة للاستعارة في هذا اليوم والوقت الآن.</p> : null}
                        {borrowRooms.length > 5 ? (
                          <div className="schedule-borrow-search">
                            <Search aria-hidden="true" />
                            <input
                              type="search"
                              value={borrowQuery}
                              onChange={event => setBorrowQuery(event.target.value)}
                              placeholder="ابحث بالقاعة أو القسم…"
                              aria-label="ابحث بالقاعة أو القسم"
                              data-guide-ignore="بحثٌ خفيف داخل قائمة الاستعارة المصغّرة"
                            />
                          </div>
                        ) : null}
                        {borrowRooms.length > 5 ? (() => {
                          /* فلاتر مترابطة كاللوحة: خيارات كل فلترٍ تُحسب من الصفوف
                             التي تطابق الفلاتر الأخرى، لا من كل الصفوف — فاختيار
                             المبنى يضيّق الأقسام، واختيار القسم يضيّق المباني. */
                          const matchExcept = (op: any, except: string) =>
                            (except === "day" || !borrowDay || String(op.day) === borrowDay)
                            && (except === "building" || !borrowBuilding || String(op.building || op.roomCode) === borrowBuilding)
                            && (except === "dept" || !borrowDept || String(op.ownerSectionId) === borrowDept);
                          const uniq = (key: "day" | "building" | "dept") => {
                            const seen = new Map<string, { value: string; label: string }>();
                            for (const op of borrowRooms) {
                              if (!matchExcept(op, key)) continue;
                              const value = String(key === "day" ? op.day : key === "building" ? op.building || op.roomCode : op.ownerSectionId);
                              if (!value || value === "undefined" || seen.has(value)) continue;
                              seen.set(value, { value, label: key === "day" ? (op.dayLabel || value) : key === "building" ? value : (op.ownerSectionName || value) });
                            }
                            return [...seen.values()];
                          };
                          const dayOpts = uniq("day"), buildingOpts = uniq("building"), deptOpts = uniq("dept");
                          if (dayOpts.length < 2 && buildingOpts.length < 2 && deptOpts.length < 2) return null;
                          const active = borrowDay || borrowBuilding || borrowDept;
                          return (
                            <div className="schedule-borrow-selects">
                              {dayOpts.length > 1 ? (
                                <select aria-label="تصفية باليوم" value={borrowDay} onChange={e => setBorrowDay(e.target.value)} data-guide-ignore="تصفية قائمة الاستعارة المصغّرة باليوم">
                                  <option value="">كل الأيام</option>
                                  {dayOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              ) : null}
                              {buildingOpts.length > 1 ? (
                                <select aria-label="تصفية بالمبنى" value={borrowBuilding} onChange={e => setBorrowBuilding(e.target.value)} data-guide-ignore="تصفية قائمة الاستعارة المصغّرة بالمبنى">
                                  <option value="">كل المباني</option>
                                  {buildingOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              ) : null}
                              {deptOpts.length > 1 ? (
                                <select aria-label="تصفية بالقسم" value={borrowDept} onChange={e => setBorrowDept(e.target.value)} data-guide-ignore="تصفية قائمة الاستعارة المصغّرة بالقسم">
                                  <option value="">كل الأقسام</option>
                                  {deptOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              ) : null}
                              {active ? <button type="button" className="schedule-borrow-clear" onClick={() => { setBorrowDay(""); setBorrowBuilding(""); setBorrowDept(""); }} data-guide-ignore="مسح مرشِّحات قائمة الاستعارة المصغّرة">مسح</button> : null}
                            </div>
                          );
                        })() : null}
                        {(() => {
                          const q = borrowQuery.trim().toLowerCase();
                          const matched = borrowRooms.filter(op =>
                            (!q || `${op.roomCode}/${op.roomHall} ${op.ownerSectionName || ""}`.toLowerCase().includes(q))
                            && (!borrowDay || String(op.day) === borrowDay)
                            && (!borrowBuilding || String(op.building || op.roomCode) === borrowBuilding)
                            && (!borrowDept || String(op.ownerSectionId) === borrowDept));
                          const shown = matched.slice(0, 5);
                          if (!matched.length && borrowRooms.length) return <p className="schedule-borrow-empty">لا نتيجة لبحثك.</p>;
                          if (!shown.length) return null;
                          return (
                            <>
                              <ul className="schedule-borrow-list">
                                {shown.map(op => (
                                  <li key={op.id}>
                                    <span className="schedule-borrow-room" dir="ltr">{op.roomCode}/{op.roomHall}</span>
                                    <span className="schedule-borrow-owner">
                                      <b>{op.ownerSectionName}</b>
                                      {op.startTime && op.endTime ? <em className="schedule-borrow-time" dir="ltr">{op.dayLabel ? `${op.dayLabel} · ` : ""}{formatScheduleTimeRange(op.startTime, op.endTime)}</em> : null}
                                    </span>
                                    <button type="button" disabled={borrowBusy} onClick={() => void requestBorrow(op)} data-guide-ignore="يرسل طلب استعارة قاعة من داخل المحرر دون مغادرته">اطلب</button>
                                  </li>
                                ))}
                              </ul>
                              {matched.length > shown.length ? <p className="schedule-borrow-more">و{countOf(matched.length - shown.length, AR.room)} غيرها — حدِّد البحث لتضييقها.</p> : null}
                            </>
                          );
                        })()}
                        {borrowMsg ? <p className="schedule-borrow-msg">{borrowMsg}</p> : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {roomOwner ? (
                  <div className="room-owner-note" role="status">
                    <span className="room-owner-mark" aria-hidden="true"><Building2 /></span>
                    <div>
                      <strong>
                        <bdi>{roomOwner.room}/{roomOwner.hall}</bdi> قاعة {roomOwner.section || "قسم آخر"}
                      </strong>
                      <span>
                        {roomOwner.college ? `${roomOwner.college} · ` : ""}
                        {roomOwner.share}% من حجوزاتها المسجلة لهذا القسم. يمكنك المتابعة إذا كان الحجز متفقاً عليه.
                      </span>
                    </div>
                    <button type="button" data-guide-feature-id="schedule.action.move-room" onClick={() => setForm(p => ({ ...p, AdRoomCode: "", AdRoomHall: "", buildingId: undefined, roomId: undefined, locationStatus: undefined }))}>
                      تغيير القاعة
                    </button>
                  </div>
                ) : null}
                  </div>
                </section>
                )}
              </div>
              {specialMode ? (
                <div className="save-preview appt-bar ssb-bar" role="group" aria-label="إجراءات الشعبة">
                  <div className="form-actions"><SecondaryButton data-guide-ignore="تراجع — لا يحفظ شيئاً" type="button" onClick={() => void requestClose()}>تراجع</SecondaryButton></div>
                </div>
              ) : (
              <div className="save-preview appt-bar" role="group" aria-label="ملخّص الموعد">
                <button type="button" ref={studioStatusRef} className={`appt-status is-${studioTone}`} aria-expanded={studioChecksOpen} aria-controls="appt-checks"
                  onClick={() => setStudioChecksOpen(open => !open)}
                  data-guide-ignore="يفتح لوحة فحص الموعد من اليسار بكل الموانع والتنبيهات وتفاصيلها؛ لا يحفظ شيئاً">
                  {studioTone === "block" ? <span className="appt-status-count is-block"><X aria-hidden="true" />{studioBlockers}</span> : null}
                  {studioNotes && studioTone !== "missing" ? <span className="appt-status-count is-warn"><AlertTriangle aria-hidden="true" />{studioNotes}</span> : null}
                  <span className="appt-status-word">
                    {studioTone === "locked" ? "لا يُحفظ الآن"
                      : studioTone === "block" ? countOf(studioBlockers, AR.blocker)
                        : studioTone === "checking" ? <><Loader2 aria-hidden="true" className="checks-spin" />يفحص…</>
                          : studioTone === "missing" ? (studioMissing.length >= 5 ? "ابدأ بالمقرر" : studioMissing.length > 1 ? `التالي: ${studioMissing[0]}` : `ناقص: ${studioMissing[0]}`)
                            : studioTone === "warn" && editor === "edit" && !editorDirty ? "لم يتغيّر شيء"
                            : studioTone === "warn" ? countOf(studioNotes, AR.note)
                              : editor === "edit" && !editorDirty ? <><CheckCircle2 aria-hidden="true" />لم يتغيّر شيء</>
                                : <><CheckCircle2 aria-hidden="true" />جاهز للحفظ</>}
                  </span>
                  <span className="appt-status-more">التفاصيل<ChevronLeft aria-hidden="true" /></span>
                </button>
                <FormActions onBack={() => void requestClose()} loading={saving} submitLabel="احفظ الموعد" submitDisabled={Boolean(!selectedFormDays.length||!editorVerdict.canSave||studioMissing.length>0||(editor==="edit"&&!editorDirty))} />
              </div>
              )}
            </form>
          </Surface>
          {apptCompact ? null : (
          <div className="editor-side appt-side">
          {studioWeekReal ? renderStudioWeek(false) : null}
          {studioWeekShown && !studioTeacherId ? (
            <div className="appt-week-ghost" aria-hidden="true">
              <CalendarDays />
              <b>هنا يظهر «أسبوع الأستاذ» وحده</b>
              <small>بعد اختيار الأستاذ، بجانب خطوة الوقت</small>
            </div>
          ) : null}
          </div>
          )}
        </div>
        <div className={`appt-drawer-scrim${studioChecksOpen ? " is-open" : ""}`} onClick={() => setStudioChecksOpen(false)} aria-hidden="true" />
        <div id="appt-checks" className={`appt-drawer${studioChecksOpen ? " is-open" : ""}`} role="dialog" aria-modal={studioChecksOpen ? "true" : undefined} aria-label="فحص الموعد">
          <div className="appt-drawer-head">
            <span className="appt-drawer-grip" aria-hidden="true" />
            <b>فحص الموعد</b>
            <button type="button" ref={studioDrawerCloseRef} className="appt-drawer-close" onClick={() => setStudioChecksOpen(false)} aria-label="إغلاق لوحة الفحص"
              data-guide-ignore="يغلق لوحة فحص الموعد؛ لا يغيّر شيئاً"><X aria-hidden="true" /></button>
          </div>
          <div className="appt-drawer-body">
          <AppointmentChecksPanel
            verdict={editorVerdict}
            missing={studioMissing}
            saveLabel="احفظ الموعد"
            checking={checking}
            lockedReason={approvalLock}
            alternativeBusy={altBusy}
            onAlternative={() => goToAlternatives()}
            onChainSolve={chainShown ? () => setChainOpen(true) : undefined}
            onApplyPattern={patternOverridden ? applyApprovedPattern : undefined}
            onOpenReach={formReachNote ? () => void formReach.setOpen(Number(form.AdCourseId || 0), true) : undefined}
            reachBusy={Boolean(formReach.busy)}
            /* ملاحظات اللائحة التي يعدّها شريط الحفظ (studioNotes) تُعرض في اللوحة نفسها، فلا يقول الشريط «ملاحظتان» واللوحة «جاهز». */
            {...({ regulationNotes: regulationIssues } as Record<string, unknown>)}
            renderConflict={detail => {
              const card = editorConflictCards.find(item => item.source === detail.conflict);
              return card ? renderEditorConflictCard(card) : null;
            }}
          >
            {editorVerdict.blockers.length ? (
              <div className="solver-box">
                <SecondaryButton type="button" onClick={() => goToAlternatives()} disabled={altBusy} data-guide-ignore="يطلب بدائل آمنة (القاعة نفسها في وقت آخر أو قاعة أخرى في الوقت نفسه) من محرك الاقتراح الموحد وينزل إليها؛ لا يحفظ شيئاً">
                  <WandSparkles />
                  {altBusy ? "أبحث عن البدائل..." : "اقترح بديلاً آمناً"}
                </SecondaryButton>
              </div>
            ) : null}
            {editorRegulation.length ? (
              <details className="decision-accordion decision-accordion--regulation">
                <summary className="decision-accordion-summary">
                  <span className="decision-accordion-title decision-regulation-title">
                    <ClipboardCheck />
                    <span><strong>موانع اللائحة</strong><small>{DECISION_1913_LABEL}</small></span>
                  </span>
                </summary>
                <div className="decision-accordion-body">
                  <section className="decision-section decision-section--regulation" role="status" aria-label={`ملاحظات اللائحة · ${DECISION_1913_LABEL}`}>
                    <div className="decision-note-list">
                      {editorRegulationCards.map((finding) => (
                        <article key={finding.rule} className={`decision-note decision-note--${finding.severity} decision-note--feature`}>
                          <div className="decision-feature-topline">
                            <span className="decision-card-kicker">مانع اعتماد · {DECISION_1913_LABEL}</span>
                            <em className="decision-card-flag">{finding.article || "معلومة"}</em>
                          </div>
                          <div className="decision-feature-hero">
                            <div className="decision-note-body">
                              <strong>{finding.title}</strong>
                              {finding.detail ? <details className="decision-note-details"><summary>التفاصيل</summary><p>{finding.detail}</p></details> : null}
                            </div>
                            <div className="decision-note-icon" aria-hidden="true">
                              {finding.icon === "history" ? <History /> : finding.icon === "room" ? <Building2 /> : <Lightbulb />}
                            </div>
                          </div>
                          {finding.metric ? (
                            <div className="regulation-metric-strip" aria-hidden="true">
                              <div><span>الحالي</span><strong>{finding.metric.current.toLocaleString("ar-KW-u-nu-latn")} {finding.metric.unit}</strong></div>
                              <div className="regulation-metric-emphasis"><span>{finding.metric.delta > 0 ? "أكثر بـ" : finding.metric.delta < 0 ? "أقل بـ" : "مطابق"}</span><strong>{Math.abs(finding.metric.delta).toLocaleString("ar-KW-u-nu-latn")} {finding.metric.unit}</strong></div>
                              <div><span>المعتاد</span><strong>{finding.metric.usual.toLocaleString("ar-KW-u-nu-latn")} {finding.metric.unit}</strong></div>
                            </div>
                          ) : (
                            <div className="regulation-facts" aria-hidden="true">
                              <div><span>مدة اللقاء</span><strong>{finding.currentDurationLabel}</strong></div>
                              <div><span>الأيام</span><strong>{finding.selectedDaysLabel}</strong></div>
                              <div><span>المرجع</span><strong>{finding.article || "لائحة"}</strong></div>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              </details>
            ) : null}
            {patternNotice ? (
              <div className="pattern-notice-box">
                <style>{PATTERN_LIBRARY_CSS}</style>
                <div dangerouslySetInnerHTML={{ __html: patternNotice }} />
              </div>
            ) : null}
            {lectureNotice ? (
              <div className="schedule-lecture-advisory" role="status" aria-label={`ملاحظة استرشادية، لا تمنع الحفظ: ${lectureNotice}`} title={lectureNotice}>
                <span className="schedule-lecture-advisory__icon" aria-hidden="true"><AlertTriangle /></span>
                <div className="schedule-lecture-advisory__body">
                  <div className="schedule-lecture-advisory__head"><b>مدة اللقاء</b><span>ملاحظة فقط · لا تمنع الحفظ</span></div>
                  <div className="schedule-lecture-advisory__facts">
                    <span><small>المحدد</small><strong><Clock3 aria-hidden="true" />{lectureAdvisoryFacts(lectureNotice).actual}</strong></span>
                    <ArrowLeftRight aria-hidden="true" className="schedule-lecture-advisory__arrow" />
                    <span><small>المعتاد</small><strong><CalendarDays aria-hidden="true" />{lectureAdvisoryFacts(lectureNotice).expected}</strong></span>
                    <span><small>الفاصل</small><strong><Timer aria-hidden="true" />{lectureAdvisoryFacts(lectureNotice).gap}</strong></span>
                  </div>
                </div>
              </div>
            ) : null}
            {graduateNotice ? (
              <div className="schedule-lecture-advisory schedule-graduate-advisory" role="status" aria-label={`ملاحظة لا تمنع الحفظ: ${graduateNotice}`}>
                <span className="schedule-lecture-advisory__icon" aria-hidden="true"><GraduationCap /></span>
                <div className="schedule-lecture-advisory__body">
                  <div className="schedule-lecture-advisory__head"><b>{graduateNotice}</b><span>{GRADUATE_NOTE_TAG}</span></div>
                </div>
              </div>
            ) : null}
            {planningSectionCountNotice ? (
              <div className="schedule-lecture-advisory schedule-planning-count-advisory" role="status">
                <span className="schedule-lecture-advisory__icon" aria-hidden="true"><AlertTriangle /></span>
                <div className="schedule-lecture-advisory__body">
                  <div className="schedule-lecture-advisory__head"><b>عدد الشعب أعلى من التخطيط</b><span>تنبيه فقط · لا يمنع الحفظ</span></div>
                  <p>{planningSectionCountNotice}</p>
                </div>
              </div>
            ) : null}
          </AppointmentChecksPanel>
          {chainOpen ? (
            <ChainSolveSheet
              open={chainOpen}
              onClose={() => setChainOpen(false)}
              input={chainInputNow()}
              onApplied={() => { forgetSuggestions(); checkCache.current.clear(); lastCheckFormKey.current = ""; void loadRows({ silent: true }).catch(() => undefined); }}
              onUndone={() => { forgetSuggestions(); checkCache.current.clear(); lastCheckFormKey.current = ""; void loadRows({ silent: true }).catch(() => undefined); }}
            />
          ) : null}
          </div>
        </div>
      </div>
    );
  const dockSuppressed = Boolean(
    focusMode ||
    presentationMode ||
    livingPanelOpen ||
    reviewOpen ||
    editor !== "index" ||
    viewDialog ||
    transferOpen ||
    undoLogOpen ||
    paletteOpen ||
    shortcutsOpen ||
    driftOpen ||
    inboxOpen ||
    clash ||
    context ||
    quick ||
    repair ||
    historicalChoice ||
    mobileViewGate
  );
  /*
    The dock stands aside while the page's own quick-search row passes behind it.
    On a phone the dock rides just above the tab bar, and on first load the
    «بحث سريع» row sits exactly in that band — the floating «+» and search covered
    the very field they duplicate. Only the bottom band of the window is watched,
    so the dock is back the moment the row scrolls on; the CSS acts on phones only.
  */
  const [dockTucked, setDockTucked] = useState(false);
  useEffect(() => {
    const row = searchRef.current?.closest(".schedule-quick-search");
    if (!row || dockSuppressed || typeof IntersectionObserver === "undefined") { setDockTucked(false); return; }
    let io: IntersectionObserver | null = null;
    const watch = () => {
      io?.disconnect();
      const band = 170;
      /* «المنتدبون» صفٌّ يُضغط مثل البحث، فيتنحّى الشريط له كذلك في النافذة الضيقة. */
      const inBand = new Set<Element>();
      io = new IntersectionObserver(entries => {
        entries.forEach(entry => entry.isIntersecting ? inBand.add(entry.target) : inBand.delete(entry.target));
        setDockTucked(inBand.size > 0);
      }, { rootMargin: `-${Math.max(0, window.innerHeight - band)}px 0px 0px 0px` });
      io.observe(row);
      const visiting = row.closest(".schedule-page")?.querySelector(".visiting-filter");
      if (visiting) io.observe(visiting);
    };
    watch();
    window.addEventListener("resize", watch);
    return () => { window.removeEventListener("resize", watch); io?.disconnect(); };
  }, [dockSuppressed, viewMode, scheduledVisitingIds.size]);
  const liveEditors = peers.filter(peer => peer.editing).length;
  const liveHolders = peers.filter(peer => peer.holding).length;
  const liveCollaborators = peers.filter(peer => peer.cell || peer.holding || peer.editing).length;

  useEffect(() => {
    if (!error) return;
    const now = Date.now();
    guideFailureTimesRef.current = [...guideFailureTimesRef.current.filter(value => now - value < 45_000), now].slice(-6);
    const profile = loadGuideProfile(Number(user?.SystemUserId || 0));
    const moveFeature = featureById("schedule.action.move-room");
    const moveLike = /تعارض|موضع|قاعة|أستاذ|نقل|السحب|الوقت/.test(error);
    const feature = moveLike ? moveFeature || null : null;
    const failureCount = guideFailureTimesRef.current.length;
    const baseline = profile.mastery?.["schedule.action.move-room"]?.baseline;
    const retryBaseline = Number(baseline?.averageRetries || 0);
    const unusualRetry = moveLike && failureCount >= Math.max(2, Math.ceil(retryBaseline + 2));
    const friction = evaluateGuideFriction(profile, feature, [
      { type:"validation-repetition", count:failureCount, weight:1.35, knownFailure:/تعارض|تعذر|لا يمكن/.test(error) },
      ...(moveLike ? [{ type:"journey-failure", count:Math.max(1,failureCount-1), weight:1.2, knownFailure:true }] : []),
      ...(unusualRetry ? [{ type:"personal-baseline-anomaly", count:1, weight:2.1, knownFailure:true }] : []),
    ]);
    if (friction.confidence === "low") return;
    const reason = classifyGuideReason({ mastery:friction.mastery, blocked:true, anomaly:failureCount >= (friction.mastery >= .72 ? 3 : 2) });
    const expertAnomaly = friction.mastery >= .72 && failureCount >= 3;
    setGuideDetectedHelp({
      key: moveLike ? "schedule.move.repeated-failure" : "schedule.repeated-error",
      featureId: moveLike ? "schedule.action.move-room" : undefined,
      title: expertAnomaly ? "هذه العملية لا تسير كالمعتاد" : reason === "BLOCKED" ? "هناك ما يمنع إكمال هذه الخطوة" : "تكررت المشكلة في هذه الخطوة",
      detail: error,
      level: friction.confidence === "high" ? "strong" : "soft",
    });
    telemetryGuide(`${moveLike ? "نقل مقرر" : "الجدول"}|${friction.confidence}|${reason}`);
  }, [error, user?.SystemUserId]);
  useEffect(() => {
    if (!mobileViewGate) return;
    setGuideDetectedHelp({
      title: "هذا العرض للقراءة فقط على الهاتف",
      detail: "إذا أردت التعديل الآن استخدم «قائمة»، أو أكمل من الكمبيوتر للسحب والنقل المباشر.",
      level: "soft",
    });
  }, [mobileViewGate]);
  useEffect(() => {
    if (error || mobileViewGate || rowsLoading) return;
    setGuideDetectedHelp(null);
  }, [error, mobileViewGate, rowsLoading, viewMode, filterCollege, filterSection, filterTerm]);
  const currentGuideTask = useMemo(() => {
    const selectedRow = context?.selected || null;
    if (selectedRow) {
      return {
        id: `work:schedule-row:${Number(selectedRow.id || 0)}`,
        title: `متابعة «${selectedRow.AdCourseName || selectedRow.CourseName || "المقرر المحدد"}»`,
        featureId: "schedule.action.move-room",
        command: { scope: "schedule", type: "focusRow", value: String(Number(selectedRow.id || 0)) },
      };
    }
    if (transferOpen) {
      return {
        title: "أدوات الجدول",
        target: "schedule.tool.data",
        command: { scope: "schedule", type: "openTransfer" },
      };
    }
    if (reviewOpen) {
      return {
        title: "مراجعة الاعتماد",
        target: "schedule.tool.review",
        command: { scope: "schedule", type: "openReview" },
      };
    }
    if (viewMode === "rooms") {
      return {
        title: "العمل داخل المباني والقاعات",
        target: "schedule.view.rooms",
        command: { scope: "schedule", type: "changeView", value: "rooms" },
      };
    }
    if (viewMode === "week") {
      return {
        title: "العمل داخل عرض الأسبوع",
        target: "schedule.view.week",
        command: { scope: "schedule", type: "changeView", value: "week" },
      };
    }
    return {
      title: "العمل داخل القائمة",
      target: "schedule.view.list",
      command: { scope: "schedule", type: "changeView", value: "list" },
    };
  }, [context?.selected?.id, reviewOpen, transferOpen, viewMode]);
  const scheduleGuideSummary = useMemo(() => {
    if (rowsLoading) return "يقرأ الجدول الآن ويجهز العناصر الظاهرة على الشاشة.";
    if (error) return error;
    if (liveClash.pairs) return `يوجد ${countOf(liveClash.pairs, AR.clash)} في بيانات الجدول الحالية. هذا رادار مراجعة وليس حالة الاعتماد.`;
    if (mobileViewGate) return "أنت على الهاتف داخل عرض للقراءة فقط؛ التعديل المباشر متاح من القائمة أو من الكمبيوتر.";
    if (viewMode === "rooms") return "أنت الآن داخل المباني والقاعات — أفضل عرض لنقل المقررات ومقارنة الإشغال.";
    if (viewMode === "week") return "أنت الآن داخل عرض الأسبوع — الخريطة الزمنية الكاملة للنطاق المفتوح.";
    return "أنت الآن داخل القائمة — أفضل نقطة للبحث السريع والتحرير المباشر.";
  }, [rowsLoading, error, liveClash.pairs, mobileViewGate, viewMode]);
  useEffect(() => {
    const userId = Number(user?.SystemUserId || 0);
    const profile = loadGuideProfile(userId);
    const featureId = viewMode === "rooms" ? "schedule.view.rooms" : viewMode === "week" ? "schedule.view.week" : "schedule.view.list";
    const feature = featureById(featureId);
    const expert = feature ? masteryScore(profile, feature) >= .72 : false;
    const termLabel = terms.find(term => term.AdTermId === filterTerm)?.AdTermName || "";
    const selected = context?.selected || null;
    window.dispatchEvent(new CustomEvent("schedule-smart-guide-context", {
      detail: {
        scope: "schedule",
        view: "schedules",
        title: "الجدول الدراسي",
        collegeId: filterCollege || undefined,
        sectionId: filterSection || undefined,
        termId: filterTerm || undefined,
        currentFeatureId: viewMode === "rooms" ? "schedule.view.rooms" : viewMode === "week" ? "schedule.view.week" : "schedule.view.list",
        summary: scheduleGuideSummary,
        placeLabel: viewMode === "rooms" ? "المباني والقاعات" : viewMode === "week" ? "عرض الأسبوع" : "عرض القائمة",
        stageLabel: filterScopeLabel || "بدون نطاق",
        scopeLabel: [filterScopeLabel, termLabel].filter(Boolean).join(" · "),
        whatHappens: scheduleGuideSummary,
        lastAction: error || message || returnNote || "",
        unsaved: Boolean(saving || offlinePending),
        currentTask: currentGuideTask,
        selected: selected ? {
          id: Number(selected.id || 0),
          course: String(selected.AdCourseName || selected.CourseName || "المقرر المحدد"),
          room: [selected.AdRoomCode, selected.AdRoomHall].filter(Boolean).join(" · "),
          start: String(selected.fstarttime || ""),
          conflict: liveClash.ids.has(Number(selected.id || 0)),
        } : null,
        metrics: {
          isExpert: expert,
          mastery: feature ? masteryScore(profile, feature) : 0,
        },
        detectedHelp: guideDetectedHelp,
      },
    }));
  }, [context?.selected?.id, currentGuideTask, error, filterCollege, filterScopeLabel, filterSection, filterTerm, guideDetectedHelp, liveClash.pairs, message, offlinePending, returnNote, saving, scheduleGuideSummary, terms, user?.SystemUserId, viewMode]);
  useEffect(() => {
    const onGuideCommand = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      if (detail.scope && detail.scope !== "schedule") return;
      const declaredFeatureId = String(detail.featureId || "");
      const rememberGuideOperation = (featureId:string, expected?:string) => {
        if (!featureId) return;
        guideOperationRef.current = { featureId, transactionId: detail.transactionId ? String(detail.transactionId) : undefined, startedAt: Date.now(), task: String(detail.task || ""), expected };
      };
      const revealGuideRowThen = (row: FSchedule, next: () => void) => {
        const needsWeek = viewMode !== "week";
        if (needsWeek) changeView("week");
        setReviewFocus(new Set([Number(row.id)]));
        let attempts = 0;
        const seek = () => {
          window.requestAnimationFrame(() => {
            // When the guide arrived from another view, wait for the week DOM
            // itself — otherwise the same row id could be found in the outgoing
            // list/rooms DOM and the hand-off would point at the wrong card.
            const weekReady = !needsWeek || Boolean(document.querySelector(".week-surface"));
            const card = weekReady ? document.querySelector<HTMLElement>(`[data-row-id="${Number(row.id)}"]`) : null;
            if (!card && attempts++ < 30) { seek(); return; }
            if (!card) { next(); return; }
            card.scrollIntoView({ behavior:"smooth", block:"center", inline:"center" });
            card.setAttribute("data-guide-hot", "true");
            card.setAttribute("data-guide-edit-target", "true");
            const pin = document.createElement("span");
            pin.className = "guide-edit-target-pin";
            pin.textContent = "هنا";
            pin.setAttribute("aria-hidden", "true");
            card.appendChild(pin);
            window.setTimeout(() => {
              card.removeAttribute("data-guide-hot");
              card.removeAttribute("data-guide-edit-target");
              pin.remove();
              next();
            }, 760);
          });
        };
        seek();
      };
      if (detail.type === "changeView" && detail.value) {
        const featureId = declaredFeatureId || (detail.value === "rooms" ? "schedule.view.rooms" : detail.value === "week" ? "schedule.view.week" : "schedule.view.list");
        rememberGuideOperation(featureId, `view:${String(detail.value)}`);
        changeView(String(detail.value));
        return;
      }
      if (detail.type === "openReview") {
        rememberGuideOperation(declaredFeatureId || "schedule.tool.review", "review");
        setWorkspaceToolsOpen(true);
        setReviewOpen(true);
        return;
      }
      if (detail.type === "openTransfer") {
        rememberGuideOperation(declaredFeatureId || "schedule.tool.data", "transfer");
        setWorkspaceToolsOpen(true);
        if (!showMobileReadOnlyGate() && !refuseInPractice()) setTransferOpen(true);
        else emitGuideResult({ featureId:declaredFeatureId || "schedule.tool.data", ok:false, signal:"schedule.transfer.blocked", transactionId:detail.transactionId });
        return;
      }
      if (detail.type === "showTarget") {
        setWorkspaceToolsOpen(true);
        return;
      }
      if (detail.type === "openEditRow" && detail.value) {
        const id = Number(detail.value || 0);
        const row = rows.find(item => Number(item.id) === id);
        if (row) openEdit(row);
        return;
      }
      if (detail.type === "openEditSelected") {
        const task = String(detail.task || "time");
        const featureId = declaredFeatureId || (task === "instructor" ? "schedule.action.change-instructor" : task === "course" ? "schedule.action.change-course" : "schedule.action.change-time");
        rememberGuideOperation(featureId, "editor");
        const id = Number(detail.value || context?.selected?.id || 0);
        const row = rows.find(item => Number(item.id) === id);
        if (row) {
          setMessage("هذا هو الموعد المقصود — سأفتح الحقل المطلوب بعد تحديده بصريًا.");
          revealGuideRowThen(row, () => {
            studioOpenRequest.current = task === "instructor" ? "instructor" : task === "course" ? "course" : "";
            if (task === "instructor") setStudioTeacherOpen(true);
            if (task === "course") setStudioCourseOpen(true);
            openEdit(row);
            setMessage(task === "instructor" ? "اختر الأستاذ الجديد ثم راجع التعارضات قبل الحفظ." : task === "course" ? "اختر المقرر الجديد ثم راجع البيانات والتعارضات قبل الحفظ." : "عدّل الوقت ثم راجع النتيجة قبل الحفظ.");
            window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
              const selector = task === "instructor" ? '[data-guide-editor-field="instructor"]' : task === "course" ? '[data-guide-editor-field="course-name"]' : '[data-guide-editor-field="time"]';
              const field = document.querySelector<HTMLElement>(selector);
              const focusable = field?.matches("input,select,button,[tabindex]") ? field : field?.querySelector<HTMLElement>('input,select,button,[tabindex]:not([tabindex="-1"])');
              field?.scrollIntoView({behavior:"smooth",block:"center"});
              focusable?.focus?.();
            }));
          });
        } else {
          setMessage("حدد مقررًا أولًا، ثم أعد طلب المساعدة.");
          emitGuideResult({ featureId, ok:false, signal:"schedule.editor.no-selection", transactionId:detail.transactionId });
        }
        return;
      }
      if (detail.type === "focusRow" && detail.value) {
        const id = Number(detail.value || 0);
        const row = rows.find(item => Number(item.id) === id);
        if (!row) return;
        if (viewMode === "list") changeView("week");
        setReviewFocus(new Set([id]));
        window.setTimeout(() => {
          document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        }, 180);
        return;
      }
      if (detail.type === "findAlternative" && detail.value) {
        const id = Number(detail.value || 0);
        const row = rows.find(item => Number(item.id) === id);
        if (!row) return;
        try {
          const chain = findRepairChain(row, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
          if (chain) { setRepairReason("بدائل مناسبة لهذا المقرر"); setRepair(chain); }
          else setMessage("لم أجد بديلًا مباشرًا دون إنشاء تعارض جديد. افتح المباني والقاعات لمقارنة الخيارات يدويًا.");
        } catch { setMessage("تعذر تجهيز البدائل تلقائيًا؛ لم يتغير شيء في الجدول."); }
        return;
      }
      if (detail.type === "findAlternativeSelected") {
        rememberGuideOperation(declaredFeatureId || "schedule.action.find-room", "alternatives");
        const id = Number(detail.value || context?.selected?.id || 0);
        const row = rows.find(item => Number(item.id) === id);
        changeView("rooms");
        if (!row) {
          setMessage("تم فتح المباني والقاعات. حدد مقررًا لأبحث عن البدائل المناسبة له.");
          emitGuideResult({ featureId:"schedule.action.find-room", ok:false, signal:"schedule.alternatives.no-selection", transactionId:detail.transactionId });
          return;
        }
        setReviewFocus(new Set([id]));
        try {
          const chain = findRepairChain(row, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
          if (chain) { setRepairReason("بدائل مناسبة لهذا المقرر"); setRepair(chain); }
          else setMessage("لم أجد بديلًا مباشرًا دون إنشاء تعارض جديد. يمكنك مقارنة القاعات الظاهرة يدويًا دون تغيير الجدول.");
          emitGuideResult({ featureId:"schedule.action.find-room", ok:true, signal:"schedule.alternatives.ready", transactionId:detail.transactionId, stepCount:2 });
        } catch {
          setMessage("تعذر تجهيز البدائل تلقائيًا؛ لم يتغير شيء في الجدول.");
          emitGuideResult({ featureId:"schedule.action.find-room", ok:false, signal:"schedule.alternatives.failed", transactionId:detail.transactionId });
        }
        return;
      }
      if (detail.type === "assistMoveRoom") {
        const featureId=declaredFeatureId || "schedule.action.move-room";
        rememberGuideOperation(featureId, "move-prepared");
        const id = Number(detail.value || context?.selected?.id || 0);
        const row = rows.find(item => Number(item.id) === id);
        changeView("rooms");
        if (!id || !row) {
          setMessage(!id ? "تم فتح عرض المباني والقاعات. حدّد مقررًا أولًا ثم أعد طلب النقل؛ لم تبدأ أي معاملة." : "المقرر المحدد لم يعد موجودًا في البيانات الحالية. حدّد مقررًا ظاهرًا ثم أعد طلب النقل.");
          emitGuideResult({ featureId, ok:false, signal:!id ? "schedule.move.no-selection" : "schedule.move.row-missing", transactionId:detail.transactionId });
          return;
        }
        setReviewFocus(new Set([id]));
        try {
          const chain = findRepairChain(row, rows, { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()), courseHours: repairCourseHours });
          if (chain) { setRepairReason("اقتراحات آمنة قبل النقل"); setRepair(chain); }
        } catch {}
        setMessage("تم تجهيز عرض المباني والقاعات وإبراز المقرر. اختر الوجهة المناسبة؛ لن يُعتمد أي تغيير قبل حركتك الفعلية.");
        emitGuideResult({ featureId, ok:true, signal:"schedule.move.prepared", final:false, transactionId:detail.transactionId, stepCount:2 });
        return;
      }
      if (detail.type === "undoById" && detail.value) {
        const entry = undoLog.find(item => item.id === String(detail.value) && !item.usedAt);
        if (entry) void runUndoEntry(entry);
        return;
      }
      if (detail.type === "practice.start") {
        if (!practiceMode) {
          practiceSnapshotRef.current = rows.map(item => ({ ...item }));
          practiceScopeRef.current = `${scopeRef.current.collegeId}|${scopeRef.current.sectionId}|${scopeRef.current.termId}`;
          setPracticeRealChanged(false);
          practiceModeRef.current = true;
          setPracticeMode(true);
          setMessage("وضع تجربة مفعّل. يمكنك السحب والتعديل والحذف دون تغيير الجدول الحقيقي.");
        }
        rememberGuideOperation(declaredFeatureId || "schedule.practice", "practice");
        window.setTimeout(() => emitGuideResult({ featureId:"schedule.practice", ok:true, signal:"schedule.practice.active", transactionId:detail.transactionId, rollbackCommand:{scope:"schedule",type:"practice.stop"}, label:"تجربة آمنة" }), 0);
        return;
      }
      if (detail.type === "practice.stop") {
        // اللقطة تعود فقط إن بقي النطاق كما بدأت؛ ثم نقرأ الجدول الحقيقي دائماً
        // لأن زملاء قد يكونون حفظوا أثناء التجربة.
        const nowScope = `${scopeRef.current.collegeId}|${scopeRef.current.sectionId}|${scopeRef.current.termId}`;
        if (practiceSnapshotRef.current && practiceScopeRef.current === nowScope) setRows(practiceSnapshotRef.current.map(item => ({ ...item })));
        practiceSnapshotRef.current = null;
        practiceModeRef.current = false;
        setPracticeMode(false);
        setPracticeRealChanged(false);
        void loadRows({ silent: true }).catch(() => undefined);
        setGuideGhostDiff(null);
        setMessage("انتهى وضع التجربة. لم يتغير جدولك الحقيقي.");
        return;
      }
      if (detail.type === "previewSimulation" && detail.payload) {
        const id = Number(detail.payload.id || context?.selected?.id || 0);
        const before = rows.find(item => Number(item.id) === id);
        if (!before) { setMessage("حدد مقررًا أولًا لمعاينة التغيير."); return; }
        const after:any = { ...before };
        if (detail.payload.day) days.forEach(dayItem => { after[dayItem.key] = dayItem.key === detail.payload.day; });
        if (detail.payload.time) {
          const duration = Math.max(30, mins(before.fendtime) - mins(before.fstarttime));
          after.fstarttime = String(detail.payload.time);
          after.fendtime = timeFromMins(mins(after.fstarttime) + duration);
        }
        if (detail.payload.roomCode) after.AdRoomCode = String(detail.payload.roomCode);
        if (detail.payload.roomHall) after.AdRoomHall = String(detail.payload.roomHall);
        if (detail.payload.instructorId) after.AdInstructorId = Number(detail.payload.instructorId);
        const issues = findConflicts([after], rows.filter(item => item.id !== before.id), { placeholderInstructorIds: placeholderInstructorIds(instructorById.values()) });
        setGuideGhostDiff({ before, after, conflicts:issues.length, summary:issues.length ? `ستظهر في هذه المعاينة ${countOf(issues.length, AR.conflict)}.` : "لا يظهر تعارض مانع في هذه المعاينة." });
        setReviewFocus(new Set([id]));
        changeView("week");
        return;
      }
      if (detail.type === "demo" && detail.task === "move-room") {
        changeView("rooms");
        setMessage("تم تجهيز عرض المباني والقاعات. هنا تستطيع نقل المقرر أو مقارنة القاعات بصريًا.");
        return;
      }
      if (detail.type === "assist" && detail.task === "move-room") {
        changeView("rooms");
        setMessage("تم تجهيز عرض المباني والقاعات. اختر القاعة الجديدة أو اسحب البطاقة؛ وسيبقى الاعتماد النهائي تحت قرارك.");
      }
    };
    window.addEventListener("schedule-smart-guide-command", onGuideCommand as EventListener);
    return () => window.removeEventListener("schedule-smart-guide-command", onGuideCommand as EventListener);
  }, [changeView, context?.selected?.id, emitGuideResult, practiceMode, rows, showMobileReadOnlyGate, undoLog, viewMode]);
  /* ── من طلب الأستاذ إلى موعده الأصلي (ملاحظة المالك 11) ─────────────────────
   * «مقترح دراسي» على بند الطلب يحمل رقمَ الصفّ والوقتَ المطلوب إلى هنا بضغطةٍ واحدة: يُضاء
   * الموعدُ الأصلي ويُفتح نموذجُه المعتاد نفسه بفحوصه وتعارضاته، والوقتُ المطلوب معبّأٌ فيه. */
  useEffect(() => {
    if (!rows.length) return;
    const wanted = takeOpenRow();
    if (!wanted) return;
    const id = wanted.rowId;
    const row = rows.find(item => Number(item.id) === id);
    if (!row) { setMessage("الموعد الأصلي ليس في نطاق الجدول المعروض الآن. اختر كلية الموعد وقسمه ثم أعد المحاولة من الوارد."); return; }
    if (viewMode === "list") changeView("week");
    setReviewFocus(new Set([id]));
    /* الوقتُ المطلوب يُعبّأ بعد أن يُفتح النموذج فعلاً (لا قفل ولا بوابة هاتف) — انظر الأثر التالي. */
    openRowChange.current = wanted.change ? { rowId: id, change: wanted.change } : null;
    openEdit(row);
    setMessage(openRowNotice(wanted, Object.fromEntries(days.map(day => [day.key, day.label]))));
  }, [rows]);
  useEffect(() => {
    const pending = openRowChange.current;
    if (!pending || editor !== "edit" || Number(editId) !== pending.rowId) return;
    openRowChange.current = null;
    setForm(current => ({ ...current, ...changeFormPatch(pending.change) }));
  }, [editor, editId]);
  useEffect(() => {
    const op = guideOperationRef.current;
    if (!op?.expected?.startsWith("view:")) return;
    const expected = op.expected.slice(5);
    if (viewMode !== expected) return;
    emitGuideResult({ featureId:op.featureId, ok:true, signal:`schedule.view.${expected}.active`, transactionId:op.transactionId, stepCount:1 });
  }, [emitGuideResult, viewMode]);
  useEffect(() => {
    const op = guideOperationRef.current;
    if (op?.expected === "review" && reviewOpen) emitGuideResult({ featureId:op.featureId, ok:true, signal:"schedule.review.open", transactionId:op.transactionId, stepCount:1 });
  }, [emitGuideResult, reviewOpen]);
  useEffect(() => {
    if (!reviewOpen) { normalReviewTrackedRef.current = false; return; }
    const op = guideOperationRef.current;
    if (op?.expected === "review" || normalReviewTrackedRef.current) return;
    normalReviewTrackedRef.current = true;
    const trackingUserId = Number(user?.SystemUserId || 0);
    recordFeatureEvent(trackingUserId, "schedule.tool.review", "attempt");
    recordFeatureEvent(trackingUserId, "schedule.tool.review", "started");
    ensureGuideJourney(trackingUserId, "journey.schedule.review");
    advanceGuideJourney(trackingUserId, "journey.schedule.review", "schedule.review.open");
    recordFeatureEvent(trackingUserId, "schedule.tool.review", "completed", { stepCount:1, retries:0 });
    completeGuideJourney(trackingUserId, "journey.schedule.review");
  }, [reviewOpen, user?.SystemUserId]);
  useEffect(() => {
    const q = quickSearch.trim();
    if (!q) { normalSearchTrackedRef.current = null; return; }
    const trackingUserId = Number(user?.SystemUserId || 0);
    let state = normalSearchTrackedRef.current;
    if (!state || state.query !== q) {
      state = { query:q, startedAt:Date.now(), completed:false };
      normalSearchTrackedRef.current = state;
      recordFeatureEvent(trackingUserId, "schedule.search.quick", "attempt");
      recordFeatureEvent(trackingUserId, "schedule.search.quick", "started");
      ensureGuideJourney(trackingUserId, "journey.schedule.search");
      advanceGuideJourney(trackingUserId, "journey.schedule.search", "schedule.search.query");
    }
    if (filteredRows.length > 0 && !state.completed) {
      advanceGuideJourney(trackingUserId, "journey.schedule.search", "schedule.search.result");
      recordFeatureEvent(trackingUserId, "schedule.search.quick", "completed", { durationMs:Date.now()-state.startedAt, stepCount:2, retries:0 });
      completeGuideJourney(trackingUserId, "journey.schedule.search");
      normalSearchTrackedRef.current = { ...state, completed:true };
    }
  }, [filteredRows.length, quickSearch, user?.SystemUserId]);
  useEffect(() => {
    const op = guideOperationRef.current;
    if (op?.expected === "transfer" && transferOpen) emitGuideResult({ featureId:op.featureId, ok:true, signal:"schedule.transfer.open", transactionId:op.transactionId, stepCount:1 });
  }, [emitGuideResult, transferOpen]);
  useEffect(() => {
    const op = guideOperationRef.current;
    if (op?.expected !== "editor" || editor === "index") return;
    emitGuideResult({ featureId:op.featureId, ok:true, signal:"schedule.editor.open", final:false, transactionId:op.transactionId, stepCount:2 });
  }, [editor, emitGuideResult]);

  /* Keep every hook above every mode-specific return. React #300 was caused by
     create/edit (and copy) returning before the guide hooks below had a chance
     to run, so switching from the index to the editor changed the hook count.
     The views are prepared earlier, but selected only after the hook list is
     complete. */
  /* شريطُ «تراجع»: يُرى في اللوحة وفي المحرّر معاً — «بدّل القاعتين» ينقل شعبةً أخرى من داخل المحرّر،
     فلو غاب الشريطُ هناك لم يجد من بدّل زرَّ التراجع حتى يغادر النموذج. */
  const undoBarView = undoAction ? (
    <div className="undo-bar no-print" role="status">
      <History aria-hidden="true" />
      <span>{undoAction.label}</span>
      <RegistrarCheckNote collegeId={Number(filterCollege) || 0} sectionId={Number(filterSection) || 0} termId={Number(filterTerm) || 0} rowIds={undoRowIds(undoAction.steps)} rows={rows} />
      <button data-guide-target="schedule.undo" type="button" onClick={() => void runUndoEntry(undoAction)} disabled={Boolean(undoBusy)}>
        {undoBusy === undoAction.id ? "يتراجع…" : "تراجع"}
      </button>
      <button type="button" className="undo-dismiss" onClick={() => setUndoBarId(null)} aria-label="إخفاء"><X /></button>
    </div>
  ) : null;
  if (mode === "copy") return copyView;
  if (editor !== "index") return <>{editorView}{undoBarView}</>;

  const visitingFilterButton = () => scheduledVisitingIds.size ? (
    <button
      type="button"
      data-guide-ignore="فلتر منتدبي الفصل يغيّر العرض فقط ولا يعدّل بيانات الجدول"
      className={`schedule-ops-pill visiting-filter ${visitingOnly ? "on" : ""}`}
      onClick={() => setVisitingOnly(value => !value)}
      aria-pressed={visitingOnly}
      title="عرض شعب المنتدبين فقط"
    >
      <UsersRound aria-hidden="true" />
      <b>المنتدبون</b>
      <span>{scheduledVisitingIds.size.toLocaleString("ar-KW-u-nu-latn")}</span>
    </button>
  ) : null;

  const duoBook = duoFull && viewMode === "list" && !focusMode && !presentationMode;
  const duoBookRow = (row: FSchedule): DuoBookRow => ({
    id: row.id,
    title: String((row as any).AdCourseName || courseById.get(row.AdCourseId)?.CourseName || ""),
    meta: [instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ", roomDisplay(row)].filter(Boolean).join(" · "),
    time: formatScheduleTimeRange(row.fstarttime, row.fendtime),
  });

  const schedListPane = (
<>
        <Surface className="schedule-agenda-surface">
          <div className="agenda-head">
            <div>
              <span className="surface-kicker">عرض ذكي</span>
              <h2>مواعيد القسم</h2>
            </div>
            <span>{countOf(agendaRows.length, AR.appointment)}</span>
          </div>
          <WeekHeat rows={agendaRows} />
          {hueLegend.length > 1 || scheduledVisitingIds.size ? (
            <div className="week-legend agenda-legend" role="group" aria-label="مفتاح الألوان">
              <div className="week-legend-basis" role="group" aria-label="معنى اللون">
                {([
                  { key: "course", label: "المقررات" },
                  { key: "instructor", label: "الأساتذة" },
                  { key: "room", label: "المباني والقاعات" },
                ] as const).map(basis => (
                  <button
                    key={basis.key}
                    type="button"
                    data-guide-ignore="تغيير أساس ألوان القائمة عرض بصري فقط"
                    className={hueBy === basis.key ? "is-on" : ""}
                    aria-pressed={hueBy === basis.key}
                    onClick={() => changeHueBasis(basis.key)}
                    title={`لوّن القائمة حسب ${basis.label}`}
                  >
                    {basis.label}
                  </button>
                ))}
                <b className="num">
                  {legendQuery
                    ? `${legendShown.length.toLocaleString("ar-KW-u-nu-latn")}/${hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}`
                    : hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}
                </b>
              </div>
              {visitingFilterButton()}
              {legendSearchable ? (
                <span className="week-legend-search">
                  <Search aria-hidden="true" />
                  <input
                    type="search"
                    value={legendQuery}
                    onChange={e => setLegendQuery(e.target.value)}
                    placeholder={hueBy === "course" ? "ابحث عن مقرر…" : hueBy === "room" ? "ابحث عن قاعة…" : "ابحث عن أستاذ…"}
                    aria-label="تصفية مفتاح الألوان"
                  />
                </span>
              ) : null}
              <ScheduleLegendScroller memoryKey={`${viewMode}:${hueBy}`} onWheel={horizontalWheel} label="استخدم السهمين أو عجلة الماوس للتنقل يميناً ويساراً">
                {legendShown.length === 0 ? <span className="week-legend-none">لا مطابقة</span> : null}
                {legendShown.map(item => {
                  const folded = hueHidden.has(item.key);
                  return (
                    <span
                      className={`week-legend-item ${folded ? "is-folded" : ""}`}
                      key={item.key}
                      style={{ ["--hue" as any]: item.hue }}
                    >
                      <button
                        type="button"
                        data-guide-ignore="تصفية عنصر من مفتاح الألوان في القائمة عرض بصري فقط"
                        className={`week-legend-chip ${hueFocus.has(item.key) ? "is-on" : ""}`}
                        aria-pressed={hueFocus.has(item.key)}
                        disabled={folded}
                        title={`${legendText(item)} — ${countOf(item.count, AR.appointment)} · اضغط لتصفية القائمة عليه؛ اختيار غيره يمسح هذا الفلتر`}
                        onClick={() => toggleHueFocus(item.key)}
                      >
                        <i aria-hidden="true" /><span>{item.label}{item.visiting ? <VisitingBadge compact /> : null}</span><em className="num">{item.count.toLocaleString("ar-KW-u-nu-latn")}</em>
                        {needMark(item.key)}
                      </button>
                      <button
                        type="button"
                        data-guide-ignore="إخفاء عنصر من مفتاح الألوان مؤقتاً عرض بصري فقط"
                        className="week-legend-eye"
                        aria-pressed={folded}
                        aria-label={folded ? `إظهار ${legendText(item)}` : `إخفاء ${legendText(item)} من القائمة`}
                        title={folded ? `إظهار ${legendText(item)} في القائمة` : `أخفِ ${legendText(item)} من القائمة مؤقتاً — لا يُحذف شيء`}
                        onClick={() => toggleHueHidden(item.key)}
                      >
                        {folded ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      </button>
                    </span>
                  );
                })}
              </ScheduleLegendScroller>
              {hueHidden.size ? (
                <button type="button" className="week-legend-clear is-folded-clear" onClick={() => setHueHidden(new Set())}>
                  <EyeOff aria-hidden="true" />أعد المطوي <b className="num">{hueHidden.size.toLocaleString("ar-KW-u-nu-latn")}</b>
                </button>
              ) : null}
              {hueFocus.size ? (
                <button type="button" className="week-legend-clear" data-guide-ignore="مسح المرشح البصري لمفتاح الألوان فقط" onClick={() => setHueFocus(new Set())}>
                  <X aria-hidden="true" />عرض الكل
                </button>
              ) : null}
            </div>
          ) : null}
          {agendaRows.length ? (
            <div className="schedule-agenda">
              {(() => { const agendaEls = agendaRows.slice(0, visibleLimit).map((s, idx) => {
                const c = courseById.get(s.AdCourseId),
                  i = instructorById.get(s.AdInstructorId);
                const activeDays = days.filter(day => Boolean((s as any)[day.key]));
                return (
                  <article
                    data-row-id={s.id}
                    data-practical={(s as any).practical === true ? "true" : undefined}
                    className={`agenda-card ${duoBook && context?.selected?.id === s.id ? "is-selected" : ""} ${xrayClass(s)} ${justChangedId === s.id ? "just-changed" : ""} ${liveClash.ids.has(s.id) ? "live-clash" : liveClash.warningIds?.has(s.id) ? "live-warn" : ""} ${outsideClash.notes[s.id] ? "live-clash-outside" : ""} ${liveNow.running.has(s.id) ? "agenda-running" : liveNow.next === s.id ? "agenda-next" : ""} ${hueFocusClass(s)}`}
                    key={s.id}
                    /* A ring the reader cannot explain by looking at the board
                       is worse than none: this row collides with something that
                       is not on this screen, so the row itself says with whom. */
                    title={outsideClash.notes[s.id] ? `تعارض مع خارج نطاق العرض · ${outsideClash.notes[s.id]}` : undefined}
                    /* The course's own colour, carried into the list so a lecture
                       looks the same here as it does in the grid, the fan and the
                       hover card. A variable only — every state colour the card
                       already owns (running, x-ray, just-changed) still wins. */
                    style={{ ["--hue" as any]: hueFor(c?.CourseCode || s.AdCourseName || "—", s.AdCourseName || c?.CourseName || "", i?.AdInstructorName, placeOf(s)) }}
                    onClick={() => void openContext(s)}
                    onDoubleClick={() => openEdit(s)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { void openContext(s); return; }
                    }}
                  >
                    <div className="agenda-index">
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                    <div className="agenda-core">
                      <div className="agenda-title-row">
                        <span className={`code-chip${c?.CourseCode ? "" : " is-empty"}`}>
                          {c?.CourseCode || "—"}
                        </span>
                        <strong>{s.AdCourseName || c?.CourseName || ""}<CourseTags courseId={s.AdCourseId} /></strong>
                        <CourseRoomTypeBadge type={c?.CourseRoomType} compact />
                        {(s as any).practical === true ? <PracticalMark /> : null}
                        {liveNow.running.has(s.id) ? (
                          <span className="agenda-live-tag">جارية الآن</span>
                        ) : liveNow.next === s.id ? (
                          <span className="agenda-live-tag next">التالية</span>
                        ) : null}
                      </div>
                      <div className="agenda-sub">
                        <div className="agenda-ident">
                          {/* الشعبة والأستاذ في سطر واحد ثابت تحت عنوان المقرر. */}
                          <Badge tone="neutral">شعبة {s.SCode}</Badge>
                          <AwaitingBadge row={s} />
                          <span>
                            <UsersRound aria-hidden="true" />
                            {i?.AdInstructorName || "بدون أستاذ"}
                            {visitingIds.has(s.AdInstructorId) ? <VisitingBadge compact /> : null}
                          </span>
                        </div>
                      </div>
                      {/* «ليش المنع؟ شنو السبب؟» — الحلقة تقول سببها سطراً ظاهراً
                          على الصف نفسه، لا تلميحاً لا يراه الهاتف (rowClashReasons). */}
                      {rowClashReasons(s, liveClash.notes?.get(s.id), {
                        row: id => clashRowById.get(Number(id)),
                        course: other => String(courseById.get(other?.AdCourseId)?.CourseName || other?.AdCourseName || ""),
                      }, outsideClash.notes[s.id] || undefined).map((reason, at) => (
                        <p key={at} className={`agenda-clash-reason is-${reason.tone}`}><AlertTriangle aria-hidden="true" />{reason.text}</p>
                      ))}
                    </div>
                    <div className="agenda-time" title="الوقت">
                        <span className="agenda-days">
                          <CalendarDays aria-hidden="true" />
                          <span className="agenda-day-list">
                            {activeDays.length
                              ? activeDays.map(day => <b className="agenda-day-chip" key={day.key}>{day.label}</b>)
                              : <b className="agenda-day-chip is-empty">بدون أيام</b>}
                          </span>
                        </span>
                      <span className="agenda-clock-line">
                        <Clock3 aria-hidden="true" />
                        <strong dir="ltr">
                          {formatScheduleTimeRange(s.fstarttime, s.fendtime)}
                        </strong>
                      </span>
                    </div>
                    <div className={`agenda-place${roomDisplay(s) || historicalLocationNeedsReview(s) ? "" : " is-empty"}`} title="المكان">
                      <MapPin aria-hidden="true" />
                      <strong className={roomDisplay(s) ? undefined : "place-dash"}>{roomDisplay(s) && mode === "schedule" && s.AdRoomHall
                        ? <button type="button" className="agenda-place-open" data-guide-ignore="يفتح مستكشف المباني على قاعة الشعبة؛ قراءة فقط" title="افتح المبنى على هذه القاعة"
                            onClick={event => openExplorerAt(s, event)} onDoubleClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>{roomDisplay(s)}</button>
                        : roomDisplay(s) || "—"}</strong>
                      <CompanionFacilityBadge row={s} compact />
                      {historicalLocationNeedsReview(s)?<Badge tone="neutral">بيانات مكان تاريخية غير موثقة</Badge>:null}
                    </div>
                    <div className="agenda-meta">
                      <span className={`unit-pill${c?.CourseCredit == null ? " is-empty" : ""}`} title="وحدات" role="img" aria-label={`وحدات: ${c?.CourseCredit ?? "—"}`}>
                        <Layers aria-hidden="true" />
                        {c?.CourseCredit ?? "—"}
                      </span>
                      <span className={`unit-pill${c?.CourseHours == null ? " is-empty" : ""}`} title="ساعات" role="img" aria-label={`ساعات: ${c?.CourseHours ?? "—"}`}>
                        <Hourglass aria-hidden="true" />
                        {c?.CourseHours ?? "—"}
                      </span>
                    </div>
                    <details className="agenda-mobile-actions" onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
                      <summary aria-label="خيارات الموعد" data-guide-ignore="خيارات تعديل وحذف الموعد على الهاتف">⋯</summary>
                      <div className="agenda-mobile-actions-menu">
                        {weekPeekOk(s) ? <IconAction label="الجدول الدراسي" kind="week" onClick={() => setWeekPeek(s)} /> : null}
                        <IconAction label="تعديل" kind="edit" onClick={() => openEdit(s)} />
                        <IconAction label="حذف" kind="delete" onClick={() => remove(s.id)} />
                      </div>
                    </details>
                    <div className="agenda-actions">
                      {weekPeekOk(s) ? <IconAction label="الجدول الدراسي" kind="week" onClick={() => setWeekPeek(s)} /> : null}
                      <IconAction
                        label="تعديل"
                        kind="edit"
                        onClick={() => openEdit(s)}
                      />
                      <IconAction
                        label="حذف"
                        kind="delete"
                        onClick={() => remove(s.id)}
                      />
                    </div>
                    {weekPeek?.id === s.id ? (() => {
                      const person = instructorById.get(Number(s.AdInstructorId)), nisabInfo = loadNisabOf(person);
                      return <TeacherWeekPeek row={s} teacherName={person?.AdInstructorName || ""} nisab={nisabInfo.nisab} overtime={nisabInfo.overtime} limited={nisabInfo.limited}
                        visiting={formVisiting(s.AdInstructorId)} rows={rows} courses={courseById} collegeNames={new Map(colleges.map(college => [Number(college.AdCollegeId), college.AdCollegeName]))} window={miniWeekWindow} userId={Number(user?.SystemUserId || 0)} onClose={() => setWeekPeek(null)} />;
                    })() : null}
                  </article>
                );
              });
              /* Phones only: six rows, the rest behind a native disclosure (closed by default). */
              return agendaNarrow && agendaEls.length > AGENDA_PHONE_HEAD ? (
                <>
                  {agendaEls.slice(0, AGENDA_PHONE_HEAD)}
                  <details className="agenda-rest">
                    <summary data-guide-ignore="طيّ بقية صفوف القائمة على الهاتف عرضٌ فقط">عرض الباقي ({(agendaEls.length - AGENDA_PHONE_HEAD).toLocaleString("ar-KW-u-nu-latn")})</summary>
                    {agendaEls.slice(AGENDA_PHONE_HEAD)}
                  </details>
                </>
              ) : agendaEls; })()}
            </div>
          ) : (
            <EmptyState
              title="لا توجد مواعيد ضمن الاختيار الحالي"
              detail={
                emptyElsewhere.length
                  ? "هذا الفصل يحتوي مواعيد، لكن في أقسام أخرى:"
                  : "لا مواعيد مسجلة في هذا الفصل ضمن نطاقك."
              }
              action={
                <>
                  {emptyElsewhere.length ? (
                    <div className="empty-elsewhere">
                      {emptyElsewhere.map(item => (
                        <button
                          type="button"
                          key={item.sectionId}
                          onClick={() => setFilterSection(item.sectionId)}
                        >
                          {item.name}
                          <b>{item.count.toLocaleString("ar-KW-u-nu-latn")}</b>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <PrimaryButton onClick={() => openCreate()} disabled={Boolean(approvalLock)} title={approvalLock || undefined} data-guide-ignore="فتح محرّر إضافة موعد — يُعطَّل بسببٍ مكتوب حين يكون الجدول عند التسجيل، والحفظ داخله مسجّل">إضافة موعد</PrimaryButton>
                  {filterCollege && filterSection && filterTerm && !rowsForeign ? (
                    <SecondaryButton
                      type="button"
                      data-guide-ignore="يفتح «بداية الفصل» في «مركز الذكاء ← جرّب»: مسودة من الفصل السابق لا تغيّر الجدول قبل النشر"
                      onClick={() => { if (!showMobileReadOnlyGate() && !refuseInPractice()) openIntelligenceCard("twin", "genesis"); }}
                    >
                      بداية الفصل من الفصل السابق
                    </SecondaryButton>
                  ) : null}
                  {filterCollege && filterSection && filterTerm ? (
                    <GhostButton
                      type="button"
                      data-guide-ignore="يفتح أدوات الجدول على «استيراد» من الحالة الفارغة نفسها"
                      onClick={() => { if (!showMobileReadOnlyGate() && !refuseInPractice()) { setTransferTab("import"); setTransferOpen(true); } }}
                    >
                      <ArrowLeftRight /> استيراد من أدوات الجدول
                    </GhostButton>
                  ) : null}
                </>
              }
            />
          )}{" "}
          {agendaRows.length > visibleLimit ? (
            <div className="agenda-more">
              <SecondaryButton onClick={() => setVisibleLimit((v) => v + AGENDA_PAGE_SIZE)}>
                عرض المزيد ·{" "}
                {Math.min(AGENDA_PAGE_SIZE, agendaRows.length - visibleLimit).toLocaleString(
                  "ar-KW-u-nu-latn",
                )}
              </SecondaryButton>
            </div>
          ) : null}
        </Surface>
</>
  );
  const schedWeekPane = (
<>
        <>
          <Surface
            /* A scope change keeps the old week on screen while the new one is
               fetched — deliberately, so the board never blinks to empty. But
               «يقرأ الجدول…» in small type was the only sign, and a reader who
               missed it was looking at last term's grid believing it was this
               one. The surface now says so itself: the stale week steps back and
               a light sweeps the top edge until the answer lands. */
            /* No aria-busy here: Surface forwards only className, so the
               attribute would be dropped and the code would merely look like it
               announced something. The screen reader is already served by the
               «يقرأ الجدول…» status line in the filter strip. */
            data-guide-target="schedule.week.board"
            className={`week-surface ${denseWeekStrips ? "week-strip-mode" : ""} ${physicsActive ? "physics-lens-active" : ""} ${picking ? "week-picking" : ""} ${rowsLoading && rows.length ? "week-refreshing" : ""}`}
          >
            {/* One question at a time, asked of the whole week. The controls
                fold away; their answer remains visible on the toolbar button. */}
            <div
              className={`week-note ${physicsActive ? "gravity-note-active" : ""}`}
            >
              <GripVertical aria-hidden="true" />
              <span
                aria-live="polite"
                title={physicsActive && dragComparison
                  ? `قبل: ${dragComparison.before} · بعد: ${dragComparison.after} · القاعة ${dragComparison.place}`
                  : undefined}
              >
                {physicsActive && dragComparison
                  ? `قبل: ${dragComparison.before} · بعد: ${dragComparison.after} · القاعة ${dragComparison.place}${dragComparison.partyCount > 1 ? ` · قائد مجموعة من ${countOf(dragComparison.partyCount, oblique(AR.appointment))}` : ""}`
                  : phoneReadOnly
                    ? "على الهاتف يمكنك التعديل والإضافة من «قائمة»، أما عرض الأسبوع فيبقى للقراءة فقط حتى لا يتحول اللمس إلى نقلٍ غير مقصود."
                  : picking
                    ? "النقل الجماعي: اختر المواعيد المطلوبة، ثم اسحب أي واحد منها — تنتقل المجموعة معاً بعد فحص الموانع."
                    : "اسحب لتنقل · اسحب على فراغ لتضيف · Tab ثم مسافة للأسهم · تراجعٌ بعد كل نقل"}
              </span>
              {/* النقل الجماعي: يُسلَّح من هذا الزر (أو من لوحة الأوامر)، ثم الضغط يختار
                  ويُلغي، وسحبُ أيّ مختار ينقل المجموعة بالإزاحة نفسها في دفعة واحدة. */}
              {canEditSchedule && !phoneReadOnly ? <button
                type="button"
                data-guide-feature-id="schedule.action.move-room"
                className={`week-pick-toggle ${picking ? "on" : ""}`}
                onClick={() => { setPicking(v => !v); setMultiSelect(new Set()); }}
                title="اختر أكثر من موعد ثم انقلها كلها بسحبة واحدة"
                aria-pressed={picking}
              >
                <Layers aria-hidden="true" />
                {picking
                  ? (multiSelect.size ? `${countOf(multiSelect.size, AR.appointment)} مختار · اسحب الآن` : "اختر المواعيد من الجدول")
                  : "نقل جماعي"}
              </button> : null}
              {/*
                Note 13: the "منع التعارض مفعّل" badge was removed from the toolbar
                — it is not a user choice, it is an always-on backend guarantee
                (any drop that creates a conflict auto-reverts and is never saved),
                so surfacing it only added noise. The enforcement itself is untouched.
              */}
              {multiSelect.size ? (
                <button type="button" className="week-pick-clear" onClick={() => setMultiSelect(new Set())}>
                  <X aria-hidden="true" />إلغاء التحديد
                </button>
              ) : null}
            </div>
            {/*
              The key to the colours.

              The grid has always been coloured, but nothing said what a colour
              meant — the reader had to hover a card to learn it. The key names
              every colour on screen, weightiest first, and pressing one hushes
              the rest so a course's whole week stands out at once. The focus is
              its own state: the quick search still filters, the x-ray still relates,
              and neither learns anything new from this.

              It is no longer folded inside «المزيد». A key that has to be found
              is not a key, and the reader who needs it most — someone who cannot
              separate these hues by eye — is the least likely to go looking,
              because nothing on screen tells them a colour was ever the point.
              So the key sits with the grid it explains.
            */}
            {hueLegend.length > 1 || scheduledVisitingIds.size ? (
              <div className="week-legend" role="group" aria-label="مفتاح الألوان">
                {/* The alphabet the colours are written in, switched where the
                    colours are actually being read rather than three menus away.
                    Three readings of one week: who teaches it, what is taught,
                    and which hall carries it. */}
                <div className="week-legend-basis" role="group" aria-label="معنى اللون">
                  {([
                    { key: "course", label: "المقررات" },
                    { key: "instructor", label: "الأساتذة" },
                    { key: "room", label: "المباني والقاعات" },
                  ] as const).map(basis => (
                    <button
                      key={basis.key}
                      type="button"
                      data-guide-ignore="تغيير أساس ألوان الأسبوع عرض بصري فقط"
                      className={hueBy === basis.key ? "is-on" : ""}
                      aria-pressed={hueBy === basis.key}
                      onClick={() => changeHueBasis(basis.key)}
                      title={`لوّن الأسبوع حسب ${basis.label}`}
                    >
                      {basis.label}
                    </button>
                  ))}
                  <b className="num">
                    {legendQuery
                      ? `${legendShown.length.toLocaleString("ar-KW-u-nu-latn")}/${hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}`
                      : hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}
                  </b>
                </div>
                {visitingFilterButton()}
                {legendSearchable ? (
                  <span className="week-legend-search">
                    <Search aria-hidden="true" />
                    <input
                      type="search"
                      value={legendQuery}
                      onChange={e => setLegendQuery(e.target.value)}
                      placeholder={hueBy === "course" ? "ابحث عن مقرر…" : hueBy === "room" ? "ابحث عن قاعة…" : "ابحث عن أستاذ…"}
                      aria-label="تصفية مفتاح الألوان"
                    />
                  </span>
                ) : null}
                <ScheduleLegendScroller memoryKey={`${viewMode}:${hueBy}`} onWheel={horizontalWheel} label="استخدم السهمين أو عجلة الماوس للتنقل يميناً ويساراً">
                  {legendShown.length === 0 ? (
                    <span className="week-legend-none">لا مطابقة</span>
                  ) : null}
                  {legendShown.map(item => {
                    const folded = hueHidden.has(item.key);
                    return (
                      <span
                        className={`week-legend-item ${folded ? "is-folded" : ""}`}
                        key={item.key}
                        style={{ ["--hue" as any]: item.hue }}
                      >
                        <button
                          type="button"
                          data-guide-ignore="تصفية بصرية لمفتاح ألوان الأسبوع"
                          className={`week-legend-chip ${hueFocus.has(item.key) ? "is-on" : ""}`}
                          aria-pressed={hueFocus.has(item.key)}
                          disabled={folded}
                          title={`${legendText(item)} — ${countOf(item.count, AR.appointment)} · اضغط لتصفية الأسبوع عليه؛ اختيار غيره يمسح هذا الفلتر`}
                          onClick={() => toggleHueFocus(item.key)}
                        >
                          <i aria-hidden="true" />
                          <span>{item.label}{item.visiting ? <VisitingBadge compact /> : null}</span>
                          <em className="num">{item.count.toLocaleString("ar-KW-u-nu-latn")}</em>
                          {needMark(item.key)}
                        </button>
                        {/* Folding, kept a separate press from hushing: one asks
                            «where are these?», the other «what is left without
                            them?». Nothing is deleted either way. */}
                        <button
                          type="button"
                          data-guide-ignore="إخفاء عنصر من مفتاح الألوان مؤقتاً عرض بصري فقط"
                          className="week-legend-eye"
                          aria-pressed={folded}
                          aria-label={folded ? `إظهار ${legendText(item)}` : `إخفاء ${legendText(item)} من الشبكة`}
                          title={folded ? `إظهار ${legendText(item)} على الشبكة` : `أخفِ ${legendText(item)} من الشبكة مؤقتاً — لا يُحذف شيء`}
                          onClick={() => toggleHueHidden(item.key)}
                        >
                          {folded ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                        </button>
                      </span>
                    );
                  })}
                </ScheduleLegendScroller>
                {hueHidden.size ? (
                  <button
                    type="button"
                    className="week-legend-clear is-folded-clear"
                    onClick={() => setHueHidden(new Set())}
                    title={`${countOf(hueHidden.size, AR.layer)} مطوية — أعدها إلى الشبكة`}
                  >
                    <EyeOff aria-hidden="true" />أعد المطوي
                    <b className="num">{hueHidden.size.toLocaleString("ar-KW-u-nu-latn")}</b>
                  </button>
                ) : null}
                {hueFocus.size ? (
                  <button
                    type="button"
                    className="week-legend-clear"
                    data-guide-ignore="مسح المرشح البصري لمفتاح الألوان فقط"
                    onClick={() => setHueFocus(new Set())}
                    title={`${hueFocus.size} مُبرَز — أعد إظهار الجدول كاملاً`}
                  >
                    <X aria-hidden="true" />عرض الكل
                  </button>
                ) : null}
              </div>
            ) : null}
            {/*
              The day strip.

              The grid can already fold down to a single full-width day — that
              fold is what makes a phone readable at all — but reaching it meant
              finding the right column header, and moving to the next day meant
              unfolding the whole week and folding it again somewhere else.

              The strip says the five days once, marks today, and carries the
              count each one holds, so choosing a day is a single press from
              anywhere and the fold is visible rather than discovered.
            */}
            <div className="week-daystrip">
              {days.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  className="week-daystrip-day"
                  data-today={todayKey === d.key ? "true" : undefined}
                  aria-pressed={expandedDay === d.key}
                  onClick={() => setExpandedDay((current) => (current === d.key ? null : (d.key as DayKey)))}
                  style={{ ["--reading" as any]: `${dayLoad.share[d.key] || 0}%` }}
                  title={`${expandedDay === d.key ? "العودة إلى الأسبوع كاملاً" : `عرض ${d.label} وحده`} · ساعة تدريس ${Math.round((dayLoad.minutesByDay[d.key] || 0) / 60)}`}
                >
                  <span>{d.label}</span>
                  <b title="عدد المواعيد في هذا اليوم">{dayCounts[d.key] || 0}</b>
                </button>
              ))}
              {expandedDay ? (
                <button
                  type="button"
                  className="week-daystrip-all"
                  data-guide-ignore="زر رجوع بصري من اليوم المركّز إلى عرض الأيام؛ لا يغيّر بيانات الجدول"
                  onClick={() => setExpandedDay(null)}
                  title="عرض الأسبوع كاملاً"
                >
                  <Expand aria-hidden="true" />اليوم
                </button>
              ) : null}
            </div>
            {unplaced.length ? (
              <div className="week-unplaced">
                <header>
                  <AlertTriangle aria-hidden="true" />
                  <strong>غير موزّعة</strong>
                  <b>{unplaced.length}</b>
                  <small>مواعيد بلا يوم أو بلا وقت — لا تظهر على الشبكة. اسحب أياً منها إلى خانة لتثبيتها.</small>
                </header>
                <div className="week-unplaced-rows">
                  {unplaced.map(r => {
                    const c = courseById.get(r.AdCourseId);
                    const i = instructorById.get(r.AdInstructorId);
                    const code = c?.CourseCode || "—";
                    const grip = physics.bindEvent(r, "fsunday" as any);
                    return (
                      <article
                        {...grip}
                        key={`unplaced-${r.id}`}
                        className="week-unplaced-card"
                        style={{ ["--hue" as any]: hueFor(code, r.AdCourseName || c?.CourseName || "", i?.AdInstructorName, placeOf(r)) }}
                        onPointerDown={(e) => {
                          pressOrigin.current = { x: e.clientX, y: e.clientY }; explainApprovalLock();
                          grip.onPointerDown?.(e);
                        }}
                        onClick={(e) => {
                          const from = pressOrigin.current;
                          if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) return;
                          void openContext(r);
                        }}
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === "Enter") void openContext(r); }}
                      >
                        <strong>{r.AdCourseName || c?.CourseName || code}<CourseTags courseId={r.AdCourseId} /></strong>
                        <span>{i?.AdInstructorName || "بدون أستاذ"}{visitingIds.has(r.AdInstructorId) ? <VisitingBadge compact /> : null}</span>
                        <em dir="ltr">{code} · {r.SCode}</em>
                        <i>{!days.some(day => Boolean((r as any)[day.key])) ? "بلا يوم" : "بلا وقت"}</i>
                      </article>
                    );
                  })}
                </div>
              </div>
            ) : null}
            {draggingId && ripple && physics.state.phase === "idle" ? (
              <div
                className={`ripple-forecast ${ripple.loading ? "loading" : ""}`}
              >
                <div className="ripple-radar">
                  <Radio />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="ripple-copy">
                  <span>توقع الأثر · المستقبل قبل الإفلات</span>
                  <strong>{ripple.headline}</strong>
                  {ripple.candidate ? (
                    <small>
                      {ripple.candidate.targetDayLabel} ·{" "}
                      <b dir="ltr">
                        {formatScheduleTimeRange(ripple.candidate.start, ripple.candidate.end)}
                      </b>{" "}
                      · {ripple.candidate.roomCode}/{ripple.candidate.roomHall}
                    </small>
                  ) : (
                    <small>مرّر فوق خانة زمنية لبدء المحاكاة.</small>
                  )}
                </div>
                {ripple.effects?.length ? (
                  <div className="ripple-effects">
                    {ripple.effects.map((x: any, i: number) => (
                      <span className={x.tone} key={i}>
                        <Activity />
                        {x.text}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="ripple-pulse">
                    <i />
                    <span>أحلّل…</span>
                  </div>
                )}
              </div>
            ) : null}
            {/*
              A dense week is given more paper, not smaller type.
              Five columns share whatever the window offers, so a day with four
              concurrent lectures squeezed each of them to a strip too narrow
              for a word. When any day is that busy the grid widens instead and
              the surface scrolls — the same trick a printed timetable uses when
              it changes to a larger sheet.
            */}
            {denseWeekStrips ? (
              <>
                {/*
                  Dense-week projection.

                  The classic calendar remains the right picture while every day
                  can afford readable columns. Once the week becomes a panorama,
                  the projection rotates instead of the type shrinking: time runs
                  horizontally, the five days become calm horizontal bands, and
                  concurrency consumes vertical paper. It is the same timetable,
                  the same cards and the same drag engine — only the surrounding
                  geometry changes.
                */}
                <div
                  ref={weekTopScrollRef}
                  className="week-scroll-top week-strip-scroll-top no-print"
                  data-expanded={expandedDay || undefined}
                  style={weekStripStyle}
                  onPointerDown={(e) => claimScroller(e.currentTarget)}
                  onTouchStart={(e) => claimScroller(e.currentTarget)}
                  onWheel={(e) => claimScroller(e.currentTarget)}
                  onScroll={(e) => syncWeekScroll("top", e.currentTarget.scrollLeft)}
                  aria-label="تمرير أفقي أعلى الجدول"
                  data-guide-ignore="شريط تمرير بصري للوحة الأسبوع ولا ينفذ أي إجراء على بيانات الجدول"
                >
                  <div className="week-scroll-spacer" aria-hidden="true" />
                </div>
                <div
                  ref={weekRulerScrollRef}
                  className="week-ruler-scroll"
                  style={weekStripStyle}
                  onPointerDown={(e) => claimScroller(e.currentTarget)}
                  onTouchStart={(e) => claimScroller(e.currentTarget)}
                  onWheel={(e) => claimScroller(e.currentTarget)}
                  onScroll={(e) => syncWeekScroll("ruler", e.currentTarget.scrollLeft)}
                  aria-label="شريط ساعات الأسبوع"
                >
                  <div className="week-strip-ruler" style={{ width: `${weekStripConfig.canvasWidth}px` }}>
                    <div className="week-strip-ruler-label">
                      <span className="schedule-ruler-day-title">اليوم</span>
                    </div>
                    <div
                      className="week-strip-ruler-track"
                      style={{ width: `${weekStripConfig.timelineWidth}px` }}
                      aria-hidden="true"
                    >
                      {timeSlots.map((slot) => (
                        <i
                          key={`week-sticky-ruler-line-${slot}`}
                          className={`week-strip-ruler-line schedule-time-line ${mins(slot) % 60 === 0 ? "major" : "half"} ${slot === SCHEDULE_DAY_END_TIME ? "terminal" : ""}`}
                          style={{ insetInlineStart: `${weekStripOffset(mins(slot))}px` }}
                          aria-hidden="true"
                        />
                      ))}
                      {weekStripHourMarks.filter((mark) => mark !== gridWindow.end).map((mark) => (
                        <span
                          key={`week-sticky-ruler-${mark}`}
                          className={`schedule-time-label ${mark === gridWindow.start ? "schedule-time-label-start" : ""}`}
                          style={{ right: `${weekStripOffset(mark)}px` }}
                          dir="ltr"
                        >
                          {scheduleClockForDisplay(timeFromMins(mark))}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  ref={weekMainScrollRef}
                  className="week-scroll-main week-strips-scroll"
                  onPointerDown={(e) => claimScroller(e.currentTarget)}
                  onTouchStart={(e) => claimScroller(e.currentTarget)}
                  onWheel={(e) => claimScroller(e.currentTarget)}
                  onScroll={(e) => syncWeekScroll("main", e.currentTarget.scrollLeft)}
                >
                  <div
                    className="week-strips"
                    style={weekStripStyle}
                    data-expanded={expandedDay || undefined}
                  >
                    {(expandedDay ? days.filter(day => day.key === expandedDay) : days).map((d) => {
                      const layout = weekLayout[d.key] || { items: [], busiest: 1 };
                      const dayHeight = weekStripDayHeight(layout.busiest);
                      return (
                        <section
                          className="week-strip-day-row"
                          data-today={todayKey === d.key ? "true" : undefined}
                          data-busiest={layout.busiest}
                          style={{ minHeight: `${dayHeight}px` }}
                          key={`week-strip-${d.key}`}
                        >
                          <div
                            className="week-strip-day-label"
                            style={{ ["--reading" as any]: `${dayLoad.share[d.key] || 0}%` }}
                          >
                            <strong>{d.label}</strong>
                            <span><b>{dayCounts[d.key] || 0}</b> {nounFor(dayCounts[d.key] || 0, AR.appointment)}</span>
                            <small>ذروة {layout.busiest} معاً</small>
                          </div>
                          <div
                            className="week-strip-track"
                            style={{
                              width: `${weekStripConfig.timelineWidth}px`,
                              height: `${dayHeight}px`,
                            }}
                            data-physics-day-column="true"
                            data-physics-day={d.key}
                          >
                            {weekStripHourMarks.map((mark) => (
                              <i
                                key={`week-strip-grid-${d.key}-${mark}`}
                                className={`week-strip-hourline ${mark === gridWindow.end ? "terminal" : ""}`}
                                style={{ insetInlineStart: `${weekStripOffset(mark)}px` }}
                                aria-hidden="true"
                              />
                            ))}
                            {hallBarterReservations
                              .filter((reservation) => reservation.status === "approved" && reservation.day === d.key)
                              .map((reservation) => {
                                const start = Math.max(gridWindow.start, mins(reservation.startTime));
                                const end = Math.min(gridWindow.end, mins(reservation.endTime));
                                if (end <= gridWindow.start || start >= gridWindow.end) return null;
                                const borrowing = reservation.requesterCollegeId === filterCollege && reservation.requesterSectionId === filterSection;
                                return (
                                  <div
                                    key={`week-strip-hall-barter-${reservation.id}-${d.key}`}
                                    className={`week-strip-hall-barter ${borrowing ? "borrowed" : "lent"}`}
                                    style={{
                                      insetInlineStart: `${weekStripOffset(start)}px`,
                                      width: `${weekStripSpanWidth(start, end)}px`,
                                    }}
                                    title={`${borrowing ? "نافذة قاعة مستعارة لقسمك" : "نافذة قاعة معارة"} · ${reservation.roomCode}/${reservation.roomHall} · ${formatScheduleTimeRange(reservation.startTime, reservation.endTime)}`}
                                    aria-hidden="true"
                                  />
                                );
                              })}
                            {timeSlots.map((t) => {
                              const slotStart = mins(t);
                              return (
                                <div
                                  data-physics-slot="true"
                                  data-physics-day={d.key}
                                  data-physics-start={t}
                                  data-physics-label={d.label}
                                  className={`week-strip-slot ${ripple?.targetDay === d.key && ripple?.targetStart === t ? "ripple-target" : ""} ${physicsSlotClass(d.key, t)} ${decisionSlot(d.key as DayKey, t) ? `field-${decisionSlot(d.key as DayKey, t)!.tier}` : ""}`}
                                  key={`week-strip-slot-${d.key}-${t}`}
                                  style={{
                                    insetInlineStart: `${weekStripOffset(slotStart)}px`,
                                    width: `${weekStripSpanWidth(slotStart, Math.min(gridWindow.end, slotStart + SCHEDULE_SLOT_MINUTES))}px`,
                                  }}
                                  onDragOver={(e) => e.preventDefault()}
                                  role="button"
                                  tabIndex={-1}
                                  data-guide-ignore="خانة زمنية مباشرة في إسقاط الأسبوع الكثيف وتستخدم نفس سلوك السحب والإضافة الموثق في شبكة الأسبوع"
                                  title={
                                    slotBlockReason(d.key as DayKey, t) ||
                                    (decisionSlot(d.key as DayKey, t)
                                      ? `${d.label} ${t} — ${decisionSlot(d.key as DayKey, t)!.why}`
                                      : `إضافة موعد · ${d.label} ${t}`)
                                  }
                                  onPointerDown={(e) => {
                                    if (e.target !== e.currentTarget || e.button !== 0) return;
                                    paintRef.current = { day: d.key as DayKey, anchor: mins(t) };
                                    setPaint({ day: d.key as DayKey, from: t, to: timeFromMins(mins(t) + SCHEDULE_SLOT_MINUTES) });
                                  }}
                                  onPointerEnter={() => {
                                    const stroke = paintRef.current;
                                    if (!stroke || stroke.day !== d.key) return;
                                    const here = mins(t);
                                    setPaint({
                                      day: d.key as DayKey,
                                      from: timeFromMins(Math.min(stroke.anchor, here)),
                                      to: timeFromMins(Math.max(stroke.anchor, here) + SCHEDULE_SLOT_MINUTES),
                                    });
                                  }}
                                  onDragEnter={() => {
                                    const row = rows.find((r) => r.id === draggingId);
                                    if (row) previewRipple(row, d.key, t);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const id = Number(
                                      e.dataTransfer.getData("text/schedule-id") ||
                                        draggingId,
                                    );
                                    const row = rows.find((r) => r.id === id);
                                    if (row) {
                                      const sourceDay = (days.find(day => Boolean(row[day.key]))?.key || d.key) as DayKey;
                                      if (!(sourceDay === d.key && row.fstarttime === t)) {
                                        void commitMove({ row, sourceDay: sourceDay as any, target: { day: d.key as any, start: t, label: d.label }, decision: null });
                                      }
                                    }
                                    window.setTimeout(clearRipple, 0);
                                  }}
                                />
                              );
                            })}
                            {keyMove && keyMove.day === d.key && keyMoveRow ? (
                              <div
                                className={`week-strip-keymove tier-${keyMoveReading?.tier || "fair"}`}
                                style={{
                                  insetInlineStart: `${weekStripOffset(mins(keyMove.start))}px`,
                                  width: `${weekStripSpanWidth(mins(keyMove.start), mins(keyMove.start) + Math.max(SCHEDULE_SLOT_MINUTES, mins(keyMoveRow.fendtime) - mins(keyMoveRow.fstarttime)))}px`,
                                }}
                                aria-hidden="true"
                              >
                                <b dir="ltr">{scheduleClockForDisplay(keyMove.start)}</b>
                              </div>
                            ) : null}
                            {paint && paint.day === d.key ? (
                              <div
                                className="week-strip-paint"
                                style={{
                                  insetInlineStart: `${weekStripOffset(mins(paint.from))}px`,
                                  width: `${weekStripSpanWidth(mins(paint.from), mins(paint.to))}px`,
                                }}
                                aria-hidden="true"
                              >
                                <b dir="ltr">{formatScheduleTimeRange(paint.from, paint.to)}</b>
                                <span>موعد جديد</span>
                              </div>
                            ) : null}
                            {todayKey === d.key &&
                            termIsRunning &&
                            nowMinutes >= gridWindow.start &&
                            nowMinutes <= gridWindow.end ? (
                              <div
                                className="week-strip-now no-print"
                                style={{ insetInlineStart: `${weekStripOffset(nowMinutes)}px` }}
                                aria-hidden="true"
                              >
                                <span><time dir="ltr">{scheduleClockForDisplay(timeFromMins(nowMinutes))}</time></span>
                              </div>
                            ) : null}
                            {moveTraces
                              .filter((trace) => trace.dayKey === d.key)
                              .map((trace) => (
                                <div
                                  key={`week-strip-trace-${trace.key}`}
                                  className="week-strip-move-trace"
                                  style={{
                                    insetInlineStart: `${weekStripOffset(trace.from)}px`,
                                    width: `${weekStripSpanWidth(trace.from, trace.to)}px`,
                                  }}
                                  aria-hidden="true"
                                >
                                  <span><CornerUpRight aria-hidden="true" />نُقل من هنا</span>
                                </div>
                              ))}
                            {layout.items.map((placed) => {
                              const course = courseById.get(placed.row.AdCourseId);
                              const instructor = instructorById.get(placed.row.AdInstructorId);
                              const code = String(course?.CourseCode || placed.row.AdCourseName || "—");
                              const title = placed.row.AdCourseName || course?.CourseName || code;
                              const who = instructor?.AdInstructorName || "بدون أستاذ";
                              const identityMode = weekStripIdentityMode(placed.row, title, who, code);
                              return renderWeekCard(
                                placed.row,
                                d,
                                weekStripCardStyle(placed, identityMode),
                                1,
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
            <div
              ref={weekTopScrollRef}
              className="week-scroll-top no-print"
              data-expanded={expandedDay || undefined}
              style={weekGridStyle}
              onPointerDown={(e) => claimScroller(e.currentTarget)}
              onTouchStart={(e) => claimScroller(e.currentTarget)}
              onWheel={(e) => claimScroller(e.currentTarget)}
              onScroll={(e) => syncWeekScroll("top", e.currentTarget.scrollLeft)}
              aria-label="تمرير أفقي أعلى الجدول"
              data-guide-ignore="شريط تمرير بصري للوحة الأسبوع ولا ينفذ أي إجراء على بيانات الجدول"
            >
              <div className="week-scroll-spacer" aria-hidden="true" />
            </div>
            <div
              ref={weekMainScrollRef}
              className="week-scroll-main"
              onPointerDown={(e) => claimScroller(e.currentTarget)}
              onTouchStart={(e) => claimScroller(e.currentTarget)}
              onWheel={(e) => claimScroller(e.currentTarget)}
              onScroll={(e) => syncWeekScroll("main", e.currentTarget.scrollLeft)}
            >
            <div
              className={`week-calendar ${physicsActive ? "gravity-field-active" : ""}`}
              data-expanded={expandedDay || undefined}
              style={weekGridStyle}
            >
              <div className="week-time-head" />
              {days.map((d) => (
                <div
                  className={`week-day-head ${physics.state.target?.day === d.key ? `physics-day-target physics-${physics.state.decision?.quality || "unknown"}` : ""} ${physics.state.target?.day === d.key && physics.state.decision?.stress ? `stress-${physics.state.decision.stress.level}` : ""}`}
                  data-today={todayKey === d.key ? "true" : undefined}
                  style={{ ["--reading" as any]: `${dayLoad.share[d.key] || 0}%` }}
                  key={d.key}
                >
                  <button
                    type="button"
                    className="week-day-toggle"
                    onClick={() => setExpandedDay((current) => (current === d.key ? null : d.key))}
                    title={expandedDay === d.key ? "عرض كل الأيام" : "توسيع هذا اليوم"}
                    aria-pressed={expandedDay === d.key}
                  >
                    <span>{d.label}</span>
                    <b title="عدد المواعيد في هذا اليوم">{dayCounts[d.key] || 0}</b>
                    {(weekLayout[d.key]?.busiest || 1) >= 4 && expandedDay !== d.key ? (
                      <i className="week-dense" title={`${countOf(weekLayout[d.key].busiest, AR.lecture)} في نفس الساعة — اضغط لتوسيع اليوم`}>
                        <Expand aria-hidden="true" />
                      </i>
                    ) : null}
                  </button>
                  {physics.state.target?.day === d.key &&
                  physics.state.decision?.stress ? (
                    <small>{physics.state.decision.stress.label}</small>
                  ) : null}
                </div>
              ))}
              <div className="week-times">
                {timeSlots.map((t) => (
                  <span key={t} dir="ltr">
                    {t}
                  </span>
                ))}
                {/* The 20:00 cap is gone: teaching ends by 19:50, so the label
                    only ever marked an empty boundary. The grid still reaches it
                    to hold a lecture that runs to 19:50 — it just isn't announced. */}
              </div>
              {days.map((d) => {
                return (
                  <div
                    className={`week-day ${expandedDay && expandedDay !== d.key ? "week-day-collapsed" : ""}`}
                    data-physics-day-column="true"
                    data-busiest={weekLayout[d.key]?.busiest || 1}
                    data-today={todayKey === d.key ? "true" : undefined}
                    key={d.key}
                  >
                    {hallBarterReservations
                      .filter((reservation) => reservation.status === "approved" && reservation.day === d.key)
                      .map((reservation) => {
                        const start = mins(reservation.startTime), end = mins(reservation.endTime);
                        if (end <= gridWindow.start || start >= gridWindow.end) return null;
                        const borrowing = reservation.requesterCollegeId === filterCollege && reservation.requesterSectionId === filterSection;
                        const top = ((Math.max(start, gridWindow.start) - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H;
                        const height = Math.max(SLOT_H - 4, ((Math.min(end, gridWindow.end) - Math.max(start, gridWindow.start)) / SCHEDULE_SLOT_MINUTES) * SLOT_H - 3);
                        return (
                          <div
                            key={`hall-barter-${reservation.id}-${d.key}`}
                            className={`week-hall-barter ${borrowing ? "borrowed" : "lent"}`}
                            style={{ top, height }}
                            title={`${borrowing ? "نافذة قاعة مستعارة لقسمك" : "نافذة قاعة معارة"} · ${reservation.roomCode}/${reservation.roomHall} · ${formatScheduleTimeRange(reservation.startTime, reservation.endTime)}`}
                            aria-label={`${borrowing ? "قاعة مستعارة" : "قاعة معارة"} ${reservation.roomCode}/${reservation.roomHall} · ${formatScheduleTimeRange(reservation.startTime, reservation.endTime)}`}
                          >
                            <ArrowLeftRight aria-hidden="true" />
                            <strong>{borrowing ? "مستعارة" : "معارة"}</strong>
                            <span dir="ltr">{reservation.roomCode}/{reservation.roomHall}</span>
                            <time dir="ltr">{formatScheduleTimeRange(reservation.startTime, reservation.endTime)}</time>
                          </div>
                        );
                      })}
                    {timeSlots.map((t) => (
                      <div
                        data-physics-slot="true"
                        data-physics-day={d.key}
                        data-physics-start={t}
                        data-physics-label={d.label}
                        className={`week-slot ${ripple?.targetDay === d.key && ripple?.targetStart === t ? "ripple-target" : ""} ${physicsSlotClass(d.key, t)} ${decisionSlot(d.key as DayKey, t) ? `field-${decisionSlot(d.key as DayKey, t)!.tier}` : ""}`}
                        key={t}
                        onDragOver={(e) => e.preventDefault()}
                        role="button"
                        tabIndex={-1}
                        title={
                          slotBlockReason(d.key as DayKey, t) ||
                          (decisionSlot(d.key as DayKey, t)
                            ? `${d.label} ${t} — ${decisionSlot(d.key as DayKey, t)!.why}`
                            : `إضافة موعد · ${d.label} ${t}`)
                        }
                        onPointerDown={(e) => {
                          // Only a press on the empty square itself; a press that
                          // landed on a lecture belongs to that lecture.
                          if (e.target !== e.currentTarget || e.button !== 0) return;
                          paintRef.current = { day: d.key as DayKey, anchor: mins(t) };
                          setPaint({ day: d.key as DayKey, from: t, to: timeFromMins(mins(t) + SCHEDULE_SLOT_MINUTES) });
                        }}
                        onPointerEnter={() => {
                          const stroke = paintRef.current;
                          if (!stroke || stroke.day !== d.key) return;
                          const here = mins(t);
                          setPaint({
                            day: d.key as DayKey,
                            from: timeFromMins(Math.min(stroke.anchor, here)),
                            to: timeFromMins(Math.max(stroke.anchor, here) + SCHEDULE_SLOT_MINUTES),
                          });
                        }}
                        onDragEnter={() => {
                          const row = rows.find((r) => r.id === draggingId);
                          if (row) previewRipple(row, d.key, t);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const id = Number(
                            e.dataTransfer.getData("text/schedule-id") ||
                              draggingId,
                          );
                          const row = rows.find((r) => r.id === id);
                          if (row) {
                            const sourceDay = (days.find(day => Boolean(row[day.key]))?.key || d.key) as DayKey;
                            if (!(sourceDay === d.key && row.fstarttime === t)) {
                              void commitMove({ row, sourceDay: sourceDay as any, target: { day: d.key as any, start: t, label: d.label }, decision: null });
                            }
                          }
                          window.setTimeout(clearRipple, 0);
                        }}
                      />
                    ))}
                    {/* Where the keyboard is pointing: a ghost in the target
                        square, carrying the same verdict the drag would show. */}
                    {keyMove && keyMove.day === d.key && keyMoveRow ? (
                      <div
                        className={`week-keymove-target tier-${keyMoveReading?.tier || "fair"}`}
                        style={{
                          top: ((mins(keyMove.start) - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H,
                          height: Math.max(
                            SLOT_H - 4,
                            ((mins(keyMoveRow.fendtime) - mins(keyMoveRow.fstarttime)) / SCHEDULE_SLOT_MINUTES) * SLOT_H - 3,
                          ),
                        }}
                        aria-hidden="true"
                      >
                        <b dir="ltr">{scheduleClockForDisplay(keyMove.start)}</b>
                        <span>{keyMoveReading?.tier === "blocked" ? "غير متاح" : keyMoveReading?.tier === "excellent" ? "ممتاز" : keyMoveReading?.tier === "good" ? "جيد" : "ممكن بتنازل"}</span>
                      </div>
                    ) : null}
                    {paint && paint.day === d.key ? (
                      <div
                        className="week-paint"
                        style={{
                          top: ((mins(paint.from) - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H,
                          height: Math.max(SLOT_H - 4, ((mins(paint.to) - mins(paint.from)) / SCHEDULE_SLOT_MINUTES) * SLOT_H - 3),
                        }}
                        aria-hidden="true"
                      >
                        <b dir="ltr">{formatScheduleTimeRange(paint.from, paint.to)}</b>
                        <span>موعد جديد</span>
                      </div>
                    ) : null}
                    {/* Today's column carries the hour it actually is. Positioned by the
                        same arithmetic as every card above it, and deliberately free of
                        pointer handlers — a stray one here would land on the cards and
                        take the drag with it.
                        It also asks WHICH term is on screen. «الآن» drawn across a term
                        that finished in 2019 is not a clock, it is a false statement
                        about a schedule nobody is teaching; and a line that means "this
                        minute" has no business on a sheet of paper. */}
                    {todayKey === d.key &&
                    termIsRunning &&
                    nowMinutes >= gridWindow.start &&
                    nowMinutes <= gridWindow.end ? (
                      <div
                        className="week-now no-print"
                        style={{ top: ((nowMinutes - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H }}
                        aria-hidden="true"
                      >
                        <span><time>{scheduleClockForDisplay(timeFromMins(nowMinutes))}</time></span>
                      </div>
                    ) : null}
                    {experience.ghostEnabled
                      ? experience.ghostRows
                          .filter((r) => Boolean(r[d.key]))
                          .map((r) => {
                            const top =
                                ((mins(r.fstarttime) - gridWindow.start) / SCHEDULE_SLOT_MINUTES) * SLOT_H,
                              height = Math.max(
                                SLOT_H - 4,
                                ((mins(r.fendtime) - mins(r.fstarttime)) / SCHEDULE_SLOT_MINUTES) *
                                  SLOT_H -
                                  3,
                              ),
                              c = courseById.get(r.AdCourseId),
                              i = instructorById.get(r.AdInstructorId);
                            return (
                              <article
                                className={`week-event ghost-semester-event ${experience.ghostClass(r)}`}
                                key={`ghost-${d.key}-${r.id}`}
                                style={{ top, height }}
                                title={`الفصل السابق · ${r.AdCourseName || c?.CourseName || "مقرر"}`}
                                aria-hidden="true"
                              >
                                <History />
                                <strong>
                                  {c?.CourseCode || r.AdCourseName}
                                </strong>
                                <span>{r.AdCourseName || c?.CourseName}<CourseTags courseId={r.AdCourseId} /></span>
                                <small dir="ltr">
                                  {formatScheduleTimeRange(r.fstarttime, r.fendtime)}
                                </small>
                                <small>
                                  <GhostInstructorName row={r as any} name={i?.AdInstructorName} fallbackCollegeId={filterCollege} fallbackSectionId={filterSection} /> · {r.AdRoomCode}/
                                  {r.AdRoomHall}
                                </small>
                              </article>
                            );
                          })
                      : null}
                    {moveTraces
                      .filter((trace) => trace.dayKey === d.key)
                      .map((trace) => (
                        <div
                          key={`trace-${trace.key}`}
                          className="week-move-trace"
                          style={{ top: trace.top, height: trace.height }}
                          aria-hidden="true"
                        >
                          <span><CornerUpRight aria-hidden="true" />نُقل من هنا</span>
                        </div>
                      ))}
                    {(weekLayout[d.key]?.items || []).map((placed) =>
                      renderWeekCard(placed.row, d, {
                        top: placed.top,
                        height: placed.height,
                        ...laneStyle(placed),
                      }, placed.span / placed.lanes),
                    )}
                  </div>
                );
              })}
            </div>
            </div>
              </>
            )}
          </Surface>
        </>
</>
  );
  return (
    <div className={`content-stack schedule-page ${phoneReadOnly ? "schedule-phone" : ""} ${duoBook ? "duo-book" : duoFull ? "duo-full" : ""}`.trim()} data-approval-compact={approvalCompact ? "true" : "false"}>
      {/* Lifted clear of the board's horizontal scroller so nothing can clip it,
          and given one line per wall instead of a sentence stitched with dashes. */}
      {refusal ? (
        <div className="move-refusal no-print" role="alertdialog" aria-modal="false" aria-live="assertive" aria-label="تعذر نقل الموعد">
          <span className="move-refusal-mark" aria-hidden="true"><ShieldAlert /></span>
          <div className="move-refusal-body">
            <strong>تعذّر النقل</strong>
            <ul>
              {refusal.reasons.map((item, index) => (
                <li key={`${item.kind}-${index}`} className={`is-${item.kind}`} title={item.text}>
                  {item.kind === "room" ? <Building2 aria-hidden="true" />
                    : item.kind === "instructor" ? <UsersRound aria-hidden="true" />
                      : item.kind === "cohort" ? <GraduationCap aria-hidden="true" />
                        : <AlertTriangle aria-hidden="true" />}
                  <b>{item.entity}</b>
                  {item.state ? <em>{item.state}</em> : null}
                </li>
              ))}
            </ul>
            <small>الموعد لم يتحرّك.</small>
          </div>
          <button type="button" onClick={() => setRefusal(null)} aria-label="إغلاق" title="إغلاق"
            data-guide-ignore="إغلاق رسالة رفض النقل فقط ولا يغيّر الجدول"><X aria-hidden="true" /></button>
        </div>
      ) : null}
      {focusMode ? (
        <button
          type="button"
          className="schedule-focus-exit no-print"
          data-guide-ignore="زر خروج خافت من وضع التركيز؛ Escape ينفذ الإجراء نفسه"
          onClick={() => {
            setFocusExitPending(true);
          }}
          aria-label="إنهاء وضع التركيز"
          title="إنهاء التركيز · Esc"
        >
          <X aria-hidden="true" />
        </button>
      ) : null}
      <PageTitle
        eyebrow="مركز الجدول"
        subtitle="نطاق · مراجعة · نشر"
        action={<PrimaryButton onClick={() => openCreate()} disabled={Boolean(approvalLock)} title={approvalLock || undefined} data-guide-ignore="فتح محرّر إضافة موعد — يُعطَّل بسببٍ مكتوب حين يكون الجدول عند التسجيل، والحفظ داخله مسجّل"><Plus aria-hidden="true" />إضافة موعد</PrimaryButton>}
      >
        الجدول الدراسي
      </PageTitle>
      {guideGhostDiff ? (
        <section className="schedule-guide-ghost-diff no-print" aria-label="معاينة التغيير دون حفظ">
          <header><Eye aria-hidden="true" /><div><small>معاينة فقط</small><strong>{guideGhostDiff.before.AdCourseName || "المقرر المحدد"}</strong></div><button type="button" onClick={() => setGuideGhostDiff(null)} aria-label="إلغاء المعاينة"><X /></button></header>
          <div className="schedule-guide-ghost-flow">
            <span><small>قبل</small><b>{arabicDays(guideGhostDiff.before)} · {formatScheduleTimeRange(guideGhostDiff.before.fstarttime, guideGhostDiff.before.fendtime)}</b><em>{[guideGhostDiff.before.AdRoomCode,guideGhostDiff.before.AdRoomHall].filter(Boolean).join("/")}</em></span>
            <ChevronLeft aria-hidden="true" />
            <span className="after"><small>بعد</small><b>{arabicDays(guideGhostDiff.after)} · {formatScheduleTimeRange(guideGhostDiff.after.fstarttime, guideGhostDiff.after.fendtime)}</b><em>{[guideGhostDiff.after.AdRoomCode,guideGhostDiff.after.AdRoomHall].filter(Boolean).join("/")}</em></span>
          </div>
          <p className={guideGhostDiff.conflicts ? "warn" : "ok"}>{guideGhostDiff.summary}</p>
          <footer><button type="button" onClick={() => setGuideGhostDiff(null)}>إلغاء</button><button type="button" data-guide-ignore="اعتماد يدوي من معاينة شبحية يفتح المحرر ولا يحفظ تلقائيًا" className="primary" onClick={() => { setGuideGhostDiff(null); const row=rows.find(item=>item.id===guideGhostDiff.before.id); if(row) openEdit(row); }}>اعتماد يدوي</button></footer>
        </section>
      ) : null}
      {historicalChoice ? (
        <div ref={trapFocusRef} className="historical-time-backdrop no-print" role="dialog" aria-modal="true" aria-label="تنبيه التوقيت التاريخي">
          <section className="historical-time-dialog">
            <button type="button" className="historical-time-close" data-guide-ignore="إلغاء نافذة اقتراح التوقيت فقط وإرجاع الموعد لمكانه السابق؛ لا ينفذ نقلاً" onClick={() => settleHistoricalTimeChoice("cancel")} aria-label="إلغاء النقل والعودة للوضع السابق" title="إلغاء"><X /></button>
            <header><span><Clock3 aria-hidden="true" /></span><div><small>{historicalChoice.source}</small><strong>{historicalChoice.dayLabel} · وقت غير معتاد</strong></div></header>
            <div className="historical-time-compare" dir="ltr"><b>{scheduleClockForDisplay(historicalChoice.picked)}</b><ChevronLeft aria-hidden="true" /><strong>{scheduleClockForDisplay(historicalChoice.preferred)}</strong></div>
            <p>النمط الأقرب يشير إلى <b dir="ltr">{scheduleClockForDisplay(historicalChoice.preferred)}</b>. الوقت الذي اخترته <b dir="ltr">{scheduleClockForDisplay(historicalChoice.picked)}</b> يبقى مسموحاً.</p>
            <footer><button type="button" data-guide-ignore="اختيار صريح داخل تنبيه التوقيت لتثبيت الموعد المسحوب كما اختاره المستخدم" onClick={() => settleHistoricalTimeChoice("picked")}>ثبّت {scheduleClockForDisplay(historicalChoice.picked)}</button><button type="button" className="primary" data-guide-ignore="اختيار صريح داخل تنبيه التوقيت لاعتماد الوقت التاريخي المقترح بدلاً من الوقت المسحوب" onClick={() => settleHistoricalTimeChoice("preferred")}>استخدم {scheduleClockForDisplay(historicalChoice.preferred)}</button></footer>
          </section>
        </div>
      ) : null}
      {mobileViewGate ? (
        <div ref={trapFocusRef} className="mobile-desktop-gate no-print" role="dialog" aria-modal="true" aria-label="بعض عروض الجدول للقراءة فقط على الهاتف">
          <div className="mobile-desktop-gate-card">
            <span className="mobile-desktop-gate-icon">
              {mobileViewGate === "week" ? <CalendarDays /> : <MapPin />}
            </span>
            <div>
              <strong>{mobileViewGate === "week" ? "عرض الأسبوع" : "عرض المباني والقاعات"} للقراءة فقط على الهاتف</strong>
              {/* Two facts and a way out — a state, a limit, and where to go
                  instead. The sentence spent twenty-nine words saying that,
                  and the reader wanted to know which of the three applied to
                  them. Three marks answer that at a glance. */}
              <ul className="gate-facts">
                <li><Eye aria-hidden="true" /><b>القراءة</b><span>كاملة هنا</span></li>
                <li><Move aria-hidden="true" /><b>السحب</b><span>من الكمبيوتر</span></li>
                <li><ListIcon aria-hidden="true" /><b>للتعديل</b><span>افتح «قائمة»</span></li>
              </ul>
            </div>
            <button type="button" onClick={() => setMobileViewGate(null)}>فهمت · متابعة العرض</button>
          </div>
        </div>
      ) : null}
      {/* ── فصلٌ انتهى ────────────────────────────────────────────────────
          يُقال قبل المحاولة لا بعدها: من يكتشف المنعَ عند الحفظ يكون قد أعاد
          بناءَ موعدٍ كاملاً في نموذجٍ لن يُقبل. ولا يُخفى شيء — القراءةُ
          والطباعةُ والاستعلامُ كما هي. */}
      {togetherNote && editor === "index" ? <TogetherSaveNote note={togetherNote} onOpen={openTogether} onClose={() => setTogetherSavedId(null)} /> : null}
      {returnNote || error || message ? <div className="schedule-feedback-stack" aria-live="polite">
        {returnNote ? <Notice type="success">{returnNote}</Notice> : null}
        {error ? <Notice>{error}</Notice> : null}
        {message ? <Notice type="success">{message}</Notice> : null}
        {saveImpact && editor === "index" ? <FitImpact impact={saveImpact} /> : null}
      </div> : null}
      {/* Silent intelligence: routine timing/physics feedback no longer owns
          vertical space above the timetable. The same state is kept for assistive
          technology and diagnostics; blocking problems still use the existing
          conflict/error UI, and undo remains in the compact undo bar. */}
      {physicsNotice ? <span className="sr-only" role="status" aria-live="polite">{physicsNotice}</span> : null}
      {!rowsForeign && rows.length > 0 ? (
      <div className="schedule-overview-stack no-print">
        {/* An empty term shows no zero counters — only the genesis scene it asked for. */}
        {/* The cards count what is SHOWN: a filter that matches nothing shows none. */}
        <LivingScheduleLayer
          user={user}
          rows={filteredRows}
          courses={courses}
          instructors={instructors}
          terms={terms}
          colleges={colleges}
          sections={sections}
          collegeId={filterCollege}
          sectionId={filterSection}
          termId={filterTerm}
          onOpenRow={openEdit}
          onRefresh={loadRows}
          experience={experience}
          onEnsureWeek={() => setViewMode("week")}
          onPanelOpenChange={onLivingPanelOpenChange}
          onOpenHealth={() => openIntelligenceCard("command", "quality")}
        />
      </div>
      ) : null}
      <Surface className="schedule-control">
        {/* ── حالُ الجدول في موضعٍ واحد ─────────────────────────────────────
            كانت شرائطَ متراكبةً فوق البيانات: وضعُ التجربة، والفصلُ المنتهي،
            والقاعاتُ المعلّقة، والعدّادات، وحالُ الاتصال. صارت رأساً هادئاً
            واحداً وحبوباً بأعدادها داخل بطاقة المرشّحات — بالشروط والأفعال
            نفسها، لا يسقط منها شيء. */}
        {termFrozen || practiceMode || (pendingNoticeVisible && pendingOwnRows.length) || (!rowsForeign && filteredRows.length > 0)
          || !networkOnline || offlinePending || liveCollaborators || liveEditors + liveHolders || pendingOwnRows.length || (parkedOpen && parked.length) ? (
        <div className="schedule-status no-print">
          {termFrozen ? (
            <div className="schedule-frozen-status" data-tone="frozen">
              <DnaStatusHeader
                as="div"
                className="schedule-status-head"
                icon={<Lock />}
                tone="neutral"
                title="انتهى هذا الفصل."
                subtitle={<>جدولُه محفوظٌ للاطّلاع والتقارير، و<b>لجنةُ الجدول</b> وحدَها تعمل فيه.</>}
              />
            </div>
          ) : null}
          {practiceMode ? (
            <div className="schedule-practice-strip" data-guide-target="schedule.practice" role="status">
              <DnaStatusHeader
                as="div"
                className="schedule-status-head"
                icon={<ShieldCheck />}
                tone="mint"
                title="وضع تجربة"
                subtitle="السحب والتعديل والحذف مؤقتة على هذا الجهاز فقط؛ وما يكتب في الجدول الحقيقي (التراجع والإصلاح وأدوات الجدول) موقوفٌ حتى تُنهي التجربة."
                actions={<>{practiceRealChanged ? <small className="practice-real-changed" role="status">تغيّر الجدول الحقيقي</small> : null}<button type="button" onClick={() => window.dispatchEvent(new CustomEvent("schedule-smart-guide-command", { detail:{ scope:"schedule", type:"practice.stop", featureId:"schedule.practice" } }))}>إنهاء</button></>}
              />
            </div>
          ) : null}
          {pendingNoticeVisible && pendingOwnRows.length ? (
            <DnaStatusHeader
              as="div"
              className="schedule-status-head pending-room-status"
              icon={<CircleAlert />}
              tone="warn"
              title={<>لم تُثبَّت بعد قاعات <b>{pendingOwnRows.length.toLocaleString("ar-KW-u-nu-latn")}</b> {nounFor(pendingOwnRows.length, AR.section)} لديك.</>}
              actions={<><SecondaryButton type="button" data-guide-ignore="فلتر القاعات المعلقة" onClick={()=>{setPendingOnly(true);setPendingNoticeVisible(false)}}>استكمال القاعات</SecondaryButton><button type="button" data-guide-ignore="إخفاء تنبيه القاعات المعلقة" className="pending-room-dismiss dna-ibtn" aria-label="إخفاء التنبيه" onClick={()=>setPendingNoticeVisible(false)}><X/></button></>}
            />
          ) : null}
          <div className="schedule-status-pills">
            {!rowsForeign && filteredRows.length > 0 ? (
            <section className="schedule-mini-stats">
              <DnaCount icon={<CalendarDays aria-hidden="true" />} value={filteredRows.length.toLocaleString("ar-KW-u-nu-latn")} label="موعد ظاهر" />
              <DnaCount icon={<DoorOpen aria-hidden="true" />} value={new Set(filteredRows.map((x) => roomIdentityKey(x)).filter(Boolean)).size.toLocaleString("ar-KW-u-nu-latn")} label="قاعة مستخدمة" />
              <DnaCount icon={<UsersRound aria-hidden="true" />} value={new Set(filteredRows.map((x) => x.AdInstructorId)).size.toLocaleString("ar-KW-u-nu-latn")} label="أستاذ مقرر" />
            </section>
            ) : null}
          {!networkOnline || offlinePending || liveCollaborators || liveEditors + liveHolders || pendingOwnRows.length ? (
            <div className="schedule-ops-strip" aria-label="حالة العمل الذكي">
              {pendingOwnRows.length?<button type="button" data-guide-ignore="فلتر القاعات المعلقة" className={`schedule-ops-pill warn ${pendingOnly?"on":""}`} onClick={()=>setPendingOnly(value=>!value)}><CircleAlert aria-hidden="true"/><b>{pendingOwnRows.length.toLocaleString("ar-KW-u-nu-latn")} بانتظار قاعة</b></button>:null}
              {!networkOnline ? <span className="schedule-ops-pill warn"><Radio aria-hidden="true"/><b>دون اتصال · التغييرات الآمنة محلية</b></span> : null}
              {offlinePending ? <span className="schedule-ops-pill warn"><Upload aria-hidden="true"/><b>{offlinePending.toLocaleString("ar-KW-u-nu-latn")} بانتظار المزامنة</b></span> : null}
              {/* A refusal is not a pending sync: it needs a person, so it gets its
                  own pill that does not clear until the shelf is empty. */}
              {parked.length ? <button type="button" data-guide-ignore="فتح قائمة التغييرات التي رفضها الخادم بعد انقطاع الاتصال" className={`schedule-ops-pill warn ${parkedOpen?"on":""}`} onClick={()=>setParkedOpen(value=>!value)}><ShieldAlert aria-hidden="true"/><b>{countOf(parked.length, AR.change)} رفضها الخادم</b></button> : null}
              {liveCollaborators ? <span className="schedule-ops-pill"><UsersRound aria-hidden="true"/><b>{liveCollaborators.toLocaleString("ar-KW-u-nu-latn")} يعمل الآن</b></span> : null}
              {liveEditors + liveHolders ? <span className="schedule-ops-pill"><Bookmark aria-hidden="true"/><b>تحت التحرير: {countOf(liveEditors + liveHolders, AR.card)}</b></span> : null}
            </div>
          ) : null}
          </div>
          {/* ── ما رفضه الخادم، معروضاً أخيراً ────────────────────────────────────
              One line per refusal: what it was trying to do, when, and the server's
              own sentence for why. Two ways out, and no third: send it again now,
              or let it go. Nothing here decides on the person's behalf, because
              the reason it is on this shelf at all is that the software could not. */}
          {parkedOpen && parked.length ? (
            <div className="parked-review no-print" role="region" aria-label="تغييرات رفضها الخادم">
              <header>
                <ShieldAlert aria-hidden="true" />
                <div>
                  <strong>تغييرات رفضها الخادم بعد عودة الاتصال</strong>
                  <small>حُفظت كما هي ولم تُطبَّق. أعد إرسال ما تريده، وتجاهل ما لم يعد صالحاً.</small>
                </div>
                <button type="button" data-guide-ignore="إغلاق قائمة التغييرات المرفوضة" onClick={() => setParkedOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button>
              </header>
              <ul>
                {[...parked].reverse().map(item => {
                  const target = rows.find(row => Number(row.id) === Number(String(item.url).match(/\/api\/schedules\/(\d+)/)?.[1] || 0));
                  const what = item.method === "DELETE" ? "حذف موعد"
                    : String(item.url).includes("move-batch") ? "نقل مجموعة مواعيد"
                      : "تعديل موعد";
                  const name = target ? `${target.AdCourseName || courseById.get(Number(target.AdCourseId))?.CourseName || "مقرر"} · شعبة ${target.SCode || "—"}` : "";
                  return (
                    <li key={item.id}>
                      <div className="parked-review-what">
                        <strong>{what}{name ? ` — ${name}` : ""}</strong>
                        <small>{item.reviewReason}</small>
                        <time dir="ltr">{new Date(item.reviewAt).toLocaleString("ar-KW-u-nu-latn", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</time>
                      </div>
                      <div className="parked-review-actions">
                        <SecondaryButton type="button" data-guide-ignore="إعادة إرسال تغيير رفضه الخادم" disabled={parkedBusy === item.id}
                          onClick={async () => {
                            setParkedBusy(item.id);
                            const result = await retryParkedMutation(item.id);
                            setParkedBusy(null);
                            setParked(parkedMutations());
                            if (result.ok) { setMessage("أُرسل التغيير ونُفِّذ."); void loadRows({ silent: true }); }
                            else setError(result.error || "تعذر الإرسال");
                          }}>{parkedBusy === item.id ? "جارٍ الإرسال…" : "أعد الإرسال"}</SecondaryButton>
                        <SecondaryButton type="button" className="danger" data-guide-ignore="تجاهل تغيير رفضه الخادم"
                          onClick={async () => {
                            const sure = await visualConfirm({ title: "تجاهل هذا التغيير؟", message: "سيُحذف من القائمة ولن يُطبَّق. لا يمكن استرجاعه.", confirmLabel: "تجاهل", tone: "danger", compact: true });
                            if (!sure) return;
                            discardParkedMutation(item.id);
                            setParked(parkedMutations());
                          }}>تجاهل</SecondaryButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
        ) : null}
        <button type="button" className="filter-collapse-toggle no-print" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)} data-guide-ignore="يطوي أو يبسط اختيار الكلية والقسم والفصل على الجوال؛ لا يغيّر الاختيار">
          <span>الكلية والقسم والفصل</span>
          <b>{scopedTerms.find(t => Number(t.AdTermId) === Number(filterTerm))?.AdTermName || "اختر الفصل"}</b>
          <ChevronDown aria-hidden="true" />
        </button>
        <div className="filter-strip" data-collapsed={filtersOpen ? "false" : "true"}>
          {hidesCollege(scopeShape(scopes, isPowerAdmin)) ? null : <Field label="الكلية"><select data-guide-target="schedule.filter.college" value={filterCollege || ""} onChange={(e)=>{const id=Number(e.target.value)||0;setFilterCollege(id);setFilterSection(id && !isPowerAdmin ? (resolveScopeSelection(scopes,id,false).defaultSectionId||0) : 0)}}><option value="">اختر الكلية</option>{filterColleges.map(c=><option key={c.AdCollegeId} value={c.AdCollegeId}>{c.AdCollegeName}</option>)}</select></Field>}
          {!hidesSection(scopeShape(scopes, isPowerAdmin)) && singleDepartmentOf(scopes, filterCollege, isPowerAdmin) === null ? <Field label="القسم العلمي"><select data-guide-target="schedule.filter.section" value={filterSection || ""} disabled={!filterCollege} onChange={(e)=>setFilterSection(Number(e.target.value)||0)}><option value="">كل الأقسام</option>{filterSections.map(s=><option key={s.AdSectionId} value={s.AdSectionId}>{s.AdSectionName}</option>)}</select></Field> : null}
          <Field label="الفصل الدراسي">
            <TermSelect
              data-guide-target="schedule.filter.term"
              value={filterTerm || ""}
              onValueChange={(id) => setFilterTerm(id)}
            >
              <option value="">اختر الفصل</option>
              {scopedTerms.map((t) => (
                <option key={t.AdTermId} value={t.AdTermId}>
                  {t.AdTermName}
                </option>
              ))}
            </TermSelect>
          </Field>
          {rowsLoading ? <span className="filter-strip-busy" role="status"><MicroLoader size={16} label="يقرأ الجدول…" />يقرأ الجدول…</span> : null}
        </div>
        <div className="schedule-tools" role="toolbar" aria-label="أدوات عرض الجدول">
          <div className="schedule-view-cluster">
          <div className="segmented" role="group" aria-label="طريقة عرض الجدول">
            <button data-guide-target="schedule.view.list" type="button" className={viewMode === "list" ? "active" : ""} aria-pressed={viewMode === "list"} onClick={() => changeView("list")}>
              <LayoutList aria-hidden="true" /> قائمة
            </button>
            {!phoneReadOnly ? (<>
              <button data-guide-target="schedule.view.week" type="button" className={viewMode === "week" ? "active" : ""} aria-pressed={viewMode === "week"} onClick={() => changeView("week")}>
                <CalendarDays aria-hidden="true" /> أسبوع
              </button>
              <button data-guide-target="schedule.view.rooms" type="button" className={viewMode === "rooms" ? "active" : ""} aria-pressed={viewMode === "rooms"} onClick={() => changeView("rooms")}>
                <MapPin aria-hidden="true" /> المباني والقاعات
              </button>
            </>) : null}
            <button type="button" className={viewMode === "pulse" ? "active" : ""} aria-pressed={viewMode === "pulse"} onClick={() => changeView("pulse")}
              data-guide-ignore="يفتح نبض القاعات: مجسّم القاعات وملاءمتها لشعبها" title="نبض القاعات: مجسّم القاعات وملاءمتها لشعبها">
              <Box aria-hidden="true" /> مجسّم
            </button>
          </div>
          {/* A way of looking at the board, remembered by name. Absent entirely
              until the reader has saved one — no empty menu on behalf of a
              feature nobody has used. */}
          <ScheduleViewsMenu
            views={savedViews}
            activeId={activeViewId}
            dirty={viewDirty}
            onOpenView={applyView}
            onUpdateActive={() => {
              if (!activeView) return;
              viewsStore.update(activeView.id, captureView(activeView.name));
              setSavedViews(viewsStore.list());
              setMessage("حُدِّث العرض");
            }}
            onRestoreActive={() => { if (activeView) applyView(activeView); }}
            onSaveAs={() => setViewDialog({ mode: "create" })}
            onRename={view => setViewDialog({ mode: "rename", view })}
            onDelete={async view => {
              if (!(await visualConfirm({ title: `حذف العرض «${view.name}»`, message: "سيُحذف هذا العرض المحفوظ من قائمتك.", confirmLabel: "حذف", tone: "danger", compact: true }))) return;
              viewsStore.remove(view.id);
              setSavedViews(viewsStore.list());
              if (activeViewId === view.id) setActiveViewId(null);
            }}
            onToggleFavorite={view => { viewsStore.toggleFavorite(view.id); setSavedViews(viewsStore.list()); }}
            focusMode={focusMode}
            onToggleFocus={phoneReadOnly ? undefined : () => { physics.cancel(); setFocusMode(!focusMode); setPresentationMode(false); }}
          />
          {viewMode === "week" ? (
            <WeekLayerTools
              rows={rows}
              selectedId={context?.selected?.id ? Number(context.selected.id) : null}
              replayReady={Boolean(filterCollege && filterSection && filterTerm)}
              replay={{
                scope: { collegeId: Number(filterCollege), sectionId: Number(filterSection), termId: Number(filterTerm) },
                current: rows.filter(row => Number(row.AdCollegeId) === Number(filterCollege) && Number(row.AdSectionId) === Number(filterSection) && Number(row.AdTermId) === Number(filterTerm)),
                instructorName: (id: number) => instructorById.get(id)?.AdInstructorName || "",
              }}
              whyNot={{
                days, slots: timeSlots, gridEnd: gridWindow.end, mins,
                buildCandidate: (row, target) => buildPhysicsTargetCandidate(row, target as any),
                blockers: localPhysicsBlockers as any,
                patternSwitchFor: (row, day) => Boolean(rhythmSwitchForTarget(row, day as DayKey)),
                hours: { start: activeScheduleWindow.start, end: activeScheduleWindow.end },
                locked: approvalLock || (termFrozen ? "الفصل مجمَّد" : null),
                readOnly: phoneReadOnly || !canEditSchedule,
                scope: { collegeId: Number(filterCollege), sectionId: Number(filterSection), termId: Number(filterTerm) },
                onMove: (row, day, start, label) => {
                  const sourceDay = (days.find(d => Boolean((row as any)[d.key]))?.key || day) as any;
                  void commitMove({ row, sourceDay, target: { day: day as any, start, label }, decision: null });
                },
              }}
            />
          ) : null}
          {/* The live radar: what the board knows about itself, always visible.
              Counted locally on every change, so the number never waits for a
              request — pressing it takes you to the offending cards. */}
          {/* Two ways of being connected, and the dot says which: a stream
              shared with a colleague here now, or the pulse that keeps a board
              you have to yourself up to date within seconds. */}
          <span
            className={`schedule-live-dot ${liveFeed || liveState.connected ? "on" : ""}`}
            title={liveFeed
              ? "بث مباشر: أي تغيير من زميل يظهر هنا تلقائياً"
              : liveState.connected
                ? "متصل: أي تغيير من زميل يصل هنا خلال ثوانٍ، ويصبح لحظياً حين يفتح زميلٌ هذا الجدول"
                : "البث المباشر غير متصل — يحدَّث عند القراءة"}
            role="status"
            aria-label={liveFeed || liveState.connected ? "البث المباشر متصل" : "البث المباشر غير متصل"}
          />
          {/* Who else is on this board. It only ever names the people it can
              see — it never claims you are alone, because a colleague served by
              another instance is invisible from here, and being confidently
              wrong about that is worse than saying nothing. */}
          {peers.length ? (
            <span className="presence-strip no-print" role="status"
              aria-label={`${countOf(peers.length, AR.colleague)} معك على هذا الجدول`}>
              {peers.slice(0, 5).map(peer => (
                <span key={peer.connId} className="presence-chip"
                  data-busy={peer.holding || peer.editing ? "1" : "0"}
                  style={{ ["--presence-hue" as string]: PRESENCE_HUES[presenceHue(peer.userId) - 1] }}
                  title={peer.holding ? `${peer.name} — يحمل موعداً الآن`
                       : peer.editing ? `${peer.name} — يعدّل موعداً الآن`
                       : `${peer.name} — معك على هذا الجدول`}>
                  {peer.name.replace(/^د\.\s*/, "").trim().charAt(0) || "؟"}
                </span>
              ))}
              {peers.length > 5 ? <span className="presence-chip" title={`و${countOf(peers.length - 5, AR.colleague)} غيرهم`}>+{peers.length - 5}</span> : null}
            </span>
          ) : null}
          {/* التداخلات تُراجع من «مراجعة الاعتماد» ومن تمييز البطاقات نفسها؛
              أزيل العداد المنفصل لأنه كان يكرر المعلومة بصياغة غير واضحة. */}
          {/* What arrived from the department's own instructors. It is the only
              chip here that is about people rather than rows, so it says who,
              not how many. */}
          {inbox.length ? (
            <button
              type="button"
              className="schedule-radar radar-inbox"
              onClick={() => setInboxOpen(true)}
              title={`${countOf(inbox.length, AR.message)} من أساتذة القسم — اضغط للقراءة`}
            >
              <Inbox aria-hidden="true" />
              {inbox.length.toLocaleString("ar-KW-u-nu-latn")} من الأساتذة
            </button>
          ) : null}
          {/* The settled term. It appears only when it has something to say, and
              what it says is about a term nobody is editing — so it is a mark,
              not a colour, and it never joins the counters above. */}
          {drift ? (
            <button
              type="button"
              className={`schedule-radar radar-drift ${drift.foreign ? "radar-drift-foreign" : ""}`}
              onClick={() => setDriftOpen(true)}
              title={`${drift.headline} — اضغط للتفصيل`}
            >
              <History aria-hidden="true" />
              {drift.term?.name || "الفصل المعتمد"}
            </button>
          ) : null}
          {!liveClash.pairs && !liveNotes.length && filteredRows.length ? (
            <span className="schedule-radar radar-clean" title="لا تداخل ولا ملاحظات لائحة على النطاق المفتوح">
              <CheckCircle2 aria-hidden="true" /> سليم
            </span>
          ) : null}
          </div>
          <label className="schedule-quick-search" role="search" data-guide-target="schedule.search.quick">
            <Search aria-hidden="true" />
            <input
              type="search"
              ref={searchRef}
              value={quickSearch}
              onChange={e => setQuickSearch(e.target.value)}
              placeholder="بحث سريع"
              aria-label="بحث سريع داخل مواعيد الجدول"
            />
            {quickSearch ? <button type="button" data-guide-ignore="مسح البحث السريع فقط" onClick={() => setQuickSearch("")} aria-label="مسح البحث السريع" title="مسح"><X aria-hidden="true" /></button> : null}
          </label>
          <div className="schedule-tool-actions" role="group" aria-label="أدوات الجدول الإضافية">
            {/* The schedule lens was retired: its one distinct trick — dimming
                instead of removing — did not earn a permanent button in a busy
                toolbar when the quick search answers the same question by name
                and the query centre covers the structured cases in full. */}
            <PatternLibraryButton data-guide-ignore="يفتح مكتبة الأنماط للعرض فقط؛ لا يغير بيانات الجدول" />
            {/* المسح الكامل يكتب في الجدول الحقيقي، فيغيب أثناء التجربة. */}
            {practiceMode ? null : <WipeScheduleButton data-guide-ignore="زر مسح الجدول بالكامل وإرجاعه؛ يفتح تحذيرات ولا يمسح بنفسه" rowCount={rows.length} collegeId={Number(filterCollege)} sectionId={Number(filterSection)} termId={Number(filterTerm)} onChanged={() => { void loadRows(); }} />}
            <GhostButton
              type="button"
              className={workspaceToolsOpen ? "schedule-tools-toggle is-close" : "schedule-tools-toggle"}
              data-guide-target="schedule.tool.more"
              onClick={() => setWorkspaceToolsOpen(open => !open)}
              aria-expanded={workspaceToolsOpen}
              aria-label={workspaceToolsOpen ? "إغلاق الأدوات" : "المزيد من الأدوات"}
              title={workspaceToolsOpen ? "إغلاق الأدوات" : "إظهار أدوات التركيز والمراجعة والنشر"}
            >
              {workspaceToolsOpen ? <X aria-hidden="true" /> : <><Layers aria-hidden="true" /> المزيد</>}
            </GhostButton>
            {/* «تركيز» و«حفظ العرض الحالي» في قائمة العروض وحدها (المالك 2026-11-14). */}
            {/* باب «تجربة آمنة» الظاهر: المرشد يشير إليه هنا قبل التجربة، وإلى شريطها بعد بدئها. */}
            {workspaceToolsOpen && !practiceMode && !phoneReadOnly && mode === "schedule" ? <GhostButton
              type="button"
              data-guide-target="schedule.practice"
              onClick={() => window.dispatchEvent(new CustomEvent("schedule-smart-guide-command", { detail: { scope: "schedule", type: "practice.start", featureId: "schedule.practice" } }))}
              title="جرّب السحب والتعديل والحذف على نسخة مؤقتة؛ لا يتغير الجدول الحقيقي"
            >
              <FlaskConical aria-hidden="true" /> تجربة آمنة
            </GhostButton> : null}
            {workspaceToolsOpen ? <GhostButton data-guide-target="schedule.tool.review" type="button" onClick={() => setReviewOpen(true)} title="فحص الجدول كاملاً قبل الاعتماد">
              <ClipboardCheck /> مراجعة الاعتماد
            </GhostButton> : null}
            {workspaceToolsOpen && filterTerm ? <GhostButton
              type="button"
              data-guide-ignore="أداة قراءة فقط: تعرض النوافذ الأسبوعية المشتركة ولا تغيّر الجدول"
              onClick={() => setMeetingOpen(true)}
              title="اختر أساتذة ليعرض الجدول النوافذ الأسبوعية التي يتفرغون فيها معاً"
            >
              <CalendarSearch aria-hidden="true" /> متى نلتقي؟
            </GhostButton> : null}
            {/* «تحويل هيئة التدريب» انتقل إلى «أدوات الجدول ← الأساتذة» بنسخته الآمنة وتراجعه. */}
            {workspaceToolsOpen ? <GhostButton
              type="button"
              data-guide-target="schedule.tool.data"
              onClick={() => { if (!showMobileReadOnlyGate() && !refuseInPractice()) { setTransferTab(undefined); setTransferOpen(true); } }}
              title="التخطيط والأساتذة والملفات"
            >
              <ArrowLeftRight /> أدوات الجدول
            </GhostButton> : null}
            {/* Borrowing a room from another department only means something while
                the term is still being taught. On a term marked as finished the
                whole market is withdrawn rather than left to offer windows in a
                week nobody will attend. */}
            {workspaceToolsOpen && !practiceMode && mode === "schedule" && workspaceReady && filterCollege && filterSection && filterTerm && !selectedTermClosed ? (
              <HallBarterBoard
                collegeId={filterCollege}
                sectionId={filterSection}
                termId={filterTerm}
                liveSerial={liveFeedSerial}
                openSignal={barterOpenSignal}
                onReservationsChange={setHallBarterReservations}
                onPendingChange={setBarterInbox}
              />
            ) : null}
          </div>
        </div>
      </Surface>
      {/* ── شريط الاعتماد ───────────────────────────────────────────────────
          يقف تحت أدوات الجدول وفوقه: أوّل ما تقع عليه العين بعد اختيار
          القسم، وآخرُ ما يُقرأ قبل النظر في المواعيد. ولا يرسم شيئاً حين
          لا ينتظر صاحبه شيء — فالهدوء هو الحال الطبيعية لا الاستثناء. */}
      {/* في التجربة الآمنة لا توقيعَ ولا إرسال ولا ملاحظات: الشريط يكتب في سجل الاعتماد الحقيقي. */}
      {mode === "schedule" && practiceMode && filterCollege && filterSection && filterTerm ? (
        <div className="practice-approval-paused" role="status">شريط الاعتماد موقوف أثناء التجربة الآمنة؛ يعود عند الخروج منها.</div>
      ) : null}
      {mode === "schedule" && !practiceMode && filterCollege && filterSection && filterTerm
        && !termIsArchive(terms.find(row => Number(row.AdTermId) === Number(filterTerm)), terms) ? (
        <ApprovalBar
          compactToggle={<button type="button" className="apb-compact-toggle no-print" aria-expanded={!approvalCompact} aria-label={approvalCompact ? "إظهار تفاصيل الاعتماد" : "طيّ تفاصيل الاعتماد"} onClick={toggleApprovalCompact} data-guide-ignore="يطوي تفاصيل شريط الاعتماد على الجوال أو يبسطها؛ لا يغيّر حالة الاعتماد"><ChevronDown aria-hidden="true" /></button>}
          collegeId={filterCollege}
          sectionId={filterSection}
          termId={filterTerm}
          signatureStage={approvalStage}
          canSign={canSign}
          powerAdmin={Boolean(user?.IsAdminUser || user?.IsRootAdmin)}
          demoMode={Boolean(user?.IsDemo)}
          /* ── الشريط يسمع ما يقع في الجدول تحته ──────────────────────────
             تعديلُ موعدٍ يغيّر سجلَّ الاعتماد على الخادم: جدولٌ مقبول يعود
             جولةً جديدة، وشعبةٌ تُضاف بعد التوقيع تنتظر إقراراً. وكان الشريط
             لا يقرأ إلا عند تبدّل القسم أو الفصل — فيبقى يقول «معتمد» بعد أن
             زال الاعتماد، وهو بالضبط الخبرُ الذي وُجد ليقوله. */
          refreshSignal={liveFeedSerial}
          canEditCourses={permissions.includes(6)}
          onOpenRow={id => { const target = rows.find(item => Number(item.id) === id); if (target) openEdit(target); }}
          onChanged={() => setLiveFeedSerial(value => value + 1)}
          onSigned={onOpenQueryCentre}
          onLockChange={setApprovalLock}
          onOpenNotes={onNavigate ? () => onNavigate("scheduleChanges") : undefined}
          onOpenCourses={onNavigate ? () => onNavigate("courses") : undefined}
          onOpenInstructors={() => { if (!showMobileReadOnlyGate() && !refuseInPractice()) { setTransferTab("roster"); setTransferOpen(true); } }}
          onStudentGaps={setStudentGaps}
          onPlanningGaps={setPlanningGaps}
          togetherAlerts={together.alerts}
          onOpenTogether={openTogether}
        />
      ) : null}
      {/* تنبيه النصاب: شارةٌ صغيرة تظهر فقط إن فعّل المسؤول الميزة وتجاوز عضوٌ نصابه؛ قراءةٌ فقط ولا تمنع تعديلاً. */}
      {mode === "schedule" && filterCollege && filterSection && filterTerm ? (
        <TeachingLoadNotice collegeId={filterCollege} sectionId={filterSection} termId={filterTerm} refreshSignal={liveFeedSerial + rows.length} />
      ) : null}
      <ScheduleExperienceLayer experience={experience} />
      {explorerAt ? (
        <BuildingExplorerLazy
          collegeId={Number(filterCollege) || 0} sectionId={Number(filterSection) || 0} termId={Number(filterTerm) || 0}
          rows={rows} courses={courses} focus={explorerAt} phone={phoneReadOnly || isPhoneDevice()} onClose={() => setExplorerAt(null)}
        />
      ) : null}
      {(rowsLoading && !rows.length) || rowsForeign ? (
        <Surface className="sched-skeleton-surface">
          <ScheduleSkeleton viewMode={viewMode} />
        </Surface>
      ) : presentationMode ? (
        <CinemaView />
      ) : viewMode === "pulse" ? (
        <div className="hp-host">
          <HallPulseLazy
            context="workshop"
            collegeId={Number(filterCollege) || 0}
            sectionId={Number(filterSection) || 0}
            termId={Number(filterTerm) || 0}
            rows={rows}
            courses={courses}
            instructorName={pulseInstructorName}
            focus={pulseFocusAtMount(mode, Number(user?.SystemUserId || 0))}
            onFocusDone={pulseFocusDone}
            onOpenFingerprint={filterSection ? openFingerprintAt : undefined}
            canSave={canEditSchedule && !dragBlocked && !phoneReadOnly}
            phone={phoneReadOnly}
            practice={practiceMode}
            onSaveMoves={commitHallPulseMoves}
            onOpenRegistrarCheck={canEditSchedule && !phoneReadOnly ? () => { if (!showMobileReadOnlyGate() && !refuseInPractice()) { setTransferTab("check"); setTransferOpen(true); } } : undefined}
          />
        </div>
      ) : viewMode === "list" ? (
        <>{schedListPane}</>
      ) : viewMode === "rooms" ? (
        <Surface className="rooms-surface" data-guide-target="schedule.rooms.board">
          {(() => {
            /* --- The paper timetable, alive -----------------------------------
               The sheet this program replaces lists rooms as rows and the day
               as columns of hours — the mind of the building itself. Same here:
               room is now a five-day card: the paper's day column becomes five
               living lanes sharing one hour line. A reader can still fold it
               down to one day, but the default finally answers the real room
               question: what happens here across the whole week? */
            const { displayDays, allBuildings, allRooms, byDayRoom, byDayRoomLayout, noRoomByDay, noRoomLayout, roomCounts, hourMarks, span } = roomsMatrix;
            /* Pinning rooms narrows the matrix to the ones being worked on —
               a building's four labs instead of every room in the college. */
            const tracedRooms = moveTraces
              .filter(trace => trace.roomKey !== "|")
              .map(trace => ({
                key: trace.roomKey,
                building: trace.roomBuilding,
                hall: trace.roomHall,
                roomCode: trace.roomBuilding,
                roomHall: trace.roomHall,
                buildingKey: trace.roomBuildingKey,
                hallKey: trace.roomHallKey,
                label: trace.roomLabel,
              }));
            // Keep a room on screen for the seven-second afterglow even if the
            // moved lecture was its last appointment. Without this merge the
            // source row vanished at the exact instant we tried to say
            // «نُقل من هنا», which made room-to-room moves feel less physical
            // than the week view.
            const roomsWithAfterglow = [...new Map(
              [...allRooms, ...tracedRooms].map(room => [room.key, room] as const),
            ).values()].sort(byRoomIdentity);
            const buildingScopedRooms = matrixBuildings.size
              ? roomsWithAfterglow.filter(room => matrixBuildings.has(room.buildingKey))
              : roomsWithAfterglow;
            /* البحث يفهم الحاجة («٤٠ مقعداً الأحد ١٠»): ما فهمه شرطٌ، وما بقي نصٌّ يُطابَق على رمز القاعة.
               قاعةٌ لا تناسب الحاجة تخفت في اللوحة (أو تُطوى بزرٍّ) ولا تُحذف؛ والمجهولُ السعة/النوع يبقى مناسباً موسوماً. */
            const boardNeed = parseRoomQuery(roomFilterQuery);
            const boardNeedOn = Boolean(boardNeed.day || boardNeed.from || boardNeed.minCapacity || boardNeed.lab);
            const rxDays = days.map(day => ({ key: day.key, label: day.label }));
            const rxByKey = new Map<string, RxRoom>(rxModel.rooms.map(item => [item.key, item] as [string, RxRoom]));
            const roomFilterKey = normalizeRoomToken(boardNeedOn ? boardNeed.rest : roomFilterQuery);
            const roomFilterMatches = roomFilterKey
              ? buildingScopedRooms.filter(room =>
                  normalizeRoomToken(`${room.building} ${room.hall} ${room.label}`).includes(roomFilterKey),
                )
              : buildingScopedRooms;
            const unfitKeys = new Set<string>();
            if (boardNeedOn) {
              for (const room of roomFilterMatches) {
                const known = rxByKey.get(room.key);
                if (!known || !roomMatchesNeed(known, rowsOfRoom(known, rxDays), boardNeed).match) unfitKeys.add(room.key);
              }
            }
            const roomPicked = matrixRooms.size
              ? roomFilterMatches.filter(room => matrixRooms.has(room.key))
              : roomFilterMatches;
            const roomList = boardNeedOn && rxHideUnfit ? roomPicked.filter(room => !unfitKeys.has(room.key)) : roomPicked;
            // The rooms board and dense week now literally share the same
            // horizontal clock geometry. There is no second formula to drift:
            // same hour width, same 19:30 terminal expansion, same pixel for
            // every label and vertical guide.
            const ROOM_DAY_LABEL_WIDTH = Math.max(weekStripConfig.labelWidth, 96);
            const ROOM_FIXED_WIDTH = ROOM_DAY_LABEL_WIDTH;
            const ROOM_LANE_HEIGHT = 48;
            const roomOffset = weekStripOffset;
            const timelineWidth = weekStripConfig.timelineWidth;
            const roomsCanvasWidth = ROOM_FIXED_WIDTH + timelineWidth;
            const pct = (minutesAt: number) => (roomOffset(minutesAt) / timelineWidth) * 100;
            const roomSpanPct = (from: number, to: number) => Math.max(0.18, ((roomOffset(to) - roomOffset(from)) / timelineWidth) * 100);
            const trackHeight = (lanes: number) => Math.max(54, 8 + Math.max(1, lanes) * ROOM_LANE_HEIGHT);
            const roomTraceStyle = (trace: { from: number; to: number }): React.CSSProperties => {
              // Use the exact same positioning system as renderTrackCard
              // to ensure the trace is always bound to the original slot geometry.
              return {
                right: `${pct(trace.from)}%`,
                width: `${Math.max(0.18, roomSpanPct(trace.from, trace.to))}%`,
              };
            };
            const layoutFor = (day: DayKey, roomKey: string) => byDayRoomLayout.get(`${day}|${roomKey}`) || { items: [], lanes: 1 };
            const renderTrackCard = (row: FSchedule, sourceDay: DayKey, placement?: { lane: number }) => {
              const course = courseById.get(row.AdCourseId);
              const instructor = instructorById.get(row.AdInstructorId);
              const code = String(course?.CourseCode || "").trim() || "—";
              const title = row.AdCourseName || course?.CourseName || code;
              const who = instructor?.AdInstructorName ? firstLast(instructor.AdInstructorName) : "بدون أستاذ";
              const activeRoomDays = days.filter(day => Boolean((row as any)[day.key]));
              const dayNames = activeRoomDays.map(day => day.label).join(" · ") || "بلا يوم";
              const undoId = recentMoves[row.id];
              const undoEntry = undoId ? undoLog.find(item => item.id === undoId && !item.usedAt) : null;
              const actualFrom = mins(row.fstarttime), actualTo = mins(row.fendtime);
              const cardStyle: React.CSSProperties = {
                ["--hue" as any]: hueFor(code, title, instructor?.AdInstructorName, placeOf(row)),
                right: `${pct(actualFrom)}%`,
                width: `${Math.max(0.18, roomSpanPct(actualFrom, actualTo))}%`,
                ...(placement ? {
                  top: `${4 + placement.lane * ROOM_LANE_HEIGHT}px`,
                  bottom: "auto",
                  height: "56px",
                } : {}),
              };
              // The card is bound to the same drag engine the week uses, so it
              // lifts, floats, is judged and lands with the identical behaviour
              // — not an imitation of it.
              const rowPending = pendingWriteIds.has(row.id);
              const trackGrip = rowPending ? {} : physics.bindEvent(row, sourceDay as any);
              return (
                <article
                  {...trackGrip}
                  key={row.id}
                  data-row-id={row.id}
                  data-guide-description="بطاقة موعد داخل الجدول: اضغطها لقراءة الموعد وتحليله، أو اسحبها إلى يوم أو ساعة أو قاعة أخرى لنقلها بعد فحص التعارض."
                  className={`rooms-card ${xrayClass(row)} ${physicsRelationClass(row)} ${draggingId === row.id ? "ripple-source" : ""} ${justChangedId === row.id ? "just-changed" : ""} ${liveClash.ids.has(row.id) ? "live-clash" : ""} ${outsideClash.notes[row.id] ? "live-clash-outside" : ""} ${physicsActive && physicsOrigin?.id === row.id ? "physics-source-lift" : ""} ${keyMove?.rowId === row.id ? "week-keymove-source" : ""} ${rowPending ? "schedule-row-pending" : ""} ${hueFocusClass(row)}`}
                  style={cardStyle}
                  draggable={!physics.supported && !rowPending && !dragBlocked}
                  onDragStart={(e) => {
                    if (approvalLock) { e.preventDefault(); setPhysicsNotice(approvalLock); return; }
                    e.dataTransfer.setData("text/schedule-id", String(row.id));
                    e.dataTransfer.effectAllowed = "move";
                    beginRipple(row);
                  }}
                  onDragEnd={clearRipple}
                  title={`${title} · ${withVisitingSuffix(instructor?.AdInstructorName || "بدون أستاذ", visitingIds.has(row.AdInstructorId))} · ${dayNames} · ${formatScheduleTimeRange(row.fstarttime, row.fendtime)}`}
                  aria-label={`${title} · ${withVisitingSuffix(instructor?.AdInstructorName || "بدون أستاذ", visitingIds.has(row.AdInstructorId))} · ${dayNames} · ${formatScheduleTimeRange(row.fstarttime, row.fendtime)}${liveClash.ids.has(row.id) ? " · يوجد تعارض" : ""}`}
                  onPointerDown={(e) => {
                    pressOrigin.current = { x: e.clientX, y: e.clientY }; explainApprovalLock();
                    if (rowPending) {
                      e.preventDefault();
                      e.stopPropagation();
                      setPhysicsNotice("هذا الموعد ما زال بانتظار تثبيت نقله السابق. يمكنك سحب بقية المواعيد الآن، ثم العودة إليه بعد اكتمال الحفظ.");
                      return;
                    }
                    trackGrip.onPointerDown?.(e);
                  }}
                  onClick={(e) => {
                    if (rowPending || physics.didDrag() || physicsActive) return;
                    const from = pressOrigin.current;
                    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
                    setRxInfoId(row.id);
                  }}
                  onPointerEnter={(e) => { if (!physicsActive) openPeek(row, e.currentTarget); }}
                  onPointerLeave={() => closePeek(row.id)}
                  onFocus={(e) => openPeek(row, e.currentTarget)}
                  onBlur={() => closePeek(row.id)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { setRxInfoId(row.id); return; }
                    if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); pickUpWithKeyboard(row); }
                  }}
                >
                  <GripVertical data-physics-handle="true" className="rooms-drag-handle" aria-hidden="true" />
                  <div className="rooms-identity-line">
                    <b>{courseLabel(title, 0.82).text}</b>
                    <em dir="ltr">{code}</em>
                  </div>
                  <span className="schedule-instructor-with-badge" title={withVisitingSuffix(instructor?.AdInstructorName || "بدون أستاذ", visitingIds.has(row.AdInstructorId))}>{who}{visitingIds.has(row.AdInstructorId) ? <VisitingBadge compact /> : null}</span>
                  {undoEntry ? (
                    <button
                      type="button"
                      className="week-moved-pill"
                      data-guide-target="schedule.undo"
                      title={`${undoEntry.label} — اضغط للتراجع`}
                      onClick={(e) => { e.stopPropagation(); void runUndoEntry(undoEntry); setRecentMoves(current => { const next = { ...current }; delete next[row.id]; return next; }); }}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <Undo2 aria-hidden="true" />تراجع
                    </button>
                  ) : null}
                </article>
              );
            };
            const trackDrop = (building: string, hall: string, day: DayKey) => async (e: React.DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              const id = Number(e.dataTransfer.getData("text/schedule-id"));
              const row = rows.find(item => item.id === id);
              if (!row) return;
              const track = e.currentTarget.getBoundingClientRect();
              /* RTL: the track starts at its right edge; the drop's share of the
                 width, snapped to the half hour, is the new start. */
              const share = Math.min(1, Math.max(0, (track.right - e.clientX) / track.width));
              const start = timeFromMins(Math.round((gridWindow.start + share * span) / SCHEDULE_SLOT_MINUTES) * SCHEDULE_SLOT_MINUTES);
              await commitRoomMove(row, day, start, building, hall);
            };
            /* ── البصمات: ما يقرؤه رسمُ القاعة ومعالجاتُها، فلا تُعاد قاعةٌ لم يتغيّر منه شيء (RoomsBoard.tsx) ── */
            roomsDropRef.current = trackDrop;
            roomsNowRef.current = { minutes: nowMinutes, start: gridWindow.start, end: gridWindow.end, pct, clock: minutesAt => scheduleClockForDisplay(timeFromMins(minutesAt)) };
            const fieldLive = Boolean(physics.state.target) || !dragFieldIdle || suggestionRank.size > 0 || Object.keys(physicsField).length > 0;
            const slotSigFor = (roomCode: string, roomHall: string, dayKey: DayKey) =>
              fieldLive ? timeSlots.map(slot => physicsSlotClass(dayKey, slot, `${roomCode}|${roomHall}`)).join("\u0001") : "";
            const roomsGlobalSig = [
              objectId(rows), objectId(courseById), objectId(instructorById), objectId(visitingIds), objectId(displayDays), objectId(timeSlots),
              objectId(roomsSlotGeo), objectId(weekStripConfig), objectId(gridWindow), matrixDay, hueBy, physicsActive, physics.supported, dragBlocked,
              String(approvalLock || ""), mode, editor, picking, presentationMode, todayKey,
            ].join("\u0003");
            const roomCardSig = (row: FSchedule) => {
              const course = courseById.get(row.AdCourseId);
              const instructor = instructorById.get(row.AdInstructorId);
              const code = String(course?.CourseCode || "").trim() || "—";
              const title = row.AdCourseName || course?.CourseName || code;
              const undoId = recentMoves[row.id];
              const undoEntry = undoId ? undoLog.find(item => item.id === undoId && !item.usedAt) : null;
              return `${objectId(row)}|${pendingWriteIds.has(row.id) ? 1 : 0}${draggingId === row.id ? 1 : 0}${justChangedId === row.id ? 1 : 0}${liveClash.ids.has(row.id) ? 1 : 0}${outsideClash.notes[row.id] ? 1 : 0}${physicsActive && physicsOrigin?.id === row.id ? 1 : 0}${keyMove?.rowId === row.id ? 1 : 0}|${hueFor(code, title, instructor?.AdInstructorName, placeOf(row))}|${xrayClass(row)}|${physicsRelationClass(row)}|${hueFocusClass(row)}|${undoEntry ? undoEntry.id : ""}`;
            };
            const roomSig = (room: { key: string; building: string; hall: string; label: string; roomCode: string; roomHall: string }) => {
              const parts: string[] = [roomsGlobalSig, room.key, room.building, room.hall, room.label, room.roomCode, room.roomHall, unfitKeys.has(room.key) ? "unfit" : ""];
              for (const day of displayDays) {
                const layout = byDayRoomLayout.get(`${day.key}|${room.key}`);
                parts.push(String(layout ? objectId(layout) : 0), slotSigFor(room.roomCode, room.roomHall, day.key as DayKey));
                if (layout) for (const item of layout.items) parts.push(roomCardSig(item.row));
              }
              for (const trace of moveTraces) if (trace.roomKey === room.key) parts.push(`${trace.key}:${trace.dayKey}:${trace.from}:${trace.to}:${trace.label}`);
              if (paint?.trackKey?.startsWith(`${room.key}|`)) parts.push(`${paint.trackKey}:${paint.from}:${paint.to}`);
              return parts.join("\u0002");
            };
            /* ── مستكشف القاعات: المباني والقاعات في قائمتين، وأسبوعُ القاعة يُرسَم بجدول اللوحة نفسه عند فتحه ── */
            const rxRooms: RxRoom[] = [
              ...rxModel.rooms,
              ...tracedRooms
                .filter(trace => !rxModel.rooms.some(item => item.key === trace.key))
                .map(trace => ({ key: trace.key, buildingKey: trace.buildingKey, label: displayRoomBadge(trace), building: trace.building, perDay: days.map(() => []), occupancy: 0, lectures: 0 })),
            ];
            const rxRow = rxInfoId != null ? rows.find(item => item.id === rxInfoId) : undefined;
            const rxInfoNode = rxRow ? (() => {
              const course = courseById.get(rxRow.AdCourseId);
              const instructor = instructorById.get(rxRow.AdInstructorId);
              const code = String(course?.CourseCode || "").trim() || "—";
              const title = rxRow.AdCourseName || course?.CourseName || code;
              const rowDays = days.filter(day => Boolean((rxRow as any)[day.key]));
              const here = roomIdentity(rxRow.AdRoomCode, rxRow.AdRoomHall);
              const undoId = recentMoves[rxRow.id];
              const undoEntry = undoId ? undoLog.find(item => item.id === undoId && !item.usedAt) : null;
              const sourceDay = (rowDays[0]?.key || days[0].key) as DayKey;
              return (
                <RoomsInfoBar
                  title={title}
                  code={code}
                  who={withVisitingSuffix(instructor?.AdInstructorName || "بدون أستاذ", visitingIds.has(rxRow.AdInstructorId))}
                  when={`${rowDays.map(day => day.label).join(" · ") || "بلا يوم"} ${formatScheduleTimeRange(rxRow.fstarttime, rxRow.fendtime)}`}
                  place={here.label ? `القاعة ${here.label}` : "بلا قاعة"}
                  canMove={!phoneReadOnly && !dragBlocked && Boolean(rxRow.fstarttime)}
                  undo={undoEntry ? { label: `${undoEntry.label} — اضغط للتراجع`, run: () => { void runUndoEntry(undoEntry); setRecentMoves(current => { const next = { ...current }; delete next[rxRow.id]; return next; }); } } : null}
                  onDetails={() => { void openContext(rxRow); }}
                  onClose={() => setRxInfoId(null)}
                  moveOptions={() => rxRooms
                    .filter(item => !here.buildingKey || item.buildingKey === here.buildingKey)
                    .map(item => {
                      const known = roomsWithAfterglow.find(room => room.key === item.key);
                      const cell = whyNotCell({
                        subject: rxRow, days, slots: timeSlots, gridEnd: gridWindow.end, mins,
                        buildCandidate: (source, target) => buildPhysicsTargetCandidate(source, { ...(target as any), label: "", room: { code: known?.roomCode || "", hall: known?.roomHall || "" } }),
                        blockers: localPhysicsBlockers as any,
                      }, sourceDay, rxRow.fstarttime);
                      /* تبديلُ القاعة لا يغيّر انشغالَ الأستاذ: تعارضُه إن وُجد قائمٌ قبل النقل وبعده، فلا يمنع هذه القائمة (ويظهر في تأكيد النقل نفسه). */
                      const hard = cell.reasons.find(reason => WHY_META[reason.kind].hard && reason.kind !== "instructor");
                      return { key: item.key, label: item.label, current: item.key === here.key, free: !hard, reason: hard ? WHY_META[hard.kind].label : "" };
                    })}
                  onMove={async (key) => {
                    const target = roomsWithAfterglow.find(room => room.key === key);
                    if (!target) return;
                    await commitRoomMove(rxRow, sourceDay, rxRow.fstarttime, target.roomCode, target.roomHall);
                    await new Promise(resolve => window.setTimeout(resolve, 80));
                    const moved = liveCmd.current.rows.find(item => item.id === rxRow.id);
                    if (moved && roomIdentity(moved.AdRoomCode, moved.AdRoomHall).key === key) setRxGoto({ key, n: Date.now() });
                  }}
                />
              );
            })() : null;
            const boardTools = (hueLegend.length > 1 || scheduledVisitingIds.size ? (
                  <div className="week-legend rooms-legend" role="group" aria-label="مفتاح ألوان المباني والقاعات">
                    <div className="week-legend-basis" role="group" aria-label="معنى اللون">
                      {([
                        { key: "course", label: "المقررات" },
                        { key: "instructor", label: "الأساتذة" },
                        { key: "room", label: "المباني والقاعات" },
                      ] as const).map(basis => (
                        <button
                          key={basis.key}
                          type="button"
                          data-guide-ignore="تغيير أساس ألوان المباني والقاعات عرض بصري فقط"
                          className={hueBy === basis.key ? "is-on" : ""}
                          aria-pressed={hueBy === basis.key}
                          onClick={() => changeHueBasis(basis.key)}
                          title={`لوّن المباني والقاعات حسب ${basis.label}`}
                        >
                          {basis.label}
                        </button>
                      ))}
                      <b className="num">
                        {legendQuery
                          ? `${legendShown.length.toLocaleString("ar-KW-u-nu-latn")}/${hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}`
                          : hueLegend.length.toLocaleString("ar-KW-u-nu-latn")}
                      </b>
                    </div>
                    {visitingFilterButton()}
                    {legendSearchable ? (
                      <span className="week-legend-search">
                        <Search aria-hidden="true" />
                        <input
                          type="search"
                          value={legendQuery}
                          onChange={e => setLegendQuery(e.target.value)}
                          placeholder={hueBy === "course" ? "ابحث عن مقرر…" : hueBy === "room" ? "ابحث عن قاعة…" : "ابحث عن أستاذ…"}
                          aria-label="تصفية مفتاح الألوان"
                        />
                      </span>
                    ) : null}
                    <ScheduleLegendScroller memoryKey={`${viewMode}:${hueBy}`} onWheel={horizontalWheel} label="استخدم السهمين أو عجلة الماوس للتنقل يميناً ويساراً">
                      {legendShown.length === 0 ? <span className="week-legend-none">لا مطابقة</span> : null}
                      {legendShown.map(item => {
                        const folded = hueHidden.has(item.key);
                        return (
                          <span className={`week-legend-item ${folded ? "is-folded" : ""}`} key={item.key} style={{ ["--hue" as any]: item.hue }}>
                            <button
                              type="button"
                              data-guide-ignore="تصفية بصرية لمفتاح ألوان المباني والقاعات"
                              className={`week-legend-chip ${hueFocus.has(item.key) ? "is-on" : ""}`}
                              aria-pressed={hueFocus.has(item.key)}
                              disabled={folded}
                        title={`${legendText(item)} — ${countOf(item.count, AR.appointment)} · اضغط لتصفية المباني والقاعات عليه؛ اختيار غيره يمسح هذا الفلتر`}
                              onClick={() => toggleHueFocus(item.key)}
                            >
                              <i aria-hidden="true" /><span>{item.label}{item.visiting ? <VisitingBadge compact /> : null}</span><em className="num">{item.count.toLocaleString("ar-KW-u-nu-latn")}</em>
                              {needMark(item.key)}
                            </button>
                            <button
                              type="button"
                              data-guide-ignore="إخفاء عنصر من مفتاح الألوان مؤقتاً عرض بصري فقط"
                              className="week-legend-eye"
                              aria-pressed={folded}
                              aria-label={folded ? `إظهار ${legendText(item)}` : `إخفاء ${legendText(item)} من المباني والقاعات`}
                              title={folded ? `إظهار ${legendText(item)}` : `إخفاء ${legendText(item)} مؤقتاً — لا يُحذف شيء`}
                              onClick={() => toggleHueHidden(item.key)}
                            >
                              {folded ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                            </button>
                          </span>
                        );
                      })}
                    </ScheduleLegendScroller>
                    {hueHidden.size ? (
                      <button type="button" className="week-legend-clear is-folded-clear" onClick={() => setHueHidden(new Set())}>
                        <EyeOff aria-hidden="true" />أعد المطوي <b className="num">{hueHidden.size.toLocaleString("ar-KW-u-nu-latn")}</b>
                      </button>
                    ) : null}
                    {hueFocus.size ? (
                      <button type="button" className="week-legend-clear" data-guide-ignore="مسح المرشح البصري لمفتاح الألوان فقط" onClick={() => setHueFocus(new Set())}>
                        <X aria-hidden="true" />عرض الكل
                      </button>
                    ) : null}
                  </div>
                ) : null);
            const boardDragNote = (physicsActive && dragComparison ? (
                    <div className="rooms-drag-compare" aria-live="polite">
                      <GripVertical aria-hidden="true" />
                      <span><b dir="ltr">{dragComparison.before}</b><ChevronLeft aria-hidden="true" /><b dir="ltr">{dragComparison.after}</b></span>
                      <em dir="ltr">{dragComparison.place}</em>
                    </div>
                  ) : null);
            const boardWeek = ((weekKeys, includeNone) => {
                    const weekRooms = weekKeys.map(key => roomsWithAfterglow.find(room => room.key === key)).filter(Boolean) as typeof roomsWithAfterglow;
                    return (
                <>
                <div
                  ref={roomsRulerScrollRef}
                  className="rooms-ruler-scroll"
                  onPointerDown={(e) => claimScroller(e.currentTarget)}
                  onTouchStart={(e) => claimScroller(e.currentTarget)}
                  onWheel={(e) => claimScroller(e.currentTarget)}
                  onScroll={(e) => syncRoomsScroll("ruler", e.currentTarget.scrollLeft, e.currentTarget)}
                  aria-label="شريط ساعات القاعات"
                >
                  <div
                    className={`rooms-scale ${matrixDay === "week" ? "rooms-scale-week" : ""}`}
                    style={{
                      ["--rooms-canvas-width" as any]: `${roomsCanvasWidth}px`,
                      ["--rooms-day-label" as any]: `${ROOM_DAY_LABEL_WIDTH}px`,
                      ["--rooms-fixed-label" as any]: `${ROOM_FIXED_WIDTH}px`,
                    }}
                    aria-hidden="true"
                  >
                    <small className="rooms-scale-identity">
                      <span className="schedule-ruler-day-title">{matrixDay === "week" ? "اليوم" : ""}</span>
                    </small>
                    <div style={{ width: `${timelineWidth}px` }}>
                      {timeSlots.map(slot => (
                        <i
                          key={`rooms-scale-line-${slot}`}
                          className={`rooms-scale-line schedule-time-line ${mins(slot) % 60 === 0 ? "major rooms-scale-line-major" : "half rooms-scale-line-half"} ${slot === SCHEDULE_DAY_END_TIME ? "terminal rooms-scale-line-terminal" : ""}`}
                          style={{ insetInlineStart: `${roomOffset(mins(slot))}px` }}
                        />
                      ))}
                      {hourMarks.filter(mark => mark !== gridWindow.end).map(mark => (
                        <span
                          className={`schedule-time-label ${mark === gridWindow.start ? "schedule-time-label-start" : ""}`}
                          key={mark}
                          style={{ right: `${roomOffset(mark)}px` }}
                          dir="ltr"
                        >
                          {scheduleClockForDisplay(timeFromMins(mark))}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  ref={roomsMainScrollRef}
                  className="rooms-main-scroll"
                  onPointerDown={(e) => claimScroller(e.currentTarget)}
                  onTouchStart={(e) => claimScroller(e.currentTarget)}
                  onWheel={(e) => claimScroller(e.currentTarget)}
                  onScroll={(e) => syncRoomsScroll("main", e.currentTarget.scrollLeft, e.currentTarget)}
                >
                  <div
                    className="rooms-rows"
                    style={{
                      ["--rooms-canvas-width" as any]: `${roomsCanvasWidth}px`,
                      ["--rooms-day-label" as any]: `${ROOM_DAY_LABEL_WIDTH}px`,
                      ["--rooms-fixed-label" as any]: `${ROOM_FIXED_WIDTH}px`,
                    }}
                  >
                  {weekRooms.map(room => (
                    <RoomsRoomBoundary key={room.key} sig={roomSig(room)} draw={() => (
                    <section className={`rooms-week-room ${unfitKeys.has(room.key) ? "is-unfit" : ""}`} aria-label={`القاعة ${room.label}${unfitKeys.has(room.key) ? " — لا تناسب الحاجة" : ""}`} title={room.label}>
                      <div className="rooms-week-days">
                        {displayDays.map((day, dayIndex) => {
                          const roomLayout = layoutFor(day.key as DayKey, room.key);
                          const roomTrackHeight = trackHeight(roomLayout.lanes);
                          return (
                            <div className="rooms-row" key={`${room.key}|${day.key}`} style={{ minHeight: roomTrackHeight }}>
                              <small
                                className={`rooms-day-label ${dayIndex === 0 ? "has-room-identity" : ""}`}
                                title={dayIndex === 0 ? `مبنى ${room.building || "—"} · قاعة ${room.hall || room.label || "—"} · ${day.label}` : day.label}
                              >
                                {dayIndex === 0 ? (
                                  <span className="rooms-room-identity-compact" aria-label={`مبنى ${room.building || "—"}، قاعة ${room.hall || room.label || "—"}`}>
                                    <Building2 aria-hidden="true" />
                                    <b dir="ltr">{room.building || "—"}</b>
                                    <i aria-hidden="true">›</i>
                                    <strong dir="ltr">{room.hall || room.label || "—"}</strong>
                                  </span>
                                ) : null}
                                <span className="rooms-day-name">{day.label}</span>
                              </small>
                              <div
                                className="rooms-track"
                                style={{ height: roomTrackHeight }}
                                data-physics-day-column="true"
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => roomsDropRef.current(room.roomCode, room.roomHall, day.key as DayKey)(e)}
                              >
                                <RoomsTrackGrid
                                  geo={roomsSlotGeo}
                                  day={day.key}
                                  dayLabel={day.label}
                                  placeLabel={room.label}
                                  roomCode={room.roomCode}
                                  roomHall={room.roomHall}
                                  roomAttr={`${room.roomCode}|${room.roomHall}`}
                                  trackKey={`${room.key}|${day.key}`}
                                  slotClassSig={slotSigFor(room.roomCode, room.roomHall, day.key as DayKey)}
                                  handlers={roomsSlotHandlers}
                                />
                                {moveTraces
                                  .filter(trace => trace.dayKey === day.key && trace.roomKey === room.key)
                                  .map(trace => (
                                    <div
                                      key={`room-trace-${trace.key}`}
                                      className="week-move-trace rooms-move-trace"
                                      style={roomTraceStyle(trace)}
                                      aria-hidden="true"
                                      title={`${trace.label} · نُقل من هنا`}
                                    >
                                      <span><CornerUpRight aria-hidden="true" />نُقل من هنا</span>
                                    </div>
                                  ))}
                                {paint?.trackKey === `${room.key}|${day.key}` ? (
                                  <div className="rooms-paint" style={{ right: `${pct(mins(paint.from))}%`, width: `${Math.max(roomSpanPct(mins(paint.from), mins(paint.to)), roomSpanPct(mins(paint.from), mins(paint.from) + SCHEDULE_SLOT_MINUTES))}%` }} aria-hidden="true">
                                    <b dir="ltr">{formatScheduleTimeRange(paint.from, paint.to)}</b><span>موعد جديد</span>
                                  </div>
                                ) : null}
                                {todayKey === day.key ? <RoomsNowLine source={roomsNowRef} stamp={`${gridWindow.start}|${gridWindow.end}|${weekStripConfig.timelineWidth}`} /> : null}
                                {roomLayout.items.map(({ row, lane }) => renderTrackCard(row, day.key as DayKey, { lane }))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                    )} />
                  ))}
                  {includeNone && displayDays.some(day => (noRoomByDay.get(day.key as DayKey) || []).length || moveTraces.some(trace => trace.roomKey === "|" && trace.dayKey === day.key)) ? (
                    <section className="rooms-week-room rooms-row-none" aria-label="بلا قاعة" title="بلا قاعة">
                      <div className="rooms-week-days">
                        {displayDays.map(day => {
                          const homelessLayout = noRoomLayout.get(day.key as DayKey) || { items: [], lanes: 1 };
                          const homelessTrackHeight = trackHeight(homelessLayout.lanes);
                          return (
                          <div className="rooms-row" key={`none|${day.key}`} style={{ minHeight: homelessTrackHeight }}>
                            <small className="rooms-day-label">{day.label}</small>
                            <div className="rooms-track" style={{ height: homelessTrackHeight }} data-physics-day-column="true" onDragOver={(e) => e.preventDefault()} onDrop={(e) => roomsDropRef.current("", "", day.key as DayKey)(e)}>
                              <RoomsTrackGrid
                                geo={roomsSlotGeo}
                                day={day.key}
                                dayLabel={day.label}
                                placeLabel="بلا قاعة"
                                roomCode=""
                                roomHall=""
                                roomAttr="|"
                                trackKey={`none|${day.key}`}
                                slotClassSig={slotSigFor("", "", day.key as DayKey)}
                                handlers={roomsSlotHandlers}
                              />
                              {moveTraces
                                .filter(trace => trace.dayKey === day.key && trace.roomKey === "|")
                                .map(trace => (
                                  <div
                                    key={`room-trace-${trace.key}`}
                                    className="week-move-trace rooms-move-trace"
                                    style={roomTraceStyle(trace)}
                                    aria-hidden="true"
                                    title={`${trace.label} · نُقل من هنا`}
                                  >
                                    <span><CornerUpRight aria-hidden="true" />نُقل من هنا</span>
                                  </div>
                                ))}
                              {paint?.trackKey === `none|${day.key}` ? <div className="rooms-paint" style={{ right: `${pct(mins(paint.from))}%`, width: `${Math.max(roomSpanPct(mins(paint.from), mins(paint.to)), roomSpanPct(mins(paint.from), mins(paint.from) + SCHEDULE_SLOT_MINUTES))}%` }} aria-hidden="true"><b dir="ltr">{formatScheduleTimeRange(paint.from, paint.to)}</b><span>موعد جديد</span></div> : null}
                              {homelessLayout.items.map(({ row, lane }) => renderTrackCard(row, day.key as DayKey, { lane }))}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}
                  </div>
                </div>
                </>
                    );
                  });
            const boardHint = !focusMode && !phoneReadOnly ? "اسحب لتنقل · اضغط فراغاً لتضيف · Tab ثم مسافة للأسهم · تراجعٌ بعد كل نقل" : "";
            /* الكمبيوتر: اللوحة التي ترى فيها كل قاعات المبنى معاً مقابل الأوقات. الهاتف (للقراءة): قاعةٌ واحدة في المستكشف. */
            if (!phoneReadOnly) {
              const rxBuildingBy = new Map<string, RxBuilding>(rxModel.buildings.map(item => [item.key, item] as [string, RxBuilding]));
              const fitCount = boardNeedOn ? roomFilterMatches.filter(room => !unfitKeys.has(room.key)).length : null;
              return (
                <>
                  <div className="rooms-head">
                    <Segmented
                      value={matrixDay}
                      instant
                      options={[{ value: "week", label: "الأسبوع كامل" }, ...days.map(day => ({ value: day.key, label: day.label }))]}
                      onChange={(value) => setMatrixDay(value as DayKey | "week")}
                    />
                    {boardDragNote}
                  </div>
                  {boardHint ? (
                    <div className={`week-note rooms-note ${physicsActive ? "gravity-note-active" : ""}`}>
                      <GripVertical aria-hidden="true" />
                      <span aria-live="polite">{boardHint}</span>
                    </div>
                  ) : null}
                  <RoomsBoardBar
                    buildings={allBuildings.map(building => ({ key: building.key, label: building.label, occupancy: rxBuildingBy.get(building.key)?.occupancy ?? 0, roomCount: rxBuildingBy.get(building.key)?.roomCount ?? 0 }))}
                    chosenBuildings={matrixBuildings}
                    onBuilding={(key) => setMatrixBuildings(current => {
                      if (key == null) return new Set();
                      const next = new Set(current);
                      if (next.has(key)) next.delete(key); else next.add(key);
                      return next;
                    })}
                    rooms={roomFilterMatches.map(room => ({ key: room.key, label: displayRoomBadge(room), fits: !unfitKeys.has(room.key) }))}
                    chosenRooms={matrixRooms}
                    onRoom={(key) => setMatrixRooms(current => {
                      if (key == null) return new Set();
                      const next = new Set(current);
                      if (next.has(key)) next.delete(key); else next.add(key);
                      return next;
                    })}
                    query={roomFilterQuery}
                    onQuery={setRoomFilterQuery}
                    needText={boardNeedOn ? needLabel(boardNeed, rxDays) : ""}
                    fitCount={fitCount}
                    hideUnfit={rxHideUnfit}
                    onHideUnfit={setRxHideUnfit}
                    readOnly={phoneReadOnly}
                  />
                  {boardTools}
                  {roomList.length === 0 ? <p className="rooms-filter-empty">لا توجد قاعة مطابقة.</p> : null}
                  {boardWeek(roomList.map(room => room.key), true)}
                  {rxInfoNode}
                </>
              );
            }
            return (
              <>
                <RoomsExplorer
                  buildings={rxModel.buildings}
                  rooms={rxRooms}
                  days={days.map(day => ({ key: day.key, label: day.label }))}
                  windowStart={gridWindow.start}
                  windowEnd={gridWindow.end}
                  noRoomCount={rxModel.noRoomCount}
                  readOnly={phoneReadOnly}
                  goto={rxGoto}
                  hint={!focusMode && !phoneReadOnly ? "اسحب لتنقل · اضغط فراغاً لتضيف · Tab ثم مسافة للأسهم · تراجعٌ بعد كل نقل" : ""}
                  info={rxInfoNode}
                  onNavigate={() => setRxInfoId(null)}
                  onCreate={(room, dayIndex, from) => {
                    const known = roomsWithAfterglow.find(item => item.key === room.key);
                    openCreate({ day: days[dayIndex].key as DayKey, start: timeFromMins(from), roomCode: known?.roomCode || "", roomHall: known?.roomHall || "" });
                  }}
                  dragNote={boardDragNote}
                  tools={boardTools}
                  renderWeek={boardWeek}
                />
              </>
            );
          })()}
        </Surface>
      ) : (
        <>{schedWeekPane}</>
      )}
      {/* Shared interaction overlays live outside the individual view branches.
          Rooms and week now open the same Quick Create card, the same peek and
          the same physics overlay immediately in the view where the gesture
          happened; no state is left waiting for a later switch to week. */}
      <WeekPeekLayer
        ref={peekRef}
        describe={(row) => ({
          title: row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "مقرر",
          who: withVisitingSuffix(instructorById.get(row.AdInstructorId)?.AdInstructorName || "بدون أستاذ", visitingIds.has(row.AdInstructorId)),
          code: courseById.get(row.AdCourseId)?.CourseCode || "—",
          section: String(row.SCode || "—"),
          days: arabicDays(row),
          from: row.fstarttime,
          to: row.fendtime,
          room: [row.AdRoomCode, row.AdRoomHall].filter(Boolean).join("/"),
          hue: hueFor(
            courseById.get(row.AdCourseId)?.CourseCode || row.AdCourseName || "—",
            row.AdCourseName || courseById.get(row.AdCourseId)?.CourseName || "",
            instructorById.get(row.AdInstructorId)?.AdInstructorName,
            placeOf(row),
          ),
        })}
      />
      {quick ? (
        <QuickCreatePopover
          seed={quick}
          courses={quickCourses}
          instructors={instructors}
          collegeId={quickScope().collegeId}
          sectionId={quickScope().sectionId}
          termId={quickScope().termId}
          durationForDay={(day) => expectedDurationForDay({
            AdCollegeId: filterCollege, AdSectionId: filterSection, AdTermId: filterTerm,
          }, day)}
          conflictOf={quickConflict}
          sameSlot={{ rows, courseOf: (id: number) => courseById.get(id), instructorName: (id: number) => instructorById.get(id)?.AdInstructorName || "", dayWindow: sections.find(section => Number(section.AdSectionId) === Number(quickScope().sectionId)) }}
          nextSectionCode={(courseId) => nextSectionCode(courseId, Number(filterTerm) || 0)}
          departmentIds={departmentInstructorIds}
          visitingIds={visitingIds}
          visitingRosterIds={pickerVisitingRosterIds}
          miniWeek={{ rows, courses: courseById, window: miniWeekWindow, userId: Number(user?.SystemUserId || 0), nisabOf: (id: number) => loadNisabOf(instructorById.get(id)).nisab, overtimeOf: (id: number) => loadNisabOf(instructorById.get(id)).overtime, limitedOf: (id: number) => loadNisabOf(instructorById.get(id)).limited, nameOf: (id: number) => instructorById.get(id)?.AdInstructorName || "", isPlaceholder: isFacultyPlaceholderId }}
          saving={saving}
          error={quickError}
          onCancel={() => { setQuick(null); setQuickError(null); }}
          onExpand={expandQuick}
          onCreate={createQuick}
          meter={quickMeter.current}
          replaceBusy={replaceBusy}
          onSwapRooms={applyRoomSwapMove}
          swapBusy={roomSwapBusy}
          onReplaceable={(section, action, appointment) => void placeholderAction(section, action, { appointment: appointment as Partial<FSchedule>, done: () => { setQuick(null); setQuickError(null); } })}
        />
      ) : null}
      <SchedulePhysicsLayer
        state={physics.state}
        overlayRef={physics.overlayRef}
        course={physics.state.row ? courseById.get(physics.state.row.AdCourseId) : undefined}
        instructor={physics.state.row ? instructorById.get(physics.state.row.AdInstructorId) : undefined}
        instructorVisiting={Boolean(physics.state.row && visitingIds.has(Number(physics.state.row.AdInstructorId)))}
        isPowerAdmin={isPowerAdmin}
        variant={viewMode === "rooms" ? "rooms" : viewMode === "list" ? "list" : "week"}
      />
      {/*
        The dock.

        The toolbar sits at the top of a page that scrolls, and the week is
        taller than any window — so by the time a reader is looking at Thursday
        afternoon, every control that could act on it is a scroll away. The four
        things a hand reaches for constantly (change the view, find a name, jump
        to today, add an appointment) therefore ride with the reader instead,
        near the thumb on a phone and out of the way of the grid on a desk.

        It adds no power of its own: every button here is the same call the
        toolbar already makes, so nothing new can be done from it and nothing
        can drift out of step. It stands down for the cinema view, which is a
        room the audience is not meant to be steering.
      */}
      {!dockSuppressed ? (
        <nav className={`schedule-dock no-print${dockTucked ? " is-tucked" : ""}`} aria-label="أدوات الجدول السريعة">
          <div className="dock-views" role="group" aria-label="طريقة العرض">
            <button
              type="button" className={viewMode === "list" ? "on" : ""} aria-pressed={viewMode === "list"}
              onClick={() => changeView("list")} title="عرض القائمة" aria-label="عرض القائمة"
            ><LayoutList aria-hidden="true" /></button>
            {!phoneReadOnly ? (<>
              <button
                type="button" className={viewMode === "week" ? "on" : ""} aria-pressed={viewMode === "week"}
                onClick={() => changeView("week")} title="عرض الأسبوع" aria-label="عرض الأسبوع"
              ><CalendarDays aria-hidden="true" /></button>
              <button
                type="button" className={viewMode === "rooms" ? "on" : ""} aria-pressed={viewMode === "rooms"}
                onClick={() => changeView("rooms")} title="عرض المباني والقاعات" aria-label="عرض المباني والقاعات"
              ><MapPin aria-hidden="true" /></button>
            </>) : null}
            <button
              type="button" className={viewMode === "pulse" ? "on" : ""} aria-pressed={viewMode === "pulse"}
              onClick={() => changeView("pulse")} title="نبض القاعات (مجسّم)" aria-label="نبض القاعات (مجسّم)"
              data-guide-ignore="يفتح نبض القاعات"
            ><Box aria-hidden="true" /></button>
          </div>
          <span className="dock-split" aria-hidden="true" />
          <button
            type="button"
            className={`dock-act ${quickSearch ? "on" : ""}`}
            onClick={() => {
              searchRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
              searchRef.current?.focus();
            }}
            title="بحث سريع في المواعيد"
            aria-label="بحث سريع في المواعيد"
          ><Search aria-hidden="true" /></button>
          {!phoneReadOnly ? (
            <button
              type="button"
              className={`dock-act ${focusMode ? "on" : ""}`}
              aria-pressed={focusMode}
              data-guide-target="schedule.tool.focus"
              onClick={() => {
                physics.cancel();
                setFocusMode(current => !current);
                setPresentationMode(false);
              }}
              title={focusMode ? "إنهاء التركيز" : "التركيز"}
              aria-label={focusMode ? "إنهاء وضع التركيز" : "تفعيل وضع التركيز"}
            ><Focus aria-hidden="true" /></button>
          ) : null}
          <button
            type="button"
            className="dock-add"
            onClick={() => openCreate()}
            disabled={Boolean(approvalLock)}
            title={approvalLock || "إضافة موعد جديد"}
            data-guide-ignore="فتح محرّر إضافة موعد — يُعطَّل بسببٍ مكتوب حين يكون الجدول عند التسجيل، والحفظ داخله مسجّل"
          ><Plus aria-hidden="true" /><span>موعد</span></button>
        </nav>
      ) : null}
      {/* The keyboard move's only voice: a polite live region, and a single
          quiet strip while a lecture is held. Nothing permanent is added to the
          screen for a mode that is not running. */}
      <span className="sr-only" role="status" aria-live="polite">{keyMoveSay}</span>
      {keyMove && keyMoveRow ? (
        <div className={`keymove-bar no-print tier-${keyMoveReading?.tier || "fair"}`} role="status">
          <strong>{keyMoveRow.AdCourseName || courseById.get(keyMoveRow.AdCourseId)?.CourseName || "الموعد"}</strong>
          <span dir="ltr">{days.find(d => d.key === keyMove.day)?.label} · {scheduleClockForDisplay(keyMove.start)}</span>
          <em>{keyMoveReading?.why || ""}</em>
          <span className="keymove-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> تحريك · <kbd>Enter</kbd> تنفيذ · <kbd>Esc</kbd> إلغاء</span>
        </div>
      ) : null}
      {/*
        Two versions, one decision, no default.

        Overwriting silently is what this exists to prevent, so the sheet never
        picks for the reader: it shows the row as it now stands in the database
        beside what they were about to write, and offers to keep theirs (which
        re-sends on top of the current revision) or to take the newer one.
      */}
      {/* The chain, whole, before anything is written. */}
      {repair ? (
        <div className="views-dialog-backdrop no-print" onMouseDown={event => { if (event.target === event.currentTarget) setRepair(null); }}>
          <div ref={trapFocusRef} className="views-dialog repair-sheet" role="dialog" aria-modal="true" aria-label="سلسلة إصلاح مقترحة">
            <header>
              <strong>{repairReason || "سلسلة إصلاح مقترحة"}</strong>
              <button type="button" onClick={() => setRepair(null)} aria-label="إغلاق"><X aria-hidden="true" /></button>
            </header>
            <div className="repair-cost">
              <span><b>{repair.moves.length.toLocaleString("ar-KW-u-nu-latn")}</b> {nounFor(repair.moves.length, AR.move)}</span>
              <span><b className="visual-metric-flow"><span>{repair.before.toLocaleString("ar-KW-u-nu-latn")}</span><ChevronLeft aria-hidden="true" /><span>{repair.after.toLocaleString("ar-KW-u-nu-latn")}</span></b> {nounFor(repair.after, AR.clash)}</span>
              <span><b>{repair.instructorsAffected.toLocaleString("ar-KW-u-nu-latn")}</b> {nounFor(repair.instructorsAffected, AR.instructor)} {nounFor(repair.instructorsAffected, AR.affectedHumanAdj)}</span>
              <span><b>{repair.roomsAffected.toLocaleString("ar-KW-u-nu-latn")}</b> {nounFor(repair.roomsAffected, AR.room)}</span>
            </div>
            <ol className="repair-steps">
              {repair.moves.map((move, index) => (
                <li key={move.id}>
                  <span className="repair-index">{index + 1}</span>
                  <div>
                    <strong>{move.before.AdCourseName || courseById.get(move.before.AdCourseId)?.CourseName || `موعد ${move.id}`}<CourseTags courseId={move.before.AdCourseId} /></strong>
                    <em>{move.because}</em>
                    <span className="repair-line">
                      <bdi>{arabicDays(move.before) || "بلا يوم"} · {formatScheduleTimeRange(move.before.fstarttime, move.before.fendtime)}</bdi>
                      <ChevronLeft className="visual-inline-arrow" aria-hidden="true" />
                      <bdi>{move.days.map(key => days.find(d => d.key === key)?.label).join(" ")} · {formatScheduleTimeRange(move.start, move.end)} · {move.roomCode}/{move.roomHall}</bdi>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="repair-note">لن يُكتب شيء حتى تضغط التنفيذ، وتُنفَّذ السلسلة كاملة أو لا تُنفَّذ.</p>
            <footer>
              <button type="button" className="views-dialog-cancel" onClick={() => setRepair(null)}>تجاهل</button>
              <button type="button" className="views-dialog-save" disabled={saving} onClick={() => void applyRepair()}>
                {saving ? "أنفّذ…" : "نفّذ السلسلة"}
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {driftSheet}
      {inboxTray}
      {clash ? (
        <div className="views-dialog-backdrop no-print" onMouseDown={event => { if (event.target === event.currentTarget) setClash(null); }}>
          <div ref={trapFocusRef} className="views-dialog clash-sheet" role="dialog" aria-modal="true" aria-label="تغيّر هذا الموعد أثناء عملك">
            <header>
              <strong>تغيّر هذا الموعد أثناء عملك</strong>
              <button type="button" onClick={() => setClash(null)} aria-label="إغلاق"><X aria-hidden="true" /></button>
            </header>
            <p className="clash-note">
              حفظ زميل تعديلاً على هذا الموعد بعد أن فتحته. لم يُكتب شيء فوق عمله — اختر ما يبقى.
            </p>
            <div className="clash-sides">
              <section>
                <span>النسخة الحالية في الجدول</span>
                <strong>{clash.current.AdCourseName || courseById.get(clash.current.AdCourseId)?.CourseName || "الموعد"}</strong>
                <em>{arabicDays(clash.current) || "بلا أيام"}</em>
                <b dir="ltr">{formatScheduleTimeRange(clash.current.fstarttime, clash.current.fendtime)}</b>
                <i dir="ltr">{[clash.current.AdRoomCode, clash.current.AdRoomHall].filter(Boolean).join("/") || "—"}</i>
              </section>
              {clash.yours ? (
                <section className="clash-yours">
                  <span>نسختك</span>
                  <strong>{courseById.get(clash.yours.AdCourseId)?.CourseName || "الموعد"}</strong>
                  <em>{arabicDays(clash.yours) || "بلا أيام"}</em>
                  <b dir="ltr">{formatScheduleTimeRange(clash.yours.fstarttime, clash.yours.fendtime)}</b>
                  <i dir="ltr">{[clash.yours.AdRoomCode, clash.yours.AdRoomHall].filter(Boolean).join("/") || "—"}</i>
                </section>
              ) : null}
            </div>
            <footer>
              <button
                type="button"
                className="views-dialog-cancel"
                onClick={() => {
                  // Take the newer one: put it on the board and open it, so the
                  // reader sees what they are now editing.
                  setRows(current => current.map(row => (row.id === clash.current.id ? clash.current : row)));
                  setClash(null);
                  openEdit(clash.current);
                }}
              >
                خذ النسخة الأحدث
              </button>
              {clash.yours ? (
                <button
                  type="button"
                  className="views-dialog-save"
                  onClick={() => {
                    // Keep mine: the form re-opens on top of the current
                    // revision, so the next save is a deliberate overwrite.
                    setRows(current => current.map(row => (row.id === clash.current.id ? clash.current : row)));
                    setClash(null);
                    setForm(prev => ({ ...prev, ...clash.yours, rev: clash.current.rev } as any));
                    setMessage("أُبقيت نسختك — راجعها ثم احفظ مرة أخرى.");
                  }}
                >
                  أبقِ نسختي
                </button>
              ) : null}
            </footer>
          </div>
        </div>
      ) : null}
      {paletteOpen ? (
        <CommandPalette
          commands={commands}
          dynamic={oneLineCommands}
          placeholder={oneLineOffered ? "اكتب أمراً أو موعداً… مثل: 503 نورة ن ر 8" : undefined}
          onClose={() => setPaletteOpen(false)}
        />
      ) : null}
      {viewDialog ? (
        <SaveViewDialog
          title={viewDialog.mode === "rename" ? "إعادة تسمية العرض" : "حفظ العرض الحالي"}
          initial={viewDialog.view?.name || ""}
          onCancel={() => setViewDialog(null)}
          onSave={name => {
            if (viewDialog.mode === "rename" && viewDialog.view) {
              viewsStore.rename(viewDialog.view.id, name);
              setSavedViews(viewsStore.list());
            } else {
              saveCurrentView(name);
            }
            setViewDialog(null);
          }}
        />
      ) : null}
      {/* The keys, listed only when asked for — and only the ones that exist. */}
      {shortcutsOpen ? (
        <div className="views-dialog-backdrop no-print" onMouseDown={event => { if (event.target === event.currentTarget) setShortcutsOpen(false); }}>
          <div ref={trapFocusRef} className="views-dialog shortcuts-sheet" role="dialog" aria-modal="true" aria-label="اختصارات لوحة المفاتيح">
            <header>
              <strong>اختصارات لوحة المفاتيح</strong>
              <button type="button" onClick={() => setShortcutsOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button>
            </header>
            <dl className="shortcuts-list">
              <div><dt><kbd>Ctrl</kbd><kbd>K</kbd></dt><dd>لوحة الأوامر</dd></div>
              <div><dt><kbd>/</kbd></dt><dd>البحث السريع</dd></div>
              <div><dt><kbd>Ctrl</kbd><kbd>Z</kbd></dt><dd>التراجع عن آخر تغيير</dd></div>
              <div><dt><kbd>Tab</kbd></dt><dd>التنقّل بين المحاضرات على الشبكة</dd></div>
              <div><dt><kbd>Space</kbd></dt><dd>التقاط المحاضرة المحددة لنقلها بالأسهم</dd></div>
              <div><dt><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd></dt><dd>تحريك المحاضرة الملتقَطة</dd></div>
              <div><dt><kbd>Enter</kbd></dt><dd>تنفيذ النقل</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>إلغاء النقل · إغلاق ما هو مفتوح</dd></div>
              <div><dt><kbd>?</kbd></dt><dd>هذه القائمة</dd></div>
            </dl>
            <p className="shortcuts-note">تعمل الاختصارات خارج حقول الكتابة فقط، ولا تعمل أثناء السحب.</p>
          </div>
        </div>
      ) : null}
      {barterInbox > 0 && mode === "schedule" ? (
        <button
          type="button"
          className="hall-barter-inbox no-print"
          data-guide-ignore="يفتح لوحة استعارة القاعات على الطلبات المنتظرة؛ لا يتخذ قراراً بنفسه"
          onClick={() => { setWorkspaceToolsOpen(true); setBarterOpenSignal(value => value + 1); }}
        >
          <span className="hall-barter-inbox-mark"><ArrowLeftRight aria-hidden="true" /><i /></span>
          <span className="hall-barter-inbox-copy">
            <strong>{countOf(barterInbox, AR.request)} تنتظر قرارك</strong>
            <small>قسمٌ آخر يستأذن في قاعة من قاعاتك</small>
          </span>
          <span className="hall-barter-inbox-go">افتح</span>
        </button>
      ) : null}
      {barterInbox === 0 && barterDecisions.length > 0 && mode === "schedule" ? (() => {
        const approved = barterDecisions.filter(row => row.status === "approved");
        const first = (approved[0] || barterDecisions[0]);
        const isApproved = Boolean(approved.length);
        return (
          <div className={`hall-barter-inbox hall-barter-inbox-decision no-print${isApproved ? " is-approved" : " is-rejected"}`} role="status">
            <span className="hall-barter-inbox-mark">{isApproved ? <CheckCircle2 aria-hidden="true" /> : <X aria-hidden="true" />}</span>
            <span className="hall-barter-inbox-copy">
              <strong>{isApproved ? "وُوفق على استعارتك" : "لم يُوافق على استعارتك"}</strong>
              <small>{first.label}{first.window ? ` · ${first.window}` : ""}{barterDecisions.length > 1 ? ` · و${countOf(barterDecisions.length - 1, AR.request)} أخرى` : ""}</small>
            </span>
            <button
              type="button"
              className="hall-barter-inbox-go"
              data-guide-ignore="يخفي خبر قرار الاستعارة بعد قراءته؛ لا يغير الطلب"
              onClick={dismissBarterDecisions}
            >تم</button>
          </div>
        );
      })() : null}
      {undoBarView}
      {/*
        The bar leaves after a few seconds; the day does not. Everything undoable
        since this morning sits behind one quiet button, newest first, each line
        saying what it was and at what time — so a mistake found three saves
        later is still a mistake that can be taken back.
      */}
      {!undoAction && pendingUndo.length ? (
        <button
          type="button"
          className="undo-log-open no-print"
          data-guide-target="schedule.undo.log"
          onClick={() => setUndoLogOpen(true)}
          title="سجل تغييرات اليوم"
        >
          <History aria-hidden="true" />
          {logNamed ? null : <span>سجل اليوم</span>}
          <b dir="ltr">{pendingUndo.length > 99 ? "99+" : pendingUndo.length}</b>
        </button>
      ) : null}
      {undoLogOpen ? (
        <div ref={trapFocusRef} className="undo-log-sheet no-print" role="dialog" aria-modal="true" aria-label="سجل تغييرات اليوم">
          <div className="undo-log-backdrop" onClick={() => setUndoLogOpen(false)} />
          <div className="undo-log-panel">
            <header>
              <History aria-hidden="true" />
              <strong>سجل تغييرات اليوم</strong>
              {undoLog.length ? <button type="button" className="undo-print" data-guide-ignore="طباعة محلية لتقرير التعديلات فقط؛ لا تغيّر بيانات الجدول" onClick={printUndoReport} aria-label="طباعة تقرير التعديلات" title="طباعة تقرير التعديلات"><Printer /></button> : null}
              <button type="button" className="undo-dismiss" onClick={() => setUndoLogOpen(false)} aria-label="إغلاق"><X /></button>
            </header>
            {undoLog.length ? (
              <ul>
                {undoLog.map(entry => {
                  // The course and the teacher behind the change, pulled from the
                  // affected row (or the step's own body for a re-create), and
                  // set in a whisper-light line beneath the action.
                  const { whoName, visiting, retired, campus } = undoEntryMeta(entry);
                  return (
                  <li key={entry.id} className={entry.usedAt ? "used" : ""}>
                    {/* One column of words, one column of action. The teacher's
                        name belongs INSIDE this block, under the label it
                        describes — as a sibling it became a third column and
                        sat beside the sentence instead of beneath it. */}
                    <div className="undo-log-line">
                      <span className="undo-log-label">{entry.label}</span>
                    {/*
                       The label already names the course — «نُقل ورشة انتاج
                       وسائل تعليمية خاصة» — so repeating it underneath said the
                       same words twice, and the truncated label made the pair
                       look like two different lectures. The quiet line beneath
                       is for what the label does NOT say: who teaches it. If
                       that is unknown, there is nothing to add and no line.
                    */}
                      <span className="undo-log-when">
                        <time dateTime={new Date(entry.at).toISOString()}>{undoClock(entry.at)}</time>
                        {campus ? <CampusChip campus={campus} /> : null}
                        {whoName ? <em className="schedule-instructor-with-badge">{whoName}{visiting ? <VisitingBadge compact /> : null}{retired ? <small className="undo-log-retired" title="أستاذ متقاعد مسجَّل على هذا الموعد؛ راجع الإسناد">متقاعد</small> : null}</em> : null}
                      </span>
                    </div>
                    {entry.usedAt ? (
                      <span className="undo-log-done">تُراجع عنه {undoClock(entry.usedAt)}</span>
                    ) : (
                      <button type="button" onClick={() => void runUndoEntry(entry)} disabled={Boolean(undoBusy)}>
                        {undoBusy === entry.id ? "يتراجع…" : "تراجع"}
                      </button>
                    )}
                  </li>
                  );
                })}
              </ul>
            ) : (
              <p className="undo-log-empty">لم يُسجَّل أي تغيير اليوم.</p>
            )}
            <footer>يُمسح السجل تلقائياً مع بداية يوم جديد.</footer>
          </div>
        </div>
      ) : null}
      {transferOpen ? (
        <ScheduleTransfer
          collegeId={filterCollege}
          collegeName={colleges.find((c) => c.AdCollegeId === filterCollege)?.AdCollegeName}
          sectionId={filterSection}
          termId={filterTerm}
          instructors={instructors as any}
          departmentIds={departmentInstructorIds}
          terms={terms as any}
          onChanged={() => {
            // A delegate selected for this term must become an instructor choice
            // immediately in both add and edit, not only after a page reload.
            setLiveFeedSerial(serial => serial + 1);
            void loadWorkspace(filterCollege, filterSection, filterTerm);
          }}
          onSectionChange={(nextSectionId) => {
            /* A PDF header can prove another department in the same college.
               When the root admin resolves/creates it from the import sheet,
               move the live workspace to that proven section too — no hidden
               import into a department different from the selector on screen. */
            setFilterSection(nextSectionId);
            setLiveFeedSerial(serial => serial + 1);
          }}
          onClose={() => { setTransferOpen(false); setTransferTab(undefined); }}
          initialTab={transferTab}
          canPublishSheets={isPowerAdmin || roleDefinition((user as any)?.Role).id === "committeeChair"}
          canCheckRegistrarPdf={canEditSchedule}
          onOpenAppointment={(id) => revealAppointment(Number(id))}
          onNewSection={(seed) => openCreate({ courseId: seed.courseId, days: seed.days as DayKey[], start: seed.start, end: seed.end, sectionCode: nextSectionCode(seed.courseId, filterTerm, null) })}
          isAdmin={isPowerAdmin}
          visitingIds={visitingIds}
          visitingRosterIds={pickerVisitingRosterIds}
        />
      ) : null}
      {dayToolRow ? (
        <DaySubstitute
          row={dayToolRow as any}
          instructorName={instructorById.get(dayToolRow.AdInstructorId)?.AdInstructorName}
          onClose={() => setDayToolRow(null)}
        />
      ) : null}
      {meetingOpen ? (
        <MeetingSlots
          instructors={instructors.map(person => ({ AdInstructorId: person.AdInstructorId, AdInstructorName: person.AdInstructorName }))}
          scopeNarrowed={Boolean(filterCollege || filterSection)}
          termId={filterTerm}
          sectionId={filterSection}
          onClose={() => setMeetingOpen(false)}
        />
      ) : null}
      {reviewOpen ? (
        <ScheduleReview
          rows={rows}
          courses={courseById}
          colleges={collegeById}
          instructors={instructorById}
          visitingIds={visitingIds}
          previousRows={previousTermRows}
          nature={nature}
          scopeLine={[
            terms.find((t) => t.AdTermId === filterTerm)?.AdTermName,
            colleges.find((c) => c.AdCollegeId === filterCollege)?.AdCollegeName,
            sections.find((x) => x.AdSectionId === filterSection)?.AdSectionName,
          ].filter(Boolean).join(" · ")}
          collegeId={filterCollege}
          sectionId={filterSection}
          termId={filterTerm}
          onClose={() => setReviewOpen(false)}
          onFocusRows={(ids) => {
            // Bring the flagged appointments to the surface with the review glow
            // the week grid already has, rather than inventing a second highlight.
            setViewMode("week");
            setQuickSearch("");
            setReviewFocus(new Set(ids));
          }}
        />
      ) : null}
      {/* بلا تعديلاتٍ لا ورقةَ لها: كانت تخرج قبل جدول الأسبوع بصفحةٍ عنوانُها «لا تعديلات». */}
      {undoLog.length ? <PrintPortal className="change-log-print-host">
        <div className="print-report print-wide print-change-log-report">
          <PrintLetterhead
            title="تقرير التعديلات"
            scope={[
              terms.find((t) => t.AdTermId === filterTerm)?.AdTermName,
              colleges.find((c) => c.AdCollegeId === filterCollege)?.AdCollegeName,
              sections.find((x) => x.AdSectionId === filterSection)?.AdSectionName,
            ].filter(Boolean).join(" · ")}
          />
          <div className="print-change-log-summary"><strong>{countOf(undoLog.length, AR.edit)}</strong><span>سجل تغييرات اليوم · الأحدث أولاً</span></div>
          <table>
            <thead><tr><th>الوقت</th><th>التعديل</th><th>الأستاذ</th><th>الحالة</th></tr></thead>
            <tbody>{undoLog.map(entry=>{const meta=undoEntryMeta(entry);return <tr key={`print-change-${entry.id}`}><td className="print-ltr">{undoClock(entry.at)}</td><td className="print-wrap">{entry.label}</td><td className="print-wrap">{meta.whoName || "—"}{meta.visiting ? " · منتدب" : ""}</td><td>{entry.usedAt ? `تم التراجع ${undoClock(entry.usedAt)}` : "قائم"}</td></tr>;})}</tbody>
          </table>
        </div>
      </PrintPortal> : null}
      {/* The week is a wide document; it is printed on a wide page, in the same
          hand as every other sheet the program produces. */}
      {!reviewOpen && printSheetMounted ? (
        <PrintPortal>
          <div className="schedule-print print-report print-wide print-query-report print-query-list-report">
        <PrintLetterhead
          title="الجدول الدراسي"
          scope={[
            terms.find((t) => t.AdTermId === filterTerm)?.AdTermName,
            colleges.find((c) => c.AdCollegeId === filterCollege)?.AdCollegeName,
            sections.find((s) => s.AdSectionId === filterSection)?.AdSectionName,
            // المطبوع هو ما تُظهره التصفية: نقول ذلك في الترويسة كي لا يُقرأ جزءٌ كأنه الجدول كله.
            quickSearch.trim() ? `تصفية: «${quickSearch.trim()}» (${schedulePrintRows.length} من ${rows.length})` : "",
            pendingOnly ? "المواعيد بانتظار قاعة فقط" : "",
            visitingOnly ? "المنتدبون فقط" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <table>
          <colgroup>
            <col style={{ width: "4%" }} />
            <col style={{ width: "26%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>م</th>
              <th>المقرر</th>
              <th>الشعبة</th>
              <th>الأستاذ</th>
              <th>الأيام</th>
              <th>الوقت</th>
              <th>المبنى/القاعة</th>
            </tr>
          </thead>
          <tbody>
            {schedulePrintRows.map((s, i) => (
              <tr key={s.id}>
                <td>{i + 1}</td>
                <td className="print-wrap">
                  {courseById.get(s.AdCourseId)?.CourseCode} — {s.AdCourseName}<CourseTags courseId={s.AdCourseId} />{(s as any).practical === true ? <span className="pr-line"> · عملي</span> : null}
                </td>
                <td className="print-ltr">{s.SCode}</td>
                <td className="print-wrap">
                  {withVisitingSuffix(instructorById.get(s.AdInstructorId)?.AdInstructorName || "", visitingIds.has(s.AdInstructorId))}
                </td>
                <td className="print-days">
                  {days.filter(d => Boolean((s as any)[d.key])).map((d, index) => (
                    <React.Fragment key={d.key}>{index ? " · " : null}<bdi>{d.label}</bdi></React.Fragment>
                  ))}
                </td>
                <td className="print-ltr">
                  {formatScheduleTimeRange(s.fstarttime, s.fendtime)}
                </td>
                <td className="print-ltr">{roomDisplay(s) || "—"}{historicalLocationNeedsReview(s)?" · بيانات مكان تاريخية غير موثقة":""}</td>
              </tr>
            ))}
          </tbody>
        </table>
          </div>
        </PrintPortal>
      ) : null}
      {contextLoading ? (
        <div className="context-loading" aria-busy="true">
          <MicroLoader size={32} label="جاري جلب بيانات الموعد…" />
        </div>
      ) : null}
      {duoBook && !context ? (
        <DuoBookEmpty
          total={countOf(agendaRows.length, AR.appointment)}
          now={(() => {
            const row = agendaRows.find(item => liveNow.running.has(item.id)) || agendaRows.find(item => item.id === liveNow.next);
            return row ? { running: liveNow.running.has(row.id), row: duoBookRow(row) } : null;
          })()}
          clashes={(() => {
            const hit = agendaRows.filter(item => liveClash.ids.has(item.id));
            return { count: countOf(hit.length, AR.appointment) + " في تعارض", rows: hit.slice(0, 3).map(duoBookRow) };
          })()}
          dayLoad={days.map(day => ({ key: day.key, label: day.label, count: agendaRows.filter(item => Boolean((item as any)[day.key])).length }))}
          onOpen={id => { const row = agendaRows.find(item => item.id === id); if (row) void openContext(row); }}
        />
      ) : null}
      {context ? (
        <div
          className={`schedule-context-backdrop${duoBook ? " is-page" : ""}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setContext(null);
          }}
        >
          {/* درجٌ فوق خلفيةٍ تحجب اللوحة: حوارٌ يُعلن ذلك، فيتنحّى الجرسُ عن ✕ في زاويته. */}
          {/* «كتاب مفتوح» على الدوو: الدرج نفسه صفحةٌ مقابلة للقائمة، لا حوارٌ يحجبها. */}
          <aside key={duoBook ? context.selected.id : "drawer"} ref={duoBook ? undefined : trapFocusRef} className="schedule-context" data-context-tab={contextTab} role={duoBook ? "region" : "dialog"} aria-modal={duoBook ? undefined : true} aria-label="سياق الموعد">
            <div className="context-actions">
              <div className="context-nav" role="group" aria-label="التنقل بين مواعيد اليوم">
                <button
                  type="button"
                  aria-label="الموعد السابق في اليوم"
                  title="السابق"
                  disabled={!previousContextRow}
                  onClick={() => { if (previousContextRow) void openContext(previousContextRow); }}
                >
                  <ChevronRight />
                </button>
                <button
                  type="button"
                  aria-label="الموعد التالي في اليوم"
                  title="التالي"
                  disabled={!nextContextRow}
                  onClick={() => { if (nextContextRow) void openContext(nextContextRow); }}
                >
                  <ChevronLeft />
                </button>
              </div>
              <div className="context-actions-main">
                {DAY_SUBSTITUTE_ENABLED ? (
                  <button
                    type="button"
                    className="btn btn-secondary context-day-tool"
                    data-guide-ignore="يفتح أداة استثناءات اليوم الواحد — لا يغيّر الموعد الأسبوعي"
                    title="إلغاء أو تغطية هذه المحاضرة ليوم واحد محدد"
                    onClick={() => setDayToolRow(context.selected)}
                  >
                    <CalendarDays /> بديل اليوم
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-secondary context-edit"
                  onClick={() => { const row = context.selected; setContext(null); openEdit(row); }}
                >
                  <Edit2 /> تعديل
                </button>
                <button
                  className="drawer-close"
                  type="button"
                  aria-label="إغلاق سياق الموعد"
                  title="إغلاق"
                  onClick={() => setContext(null)}
                >
                  <X />
                </button>
              </div>
            </div>
            <div className="context-title">
              <span>
                <BrainCircuit />
              </span>
              <div>
                <small>الجدول يفهم نفسه</small>
                <h2>
                  {context.selected.AdCourseName}<CourseTags courseId={context.selected.AdCourseId} />
                  <span className="context-section-label">شعبة <bdi>{context.selected.SCode}</bdi></span>
                  <AwaitingBadge row={context.selected} />
                  {(context.selected as any).practical === true ? <PracticalMark /> : null}
                </h2>
                <div className="context-appointment-meta">
                  <span><UsersRound aria-hidden="true" /><span className="schedule-instructor-with-badge">{context.instructor?.AdInstructorName || "بدون أستاذ"}{visitingIds.has(context.selected.AdInstructorId) ? <VisitingBadge compact /> : null}</span></span>
                  <span><MapPin aria-hidden="true" />{roomDisplay(context.selected) && mode === "schedule" && context.selected.AdRoomHall
                    ? <button type="button" className="agenda-place-open" data-guide-ignore="يفتح مستكشف المباني على قاعة الشعبة؛ قراءة فقط" title="افتح المبنى على هذه القاعة" onClick={event => openExplorerAt(context.selected!, event)}><bdi>{roomDisplay(context.selected)}</bdi></button>
                    : <bdi>{roomDisplay(context.selected) || "—"}</bdi>}</span>
                  {historicalLocationNeedsReview(context.selected) ? <small>بيانات مكان تاريخية غير موثقة</small> : null}
                </div>
                <TrailStamp key={`stamp-${context.selected.id}`} rowId={Number(context.selected.id)} />
                <RowHistory key={context.selected.id} rowId={Number(context.selected.id)} origin={(context.selected as any).origin || null} facts={[
                  context.conflicts?.length
                    ? { tone: "warn", kind: "conflict", label: countOf(context.conflicts.length, AR.conflict) }
                    : { tone: "good", kind: "clear", label: "بلا تعارض" },
                  ...(!context.conflicts?.length && context.selected.AdInstructorId ? [{ tone: "good", kind: "instructor", label: "الأستاذ متفرغ" } as const] : []),
                  ...(!context.conflicts?.length && roomDisplay(context.selected) ? [{ tone: "good", kind: "room", label: "القاعة خالية" } as const] : []),
                  ...(Array.isArray(context.reasons) ? context.reasons : []),
                ]} />
                {context.conflicts?.length ? (
                  <ul className="context-conflict-list" aria-label="سبب التعارض">
                    {context.conflicts.slice(0, 4).map((conflict: any, index: number) => (
                      <li key={`${conflict.type}-${conflict.otherId}-${index}`}>
                        <AlertTriangle aria-hidden="true" />
                        <span><strong>{conflict.message}</strong>{conflict.detail ? <small>{conflict.detail}</small> : null}{!conflict.otherId ? <small>الموعد الآخر خارج ما تراه من أقسامك.</small> : null}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
            <nav className="context-tabs" aria-label="أقسام تفاصيل الموعد">
              <button type="button" data-guide-ignore="تبويب داخلي لتنظيم تفاصيل الموعد فقط" className={contextTab === "overview" ? "active" : ""} aria-pressed={contextTab === "overview"} onClick={() => setContextTab("overview")}><Sparkles aria-hidden="true" /><span>نظرة</span></button>
              <button type="button" data-guide-ignore="تبويب داخلي لتنظيم تفاصيل الموعد فقط" className={contextTab === "analysis" ? "active" : ""} aria-pressed={contextTab === "analysis"} onClick={() => setContextTab("analysis")}><BrainCircuit aria-hidden="true" /><span>التحليل</span></button>
              <button type="button" data-guide-ignore="تبويب داخلي لتنظيم تفاصيل الموعد فقط" className={contextTab === "context" ? "active" : ""} aria-pressed={contextTab === "context"} onClick={() => setContextTab("context")}><Layers aria-hidden="true" /><span>السياق</span></button>
            </nav>
            <div className="context-intelligence-summary context-tab-overview">
              <article className="context-why-here" title={context.whyHere || undefined}>
                <span><HelpCircle aria-hidden="true" /></span>
                <div><small>{/مختلف|غير معتاد|تاريخ/i.test(context.whyHere || "") ? "خارج المعتاد" : "ضمن النمط"}</small><strong>{/مانع|تعارض/i.test(context.whyHere || "") ? "يحتاج تحقق" : "بدون مانع"}</strong></div>
              </article>
              <article title={context.courseLife ? `من ${context.courseLife.firstTerm} إلى ${context.courseLife.latestTerm} · ${countOf(context.courseLife.observations, AR.occurrence)}` : undefined}>
                <span><History aria-hidden="true" /></span>
                <div><small>حياة المقرر</small><strong>{context.courseLife ? `${formatTermLabel(context.courseLife.terms)} · ${context.courseLife.stability}% ثبات` : "تاريخ قليل"}</strong></div>
              </article>
              <article title={context.offeringLife ? `من ${context.offeringLife.firstTerm} إلى ${context.offeringLife.latestTerm}` : undefined}>
                <span><CalendarDays aria-hidden="true" /></span>
                <div><small>حياة الشعبة</small><strong>{context.offeringLife ? (context.offeringLife.currentJourney ? `${countOf(context.offeringLife.currentJourney.snapshots || 0, AR.version)} · ${formatChangeLabel(context.offeringLife.currentJourney.changes || 0)}` : formatLifeSummary(context.offeringLife.terms, context.offeringLife.changes)) : "أول ظهور"}</strong></div>
              </article>
              {/* No cost reading, no «0/100» tile (hide-empty rule). */}
              {context.decisionCost ? <article className={`decision-cost-${context.decisionCost.level || "low"}`} title={(context.decisionCost.factors || []).join(" · ") || undefined}>
                <span><BrainCircuit aria-hidden="true" /></span>
                <div><small>تكلفة التغيير</small><strong><bdi dir="ltr">{context.decisionCost.score ?? 0}/100</bdi></strong></div>
                <i style={{ ["--cost" as any]: `${context.decisionCost.score || 0}%` }} />
              </article> : null}
            </div>
            {/* One line, and only when the archive earned it. Pressing it opens
                the full anatomy — already in hand, so it opens at once. */}
            {moveNote ? (
              <button
                type="button"
                className="context-move-note context-tab-overview"
                data-guide-ignore="يفتح تشريح القرار المحمّل مسبقاً — عرض فقط ولا يغيّر الجدول"
                onClick={() => { setContextTab("analysis"); void loadReplay(context.selected); }}
              >
                <span className="context-move-mark" aria-hidden="true"><History /></span>
                <span className="context-move-copy">
                  <small>
                    {moveNote.moves > 1
                      ? `انتقل ${countOf(moveNote.moves, AR.visit)} · آخر مرة`
                      : "انتقل مرة واحدة · السبب"}
                  </small>
                  <strong>{moveNote.text}</strong>
                </span>
                <ChevronLeft className="context-move-go" aria-hidden="true" />
              </button>
            ) : null}
            {(context.courseLife || context.offeringLife) ? (
              <details className="context-life-details context-tab-analysis">
                <summary><History aria-hidden="true" /><span>السيرة التاريخية</span><ChevronDown aria-hidden="true" /></summary>
                <div className="context-life-details-grid">
                  {context.courseLife ? <section>
                    <header><History/><strong>المقرر</strong><b>{context.courseLife.confidence === "high" ? "ثقة عالية" : context.courseLife.confidence === "medium" ? "ثقة متوسطة" : "تاريخ محدود"}</b></header>
                    <div className="context-life-range"><span>الفترة التاريخية</span><strong><i>{context.courseLife.firstTerm}</i><ChevronLeft aria-hidden="true"/><i>{context.courseLife.latestTerm}</i></strong></div>
                    <div><span>الوقت المعتاد</span><strong dir="ltr">{scheduleClockForDisplay(context.courseLife.usualStart)}</strong></div>
                    <div><span>المدة</span><strong><b dir="ltr">{context.courseLife.usualDuration || "—"}</b>{context.courseLife.usualDuration ? " دقيقة" : ""}</strong></div>
                    <div className="context-life-wide"><span>القاعة المعتادة</span><strong dir="ltr">{context.courseLife.usualRoom || "—"}</strong></div>
                  </section> : null}
                  {context.offeringLife ? <section>
                    <header><CalendarDays/><strong>الشعبة</strong><b dir="ltr">{context.offeringLife.stability}% <span>ثبات</span></b></header>
                    <div><span>النسخ الحالية</span><strong dir="ltr">{context.offeringLife.currentJourney?.snapshots || 0}</strong></div>
                    <div><span>التغييرات</span><strong dir="ltr">{context.offeringLife.currentJourney?.changes ?? context.offeringLife.changes ?? 0}</strong></div>
                    <div><span>الوقت المعتاد</span><strong dir="ltr">{scheduleClockForDisplay(context.offeringLife.usualStart)}</strong></div>
                    <div><span>القاعة المعتادة</span><strong dir="ltr">{context.offeringLife.usualRoom || "—"}</strong></div>
                  </section> : null}
                </div>
              </details>
            ) : null}
            {/* Offered only when there is a history to anatomise (hide-empty rule). */}
            {moveNote || context.courseLife || context.offeringLife || replay ? <button
              type="button"
              className="decision-replay-trigger context-tab-analysis"
              data-guide-ignore="تفصيل ثانوي داخل تبويب تحليل الموعد"
              onClick={() => void loadReplay(context.selected)}
              disabled={replayLoading}
            >
              <History />
              {replayLoading
                ? "أعيد بناء تشريح القرار…"
                : "كيف وصل القرار إلى هذا الشكل؟"}
            </button> : null}
            {replay ? (
              <div className="decision-replay context-tab-analysis">
                <div className="replay-head">
                  <div>
                    <span>تشريح القرار</span>
                    <strong>لماذا استقر هنا ومتى تغيّر</strong>
                  </div>
                  <button
                    type="button"
                    aria-label="إغلاق تشريح القرار"
                    title="إغلاق تشريح القرار"
                    data-guide-ignore="إغلاق تفصيل ثانوي لتشريح القرار فقط ولا يغير بيانات الجدول"
                    onClick={closeReplay}
                  >
                    <X />
                  </button>
                </div>
                {/*
                  The story of one appointment, drawn as a spine.
                  Even when there is nothing to tell, the shape says so honestly:
                  a single mark at the beginning of a line that has not moved is a
                  clearer statement than a paragraph explaining what the log does
                  not contain.
                */}
                {replayLoading ? (
                  <div className="replay-empty-state replay-empty-state-rich is-loading">
                    <strong>القراءة الحالية جاهزة</strong>
                    {replay.subtitle ? <span>{replay.subtitle}</span> : null}
                    <p>{replay.summary || "أستكمل السجل التاريخي في الخلفية…"}</p>
                    <small>أستكمل السجل التاريخي…</small>
                  </div>
                ) : replay.events?.length ? (
                  <ol className="replay-spine">
                    {replay.events.map((event: any, i: number) => (
                      <li className={event.tone || "neutral"} key={`${event.timestamp}-${i}`}>
                        <span className="replay-dot" aria-hidden="true" />
                        <div className="replay-body">
                          <strong>{event.title}</strong>
                          <p>{event.detail}</p>
                          {/* ليش انتقل — مُستخرج من نسخة ذلك اليوم، لا مكتوب بيد أحد.
                              ولهذا يحمل مصدره: القارئ يجب أن يعرف أن هذا استنتاج
                              مُثبَت من الأرشيف، لا جملة كتبها موظف. */}
                          {event.why ? (
                            <p className="replay-why">
                              <HelpCircle aria-hidden="true" />
                              <span>
                                {event.why}
                                {event.whySource ? <em>{event.whySource}</em> : null}
                              </span>
                            </p>
                          ) : null}
                          <div className="replay-meta">
                            <time dateTime={event.timestamp}>
                              {new Date(event.timestamp).toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long", year: "numeric" })}
                            </time>
                            {event.actor ? <em>{event.actor}</em> : null}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="replay-empty-state replay-empty-state-rich">
                    <strong>{replay.emptyMessage || replay.summary || "لا يوجد سجل انتقالات محفوظ لهذا الموعد بعد."}</strong>
                    {replay.subtitle ? <span>{replay.subtitle}</span> : null}
                    {replay.error ? <em>{replay.error}</em> : <p>إذا بقي الموعد ثابتاً فسأعرضه لك مباشرةً، وإذا تغيّر لاحقاً سيظهر الخط الزمني هنا خطوةً خطوة.</p>}
                    {replay.error ? <button type="button" className="replay-retry" data-guide-ignore="إعادة محاولة قراءة سجل تشريح القرار فقط ولا تنفذ أي تغيير" onClick={() => void loadReplay(context.selected)}>إعادة المحاولة</button> : null}
                  </div>
                )}
              </div>
            ) : null}
            <div className="context-relations context-tab-overview">
              {/* A relation with nothing in it is not drawn (hide-empty rule). */}
              {context.related.professor.length ? <article>
                <span>
                  <UsersRound />
                </span>
                <div>
                  <strong>الأستاذ</strong>
                  <b>{context.related.professor.length}</b>
                  <small>موعد ظاهر في الفصل</small>
                </div>
              </article> : null}
              {context.related.course.length ? <article>
                <span>
                  <CalendarDays />
                </span>
                <div>
                  <strong>المقرر</strong>
                  <b>{context.related.course.length}</b>
                  <small>شعبة/موعد مرتبط</small>
                </div>
              </article> : null}
              {context.related.room.length ? <article>
                <span>
                  <Table2 />
                </span>
                <div>
                  <strong>القاعة</strong>
                  <b>{context.related.room.length}</b>
                  <small>حجز ظاهر ضمن صلاحياتك</small>
                </div>
              </article> : null}
              <article
                className={
                  context.conflicts?.length ? "impact-warn" : "impact-good"
                }
              >
                <span>
                  <Sparkles />
                </span>
                <div>
                  <strong>أثر الجودة</strong>
                  <b>{context.conflicts?.length ? "مراجعة" : "مستقر"}</b>
                  <small>
                    {context.conflicts?.length
                      ? "البديل الآمن يحسن القرار"
                      : "لا يوجد أثر سلبي ظاهر"}
                  </small>
                </div>
              </article>
            </div>
            {context.related.professor.length ? <div className="context-schedules context-tab-context">
              <h3>السياق المرتبط</h3>
              {context.related.professor.slice(0, 6).map((r: any) => (
                <article key={r.id}>
                  <strong>
                    {r.AdCourseName}<CourseTags courseId={r.AdCourseId} /> · {r.SCode}
                  </strong>
                  <span>{arabicDays(r)}</span>
                  <small dir="ltr">
                    {formatScheduleTimeRange(r.fstarttime, r.fendtime)}
                  </small>
                </article>
              ))}
            </div> : null}
            {contextSolutions.length ? (
              <div className="context-alternatives context-tab-context">
                <h3>أفضل البدائل الآن</h3>
                <div>
                  {contextSolutions.map((x: any) => (
                    <button
                      type="button"
                      key={`${x.start}-${x.roomCode}-${x.roomHall}`}
                      data-guide-ignore="يفتح تعديل الموعد مملوءاً بهذا البديل قبل الحفظ؛ لا يحفظ شيئاً"
                      onClick={() => {
                        const row = context.selected as FSchedule;
                        void openEditAlternative(row, {
                          fstarttime: x.start,
                          fendtime: x.end,
                          AdRoomCode: x.roomCode,
                          AdRoomHall: x.roomHall,
                        });
                        setContext(null);
                      }}
                    >
                      <span className="solver-rank">{x.rank}</span>
                      <div>
                        <strong dir="ltr">
                          {formatScheduleTimeRange(x.start, x.end)}
                        </strong>
                        <small>
                          مبنى {x.roomCode} · قاعة {x.roomHall}
                        </small>
                      </div>
                      {x.conflicts ? <Badge tone="warning">{x.label}</Badge> : null}
                    </button>
                  ))}
                </div>
                <p>
                  اختيار البديل يفتح نموذج التعديل معبأً فقط؛ لن يُحفظ شيء قبل
                  ضغط «احفظ الموعد».
                </p>
              </div>
            ) : null}
            {/* ── ذاكرة القسم ────────────────────────────────────────────
                What ten years say about this particular appointment — its
                course, its teacher, its hall, its hour. The block does not
                exist unless history had something worth saying, which for most
                appointments it does not. The surprising ones are marked; the
                merely-true ones never reach here at all. */}
            {context.memory?.length ? (
              <div className="context-memory context-tab-analysis">
                <div className="context-memory-head">
                  <History aria-hidden="true" />
                  <span>ذاكرة القسم</span>
                  <small>{countOf(context.memoryTerms || 0, AR.term)}</small>
                </div>
                <ul>
                  {context.memory.map((item: any, index: number) => (
                    <li key={index} className={item.surprising ? "memory-surprise" : ""}>
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {TEAM_NOTES_ENABLED ? (
            <div className="context-comments context-tab-context">
              <div className="context-comments-head">
                <div>
                  <MessageSquareText />
                  <span>
                    <strong>ملاحظات الفريق</strong>
                    <small>مرتبطة بهذا الموعد فقط</small>
                  </span>
                </div>
              </div>
              <div className="comment-compose">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="مثلاً: بانتظار موافقة رئيس القسم"
                  aria-label="نص الملاحظة"
                  maxLength={600}
                />
                <button
                  type="button"
                  onClick={addComment}
                  disabled={!commentText.trim()}
                >
                  إضافة
                </button>
              </div>
              <div className="comment-list">
                {context.comments?.length ? (
                  context.comments.map((c: any) => (
                    <button
                      type="button"
                      key={c.id}
                      className={c.resolved ? "resolved" : ""}
                      onClick={() => resolveComment(c)}
                    >
                      <span>
                        {c.resolved ? <CheckCircle2 /> : <MessageSquareText />}
                      </span>
                      <div>
                        <strong>{c.text}</strong>
                        <small>
                          {c.userName} ·{" "}
                          {new Date(c.createdAt).toLocaleString("ar-KW-u-nu-latn")}
                        </small>
                      </div>
                    </button>
                  ))
                ) : (
                  <p>لا ملاحظات</p>
                )}
              </div>
            </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
