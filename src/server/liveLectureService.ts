/**
 * ── بطاقةُ المحاضرة: التسجيلُ، وتشغيلُ الإيقاظ، والإرسال ─────────────────────
 *
 * كلُّ ما يحتاجه الخادمُ ليتبع بطاقةً على جهاز: يحفظ جهازاً بمفتاحه وخطته (صفوفُ اليوم التي رآها صاحبُه في لوحته)، وبطاقتَه المعروضة،
 * ثم يُوقَظ عند حدود المحاضرات فيقرأ تلك الصفوفَ نفسها من الجدول، ويحكم (liveLecture.planDevice)، ويرسل إلى Apple.
 *
 * ما يحكم هذا الملف (قواعدُ المراجعات السابقة):
 *  - لا مسارَ للمستخدم ولا حفظٍ ولا دفعٍ ينتظر الإرسال: الإرسالُ كلُّه داخل تشغيلِ الإيقاظ، والتسجيلُ يحجز إيقاظاً ولا ينتظره، وخطؤه لا يصل أحداً.
 *  - القراءاتُ مسقَّفة: أجهزةٌ ≤ MAX_LIVE_DEVICES، وأقسامٌ ≤ MAX_SCOPE_READS_PER_RUN في التشغيل، وجهازٌ لم يحن موعدُه لا يُقرأ له شيء.
 *  - البطاقةُ تتبع ما سجّله الجهاز: لا يبدّلها الخادمُ بمحاضرةٍ أخرى. وغيابُ المحاضرة لا يُلغيها إلا بقراءتين بينهما ثلاثُ دقائق.
 *  - «إخفاء» حقلٌ واحدٌ مخصَّص (pausedDay) لا يقرؤه غيرُ قرار البدء؛ وسجلُّ «ما فُتح» مجموعةٌ منفصلة.
 *  - مفتاحُ الجهاز يموت بعدم الاستعمال (usedAt)، ويُجدَّد عند كل استعمال.
 */
import { randomBytes, timingSafeEqual } from "crypto";
import {
  ACTIVITY_ID_PATTERN, DAY_PATTERN, DEVICE_ID_PATTERN, DEVICE_KEY_IDLE_MS, DEVICE_USED_BUMP_MS, LECTURE_KEY_PATTERN, MAX_LIVE_DEVICES,
  MAX_SCOPE_READS_PER_RUN, MAX_WAKE_AHEAD_MS, MIN_WAKE_AHEAD_MS, MISSING_CONFIRM_MS, TOKEN_PATTERN,
  type LiveCardRecord, type LiveDeviceRecord, type LiveLectureState, type LiveLecture, type LiveAlert,
  keyExpired, keyRowId, kuwaitDayKey, lecturesOf, liveAps, nextBoundary, pausedToday, planDevice, sha256Hex,
} from "./liveLecture";

export const DEVICES = "liveLectureDevices" as const;
export const CARDS = "liveLectureCards" as const;
export const LEDGER = "liveLectureLedger" as const;

/** ما يلزم من مخزن وثائق الميزات (يطابق Repository.*FeatureDoc): في الاختبار مخزنٌ في الذاكرة. */
export interface LiveStore {
  get<T = any>(collection: typeof DEVICES | typeof CARDS | typeof LEDGER, id: string): Promise<T | null>;
  list<T = any>(collection: typeof DEVICES | typeof CARDS | typeof LEDGER, limit: number): Promise<T[]>;
  save<T = any>(collection: typeof DEVICES | typeof CARDS | typeof LEDGER, id: string, row: T): Promise<unknown>;
  update<T = any, R = unknown>(collection: typeof DEVICES | typeof CARDS | typeof LEDGER, id: string,
    fn: (current: T | null) => { next: T; result: R } | { refuse: R }): Promise<{ ok: true; result: R; next: T } | { ok: false; result: R }>;
  delete(collection: typeof DEVICES | typeof CARDS | typeof LEDGER, id: string): Promise<unknown>;
}

export interface PlanRow { id: number; sectionId: number }
export interface LivePlanDoc { termId: number; rows: PlanRow[]; planAt: number; planHash: string }
export type LiveDevice = LiveDeviceRecord & { plan?: LivePlanDoc; nextAt?: number };

export interface ScheduleRowLike {
  id: number; AdCourseId: number; AdTermId: number; AdSectionId: number; fstarttime: string; fendtime: string;
  AdRoomCode?: string; AdRoomHall?: string; fsunday?: boolean; fmonday?: boolean; ftuesday?: boolean; fwednesday?: boolean; fthursday?: boolean;
}

export type LiveSendResult = { ok: boolean; gone: boolean; skipped?: boolean; error?: string };

export interface LiveDeps {
  store: LiveStore;
  now: () => number;
  /** صفوفُ قسمٍ في فصل (مخبّأة في المستودع): قراءةٌ واحدة لكل قسم في التشغيل. */
  readSection: (sectionId: number, termId: number) => Promise<ScheduleRowLike[]>;
  /** رمزُ المقرر من معرّفه (المستودع يخبّئ المقررات). */
  courseCodes: () => Promise<Map<number, string>>;
  send: (token: string, aps: Record<string, unknown>, options: { priority: 5 | 10; event: string }) => Promise<LiveSendResult>;
  /** يحجز إيقاظاً في الوقت المعطى؛ لا يرمي، ولا ينتظره مسارُ مستخدم. */
  book: (atMs: number) => Promise<void>;
  /** الصفُّ بمعرّفه (للتحقق من نطاق القارئ عند حفظ الخطة). */
  scheduleById: (id: number) => Promise<ScheduleRowLike | undefined>;
  log?: (message: string) => void;
}

const MAX_PLAN_ROWS = 40;
const PLAN_MAX_AGE_MS = 14 * 24 * 3600_000;
const START_TOKEN_MAX_AGE_MS = 60 * 24 * 3600_000;
const PENDING_MS = 60_000;
const PLAN_REFRESH_MS = 6 * 3600_000;
const RECHECK_MISSING_MS = MISSING_CONFIRM_MS + 60_000;

export class LiveRefusal extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const safeEqualHex = (a: string, b: string): boolean => {
  const x = Buffer.from(String(a), "utf8"), y = Buffer.from(String(b), "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createLiveService(deps: LiveDeps) {
  const { store, now } = deps;
  const log = deps.log || (() => undefined);

  /** يبحث عن الجهاز ويتحقق من مفتاحه؛ ويجدّد آخر استعمالٍ (على الاستعمال الحقيقي). */
  async function authenticate(deviceId: unknown, deviceKey: unknown): Promise<LiveDevice> {
    const id = String(deviceId ?? ""), key = String(deviceKey ?? "");
    if (!DEVICE_ID_PATTERN.test(id) || key.length < 20 || key.length > 200) throw new LiveRefusal(401, "unknown device");
    const device = await store.get<LiveDevice>(DEVICES, sha256Hex(id));
    if (!device || !safeEqualHex(device.keyHash, sha256Hex(key))) throw new LiveRefusal(401, "unknown device");
    const t = now();
    if (keyExpired(device, t)) {
      await store.delete(DEVICES, device.id);
      throw new LiveRefusal(401, "key expired");
    }
    if (t - device.usedAt >= DEVICE_USED_BUMP_MS) {
      device.usedAt = t;
      await store.update<LiveDevice>(DEVICES, device.id, current => current ? { next: { ...current, usedAt: t }, result: null } : { refuse: null });
    }
    return device;
  }

  async function patchDevice(id: string, patch: Partial<LiveDevice>): Promise<LiveDevice | null> {
    const out = await store.update<LiveDevice, null>(DEVICES, id, current => current ? { next: { ...current, ...patch }, result: null } : { refuse: null });
    return out.ok ? out.next : null;
  }

  /** حجزُ إيقاظٍ لا ينتظره أحد وخطؤه لا يصل أحداً. */
  function wakeSoon(atMs?: number): void {
    const at = atMs ?? now() + MIN_WAKE_AHEAD_MS + 5_000;
    void Promise.resolve().then(() => deps.book(at)).catch(error => log(`[LiveLecture] wake not booked: ${String((error as Error)?.message || error)}`));
  }

  // ── الخطة: يسجّلها التطبيقُ بجلسته كلما قرأ لوحتَه ───────────────────────────

  async function savePlan(input: {
    userId: number; deviceId: unknown; termId: unknown; rows: unknown; language: unknown; rotate: unknown;
    /** أقسامُ القارئ (الحَكَمُ نفسه الذي تقرأ به اللوحة). */
    allowedSections: ReadonlySet<number>;
  }): Promise<{ key?: string }> {
    const deviceId = String(input.deviceId ?? "");
    const termId = Math.floor(Number(input.termId) || 0);
    if (!DEVICE_ID_PATTERN.test(deviceId) || termId <= 0 || !Array.isArray(input.rows)) throw new LiveRefusal(400, "bad plan");
    const ids = [...new Set(input.rows.map(value => Math.floor(Number(value) || 0)).filter(value => value > 0))].sort((a, b) => a - b);
    if (ids.length > MAX_PLAN_ROWS) throw new LiveRefusal(400, "too many rows");
    const language = input.language === "en" ? "en" : "ar";
    const t = now();
    const id = sha256Hex(deviceId);
    const planHash = sha256Hex(`${termId}|${ids.join(",")}`).slice(0, 24);
    const existing = await store.get<LiveDevice>(DEVICES, id);

    let key: string | undefined;
    const sameOwner = existing && existing.userId === input.userId && !keyExpired(existing, t);
    if (!sameOwner || input.rotate === true) {
      // جهازٌ جديد، أو صارت لغيره، أو فقد صاحبُه مفتاحَه: مفتاحٌ جديد يُعاد مرةً واحدة.
      if (!existing) {
        const all = await store.list(DEVICES, MAX_LIVE_DEVICES + 1);
        if (all.length >= MAX_LIVE_DEVICES) throw new LiveRefusal(429, "device limit");
      }
      if (existing?.cardId && existing.userId !== input.userId) await store.delete(CARDS, existing.cardId);
      key = randomBytes(24).toString("base64url");
    }

    // الخطةُ نفسها قبل ست ساعات: لا قراءةَ صفوف ولا كتابةَ جديدة، يُجدَّد الاستعمالُ وحسب.
    if (sameOwner && !key && existing!.plan?.planHash === planHash && t - existing!.plan.planAt < PLAN_REFRESH_MS) {
      await patchDevice(id, { usedAt: t, language });
      // سلسلةُ الإيقاظ انقطعت (حجزٌ فشل)؟ يُرمَّم من هذا الفتح؛ وإلا فلا حجزَ جديد.
      if (!existing!.nextAt || existing!.nextAt < t - 5 * 60_000) wakeSoon();
      return {};
    }

    const rows: PlanRow[] = [];
    for (const rowId of ids) {
      const row = await deps.scheduleById(rowId);
      if (!row || Number(row.AdTermId) !== termId || !input.allowedSections.has(Number(row.AdSectionId))) continue;
      rows.push({ id: rowId, sectionId: Number(row.AdSectionId) });
    }
    const plan: LivePlanDoc = { termId, rows, planAt: t, planHash };
    const base: LiveDevice = sameOwner && existing ? existing : {
      id, userId: input.userId, keyHash: "", createdAt: t, usedAt: t, language,
    };
    const next: LiveDevice = {
      ...base, userId: input.userId, usedAt: t, language, plan, nextAt: 0,
      ...(key ? { keyHash: sha256Hex(key), createdAt: t, ...(sameOwner ? {} : { startToken: undefined, startTokenAt: undefined, pausedDay: undefined, cardId: undefined }) } : {}),
    };
    await store.save(DEVICES, id, stripUndefined(next));
    wakeSoon();
    return key ? { key } : {};
  }

  // ── ما يسجّله الجهازُ بمفتاحه ────────────────────────────────────────────────

  async function registerCard(input: { deviceId: unknown; deviceKey: unknown; activityId: unknown; token: unknown; key: unknown; endSec: unknown; language: unknown }): Promise<void> {
    const device = await authenticate(input.deviceId, input.deviceKey);
    const activityId = String(input.activityId ?? ""), token = String(input.token ?? ""), key = String(input.key ?? "");
    if (!ACTIVITY_ID_PATTERN.test(activityId) || !TOKEN_PATTERN.test(token) || !LECTURE_KEY_PATTERN.test(key)) throw new LiveRefusal(400, "bad card");
    const t = now();
    const endSec = Number(input.endSec);
    const endMs = Number.isFinite(endSec) && endSec * 1000 > t - 3600_000 && endSec * 1000 < t + 24 * 3600_000 ? Math.floor(endSec) * 1000 : undefined;
    const id = sha256Hex(activityId);
    const language = input.language === "en" ? "en" : "ar";
    const previous = await store.get<LiveCardRecord>(CARDS, id);
    const card: LiveCardRecord = {
      id, activityId, token: token.toLowerCase(), key, ...(endMs ? { endMs } : {}), deviceHash: device.id,
      createdAt: previous?.createdAt ?? t, updatedAt: t,
      // ما رآه صاحبُه الآن: لا تنبيهَ إلا لما يتغيّر بعده.
      ...(previous && previous.key === key ? { lastHash: previous.lastHash, lastRoom: previous.lastRoom, roomChangedAt: previous.roomChangedAt, alertedRoomAt: previous.alertedRoomAt } : {}),
    };
    await store.save(CARDS, id, stripUndefined(card));
    // بطاقةٌ فتحها التطبيقُ لا يفتحها الخادمُ ثانيةً، ولو بعد «إخفاء».
    await store.save(LEDGER, sha256Hex(`${device.id}|${key}`), { at: t });
    if (device.cardId && device.cardId !== id) await store.delete(CARDS, device.cardId);
    await patchDevice(device.id, { cardId: id, language, nextAt: 0 });
    wakeSoon();
  }

  /** «أوقف الدفع إلى هذا التوكن»: يطابق التوكنَ وحده (لا مفتاحَ للجهاز) كما يرسله الـ outbox بعد خروج الشخص. */
  async function removeCard(activityId: unknown, token: unknown): Promise<void> {
    const id = String(activityId ?? ""), supplied = String(token ?? "").toLowerCase();
    if (!ACTIVITY_ID_PATTERN.test(id) || !TOKEN_PATTERN.test(supplied)) return;
    const hash = sha256Hex(id);
    const card = await store.get<LiveCardRecord>(CARDS, hash);
    if (!card || !safeEqualHex(card.token, supplied)) return;
    await store.delete(CARDS, hash);
    const device = await store.get<LiveDevice>(DEVICES, card.deviceHash);
    if (device?.cardId === hash) await patchDevice(device.id, { cardId: undefined });
  }

  async function registerStartToken(input: { deviceId: unknown; deviceKey: unknown; token: unknown; language: unknown; os: unknown }): Promise<void> {
    const device = await authenticate(input.deviceId, input.deviceKey);
    const token = String(input.token ?? "");
    if (!TOKEN_PATTERN.test(token)) throw new LiveRefusal(400, "bad token");
    await patchDevice(device.id, { startToken: token.toLowerCase(), startTokenAt: now(), language: input.language === "en" ? "en" : "ar", os: Math.floor(Number(input.os) || 0), nextAt: 0 });
    wakeSoon();
  }

  async function removeStartToken(deviceId: unknown, token: unknown): Promise<void> {
    const id = String(deviceId ?? ""), supplied = String(token ?? "").toLowerCase();
    if (!DEVICE_ID_PATTERN.test(id) || !TOKEN_PATTERN.test(supplied)) return;
    const device = await store.get<LiveDevice>(DEVICES, sha256Hex(id));
    if (device?.startToken && safeEqualHex(device.startToken, supplied)) await patchDevice(device.id, { startToken: undefined, startTokenAt: undefined });
  }

  /** «إخفاء اليوم»: حقلٌ مخصَّص يكتبه هذا المسارُ وحده. */
  async function pause(input: { deviceId: unknown; deviceKey: unknown; day: unknown }): Promise<void> {
    const device = await authenticate(input.deviceId, input.deviceKey);
    const day = String(input.day ?? "");
    if (!DAY_PATTERN.test(day) || day !== kuwaitDayKey(now())) throw new LiveRefusal(400, "bad day");
    await patchDevice(device.id, { pausedDay: day });
  }

  /** سحبُ البطاقة بإصبع: لا يعيدها الخادمُ لتلك المحاضرة. */
  async function dismissed(input: { deviceId: unknown; deviceKey: unknown; key: unknown }): Promise<void> {
    const device = await authenticate(input.deviceId, input.deviceKey);
    const key = String(input.key ?? "");
    if (!LECTURE_KEY_PATTERN.test(key)) throw new LiveRefusal(400, "bad key");
    await store.save(LEDGER, sha256Hex(`${device.id}|${key}`), { at: now() });
  }

  // ── الإيقاظ ─────────────────────────────────────────────────────────────────

  interface Due { device: LiveDevice; plan: LivePlanDoc }

  async function dispatch(card: LiveCardRecord, aps: Record<string, unknown>, priority: 5 | 10, event: string, hash: string, patch: Partial<LiveCardRecord>, finalEnd: boolean, after: Partial<LiveCardRecord> = {}): Promise<void> {
    // إرسالٌ واحدٌ في كل مرة لكل بطاقة، ولو اختلفت تشغيلاتٌ متزامنة.
    const claim = await store.update<LiveCardRecord, boolean>(CARDS, card.id, current => {
      if (!current) return { refuse: false };
      if (current.pendingUntil && current.pendingUntil > now()) return { refuse: false };
      return { next: { ...current, ...patch, pendingUntil: now() + PENDING_MS }, result: true };
    });
    if (!claim.ok) return;
    const result = await deps.send(card.token, aps, { priority, event });
    if (result.gone || (result.ok && finalEnd)) {
      await store.delete(CARDS, card.id);
      const device = await store.get<LiveDevice>(DEVICES, card.deviceHash);
      if (device?.cardId === card.id) await patchDevice(device.id, { cardId: undefined });
      return;
    }
    await store.update<LiveCardRecord>(CARDS, card.id, current => current
      ? { next: { ...current, pendingUntil: 0, ...(result.ok ? { ...after, lastHash: hash, lastPushAt: now() } : {}) }, result: null }
      : { refuse: null });
    if (!result.ok && !result.skipped) log(`[LiveLecture] APNs ${event} failed: ${result.error || "unknown"}`);
  }

  async function startCard(device: LiveDevice, lecture: LiveLecture, state: LiveLectureState, running: boolean, alert: LiveAlert): Promise<void> {
    const ledgerId = sha256Hex(`${device.id}|${lecture.key}`);
    const claim = await store.update<{ at: number }, boolean>(LEDGER, ledgerId, current => current ? { refuse: false } : { next: { at: now() }, result: true });
    if (!claim.ok) return;
    const aps = liveAps("start", state, lecture.end, { now: now(), running, alert, lecture: lecture.key, inputPushToken: Number(device.os) >= 18 });
    const result = await deps.send(device.startToken!, aps, { priority: 5, event: "start" });
    if (result.ok) return;
    // لم يصل: يُسمح بمحاولةٍ لاحقة. وتوكنٌ ميّت يُحذف.
    await store.delete(LEDGER, ledgerId);
    if (result.gone) await patchDevice(device.id, { startToken: undefined, startTokenAt: undefined });
    else if (!result.skipped) log(`[LiveLecture] APNs start failed: ${result.error || "unknown"}`);
  }

  /** تشغيلٌ واحد: يعالج الأجهزةَ التي حان موعدُها ويحجز الإيقاظَ التالي. لا يرمي إلا إن تعذّرت قراءةُ الأجهزة. */
  async function run(): Promise<{ processed: number; sent: number; nextWake: number | null }> {
    const t = now();
    const all = await store.list<LiveDevice>(DEVICES, MAX_LIVE_DEVICES + 1);
    if (all.length > MAX_LIVE_DEVICES) log("[LiveLecture] device limit reached: the extra devices are ignored");
    const due: Due[] = [];
    let globalNext = Number.POSITIVE_INFINITY;
    for (const device of all.slice(0, MAX_LIVE_DEVICES)) {
      if (keyExpired(device, t)) {
        await store.delete(DEVICES, device.id);
        if (device.cardId) await store.delete(CARDS, device.cardId);
        continue;
      }
      const plan = device.plan;
      if (!plan || !plan.rows.length || t - plan.planAt > PLAN_MAX_AGE_MS) {
        if (!device.cardId) continue;
      }
      if (device.nextAt && device.nextAt > t + 30_000) { globalNext = Math.min(globalNext, device.nextAt); continue; }
      due.push({ device, plan: plan ?? { termId: 0, rows: [], planAt: 0, planHash: "" } });
    }

    // الصفوفُ: قراءةٌ واحدة لكل (قسم، فصل) مطلوب، وسقفٌ للتشغيل.
    const wanted = new Map<string, { sectionId: number; termId: number }>();
    for (const { plan } of due) for (const row of plan.rows) wanted.set(`${plan.termId}:${row.sectionId}`, { sectionId: row.sectionId, termId: plan.termId });
    const reading = [...wanted.entries()].slice(0, MAX_SCOPE_READS_PER_RUN);
    const sections = new Map<string, Map<number, ScheduleRowLike>>();
    const failed = new Set<string>();
    await Promise.all(reading.map(async ([key, { sectionId, termId }]) => {
      try { sections.set(key, new Map((await deps.readSection(sectionId, termId)).map(row => [Number(row.id), row]))); }
      catch (error) { failed.add(key); log(`[LiveLecture] section read failed: ${String((error as Error)?.message || error)}`); }
    }));
    const codes = due.length ? await deps.courseCodes().catch(() => new Map<number, string>()) : new Map<number, string>();

    let processed = 0, sent = 0;
    for (const { device, plan } of due) {
      // ~20 s per run: the rest wait for the next wake-up a moment later (the answer must come back before the task times out).
      if (now() - t >= RUN_BUDGET_MS) {
        const later = now() + RUN_BUDGET_MS;
        await patchDevice(device.id, { nextAt: later });
        globalNext = Math.min(globalNext, later);
        continue;
      }
      const keys = plan.rows.map(row => `${plan.termId}:${row.sectionId}`);
      // قراءةٌ لم تتم (سقفٌ أو فشل): لا يُحكم بغياب شيءٍ على ما لم يُقرأ؛ يُعاد بعد دقيقتين.
      if (keys.some(key => !sections.has(key))) {
        const retry = t + 120_000;
        await patchDevice(device.id, { nextAt: retry });
        globalNext = Math.min(globalNext, retry);
        continue;
      }
      processed += 1;
      const rows: ScheduleRowLike[] = [];
      for (const row of plan.rows) {
        const found = sections.get(`${plan.termId}:${row.sectionId}`)?.get(row.id);
        if (found && Number(found.AdTermId) === plan.termId) rows.push(found);
      }
      const english = device.language === "en";
      const lectures = lecturesOf(rows, courseId => codes.get(courseId) || "", t);
      const card = device.cardId ? await store.get<LiveCardRecord>(CARDS, device.cardId) : null;
      if (device.cardId && !card) await patchDevice(device.id, { cardId: undefined });
      const planIds = new Set(plan.rows.map(row => row.id));
      const decision = planDevice({
        lectures, now: t, english,
        card: card ? { ...card, managed: planIds.has(keyRowId(card.key)) } : null,
        canStart: Boolean(device.startToken) && t - Number(device.startTokenAt || 0) <= START_TOKEN_MAX_AGE_MS && !pausedToday(device, t) && t - plan.planAt <= PLAN_MAX_AGE_MS,
        alreadyStarted: () => false,
      });
      let recheck = 0;
      try {
        if (decision.kind === "start") {
          const ledger = await store.get(LEDGER, sha256Hex(`${device.id}|${decision.lecture.key}`));
          if (!ledger) { await startCard(device, decision.lecture, decision.state, decision.running, decision.alert); sent += 1; }
        } else if (card && decision.kind === "update") {
          await dispatch(card, liveAps("update", decision.state, decision.endMs, { now: t, running: decision.running, ...(decision.alert ? { alert: decision.alert } : {}) }),
            decision.priority, "update", decision.hash, decision.card, false, decision.after);
          sent += 1;
        } else if (card && decision.kind === "end") {
          await dispatch(card, liveAps("end", decision.state, t, { now: t, running: decision.running, dismissInS: decision.dismissInS, ...(decision.alert ? { alert: decision.alert } : {}) }),
            decision.alert ? 10 : 5, "end", decision.hash, decision.card ?? {}, true);
          sent += 1;
          // Reconcile the next lecture after the old activity has ended and
          // its device registration has been removed.
          recheck = t + 60_000;
        } else if (card && decision.kind === "none" && decision.card) {
          await store.update<LiveCardRecord>(CARDS, card.id, current => current ? { next: { ...current, ...decision.card }, result: null } : { refuse: null });
          if (decision.card.missingSince) recheck = t + RECHECK_MISSING_MS;
        } else if (card && decision.kind === "none" && card.missingSince && !decision.card) {
          recheck = t + RECHECK_MISSING_MS;
        }
      } catch (error) {
        // خطأٌ في جهازٍ لا يوقف الباقين، ويُعاد الجهازُ بعد قليل.
        log(`[LiveLecture] device failed: ${String((error as Error)?.message || error)}`);
        recheck = t + 120_000;
      }
      const boundary = lectures.length ? nextBoundary(lectures, t) : nextBoundary([], t);
      const nextAt = Math.min(Math.max(boundary, t + MIN_WAKE_AHEAD_MS), t + MAX_WAKE_AHEAD_MS);
      const wake = recheck ? Math.min(recheck, nextAt) : nextAt;
      await patchDevice(device.id, { nextAt: wake });
      globalNext = Math.min(globalNext, wake);
    }
    const nextWake = Number.isFinite(globalNext) ? Math.max(globalNext, t + MIN_WAKE_AHEAD_MS) : null;
    // Not booking the next wake is a failure of the run: it throws, the route answers 503 and Cloud Tasks retries (the chain must not break silently).
    if (nextWake) await deps.book(nextWake);
    return { processed, sent, nextWake };
  }

  return { authenticate, savePlan, registerCard, removeCard, registerStartToken, removeStartToken, pause, dismissed, run, wakeSoon };
}

const RUN_BUDGET_MS = 20_000;
const stripUndefined = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

export type LiveService = ReturnType<typeof createLiveService>;
export { DEVICE_KEY_IDLE_MS };
