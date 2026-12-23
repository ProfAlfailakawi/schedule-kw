import CompanionFacilityPicker from "./CompanionFacilityPicker";
import { FitStrip } from "./StudentPulse";
import type { StudentFit } from "../utils/studentFit";
import { parseHoursIssue } from "../utils/hoursIssue";
import SearchableSelect from "./SearchableSelect";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Building2, CalendarClock, Check, Clock3, DoorOpen, FlaskConical, Loader2, Lock, Maximize2, Minus, MonitorPlay, Puzzle, ShieldAlert, SlidersHorizontal, Sparkles, UserRound, X } from "lucide-react";
import type { AdCourse, AdInstructor, FSchedule } from "../types";
import ColleagueHoldNotice, { ColleaguePresenceChip } from "./ColleagueHoldNotice";
import { holdDraftFromForm, useScheduleHolds } from "../utils/scheduleHolds";
import { isFacultyPlaceholder } from "../utils/placeholderInstructor";
import type { EntryMeter } from "../utils/appointmentMeasure";
import LocationPicker from "./LocationPicker";
import { TimeWheels } from "./TimeCounter";
import type { DayKey } from "./scheduleWorkspace";
import {
  formatScheduleTimeRange,
  SCHEDULE_DAY_END,
  SCHEDULE_CLOCK_END,
  SCHEDULE_CLOCK_END_TIME,
} from "../utils/scheduleTime";
import { toEnglishDigits } from "../utils/digits";
import { isAssignableInstructor } from "../utils/instructorStatus";
import { isBlockingConflict } from "../utils/scheduleIntelligence";
import { courseOptionBadge, usePlanBadges } from "../utils/planBadges";
import { canBecomeLab, isSpecialNature } from "../utils/specialNature";
import { useTrainees } from "../utils/trainees";
import { useVisitingLookup } from "../hooks/useVisitingLookup";
import RoomSuggestionCards, { SuggestionEmpty, type ReplaceableSection } from "./RoomSuggestionCards";
import RoomSwapCard from "./RoomSwapCard";
import { roomSwapBody, useRoomSwaps } from "./useRoomSwaps";
import type { RoomSwap } from "../utils/appointmentRoomSwap";
import InstructorPicker from "./InstructorPicker";
import TeacherMiniWeek, { MiniWeekToggle, useMiniWeekEnabled, type MiniPick } from "./TeacherMiniWeek";
import PersonChips from "./PersonChips";
import RegulationPatternChips, { useAutofillFlash } from "./RegulationPatternChips";
import { appointmentVerdict, type CheckKind } from "../utils/appointmentVerdict";
import { bestRegulationChoice, completeSectionEnd, patternLengthIssue, pickDay, regulationChoiceFor, regulationChoicesForDay, regulationEnd, regulationFit, regulationHours, wheelLengths, type RegulationChoice } from "../utils/appointmentRegulation";
import { ladderStartsForDays } from "../utils/scheduleRegulations";
import { LadderStartHint } from "./LadderStartHint";
import type { RegulationExceptionIssue } from "../utils/regulationException";
import { fetchSuggestions, suggestionBody, type SuggestionReply } from "../utils/suggestionClient";
import { byCourseNumber } from "../utils/sheetMembership";
import SameSlotHint from "./SameSlotHint";
import { conflictSkipIds } from "../utils/sameSlot";
import type { ScheduleDayWindow } from "../utils/scheduleTime";

/**
 * The appointment written where it was drawn.
 *
 * A stroke down an empty column already says the day, the hour and the length —
 * three of the eight answers a lecture needs. Sending that stroke to a full-page
 * form threw the other five back at the reader as an empty screen, and the
 * gesture's whole promise («here, this hour») was lost in the journey.
 *
 * So the form comes to the stroke instead: a card that opens on the painted
 * block, asks only for what the stroke could not know — the course, the section
 * number, the instructor, the hall — and keeps every wider door open. «تفاصيل
 * أكثر» hands the half-filled draft to the full editor without losing a
 * keystroke, so nothing here is a smaller version of anything; it is the same
 * form, entered from the side that was already answered.
 *
 * والبطاقة تقرأ ما يقرؤه المحرر الكامل حرفاً: أنماط اللائحة (appointmentRegulation)،
 * والحكم الواحد (appointmentVerdict)، ومحرّك الاقتراح الواحد (suggestionClient).
 *
 * وتتكلّم لغة «موعد جديد» نفسها (المالك 2026-10-30): الوقتُ جاء من الخانة فيُعرض سطراً
 * يُفتح عند الحاجة، ثم ثلاث خطواتٍ بالترتيب الإلزامي — المقرر ← الأستاذ ← القاعة — كلُّ
 * خطوةٍ تُفتح بعد التي قبلها، وزرُّ «احفظ الموعد» يقول ما الناقص. ويحرسها «حارس الزملاء»،
 * ويُقاس وقتُها في «وقت إدخال المواعيد» (العدّاد عند الأب، يُرسل بعد الحفظ وحده).
 */

const minutesOf = (time: string) => {
  const [h, m] = String(time || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const DAY_ORDER: Array<{ key: DayKey; short: string }> = [
  { key: "fsunday", short: "أحد" }, { key: "fmonday", short: "اثنين" }, { key: "ftuesday", short: "ثلاثاء" },
  { key: "fwednesday", short: "أربعاء" }, { key: "fthursday", short: "خميس" },
];
const CHECK_ICONS: Record<CheckKind, typeof UserRound> = {
  teacher: UserRound, room: DoorOpen, section: Puzzle, facility: MonitorPlay, time: Clock3, college: Building2,
};

export type QuickDraft = {
  /** «الباقي عملي؟» في البطاقة: يفتح المحرر الكامل على «نظري + عملي» بما اختير هنا نظرياً. */
  lab?: boolean;
  companionRoomId?: string;
  companionRoomLabel?: string;
  courseId: number;
  scode: string;
  instructorId: number;
  room: string;
  hall: string;
  buildingId?: string;
  roomId?: string;
  locationStatus?: "VERIFIED" | "PENDING_ROOM";
  start: string;
  end: string;
  /** أيام الموعد بعد إكمال نمط اللائحة (قد تزيد على اليوم المرسوم). */
  days?: DayKey[];
};

export type QuickSeed = {
  instructorRequestId?: string;
  day: DayKey;
  dayLabel: string;
  start: string;
  end: string;
  x: number;
  y: number;
  instructorId: number;
  room: string;
  hall: string;
  /** قاعةٌ خاليةٌ في هذا الوقت يقترحها النظامُ (طلبُ أستاذ): تُملأ في البطاقة ويبقى للمنسّق أن يغيّرها. */
  suggestion?: { room: string; hall: string; buildingId?: string; roomId?: string; locationStatus?: "VERIFIED" | "PENDING_ROOM"; companionRoomId?: string; companionRoomLabel?: string };
  /** All weekdays of this appointment, not just the first painted/selected day. */
  days?: DayKey[];
  /** An instructor request may contain different times on different days. */
  fixedSlots?: Array<{ day: string; start: string; end: string }>;
  /** Related request moves are checked atomically against the final week. */
  deferLiveCheck?: boolean;
};

export default function QuickCreatePopover({
  seed,
  courses,
  instructors,
  collegeId,
  sectionId,
  termId,
  durationForDay,
  conflictOf,
  nextSectionCode,
  saving,
  error,
  onCancel,
  onExpand,
  onCreate,
  initialCourseId = 0,
  departmentIds = [],
  visitingIds,
  visitingRosterIds,
  miniWeek,
  onReplaceable,
  replaceBusy = false,
  onSwapRooms,
  swapBusy = false,
  meter = null,
  sameSlot,
}: {
  /** صفوفُ الفصل المحمّلة في الصفحة لتلميح «في الوقت نفسه»؛ بلا طلبٍ جديد. */
  sameSlot?: { rows: readonly any[]; courseOf: (courseId: number) => { CourseCode?: string; CourseName?: string } | undefined; instructorName?: (id: number) => string; dayWindow?: ScheduleDayWindow | null };
  /** عدّادُ «وقت إدخال المواعيد» يملكه الأب (يُرسله بعد الحفظ الناجح وحده)؛ البطاقةُ تُعلِّم عليه الأدوات والموانع. */
  meter?: EntryMeter | null;
  /** 🔄 خانة «هيئة تدريسية» مطابقة تماماً: «خذ موعدها» · «بدّل» · «احذفها وخذ مكانها» — طلبٌ واحد محروس عند الأب. */
  onReplaceable?: (section: ReplaceableSection, action: "assign" | "swap" | "replace", appointment: Record<string, unknown>) => void;
  replaceBusy?: boolean;
  /** «بدّل القاعتين»: ينقل الشعبة الأخرى (بتأكيد وتراجع) ويعيد true إن نُقلت، فتأخذ المسوّدةُ قاعتَها. */
  onSwapRooms?: (swap: RoomSwap, mineLabel?: string) => Promise<boolean>;
  swapBusy?: boolean;
  /** مقرّرٌ معروفٌ سلفاً — كإضافةٍ طلبها أستاذ — فتُفتح البطاقةُ وهو مختار. */
  initialCourseId?: number;
  seed: QuickSeed;
  courses: AdCourse[];
  instructors: AdInstructor[];
  collegeId: number;
  sectionId: number;
  termId: number;
  /** The department's learned duration for the chosen day, with the
      institutional 50/80-minute rhythm supplied by the parent as fallback. */
  durationForDay?: (day: DayKey) => number;
  conflictOf: (draft: QuickDraft, day: DayKey) => string | null;
  /** The next free section number for a course, so the field fills itself the
      same way the full editor's does. */
  nextSectionCode?: (courseId: number) => string;
  saving: boolean;
  /** A refusal from the server, said on the card rather than at the top of a
      page the reader is not currently looking at. */
  error?: string | null;
  onCancel: () => void;
  onExpand: (draft: QuickDraft) => void;
  onCreate: (draft: QuickDraft) => void;
  /** أساتذة القسم (لترتيب المنتقي) — المنتقي الموحّد نفسه في المحرر الكامل. */
  departmentIds?: number[];
  visitingIds?: Iterable<number>;
  visitingRosterIds?: Iterable<number>;
  /** N3: جدول الأستاذ المصغّر — من بيانات اللوحة المحمّلة (يغيب حيث لا لوحة، كالوارد). */
  miniWeek?: { rows: readonly FSchedule[]; courses: Map<number, AdCourse>; window: { start: number; end: number }; userId: number; nisabOf: (id: number) => number; overtimeOf?: (id: number) => number; limitedOf?: (id: number) => boolean; nameOf: (id: number) => string; isPlaceholder: (id: number) => boolean };
}) {
  const planBadges = usePlanBadges();
  /* «🎓 تدريب» بجانب «منتدب» (الأسبوع المصغّر): مَن طلبُه في النطاق بصفة مرحلة التدريب. */
  const trainees = useTrainees(collegeId, sectionId, termId);
  const [miniWeekEnabled, setMiniWeekEnabled] = useMiniWeekEnabled(Number(miniWeek?.userId || 0));
  const { isVisiting } = useVisitingLookup(termId);
  const ref = useRef<HTMLDivElement | null>(null);
  /** N3: جدول الأستاذ المصغّر بطاقةً جانبية عائمة بجانب البطاقة (سطح المكتب). */
  const sideRef = useRef<HTMLDivElement | null>(null);
  const firstField = useRef<HTMLButtonElement | null>(null);
  const [box, setBox] = useState<{ left: number; top: number } | null>(null);
  /* طلبُ أستاذٍ يحمل أيامه: لا تُعاد صياغتها هنا (الوارد يقرّر). الرسمُ الحرّ يكمل النمط. */
  const daysLocked = Boolean(seed.days?.length || seed.fixedSlots?.length || seed.instructorRequestId);
  const [chosenDays, setChosenDays] = useState<DayKey[]>(seed.days?.length ? seed.days : [seed.day]);
  const [dayChoices, setDayChoices] = useState<RegulationChoice[]>([]);
  const hasDifferentTimes = new Set((seed.fixedSlots || []).map(slot => `${slot.start}|${slot.end}`)).size > 1;
  const openedStart = minutesOf(seed.start);
  const openedEnd = Math.max(openedStart + 30, minutesOf(seed.end));
  const [draft, setDraft] = useState<QuickDraft>({
    courseId: initialCourseId || 0,
    scode: initialCourseId && nextSectionCode ? nextSectionCode(initialCourseId) : "",
    instructorId: seed.instructorId || 0,
    room: seed.suggestion?.room || "",
    hall: seed.suggestion?.hall || "",
    buildingId: seed.suggestion?.buildingId, roomId: seed.suggestion?.roomId, locationStatus: seed.suggestion?.locationStatus,
    companionRoomId: seed.suggestion?.companionRoomId, companionRoomLabel: seed.suggestion?.companionRoomLabel,
    start: timeOf(openedStart),
    end: timeOf(openedEnd),
  });
  const patch = (values: Partial<QuickDraft>) => setDraft((prev) => ({ ...prev, ...values }));
  const selectedCourse = courses.find(course => Number(course.AdCourseId) === Number(draft.courseId));
  /* Typing 101, 102, 103 by hand is work nobody should be doing, and the full
     editor already stopped asking for it. Anything typed by hand wins; the
     suggestion only refills while the field is still untouched. */
  const sectionTyped = useRef(false);
  /* تجاوزٌ متعمَّد للنمط: «المدة» بالعجلة وحدها (أو نمطٌ اختاره المنسّق) — تحريك الساعة ليس تجاوزاً. */
  const timeEdited = useRef(false);
  /* إضاءةٌ قصيرة على الأيام والوقت حين يكملهما النمط آلياً. */
  const [autofillFlash, flashAutofill] = useAutofillFlash();
  /* ── اللائحة عند اختيار المقرر وعند ضغط يوم (B1) ───────────────────────── */
  const applyDays = (course: AdCourse | undefined, result: { days: DayKey[]; alternatives: RegulationChoice[]; applied?: RegulationChoice | null }) => {
    setChosenDays(result.days);
    setDayChoices(result.alternatives);
    /* نمطٌ طُبّق يحسب طولَه؛ وما لم يُطبَّق نمطٌ (يومٌ بقي وحده) يبقى طولُه. */
    const span = result.applied ? undefined : minutesOf(draft.end) - minutesOf(draft.start);
    const end = hasDifferentTimes ? "" : completeSectionEnd(course, result.days, draft.start, span);
    if (result.applied && (result.days.join("+") !== chosenDays.join("+") || (end && end !== draft.end))) flashAutofill();
    if (!end) return;
    setDraft(current => {
      const next = completeSectionEnd(course, result.days, current.start, span);
      return next && next !== current.end ? { ...current, end: next } : current;
    });
  };
  const chooseCourse = (courseId: number) => {
    const next: Partial<QuickDraft> = { courseId };
    if (courseId && nextSectionCode && (!draft.scode.trim() || !sectionTyped.current)) {
      next.scode = nextSectionCode(courseId);
    }
    patch(next);
    const course = courses.find(item => Number(item.AdCourseId) === courseId);
    if (!daysLocked && course) applyDays(course, pickDay(course, [], seed.day, true));
    else if (course && !seed.fixedSlots?.length && !seed.instructorRequestId) {
      setDraft(current => ({ ...current, end: completeSectionEnd(course, chosenDays, current.start) || current.end }));
    }
  };
  const toggleDay = (day: DayKey) => {
    if (daysLocked) return;
    const checked = !chosenDays.includes(day);
    if (!checked && chosenDays.length === 1) return;
    applyDays(selectedCourse, pickDay(selectedCourse, chosenDays, day, checked, minutesOf(draft.end) - minutesOf(draft.start)));
  };
  const applyChoice = (choice: RegulationChoice) => {
    if (daysLocked) return;
    meter?.mark("pattern");
    timeEdited.current = false;
    setChosenDays(choice.days as DayKey[]);
    setDraft(current => ({ ...current, end: timeOf(Math.min(SCHEDULE_CLOCK_END, minutesOf(current.start) + choice.minutes)) }));
  };

  // A freshly mounted card may use the department's usual length exactly once.
  // Re-renders must never overwrite the duration the coordinator picked.
  const learnedForDay = useRef<string | null>(null);
  useEffect(() => {
    if (learnedForDay.current === seed.day || timeEdited.current || hasDifferentTimes) return;
    learnedForDay.current = seed.day;
    const learned = Number(durationForDay?.(seed.day) || 0);
    if (!learned) return;
    setDraft(current => {
      const from = minutesOf(current.start);
      const end = timeOf(Math.min(SCHEDULE_CLOCK_END, from + learned));
      return current.end === end ? current : { ...current, end };
    });
  }, [durationForDay, seed.day, hasDifferentTimes]);
  /* مقررٌ معروف سلفاً: النمط يُكمل مرة واحدة عند الفتح. */
  useEffect(() => {
    if (initialCourseId && !daysLocked) {
      const course = courses.find(item => Number(item.AdCourseId) === Number(initialCourseId));
      if (course) applyDays(course, pickDay(course, [], seed.day, true));
    } else if (initialCourseId && !seed.fixedSlots?.length && !seed.instructorRequestId) {
      const course = courses.find(item => Number(item.AdCourseId) === Number(initialCourseId));
      if (course) setDraft(current => ({ ...current, end: completeSectionEnd(course, chosenDays, current.start) || current.end }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Measured against the window, never against the column: a card that explains
  // an hour must not be clipped by the day that hour belongs to.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const margin = 12;
    let left = seed.x - rect.width / 2;
    let top = seed.y + 14;
    if (top + rect.height > window.innerHeight - margin) top = seed.y - rect.height - 14;
    if (top < margin) top = margin;
    left = Math.max(margin, Math.min(window.innerWidth - rect.width - margin, left));
    setBox({ left, top });
  }, [seed.x, seed.y]);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  /* تأكيدُ فعلٍ على خانة «هيئة تدريسية» يُفتح نافذةً خارج البطاقة: لا يُعدّ ضغطُها ولا Esc فيها
     خروجاً يهمل المسوّدة — فإن فشل الفعل بقيت المسوّدة لإعادة المحاولة. */
  const holdOpen = useRef(false);
  holdOpen.current = replaceBusy;
  // Escape closes; a press anywhere outside closes. Both are the same promise —
  // nothing here is saved until «إنشاء» is pressed, so leaving costs nothing.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      /* قائمةُ مقررٍ مفتوحة داخل البطاقة تأخذ Escape وحدها (تُغلق هي)، فلا تُهمل المسوّدة. */
      if (e.key === "Escape") { if (holdOpen.current || document.querySelector(".same-slot-sheet") || ref.current?.querySelector(".ss-pop") || ref.current?.querySelector(".instructor-pop")) return; e.stopPropagation(); onCancel(); }
    };
    const away = (e: PointerEvent) => {
      if (!ref.current || ref.current.contains(e.target as Node) || sideRef.current?.contains(e.target as Node)) return;
      if (holdOpen.current || (e.target instanceof Element && e.target.closest('[role="dialog"],[role="alertdialog"],[aria-modal="true"]'))) return;
      onCancel();
    };
    window.addEventListener("keydown", key, true);
    // Registered a beat later so the pointerup that ended the paint stroke does
    // not immediately close the card it just opened.
    const timer = window.setTimeout(() => window.addEventListener("pointerdown", away), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", away);
    };
  }, [onCancel]);

  const ready = Boolean(draft.courseId && draft.scode.trim() && draft.instructorId && draft.buildingId && (draft.roomId || draft.locationStatus === "PENDING_ROOM"));
  const digitsOk = /^\d*$/.test(toEnglishDigits(draft.scode));
  const clash = ready && digitsOk && !hasDifferentTimes ? conflictOf(draft, seed.day) : null;
  const [liveCheck, setLiveCheck] = useState<{ key: string; checking: boolean; conflicts: any[]; validation: string[]; notices: string[]; regulation?: RegulationExceptionIssue[]; error: string; studentFit?: StudentFit | null; graduateImpact?: { graduates: number } | null }>({
    key: "", checking: false, conflicts: [], validation: [], notices: [], error: "",
  });
  const [ideas, setIdeas] = useState<SuggestionReply["slots"] | null>(null);
  const [ideaReason, setIdeaReason] = useState<SuggestionReply["reason"]>(undefined);
  const [ideaKind, setIdeaKind] = useState<"room" | "time" | null>(null);
  const [ideasBusy, setIdeasBusy] = useState(false);
  const [ideasError, setIdeasError] = useState("");
  const [ideasReplaceable, setIdeasReplaceable] = useState<ReplaceableSection[]>([]);

  const payload = {
    instructorRequestId: seed.instructorRequestId,
    companionRoomId: draft.companionRoomId,
    AdCollegeId: collegeId, AdSectionId: sectionId, AdTermId: termId,
    AdCourseId: draft.courseId, SCode: draft.scode.trim(), AdInstructorId: draft.instructorId,
    AdRoomCode: draft.room.trim(), AdRoomHall: draft.hall.trim(),
    buildingId: draft.buildingId, roomId: draft.roomId, locationStatus: draft.locationStatus,
    fstarttime: draft.start, fendtime: draft.end,
    fsunday: chosenDays.includes("fsunday"), fmonday: chosenDays.includes("fmonday"),
    ftuesday: chosenDays.includes("ftuesday"), fwednesday: chosenDays.includes("fwednesday"),
    fthursday: chosenDays.includes("fthursday"),
  };
  const checkKey = JSON.stringify(payload);
  /* «بدّل القاعتين»: لا يُسأل الخادم إلا والمقرر والأستاذ مختاران، ولا تظهر البطاقة بلا تبديلٍ آمن. */
  const roomSwapIdeas = useRoomSwaps(onSwapRooms && draft.courseId && draft.instructorId && !hasDifferentTimes ? roomSwapBody(payload, 0) : null);
  const takeRoomSwap = async (swap: RoomSwap) => {
    if (!onSwapRooms || !(await onSwapRooms(swap, selectedCourse?.CourseName))) return;
    setDraft(current => {
      const to = swap.mine.to;
      return {
        ...current, room: to.room, hall: to.hall, buildingId: to.buildingId, roomId: to.roomId, locationStatus: "VERIFIED" as const,
        ...(String(to.buildingId || "") !== String(current.buildingId || "") ? { companionRoomId: "", companionRoomLabel: "" } : {}),
      };
    });
  };
  const latestIdeasKey = useRef(checkKey);
  latestIdeasKey.current = checkKey;
  /* يُفحص ما اختير فقط: المقرر والوقت كافيان لبدء الفحص، ولا يُنتظر اكتمال كل الحقول —
     فيُعرف تعارض الأستاذ قبل اختيار القاعة، والعكس، دون أن يُفحص حقلٌ فارغ. */
  const checkable = Boolean(draft.courseId && digitsOk && !hasDifferentTimes && !seed.deferLiveCheck && (draft.instructorId || draft.roomId));
  useEffect(() => {
    if (!checkable) {
      setLiveCheck({ key: "", checking: false, conflicts: [], validation: [], notices: [], regulation: [], error: "" });
      return;
    }
    const controller = new AbortController();
    setLiveCheck(current => ({ ...current, key: checkKey, checking: true, error: "" }));
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/schedules/check-conflicts", {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: checkKey, signal: controller.signal,
        });
        if (!response.ok) throw new Error("تعذّر فحص الموعد. أعد المحاولة.");
        const result = await response.json();
        const conflicts: any[] = Array.isArray(result.conflicts) ? result.conflicts : [];
        const validation: string[] = Array.isArray(result.validationIssues) ? result.validationIssues : [];
        setLiveCheck({
          key: checkKey, checking: false, conflicts, validation,
          regulation: Array.isArray(result.regulation) ? result.regulation : [],
          /* «نبض الطلبة» من ردّ الفحص نفسه (src/components/StudentPulse.tsx#FitStrip): ملاحظةٌ لا تمنع. */
          studentFit: result.studentFit && typeof result.studentFit === "object" ? result.studentFit as StudentFit : null,
          graduateImpact: Number(result.graduateImpact?.graduates) > 0 ? { graduates: Number(result.graduateImpact.graduates) } : null,
          notices: [
            ...(result.patternNotice ? ["نمط الأيام المختار غير معتمد لهذا المقرر؛ راجع الأنماط المعتادة."] : []),
            ...(result.lectureNotice ? ["مدة المحاضرة تختلف عن النمط المعتاد للمقرر."] : []),
            ...(result.departmentHoursNotice ? [`${result.departmentHoursNotice} — تنبيه فقط`] : []),
          ],
          error: "",
        });
      } catch (issue: any) {
        if (issue?.name !== "AbortError") {
          setLiveCheck({ key: checkKey, checking: false, conflicts: [], validation: [], notices: [], regulation: [], error: issue?.message || "تعذّر فحص الموعد." });
        }
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [checkKey, checkable]);

  const previewCurrent = liveCheck.key === checkKey;
  const companionRequired = Boolean(String(selectedCourse?.CourseCompanionRoomType || "").trim());
  const fit = regulationFit(selectedCourse, chosenDays, draft.start, draft.end);
  const draftCourse = courses.find(item => Number(item.AdCourseId) === Number(draft.courseId));
  const labCourse = isSpecialNature(draftCourse) || canBecomeLab(draftCourse);
  /* الحكم الواحد نفسه الذي يقرؤه المحرر الكامل. */
  const verdict = appointmentVerdict({
    form: payload as any,
    validationIssues: previewCurrent ? liveCheck.validation : [],
    conflicts: previewCurrent ? liveCheck.conflicts : [],
    checking: checkable && (!previewCurrent || liveCheck.checking),
    companionRequired,
    regulation: fit,
    /* نهايةٌ تخالف النمط تنبيهٌ بسطرٍ يقول النهاية الصحيحة (لا يمنع، ويُؤكَّد استثناءً عند الحفظ)؛ وإصلاحُها «طبّق النمط المعتمد» بجانب الشرائح. */
    regulationNote: patternLengthIssue(selectedCourse, chosenDays, draft.start, draft.end) || undefined,
    notes: (previewCurrent ? liveCheck.notices : []).map(text => ({ kind: "time" as const, text })),
    /* استثناءاتُ اللائحة من الخادم ملاحظاتٌ في الحكم نفسه: العدّادُ والبطاقةُ يعدّان الشيء ذاته. */
    regulationIssues: previewCurrent ? (liveCheck.regulation || []) : [],
  });
  const blockingCount = previewCurrent ? liveCheck.conflicts.filter(isBlockingConflict).filter(item => !item?.holdRequestId).length : 0;
  const pendingCheck = ready && checkable && (!previewCurrent || liveCheck.checking);
  const blocked = previewCurrent && (verdict.blockers.length > 0 || blockingCount > 0);
  const checkFailed = previewCurrent && Boolean(liveCheck.error);
  /* مخالفةٌ لا تمنع لكنها تُحفظ بتأكيدٍ صريح فقط (ملاحظتا المالك 10 و20): لا «جاهز للحفظ» معها. */
  const regulationIssues: RegulationExceptionIssue[] = previewCurrent ? (liveCheck.regulation || []) : [];

  useEffect(() => { setIdeas(null); setIdeasError(""); setIdeaReason(undefined); setIdeasReplaceable([]); }, [checkKey]);
  const requestIdeas = async (roomOnly: boolean) => {
    if (!draft.courseId || hasDifferentTimes) return;
    meter?.mark(roomOnly ? "room-suggest" : "suggest-slots");
    const requestedKey = checkKey;
    setIdeaKind(roomOnly ? "room" : "time");
    setIdeas(null); setIdeasError(""); setIdeaReason(undefined); setIdeasBusy(true);
    try {
      const result = await fetchSuggestions(suggestionBody(payload, roomOnly ? "room" : "slot", minutesOf(draft.end) - minutesOf(draft.start)));
      if (latestIdeasKey.current !== requestedKey) return;
      setIdeas(result.slots);
      setIdeasReplaceable(onReplaceable && draft.instructorId && !seed.instructorRequestId ? result.replaceable : []);
      setIdeaReason(result.reason);
      if (!result.slots.length && result.note) setIdeasError(String(result.note));
    } catch (issue: any) { if (latestIdeasKey.current === requestedKey) setIdeasError(issue?.message || "تعذّر إيجاد المقترحات."); }
    finally { setIdeasBusy(false); }
  };
  const takeIdea = (idea: SuggestionReply["slots"][number]) => {
    /* الاقتراح يرث مدة الموعد الحالية (نمطاً كانت أو تجاوزاً)، فلا يغيّر حال التجاوز. */
    patch({
      ...(idea.start && idea.end ? { start: idea.start, end: idea.end } : {}),
      room: idea.room, hall: idea.hall, buildingId: idea.buildingId, roomId: idea.roomId, locationStatus: "VERIFIED",
      ...(idea.companionRoomId ? { companionRoomId: idea.companionRoomId, companionRoomLabel: idea.companionRoomLabel } : {}),
    });
    setIdeas(null);
  };

  const orderedCourses = useMemo(() => [...courses].sort(byCourseNumber((course: AdCourse) => course.CourseCode, (course: AdCourse) => course.CourseName)), [courses]);
  const assignable = useMemo(() => instructors.filter(isAssignableInstructor), [instructors]);
  const lockedTeacher = Boolean(seed.instructorRequestId);
  const teacherName = instructors.find(person => Number(person.AdInstructorId) === Number(draft.instructorId))?.AdInstructorName || "";
  const regulationChips = useMemo(() => {
    if (daysLocked || !selectedCourse) return [];
    const active = regulationChoiceFor(selectedCourse, chosenDays);
    const pool = [...(active ? [active] : []), ...dayChoices, ...(chosenDays.length ? regulationChoicesForDay(selectedCourse, chosenDays[0]) : [])];
    const seen = new Set<string>();
    /* كتلةُ اليوم الواحد شريحةٌ واحدة (يوم النمط الأول)، لا «أحد · 170د» و«ثلاثاء · 170د» معاً. */
    return pool.filter(choice => { const key = choice.days.length === 1 ? `block:${choice.minutes}` : choice.days.join("+") + choice.minutes; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 3);
  }, [daysLocked, selectedCourse, chosenDays, dayChoices]);
  /* 🔄 خانة «هيئة تدريسية»: الفعل عند الأب بمسوّدة هذه البطاقة نفسها. */
  const placeholderPick = onReplaceable ? (section: ReplaceableSection, action: "assign" | "swap" | "replace") => onReplaceable(section, action, payload) : undefined;
  /* «طبّق النمط المعتمد»: ضغطة تعيد الأيام والنهاية إلى النمط وتنهي التجاوز. */
  const applyBest = () => {
    const choice = bestRegulationChoice(selectedCourse, chosenDays);
    if (choice) applyChoice(choice);
  };
  const dayLabel = chosenDays.map(day => DAY_ORDER.find(item => item.key === day)?.short).filter(Boolean).join("·") || seed.dayLabel;
  const firstBlocker = verdict.blockers[0]?.text;
  const blockerMessage = error || (blocked || checkFailed ? firstBlocker || liveCheck.error : "");
  const underIssue = parseHoursIssue(String(blockerMessage || ""));
  const underHours = underIssue?.kind === "under" ? ["", String(underIssue.got), String(underIssue.need)] as const : null;

  /* ── «حارس الزملاء» في البطاقة نفسها: من يبني موعداً معك الآن يُرى، وخانتك محجوزةٌ له دقيقتين ── */
  const placeholderIds = useMemo(() => (instructors as any[]).filter(person => isFacultyPlaceholder(person)).map(person => Number(person.AdInstructorId)), [instructors]);
  const holds = useScheduleHolds({
    enabled: true,
    termId, collegeId, sectionId,
    draft: holdDraftFromForm(payload as any),
    editId: null,
    ignoreInstructorIds: placeholderIds,
  });
  const instructorNameOf = (id: number) => instructors.find(person => Number(person.AdInstructorId) === Number(id))?.AdInstructorName;
  /* المانعُ يُعدّ دخولُه في العدّاد، لا بقاؤه فيه. */
  useEffect(() => { meter?.blocked(Boolean(blocked)); }, [meter, blocked]);

  /* ── الترتيب الإلزامي كـ«موعد جديد»: المقرر ← الأستاذ ← القاعة (الوقت جاء من الخانة) ── */
  const courseDone = Boolean(draft.courseId && draft.scode.trim() && digitsOk);
  const teacherDone = Boolean(draft.instructorId);
  const placeDone = Boolean(draft.buildingId && (draft.roomId || draft.locationStatus === "PENDING_ROOM"));
  const teacherLocked = !courseDone;
  const placeLocked = teacherLocked || !teacherDone;
  const missing = [
    ...(!draft.courseId ? ["المقرر"] : []),
    ...(draft.courseId && !draft.scode.trim() ? ["الشعبة"] : []),
    ...(!draft.instructorId ? ["الأستاذ"] : []),
    ...(!placeDone ? ["القاعة"] : []),
  ];
  const placeSeed = [draft.room, draft.hall].filter(Boolean).join("/");
  const [timeOpen, setTimeOpen] = useState(false);
  const stepsRef = useRef<HTMLOListElement | null>(null);
  /* حين تُجاب خطوةٌ يُسلَّم المؤشر للتالية — إلى الأمام فقط، ولا وأنت تكتب رقم الشعبة. */
  const currentStep = !courseDone ? "course" : !teacherDone ? "teacher" : !placeDone ? "place" : "";
  const stepPrev = useRef(currentStep);
  useEffect(() => {
    const prev = stepPrev.current;
    stepPrev.current = currentStep;
    const order = ["course", "teacher", "place"];
    if (!prev || !currentStep || order.indexOf(currentStep) <= order.indexOf(prev)) return;
    const typing = document.activeElement instanceof HTMLInputElement && stepsRef.current?.querySelector('[data-qc-step="course"]')?.contains(document.activeElement);
    if (typing) return;
    window.requestAnimationFrame(() => {
      const step = stepsRef.current?.querySelector<HTMLElement>(`[data-qc-step="${currentStep}"]`);
      const target = step?.querySelector<HTMLElement>(currentStep === "teacher" ? ".instructor-trigger" : "select:not(:disabled), button:not(:disabled)");
      target?.focus({ preventScroll: true });
      step?.scrollIntoView({ block: "nearest" });
    });
  }, [currentStep]);

  /* ── N3: جدول الأستاذ المصغّر ─────────────────────────────────────────────
     «+» أو «قبلها/بعدها» يملأ الأيام (ما لم تكن أيام طلب أستاذ) والبداية والنهاية،
     و«قبلها/بعدها» يقترح قاعة المحاضرة الملاصقة أو مبناها ما لم تُختر قاعة. */
  const pickFromMiniWeek = (pick: MiniPick) => {
    /* «+» و«قبلها/بعدها» بنمط المقرر نفسه: ليس تجاوزاً. */
    meter?.mark("week-pick");
    timeEdited.current = false;
    if (!daysLocked) {
      setChosenDays(pick.days);
      setDayChoices(regulationChoicesForDay(selectedCourse, pick.day).filter(choice => choice.days.join("+") !== pick.days.join("+")));
    }
    const room = pick.room;
    const sameBuilding = !draft.buildingId || String(draft.buildingId) === String(room?.buildingId || "");
    const takeRoom = Boolean(room?.buildingId && !draft.roomId && draft.locationStatus !== "PENDING_ROOM" && sameBuilding && (room.roomId || !draft.buildingId));
    patch({
      start: pick.start, end: pick.end,
      ...(takeRoom && room ? {
        buildingId: room.buildingId, roomId: room.roomId, room: String(room.AdRoomCode || ""), hall: String(room.AdRoomHall || ""), locationStatus: room.locationStatus,
        ...(String(room.buildingId) !== String(draft.buildingId || "") ? { companionRoomId: "", companionRoomLabel: "" } : {}),
      } : {}),
    });
  };
  const miniTeacherId = Number(draft.instructorId) || 0;
  /* «التقاطع الذهبي» كما في «موعد جديد»: القاعة المختارة تُرسم فوق أسبوع الأستاذ. */
  const miniRoom = useMemo(() => draft.room && draft.hall ? { code: draft.room, hall: draft.hall } : null, [draft.room, draft.hall]);
  const miniWeekNode = miniWeek && miniWeekEnabled && miniTeacherId && !miniWeek.isPlaceholder(miniTeacherId) && !hasDifferentTimes ? (
    <TeacherMiniWeek variant="compact" teacherId={miniTeacherId} teacherName={miniWeek.nameOf(miniTeacherId) || teacherName}
      nisab={miniWeek.nisabOf(miniTeacherId)} overtime={miniWeek.overtimeOf?.(miniTeacherId) || 0} limited={miniWeek.limitedOf ? miniWeek.limitedOf(miniTeacherId) : miniWeek.nisabOf(miniTeacherId) > 0} visiting={isVisiting(miniTeacherId, collegeId, sectionId)} trainee={trainees.has(miniTeacherId)}
      rows={miniWeek.rows} termId={termId} collegeId={collegeId} sectionId={sectionId} draft={payload} verdict={verdict} room={miniRoom} checked={checkable}
      course={selectedCourse} courses={miniWeek.courses} window={miniWeek.window} userId={miniWeek.userId}
      fixedDays={daysLocked ? chosenDays : undefined} onPick={pickFromMiniWeek} />
  ) : null;
  /* بطاقةٌ جانبية حيث يتّسع جانبٌ من النافذة، وإلا فشريطٌ داخل البطاقة نفسها. */
  const [side, setSide] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const showSide = Boolean(miniWeekNode);
  useLayoutEffect(() => {
    if (!showSide || !box) { setSide(null); return; }
    const place = () => {
      const card = ref.current;
      if (!card || window.innerWidth < 900) { setSide(null); return; }
      const rect = card.getBoundingClientRect();
      /* بطاقةٌ جانبية كبيرة: أوسع جانبٍ متاح حتى 560px (لا أقل من 300). */
      const gap = 10, margin = 12;
      const roomBefore = rect.left - margin - gap, roomAfter = window.innerWidth - rect.right - margin - gap;
      const width = Math.min(560, Math.max(roomBefore, roomAfter));
      const left = width < 300 ? null : roomBefore >= roomAfter ? rect.left - gap - width : rect.right + gap;
      const top = Math.max(margin, Math.min(rect.top, window.innerHeight - 260));
      setSide(left === null ? null : { left, top, width, maxHeight: window.innerHeight - top - margin });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [showSide, box]);

  const durationMinutes = Math.max(0, minutesOf(draft.end) - minutesOf(draft.start));
  const statusTone = missing.length ? "missing" : pendingCheck ? "checking" : blocked || checkFailed ? "block" : regulationIssues.length ? "warn" : "ok";

  return (<>
    <div
      className="quick-create visual-minimal is-studio"
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-label={`موعد جديد · ${seed.dayLabel}`}
      style={box ? { left: box.left, top: box.top } : { left: -9999, top: -9999 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="qc-head">
        <span className="qc-mark" aria-hidden="true"><Clock3 /></span>
        <div>
          <strong>موعد جديد</strong>
          <small className={autofillFlash ? "is-autofilled" : undefined}>{dayLabel} · <time dir="ltr">{formatScheduleTimeRange(draft.start, draft.end)}</time></small>
        </div>
        <ColleaguePresenceChip holds={holds.holds} collegeId={collegeId} sectionId={sectionId} className="qc-presence" />
        <button type="button" className="qc-close" onClick={onCancel} aria-label="إغلاق بدون حفظ">
          <X aria-hidden="true" />
        </button>
      </header>

      {/* ── متى: جاء من الخانة، فيُعرض سطراً واحداً، والعجلةُ تُفتح عند الحاجة ── */}
      <section className="qc-when" aria-label="الأيام والوقت">
        {hasDifferentTimes ? (
          <div className="qc-warn" role="status">
            <strong>أوقات مختلفة في طلب الأستاذ — تُحفظ كل مجموعة حسب وقتها الأصلي</strong>
            {(seed.fixedSlots || []).map((slot, index) => (
              <small key={index} style={{ display: "block" }}>{slot.day} · {formatScheduleTimeRange(slot.start, slot.end)}</small>
            ))}
            <small>لم نُظهر عدّاداً يغيّر موعداً واحداً ثم يهمل بقية المواعيد.</small>
          </div>
        ) : (
          <>
            <div className="qc-when-row">
              <span className="qc-when-icon" aria-hidden="true"><CalendarClock /></span>
              <span className={`qc-when-text${autofillFlash ? " is-autofilled" : ""}`}>
                <b>{dayLabel}</b>
                <time dir="ltr">{formatScheduleTimeRange(draft.start, draft.end)}</time>
                <small>{durationMinutes} د</small>
              </span>
              <button type="button" className={`qc-when-edit${timeOpen ? " is-open" : ""}`} aria-expanded={timeOpen} aria-controls="qc-time-wheels"
                data-guide-ignore="يفتح عجلة الوقت داخل البطاقة نفسها أو يطويها؛ لا يحفظ شيئاً"
                onClick={() => setTimeOpen(open => !open)}>
                <SlidersHorizontal aria-hidden="true" />{timeOpen ? "تمّ" : "عدّل الوقت"}
              </button>
              {sameSlot ? (
                <SameSlotHint rows={sameSlot.rows} courseOf={sameSlot.courseOf} instructorName={sameSlot.instructorName}
                  days={chosenDays} start={draft.start} end={draft.end} courseId={draft.courseId || undefined}
                  {...conflictSkipIds(liveCheck.conflicts, isBlockingConflict)} termId={termId || undefined} sectionId={sectionId || undefined} collegeId={collegeId || undefined} scode={draft.scode} dayWindow={sameSlot.dayWindow} />
              ) : null}
            </div>
            {/* «البداية حسب اللائحة»: يظهر والعجلةُ مطويّة أيضاً، فيُرى قبل الحفظ ولا يمنعه. */}
            <LadderStartHint days={chosenDays} start={draft.start} length={durationMinutes}
              onPick={time => {
                meter?.mark("wheel");
                const fitted = completeSectionEnd(selectedCourse, chosenDays, time);
                if (fitted) { timeEdited.current = false; flashAutofill(); }
                patch({ start: time, end: fitted || timeOf(Math.max(0, minutesOf(draft.end) + minutesOf(time) - minutesOf(draft.start))) });
              }} />
            {previewCurrent && !liveCheck.checking ? <FitStrip fit={liveCheck.studentFit} graduateImpact={liveCheck.graduateImpact} /> : null}
            {timeOpen ? (
              <div className="qc-time-wheels" id="qc-time-wheels">
                <TimeWheels
                  lengths={wheelLengths(selectedCourse, chosenDays)}
                  endLimit={SCHEDULE_CLOCK_END_TIME}
                  start={draft.start}
                  end={draft.end}
                  onChange={(next) => {
                    meter?.mark("wheel");
                    /* «المدة» بالعجلة تجاوزٌ متعمَّد؛ أما الساعة والدقيقة فتعيدان النهاية إلى النمط. */
                    /* عند معرفة المقرر والأيام، النهاية من النمط حتى لو حملت العجلة مدةً قديمة. */
                    const fitted = completeSectionEnd(selectedCourse, chosenDays, next.start);
                    if (fitted) timeEdited.current = false;
                    if (fitted && fitted !== next.end) flashAutofill();
                    const end = fitted || next.end;
                    patch({ start: next.start, end });
                  }}
                  preferredDuration={regulationChoiceFor(selectedCourse, chosenDays)?.minutes || Number(durationForDay?.(seed.day) || 0)}
                />
                {/* سُلّمُ البدايات للأيام المختارة (م.7/8): الاثنين والأربعاء 8:00، 9:30، 11:00… والبقيةُ على رأس الساعة. */}
                {ladderStartsForDays(chosenDays, undefined, undefined, durationMinutes).length ? (
                  <div className="qc-ladder" role="group" aria-label="بدايات اللائحة">
                    {ladderStartsForDays(chosenDays, undefined, undefined, durationMinutes).map(time => (
                      <button key={time} type="button" dir="ltr" aria-pressed={draft.start === time}
                        data-guide-ignore="يضع بداية الموعد على سُلّم اللائحة؛ لا يحفظ شيئاً"
                        onClick={() => {
                          meter?.mark("wheel");
                          const fitted = completeSectionEnd(selectedCourse, chosenDays, time);
                          if (fitted) { timeEdited.current = false; flashAutofill(); }
                          patch({ start: time, end: fitted || draft.end });
                        }}>{time}</button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        )}

        {!daysLocked ? (
          <div className={`qc-days${autofillFlash ? " is-autofilled" : ""}`} role="group" aria-label="أيام الموعد">
            {DAY_ORDER.map(day => {
              const on = chosenDays.includes(day.key);
              return <button type="button" key={day.key} className={on ? "is-on" : ""} aria-pressed={on}
                data-guide-ignore="ضغط يوم يكمل أيام نمط اللائحة للمقرر؛ لا يحفظ شيئاً"
                onClick={() => toggleDay(day.key)}>{day.short}</button>;
            })}
          </div>
        ) : null}
        {regulationChips.length || fit === "off" ? (
          <RegulationPatternChips compact choices={regulationChips} activeId={regulationChoiceFor(selectedCourse, chosenDays, minutesOf(draft.end) - minutesOf(draft.start))?.id} fit={fit} onPick={applyChoice}
            onApplyBest={!daysLocked && regulationHours(selectedCourse) > 0 && fit === "off" ? applyBest : undefined} autofilled={autofillFlash} />
        ) : null}
      </section>

      {/* ── الخطوات بالترتيب الإلزامي كـ«موعد جديد»: كلُّ خطوةٍ تُفتح بعد التي قبلها ── */}
      <ol className="qc-steps" ref={stepsRef}>
        <li className={`qc-step${courseDone ? " is-done" : " is-current"}`} data-qc-step="course">
          <span className="qc-num" aria-hidden="true">{courseDone ? <Check /> : "1"}</span>
          <div className="qc-step-body qc-course-row">
            <label className="qc-field qc-wide">
              <span>المقرر</span>
              <SearchableSelect
                triggerRef={firstField}
                value={draft.courseId || ""}
                onChange={(picked) => chooseCourse(Number(picked) || 0)}
                options={orderedCourses.map((c) => ({ value: c.AdCourseId, label: c.CourseName, badge: courseOptionBadge([Number(c.AdCourseId)], planBadges), hint: c.CourseCode || undefined, keywords: String(c.CourseCode || "") }))}
                placeholder="اختر المقرر…"
                ariaLabel="المقرر"
                searchPlaceholder="اكتب اسم المقرر أو رمزه"
                className="ss-compact"
              />
            </label>
            <label className="qc-field qc-narrow">
              <span>الشعبة</span>
              <input
                value={draft.scode}
                inputMode="numeric"
                dir="ltr"
                placeholder="01"
                onChange={(e) => { sectionTyped.current = true; patch({ scode: toEnglishDigits(e.target.value) }); }}
              />
            </label>
          </div>
        </li>

        {teacherLocked ? (
          <li className="qc-step is-locked" data-qc-step="teacher" aria-disabled="true">
            <span className="qc-num" aria-hidden="true">2</span>
            <div className="qc-step-body">
              <strong className="qc-step-title">الأستاذ</strong>
              <small className="qc-step-wait">{teacherName ? <><bdi>{teacherName}</bdi> · </> : null}بعد اختيار المقرر</small>
            </div>
            <Lock aria-hidden="true" className="qc-lock" />
          </li>
        ) : (
          <li className={`qc-step${teacherDone ? " is-done" : " is-current"}`} data-qc-step="teacher">
            <span className="qc-num" aria-hidden="true">{teacherDone ? <Check /> : "2"}</span>
            <div className="qc-step-body qc-field qc-teacher">
              <span className="qc-teacher-label">الأستاذ{miniWeek && !(miniTeacherId && miniWeek.isPlaceholder(miniTeacherId)) ? <MiniWeekToggle compact enabled={miniWeekEnabled} onChange={setMiniWeekEnabled} /> : null}</span>
              {lockedTeacher ? (
                <span className="qc-teacher-locked">
                  <UserRound aria-hidden="true" /><b>{teacherName || "أستاذ الطلب"}</b>
                  <PersonChips visiting={isVisiting(draft.instructorId, collegeId, sectionId)} trainee={trainees.has(Number(draft.instructorId))} />
                </span>
              ) : (
                <InstructorPicker
                  value={Number(draft.instructorId) || 0}
                  onChange={(id) => patch({ instructorId: id })}
                  instructors={assignable as any}
                  departmentIds={departmentIds}
                  visitingIds={visitingIds}
                  visitingRosterIds={visitingRosterIds}
                  collegeId={collegeId}
                  sectionId={sectionId}
                  termId={termId}
                  canCreate={false}
                  strictDepartmentOnly
                />
              )}
              {miniWeekNode && !side ? <div className="qc-mini-week">{miniWeekNode}</div> : null}
            </div>
          </li>
        )}

        {placeLocked ? (
          <li className="qc-step is-locked" data-qc-step="place" aria-disabled="true">
            <span className="qc-num" aria-hidden="true">3</span>
            <div className="qc-step-body">
              <strong className="qc-step-title">القاعة</strong>
              <small className="qc-step-wait">{placeSeed ? <><bdi dir="ltr">{placeSeed}</bdi> · </> : null}بعد اختيار الأستاذ</small>
            </div>
            <Lock aria-hidden="true" className="qc-lock" />
          </li>
        ) : (
          <li className={`qc-step${placeDone ? " is-done" : " is-current"}`} data-qc-step="place">
            <span className="qc-num" aria-hidden="true">{placeDone ? <Check /> : "3"}</span>
            <div className="qc-step-body">
              <div className="qc-location">
                <LocationPicker
                  collegeId={collegeId}
                  sectionId={sectionId}
                  termId={termId}
                  showDepartmentHistory={false}
                  courseRoomType={String(selectedCourse?.CourseRoomType || "")}
                  courseTeachingMode={String(selectedCourse?.CourseTeachingMode || "")}
                  seatsNeeded={Number(selectedCourse?.MaxStudent || 0)}
                  value={{AdRoomCode:draft.room,AdRoomHall:draft.hall,buildingId:draft.buildingId,roomId:draft.roomId,locationStatus:draft.locationStatus}}
                  onChange={(location)=>{
                    /* المنتقي يرسل ما تغيّر وحده (اختيارُ القاعة لا يحمل المبنى): يُدمج فوق المسوّدة كما
                       يدمجه «موعد جديد»، وكانت البطاقة تبنيه كاملاً فيمحو اختيارُ القاعة مبناها ورمزه. */
                    const buildingChanged = "buildingId" in location && String(location.buildingId || "") !== String(draft.buildingId || "");
                    setDraft(current => ({
                      ...current,
                      ...("AdRoomCode" in location ? { room: String(location.AdRoomCode || "") } : {}),
                      ...("AdRoomHall" in location ? { hall: String(location.AdRoomHall || "") } : {}),
                      ...("buildingId" in location ? { buildingId: location.buildingId } : {}),
                      ...("roomId" in location ? { roomId: location.roomId } : {}),
                      ...("locationStatus" in location ? { locationStatus: location.locationStatus as QuickDraft["locationStatus"] } : {}),
                      ...(buildingChanged ? { companionRoomId: "", companionRoomLabel: "" } : {}),
                    }));
                  }}
                />
              </div>
              <RoomSwapCard swaps={roomSwapIdeas} busy={swapBusy} mineLabel={selectedCourse?.CourseName || "موعدك"} onApply={swap => void takeRoomSwap(swap)} />
              <CompanionFacilityPicker course={selectedCourse} form={payload}
                onChange={values => patch({ companionRoomId: values.companionRoomId, companionRoomLabel: values.companionRoomLabel })} />
            </div>
          </li>
        )}
      </ol>

      {!hasDifferentTimes && draft.courseId ? (
        <div className="qc-ideas" role="group" aria-label="مقترحات الموعد">
          <div className="slot-advisor">
            <span className="qc-ideas-label">مساعدات</span>
            <button type="button" className="slot-advisor-ask" data-guide-ignore="يقترح أوقاتاً وقاعات دون حفظ" disabled={ideasBusy} onClick={() => void requestIdeas(false)}><Sparkles aria-hidden="true" />اقترح لي وقتاً وقاعة</button>
            <button type="button" className="room-suggest-ask" data-guide-ignore="يقترح قاعات دون حجز" disabled={ideasBusy} onClick={() => void requestIdeas(true)}><DoorOpen aria-hidden="true" />اقترح قاعة متاحة</button>
          </div>
          {ideasBusy ? <small role="status" className="qc-busy"><Loader2 aria-hidden="true" />أبحث…</small> : null}
          {ideas && !ideas.length && !ideasReplaceable.length ? <SuggestionEmpty reason={ideaReason} note={ideasError || "لا توجد اقتراحات متاحة ضمن الشروط المختارة."} /> : null}
          {!ideas && ideasError ? <p className="qc-warn">{ideasError}</p> : null}
          {ideas && (ideas.length || ideasReplaceable.length) ? (
            ideaKind === "room" ? <RoomSuggestionCards suggestions={ideas} label="قاعات مناسبة للموعد" onSelect={takeIdea}
                replaceable={ideasReplaceable} replaceBusy={replaceBusy} onReplaceable={placeholderPick} />
              : <RoomSuggestionCards variant="slot" suggestions={ideas} label="أفضل الأوقات والقاعات" onSelect={takeIdea}
                replaceable={ideasReplaceable} replaceBusy={replaceBusy} onReplaceable={placeholderPick} />
          ) : null}
        </div>
      ) : null}

      <ColleagueHoldNotice clashes={holds.clashes} instructorName={instructorNameOf} className="qc-colleague" />

      {checkable ? (
        <ul className="qc-checks" aria-label="فحص الموعد">
          {verdict.checks.map(check => {
            const Icon = CHECK_ICONS[check.kind];
            const StateIcon = check.state === "ok" ? Check : check.state === "warn" ? AlertTriangle : check.state === "block" ? X : Minus;
            return <li key={check.kind} className={`is-${check.state}`} title={check.details.map(detail => detail.text).join(" · ") || `${check.label}: ${check.word}`}>
              <Icon aria-hidden="true" /><StateIcon aria-hidden="true" className="qc-check-state" /><span>{check.label}</span>
            </li>;
          })}
          {verdict.state === "checking" ? <li className="is-pending"><Loader2 aria-hidden="true" /></li> : null}
        </ul>
      ) : null}
      {blockerMessage ? (
        underHours ? <p className="qc-warn qc-warn-hard qc-warn-hours"><Clock3 aria-hidden="true" /><span>ساعات الشعبة ناقصة</span><bdi dir="ltr">{underHours[1]}/{underHours[2]} د</bdi>
          {labCourse && !seed.instructorRequestId && !hasDifferentTimes ? <button type="button" className="qc-expand lab-hint" onClick={() => onExpand({ ...draft, days: chosenDays, lab: true })}
            data-guide-ignore="ينقل ما اخترته نظرياً إلى المحرر الكامل ويفتح إدخال العملي لبقية الساعات؛ لا يحفظ شيئاً"><FlaskConical aria-hidden="true" />الباقي عملي؟</button> : null}</p>
          : <p className="qc-warn qc-warn-hard"><AlertTriangle aria-hidden="true" />{blockerMessage}</p>
      ) : !digitsOk ? (
        <p className="qc-warn"><AlertTriangle aria-hidden="true" />الرجاء كتابة رقم الشعبة بالأرقام الإنجليزية.</p>
      ) : clash && !previewCurrent ? (
        <p className="qc-warn"><AlertTriangle aria-hidden="true" />{clash}</p>
      ) : null}
      {seed.deferLiveCheck ? <p className="qc-warn" role="status">الأوقات المرتبطة تُفحص معاً على الجدول النهائي قبل تثبيت طلب الأستاذ.</p> : null}

      {/* ── الشريط كـ«موعد جديد»: ما الناقص، ثم الحفظ ── */}
      <footer className="qc-foot">
        <p className="qc-status" data-tone={statusTone} aria-live="polite">
          {missing.length ? <><span className="qc-status-k">ناقص</span>{missing.map(item => <b key={item}>{item}</b>)}</>
            : pendingCheck ? <><Loader2 aria-hidden="true" className="qc-spin" />يفحص الموعد…</>
            : blocked || checkFailed ? <><AlertTriangle aria-hidden="true" />راجع المانع أعلاه</>
            : regulationIssues.length ? <span className="qc-status-regulation" title={regulationIssues.map(issue => `${issue.text} (${issue.article})`).join("\n")}><ShieldAlert aria-hidden="true" />يخالف اللائحة ({[...new Set(regulationIssues.map(issue => issue.article))].join("، ")}) · يُحفظ بتأكيد</span>
            : <><Check aria-hidden="true" />جاهز للحفظ</>}
        </p>
        <div className="qc-actions">
          <button type="button" className="qc-expand" data-guide-ignore="التوسيع ينقل مسودة الموعد إلى المحرر الكامل" disabled={hasDifferentTimes}
            title={hasDifferentTimes ? "الأوقات المختلفة تُراجع وتُعتمد معاً من وارد الأساتذة" : undefined}
            onClick={() => onExpand({ ...draft, days: chosenDays })}>
            <Maximize2 aria-hidden="true" />تفاصيل أكثر
          </button>
          <button type="button" className="qc-cancel" onClick={onCancel}>إلغاء</button>
          <button
            type="button"
            className="qc-create"
            data-guide-ignore="زر الحفظ الأساسي للموعد يخضع للفحص الكامل"
            disabled={!ready || !digitsOk || saving || pendingCheck || blocked || checkFailed}
            onClick={() => onCreate({ ...draft, days: chosenDays })}
            title={ready ? "حفظ الموعد في هذه الخانة" : `أكمل: ${missing.join("، ")}`}
          >
            <Check aria-hidden="true" />{saving ? "أحفظ…" : "احفظ الموعد"}
          </button>
        </div>
      </footer>
    </div>
    {miniWeekNode && side ? (
      <div className="qc-mini-side" ref={sideRef} role="dialog" aria-modal="false" aria-label="أسبوع الأستاذ بجوار الموعد الجديد"
        style={{ left: side.left, top: side.top, width: side.width, maxHeight: side.maxHeight }} onPointerDown={(e) => e.stopPropagation()}>
        {miniWeekNode}
      </div>
    ) : null}
  </>);
}
