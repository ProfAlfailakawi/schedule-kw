/**
 * ── «حسابٌ واحد»: ربطُ حساب أبل أو قوقل والدخولُ به، من الخادم إلى الجلسة ─────────────
 *
 * مزوّدٌ وهميّ يُكتب هنا (مفتاحُ RS256 من crypto، ومفاتيحُه المعلنة على خادمٍ محلّي، ورموزُ هويةٍ موقَّعة)
 * يمرّ بالمسارات الحقيقية في src/server/identityLinks.ts وsrc/server/appHandoff.ts على خادمٍ صغير:
 *  A  هويةٌ غيرُ مربوطة: رسالةٌ واضحة، لا جلسة، ولا حسابٌ يُنشأ
 *  B  الربطُ يطلب جلسةً طازجة (أو كلمةَ السر)، ثم الدخولُ بالهوية يفتح جلسةَ الحساب نفسه
 *  C  رمزٌ مزوَّر: توقيعٌ آخر، مستلمٌ آخر، مُصدِرٌ آخر، منتهٍ، nonce آخر، alg=none / HS256، azp آخر
 *  D  الحالةُ لمرةٍ واحدة، ومربوطةٌ بالمتصفح الذي بدأ
 *  E  هويةٌ مربوطةٌ بحسابٍ لا تُربط بآخر، وللحساب هويةٌ واحدةٌ لكل مزوّد
 *  F  حسابٌ موقوفٌ أو مقفل أو محذوف، ومن عليه تغييرُ كلمته: لا جلسة
 *  G  الإلغاءُ بالتأكيد يعمل ويُسجَّل، وإسقاطُ الربط (تغييرُ كلمة السر…) يُبطل الدخول
 *  H  التطبيق الرسمي: الدخولُ في الورقة ثم التبديل، والربطُ يؤكَّد بالـverifier وبالجلسة نفسها وحدهما
 *  I  حدُّ المعدّل، وعضوُ الفريق، والعنوانُ خارج القائمة، والمزوّدُ غيرُ المضبوط
 *  J  تدقيقُ المصدر: كلُّ موضعٍ يُسقط البصمةَ لصاحب الحساب يُسقط الربطَ معها، ولا سرَّ عميلٍ ولا رمزَ يُحفظ
 *  K  رفضٌ افتراضي بالدور: كلُّ دورٍ في قائمة السماح يربط ويدخل؛ والمديرُ والجذرُ والمستخدمُ المتقدّم والدورُ المجهول
 *     مرفوضون في المواضع الأربعة (القائمة، بدءُ الربط، إكمالُه في المتصفح والتطبيق، الدخولُ في المتصفح والتطبيق)،
 *     وربطٌ قائمٌ لحسابٍ رُقّي لا يفتحه، والترقيةُ تُسقطه فلا يعود بخفض الدور
 */
import "./fixtures/identity-root-admin-env";
import fs from "node:fs";
import http from "node:http";
import express from "express";
import type { AddressInfo } from "node:net";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { SignJWT, exportJWK, importJWK } from "jose";
import { Repository } from "../src/db/repository";
import { countUserIdentityLinks, identityHandoffHooks, identityOriginFor, LINKABLE_ROLES, linkableAccount, providersFromEnv, registerIdentityLinkRoutes, revokeUserIdentityLinks, type ProviderSet } from "../src/server/identityLinks";
import { ROOT_ADMIN_USER_ID } from "../src/server/core/auth";
import { ACADEMIC_ROLES } from "../src/utils/academicRoles";
import { registerAppHandoffRoutes } from "../src/server/appHandoff";
import { getCookies } from "../src/server/core/auth";
import { roleWriteDecision } from "../src/server/roleGuard";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); }
};

/* ── مزوّدٌ وهميّ: مفتاحٌ ومفاتيحُ معلنة على خادمٍ محلّي ─────────────────────────── */
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KID = "test-key";
let jwksServer: http.Server;
async function startJwks(): Promise<string> {
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: KID, alg: "RS256", use: "sig" };
  jwksServer = http.createServer((_req, res) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ keys: [jwk] })); });
  await new Promise<void>(resolve => jwksServer.listen(0, resolve));
  return `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}/keys`;
}
const GOOGLE_ID = "123456789-testclient.apps.googleusercontent.com";
const APPLE_ID = "com.example.schedule.signin";

type Claims = Record<string, unknown>;
async function idToken(claims: Claims, opts: { key?: any; alg?: string; kid?: string } = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const body = { iss: "https://accounts.google.com", aud: GOOGLE_ID, iat: now, exp: now + 300, ...claims };
  if (opts.alg === "none") {
    const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    return `${enc({ alg: "none", typ: "JWT" })}.${enc(body)}.`;
  }
  if (opts.alg === "HS256") return new SignJWT(body).setProtectedHeader({ alg: "HS256", kid: KID }).sign(new TextEncoder().encode("a-shared-secret-of-sufficient-length-123"));
  return new SignJWT(body).setProtectedHeader({ alg: "RS256", kid: opts.kid ?? KID }).sign(opts.key ?? pair.privateKey);
}

/* ── حساباتٌ في الذاكرة ─────────────────────────────────────────────────────────── */
const PASSWORD = "Correct-horse-9";
const users: Record<number, any> = {};
const addUser = (id: number, extra: Record<string, unknown> = {}) => {
  users[id] = { SystemUserId: id, SystemUserLogin: `user${id}`, Name: `مستخدم ${id}`, SystemUserPass: Repository.hashPassword(PASSWORD), IsActive: true, IsLocked: false, IsDeleted: false, MustChangePassword: false, IsAdminUser: false, Role: "standard", ...extra };
};
(Repository as any).getUserById = async (id: number) => users[id];
const created: unknown[] = [];
(Repository as any).createUser = async (row: unknown) => { created.push(row); throw new Error("no account may be created by a linked sign-in"); };
const audits: any[] = [];
(Repository as any).createAuditLog = async (entry: any) => { audits.push(entry); return entry; };
const lastAudit = () => audits[audits.length - 1];

function boot(providers: ProviderSet, limits: Record<string, number> = { start: 1000, callback: 1000, confirm: 1000, read: 1000 }) {
  const app = express();
  app.use(express.json());
  app.use(async (req: any, _res, next) => {
    const sessionId = getCookies(req)["session_id"];
    const session = sessionId ? await Repository.getSession(sessionId) : undefined;
    if (session) req.user = { ...users[session.userId], ...(session.memberId ? { SeatActor: { kind: "member", memberId: session.memberId } } : {}) };
    next();
  });
  registerIdentityLinkRoutes(app, {
    providers, limits,
    openSession: async user => { const id = `sess_${randomBytes(32).toString("hex")}`; await Repository.createSession(id, user.SystemUserId, 600_000); return id; },
  });
  registerAppHandoffRoutes(app, identityHandoffHooks);
  const server = app.listen(0);
  const origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  return { server, origin };
}

/** متصفحٌ بكوكيزه. */
function browser(origin: string) {
  const jar = new Map<string, string>();
  const call = async (method: string, path: string, body?: unknown) => {
    const header = [...jar].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(origin + path, { method, redirect: "manual", headers: { "content-type": "application/json", ...(header ? { cookie: header } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const line of res.headers.getSetCookie()) { const [p] = line.split(";"); const at = p.indexOf("="); jar.set(p.slice(0, at), p.slice(at + 1)); }
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text, location: res.headers.get("location") || "", setCookie: res.headers.getSetCookie() };
  };
  const signIn = async (userId: number, age = 0, memberId = "") => {
    const id = `sess_${randomBytes(32).toString("hex")}`;
    await Repository.createSession(id, userId, 600_000, memberId ? { memberId } : {});
    if (age) { const s = await Repository.getSession(id); if (s) s.createdAt = Date.now() - age; }
    jar.set("session_id", id);
    return id;
  };
  return { jar, call, signIn };
}
const paramsOf = (url: string) => new URL(url).searchParams;
const verifier = () => randomBytes(32).toString("base64url");
const challengeOf = (v: string) => createHash("sha256").update(v).digest("base64url");

async function main() {
  const jwksUrl = await startJwks();
  const providers: ProviderSet = {
    google: { id: "google", clientId: GOOGLE_ID, authorizeUrl: "https://idp.test/authorize", jwksUrl, issuers: ["https://accounts.google.com", "accounts.google.com"], responseType: "id_token", scope: "openid email", extraParams: { response_mode: "fragment", prompt: "select_account" } },
    apple: { id: "apple", clientId: APPLE_ID, authorizeUrl: "https://idp.test/apple", jwksUrl, issuers: ["https://appleid.apple.com"], responseType: "code id_token", scope: "", extraParams: { response_mode: "fragment" } },
  };
  const { server, origin } = boot(providers);
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) addUser(id);

  /** يبدأ تدفّقاً ويرجع state وnonce من رابط المزوّد. */
  const begin = async (b: ReturnType<typeof browser>, kind: "signin" | "link", provider: "google" | "apple" = "google", extra: Record<string, unknown> = {}) => {
    const res = await b.call("POST", `/api/auth/identity/${kind}/start`, { provider, ...extra });
    const url = res.json?.url ? paramsOf(res.json.url) : null;
    return { res, url, state: url?.get("state") || "", nonce: url?.get("nonce") || "" };
  };
  const finish = (b: ReturnType<typeof browser>, provider: string, body: Record<string, unknown>) => b.call("POST", `/api/auth/identity/${provider}/complete`, body);
  const googleToken = (sub: string, nonce: string, extra: Claims = {}, opts = {}) => idToken({ sub, nonce, email: "teacher.one@example.com", email_verified: true, ...extra }, opts);

  /* A ── هويةٌ غيرُ مربوطة */
  {
    const b = browser(origin);
    const providersRes = await b.call("GET", "/api/auth/identity/providers");
    check(providersRes.json?.google === true && providersRes.json?.apple === true, "A المزوّدان مضبوطان يظهران في صفحة الدخول", providersRes.json);
    const { res, url, state, nonce } = await begin(b, "signin");
    check(res.status === 200 && !!url, "A البدءُ يعطي رابطَ المزوّد", res.json);
    check(url?.get("response_type") === "id_token" && url?.get("response_mode") === "fragment" && url?.get("client_id") === GOOGLE_ID && /^[A-Za-z0-9_-]{43}$/.test(state) && /^[A-Za-z0-9_-]{43}$/.test(nonce), "A رمزُ هويةٍ في «#»، وstate وnonce عشوائيان", url?.toString());
    check(url?.get("redirect_uri") === `${origin}/api/auth/identity/google/return` && !url?.has("client_secret"), "A رابطُ الرجوع حرفيٌّ من القائمة، ولا سرَّ عميل");
    check(res.setCookie.some(c => /^idp_bind=[A-Za-z0-9_-]{43}; Path=\/api\/auth\/identity; HttpOnly; SameSite=Lax/.test(c)), "A كوكي الربط بالمتصفح HttpOnly وSameSite=Lax ومسارُه ضيّق", res.setCookie);
    const out = await finish(b, "google", { state, id_token: await googleToken("g-unlinked", nonce) });
    check(out.json?.redirect === "/?idp=not-linked&provider=google", "A غيرُ المربوط ← رسالة «غير مربوط»", out.json);
    check(!out.setCookie.some(c => c.startsWith("session_id=")) && created.length === 0, "A لا جلسةَ ولا حسابٌ يُنشأ");
    check(lastAudit()?.action === "محاولة دخول مرفوضة" && lastAudit()?.SystemUserId === 0 && !JSON.stringify(lastAudit()).includes("g-unlinked"), "A المحاولةُ في السجلّ بلا معرّف الهوية", lastAudit());
    const page = await b.call("GET", "/api/auth/identity/google/return");
    check(page.status === 200 && /<script src="\/api\/auth\/identity\/return\.js"><\/script>/.test(page.text) && !/<script>/.test(page.text), "A صفحةُ الرجوع بلا سكربتٍ مضمَّن");
  }

  /* B ── الربطُ بجلسةٍ طازجة أو بكلمة السر، ثم الدخول */
  const owner = browser(origin);
  {
    await owner.signIn(1, 11 * 60_000);
    const stale = await begin(owner, "link");
    check(stale.res.status === 403 && stale.res.json?.code === "password-required", "B جلسةٌ قديمة ← تُطلب كلمةُ السر", stale.res.json);
    const wrong = await begin(owner, "link", "google", { password: "nope-nope-1" });
    check(wrong.res.status === 403 && wrong.res.json?.code === "password-wrong" && lastAudit()?.changes?.includes("كلمة سر خاطئة"), "B كلمةٌ خاطئة تُرفض وتُسجَّل", wrong.res.json);
    const counted = await Repository.getFeatureDoc<any>("identityState", "u1");
    check(counted?.wrongPassword?.count === 1, "B عدّادُ الكلمة الخاطئة في وثيقة حالة الحساب لا في ذاكرة النسخة", counted);
    for (let i = 0; i < 4; i++) await begin(owner, "link", "google", { password: "nope-nope-1" });
    const locked = await begin(owner, "link", "google", { password: PASSWORD });
    check(locked.res.status === 429, "B بعد خمس كلماتٍ خاطئة في الدقيقة تُردّ حتى الصحيحة", locked.res.json);
    await Repository.saveFeatureDoc("identityState", "u1", { ...(await Repository.getFeatureDoc<any>("identityState", "u1")), wrongPassword: { count: 5, at: Date.now() - 61_000 } });
    const ok = await begin(owner, "link", "google", { password: PASSWORD });
    check(ok.res.status === 200 && !!ok.state, "B بكلمة السر الصحيحة يبدأ الربط");
    check(!(await Repository.getFeatureDoc<any>("identityState", "u1"))?.wrongPassword, "B الكلمةُ الصحيحة تمسح العدّاد");
    /* محاولاتٌ متوازية: الفحصُ والحجزُ في معاملةٍ واحدة قبل التحقق، فلا تتجاوز خمسٌ في الدقيقة ولو تزامنت. */
    addUser(9);
    const racer = browser(origin);
    await racer.signIn(9, 11 * 60_000);
    /* قراءةُ Firestore رحلةُ شبكة: نؤخّر القراءةَ هنا لتتداخل الطلبات كما تتداخل في الإنتاج. */
    const realGet = Repository.getFeatureDoc;
    (Repository as any).getFeatureDoc = async (...args: any[]) => { const row = await (realGet as any)(...args); await new Promise(r => setTimeout(r, 25)); return row; };
    const burst = await Promise.all(Array.from({ length: 12 }, () => begin(racer, "link", "google", { password: "nope-nope-1" })));
    (Repository as any).getFeatureDoc = realGet;
    const judged = burst.filter(r => r.res.json?.code === "password-wrong").length, held = burst.filter(r => r.res.status === 429).length;
    check(judged === 5 && held === 7, "B اثنتا عشرة محاولةً متوازية: خمسٌ تُفحص والباقي يُردّ 429", { judged, held });
    check((await Repository.getFeatureDoc<any>("identityState", "u9"))?.wrongPassword?.count === 5, "B العدّادُ لا يتجاوز الحدّ تحت التزامن");
    const afterBurst = await begin(racer, "link", "google", { password: PASSWORD });
    check(afterBurst.res.status === 429, "B بعد الدفعة المتوازية تُردّ حتى الصحيحة", afterBurst.res.json);
    const linked = await finish(owner, "google", { state: ok.state, id_token: await googleToken("g-owner", ok.nonce) });
    check(linked.json?.redirect === "/?idp=linked&provider=google", "B رُبط حسابُ قوقل", linked.json);
    check(lastAudit()?.action === "ربط حساب" && lastAudit()?.SystemUserId === 1 && lastAudit()?.changes === "ربط حساب قوقل", "B الربطُ سطرٌ في السجلّ", lastAudit());
    const list = await owner.call("GET", "/api/auth/identity/links");
    check(list.json?.links?.length === 1 && list.json.links[0].label === "te•••@example.com" && !JSON.stringify(list.json).includes("g-owner"), "B القائمةُ تعرض بريداً مختصراً لا المعرّف", list.json);

    const fresh = browser(origin);
    await fresh.signIn(2);
    const freshStart = await begin(fresh, "link", "apple");
    check(freshStart.res.status === 200 && paramsOf(freshStart.res.json.url).get("response_type") === "code id_token" && !paramsOf(freshStart.res.json.url).has("scope"), "B جلسةٌ طازجة تربط بلا كلمة سر؛ أبل بلا نطاقات");
    const appleLinked = await finish(fresh, "apple", { state: freshStart.state, id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: freshStart.nonce }) });
    check(appleLinked.json?.redirect === "/?idp=linked&provider=apple", "B رُبط حسابُ أبل", appleLinked.json);

    const visitor = browser(origin);
    const s = await begin(visitor, "signin");
    const entered = await finish(visitor, "google", { state: s.state, id_token: await googleToken("g-owner", s.nonce) });
    const cookie = entered.setCookie.find(c => c.startsWith("session_id=sess_")) || "";
    check(entered.json?.redirect === "/" && /HttpOnly; SameSite=Lax/.test(cookie), "B الدخولُ بالهوية المربوطة يفتح جلسة", entered.json);
    const session = await Repository.getSession(cookie.split(";")[0].split("=")[1]);
    check(Number(session?.userId) === 1 && !session?.memberId, "B الجلسةُ لصاحب الحساب نفسه");
    check(lastAudit()?.action === "تسجيل دخول" && lastAudit()?.changes === "الدخول بحساب قوقل", "B الدخولُ سطرٌ في السجلّ", lastAudit());
  }

  /* C ── رموزٌ مزوّرة */
  {
    const forged: Array<[string, (nonce: string) => Promise<string>]> = [
      ["توقيعٌ بمفتاحٍ آخر", n => googleToken("g-owner", n, {}, { key: stranger.privateKey })],
      ["مستلمٌ آخر", n => googleToken("g-owner", n, { aud: "999999-other.apps.googleusercontent.com" })],
      ["مُصدِرٌ آخر", n => googleToken("g-owner", n, { iss: "https://evil.example" })],
      ["منتهي الصلاحية", n => googleToken("g-owner", n, { iat: Math.floor(Date.now() / 1000) - 7200, exp: Math.floor(Date.now() / 1000) - 3600 })],
      ["nonce آخر", () => googleToken("g-owner", "x".repeat(43))],
      ["alg=none", n => idToken({ sub: "g-owner", nonce: n }, { alg: "none" })],
      ["HS256 (خلطُ الخوارزمية)", n => idToken({ sub: "g-owner", nonce: n }, { alg: "HS256" })],
      ["azp عميلٌ آخر", n => googleToken("g-owner", n, { aud: [GOOGLE_ID, "other"], azp: "other" })],
      ["رمزُ أبل لعميل قوقل", n => idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "g-owner", nonce: n })],
    ];
    for (const [label, make] of forged) {
      const b = browser(origin);
      const s = await begin(b, "signin");
      const out = await finish(b, "google", { state: s.state, id_token: await make(s.nonce) });
      check(out.json?.redirect === "/?idp=failed&provider=google" && !out.setCookie.some(c => c.startsWith("session_id=")), `C ${label} ← يُرفض بلا جلسة`, out.json);
    }
  }

  /* D ── لمرةٍ واحدة، ومن المتصفح الذي بدأ */
  {
    const b = browser(origin);
    const s = await begin(b, "signin");
    const token = await googleToken("g-owner", s.nonce);
    const first = await finish(b, "google", { state: s.state, id_token: token });
    const again = await finish(b, "google", { state: s.state, id_token: token });
    check(first.json?.redirect === "/" && again.json?.redirect === "/?idp=expired&provider=google", "D إعادةُ الحالة نفسها تُرفض", again.json);
    const starter = browser(origin), other = browser(origin);
    const s2 = await begin(starter, "signin");
    const hijack = await finish(other, "google", { state: s2.state, id_token: await googleToken("g-owner", s2.nonce) });
    check(hijack.json?.redirect === "/?idp=expired&provider=google" && !hijack.setCookie.some(c => c.startsWith("session_id=")), "D متصفحٌ آخر لا يُكمل تدفّقاً لم يبدأه", hijack.json);
    const attacker = browser(origin); await attacker.signIn(3);
    const victim = browser(origin); await victim.signIn(4);
    const plant = await begin(attacker, "link");
    const planted = await finish(victim, "google", { state: plant.state, id_token: await googleToken("g-victim", plant.nonce) });
    check(planted.json?.redirect === "/?idp=expired&provider=google" && (await countUserIdentityLinks(3)) === 0, "D لا يُزرع ربطُ هويةِ غيرك في حسابك برابطٍ مدسوس", planted.json);
    const cancelled = browser(origin); const s3 = await begin(cancelled, "signin");
    const c = await finish(cancelled, "google", { state: s3.state, error: "access_denied" });
    check(c.json?.redirect === "/?idp=cancelled&provider=google", "D الإلغاءُ عند المزوّد يعود بلا تغيير");
  }

  /* E ── هويةٌ لحسابٍ واحد، وحسابٌ بهويةٍ واحدةٍ لكل مزوّد */
  {
    const b = browser(origin); await b.signIn(5);
    const s = await begin(b, "link");
    const taken = await finish(b, "google", { state: s.state, id_token: await googleToken("g-owner", s.nonce) });
    check(taken.json?.redirect === "/?idp=linked-elsewhere&provider=google" && (await countUserIdentityLinks(5)) === 0 && (await countUserIdentityLinks(1)) === 1, "E هويةٌ مربوطةٌ بحسابٍ آخر لا تُربط", taken.json);
    check(lastAudit()?.status === 409 && lastAudit()?.SystemUserId === 5, "E الرفضُ في السجلّ (تعارض)", lastAudit());
    const s2 = await begin(owner, "link", "google", { password: PASSWORD });
    const second = await finish(owner, "google", { state: s2.state, id_token: await googleToken("g-owner-second", s2.nonce) });
    check(second.json?.redirect === "/?idp=provider-taken&provider=google", "E حسابُ قوقل ثانٍ لنفس الحساب يُرفض", second.json);
    const lookup = browser(origin); const s3 = await begin(lookup, "signin");
    const stray = await finish(lookup, "google", { state: s3.state, id_token: await googleToken("g-owner-second", s3.nonce) });
    check(stray.json?.redirect === "/?idp=not-linked&provider=google", "E الرفضُ لا يترك ربطاً نصفياً");
  }

  /* F ── حالةُ الحساب */
  {
    const link = async (userId: number, sub: string) => { const b = browser(origin); await b.signIn(userId); const s = await begin(b, "link"); await finish(b, "google", { state: s.state, id_token: await googleToken(sub, s.nonce) }); };
    await link(6, "g-six");
    const tryEnter = async (sub: string) => { const b = browser(origin); const s = await begin(b, "signin"); return finish(b, "google", { state: s.state, id_token: await googleToken(sub, s.nonce) }); };
    for (const [field, value, expected] of [["IsActive", false, "inactive"], ["IsLocked", true, "locked"], ["MustChangePassword", true, "password-first"], ["IsDeleted", true, "not-linked"]] as const) {
      users[6] = { ...users[6], IsActive: true, IsLocked: false, MustChangePassword: false, IsDeleted: false, [field]: value };
      const out = await tryEnter("g-six");
      check(out.json?.redirect === `/?idp=${expected}&provider=google` && !out.setCookie.some(c => c.startsWith("session_id=")), `F ${field} ← ${expected} بلا جلسة`, out.json);
    }
    addUser(6);
  }

  /* G ── الإلغاءُ والإسقاط */
  {
    const del = await owner.call("DELETE", "/api/auth/identity/links/google");
    check(del.status === 200 && del.json?.outcome === "unlinked" && lastAudit()?.changes === "إلغاء ربط حساب قوقل", "G إلغاءُ الربط يعمل ويُسجَّل", del.json);
    const again = await owner.call("DELETE", "/api/auth/identity/links/google");
    check(again.status === 404, "G لا ربطَ يُلغى مرتين");
    const b = browser(origin); const s = await begin(b, "signin");
    const out = await finish(b, "google", { state: s.state, id_token: await googleToken("g-owner", s.nonce) });
    check(out.json?.redirect === "/?idp=not-linked&provider=google", "G بعد الإلغاء لا تُدخل الهوية");
    const outsider = browser(origin); await outsider.signIn(7);
    const notMine = await outsider.call("DELETE", "/api/auth/identity/links/apple");
    check(notMine.status === 404 && (await countUserIdentityLinks(2)) === 1, "G لا يُلغي أحدٌ ربطَ غيره");
    const dropped = await revokeUserIdentityLinks(2);
    const a = browser(origin); const s2 = await begin(a, "signin", "apple");
    const blocked = await finish(a, "apple", { state: s2.state, id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: s2.nonce }) });
    check(dropped === 1 && blocked.json?.redirect === "/?idp=not-linked&provider=apple", "G الإسقاطُ (تغييرُ كلمة السر…) يُبطل الدخول", blocked.json);
    const relink = browser(origin); await relink.signIn(5);
    const s3 = await begin(relink, "link", "apple");
    const moved = await finish(relink, "apple", { state: s3.state, id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: s3.nonce }) });
    check(moved.json?.redirect === "/?idp=linked&provider=apple", "G هويةٌ أسقطها حسابُها تُربط من جديد بيد صاحبها");
    await revokeUserIdentityLinks(5);
  }

  /* G2 ── وثيقةُ ربطٍ لهذا الحساب بقيت بعد إسقاطه (تعذّر تنظيفُها): يُعاد ربطُها، لا تُرفض للأبد */
  {
    const b = browser(origin); await b.signIn(3);
    const s1 = await begin(b, "link");
    await finish(b, "google", { state: s1.state, id_token: await googleToken("g-three", s1.nonce) });
    const key = `google.${createHash("sha256").update("google|g-three").digest("hex")}`;
    const leftover = await Repository.getFeatureDoc<any>("identityLinks", key);
    await revokeUserIdentityLinks(3);
    await Repository.saveFeatureDoc("identityLinks", key, leftover);
    const s2 = await begin(b, "link");
    const again = await finish(b, "google", { state: s2.state, id_token: await googleToken("g-three", s2.nonce) });
    const rewritten = await Repository.getFeatureDoc<any>("identityLinks", key);
    check(again.json?.redirect === "/?idp=linked&provider=google" && Number(rewritten?.linkedAtMs) > Number(leftover?.linkedAtMs) && (await countUserIdentityLinks(3)) === 1, "G2 الوثيقةُ الساقطة تُكتب بوقتٍ جديد ويعمل الربط", again.json);
    await revokeUserIdentityLinks(3);
  }

  /* H ── التطبيق الرسمي */
  {
    const app = browser(origin);
    const v = verifier(), challenge = challengeOf(v);
    const intent = await app.call("POST", "/api/auth/identity/signin/start", { provider: "apple", native: { challenge } });
    check(intent.json?.native === true && !intent.json?.url, "H التطبيق يسجّل نيّةَ الدخول لتحدّيه");
    const relink = browser(origin); await relink.signIn(2);
    const rs = await begin(relink, "link", "apple");
    await finish(relink, "apple", { state: rs.state, id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: rs.nonce }) });
    const sheet = browser(origin);
    const start = await sheet.call("GET", `/app-handoff/start?challenge=${challenge}&via=identity`);
    const authorize = start.location ? paramsOf(start.location) : null;
    check(start.status === 302 && start.location.startsWith("https://idp.test/apple") && !!authorize?.get("state"), "H الورقةُ تبدأ تدفّقَ المزوّد بلا جلسة Safari", start.location);
    const done = await finish(sheet, "apple", { state: authorize!.get("state"), id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: authorize!.get("nonce") }) });
    const code = new RegExp(`^${origin}/app-handoff/done#code=([A-Za-z0-9_-]{43})$`).exec(done.json?.redirect || "")?.[1] || "";
    check(!!code && !done.setCookie.some(c => c.startsWith("session_id=")), "H الورقةُ تعود إلى عنوان https في نطاقنا (لا schedulekw://) برمزٍ لا بجلسة", done.json);
    const thief = await browser(origin).call("GET", `/app-handoff/redeem?code=${code}&verifier=${verifier()}`);
    check(thief.location === "/?handoff=expired", "H رمزٌ بلا الـverifier الصحيح لا يُبدَّل");
    const redeem = await app.call("GET", `/app-handoff/redeem?code=${code}&verifier=${v}`);
    const appCookie = redeem.setCookie.find(c => c.startsWith("session_id=sess_")) || "";
    check(redeem.location === "/" && !!appCookie && lastAudit()?.changes === "الدخول بحساب أبل (التطبيق)", "H التطبيق يبدّل الرمزَ بجلسته", redeem);
    const replay = await app.call("GET", `/app-handoff/redeem?code=${code}&verifier=${v}`);
    check(replay.location === "/?handoff=expired", "H الرمزُ لمرةٍ واحدة");
    const noIntent = await browser(origin).call("GET", `/app-handoff/start?challenge=${challengeOf(verifier())}`);
    check(noIntent.location === "schedulekw://handoff?error=no-session", "H بلا نيّة: التسليمُ القديم كما هو");
    /* نيّةٌ سجّلها مهاجمٌ بتحدّيه، وفتحتها الضحيةُ في Safari بلا ‎via=identity‎: التسليمُ القديم (جلسةُ Safari) لا تدفّقُ الهوية. */
    const av = verifier(), ac = challengeOf(av);
    await browser(origin).call("POST", "/api/auth/identity/signin/start", { provider: "apple", native: { challenge: ac } });
    const lured = await browser(origin).call("GET", `/app-handoff/start?challenge=${ac}`);
    check(lured.location === "schedulekw://handoff?error=no-session", "H رابطُ البدء بلا via=identity لا يبدأ تدفّقَ الهوية", lured.location);
    /* ولو فتحته بـ‎via=identity‎ فالنتيجةُ إلى https في نطاقنا: يبقى الرمزُ في متصفحها لا يصل إلى تطبيقٍ يدّعي مخططاً. */
    await browser(origin).call("POST", "/api/auth/identity/signin/start", { provider: "apple", native: { challenge: ac } });
    const victim = browser(origin);
    const vstart = await victim.call("GET", `/app-handoff/start?challenge=${ac}&via=identity`);
    const va = paramsOf(vstart.location);
    const vdone = await finish(victim, "apple", { state: va.get("state"), id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-user2", nonce: va.get("nonce") }) });
    check(String(vdone.json?.redirect || "").startsWith(`${origin}/app-handoff/done#`) && !String(vdone.json?.redirect).startsWith("schedulekw:"), "H لا رمزَ هويةٍ إلى schedulekw:// أبداً", vdone.json);
    const donePage = await victim.call("GET", `/app-handoff/done?code=${"q".repeat(43)}`);
    check(donePage.status === 200 && !donePage.text.includes("q".repeat(43)) && !/<script/.test(donePage.text), "H صفحةُ النهاية في متصفحٍ عادي لا تعرض الرمز ولا تشغّل شيئاً");
    const stale = await browser(origin).call("GET", `/app-handoff/start?challenge=${challengeOf(verifier())}&via=identity`);
    check(stale.location === `${origin}/app-handoff/done#error=expired`, "H ورقةُ هويةٍ بلا نيّة: انتهت المهلة إلى https لا إلى المخطط", stale.location);
    const anyDone = [done.json?.redirect, vdone.json?.redirect, stale.location].map(String);
    check(anyDone.every(u => { const parsed = new URL(u); return parsed.search === "" && /^#(code|error)=/.test(parsed.hash); }), "H النتيجةُ في «#» لا في الاستعلام: الرمزُ لا يصل خادماً ولا سجلَّ وصول", anyDone);

    /* الربطُ في الورقة يؤكَّد من التطبيق نفسه وحده */
    const holder = browser(origin); await holder.signIn(8);
    const lv = verifier(), lc = challengeOf(lv);
    await holder.call("POST", "/api/auth/identity/link/start", { provider: "google", native: { challenge: lc } });
    const victimSheet = browser(origin);
    const ls = await victimSheet.call("GET", `/app-handoff/start?challenge=${lc}&via=identity`);
    const la = paramsOf(ls.location);
    const pending = await finish(victimSheet, "google", { state: la.get("state"), id_token: await googleToken("g-holder8", la.get("nonce")!) });
    const pcode = /\/app-handoff\/done#code=([A-Za-z0-9_-]{43})$/.exec(pending.json?.redirect || "")?.[1] || "";
    check(!!pcode && (await countUserIdentityLinks(8)) === 0, "H الورقةُ لا تربط بنفسها", pending.json);
    const otherSession = browser(origin); await otherSession.signIn(8);
    const wrongSession = await otherSession.call("POST", "/api/auth/identity/link/confirm", { code: pcode, verifier: lv });
    check(wrongSession.status === 401 && (await countUserIdentityLinks(8)) === 0, "H جلسةٌ غيرُ التي بدأت لا تؤكّد الربط", wrongSession.json);
    const fresh = browser(origin); await fresh.signIn(8);
    const fv = verifier(), fc = challengeOf(fv);
    await fresh.call("POST", "/api/auth/identity/link/start", { provider: "google", native: { challenge: fc } });
    const fsheet = browser(origin);
    const fs1 = await fsheet.call("GET", `/app-handoff/start?challenge=${fc}&via=identity`);
    const fa = paramsOf(fs1.location);
    const fp = await finish(fsheet, "google", { state: fa.get("state"), id_token: await googleToken("g-holder8", fa.get("nonce")!) });
    const fcode = /code=([A-Za-z0-9_-]{43})$/.exec(fp.json?.redirect || "")?.[1] || "";
    const badVerifier = await fresh.call("POST", "/api/auth/identity/link/confirm", { code: fcode, verifier: verifier() });
    check(badVerifier.status === 400 && (await countUserIdentityLinks(8)) === 0, "H verifier خاطئ لا يؤكّد، ويُستهلك الرمز");
    const fv2 = verifier(), fc2 = challengeOf(fv2);
    await fresh.call("POST", "/api/auth/identity/link/start", { provider: "google", native: { challenge: fc2 } });
    const fsheet2 = browser(origin);
    const fa2 = paramsOf((await fsheet2.call("GET", `/app-handoff/start?challenge=${fc2}&via=identity`)).location);
    const fp2 = await finish(fsheet2, "google", { state: fa2.get("state"), id_token: await googleToken("g-holder8", fa2.get("nonce")!) });
    const fcode2 = /code=([A-Za-z0-9_-]{43})$/.exec(fp2.json?.redirect || "")?.[1] || "";
    const confirmed = await fresh.call("POST", "/api/auth/identity/link/confirm", { code: fcode2, verifier: fv2 });
    check(confirmed.status === 200 && confirmed.json?.outcome === "linked" && (await countUserIdentityLinks(8)) === 1 && lastAudit()?.changes === "ربط حساب قوقل", "H التطبيقُ الذي بدأ يؤكّد الربط بجلسته والـverifier", confirmed.json);
  }

  /* I ── حدودٌ وحالاتٌ أخرى */
  {
    const member = browser(origin); await member.signIn(7, 0, "m_abc");
    const m = await member.call("POST", "/api/auth/identity/link/start", { provider: "google" });
    check(m.status === 403 && m.json?.code === "member", "I عضوُ الفريق لا يربط", m.json);
    const anon = await browser(origin).call("POST", "/api/auth/identity/link/start", { provider: "google" });
    check(anon.status === 401, "I بلا جلسة لا ربط");
    const bad = await browser(origin).call("POST", "/api/auth/identity/signin/start", { provider: "facebook" });
    check(bad.status === 400 && bad.json?.code === "unavailable", "I مزوّدٌ غيرُ مضبوط لا يبدأ");
    check(identityOriginFor("schedule-kw.com", { NODE_ENV: "production" }) === "https://schedule-kw.com" && identityOriginFor("localhost:3000", { NODE_ENV: "production" }) === null && identityOriginFor("evil.example", {}) === null, "I العنوانُ من القائمة البيضاء وحدها");
    const off = providersFromEnv({});
    const on = providersFromEnv({ IDENTITY_GOOGLE_CLIENT_ID: GOOGLE_ID, IDENTITY_APPLE_SERVICES_ID: APPLE_ID });
    const malformed = providersFromEnv({ IDENTITY_GOOGLE_CLIENT_ID: "not-a-client", IDENTITY_APPLE_SERVICES_ID: "x" });
    check(!off.google && !off.apple && !!on.google && !!on.apple && !malformed.google && !malformed.apple, "I بلا ضبطٍ (أو بضبطٍ مشوّه) لا مزوّد");
    /* بالحدود الافتراضية: خادمٌ ثانٍ (الأولُ بحدودٍ واسعة كي تمرّ بقيةُ الحالات من عنوانٍ واحد). */
    const strict = boot(providers, {});
    const flood = browser(strict.origin);
    let limited = false;
    for (let i = 0; i < 25 && !limited; i++) limited = (await flood.call("POST", "/api/auth/identity/signin/start", { provider: "google" })).status === 429;
    check(limited, "I حدُّ المعدّل على البدء");
    strict.server.close();
  }

  /* K ── رفضٌ افتراضي بالدور */
  {
    check(ROOT_ADMIN_USER_ID === 900, "K الحسابُ الجذر في الاختبار 900");
    const ALLOW = ["dean", "viceDean", "registrarDean", "registrarHead", "collegeRegistrar", "registrarStaff", "departmentHead", "advisor", "committeeChair", "standard"];
    check(ALLOW.length === LINKABLE_ROLES.size && ALLOW.every(r => LINKABLE_ROLES.has(r)), "K قائمةُ السماح هي الأدوارُ العشرة المعتمدة بالضبط");
    const allRoles = (ACADEMIC_ROLES as any[]).map(r => r.id);
    check(allRoles.every(r => linkableAccount({ SystemUserId: 50, Role: r }) === LINKABLE_ROLES.has(r)), "K كلُّ دورٍ معروف يُحكم بقائمة السماح وحدها", allRoles);
    check(!linkableAccount({ SystemUserId: 50, Role: "" }) && !linkableAccount({ SystemUserId: 50 }) && !linkableAccount({ SystemUserId: 50, Role: "superAdmin" }) && !linkableAccount(null), "K الدورُ الفارغ أو المجهول مرفوض");
    check(!linkableAccount({ SystemUserId: 50, Role: "standard", IsAdminUser: true }) && !linkableAccount({ SystemUserId: 900, Role: "standard" }) && !linkableAccount({ SystemUserId: 50, Role: "dean", IsDemo: true }), "K المدير (IsAdminUser) والجذر والتجريبي مرفوضون ولو بدورٍ مسموح");

    /* كلُّ دورٍ مسموح: القائمةُ متاحة، والربطُ يتم، والدخولُ يفتح الجلسة */
    let id = 100;
    for (const role of ALLOW) {
      id++; addUser(id, { Role: role });
      const b = browser(origin); await b.signIn(id);
      const list = await b.call("GET", "/api/auth/identity/links");
      const st = await begin(b, "link");
      const done = await finish(b, "google", { state: st.state, id_token: await googleToken(`g-role-${role}`, st.nonce) });
      const v = browser(origin); const s = await begin(v, "signin");
      const entered = await finish(v, "google", { state: s.state, id_token: await googleToken(`g-role-${role}`, s.nonce) });
      check(list.json?.available === true && done.json?.redirect === "/?idp=linked&provider=google" && entered.json?.redirect === "/" && entered.setCookie.some(c => c.startsWith("session_id=sess_")), `K الدور ${role}: يربط ويدخل`, { list: list.json, done: done.json, entered: entered.json });
    }

    /* المدير، والجذر، والمستخدمُ المتقدّم (IsAdminUser بدورٍ مسموح)، والدورُ المجهول: مرفوضون في المواضع الأربعة */
    const refused: Array<[string, Record<string, unknown>, number]> = [
      ["المدير IsAdminUser", { IsAdminUser: true, Role: undefined }, 201],
      ["الجذر", { Role: "standard" }, 900],
      ["المستخدم المتقدّم بدورٍ مسموح", { IsAdminUser: true, Role: "dean" }, 202],
      ["دورٌ مجهول", { Role: "owner" }, 203],
    ];
    for (const [label, extra, uid] of refused) {
      addUser(uid, extra);
      const b = browser(origin); await b.signIn(uid);
      const list = await b.call("GET", "/api/auth/identity/links");
      check(list.json?.available === false && list.json?.reason === "admin" && Array.isArray(list.json?.links) && list.json.links.length === 0, `K ${label}: القائمةُ غيرُ متاحة (admin) وبلا صفوف`, list.json);
      const web = await begin(b, "link");
      check(web.res.status === 403 && web.res.json?.code === "admin" && !web.res.json?.url, `K ${label}: بدءُ الربط في المتصفح مرفوض`, web.res.json);
      const nv = verifier();
      const nat = await b.call("POST", "/api/auth/identity/link/start", { provider: "google", native: { challenge: challengeOf(nv) } });
      check(nat.status === 403 && nat.json?.code === "admin", `K ${label}: بدءُ الربط في التطبيق مرفوض`, nat.json);
    }

    /* إكمالُ الربط (المتصفح والتطبيق) لحسابٍ رُقّي بعد البدء، والدخولُ بربطٍ قائمٍ له */
    const P = 301; addUser(P, { Role: "advisor" });
    const pb = browser(origin); await pb.signIn(P);
    const webStart = await begin(pb, "link");
    const pv = verifier(), pc = challengeOf(pv);
    await pb.call("POST", "/api/auth/identity/link/start", { provider: "apple", native: { challenge: pc } });
    const psheet = browser(origin);
    const pa = paramsOf((await psheet.call("GET", `/app-handoff/start?challenge=${pc}&via=identity`)).location);
    const pp = await finish(psheet, "apple", { state: pa.get("state"), id_token: await idToken({ iss: "https://appleid.apple.com", aud: APPLE_ID, sub: "a-promoted", nonce: pa.get("nonce") }) });
    const pcode = /code=([A-Za-z0-9_-]{43})$/.exec(pp.json?.redirect || "")?.[1] || "";
    users[P].IsAdminUser = true;
    const webDone = await finish(pb, "google", { state: webStart.state, id_token: await googleToken("g-promoted", webStart.nonce) });
    check(webDone.json?.redirect !== "/?idp=linked&provider=google" && (await countUserIdentityLinks(P)) === 0, "K رُقّي بين البدء والإكمال: إكمالُ المتصفح لا يربط", webDone.json);
    const natDone = await pb.call("POST", "/api/auth/identity/link/confirm", { code: pcode, verifier: pv });
    check(natDone.status === 401 && (await countUserIdentityLinks(P)) === 0, "K رُقّي بين البدء والتأكيد: تأكيدُ التطبيق لا يربط", natDone.json);

    /* ربطٌ قائمٌ ثم ترقية: لا دخول في المتصفح ولا في التطبيق */
    users[P].IsAdminUser = false;
    const relink = await begin(pb, "link");
    const relinked = await finish(pb, "google", { state: relink.state, id_token: await googleToken("g-promoted", relink.nonce) });
    check(relinked.json?.redirect === "/?idp=linked&provider=google" && (await countUserIdentityLinks(P)) === 1, "K قبل الترقية: رُبط حسابُ قوقل", relinked.json);
    users[P].IsAdminUser = true;
    const vb = browser(origin); const vs = await begin(vb, "signin");
    const blocked = await finish(vb, "google", { state: vs.state, id_token: await googleToken("g-promoted", vs.nonce) });
    check(blocked.json?.redirect === "/?idp=not-linked&provider=google" && !blocked.setCookie.some(c => c.startsWith("session_id=")), "K ربطٌ قائمٌ لحساب إدارة لا يفتحه في المتصفح", blocked.json);
    const av = verifier(), ac = challengeOf(av);
    const app = browser(origin);
    await app.call("POST", "/api/auth/identity/signin/start", { provider: "google", native: { challenge: ac } });
    const asheet = browser(origin);
    const aa = paramsOf((await asheet.call("GET", `/app-handoff/start?challenge=${ac}&via=identity`)).location);
    const adone = await finish(asheet, "google", { state: aa.get("state"), id_token: await googleToken("g-promoted", aa.get("nonce")!) });
    const acode = /code=([A-Za-z0-9_-]{43})$/.exec(adone.json?.redirect || "")?.[1] || "";
    const aredeem = acode ? await app.call("GET", `/app-handoff/redeem?code=${acode}&verifier=${av}`) : null;
    check(!acode && !String(adone.json?.redirect || "").includes("code=") && !(aredeem?.setCookie || []).some(c => c.startsWith("session_id=sess_")), "K ولا في التطبيق (لا رمزَ تبديل ولا جلسة)", adone.json);
    const adminList = await pb.call("GET", "/api/auth/identity/links");
    check(adminList.json?.available === false && adminList.json?.links?.length === 0, "K قائمةُ حساب الإدارة لا تعرض ربطه القائم", adminList.json);

    /* الترقيةُ تُسقط الربط (كما يفعل مسارُ تعديل المستخدم)، فلا يعود بخفض الدور */
    if (!linkableAccount(users[P])) await revokeUserIdentityLinks(P);
    users[P].IsAdminUser = false;
    const db = browser(origin); const ds = await begin(db, "signin");
    const demoted = await finish(db, "google", { state: ds.state, id_token: await googleToken("g-promoted", ds.nonce) });
    check((await countUserIdentityLinks(P)) === 0 && demoted.json?.redirect === "/?idp=not-linked&provider=google", "K ترقيةٌ ثم خفض: الحسابُ بلا ربط", demoted.json);
    const users_ = fs.readFileSync("src/server/routes/usersRoutes.ts", "utf8");
    check(/const leavesLinkable = !linkableAccount\(\{ \.\.\.before, \.\.\.fields, IsDemo: false \}\);/.test(users_) && /if \(passwordChanged \|\| leavesLinkable \|\|[^\n]*\) await revokeUserIdentityLinks\(id\);/.test(users_)
      && users_.indexOf("await revokeUserIdentityLinks(id);") < users_.indexOf("const updated = await Repository.updateUser(id, fields);"), "K تعديلُ المستخدم: الترقيةُ إلى إدارة أو دورٍ خارج القائمة تُسقط الربطَ قبل الكتابة");
  }

  /* J ── تدقيقُ المصدر */
  {
    const read = (f: string) => fs.readFileSync(f, "utf8");
    const holderSites: Array<[string, RegExp]> = [
      ["src/server/routes/authRoutes.ts", /await revokeUserIdentityLinks\(Number\(user!\.SystemUserId\)\);\s*await revokeUserPasskeys\(Number\(user!\.SystemUserId\)\);/],
      ["src/server/routes/usersRoutes.ts", /fields\.IsLocked\)\) await revokeUserIdentityLinks\(id\);\n\s*if \(passwordChanged/],
      ["src/server/routes/usersRoutes.ts", /await revokeUserIdentityLinks\(id\);\s*await revokeUserPasskeys\(id\);\s*await revokeSeatMembersPasskeys\(id\);\s*await Repository\.deleteUser/],
      ["src/server/seatsRoutes.ts", /: \{ links: await revokeUserIdentityLinks\(seatId\), devices: await revokeUserPasskeys\(seatId\) \};/],
      ["src/server/seatsRoutes.ts", /linksDroppedText\(dropped\.links\)/],
      ["src/server/staffRecoveryWiring.ts", /await revokeUserPasskeys\(userId\); await revokeUserIdentityLinks\(userId\);/],
      ["src/server/accountDeletionWiring.ts", /await revokeUserIdentityLinks\(userId\);\s*await revokeUserPasskeys\(userId\);/],
    ];
    for (const [file, pattern] of holderSites) check(pattern.test(read(file)), `J ${file}: الربطُ يسقط مع البصمة`);
    const seats = read("src/server/seatsRoutes.ts");
    check((seats.match(/await revokeUserIdentityLinks\(Number\(seat\.SystemUserId\)\);/g) || []).length === 2, "J تسليمُ الكرسي وإعادةُ تعيين كلمته يُسقطان الربط");
    const src = read("src/server/identityLinks.ts");
    check(!/client_secret|refresh_token|access_token|IDENTITY_\w*(SECRET|PRIVATE_KEY)/.test(src), "J لا سرَّ عميلٍ ولا رمزَ وصولٍ أو تجديدٍ في الخادم");
    check(!/console\.\w+\([^)]*(idToken|id_token|state\b|nonce|sub\b)/.test(src), "J لا يُكتب رمزٌ ولا حالةٌ ولا معرّفٌ في السجلّ");
    check(/algorithms: \["RS256"\]/.test(src) && /requiredClaims: \["sub", "iat", "exp", "nonce"\]/.test(src), "J RS256 وحده، والمطالباتُ الإلزامية");
    check(!/createUser|Repository\.addUser|saveUser/.test(src), "J لا يُنشئ الدخولُ بالهوية حساباً");
    check(/"identityLinks" \| "identityState" \| "identityFlows"/.test(read("src/db/repository.ts")) && /"collectionGroup": "identityFlows"/.test(read("firestore.indexes.json")), "J المجموعاتُ مسمّاة، وللعابرة منها مدّةُ بقاء");
  }

  /* K ── حارسُ الأدوار: أبوابُ دخول صاحب الحساب مفتوحةٌ لصفات الاطّلاع، والبياناتُ لا */
  {
    const ask = (method: string, p: string, role: string) => roleWriteDecision({ method, path: p, authenticated: true, powerUser: false, role }).allowed;
    for (const role of ["dean", "viceDean", "registrarDean", "registrarHead", "advisor", "departmentHead"]) {
      const own = [["POST", "/auth/identity/signin/start"], ["POST", "/auth/identity/link/start"], ["POST", "/auth/identity/link/confirm"], ["POST", "/auth/identity/google/complete"], ["POST", "/auth/identity/apple/complete"], ["DELETE", "/auth/identity/links/apple"], ["DELETE", "/auth/identity/links/google"], ["POST", "/passkeys/register/options"], ["POST", "/passkeys/register/verify"], ["DELETE", "/passkeys/0123456789abcdef"], ["POST", "/auth/change-password"]];
      check(own.every(([m, p]) => ask(m, p, role)), `K ${role}: ربطُ أبل وقوقل وتسجيلُ البصمة وإزالتُها تمرّ`);
      check(!ask("POST", "/courses", role) && !ask("POST", "/passkeys", role) && !ask("DELETE", "/passkeys/a/b", role) && !ask("POST", "/auth/identityx", role), `K ${role}: ولا يتّسع البابُ لغيرها`);
      const near = [["POST", "/auth/identity/links/google"], ["DELETE", "/auth/identity/links/facebook"], ["POST", "/auth/identity/signin/start/x"], ["POST", "/auth/identity/facebook/complete"], ["POST", "/auth/identity/google/return"], ["PUT", "/auth/identity/link/start"], ["DELETE", "/auth/identity/link/confirm"], ["POST", "/passkeys/register/other"], ["PUT", "/passkeys/register/verify"], ["DELETE", "/passkeys/register"], ["DELETE", "/passkeys/abc"], ["POST", "/passkeys/0123456789abcdef"], ["POST", "/auth/change-password/x"]];
      const leaked = near.filter(([m, p]) => ask(m, p, role));
      check(leaked.length === 0, `K ${role}: قائمةٌ حرفية بالفعل والمسار — لا بادئةَ تفتح جاراً`, leaked);
    }
  }

  server.close(); jwksServer.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch(error => { console.error(error); process.exit(1); });
