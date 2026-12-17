/**
 * ── ودجت الشاشة الرئيسية: قراءةُ الأسبوع وتحديثُها ─────────────────────────
 *
 *   POST /api/widget/enroll     الجلسة: يقبل مفتاحاً عشوائياً من الجهاز (يُحفظ بصمةً)
 *   POST /api/widget/snapshot   مفتاحُ الودجت وحده: محاضراتُ أسبوع صاحبه
 *   POST /api/widget/revoke     مفتاحُ الودجت: سحبُه
 *   POST /api/widget/wake       OIDC من Cloud Tasks وحدها: يقول للأجهزة «اسأل من جديد»
 *
 * القراءةُ رمزُ المقرر والقاعةُ والوقتُ واسمُ القسم: لا اسمَ أستاذ ولا مقرر ولا طالب، ولا درجة.
 * وصاحبُ المفتاح يُعاد الحكمُ عليه في كل قراءة (حسابُه، وصفتُه، ونطاقُه) بالحَكَم الذي تقرأ به اللوحة.
 * المفاتيحُ: WIDGET_GLANCE=off يوقف القراءة، وWIDGET_PUSH=off يوقف الدفع، وWIDGET_FCM_PROJECT يفتح تحديث أندرويد.
 */
import type { Express, RequestHandler } from "express";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { Repository } from "../db/repository";
import { onSchedulesInvalidated } from "../db/referenceCache";
import type { FSchedule } from "../types";
import { createApnsSender, type ApnsResult } from "./apnsPush";
import type { AuthenticatedRequest } from "./core/auth";
import { finalRowsOnly, readsFinalSchedulesOnly, resolveHomeTerm, scopeSectionIdsFor } from "./core/scheduleReads";
import { clockMinutes, DAY_FLAGS } from "./liveLecture";
import { liveWakeAuth, WindowBudget, type TriggerAuthOptions } from "./liveLectureTrigger";
import { bookLiveWake } from "./liveLectureWiring";
import { seatIdentity } from "./seats";
import { createGlance, glanceBearer, glanceFcmSender, glanceSha, GLANCE_TTL_MS, type GlanceRecord, type GlanceStore } from "./widgetGlance";

/** من نطاقُه أوسعُ من هذا (عميدٌ، تسجيلُ الجامعة) ليس له «يومٌ» تقوله ودجت. */
export const MAX_WIDGET_SECTIONS = 12;
const MAX_PER_DAY = 40;
const MAX_CACHE = 2000;
const RECORD_FRESH_MS = 60 * 60_000;
const UNKNOWN_FRESH_MS = 10 * 60_000;
const LIST_FRESH_MS = 6 * 60 * 60_000;
const PUSH_DELAY_MS = 90_000;
const PUSH_GAP_MS = 15 * 60_000;

export type WidgetLecture = { id: number; code: string; room: string; start: number; end: number; section: number };
export type WidgetReading = { english: boolean; sections: Array<{ id: number; name: string }>; days: WidgetLecture[][] };

/** أسبوعُ الأحد–الخميس من صفوف القارئ. حتميٌّ: الصفوفُ نفسها تعطي البصمةَ نفسها. */
export function widgetReading(rows: readonly FSchedule[], codeOf: (courseId: number) => string, nameOf: (sectionId: number) => string, english: boolean): WidgetReading {
  const days: WidgetLecture[][] = DAY_FLAGS.map(flag => rows.flatMap(row => {
    if (!(row as any)[flag]) return [];
    const start = clockMinutes(row.fstarttime), end = clockMinutes(row.fendtime);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    return [{
      id: Number(row.id) || 0, code: String(codeOf(Number(row.AdCourseId)) || "").slice(0, 24),
      room: [row.AdRoomCode, row.AdRoomHall].filter(Boolean).join(" · ").slice(0, 40), start, end, section: Number(row.AdSectionId) || 0,
    }];
  }).sort((a, b) => a.start - b.start || a.id - b.id).slice(0, MAX_PER_DAY));
  const ids = [...new Set(days.flat().map(l => l.section))].sort((a, b) => a - b);
  // أسبوعٌ خالٍ قراءةٌ أيضاً: أُلغي كلُّ شيء، فلا تبقى الودجت على قراءةٍ قديمة.
  return { english, sections: ids.map(id => ({ id, name: String(nameOf(id) || "").slice(0, 60) })), days };
}

/** `s`: بصمةُ كلمة السر وشاغل الكرسي وقت التسجيل. تغيّرت أيٌّ منهما: المفتاحُ يموت. */
type Scope = { u: number; m?: string; r: string; s?: string };
const holderStamp = (user: any) => glanceSha(`${user?.SystemUserPass || ""}|${user?.SeatActor ? `${user.SeatActor.kind}:${user.SeatActor.memberId || ""}:${user.Name || ""}` : ""}`).slice(0, 16);
const readScope = (record: GlanceRecord): Scope | null => {
  try {
    const s = JSON.parse(String(record.scope || ""));
    return Number(s?.u) > 0 ? { u: Number(s.u), r: String(s.r || ""), s: String(s.s || ""), ...(s.m ? { m: String(s.m) } : {}) } : null;
  } catch { return null; }
};

/** هويةُ صاحب المفتاح كما تبنيها الجلسة، محفوظةً حتى يتغيّر حسابٌ أو صلاحية (ولا تتجاوز خمس دقائق). */
function createIdentityReader(now: () => number) {
  const cache = new Map<string, { at: number; generation: number; req: AuthenticatedRequest | null }>();
  return async (scope: Scope): Promise<AuthenticatedRequest | null> => {
    const key = `${scope.u}:${scope.m || ""}`;
    const generation = Repository.identityGeneration();
    const hit = cache.get(key);
    if (hit && hit.generation === generation && now() - hit.at < 5 * 60_000) return hit.req;
    const user = await Repository.getUserById(scope.u);
    let req: AuthenticatedRequest | null = null;
    if (user && user.IsActive && !user.IsLocked && !user.IsDeleted) {
      const [assigns, security] = await Promise.all([Repository.getUserAssigns(scope.u), Repository.getSecurityByUser(scope.u)]);
      const identity = await seatIdentity(user, scope.m, assigns, security.map(item => Number(item.FormNameId)));
      if (identity) req = { user: identity.user, userId: scope.u, scopes: identity.scopes, permissions: identity.permissions, query: {} } as unknown as AuthenticatedRequest;
    }
    if (cache.size > MAX_CACHE) cache.clear();
    cache.set(key, { at: now(), generation, req });
    return req;
  };
}

/**
 * مخزنُ المفاتيح فوق وثائق الميزات، بأقلّ قراءةٍ وكتابة: سجلُّ المفتاح في الذاكرة ساعةً (والمجهولُ عشرَ دقائق) ما لم يتغيّر
 * جيلُ الهويات، والقائمةُ تُقرأ كاملةً (بلا سقفٍ غير مرتّب) وتُعدَّل في مكانها مع كل كتابة، والمنتهي يُحذف حين يُقرأ.
 */
export function featureGlanceStore(now: () => number = Date.now) {
  type Row = { id: string; record: GlanceRecord };
  type Cached = { at: number; generation: number; record: GlanceRecord | null };
  const cache = new Map<string, Cached>();
  let list: { at: number; rows: Map<string, GlanceRecord> } | null = null;
  let loading: Promise<Map<string, GlanceRecord>> | null = null;

  const keep = (id: string, record: GlanceRecord | null) => {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(id, { at: now(), generation: Repository.identityGeneration(), record });
    if (record) list?.rows.set(id, record); else list?.rows.delete(id);
  };
  const fresh = (id: string) => {
    const hit = cache.get(id);
    return hit && hit.generation === Repository.identityGeneration() && now() - hit.at < (hit.record ? RECORD_FRESH_MS : UNKNOWN_FRESH_MS) ? hit : null;
  };

  async function rows(maxAge: number): Promise<Map<string, GlanceRecord>> {
    if (list && now() - list.at < maxAge) return list.rows;
    loading ??= (async () => {
      const all = await Repository.listFeatureDocs<Row>("widgetKeys");
      const live = new Map<string, GlanceRecord>();
      for (const row of all) {
        if (now() - row.record.updatedAt > GLANCE_TTL_MS) await Repository.deleteFeatureDoc("widgetKeys", row.id);
        else live.set(row.id, row.record);
      }
      list = { at: now(), rows: live };
      return live;
    })().finally(() => { loading = null; });
    return loading;
  }

  const get = async (id: string): Promise<GlanceRecord | null> => {
    const hit = fresh(id);
    if (hit) return hit.record;
    const record = (await Repository.getFeatureDoc<Row>("widgetKeys", id))?.record ?? null;
    keep(id, record);
    return record;
  };

  const store: GlanceStore = {
    get,
    set: async (id, value) => {
      const record = JSON.parse(JSON.stringify(value)) as GlanceRecord;
      await Repository.saveFeatureDoc("widgetKeys", id, { id, record });
      keep(id, record);
    },
    patch: async (id, value) => {
      const out = await Repository.updateFeatureDoc<Row, GlanceRecord | null>("widgetKeys", id, current => {
        if (!current) return { refuse: null };
        const record = JSON.parse(JSON.stringify({ ...current.record, ...value })) as GlanceRecord;
        return { next: { id, record }, result: record };
      });
      keep(id, out.result);
    },
    // ما لا سجلَّ له لا يُكتب عليه حذف.
    remove: async id => {
      if (!(await get(id))) return;
      await Repository.deleteFeatureDoc("widgetKeys", id);
      keep(id, null);
    },
    byOwner: async owner => [...(await rows(LIST_FRESH_MS))].filter(([, record]) => record.owner === owner).map(([id, record]) => ({ id, record })),
  };

  return {
    ...store,
    /** مفتاحٌ معروفٌ في الذاكرة؛ وما ليس معروفاً يُحسب على عنوانه إن لم يوجد. */
    known: (id: string) => !!fresh(id)?.record,
    owners: async (maxAge = LIST_FRESH_MS) => [...new Set([...(await rows(maxAge)).values()].map(record => record.owner))],
    /** انتهت جلساتُ هذا الحساب: تسقط مفاتيحُه. `memberId` غيرُ مُمرَّر: الجميع؛ null: صاحبُ الحساب وحده. */
    async revokeSessions(userId: number, memberId: string | null | undefined): Promise<void> {
      const prefix = `u${userId}:`;
      const gone = [...(await rows(0))].filter(([, record]) => memberId === undefined ? record.owner.startsWith(prefix) : record.owner === `${prefix}${memberId || ""}`);
      for (const [id] of gone) {
        await Repository.deleteFeatureDoc("widgetKeys", id);
        keep(id, null);
      }
    },
  };
}

/**
 * تحديثُ ودجت أندرويد. مشروعُ Firebase الذي سُجّل فيه تطبيق أندرويد غيرُ مشروع هذا الخادم، فلا يُرسل شيءٌ حتى يُسمّى
 * في WIDGET_FCM_PROJECT ويُعطى حسابُ الخدمة إذن الإرسال فيه. بدونه تتحدث ودجت أندرويد بدورتها وعند فتح التطبيق.
 */
function widgetMessaging(projectId: string) {
  try {
    const app = getApps().find(item => item.name === "widget-fcm") ?? initializeApp({ projectId, credential: applicationDefault() }, "widget-fcm");
    return getMessaging(app);
  } catch {
    return null;
  }
}

export interface ScheduleWidgetDeps {
  requireAuth: RequestHandler;
  trigger: TriggerAuthOptions;
  now?: () => number;
  send?: (kind: "widgets" | "background", token: string) => Promise<ApnsResult>;
  book?: (atMs: number) => Promise<unknown>;
  sendFcm?: ReturnType<typeof glanceFcmSender>;
  env?: Record<string, string | undefined>;
}

const bookWidgetWake = (atMs: number, env: Record<string, string | undefined>) => {
  const url = String(env.LIVE_WAKE_URL || "").replace(/\/api\/live-lecture\/wake$/, "/api/widget/wake");
  if (!url.endsWith("/api/widget/wake")) return Promise.resolve(false);
  return bookLiveWake(atMs, { ...env, LIVE_WAKE_URL: url }, fetch, (slot, attempt) => `schedule-widget-${Math.round(slot / 60_000)}${attempt ? `-r${attempt}` : ""}`);
};

export function registerScheduleWidgetRoutes(app: Express, deps: ScheduleWidgetDeps): { dispatch(): Promise<void>; noteChange(): Promise<void> } {
  const now = deps.now ?? Date.now;
  const env = deps.env ?? process.env;
  const apns = createApnsSender();
  const readingOn = () => env.WIDGET_GLANCE !== "off";
  const pushOn = () => env.WIDGET_PUSH !== "off";
  const store = featureGlanceStore(now);
  const identityOf = createIdentityReader(now);
  const fcmProject = String(env.WIDGET_FCM_PROJECT || "").trim();

  async function read(record: GlanceRecord): Promise<WidgetReading | null | "refused"> {
    const scope = readScope(record);
    if (!scope) return "refused";
    const req = await identityOf(scope);
    // صفةٌ تغيّرت: المفتاحُ لصفةٍ لم تعد، فيُسحب.
    if (!req || String(req.user.Role || "") !== scope.r || holderStamp(req.user) !== scope.s) return "refused";
    if (req.user.IsAdminUser) return null;
    const sections = await scopeSectionIdsFor(req);
    if (!sections.size || sections.size > MAX_WIDGET_SECTIONS) return null;
    const terms = await Repository.getTerms();
    const termId = (await resolveHomeTerm(req, terms, 0, sections)).termId;
    let rows = (await Promise.all([...sections].map(sectionId => Repository.getSchedulesByScope({ sectionId, termId })))).flat();
    if (readsFinalSchedulesOnly(req)) rows = await finalRowsOnly(rows, termId);
    const [courses, all] = await Promise.all([Repository.getCourses(), Repository.getSections()]);
    const codes = new Map(courses.map(c => [Number(c.AdCourseId), String(c.CourseCode || "")]));
    const names = new Map((all as any[]).map(s => [Number(s.AdSectionId), String(s.AdSectionName || "")]));
    return widgetReading(rows, id => codes.get(id) || "", id => names.get(id) || "", record.language === "en");
  }

  const glance = createGlance({
    store, read, now, readingOn, pushOn, perOwner: 6,
    sendFcm: deps.sendFcm ?? (fcmProject ? glanceFcmSender(() => widgetMessaging(fcmProject)) : undefined),
    send: async (kind, token) => {
      const result = await (deps.send ? deps.send(kind, token) : apns.sendGlance(token, kind));
      return { sent: result.ok, dead: result.gone, reason: result.skipped ? "APNS_NOT_CONFIGURED" : result.error };
    },
  });

  /** يُقال لكل صاحب مفتاح؛ ومن لم يتغيّر عنده شيءٌ لا يُرسل إليه. */
  async function dispatch(): Promise<void> {
    let failed = 0;
    for (const owner of await store.owners(30 * 60_000)) {
      try { await glance.changed(owner, { urgent: true }); }
      catch (error) { failed += 1; console.warn("[Widgets] push not delivered:", String((error as Error)?.message || error)); }
    }
    if (failed) throw new Error("WIDGET_PUSH_FAILED");
  }

  /* كتابةٌ على الجدول تحجز مهمةً واحدة بعد دقيقةٍ ونصف، وما يليها خلال ربع ساعة يُجمع في مهمةٍ واحدة.
     لا إرسالَ في طلب الحفظ، ولا شيءَ في إيقاظ بطاقة المحاضرة. */
  let booked = 0;
  async function noteChange(): Promise<void> {
    if (!readingOn() || !pushOn() || Repository.currentDemoSessionId() || booked > now() + 60_000) return;
    const before = booked;
    booked = Math.max(now() + PUSH_DELAY_MS, before + PUSH_GAP_MS);
    const at = booked;
    try {
      if (!(await store.owners()).length) { booked = before; return; }
      await (deps.book ? deps.book(at) : bookWidgetWake(at, env));
    } catch (error) {
      booked = before;
      console.warn("[Widgets] refresh not booked:", String((error as Error)?.message || error));
    }
  }
  onSchedulesInvalidated(() => { void noteChange(); });
  Repository.onSessionsEnded((userId, memberId) => store.revokeSessions(userId, memberId));

  const limit = rateLimit({
    windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false,
    keyGenerator: req => `widget:${ipKeyGenerator(String(req.ip || "0.0.0.0"))}`, message: { ok: false },
  });
  const perKey = new WindowBudget(60, 60 * 60_000);
  const unknown = new WindowBudget(60, 60 * 60_000);
  /** مفتاحٌ لا نعرفه يُحسب على عنوان سائله؛ ومن استنفد نصيبَه لا تُقرأ له وثيقةٌ جديدة. */
  async function admit(req: any, res: any, id: string): Promise<boolean> {
    if (store.known(id)) return true;
    const ip = ipKeyGenerator(String(req.ip || "0.0.0.0"));
    if (unknown.exhausted(ip)) { res.status(429).end(); return false; }
    if (!(await store.get(id))) unknown.spend(ip);
    return true;
  }
  const reply = (res: any, answer: { status: number; body?: object }) => answer.body ? res.status(answer.status).json(answer.body) : res.status(answer.status).end();
  const guarded = (fn: (req: any, res: any) => Promise<unknown>): RequestHandler => async (req, res) => {
    try { await fn(req, res); }
    catch (error) { console.warn("[Widgets] request failed:", String((error as Error)?.message || error)); res.status(503).end(); }
  };

  app.post("/api/widget/enroll", limit, deps.requireAuth, guarded(async (req, res) => {
    const user = req.user;
    if (Repository.isDemoRequest() || !(Number(user?.SystemUserId) > 0)) return res.status(403).end();
    const member = user.SeatActor?.memberId ? String(user.SeatActor.memberId) : "";
    const who: Scope = { u: Number(user.SystemUserId), r: String(user.Role || ""), ...(member ? { m: member } : {}) };
    const identity = await identityOf(who);
    if (!identity) return res.status(403).end();
    const scope: Scope = { ...who, s: holderStamp(identity.user) };
    reply(res, await glance.enroll({
      key: req.body?.key, owner: `u${scope.u}:${member}`, language: req.body?.language, deviceId: req.body?.deviceId,
      scope: JSON.stringify(scope), device: req.body?.device,
    }));
  }));
  app.post("/api/widget/snapshot", limit, guarded(async (req, res) => {
    const key = glanceBearer(req.headers.authorization);
    if (!key) return res.status(401).end();
    const id = glanceSha(key);
    if (perKey.exhausted(id)) return res.status(429).end();
    perKey.spend(id);
    if (!(await admit(req, res, id))) return;
    reply(res, await glance.snapshot(key, { known: req.body?.known, push: req.body?.push, fcm: req.body?.fcm }));
  }));
  app.post("/api/widget/revoke", limit, guarded(async (req, res) => {
    const key = glanceBearer(req.headers.authorization);
    if (key && !(await admit(req, res, glanceSha(key)))) return;
    reply(res, await glance.revoke(key));
  }));
  app.post("/api/widget/wake", limit, liveWakeAuth(deps.trigger) as unknown as RequestHandler, guarded(async (_req, res) => {
    await dispatch();
    res.status(204).end();
  }));

  return { dispatch, noteChange };
}
