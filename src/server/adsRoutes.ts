/**
 * ── مسارات الإعلانات والجمهور ─────────────────────────────────────────────────────
 *
 * ثلاث طبقات:
 *
 *   1) العامة (خارج /api عمداً): `/_ads/*` و`/_pulse`. لا تمرّ بجلسةٍ ولا بمحدّد
 *      `/api/public` — فشبكةُ الجامعة عنوانٌ واحدٌ لآلاف الطلبة، ولا يصحّ أن تزاحم
 *      إشارةُ قياسٍ طالباً يفتح جدوله. لها محدّدها الأوسع، وتتجاهل الروبوتات.
 *   2) صفحاتُ الشركاء: `/ad-report/:token` و`/partners/:token`.
 *   3) الإدارة: `/api/admin/ads/*` و`/api/admin/audience-stats`، لحساب الإدارة الرئيسي.
 *
 * العدّاداتُ تُجمَّع في الذاكرة وتُكتب دفعةً كل نصف دقيقة، فلا تُكلّف كتابةً لكل ظهور.
 * الحملاتُ تُقرأ من ذاكرةٍ مؤقتة عمرها ١٥ ثانية: إيقافُ حملةٍ يسري خلال ثوانٍ.
 */
import { AUDIENCE_BASELINE } from "../utils/audienceBaseline";
import { randomBytes, randomUUID, timingSafeEqual } from "crypto";
import express from "express";
import type { Express, NextFunction, Request, Response } from "express";
import { Repository } from "../db/repository";
import type { AdCampaign, AdCourse, AdCreative, AdStatsDay, AdTerm, AudienceDay, InstructorRequest, PartnerLink, StudentNeed, StudentProfile } from "../types";
import { PUBLIC_LINK_PAGE_PREFIXES, isDemoLinkToken } from "../utils/demoLinkToken";
import {
  trackedLink, AD_CATEGORIES, AD_MAX_BYTES, AD_RULES, AD_SLOTS, MAX_ROTATE_CREATIVES, campaignProblems, cleanColleges, cleanCoupon, cleanLink, cleanSeasons, eligibleNow,
  creativeBreakdown, creativeProblem, daysBetween, daysLeft, endingSoon, expectedShare, isLive, kuwaitDay, kuwaitHour,
  looksAutomated, nextFreeDay, phaseOf, placementProblems, readImageInfo, rotationOrder, slotById, totalsOf, dailySeries,
  trialProblems, weeklyCompare, slotBenchmarkCtr, TRIAL_DAYS, normCompany, activeSlots, cleanTargetCodes, NEAR_GRADUATION_UNITS,
} from "../utils/adsEngine";
import { STUDENT_PULSES, buildAudienceStats, headlineTotals, pickDashboardTerm } from "../utils/audienceStats";
import { reportCalendar } from "../utils/adCalendar";
import { LEAD_ERRORS, cleanLead } from "../utils/adLeads";
import { abVerdict, conversionOf } from "../utils/adInsights";
import { partnerBadgeSvg } from "../utils/adBadge";
import { cleanExpiryDays, partnerLinkState } from "../utils/partnerLinks";
import { FORECAST_WEEKS, forecastSlot } from "../utils/adForecast";
import { cleanDeviceKey, formatCoupon, issueCoupon, normalizeCoupon, verifyCoupon, verifyId } from "../utils/adCoupons";
import qrFactory from "../utils/qrcodeGenerator";
import { cleanEmail, leadMail, leadNotifyTo, mailConfig, renewalMail, sendMail, weekKey, weeklyMail } from "./adMailer";
import { SEASONS, activeSeasons, seasonCalendar, seasonsText } from "../utils/adSeasons";
import { AR, countOf } from "../utils/arabicCount";
import type { CenterNotification } from "../utils/notificationCenter";
import { AD_CLIENT_SCRIPT } from "./adClientScript";
import { analyzeCreative } from "./adQuality";
import { badgeId, campaignReportPage, couponVerifyPage, measurementPage, partnerKitPage } from "./adsPages";

/** إشعاراتُ الجرس لحساب الإدارة الرئيسي: حملاتٌ تنتهي قريباً أو انتهت هذه الأيام، ليُجدَّد معها أو تُؤرشف. */
export async function adNotifications(today = kuwaitDay()): Promise<CenterNotification[]> {
  const all = await Repository.listAdCampaigns();
  const items: CenterNotification[] = [];
  for (const c of all) {
    if (endingSoon(c, today)) {
      const n = daysLeft(c, today);
      items.push({
        id: `ad-ending:${c.id}:${c.endDay}`, tone: "action",
        title: n === 0 ? `حملة «${c.company}» تنتهي اليوم` : `حملة «${c.company}» تنتهي بعد ${countOf(n, AR.day)}`,
        detail: "تواصل مع الشركة للتجديد قبل أن يُخلى مكانها", view: "ads", at: `${c.endDay}T00:00:00Z`,
      });
    } else if (c.status === "approved" && c.endDay < today && daysBetween(c.endDay, today) <= 3) {
      items.push({
        id: `ad-ended:${c.id}:${c.endDay}`, tone: "waiting", title: `انتهت حملة «${c.company}»`,
        detail: "جدّدها أو أرشِفها؛ أرقامها وتقريرها باقيان", view: "ads", at: `${c.endDay}T00:00:00Z`,
      });
    }
  }
  /* أول فتحٍ لرابط ملف شراكة شركة: اهتمامها ساخن فتتواصل معها. يبقى أسبوعاً، و«المقروء» يزيله من الجرس. */
  const weekAgo = Date.now() - 7 * 86_400_000;
  for (const link of await Repository.listPartnerLinks()) {
    if (partnerLinkState(link) !== "active" || !link.firstOpenAt || Date.parse(link.firstOpenAt) < weekAgo) continue;
    items.push({
      id: `ad-link-open:${link.id}`, tone: "action", title: `«${link.company}» فتحت ملف الشراكة لأول مرة`,
      detail: `${link.opens > 1 ? `فُتح ${countOf(link.opens, AR.visit)} · ` : ""}تواصل معها الآن`, view: "ads", at: link.firstOpenAt,
    });
  }
  /* طلباتُ حملاتٍ جديدة من ملف الشراكة: تُنبَّه الإدارةُ لتتواصل، وتزول بوضعها «تم التواصل». */
  for (const lead of (await Repository.listAdLeads()).filter(l => l.status === "new").slice(0, 20)) {
    items.push({
      id: `ad-lead:${lead.id}`, tone: "action", title: `طلب حملة جديدة من «${lead.company}»`,
      detail: `تواصل مع ${lead.name} · ${lead.phone}`, view: "ads", at: lead.createdAt,
    });
  }
  return items;
}

export interface AdsDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireRootAdmin: (req: any, res: Response, next: NextFunction) => void;
  publicPageNonce: (res: Response) => string;
}

/* ─────────────────────────── العدّاداتُ المجمَّعة ─────────────────────────── */

const pendingStats = new Map<string, Omit<AdStatsDay, "id">>();
const pendingAudience = new Map<string, Omit<AudienceDay, "id" | "day">>();

const bumpStat = (campaignId: string, creativeId: string, patch: Partial<Pick<AdStatsDay, "impressions" | "uniques" | "clicks" | "filteredClicks" | "reach">>) => {
  const day = kuwaitDay();
  const key = `${campaignId}|${creativeId}|${day}`;
  const row = pendingStats.get(key) || { campaignId, creativeId, day, impressions: 0, uniques: 0, clicks: 0, filteredClicks: 0 };
  row.impressions += patch.impressions || 0; row.uniques += patch.uniques || 0; row.clicks += patch.clicks || 0; row.filteredClicks += patch.filteredClicks || 0;
  if (patch.reach) row.reach = (row.reach || 0) + patch.reach;
  pendingStats.set(key, row);
};

export async function flushAdsCounters(): Promise<void> {
  if (pendingStats.size) {
    const rows = [...pendingStats.values()];
    pendingStats.clear();
    try { await Repository.addAdStats(rows); }
    catch (error) { for (const r of rows) bumpStat(r.campaignId, r.creativeId, r); console.error("[ads] stats flush failed:", error); }
  }
  if (pendingAudience.size) {
    const entries = [...pendingAudience.entries()];
    pendingAudience.clear();
    for (const [day, delta] of entries) {
      try { await Repository.addAudienceDay(day, delta); }
      catch (error) {
        /* نبضاتٌ جديدة قد وصلت لليوم نفسه أثناء الكتابة: تُدمج الدفعة الفاشلة فيها ولا تُسقَط. */
        const back = pendingAudience.get(day);
        pendingAudience.set(day, back ? mergeAudience(back, delta) : delta);
        console.error("[ads] audience flush failed:", error);
      }
    }
  }
}

const addMaps = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = (out[key] || 0) + value;
  return out;
};
export const mergeAudience = (a: Omit<AudienceDay, "id" | "day">, b: Omit<AudienceDay, "id" | "day">): Omit<AudienceDay, "id" | "day"> => ({
  visits: addMaps(a.visits, b.visits), hours: addMaps(a.hours, b.hours),
  returning: a.returning + b.returning, fresh: a.fresh + b.fresh, mobile: a.mobile + b.mobile, desktop: a.desktop + b.desktop, installed: a.installed + b.installed,
});

const PULSE_KINDS = new Set(["me", "schedule", "status", "survey", "staff", "app", "install"]);

export function recordPulse(input: { kind: string; returning: boolean; mobile: boolean }, at = Date.now()): boolean {
  if (!PULSE_KINDS.has(input.kind)) return false;
  const day = kuwaitDay(at);
  const delta = pendingAudience.get(day) || { visits: {}, returning: 0, fresh: 0, mobile: 0, desktop: 0, installed: 0, hours: {} };
  if (input.kind === "install") delta.installed += 1;
  else {
    delta.visits[input.kind] = (delta.visits[input.kind] || 0) + 1;
    /* العائدون والجوال وساعات الذروة للطلبة وحدهم: بطاقة الأستاذ ومستخدمو النظام لا يلوّثون أرقام الجمهور. */
    if (STUDENT_PULSES.includes(input.kind)) {
      if (input.returning) delta.returning += 1; else delta.fresh += 1;
      if (input.mobile) delta.mobile += 1; else delta.desktop += 1;
      const hour = String(kuwaitHour(at));
      delta.hours[hour] = (delta.hours[hour] || 0) + 1;
    }
  }
  pendingAudience.set(day, delta);
  return true;
}

/* ─────────────────────────── ذاكرةٌ مؤقتة صغيرة ─────────────────────────── */

let campaignCache: { at: number; rows: AdCampaign[] } | null = null;
const CAMPAIGN_TTL_MS = 15_000;
async function campaigns(): Promise<AdCampaign[]> {
  if (campaignCache && Date.now() - campaignCache.at < CAMPAIGN_TTL_MS) return campaignCache.rows;
  const rows = await Repository.listAdCampaigns();
  campaignCache = { at: Date.now(), rows };
  return rows;
}
const dropCampaignCache = () => { campaignCache = null; };

const imageCache = new Map<string, { at: number; mime: string; buf: Buffer; campaignId: string }>();
async function creativeImage(id: string): Promise<{ mime: string; buf: Buffer; campaignId: string } | null> {
  const hit = imageCache.get(id);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit;
  const row = await Repository.getAdCreative(id);
  if (!row) return null;
  const entry = { at: Date.now(), mime: row.mime, buf: Buffer.from(row.data, "base64"), campaignId: row.campaignId };
  if (imageCache.size >= 60) imageCache.delete(imageCache.keys().next().value as string);
  imageCache.set(id, entry);
  return entry;
}

/* ── سياق العرض: المواسم الفاعلة، وكلية الصفحة إن عرفتها ── */
let seasonsCache: { at: number; ids: string[] } | null = null;
async function currentSeasons(): Promise<string[]> {
  if (seasonsCache && Date.now() - seasonsCache.at < 60_000) return seasonsCache.ids;
  let ids: string[] = [];
  try { ids = activeSeasons(await Repository.getTerms()); } catch { ids = []; }
  seasonsCache = { at: Date.now(), ids };
  return ids;
}
/** نوعُ رابطٍ عام وكليتُه (من رمز الصفحة). الصفحة الواحدة قد تخدم أنواعاً (`/s/` تخدم جدول القسم وبطاقة الأستاذ والاستبيان)، فالنوع وحده يقرّر هل يجوز فيها إعلان. */
interface LinkInfo { known: boolean; kind: string; collegeId: number }
const tokenInfo = new Map<string, { at: number; info: LinkInfo }>();
async function linkInfo(raw: unknown): Promise<LinkInfo> {
  const token = String(raw ?? "").slice(0, 120);
  const none: LinkInfo = { known: false, kind: "", collegeId: 0 };
  if (!token || isDemoLinkToken(token)) return none;
  const hit = tokenInfo.get(token);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.info;
  let info = none;
  try {
    const link = await Repository.getShareLink(token);
    if (link) info = { known: true, kind: String(link.kind || "department"), collegeId: Number(link.AdCollegeId || 0) };
  } catch { info = none; }
  if (tokenInfo.size >= 500) tokenInfo.delete(tokenInfo.keys().next().value as string);
  tokenInfo.set(token, { at: Date.now(), info });
  return info;
}
/** أنواعُ الروابط التي يجوز فيها إعلان: جدولٌ للعرض فقط. بطاقةُ الأستاذ والاستبيان وطلبُ الجدول تطلب هويةً فلا إعلان فيها أبداً. */
const AD_LINK_KINDS = new Set(["department", "students"]);

/* ─────────────────────────── حدودٌ بسيطة ضد الإساءة ─────────────────────────── */

const windows = new Map<string, { n: number; at: number; ms: number }>();
function underLimit(key: string, max: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = windows.get(key);
  if (!cur || now - cur.at >= windowMs) { windows.set(key, { n: 1, at: now, ms: windowMs }); return true; }
  cur.n += 1;
  return cur.n <= max;
}
const lastClick = new Map<string, number>();
/* نافذةٌ قصيرة ومفتاحٌ من العنوان ووكيل المتصفح معاً: شبكةُ الجامعة عنوانٌ واحد لآلاف الطلبة، فلا يُعدّ ثانيَ طالبٍ نقر بعد ثوانٍ مكرِّراً. */
const CLICK_REPEAT_MS = 4_000;
const clickWasRepeat = (key: string): boolean => {
  const now = Date.now();
  const prev = lastClick.get(key);
  lastClick.set(key, now);
  return prev !== undefined && now - prev < CLICK_REPEAT_MS;
};
/** يمحو مفاتيح الحدّ المنتهية (فيها العنوان): كل ٣٠ ثانية، فلا يبقى مفتاحٌ أكثر من دقيقتين. هذا ما تعد به صفحة «كيف نقيس؟». */
export function sweepLimiters(now = Date.now()): number {
  let removed = 0;
  for (const [k, v] of windows) if (now - v.at >= v.ms) { windows.delete(k); removed++; }
  for (const [k, t] of lastClick) if (now - t >= CLICK_REPEAT_MS) { lastClick.delete(k); removed++; }
  return removed;
}
export const limiterSizes = () => ({ windows: windows.size, clicks: lastClick.size });

/* ─────────────────────────── حقنُ السكربت في الصفحات العامة ─────────────────────────── */

interface InjectPlan { pulse: string; slot: string }

/** أيُّ صفحةٍ تحمل نبضاً، وأيُّها تحمل إعلاناً. الاستبيانُ وبطاقةُ الأستاذ نبضٌ فقط: صفحاتُ هويةٍ لا إعلان فيها أبداً. */
export function injectPlanFor(path: string): InjectPlan | null {
  const clean = path.split("?")[0].split("#")[0];
  /* «مساري» نبضٌ فقط من الحقن: أولُ شاشةٍ فيه تطلب الرقم المدني، فالإعلان لا يُركَّب إلا بعد الدخول (من صفحة «مساري» نفسها). */
  if (clean === "/me" || clean === "/me/") return { pulse: "me", slot: "" };
  const head = PUBLIC_LINK_PAGE_PREFIXES.find(prefix => clean.startsWith(prefix));
  if (!head) return null;
  const token = decodeURIComponent(clean.slice(head.length).split("/")[0] || "");
  if (!token || isDemoLinkToken(token)) return null;
  const rest = clean.slice(head.length + token.length);
  switch (head) {
    case "/s/": return rest === "" || rest === "/" ? { pulse: "schedule", slot: "schedule" } : null;
    case "/t/": return rest === "" || rest === "/" ? { pulse: "schedule", slot: "schedule" } : null;
    case "/m/": return rest === "" || rest === "/" ? { pulse: "status", slot: "" } : null;
    case "/q/": return rest === "" || rest === "/" ? { pulse: "survey", slot: "" } : null;
    case "/r/": return { pulse: "staff", slot: "" };
    default: return null;
  }
}

export function injectionSnippet(plan: InjectPlan, nonce: string): string {
  const box = plan.slot ? `<aside id="adx" class="adx" aria-label="إعلان" dir="rtl"></aside>` : "";
  const attrs = `nonce="${nonce}" src="/_ads/ad.js?v=1" defer data-pulse="${plan.pulse}"${plan.slot ? ` data-slot="${plan.slot}"` : ""}`;
  return `${box}<script ${attrs}></script>`;
}

/** يلفّ res.send لصفحات HTML العامة فيُدخل النبضَ (والإعلانَ حيث يجوز) قبل </body>. */
export function adInjection(): express.RequestHandler {
  return (req, res, next) => {
    if (req.method !== "GET") { next(); return; }
    let plan: InjectPlan | null = null;
    try { plan = injectPlanFor(req.path); } catch { plan = null; }
    if (!plan) { next(); return; }
    const send = res.send.bind(res);
    res.send = ((body?: any) => {
      try {
        if (typeof body === "string" && res.statusCode === 200 && /text\/html/i.test(String(res.getHeader("Content-Type") || ""))) {
          const nonce = /'nonce-([^']+)'/.exec(String(res.getHeader("Content-Security-Policy") || ""))?.[1];
          const at = body.lastIndexOf("</body>");
          if (nonce && at > -1) body = body.slice(0, at) + injectionSnippet(plan, nonce) + body.slice(at);
        }
      } catch { /* الصفحة الأصلية أهم من القياس */ }
      return send(body);
    }) as typeof res.send;
    next();
  };
}

/* ─────────────────────────── مساعداتُ الإدارة ─────────────────────────── */

const newToken = () => randomBytes(24).toString("base64url");
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

async function campaignView(c: AdCampaign, stats: AdStatsDay[], heads: Array<Omit<AdCreative, "data">>, all: AdCampaign[], today: string) {
  const mine = stats.filter(s => s.campaignId === c.id);
  const creatives = heads.filter(h => h.campaignId === c.id);
  const live = all.filter(x => x.slot === c.slot && isLive(x, today)).length;
  return {
    ...c,
    slotLabel: slotById(c.slot)?.label || c.slot,
    phase: phaseOf(c, today),
    daysLeft: daysLeft(c, today),
    endingSoon: endingSoon(c, today),
    creatives,
    totals: totalsOf(mine),
    breakdown: creativeBreakdown(mine),
    conversion: conversionOf(c.redemptions, totalsOf(mine).clicks),
    ab: abVerdict(c.creativeIds.map(id => creativeBreakdown(mine).find(b => b.creativeId === id) ?? { creativeId: id, impressions: 0, clicks: 0 })),
    series: dailySeries(mine, c.startDay, c.endDay, today).slice(-30),
    weekly: weeklyCompare(mine, today),
    sharePct: Math.round(expectedShare(c.slot, Math.max(1, live)) * 100),
    reportUrl: `/ad-report/${c.reportToken}`,
    ...(c.uniqueCoupons ? { verifiedCoupons: (await Repository.listAdCouponUseDays(c.id)).length, verifyUrl: `/verify/${verifyId(c.reportToken)}` } : {}),
  };
}

/** يرسل تقرير الأسبوع أو تذكير التجديد لبريد الحملة ويسجّل ما أُرسل لئلا يتكرر. */
async function mailCampaign(c: AdCampaign, kind: "weekly" | "renewal", origin: string, cfg: NonNullable<ReturnType<typeof mailConfig>>, today = kuwaitDay(), manual = false): Promise<{ ok: boolean; error?: string }> {
  if (!c.contactEmail) return { ok: false, error: "لا بريد." };
  const url = `${origin}/ad-report/${c.reportToken}`;
  const msg = kind === "weekly"
    ? weeklyMail(c, weeklyCompare((await Repository.listAdStats(c.id)), today), url)
    : renewalMail(c, daysLeft(c, today), url);
  /* يُحجز الإرسال ذرّياً قبل خروج الرسالة (معاملة تكتب mailLog وحده): نسختان على قاعدةٍ واحدة لا ترسلان الرسالة مرتين،
     وخطأٌ عابر لا يُغرق الشركة بالتكرار. الإرسال اليدوي (manual) صريحٌ فلا يُمنع بحجزٍ سابق. */
  const key = kind === "weekly" ? weekKey(today) : c.endDay;
  const claimed = await Repository.claimAdMail(c.id, kind, key, { weekly: weekKey(today), ...(kind === "renewal" ? { renewal: c.endDay } : {}) }, manual);
  dropCampaignCache();
  if (!claimed) return { ok: false, error: "سبق إرسال هذه الرسالة." };
  return sendMail(cfg, c.contactEmail, msg);
}

/** الإرسال التلقائي: تقريرٌ أسبوعي صباح الأحد، وتذكيرُ تجديدٍ مرةً واحدة قبل النهاية بأسبوع. لا يعمل بلا إعدادات البريد. */
export async function autoMailTick(origin: string, now = new Date()): Promise<number> {
  const cfg = mailConfig();
  if (!cfg) return 0;
  const today = kuwaitDay(now);
  const kuwaitHour = (now.getUTCHours() + 3) % 24;
  let sent = 0;
  for (const c of await campaigns()) {
    if (!c.contactEmail || c.status !== "approved" || !isLive(c, today)) continue;
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    if (!(dow === 0 && kuwaitHour >= 9) || c.mailLog?.weekly === weekKey(today)) continue;
    /* رسالةٌ واحدة في الأسبوع: تذكيرُ التجديد (في آخر أسبوع) يغني عن التقرير الأسبوعي ذاك الأحد. */
    const left = daysLeft(c, today);
    const kind = left <= 7 && left >= 0 && c.mailLog?.renewal !== c.endDay ? "renewal" : "weekly";
    if ((await mailCampaign(c, kind, origin, cfg, today)).ok) sent++;
  }
  return sent;
}

/* قراءاتُ اللوحة الثقيلة (ملفات الطلبة، وإجابات كل الفصول، وطلبات الأساتذة، وعدّادات الإعلانات) تُخزَّن مؤقتاً:
   اللوحة تتحدث كل دقيقة، وهذه الأرقام لا تتغير في دقيقة بما يستحق آلاف قراءات Firestore. الزيارات والحملات تُقرأ طازجةً. */
const HEAVY_TTL_MS = 5 * 60_000;
type Heavy = { at: number; terms: AdTerm[]; courses: AdCourse[]; profiles: StudentProfile[]; needsByTerm: Map<number, StudentNeed[]>; requests: Map<number, { at: number; rows: InstructorRequest[] }> };
let heavy: Heavy | null = null;
let adStatsCache: { at: number; rows: AdStatsDay[] } | null = null;
/** إحصاءاتُ كل الحملات مخزَّنةً مؤقتاً: اللوحة تقبل دقيقة، والمتوسط المرجعي في تقرير الشركة يقبل خمساً فلا تُقرأ السجلات كلها عند كل فتح. */
async function cachedAdStats(maxAgeMs: number): Promise<AdStatsDay[]> {
  if (!adStatsCache || Date.now() - adStatsCache.at > maxAgeMs) adStatsCache = { at: Date.now(), rows: await Repository.listAdStats() };
  return adStatsCache.rows;
}

async function heavyInputs(): Promise<Heavy> {
  if (heavy && Date.now() - heavy.at < HEAVY_TTL_MS) return heavy;
  const [terms, profiles, courses] = await Promise.all([Repository.getTerms(), Repository.listStudentProfiles(), Repository.getCourses()]);
  const needsByTerm = new Map<number, StudentNeed[]>();
  /* كل الفصول، لا الأحدث فقط: إجمالي «عبر الفصول» يجب أن يشمل كل ما أجابه الطلبة. */
  await Promise.all(terms.map(async term => { needsByTerm.set(Number(term.AdTermId), await Repository.getStudentNeedsForTerm(Number(term.AdTermId))); }));
  heavy = { at: Date.now(), terms, courses, profiles, needsByTerm, requests: new Map() };
  return heavy;
}

/* مرةً في اليوم: الحساب يقرأ مجموعاتٍ كثيرة، والأرقام الكبرى لا تحتاج دقيقةً بدقيقة (قرار المالك: التحديث اليومي يكفي ولا كلفة). */
const HEADLINE_TTL_MS = 24 * 60 * 60_000;
let headlineMemo: { at: number; body: ReturnType<typeof headlineBody> } | null = null;
let headlinePending: Promise<ReturnType<typeof headlineBody>> | null = null;

function headlineBody(head: ReturnType<typeof headlineTotals>) {
  return {
    since: AUDIENCE_BASELINE.since,
    asOf: AUDIENCE_BASELINE.asOf,
    students: head.students,
    visits: head.visits,
    /* رقم الإدارة الثابت، لا عدد سجلّ الأساتذة: هكذا تعرضه لوحة الجمهور. */
    instructors: AUDIENCE_BASELINE.instructors,
    instructorOpens: head.instructorOpens,
    computedAt: new Date().toISOString(),
  };
}

async function audienceHeadline() {
  if (headlineMemo && Date.now() - headlineMemo.at < HEADLINE_TTL_MS) return headlineMemo.body;
  if (!headlinePending) {
    headlinePending = (async () => {
      const { input } = await audienceInputs(0);
      const body = headlineBody(headlineTotals(buildAudienceStats(input)));
      headlineMemo = { at: Date.now(), body };
      return body;
    })().finally(() => { headlinePending = null; });
  }
  return headlinePending;
}

async function audienceInputs(requestedTermId: number) {
  const h = await heavyInputs();
  const [days, camps] = await Promise.all([Repository.listAudienceDays(Math.max(120, Math.ceil((Date.now() - Date.parse(`${AUDIENCE_BASELINE.asOf}T00:00:00Z`)) / 86_400_000) + 7)), campaigns()]);
  const adStatsRows = await cachedAdStats(60_000);
  const recent = [...h.terms].sort((a, b) => Number(b.AdTermId) - Number(a.AdTermId)).slice(0, 12);
  const current = pickDashboardTerm(recent, h.terms, requestedTermId);
  const currentTermId = current ? Number(current.AdTermId) : 0;
  let requests: InstructorRequest[] = [];
  if (currentTermId) {
    const hit = h.requests.get(currentTermId);
    if (hit && Date.now() - hit.at < HEAVY_TTL_MS) requests = hit.rows;
    else { requests = await Repository.getInstructorRequests(0, 0, currentTermId); h.requests.set(currentTermId, { at: Date.now(), rows: requests }); }
  }
  /* «مرّات الفتح» منذ الرصيد: من كل فصلٍ يمتد إلى ما بعد تاريخه (الفصل الجاري عند التاريخ فما بعده)، لا من الفصل المعروض وحده،
     وإلا نقص العدّاد حين يبدّل المدير الفصل أو يبدأ فصلٌ جديد. */
  const byIdDesc = [...h.terms].sort((a, b) => Number(b.AdTermId) - Number(a.AdTermId));
  const atBaseline = byIdDesc.findIndex(t => t.AdTermStart && t.AdTermStart <= AUDIENCE_BASELINE.asOf);
  const spanning = byIdDesc.slice(0, Math.min(8, atBaseline >= 0 ? atBaseline + 1 : 2));
  const openRequests: InstructorRequest[] = [];
  for (const term of spanning) {
    const id = Number(term.AdTermId);
    if (id === currentTermId) { openRequests.push(...requests); continue; }
    const hit = h.requests.get(id);
    if (hit && Date.now() - hit.at < HEAVY_TTL_MS) { openRequests.push(...hit.rows); continue; }
    const rows = await Repository.getInstructorRequests(0, 0, id);
    h.requests.set(id, { at: Date.now(), rows });
    openRequests.push(...rows);
  }
  return {
    termChoices: recent.map(term => ({ id: Number(term.AdTermId), name: term.AdTermName })),
    input: { now: new Date(), terms: h.terms, currentTermId, needsByTerm: h.needsByTerm, instructorRequests: requests, openRequests, profiles: h.profiles, courses: h.courses, days, campaigns: camps, adStats: adStatsRows },
  };
}

/* ─────────────────────────── روابط الشراكة الخاصة ─────────────────────────── */

/** الرابطُ الفاعل لهذا الرمز، أو undefined (غير موجود أو موقوف أو منتهٍ). المقارنةُ بزمنٍ ثابت فلا يُستدلّ على الرمز من سرعة الرد. */
async function partnerLinkByToken(token: string): Promise<PartnerLink | undefined> {
  if (token.length < 20 || token.length > 120) return undefined;
  const given = Buffer.from(token);
  const link = (await Repository.listPartnerLinks()).find(l => {
    const real = Buffer.from(l.token);
    return real.length === given.length && timingSafeEqual(real, given);
  });
  return link && partnerLinkState(link) === "active" ? link : undefined;
}

/** ما تراه الإدارة عن رابط: بلا حقولٍ داخلية، مع الحالة محسوبةً ورابطٍ جاهزٍ للنسخ. */
const partnerLinkView = (l: PartnerLink) => ({
  id: l.id, company: l.company, category: l.category || "", seasons: l.seasons || [], url: `/partners/${l.token}`, createdAt: l.createdAt, expiresAt: l.expiresAt || "", state: partnerLinkState(l),
  opens: l.opens || 0, firstOpenAt: l.firstOpenAt || "", lastOpenAt: l.lastOpenAt || "", openDays: l.openDays || {},
});

/* ─────────────────────────── التسجيل ─────────────────────────── */

export function registerAdsRoutes(app: Express, deps: AdsDeps): void {
  const timer = setInterval(() => { sweepLimiters(); void flushAdsCounters(); }, 30_000);
  timer.unref?.();
  /* الإرسال التلقائي بالبريد: فحصٌ كل ساعة، ولا يفعل شيئاً ما لم يُفعَّل البريد بإعدادات البيئة. */
  const mailTimer = setInterval(() => { void autoMailTick(String(process.env.AD_PUBLIC_ORIGIN || "https://schedule-kw.com")).catch(() => undefined); }, 3_600_000);
  mailTimer.unref?.();
  /* تسجيل مستمعٍ لـSIGTERM/SIGINT يُلغي إنهاء Node الافتراضي: كان المستمع يفرّغ العدّادات ولا ينهي العملية، فيبقى الخادم حيّاً
     بعد إيقافه (Ctrl-C، وإيقاف المنصة، وخوادم الاختبارات اليتيمة على المنفذ 3000). نفرّغ ثم ننهي، بمهلة تحمي من تعليق الكتابة. */
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => {
    const finish = () => process.exit(signal === "SIGINT" ? 130 : 0);
    const guard = setTimeout(finish, 4_000);
    guard.unref?.();
    flushAdsCounters().catch(() => { /* الإنهاءُ أهمّ من العدّاد */ }).finally(() => { clearTimeout(guard); finish(); });
  });

  /* ── العامة ── */
  app.get("/_ads/ad.js", (_req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(AD_CLIENT_SCRIPT);
  });

  app.get("/_ads/serve", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const slotId = String(req.query.slot || "");
    const slot = slotById(slotId);
    if (!slot || slot.id === "sponsor") { res.json({ items: [], sponsor: null, rotateMs: 9000 }); return; }
    const today = kuwaitDay();
    /* صفحةٌ برمزٍ (جدولٌ أو حالة): لا إعلان إلا لرابطٍ معروفٍ من نوع جدولٍ للعرض. وبلا رمزٍ («مساري») يُعرض بلا سياق كلية. */
    const hasToken = Boolean(String(req.query.t || ""));
    const link = hasToken ? await linkInfo(req.query.t) : null;
    if (link && (!link.known || !AD_LINK_KINDS.has(link.kind))) { res.json({ items: [], sponsor: null, rotateMs: 9000 }); return; }
    /* «مساري» والاستراحة بلا رابط: الصفحةُ تعرف كلية الطالب بعد إكمال ملفه وترسلها رقماً مجرّداً (c). رقمٌ عامٌّ لا يدلّ على أحد،
       ولا يغيّر إلا أي إعلانٍ يراه صاحبُه هو. أما صفحات الروابط فكليتُها من الرابط نفسه لا من الطلب. */
    const claimed = Number.parseInt(String(req.query.c || ""), 10);
    const profileCollege = !hasToken && slot.wholeUniversity && Number.isInteger(claimed) && claimed > 0 && claimed < 100_000 ? claimed : undefined;
    const ctx = { today, seasons: await currentSeasons(), collegeId: link?.collegeId || profileCollege };
    const live = (await campaigns()).filter(c => eligibleNow(c, ctx));
    const heads = new Map((await Promise.all([...new Set(live.flatMap(c => c.creativeIds))].map(async id => [id, await Repository.getAdCreative(id)] as const))).filter(([, v]) => v).map(([k, v]) => [k, v!] as const));
    const itemFor = (c: AdCampaign) => {
      const ids = c.creativeIds.filter(id => heads.has(id));
      if (!ids.length) return null;
      const creativeId = ids[Math.floor(Math.random() * ids.length)];
      const spec = slotById(c.slot)!;
      return {
        c: c.id, k: creativeId, img: `/_ads/img/${creativeId}`, href: `/_ads/c/${c.id}/${creativeId}`,
        alt: `إعلان — ${c.company}`, coupon: c.coupon || "", uc: c.uniqueCoupons ? 1 : 0, w: spec.width, h: spec.height,
        /* الاستهداف يُفصل في متصفح الطالب: نرسل الشرط مع الإعلان، ولا يعرف الخادم ما طلبه الطالب. */
        ...(c.targetCodes?.length || c.nearGraduation ? { tg: { c: c.targetCodes || [], g: c.nearGraduation ? NEAR_GRADUATION_UNITS : 0 } } : {}),
      };
    };
    const items = rotationOrder(live.filter(c => c.slot === slot.id).map(itemFor).filter(Boolean) as NonNullable<ReturnType<typeof itemFor>>[]);
    const sponsorCampaign = live.find(c => c.slot === "sponsor");
    res.json({ items, sponsor: sponsorCampaign ? itemFor(sponsorCampaign) : null, rotateMs: 9000 });
  });

  app.get("/_ads/img/:id", async (req, res) => {
    const image = await creativeImage(String(req.params.id));
    const owner = image ? (await campaigns()).find(c => c.id === image.campaignId) : undefined;
    if (!image || !owner || owner.status === "draft") { res.status(404).end(); return; }
    res.setHeader("Content-Type", image.mime);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", "inline");
    res.send(image.buf);
  });

  app.get("/_ads/c/:cid/:crid", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex");
    const today = kuwaitDay();
    const campaign = (await campaigns()).find(c => c.id === String(req.params.cid));
    const creativeId = String(req.params.crid);
    if (!campaign || !isLive(campaign, today) || !campaign.creativeIds.includes(creativeId)) { res.redirect(302, "/"); return; }
    const ip = String(req.ip || "?");
    const filtered = looksAutomated(req.headers["user-agent"]) || clickWasRepeat(`${ip}|${String(req.headers["user-agent"] || "").slice(0, 160)}|${campaign.id}`) || !underLimit(`click|${ip}`, 120);
    bumpStat(campaign.id, creativeId, filtered ? { filteredClicks: 1 } : { clicks: 1 });
    res.redirect(302, trackedLink(campaign.linkUrl, campaign));
  });

  app.post("/_ads/e", express.json({ limit: "8kb" }), async (req, res) => {
    res.status(204);
    const ip = String(req.ip || "?");
    if (looksAutomated(req.headers["user-agent"]) || !underLimit(`ev|${ip}`, 2400)) { res.end(); return; }
    const events = Array.isArray(req.body?.e) ? req.body.e.slice(0, 20) : [];
    if (events.length) {
      const today = kuwaitDay();
      const live = new Map((await campaigns()).filter(c => isLive(c, today)).map(c => [c.id, c] as const));
      for (const e of events) {
        const campaign = live.get(String(e?.c || ""));
        const creativeId = String(e?.k || "");
        if (!campaign || !campaign.creativeIds.includes(creativeId)) continue;
        bumpStat(campaign.id, creativeId, { impressions: 1, uniques: e?.u ? 1 : 0, reach: e?.r ? 1 : 0 });
      }
    }
    res.end();
  });

  app.post("/_pulse", express.json({ limit: "1kb" }), async (req, res) => {
    res.status(204);
    const ip = String(req.ip || "?");
    if (looksAutomated(req.headers["user-agent"]) || !underLimit(`pulse|${ip}`, 3000)) { res.end(); return; }
    let kind = String(req.body?.k || "");
    /* `/s/` تخدم جدول القسم وبطاقة الأستاذ والاستبيان: النبضُ يُنسب إلى نوع الرابط الحقيقي لا إلى المسار. */
    if (kind === "schedule" && req.body?.t) {
      const link = await linkInfo(req.body.t);
      if (link.known && (link.kind === "staff" || link.kind === "request")) kind = "staff";
      else if (link.known && link.kind === "survey") kind = "survey";
    }
    recordPulse({ kind, returning: Boolean(req.body?.r), mobile: Boolean(req.body?.m) });
    res.end();
  });

  /* ── كوبون فريد لكل طالب: يصدره الخادم بتوقيت، ويتحقق منه المتجر، ويُستعمل مرةً واحدة ── */
  const couponCampaign = async (id: unknown) => {
    const today = kuwaitDay();
    return (await campaigns()).find(c => c.id === String(id || "") && c.uniqueCoupons && isLive(c, today));
  };
  app.get("/_ads/coupon", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const campaign = underLimit(`cpn|${String(req.ip || "?")}`, 600) ? await couponCampaign(req.query.c) : undefined;
    const code = campaign ? issueCoupon(await Repository.getAdCouponSecret(), campaign.id, req.query.d) : "";
    if (!campaign || !code) { res.status(404).json({ error: "no" }); return; }
    res.json({ code: formatCoupon(code), qr: `/_ads/coupon.svg?c=${encodeURIComponent(campaign.id)}&d=${encodeURIComponent(cleanDeviceKey(req.query.d))}` });
  });
  app.get("/_ads/coupon.svg", async (req, res) => {
    const campaign = underLimit(`cpn|${String(req.ip || "?")}`, 600) ? await couponCampaign(req.query.c) : undefined;
    const code = campaign ? issueCoupon(await Repository.getAdCouponSecret(), campaign.id, req.query.d) : "";
    if (!campaign || !code) { res.status(404).end(); return; }
    /* الرمز يفتح صفحة تحقق المتجر بالكوبون مملوءاً؛ لا اسم ولا هوية فيه. */
    const qr = (qrFactory as any)(0, "M");
    qr.addData(`${req.protocol}://${req.get("host")}/verify/${verifyId(campaign.reportToken)}?code=${code}`);
    qr.make();
    let svg = String(qr.createSvgTag({ cellSize: 5, margin: 2 }));
    if (!svg.includes("xmlns=")) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    res.send(svg);
  });

  /* ── صفحاتُ الشركاء ── */
  const noindex = (res: Response) => { res.setHeader("Cache-Control", "no-store"); res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("X-Robots-Tag", "noindex, nofollow"); };
  const missing = (res: Response) => { noindex(res); res.status(404).send(`<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width,initial-scale=1"><title>غير موجود</title><body style="font-family:system-ui;text-align:center;margin-top:80px" dir="rtl"><h2>الرابط غير صالح</h2><p>تحقق من الرابط الذي وصلك من الإدارة.</p></body>`); };

  /* سياسةُ القياس: عامةٌ بلا رمز، يصل إليها الطالب من السطر تحت الإعلان. */
  app.get("/measurement", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=600");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.send(measurementPage(deps.publicPageNonce(res)));
  });

  /* صفحة تحقق المتجر: معرّفها مشتقٌّ من رمز التقرير ولا يفتح التقرير. الكوبون يُتحقَّق من توقيعه ثم يُسجَّل استعماله ذرّياً. */
  const verifyTarget = async (vid: unknown) => {
    const id = String(vid || "");
    return /^[0-9a-f]{32}$/.test(id) ? (await Repository.listAdCampaigns()).find(c => c.uniqueCoupons && c.status !== "draft" && verifyId(c.reportToken) === id) : undefined;
  };
  app.get("/verify/:vid", async (req, res) => {
    const campaign = await verifyTarget(req.params.vid);
    if (!campaign) { missing(res); return; }
    noindex(res);
    const raw = String(req.query.code || "");
    const code = raw && underLimit(`vfy|${String(req.ip || "?")}`, 60) ? verifyCoupon(await Repository.getAdCouponSecret(), campaign.id, raw) : "";
    const used = code ? await Repository.hasAdCouponUse(campaign.id, code) : false;
    const state = !raw ? "empty" : !code ? "bad" : used ? (req.query.done === "ok" ? "done" : "used") : "valid";
    res.send(couponVerifyPage({ company: campaign.company, vid: String(req.params.vid), nonce: deps.publicPageNonce(res), code, state }));
  });
  app.post("/verify/:vid", express.urlencoded({ extended: false, limit: "1kb" }), async (req, res) => {
    const campaign = await verifyTarget(req.params.vid);
    if (!campaign) { missing(res); return; }
    noindex(res);
    const back = `/verify/${encodeURIComponent(String(req.params.vid))}`;
    if (!underLimit(`vfy|${String(req.ip || "?")}`, 60)) { res.redirect(303, `${back}?code=0`); return; }
    const code = verifyCoupon(await Repository.getAdCouponSecret(), campaign.id, req.body?.code);
    if (!code) { res.redirect(303, `${back}?code=${encodeURIComponent(normalizeCoupon(req.body?.code).slice(0, 14) || "0")}`); return; }
    const first = await Repository.redeemAdCoupon(campaign.id, code, kuwaitDay());
    res.redirect(303, `${back}?code=${code}${first ? "&done=ok" : ""}`);
  });

  /* شارة «شريك SCHEDULE»: صورةٌ ثابتة بمعرّفٍ عام مشتقٍّ من الرمز ولا يكشفه (الشارة تُنشر في موقع الشركة، فلا يجوز أن يحمل رمز التقرير). تتغيّر بتجديد الرمز. لا تُصدَر لمسودة أو لحملةٍ لم تبدأ. */
  app.get("/partner-badge/:id.svg", async (req, res) => {
    const id = String(req.params.id || "");
    const campaign = /^[0-9a-f]{32}$/.test(id) ? (await Repository.listAdCampaigns()).find(c => badgeId(c.reportToken) === id) : undefined;
    if (!campaign || campaign.status === "draft" || campaign.startDay > kuwaitDay()) { missing(res); return; }
    noindex(res);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    if (req.query.dl) res.setHeader("Content-Disposition", 'attachment; filename="schedule-partner.svg"');
    res.send(partnerBadgeSvg(campaign));
  });

  /* تبليغُ الشركة عن استعمال الكود في يوم (نموذجٌ عادي بلا سكربت). غير موثَّق: يُعرض لها ولمديرها بوسم «مُبلَّغ» وحده. */
  app.post("/ad-report/:token/redemptions", express.urlencoded({ extended: false, limit: "2kb" }), async (req, res) => {
    const token = String(req.params.token || "");
    const campaign = token.length >= 20 ? (await Repository.listAdCampaigns()).find(c => c.reportToken === token) : undefined;
    if (!campaign) { missing(res); return; }
    noindex(res);
    const today = kuwaitDay();
    const day = String(req.body?.day || "");
    const count = Number(req.body?.count);
    const back = `/ad-report/${encodeURIComponent(token)}`;
    if (!underLimit(`red|${String(req.ip || "?")}`, 60)) { res.status(429).send("محاولات كثيرة؛ أعد المحاولة بعد قليل."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < campaign.startDay || day > campaign.endDay || day > today || !Number.isInteger(count) || count < 0 || count > 100_000) {
      res.redirect(303, `${back}?red=bad#redemptions`); return;
    }
    await Repository.reportAdRedemption(campaign.id, day, count);
    dropCampaignCache();
    res.redirect(303, `${back}?red=ok#redemptions`);
  });

  /* اشتراكُ تقويمٍ للشركة (تنبيهاتٌ بلا حساب): الرمزُ هو الهوية. بلا بياناتٍ تتجاوز اسمَ الشركة وتواريخَ حملتها وهي تعرفها. */
  app.get("/ad-report/:token/calendar.ics", async (req, res) => {
    const token = String(req.params.token || "");
    const campaign = token.length >= 20 ? (await Repository.listAdCampaigns()).find(c => c.reportToken === token) : undefined;
    if (!campaign) { missing(res); return; }
    noindex(res);
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "private, max-age=600");
    if (req.query.dl) res.setHeader("Content-Disposition", 'attachment; filename="campaign.ics"');
    res.send(reportCalendar(campaign, `${req.protocol}://${req.get("host")}/ad-report/${token}`, kuwaitDay()));
  });

  app.get("/ad-report/:token", async (req, res) => {
    const token = String(req.params.token || "");
    const campaign = token.length >= 20 ? (await Repository.listAdCampaigns()).find(c => c.reportToken === token) : undefined;
    if (!campaign) { missing(res); return; }
    await flushAdsCounters();
    const [heads, stats, all] = await Promise.all([Repository.listAdCreativeHeads(campaign.id), Repository.listAdStats(campaign.id), campaigns()]);
    const today = kuwaitDay();
    noindex(res);
    const nonce = deps.publicPageNonce(res);
    const allStats = await cachedAdStats(5 * 60_000);
    res.send(campaignReportPage({
      campaign, creatives: heads, stats, nonce, today, origin: `${req.protocol}://${req.get("host")}`, redemptionResult: req.query.red === "ok" || req.query.red === "bad" ? String(req.query.red) : "",
      sponsoredCourses: campaign.slot === "course" && campaign.targetCodes?.length
        ? [...new Map((await Repository.getCourses()).filter(c => campaign.targetCodes!.includes(String(c.CourseCode || c.CourseName).trim().toLowerCase())).map(c => [String(c.CourseCode || c.CourseName).trim().toLowerCase(), c.CourseName] as const)).values()]
        : undefined,
      unique: campaign.uniqueCoupons ? { verified: (await Repository.listAdCouponUseDays(campaign.id)).length, verifyUrl: `${req.protocol}://${req.get("host")}/verify/${verifyId(campaign.reportToken)}` } : undefined,
      weekly: weeklyCompare(stats, today), benchmarkCtr: slotBenchmarkCtr(campaign.id, campaign.slot, all, allStats),
      liveInSlot: Math.max(1, all.filter(x => x.slot === campaign.slot && isLive(x, today)).length),
    }));
  });

  /* «حملة جديدة» من ملف الشراكة: نموذجٌ عادي بلا سكربت، الرمزُ هو الهوية. يُخزَّن للإدارة وحدها وتُنبَّه به. */
  app.post("/partners/:token/lead", express.urlencoded({ extended: false, limit: "4kb" }), async (req, res) => {
    const token = String(req.params.token || "");
    const link = await partnerLinkByToken(token);
    if (!link) { missing(res); return; }
    noindex(res);
    const back = `/partners/${encodeURIComponent(token)}`;
    /* حقلٌ مخفي يملؤه الروبوت وحده: نُظهر له النجاح ولا نخزّن شيئاً. */
    if (String(req.body?.website || "").trim()) { res.redirect(303, `${back}?lead=ok#new`); return; }
    if (!underLimit(`lead|${String(req.ip || "?")}`, 5, 3_600_000)) { res.redirect(303, `${back}?lead=rate#new`); return; }
    const parsed = cleanLead(req.body);
    if (parsed.error) { res.redirect(303, `${back}?lead=bad&why=${encodeURIComponent(parsed.error)}#new`); return; }
    const lead = parsed.lead!;
    const existing = await Repository.listAdLeads();
    /* الضغط المكرّر (الشركة والجوّال نفسهما خلال يوم) لا يُنشئ طلباً ثانياً ولا إشعاراً ثانياً. */
    const dup = existing.find(l => l.status === "new" && l.phone === lead.phone && l.company === lead.company && Date.now() - Date.parse(l.createdAt) < 86_400_000);
    if (!dup && existing.filter(l => l.status === "new").length < 200) {
      await Repository.createAdLead({ partnerLinkId: link.id, partnerCompany: link.company, company: lead.company, name: lead.name, phone: lead.phone, ...(lead.email ? { email: lead.email } : {}), slots: lead.slots, ...(lead.season ? { season: lead.season } : {}), ...(lead.note ? { note: lead.note } : {}) });
      /* بريدٌ للمالك إن ضُبطت إعداداته؛ لا ننتظره ولا يفشل الطلب بفشله. */
      const cfg = mailConfig(), to = leadNotifyTo();
      if (cfg && to) {
        void sendMail(cfg, to, leadMail({ company: lead.company, name: lead.name, phone: lead.phone, email: lead.email, slotLabels: lead.slots.map(id => activeSlots().find(x => x.id === id)?.label || id), seasonLabel: SEASONS.find(x => x.id === lead.season)?.label, note: lead.note }))
          .then(r => { if (!r.ok) console.warn("lead mail:", r.error); });
      }
    }
    res.redirect(303, `${back}?lead=ok#new`);
  });

  app.get("/partners/:token", async (req, res) => {
    const token = String(req.params.token || "");
    const link = await partnerLinkByToken(token);
    if (!link) { missing(res); return; }
    /* الفتحة تُسجَّل للشركة: بلا روبوتات، وبلا فتحٍ من الإدارة نفسها (preview)، وبلا تكرارٍ خلال نصف دقيقة من المتصفح نفسه. */
    const ip = String(req.ip || "?");
    if (!looksAutomated(req.headers["user-agent"]) && req.query.preview !== "1" && underLimit(`open|${link.id}|${ip}|${String(req.headers["user-agent"] || "").slice(0, 120)}`, 1, 30_000)) {
      void Repository.recordPartnerOpen(link.id, kuwaitDay(), new Date().toISOString()).catch(error => console.error("[ads] partner open failed:", error));
    }
    await flushAdsCounters();
    const { input } = await audienceInputs(0);
    const today = kuwaitDay();
    const liveBySlot: Record<string, number> = {};
    for (const c of input.campaigns) if (isLive(c, today)) liveBySlot[c.slot] = (liveBySlot[c.slot] || 0) + 1;
    /* حاسبة «ماذا ستحصل؟»: تُحسب من سجلّ الموقع الفعلي عند اختيار الشركة (نموذج GET)، وقيمٌ غير معروفة تُهمل. */
    const calcSlot = activeSlots().find(s => s.id === String(req.query.slot || "") && s.id !== "sponsor")?.id || "";
    const calcSeason = SEASONS.find(s => s.id === String(req.query.season || ""))?.id || "";
    const calcWeeks = (FORECAST_WEEKS as readonly number[]).includes(Number(req.query.weeks)) ? Number(req.query.weeks) : 2;
    const calc = req.query.slot === undefined ? undefined : {
      slot: calcSlot, season: calcSeason, weeks: calcWeeks,
      forecast: calcSlot ? forecastSlot({ slotId: calcSlot, weeks: calcWeeks, season: calcSeason, campaigns: input.campaigns || [], stats: input.adStats || [], liveNow: liveBySlot[calcSlot] || 0, windows: seasonCalendar(input.terms as any, Date.now(), "2000-01-01") }) : null,
    };
    noindex(res);
    const nonce = deps.publicPageNonce(res);
    res.send(partnerKitPage({ calc, stats: buildAudienceStats(input), liveBySlot, nonce, today, leadResult: ({ ok: "ok", bad: "bad", rate: "rate" } as Record<string, "ok" | "bad" | "rate">)[String(req.query.lead || "")], company: link.company, category: link.category, mySeasons: link.seasons, leadError: req.query.lead === "bad" ? (LEAD_ERRORS as readonly string[]).find(e => e === String(req.query.why || "")) || "" : "", token, calendar: seasonCalendar(input.terms as any), activeSeasons: activeSeasons(input.terms as any) }));
  });

  /* ── الإدارة ── */
  const admin: express.RequestHandler[] = [deps.requireAuth as express.RequestHandler, deps.requireRootAdmin as express.RequestHandler];
  const fail = (res: Response, status: number, error: string, extra: Record<string, unknown> = {}) => res.status(status).json({ error, ...extra });
  /* سجلّ التدقيق: كل عملية كتابة تُسجَّل تلقائياً (middleware في server.ts)، وهنا نسمّي كيانها ونصف ما جرى بالعربية. */
  const audit = (res: Response, id: string, text: string) => { res.locals.auditEntity = "ads"; res.locals.auditEntityId = id; res.locals.auditChanges = text.slice(0, 400); };

  app.get("/api/admin/audience-stats", ...admin, async (req: Request, res: Response) => {
    await flushAdsCounters();
    const { input, termChoices } = await audienceInputs(Number(req.query.termId || 0));
    res.json({ ...buildAudienceStats(input), termChoices });
  });

  /* الأرقام الكبرى وحدها للعرض التقديمي العام (public/schedule-presentation.html) ولوثيقة المتطلبات: الرصيد الذي أقرّته الإدارة وما قيس بعده،
     مجمّعةً بلا هوية كما في ملف الشراكة. تُحسب مرةً في اليوم مهما كثر الطلب، والطلبات المتزامنة تنتظر الحساب نفسه. */
  app.get("/api/public/audience-headline", async (_req: Request, res: Response) => {
    try {
      res.set("Cache-Control", "public, max-age=3600");
      res.json(await audienceHeadline());
    } catch {
      fail(res, 503, "تعذّر حساب الأرقام الآن.");
    }
  });

  app.get("/api/admin/ads", ...admin, async (_req: Request, res: Response) => {
    await flushAdsCounters();
    dropCampaignCache();
    const [all, stats, heads, links, terms, colleges] = await Promise.all([campaigns(), Repository.listAdStats(), Repository.listAdCreativeHeads(), Repository.listPartnerLinks(), Repository.getTerms(), Repository.getColleges()]);
    const today = kuwaitDay();
    const rows = await Promise.all(all.map(c => campaignView(c, stats, heads, all, today)));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const slots = activeSlots().map(slot => ({
      ...slot,
      live: all.filter(c => c.slot === slot.id && isLive(c, today)).length,
      nextFree: nextFreeDay(slot.id, all, today),
    }));
    res.json({
      today, mailEnabled: Boolean(mailConfig()), slots, categories: AD_CATEGORIES, rules: AD_RULES, maxBytes: AD_MAX_BYTES, maxCreatives: MAX_ROTATE_CREATIVES, campaigns: rows, leads: await Repository.listAdLeads(), partnerLinks: links.map(partnerLinkView),
      seasons: SEASONS, activeSeasons: activeSeasons(terms), calendar: seasonCalendar(terms),
      /* أسماء الكليات للأدمن وحده هنا (يختار منها استهداف الحملة)؛ لا تصل إلى أي صفحةٍ عامة. */
      colleges: colleges.map(c => ({ id: Number(c.AdCollegeId), name: c.AdCollegeName })),
    });
  });

  /* المقررات الأكثر طلباً (بحدّ الخصوصية): يختار منها المعلنُ مقرراتِ استهدافه. أعدادٌ مجمّعة بلا هوية. */
  app.get("/api/admin/ads/demand", ...admin, async (_req: Request, res: Response) => {
    const { input } = await audienceInputs(0);
    const demand = buildAudienceStats(input).demand;
    res.json({ minStudents: demand.minStudents, top: demand.top });
  });

  app.post("/api/admin/ads/leads/:id/contacted", ...admin, async (req: Request, res: Response) => {
    const ok = await Repository.markAdLeadContacted(String(req.params.id || ""), new Date().toISOString());
    if (!ok) { fail(res, 404, "الطلب غير موجود."); return; }
    audit(res, String(req.params.id), "طلب حملة: تم التواصل");
    res.json({ ok: true });
  });

  const readBody = (b: any) => ({
    ...(b && "contactEmail" in b ? { contactEmail: cleanEmail(b.contactEmail) ?? "\u0000bad" } : {}),
    company: str(b?.company, 80), category: str(b?.category, 40), slot: str(b?.slot, 20),
    startDay: str(b?.startDay, 10), endDay: str(b?.endDay, 10), coupon: cleanCoupon(b?.coupon), uniqueCoupons: Boolean(b?.uniqueCoupons),
    targetCodes: cleanTargetCodes(b?.targetCodes), nearGraduation: Boolean(b?.nearGraduation),
    note: str(b?.note, 300), trial: Boolean(b?.trial),
    seasons: cleanSeasons(b?.seasons), colleges: cleanColleges(b?.colleges),
  });

  app.post("/api/admin/ads/campaigns", ...admin, async (req: Request, res: Response) => {
    const body = readBody(req.body);
    const link = cleanLink(req.body?.linkUrl);
    const id = str(req.body?.id, 60);
    const existing = id ? (await campaigns()).find(c => c.id === id) : undefined;
    if (id && !existing) { fail(res, 404, "الحملة غير موجودة."); return; }
    const trialRegistry = Object.fromEntries((await Repository.getTrialCompanies()).map(item => [item.name, item.campaignId]));
    if ((body as any).contactEmail === "\u0000bad") { fail(res, 400, "بريد الشركة غير صالح."); return; }
    const problems = [...campaignProblems({ id, ...body }), ...trialProblems({ id, ...body }, await campaigns(), trialRegistry), ...(link.problem ? [link.problem] : [])];
    if (problems.length) { fail(res, 400, problems[0], { problems }); return; }
    const now = new Date().toISOString();
    let row: AdCampaign;
    if (existing) {
      row = { ...existing, ...body, linkUrl: link.url, updatedAt: now };
      /* تغييرُ ما يمسّ الموقع أو الفئة أو التواريخ في حملةٍ معتمدة يعيدها مسودةً لتُعتمد من جديد. */
      const same = <T,>(a: readonly T[] | undefined, b: readonly T[] | undefined) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
      const moved = existing.slot !== row.slot || existing.category !== row.category || existing.startDay !== row.startDay || existing.endDay !== row.endDay
        || !same(existing.seasons, row.seasons) || !same(existing.colleges, row.colleges);
      /* تغييرُ الموقع أو الفئة أو التواريخ يعيدها مسودةً: لا تعمل بالمواصفات الجديدة إلا بعد اعتمادٍ جديد
         (يُفحص فيه التعارض وتُقرّ الشروط من جديد). */
      if (existing.status === "approved" && moved) row.status = "draft";
      if (existing.slot !== row.slot && row.creativeIds.length) {
        fail(res, 409, "لا يمكن تغيير الموقع بعد رفع صور؛ مقاس الصور مرتبطٌ بالموقع. أنشئ حملةً جديدة.");
        return;
      }
    } else {
      row = { id: randomUUID(), ...body, linkUrl: link.url, creativeIds: [], status: "draft", reportToken: newToken(), createdAt: now, updatedAt: now };
    }
    await Repository.saveAdCampaign(row);
    /* التجربة تُسجَّل في سجلٍّ دائم: فكّ وسمها أو حذف حملتها لا يعيد للشركة تجربتها. */
    if (row.trial) await Repository.addTrialCompany(normCompany(row.company), row.id);
    dropCampaignCache();
    audit(res, row.id, existing
      ? `تعديل حملة «${row.company}»${existing.status === "approved" && row.status === "draft" ? " — عادت مسودةً لتغيّر موقعها أو فئتها أو تواريخها" : ""} · ${row.startDay} ← ${row.endDay}`
      : `إنشاء حملة «${row.company}» · موقع ${slotById(row.slot)?.label || row.slot} · ${row.startDay} ← ${row.endDay}${row.trial ? " · تجريبية" : ""} · ${seasonsText(row.seasons)}${row.colleges?.length ? ` · ${countOf(row.colleges.length, AR.college)} مستهدفة` : ""}`);
    res.json({ ok: true, id: row.id });
  });

  /* إرسالٌ يدوي لتقرير الشركة أو تذكير تجديدها بالبريد (يعمل فقط إن فُعّل البريد وكان للحملة بريد). */
  app.post("/api/admin/ads/campaigns/:id/send-report", ...admin, async (req: Request, res: Response) => {
    const campaign = (await campaigns()).find(c => c.id === String(req.params.id));
    if (!campaign) { fail(res, 404, "الحملة غير موجودة."); return; }
    const cfg = mailConfig();
    if (!cfg) { fail(res, 503, "الإرسال بالبريد غير مفعّل بعد؛ يُفعَّل بإعدادات البيئة (AD_MAIL_API_KEY وAD_MAIL_FROM)."); return; }
    if (!campaign.contactEmail) { fail(res, 400, "لا بريد محفوظ لهذه الحملة؛ أضفه من «تعديل»."); return; }
    const kind = req.body?.kind === "renewal" ? "renewal" : "weekly";
    const out = await mailCampaign(campaign, kind, `${req.protocol}://${req.get("host")}`, cfg, kuwaitDay(), true);
    if (!out.ok) { fail(res, 502, out.error || "تعذّر الإرسال."); return; }
    audit(res, campaign.id, `إرسال ${kind === "renewal" ? "تذكير تجديد" : "التقرير الأسبوعي"} بالبريد لحملة «${campaign.company}»`);
    res.json({ ok: true });
  });

  app.post("/api/admin/ads/campaigns/:id/creatives", ...admin, express.raw({ type: () => true, limit: `${Math.ceil(AD_MAX_BYTES * 1.1)}b` }), async (req: Request, res: Response) => {
    const campaign = (await campaigns()).find(c => c.id === String(req.params.id));
    if (!campaign) { fail(res, 404, "الحملة غير موجودة."); return; }
    if (campaign.creativeIds.length >= MAX_ROTATE_CREATIVES) { fail(res, 409, `الحد الأقصى ${MAX_ROTATE_CREATIVES} صورتين للمقارنة.`); return; }
    /* جسمُ الطلب قد يكون أي نوعٍ يرسله العميل؛ لا يُقبل إلا بايتات حقيقية، وتُنسخ قبل أن تُقرأ. */
    const raw: unknown = req.body;
    const buf = raw instanceof Uint8Array ? Buffer.from(raw) : Buffer.alloc(0);
    const problem = creativeProblem(campaign.slot, buf.length, readImageInfo(buf));
    if (problem) { fail(res, 400, problem); return; }
    const info = readImageInfo(buf)!;
    /* جودةُ المحتوى: فراغ، شفافية، تباين، تفاصيل. للإدارة أن تتجاوز التحذير بقرارٍ صريح (يُسجَّل). */
    const quality = await analyzeCreative(buf);
    const override = String(req.headers["x-quality-override"] || "") === "1";
    if (quality.problems.length && !override) { fail(res, 422, quality.problems[0], { code: "quality", problems: quality.problems, metrics: quality.metrics }); return; }
    let label = campaign.creativeIds.length === 0 ? "الصورة أ" : "الصورة ب";
    try { label = str(decodeURIComponent(String(req.headers["x-label"] || "")), 40) || label; } catch { /* يبقى الافتراضي */ }
    const creative: AdCreative = {
      id: randomUUID(), campaignId: campaign.id, label, mime: info.mime, width: info.width, height: info.height,
      bytes: buf.length, data: buf.toString("base64"), createdAt: new Date().toISOString(),
      ...(quality.problems.length && override ? { qualityOverride: true } : {}),
    };
    await Repository.saveAdCreative(creative);
    await Repository.saveAdCampaign({ ...campaign, creativeIds: [...campaign.creativeIds, creative.id], updatedAt: creative.createdAt });
    dropCampaignCache();
    audit(res, campaign.id, `رفع صورة «${creative.label}» (${creative.width}×${creative.height}) لحملة «${campaign.company}»${creative.qualityOverride ? " — رغم تحذير فحص الجودة بقرار الإدارة" : ""}`);
    res.json({ ok: true, id: creative.id });
  });

  /* معاينةٌ للأدمن لصور المسودات (العامة لا تخدم المسودات). */
  app.get("/api/admin/ads/creatives/:id/img", ...admin, async (req: Request, res: Response) => {
    const image = await creativeImage(String(req.params.id));
    if (!image) { res.status(404).end(); return; }
    res.setHeader("Content-Type", image.mime);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.send(image.buf);
  });

  app.delete("/api/admin/ads/campaigns/:id/creatives/:crid", ...admin, async (req: Request, res: Response) => {
    const campaign = (await campaigns()).find(c => c.id === String(req.params.id));
    const crid = String(req.params.crid);
    if (!campaign || !campaign.creativeIds.includes(crid)) { fail(res, 404, "الصورة غير موجودة."); return; }
    if (campaign.status === "approved" && campaign.creativeIds.length <= 1) { fail(res, 409, "أوقف الحملة أو أعدها مسودةً قبل حذف صورتها الوحيدة."); return; }
    await Repository.deleteAdCreative(crid);
    imageCache.delete(crid);
    await Repository.saveAdCampaign({ ...campaign, creativeIds: campaign.creativeIds.filter(id => id !== crid), updatedAt: new Date().toISOString() });
    dropCampaignCache();
    audit(res, campaign.id, `حذف صورة من حملة «${campaign.company}»`);
    res.json({ ok: true });
  });

  app.post("/api/admin/ads/campaigns/:id/status", ...admin, async (req: Request, res: Response) => {
    const all = await campaigns();
    const campaign = all.find(c => c.id === String(req.params.id));
    if (!campaign) { fail(res, 404, "الحملة غير موجودة."); return; }
    const action = String(req.body?.action || "");
    const now = new Date().toISOString();
    if (action === "approve" || action === "resume") {
      if (!req.body?.rulesAccepted) { fail(res, 400, "أقرّ بشروط الإعلان قبل الاعتماد."); return; }
      if (!campaign.creativeIds.length) { fail(res, 409, "ارفع صورةً واحدةً على الأقل قبل الاعتماد."); return; }
      const problems = [
        ...campaignProblems(campaign),
        ...(cleanLink(campaign.linkUrl).problem ? [cleanLink(campaign.linkUrl).problem] : []),
        ...placementProblems(campaign, all.filter(c => c.id !== campaign.id)),
      ];
      if (problems.length) { fail(res, 409, problems[0], { problems }); return; }
      await Repository.saveAdCampaign({ ...campaign, status: "approved", approvedAt: campaign.approvedAt || now, updatedAt: now });
    } else if (action === "pause") {
      await Repository.saveAdCampaign({ ...campaign, status: "paused", updatedAt: now });
    } else if (action === "draft") {
      await Repository.saveAdCampaign({ ...campaign, status: "draft", updatedAt: now });
    } else { fail(res, 400, "إجراءٌ غير معروف."); return; }
    dropCampaignCache();
    audit(res, campaign.id, `حملة «${campaign.company}»: ${({ approve: "اعتماد", resume: "استئناف", pause: "إيقاف فوري", draft: "إعادة إلى مسودة" } as Record<string, string>)[action]}${action === "approve" || action === "resume" ? " بإقرار الشروط" : ""}`);
    res.json({ ok: true });
  });

  app.delete("/api/admin/ads/campaigns/:id", ...admin, async (req: Request, res: Response) => {
    const campaign = (await campaigns()).find(c => c.id === String(req.params.id));
    if (!campaign) { fail(res, 404, "الحملة غير موجودة."); return; }
    if (isLive(campaign)) { fail(res, 409, "الحملة تعمل الآن؛ أوقفها أولاً."); return; }
    await Repository.deleteAdCampaign(campaign.id);
    for (const id of campaign.creativeIds) imageCache.delete(id);
    dropCampaignCache();
    audit(res, campaign.id, `حذف حملة «${campaign.company}» نهائياً`);
    res.json({ ok: true });
  });

  app.post("/api/admin/ads/campaigns/:id/rotate-report", ...admin, async (req: Request, res: Response) => {
    const campaign = (await campaigns()).find(c => c.id === String(req.params.id));
    if (!campaign) { fail(res, 404, "الحملة غير موجودة."); return; }
    await Repository.saveAdCampaign({ ...campaign, reportToken: newToken(), updatedAt: new Date().toISOString() });
    dropCampaignCache();
    audit(res, campaign.id, `تجديد رابط تقرير حملة «${campaign.company}» (الرابط القديم لم يعد يعمل)`);
    res.json({ ok: true });
  });

  /* رابطُ ملف شراكةٍ باسم شركة: رمزٌ عشوائي، ومدةُ صلاحيةٍ اختيارية، ويُسجَّل فتحه. */
  app.post("/api/admin/ads/partner-links", ...admin, async (req: Request, res: Response) => {
    const company = str(req.body?.company, 80);
    if (company.length < 2) { fail(res, 400, "اكتب اسم الشركة."); return; }
    const days = cleanExpiryDays(req.body?.days);
    const category = (AD_CATEGORIES as readonly string[]).includes(str(req.body?.category, 40)) ? str(req.body?.category, 40) : "";
    const link = await Repository.createPartnerLink({ company, token: newToken(), category, seasons: cleanSeasons(req.body?.seasons), ...(days ? { expiresAt: new Date(Date.now() + days * 86_400_000).toISOString() } : {}) });
    audit(res, link.id, `إنشاء رابط ملف شراكةٍ لشركة «${company}»${days ? ` لمدة ${countOf(days, AR.day)}` : ""}`);
    res.json({ ok: true, link: partnerLinkView(link) });
  });

  app.post("/api/admin/ads/partner-links/:id/revoke", ...admin, async (req: Request, res: Response) => {
    const ok = await Repository.revokePartnerLink(String(req.params.id || ""));
    if (!ok) { fail(res, 404, "الرابط غير موجود."); return; }
    audit(res, String(req.params.id), "إيقاف رابط ملف شراكة (لا يعمل بعد الآن)");
    res.json({ ok: true });
  });
}
