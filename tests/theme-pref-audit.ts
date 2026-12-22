/**
 * ── اختيار سمة العرض (FR-ACC-065) ───────────────────────────────────────────
 *  T1  index.html يقرأ schedule-theme-pref قبل أول رسم ويُغلّبه على إعداد الجهاز.
 *  T2  App.tsx منتقٍ ثلاثي (تلقائي / نهاري / ليلي) لا زرّ دوّار: الثلاثة ظاهرة، والمختار aria-pressed، ويُحفظ الاختيار.
 *  T3  غلاف آبل يقرأ الاختيار ويثبّت الواجهة الأصلية عليه، ويعود إلى unspecified في «تلقائي».
 */
import fs from "node:fs";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("src/App.tsx", "utf8");
// الغلاف الأصلي ملفّان: NativeShell.swift (iOS) وShellCore.swift (سكربت الصفحة المشترك مع تطبيق الماك).
const shell = fs.readFileSync("apple/ios/App/App/NativeShell.swift", "utf8") + "\n" + fs.readFileSync("apple/ios/App/App/ShellCore.swift", "utf8");

check(html.includes("schedule-theme-pref"), "T1 index.html يقرأ الاختيار المحفوظ قبل الرسم");
check([html, app].every(s => s.includes('=== "dark" ? "dark" : "only light"')), "T1 النهاري «only light»: بلا only يعيد Safari (Adaptive Dark Mode) تلوينه على جهاز ليلي");
check(/"auto"\s*\|\s*"light"\s*\|\s*"dark"/.test(app), "T2 الأنواع الثلاثة معرَّفة");
check(app.includes('safeStorage.get("schedule-theme-pref")') && /schedule-theme-pref/.test(app.replace('safeStorage.get("schedule-theme-pref")', "")), "T2 الاختيار يُقرأ ويُحفظ");
check(/className="theme-pref-picker" role="group" aria-label="المظهر"/.test(app), "T2 منتقي المظهر مجموعةٌ مسمّاة");
check(/THEME_PREF_ORDER: ThemePref\[\] = \["auto", "light", "dark"\]/.test(app) && /THEME_PREF_ORDER\.map\(/.test(app), "T2 الخيارات الثلاثة ظاهرة معاً بالترتيب: تلقائي، نهاري، ليلي");
check(/aria-pressed=\{themePref === option\}/.test(app) && /onClick=\{\(\) => chooseThemePref\(option\)\}/.test(app), "T2 كل خيار يُختار مباشرةً ويعلن أنه المختار");
check(!/cycleThemePref|theme-pref-toggle/.test(app), "T2 لا زرّ دوّار بعد الآن");
check(/\{ auto: "تلقائي", light: "نهاري", dark: "ليلي" \}/.test(app), "T2 الأسماء: تلقائي / نهاري / ليلي");
check(shell.includes("schedule-theme-pref") && shell.includes(".unspecified"), "T3 الغلاف الأصلي يتبع الاختيار ويعود للتلقائي");
// تطبيق الماك: الاختيار نفسه (تلقائي/نهاري/ليلي) في الإعدادات، يُكتب في مفتاح الصفحة نفسه، و«تلقائي» يعيد النافذة إلى مظهر الجهاز.
const macPolicy = fs.readFileSync("apple/macos/Logic/MacWebPolicy.swift", "utf8");
const macShell = fs.readFileSync("apple/macos/MacShellModel.swift", "utf8");
const macApp = fs.readFileSync("apple/macos/ScheduleMacApp.swift", "utf8");
check(macPolicy.includes("schedule-theme-pref") && /case \.auto: appearance = nil/.test(macShell), "T4 تطبيق الماك يكتب الاختيار في مفتاح الصفحة ويعود للتلقائي");
check(/KitThemeMode\.allCases/.test(macApp) && macShell.includes("reconcileTheme"), "T4 إعدادات الماك تعرض الأوضاع الثلاثة وتتبع زر الصفحة");

console.log(`\n${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
