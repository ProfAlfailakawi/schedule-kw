/**
 * ── «حسابٌ واحد»: ربطُ حساب أبل أو قوقل بحسابٍ قائم، والدخولُ به ─────────────────
 *
 * الحسابُ في الجدول تُنشئه الإدارة وحدها، وهذا لا يتغيّر. حسابُ أبل أو قوقل **يُربط** بحسابٍ موجود
 * بيد صاحبه وهو داخلٌ للتوّ، ثم يصير باباً آخر إلى الحساب نفسه: الأدوارُ والصلاحياتُ والنطاقُ كما هي،
 * تُقرأ في كل طلبٍ من الحساب لا من أبل أو قوقل. هويةٌ غيرُ مربوطة لا تفتح شيئاً ولا تُنشئ حساباً.
 *
 *   ما يُعرض في صفحة الدخول:     GET    /api/auth/identity/providers
 *   الدخول (بلا جلسة):           POST   /api/auth/identity/signin/start      {provider}
 *   الربط (بجلسةٍ طازجة):        POST   /api/auth/identity/link/start        {provider, password?}
 *   العودة من أبل أو قوقل:       GET    /api/auth/identity/:provider/return   (صفحةٌ صغيرة تقرأ رمزَ الهوية من «#» ثم ترسله)
 *                                 POST   /api/auth/identity/:provider/complete {state, id_token}
 *   حساباتي المربوطة:            GET    /api/auth/identity/links
 *   إلغاءُ الربط:                DELETE /api/auth/identity/links/:provider
 *   التطبيق الرسمي (آيفون):     {native:{challenge}} مع البدء ← ورقةُ Safari على ‎/app-handoff/start‎ (src/server/appHandoff.ts)
 *                                 ← رمزُ دخولٍ يُبدَّل في ‎/app-handoff/redeem‎، أو رمزُ ربطٍ يؤكَّد في
 *                                    POST /api/auth/identity/link/confirm   {code, verifier}
 *
 * القرارات:
 *  - OpenID Connect بلا سرّ عميل: يعود رمزُ الهوية (ID token) في «#» العنوان (قوقل response_type=id_token، وأبل
 *    «code id_token» بلا نطاقات)، فلا سرَّ عميلٍ يُحفظ ولا مفتاح، ولا رمزَ وصولٍ أو تجديدٍ يُطلب أصلاً.
 *    الحالةُ (state) والـnonce عشوائيان، لمرةٍ واحدةٍ وعشر دقائق، ومربوطان بكوكي في المتصفح الذي بدأ.
 *  - رمزُ الهوية يُفحص توقيعُه بمفاتيح المزوّد المعلنة (RS256 وحده)، والجهةُ المصدرة، والمستلم (معرّفُ عميلنا)،
 *    والصلاحية، والـnonce، ثم يُرمى: لا يُحفظ أيُّ رمزٍ من أبل أو قوقل.
 *  - الهويةُ تُعرف بمعرّفها الثابت (sub) مُجزّأً (sha256)، لا بالبريد: البريدُ يتغيّر، وأبل قد تخفيه.
 *  - وثيقةُ الهوية `<provider>.<hash>` تُكتب ذرّياً لحسابٍ واحد: هويةٌ مربوطةٌ بحسابٍ لا تُربط بآخر،
 *    وللحساب هويةٌ واحدةٌ لكل مزوّد. وحالةُ الحساب تحمل «حدَّ الإسقاط» كما في البصمة.
 *  - الربطُ يطلب جلسةً طازجة (أقلَّ من عشر دقائق) أو كلمةَ السر؛ وعضوُ الفريق لا يربط؛ ومن عليه تغييرُ كلمته يغيّرها أولاً.
 *  - الدخولُ بالهوية يطبّق ما يطبّقه الدخولُ بكلمة السر: حسابٌ غيرُ فعّال أو مقفل أو محذوف، ومن عليه تغييرُ كلمته.
 *  - تغييرُ كلمة السر أو إعادةُ تعيينها، والإيقافُ والقفلُ والحذف، وتسليمُ الكرسي وضياعُ الهاتف، تُسقط الربطَ كما تُسقط البصمة.
 *  - كلُّ ربطٍ وإلغاءٍ ودخولٍ (ومحاولةٍ مرفوضة) سطرٌ في سجلّ العمليات، بلا معرّفٍ ولا رمز.
 *  - لا تعمل الميزةُ في البيئة التجريبية (محلّيةً كانت أو صندوقَ زائر)، ولا على عنوانٍ خارج القائمة.
 *  - المزوّدُ لا يظهر حتى يُضبط في الخادم (متغيّراتُ IDENTITY_*): بلا ضبطٍ لا زرَّ ولا مسار يعمل.
 */
import type { Express, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Repository } from "../db/repository";
import type { FeatureCollection } from "../db/repository";
import { getCookies, requireAuth, ROOT_ADMIN_USER_ID, type AuthenticatedRequest } from "./core/auth";
import { isAcademicRole } from "../utils/academicRoles";
import { APP_HANDOFF_TTL_MS, handoffChallenge, type Handoff, type HandoffHooks } from "./appHandoff";
import { identityMessage, IDENTITY_PROVIDERS, isIdentityProvider, PROVIDER_NAME, type IdentityOutcome, type IdentityProvider } from "../utils/linkedSignIn";

export const IDENTITY_FLOW_TTL_MS = 10 * 60 * 1000;
/** من دخل قبل أقلَّ من هذا يربط بلا كلمة السر؛ بعده تُطلب (كالبصمة). */
export const IDENTITY_FRESH_LOGIN_MS = 10 * 60 * 1000;
const BIND_COOKIE = "idp_bind";
const BIND_PATH = "/api/auth/identity";
const WRONG_ENTRY_TRIES = 5;
const WRONG_ENTRY_WINDOW_MS = 60_000;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const ID_TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const SUBJECT = /^[\x21-\x7e]{1,255}$/;

/* ── المزوّدان ───────────────────────────────────────────────────────────────── */
export type ProviderConfig = {
  id: IdentityProvider;
  clientId: string;
  authorizeUrl: string;
  jwksUrl: string;
  /** القيمُ المقبولة لـiss حرفياً (قوقل تُصدر بالبادئة وبدونها). */
  issuers: string[];
  responseType: string;
  scope: string;
  extraParams: Record<string, string>;
};
export type ProviderSet = Partial<Record<IdentityProvider, ProviderConfig>>;

const GOOGLE_CLIENT_ID = /^[0-9]{6,}-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const APPLE_SERVICES_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const warned = new Set<string>();
const warnOnce = (key: string, text: string) => { if (!warned.has(key)) { warned.add(key); console.warn(`[identity] ${text}`); } };

/** المزوّدان من متغيّرات الخادم. ناقصٌ أو مشوّهٌ لا يُشغَّل (ويُنبَّه مرةً في السجلّ، بلا قيمة). */
export function providersFromEnv(env: Record<string, string | undefined> = process.env): ProviderSet {
  const set: ProviderSet = {};
  const googleId = String(env.IDENTITY_GOOGLE_CLIENT_ID || "").trim();
  if (googleId) {
    if (GOOGLE_CLIENT_ID.test(googleId)) {
      set.google = {
        id: "google", clientId: googleId,
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        jwksUrl: "https://www.googleapis.com/oauth2/v3/certs",
        issuers: ["https://accounts.google.com", "accounts.google.com"],
        responseType: "id_token", scope: "openid email",
        extraParams: { response_mode: "fragment", prompt: "select_account" },
      };
    } else warnOnce("google", "IDENTITY_GOOGLE_CLIENT_ID is not a web client ID: Google sign-in stays off.");
  }
  const servicesId = String(env.IDENTITY_APPLE_SERVICES_ID || "").trim();
  if (servicesId) {
    if (APPLE_SERVICES_ID.test(servicesId)) {
      set.apple = {
        id: "apple", clientId: servicesId,
        authorizeUrl: "https://appleid.apple.com/auth/authorize",
        jwksUrl: "https://appleid.apple.com/auth/keys",
        issuers: ["https://appleid.apple.com"],
        /* بلا نطاقات (لا اسم ولا بريد) يُسمح بـ«#»؛ والرمزُ (code) الذي يرافقه لا يُبدَّل أبداً فيموت بعد دقائق. */
        responseType: "code id_token", scope: "",
        extraParams: { response_mode: "fragment" },
      };
    } else warnOnce("apple", "IDENTITY_APPLE_SERVICES_ID is not a Services ID: Apple sign-in stays off.");
  }
  return set;
}

/* ── العنوان الذي يُقبل عليه الرجوع ────────────────────────────────────────────── */
const OFFICIAL_HOSTS = new Set(["schedule-kw.com", "www.schedule-kw.com"]);

/** أصلُ العنوان المسجَّل عند أبل وقوقل لهذا الطلب، أو null. رابطُ الرجوع يُبنى منه حرفياً. */
export function identityOriginFor(hostHeader: string, env: Record<string, string | undefined> = process.env): string | null {
  const host = String(hostHeader || "").trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return null;
  const hostname = host.replace(/:\d{1,5}$/, "");
  if (OFFICIAL_HOSTS.has(host)) return `https://${host}`;
  const extra = String(env.IDENTITY_EXTRA_ORIGINS || "").split(",").map(item => item.trim().toLowerCase()).filter(Boolean);
  if (extra.includes(`https://${host}`)) return `https://${host}`;
  /* التطوير المحلي وحده: لا يُقبل «localhost» على خادمٍ يعمل بوضع الإنتاج. */
  if (hostname === "localhost" && env.NODE_ENV !== "production") return `http://${host}`;
  return null;
}
export const identityReturnUrl = (origin: string, provider: IdentityProvider) => `${origin}/api/auth/identity/${provider}/return`;

/* ── المخزن ───────────────────────────────────────────────────────────────────── */
type Collection = Extract<FeatureCollection, "identityLinks" | "identityFlows" | "identityState">;
type Outcome<T, R> = { next: T; result: R } | { refuse: R };
type Store = {
  get<T>(collection: Collection, id: string): Promise<T | null>;
  save<T>(collection: Collection, id: string, row: T): Promise<void>;
  update<T, R>(collection: Collection, id: string, fn: (current: T | null) => Outcome<T, R>): Promise<{ ok: true; result: R } | { ok: false; result: R }>;
  remove<T>(collection: Collection, id: string, when?: (current: T) => boolean): Promise<void>;
};
const repositoryStore: Store = {
  get: (collection, id) => Repository.getFeatureDoc(collection, id),
  async save(collection, id, row) { await Repository.saveFeatureDoc(collection, id, row); },
  async update(collection, id, fn) {
    const out = await Repository.updateFeatureDoc(collection, id, fn as any);
    return out.ok ? { ok: true, result: out.result as any } : { ok: false, result: out.result as any };
  },
  async remove(collection, id, when) { await Repository.deleteFeatureDoc(collection, id, when as any); },
};
/** المخزن، أو null حيث لا تعمل الميزة: البيئةُ التجريبية بنوعيها (العرضُ المحلي وصندوقُ الزائر). */
function storeNow(): Store | null {
  if (Repository.isDemoMode() || Repository.isDemoRequest()) return null;
  return repositoryStore;
}

/* ── الوثائق ─────────────────────────────────────────────────────────────────── */
/** هويةٌ مربوطة: `<provider>.<sha256(provider|sub)>` ← حسابٌ واحد. لا معرّفَ خامٌ ولا بريد. */
type LinkDoc = { id: string; provider: IdentityProvider; subHash: string; userId: number; label: string; linkedAt: string; linkedAtMs: number; lastUsedAt?: string };
type StateEntry = { key: string; label: string; linkedAt: string; linkedAtMs: number };
/** حالةُ ربط الحساب: هويةٌ واحدةٌ لكل مزوّد، و«حدُّ الإسقاط»: كلُّ ربطٍ أقدمُ منه ساقطٌ ولو بقيت وثيقتُه. */
type StateDoc = { id: string; userId: number; revokedAt: number; links: Partial<Record<IdentityProvider, StateEntry>>; wrongPassword?: { count: number; at: number } };
type Transient = { id: string; expiresAt: number; expiresAtTtl: Date; usedAt?: number };
type FlowDoc = Transient & {
  type: "flow"; kind: "signin" | "link"; provider: IdentityProvider; nonce: string; binding: string;
  userId?: number; sessionHash?: string; native?: { challenge: string };
};
type IntentDoc = Transient & { type: "intent"; kind: "signin" | "link"; provider: IdentityProvider; challenge: string; userId?: number; sessionHash?: string };
type PendingDoc = Transient & { type: "pending"; provider: IdentityProvider; subHash: string; label: string; userId: number; sessionHash: string; challenge: string };
type Identity = { provider: IdentityProvider; subHash: string; label: string };

const sha256hex = (text: string) => createHash("sha256").update(text).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const sameText = (a: string, b: string) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
export const subjectHash = (provider: IdentityProvider, sub: string) => sha256hex(`${provider}|${sub}`);
const linkKey = (provider: IdentityProvider, subHash: string) => `${provider}.${subHash}`;
const flowId = (state: string) => `flow.${sha256hex(state)}`;
const intentId = (challenge: string) => `intent.${sha256hex(challenge)}`;
const pendingId = (code: string) => `pending.${sha256hex(code)}`;
const stateId = (userId: number) => `u${Number(userId)}`;
const secure = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");
const noStore = (res: Response) => { res.setHeader("Cache-Control", "no-store"); res.setHeader("Referrer-Policy", "no-referrer"); };
const clean = <T extends Record<string, unknown>>(row: T): T => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as T;

const emptyState = (userId: number): StateDoc => ({ id: stateId(userId), userId: Number(userId), revokedAt: 0, links: {} });
async function readState(store: Store, userId: number): Promise<StateDoc> {
  const row = await store.get<StateDoc>("identityState", stateId(userId));
  return row ? { ...row, links: row.links && typeof row.links === "object" ? row.links : {} } : emptyState(userId);
}
/** ربطٌ قائم: الوثيقةُ للحساب نفسه، ومسجّلةٌ في حالته بالمفتاح نفسه، وبعد حدّ الإسقاط. */
const liveEntry = (state: StateDoc, provider: IdentityProvider, link: LinkDoc | null): boolean => {
  const entry = state.links[provider];
  return Boolean(link && entry && entry.key === link.id && Number(link.userId) === Number(state.userId)
    && Number(link.linkedAtMs || 0) > Number(state.revokedAt || 0) && Number(entry.linkedAtMs || 0) > Number(state.revokedAt || 0));
};

/** يستهلك وثيقةً عابرة ذرّياً: لمرةٍ واحدة، ضمن مهلتها، ومن النوع المطلوب. */
async function takeOnce<T extends Transient & { type: string }>(store: Store, id: string, type: T["type"]): Promise<T | null> {
  const out = await store.update<T, T | null>("identityFlows", id, current => {
    if (!current || current.type !== type || current.usedAt || Number(current.expiresAt) <= Date.now()) return { refuse: null };
    return { next: { ...current, usedAt: Date.now() }, result: current };
  });
  if (!out.ok) return null;
  void store.remove("identityFlows", id).catch(() => undefined);
  return out.result;
}

/* ── التحقق من رمز الهوية ──────────────────────────────────────────────────────── */
class IdentityFailure extends Error {}
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const jwksFor = (url: string) => {
  let set = jwksCache.get(url);
  if (!set) { set = createRemoteJWKSet(new URL(url), { timeoutDuration: 5000, cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 }); jwksCache.set(url, set); }
  return set;
};

/** يفحص رمزَ الهوية: التوقيع (RS256 وحده)، والمُصدِر، والمستلم، والصلاحية، والـnonce. يرجع المعرّفَ والبريد (إن وُثّق). */
export async function verifyIdentityToken(provider: ProviderConfig, idToken: string, nonce: string): Promise<{ sub: string; email?: string }> {
  const { payload } = await jwtVerify(idToken, jwksFor(provider.jwksUrl), {
    issuer: provider.issuers, audience: provider.clientId, algorithms: ["RS256"],
    clockTolerance: 60, maxTokenAge: "15m", requiredClaims: ["sub", "iat", "exp", "nonce"],
  });
  if (typeof payload.nonce !== "string" || !sameText(payload.nonce, nonce)) throw new IdentityFailure("nonce");
  /* رمزٌ لعدّة مستلمين يجب أن يُسمّي عميلَنا طرفاً مخوَّلاً؛ وazp إن وُجد هو عميلُنا. */
  if (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== provider.clientId) throw new IdentityFailure("azp");
  if (payload.azp !== undefined && payload.azp !== provider.clientId) throw new IdentityFailure("azp");
  if (typeof payload.sub !== "string" || !SUBJECT.test(payload.sub)) throw new IdentityFailure("sub");
  const verified = payload.email_verified === true || payload.email_verified === "true";
  return { sub: payload.sub, ...(typeof payload.email === "string" && verified ? { email: payload.email } : {}) };
}

/** اسمٌ يميّز الحساب المربوط لصاحبه: بريدُ قوقل مختصراً، أو «حساب أبل». */
function labelFor(provider: IdentityProvider, email?: string): string {
  if (provider === "google" && email) {
    const at = email.lastIndexOf("@");
    const local = email.slice(0, at), domain = email.slice(at + 1);
    if (at > 0 && domain) return `${local.slice(0, 2)}•••@${domain}`.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 80);
  }
  return `حساب ${PROVIDER_NAME[provider]}`;
}

/* ── سجلّ العمليات ─────────────────────────────────────────────────────────────── */
type AuditEntry = { userId: number; name: string; action: string; changes: string; status: number; provider: IdentityProvider; path?: string };
function audit(req: Request, entry: AuditEntry): void {
  void Repository.createAuditLog({
    SystemUserId: entry.userId, userName: entry.name, method: req.method,
    /* المسارُ بلا استعلام: رمزُ المزوّد والحالةُ لا يدخلان السجلّ. */
    path: entry.path || req.path, action: entry.action, entity: "identity-links", entityId: entry.provider,
    changes: entry.changes, status: entry.status,
  }).catch(error => console.error("Audit log write failed:", error));
}
const nameOf = (user: any) => String(user?.Name || user?.SystemUserLogin || "");
const REFUSAL_TEXT: Partial<Record<IdentityOutcome, string>> = {
  "not-linked": "غير مربوط بأي حساب", inactive: "الحساب غير فعّال", locked: "الحساب مقفل",
  "password-first": "عليه تغيير كلمة السر أولاً", failed: "تعذّر التحقق من الرمز",
};

/* ── الحالة المشتركة بين المسارات وورقة التطبيق ───────────────────────────────── */
export type IdentityDeps = {
  /** جلسةُ الحساب نفسُها التي تفتحها كلمةُ السر (معرّفٌ ومدّةٌ وهويةُ الكرسي)، بلا ردّ: يرجع معرّفها أو null. */
  openSession: (user: any) => Promise<string | null>;
  /** للاختبار وحده: مزوّدون غيرُ متغيّرات الخادم. */
  providers?: ProviderSet;
  /** للاختبار وحده: حدودُ المعدّل في الدقيقة (الافتراضيُّ أدناه). */
  limits?: Partial<Record<"start" | "callback" | "confirm" | "read", number>>;
};
let active: { deps: IdentityDeps; providers: ProviderSet } | null = null;

const enabledProviders = (req: Request): Record<IdentityProvider, boolean> => {
  const on = Boolean(active && storeNow() && identityOriginFor(String(req.get("host") || "")));
  return { apple: on && Boolean(active?.providers.apple), google: on && Boolean(active?.providers.google) };
};


/**
 * ── من يحقّ له ربطُ حساب أبل أو قوقل والدخولُ به (رفضٌ افتراضي) ──────────────────
 * قائمةُ سماحٍ بالأدوار الأكاديمية وحدها؛ وحسابُ الإدارة (IsAdminUser أو الحسابُ الجذر، وهما معاً
 * «المستخدم المتقدّم» isPowerUser) لا يُربط ولا يُدخَل إليه بهوية، ولو كان ربطُه قائماً من قبل.
 * دورٌ مجهولٌ أو فارغ، والتجريبي، مرفوضون. عضوُ الفريق يُرفض بـisMemberSession.
 */
export const LINKABLE_ROLES: ReadonlySet<string> = new Set([
  "dean", "viceDean", "registrarDean", "registrarHead", "collegeRegistrar",
  "registrarStaff", "departmentHead", "advisor", "committeeChair", "standard",
]);
export function linkableAccount(user: any): boolean {
  if (!user || user.IsDemo || user.IsAdminUser) return false;
  if (Number(user.SystemUserId) === ROOT_ADMIN_USER_ID) return false;
  const role = user.Role;
  return isAcademicRole(role) && LINKABLE_ROLES.has(String(role));
}

/** صاحبُ الحساب نفسُه (لا عضوُ فريقٍ برابطه). */
const isMemberSession = (req: AuthenticatedRequest) => {
  const actor = (req.user as any)?.SeatActor;
  return Boolean(actor && actor.kind !== "holder" && actor.memberId);
};

/** جلسةُ من بدأ الربط ما زالت قائمةً له، والحسابُ يعمل الآن. */
async function linkingUser(userId: number, sessionHash: string, sessionId: string): Promise<any | null> {
  if (!sessionId.startsWith("sess_") || !sameText(sha256hex(sessionId), sessionHash)) return null;
  const session = await Repository.getSession(sessionId);
  if (!session || Number(session.userId) !== Number(userId) || session.memberId) return null;
  const user = await Repository.getUserById(Number(userId));
  if (!user || user.IsDeleted || !user.IsActive || user.IsLocked || (user as any).MustChangePassword) return null;
  if (!linkableAccount(user)) return null;
  return user;
}

/** من يدخل بهذه الهوية، وما الحكم. */
async function resolveSignIn(store: Store, identity: Identity): Promise<{ outcome: IdentityOutcome; user?: any; link?: LinkDoc }> {
  const link = await store.get<LinkDoc>("identityLinks", linkKey(identity.provider, identity.subHash));
  if (!link) return { outcome: "not-linked" };
  const state = await readState(store, Number(link.userId));
  if (!liveEntry(state, identity.provider, link)) return { outcome: "not-linked" };
  const user = await Repository.getUserById(Number(link.userId));
  if (!user || user.IsDeleted) return { outcome: "not-linked" };
  /* حسابُ إدارةٍ أو دورٌ خارج القائمة: ربطٌ قائمٌ من قبل لا يفتحه (رفضٌ افتراضي). */
  if (!linkableAccount(user)) return { outcome: "not-linked" };
  if (!user.IsActive) return { outcome: "inactive", user };
  if (user.IsLocked) return { outcome: "locked", user };
  if ((user as any).MustChangePassword) return { outcome: "password-first", user };
  return { outcome: "signed-in", user, link };
}

const touchLink = (store: Store, key: string) => {
  void store.update<LinkDoc, true>("identityLinks", key, current => (current ? { next: { ...current, lastUsedAt: new Date().toISOString() }, result: true } : { refuse: true })).catch(() => undefined);
};

/**
 * يربط الهويةَ بالحساب ذرّياً: وثيقةُ الهوية أولاً (لا تُكتب لحسابٍ وهي لغيره)، ثم حالةُ الحساب
 * (هويةٌ واحدةٌ لكل مزوّد). إن رُفضت الثانية تُستعاد الأولى. هويةٌ مربوطةٌ بحسابٍ أسقطه حدُّ إسقاطه لا تحجز شيئاً.
 */
async function commitLink(store: Store, userId: number, identity: Identity): Promise<IdentityOutcome> {
  const key = linkKey(identity.provider, identity.subHash);
  const before = await store.get<LinkDoc>("identityLinks", key);
  let staleOther = false;
  /* وثيقةٌ لهذا الحساب نفسه بقيت بعد إسقاط (تعذّر تنظيفُها): ساقطة، فتُكتب من جديد بوقتٍ جديد لا تُرفض أبداً. */
  let ownLive = false;
  if (before && Number(before.userId) !== Number(userId)) {
    staleOther = !liveEntry(await readState(store, Number(before.userId)), identity.provider, before);
  } else if (before) {
    ownLive = liveEntry(await readState(store, Number(userId)), identity.provider, before);
  }
  const now = Date.now();
  const fresh: LinkDoc = { id: key, provider: identity.provider, subHash: identity.subHash, userId: Number(userId), label: identity.label, linkedAt: new Date(now).toISOString(), linkedAtMs: now };
  const reserved = await store.update<LinkDoc, "new" | "ours" | "elsewhere">("identityLinks", key, current => {
    const sameAsBefore = Boolean(before && current && Number(current.linkedAtMs) === Number(before.linkedAtMs) && Number(current.userId) === Number(before.userId));
    if (current && Number(current.userId) !== Number(userId) && !(staleOther && sameAsBefore)) return { refuse: "elsewhere" };
    if (current && Number(current.userId) === Number(userId) && ownLive && sameAsBefore) return { next: { ...current, label: identity.label }, result: "ours" };
    return { next: fresh, result: "new" };
  });
  if (!reserved.ok) return "linked-elsewhere";
  const linkedAtMs = reserved.result === "ours" ? Number(before!.linkedAtMs) : now;
  const placed = await store.update<StateDoc, "placed" | "already" | "taken">("identityState", stateId(userId), current => {
    const base = current ? { ...current, links: current.links || {} } : emptyState(userId);
    const existing = base.links[identity.provider];
    const existingLive = Boolean(existing && Number(existing.linkedAtMs) > Number(base.revokedAt || 0));
    if (existingLive && existing!.key !== key) return { refuse: "taken" };
    if (existingLive && existing!.key === key && reserved.result === "ours") return { refuse: "already" };
    /* ربطٌ بدأ قبل إسقاطٍ وقع أثناءه لا يُحيا بعده. */
    if (linkedAtMs <= Number(base.revokedAt || 0)) return { refuse: "taken" };
    return { next: { ...base, links: { ...base.links, [identity.provider]: { key, label: identity.label, linkedAt: new Date(linkedAtMs).toISOString(), linkedAtMs } } }, result: "placed" };
  });
  if (placed.ok) return "linked";
  if (placed.result === "already") return "already-linked";
  if (reserved.result === "new") {
    await store.remove<LinkDoc>("identityLinks", key, row => Number(row.userId) === Number(userId) && Number(row.linkedAtMs) === now).catch(() => undefined);
  }
  return "provider-taken";
}

function auditLink(req: Request, user: any, provider: IdentityProvider, outcome: IdentityOutcome, path?: string) {
  const name = PROVIDER_NAME[provider];
  const base = { userId: Number(user?.SystemUserId || 0), name: nameOf(user), provider, path };
  if (outcome === "linked") audit(req, { ...base, action: "ربط حساب", changes: `ربط حساب ${name}`, status: 200 });
  else if (outcome === "linked-elsewhere") audit(req, { ...base, action: "ربط حساب — مرفوض (تعارض)", changes: `حساب ${name} مربوط بحساب آخر`, status: 409 });
  else if (outcome === "provider-taken") audit(req, { ...base, action: "ربط حساب — مرفوض (تعارض)", changes: `في الحساب حساب ${name} آخر مربوط`, status: 409 });
}

/* ── الرجوع من أبل أو قوقل ─────────────────────────────────────────────────────── */
/** يبدأ تدفّقاً في هذا المتصفح: وثيقةٌ لمرةٍ واحدة، وكوكي الربط، ورابطُ المزوّد. */
async function startFlow(store: Store, res: Response, provider: ProviderConfig, origin: string, fields: Pick<FlowDoc, "kind" | "userId" | "sessionHash" | "native">): Promise<string> {
  const state = token(), nonce = token(), bind = token();
  const expiresAt = Date.now() + IDENTITY_FLOW_TTL_MS;
  const row: FlowDoc = clean({ id: flowId(state), type: "flow" as const, ...fields, provider: provider.id, nonce, binding: sha256hex(bind), expiresAt, expiresAtTtl: new Date(expiresAt) });
  await store.save("identityFlows", row.id, row);
  res.append("Set-Cookie", `${BIND_COOKIE}=${bind}; Path=${BIND_PATH}; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(IDENTITY_FLOW_TTL_MS / 1000)}${secure()}`);
  const url = new URL(provider.authorizeUrl);
  const params: Record<string, string> = {
    client_id: provider.clientId, redirect_uri: identityReturnUrl(origin, provider.id), response_type: provider.responseType, state, nonce,
    ...(provider.scope ? { scope: provider.scope } : {}),
    ...provider.extraParams,
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url.toString();
}

/** أين يذهب المتصفح بعد الإكمال: صفحةٌ في الموقع، أو رجوعٌ إلى التطبيق الرسمي (schedulekw://handoff?…). */
const webTarget = (outcome: IdentityOutcome, provider?: string) => `/?${new URLSearchParams({ idp: outcome, ...(isIdentityProvider(provider) ? { provider } : {}) }).toString()}`;
/**
 * نتيجةُ ورقة التطبيق: إلى عنوان https في نطاقنا (‎/app-handoff/done‎) لا إلى ‎schedulekw://‎. الورقةُ في التطبيق الرسمي
 * (iOS 17.4 فأحدث، ‎webcredentials:schedule-kw.com‎) وحدها تلتقطه؛ ولا يستطيع تطبيقٌ آخرُ أن يدّعيه كما يدّعي مخططاً مخصّصاً.
 * فإن فُتح رابطُ البدء في Safari الضحية بنيّةٍ سجّلها مهاجم، بقي الرمزُ في متصفح الضحية لا يصل إلى أحد.
 */
export const IDENTITY_APP_DONE_PATH = "/app-handoff/done";
/* النتيجةُ في «#» لا في الاستعلام: رمزُ التسليم لمرةٍ واحدة لا يصل خادماً ولا سجلَّ وصول (الورقةُ تقرأ الـfragment). */
const appTarget = (origin: string, result: string) => `${origin}${IDENTITY_APP_DONE_PATH}#${result}`;

/**
 * يُكمل تدفّقاً برمز الهوية الذي أرسلته صفحةُ الرجوع، ويرجع العنوانَ الذي يُذهب إليه. الكوكي والجلسةُ تُكتبان في res.
 */
async function complete(req: Request, res: Response): Promise<string> {
  const providerId = String(req.params.provider || "");
  const store = storeNow();
  const provider = active && isIdentityProvider(providerId) ? active.providers[providerId] : undefined;
  const state = String(req.body?.state || "");
  const bound = String(getCookies(req)[BIND_COOKIE] || "");
  res.append("Set-Cookie", `${BIND_COOKIE}=; Path=${BIND_PATH}; HttpOnly; SameSite=Lax; Max-Age=0${secure()}`);
  if (!store || !provider || !TOKEN.test(state)) return webTarget("expired", providerId);
  const flow = await takeOnce<FlowDoc>(store, flowId(state), "flow");
  if (!flow || flow.provider !== provider.id) return webTarget("expired", providerId);
  const origin = identityOriginFor(String(req.get("host") || "")) || "";
  const finish = (outcome: IdentityOutcome) => (flow.native ? appTarget(origin, `error=${outcome}`) : webTarget(outcome, provider.id));
  /* المتصفحُ الذي بدأ وحده يُكمل: رابطُ رجوعٍ مسروقٌ أو مدسوسٌ في متصفحٍ آخر لا يربط ولا يُدخل. */
  if (!TOKEN.test(bound) || !sameText(sha256hex(bound), flow.binding)) { console.warn("[identity] return without the browser binding of its flow; refused."); return finish("expired"); }
  if (req.body?.error) return finish("cancelled");
  const idToken = String(req.body?.id_token || "");
  if (idToken.length > 8192 || !ID_TOKEN.test(idToken)) return finish("failed");
  let identity: Identity;
  try {
    const claims = await verifyIdentityToken(provider, idToken, flow.nonce);
    identity = { provider: provider.id, subHash: subjectHash(provider.id, claims.sub), label: labelFor(provider.id, claims.email) };
  } catch (error) {
    console.warn(`[identity] ${provider.id} token refused: ${error instanceof IdentityFailure ? error.message : (error as any)?.code || "verification failed"}`);
    audit(req, { userId: Number(flow.userId || 0), name: flow.userId ? "" : "مجهول", provider: provider.id, action: flow.kind === "link" ? "ربط حساب — مرفوض" : "محاولة دخول مرفوضة", changes: `حساب ${PROVIDER_NAME[provider.id]}: ${REFUSAL_TEXT.failed}`, status: 401 });
    return finish("failed");
  }

  if (flow.kind === "signin") {
    const decision = await resolveSignIn(store, identity);
    if (decision.outcome !== "signed-in") {
      audit(req, { userId: Number(decision.user?.SystemUserId || 0), name: decision.user ? nameOf(decision.user) : "مجهول", provider: provider.id, action: "محاولة دخول مرفوضة", changes: `الدخول بحساب ${PROVIDER_NAME[provider.id]}: ${REFUSAL_TEXT[decision.outcome] || decision.outcome}`, status: decision.user ? 403 : 401 });
      return finish(decision.outcome);
    }
    const user = decision.user;
    if (flow.native) {
      /* ورقةُ التطبيق: رمزٌ لمرةٍ واحدة يبدّله التطبيقُ الذي يحمل الـverifier بجلسته (src/server/appHandoff.ts). */
      const handoffCode = token();
      const row: Handoff = { userId: Number(user.SystemUserId), challenge: flow.native.challenge, expiresAt: Date.now() + APP_HANDOFF_TTL_MS, via: "identity", provider: provider.id, linkKey: decision.link!.id };
      await Repository.saveFeatureDoc("appHandoffs", handoffCode, row);
      return appTarget(origin, `code=${handoffCode}`);
    }
    const sessionId = await active!.deps.openSession(user);
    if (!sessionId) return webTarget("failed", provider.id);
    res.append("Set-Cookie", `session_id=${sessionId}; Path=/; HttpOnly; SameSite=Lax${secure()}`);
    audit(req, { userId: Number(user.SystemUserId), name: nameOf(user), provider: provider.id, action: "تسجيل دخول", changes: `الدخول بحساب ${PROVIDER_NAME[provider.id]}`, status: 200 });
    touchLink(store, decision.link!.id);
    return "/";
  }

  /* الربط */
  if (flow.native) {
    /* في ورقة التطبيق: لا يُربط شيءٌ هنا. يُؤكَّد من التطبيق نفسه بالـverifier وبجلسته (link/confirm)،
       فلا يربط أحدٌ هويةَ غيره بحسابه بفتح رابط البدء في متصفح ذلك الغير. */
    const pendingCode = token();
    const expiresAt = Date.now() + APP_HANDOFF_TTL_MS;
    const row: PendingDoc = { id: pendingId(pendingCode), type: "pending", provider: provider.id, subHash: identity.subHash, label: identity.label, userId: Number(flow.userId), sessionHash: String(flow.sessionHash || ""), challenge: flow.native.challenge, expiresAt, expiresAtTtl: new Date(expiresAt) };
    await store.save("identityFlows", row.id, row);
    return appTarget(origin, `code=${pendingCode}`);
  }
  const user = await linkingUser(Number(flow.userId), String(flow.sessionHash || ""), String(getCookies(req)["session_id"] || ""));
  if (!user) return webTarget("session-ended", provider.id);
  const outcome = await commitLink(store, Number(user.SystemUserId), identity);
  auditLink(req, user, provider.id, outcome);
  return webTarget(outcome, provider.id);
}

/** صفحةُ الرجوع: لا تعرض شيئاً، تقرأ «#» وتمحوه من العنوان ثم ترسله (سكربتٌ من الموقع نفسه، بلا سكربتٍ مضمَّن). */
const RETURN_PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>القرار الأكاديمي</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px system-ui,sans-serif}</style></head><body><p>جارٍ إكمال الدخول…</p><script src="/api/auth/identity/return.js"></script></body></html>`;
const DONE_PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="referrer" content="no-referrer"><title>القرار الأكاديمي</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px system-ui,sans-serif;text-align:center;padding:24px}</style></head><body><p>انتهت هذه الخطوة. ارجع إلى تطبيق الجدول على جهازك وأعد المحاولة منه إن لزم.</p></body></html>`;
const RETURN_SCRIPT = `(function(){var h=location.hash.slice(1);history.replaceState(null,"",location.pathname);var p=new URLSearchParams(h);var m=/^\\/api\\/auth\\/identity\\/(google|apple)\\/return$/.exec(location.pathname);if(!m){location.replace("/?idp=failed");return}var b={state:p.get("state")||"",id_token:p.get("id_token")||"",error:p.get("error")||""};fetch("/api/auth/identity/"+m[1]+"/complete",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json()}).then(function(j){location.replace(j&&typeof j.redirect==="string"?j.redirect:"/?idp=failed")}).catch(function(){location.replace("/?idp=failed&provider="+m[1])})})();`;


/* ── المسارات ──────────────────────────────────────────────────────────────────── */
export function registerIdentityLinkRoutes(app: Express, deps: IdentityDeps): void {
  active = { deps, providers: deps.providers ?? providersFromEnv() };
  const limiter = (limit: number) => rateLimit({ windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false, message: { error: identityMessage("too-many"), code: "too-many" } });
  const startLimit = limiter(deps.limits?.start ?? 20), callbackLimit = limiter(deps.limits?.callback ?? 30), confirmLimit = limiter(deps.limits?.confirm ?? 10), readLimit = limiter(deps.limits?.read ?? 60);
  /* بلا جلسة: يجري خارج أيّ صندوق تجربةٍ يحمله كوكي قديمٌ في المتصفح (كالدخول بالبصمة). */
  const outside = (handler: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: (error?: unknown) => void) => {
    void Repository.outsideDemoSandbox(() => handler(req, res)).catch(next);
  };
  const refuse = (res: Response, status: number, outcome: IdentityOutcome, provider?: IdentityProvider | null) => { res.status(status).json({ error: identityMessage(outcome, provider), code: outcome }); };
  /** المزوّدُ المطلوب ومخزنُه وأصلُ العنوان، أو يردّ بالرفض ويرجع null. */
  const context = (req: Request, res: Response): { store: Store; origin: string; provider: ProviderConfig } | null => {
    const requested = req.body?.provider;
    const provider = isIdentityProvider(requested) ? active?.providers[requested] : undefined;
    const store = storeNow();
    if (!store) { refuse(res, 403, "demo"); return null; }
    const origin = identityOriginFor(String(req.get("host") || ""));
    if (!provider || !origin) { refuse(res, 400, "unavailable", isIdentityProvider(requested) ? requested : null); return null; }
    return { store, origin, provider };
  };
  /** تحدّي التطبيق الرسمي (sha256 لـverifier عنده)، أو "" للمتصفح، أو null لتحدٍّ مشوّه. */
  const nativeChallenge = (body: any): string | null => {
    if (body?.native === undefined) return "";
    const challenge = String(body?.native?.challenge || "");
    return TOKEN.test(challenge) ? challenge : null;
  };
  const saveIntent = async (store: Store, fields: Pick<IntentDoc, "kind" | "provider" | "challenge" | "userId" | "sessionHash">) => {
    const expiresAt = Date.now() + APP_HANDOFF_TTL_MS;
    const row: IntentDoc = clean({ id: intentId(fields.challenge), type: "intent" as const, ...fields, expiresAt, expiresAtTtl: new Date(expiresAt) });
    await store.save("identityFlows", row.id, row);
  };

  app.get("/api/auth/identity/providers", readLimit, outside(async (req: Request, res: Response) => {
    noStore(res);
    res.json(enabledProviders(req));
  }));

  app.post("/api/auth/identity/signin/start", startLimit, outside(async (req: Request, res: Response) => {
    noStore(res);
    const ctx = context(req, res);
    if (!ctx) return;
    const challenge = nativeChallenge(req.body);
    if (challenge === null) { refuse(res, 400, "expired"); return; }
    if (challenge) { await saveIntent(ctx.store, { kind: "signin", provider: ctx.provider.id, challenge }); res.json({ native: true }); return; }
    res.json({ url: await startFlow(ctx.store, res, ctx.provider, ctx.origin, { kind: "signin" }) });
  }));

  app.get("/api/auth/identity/:provider/return", callbackLimit, (req: Request, res: Response) => {
    noStore(res);
    if (!isIdentityProvider(String(req.params.provider || ""))) { res.status(404).end(); return; }
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    res.type("html").send(RETURN_PAGE);
  });
  /* نهايةُ ورقة التطبيق: الورقةُ تلتقط العنوانَ قبل أن يُحمَّل. إن فُتح في متصفحٍ عادي فصفحةٌ صامتة لا تعرض الرمز ولا تحمّل شيئاً. */
  app.get(IDENTITY_APP_DONE_PATH, readLimit, (_req: Request, res: Response) => {
    noStore(res);
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    res.type("html").send(DONE_PAGE);
  });
  app.get("/api/auth/identity/return.js", readLimit, (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-cache");
    res.type("application/javascript").send(RETURN_SCRIPT);
  });
  app.post("/api/auth/identity/:provider/complete", callbackLimit, outside(async (req: Request, res: Response) => {
    noStore(res);
    res.json({ redirect: await complete(req, res) });
  }));

  app.get("/api/auth/identity/links", readLimit, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    noStore(res);
    const store = storeNow();
    const providers = enabledProviders(req);
    if (!store) { res.json({ available: false, reason: "demo", providers, links: [] }); return; }
    if (isMemberSession(req)) { res.json({ available: false, reason: "member", providers, links: [] }); return; }
    if (!linkableAccount(req.user)) { res.json({ available: false, reason: "admin", providers, links: [] }); return; }
    const userId = Number(req.user.SystemUserId);
    const state = await readState(store, userId);
    const links = await Promise.all(IDENTITY_PROVIDERS.map(async provider => {
      const entry = state.links[provider];
      if (!entry) return null;
      const link = await store.get<LinkDoc>("identityLinks", entry.key);
      if (!liveEntry(state, provider, link)) return null;
      return { provider, label: entry.label, linkedAt: entry.linkedAt, lastUsedAt: link?.lastUsedAt || null };
    }));
    res.json({ available: Boolean(identityOriginFor(String(req.get("host") || ""))), providers, links: links.filter(Boolean) });
  });

  app.post("/api/auth/identity/link/start", startLimit, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    noStore(res);
    const ctx = context(req, res);
    if (!ctx) return;
    if (isMemberSession(req)) { refuse(res, 403, "member"); return; }
    if (!linkableAccount(req.user)) { refuse(res, 403, "admin", ctx.provider.id); return; }
    const userId = Number(req.user.SystemUserId);
    const sessionId = String(getCookies(req)["session_id"] || "");
    const session = sessionId.startsWith("sess_") ? await Repository.getSession(sessionId) : undefined;
    if (!session || Number(session.userId) !== userId || session.memberId) { refuse(res, 401, "session-ended"); return; }
    const fresh = await Repository.getUserById(userId);
    if (!fresh || fresh.IsDeleted || !fresh.IsActive || fresh.IsLocked) { refuse(res, 401, "session-ended"); return; }
    if ((fresh as any).MustChangePassword) { refuse(res, 403, "password-first", ctx.provider.id); return; }
    if (!linkableAccount(fresh)) { refuse(res, 403, "admin", ctx.provider.id); return; }
    /* جلسةٌ مسروقةٌ لا تزرع باباً دائماً: من لم يدخل للتوّ يكتب كلمة سرّه. */
    if (Date.now() - Number(session.createdAt || 0) > IDENTITY_FRESH_LOGIN_MS) {
      const password = String(req.body?.password ?? "");
      if (!password) { refuse(res, 403, "password-required", ctx.provider.id); return; }
      /* عدّادُ الكلمة الخاطئة في وثيقة حالة الحساب (Firestore)، لا في ذاكرة نسخةٍ واحدة. الفحصُ والحجزُ معاً في
         معاملةٍ واحدة قبل التحقق من الكلمة: المحاولاتُ المتوازية لا تتجاوز الحدَّ لأن كلاً منها يحجز مقعده أولاً. */
      const reserved = await ctx.store.update<StateDoc, "go" | "too-many">("identityState", stateId(userId), current => {
        const base = current ? { ...current, links: current.links || {} } : emptyState(userId);
        const now = Date.now(), last = base.wrongPassword;
        const live = last && now - Number(last.at) < WRONG_ENTRY_WINDOW_MS ? Number(last.count) : 0;
        if (live >= WRONG_ENTRY_TRIES) return { refuse: "too-many" };
        return { next: { ...base, wrongPassword: { count: live + 1, at: now } }, result: "go" };
      });
      if (!reserved.ok || reserved.result !== "go") { refuse(res, 429, "too-many"); return; }
      if (!Repository.verifyPassword(password, fresh.SystemUserPass)) {
        audit(req, { userId, name: nameOf(fresh), provider: ctx.provider.id, action: "ربط حساب — مرفوض", changes: `كلمة سر خاطئة عند ربط حساب ${PROVIDER_NAME[ctx.provider.id]}`, status: 403 });
        refuse(res, 403, "password-wrong");
        return;
      }
      await ctx.store.update<StateDoc, true>("identityState", stateId(userId), current => { if (!current?.wrongPassword) return { refuse: true }; const { wrongPassword: _cleared, ...rest } = current; return { next: rest as StateDoc, result: true }; });
    }
    const challenge = nativeChallenge(req.body);
    if (challenge === null) { refuse(res, 400, "expired"); return; }
    const sessionHash = sha256hex(sessionId);
    if (challenge) { await saveIntent(ctx.store, { kind: "link", provider: ctx.provider.id, challenge, userId, sessionHash }); res.json({ native: true }); return; }
    res.json({ url: await startFlow(ctx.store, res, ctx.provider, ctx.origin, { kind: "link", userId, sessionHash }) });
  });

  /* التطبيق الرسمي: الهويةُ تحقّقت في الورقة، والربطُ يُكمله التطبيقُ الذي بدأه — بالـverifier وبالجلسة نفسها. */
  app.post("/api/auth/identity/link/confirm", confirmLimit, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    noStore(res);
    const store = storeNow();
    if (!store) { refuse(res, 403, "demo"); return; }
    if (isMemberSession(req)) { refuse(res, 403, "member"); return; }
    const code = String(req.body?.code || ""), verifier = String(req.body?.verifier || "");
    if (!TOKEN.test(code) || !VERIFIER.test(verifier)) { refuse(res, 400, "expired"); return; }
    const pending = await takeOnce<PendingDoc>(store, pendingId(code), "pending");
    if (!pending || !sameText(pending.challenge, handoffChallenge(verifier))) { refuse(res, 400, "expired"); return; }
    const user = await linkingUser(pending.userId, pending.sessionHash, String(getCookies(req)["session_id"] || ""));
    if (!user || Number(user.SystemUserId) !== Number(req.user.SystemUserId)) { refuse(res, 401, "session-ended", pending.provider); return; }
    const outcome = await commitLink(store, Number(user.SystemUserId), { provider: pending.provider, subHash: pending.subHash, label: pending.label });
    auditLink(req, user, pending.provider, outcome);
    res.status(outcome === "linked" || outcome === "already-linked" ? 200 : 409).json({ outcome, provider: pending.provider, message: identityMessage(outcome, pending.provider) });
  });

  app.delete("/api/auth/identity/links/:provider", confirmLimit, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    noStore(res);
    const provider = String(req.params.provider || "");
    if (!isIdentityProvider(provider)) { res.status(404).json({ error: "مزوّدٌ غير معروف." }); return; }
    const store = storeNow();
    if (!store) { refuse(res, 403, "demo"); return; }
    if (isMemberSession(req)) { refuse(res, 403, "member"); return; }
    const userId = Number(req.user.SystemUserId);
    const out = await store.update<StateDoc, StateEntry | null>("identityState", stateId(userId), current => {
      const base = current ? { ...current, links: current.links || {} } : emptyState(userId);
      const entry = base.links[provider];
      if (!entry) return { refuse: null };
      const { [provider]: _gone, ...rest } = base.links;
      return { next: { ...base, links: rest }, result: entry };
    });
    if (!out.ok || !out.result) { res.status(404).json({ error: `لا يوجد حساب ${PROVIDER_NAME[provider]} مربوط بحسابك.`, code: "not-linked" }); return; }
    const entry = out.result;
    await store.remove<LinkDoc>("identityLinks", entry.key, row => Number(row.userId) === userId)
      .catch(() => console.error("[identity] cleanup of an unlinked identity failed; it no longer opens the account (its entry is gone)."));
    audit(req, { userId, name: nameOf(req.user), provider, action: "حذف", changes: `إلغاء ربط حساب ${PROVIDER_NAME[provider]}`, status: 200 });
    res.json({ outcome: "unlinked", provider, message: identityMessage("unlinked", provider) });
  });
}

/**
 * يُسقط كلَّ ربطٍ لحساب (تغييرُ كلمة السر أو إعادةُ تعيينها، إيقافٌ، قفلٌ، حذف، تسليمُ كرسي، ضياعُ هاتف، استعادة).
 * كالبصمة: علامةُ الإسقاط تُكتب أولاً وتُفحص عند كل دخول — فإن تعذّرت يُرمى الخطأ ولا يُبتلع (يُغلق البابُ لا يُفتح)،
 * وحذفُ الوثائق بعدها تنظيفٌ يُسجَّل فشلُه ولا يغيّر الحكم. في البيئة التجريبية لا ربطَ أصلاً.
 */
export async function revokeUserIdentityLinks(userId: number): Promise<number> {
  const store = storeNow();
  if (!store || !Number(userId)) return 0;
  const out = await store.update<StateDoc, string[]>("identityState", stateId(Number(userId)), current => {
    const base = current ? { ...current, links: current.links || {} } : emptyState(Number(userId));
    return { next: { ...base, revokedAt: Math.max(Date.now(), Number(base.revokedAt || 0) + 1), links: {} }, result: Object.values(base.links).filter(Boolean).map(entry => entry!.key) };
  });
  if (!out.ok) throw new Error("تعذّر إسقاط ربط حساب أبل أو قوقل");
  for (const key of out.result) {
    try { await store.remove<LinkDoc>("identityLinks", key, row => Number(row.userId) === Number(userId)); }
    catch { console.error("[identity] cleanup of a revoked link failed; it stays invalid by the revocation mark"); }
  }
  return out.result.length;
}

/** عددُ الحسابات المربوطة لصاحبها (للاختبار والعرض)، بالمرشّح نفسه الذي يقرأ به الدخول. */
export async function countUserIdentityLinks(userId: number): Promise<number> {
  const store = storeNow();
  if (!store) return 0;
  const state = await readState(store, Number(userId));
  const rows = await Promise.all(IDENTITY_PROVIDERS.map(async provider => {
    const entry = state.links[provider];
    return entry && liveEntry(state, provider, await store.get<LinkDoc>("identityLinks", entry.key)) ? 1 : 0;
  }));
  return rows.reduce<number>((sum, value) => sum + value, 0);
}

/**
 * ورقةُ التطبيق الرسمي (src/server/appHandoff.ts): إن كان للتحدّي نيّةُ دخولٍ أو ربطٍ سجّلها التطبيق للتوّ،
 * تبدأ الورقةُ تدفّقَ المزوّد بدل طلب جلسة Safari؛ وعند التبديل يُتحقَّق أن الربطَ والحسابَ ما زالا يُدخلان.
 */
export const identityHandoffHooks: HandoffHooks = {
  identityStart: (req, res, challenge) => Repository.outsideDemoSandbox(async () => {
    /* ورقةُ الهوية تطلب ‎via=identity‎ صراحةً؛ وما عداها هو تسليمُ جلسة Safari القديم كما هو. */
    if (req.query.via !== "identity") return false;
    const origin = identityOriginFor(String(req.get("host") || ""));
    const store = storeNow();
    const bounce = (outcome: IdentityOutcome) => { noStore(res); res.redirect(302, appTarget(origin || "", `error=${outcome}`)); return true; };
    if (!active || !store || !origin) return bounce("unavailable");
    const intent = await takeOnce<IntentDoc>(store, intentId(challenge), "intent");
    if (!intent || !sameText(intent.challenge, challenge)) return bounce("expired");
    const provider = active.providers[intent.provider];
    if (!provider) return bounce("unavailable");
    const url = await startFlow(store, res, provider, origin, { kind: intent.kind, userId: intent.userId, sessionHash: intent.sessionHash, native: { challenge } });
    noStore(res);
    res.redirect(302, url);
    return true;
  }),
  identityRedeem: (req, row) => Repository.outsideDemoSandbox(async () => {
    const store = storeNow();
    if (!store || row.via !== "identity" || !isIdentityProvider(row.provider) || !row.linkKey) return false;
    const link = await store.get<LinkDoc>("identityLinks", row.linkKey);
    if (!link || Number(link.userId) !== Number(row.userId)) return false;
    const decision = await resolveSignIn(store, { provider: row.provider, subHash: link.subHash, label: link.label });
    if (decision.outcome !== "signed-in" || Number(decision.user?.SystemUserId) !== Number(row.userId)) return false;
    audit(req, { userId: Number(row.userId), name: nameOf(decision.user), provider: row.provider, action: "تسجيل دخول", changes: `الدخول بحساب ${PROVIDER_NAME[row.provider]} (التطبيق)`, status: 200, path: "/app-handoff/redeem" });
    touchLink(store, link.id);
    return true;
  }),
};
