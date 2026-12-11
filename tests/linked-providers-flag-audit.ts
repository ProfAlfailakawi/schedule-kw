/**
 * ── أزرارُ أبل/قوقل على شاشة الدخول لا تظهر إلا لجهازٍ مربوط ─────────────────────
 *  F1 بلا علامة: لا زرَّ ولو كان المزوّدُ مفعَّلاً في الخادم
 *  F2 بالعلامة: يظهر زرُّ المزوّد المفعَّل وحده
 *  F3 إلغاءُ الربط: يختفي الزر، وتُمحى العلامةُ إذا فرغت، وحذفُ الحساب يمحوها
 *  F4 المحفوظُ أسماءُ المزوّدين وحدها (لا uid ولا بريد ولا رمز)
 *  F5 التوصيل: شاشةُ الدخول وبطاقةُ الحسابات وApp تقرأ العلامةَ وتكتبها
 *  F6 من لا يحقّ له الربط (مدير، تجريبي، عضو فريق): لا زرَّ قائمة ولا نافذة ولا صفوف، ولا «اربط» معطّلٌ أبداً
 */
import fs from "node:fs";
let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => { if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); } else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); } };

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(), key: () => null, get length() { return mem.size; },
};

const flag = await import("../src/utils/linkedProvidersFlag");
const { LINKED_PROVIDERS_KEY: KEY } = flag;
const on = { apple: true, google: true };

check(KEY === "schedule.linkedProviders", "F0 المفتاح schedule.linkedProviders");
check(flag.readLinkedProviders().length === 0 && flag.visibleSignInProviders(on, flag.readLinkedProviders()).length === 0, "F1 بلا علامة: لا أزرار ولو كان المزوّدان مفعّلين");
check(flag.visibleSignInProviders(null, ["apple", "google"]).length === 0, "F1 قبل معرفة مفاتيح الخادم: لا أزرار");

flag.addLinkedProvider("google");
check(JSON.stringify(flag.visibleSignInProviders(on, flag.readLinkedProviders())) === '["google"]', "F2 علامة قوقل: يظهر زرُّ قوقل وحده");
check(flag.visibleSignInProviders({ apple: true, google: false }, flag.readLinkedProviders()).length === 0, "F2 مزوّدٌ في العلامة لكنه مطفأ في الخادم: لا زر");
flag.addLinkedProvider("apple"); flag.addLinkedProvider("apple");
check(mem.get(KEY) === '["apple","google"]', "F2 بلا تكرار وبترتيبٍ ثابت");

flag.removeLinkedProvider("google");
check(JSON.stringify(flag.visibleSignInProviders(on, flag.readLinkedProviders())) === '["apple"]', "F3 بعد إلغاء ربط قوقل يختفي زرُّها");
flag.removeLinkedProvider("apple");
check(!mem.has(KEY) && flag.visibleSignInProviders(on, flag.readLinkedProviders()).length === 0, "F3 لم يبقَ مزوّد: تُمحى العلامة ولا تظهر أزرار");
flag.syncLinkedProviders([{ provider: "apple" }]); flag.clearLinkedProviders();
check(!mem.has(KEY), "F3 حذفُ الحساب يمحو العلامة");
flag.syncLinkedProviders([]);
check(!mem.has(KEY), "F3 مزامنةٌ بقائمةٍ فارغة تمحو العلامة");

flag.syncLinkedProviders([
  { provider: "apple", uid: "u-123", email: "x@example.com", label: "x@example.com", sub: "001234.abc", token: "eyJ" } as any,
  { provider: "google.com" } as any, { provider: "facebook" } as any, { provider: "google", idToken: "eyJ" } as any,
]);
const stored = mem.get(KEY) || "";
check(stored === '["apple","google"]', "F4 المحفوظُ أسماءٌ فقط: " + stored);
check(!/u-123|example|001234|eyJ|google\.com|facebook/.test(stored), "F4 لا uid ولا بريد ولا رمز ولا معرّف مزوّد");
mem.set(KEY, JSON.stringify(["apple", { uid: "u-1" }, "evil", "google"]));
check(JSON.stringify(flag.readLinkedProviders()) === '["apple","google"]', "F4 قيمةٌ ملوّثة تُقرأ أسماءً فقط");
mem.set(KEY, "not json");
check(flag.readLinkedProviders().length === 0, "F4 قيمةٌ تالفة = لا أزرار");

const read = (f: string) => fs.readFileSync(f, "utf8");
const login = read("src/components/LinkedSignIn.tsx"), manager = read("src/components/LinkedAccountsManager.tsx"), app = read("src/App.tsx");
check(/visibleSignInProviders\(switches, flag\)/.test(login) && /if \(!linkedSignInHere\(\) \|\| !flag\.length\) return;/.test(login), "F5 شاشةُ الدخول: مفعَّلٌ وفي العلامة، ولا طلبَ للخادم بلا علامة");
check(/if \(!shown\.length && !message\) return null;/.test(login) && /shown\.length \? <span className="linked-signin-or"/.test(login), "F5 لا شيء يُعرض (ولا «أو») حين لا زر");
check(/removeLinkedProvider\(back\.provider\)/.test(login) && /failure === "not-linked"\) \{ removeLinkedProvider\(provider\)/.test(login), "F5 دخولٌ بهويةٍ لم تعد مربوطة يُخفي زرَّها");
check(/syncLinkedProviders\(next\.links\)/.test(manager) && /addLinkedProvider\(provider\)/.test(manager) && /await unlinkProvider\(provider\);\s*removeLinkedProvider\(provider\);/.test(manager), "F5 بطاقة الحسابات: الربطُ يضيف، والإلغاءُ يحذف، والتحميلُ يزامن");
check(/fetchLinkedAccounts\(\)[\s\S]{0,120}syncLinkedProviders\(data\.links\)/.test(app) && /\}, \[user\?\.SystemUserId\]\);/.test(app), "F5 بعد كلِّ دخولٍ تُزامن العلامةُ من الحسابات المربوطة");
check(/back\?\.outcome === "signed-in" && back\.provider\) addLinkedProvider\(back\.provider\)/.test(app), "F5 الدخولُ بالمزوّد يضيفه");
check(/clearLinkedProviders\(\); void logout\(\);/.test(app), "F5 طلبُ حذف الحساب يمحو العلامة");
const allowed = flag.linkingAllowedFor;
check(allowed({ IsAdminUser: false, IsRootAdmin: false, IsDemo: false }) && allowed({ SeatActor: { kind: "holder" } }), "F6 صاحبُ حسابٍ عادي (أو صاحبُ الكرسي) يُعرض له الربط");
check(!allowed({ IsRootAdmin: true }) && !allowed({ IsAdminUser: true }), "F6 المدير (الجذر أو الإداري): لا ربط");
check(!allowed({ IsDemo: true }) && !allowed({ SeatActor: { kind: "member" } }) && !allowed(null), "F6 التجريبي وعضو الفريق وبلا جلسة: لا ربط");
check(/\{linkingAllowedFor\(user as any\) \? \(\s*<button[\s\S]{0,80}setLinkedOpen\(true\)/.test(app), "F6 زرُّ القائمة لا يُرسم لمن لا يحقّ له الربط");
check(/\{linkedOpen && linkingAllowedFor\(user as any\) \? <LinkedAccountsManager/.test(app), "F6 النافذةُ (ومعها صفوفُ المزوّدين) لا تُفتح لمن لا يحقّ له الربط، ولو بالرجوع من المزوّد");
const linkButtons = manager.split("<button").slice(1).map(b => b.split("</button>")[0]).filter(b => b.includes("void link(provider)"));
check(linkButtons.length === 1 && !/disabled=/.test(linkButtons[0]), "F6 زرُّ «اربط» لا يُعطَّل ولا يبهت أبداً");
check(/needPassword === provider && !password\) \{ setMessage\(\{ text: identityMessage\("password-required"/.test(manager), "F6 كلمةُ سرٍّ فارغة: جملةٌ واضحة بدل زرٍّ معطّل");

const others = [login, manager, app, read("src/utils/linkedSignInClient.ts")].join("\n");
check(!/schedule\.linkedProviders/.test(others), "F5 لا يكتب العلامةَ إلا وحدتُها");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
