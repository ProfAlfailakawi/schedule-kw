/**
 * ── «نبض القاعات» ────────────────────────────────────────────────────────────
 *
 * مباني القسم (أو الكلية) طوابقَ من القاعات، كل قاعةٍ تضيء حين تُشغل ولونها
 * يقول هل تناسب شعبتها. ساعةٌ تتحرّك على اليوم، وأيامٌ يُختار منها، وحرارة
 * أسبوع لكل قاعة. ولرئيس لجنة الجدول وحده: اقتراح قاعةٍ أنسب، و«رتّب قاعاتي»
 * ليومٍ كامل بمراجعةٍ واحدة، والاستعارة من القسم المجاور عبر طلب الاستعارة
 * الموجود. والحفظ يمرّ من مسار النقل المعتاد في الورشة (onSaveMoves) لا غيره.
 *
 * يُحمَّل كسولاً (HallPulseLazy): three.js وهذه الشاشة وأنماطها خارج الحزمة الأولى.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./hallPulse.css";
import {
  FIT_LABEL, PULSE_DAYS, applyPlan, buildPulseModel, clockText, fitClass, fitScore, layoutHalls, metrics,
  occupantsAt, foreignAt, originalAssignment, borrowCandidates, buildingLabelOf, planDay, planMoves, suggestHalls, toggleGroup, weeklyHeat, floorOf, slotStats, busiestMinute,
  type Assignment, type DayPlan, type FitClass, type PulseCourseInput, type PulseDay, type PulseHall, type PulseModel,
  type PulseRegistryInput, type PulseRowInput, type PulseSession,
} from "../../utils/hallPulse";
import { AR, countOf, type ArabicNoun } from "../../utils/arabicCount";
import { FLOOR_ORDINALS, OTHER_FLOOR_LABEL, OTHER_FLOOR_RANK, roomPlaceCompact, roomPlaceLabel } from "../../utils/roomFloor";
import type { FloorMood, HallVisual, InteriorData, PulseScene as PulseSceneType } from "./pulseScene";
import {
  beforeAfter, cinemaLegs, cinemaMinute, cinemaSteps, peakMoment, playbackKind, pressureAt, pressureCurve, seatLayout, soundLevels, worstMoment,
  type CinemaLeg, type HallState, type PressurePoint,
} from "../../utils/hallPulseDay";
import { PulseSound, readSoundChoice, soundAvailable, writeSoundChoice } from "./pulseSound";
import { HOP_FLAG_LABEL, HOP_KIND_LABEL, buildPaths, markerAt, nearerHalls, rankHops, type CohortInput, type Hop, type MovePath } from "../../utils/movementPaths";
import { loadPlanFacts } from "../../utils/planFactsCache";
import { aboutStudents, buildRivers, busiestCrossing, busiestRivers, riverCss, riverLabel, riverLoad, riverRoute, riverSwell, riversAllowed, type River } from "../../utils/studentRivers";
import { checkDay, openCountOf, registrarLayer, requestBlockText, requestLineText, type HallRegistrarEntry, type RegistrarLayer } from "../../utils/hallPulseRegistrar";
import { liveSectionTexts } from "../../utils/registrarCheck";
import { withFullCourseCodes, type RegistrarRequestDoc, type RegistrarRequestItem } from "../../utils/registrarRequest";
import { openMatchReport } from "../../utils/openMatchReport";
import { copyText } from "../../utils/accessCardImage";
import { busiestEveningMinute, eveningFootprint, eveningSummary, floorKeyOf, planEvening, EVENING_START } from "../../utils/hallPulseEvening";
import { councilKey, councilNext, councilTour, type CouncilClosing } from "../../utils/hallPulseCouncil";
import type { FingerprintShape } from "../../utils/deptFingerprint";
import { Building2, Fingerprint, History, Presentation } from "lucide-react";
import BuildingExplorerLazy from "./BuildingExplorerLazy";
import { GrowthStrip, PressureList, TermScrubber, useTermScrub, useTimeline } from "../TermTimeline";
import { repeatedPressure } from "../../utils/termTimeline";
import { registryKeyOfPulseHall, resolvePulseHall, type PulseFocus } from "../../utils/pulseLink";
import PulseCouncil from "./PulseCouncil";
import { usePulseSealMoment } from "../ApprovalSeal";
import { isPhoneDevice } from "../../utils/workspaceSize";
import {
  affectedPaths, dropStatus, dropStatuses, moveTargets, netWhatIf, pushWhatIf, revalidateWhatIf, tightCount, undoWhatIf, whatIfGuard, whatIfImpact, whatIfPlan,
  type DropStatus, type DropTone, type WhatIfMove,
} from "../../utils/pulseWhatIf";

export interface HallPulseMove {
  row: unknown;
  sessionId: number;
  building: string;
  hall: string;
  roomId?: string;
  buildingId?: string;
}

export interface HallPulseProps {
  context: "workshop" | "report" | "dean";
  collegeId: number;
  sectionId: number;
  termId: number;
  rows?: readonly PulseRowInput[];
  courses?: readonly PulseCourseInput[];
  instructorName?: (id: number) => string;
  /** رئيس لجنة الجدول (الشاشة 7) في الورشة وحده. */
  canSave?: boolean;
  practice?: boolean;
  onSaveMoves?: (moves: HallPulseMove[]) => Promise<boolean>;
  heading?: string;
  /** الهاتف في الورشة: مجسّمٌ للقراءة بلوحةٍ سفلية (قاعدة الهاتف: العروض الواسعة للقراءة). */
  phone?: boolean;
  /** طبقة التسجيل بلا فحصٍ محفوظ: اختصارٌ إلى «افحص جدول التسجيل» الموجود (لمن يملك رفعه، وليس على الهاتف). */
  onOpenRegistrarCheck?: () => void;
  /** «البصمة باب للنبض»: قاعةٌ ويومٌ وساعة تُفتح عليها الشاشة مرةً واحدة، والكاميرا تطير إليها. */
  focus?: PulseFocus | null;
  /** يُبلَّغ حين يُطبَّق الطلب، فلا يعود مع تركيبٍ لاحق. */
  onFocusDone?: () => void;
  /** «في البصمة»: من لوحة القاعة إلى حلقتها في بصمة القسم (لمن يرى البصمة، وبقسمٍ محدّد). */
  onOpenFingerprint?: (hallKey: string) => void;
}

const MOVE: ArabicNoun = { one: "نقلة", two: "نقلتان", few: "نقلات", many: "نقلة" };
const DIFF: ArabicNoun = { one: "فرق", two: "فرقان", few: "فروق", many: "فرقاً" };
const FLOOR_NOUN: ArabicNoun = { one: "طابق", two: "طابقان", few: "طوابق", many: "طابقاً" };
/** لون طبقة التسجيل: بنفسجيٌّ هادئ لا يشبه ألوان الملاءمة ولا النحاسي ولا مسارات التنقّل. */
const REG_HEX = 0x8c6cff;
const FIT_HEX: Record<FitClass, number> = { pressed: 0xf0674f, full: 0xf0b24a, fit: 0x4fd3a1, wide: 0x6aa9d8, unknown: 0xa8b5af };
/** شكلٌ مع كل لون: لا يُعتمد على اللون وحده (عمى الألوان، والوضع الداكن). */
export const FIT_GLYPH: Record<FitClass, string> = { pressed: "▲", full: "■", fit: "●", wide: "◆", unknown: "?" };
const FIT_TOKEN: Record<FitClass, string> = { pressed: "pressed", full: "full", fit: "fit", wide: "wide", unknown: "unknown" };
/** «ماذا لو، باللمس»: ألوان الإفلات بألوان الملاءمة نفسها، وشكلٌ مع كل لون. */
const DROP_HEX: Record<Exclude<DropTone, "same">, number> = { green: FIT_HEX.fit, amber: FIT_HEX.full, red: FIT_HEX.pressed };
const DROP_GLYPH: Record<DropTone, string> = { green: "●", amber: "■", red: "✕", same: "○" };
const CHANGE: ArabicNoun = { one: "تغيير", two: "تغييران", few: "تغييرات", many: "تغييراً" };
const COHORT: ArabicNoun = { one: "دفعة", two: "دفعتان", few: "دفعات", many: "دفعة" };
const CROSSING: ArabicNoun = { one: "ممرّ", two: "ممرّان", few: "ممرّات", many: "ممرّاً" };
const HINT_KEY = "hall-pulse-hint-v1";
const n = (v: number) => Math.round(v).toLocaleString("ar-KW-u-nu-latn");
const weekRamp = (t: number) => {
  /* حرارة الأسبوع: من الزجاج الهادئ إلى النحاسي. */
  const a = [0x2a, 0x6b, 0x5c], b = [0xe2, 0xbd, 0x76];
  const k = Math.max(0, Math.min(1, t));
  return (Math.round(a[0] + (b[0] - a[0]) * k) << 16) | (Math.round(a[1] + (b[1] - a[1]) * k) << 8) | Math.round(a[2] + (b[2] - a[2]) * k);
};

/** سماء المسرح تتبع الساعة: فجرٌ أزرق، وظهرٌ أخضر صافٍ، وغروبٌ دافئ — بالرموز الليلية نفسها في الوضعين. */
function skyAt(minute: number, start: number, end: number): { top: string; mid: string } {
  const t = Math.max(0, Math.min(1, (minute - start) / Math.max(1, end - start)));
  const stops: Array<[number, number[], number[]]> = [
    [0, [0x23, 0x45, 0x5c], [0x10, 0x2c, 0x2c]],
    [0.45, [0x1f, 0x5a, 0x4e], [0x0d, 0x26, 0x21]],
    [1, [0x5a, 0x37, 0x3c], [0x14, 0x21, 0x22]],
  ];
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, a0, b0] = stops[i], [t1, a1, b1] = stops[i + 1];
  const k = (t - t0) / Math.max(1e-6, t1 - t0);
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(" ")})`;
  return { top: mix(a0, a1), mid: mix(b0, b1) };
}

function readHint(): boolean { try { return window.localStorage.getItem(HINT_KEY) === "1"; } catch { return false; } }
function writeHint() { try { window.localStorage.setItem(HINT_KEY, "1"); } catch { /* تصفّحٌ خاص */ } }
const prefersReduced = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

function todayDefaults(dayStart: number, dayEnd: number): { day: PulseDay; minute: number } {
  const now = new Date();
  const idx = now.getDay(); // 0 الأحد
  const minute = now.getHours() * 60 + now.getMinutes();
  if (idx <= 4 && minute >= dayStart && minute < dayEnd) return { day: PULSE_DAYS[idx].key, minute: minute - (minute % 5) };
  return { day: PULSE_DAYS[idx <= 4 ? idx : 0].key, minute: Math.max(dayStart, Math.min(dayEnd - 5, 10 * 60)) };
}

interface BarterOpportunity {
  id: string; roomId: string; buildingId: string; roomCode: string; roomHall: string; day: string; startTime: string; endTime: string;
  ownerSectionName: string; ownerCollegeName: string; roomType?: string; fit?: { capacity?: number; specialised?: boolean };
}
interface BorrowState {
  sessionId: number;
  stage: "loading" | "pick" | "none" | "form" | "sending" | "sent" | "approved" | "error";
  options: Array<{ roomId: string; buildingId: string; roomCode: string; roomHall: string; capacity: number | null; owner: string; opportunities: BarterOpportunity[] }>;
  others: Array<{ roomId: string; roomCode: string; roomHall: string; capacity: number | null }>;
  pick?: string;
  error?: string;
  requestIds?: string[];
}

const NO_COHORTS: CohortInput[] = [];
const minutesOf = (value: string) => { const [h, m] = String(value || "").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

/*
 * «آلة الزمن» (FR-SCH-102): مواعيد فصلٍ سابق وإشغاله تُقرأ حين يصل إليه الشريط وحده،
 * وتُحفظ دقيقةً لكل نطاق. للقراءة: لا ترتيب ولا «ماذا لو» ولا ضمّ مساء ولا حفظ.
 */
const pastTermCache = new Map<string, { at: number; value: Promise<{ rows: PulseRowInput[]; load: any } | null> }>();
function readPastTerm(collegeId: number, sectionId: number, termId: number, roomIds: readonly string[]): Promise<{ rows: PulseRowInput[]; load: any } | null> {
  const key = `${collegeId}:${sectionId}:${termId}`;
  const hit = pastTermCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  const get = (url: string) => fetch(url, { credentials: "include" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
  const lq = new URLSearchParams(q);
  if (roomIds.length) lq.set("roomIds", roomIds.slice(0, 400).join(","));
  const value = Promise.all([get(`/api/schedules?${q}`), get(`/api/reports/room-load?${lq}`)])
    .then(([rows, load]) => (Array.isArray(rows) ? { rows: rows as PulseRowInput[], load } : null));
  pastTermCache.set(key, { at: Date.now(), value });
  value.then(result => { if (!result) pastTermCache.delete(key); });
  return value;
}

export default function HallPulse(props: HallPulseProps) {
  const { context, collegeId, sectionId, termId } = props;
  const canSaveRole = Boolean(props.canSave && props.onSaveMoves && context === "workshop");
  /* ── آلة الزمن: الشريط في ورشة القسم على الشاشة الواسعة، ولمن يرى بصمة القسم وحده (البوابة نفسها على الخادم) ── */
  const tmAllowed = context === "workshop" && sectionId > 0 && termId > 0 && !props.phone;
  const timeline = useTimeline({ collegeId, sectionId, termId }, tmAllowed);
  const tmTerms = useMemo(() => timeline || [], [timeline]);
  const [tmOpen, setTmOpen] = useState(false);
  /* مفتاح كل فصلٍ سابق يحمل الكلية والقسم: تبديل القسم والمشهد قائم لا يُبقي صفوف القسم السابق. */
  const pastKey = useCallback((term: number) => `${collegeId}:${sectionId}:${term}`, [collegeId, sectionId]);
  const [pastLoaded, setPastLoaded] = useState<ReadonlyMap<string, { rows: PulseRowInput[]; load: any }>>(new Map());
  const pastLoadedRef = useRef(pastLoaded);
  pastLoadedRef.current = pastLoaded;
  useEffect(() => { setPastLoaded(new Map()); }, [collegeId, sectionId]);
  const tmReady = useCallback((index: number) => { const t = tmTerms[index]; return !t || t.current || pastLoadedRef.current.has(pastKey(t.termId)); }, [tmTerms, pastKey]);
  const tmReduced = useMemo(prefersReduced, []);
  const tmScrub = useTermScrub(tmTerms.length, { reduced: tmReduced, ready: tmReady, perTermMs: 1500 });
  const tmNear = tmOpen ? tmTerms[tmScrub.point.nearest] || null : null;
  /* الفصل المعروض: 0 = الجاري. */
  const viewTermId = tmNear && !tmNear.current ? tmNear.termId : 0;
  const past = viewTermId > 0;
  const canSave = canSaveRole && !past;
  /* «مستكشف المباني» (FR-SCH-105): المكان مبنىً يُفتح أدواراً فقاعات — للقراءة، بالنموذج نفسه. */
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [registry, setRegistry] = useState<PulseRegistryInput | null>(null);
  const [roomLoad, setRoomLoad] = useState<any>(null);
  const [ownRows, setOwnRows] = useState<PulseRowInput[] | null>(null);
  const [ownCourses, setOwnCourses] = useState<PulseCourseInput[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  /* ── البيانات: سجلّ المواقع (السعة والنوع) وإشغال الجهات الأخرى، والصفوف إن لم تُعطَ ── */
  useEffect(() => {
    if (!collegeId || !termId) { setLoading(false); return; }
    const controller = new AbortController();
    const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId || 0), termId: String(termId) });
    const get = (url: string) => fetch(url, { credentials: "include", signal: controller.signal }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    setLoading(true); setLoadError("");
    /* السجل أولاً، ثم إشغال قاعاته كلها (لا قاعات النطاق وحدها): قاعةٌ لم يُدرَّس فيها
       القسم بعد قد يشغلها قسمٌ آخر، فلا تُقترح فارغةً قبل أن يُعرف وقتها. */
    const registryRead = get(`/api/location-registry?${q}`);
    const loadRead = registryRead.then(reg => {
      const ids = (Array.isArray(reg?.rooms) ? reg.rooms : []).map((room: any) => String(room?.id || "")).filter(Boolean).slice(0, 400);
      const lq = new URLSearchParams(q);
      if (ids.length) lq.set("roomIds", ids.join(","));
      return get(`/api/reports/room-load?${lq}`);
    });
    Promise.all([
      registryRead,
      loadRead,
      props.rows ? Promise.resolve(null) : get(`/api/schedules?${new URLSearchParams({ termId: String(termId), collegeId: String(collegeId), ...(sectionId ? { sectionId: String(sectionId) } : {}) })}`),
      props.courses ? Promise.resolve(null) : get(sectionId ? `/api/courses?sectionId=${sectionId}` : "/api/courses"),
    ]).then(([reg, load, rows, courses]) => {
      if (controller.signal.aborted) return;
      setRegistry(reg); setRoomLoad(load);
      if (!props.rows) { if (Array.isArray(rows)) setOwnRows(rows); else setLoadError("تعذّرت قراءة مواعيد النطاق."); }
      if (!props.courses) setOwnCourses(Array.isArray(courses) ? courses : []);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collegeId, sectionId, termId, Boolean(props.rows), Boolean(props.courses)]);

  /* آلة الزمن: الفصل الذي يقف عليه الشريط ومجاوراه يُقرأ كسولاً (التالي في الرحلة قبل الوصول إليه). */
  useEffect(() => {
    if (!tmOpen || !registry || tmTerms.length < 2) return;
    const ids = (Array.isArray((registry as any)?.rooms) ? (registry as any).rooms : []).map((room: any) => String(room?.id || "")).filter(Boolean);
    const wanted = [tmScrub.point.from, tmScrub.point.to, ...(tmScrub.playing ? [tmScrub.point.to + 1] : [])]
      .map(i => tmTerms[i]).filter(t => t && !t.current && !pastLoadedRef.current.has(pastKey(t.termId)));
    for (const t of wanted) {
      const key = pastKey(t!.termId);
      readPastTerm(collegeId, sectionId, t!.termId, ids).then(data => {
        if (data) setPastLoaded(current => (current.has(key) ? current : new Map(current).set(key, data)));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tmOpen, registry, tmTerms, tmScrub.point.from, tmScrub.point.to, tmScrub.playing, collegeId, sectionId]);
  /* ما لم تصل مواعيد الفصل المطلوب يبقى آخر فصلٍ وصل على المشهد، فلا يفرغ ولا يومض. */
  const lastPast = useRef<{ rows: PulseRowInput[]; load: any } | null>(null);
  const lastPastScope = useRef("");
  if (lastPastScope.current !== `${collegeId}:${sectionId}`) { lastPastScope.current = `${collegeId}:${sectionId}`; lastPast.current = null; }
  const pastNow = past ? pastLoaded.get(pastKey(viewTermId)) || lastPast.current : null;
  if (pastNow) lastPast.current = pastNow;
  if (!past) lastPast.current = null;
  const rows = pastNow ? pastNow.rows : props.rows || ownRows || [];
  const effLoad = pastNow ? pastNow.load : roomLoad;
  const courses = props.courses || ownCourses || [];
  const model: PulseModel = useMemo(() => buildPulseModel({
    rows, courses, registry, roomLoad: effLoad, instructorName: props.instructorName,
    dayStart: Number(effLoad?.dayStart) || 8 * 60, dayEnd: Number(effLoad?.dayEnd) || 20 * 60,
    includeUnusedRegistryHalls: Boolean(sectionId),
    requireOccupancyCheck: true,
  }), [rows, courses, registry, effLoad, props.instructorName, sectionId]);
  const original = useMemo(() => originalAssignment(model), [model]);
  const narrow = useNarrow();
  /* الهاتف (ومنه iPhone Duo مفتوحاً): لا «وضع العرض» — العرض لجهاز العرض في الاجتماع. */
  const phoneDevice = useMemo(isPhoneDevice, []);
  /* المخطّط المكاني يتبع قاعات الفصل الجاري وحدها: نقلةٌ تُحفظ أو فصلٌ سابق في «آلة الزمن» يغيّر الألوان لا المباني،
     فلا يُعاد بناء المشهد ولا يضيع منظر المستخدم؛ قاعةٌ لم تعد في السجل (tx:) من فصلٍ سابق لا تُضاف إليه. */
  const currentRows = props.rows || ownRows || [];
  const sceneModel: PulseModel = useMemo(() => (pastNow ? buildPulseModel({
    rows: currentRows, courses, registry, roomLoad, instructorName: props.instructorName,
    dayStart: Number(roomLoad?.dayStart) || 8 * 60, dayEnd: Number(roomLoad?.dayEnd) || 20 * 60,
    includeUnusedRegistryHalls: Boolean(sectionId), requireOccupancyCheck: true,
  }) : model), [pastNow ? 1 : 0, currentRows, courses, registry, roomLoad, props.instructorName, sectionId, model]);
  const hallsKey = sceneModel.halls.map(h => `${h.key}:${h.floor}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => layoutHalls(sceneModel.halls, narrow ? { perRow: 4, cols: 1 } : { perRow: sceneModel.halls.length > 60 ? 10 : 6 }), [hallsKey, narrow]);

  const defaults = useMemo(() => todayDefaults(model.dayStart, model.dayEnd), [model.dayStart, model.dayEnd]);
  const [day, setDay] = useState<PulseDay | "week">(defaults.day);
  const [minute, setMinute] = useState(defaults.minute);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<{ sessionId: number; from: string; to: string } | null>(null);
  const [plan, setPlan] = useState<DayPlan | null>(null);
  /* الخطة المعروضة: «رتّب قاعاتي» أو «ضمّ المساء» — المراجعة والحفظ واحد. */
  const [planKind, setPlanKind] = useState<"arrange" | "evening" | "whatif">("arrange");
  /* «ماذا لو، باللمس» (FR-SCH-101): نقلاتٌ تُعاين قبل أي حفظ، والشعبة المحمولة الآن، وقائمة «انقل إلى…». */
  const [whatIf, setWhatIf] = useState<WhatIfMove[]>([]);
  const [carry, setCarry] = useState<{ sessionId: number; from: string; over: string | null } | null>(null);
  const carryRef = useRef(carry);
  carryRef.current = carry;
  const [moveListFor, setMoveListFor] = useState<number | null>(null);
  const [reject, setReject] = useState<{ text: string; x: number; y: number; at: number } | null>(null);
  const dropMapRef = useRef<Map<string, DropStatus> | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tipAt = useRef({ x: 0, y: 0 });
  const rejectRef = useRef<HTMLDivElement>(null);
  /* الشريحتان تُوضعان بعد كل رسم (يتغيّر عرضهما مع النص) فلا تخرجان من حافة المسرح. */
  React.useLayoutEffect(() => { placeChip(tipRef.current, tipAt.current.x, tipAt.current.y); if (reject) placeChip(rejectRef.current, reject.x, reject.y); });
  /* نقلاتٌ ذهبت إلى المراجعة: «رجوع إلى التعديل» أو تغيير اليوم يعيدها مكدّساً كما كانت. */
  const whatIfBackup = useRef<WhatIfMove[] | null>(null);
  /* «وضع العرض»: جولةٌ بملء الشاشة للقراءة وحدها؛ ما قبلها يُستعاد عند الخروج. */
  const [council, setCouncil] = useState<{ index: number; paused: boolean } | null>(null);
  const [councilFilm, setCouncilFilm] = useState<{ scope: string; closing: CouncilClosing | null; mark: FingerprintShape | null } | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const councilBack = useRef<{ minute: number; day: PulseDay | "week"; selected: string | null } | null>(null);
  const councilFull = useRef(false);
  const [planRev, setPlanRev] = useState(0);
  const [planBefore, setPlanBefore] = useState<ReturnType<typeof metrics> | null>(null);
  const [freeGlow, setFreeGlow] = useState(false);
  const [walk, setWalk] = useState(0);
  const [say, setSay] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [borrow, setBorrow] = useState<BorrowState | null>(null);
  const [hintSeen, setHintSeen] = useState(readHint);
  const reduced = useMemo(prefersReduced, []);
  const [flat, setFlat] = useState(reduced);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [mode, setMode] = useState<"halls" | "paths">("halls");
  /* «حركة الطلبة» (FR-SCH-103): طبقةٌ فوق القاعات أو المسارات، لا وضعٌ ثالث — فتجري مع العرض و«ماذا لو». */
  const [riversOn, setRiversOn] = useState(false);
  const [pathId, setPathId] = useState<string | null>(null);
  const [nearFor, setNearFor] = useState<string | null>(null);
  /* «اللوحة تتنفّس»: على الهاتف والدوو لوحةٌ سفلية بثلاث وقفات — سطرٌ واحد، ونصف، وكاملة — والمجسّم يأخذ الباقي. */
  const sheetMode = useSheetMode();
  const [sheet, setSheet] = useState<SheetDetent>("peek");
  const openSheet = () => setSheet(s => (s === "peek" ? "half" : s));
  const [infoOpen, setInfoOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [hallTab, setHallTab] = useState<HallTab>("now");
  /* «بلا قاعة»: شارةٌ على المسرح تفتح قائمتها في اللوحة، لا بطاقاتٌ مكدّسة. */
  const [reqOpen, setReqOpen] = useState(false);
  const [exploded, setExploded] = useState(false);
  /* «اليوم يمرّ أمامك»: off لا عرض، run يجري، worst واقفٌ عند أشدّ لحظة، end انتهى اليوم. */
  const [cine, setCine] = useState<"off" | "run" | "worst" | "end">("off");
  const cineRef = useRef<{ legs: CinemaLeg[]; leg: number; t0: number; steps: number[]; idx: number; stop: number | null } | null>(null);
  const [soundOn, setSoundOn] = useState(readSoundChoice);
  const soundRef = useRef<PulseSound | null>(null);
  const canSound = useMemo(soundAvailable, []);
  /* «قبل وبعد بسحبة»: موضع الفاصل من يسار المشهد؛ يساره «بعد الترتيب» ويمينه «الآن». */
  const [split, setSplit] = useState(0.5);
  /* «القاعة من الداخل». */
  const [insideKey, setInsideKey] = useState<string | null>(null);
  const viewDay: PulseDay = day === "week" ? defaults.day : day;
  /* مسارات التنقّل لرئيس اللجنة ورئيس القسم (الورشة) وللعميد وحدهم؛ لا تظهر في عدسة التقارير. */
  const pathsAllowed = context === "workshop" || context === "dean";
  /* حركة الطلبة لمن يرى المسارات نفسها، لا غيرهم. */
  const riversOk = riversAllowed(context);

  /* ── طبقة التسجيل: آخر تقرير مطابقةٍ محفوظ للقسم والفصل، محسوباً على جدولنا الآن (/live) ──
     البوابة بوابة التقرير نفسها على الخادم (mayReadRequests ونطاق القسم): قائمةٌ تُرفض = لا زرّ. */
  const regScope = `${collegeId}|${sectionId || 0}|${termId}`;
  const regContext = (context === "workshop" || context === "dean") && Boolean(sectionId) && Boolean(termId);
  const [regDocs, setRegDocs] = useState<{ scope: string; docs: RegistrarRequestDoc[] } | null>(null);
  const [regOn, setRegOn] = useState(false);
  const [regLive, setRegLive] = useState<{ id: string; items: RegistrarRequestItem[]; at: string } | null>(null);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const regList = regDocs && regDocs.scope === regScope ? regDocs.docs : null;
  const regDoc = regList?.[0] || null;
  /* تغيّر القسم أو الفصل يطفئ الطبقة؛ وتشغيلها يعيد قراءة القائمة (فحصٌ حُفظ للتوّ من «ارفع ملف التسجيل» يظهر بلا مغادرة). */
  const [regReload, setRegReload] = useState(0);
  useEffect(() => { setRegOn(false); setRegLive(null); setRegError(""); }, [regScope, regContext]);
  useEffect(() => {
    if (!regContext) return;
    let live = true;
    const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
    fetch(`/api/schedules/registrar-requests?${q}`, { credentials: "include", cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(body => { if (live && Array.isArray(body?.requests)) setRegDocs({ scope: regScope, docs: body.requests as RegistrarRequestDoc[] }); })
      .catch(() => { /* طبقةٌ إضافية: تعذّرها لا يُسقط المجسّم */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regScope, regContext, regReload]);
  /* بصمة الجدول: نقلةٌ تُحفظ أو تعديلٌ في الورشة يعيد قراءة التقرير على الجدول الجديد (بتأخيرٍ قصير). */
  const rowsStamp = useMemo(() => rows.map(r => `${r.id}:${r.rev ?? ""}:${r.roomId || ""}:${r.AdRoomHall || ""}:${r.fstarttime || ""}:${r.AdInstructorId || ""}`).join("|"), [rows]);
  useEffect(() => {
    if (!regOn || !regDoc) return;
    let live = true;
    setRegLoading(true); setRegError("");
    const timer = window.setTimeout(() => {
      fetch(`/api/schedules/registrar-requests/${encodeURIComponent(regDoc.id)}/live`, { credentials: "include", cache: "no-store" })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error("تعذّرت قراءة تقرير المطابقة."))))
        .then(body => {
          if (!live) return;
          /* بلا صفوفٍ محفوظة ولا ما سُوّي: البنود كما حُفظت (ويُسقط ما سوّيناه بعدها هنا أيضاً). */
          const items: RegistrarRequestItem[] = Array.isArray(body?.live?.items) ? body.live.items : body?.reason === "empty" ? [] : regDoc.items || [];
          setRegLive({ id: regDoc.id, items, at: String(body?.live?.at || regDoc.at) });
        })
        .catch((error: any) => { if (live) setRegError(String(error?.message || "تعذّرت قراءة تقرير المطابقة.")); })
        .finally(() => { if (live) setRegLoading(false); });
    }, regLive?.id === regDoc.id ? 900 : 0);
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regOn, regDoc?.id, rowsStamp]);
  const regTexts = useMemo(() => {
    if (!regOn) return undefined;
    /* المكان والزمان وحدهما يُسوّيان هنا: اسم الأستاذ يحكم فيه الخادم بأسمائه، فلا يُعاد كتابة سطر الطلب باسمٍ مختصر. */
    const courseCodeById = new Map<number, string>(courses.map(c => [Number(c.AdCourseId), String((c as any).CourseCode || "").trim()]));
    const texts = liveSectionTexts(rows as any[], { courseCodeById });
    for (const [key, value] of texts) texts.set(key, { ...value, instructor: "—" });
    return texts;
  }, [regOn, rows, courses]);
  const regLayer: RegistrarLayer | null = useMemo(() => {
    if (!regOn || !regLive || regLive.id !== regDoc?.id) return null;
    const codeOf = new Map<number, string>(courses.map(c => [Number(c.AdCourseId), String((c as any).CourseCode || "").trim()]));
    return registrarLayer(model, regLive.items, { courseCodeOf: id => codeOf.get(id) || "", texts: regTexts });
  }, [regOn, regLive, regDoc?.id, model, courses, regTexts]);

  /* جولة المجلس من الجدول الأصلي لليوم المعروض، والخطة التي تُعاين في خطوتها (بلا حفظ). */
  const filmScope = `${context}|${collegeId}|${sectionId || 0}|${termId}`;
  const councilClosing = councilFilm && councilFilm.scope === filmScope ? councilFilm.closing : null;
  const councilOn = Boolean(council);
  /* الشاشة العريضة: التعليق في جانبٍ والمباني في الآخر؛ وما دون 900 التعليق أسفلها بعرضها فلا إزاحة. */
  const councilWide = councilOn && !narrow && typeof window !== "undefined" && window.innerWidth > 900;
  /* منتصف المستطيل الحرّ أفقياً (نسبةً من اللوحة): فيه يقف فاصل «قبل وبعد» في المجلس. */
  const councilMidRef = useRef(0.5);
  /* القياس يقع بعد رسم الخطوة، فيُحفظ في حالةٍ أيضاً ليتبعه الفاصل متى تغيّر (لا القيمة السابقة). */
  const [councilMid, setCouncilMid] = useState(0.5);
  const splitAnimating = useRef(false);
  const tour = useMemo(() => (councilOn ? councilTour(model, original, viewDay, { dayLabel: PULSE_DAYS.find(x => x.key === viewDay)!.label, closing: councilClosing, college: context === "dean" && !sectionId }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [councilOn, model, original, viewDay, councilClosing]);
  const councilStep = council && tour ? tour.steps[Math.min(council.index, tour.steps.length - 1)] || null : null;
  const councilPlan = councilStep && tour ? (councilStep.plan === "arrange" ? tour.arrange : councilStep.plan === "evening" ? tour.evening.plan : null) : null;
  const activePlan = council ? councilPlan : plan;
  const activeKind: "arrange" | "evening" | "whatif" = council ? (councilStep?.plan === "evening" ? "evening" : "arrange") : planKind;
  const assignment: Assignment = useMemo(() => {
    const a = applyPlan(original, activePlan);
    if (pending && !councilOn) a.set(pending.sessionId, pending.to);
    /* «ماذا لو، باللمس»: نقلات المعاينة فوق الجدول (المجلس يعرض الأصل وحده). */
    if (!councilOn) for (const mv of whatIf) a.set(mv.sessionId, mv.to);
    return a;
    // planRev: تبديل نقلة داخل الخطة نفسها.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, activePlan, planRev, pending, councilOn, whatIf]);
  const occ = useMemo(() => occupantsAt(model, assignment, viewDay, minute), [model, assignment, viewDay, minute]);
  const heat = useMemo(() => weeklyHeat(model, assignment), [model, assignment]);
  const whatIfNet = useMemo(() => netWhatIf(model, original, whatIf), [model, original, whatIf]);
  const selHall = selected ? model.hallByKey.get(selected) || null : null;
  const selSession = selected ? occ.get(selected) || null : null;
  const suggestions = useMemo(() => (selSession && !plan && !pending ? suggestHalls(model, assignment, selSession.id) : []), [model, assignment, selSession, plan, pending]);

  /* ── أول ما يُرى: أزحم لحظةٍ في اليوم المختار، لا ساعةٌ فارغة ── */
  const autoDayRef = useRef<string>("");
  useEffect(() => {
    if (day === "week" || !model.sessions.length) return;
    const key = `${day}|${model.sessions.length}`;
    if (autoDayRef.current.startsWith(`${day}|`) ) return;
    autoDayRef.current = key;
    if (occupantsAt(model, original, day, minute).size) return;
    const best = busiestMinute(model, original, day);
    if (best != null) setMinute(best + 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, model]);

  /* ── الساعة تمشي ── */
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
      setMinute(m => { const next = m + dt * 36; return next >= model.dayEnd - 5 ? model.dayStart : next; });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, model.dayStart, model.dayEnd]);
  const minuteShown = Math.floor(minute / 5) * 5;

  /* ── «اليوم يمرّ أمامك»: منحنى الضغط، وأشدّ لحظة، وعرضٌ من ثلاثين ثانية يقف عندها ── */
  const curve: PressurePoint[] = useMemo(() => (day === "week" ? [] : pressureCurve(model, assignment, viewDay)), [model, assignment, viewDay, day]);
  const worst = useMemo(() => (day === "week" ? null : worstMoment(model, assignment, viewDay, curve)), [model, assignment, viewDay, day, curve]);
  /* «ماذا لو»: منحنى اليوم قبل النقلات، فيُرى أين زال الضغط (أو ظهر) تحت الخط. */
  const curveBefore: PressurePoint[] | null = useMemo(() => (day === "week" || !whatIf.length || activePlan ? null : pressureCurve(model, original, viewDay)), [model, original, viewDay, day, whatIf.length, activePlan]);
  const peak = useMemo(() => peakMoment(curve), [curve]);
  const nowPoint = useMemo(() => (day === "week" ? null : pressureAt(model, assignment, viewDay, minute)), [model, assignment, viewDay, minute, day]);
  const startCinema = () => {
    if (day === "week") return;
    setPlaying(false); setPending(null); setFreeGlow(false); setInsideKey(null); setSelected(null); setWalk(0); setRegOn(false);
    cineRef.current = {
      legs: cinemaLegs(model.dayStart, model.dayEnd, worst ? worst.minute : null), leg: 0, t0: performance.now(),
      steps: cinemaSteps(model.dayStart, model.dayEnd, worst ? worst.minute : null), idx: 0, stop: worst ? worst.minute : null,
    };
    setMinute(model.dayStart);
    setCine("run");
    if (soundOn) { soundRef.current = soundRef.current || new PulseSound(); soundRef.current.start(); }
    announce("اليوم يمرّ أمامك في ثلاثين ثانية: الشمس تتحرّك، والقاعات تضيء وتخفت، والعرض يقف عند أشدّ لحظة ضغط.");
  };
  const continueCinema = () => {
    const st = cineRef.current;
    if (!st) return;
    st.leg = Math.min(st.legs.length - 1, 1); st.t0 = performance.now(); st.stop = null;
    setSelected(null);
    setCine("run");
    if (soundOn) { soundRef.current = soundRef.current || new PulseSound(); soundRef.current.start(); }
  };
  const closeCinema = () => {
    setCine("off");
    /* لا يُترك القارئ على آخر اليوم الفارغ: يعود إلى أشدّ لحظة أو ذروة الحضور. */
    const back = worst ? worst.minute : peak ? peak.minute : null;
    if (back != null) setMinute(back + 5);
  };
  useEffect(() => {
    if (cine !== "run") return;
    const st = cineRef.current;
    if (!st) { setCine("off"); return; }
    const arrive = (m: number) => {
      setMinute(m);
      if (st.stop != null && Math.abs(m - st.stop) < 0.01) { setCine("worst"); return true; }
      if (m >= model.dayEnd - 5 - 0.01) { setCine("end"); return true; }
      return false;
    };
    if (reduced) {
      /* تقليل الحركة: خطواتٌ لا انزلاق، ولا حركة كاميرا. أشدّ لحظةٍ في أول اليوم يُوقف عندها قبل أي خطوة. */
      if (st.stop != null && st.steps[st.idx] === st.stop && arrive(st.steps[st.idx])) return;
      const timer = window.setInterval(() => {
        /* الخطوات انتهت: العرض ينتهي صراحةً ولا يعيد خطوته الأخيرة. */
        if (st.idx >= st.steps.length - 1) { window.clearInterval(timer); setMinute(model.dayEnd - 5); setCine("end"); return; }
        st.idx += 1;
        if (arrive(st.steps[st.idx])) window.clearInterval(timer);
      }, 800);
      return () => window.clearInterval(timer);
    }
    let raf = 0;
    const span = Math.max(1, model.dayEnd - 5 - model.dayStart);
    const step = (now: number) => {
      const leg = st.legs[st.leg];
      const elapsed = (now - st.t0) / 1000;
      const done = elapsed >= leg.seconds;
      const m = done ? leg.to : cinemaMinute(leg, elapsed);
      sceneRef.current?.cinema((m - model.dayStart) / span);
      if (done) { arrive(leg.to); return; }
      setMinute(m);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cine, reduced, model.dayStart, model.dayEnd]);
  /* النغمة: تجري مع العرض وحده، وتعلو مع الازدحام؛ تسكت حين يقف أو يُخفى التبويب أو تُغلق الشاشة. */
  useEffect(() => { if (cine !== "run") soundRef.current?.stop(); }, [cine]);
  /* العرض للمجسّم وحده: الانتقال إلى المسطّح أو إلى المسارات أثناءه ينهيه، فلا يقف عند تعليقٍ لا يُرى. */
  useEffect(() => { if (cine !== "off" && playbackKind({ mode, flat }) !== "cinema") setCine("off"); }, [cine, mode, flat]);
  useEffect(() => {
    if (cine !== "run" || !nowPoint) return;
    const lv = soundLevels(nowPoint, peak ? peak.students : 0);
    soundRef.current?.set(lv.crowd, lv.tension);
  }, [cine, nowPoint, peak]);
  useEffect(() => {
    const onHide = () => { if (document.hidden) { soundRef.current?.stop(); setPlaying(false); setCine(c => (c === "run" ? "off" : c)); } };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); soundRef.current?.dispose(); soundRef.current = null; };
  }, []);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next); writeSoundChoice(next);
    if (!next) soundRef.current?.stop();
    else if (cine === "run") { soundRef.current = soundRef.current || new PulseSound(); soundRef.current.start(); }
  };

  /* ── الألوان للمشهد ── */
  const glowKeys = useMemo(() => {
    const out = new Set<string>();
    if (freeGlow && day !== "week") for (const h of model.halls) if (!occ.has(h.key) && !foreignAt(model, h.key, viewDay, minuteShown) && h.capacity) out.add(h.key);
    suggestions.forEach(h => out.add(h.key));
    return out;
  }, [freeGlow, model, occ, viewDay, minuteShown, suggestions, day]);
  const manyHalls = model.halls.length > 36;
  /* ── مسارات التنقّل ── */
  const [nameState, setNameState] = useState<{ scope: string; map: Map<number, string> } | null>(null);
  const nameScope = `${collegeId}|${sectionId || 0}|${termId}`;
  const nameMap = nameState && nameState.scope === nameScope ? nameState.map : null;
  /* الدفعات تتبع القسم والفصل المختارين كأسماء الأساتذة: ما جُلب لقسمٍ لا يُعرض لغيره. */
  const [cohortState, setCohortState] = useState<{ scope: string; list: CohortInput[] } | null>(null);
  const cohorts = cohortState && cohortState.scope === nameScope ? cohortState.list : NO_COHORTS;
  useEffect(() => {
    if (mode !== "paths" || props.instructorName || nameMap) return;
    let live = true;
    const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId || 0), termId: String(termId), limit: "60" });
    fetch(`/api/instructors?${q}`, { credentials: "include" }).then(r => (r.ok ? r.json() : [])).then(list => {
      if (!live) return;
      setNameState({ scope: nameScope, map: new Map((Array.isArray(list) ? list : []).map((x: any) => [Number(x.AdInstructorId), String(x.AdInstructorName || "")])) });
    }).catch(() => { if (live) setNameState({ scope: nameScope, map: new Map() }); });
    return () => { live = false; };
  }, [mode, props.instructorName, nameMap, collegeId, sectionId, termId, nameScope]);
  useEffect(() => {
    if ((mode !== "paths" && !riversOn) || !sectionId || (context !== "workshop" && context !== "dean")) return;
    let live = true;
    const nameOf = new Map(courses.map(c => [Number(c.AdCourseId), String(c.CourseName || "")]));
    /* الورشة تقرأ حقائق الصحيفة بصلاحية الجدول؛ والعميد يقرأ أرقام مقررات كل مستوى وحدها من مساره للقراءة فقط. */
    const groups: Promise<Array<{ courseIds: number[] }>> = context === "workshop"
      ? loadPlanFacts(collegeId, sectionId).then(facts => facts.levelGroups)
      : fetch(`/api/reports/pulse-cohorts?${new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId) })}`, { credentials: "include" })
        .then(r => (r.ok ? r.json() : null)).then(data => (Array.isArray(data?.levelGroups) ? data.levelGroups : [])).catch(() => []);
    void groups.then(levelGroups => {
      if (!live) return;
      setCohortState({ scope: nameScope, list: levelGroups.filter(g => Array.isArray(g.courseIds) && g.courseIds.length >= 2).map((g, i) => {
        const names = g.courseIds.map(id => nameOf.get(Number(id))).filter(Boolean) as string[];
        return { key: String(i), label: `دفعة: ${names.slice(0, 2).join("، ")}${names.length > 2 ? "…" : ""}`, courseIds: new Set(g.courseIds.map(Number)) };
      }) });
    });
    return () => { live = false; };
  }, [mode, riversOn, collegeId, sectionId, context, courses, nameScope]);
  const teacherName = useCallback((id: number) => props.instructorName?.(id) || nameMap?.get(id) || "", [props.instructorName, nameMap]);
  const paths: MovePath[] = useMemo(() => (mode === "paths" && pathsAllowed && day !== "week"
    ? buildPaths(model, assignment, layout, viewDay, { instructorName: teacherName, cohorts })
    : []), [mode, pathsAllowed, day, model, assignment, layout, viewDay, teacherName, cohorts]);
  const ranked = useMemo(() => rankHops(paths), [paths]);
  /* مسارات اليوم قبل نقلات «ماذا لو»: بها تُقرأ الانتقالات الضيّقة قبل وبعد. */
  const pathsBefore: MovePath[] = useMemo(() => (mode === "paths" && pathsAllowed && day !== "week" && whatIf.length
    ? buildPaths(model, original, layout, viewDay, { instructorName: teacherName, cohorts })
    : paths), [mode, pathsAllowed, day, whatIf.length, model, original, layout, viewDay, teacherName, cohorts, paths]);
  /* ── حركة الطلبة: من الإسناد الحيّ (نقلات «ماذا لو» والخطة المعروضة)، ومن الفصل المعروض في «آلة الزمن» ── */
  const rivers: River[] = useMemo(() => (riversOn && riversOk && day !== "week"
    ? buildRivers(model, assignment, layout, viewDay, { cohorts, teachers: true })
    : []), [riversOn, riversOk, day, model, assignment, layout, viewDay, cohorts]);
  const topRivers = useMemo(() => busiestRivers(rivers), [rivers]);
  const riverFocus = useMemo(() => busiestCrossing(rivers, minute), [rivers, minute]);
  const teacherThreads = useMemo(() => rivers.filter(r => r.who === "teachers").reduce((s, r) => s + r.teachers, 0), [rivers]);
  useEffect(() => {
    sceneRef.current?.setRivers(riversOn && !flat ? rivers : null);
  }, [rivers, riversOn, flat, sceneReady]);
  useEffect(() => { sceneRef.current?.setRiverClock(minute); }, [minute, sceneReady, rivers]);
  useEffect(() => {
    sceneRef.current?.setRiverFocus(riversOn && riverFocus ? { id: riverFocus.river.id, text: riverLabel(riverFocus.river), live: riverFocus.live } : null);
  }, [riversOn, riverFocus?.river.id, riverFocus?.live, riverFocus ? riverLabel(riverFocus.river) : "", sceneReady, rivers]);
  const activePath = paths.find(x => x.id === pathId) || null;
  const pathKeys = useMemo(() => new Set(activePath ? activePath.stops.map(st => st.hallKey) : []), [activePath]);
  useEffect(() => {
    sceneRef.current?.setPath(mode === "paths" && activePath ? activePath.stops.map(st => st.hallKey) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activePath?.id, activePath?.stops.map(st => st.hallKey).join("|"), sceneReady]);
  useEffect(() => {
    if (mode === "paths" && activePath) sceneRef.current?.setMarker(markerAt(activePath, minute));
  }, [mode, activePath, minute, sceneReady]);
  const compare = useMemo(() => (activePlan && day !== "week" ? beforeAfter(model, original, activePlan, viewDay, minute) : null),
    // planRev: تبديل نقلة داخل الخطة نفسها.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activePlan, planRev, day, model, original, viewDay, minute]);
  /* «ضمّ المساء»: آثار المساء قبل الخطة وبعدها (مع ما استُبعد منها)، والطوابق التي تنطفئ والتي تبقى. */
  const evening = useMemo(() => {
    if (!activePlan || activeKind !== "evening" || day === "week") return null;
    const before = eveningFootprint(model, original, activePlan.day), after = eveningFootprint(model, assignment, activePlan.day);
    const offFloors = new Set([...before.floors].filter(f => !after.floors.has(f)));
    const closed = Math.max(0, before.halls.size - after.halls.size);
    return { before, after, offFloors, closed, summary: eveningSummary(closed, after.floors.size, before.floors.size) };
    // planRev: تبديل نقلة داخل الخطة نفسها.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan, activeKind, planRev, day, model, original, assignment]);
  const eveningNow = Boolean(evening) && minuteShown >= EVENING_START;
  const visuals = useMemo(() => {
    const out = new Map<string, HallVisual>();
    const order = new Map<string, number[]>();
    if (activePath) activePath.stops.forEach((st, i) => order.set(st.hallKey, [...(order.get(st.hallKey) || []), i + 1]));
    for (const h of model.halls) {
      if (day === "week") {
        const w = heat.get(h.key);
        const t = w ? w.week : 0;
        out.set(h.key, { color: weekRamp(t), level: t, occupied: t > 0.005, label: `${h.code} · ${n(t * 100)}%`, showLabel: !manyHalls || t > 0.6 });
        continue;
      }
      const s = occ.get(h.key);
      const foreign = !s && foreignAt(model, h.key, viewDay, minuteShown);
      if (s) {
        const cls = fitClass(s.students, h.capacity);
        out.set(h.key, {
          color: FIT_HEX[cls], level: cls === "unknown" ? 0.55 : (s.students || 0) / (h.capacity || 1), occupied: true,
          pulse: cls === "pressed", ghost: pending?.to === h.key, label: `${FIT_GLYPH[cls]} ${h.code}`,
          showLabel: !manyHalls || cls === "pressed" || pending?.to === h.key || pending?.from === h.key,
        });
      } else if (eveningNow && evening!.offFloors.has(floorKeyOf(h)) && !foreign) {
        /* طابقٌ ينطفئ مساءً: قاعاته مطفأة، لا زجاجٌ فارغ ينتظر. */
        out.set(h.key, { color: 0x23302d, level: 0, occupied: false, dim: true, label: h.code, showLabel: false });
      } else {
        out.set(h.key, {
          color: foreign ? 0x5d6f67 : 0xcfe9df, level: foreign ? 0.5 : 0, occupied: foreign, dim: foreign,
          glow: glowKeys.has(h.key), label: foreign ? `${h.code} · جهة أخرى` : h.code, showLabel: glowKeys.has(h.key) || (!manyHalls && !freeGlow),
        });
      }
    }
    if (compare) for (const key of compare.changed) { const v = out.get(key); if (v) out.set(key, { ...v, showLabel: true }); }
    /* نقلات «ماذا لو»: القاعة التي استقبلت شعبةً تُرسم شبحاً مضيئاً، والتي غادرتها بلافتتها. */
    for (const mv of whatIfNet) {
      const to = out.get(mv.to), from = out.get(mv.from);
      if (to && day !== "week") out.set(mv.to, { ...to, ghost: to.occupied && occ.get(mv.to)?.id === mv.sessionId, showLabel: true });
      if (from) out.set(mv.from, { ...from, showLabel: true });
    }
    if (activePath && mode === "paths") {
      for (const [key, v] of out) {
        const nums = order.get(key);
        if (nums) out.set(key, { ...v, dim: false, showLabel: true, label: `${nums.join("، ")} · ${model.hallByKey.get(key)!.code}` });
        else out.set(key, { ...v, dim: true, glow: false, pulse: false, showLabel: false });
      }
    }
    return out;
  }, [model, occ, day, heat, viewDay, minuteShown, glowKeys, pending, manyHalls, freeGlow, activePath, mode, compare, eveningNow, evening, whatIfNet]);
  /* طبقة التسجيل فوق ما يُرى (اليوم أو الأسبوع): قاعةٌ فيها فرقٌ مفتوح تتنفّس بالبنفسجي بشارة عددها، والباقي يبهت قليلاً. */
  /* آلة الزمن: القاعات المضغوطة فصلاً بعد فصل (بمفتاح سجلّ المواقع) ← عدد فصولها. */
  const tmRepeated = useMemo(() => repeatedPressure(tmTerms), [tmTerms]);
  const tmScars = useMemo(() => new Map(tmRepeated.map(item => [item.key, item.count])), [tmRepeated]);
  const shown = useMemo(() => {
    let base = visuals;
    if (regOn && regLayer && mode === "halls") {
      base = new Map<string, HallVisual>();
      for (const [key, v] of visuals) {
        const count = openCountOf(regLayer.byHall.get(key));
        const h = model.hallByKey.get(key);
        base.set(key, count
          ? { ...v, dim: false, glow: false, pulse: false, mark: REG_HEX, badge: n(count), label: h ? h.code : v.label, showLabel: true }
          : { ...v, color: v.occupied ? 0x6f817a : v.color, dim: true, glow: false, pulse: false, showLabel: false });
      }
    }
    if (!tmOpen || mode !== "halls" || regOn) return base;
    /* آلة الزمن: قاعةٌ لم يستعملها القسم في الفصل المعروض تذوي، والمضغوطة فصلاً بعد فصل تحمل ندوبها. */
    const used = new Set(model.sessions.map(x => x.hallKey));
    const out = new Map<string, HallVisual>();
    for (const [key, v] of base) {
      const h = model.hallByKey.get(key);
      const scar = h ? tmScars.get(registryKeyOfPulseHall(h)) || 0 : 0;
      const absent = !used.has(key) && !v.occupied;
      out.set(key, { ...v, absent, dim: v.dim || absent, scar: scar || undefined, showLabel: v.showLabel || scar > 1 });
    }
    return out;
  }, [visuals, regOn, regLayer, mode, model, tmOpen, tmScars]);
  /* القاعات كما هي الآن (قبل الخطة): تُرسم يمين الفاصل بألوان الملاءمة والنوافذ واللافتات نفسها. */
  const beforeVisuals = useMemo(() => {
    if (!compare) return null;
    const out = new Map<string, HallVisual>();
    for (const h of model.halls) out.set(h.key, visualOfState(h, compare.before.get(h.key)!, !manyHalls || compare.changed.has(h.key)));
    return out;
  }, [compare, model, manyHalls]);

  /* ── المشهد ── */
  const viewRef = useRef<HTMLDivElement>(null);
  /* عرض المسرح نفسه: إن ضاق (لوحةٌ جانبية بجانبه على شاشةٍ متوسطة) نزل شريط «ماذا لو» إلى اللوحة. */
  const [viewW, setViewW] = useState(1000);
  useEffect(() => {
    const v = viewRef.current;
    if (!v || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setViewW(v.clientWidth));
    ro.observe(v);
    setViewW(v.clientWidth);
    return () => ro.disconnect();
  }, [loading, model.halls.length > 0]);
  const dockPill = viewW > 0 && viewW < 380;
  const labelsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PulseSceneType | null>(null);
  const pickRef = useRef<(key: string | null, nb: boolean) => void>(() => undefined);
  const dragRef = useRef<{ can: (key: string) => boolean; start: (key: string) => void; over: (key: string | null, x: number, y: number) => void; drop: (key: string | null) => boolean; cancel: () => void }>({
    can: () => false, start: () => undefined, over: () => undefined, drop: () => false, cancel: () => undefined,
  });
  const enterRef = useRef<(key: string) => void>(() => undefined);
  const hasHalls = model.halls.length > 0;
  useEffect(() => {
    if (flat || !hasHalls || !viewRef.current || !labelsRef.current) return;
    let alive = true, scene: PulseSceneType | null = null;
    /* لوحةٌ جديدة لكل مشهد: سياق WebGL المُفرَغ لا يُعاد استعماله. */
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    viewRef.current.prepend(canvas);
    setSceneReady(false);
    import("./pulseScene").then(({ PulseScene, webglAvailable }) => {
      if (!alive || !viewRef.current || !labelsRef.current) return;
      if (!webglAvailable()) { setSceneFailed(true); setFlat(true); return; }
      try {
        scene = new PulseScene({
          canvas, host: viewRef.current, labels: labelsRef.current, layout, reduced, topDown: narrow, ambient: !narrow,
          onPick: (key, nb) => pickRef.current(key, nb), onHover: setHovered,
          onEnter: key => enterRef.current(key), onLeave: () => setInsideKey(null),
          /* «ماذا لو، باللمس»: السحب لمن يحفظ وحده؛ القراءة لا ترى أي مقبض. */
          ...(canSaveRole && !narrow ? {
            canDrag: (key: string) => dragRef.current.can(key),
            onDragStart: (key: string) => dragRef.current.start(key),
            onDragOver: (key: string | null, x: number, y: number) => dragRef.current.over(key, x, y),
            onDrop: (key: string | null) => dragRef.current.drop(key),
            onDragCancel: () => dragRef.current.cancel(),
          } : {}),
        });
        sceneRef.current = scene;
        setSceneReady(true);
        requestAnimationFrame(() => canvas.classList.add("is-ready"));
      } catch { setSceneFailed(true); setFlat(true); }
    }).catch(() => { if (alive) { setSceneFailed(true); setFlat(true); } });
    return () => {
      alive = false;
      scene?.dispose();
      sceneRef.current = null;
      canvas.remove();
      if (labelsRef.current) labelsRef.current.innerHTML = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat, hasHalls, layout, reduced, narrow, canSaveRole]);
  useEffect(() => { sceneRef.current?.setVisuals(shown, selected); }, [shown, selected, sceneReady]);
  /* ختم الاعتماد (FR-DSH-037): أول فتحٍ للنبض بعد اعتماد التسجيل جدولَ القسم — نوافذ القاعات كلها معاً بذهب، مرةً واحدة. */
  const sealMoment = usePulseSealMoment({
    collegeId: props.collegeId, sectionId: props.sectionId, termId: props.termId,
    enabled: props.context !== "dean" && props.sectionId > 0 && hasHalls, ready: flat || sceneReady, still: flat || reduced,
    celebrate: ms => sceneRef.current?.celebrate(ms),
  });
  const splitRef = useRef(split);
  splitRef.current = split;
  /* «قبل وبعد»: الفاصل يظهر مع المراجعة ويزول بزوالها؛ لا كتابة جديدة. */
  const comparing = Boolean(beforeVisuals) && !flat && !insideKey;
  useEffect(() => { sceneRef.current?.setCompare(comparing ? beforeVisuals : null, splitRef.current); }, [comparing, beforeVisuals, sceneReady]);
  useEffect(() => { sceneRef.current?.setSplit(split); }, [split, sceneReady]);
  /* «ضمّ المساء» في المجسّم: بعد الثانية يعتم الطابق الذي ينطفئ ويتوهّج الذي يبقى. */
  const floorMood: FloorMood | null = useMemo(() => {
    if (!evening || !eveningNow) return null;
    const out: FloorMood = new Map();
    for (const h of model.halls) {
      const spot = layout.spots.get(h.key);
      if (!spot) continue;
      const fk = floorKeyOf(h), key = `${spot.building}|${spot.floorIndex}`;
      if (evening.after.floors.has(fk)) out.set(key, "keep");
      else if (evening.offFloors.has(fk) && !out.has(key)) out.set(key, "off");
    }
    return out;
  }, [evening, eveningNow, model, layout]);
  useEffect(() => { sceneRef.current?.setFloorMood(insideKey ? null : floorMood); }, [floorMood, insideKey, sceneReady]);
  const planId = activePlan ? `${activeKind}|${activePlan.day}` : "";
  useEffect(() => {
    if (!planId) return;
    /* الفاصل يدخل من اليمين كاشفاً «بعد الترتيب» حتى المنتصف؛ و«ضمّ المساء» يمسح المشهد كله تقريباً
       كأن الأضواء تنطفئ طابقاً بعد طابق، ويبقى شريط «الآن» على الطرف يُسحب متى شئت. */
    /* في المجلس تنزاح المباني يساراً عن التعليق: الفاصل في وسطها لا في وسط الشاشة. */
    /* الهدف يُقرأ في كل إطار: قياس المستطيل الحرّ قد يصل أثناء الانزلاق. */
    const target = () => (activeKind === "evening" ? 0.9 : councilWide ? councilMidRef.current : 0.5);
    if (reduced) { setSplit(target()); return; }
    let raf = 0; const t0 = performance.now();
    splitAnimating.current = true;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / (activeKind === "evening" ? 1900 : 1100)), e = 1 - Math.pow(1 - u, 3);
      setSplit(0.04 + (target() - 0.04) * e);
      if (u < 1) raf = requestAnimationFrame(step); else splitAnimating.current = false;
    };
    setSplit(0.04);
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); splitAnimating.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, reduced, councilWide]);
  /* المجلس: إذا وصل قياس المستطيل الحرّ بعد انتهاء الانزلاق، يقف الفاصل في منتصف المشهد المؤطَّر الجديد. */
  useEffect(() => {
    if (!councilWide || !planId || activeKind === "evening" || splitAnimating.current) return;
    setSplit(councilMid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [councilMid]);
  /* العرض والكاميرا: تعود إلى المنظر الكامل حين ينتهي، وتقترب من القاعة عند أشدّ لحظة. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (cine === "off" || cine === "end") { scene.cinema(null); scene.spotlight(null); }
    else if (cine === "run") scene.spotlight(null);
    else if (cine === "worst" && worst) scene.spotlight(worst.hallKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cine, sceneReady]);
  useEffect(() => {
    if (cine !== "worst" || !worst) return;
    setSelected(worst.hallKey);
    const h = model.hallByKey.get(worst.hallKey);
    if (h) setSay(`أشدّ لحظة في ${PULSE_DAYS.find(x => x.key === viewDay)!.label}: ${clockText(worst.minute)}، ${h.lab ? h.code : `قاعة ${h.code}`} فيها نحو ${countOf(worst.students, AR.student)} في ${countOf(worst.capacity, AR.seat)}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cine]);
  /* القاعة من الداخل: مقاعدها من سعتها، ومن يجلس ومن يقف من شعبتها في هذه اللحظة. */
  const insideHall = insideKey ? model.hallByKey.get(insideKey) || null : null;
  const insideSession = insideKey ? occ.get(insideKey) || null : null;
  const insideLayout = useMemo(() => seatLayout(insideHall?.capacity, insideSession?.students || 0), [insideHall?.capacity, insideSession?.students]);
  const insideData: InteriorData | null = useMemo(() => {
    if (!insideHall || !insideLayout) return null;
    const cls = insideSession ? fitClass(insideSession.students, insideHall.capacity) : null;
    return {
      /* الجالسون بلون الامتلاء حين تفيض القاعة، ليبقى الأحمر للواقفين عند الباب وحدهم. */
      layout: insideLayout, color: cls ? FIT_HEX[cls === "pressed" ? "full" : cls] : 0x7fb3a3,
      standTag: insideLayout.standingReal ? `${FIT_GLYPH.pressed} ${countOf(insideLayout.standingReal, AR.student)} بلا مقعد` : "",
      sun: (minute - model.dayStart) / Math.max(1, model.dayEnd - model.dayStart),
    };
  }, [insideHall, insideLayout, insideSession, minute, model.dayStart, model.dayEnd]);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (insideKey && insideData) scene.enter(insideKey, insideData); else scene.leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insideKey, sceneReady]);
  useEffect(() => { if (insideKey && insideData) sceneRef.current?.setInterior(insideData); }, [insideKey, insideData]);
  /* اختيار قاعةٍ لها سعة يجهّز مظلّلات «القاعة من الداخل» في الخلفية، فيكون «ادخل القاعة» فورياً في الغالب. */
  useEffect(() => {
    const h = selected ? model.hallByKey.get(selected) : null;
    if (!h?.capacity || flat || !sceneReady) return;
    const L = seatLayout(h.capacity, occ.get(h.key)?.students || 0);
    if (L) sceneRef.current?.prepareInterior({ layout: L, color: 0x7fb3a3, standTag: "", sun: 0.5 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, flat, sceneReady]);
  useEffect(() => { if (insideKey && (flat || selected !== insideKey || !model.hallByKey.get(insideKey)?.capacity)) setInsideKey(null); }, [insideKey, flat, selected, model]);
  useEffect(() => {
    if (!insideKey) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setInsideKey(null); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [insideKey]);
  useEffect(() => { sceneRef.current?.setTimeOfDay(day === "week" ? (model.dayStart + model.dayEnd) / 2 : minute, model.dayStart, model.dayEnd); }, [minute, day, model.dayStart, model.dayEnd, sceneReady]);
  /* القاعة المختارة في طابقٍ تحته طوابق: تنفرج الطوابق فوقها لتُرى. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const spot = selected ? layout.spots.get(selected) : null;
    const building = spot ? layout.buildings.find(b => b.code === spot.building) : null;
    const open = Boolean(spot && building && spot.floorIndex < building.floors - 1 && day !== "week" && mode === "halls");
    scene.explode(open ? spot!.building : null, spot ? spot.floorIndex : 0);
    setExploded(open);
  }, [selected, layout, day, mode, sceneReady]);

  /* ── «البصمة باب للنبض»: القاعة واليوم والساعة من الرابط، ثم تطير الكاميرا إليها ── */
  const focusDone = useRef(false);
  const [flyKey, setFlyKey] = useState<string | null>(null);
  useEffect(() => {
    const focus = props.focus;
    if (!focus || focusDone.current || loading || !model.halls.length) return;
    focusDone.current = true;
    const key = resolvePulseHall(focus.hall, model.halls);
    const at = Math.max(model.dayStart, Math.min(model.dayEnd - 5, Math.round(focus.at / 5) * 5));
    setPlaying(false); setCine("off"); setMode("halls");
    setDay(PULSE_DAYS[Math.max(0, Math.min(4, focus.day))].key);
    setMinute(at);
    const h = key ? model.hallByKey.get(key) : null;
    if (h && key) {
      setSelected(key); openSheet(); setFlyKey(key);
      setSay([focus.from === "campus" ? "من الحرم كله:" : "من بصمة القسم:", hallTitle(h), "·", PULSE_DAYS[focus.day].label, clockText(at)].join(" "));
    } else setSay(focus.from === "campus" ? "فُتح نبض القسم من الحرم كله على اليوم والساعة نفسيهما." : "القاعة التي اخترتها في البصمة ليست بين قاعات هذا النطاق؛ فُتح النبض على يومها وساعتها.");
    props.onFocusDone?.();
    /* القادم من البصمة يصل إلى المجسّم نفسه، لا إلى رأس شاشة الجدول. */
    requestAnimationFrame(() => {
      /* على الهاتف المسرح نفسه أولاً (الأسئلة فوقه تُقرأ بعده)، وعلى الشاشة الواسعة رأس النبض كله. */
      const shell = narrow ? viewRef.current || shellRef.current : shellRef.current;
      if (!shell) return;
      const top = shell.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar-h")) || 0) - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focus, loading, model]);
  /* الطيران: يُرى المبنى كاملاً لحظةً، ثم تقترب الكاميرا من القاعة نفسها (تنفرج الطوابق فوقها). */
  const flown = useRef<string | null>(null);
  useEffect(() => {
    if (!flyKey || !sceneReady) return;
    /* يُمسح الطيران المنتظر داخل المؤقّت لا قبله: مسحُه فوراً يعيد تشغيل الأثر فيُلغي المؤقّت قبل أن يطير. */
    const timer = window.setTimeout(() => {
      sceneRef.current?.spotlight(flyKey, { pull: 0.94, zoom: narrow ? 0.62 : 0.44 });
      flown.current = flyKey;
      setFlyKey(null);
    }, reduced ? 0 : 520);
    return () => window.clearTimeout(timer);
  }, [flyKey, sceneReady, narrow, reduced]);
  /* اختيار قاعةٍ أخرى يعيد المنظر الكامل: الاقتراب كان لقاعة البصمة وحدها. */
  useEffect(() => {
    if (flown.current && selected !== flown.current) { flown.current = null; sceneRef.current?.spotlight(null); }
  }, [selected]);

  /* ── الجار: مبنى القسم المجاور حين لا تتّسع قاعات القسم ── */
  const nb = useMemo(() => {
    if (!borrow || !["pick", "form", "sending", "sent", "approved"].includes(borrow.stage)) return null;
    const halls: PulseHall[] = [...borrow.options.map(o => ({ ...o, free: true })), ...borrow.others.map(o => ({ ...o, free: false }))].map(o => ({
      key: `nb:${o.roomId}`, roomId: o.roomId, buildingCode: o.roomCode, buildingLabel: buildingLabelOf(o.roomCode), code: o.roomHall,
      capacity: o.capacity, type: "", lab: false, floor: floorOf(o.roomHall),
    }));
    const L = layoutHalls(halls, { perRow: 5, offsetX: layout.cx + layout.width / 2 + 6 });
    return { halls, layout: L, free: new Set(borrow.options.map(o => `nb:${o.roomId}`)) };
  }, [borrow, layout]);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (!nb) { scene.setNeighbour(null, null); scene.showNeighbourView(false); return; }
    const session = borrow ? model.sessionById.get(borrow.sessionId) : null;
    const vis = new Map<string, HallVisual>();
    for (const h of nb.halls) {
      const chosen = borrow?.pick === h.roomId;
      const free = nb.free.has(h.key);
      vis.set(h.key, {
        color: chosen ? FIT_HEX[fitClass(session?.students, h.capacity)] : 0x5d6f67,
        level: chosen ? (session?.students || 0) / (h.capacity || 1) : 0, occupied: chosen, glow: free && !chosen, dim: !free,
        pulse: false, label: h.capacity ? `${h.code} · ${n(h.capacity)}` : h.code, showLabel: free,
      });
    }
    scene.setNeighbour(nb.layout, vis);
    scene.showNeighbourView(true);
  }, [nb, borrow, model, sceneReady]);

  /* ── أفعال ── */
  const announce = (text: string) => setSay(text);
  const stopPlay = () => { setPlaying(false); setCine("off"); };
  const hallTitle = (h: PulseHall) => (h.lab ? h.code : `قاعة ${h.code}`);
  const sessionLine = (s: PulseSession) => [s.courseName, s.sectionCode ? `ش ${s.sectionCode}` : ""].filter(Boolean).join(" · ");

  const selectHall = useCallback((key: string | null) => {
    setSelected(key);
    setNotice(null);
    if (key) openSheet();
    if (key) sceneRef.current?.focus(key);
  }, []);

  const startBorrow = useCallback(async (session: PulseSession) => {
    setBorrow({ sessionId: session.id, stage: "loading", options: [], others: [] });
    try {
      const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
      const response = await fetch(`/api/hall-barter?${q}`, { credentials: "include" });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "تعذّرت قراءة قاعات الأقسام المجاورة.");
      const board = await response.json();
      const ops: BarterOpportunity[] = Array.isArray(board?.opportunities) ? board.opportunities : [];
      /* السعة والنوع بحكم اقتراح القسم نفسه (borrowCandidates ← typeFits). */
      const { options: found, others: rest } = borrowCandidates(model, session, ops);
      const options: BorrowState["options"] = found.map(o => ({ roomId: o.roomId, buildingId: o.buildingId || "", roomCode: o.roomCode, roomHall: o.roomHall, capacity: o.capacity, owner: o.owner, opportunities: o.opportunities as BarterOpportunity[] }));
      const others: BorrowState["others"] = rest.map(o => ({ roomId: o.roomId, roomCode: o.roomCode, roomHall: o.roomHall, capacity: o.capacity }));
      /* المبنى المجاور الأقرب: مبنى أنسب قاعة، ولا يُرسم غيره. */
      const building = options[0]?.roomCode;
      setBorrow({
        sessionId: session.id, stage: options.length ? "pick" : "none",
        options: options.filter(o => o.roomCode === building).slice(0, 12),
        others: others.filter(o => o.roomCode === building).slice(0, 16), // فارغة في جزءٍ من اليوم فقط: تُرسم باهتة
      });
      if (options.length) announce(`لا قاعة أوسع فارغة في القسم لهذه الشعبة. ظهر ${buildingLabelOf(building)} بقاعاته الفارغة في وقتها كله: اختر واحدة واطلب استعارتها.`);
    } catch (error: any) {
      setBorrow({ sessionId: session.id, stage: "error", options: [], others: [], error: String(error?.message || error) });
    }
  }, [collegeId, sectionId, termId, model]);

  enterRef.current = key => {
    const h = model.hallByKey.get(key);
    if (!h || flat || mode !== "halls" || pending || borrow) return;
    if (!h.capacity) { setSelected(key); announce(`${hallTitle(h)}: السعة غير مسجّلة، فلا مقاعد تُرسم من الداخل.`); return; }
    if (day === "week") setDay(viewDay);
    setSelected(key); setNotice(null); openSheet();
    setInsideKey(key);
    if (!hintSeen) { setHintSeen(true); writeHint(); }
    const s = occ.get(key);
    const L = seatLayout(h.capacity, s?.students || 0);
    announce(s && L
      ? `داخل ${hallTitle(h)}: نحو ${countOf(s.students || 0, AR.student)} في ${countOf(h.capacity, AR.seat)}${L.standingReal ? `، و${countOf(L.standingReal, AR.student)} بلا مقعد عند الباب` : ""}. اضغط «اخرج» أو مفتاح Escape للعودة.`
      : `داخل ${hallTitle(h)}: فارغة الآن، ${countOf(h.capacity, AR.seat)}. اضغط «اخرج» أو مفتاح Escape للعودة.`);
  };

  pickRef.current = (key, neighbour) => {
    if (neighbour && key && borrow && (borrow.stage === "pick" || borrow.stage === "form")) {
      const roomId = key.replace(/^nb:/, "");
      if (borrow.options.some(o => o.roomId === roomId)) setBorrow({ ...borrow, stage: "form", pick: roomId });
      return;
    }
    if (pending) return;
    if (borrow && borrow.stage !== "sent" && borrow.stage !== "approved") setBorrow(null);
    selectHall(key);
    if (!hintSeen) { setHintSeen(true); writeHint(); }
  };

  const savedMovesFrom = (list: Array<{ sessionId: number; to: string }>): HallPulseMove[] => list.map(mv => {
    const s = model.sessionById.get(mv.sessionId)!;
    const h = model.hallByKey.get(mv.to)!;
    return { row: s.source, sessionId: s.id, building: h.buildingCode, hall: h.code, roomId: h.roomId, buildingId: h.buildingId };
  });

  const previewMove = (to: PulseHall) => {
    if (!selSession || !selected) return;
    stopPlay();
    setPending({ sessionId: selSession.id, from: selected, to: to.key });
    sceneRef.current?.fly([{ from: selected, to: to.key, color: FIT_HEX[fitClass(selSession.students, to.capacity)] }]);
    setSelected(to.key);
    announce(`معاينة فقط: ظهرت الشعبة في ${hallTitle(to)} ولم يُحفظ شيء. «حفظ» للتأكيد أو «إلغاء» للتراجع.`);
  };
  const previewSessionMove = (sessionId: number, to: PulseHall) => {
    const s = model.sessionById.get(sessionId);
    if (!s) return;
    const from = assignment.get(sessionId) || s.hallKey;
    stopPlay();
    setPending({ sessionId, from, to: to.key });
    sceneRef.current?.fly([{ from, to: to.key, color: FIT_HEX[fitClass(s.students, to.capacity)] }]);
    setNearFor(null);
    announce(`معاينة فقط: ${s.courseName} في ${hallTitle(to)} ولم يُحفظ شيء. «حفظ» للتأكيد أو «إلغاء» للتراجع.`);
  };
  const cancelPending = () => {
    if (!pending) return;
    sceneRef.current?.fly([{ from: pending.to, to: pending.from, color: 0xe2bd76 }]);
    setSelected(pending.from);
    setPending(null);
    announce("رجعت الشعبة إلى قاعتها.");
  };
  const savePending = async () => {
    if (!pending || !props.onSaveMoves) return;
    setSaving(true);
    const ok = await props.onSaveMoves(savedMovesFrom([pending])).catch(() => false);
    setSaving(false);
    if (ok) {
      const to = model.hallByKey.get(pending.to);
      setPending(null);
      setNotice({ tone: "ok", text: `${props.practice ? "نُقلت في التجربة" : "حُفظ النقل"}: الشعبة الآن في ${to ? hallTitle(to) : "القاعة الجديدة"}.` });
      announce("حُفظ النقل بالمسار المعتاد في الورشة، وفُحص التعارض على الخادم.");
    } else {
      setNotice({ tone: "warn", text: "لم يُحفظ النقل: رفضه فحص التعارض أو تغيّر الجدول. ما زالت الشعبة في قاعتها." });
      setPending(null);
    }
  };

  /* ── «ماذا لو، باللمس» (FR-SCH-101): تسحب شعبةً فيتفاعل المشهد قبل أي حفظ ── */
  /* السحب لرئيس اللجنة على شاشةٍ واسعة، والمشهد على حاله المعتاد (لا خطة ولا معاينة أخرى ولا عرض). */
  const canWhatIf = canSave && !narrow && !councilOn && cine === "off" && !insideKey && !plan && !pending && !borrow && !regOn && day !== "week";
  const toneMap = (statuses: Map<string, DropStatus>) => {
    const out = new Map<string, number>();
    for (const [key, st] of statuses) if (st.tone !== "same") out.set(key, DROP_HEX[st.tone]);
    return out;
  };
  const applyWhatIfMove = (sessionId: number, to: string, via: "drag" | "list"): DropStatus => {
    const s = model.sessionById.get(sessionId);
    const from = assignment.get(sessionId) || s?.hallKey || "";
    const r = pushWhatIf(model, original, whatIf, sessionId, to);
    const h = model.hallByKey.get(to);
    if (!r.accepted || !s || !h) return r.status;
    stopPlay();
    setWhatIf(r.stack);
    setSelected(to); openSheet(); setNotice(null); setMoveListFor(null);
    if (via === "list") sceneRef.current?.fly([{ from, to, color: FIT_HEX[fitClass(s.students, h.capacity)] }]);
    const count = netWhatIf(model, original, r.stack).length;
    announce(`معاينة فقط: ${sessionLine(s)} في ${hallTitle(h)} — ${r.status.reason}. ${countOf(count, CHANGE)} لم تُحفظ بعد؛ «راجع واحفظ» حين تنتهي.`);
    return r.status;
  };
  dragRef.current = {
    can: key => canWhatIf && occ.has(key),
    start: key => {
      const s = occ.get(key);
      if (!s) return;
      stopPlay(); setMoveListFor(null); setReject(null);
      const statuses = dropStatuses(model, assignment, s.id);
      dropMapRef.current = statuses;
      sceneRef.current?.setDropTones(toneMap(statuses));
      setCarry({ sessionId: s.id, from: key, over: null });
      const greens = [...statuses.values()].filter(x => x.tone === "green").length;
      announce(`تحمل ${sessionLine(s)}: ${greens ? `${countOf(greens, AR.room)} خضراء تناسبها` : "لا قاعة خضراء لها الآن"}. أفلتها على قاعةٍ خضراء أو كهرمانية، أو أفلتها في الفراغ لتعود.`);
    },
    over: (key, x, y) => {
      tipAt.current = { x, y };
      placeChip(tipRef.current, x, y);
      const c = carryRef.current;
      if (c && c.over !== key) setCarry({ ...c, over: key });
    },
    drop: key => {
      const c = carryRef.current;
      sceneRef.current?.setDropTones(null);
      dropMapRef.current = null;
      setCarry(null);
      if (!c || !key || key === c.from) return false;
      const st = applyWhatIfMove(c.sessionId, key, "drag");
      if (st.tone === "red") {
        const h = model.hallByKey.get(key);
        setReject({ text: `${h ? h.code : ""}: ${st.reason}`, x: tipAt.current.x, y: tipAt.current.y, at: Date.now() });
        announce(`لم تُنقل: ${h ? hallTitle(h) : "القاعة"} — ${st.reason}. رجعت الشعبة إلى قاعتها.`);
        return false;
      }
      return st.tone !== "same";
    },
    cancel: () => { sceneRef.current?.setDropTones(null); dropMapRef.current = null; setCarry(null); },
  };
  /* القائمة المفتوحة تلوّن قاعات المجسّم بحالها أيضاً: البديل نفسه بالعين وبلوحة المفاتيح. */
  const moveList = useMemo(() => (moveListFor != null && canWhatIf ? moveTargets(model, assignment, moveListFor) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moveListFor, canWhatIf, model, assignment]);
  useEffect(() => {
    if (carry) return;
    sceneRef.current?.setDropTones(moveList ? toneMap(new Map(moveList.map(t => [t.hall.key, t.status]))) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveList, sceneReady]);
  useEffect(() => { if (moveListFor != null && (!canWhatIf || !selSession || selSession.id !== moveListFor)) setMoveListFor(null); }, [moveListFor, canWhatIf, selSession]);
  useEffect(() => {
    if (!reject) return;
    const timer = window.setTimeout(() => setReject(r => (r && r.at === reject.at ? null : r)), 2600);
    return () => window.clearTimeout(timer);
  }, [reject]);
  const undoLast = () => {
    const last = whatIf[whatIf.length - 1];
    if (!last) return;
    sceneRef.current?.fly([{ from: last.to, to: last.from, color: 0xe2bd76 }]);
    const next = undoWhatIf(whatIf);
    setWhatIf(next);
    setSelected(last.from);
    announce(next.length ? `تراجعتَ عن آخر نقلة؛ بقي ${countOf(netWhatIf(model, original, next).length, CHANGE)} لم تُحفظ.` : "تراجعتَ عن آخر نقلة: المشهد كما في الجدول.");
  };
  const discardWhatIf = (quiet = false) => {
    if (!whatIf.length) return;
    sceneRef.current?.fly(whatIfNet.slice(0, 24).map(mv => ({ from: mv.to, to: mv.from, color: 0xe2bd76 })));
    setWhatIf([]); setMoveListFor(null);
    if (!quiet) announce("أُلغيت كل النقلات، ورجعت كل شعبة إلى قاعتها. لم يُحفظ شيء.");
  };
  const reviewWhatIf = () => {
    if (!whatIfNet.length || !canSave) return;
    const d = viewDay;
    const p = whatIfPlan(model, original, whatIf, d);
    whatIfBackup.current = whatIf;
    stopPlay(); setMoveListFor(null);
    setWhatIf([]);
    setPlanBefore(metrics(model, original, d));
    setPlan(p); setPlanKind("whatif"); setPlanRev(r => r + 1);
    announce("مراجعة نقلاتك قبل الحفظ: استبعد ما لا تريده، ثم «حفظ الكل». يعيد الخادم فحص كل نقلة عند الحفظ.");
    window.setTimeout(() => document.querySelector(".hp-review")?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }), reduced ? 0 : 450);
  };
  /* الخطة التي جاءت من نقلاتك تُغلق بغير حفظ (رجوع، أو يومٌ آخر، أو المسارات): تعود النقلات مكدّساً كما كانت. */
  useEffect(() => {
    if (plan || planKind !== "whatif" || !whatIfBackup.current) return;
    setWhatIf(whatIfBackup.current);
    whatIfBackup.current = null;
  }, [plan, planKind]);
  /* الجدول تغيّر من مكانٍ آخر: كل نقلةٍ صارت لا تصحّ تسقط، ويُقال ذلك. */
  useEffect(() => {
    if (!whatIf.length) return;
    const r = revalidateWhatIf(model, original, whatIf);
    if (!r.dropped) return;
    setWhatIf(r.stack);
    announce(`تغيّر الجدول، فسقط من معاينتك ${countOf(r.dropped, CHANGE)} لم تعد تصحّ.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, original]);
  /* مغادرة المجسّم بنقلاتٍ لم تُحفظ: الورشة تسأل مرةً واحدة (whatIfGuard)، وإغلاق الصفحة يسأل المتصفح. */
  const unsavedCount = whatIfNet.length + (plan && planKind === "whatif" ? planMoves(plan).length : 0);
  useEffect(() => {
    whatIfGuard.unsaved = unsavedCount;
    if (!unsavedCount) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [unsavedCount]);
  useEffect(() => () => { whatIfGuard.unsaved = 0; }, []);

  const arrange = () => {
    if (whatIf.length) { announce("لديك نقلات لم تُحفظ: راجعها واحفظها أو ألغها أولاً، ثم رتّب القاعات."); return; }
    if (day === "week") { setDay(viewDay); }
    stopPlay(); setPending(null); setFreeGlow(false); setBorrow(null); setNotice(null);
    const p = planDay(model, original, viewDay);
    if (!p.groups.length) {
      setPlan(null);
      announce(p.unsolved.length
        ? `لا نقلة داخل القسم تحسّن هذا اليوم، وبقيت ${countOf(p.unsolved.length, AR.section)} مضغوطة: اضغط قاعتها لتطلب استعارة.`
        : "قاعات هذا اليوم مرتّبة أصلاً: لا نقلة تحسّن شيئاً.");
      return;
    }
    setPlanBefore(metrics(model, original, viewDay));
    setPlan(p); setPlanKind("arrange"); setPlanRev(r => r + 1);
    const firstStart = Math.min(...p.groups.map(g => g.start));
    const slotHas = p.groups.some(g => g.moves.some(mv => { const s = model.sessionById.get(mv.sessionId)!; return minute >= s.start && minute < s.end; }));
    if (!slotHas) setMinute(firstStart + 5);
    const pairs = p.groups.flatMap(g => g.moves.map((mv, k) => ({ from: mv.from, to: mv.to, color: FIT_HEX[fitClass(model.sessionById.get(mv.sessionId)!.students, model.hallByKey.get(mv.to)!.capacity)], delay: k * 0.35 })));
    sceneRef.current?.fly(pairs.slice(0, 24));
    announce("هذه خطة لليوم كله ولم يُحفظ شيء بعد: كل شعبة ذهبت إلى أنسب قاعة فارغة من نوعها، ولا قاعة تستقبل شعبتين في الوقت نفسه. استبعد ما لا تريده ثم احفظ.");
    /* أرقام «قبل/بعد» تُرى فوراً: لوحةٌ مختصرة في الجانب، والمراجعة الكاملة تُجلب إلى العين. */
    window.setTimeout(() => {
      const el = document.querySelector(".hp-review");
      el?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    }, reduced ? 0 : 450);
  };
  /* «ضمّ المساء»: خطةٌ بصيغة «رتّب قاعاتي» تجمع شعب ما بعد الثانية في أقل الطوابق؛ المراجعة والحفظ نفسهما. */
  const gatherEvening = () => {
    if (whatIf.length) { announce("لديك نقلات لم تُحفظ: راجعها واحفظها أو ألغها أولاً."); return; }
    if (day === "week") { setDay(viewDay); }
    stopPlay(); setPending(null); setFreeGlow(false); setBorrow(null); setNotice(null); setWalk(0);
    const ep = planEvening(model, original, viewDay);
    const dayName = PULSE_DAYS.find(x => x.key === viewDay)!.label;
    const at = busiestEveningMinute(model, viewDay);
    if (!ep.plan) {
      setPlan(null);
      announce(ep.reason === "none" ? `لا محاضرات بعد الثانية يوم ${dayName}: لا مساء يُجمع.`
        : ep.reason === "single" ? `شعب المساء يوم ${dayName} في طابقٍ واحد أصلاً (${countOf(ep.before.halls, AR.room)}): لا شيء يُجمع.`
          : `لا يُجمع شيء يوم ${dayName}: لا قاعة فارغة من نوعها تتّسع لشعب المساء في طابقٍ آخر، فتبقى على ${countOf(ep.before.floors, FLOOR_NOUN)}.`);
      if (at != null) setMinute(at + 5);
      return;
    }
    setPlanBefore(metrics(model, original, viewDay));
    setPlan(ep.plan); setPlanKind("evening"); setPlanRev(r => r + 1);
    setMinute((at ?? EVENING_START) + 5);
    const pairs = planMoves(ep.plan).map((mv, k) => ({ from: mv.from, to: mv.to, color: FIT_HEX[fitClass(model.sessionById.get(mv.sessionId)!.students, model.hallByKey.get(mv.to)!.capacity)], delay: k * 0.35 }));
    sceneRef.current?.fly(pairs.slice(0, 24));
    announce(`ضمّ المساء يوم ${dayName}: ${eveningSummary(ep.closed, ep.after.floors, ep.before.floors)}. كل شعبةٍ في قاعةٍ من نوعها تتّسع لها وفارغةٍ في أيامها كلها. اقتراحٌ لم يُحفظ بعد.`);
    window.setTimeout(() => {
      document.querySelector(".hp-review")?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    }, reduced ? 0 : 450);
  };
  const cancelPlan = () => {
    if (plan && planKind === "whatif") {
      /* الرجوع لا يُلغي: النقلات تعود مكدّساً تُعدَّل (أثر الإغلاق يعيدها). */
      setPlan(null);
      announce("رجعتَ إلى نقلاتك: عدّل أو تراجع أو أضف، ثم «راجع واحفظ».");
      return;
    }
    if (plan) {
      const pairs = planMoves(plan).map(mv => ({ from: mv.to, to: mv.from, color: 0xe2bd76 }));
      sceneRef.current?.fly(pairs.slice(0, 24));
    }
    setPlan(null);
    announce("أُلغيت الخطة، ورجعت كل شعبة إلى قاعتها.");
  };
  const savePlan = async () => {
    if (!plan || !props.onSaveMoves) return;
    const moves = planMoves(plan);
    if (!moves.length) return;
    const after = metrics(model, assignment, plan.day);
    setSaving(true);
    const ok = await props.onSaveMoves(savedMovesFrom(moves)).catch(() => false);
    setSaving(false);
    if (ok) {
      whatIfBackup.current = null;
      setPlan(null);
      setNotice({ tone: "ok", text: planKind === "evening" && evening
        ? `حُفظت ${countOf(moves.length, MOVE)}: ${evening.summary}.`
        : `حُفظت ${countOf(moves.length, MOVE)}. المضغوطة من ${n(planBefore?.over || 0)} إلى ${n(after.over)}، والتناسب من ${n(planBefore?.pct || 0)}% إلى ${n(after.pct)}%.` });
      announce("حُفظت الخطة دفعةً واحدة عبر مسار النقل المعتاد، وأعاد الخادم فحص كل نقلة.");
    } else {
      setNotice({ tone: "warn", text: "لم تُحفظ الخطة: رفض فحصُ التعارض إحدى النقلات فلم يتغيّر شيء. الخطة باقية لتراجعها." });
    }
  };
  const toggle = (gid: number) => {
    if (!plan) return;
    const g = plan.groups[gid];
    const changed = toggleGroup(plan, gid, !g.on);
    const pairs = changed.flatMap(id => plan.groups[id].moves.map(mv => (plan.groups[id].on ? { from: mv.from, to: mv.to } : { from: mv.to, to: mv.from })))
      .map(p => ({ ...p, color: 0xe2bd76 }));
    sceneRef.current?.fly(pairs);
    setPlanRev(r => r + 1);
  };

  const runWalk = (step: number) => {
    setWalk(step); stopPlay(); setPending(null); setPlan(null); setBorrow(null); setNotice(null); setFreeGlow(false);
    if (!hintSeen) { setHintSeen(true); writeHint(); }
    const d: PulseDay = day === "week" ? defaults.day : day;
    if (day === "week") setDay(d);
    const todays = model.sessions.filter(s => s.days.includes(d));
    const capOf = (s: PulseSession) => model.hallByKey.get(original.get(s.id) || s.hallKey)?.capacity || 0;
    if (step === 1) {
      const worst = todays.filter(s => s.students && capOf(s)).sort((a, b) => b.students! / capOf(b) - a.students! / capOf(a))[0];
      if (!worst || worst.students! / capOf(worst) < 0.9) { announce("لا قاعة مضغوطة ولا ممتلئة في هذا اليوم. جرّب يوماً آخر من الأيام أسفل المشهد."); return; }
      const h = model.hallByKey.get(original.get(worst.id)!)!;
      setMinute(worst.start + 5); selectHall(h.key);
      const cls = fitClass(worst.students, h.capacity);
      announce(`${PULSE_DAYS.find(x => x.key === d)!.label} ${clockText(worst.start)}: ${hallTitle(h)} ${cls === "pressed" ? "حمراء" : "صفراء"} — نحو ${countOf(worst.students!, AR.student)} (تقدير) في ${countOf(h.capacity!, AR.seat)}. اضغطها لترى قاعاتٍ أنسب، أو اطلب استعارة إن لم تجد.`);
    } else if (step === 2) {
      const waste = todays.filter(s => s.students && capOf(s) && s.students / capOf(s) < 0.45).sort((a, b) => (capOf(b) - b.students!) - (capOf(a) - a.students!))[0];
      if (!waste) { announce("لا قاعة واسعة على شعبتها في هذا اليوم: الهدر صفر."); return; }
      const h = model.hallByKey.get(original.get(waste.id)!)!;
      setMinute(waste.start + 5); selectHall(h.key);
      announce(`${hallTitle(h)} زرقاء: تسع ${countOf(h.capacity!, AR.seat)} وفيها نحو ${countOf(waste.students!, AR.student)}. شريط «أسبوع القاعة» في اللوحة يريك إن كانت واسعة كل يوم.`);
    } else if (step === 3) {
      const at = minute;
      const free = model.halls.filter(h => h.capacity && !occupantsAt(model, original, d, at).has(h.key) && !foreignAt(model, h.key, d, at));
      setFreeGlow(true);
      const first = free.find(h => !h.lab) || free[0];
      if (first) selectHall(first.key);
      announce(free.length
        ? `${PULSE_DAYS.find(x => x.key === d)!.label} ${clockText(at - (at % 5))}: ${countOf(free.length, AR.room)} فارغة تضيء بالأخضر. اضغط أي واحدة لتعرف سعتها وإلى متى تبقى فارغة. حرّك الساعة لترى وقتاً آخر.`
        : "لا قاعة فارغة في هذا الوقت. حرّك الساعة لترى وقتاً آخر.");
    } else if (step === 4) {
      arrange();
    }
  };

  /* ── «وضع العرض»: دخولٌ بملء الشاشة، وخطواتٌ تلقائية، وخروجٌ يعيد ما كان ── */
  const enterCouncil = () => {
    councilBack.current = { minute, day, selected };
    stopPlay(); setPending(null); setBorrow(null); setInsideKey(null); setRegOn(false); setMode("halls"); setPathId(null); setNearFor(null);
    setFreeGlow(false); setWalk(0); setHovered(null); setSheet("peek");
    if (day === "week") setDay(viewDay);
    /* تقليل الحركة: الجولة لا تتقدّم وحدها، والتقدّم بالأسهم أو المسافة. */
    setCouncil({ index: 0, paused: reduced });
    councilFull.current = false;
    const el = shellRef.current;
    if (el && document.fullscreenEnabled && !document.fullscreenElement) {
      el.requestFullscreen?.().then(() => { councilFull.current = true; }).catch(() => undefined);
    }
  };
  const exitCouncil = useCallback(() => {
    setCouncil(null);
    councilFull.current = false;
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    sceneRef.current?.spotlight(null);
    const back = councilBack.current;
    councilBack.current = null;
    if (back) { setMinute(back.minute); setDay(back.day); setSelected(back.selected); }
  }, []);
  const stepCouncil = (dir: 1 | -1) => {
    if (!council || !tour) return;
    const next = councilNext(council.index, tour.steps.length, dir);
    if (next == null) { exitCouncil(); return; }
    setCouncil({ ...council, index: next });
  };
  const stepRef = useRef(stepCouncil);
  stepRef.current = stepCouncil;
  /* كل خطوة: لحظتها في اليوم، والقاعة التي تُبرَز وتقترب منها الكاميرا (لا اقتراب مع تقليل الحركة). */
  useEffect(() => {
    if (!councilStep) return;
    setMinute(councilStep.minute);
    setSelected(councilStep.focus);
    /* اقترابٌ أهدأ من اقتراب العرض: تبقى المباني كلها في الإطار على جهاز العرض. */
    sceneRef.current?.spotlight(councilStep.focus, { pull: 0.45, zoom: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [council?.index, Boolean(tour), sceneReady]);
  useEffect(() => {
    if (!council || council.paused || !councilStep || !tour || council.index >= tour.steps.length - 1) return;
    const timer = window.setTimeout(() => setCouncil(c => (c ? { ...c, index: Math.min(tour.steps.length - 1, c.index + 1) } : c)), councilStep.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [council, councilStep, tour]);
  /* «وضع العرض» على الشاشة العريضة: المشهد يُؤطَّر في أكبر مستطيلٍ حرّ لا يغطّيه التعليق (يساره أو فوقه)،
     ويُعاد القياس مع كل خطوة (يتغيّر طول التعليق) ومع تغيّر حجم الشاشة. */
  useEffect(() => {
    const scene = sceneRef.current, view = viewRef.current;
    if (!scene || !view) return;
    if (!councilWide) { scene.setFrame(null); councilMidRef.current = 0.5; setCouncilMid(0.5); return; }
    const measure = () => {
      const cap = view.querySelector<HTMLElement>(".hp-council-caption"), top = view.querySelector<HTMLElement>(".hp-council-top");
      const W = view.clientWidth, H = view.clientHeight;
      if (!cap || !W || !H) return;
      const gap = 20, y0 = top ? top.offsetTop + top.offsetHeight + 8 : 0;
      const cx = cap.offsetLeft, cy = cap.offsetTop, cw = cap.offsetWidth;
      const leftW = cx - gap, rightW = W - (cx + cw) - gap;
      const side = leftW >= rightW ? { x: 0, y: y0, w: leftW, h: H - y0 } : { x: cx + cw + gap, y: y0, w: rightW, h: H - y0 };
      const above = { x: 0, y: y0, w: W, h: cy - gap - y0 };
      /* المباني أعرض من ارتفاعها: يُفضَّل المستطيل الذي يتّسع لها أكبر (العرض على 2.2 أو الارتفاع، أيهما أضيق). */
      const score = (r: { w: number; h: number }) => Math.min(r.w / 2.2, r.h);
      const best = score(side) >= score(above) ? side : above;
      const mid = (best.x + best.w / 2) / W;
      councilMidRef.current = mid;
      setCouncilMid(mid);
      scene.setFrame(best);
    };
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(() => measure());
    ro.observe(view);
    const cap = view.querySelector(".hp-council-caption");
    if (cap) ro.observe(cap);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [councilWide, sceneReady, council?.index]);
  useEffect(() => {
    if (!councilOn) return;
    const onKey = (e: KeyboardEvent) => {
      const act = councilKey(e.key);
      if (!act || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopPropagation();
      if (act === "exit") exitCouncil();
      else if (act === "pause") setCouncil(c => (c ? { ...c, paused: !c.paused } : c));
      else stepRef.current(act === "next" ? 1 : -1);
    };
    /* Escape داخل ملء الشاشة يأخذه المتصفح ليخرج منه: الخروج من ملء الشاشة يُنهي المجلس أيضاً. */
    const onFull = () => {
      if (document.fullscreenElement === shellRef.current) councilFull.current = true;
      else if (!document.fullscreenElement && councilFull.current) exitCouncil();
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("fullscreenchange", onFull);
    return () => { window.removeEventListener("keydown", onKey, true); document.removeEventListener("fullscreenchange", onFull); };
  }, [councilOn, exitCouncil]);
  /* الختام: اسم القسم وأعداده وشعار بصمته من فيلم الفصل، ببوابة الفيلم نفسها على الخادم؛ رفضها = ختامٌ بلا شعار. */
  useEffect(() => {
    if (!councilOn || (councilFilm && councilFilm.scope === filmScope)) return;
    let live = true;
    const q = new URLSearchParams({ collegeId: String(collegeId), termId: String(termId) });
    if (context !== "dean") q.set("sectionId", String(sectionId || 0));
    fetch(`/api/term-film${context === "dean" ? "/college" : ""}?${q}`, { credentials: "include" })
      .then(r => (r.ok ? r.json() : null))
      .then(body => {
        if (!live) return;
        const film = body?.film;
        const closing: CouncilClosing | null = film?.closing ? { name: String(film.closing.name || ""), term: String(film.closing.term || ""), line: String(film.closing.line || ""), counts: Array.isArray(film.closing.counts) ? film.closing.counts : [] } : null;
        setCouncilFilm({ scope: filmScope, closing, mark: film?.backdrop?.halls?.length ? film.backdrop as FingerprintShape : null });
      })
      .catch(() => { if (live) setCouncilFilm({ scope: filmScope, closing: null, mark: null }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [councilOn, filmScope]);

  /* ── اللوحة ── */
  const freeUntil = (key: string) => {
    let next = model.dayEnd;
    for (const s of model.sessions) {
      if (!s.days.includes(viewDay) || (assignment.get(s.id) || s.hallKey) !== key) continue;
      if (s.start > minuteShown && s.start < next) next = s.start;
    }
    for (const w of model.foreignBusy.get(key) || []) if (w.day === viewDay && w.from > minuteShown && w.from < next) next = w.from;
    return next >= model.dayEnd ? "نهاية اليوم" : clockText(next);
  };
  /* الرأس والقاعات من الإشغال نفسه (slotStats): لا عدّادٌ يخالف ما يُرى. */
  const stats = useMemo(() => slotStats(model, occ), [occ, model]);

  const dayStrip = (key: string) => {
    const cells: React.ReactNode[] = [];
    const hall = model.hallByKey.get(key);
    for (let m = model.dayStart; m < model.dayEnd; m += 30) {
      const s = occupantsAt(model, assignment, viewDay, m + 1).get(key);
      const foreign = !s && foreignAt(model, key, viewDay, m + 1);
      const tone = s ? FIT_TOKEN[fitClass(s.students, hall?.capacity)] : foreign ? "foreign" : "empty";
      cells.push(<i key={m} data-tone={tone} className={minuteShown >= m && minuteShown < m + 30 ? "is-now" : ""} title={`${clockText(m)}${s ? ` · ${s.courseName}` : foreign ? " · جهة أخرى" : " · فارغة"}`} />);
    }
    return cells;
  };

  const planView = plan ? (() => {
    const after = metrics(model, assignment, plan.day);
    const b4 = planBefore || after;
    const on = plan.groups.filter(g => g.on);
    const total = on.reduce((t, g) => t + g.moves.length, 0);
    const starts = Array.from(new Set<number>(plan.groups.map(g => g.start))).sort((a, b) => a - b);
    const metric = (label: string, a: number, b: number, fmt: (v: number) => string, lowerBetter: boolean) => (
      <div className="hp-metric"><span>{label}</span><div><s>{fmt(a)}</s><b className={(lowerBetter ? b > a : b < a) ? "is-worse" : ""}>{fmt(b)}</b></div></div>
    );
    return (
      <section className="hp-review" aria-live="polite" aria-label={planKind === "evening" ? "خطة ضمّ المساء" : planKind === "whatif" ? "نقلاتك قبل الحفظ" : "خطة ترتيب القاعات"}>
        <header className="hp-review-head">
          <h3>{planKind === "evening" ? "ضمّ المساء" : planKind === "whatif" ? "نقلاتك باللمس" : "خطة ترتيب القاعات"} · {PULSE_DAYS.find(x => x.key === plan.day)!.label}</h3>
          <span><b>{countOf(total, MOVE)}</b> في {countOf(starts.length, { one: "وقت", two: "وقتان", few: "أوقات", many: "وقتاً" })} · لم يُحفظ شيء بعد</span>
        </header>
        {planKind === "evening" && evening ? (
          <p className="hp-evening-line"><i aria-hidden="true">☾</i> بعد الثانية ظهراً: <b>{evening.summary}</b></p>
        ) : null}
        <div className="hp-metrics">
          {planKind === "evening" && evening ? metric("قاعات مضاءة مساءً", evening.before.halls.size, evening.after.halls.size, n, true) : null}
          {planKind === "evening" && evening ? metric("طوابق مضاءة مساءً", evening.before.floors.size, evening.after.floors.size, n, true) : null}
          {metric("شعب مضغوطة في اليوم", b4.over, after.over, n, true)}
          {metric("مقاعد مهدرة في قاعات واسعة", b4.waste, after.waste, n, true)}
          {metric("شعب في قاعة تناسبها", b4.pct, after.pct, v => `${n(v)}%`, false)}
        </div>
        <div className="hp-slots" role="group" aria-label="أوقات فيها نقلات">
          {starts.map(st => (
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={st} type="button" aria-current={minuteShown >= st && minuteShown < st + 60} onClick={() => { stopPlay(); setMinute(st + 5); }}>
              <bdi dir="ltr">{clockText(st)}</bdi><i>×{n(plan.groups.filter(g => g.start === st && g.on).reduce((t, g) => t + g.moves.length, 0))}</i>
            </button>
          ))}
        </div>
        <ul className="hp-moves">
          {plan.groups.slice().sort((a, b) => a.start - b.start || a.id - b.id).map(g => (
            <li key={g.id} className={g.on ? "" : "is-off"}>
              <button type="button" data-guide-ignore="يضمّ نقلةً إلى خطة الترتيب أو يستبعدها؛ معاينة لا تحفظ شيئاً" role="switch" className="hp-switch" aria-checked={g.on} aria-label="تضمين هذه النقلة" onClick={() => toggle(g.id)} />
              <button type="button" data-guide-ignore="ينقل الساعة إلى وقت النقلة ويحدّد قاعتها؛ عرض فقط" className="hp-move-what" onClick={() => { stopPlay(); setMinute(g.start + 5); selectHall(g.moves[g.moves.length - 1].to); }}>
                {g.moves.map(mv => {
                  const s = model.sessionById.get(mv.sessionId)!, from = model.hallByKey.get(mv.from)!, to = model.hallByKey.get(mv.to)!;
                  return (
                    <span key={mv.sessionId} className="hp-move-line">
                      <b>{sessionLine(s)}</b> <em>{s.students ? `نحو ${countOf(s.students, AR.student)}` : ""}</em>
                      <span className="hp-move-path">
                        {from.code} <Pill cls={fitClass(s.students, from.capacity)} /> <em aria-hidden="true">←</em> {to.code} <Pill cls={fitClass(s.students, to.capacity)} />
                      </span>
                    </span>
                  );
                })}
                <small>
                  {s0(g, model)}
                  {g.moves.length > 1 ? " · نقلتان مترابطتان: تُفرغ قاعة ثم تملؤها" : ""}
                  {g.deps.length ? " · تعتمد على نقلة قبلها" : ""}
                </small>
              </button>
            </li>
          ))}
        </ul>
        {plan.unsolved.length ? <p className="hp-fine">بقيت {countOf(plan.unsolved.length, AR.section)} مضغوطة لا قاعة لها داخل القسم. بعد الحفظ اضغط قاعتها لتظهر قاعات القسم المجاور الفارغة.</p> : null}
        <footer className="hp-review-foot">
          <span className="hp-fine">كل نقلة مفحوصة هنا على أيام الشعبة كلها: لا قاعة تستقبل شعبتين في الوقت نفسه، ولا تنتقل شعبة إلى قاعة من نوع آخر. ويعيد الخادم الفحص عند الحفظ.</span>
          <div className="hp-row">
            {canSave ? <button type="button" data-guide-ignore="يحفظ نقلات الخطة عبر مسار النقل المعتاد في الورشة" className="hp-btn is-main" disabled={!total || saving || total > 60} onClick={savePlan}>{saving ? "يحفظ…" : `حفظ الكل (${n(total)})`}</button> : null}
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={cancelPlan} disabled={saving}>{planKind === "whatif" ? "رجوع إلى التعديل" : "إلغاء"}</button>
            {planKind === "whatif" ? <button data-guide-ignore="يلغي نقلات «ماذا لو» كلها قبل الحفظ؛ لا يكتب شيئاً" type="button" className="hp-btn" disabled={saving} onClick={() => { whatIfBackup.current = null; setPlan(null); announce("أُلغيت كل النقلات، ورجعت كل شعبة إلى قاعتها. لم يُحفظ شيء."); }}>ألغِ الكل</button> : null}
          </div>
          {total > 60 ? <span className="hp-fine">الحفظ الواحد حتى ستين نقلة: استبعد بعضها ثم احفظ.</span> : null}
        </footer>
      </section>
    );
  })() : null;

  const borrowSession = borrow ? model.sessionById.get(borrow.sessionId) || null : null;
  const sendBorrow = async () => {
    if (!borrow || !borrowSession) return;
    const opt = borrow.options.find(o => o.roomId === borrow.pick);
    if (!opt) return;
    setBorrow({ ...borrow, stage: "sending" });
    const ids: string[] = [];
    try {
      for (const op of opt.opportunities) {
        const r = await fetch("/api/hall-barter/requests", {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ collegeId, sectionId, termId, opportunityId: op.id }),
        });
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error || "تعذّر إرسال الطلب.");
        if (body?.request?.id) ids.push(String(body.request.id));
      }
      setBorrow({ ...borrow, stage: "sent", requestIds: ids });
      announce("أُرسل الطلب عبر «استعارة القاعات». لا تُحجز القاعة قبل موافقة القسم المضيف.");
    } catch (error: any) {
      setBorrow({ ...borrow, stage: ids.length ? "sent" : "form", requestIds: ids, error: String(error?.message || error) });
    }
  };
  const checkBorrow = async () => {
    if (!borrow?.requestIds?.length) return;
    try {
      const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId), termId: String(termId) });
      const board = await fetch(`/api/hall-barter?${q}`, { credentials: "include" }).then(r => r.json());
      const mine = (board?.outgoing || []).filter((x: any) => borrow.requestIds!.includes(String(x.id)));
      if (mine.length && mine.every((x: any) => x.status === "approved")) { setBorrow({ ...borrow, stage: "approved" }); announce("وافق القسم المضيف. احفظ النقل لتنتقل الشعبة."); }
      else if (mine.some((x: any) => x.status === "rejected")) setBorrow({ ...borrow, error: "اعتذر القسم المضيف عن هذا الطلب." });
      else announce("ما زال الطلب بانتظار موافقة القسم المضيف.");
    } catch { /* المحاولة التالية تكفي */ }
  };
  const saveBorrow = async () => {
    if (!borrow || !borrowSession || !props.onSaveMoves) return;
    const opt = borrow.options.find(o => o.roomId === borrow.pick);
    if (!opt) return;
    setSaving(true);
    const ok = await props.onSaveMoves([{ row: borrowSession.source, sessionId: borrowSession.id, building: opt.roomCode, hall: opt.roomHall, roomId: opt.roomId, buildingId: opt.buildingId }]).catch(() => false);
    setSaving(false);
    if (ok) { setBorrow(null); setNotice({ tone: "ok", text: `نُقلت الشعبة إلى ${opt.roomHall} في ${buildingLabelOf(opt.roomCode)} بالاستعارة.` }); }
    else setNotice({ tone: "warn", text: "لم يُحفظ النقل: رفضه فحص التعارض. الاستعارة باقية." });
  };

  const borrowCard = borrow && borrowSession ? (() => {
    const opt = borrow.options.find(o => o.roomId === borrow.pick);
    if (borrow.stage === "loading") return <div className="hp-alert"><span className="hp-spinner" aria-hidden="true" /> يقرأ قاعات الأقسام المجاورة…</div>;
    if (borrow.stage === "error") return <div className="hp-alert is-warn"><strong>تعذّر عرض الاستعارة</strong><span>{borrow.error}</span></div>;
    if (borrow.stage === "none") return <div className="hp-alert is-warn"><strong>لا قاعة مناسبة فارغة في الأقسام المجاورة أيضاً</strong><span>لا قاعة تتّسع لنحو {countOf(borrowSession.students || 0, AR.student)} وتفرغ في أيام الشعبة كلها. جرّب «رتّب قاعاتي».</span></div>;
    if (borrow.stage === "pick") return (
      <div className="hp-alert is-warn">
        <strong>لا قاعة أوسع فارغة في القسم الآن</strong>
        <span>هذه قاعات فارغة في {buildingLabelOf(borrow.options[0]?.roomCode)} طوال وقت الشعبة في أيامها كلها:</span>
        <div className="hp-row">{borrow.options.map(o => (
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={o.roomId} type="button" className="hp-btn" onClick={() => setBorrow({ ...borrow, stage: "form", pick: o.roomId })}>{o.roomHall} · {o.capacity ? countOf(o.capacity, AR.seat) : "سعة غير مسجّلة"}</button>
        ))}</div>
        <small>أو اضغط قاعةً مضيئة في المبنى المجاور.</small>
      </div>
    );
    if (!opt) return null;
    return (
      <div className="hp-request">
        <h4>طلب استعارة قاعة</h4>
        <dl>
          <dt>القاعة</dt><dd>{opt.roomHall} · {opt.capacity ? countOf(opt.capacity, AR.seat) : "سعة غير مسجّلة"} · {buildingLabelOf(opt.roomCode)}</dd>
          <dt>القسم المضيف</dt><dd>{opt.owner}</dd>
          <dt>الوقت</dt><dd>{borrowSession.days.map(d => PULSE_DAYS.find(x => x.key === d)!.label).join(" و")} · <bdi dir="ltr">{clockText(borrowSession.start)}–{clockText(borrowSession.end)}</bdi></dd>
          <dt>الشعبة</dt><dd>{sessionLine(borrowSession)}{borrowSession.students ? ` · نحو ${countOf(borrowSession.students, AR.student)}` : ""}</dd>
          <dt>بعد النقل</dt><dd><Pill cls={fitClass(borrowSession.students, opt.capacity)} /></dd>
        </dl>
        {borrow.error ? <p className="hp-fine is-warn">{borrow.error}</p> : null}
        {borrow.stage === "form" || borrow.stage === "sending" ? (
          <>
            <p className="hp-fine">يُرسل عبر «استعارة القاعات» الموجودة في البرنامج: {countOf(opt.opportunities.length, { one: "طلب", two: "طلبان", few: "طلبات", many: "طلباً" })} (طلب لكل يوم)، ولا يُحجز شيء قبل موافقة القسم المضيف.</p>
            <div className="hp-row">
              <button type="button" data-guide-ignore="يرسل طلب الاستعارة عبر استعارة القاعات الموجودة" className="hp-btn is-main" disabled={borrow.stage === "sending"} onClick={sendBorrow}>{borrow.stage === "sending" ? "يرسل…" : "اطلب استعارة"}</button>
              <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={() => setBorrow({ ...borrow, stage: "pick", pick: undefined, error: undefined })}>رجوع</button>
            </div>
          </>
        ) : borrow.stage === "sent" ? (
          <>
            <span className="hp-status">بانتظار موافقة القسم المضيف</span>
            <div className="hp-row"><button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={checkBorrow}>تحقّق من الرد</button></div>
          </>
        ) : (
          <>
            <span className="hp-status is-ok">وافق القسم المضيف</span>
            <div className="hp-row">
              <button type="button" data-guide-ignore="يحفظ نقل الشعبة إلى القاعة المستعارة عبر مسار النقل المعتاد" className="hp-btn is-main" disabled={saving} onClick={saveBorrow}>{saving ? "يحفظ…" : "حفظ النقل"}</button>
              <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={() => setBorrow(null)}>لاحقاً</button>
            </div>
          </>
        )}
      </div>
    );
  })() : null;

  const pendingCard = pending ? (
    <div className="hp-alert is-ok">
      <strong>مراجعة قبل الحفظ</strong>
      {(() => {
        const s = model.sessionById.get(pending.sessionId)!, from = model.hallByKey.get(pending.from)!, to = model.hallByKey.get(pending.to)!;
        return <span>{s.courseName}: من {from.code} إلى {to.code} · نحو {countOf(s.students || 0, AR.student)} في {countOf(to.capacity || 0, AR.seat)} · {FIT_LABEL[fitClass(s.students, to.capacity)]}. تنتقل القاعة في أيام الشعبة كلها.</span>;
      })()}
      <div className="hp-row">
        {canSave ? <button type="button" data-guide-ignore="يحفظ نقل الشعبة عبر مسار النقل المعتاد في الورشة" className="hp-btn is-main" disabled={saving} onClick={savePending}>{saving ? "يحفظ…" : "حفظ"}</button> : null}
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" disabled={saving} onClick={cancelPending}>إلغاء</button>
      </div>
    </div>
  ) : null;

  const planMini = plan && planBefore ? (() => {
    const after = metrics(model, assignment, plan.day);
    return (
      <div className="hp-mini-plan" role="status">
        <strong>{planKind === "evening" ? "ضمّ المساء قبل الحفظ" : planKind === "whatif" ? "نقلاتك قبل الحفظ" : "الخطة قبل الحفظ"}</strong>
        {planKind === "evening" && evening ? <span className="hp-mini-evening"><i aria-hidden="true">☾</i> {evening.summary}</span> : null}
        <span><i data-tone="pressed">{FIT_GLYPH.pressed}</i> مضغوطة <s>{n(planBefore.over)}</s> <b>{n(after.over)}</b></span>
        <span><i data-tone="fit">{FIT_GLYPH.fit}</i> تناسب <s>{n(planBefore.pct)}%</s> <b>{n(after.pct)}%</b></span>
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-link" onClick={() => document.querySelector(".hp-review")?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" })}>راجع النقلات</button>
      </div>
    );
  })() : null;

  /* «تغييرات لم تُحفظ: N»: الأثر قبل وبعد (المضغوطة، والتناسب، والانتقالات الضيّقة إن كانت المسارات مفتوحة). */
  const whatIfPill = whatIfNet.length && !plan && !council ? (() => {
    const imp = whatIfImpact(model, original, assignment, viewDay);
    const tightAfter = mode === "paths" ? tightCount(paths) : 0;
    const tightBefore = mode === "paths" ? tightCount(pathsBefore) : 0;
    const touched = mode === "paths" ? affectedPaths(paths, new Set(whatIfNet.map(mv => mv.sessionId))).length : 0;
    const delta = (a: number, b: number, lowerBetter: boolean) => <b className={a === b ? "" : (lowerBetter ? b < a : b > a) ? "is-better" : "is-worse"}>{a === b ? "" : <s>{n(a)}</s>}{n(b)}</b>;
    return (
      <div className="hp-whatif" role="status" aria-label={`تغييرات لم تُحفظ: ${n(whatIfNet.length)}`}>
        <div className="hp-whatif-head">
          <span className="hp-whatif-dot" aria-hidden="true" />
          <strong>تغييرات لم تُحفظ: <b>{n(whatIfNet.length)}</b></strong>
        </div>
        <div className="hp-whatif-delta">
          <span><i data-tone="pressed" aria-hidden="true">{FIT_GLYPH.pressed}</i> مضغوطة {delta(imp.overBefore, imp.overAfter, true)}</span>
          <span><i data-tone="fit" aria-hidden="true">{FIT_GLYPH.fit}</i> تناسب {imp.pctBefore === imp.pctAfter ? <b>{n(imp.pctAfter)}%</b> : <b className={imp.pctAfter > imp.pctBefore ? "is-better" : "is-worse"}><s>{n(imp.pctBefore)}%</s>{n(imp.pctAfter)}%</b>}</span>
          {mode === "paths" ? <span title={touched ? `${countOf(touched, { one: "مسار", two: "مساران", few: "مسارات", many: "مساراً" })} تغيّر بنقلاتك` : undefined}><i data-tone="path" aria-hidden="true">⤳</i> انتقالات ضيّقة {delta(tightBefore, tightAfter, true)}</span> : null}
        </div>
        <div className="hp-whatif-actions">
          <button type="button" className="hp-btn hp-btn-small" onClick={undoLast} data-guide-ignore="يتراجع عن آخر نقلة معاينة؛ لا يكتب شيئاً"><span aria-hidden="true">↶</span> تراجع</button>
          <button type="button" className="hp-btn hp-btn-small" onClick={() => discardWhatIf()} data-guide-ignore="يلغي نقلات المعاينة كلها؛ لا يكتب شيئاً">ألغِ الكل</button>
          {canSave ? <button type="button" className="hp-btn hp-btn-small is-main" onClick={reviewWhatIf} data-guide-ignore="يفتح مراجعة النقلات المعتادة؛ الحفظ هناك وحده يكتب عبر مسار النقل المعتاد">راجع واحفظ</button> : null}
        </div>
      </div>
    );
  })() : null;

  const hopLine = (path: MovePath, hop: Hop, ranked = false) => {
    const from = model.hallByKey.get(hop.from.hallKey), to = model.hallByKey.get(hop.to.hallKey);
    const key = `${path.id}|${hop.index}`;
    const nears = nearFor === key ? nearerHalls(model, assignment, layout, hop) : [];
    return (
      <div className={`hp-hop${hop.flags.length ? " is-flagged" : ""}`} key={key}>
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-hop-main" onClick={() => { setPathId(path.id); setMinute(Math.max(model.dayStart, hop.from.end - 4)); setPlaying(!reduced); }}>
          {ranked ? <b className="hp-hop-who">{path.label}</b> : null}
          <span className="hp-hop-path"><bdi dir="ltr">{clockText(hop.from.end)}</bdi> {from?.code} <em aria-hidden="true">←</em> {to?.code} <bdi dir="ltr">{clockText(hop.to.start)}</bdi></span>
          <small>{HOP_KIND_LABEL[hop.kind]} · فجوة {countOf(hop.gap, AR.minute)} · مشي نحو {countOf(Math.max(1, Math.round(hop.walk)), AR.minute)} <em className="hp-est">تقدير</em></small>
          {hop.flags.length ? <span className="hp-flags">{hop.flags.map(f => <i key={f} data-flag={f}>{HOP_FLAG_LABEL[f]}</i>)}</span> : null}
        </button>
        {canSave && hop.flags.length && !pending ? (
          nearFor === key ? (
            <div className="hp-row">
              {nears.length ? nears.map(x => (
                <button key={`${x.sessionId}-${x.hall.key}`} data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={() => previewSessionMove(x.sessionId, x.hall)}>
                  {model.sessionById.get(x.sessionId)?.courseName} ← {x.hall.code} · مشي {countOf(Math.max(1, Math.round(x.walk)), AR.minute)}
                </button>
              )) : <span className="hp-fine">لا قاعة أقرب فارغة من النوع نفسه في وقتها.</span>}
            </div>
          ) : <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn hp-btn-small" onClick={() => setNearFor(key)}>اقترح قاعة أقرب</button>
        ) : null}
      </div>
    );
  };

  /* «أزحم الممرات اليوم»: قائمة الأنهار — وهي العرض كله في المسطّح، وعلى الهاتف إن ثقل المجسّم. */
  const goToRiver = (r: River) => {
    setPlaying(false);
    if (cine !== "off") setCine("off");
    setMinute(r.at + 2);
    announce(`${riverRoute(r)} عند ${clockText(r.at)}: ${aboutStudents(r.students)} ينتقلون (تقدير).`);
  };
  const riversPanel = riversOn && riversOk ? (
    <section className="hp-rivers" aria-label="حركة الطلبة">
      <div className="hp-path-head"><strong>أزحم الممرات اليوم</strong>{topRivers.length ? <span>{countOf(topRivers.length, CROSSING)}</span> : null}</div>
      {day === "week" ? <p className="hp-fine">اختر يوماً لترى حركة الطلبة فيه.</p>
        : !sectionId ? <p className="hp-fine">اختر قسماً: الدفعات تُقرأ من صحائف خطة القسم.</p>
          : !topRivers.length ? <p className="hp-fine">{cohortState && cohortState.scope === nameScope ? "لا دفعة تنتقل بين مبنيين أو طابقين بين محاضرتين متتاليتين في هذا اليوم." : "تُقرأ دفعات القسم من صحائف الخطة…"}</p>
            : (
              <ol className="hp-river-list">
                {topRivers.map(r => {
                  const live = riverSwell(r, minute) > 0.25;
                  return (
                    <li key={r.id}>
                      <button data-guide-ignore="ينقل الساعة إلى لحظة هذا التبدّل؛ عرض فقط، لا يحفظ شيئاً" type="button" className={`hp-river-row${live ? " is-live" : ""}`} aria-current={live ? "time" : undefined}
                        style={{ ["--hp-river" as any]: riverCss(riverLoad(r.students)), ["--hp-river-w" as any]: `${Math.max(8, Math.round(riverLoad(r.students) * 100))}%` }}
                        onClick={() => goToRiver(r)}>
                        <span className="hp-river-top"><b>{riverRoute(r)}</b><bdi dir="ltr">{clockText(r.at)}</bdi></span>
                        <span className="hp-river-bar" aria-hidden="true"><i /></span>
                        <span className="hp-river-meta">{aboutStudents(r.students)} <em className="hp-est" title="سعة المقرر لكل شعبة، لا المسجّلون فعلاً">تقدير</em> · {countOf(r.cohorts, COHORT)}{r.unknown ? ` · ${countOf(r.unknown, COHORT)} بلا سعة مسجّلة` : ""}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
      <p className="hp-fine">الاتجاه والوقت من الجدول، والدفعات من صحائف الخطة (المستوى نفسه بالرمز نفسه). أما عدد المنتقلين فتقديرٌ من سعة المقرر لكل شعبة: النظام لا يعرف أي طالبٍ في أي شعبة.{teacherThreads ? ` والخيط النحاسي الدقيق أساتذةٌ ينتقلون (${countOf(teacherThreads, { one: "انتقال", two: "انتقالان", few: "انتقالات", many: "انتقالاً" })}).` : ""}</p>
    </section>
  ) : null;
  const pathsPanel = mode === "paths" ? (
    <div className="hp-info">
      {!pathsAllowed ? <p className="hp-fine">مسارات التنقّل لرئيس لجنة الجدول ورئيس القسم والعميد.</p> : day === "week" ? (
        <p className="hp-fine">اختر يوماً لترى مسارات التنقّل فيه.</p>
      ) : (
        <>
          <label className="hp-select">
            <span>مسار من؟</span>
            <select data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" value={pathId || ""} onChange={e => { setPathId(e.target.value || null); setNearFor(null); const pth = paths.find(x => x.id === e.target.value); if (pth) setMinute(Math.max(model.dayStart, pth.stops[0].start - 5)); }}>
              <option value="">اختر أستاذاً أو دفعة…</option>
              {paths.filter(x => x.kind === "teacher").length ? <optgroup label="الأساتذة">{paths.filter(x => x.kind === "teacher").map(x => <option key={x.id} value={x.id}>{x.label}{x.score ? " ⚠" : ""}</option>)}</optgroup> : null}
              {paths.filter(x => x.kind === "cohort").length ? <optgroup label="الدفعات (المستوى نفسه)">{paths.filter(x => x.kind === "cohort").map(x => <option key={x.id} value={x.id}>{x.label}{x.score ? " ⚠" : ""}</option>)}</optgroup> : null}
            </select>
          </label>
          {pendingCard}
          {activePath ? (
            <div className="hp-path-detail">
              <div className="hp-path-head"><strong>{activePath.label}</strong><span>{countOf(activePath.stops.length, AR.lecture)}</span></div>
              {activePath.hops.length ? activePath.hops.map(h => hopLine(activePath, h)) : <p className="hp-fine">لا انتقال بين محاضرتين في هذا اليوم.</p>}
            </div>
          ) : null}
          <div className="hp-ranked">
            <div className="hp-path-head"><strong>أصعب التنقلات اليوم</strong>{ranked.length ? <span>{countOf(ranked.length, { one: "انتقال", two: "انتقالان", few: "انتقالات", many: "انتقالاً" })}</span> : null}</div>
            {ranked.length ? ranked.map(r => hopLine(r.path, r.hop, true)) : <p className="hp-fine">لا انتقال صعب في هذا اليوم: لا مبنى آخر بفجوةٍ ضيّقة، ولا فراغٌ طويل، ولا ذهابٌ وإياب.</p>}
          </div>
          <p className="hp-fine">المشي تقديرٌ من مواضع القاعات في المجسّم (الطابق نفسه، طابقٌ آخر، مبنى آخر)، لا قياسٌ على الأرض.</p>
        </>
      )}
    </div>
  ) : null;

  /* تبويب القاعة: «الآن» عند كل اختيار، و«أين تذهب» حين تُفتح مراجعةٌ أو استعارة. */
  useEffect(() => { setHallTab("now"); }, [selected]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (pending || borrow) setHallTab("where"); }, [Boolean(pending), Boolean(borrow)]);
  useEffect(() => { if (!regOn || selected) setReqOpen(false); }, [regOn, selected]);

  /* اللوحة السفلية: ارتفاع المسرح وارتفاع السطر الواحد يُقاسان، والسحب يتبع الإصبع ثم يستقرّ على أقرب وقفة. */
  const sheetRef = useRef<HTMLElement>(null);
  const sheetTopRef = useRef<HTMLDivElement>(null);
  const [sheetBox, setSheetBox] = useState({ stage: 0, peek: 0 });
  const [dragH, setDragH] = useState<number | null>(null);
  const grabRef = useRef<{ y: number; h: number; t: number; lastY: number; lastT: number; dragging: boolean; id: number } | null>(null);
  const swallowClick = useRef(false);
  useEffect(() => {
    if (!sheetMode) return;
    const el = sheetRef.current, top = sheetTopRef.current, stage = el?.parentElement;
    if (!el || !top || !stage) return;
    const measure = () => setSheetBox({ stage: stage.clientHeight, peek: Math.ceil(top.getBoundingClientRect().height) + 6 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage); ro.observe(top);
    return () => ro.disconnect();
  }, [sheetMode, loading, hasHalls]);
  const sheetHeights: Record<SheetDetent, number> = {
    peek: sheetBox.peek,
    half: Math.max(sheetBox.peek + 150, Math.round(sheetBox.stage * 0.66)),
    full: Math.max(sheetBox.peek + 150, sheetBox.stage - 14),
  };
  const onGrabDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sheetMode || !sheetBox.stage || (e.pointerType === "mouse" && e.button !== 0)) return;
    const h = sheetRef.current?.getBoundingClientRect().height || sheetHeights[sheet];
    grabRef.current = { y: e.clientY, h, t: e.timeStamp, lastY: e.clientY, lastT: e.timeStamp, dragging: false, id: e.pointerId };
  };
  const onGrabMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = grabRef.current;
    if (!g || g.id !== e.pointerId) return;
    const dy = g.y - e.clientY;
    if (!g.dragging) {
      if (Math.abs(dy) < 7) return;
      g.dragging = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const lo = sheetHeights.peek, hi = sheetHeights.full;
    let next = g.h + dy;
    if (next > hi) next = hi + (next - hi) * 0.25;
    if (next < lo) next = lo - (lo - next) * 0.25;
    g.lastY = e.clientY; g.lastT = e.timeStamp;
    setDragH(Math.round(next));
  };
  const onGrabUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = grabRef.current;
    grabRef.current = null;
    if (!g || !g.dragging) return;
    swallowClick.current = true;
    window.setTimeout(() => { swallowClick.current = false; }, 0);
    const dt = Math.max(1, e.timeStamp - g.lastT + 16);
    const v = (g.lastY - e.clientY) / dt;
    const now = g.h + (g.y - e.clientY);
    const aim = now + Math.max(-1.6, Math.min(1.6, v)) * 180;
    const order: SheetDetent[] = ["peek", "half", "full"];
    const best = order.reduce((a, b) => (Math.abs(sheetHeights[b] - aim) < Math.abs(sheetHeights[a] - aim) ? b : a), order[0]);
    setSheet(best);
    setDragH(null);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (plan && sheetMode) setSheet("full"); }, [Boolean(plan), sheetMode]);
  const cycleSheet = () => setSheet(s => (s === "peek" ? "half" : s === "half" ? "full" : "peek"));

  const panel = (() => {
    if (day === "week") {
      const top = [...heat.entries()].sort((a, b) => b[1].week - a[1].week).slice(0, 6);
      return (
        <div className="hp-info">
          <p className="hp-fine">حرارة الأسبوع: ارتفاع كل قاعة ولونها نسبةُ ساعات اليوم المشغولة على الأيام الخمسة.</p>
          <ol className="hp-toplist">
            {top.map(([key, w]) => {
              const h = model.hallByKey.get(key)!;
              return (
                <li key={key}><button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" onClick={() => selectHall(key)} aria-current={selected === key}>
                  <span>{hallTitle(h)}</span><span className="hp-meter"><i style={{ width: `${Math.round(w.week * 100)}%` }} /></span><b>{n(w.week * 100)}%</b>
                </button></li>
              );
            })}
          </ol>
          {selHall ? <WeekStrip hall={selHall} heat={heat} onDay={d => setDay(d)} /> : null}
        </div>
      );
    }
    if (!selHall) return (
      <div className="hp-info hp-empty-pick">
        <p><b>اضغط قاعة</b> في المجسّم لترى شعبتها، وسعتها، وأين تذهب إن لم تناسبها.</p>
        <label className="hp-select">
          <span>أو اختر من القائمة</span>
          <select data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" value="" onChange={e => selectHall(e.target.value || null)}>
            <option value="">اختر قاعة…</option>
            {model.halls.map(h => <option key={h.key} value={h.key}>{h.buildingLabel} · {h.code}{h.capacity ? ` · ${n(h.capacity)}` : ""}</option>)}
          </select>
        </label>
      </div>
    );
    const cls = selSession ? fitClass(selSession.students, selHall.capacity) : null;
    const foreign = !selSession && foreignAt(model, selHall.key, viewDay, minuteShown);
    /* الحلقة موجودةٌ في البصمة متى كان للقسم في القاعة موعدٌ واحد في الأسبوع: لا رابط إلى بصمةٍ بلا حلقتها. */
    const fingerprintKey = props.onOpenFingerprint && !past && model.sessions.some(x => x.hallKey === selHall.key) ? registryKeyOfPulseHall(selHall) : "";
    const needsBorrow = canSave && selSession && cls === "pressed" && !suggestions.length && !plan && !pending && Boolean(sectionId);
    const whereBlock = pending ? pendingCard : plan ? (
      <p className="hp-fine">{planNotesFor(plan, selHall.key, model)}</p>
    ) : borrowCard ? borrowCard : suggestions.length ? (
      <div>
        <div className="hp-fine">قاعات أنسب وفارغة في وقت الشعبة كله، من النوع نفسه</div>
        <div className="hp-row">
          {suggestions.map(h => canSave ? (
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={h.key} type="button" className="hp-btn" onClick={() => previewMove(h)}>{h.code} · {countOf(h.capacity || 0, AR.seat)}</button>
          ) : (
            <span key={h.key} className="hp-chip">{h.code} · {countOf(h.capacity || 0, AR.seat)}</span>
          ))}
        </div>
        {!canSave ? <p className="hp-fine">{past ? "فصلٌ سابق — للقراءة: لا نقل فيه." : "للاطلاع: النقل لرئيس لجنة الجدول في ورشة القسم."}</p> : null}
        {canSave && cls === "pressed" && sectionId ? <button data-guide-ignore="يعرض قاعات القسم المجاور الفارغة؛ الطلب لا يُرسل إلا بضغطةٍ أخرى" type="button" className="hp-link" onClick={() => startBorrow(selSession!)}>أو اطلب قاعةً من قسمٍ مجاور</button> : null}
      </div>
    ) : needsBorrow ? (
      <div className="hp-alert is-warn">
        <strong>لا قاعة أوسع فارغة في القسم</strong>
        <span>كل قاعات القسم التي تتّسع لهذه الشعبة مشغولة في وقتها.</span>
        <div className="hp-row"><button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-main" onClick={() => startBorrow(selSession!)}>اعرض قاعات القسم المجاور</button></div>
      </div>
    ) : null;
    const tabs = HALL_TABS.filter(t => t.key !== "where" || whereBlock);
    const tab: HallTab = tabs.some(t => t.key === hallTab) ? hallTab : "now";
    const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const i = tabs.findIndex(t => t.key === tab);
      const step = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length];
      setHallTab(next.key);
      (e.currentTarget.querySelector(`[data-tab="${next.key}"]`) as HTMLElement | null)?.focus();
    };
    return (
      <div className="hp-info">
        <div className="hp-hall-head">
          <div>
            <h3>{hallTitle(selHall)}</h3>
            <span>{roomPlaceLabel(selHall.buildingLabel, selHall.code)}{selHall.type ? ` · ${selHall.type}` : ""}</span>
            {fingerprintKey ? <button type="button" className="hp-link hp-fp-link" onClick={() => props.onOpenFingerprint!(fingerprintKey)}
              title="افتح بصمة القسم وحلقة هذه القاعة مبرزة"
              data-guide-ignore="ينتقل إلى بصمة القسم وحلقة هذه القاعة مبرزة؛ عرضٌ لا يغيّر بيانات">
              <Fingerprint aria-hidden="true" />في البصمة
            </button> : null}
          </div>
          <b>{selHall.capacity ? countOf(selHall.capacity, AR.seat) : <span className="hp-unknown">السعة غير مسجّلة</span>}</b>
        </div>
        <div className="hp-tabs" role="tablist" aria-label="تفاصيل القاعة" onKeyDown={onTabKey}>
          {tabs.map(t => (
            <button key={t.key} type="button" role="tab" data-tab={t.key} id={`hp-tab-${t.key}`} aria-controls="hp-tabpanel" aria-selected={tab === t.key} tabIndex={tab === t.key ? 0 : -1}
              data-guide-ignore="يبدّل ما يُعرض من تفاصيل القاعة؛ عرض فقط" className={t.key === "where" ? "is-where" : undefined} onClick={() => setHallTab(t.key)}>
              {t.key === "where" ? <i aria-hidden="true" /> : null}{t.label}
            </button>
          ))}
        </div>
        <div className="hp-tabpanel" role="tabpanel" id="hp-tabpanel" aria-labelledby={`hp-tab-${tab}`} key={tab}>
          {tab === "now" ? (selSession ? (
            <div className="hp-occupant">
              <div className="hp-course">{sessionLine(selSession)}</div>
              {selSession.instructor ? <div className="hp-fine">{selSession.instructor}</div> : null}
              <div className="hp-fitline">
                <Pill cls={cls!} />
                <span>{selSession.students ? <>نحو <b>{countOf(selSession.students, AR.student)}</b> <em className="hp-est" title="سعة المقرر لكل شعبة، لا عدد المسجّلين">تقدير</em></> : "عدد الطلبة غير مسجّل"}{selHall.capacity ? ` في ${countOf(selHall.capacity, AR.seat)}` : ""}</span>
              </div>
              <div className="hp-fine"><bdi dir="ltr">{clockText(selSession.start)}–{clockText(selSession.end)}</bdi> · {selSession.days.map(d => PULSE_DAYS.find(x => x.key === d)!.label).join(" و")}</div>
              {canWhatIf ? (
                <button type="button" className="hp-btn hp-moveto-btn" aria-expanded={moveListFor === selSession.id} aria-controls="hp-moveto-list"
                  data-guide-ignore="يفتح قائمة القاعات بحالها لهذه الشعبة؛ الاختيار معاينةٌ لا تحفظ شيئاً حتى «حفظ» في المراجعة"
                  onClick={() => setMoveListFor(v => (v === selSession.id ? null : selSession.id))}>
                  <span aria-hidden="true">⇄</span> انقل إلى…
                </button>
              ) : null}
              {moveList && moveListFor === selSession.id ? <MoveToList targets={moveList} onPick={t => {
                const st = dropStatus(model, assignment, selSession.id, t.hall.key);
                if (st.tone === "red") { sceneRef.current?.shake(t.hall.key); announce(`لا تُنقل إلى ${hallTitle(t.hall)}: ${st.reason}.`); return; }
                applyWhatIfMove(selSession.id, t.hall.key, "list");
              }} onClose={() => setMoveListFor(null)} /> : null}
            </div>
          ) : (
            <div className="hp-fitline">
              <span className={`hp-pill ${foreign ? "is-foreign" : "is-empty"}`}>{foreign ? "مشغولة من جهة أخرى" : "فارغة"}</span>
              {!foreign ? <span>حتى <bdi dir="ltr">{freeUntil(selHall.key)}</bdi></span> : null}
            </div>
          )) : tab === "day" ? (
          <div>
            <div className="hp-fine">يوم القاعة من <bdi dir="ltr">{clockText(model.dayStart)}</bdi> إلى <bdi dir="ltr">{clockText(model.dayEnd)}</bdi></div>
            <div className="hp-strip" aria-hidden="true">{dayStrip(selHall.key)}</div>
          </div>
          ) : tab === "week" ? (
            <WeekStrip hall={selHall} heat={heat} onDay={d => setDay(d)} />
          ) : whereBlock}
        </div>
        <div className="hp-hall-tools">
        {!flat && sceneReady && mode === "halls" && !pending && !borrow ? (
          insideKey === selHall.key
            ? <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn hp-enter is-in" onClick={() => setInsideKey(null)}><span aria-hidden="true">↩</span> اخرج من القاعة</button>
            : <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn hp-enter" disabled={!selHall.capacity} title={selHall.capacity ? "أو اضغط القاعة مرتين في المجسّم" : "السعة غير مسجّلة: لا مقاعد تُرسم"} onClick={() => enterRef.current(selHall.key)}><span aria-hidden="true">⤢</span> ادخل القاعة</button>
        ) : null}
        <label className="hp-select is-compact">
          <span className="hp-sr">انتقل إلى قاعة</span>
          <select data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" value={selHall.key} onChange={e => selectHall(e.target.value || null)}>
            {model.halls.map(h => <option key={h.key} value={h.key}>{h.buildingLabel} · {h.code}</option>)}
          </select>
        </label>
        </div>
        {notice ? <div className={`hp-alert ${notice.tone === "ok" ? "is-ok" : "is-warn"}`} role="status"><span>{notice.text}</span></div> : null}
      </div>
    );
  })();

  /* ── طبقة التسجيل: الزرّ، والسطر، واللوحة ── */
  const toggleReg = () => {
    const next = !regOn;
    setRegOn(next);
    if (!next) { setSay(""); return; }
    setRegReload(value => value + 1);
    stopPlay(); setMode("halls"); setPathId(null); setNearFor(null); setPlan(null); setPending(null); setBorrow(null);
    setFreeGlow(false); setWalk(0); setInsideKey(null); setSelected(null); setNotice(null); openSheet();
    if (!regDoc) announce("لا فحص محفوظ لملف التسجيل في هذا الفصل بعد.");
  };
  useEffect(() => {
    if (!regOn || !regLayer) return;
    announce(regLayer.halls
      ? `${countOf(regLayer.halls, AR.room)} فيها فرق مع ملف التسجيل. اضغط قاعةً تنبض لترى طلبها جاهزاً للنسخ.`
      : regLayer.open ? `لا قاعة فيها فرق، وفي «بلا قاعة» ${countOf(regLayer.open, DIFF)} في اللوحة.` : "لا فرق مفتوح مع ملف التسجيل: جدولنا وملفهم متطابقان فيما فُحص.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regLayer]);
  const doCopy = async (key: string, text: string) => {
    const ok = await copyText(text);
    setCopied(ok ? key : `fail:${key}`);
    window.setTimeout(() => setCopied(c => (c === key || c === `fail:${key}` ? null : c)), 2200);
  };
  const copyLabel = (key: string, label: string) => (copied === key ? "نُسخ ✓" : copied === `fail:${key}` ? "تعذّر النسخ" : label);
  const regLine = (item: RegistrarRequestItem, role?: HallRegistrarEntry["role"], open = true) => (
    <li key={`${item.id}|${role || ""}`} className={`hp-reg-item${open ? "" : " is-done"}`}>
      <div className="hp-reg-id">
        {item.crn ? <span className="hp-reg-crn" dir="ltr" title="الرقم المرجعي">{item.crn}</span> : <span className="hp-reg-crn is-none">بلا رقم</span>}
        <span className="hp-reg-act" data-action={item.action}>{item.action === "edit" ? "عدّلوا" : item.action === "add" ? "أضيفوا" : "احذفوا"}</span>
        <strong>{item.courseName}</strong>
        <small>ش<bdi dir="ltr">{item.pdfSection || item.section}</bdi></small>
      </div>
      {item.action === "edit" ? (
        <ul className="hp-reg-fields">
          {withFullCourseCodes(item).fields.map(f => (
            <li key={f.field}><span className="hp-reg-label">{f.label}</span><s><RegValue field={f.field} text={f.pdf} /></s><i aria-label="إلى">←</i><b><RegValue field={f.field} text={f.ours} /></b></li>
          ))}
        </ul>
      ) : item.action === "add" ? (
        <p className="hp-reg-add">{item.fields.filter(f => f.ours && f.ours !== "—").map((f, i) => <React.Fragment key={f.field}>{i ? " · " : ""}<RegValue field={f.field} text={f.ours} /></React.Fragment>)}</p>
      ) : null}
      <div className="hp-reg-foot">
        {role === "theirs" ? <span className="hp-reg-note">ملفهم يضعها في هذه القاعة</span> : null}
        {!open ? <span className="hp-reg-note is-done">شطبه التسجيل «نُفّذ»</span> : null}
        {item.since ? <span className="hp-reg-note">{item.since === "new" ? "جديد بعد الفحص" : "تغيّر بعد الفحص"}</span> : null}
        <button data-guide-ignore="ينسخ سطر الطلب إلى الحافظة؛ لا يرسل شيئاً" type="button" className="hp-btn hp-btn-small hp-reg-copy" onClick={() => void doCopy(item.id, requestLineText(item))}>{copyLabel(item.id, "انسخ الطلب")}</button>
      </div>
    </li>
  );
  const regPanel = regOn ? (() => {
    if (!regDoc) return (
      <div className="hp-info hp-reg">
        <div className="hp-reg-empty">
          <strong>لا فحص محفوظ لملف التسجيل</strong>
          <span>حين يُرفع ملف التسجيل ويُحفظ فحصه، تنبض هنا كل قاعةٍ يختلف فيها ملفهم عن جدولنا.</span>
          {props.onOpenRegistrarCheck ? <button data-guide-ignore="يفتح «افحص جدول التسجيل» الموجود في أدوات الجدول؛ الرفع والحفظ هناك" type="button" className="hp-btn is-reg" onClick={props.onOpenRegistrarCheck}>ارفع ملف التسجيل</button> : null}
        </div>
      </div>
    );
    if (regError) return <div className="hp-info hp-reg"><div className="hp-alert is-warn" role="status"><span>{regError}</span></div></div>;
    if (!regLayer) return <div className="hp-info hp-reg"><p className="hp-fine"><span className="hp-spinner" aria-hidden="true" /> يقرأ تقرير المطابقة على جدولنا الآن…</p></div>;
    const reportLink = <button data-guide-ignore="يفتح تقرير المطابقة في الاستعلامات — لا يغيّر شيئاً" type="button" className="hp-link" onClick={openMatchReport}>افتح تقرير المطابقة كاملاً</button>;
    if (selHall) {
      const entries = regLayer.byHall.get(selHall.key) || [];
      return (
        <div className="hp-info hp-reg">
          <div className="hp-hall-head">
            <div><h3>{hallTitle(selHall)}</h3><span>{roomPlaceLabel(selHall.buildingLabel, selHall.code)}</span></div>
            <b className="hp-reg-count">{entries.length ? countOf(openCountOf(entries), DIFF, "لا فرق مفتوح") : "لا فرق"}</b>
          </div>
          {entries.length ? (
            <>
              <ul className="hp-reg-list">{entries.map(e => regLine(e.item, e.role, e.open))}</ul>
              {entries.length > 1 ? <button data-guide-ignore="ينسخ طلبات القاعة إلى الحافظة؛ لا يرسل شيئاً" type="button" className="hp-btn is-reg" onClick={() => void doCopy(`hall:${selHall.key}`, requestBlockText(entries.map(e => e.item)))}>{copyLabel(`hall:${selHall.key}`, `انسخ طلبات القاعة (${n(entries.length)})`)}</button> : null}
            </>
          ) : <p className="hp-fine">هذه القاعة كما في ملف التسجيل: لا فرق فيها.</p>}
          <div className="hp-row">
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={() => selectHall(null)}>كل القاعات</button>
            {reportLink}
          </div>
        </div>
      );
    }
    if (reqOpen && regLayer.noHall.length) return (
      <div className="hp-info hp-reg">
        <div className="hp-reg-nohall">
          <div className="hp-path-head">
            <button data-guide-ignore="يعود إلى قائمة القاعات في طبقة التسجيل؛ عرض فقط" type="button" className="hp-link hp-back" onClick={() => setReqOpen(false)}><span aria-hidden="true">›</span> كل الفروق</button>
            <span>{countOf(regLayer.noHall.length, DIFF)}</span>
          </div>
          <strong className="hp-req-title"><i aria-hidden="true">⚠</i> بلا قاعة</strong>
          <ul className="hp-reg-list">{regLayer.noHall.map(item => regLine(item, undefined, !item.done))}</ul>
          {regLayer.noHall.length > 1 ? <button data-guide-ignore="ينسخ طلبات «بلا قاعة» إلى الحافظة؛ لا يرسل شيئاً" type="button" className="hp-btn is-reg" onClick={() => void doCopy("nohall", requestBlockText(regLayer.noHall))}>{copyLabel("nohall", `انسخ طلبات «بلا قاعة» (${n(regLayer.noHall.length)})`)}</button> : null}
        </div>
        <div className="hp-row">{reportLink}</div>
      </div>
    );
    const ranked = [...regLayer.byHall.entries()].map(([key, entries]) => ({ key, entries, open: openCountOf(entries) }))
      .filter(x => x.open).sort((a, b) => b.open - a.open || model.hallByKey.get(a.key)!.code.localeCompare(model.hallByKey.get(b.key)!.code, "en", { numeric: true }));
    const everything = [...regLayer.byHall.values()].flatMap(list => list.map(e => e.item)).concat(regLayer.noHall);
    return (
      <div className="hp-info hp-reg">
        {!regLayer.total ? (
          <div className="hp-reg-clear"><strong>لا فرق مع ملف التسجيل</strong><span>كل ما في الملف يطابق جدولنا الآن.</span></div>
        ) : null}
        {ranked.length ? (
          <ol className="hp-reg-halls" aria-label="قاعات فيها فرق">
            {ranked.map(x => {
              const h = model.hallByKey.get(x.key)!;
              return (
                <li key={x.key}><button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" onClick={() => selectHall(x.key)}>
                  <i aria-hidden="true">{n(x.open)}</i><span>{hallTitle(h)}</span><small>{roomPlaceCompact(h.buildingLabel, h.code)}</small>
                </button></li>
              );
            })}
          </ol>
        ) : null}
        {regLayer.noHall.length ? (
          <button data-guide-ignore="يفتح قائمة فروق «بلا قاعة» في اللوحة؛ عرضٌ ونسخ فقط" type="button" className="hp-req-row" onClick={() => setReqOpen(true)}>
            <i aria-hidden="true">⚠</i><span>بلا قاعة</span><small>{countOf(regLayer.noHall.length, DIFF)}</small><em aria-hidden="true">‹</em>
          </button>
        ) : null}
        <div className="hp-row">
          {everything.length ? <button data-guide-ignore="ينسخ طلبات التقرير كلها إلى الحافظة؛ لا يرسل شيئاً" type="button" className="hp-btn is-reg" onClick={() => void doCopy("all", requestBlockText(everything))}>{copyLabel("all", "انسخ الطلبات كلها")}</button> : null}
          {reportLink}
        </div>
        <p className="hp-fine">النسخ وحده: لا يُرسل شيء من هنا. السطر بالرقم المرجعي كما في تقرير المطابقة، والمقرر بسبع خانات.</p>
      </div>
    );
  })() : null;

  /* ── لوحة المفاتيح على المشهد ── */
  const onStageKey = (e: React.KeyboardEvent) => {
    const scene = sceneRef.current; if (!scene) return;
    if (e.key === "ArrowLeft") { scene.rotateBy(0.12, 0); e.preventDefault(); }
    else if (e.key === "ArrowRight") { scene.rotateBy(-0.12, 0); e.preventDefault(); }
    else if (e.key === "ArrowUp") { scene.rotateBy(0, -0.08); e.preventDefault(); }
    else if (e.key === "ArrowDown") { scene.rotateBy(0, 0.08); e.preventDefault(); }
    else if (e.key === "+" || e.key === "=") { scene.zoomBy(0.88); e.preventDefault(); }
    else if (e.key === "-") { scene.zoomBy(1.14); e.preventDefault(); }
    else if (e.key === "0") { scene.resetView(); e.preventDefault(); }
  };

  /* الفصل السابق للقراءة: لا خطة معلّقة ولا نقلة محمولة ولا طلب استعارة ولا طبقة تسجيل (طبقة الفصل الجاري). */
  useEffect(() => {
    if (!past) return;
    setPlan(null); setPending(null); setWhatIf([]); setCarry(null); setBorrow(null); setRegOn(false); setFreeGlow(false); setNotice(null);
    setWalk(w => (w === 4 ? 0 : w)); setMoveListFor(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [past]);
  /* «آلة الزمن» لا تُفتح فوق عملٍ لم يُحفظ: النقلات المعلّقة تُحفظ أو تُلغى أولاً. */
  const tmBlocked = whatIf.length > 0 || Boolean(plan) || Boolean(pending) || Boolean(carry);
  const toggleTm = () => {
    if (tmOpen) { setTmOpen(false); tmScrub.setPlaying(false); return; }
    if (tmBlocked) return;
    setTmOpen(true); setRegOn(false); setMode("halls"); setPathId(null); setNearFor(null);
  };
  const tmPick = (key: string) => {
    const hallKey = resolvePulseHall(key, model.halls);
    if (!hallKey) { announce("هذه القاعة ليست في مباني النطاق الآن."); return; }
    pickRef.current(hallKey, false);
  };
  const tmPanel = tmOpen && tmTerms.length >= 2 ? (
    <div className={`hp-tm${past ? " is-past" : ""}`}>
      <TermScrubber terms={tmTerms} position={tmScrub.position} playing={tmScrub.playing} compact
        busy={Boolean(tmNear && !tmNear.current && !pastLoaded.has(pastKey(tmNear.termId)))}
        onScrub={tmScrub.scrub} onRelease={tmScrub.release} onStep={tmScrub.go} onPlay={() => tmScrub.setPlaying(!tmScrub.playing)} />
      {past ? <p className="hp-tm-note" role="status">فصلٌ سابق — للقراءة: لا ترتيب ولا «ماذا لو» ولا ضمّ مساء ولا حفظ. الألوان في اليوم والساعة نفسيهما، والقاعة الباهتة لم يستعملها القسم في ذلك الفصل.</p> : null}
    </div>
  ) : null;
  /* تحت المسرح: نموّ القسم فصلاً بفصل، والقاعات المضغوطة فصلاً بعد فصل — فلا يُدفع المجسّم عن العين. */
  const tmBelow = tmOpen && tmTerms.length >= 2 ? (
    <div className="hp-tm-row">
      <GrowthStrip terms={tmTerms} position={tmScrub.position} />
      <PressureList items={tmRepeated} terms={tmTerms} nearTermId={tmNear?.termId} onPick={tmPick}
        activeKey={(() => { const h = selected ? model.hallByKey.get(selected) : null; return h ? registryKeyOfPulseHall(h) : null; })()} />
    </div>
  ) : null;

  const heading = props.heading || (context === "dean" ? "نبض القاعات في الكلية" : "نبض القاعات");
  const dayLabel = day === "week" ? "الأسبوع كله" : PULSE_DAYS.find(x => x.key === day)!.label;

  if (loading) return <PulseSkeleton label="يقرأ القاعات والمواعيد…" />;
  if (loadError) return <div className="hp-shell"><div className="hp-empty"><strong>تعذّر فتح نبض القاعات</strong><span>{loadError}</span></div></div>;
  if (!hasHalls) return (
    <div className="hp-shell"><div className="hp-empty">
      <strong>لا قاعات لهذا النطاق بعد</strong>
      <span>تظهر القاعات حين تُسجَّل في سجل المباني والقاعات أو تُسند إليها مواعيد في هذا الفصل.</span>
    </div></div>
  );

  /* السطر الواحد: الساعة والعدّ، أو — على اللوحة السفلية — القاعة المختارة وحالها. */
  const selCls = selSession && selHall ? fitClass(selSession.students, selHall.capacity) : null;
  const hallSummary = sheetMode && selHall && !regOn && mode === "halls" && day !== "week" ? (
    <button data-guide-ignore="يفتح تفاصيل القاعة في اللوحة؛ عرض فقط" type="button" className="hp-now is-hall" onClick={() => setSheet(s => (s === "peek" ? "half" : s))}>
      <bdi dir="ltr" className="hp-now-time">{clockText(minuteShown)}</bdi>
      <b>{roomPlaceCompact(selHall.buildingLabel, selHall.code)}</b>
      <span className="hp-now-sep" aria-hidden="true">—</span>
      {selSession && selCls ? (
        <span className="hp-now-fit" data-tone={FIT_TOKEN[selCls]}><i aria-hidden="true">●</i>{FIT_LABEL[selCls]}{selSession.students ? <> · نحو <bdi dir="ltr">{n(selSession.students)}/{selHall.capacity ? n(selHall.capacity) : "؟"}</bdi></> : null}</span>
      ) : <span className="hp-now-fit" data-tone="empty"><i aria-hidden="true">○</i>فارغة</span>}
    </button>
  ) : null;
  const headLine = hallSummary || (
    <button data-guide-ignore="يُظهر عدّ القاعات كاملاً أو يخفيه؛ عرض فقط" type="button" className="hp-now" aria-expanded={statsOpen} onClick={() => setStatsOpen(o => !o)}
      title={statsOpen ? "أخفِ العدّ" : "اعرض العدّ كاملاً"} data-stats={`${stats.busy}|${stats.over}|${stats.wide}`}>
      <bdi dir="ltr" className="hp-now-time">{day === "week" ? "الأسبوع" : clockText(minuteShown)}</bdi>
      <span>{day === "week" ? countOf(model.halls.length, AR.room) : <><bdi dir="ltr">{n(stats.busy)}/{n(model.halls.length)}</bdi> مشغولة{stats.over ? <> · <span className="hp-now-over" data-tone="pressed">{n(stats.over)} مضغوطة</span></> : null}</>}</span>
      <i className="hp-now-caret" aria-hidden="true">⌄</i>
    </button>
  );
  const barEl = (
      <div className="hp-bar">
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-play" disabled={day === "week"} aria-pressed={playing || cine === "run"}
          aria-label={playing || cine === "run" ? "أوقف" : "شغّل اليوم"} title={playing || cine === "run" ? "أوقف" : "شغّل اليوم"}
          onClick={() => { if (playing || cine === "run") { stopPlay(); return; } setPending(null); setFreeGlow(false); if (playbackKind({ mode, flat }) === "cinema") startCinema(); else setPlaying(true); }}>
          <span aria-hidden="true" className="hp-play-glyph">{playing || cine === "run" ? <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" /></svg> : <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M17.5 6.2v11.6a.9.9 0 0 1-1.4.75L7.4 12.75a.9.9 0 0 1 0-1.5l8.7-5.8a.9.9 0 0 1 1.4.75z" /></svg>}</span>
        </button>
        {canSound && playbackKind({ mode, flat }) === "cinema" ? (
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-sound" aria-pressed={soundOn} onClick={toggleSound} disabled={day === "week"}
            aria-label={soundOn ? "أطفئ النغمة الخافتة مع العرض" : "شغّل نغمةً خافتة مع العرض"} title={soundOn ? "النغمة الخافتة مع العرض: مفعّلة" : "نغمة خافتة مع العرض تعلو مع الازدحام (مطفأة)"}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" fillOpacity=".18" />
              {soundOn ? <><path d="M15.5 9a4.2 4.2 0 0 1 0 6" /><path d="M18 6.5a7.6 7.6 0 0 1 0 11" /></> : <path d="M16 9.5l5 5m0-5l-5 5" />}
            </svg>
          </button>
        ) : null}
        {canSave && mode === "halls" && !regOn ? <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-magic" onClick={arrange} disabled={Boolean(plan) || saving || day === "week" || whatIf.length > 0}>✦ رتّب قاعاتي</button> : null}
        {canSave && mode === "halls" && !regOn ? <button data-guide-ignore="يقترح جمع شعب ما بعد الثانية في أقل الطوابق ويفتح مراجعتها؛ معاينة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-evening" onClick={gatherEvening} disabled={Boolean(plan) || saving || whatIf.length > 0}
          title="بعد الثانية ظهراً: اجمع الشعب القليلة في أقل الطوابق، وتنطفئ البقية"><span aria-hidden="true">☾</span> ضمّ المساء</button> : null}
        <label className="hp-range">
          <span className="hp-sr">الساعة</span>
          {day !== "week" && curve.length ? <DayTimeline curve={curve} before={curveBefore} peak={peak ? peak.students : 0} minute={minute} worst={worst ? worst.minute : null} start={model.dayStart} end={model.dayEnd} /> : null}
          <input data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="range" min={model.dayStart} max={model.dayEnd - 5} step={5} value={minuteShown} disabled={day === "week"}
            aria-valuetext={clockText(minuteShown)}
            onChange={e => { setMinute(Number(e.target.value)); stopPlay(); setPending(null); setFreeGlow(false); }} />
        </label>
        <div className="hp-days" role="group" aria-label="اليوم" style={{ ["--hp-di" as any]: day === "week" ? PULSE_DAYS.length : PULSE_DAYS.findIndex(x => x.key === day), ["--hp-dn" as any]: PULSE_DAYS.length + 1 }}>
          <span className="hp-days-thumb" aria-hidden="true" />
          {PULSE_DAYS.map(d => (
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={d.key} type="button" aria-pressed={day === d.key} onClick={() => { stopPlay(); setDay(d.key); setPlan(null); setPending(null); setBorrow(null); setWalk(0); setSay(""); }}>{d.short}</button>
          ))}
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={day === "week"} onClick={() => { setDay("week"); stopPlay(); setInsideKey(null); setPlan(null); setPending(null); setBorrow(null); setFreeGlow(false); setWalk(0); setSay("الأسبوع كله: ارتفاع كل قاعة ولونها نسبةُ ساعاتها المشغولة. اضغط يوماً تحت القاعة لتنتقل إليه."); }}>الأسبوع</button>
        </div>
      </div>
  );

  return (
    <div className={`hp-shell${council ? " is-council" : ""}`} dir="rtl" ref={shellRef}>
      <div className="hp-top">
        <div className="hp-title">
          <h2>{heading}</h2>
          <p>كل قاعة غرفةٌ تضيء حين تُشغل، ومنسوبها ولونها يقولان هل تتّسع لشعبتها.{context !== "workshop" ? " للقراءة فقط." : past && tmNear ? ` ${tmNear.termName}: فصلٌ سابق — للقراءة.` : ""}</p>
        </div>
        {tmTerms.length >= 2 && !narrow && !phoneDevice ? (
          <button data-guide-ignore="يُظهر شريط فصول القسم فيُعاد بناء المجسّم لكل فصل؛ الفصول السابقة للقراءة، لا يحفظ شيئاً" type="button" className="hp-tm-btn" aria-pressed={tmOpen}
            onClick={toggleTm} disabled={!tmOpen && tmBlocked}
            title={!tmOpen && tmBlocked ? "احفظ النقلات المعلّقة أو ألغها أولاً" : "آلة الزمن: اسحب عبر فصول القسم لترى كيف كبر وأين تكرر الضغط"}>
            <History aria-hidden="true" />آلة الزمن
          </button>
        ) : null}
        <button data-guide-ignore="يفتح مستكشف المباني: المبنى يُفتح أدواراً والدور قاعاتٍ مضاءة بما يُدرَّس الآن؛ قراءة فقط" type="button" className="hp-explorer-btn" onClick={() => setExplorerOpen(true)}
          title="مستكشف المباني: المس المبنى ليُفتح أدواراً، والدور لترى قاعاته المضاءة الآن">
          <Building2 aria-hidden="true" />المباني
        </button>
        {(context === "workshop" || context === "dean") && !narrow && !phoneDevice ? (
          <button data-guide-ignore="يعرض جولة نبض القاعات بملء الشاشة لاجتماع القسم؛ قراءة فقط، لا يحفظ شيئاً" type="button" className="hp-council-btn" onClick={enterCouncil}
            title="جولةٌ تلقائية بملء الشاشة لاجتماع القسم: الضغط، والهدر، والحلول المقترحة — بلا تحضير، ولا يُحفظ شيء">
            <Presentation aria-hidden="true" />وضع العرض
          </button>
        ) : null}
        {regContext && regList && !past ? (
          <button data-guide-ignore="يُظهر فروق ملف التسجيل على القاعات أو يخفيها؛ عرضٌ ونسخ فقط، لا إرسال" type="button" className="hp-reg-toggle" aria-pressed={regOn} onClick={toggleReg}
            title="طبقة التسجيل: تنبض كل قاعةٍ يختلف فيها ملف التسجيل عن جدولنا">
            <span className="hp-reg-dot" aria-hidden="true" />التسجيل
            {regOn && regLayer && regLayer.halls ? <b aria-label={countOf(regLayer.halls, AR.room)}>{n(regLayer.halls)}</b> : null}
          </button>
        ) : null}
        {pathsAllowed ? (
          <div className="hp-mode hp-lens" role="group" aria-label="ما يُعرض">
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={mode === "halls"} onClick={() => { setMode("halls"); setPathId(null); setNearFor(null); }}>القاعات</button>
            <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={mode === "paths"} onClick={() => { setMode("paths"); if (day === "week") setDay(viewDay); setRegOn(false); setSelected(null); setPlan(null); setFreeGlow(false); setWalk(0); setSay("مسارات التنقّل: اختر أستاذاً أو دفعة، أو اضغط انتقالاً من «أصعب التنقلات اليوم» ليُعرض مساره ويمشي مع الساعة."); openSheet(); }}>مسارات التنقّل</button>
          </div>
        ) : null}
        {riversOk ? (
          <button data-guide-ignore="يُظهر حركة الطلبة بين المباني أو يخفيها؛ عرضٌ فقط، لا يحفظ شيئاً" type="button" className="hp-river-toggle" aria-pressed={riversOn}
            title="حركة الطلبة: خطوط ضوءٍ بين المباني عند تبدّل المحاضرات، سماكتها تقديرُ من ينتقلون"
            onClick={() => {
              const next = !riversOn;
              setRiversOn(next);
              if (next) {
                /* حركة الحرم طبقةٌ بين المباني؛ أخرج من منظور القاعة واختر يوماً إذا كان المعروض أسبوعاً. */
                setInsideKey(null); setSelected(null);
                if (day === "week") setDay(viewDay);
                setRegOn(false); openSheet();
                setSay("حركة الطلبة: بين المحاضرات تجري خطوط ضوءٍ بين المباني، سماكتها تقديرُ من ينتقلون. اختر اليوم أو اضغط ممرّاً من «أزحم الممرات اليوم».");
              }
            }}>
            <svg className="hp-river-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8c3-3 6 3 9 0s6 3 9 0" /><path d="M3 14c3-3 6 3 9 0s6 3 9 0" /><path d="M3 20c3-3 6 3 9 0s6 3 9 0" opacity=".5" /></svg>
            حركة الطلبة
            {riversOn && topRivers.length ? <b aria-label={countOf(topRivers.length, CROSSING)}>{n(topRivers.length)}</b> : null}
          </button>
        ) : null}
        <div className="hp-mode" role="group" aria-label="طريقة الرسم">
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={!flat} disabled={sceneFailed} onClick={() => setFlat(false)} title={sceneFailed ? "تعذّر الرسم ثلاثي الأبعاد على هذا الجهاز" : undefined}>مجسّم</button>
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={flat} onClick={() => setFlat(true)}>مسطّح</button>
        </div>
      </div>
      {regOn ? (
        <div className="hp-reg-line" role="status">
          <span className="hp-reg-dot" aria-hidden="true" />
          {!regDoc ? <span>لا فحص محفوظ لملف التسجيل في هذا الفصل بعد.</span>
            : !regLayer ? <span>يقرأ تقرير المطابقة على جدولنا الآن…</span>
              : <span><b>{regLayer.halls ? countOf(regLayer.halls, AR.room) : "لا قاعة"}</b> فيها فرق مع ملف التسجيل{regLayer.noHall.length ? <> · و<b>{countOf(regLayer.noHall.length, DIFF)}</b> بلا قاعة</> : null} · آخر فحص {checkDay(regDoc.at)}</span>}
          <button data-guide-ignore="يُخفي طبقة التسجيل؛ عرض فقط" type="button" className="hp-link" onClick={toggleReg}>إخفاء الطبقة</button>
        </div>
      ) : mode === "halls" ? <div className="hp-walk" role="group" aria-label="أسئلة سريعة">
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={walk === 1} onClick={() => runWalk(1)}><i>1</i> أين الضغط الآن؟</button>
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={walk === 2} onClick={() => runWalk(2)}><i>2</i> أين الهدر؟</button>
        <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" aria-pressed={walk === 3} onClick={() => runWalk(3)}><i>3</i> أين أضع شعبة جديدة؟</button>
        {canSave ? <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="is-magic" aria-pressed={walk === 4} onClick={() => runWalk(4)}><i>4</i> رتّب كل شيء بضغطة</button> : null}
      </div> : null}
      {tmPanel}
      <p className="hp-say" aria-live="polite" hidden={regOn}>{say || "ابدأ بسؤالٍ من الأسئلة أعلاه، أو حرّك الساعة واضغط أي قاعة بنفسك."}</p>

      <div className={`hp-stage${narrow ? " is-narrow" : ""}${sheetMode ? " is-sheet" : ""}`} style={(() => { const sky = skyAt(day === "week" ? model.dayStart + (model.dayEnd - model.dayStart) * 0.45 : minute, model.dayStart, model.dayEnd); return { ["--hp-sky-top" as any]: sky.top, ["--hp-sky-mid" as any]: sky.mid, ...(sheetMode && sheetBox.peek ? { ["--hp-peek" as any]: `${sheetBox.peek}px` } : {}) }; })()}>
        <div className={`hp-view${insideKey ? " is-inside" : ""}${cine !== "off" ? " is-cinema" : ""}`} ref={viewRef} tabIndex={flat ? -1 : 0} onKeyDown={onStageKey}
          aria-label={flat ? undefined : "مجسّم القاعات: الأسهم للتدوير، و+ و− للتقريب، و0 للعودة"} role={flat ? undefined : "application"}>
          {sealMoment}
          {flat ? (
            <FlatBoard model={model} visuals={shown} selected={selected} onPick={key => pickRef.current(key, false)} day={day} />
          ) : (
            <>
              <div className="hp-labels" ref={labelsRef} aria-hidden="true" />
              {!sceneReady ? <div className="hp-loading"><span className="hp-spinner" aria-hidden="true" /> يجهّز المجسّم…</div> : null}
              <div className="hp-view-tools">
                <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-icon" onClick={() => sceneRef.current?.zoomBy(0.86)} aria-label="تقريب">+</button>
                <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-icon" onClick={() => sceneRef.current?.zoomBy(1.16)} aria-label="تبعيد">−</button>
                <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-icon" onClick={() => sceneRef.current?.resetView()} aria-label="عودة إلى المنظر الكامل">⟲</button>
                {exploded && !insideKey ? <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-icon hp-icon-wide" onClick={() => setSelected(null)} aria-label="أعد الطوابق إلى أماكنها">كل الطوابق</button> : null}
              </div>
              {hovered && !selected && !insideKey && !council && cine === "off" && !carry && model.hallByKey.get(hovered) ? <div className="hp-hover" aria-hidden="true">{hoverText(model, occ, hovered, day, heat)}</div> : null}
              {carry ? (() => {
                const st = carry.over ? dropMapRef.current?.get(carry.over) : null;
                const h = carry.over ? model.hallByKey.get(carry.over) : null;
                const tone = !carry.over ? "none" : carry.over === carry.from ? "same" : st?.tone || "red";
                return (
                  <div className="hp-drag-tip" ref={tipRef} data-tone={tone} aria-hidden="true">
                    {h && st ? <><i>{DROP_GLYPH[tone as DropTone] || "○"}</i><b>{h.code}</b><span>{carry.over === carry.from ? "قاعتها الآن: أفلتها لتبقى" : st.reason}</span></>
                      : <span>أفلتها على قاعة، أو هنا لتعود</span>}
                  </div>
                );
              })() : null}
              {reject && !carry ? <div className="hp-drop-reject" role="status" ref={rejectRef}><i aria-hidden="true">↩</i>{reject.text}</div> : null}
              {dockPill ? null : whatIfPill}
              {cine !== "off" && nowPoint ? (
                <div className="hp-hud" role="status" aria-live="off">
                  <span className="hp-hud-clock"><bdi dir="ltr">{clockText(minuteShown)}</bdi><small>{dayLabel}</small></span>
                  <span className="hp-hud-count"><LiveCount value={nowPoint.students} /><small>في القاعات الآن <em className="hp-est">تقدير</em></small></span>
                  <span className="hp-hud-bar" aria-hidden="true"><i style={{ width: `${peak ? Math.min(100, Math.round((nowPoint.students / peak.students) * 100)) : 0}%` }} data-over={nowPoint.over > 0 || undefined} /></span>
                </div>
              ) : null}
              {comparing ? (
                <div className="hp-split-layer"><div className="hp-split" style={{ left: `${(split * 100).toFixed(2)}%` }}>
                  <span className="hp-split-line" aria-hidden="true" />
                  <span className="hp-split-tag is-after" aria-hidden="true">{activeKind === "evening" ? "بعد الضمّ" : activeKind === "whatif" ? "بعد نقلاتك" : "بعد الترتيب"}</span>
                  <span className="hp-split-tag is-before" aria-hidden="true">الآن</span>
                  <div className="hp-split-grip" role="slider" tabIndex={0} aria-label="فاصل قبل وبعد: يساره القاعات بعد الترتيب ويمينه القاعات كما هي الآن" aria-orientation="horizontal"
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)} aria-valuetext={`بعد الترتيب ${n(split * 100)}% من المشهد`}
                    onKeyDown={e => {
                      const move = e.key === "ArrowLeft" ? -0.04 : e.key === "ArrowRight" ? 0.04 : e.key === "PageDown" ? -0.2 : e.key === "PageUp" ? 0.2 : 0;
                      if (move) setSplit(v => Math.max(0.04, Math.min(0.96, v + move)));
                      else if (e.key === "Home") setSplit(0.04);
                      else if (e.key === "End") setSplit(0.96);
                      else return;
                      e.preventDefault(); e.stopPropagation();
                    }}
                    onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); e.currentTarget.focus(); }}
                    onPointerMove={e => {
                      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
                      const r = viewRef.current?.getBoundingClientRect();
                      if (r && r.width) setSplit(Math.max(0.04, Math.min(0.96, (e.clientX - r.left) / r.width)));
                    }}>
                    <span aria-hidden="true">‹ ›</span>
                  </div>
                </div></div>
              ) : null}
              {evening && plan && !council && cine === "off" && !insideKey ? (
                <div className="hp-evening-card" role="status">
                  <span className="hp-evening-moon" aria-hidden="true">☾</span>
                  <div className="hp-evening-text">
                    <strong>{evening.summary}</strong>
                    <small>{eveningNow ? `بعد الثانية ظهراً · ${countOf(planMoves(plan).length, MOVE)} لم تُحفظ بعد` : "الخطة للمساء: حرّك الساعة إلى ما بعد الثانية لترى الطوابق تنطفئ"}</small>
                  </div>
                  <div className="hp-row">
                    {!eveningNow ? <button data-guide-ignore="ينقل الساعة إلى المساء؛ عرض فقط" type="button" className="hp-btn" onClick={() => { const at = busiestEveningMinute(model, plan.day); setMinute((at ?? EVENING_START) + 5); }}>إلى المساء</button> : null}
                    <button data-guide-ignore="يجلب مراجعة نقلات ضمّ المساء إلى العين؛ عرض فقط" type="button" className="hp-btn is-main" onClick={() => document.querySelector(".hp-review")?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" })}>راجع النقلات</button>
                  </div>
                </div>
              ) : null}
              {cine === "worst" && worst && !insideKey ? (() => {
                const h = model.hallByKey.get(worst.hallKey)!;
                return (
                  <div className="hp-caption is-worst" role="status">
                    <strong><i aria-hidden="true">{FIT_GLYPH.pressed}</i> أشدّ لحظة في اليوم · <bdi dir="ltr">{clockText(worst.minute)}</bdi></strong>
                    <span>{hallTitle(h)} · {h.buildingLabel}: نحو {countOf(worst.students, AR.student)} في {countOf(worst.capacity, AR.seat)} — <b>{countOf(worst.over, AR.student)} فوق السعة</b> <em className="hp-est">تقدير</em>{worst.pressed > 1 ? ` · ومعها ${countOf(worst.pressed - 1, AR.room)} مضغوطة أخرى` : ""}</span>
                    <div className="hp-row">
                      <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-main" onClick={continueCinema}>أكمل</button>
                      {canSave ? <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-magic" onClick={arrange} disabled={Boolean(plan) || saving}>✦ رتّب قاعاتي</button> : null}
                    </div>
                  </div>
                );
              })() : null}
              {cine === "end" && !insideKey ? (
                <div className="hp-caption" role="status">
                  <strong>انتهى اليوم</strong>
                  <span>{peak ? <>ذروة الحضور <bdi dir="ltr">{clockText(peak.minute)}</bdi> بنحو {countOf(peak.students, AR.student)} <em className="hp-est">تقدير</em></> : "لا محاضرات في هذا اليوم"}{peak ? (worst ? <> · أشدّ ضغط <bdi dir="ltr">{clockText(worst.minute)}</bdi></> : " · لا قاعة فوق سعتها") : ""}</span>
                  <div className="hp-row">
                    <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn is-main" onClick={startCinema}>أعد العرض</button>
                    <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-btn" onClick={closeCinema}>إغلاق</button>
                  </div>
                </div>
              ) : null}
              {insideKey && insideHall && insideLayout ? (
                <>
                  <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-exit" onClick={() => setInsideKey(null)}>اخرج <span aria-hidden="true">✕</span></button>
                  <div className="hp-caption is-inside" role="status">
                    <strong>{hallTitle(insideHall)} من الداخل <small>{insideHall.buildingLabel}</small></strong>
                    {insideSession ? (
                      <>
                        <span className="hp-inside-course">{sessionLine(insideSession)} · <bdi dir="ltr">{clockText(insideSession.start)}–{clockText(insideSession.end)}</bdi></span>
                        <span className="hp-fitline"><Pill cls={fitClass(insideSession.students, insideHall.capacity)} /> نحو {countOf(insideSession.students || 0, AR.student)} في {countOf(insideLayout.capacity, AR.seat)} <em className="hp-est" title="سعة المقرر لكل شعبة، لا عدد المسجّلين">تقدير</em></span>
                        {insideLayout.standingReal ? <span className="hp-inside-over"><i aria-hidden="true">{FIT_GLYPH.pressed}</i> {countOf(insideLayout.standingReal, AR.student)} بلا مقعد: يقفون عند الباب{insideLayout.standing < insideLayout.standingReal ? ` (يُرسم منهم ${n(insideLayout.standing)})` : ""}</span> : null}
                      </>
                    ) : <span className="hp-fitline"><span className="hp-pill is-empty">فارغة الآن</span> {countOf(insideLayout.capacity, AR.seat)}</span>}
                    {insideLayout.capped ? <small>القاعة كبيرة: يُرسم {countOf(insideLayout.drawn, AR.seat)} من {n(insideLayout.capacity)} بالنسبة نفسها.</small> : null}
                    {insideSession && fitClass(insideSession.students, insideHall.capacity) !== "fit" && suggestions.length && !pending && !plan ? (
                      <div className="hp-inside-where">
                        <b>أين تذهب؟</b>
                        <span className="hp-fine">قاعاتٌ أنسب وفارغة في وقت الشعبة كله — تضيء الآن في المبنى.</span>
                        <div className="hp-row">
                          {suggestions.map(h => canSave ? (
                            <button data-guide-ignore="معاينة نقلٍ من داخل القاعة؛ لا يُحفظ شيء حتى «حفظ» في المراجعة عبر مسار النقل المعتاد" key={h.key} type="button" className="hp-btn" onClick={() => { setInsideKey(null); previewMove(h); }}>{h.code} · {countOf(h.capacity || 0, AR.seat)}</button>
                          ) : (
                            <span key={h.key} className="hp-chip">{h.code} · {countOf(h.capacity || 0, AR.seat)}</span>
                          ))}
                        </div>
                        <button data-guide-ignore="أداة عرضٍ: تخرج من القاعة لترى القاعات المقترحة مضيئةً في المبنى" type="button" className="hp-link" onClick={() => setInsideKey(null)}>أرني البدائل في المبنى ↩</button>
                      </div>
                    ) : insideSession && fitClass(insideSession.students, insideHall.capacity) === "pressed" && !suggestions.length && !pending && !plan ? (
                      <div className="hp-inside-where">
                        <b>أين تذهب؟</b>
                        <span className="hp-fine">لا قاعة أوسع فارغة في القسم في وقت الشعبة كله.</span>
                        {canSave && sectionId ? <button data-guide-ignore="يعرض قاعات القسم المجاور الفارغة؛ الطلب لا يُرسل إلا بضغطةٍ أخرى" type="button" className="hp-btn" onClick={() => { const s = insideSession; setInsideKey(null); startBorrow(s); }}>اعرض قاعات القسم المجاور</button> : null}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
            </>
          )}
          {regOn && regLayer && regLayer.noHall.length && !council && !insideKey ? (
            <button data-guide-ignore="يفتح قائمة فروق «بلا قاعة» في اللوحة؛ عرضٌ ونسخ فقط" type="button" className="hp-req-badge" aria-pressed={reqOpen}
              onClick={() => { setSelected(null); setReqOpen(true); setSheet(s => (s === "peek" ? "half" : s)); }}
              aria-label={`${countOf(regLayer.noHall.length, DIFF)} بلا قاعة: افتح القائمة`}>
              <i aria-hidden="true">⚠</i><b>{n(regLayer.noHall.length)}</b> بلا قاعة
            </button>
          ) : null}
          {council && tour ? (
            <PulseCouncil steps={tour.steps} index={Math.min(council.index, tour.steps.length - 1)} paused={council.paused} reduced={reduced}
              mark={councilFilm && councilFilm.scope === filmScope ? councilFilm.mark : null}
              onNext={() => stepCouncil(1)} onPrev={() => stepCouncil(-1)} onPause={() => setCouncil(c => (c ? { ...c, paused: !c.paused } : c))} onExit={exitCouncil} />
          ) : null}
          {!hintSeen && !flat && cine === "off" && !insideKey && !council ? (
            <div className="hp-hint" role="note">
              <span><b>ابدأ هنا:</b> اضغط قاعة لترى شعبتها، ومرتين لتدخلها · اسحب للتدوير · {narrow ? "قرّب بإصبعين" : "قرّب بالعجلة أو بإصبعين"}{canWhatIf ? " · اضغط مطوّلاً على قاعةٍ مشغولة واسحبها لتنقل شعبتها معاينةً" : ""}</span>
              <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" type="button" className="hp-hint-close" onClick={() => { setHintSeen(true); writeHint(); }} aria-label="إخفاء التلميح">فهمت <span aria-hidden="true">✕</span></button>
            </div>
          ) : null}
        </div>
        <aside ref={sheetRef} className={`hp-side${sheetMode ? ` hp-sheet is-${sheet}` : ""}${sheetMode && sheet !== "peek" ? " is-open" : ""}${dragH != null ? " is-dragging" : ""}${regOn ? " is-reg" : ""}`} aria-label="تفاصيل القاعة"
          style={sheetMode && sheetBox.stage ? { height: dragH ?? sheetHeights[sheet] } : undefined}>
          <div className="hp-sheet-top" ref={sheetTopRef}>
            <div className="hp-grab" onPointerDown={onGrabDown} onPointerMove={onGrabMove} onPointerUp={onGrabUp} onPointerCancel={onGrabUp}
              onClickCapture={e => { if (swallowClick.current) { e.stopPropagation(); e.preventDefault(); } }}>
              {sheetMode ? <button data-guide-ignore="يطوي اللوحة أو يفتحها؛ عرض فقط" type="button" className="hp-sheet-handle" aria-expanded={sheet !== "peek"} onClick={cycleSheet}
                aria-label={sheet === "peek" ? "افتح اللوحة" : sheet === "half" ? "وسّع اللوحة" : "اطوِ اللوحة"}><span aria-hidden="true" /></button> : null}
              <div className="hp-clock">
                {headLine}
                <button data-guide-ignore="يُظهر مفتاح الألوان؛ عرض فقط" type="button" className="hp-info-btn" aria-expanded={infoOpen} aria-controls="hp-legend-pop" aria-label="مفتاح الألوان"
                  onClick={() => { setInfoOpen(o => !o); if (sheetMode && sheet === "peek") setSheet("half"); }}>
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5" /><circle cx="12" cy="7.6" r=".6" fill="currentColor" /></svg>
                </button>
              </div>
              {statsOpen ? (
                <div className="hp-now-more" data-stats={`${stats.busy}|${stats.over}|${stats.wide}`}>{dayLabel}{day !== "week" ? <> · مشغولة {n(stats.busy)} من {countOf(model.halls.length, AR.room)} · <span data-tone="pressed">مضغوطة {n(stats.over)}</span> · <span data-tone="wide">واسعة {n(stats.wide)}</span></> : ` · ${countOf(model.halls.length, AR.room)}`}</div>
              ) : null}
            </div>
            {sheetMode ? barEl : null}
          </div>
          {infoOpen ? (
            <div className="hp-legend hp-pop" id="hp-legend-pop" role="region" aria-label="مفتاح الألوان">
              {regOn ? (
                <>
                  <span data-tone="reg"><i aria-hidden="true">●</i>فيها فرق مع ملف التسجيل (الرقم عدد الفروق)</span>
                  <span data-tone="empty"><i aria-hidden="true">○</i>باهتة: كما في الملف</span>
                </>
              ) : day === "week" ? (
                <span className="hp-ramp"><i />قليلة الإشغال ← كثيرة الإشغال</span>
              ) : (
                <>
                  <span data-tone="fit"><i aria-hidden="true">{FIT_GLYPH.fit}</i>مناسبة</span>
                  <span data-tone="full"><i aria-hidden="true">{FIT_GLYPH.full}</i>ممتلئة</span>
                  <span data-tone="pressed"><i aria-hidden="true">{FIT_GLYPH.pressed}</i>مضغوطة</span>
                  <span data-tone="wide"><i aria-hidden="true">{FIT_GLYPH.wide}</i>واسعة على شعبتها</span>
                  <span data-tone="empty"><i aria-hidden="true">○</i>فارغة</span>
                  {model.foreignBusy.size ? <span data-tone="foreign">جهة أخرى</span> : null}
                </>
              )}
              {!regOn ? <small>عدد الطلبة تقدير: سعة المقرر لكل شعبة، لا المسجّلون فعلاً.</small> : regDoc ? <small>ملف «{regDoc.fileName}» · آخر فحص {checkDay(regDoc.at)}</small> : null}
              <button data-guide-ignore="يُخفي مفتاح الألوان؛ عرض فقط" type="button" className="hp-pop-close" onClick={() => setInfoOpen(false)} aria-label="أخفِ مفتاح الألوان">✕</button>
            </div>
          ) : null}
          <div className="hp-sheet-body">
            {sheetMode ? planView : null}
            {dockPill ? whatIfPill : null}
            {planMini}
            {riversPanel}
            {regOn && mode === "halls" ? regPanel : mode === "paths" ? pathsPanel : panel}
          </div>
        </aside>
        {sheetMode ? null : barEl}
        {sheetMode ? null : planView}
      </div>
      {tmBelow}
      {explorerOpen ? <BuildingExplorerLazy model={model} phone={Boolean(props.phone || phoneDevice)} onClose={() => setExplorerOpen(false)} /> : null}
    </div>
  );
}

/** شريحةٌ تتبع الإصبع داخل المسرح: فوقه وبجانبه، وتنقلب حين تقترب من حافته. */
function placeChip(el: HTMLElement | null, x: number, y: number) {
  if (!el) return;
  const host = el.parentElement;
  const W = host?.clientWidth || 0, H = host?.clientHeight || 0, w = el.offsetWidth, h = el.offsetHeight;
  let left = x + 16;
  if (left + w > W - 8) left = Math.max(8, x - 16 - w);
  let top = y - h - 18;
  if (top < 8) top = Math.max(8, Math.min(H - h - 8, y + 28));
  el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

/** قيمة خانةٍ في سطر الطلب: الوقت والقاعة والشعبة من اليسار إلى اليمين كما في تقرير المطابقة. */
function RegValue({ field, text }: { field: string; text: string }) {
  return field === "time" || field === "room" || field === "section" ? <bdi dir="ltr">{text}</bdi> : <>{text}</>;
}

/** حالة قاعةٍ (قبل الخطة) إلى ما يرسمه المشهد: اللون والمنسوب واللافتة كما في الحالة الأساسية. */
function visualOfState(h: PulseHall, st: HallState, showLabel: boolean): HallVisual {
  if (st.fit === "empty") return { color: 0xcfe9df, level: 0, occupied: false, label: h.code, showLabel };
  if (st.fit === "foreign") return { color: 0x5d6f67, level: 0.5, occupied: true, dim: true, label: `${h.code} · جهة أخرى`, showLabel: false };
  return { color: FIT_HEX[st.fit], level: st.level, occupied: true, pulse: st.fit === "pressed", label: `${FIT_GLYPH[st.fit]} ${h.code}`, showLabel: showLabel || st.fit === "pressed" };
}

/** عدّاد الطلبة الحيّ: يصعد ويهبط بتخفيفٍ إلى القيمة، ويعيد رسم نفسه وحده. */
function LiveCount({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const ref = useRef(value);
  useEffect(() => {
    if (prefersReduced()) { ref.current = value; setShown(value); return; }
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
      ref.current += (value - ref.current) * (1 - Math.exp(-dt * 7));
      if (Math.abs(value - ref.current) < 0.5) { ref.current = value; setShown(value); return; }
      setShown(Math.round(ref.current));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <b>{shown > 0 ? `نحو ${countOf(shown, AR.student)}` : "لا طلبة"}</b>;
}

/**
 * الخط الزمني النحيل فوق شريط الساعة: منحنى حضور اليوم، وما تحته أحمر حيث قاعةٌ فوق سعتها،
 * وعلامة أشدّ لحظة، ورأس التشغيل. يُقرأ من اليمين إلى اليسار كشريط الساعة تحته.
 */
function DayTimeline({ curve, before, peak, minute, worst, start, end }: { curve: readonly PressurePoint[]; before?: readonly PressurePoint[] | null; peak: number; minute: number; worst: number | null; start: number; end: number }) {
  const W = 1000, H = 40, base = 34, top = 5;
  const span = Math.max(1, end - 5 - start);
  const x = (m: number) => W - (Math.max(0, Math.min(span, m - start)) / span) * W;
  const y = (v: number) => base - (peak > 0 ? v / peak : 0) * (base - top);
  const shape = useMemo(() => {
    let area = `M ${x(start).toFixed(1)} ${base}`, line = "";
    curve.forEach((p, i) => {
      const next = curve[i + 1];
      const x0 = x(p.minute).toFixed(1), x1 = x(next ? next.minute : end - 5).toFixed(1), yy = y(p.students).toFixed(1);
      area += ` L ${x0} ${yy} L ${x1} ${yy}`;
      line += `${i ? " L" : "M"} ${x0} ${yy} L ${x1} ${yy}`;
    });
    area += ` L ${x(end - 5).toFixed(1)} ${base} Z`;
    const segs = (list: readonly PressurePoint[]) => {
      const out: Array<[number, number]> = [];
      list.forEach((p, i) => {
        if (!p.over) return;
        const to = list[i + 1] ? list[i + 1].minute : end - 5;
        const lastSeg = out[out.length - 1];
        if (lastSeg && lastSeg[1] === p.minute) lastSeg[1] = to; else out.push([p.minute, to]);
      });
      return out;
    };
    return { area, line, over: segs(curve), was: before ? segs(before) : [] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curve, before, peak, start, end]);
  const hours: number[] = [];
  for (let m = Math.ceil(start / 120) * 120; m < end; m += 120) if (m > start) hours.push(m);
  const head = x(minute);
  return (
    <span className="hp-timeline" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id="hp-tl-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2bd76" stopOpacity=".55" /><stop offset="1" stopColor="#4fd3a1" stopOpacity=".08" /></linearGradient>
        </defs>
        {hours.map(m => <line key={m} x1={x(m)} x2={x(m)} y1={top} y2={base} className="hp-tl-hour" />)}
        <path d={shape.area} fill="url(#hp-tl-fill)" />
        <path d={shape.line} className="hp-tl-line" />
        <line x1={0} x2={W} y1={base + 3} y2={base + 3} className="hp-tl-base" />
        {shape.was.map(([a, b]) => <line key={`w${a}`} x1={x(a)} x2={x(b)} y1={base + 6.5} y2={base + 6.5} className="hp-tl-was" />)}
        {shape.over.map(([a, b]) => <line key={a} x1={x(a)} x2={x(b)} y1={base + 3} y2={base + 3} className="hp-tl-over" />)}
        {worst != null ? <line x1={x(worst)} x2={x(worst)} y1={top - 3} y2={base + 3} className="hp-tl-worst" /> : null}
        <line x1={head} x2={head} y1={0} y2={H} className="hp-tl-head" />
      </svg>
      <span className="hp-tl-hours">{hours.map(m => <i key={m} style={{ right: `${((m - start) / span) * 100}%` }}>{String(Math.floor(m / 60)).padStart(2, "0")}</i>)}</span>
    </span>
  );
}

type SheetDetent = "peek" | "half" | "full";
type HallTab = "now" | "day" | "week" | "where";
const HALL_TABS: Array<{ key: HallTab; label: string }> = [
  { key: "now", label: "الآن" }, { key: "day", label: "يومها" }, { key: "week", label: "أسبوعها" }, { key: "where", label: "أين تذهب" },
];

/** الهاتف والدوو (حتى 900px): اللوحة سفلية فوق المجسّم بدل العمود الجانبي. */
function useSheetMode(): boolean {
  const query = "(max-width: 900px)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const fn = () => setOn(mq.matches);
    mq.addEventListener?.("change", fn);
    return () => mq.removeEventListener?.("change", fn);
  }, []);
  return on;
}

/** شاشة الهاتف: مبانٍ في عمود، ولافتاتٌ أقل. */
function useNarrow(): boolean {
  const query = "(max-width: 560px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return narrow;
}

function s0(g: { start: number }, _model: PulseModel) { return <bdi dir="ltr">{clockText(g.start)}</bdi>; }

function planNotesFor(plan: DayPlan, key: string, model: PulseModel): string {
  const notes: string[] = [];
  plan.groups.forEach(g => { if (!g.on) return; g.moves.forEach(mv => {
    if (mv.from === key) notes.push(`تنتقل شعبتها ${clockText(model.sessionById.get(mv.sessionId)!.start)} إلى ${model.hallByKey.get(mv.to)!.code}`);
    if (mv.to === key) notes.push(`تستقبل شعبة ${clockText(model.sessionById.get(mv.sessionId)!.start)} من ${model.hallByKey.get(mv.from)!.code}`);
  }); });
  return notes.length ? `في الخطة: ${notes.join("، ")}.` : "لا نقلة تخصّ هذه القاعة في الخطة.";
}

function hoverText(model: PulseModel, occ: Map<string, PulseSession>, key: string, day: PulseDay | "week", heat: ReturnType<typeof weeklyHeat>): string {
  const h = model.hallByKey.get(key)!;
  if (day === "week") return `${h.code} · إشغال الأسبوع ${n((heat.get(key)?.week || 0) * 100)}%`;
  const s = occ.get(key);
  if (!s) return `${h.code} · فارغة${h.capacity ? ` · ${countOf(h.capacity, AR.seat)}` : ""}`;
  return `${h.code} · ${s.courseName} · ${FIT_LABEL[fitClass(s.students, h.capacity)]}`;
}

function Pill({ cls }: { cls: FitClass }) {
  return <span className="hp-pill" data-tone={FIT_TOKEN[cls]}><i aria-hidden="true">{FIT_GLYPH[cls]}</i>{FIT_LABEL[cls]}</span>;
}

function WeekStrip({ hall, heat, onDay }: { hall: PulseHall; heat: ReturnType<typeof weeklyHeat>; onDay: (d: PulseDay) => void }) {
  const w = heat.get(hall.key);
  if (!w) return null;
  return (
    <div className="hp-week">
      <div className="hp-fine">أسبوع القاعة · {n(w.week * 100)}%{w.worst !== "unknown" ? ` · أسوأ حالاتها: ${FIT_LABEL[w.worst]}` : ""}</div>
      <div className="hp-week-cells">
        {PULSE_DAYS.map((d, i) => (
          <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={d.key} type="button" onClick={() => onDay(d.key)} title={`${d.label}: ${n(w.days[i] * 100)}%`}>
            <i style={{ ["--h" as any]: `${Math.round(w.days[i] * 100)}%` }} />
            <span>{d.short}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** عنوان الطابق في البديل المسطّح بالقارئ المشترك: «الأرضي»، «الثاني»، «السرداب»، «مرافق أخرى». */
const floorShortOf = (rank: number) => rank === OTHER_FLOOR_RANK ? OTHER_FLOOR_LABEL : rank === -1 ? "السرداب" : FLOOR_ORDINALS[rank] || `ط ${n(rank)}`;

/** البديل المسطّح: الطوابق صفوفاً من الأعلى إلى الأرض، والقاعة زرٌّ بمنسوبها. */
function FlatBoard({ model, visuals, selected, onPick, day }: { model: PulseModel; visuals: Map<string, HallVisual>; selected: string | null; onPick: (key: string) => void; day: PulseDay | "week" }) {
  const groups = useMemo(() => {
    const map = new Map<string, PulseHall[]>();
    model.halls.forEach(h => { const k = h.buildingCode || "—"; (map.get(k) || map.set(k, []).get(k)!).push(h); });
    return [...map.entries()].map(([code, halls]) => {
      const floors = [...new Set(halls.map(h => h.floor))].sort((a, b) => b - a);
      return { code, label: halls[0].buildingLabel, floors: floors.map(f => ({ f, halls: halls.filter(h => h.floor === f) })) };
    });
  }, [model]);
  const hex = (v: number) => `#${v.toString(16).padStart(6, "0")}`;
  return (
    <div className="hp-flat">
      {groups.map(g => (
        <section key={g.code} className="hp-flat-building" aria-label={g.label}>
          <h4>{g.label}</h4>
          {g.floors.map(fl => (
            <div key={fl.f} className="hp-flat-floor">
              <span className="hp-flat-floor-no">{floorShortOf(fl.f)}</span>
              <div className="hp-flat-rooms">
                {fl.halls.map(h => {
                  const v = visuals.get(h.key);
                  const level = v?.occupied ? Math.min(1.1, Math.max(0.08, v.level)) : 0;
                  return (
                    <button data-guide-ignore="أداة عرضٍ في نبض القاعات: تغيّر ما يُرى أو تفتح مراجعة، والحفظ وحده يكتب عبر مسار النقل المعتاد" key={h.key} type="button" className={`hp-flat-room${selected === h.key ? " is-selected" : ""}${v?.glow ? " is-glow" : ""}${v?.pulse ? " is-pulse" : ""}${v?.dim ? " is-dim" : ""}${v?.mark != null ? " is-mark" : ""}`}
                      aria-pressed={selected === h.key} onClick={() => onPick(h.key)}
                      aria-label={`${h.code}${h.capacity ? `، ${countOf(h.capacity, AR.seat)}` : ""}${v?.mark != null ? `، فيها فرق مع ملف التسجيل (${v.badge})` : day === "week" ? "" : v?.occupied && !v.dim ? "، مشغولة" : "، فارغة"}`}>
                      <i style={{ height: `${Math.min(100, level * 100)}%`, background: v?.occupied ? hex(v.color) : undefined }} />
                      <span>{h.code}</span>
                      {v?.badge ? <b className="hp-flat-badge" aria-hidden="true">{v.badge}</b> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/**
 * «انقل إلى…»: البديل بلوحة المفاتيح (وفي المسطّح، ولمن لا يرسم جهازه WebGL) — القاعات بحالها
 * للشعبة أخضر/كهرماني/أحمر وسببها، والأسهم تتنقّل، وEnter يعاين، وEscape يغلق.
 */
function MoveToList({ targets, onPick, onClose }: { targets: Array<{ hall: PulseHall; status: DropStatus }>; onPick: (t: { hall: PulseHall; status: DropStatus }) => void; onClose: () => void }) {
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => { listRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }); }, []);
  const counts = { green: 0, amber: 0, red: 0 } as Record<"green" | "amber" | "red", number>;
  targets.forEach(t => { if (t.status.tone !== "same") counts[t.status.tone]++; });
  const onKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button") || [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (k: number) => { items[Math.max(0, Math.min(items.length - 1, k))]?.focus(); e.preventDefault(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
  };
  return (
    <div className="hp-moveto">
      <div className="hp-moveto-head">
        <span><i data-tone="green" aria-hidden="true">●</i> {n(counts.green)}</span>
        <span><i data-tone="amber" aria-hidden="true">■</i> {n(counts.amber)}</span>
        <span><i data-tone="red" aria-hidden="true">✕</i> {n(counts.red)}</span>
        <small>الأسهم للتنقّل، وEnter للمعاينة، وEscape للإغلاق</small>
      </div>
      <ul id="hp-moveto-list" className="hp-moveto-list" ref={listRef} onKeyDown={onKey} aria-label="القاعات بحالها لهذه الشعبة">
        {targets.map(t => (
          <li key={t.hall.key}>
            <button type="button" data-tone={t.status.tone} aria-disabled={t.status.tone === "red" || undefined}
              data-guide-ignore="معاينة نقل الشعبة إلى هذه القاعة؛ لا يُحفظ شيء حتى «حفظ» في المراجعة"
              aria-label={`${t.hall.code}، ${t.hall.buildingLabel}: ${t.status.tone === "green" ? "تصلح" : t.status.tone === "amber" ? "تصلح بتحفّظ" : "لا تصلح"} — ${t.status.reason}`}
              onClick={() => onPick(t)}>
              <i aria-hidden="true">{DROP_GLYPH[t.status.tone]}</i>
              <b>{t.hall.code}</b>
              <small>{t.hall.buildingLabel}</small>
              <span>{t.status.reason}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PulseSkeleton({ label }: { label: string }) {
  return (
    <div className="hp-shell" aria-busy="true">
      <div className="hp-skeleton" role="status">
        <div className="hp-skel-stage"><span className="hp-spinner" aria-hidden="true" /><span>{label}</span></div>
      </div>
    </div>
  );
}
