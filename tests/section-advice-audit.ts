/**
 * ── «افتح شعبة»: أيُّ شعبٍ تُفتح ولماذا ومتى ─────────────────────────────────────
 *   A1 امتلأت كلُّ شعبه: شعبةٌ جديدة؛ وبقي مقعدٌ في إحداها: لا.
 *   A2 البديلُ الممتلئ ليس بديلاً: ما بقي فيه مقعد يتداخل كلُّه مع قرينه، فشعبةٌ من أحدهما لا كليهما.
 *   A3 مقررٌ يسدّ على اثنين تُفتح منه واحدةٌ تفكّهما، والممتلئُ المفتوحُ له يفكّ مجموعته.
 *   A4 الوقتُ من أوقات القسم وبمجموع ساعاته، ولا يتداخل مع ما يُؤخذ معه ولا مع اقتراحٍ قبله.
 *   A6 كلُّ تنبيهٍ في شارة الشريط له سطرٌ هنا، ومعه شعبُه المتداخلة وأوقاتها.
 *   A7 الإحصائيةُ سقف: تمنع الشعبة حين لا يملأ الباقون نصفها، ولا تزيد العددَ أبداً، وتنقل موعداً بدل الفتح.
 *   A5 ما أُضيف إلى الجدول بعد الكشف يُطرح؛ وبلا كشفٍ يبقى التعارض وحده؛ وما تُجوهل يُترك.
 */
import fs from "node:fs";
import { sectionAdvice } from "../src/utils/sectionAdvice";
import { openingSetsOf, stuckItems } from "../src/utils/openingSets";
import type { DemandNeed, EnrollRow } from "../src/utils/enrollmentReport";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 700)); }
};
const courses = [
  { id: 1, code: "0109212", name: "إنتاج الشفافيات" }, { id: 2, code: "0109224", name: "إنتاج اللوحات" },
  { id: 3, code: "0109230", name: "التصوير" }, { id: 4, code: "0109305", name: "المجسمات" },
];
let serial = 0;
const row = (course: number, scode: string, days: string, start: string, end: string) => ({
  id: ++serial, AdCourseId: course, SCode: scode, fstarttime: start, fendtime: end,
  fsunday: days.includes("s"), fmonday: days.includes("m"), ftuesday: days.includes("t"), fwednesday: days.includes("w"), fthursday: days.includes("h"),
});
const seat = (code: string, section: string, enrolled: number, capacity = 25, waitlist = 0): EnrollRow => ({ code, crn: `${code}${section}`, section, capacity, enrolled, waitlist, campus: "", title: "" });
const pair = (a: number, b: number) => [{ courseIds: [a, b], blocked: [], level: 200, planLabel: "" }];
const base = { levelGroups: [], unlockGroups: [], unleveled: [1, 2, 3, 4], courses };

const full = sectionAdvice({ ...base, rows: [row(1, "501", "mw", "08:00", "09:20"), row(1, "502", "mw", "11:00", "12:20")], report: [seat("0109212", "501", 25), seat("0109212", "502", 26), seat("0109224", "501", 24), seat("0109224", "502", 25)] });
check(full.total === 1 && full.advice[0].name === "إنتاج الشفافيات" && full.advice[0].reasons.join() === "full" && full.advice[0].fills.length === 2, "A1 كل الشعب ممتلئة: افتح شعبة", full);
check(full.watch.length === 1 && full.watch[0].left === 1, "A1 بقي مقعد: يُراقب ولا يُفتح", full.watch);
const wait = sectionAdvice({ ...base, rows: [], report: [seat("0109212", "501", 25, 25, 30)] });
check(wait.total === 2 && wait.advice[0].reasons.join() === "full", "A1 ثلاثون في الانتظار بسعة 25: شعبتان", wait);

/* 501 تتداخل مع اللوحات، و502 بديلٌ لكنه ممتلئ. */
const rows = [row(1, "501", "mw", "08:00", "09:20"), row(1, "502", "mw", "11:00", "12:20"), row(2, "501", "mw", "08:00", "09:20"), row(3, "501", "mw", "12:30", "13:50")];
const roomy = [seat("0109212", "501", 5), seat("0109212", "502", 5), seat("0109224", "501", 5)];
const blockedByFull = [seat("0109212", "501", 5), seat("0109212", "502", 25), seat("0109224", "501", 5)];
check(sectionAdvice({ ...base, levelGroups: pair(1, 2), rows, report: roomy }).total === 0, "A2 له بديلٌ فيه مقاعد: لا شعبة");
const seats = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows, report: blockedByFull });
check(seats.total === 1 && seats.advice[0].reasons.join() === "clash" && !seats.advice[0].allTimes && seats.advice[0].peers.length === 1, "A2 بديله ممتلئ: شعبةٌ واحدة من أحدهما", seats);
const times = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: [rows[0], rows[2], rows[3]], report: [] });
check(times.total === 1 && times.advice[0].allTimes, "A2 كل الأوقات متداخلة، وبلا كشف", times);

const hub = [row(1, "501", "mw", "08:00", "09:20"), row(2, "501", "mw", "08:00", "09:20"), row(3, "501", "mw", "08:00", "09:20"), row(4, "501", "mw", "11:00", "12:20")];
const one = sectionAdvice({ ...base, levelGroups: [...pair(1, 2), ...pair(1, 3)], rows: hub, report: [] });
check(one.total === 1 && one.advice[0].courseId === 1 && one.advice[0].peers.length === 2, "A3 مقررٌ يسدّ على اثنين: شعبةٌ واحدة منه", one);
const covered = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: hub, report: [seat("0109212", "501", 25), seat("0109224", "501", 3)] });
check(covered.total === 1 && covered.advice[0].courseId === 1 && covered.advice[0].reasons.join() === "full", "A3 الممتلئ يُفتح له فينفكّ التعارض", covered);
const trio = sectionAdvice({ ...base, unlockGroups: [{ nextCourseId: 4, nextCourseName: "المجسمات", courseIds: [1, 2], blocked: [] }], rows: hub, report: [] });
check(trio.advice[0]?.peers[0]?.opens === "المجسمات", "A3 يقول ما يتأخر بسببه", trio);

const slot = one.advice[0].slots[0];
check(slot && slot.from === 660 && slot.to === 740 && slot.days.join() === "fmonday,fwednesday", "A4 الاثنين والأربعاء 11:00: من أوقات القسم وبلا تداخل", one.advice[0].slots);
const longer = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: [hub[0], hub[1], row(4, "501", "mw", "11:00", "13:00")], report: [] });
check(longer.total === 1 && longer.advice[0].slots.length === 0, "A4 لا وقت بمجموع ساعاته: لا يُخترع وقت", longer);
const both = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: [...hub, row(4, "502", "mw", "14:00", "15:20")], report: [seat("0109212", "501", 25), seat("0109224", "501", 25)] });
const [x, y] = both.advice.map(item => item.slots[0]);
check(both.total === 2 && x && y && x.from !== y.from, "A4 اقتراحان لمقررين يُؤخذان معاً لا يتداخلان", both);

const after = sectionAdvice({ ...base, rows: [row(1, "501", "mw", "08:00", "09:20"), row(1, "502", "mw", "11:00", "12:20")], report: [seat("0109212", "501", 25)] });
check(after.total === 0 && after.settled.join() === "إنتاج الشفافيات", "A5 أُضيفت شعبةٌ بعد الكشف: كفته", after);
check(sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: hub, report: [], skip: new Set(["1,2"]) }).total === 0, "A5 ما تُجوهل يُترك");
check(sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: [hub[0]], report: [] }).total === 0, "A5 قرينٌ غير مطروح: لا حكم");
check(sectionAdvice({ ...base, unleveled: [], rows: [], report: [seat("0109212", "501", 25)] }).total === 0, "A5 مقررٌ ليس في «تُؤخذ معاً» لا يُذكر");

const lookup = (id: number) => courses.find(course => course.id === id);
const unlock = [{ nextCourseId: 4, nextCourseName: "المجسمات", courseIds: [1, 2], blocked: [] }];
for (const [label, report] of [["بلا كشف", []], ["والأول ممتلئ", [seat("0109212", "501", 25), seat("0109224", "501", 3)]], ["وكل الجدول ممتلئ وفي الكشف شعبةٌ غيرها", [seat("0109212", "501", 25), seat("0109212", "509", 1), seat("0109224", "501", 25), seat("0109224", "509", 1)]]] as Array<[string, EnrollRow[]]>) {
  const levels = [...pair(1, 2), ...pair(1, 3)], alerts = stuckItems(openingSetsOf(unlock, hub, lookup), levels, hub, lookup);
  const told = sectionAdvice({ ...base, levelGroups: levels, unlockGroups: unlock, rows: hub, report, stuck: alerts });
  check(alerts.length === 2 && alerts.every(alert => told.advice.some(item => item.alerts.includes(alert.key) && item.peers.length && item.clashes.length)), `A6 كل تنبيه له سطرٌ وشعبٌ متداخلة: ${label}`, told);
}
check(one.advice[0].clashes.length === 2 && one.advice[0].clashes[0].when[0].days.length === 2 && one.advice[0].clashes[0].when[0].from === 480, "A6 الشعبتان بأيامهما ووقتهما في سطرٍ واحد", one.advice[0].clashes);

const need = (code: string, students: number): DemandNeed => ({ code, name: "", students, graduates: 0, cap: 25 });
const packed = [seat("0109212", "501", 25), seat("0109212", "502", 25)];
const asked = (students: number, report: EnrollRow[] = packed) => sectionAdvice({ ...base, rows: [], report, needs: [need("0109212", students)] });
check(asked(53).total === 0 && asked(53).spare[0]?.left === 3, "A7 بقي ثلاثة: لا شعبة، بل ثلاثة مقاعد", asked(53));
check(asked(62).total === 0 && asked(63).total === 1, "A7 الحدُّ نصفُ الشعبة: 12 لا، و13 نعم");
check(asked(50).total === 0 && asked(50).spare[0]?.left === 0 && asked(30).spare[0]?.left === 0, "A7 المقاعد تكفي من يحتاجه: لا شعبة");
check(asked(200).total === 1 && asked(200).advice[0].left === 150 && asked(200).advice[0].need === 200, "A7 الإحصائيةُ لا تزيد العدد: من يحتاجه ليس من سيسجّله", asked(200));
check(asked(50, [seat("0109212", "501", 25, 25, 30)]).total === 1 && asked(20, [seat("0109212", "501", 25, 25, 30)]).total === 1, "A7 المنتظرون حاجةٌ ثابتة وإن قلّت الإحصائية");
check(sectionAdvice({ ...base, rows: [], report: packed, needs: [need("0109999", 1)] }).total === 1, "A7 مقررٌ ليس في الإحصائية: الحكمُ من الكشف وحده");
const shift = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows, report: blockedByFull, needs: [need("0109212", 40), need("0109224", 20)] });
check(shift.total === 0 && shift.advice.length === 1 && shift.advice[0].move && shift.advice[0].move.enrolled === 5 && shift.advice[0].move.rowId > 0 && shift.advice[0].slots.length === 1, "A7 تعارضٌ والمقاعد تكفي: انقل أقلَّ الشعب طلبة", shift);
const grow = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows, report: blockedByFull, needs: [need("0109212", 90), need("0109224", 90)] });
check(grow.total === 1 && !grow.advice[0].move, "A7 تعارضٌ والمقاعد لا تكفي: شعبةٌ جديدة", grow);
const early = sectionAdvice({ ...base, levelGroups: pair(1, 2), rows: [rows[0], rows[2], rows[3]], report: [], needs: [need("0109212", 20), need("0109224", 20)] });
check(early.total === 0 && early.advice[0].move?.enrolled === null, "A7 وبلا كشف: السعةُ من المقرر", early);

const screen = fs.readFileSync("src/components/TakenTogether.tsx", "utf8"), face = fs.readFileSync("src/components/SectionAdvice.tsx", "utf8");
check(/<SectionAdvice /.test(screen) && !/<OpeningSets |tt-summary|tt-strip/.test(screen), "الجوابُ وحده: لا مستوياتَ ولا شريطَ أسبوعٍ ولا عددَ كل التداخلات");
check(/\{open \? <Proof /.test(face) && /onIgnore\(item\.alerts\)/.test(face) && /onRestore\(row\.key\)/.test(face), "الدليلُ بضغطة، و«تجاهل» في سطره ويُعاد");
check(/plan\?\.hasGeneral/.test(screen) && /needsOfTrack\(/.test(screen), "الإحصائيةُ العامة لمسار الكلية وحدها، لا إحصائيةُ الخريجين");
const css = fs.readFileSync("src/components/section-advice.css", "utf8");
check(!/#[0-9a-f]{3,6}\b(?![^(]*\))/i.test(css.replace(/var\([^)]*\)/g, "")), "الألوان من رموز البرنامج وحدها");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
