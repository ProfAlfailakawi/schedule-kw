/**
 * ── تحصين الأمان 2026-12-20 ────────────────────────────────────────────────────
 *
 *  H1 لا نسخةَ قابلةً للفك من كلمة السر: الخزنة صامتة، وكلُّ إصدارٍ للكلمة يترك الحقل فارغاً.
 *  H2 تأخيرٌ متدرّج دائم: لا قفلَ للحساب نفسه، وزوجُ (الاسم+العنوان) وحده يتأخر، وينقضي، ويُصفَّر بالنجاح.
 *  H3 كلمةٌ أولى عشوائية لكل بطاقة، لا كلمةَ موحّدة معروفة تُصرف.
 *  H4 CSP: بصماتُ المضمَّن تُحسب من الصفحة، والسياسةُ مفروضةٌ (ورجوعٌ سريعٌ بمتغيّر بيئة)، وتقريرُ المخالفة يُختصر بلا قيمٍ شخصية.
 *  H5 حدّا الرفع (عامّ 8 MB) والجلسات التجريبية (سقفٌ ومدة).
 */
import fs from "node:fs";
import { Repository } from "../src/db/repository";
import { FIRST_DELAY_MS, IP_FREE_FAILURES, MAX_DELAY_MS, PAIR_FREE_FAILURES, QUIET_RESET_MS, delayAfter, ipKey, loginBlockedMs, loginFailed, loginSucceeded, pairKey, recordFailure, remainingMs, retryMessage, type ThrottleRecord, type ThrottleStore } from "../src/server/loginThrottle";
import { inlineScriptHashes, shellReportOnlyPolicy, staticPageScriptDirectives, summarizeCspReport } from "../src/server/cspPolicy";

let failed = 0;
function check(ok: unknown, label: string, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { failed += 1; if (detail !== undefined) console.log(detail); }
}
const read = (path: string) => fs.readFileSync(path, "utf8");

/* ── H1 ── */
{
  check(Repository.encryptPasswordForVault("any-password-value") === "", "H1 الخزنة تُرجع فارغاً دائماً");
  check(!("decryptPasswordFromVault" in Repository), "H1 لا دالةَ فكّ");
  const repo = read("src/db/repository.ts");
  check(!/createCipheriv|createDecipheriv|PASSWORD_VAULT_KEY|aes-256-gcm/.test(repo), "H1 لا تشفيرَ كلمات سر في المستودع");
  const fieldsSource = read("src/server/accountPassword.ts");
  check(/SystemUserPassVault: ""/.test(fieldsSource.slice(fieldsSource.indexOf("export function defaultFirstPasswordFields"), fieldsSource.indexOf("export function adminSetPasswordFields"))), "H1 الكلمة الأولى بلا نسخة قابلة للفك");
  check(fs.existsSync("scripts/purge-password-vaults.mjs") && read("scripts/purge-password-vaults.mjs").includes("--apply"), "H1 سكربت المحو موجود، والمحو بـ --apply فقط");
}

/* ── H2 ── */
{
  check(delayAfter(PAIR_FREE_FAILURES, PAIR_FREE_FAILURES) === 0, "H2 المحاولات المجانية بلا تأخير");
  check(delayAfter(PAIR_FREE_FAILURES + 1, PAIR_FREE_FAILURES) === FIRST_DELAY_MS && delayAfter(PAIR_FREE_FAILURES + 2, PAIR_FREE_FAILURES) === 2 * FIRST_DELAY_MS, "H2 التأخير يتضاعف");
  check(delayAfter(500, PAIR_FREE_FAILURES) === MAX_DELAY_MS && MAX_DELAY_MS <= 15 * 60_000, "H2 السقف 15 دقيقة: لا قفلَ دائم");
  const now = Date.parse("2026-12-20T10:00:00Z");
  let rec: ThrottleRecord | null = null;
  for (let i = 0; i < 8; i += 1) rec = recordFailure(rec, now + i, PAIR_FREE_FAILURES);
  check(rec!.count === 8 && remainingMs(rec, now + 8) > 0, "H2 بعد ثماني محاولات: تأخير");
  check(remainingMs(rec, rec!.until + 1) === 0, "H2 ينقضي وحده");
  check(recordFailure(rec, rec!.last + QUIET_RESET_MS + 1, PAIR_FREE_FAILURES).count === 1, "H2 الصمت الطويل يصفّر العدّ");
  check(pairKey("Admin", "1.2.3.4") === pairKey(" admin ", "1.2.3.4") && pairKey("admin", "1.2.3.4") !== pairKey("admin", "5.6.7.8"), "H2 الزوج: يتطابق الاسم بلا حساسية للحالة ويختلف بالعنوان");
  check(!pairKey("admin", "1.2.3.4").includes("admin") && !ipKey("1.2.3.4").includes("1.2.3.4"), "H2 المفاتيح مجزَّأة: لا اسم ولا عنوان في المخزن");
  /* مخزنٌ في الذاكرة بالواجهة نفسها. */
  const docs = new Map<string, ThrottleRecord>();
  const store: ThrottleStore = {
    async getFeatureDoc<T>(_c: "loginThrottle", id: string) { return (docs.get(id) as unknown as T) ?? null; },
    async updateFeatureDoc<T, R>(_c: "loginThrottle", id: string, fn: (current: T | null) => { next: T; result: R } | { refuse: R }) {
      const out = fn((docs.get(id) as unknown as T) ?? null); if ("next" in out) docs.set(id, out.next as unknown as ThrottleRecord); return out;
    },
    async deleteFeatureDoc(_c: "loginThrottle", id: string) { return docs.delete(id); },
  };
  (async () => {
    const attacker = "6.6.6.6", owner = "7.7.7.7", t0 = Date.parse("2026-12-20T11:00:00Z");
    for (let i = 0; i < 9; i += 1) await loginFailed(store, "admin", attacker, t0 + i);
    check(await loginBlockedMs(store, "admin", attacker, t0 + 10) > 0, "H2 المهاجم متأخّر بعد محاولاته");
    check(await loginBlockedMs(store, "admin", owner, t0 + 10) === 0, "H2 المالك من عنوانه غير محجوب: لا قفلَ للحساب");
    for (let i = 0; i < IP_FREE_FAILURES + 2; i += 1) await loginFailed(store, `guess${i}`, attacker, t0 + 100 + i);
    check(await loginBlockedMs(store, "brand-new-name", attacker, t0 + 200) > 0, "H2 تخمينُ أسماءٍ كثيرة من عنوان واحد يتأخر");
    check(await loginBlockedMs(store, "admin", owner, t0 + 200) === 0, "H2 وعنوان المالك سليم");
    await loginSucceeded(store, "admin", attacker);
    const after = docs.get(pairKey("admin", attacker));
    check(!after, "H2 النجاح يصفّر عدّ الزوج");
    const broken: ThrottleStore = { async getFeatureDoc() { throw new Error("down"); }, async updateFeatureDoc() { throw new Error("down"); }, async deleteFeatureDoc() { throw new Error("down"); } } as any;
    check(await loginBlockedMs(broken, "a", "b") === 0, "H2 عطلُ المخزن لا يقفل أحداً (يفتح عند العطل)");
    await loginFailed(broken, "a", "b");
    check(retryMessage(5000).includes("5 ثوانٍ") && retryMessage(300000).includes("5 دقائق") && /بصمة|البصمة/.test(retryMessage(5000)), "H2 الرسالة تذكر المدة وطريق الاسترداد");
    const auth = read("src/server/routes/authRoutes.ts");
    const login = auth.slice(auth.indexOf('app.post("/api/auth/login"'), auth.indexOf('app.post("/api/auth/change-password"'));
    check(login.indexOf("loginBlockedMs(") < login.indexOf("getUserByLogin(") && login.includes("loginFailed(") && login.includes("loginSucceeded("), "H2 الحارس قبل البحث عن الحساب، والفشل والنجاح يُسجَّلان");
    check(!/rateLimitLogin/.test(login.slice(0, 60)), "H2 حدُّ العنوان القديم في الذاكرة لم يعد على مسار الدخول");
    check(!/IsLocked\s*:\s*true/.test(read("src/server/loginThrottle.ts")), "H2 لا قفل حساب في الحارس");
    summary();
  })();
}

/* ── H3 ── */
{
  const seats = read("src/server/seatsRoutes.ts");
  check(!/DEFAULT_FIRST_PASSWORD/.test(seats) && seats.includes("newFirstPassword()") && seats.includes("generateInitialPassword(12)"), "H3 البطاقات بكلمةٍ عشوائية");
  const defaults = read("scripts/lib/defaultPassword.ts");
  check(!/"12345678"/.test(defaults) && defaults.includes("MustChangePassword: true"), "H3 سكربتات التجهيز لا تحمل كلمةً معروفة وتُلزم بالتغيير");
  const auth = read("src/server/routes/authRoutes.ts");
  check(auth.includes("password === LEGACY_SHARED_PASSWORD && !(user as any).MustChangePassword"), "H3 الحسابات القديمة بالكلمة الموحّدة تبقى تدخل وتُعلَّم بالتغيير (لا يُقفل أحد)");
}

/* ── H4 ── */
{
  const html = '<html><script>window.a=1;</script><script src="/x.js"></script><script type="module">import("/y")</script><script>  </script></html>';
  const hashes = inlineScriptHashes(html);
  check(hashes.length === 2 && hashes.every(h => /^'sha256-[A-Za-z0-9+/=]+'$/.test(h)), "H4 بصمتان للمضمَّن فقط (بلا src ولا فارغ)", hashes);
  const policy = shellReportOnlyPolicy(hashes);
  check(policy.includes("script-src 'self'") && policy.includes(hashes[0]) && policy.includes("report-uri /api/csp-report") && !policy.includes("'unsafe-inline'") && !policy.includes("'unsafe-eval'"), "H4 السياسة صارمة: بلا unsafe-inline ولا unsafe-eval");
  const server = read("server.ts");
  const cspLib = read("src/server/cspPolicy.ts");
  check(server.includes("setScriptPolicy(res, shellScriptDirectives())") && cspLib.includes('process.env.CSP_SCRIPT_MODE') && cspLib.includes('"report-only"'), "H4 script-src مفروضٌ افتراضياً، والرجوعُ بمتغيّر CSP_SCRIPT_MODE=report-only بلا نشر");
  const directives = staticPageScriptDirectives('<button onclick="go(1)">x</button><script>a()</script>');
  check(directives.includes("'unsafe-hashes'") && directives.split("'sha256-").length === 3 && !directives.includes("'unsafe-inline'") && !directives.includes("'unsafe-eval'"), "H4 صفحةٌ ثابتة: بصمةُ المضمَّن وبصمةُ المعالج، بلا unsafe-inline/eval", directives);
  check(read("src/server/core/publicPages.ts").includes('res.removeHeader("Content-Security-Policy-Report-Only")'), "H4 صفحاتُ الـnonce لا ترسل رأسَ تقريرٍ يناقض سياستَها");
  const line = summarizeCspReport({ "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/a.js?token=SECRET", "document-uri": "https://schedule-kw.com/FSchedule/Index?x=SECRET#frag", "source-file": "https://schedule-kw.com/a.js", "line-number": 12 } });
  check(!line.includes("SECRET") && line.includes("script-src-elem") && line.includes("a.js"), "H4 التقرير يُختصر بلا استعلام ولا جزء", line);
  check(server.includes('app.post("/api/csp-report"') && server.includes("limit: 120"), "H4 مسار التقارير بحدّ معدّل");
}

/* ── H5 ── */
{
  for (const file of ["src/server/routes/surveyRoutes.ts", "src/server/studentDoorRoutes.ts"]) check(/8\s?\*\s?1024\s?\*\s?1024/.test(read(file)) && !/14\s?\*\s?1024/.test(read(file)), `H5 الرفع العام 8MB في ${file}`);
  const auth = read("src/server/routes/authRoutes.ts");
  check(auth.includes("DEMO_MAX_LIVE_SESSIONS") && auth.includes("demoSandboxCount()") && auth.includes('code: "demo-busy"') && auth.includes("Retry-After"), "H5 سقفُ الجلسات التجريبية الحيّة");
  check(/DEMO_SESSION_TTL_MS = 60 \* 60 \* 1000/.test(read("src/server/core/auth.ts")), "H5 مدةُ الجلسة التجريبية ساعة");
}

function summary() {
  if (failed) { console.log(`\n${failed} فشل`); process.exit(1); }
  console.log("\nكلُّ فحوص التحصين نجحت");
}
