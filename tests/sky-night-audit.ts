/**
 * ── سماء اليوم خارج النهار: الليل بعد الثامنة مساءً وما قبل الفجر ──
 *
 * كان الشريط يُطفأ خارج 08:00–20:00: `nowVisible` (08:00–20:00) كان شرطَ القمر والنجوم معاً، فبعد الثامنة مساءً
 * تبقى ألوانُ نهارٍ بلا قمرٍ ولا نجوم ولا ما يقول إن اليوم انتهى، ويومٌ خالٍ يختفي شريطُه.
 *  F  أوجه السماء عند حدودها: 19:59، 20:00، 23:59، 00:00، 07:59، 08:00.
 *  K  بتوقيت الكويت أياً كانت منطقة الجهاز (UTC+3 بلا توقيتٍ صيفي).
 *  D  وهجُ الفجر، والقمر أو الشمس خارج النهار.
 *  T  سطرُ السماء: «انتهى اليوم» وأول الغد، أو أول اليوم قبل الفجر.
 *  S  التوصيل: الرئيسية والخادم والأنماط.
 */
import fs from "node:fs";
import path from "node:path";
import {
  SKY_DEFAULT_SUN, kuwaitSun, skyAfterHours, skyAfterHoursOrb, skyClock, skyDawn, skyFace, skyFirstHour, skySunHeight,
} from "../src/utils/dayScreen";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); if (extra !== undefined) console.log(JSON.stringify(extra, null, 2)); }
};
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const at = (h: number, m: number) => h * 60 + m;

/* ── F: الحدود ── */
check(skyFace(at(19, 59)) === "day", "F1 19:59 ما زال نهاراً");
check(skyFace(at(20, 0)) === "night", "F2 20:00 ليل");
check(skyFace(at(23, 59)) === "night", "F3 23:59 ليل");
check(skyFace(at(0, 0)) === "predawn", "F4 00:00 ما قبل الفجر");
check(skyFace(at(7, 59)) === "predawn", "F5 07:59 ما قبل الفجر");
check(skyFace(at(8, 0)) === "day", "F6 08:00 نهار");
check(skyFace(at(12, 0)) === "day" && skyFace(at(3, 30)) === "predawn" && skyFace(at(21, 30)) === "night", "F7 وسط كل وجه");
check(skyFace(1440) === "predawn" && skyFace(-1) === "night" && skyFace(Number.NaN) === "predawn", "F8 الدقيقة تلتفّ على اليوم ولا تنكسر بقيمةٍ فاسدة");

/* ── K: توقيت الكويت ── */
{
  const cases: Array<[string, number, string, string]> = [
    ["2026-12-10T16:59:00Z", at(19, 59), "day", "2026-12-10"],
    ["2026-12-10T17:00:00Z", at(20, 0), "night", "2026-12-10"],
    ["2026-12-10T20:59:00Z", at(23, 59), "night", "2026-12-10"],
    ["2026-12-10T21:00:00Z", at(0, 0), "predawn", "2026-12-11"],
    ["2026-12-11T04:59:00Z", at(7, 59), "predawn", "2026-12-11"],
    ["2026-12-11T05:00:00Z", at(8, 0), "day", "2026-12-11"],
  ];
  const run = () => cases.map(([iso]) => skyClock(new Date(iso)));
  const kuwait = run();
  check(cases.every(([, minute, face, day], i) => kuwait[i].minute === minute && kuwait[i].face === face && kuwait[i].day === day),
    "K1 17:00Z هي 20:00 في الكويت (ليل)، و21:00Z منتصف الليل في يوم الكويت التالي، و05:00Z الثامنة صباحاً", kuwait);
  check(skyClock(new Date("2026-12-10T17:00:00Z")).weekday === 4 && skyClock(new Date("2026-12-10T21:00:00Z")).weekday === 5,
    "K2 أيام الأسبوع أيامُ الكويت: الخميس ليلاً ثم الجمعة بعد منتصف الليل");
  /* منطقة الجهاز لا تغيّر شيئاً: لوس أنجلوس وطوكيو تقرآن الساعة نفسها في الكويت. */
  const original = process.env.TZ;
  const zones = ["America/Los_Angeles", "Asia/Tokyo", "UTC"];
  const across = zones.map(zone => { process.env.TZ = zone; return { zone, hours: new Date("2026-12-10T17:00:00Z").getHours(), sky: run() }; });
  if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  check(across.every(z => JSON.stringify(z.sky) === JSON.stringify(kuwait)), "K3 جهازٌ في لوس أنجلوس أو طوكيو أو UTC يرى وجه الكويت نفسه", across.map(z => ({ zone: z.zone, faces: z.sky.map(s => s.face) })));
  check(new Set(across.map(z => z.hours)).size > 1, "K4 (والجهاز نفسه يقرأ ساعاتٍ مختلفة لتلك اللحظة: الوجه لا يأخذ من ساعة الجهاز)", across.map(z => [z.zone, z.hours]));
}

/* ── D: الفجر والقمر ── */
{
  const dec = kuwaitSun("2026-12-10"), jun = kuwaitSun("2026-06-21");
  check(dec.sunrise > at(6, 15) && dec.sunrise < at(6, 45), `D0 شروق الكويت في ديسمبر ${dec.sunrise}`);
  check(skyDawn(at(0, 0), dec) === 0 && skyDawn(at(3, 0), dec) === 0, "D1 منتصف الليل والثالثة: لا وهج");
  check(skyDawn(at(6, 30), dec) > 0.9 && skyDawn(at(6, 30), dec) < 1, "D2 السادسة والنصف في ديسمبر: الوهج شبه كامل قبل الشروق بدقائق", skyDawn(at(6, 30), dec));
  check(skyDawn(dec.sunrise, dec) === 1 && skyDawn(at(7, 59), dec) === 1, "D3 عند الشروق وحتى 07:59 مكتمل");
  check(skyDawn(at(8, 0), dec) === 0 && skyDawn(at(21, 30), dec) === 0 && skyDawn(at(19, 59), dec) === 0, "D4 لا وهج في النهار ولا في الليل");
  check(skyDawn(at(4, 0), jun) > skyDawn(at(4, 0), dec), "D5 الفجر يتبع الشروق الحقيقي: الرابعة صيفاً أقرب إلى الشروق منها شتاءً");
  check(skyAfterHoursOrb(at(12, 0), dec) === null && skyAfterHoursOrb(at(19, 59), dec) === null, "D6 النهار: الشمس أو الهلال في دقيقتهما كما كانا");
  const night = skyAfterHoursOrb(at(21, 30), dec);
  check(night?.kind === "moon" && night.x === 90 && skyAfterHoursOrb(at(20, 0), dec)?.kind === "moon" && skyAfterHoursOrb(at(23, 59), jun)?.kind === "moon",
    "D7 الليل (20:00–23:59): هلالٌ قرب حافّة الثامنة مساءً صيفاً وشتاءً", night);
  const early = skyAfterHoursOrb(at(6, 30), dec), risen = skyAfterHoursOrb(at(7, 30), dec);
  check(early?.kind === "moon" && skyAfterHoursOrb(at(0, 0), dec)?.kind === "moon", "D8 قبل الشروق: هلال", early);
  check(risen?.kind === "sun" && risen.y > 0 && risen.y < 0.5 && risen.x < 10, "D9 بعد الشروق وقبل الثامنة: شمسٌ واطئة عند حافّة الثامنة صباحاً", risen);
  const edge = skyAfterHoursOrb(at(7, 59), dec)!;
  check(Math.abs(edge.y - skySunHeight(at(8, 0), dec)) < 0.01, "D10 شمس 07:59 على ارتفاع شمس 08:00: لا قفزة عند تبدّل الوجه", { edge, day: skySunHeight(at(8, 0), dec) });
  check(skyAfterHoursOrb(at(5, 30))?.kind === "moon" && skyDawn(at(5, 0)) >= 0 && SKY_DEFAULT_SUN.sunrise > at(6, 0), "D11 بلا شروقٍ محسوب يُستعمل يومٌ من ديسمبر");
}

/* ── T: السطر ── */
{
  const today = [
    { startTime: "10:00", endTime: "11:15", courseName: "تصميم التعليم", courseCode: "DSN 210" },
    { startTime: "08:00", endTime: "09:15", courseName: "مبادئ الإحصاء", courseCode: "STA 101" },
    { startTime: "17:00", endTime: "18:50", courseName: "", courseCode: "DSN 330" },
  ];
  const first = { startTime: "09:00", endTime: "10:15", courseName: "مدخل إلى البحث العلمي", courseCode: "RES 101" };
  const night = at(21, 30);
  check(skyAfterHours("night", night, today, { tomorrow: { first } }) === "انتهى اليوم · أول محاضرة غداً 09:00 — مدخل إلى البحث العلمي",
    "T1 الليل: انتهى اليوم، وأول محاضرة غداً بوقتها ومقررها", skyAfterHours("night", night, today, { tomorrow: { first } }));
  check(skyAfterHours("night", night, today, { tomorrow: { first: null } }) === "انتهى اليوم · لا محاضرات غداً", "T2 لا محاضرات غداً: سطرٌ هادئ");
  check(skyAfterHours("night", night, [], { tomorrow: { first } }) === "لا محاضرات اليوم · أول محاضرة غداً 09:00 — مدخل إلى البحث العلمي", "T3 يومٌ خالٍ: لا محاضرات اليوم ثم الغد");
  check(skyAfterHours("night", night, [], { weekend: true, tomorrow: { first: null } }) === "اليوم عطلة · لا محاضرات غداً", "T4 الجمعة ليلاً: اليوم عطلة ولا محاضرات غداً");
  check(skyAfterHours("night", night, [], { weekend: true, tomorrow: { first } }).startsWith("اليوم عطلة · أول محاضرة غداً 09:00"), "T5 السبت ليلاً: أول محاضرة الأحد");
  check(skyAfterHours("night", at(20, 30), [...today, { startTime: "20:00", endTime: "21:15", courseName: "مشروع" }], { tomorrow: { first: null } }) === "آخر محاضرة تنتهي 21:15 · لا محاضرات غداً",
    "T6 محاضرةٌ بعد الثامنة (دوامٌ أطول): لا «انتهى اليوم» وهي جارية");
  check(skyAfterHours("night", night, today, {}) === "انتهى اليوم", "T7 بلا خبرٍ عن الغد لا يُدّعى «لا محاضرات غداً»");
  check(skyAfterHours("night", night, today, { tomorrow: { first: { startTime: "8:5", endTime: "9:00", courseName: null, courseCode: "MTH 100" } } }) === "انتهى اليوم · أول محاضرة غداً 08:05 — MTH 100",
    "T8 بلا اسم مقرر: رمزه، والساعة HH:MM");
  check(skyAfterHours("predawn", at(6, 30), today) === "أول محاضرة اليوم 08:00 — مبادئ الإحصاء", "T9 قبل الفجر: أول محاضرة اليوم، أبكرها لا أولها في القائمة");
  check(skyAfterHours("predawn", at(0, 0), []) === "لا محاضرات اليوم" && skyAfterHours("predawn", at(6, 30), [], { weekend: true }) === "اليوم عطلة", "T10 قبل الفجر بلا محاضرات، وفي العطلة");
  check(skyAfterHours("day", at(12, 0), today, { tomorrow: { first } }) === "", "T11 النهار: جملته skySentence لا هذا السطر");
  const all = [skyAfterHours("night", night, today, { tomorrow: { first } }), skyAfterHours("predawn", at(6, 30), today)].join(" ");
  check(!/[٠-٩]/.test(all), "T12 أرقامٌ لاتينية كبقية الواجهة");
  check(skyFirstHour(today) === 8 && skyFirstHour([{ startTime: "13:40", endTime: "15:00" }]) === 13 && skyFirstHour([]) === null && skyFirstHour([{ startTime: "06:00", endTime: "07:00" }]) === null,
    "T13 مبنى أول محاضرة: ساعتها على الشريط، ولا شيء خارجه");
}

/* ── S: التوصيل ── */
{
  const dash = read("src/components/Dashboard.tsx");
  check(/const kuwait=kuwaitNow\(now\);/.test(dash) && /const nowMinutes=kuwait\.minute;/.test(dash) && !/const nowMinutes=now\.getHours\(\)/.test(dash),
    "S1 الرئيسية تقرأ دقيقة الكويت لا دقيقة الجهاز");
  check(/function useMinuteClock\(\)/.test(dash) && /const now=useMinuteClock\(\);/.test(dash) && /visibilitychange/.test(dash),
    "S2 الساعة تدقّ كل دقيقة وعند العودة إلى الواجهة: الشريط ينتقل عند 20:00 و08:00 والصفحة مفتوحة");
  check(/data-face=\{skyFaceNow\}/.test(dash) && /className="sky-stars"/.test(dash) && /className="sky-glow"/.test(dash),
    "S3 الشريط يحمل وجهه ويرسم النجوم ووهج الفجر خارج النهار");
  check(/const skyShown=today\.length>0\|\|skyFaceNow==="night";/.test(dash) && /deck-today\$\{skyShown\?"":" is-empty"\}/.test(dash),
    "S4 الليل يُرسم ولو خلا اليوم: لا يختفي الشريط بعد الثامنة");
  check(/skyOrb\?<span className=\{`sky-sun/.test(dash), "S5 القمر خارج النهار لا يشترط ساعات الدوام (nowVisible)");
  check(/skyAfterHours\(skyFaceNow,nowMinutes,today,\{weekend:Boolean\(data\?\.weekend\),tomorrow:data\?\.tomorrow\}\)/.test(dash),
    "S6 سطر الليل من الغد الذي يعيده الخادم");
  /* بعد منتصف ليل الكويت والصفحة مفتوحة: لا تبقى صفوف الأمس «أول محاضرة اليوم» ولا «الجارية» بعد الثامنة. */
  const effect = dash.slice(dash.indexOf("const dayRefetch=useRef(false);"), dash.indexOf("const dayRefetch=useRef(false);") + 700);
  check(/setData\(d\);setDataDay\(askedDay\);/.test(dash) && /if\(!dataDay\|\|dataDay===kuwait\.day\|\|dayRefetch\.current\)return;/.test(effect)
    && /fetch\(`\/api\/dashboard/.test(effect) && !/setData\(null\)/.test(effect) && /\[dataDay,kuwait\.day,kuwait\.minute,termRequest\]/.test(effect),
    "S13 تغيّر يوم الكويت يعيد قراءة /api/dashboard بصمت (بلا هيكل)، ويُعاد كل دقيقة إن تعثّر");
  check(dash.indexOf("const now=useMinuteClock();") > 0 && dash.indexOf("const now=useMinuteClock();") < dash.indexOf("const dayRefetch=useRef(false);"),
    "S14 الساعة قبل القراءة، فيومُ البيانات يُقارن بيوم الكويت الحالي");
  check(/const greeting=kuwait\.minute<12\*60\?/.test(dash) && /timeZone:"Asia\/Kuwait"/.test(dash) && /const dateValue=kuwait\.day;/.test(dash),
    "S15 التحية والتاريخ بساعة الكويت ويومها لا بمنطقة الجهاز");
  check(/if\(document\.visibilityState!=="hidden"\)setNow\(new Date\(\)\);arm\(\);/.test(dash), "S16 الصفحة المخفية لا تُرسم كل دقيقة؛ wake يلحق الوقت");
  const routes = read("src/server/routes/dashboardRoutes.ts");
  const route = routes.slice(routes.indexOf('app.get("/api/dashboard"'), routes.indexOf('app.get("/api/journey"'));
  check(/DAY_KEYS\[\(weekday \+ 1\) % 7\]/.test(route) && /tomorrow: \{/.test(route), "S7 /api/dashboard يعيد الغد: يوم الكويت التالي");
  check(/const visibleTableRows = daySchedules\.filter\(visibleToReader\);/.test(route) && /Boolean\(row\[tomorrowKey\]\) && visibleToReader\(row\)/.test(route),
    "S8 الغد بقاعدة «اليوم» نفسها (نطاق القارئ، والنهائي للعميدين)");
  check(!/instructorName/.test(route.slice(route.indexOf("tomorrow: {"), route.indexOf("tomorrow: {") + 600)), "S9 الغد بلا اسم أستاذ: المقرر والوقت فقط");
  const css = read("src/styles/103-sky-strip.css");
  check(/\[data-face="night"\],\[data-face="predawn"\]\) \.daybar-track\{/.test(css) && /:root\[data-theme="dark"\] \.dashboard-page \.sky-strip\{\s*--sky-midnight/.test(css),
    "S10 للّيل والفجر سماءٌ في النهاري والليلي");
  check(/@media \(prefers-reduced-motion:no-preference\)\{\s*\.dashboard-page \.sky-strip\[data-face="night"\] \.sky-stars\{animation/.test(css),
    "S11 تلألؤ النجوم مع الحركة وحدها؛ ومع تقليل الحركة ساكنة");
  check(/\.dashboard-page \.sky-stars,\.dashboard-page \.sky-glow\{display:none\}/.test(css), "S12 الطباعة بلا طبقات الليل");
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
