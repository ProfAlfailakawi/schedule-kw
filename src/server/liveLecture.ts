/**
 * ── بطاقة المحاضرة على شاشة القفل: القرارات النقيّة ─────────────────────────
 *
 * ما يقرّره الخادم لبطاقة «المحاضرة الجارية أو التالية» (Live Activity على iPhone، والإشعار الدائم على Android):
 * أيّ محاضرة، وماذا يُقال عنها، ومتى تبدأ وتتبدّل وتنتهي، ومتى يُنبَّه صاحبها، ومتى يُوقَظ الخادمُ بعد ذلك.
 * لا Express ولا قاعدة بيانات هنا: الدوالّ تأخذ الصفوفَ والساعةَ وتردّ قراراً، فيُختبر كلُّ شيء بلا شبكة.
 *
 * الخصوصية (قاعدة المالك): السجلاتُ والدرجاتُ وأسماءُ المقررات والأساتذة محميّة. الحالةُ التي تغادر الخادم
 * رمزُ المقرر والقاعةُ وزمنا البداية والنهاية وعددُ ما بعدها وحسب. لا اسمَ مقرر ولا أستاذ ولا فصل.
 * نصُّ التنبيه المرافق (١٩ ديسمبر): الرمزُ والقاعةُ والوقتُ، والبطاقةُ نفسُها `privacySensitive` أصلاً. وتُوسَم الحقولُ الحسّاسة `privacySensitive` في الواجهة.
 *
 * يطابق هذا الملفُّ في المعنى ما يبنيه التطبيقُ محلياً (`BriefLecture.key` و`Briefing.focus` في
 * apple/ios/App/Shared/ScheduleShared.swift)، ويحرسه عقدُ JSON في apple/NativeTests.
 */
import { createHash } from "crypto";

export const KUWAIT_OFFSET_MS = 3 * 3600_000;
const DAY_MS = 24 * 3600_000;
/** بداية «المرجع» الذي تفكّ به Swift التواريخَ في حالة النشاط: 2001-01-01 UTC. */
export const APPLE_REFERENCE_MS = Date.UTC(2001, 0, 1);

/** البطاقةُ تبدأ قبل المحاضرة بهذا (قرارُ المالك: ساعة)، ولا تبدأ قبله. */
export const LIVE_START_BEFORE_MS = 60 * 60_000;
/** مواضعُ إيقاظ الخادم حول كل محاضرة: قبلها بساعة (البدء)، وقبلها بعشر دقائق (فحصُ تغيّر القاعة أو الإلغاء)، وعندها، ونهايتها. */
export const LIVE_CHECKS_BEFORE_MS = [60 * 60_000, 10 * 60_000, 0] as const;
/** غيابُ المحاضرة عن الصفوف يُثبَّت بقراءتين بينهما هذا القدر، لا بقراءةٍ واحدة. */
export const MISSING_CONFIRM_MS = 3 * 60_000;
/** «تغيّرت القاعة» تبقى سطراً في البطاقة هذه المدة. */
export const ROOM_CHANGED_LINGER_MS = 30 * 60_000;
/** بطاقةُ «أُلغيت» تبقى على القفل هذه المدة ثم تُزال. */
export const CANCELLED_LINGER_S = 10 * 60;
/** مفتاحُ الجهاز يموت بعدم الاستعمال هذه المدة (لا بعمره). */
export const DEVICE_KEY_IDLE_MS = 30 * DAY_MS;
/** آخرُ استعمالٍ يُكتب مرةً كلَّ هذه المدة، لا في كل طلب. */
export const DEVICE_USED_BUMP_MS = 10 * 60_000;
/** سقفُ الأجهزة المسجّلة في الخادم كله، فلا تتضخّم القراءةُ ولا الكلفة. */
export const MAX_LIVE_DEVICES = 200;
/** لا يُوقَظ الخادمُ بأقلّ من هذا، ولا يُحجز إيقاظٌ أبعد من يومين. */
export const MIN_WAKE_AHEAD_MS = 20_000;
export const MAX_WAKE_AHEAD_MS = 2 * DAY_MS;
/** الحدُّ الأقصى للأقسام (نطاقات القراءة) التي يقرؤها تشغيلٌ واحد. */
export const MAX_SCOPE_READS_PER_RUN = 24;

export const sha256Hex = (value: string): string => createHash("sha256").update(value).digest("hex");

// ── الوقت بتوقيت الكويت (UTC+3 بلا توقيتٍ صيفي) ─────────────────────────────

export const kuwaitDayStartMs = (nowMs: number): number => Math.floor((nowMs + KUWAIT_OFFSET_MS) / DAY_MS) * DAY_MS - KUWAIT_OFFSET_MS;
/** الأحد 0 … الخميس 4، الجمعة 5، السبت 6. */
export const kuwaitWeekday = (nowMs: number): number => new Date(nowMs + KUWAIT_OFFSET_MS).getUTCDay();
export const kuwaitDayKey = (nowMs: number): string => new Date(nowMs + KUWAIT_OFFSET_MS).toISOString().slice(0, 10);
export const toReferenceSeconds = (ms: number): number => (ms - APPLE_REFERENCE_MS) / 1000;

export const DAY_FLAGS = ["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"] as const;

// ── المحاضرات ────────────────────────────────────────────────────────────────

export interface LectureRowLike {
  id: number; AdCourseId: number; fstarttime: string; fendtime: string; AdRoomCode?: string; AdRoomHall?: string;
  fsunday?: boolean; fmonday?: boolean; ftuesday?: boolean; fwednesday?: boolean; fthursday?: boolean;
}

export interface LiveLecture {
  id: number;
  /** `<id>@<ثوانٍ يونكس لبدايتها>`: كما يبنيه التطبيق في `BriefLecture.key`. */
  key: string;
  start: number;
  end: number;
  code: string;
  room: string;
}

export const lectureKey = (id: number, startMs: number): string => `${id}@${Math.floor(startMs / 1000)}`;

/** «8:30» أو «08:30:00» → دقائقُ اليوم، وإلا NaN (كما يقرؤها التطبيق: ساعةٌ ودقيقة وما بعدهما يُهمَل). */
export function clockMinutes(raw: unknown): number {
  const parts = String(raw ?? "").split(":").map(part => Number.parseInt(part, 10)).filter(Number.isFinite);
  return parts.length >= 2 ? parts[0] * 60 + parts[1] : Number.NaN;
}

/**
 * محاضراتُ يوم الكويت الذي فيه `nowMs` لهذه الصفوف، مرتّبةً بالبداية.
 * الجمعةُ والسبت عطلة: لا شيء. هذا ما تُعيده «اليوم» في لوحة البداية، فالبطاقةُ والتطبيقُ يريان الشيءَ نفسه.
 */
export function lecturesOf(rows: readonly LectureRowLike[], codeOf: (courseId: number) => string, nowMs: number): LiveLecture[] {
  const weekday = kuwaitWeekday(nowMs);
  if (weekday > 4) return [];
  const flag = DAY_FLAGS[weekday];
  const day = kuwaitDayStartMs(nowMs);
  const out: LiveLecture[] = [];
  for (const row of rows) {
    if (!row[flag]) continue;
    const startMin = clockMinutes(row.fstarttime), endMin = clockMinutes(row.fendtime);
    if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) continue;
    const start = day + startMin * 60_000, end = day + endMin * 60_000;
    const id = Number(row.id) || 0;
    out.push({
      id, key: lectureKey(id, start), start, end,
      code: String(codeOf(Number(row.AdCourseId)) || ""),
      room: [row.AdRoomCode, row.AdRoomHall].filter(Boolean).map(part => String(part)).join(" · "),
    });
  }
  return out.sort((a, b) => a.start - b.start || a.id - b.id);
}

export interface LiveFocus { lecture: LiveLecture; running: boolean }

/** الجاريةُ الآن، وإلا الأقربُ بدايةً بعدها (`Briefing.focus` في التطبيق). */
export function focusLecture(lectures: readonly LiveLecture[], nowMs: number): LiveFocus | null {
  const running = lectures.find(l => l.start <= nowMs && l.end > nowMs);
  if (running) return { lecture: running, running: true };
  const next = lectures.filter(l => l.start > nowMs).sort((a, b) => a.start - b.start || a.id - b.id)[0];
  return next ? { lecture: next, running: false } : null;
}

/** تُعرض البطاقةُ للجاريةِ دائماً، وللقادمةِ إذا بقيت ساعةٌ أو أقل. */
export const withinStartWindow = (focus: LiveFocus, nowMs: number): boolean => focus.running || focus.lecture.start - nowMs <= LIVE_START_BEFORE_MS;

// ── ما تحمله البطاقة ────────────────────────────────────────────────────────

/** حالةُ النشاط كما تفكّها Swift (`NextLectureAttributes.ContentState`). التواريخُ ثوانٍ منذ 2001. */
export interface LiveLectureState {
  courseCode: string;
  room: string;
  start: number;
  end: number;
  after: number;
  english: boolean;
  changed?: "room" | "cancelled";
  previousEnd?: number;
}

export function liveStateOf(lecture: LiveLecture, lectures: readonly LiveLecture[], english: boolean, changed?: "room" | "cancelled"): LiveLectureState {
  const previous = Math.max(...lectures.filter(l => l.end > l.start && l.end < lecture.start).map(l => l.end));
  const gap = lecture.start - previous;
  return {
    courseCode: lecture.code,
    room: lecture.room,
    start: toReferenceSeconds(lecture.start),
    end: toReferenceSeconds(lecture.end),
    after: lectures.filter(l => l.start > lecture.start).length,
    english,
    ...(changed ? { changed } : {}),
    ...(gap > 0 && gap <= 30 * 60_000 ? { previousEnd: toReferenceSeconds(previous) } : {}),
  };
}

export type LiveAlert = { title: string; body: string };

/** ما يُقال في التنبيه إن توفّر: الرمزُ والقاعةُ والوقتُ (لا اسمَ مقرر: قاعدةُ المالك). غيابُه يُرجع النصَّ العامّ. */
export interface LiveAlertInfo { code?: string; room?: string; previousRoom?: string; startMs?: number }

const kuwaitClock = (ms?: number): string => (Number.isFinite(ms) && ms ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuwait", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms) : "");
const alertLine = (parts: Array<string | undefined>) => parts.filter(Boolean).join(" · ");

/** الرمزُ والقاعةُ والوقتُ فقط، بلا اسم مقرر ولا أستاذ. تنبيهاتُ البطاقة صامتةٌ دائماً. */
export const liveAlerts = {
  start: (english: boolean, info: LiveAlertInfo = {}): LiveAlert => {
    const time = kuwaitClock(info.startMs);
    const detail = english ? alertLine([time, info.room ? `Room ${info.room}` : ""]) : alertLine([time, info.room ? `قاعة ${info.room}` : ""]);
    if (english) return { title: info.code ? `Next lecture: ${info.code}` : "Your next lecture", body: detail || "It starts within the hour." };
    return { title: info.code ? `محاضرتك القادمة: ${info.code}` : "محاضرتك القادمة", body: detail || "تبدأ خلال ساعة." };
  },
  room: (english: boolean, info: LiveAlertInfo = {}): LiveAlert => {
    const time = kuwaitClock(info.startMs);
    const moved = info.room ? (info.previousRoom ? (english ? `From ${info.previousRoom} to ${info.room}` : `من ${info.previousRoom} إلى ${info.room}`) : (english ? `Now ${info.room}` : `القاعة الآن ${info.room}`)) : "";
    const detail = alertLine([moved, time]);
    if (english) return { title: info.code ? `Room changed: ${info.code}` : "Lecture room changed", body: detail || "Open the app to see the new room." };
    return { title: info.code ? `تغيّرت قاعة ${info.code}` : "تغيّرت قاعة المحاضرة", body: detail || "افتح التطبيق لمعرفة القاعة الجديدة." };
  },
  cancelled: (english: boolean, info: LiveAlertInfo = {}): LiveAlert => {
    const time = kuwaitClock(info.startMs);
    if (english) return { title: info.code ? `Lecture cancelled: ${info.code}` : "Lecture cancelled", body: time || "Open the app for details." };
    return { title: info.code ? `أُلغيت محاضرة ${info.code}` : "أُلغيت المحاضرة", body: time || "افتح التطبيق للتفاصيل." };
  },
};

/** الأعلى يفوز بالجزيرة وأعلى القفل إن وُجدت بطاقاتٌ أخرى. */
export const liveRelevance = (running: boolean): number => (running ? 100 : 50);

// ── ما يُرسل إلى Apple ──────────────────────────────────────────────────────

export type LiveEvent = "start" | "update" | "end";

export interface LiveApsOptions {
  now: number;
  running: boolean;
  /** end/dismissal، بالثواني منذ الآن؛ 0 = فوراً. */
  dismissInS?: number;
  alert?: LiveAlert;
  /** للبدء وحده: `NextLectureAttributes` ومفتاحُ المحاضرة. */
  lecture?: string;
  /** iOS 18+: يطلب من النظام تسليم توكن التحديث للبطاقة التي بدأها. */
  inputPushToken?: boolean;
  staleAtMs?: number;
}

/**
 * قاموسُ `aps` لدفعةٍ واحدة (Apple: Starting and updating Live Activities with push notifications).
 * `stale-date` حدُّ المحاضرة نفسها: بدايتُها للقادمة (فتنقلب الواجهةُ إلى «جارية» ولو لم يُفتح التطبيق)
 * ونهايتُها للجارية (فلا يبقى عدّادٌ متجمّدٌ على 0:00 إن تأخّر الإنهاء). ولا يكون ماضياً أبداً.
 */
export function liveAps(event: LiveEvent, state: LiveLectureState, lectureEndMs: number, options: LiveApsOptions): Record<string, unknown> {
  const timestamp = Math.floor(options.now / 1000);
  const aps: Record<string, unknown> = { timestamp, event, "content-state": state };
  if (event === "end") {
    aps["dismissal-date"] = timestamp + Math.max(0, Math.floor(options.dismissInS ?? 0));
  } else {
    const staleAt = options.staleAtMs ?? (options.running ? lectureEndMs : fromReferenceSeconds(state.start));
    aps["stale-date"] = Math.max(timestamp + 1, Math.floor(staleAt / 1000));
    aps["relevance-score"] = liveRelevance(options.running);
  }
  if (event === "start") {
    aps["attributes-type"] = "NextLectureAttributes";
    aps.attributes = { lecture: options.lecture ?? "" };
    if (options.inputPushToken) aps["input-push-token"] = 1;
  }
  // بلا صوت أبداً: الصمتُ قاعدةُ المالك. التنبيهُ نفسُه (نصٌّ بلا اسم مقرر) لا يُرسل إلا لتغيّر القاعة أو الإلغاء، وللبدء عن بُعد وحده
  // لأن Apple تعرض بطاقةً بدأها push بتنبيهٍ مرافق.
  if (options.alert) aps.alert = { ...options.alert };
  return aps;
}

export const fromReferenceSeconds = (seconds: number): number => APPLE_REFERENCE_MS + seconds * 1000;

// ── سجلُّ البطاقة المعروضة على جهاز ─────────────────────────────────────────

export interface LiveCardRecord {
  /** `sha256(activityId)`: معرّفُ الوثيقة. */
  id: string;
  activityId: string;
  token: string;
  /** مفتاحُ المحاضرة التي تتبعها البطاقة. */
  key: string;
  /** صفُّها في خطة الجهاز: يعلم الخادمُ أمرَها فيحكم عليها؛ وإلا تُترك لتطبيقها. */
  managed?: boolean;
  /** نهايةُ تلك المحاضرة، حين عُرفت: من يُنهي البطاقةَ في وقتها. */
  endMs?: number;
  deviceHash: string;
  createdAt: number;
  updatedAt: number;
  lastHash?: string;
  lastPushAt?: number;
  lastRoom?: string;
  /** رمزُ المحاضرة ووقتُ بدايتها: لنصّ تنبيه الإلغاء بعد أن تغيب من الخطة. */
  code?: string;
  startMs?: number;
  roomChangedAt?: number;
  alertedRoomAt?: number;
  missingSince?: number;
  /** الإرسالُ الجاري: لا يُرسل شيءٌ آخر لهذه البطاقة حتى ينتهي (أو يمضي وقتُه). */
  pendingUntil?: number;
}

export type LivePlan =
  | { kind: "none"; card?: Partial<LiveCardRecord> }
  | { kind: "update"; state: LiveLectureState; running: boolean; endMs: number; priority: 5 | 10; alert?: LiveAlert; hash: string; card: Partial<LiveCardRecord>; after?: Partial<LiveCardRecord> }
  | { kind: "end"; state: LiveLectureState; running: boolean; dismissInS: number; alert?: LiveAlert; hash: string; card: Partial<LiveCardRecord> }
  | { kind: "start"; lecture: LiveLecture; state: LiveLectureState; running: boolean; alert: LiveAlert };

const stableHash = (value: unknown): string => sha256Hex(JSON.stringify(value)).slice(0, 24);

export interface PlanInput {
  lectures: readonly LiveLecture[];
  now: number;
  english: boolean;
  /** البطاقةُ المسجّلة لهذا الجهاز الآن، إن وُجدت. */
  card: LiveCardRecord | null;
  /** يملك الجهازُ توكنَ بدءٍ عن بُعد، وليس موقوفاً اليوم. */
  canStart: boolean;
  /** هل بدأ الخادمُ (أو التطبيقُ) بطاقةَ هذه المحاضرة لهذا الجهاز من قبل؟ */
  alreadyStarted: (key: string) => boolean;
}

/**
 * ما يُفعل بجهازٍ واحد الآن. نقيّةٌ: لا تقرأ ولا ترسل. لا تُبدّل البطاقةَ المسجّلة بمحاضرةٍ أخرى من عندها
 * (التطبيقُ هو من يختار حين يُفتح): تتبع ما سجّله الجهاز، وتبدأ بطاقةً جديدة حين لا توجد واحدة.
 */
export function planDevice(input: PlanInput): LivePlan {
  const { lectures, now, english, card } = input;
  if (card) {
    const rowId = keyRowId(card.key);
    // التطبيقُ قد يعرض محاضرةً لم يعلم بها الخادم بعد (خطةٌ أقدم): لا يُحكم عليها ولا تُلغى، تُنهى في وقتها وحسب.
    if (!card.managed) {
      if (card.endMs && now >= card.endMs) return { kind: "end", state: endedState(card, english), running: true, dismissInS: 0, hash: "ended", card: {} };
      return { kind: "none" };
    }
    const lecture = lectures.find(l => l.id === rowId);
    if (!lecture) {
      if (card.endMs && now >= card.endMs) return { kind: "end", state: endedState(card, english), running: true, dismissInS: 0, hash: "ended", card: {} };
      // غابت قبل نهايتها: لا تُعدّ ملغاةً إلا بقراءتين بينهما ثلاثُ دقائق، فلا يمحو بطاقةً قراءةٌ عابرة.
      if (!card.missingSince) return { kind: "none", card: { missingSince: now } };
      if (now - card.missingSince < MISSING_CONFIRM_MS) return { kind: "none" };
      return { kind: "end", state: endedState(card, english, "cancelled"), running: false, dismissInS: CANCELLED_LINGER_S, alert: liveAlerts.cancelled(english, { code: card.code, startMs: card.startMs }), hash: "cancelled", card: {} };
    }
    const roomChanged = card.lastRoom !== undefined && card.lastRoom !== lecture.room && now - (card.alertedRoomAt ?? 0) > 5 * 60_000;
    const changedAt = roomChanged ? now : card.roomChangedAt;
    const changed = changedAt && now - changedAt < ROOM_CHANGED_LINGER_MS ? "room" as const : undefined;
    const running = now >= lecture.start;
    // ما يتعلق بتغيّر القاعة لا يُكتب إلا بعد إرسالٍ ناجح (after)، فإن فشل الإرسالُ أُعيدت المحاولةُ والتنبيهُ في الجولة التالية.
    const cardPatch = { key: lecture.key, endMs: lecture.end, code: lecture.code, startMs: lecture.start, missingSince: 0, ...(roomChanged ? {} : { lastRoom: lecture.room }) };
    const after: Partial<LiveCardRecord> = roomChanged ? { lastRoom: lecture.room, roomChangedAt: now, alertedRoomAt: now } : {};
    if (now >= lecture.end) {
      return { kind: "end", state: liveStateOf(lecture, lectures, english), running: true, dismissInS: 0, hash: "ended", card: cardPatch };
    }
    const state = liveStateOf(lecture, lectures, english, changed);
    const hash = hashOf(state, running);
    if (card.lastHash === hash && !roomChanged) return { kind: "none", card: cardPatch };
    // الأولويةُ 10 والتنبيهُ لتغيّر القاعة وحده؛ كل ما سواه أولويةُ 5 صامتة.
    return { kind: "update", state, running, endMs: lecture.end, priority: roomChanged ? 10 : 5, ...(roomChanged ? { alert: liveAlerts.room(english, { code: lecture.code, room: lecture.room, previousRoom: card.lastRoom, startMs: lecture.start }) } : {}), hash, card: cardPatch, after };
  }
  if (!input.canStart) return { kind: "none" };
  const focus = focusLecture(lectures, now);
  if (!focus || !withinStartWindow(focus, now) || input.alreadyStarted(focus.lecture.key)) return { kind: "none" };
  return { kind: "start", lecture: focus.lecture, state: liveStateOf(focus.lecture, lectures, english), running: focus.running, alert: liveAlerts.start(english, { code: focus.lecture.code, room: focus.lecture.room, startMs: focus.lecture.start }) };
}

/** رقمُ صفّ الجدول في مفتاح المحاضرة `<id>@<ثوانٍ>`. */
export const keyRowId = (key: string): number => Number.parseInt(String(key).split("@")[0], 10) || 0;

function endedState(card: LiveCardRecord, english: boolean, changed?: "cancelled"): LiveLectureState {
  const end = card.endMs ?? card.updatedAt;
  return { courseCode: "", room: "", start: toReferenceSeconds(end), end: toReferenceSeconds(end), after: 0, english, ...(changed ? { changed } : {}) };
}

/** هل تغيّر الإرسالُ منذ آخر ما بلغ الجهاز؟ (الهاش يحمل حرفَ الطور في آخره: r جارية، u قادمة.) */
export const hashOf = (state: LiveLectureState, running: boolean): string => `${stableHash({ state, running })}${running ? "r" : "u"}`;

// ── متى يُوقَظ الخادمُ بعد ذلك ───────────────────────────────────────────────

/** أقربُ موضع إيقاظٍ بعد `now` من مواضع هذه المحاضرات، أو بدايةُ الصباح التالي (05:00 بتوقيت الكويت) إن لم يبقَ شيء. */
export function nextBoundary(lectures: readonly LiveLecture[], now: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const lecture of lectures) {
    if (lecture.end <= now) continue;
    for (const before of LIVE_CHECKS_BEFORE_MS) {
      const at = lecture.start - before;
      if (at > now + MIN_WAKE_AHEAD_MS && at < best) best = at;
    }
    if (lecture.end > now + MIN_WAKE_AHEAD_MS && lecture.end < best) best = lecture.end;
  }
  const morning = kuwaitDayStartMs(now) + DAY_MS + 5 * 3600_000;
  return Math.min(best, morning);
}

/** اسمُ مهمةِ Cloud Tasks: دقيقةٌ واحدة لا يُحجز لها إلا إيقاظٌ واحد، فلا يتكرر الحجز من نسخٍ متعددة. */
export const wakeTaskName = (atMs: number, attempt = 0): string => `live-lecture-${Math.round(atMs / 60_000)}${attempt ? `-r${attempt}` : ""}`;
/** الدقيقةُ الكاملةُ التالية (أو هذه إن وقعت على حدّها): لا تُحجز أبداً في دقيقةٍ مضت، فلا يصطدم الاسمُ بمهمةٍ نُفّذت. */
export const wakeSlotMs = (atMs: number): number => Math.ceil(atMs / 60_000) * 60_000;

// ── مفاتيح الأجهزة ──────────────────────────────────────────────────────────

export interface LiveDeviceRecord {
  /** `sha256(deviceId)`. */
  id: string;
  userId: number;
  /** `sha256(المفتاح)`: المفتاحُ نفسه لا يُحفظ. */
  keyHash: string;
  createdAt: number;
  /** آخرُ استعمالٍ حقيقي: عليه تنتهي الصلاحية. */
  usedAt: number;
  language: "ar" | "en";
  startToken?: string;
  startTokenAt?: number;
  /** يوم الكويت (yyyy-MM-dd) الذي أخفى فيه صاحبُه البطاقة: لا بدءَ عن بُعد فيه. */
  pausedDay?: string;
  cardId?: string;
  os?: number;
}

export const keyExpired = (device: Pick<LiveDeviceRecord, "usedAt">, now: number): boolean => now - Number(device.usedAt || 0) > DEVICE_KEY_IDLE_MS;
/** التاريخُ الذي يكتبه التطبيق: يومُ الكويت الحالي أو لا شيء. */
export const pausedToday = (device: Pick<LiveDeviceRecord, "pausedDay">, now: number): boolean => Boolean(device.pausedDay) && device.pausedDay === kuwaitDayKey(now);

export const TOKEN_PATTERN = /^[0-9a-fA-F]{32,512}$/;
export const LECTURE_KEY_PATTERN = /^\d{1,12}@\d{9,11}$/;
export const DEVICE_ID_PATTERN = /^[A-Za-z0-9-]{8,80}$/;
export const ACTIVITY_ID_PATTERN = /^[A-Za-z0-9-]{8,160}$/;
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ── قراءةٌ لجهازٍ يستطلع (Android) ──────────────────────────────────────────

export interface LiveReading {
  focus: { key: string; running: boolean; state: LiveLectureState } | null;
}

export function liveReading(lectures: readonly LiveLecture[], now: number, english: boolean): LiveReading {
  const focus = focusLecture(lectures, now);
  if (!focus || !withinStartWindow(focus, now)) return { focus: null };
  return { focus: { key: focus.lecture.key, running: focus.running, state: liveStateOf(focus.lecture, lectures, english) } };
}
