/**
 * ── «حسابٌ واحد» في الواجهة: تدقيقٌ ثابت ─────────────────────────────────────────
 *  W1 الأزرار بالنصوص العربية المعتمدة، وكلُّ زرٍّ يحمل data-guide-ignore
 *  W2 لا تُعرض في غلاف أندرويد (لا ورقةَ نظامٍ فيه)، ولا للعضو ولا في التجريبي
 *  W3 الإلغاءُ بخطوتين (تأكيد)، والنتيجةُ من العنوان تُمحى بعد قراءتها
 *  W4 لا رمزَ هويةٍ في الواجهة ولا تخزينٌ محلّي، والأهدافُ اللمسية 44px، والوضعُ الداكن
 */
import fs from "node:fs";
let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => { if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); } else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); } };
const read = (f: string) => fs.readFileSync(f, "utf8");
const login = read("src/components/LinkedSignIn.tsx"), manager = read("src/components/LinkedAccountsManager.tsx");
const client = read("src/utils/linkedSignInClient.ts"), shared = read("src/utils/linkedSignIn.ts"), css = read("src/styles/73-linked-sign-in.css");
const app = read("src/App.tsx"), loginPage = read("src/components/Login.tsx");

check(/الدخول بحساب \{PROVIDER_NAME\[provider\]\}/.test(login) && /اربط حساب \{name\}/.test(manager) && /apple: "أبل", google: "قوقل"/.test(shared), "W1 «الدخول بحساب أبل/قوقل» و«اربط حساب أبل/قوقل»");
for (const [name, src] of [["LinkedSignIn", login], ["LinkedAccountsManager", manager]] as const) {
  const buttons = src.split("<button").slice(1).map(chunk => chunk.split("</button>")[0]);
  check(buttons.length > 0 && buttons.every(b => b.includes("data-guide-ignore")), `W1 ${name}: كلُّ زرٍّ يحمل data-guide-ignore`);
}
check(/linkedSignInHere = \(\): boolean => !isNativeApp\(\) \|\| identityHandoffAvailable\(\)/.test(client) && /if \(!linkedSignInHere\(\) \|\| !flag\.length\) return;/.test(login), "W2 لا أزرارَ دخولٍ في غلاف أندرويد ولا في iOS أقدم من 17.4 أو نسخةِ تطبيقٍ أقدم");
const flagSrc = read("src/utils/linkedProvidersFlag.ts");
check(/\{linkingAllowedFor\(user as any\) \? \(/.test(app) && /!user!\.IsDemo && !user!\.IsRootAdmin && !user!\.IsAdminUser && !\(user!\.SeatActor && user!\.SeatActor\.kind !== "holder"\)/.test(flagSrc), "W2 زرُّ الحساب مخفيٌّ للعضو وفي التجريبي وللمدير");
check(/<LinkedSignIn \/>/.test(loginPage) && /recovery \? null : <LinkedSignIn \/>/.test(loginPage), "W2 أزرارُ الدخول تحت النموذج لا في الاستعادة");
check(/setConfirming\(provider\)/.test(manager) && /تأكيد إلغاء الربط/.test(manager), "W3 الإلغاءُ بخطوتي تأكيد");
check(/params\.delete\("idp"\)/.test(client) && /history\.replaceState/.test(client), "W3 النتيجةُ تُمحى من العنوان");
check(!/id_token|localStorage|sessionStorage/.test(login + manager + client), "W4 لا رمزَ هويةٍ ولا تخزينٌ محلّي في الواجهة");
check(/min-height:44px/.test(css) && /data-theme="dark"/.test(css) && /prefers-color-scheme:dark/.test(css), "W4 أهدافٌ 44px ووضعٌ داكن (تلقائي ومختار)");
check(/\.linked-signin-btn--apple\{background:#000;color:#fff;border:1px solid #000\}/.test(css) && /\.linked-signin-btn--apple\{background:#fff;color:#000;border-color:#fff\}/.test(css), "W4 زرُّ أبل أسودُ خالص في النهاري وأبيضُ خالص في الليلي (إرشادات أبل)");
check(/@import "\.\/styles\/73-linked-sign-in\.css";/.test(read("src/index.css")), "W4 الأنماط مستوردة");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
