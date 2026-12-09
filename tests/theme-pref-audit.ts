/**
 * ── اختيار سمة العرض (FR-ACC-065) ───────────────────────────────────────────
 *  T1  index.html يقرأ schedule-theme-pref قبل أول رسم ويُغلّبه على إعداد الجهاز.
 *  T2  App.tsx يدوّر تلقائي ← فاتح ← داكن ويحفظ الاختيار، ويضع اسم السمة في aria-label.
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
check(/"auto"\s*\|\s*"light"\s*\|\s*"dark"/.test(app), "T2 الأنواع الثلاثة معرَّفة");
check(app.includes('safeStorage.get("schedule-theme-pref")') && /schedule-theme-pref/.test(app.replace('safeStorage.get("schedule-theme-pref")', "")), "T2 الاختيار يُقرأ ويُحفظ");
check(/aria-label=\{`السمة: /.test(app), "T2 اسم السمة في وصف الزر");
check(shell.includes("schedule-theme-pref") && shell.includes(".unspecified"), "T3 الغلاف الأصلي يتبع الاختيار ويعود للتلقائي");
// تطبيق الماك: الاختيار نفسه (تلقائي/نهاري/ليلي) في الإعدادات، يُكتب في مفتاح الصفحة نفسه، و«تلقائي» يعيد النافذة إلى مظهر الجهاز.
const macPolicy = fs.readFileSync("apple/macos/Logic/MacWebPolicy.swift", "utf8");
const macShell = fs.readFileSync("apple/macos/MacShellModel.swift", "utf8");
const macApp = fs.readFileSync("apple/macos/ScheduleMacApp.swift", "utf8");
check(macPolicy.includes("schedule-theme-pref") && /case \.auto: appearance = nil/.test(macShell), "T4 تطبيق الماك يكتب الاختيار في مفتاح الصفحة ويعود للتلقائي");
check(/KitThemeMode\.allCases/.test(macApp) && macShell.includes("reconcileTheme"), "T4 إعدادات الماك تعرض الأوضاع الثلاثة وتتبع زر الصفحة");

console.log(`\n${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
