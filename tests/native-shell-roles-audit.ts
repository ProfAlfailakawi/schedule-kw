/**
 * ── القشرة الأصلية تخدم كل الأدوار، لا دور الجدول وحده ───────────────────────
 *  R1  الشريط الجانبي (آيباد/ماك/Duo المفتوح) يعرض «الرئيسية» وهي غير موجودة في قائمة الويب.
 *  R2  بطاقة اليوم والودجت وLive Activity تسمّي «schedules»/«intelligence»: من لا يملكهما يُوجَّه إلى الرئيسية بدل ضغطةٍ ميتة.
 *  R3  ودجت الجاهزية لا يقول «لا تعارضات» لدورٍ لا تعرض له اللوحة قراءةً أصلاً.
 *  R4  تبدّل الحساب/الصفة على الجهاز نفسه يمسح قراءات من سبقه وفهرسه ووجهاته.
 *  R5  عنوان الصفحة في الوضع الداكن بلون الحبر الداكن للسمة (كان 1.19:1).
 */
import fs from "node:fs";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};
// الغلاف الأصلي ملفّان: NativeShell.swift (iOS) وShellCore.swift (سكربت الصفحة المشترك مع تطبيق الماك).
const shell = fs.readFileSync("apple/ios/App/App/NativeShell.swift", "utf8") + "\n" + fs.readFileSync("apple/ios/App/App/ShellCore.swift", "utf8");
const companion = fs.readFileSync("apple/ios/App/App/NativeCompanion.swift", "utf8");
const widgets = fs.readFileSync("apple/ios/App/ScheduleWidgets/ScheduleWidgets.swift", "utf8");
const css = fs.readFileSync("src/styles/98-refresh-bold.css", "utf8");

check(shell.includes("var sidebarGroups") && /ForEach\(model\.sidebarGroups\)/.test(shell), "R1 الشريط الجانبي يبنى من sidebarGroups");
check(/List\(selection: Binding\(get: \{ model\.lockPageOpen \? LockScreenPlace\.id : model\.sidebarActive \}/.test(shell), "R1 التحديد يتبع الصفحة الرئيسية أيضاً");
check(shell.includes('homeFallbacks: Set<String> = ["schedules", "intelligence"]'), "R2 بديلٌ للوجهتين اللتين لا تملكهما كل الصفات");
check(/if tab == nil, menu == nil, Self\.homeFallbacks\.contains\(bare\)/.test(shell), "R2 يُستعمل البديل فقط حين تغيب الوجهة");
check(widgets.includes("private var hasReading") && widgets.includes("entry.briefing?.headline"), "R3 الودجت يميّز غياب القراءة");
check(!/Text\(entry\.briefing == nil \? "افتح القرار الأكاديمي مرةً" : ArabicText\.conflicts\(conflicts\)\)/.test(widgets), "R3 لا يُقال «لا تعارضات» بلا قراءة");
check(shell.includes("/api/auth/me") && /account: pair\.account/.test(shell), "R4 قراءة اليوم تحمل هوية الحساب");
check(companion.includes("switchAccountIfNeeded") && /guard known != account/.test(companion) && companion.includes("republishDestinations"), "R4 تغيّر الحساب يمسح ويعيد النشر");
check(/:root\[data-theme="dark"\] \.page-heading h1\{color:var\(--ink\)\}/.test(css), "R5 عنوان الصفحة الداكن بلون حبر السمة");

console.log(`\n${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
