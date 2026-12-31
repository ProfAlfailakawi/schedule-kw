/**
 * ── حساب «تُؤخذ معاً» ─────────────────────────────────────────────────────────
 *   T1 مجموعةٌ لكل مستوى بمقرراتها مرتبةً برقمها، والمستوى واسم الصحيفة معها.
 *   T2 التداخل: يومٌ واحد ووقتٌ متداخل بين شعبتين من مقررين في المجموعة؛ والتلاصق ليس تداخلاً.
 *   T3 «باقٍ توزيع»: تركيبةُ شعبتين بلا تداخل؛ وإن تداخلت كلُّها فلا.
 *   T4 زوجٌ بينهما سلسلةُ مسبقات لا يُعدّ؛ وصفوفُ «وضع تجربة» لا تُعدّ.
 *   T5 الإجباريُّ بلا مستوى يُذكر وحده؛ والشاشةُ في «التخطيط» بجانب «كل المقررات».
 */
import fs from "node:fs";
import { takenTogetherView, clockOf } from "../src/utils/takenTogether";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 600)); }
};
const info: Record<number, { code: string; name: string }> = {
  1: { code: "0109212", name: "إنتاج الشفافيات" }, 2: { code: "0109224", name: "إنتاج اللوحات" }, 3: { code: "0109230", name: "التصوير" }, 4: { code: "0109305", name: "مقرر" },
};
const row = (id: number, course: number, scode: string, days: string[], start: string, end: string) => ({
  id, AdCourseId: course, SCode: scode, fstarttime: start, fendtime: end,
  fsunday: days.includes("s"), fmonday: days.includes("m"), ftuesday: days.includes("t"), fwednesday: days.includes("w"), fthursday: days.includes("h"),
});
const groups = [{ courseIds: [2, 1, 3], blocked: [[1, 3]], level: 200, planLabel: "الصحيفة الجديدة" }];
const rows = [
  row(10, 1, "1", ["s", "t"], "10:00", "11:50"),
  row(11, 1, "2", ["m", "w"], "08:00", "09:50"),
  row(20, 2, "1", ["s", "t"], "11:00", "12:50"),
  row(30, 3, "1", ["s"], "10:00", "11:00"),
  row(40, 2, "9", ["h"], "11:50", "13:00"),
  row(-123456, 2, "5", ["m"], "08:00", "09:00"),
];
const view = takenTogetherView(groups, [4], rows, id => info[id]);
const [group] = view.groups;
check(group.level === 200 && group.planLabel === "الصحيفة الجديدة" && group.courses.map(c => c.id).join() === "1,2,3", "T1 المجموعة بمستواها وصحيفتها، والمقررات برقمها", group.courses.map(c => c.id));
const pair12 = group.pairs.find(p => p.a === 1 && p.b === 2)!;
check(pair12.clashes.length === 2 && pair12.clashes.every(c => c.from === 660 && c.to === 710), "T2 الأحد والثلاثاء 11:00–11:50 تداخلان", pair12.clashes);
check(!group.pairs.some(p => p.clashes.some(c => c.day === "fthursday")), "T2 الشعبة 9 بعد انتهاء الأولى ولا تتداخل مع غيرها");
check(pair12.free, "T3 الشعبة 2 من الشفافيات صباحاً: باقٍ توزيعٌ بلا تداخل");
const stuck = takenTogetherView([{ courseIds: [1, 2], blocked: [] }], [], [rows[0], rows[2]], id => info[id]);
check(!stuck.groups[0].pairs[0].free && stuck.clashCount === 2, "T3 شعبةٌ واحدة لكلٍّ ومتداخلتان: لا توزيع", stuck.groups[0].pairs[0]);
check(!group.pairs.some(p => (p.a === 1 && p.b === 3) || (p.a === 3 && p.b === 1)), "T4 زوج السلسلة لا يُعدّ");
check(!group.courses.find(c => c.id === 2)!.sections.some(s => s.code === "5"), "T4 صفُّ التجربة لا يُعدّ");
check(view.unleveled.map(c => c.id).join() === "4" && view.courseCount === 3 && view.clashCount === group.clashCount, "T5 بطاقة «بلا مستوى» والعدّادات", view);
check(clockOf(605) === "10:05", "الساعة تُكتب بخانتين");
const transfer = fs.readFileSync("src/components/ScheduleTransfer.tsx", "utf8");
check(transfer.indexOf('goTab("planning")}') < transfer.indexOf('goTab("together")}') && transfer.indexOf('goTab("together")}') < transfer.indexOf('goTab("courses")}') && transfer.indexOf('goTab("courses")}') < transfer.indexOf('id="transfer-group-people"') && /tab === "together" \|\|/.test(transfer), "T5 اللسان في «التخطيط» بين «تخطيط الشعب» و«كل المقررات»");
const css = fs.readFileSync("src/components/taken-together.css", "utf8");
check(!/#[0-9a-f]{3,6}\b(?![^(]*\))/i.test(css.replace(/var\([^)]*\)/g, "")), "الألوان من رموز البرنامج وحدها");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
