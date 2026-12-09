/**
 * ── سماء اليوم (توقيع الرئيسية) ──
 *  U  المنطق النقيّ («سماء اليوم» في src/utils/dayScreen.ts، وقاعدة التعارض من campusLive.ts): ضغط الساعات،
 *     ساعات التعارض، موضع الشمس وارتفاعها، والجملة.
 *  S  التوصيل: الرئيسية ترسم الشريط سماءً والصفحات الطرفية بهوية التطبيق.
 */
import fs from "node:fs";
import path from "node:path";
import { SKY_HOURS, kuwaitSun, skyCollisions, skyIsNight, skyLoad, skyPosition, skySentence, skySunHeight } from "../src/utils/dayScreen";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

const rows = [
  { startTime: "08:00", endTime: "09:50", roomCode: "N2", roomHall: "101" },
  { startTime: "09:00", endTime: "09:50", roomCode: "N2", roomHall: "101" },
  { startTime: "10:00", endTime: "10:50", roomCode: "N2", roomHall: "101" },
  { startTime: "09:00", endTime: "09:50", roomCode: "N10", roomHall: "5" },
  { startTime: "09:00", endTime: "09:50", roomCode: "", roomHall: "7" },
];
check(SKY_HOURS.length === 12 && SKY_HOURS[0] === 8 && SKY_HOURS[11] === 19, "اثنتا عشرة ساعة من الثامنة");
const load = skyLoad(rows);
check(load[0] === 1 && load[1] === 4 && load[2] === 1 && load[3] === 0, "ضغط كل ساعة: ما يلمسها من محاضرات");
const hits = skyCollisions(rows);
check(hits.size === 1 && hits.has(9), "الاصطدام في ساعة التداخل وحدها (القاعة نفسها، الوقت نفسه)");
check(skyCollisions([rows[0], rows[2]]).size === 0, "المتعاقبتان لا تصطدمان");
check(skyCollisions([rows[3], rows[4]]).size === 0, "ما لا قاعة له لا يُحسب، والقاعتان المختلفتان لا تصطدمان");
check(skyPosition(8 * 60) === 0 && skyPosition(20 * 60) === 1 && skyPosition(14 * 60) === 0.5 && skyPosition(23 * 60) === 1, "موضع اللحظة على الشريط محصور 0..1");
check(skySunHeight(5 * 60) === 0 && skySunHeight(18 * 60) === 0 && skySunHeight(12 * 60) > 0.95, "الشمس تعلو قرب الظهر وتغيب بعد الغروب");
check(skyIsNight(18 * 60) && !skyIsNight(10 * 60), "الليل بعد الغروب");
{
  const dec = kuwaitSun("2026-12-09"), jun = kuwaitSun("2026-06-21");
  check(skyIsNight(17 * 60 + 15, dec) && !skyIsNight(17 * 60 + 15, jun), "الغروب الحقيقي: الخامسة والربع ليلٌ في ديسمبر ونهارٌ في يونيو");
  check(skySunHeight(16 * 60, dec) < skySunHeight(16 * 60, jun), "شمس الرابعة أخفض شتاءً منها صيفاً");
}
check(skySentence([]) === "سماءٌ صافية — لا محاضرات اليوم", "جملة اليوم الخالي");
check(skySentence(rows) === "الذروة 09:00 · تعارض قاعةٍ في ساعةٍ واحدة", "جملة الذروة والتعارض بأرقام لاتينية");
check(skySentence([rows[0]]) === "الذروة 08:00 · لا تعارض في قاعات نطاقك", "يومٌ بلا تعارض: الطمأنة محصورةٌ في نطاق القارئ");
check(skySentence([{ startTime: "06:00", endTime: "07:30" }, { startTime: "20:30", endTime: "21:30" }]) === "محاضرات اليوم خارج 08:00–20:00", "محاضراتٌ كلها خارج الشريط: لا «ذروة 08:00» كاذبة");
{
  const campus = fs.readFileSync(path.join(process.cwd(), "src/utils/dayScreen.ts"), "utf8");
  check(/import \{ hallOverlaps, rowsByHall \} from "\.\/campusLive"/.test(campus), "قاعدة التعارض واحدة: من campusLive.ts");
}

const dash = read("src/components/Dashboard.tsx");
check(/className="daybar sky-strip"/.test(dash) && /sky-sun/.test(dash) && /sky-collision/.test(dash), "الرئيسية ترسم السماء والشمس وشرارة الاصطدام");
check(/تعارض قاعة/.test(dash), "ساعة الاصطدام تُقرأ لقارئ الشاشة");
check(dash.indexOf("deck-today") < dash.indexOf('className="deck-signals"'), "سماء اليوم تسبق المؤشرات في الرئيسية");
const css = read("src/styles/103-sky-strip.css");
check(/prefers-reduced-motion:reduce/.test(css) && /prefers-reduced-motion:no-preference/.test(css), "الحركة تحترم تقليل الحركة");
check(read("src/index.css").includes('@import "./styles/103-sky-strip.css";'), "ملف السماء محمَّل");
check(/\.sky-strip\[data-night\] \.daybar-track::after\{/.test(css) && !/\.sky-strip \.daybar-track::after\{/.test(css), "النجوم بعد الغروب وحده (data-night)");
check(/const skySun=useMemo\(\(\)=>kuwaitSun\(skyDay\),\[skyDay\]\)/.test(dash), "الشروق والغروب يتبعان اليوم بعد منتصف الليل");
for (const page of ["about", "contact", "terms", "privacy-policy"]) {
  const html = read(`public/${page}.html`);
  check(html.includes('href="/edge-pages.css"') && html.includes('class="edge-sky"') && html.includes("schedule-theme-pref"), `صفحة ${page} بهوية التطبيق وتتبع اختيار المظهر`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
