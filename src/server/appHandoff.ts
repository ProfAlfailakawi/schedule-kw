/**
 * ── تسليمُ الدخول من المتصفح إلى التطبيق الرسمي ───────────────────────────────
 *
 * من دخل ببطاقته في Safari ثم حمّل التطبيق لا يكتب شيئاً: التطبيق يفتح جلسة
 * ASWebAuthenticationSession (تشارك كوكيز Safari) على ‎/app-handoff/start‎، فيعود إليه
 * رمزٌ لمرةٍ واحدة، ثم يبدّله بجلسته الخاصة عبر ‎/app-handoff/redeem‎.
 *
 *   GET /app-handoff/start?challenge=<sha256(verifier) base64url>
 *        بكوكي الجلسة → 302 إلى schedulekw://handoff?code=…  (أو ?error=…)
 *   GET /app-handoff/redeem?code=…&verifier=…
 *        يبدّل الرمزَ بجلسةٍ جديدة في مخزن التطبيق → 302 إلى ‎/‎
 *
 * الأمان: الرمز دقيقتان ويُستهلك مرة، ومربوطٌ بـverifier لا يعرفه إلا التطبيق الذي طلبه
 * (PKCE) فلا ينفع تطبيقاً آخر يلتقط المخطط، ولا تُسلَّم جلسةُ التجربة، ولا من لم يغيّر كلمته الأولى.
 */
import type { Express, Request, Response } from "express";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { rateLimit } from "express-rate-limit";
import { Repository } from "../db/repository";
import { getCookies, SERVER_IDLE_SESSION_MS } from "./core/auth";

export const APP_HANDOFF_SCHEME = "schedulekw";
export const APP_HANDOFF_TTL_MS = 2 * 60 * 1000;

/** رمزُ تسليم. ومع via:"identity" صدر من الدخول بحساب أبل أو قوقل داخل الورقة (src/server/identityLinks.ts) لا من جلسة Safari. */
export type Handoff = { userId: number; memberId?: string; sourceSessionId?: string; challenge: string; expiresAt: number; usedAt?: number; via?: "identity"; provider?: string; linkKey?: string };

/** «حسابٌ واحد» (src/server/identityLinks.ts): تبدأ الورقةُ تدفّقَ أبل أو قوقل إن سجّل التطبيقُ للتحدّي نيّة، ويُتحقَّق من رمزها عند التبديل. */
export type HandoffHooks = {
  identityStart?: (req: Request, res: Response, challenge: string) => Promise<boolean>;
  identityRedeem?: (req: Request, row: Handoff) => Promise<boolean>;
};

const secure = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

export const handoffChallenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

const sameText = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const backToApp = (res: Response, query: string) => { res.setHeader("Cache-Control", "no-store"); res.redirect(302, `${APP_HANDOFF_SCHEME}://handoff?${query}`); };

/** التطبيق الرسمي في App Store: يفتح رابطُ البطاقة والدعوة داخله إن كان مثبّتاً. */
export const APP_STORE_ID = "6834584330";
export const APP_BUNDLE_ID = "com.dralfailakawi.schedule";
export const APP_TEAM_ID = "55V8UB9X3H";

/**
 * ملفُّ ربط الروابط العامة (Universal Links) الذي يقرؤه iOS: لا يصحّ إلا JSON خاماً بلا امتداد
 * وبلا إعادة توجيه. المسارات: بطاقة العضو ‎/k/*‎ ودعوة الرئيس ‎/i/*‎ والدعوة المعبّأة ‎/#invite…‎ فقط،
 * فلا يخطف التطبيقُ بقيةَ صفحات الموقع من Safari.
 */
export function appleAppSiteAssociation() {
  const appID = `${APP_TEAM_ID}.${APP_BUNDLE_ID}`;
  return {
    applinks: {
      details: [{
        appIDs: [appID],
        components: [
          { "/": "/k/*", comment: "member card" },
          { "/": "/i/*", comment: "head invitation" },
          { "/": "/", "#": "invite*", comment: "prefilled invitation" },
        ],
      }],
    },
    webcredentials: { apps: [appID] },
  };
}

/** تطبيق Google Play الرسمي: حزمته وبصمتا SHA-256 لشهادتَي مفتاح الرفع ومفتاح توقيع Google Play (عامتان، ليستا سراً). */
export const ANDROID_PACKAGE = "kw.edu.schedule.app";
export const ANDROID_CERT_SHA256 = [
  "84:B4:B2:04:3A:AC:FD:91:13:64:57:24:1C:DB:7E:3C:CE:38:8C:B4:B8:02:78:12:E0:04:E8:30:6C:33:39:C8", // مفتاح الرفع
  "D6:BF:4E:60:75:A5:6D:54:97:25:6D:C1:7F:0D:01:0E:39:3C:CB:41:CE:39:A8:93:24:E4:C2:AA:C4:A8:9E:CA", // مفتاح توقيع Google Play
];

/**
 * ملفُّ Android App Links (‎/.well-known/assetlinks.json‎): يتحقّق منه Android ليفتح التطبيقُ
 * مسارَي البطاقة ‎/k/*‎ والدعوة ‎/i/*‎ مباشرةً كما تفعل الروابط العامة في iOS (المسارات في AndroidManifest).
 */
export function androidAssetLinks() {
  return [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: ANDROID_CERT_SHA256 },
  }];
}

/** شارةُ تطبيق Safari الذكيّة: في صفحة البطاقة والدعوة، وفي الرئيسية (index.html) وصفحة التعريف (public/landing). تُفحص كلها في tests/app-handoff-audit.ts. */
export const appBannerMeta = `<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}">`;

export function registerAppHandoffRoutes(app: Express, hooks: HandoffHooks = {}): void {
  /* iOS يقرأ ‎/.well-known/‎ أولاً، وأدوات الفحص القديمة تطلب الجذر: الملف نفسه في الموضعين. */
  app.get(["/.well-known/apple-app-site-association", "/apple-app-site-association"], (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("application/json").send(JSON.stringify(appleAppSiteAssociation()));
  });

  app.get("/.well-known/assetlinks.json", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("application/json").send(JSON.stringify(androidAssetLinks()));
  });

  const limiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: "محاولات كثيرة، أعد المحاولة بعد قليل." });

  app.get("/app-handoff/start", limiter, async (req: Request, res: Response) => {
    res.setHeader("Referrer-Policy", "no-referrer");
    const challenge = String(req.query.challenge || "");
    if (!CHALLENGE.test(challenge)) { backToApp(res, "error=bad-request"); return; }
    /* الدخولُ أو الربطُ بحساب أبل أو قوقل من التطبيق: نيّةٌ سجّلها التطبيق لهذا التحدّي للتوّ، فلا تُطلب جلسةُ Safari. */
    if (hooks.identityStart && (await hooks.identityStart(req, res, challenge))) return;
    if (Repository.isDemoRequest()) { backToApp(res, "error=no-session"); return; }
    const sessionId = getCookies(req)["session_id"];
    const session = sessionId?.startsWith("sess_") ? await Repository.getSession(sessionId) : undefined;
    if (!session) { backToApp(res, "error=no-session"); return; }
    /* من لم يغيّر كلمته الأولى يغيّرها في المتصفح أولاً: لا تنتقل جلسةٌ مؤقتة. */
    if (!session.memberId) {
      const user = await Repository.getUserById(session.userId);
      if (!user || user.MustChangePassword) { backToApp(res, "error=password-first"); return; }
    }
    const code = randomBytes(32).toString("base64url");
    const row: Handoff = { userId: session.userId, sourceSessionId: sessionId, ...(session.memberId ? { memberId: session.memberId } : {}), challenge, expiresAt: Date.now() + APP_HANDOFF_TTL_MS };
    await Repository.saveFeatureDoc("appHandoffs", code, row);
    backToApp(res, `code=${code}`);
  });

  app.get("/app-handoff/redeem", limiter, async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    const code = String(req.query.code || ""), verifier = String(req.query.verifier || "");
    if (!CODE.test(code) || !VERIFIER.test(verifier)) { res.redirect(302, "/?handoff=invalid"); return; }
    const out = await Repository.updateFeatureDoc<Handoff, "ok" | "refused">("appHandoffs", code, current => {
      if (!current || current.usedAt || current.expiresAt <= Date.now() || !sameText(current.challenge, handoffChallenge(verifier))) return { refuse: "refused" };
      return { next: { ...current, usedAt: Date.now() }, result: "ok" };
    });
    if (!out.ok) { res.redirect(302, "/?handoff=expired"); return; }
    const row = out.next;
    /* أُلغيت الجلسة الأصلية (إعادة تعيين، خروج، حذف) بعد إصدار الرمز ← لا جلسة جديدة منه. */
    const stillValid = row.via === "identity"
      ? Boolean(hooks.identityRedeem && (await hooks.identityRedeem(req, row)))
      : Boolean(row.sourceSessionId && (await Repository.getSession(row.sourceSessionId)));
    if (!stillValid) { res.redirect(302, "/?handoff=expired"); return; }
    const sessionId = `sess_${randomBytes(32).toString("hex")}`;
    await Repository.createSession(sessionId, row.userId, SERVER_IDLE_SESSION_MS, row.memberId ? { memberId: row.memberId } : {});
    res.setHeader("Set-Cookie", `session_id=${sessionId}; Path=/; HttpOnly; SameSite=Lax${secure()}`);
    res.redirect(302, "/");
  });
}
