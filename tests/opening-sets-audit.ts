/**
 * ── «يُفتح بها»: ما يُؤخذ معًا فيفتح مقرراً تالياً ──────────────────────────────
 *
 *   O1 مثال المالك بمواعيد كشف البنات: الشفافيات (2) × اللوحات (5) ← المجسمات: 9 من 10، وتداخلٌ واحد 501/503.
 *   O2 التركيبةُ شعبةٌ من كل مقرر: ثلاثةٌ لا يتداخل كلُّ اثنين منها دائماً، ومع ذلك لا طريق إليها كلها.
 *   O3 لا يُعدّ في الشارة إلا ما بلا طريق؛ والمستوى الواحد كذلك، ولا يُذكر الزوجُ مرتين.
 *   O4 سطرُ الحفظ يسمّي الشعبتين وما تفتحان، ولا يذكر تداخلاً لا يخصّ الشعبة المحفوظة.
 *   O5 «تجاهل» لهذا التداخل بعينه: تغيّرُ وقتٍ يعيده، وما حُلّ يُنسى.
 *   O6 «موعد» يحسب الوقتَ المكتوب لا المحفوظ.   O7 مواعيد الكشف صفوفٌ بأيامها.
 *   O8 الشاشات تعرضها بلا منعٍ ولا كتابة.
 */
import fs from "node:fs";
import { clashLines, openingKey, openingLine, openingSetsOf, openingsWithCandidate, readIgnored, reportSlotRows, stuckItems, togetherSaveNote, writeIgnored } from "../src/utils/openingSets";
import { reportIds, seatHintOf } from "../src/utils/reportCourses";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 700)); }
};
const DAYS = ["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"];
const names: Record<number, { code: string; name: string }> = {
  237: { code: "0109237", name: "الشفافيات" }, 258: { code: "0109258", name: "اللوحات" }, 334: { code: "0109334", name: "المجسمات" }, 3: { code: "0109003", name: "ثالث" },
};
const info = (id: number) => names[id];
let next = 0;
const row = (course: number, section: string, day: number, start: string, end: string) => ({ id: ++next, AdCourseId: course, SCode: section, fstarttime: start, fendtime: end, [DAYS[day - 1]]: true });
const rows: any[] = [
  row(237, "501", 1, "12:00", "15:50"), row(237, "502", 4, "12:00", "15:50"),
  row(258, "501", 2, "12:30", "16:20"), row(258, "502", 2, "08:00", "11:50"), row(258, "503", 1, "12:00", "15:50"), row(258, "504", 2, "14:00", "17:50"), row(258, "505", 3, "12:00", "15:50"),
];
const unlock = [{ nextCourseId: 334, nextCourseName: "المجسمات", courseIds: [237, 258], blocked: [] as number[][] }] as any;
const [set] = openingSetsOf(unlock, rows, info);
check(set.free === 9 && set.total === 10 && set.state === "some" && openingLine(set) === "9 من 10 بلا تداخل", "O1 تسعٌ من عشر", set);
check(set.clashes.length === 1 && set.clashes[0].aSection === "501" && set.clashes[0].bSection === "503" && set.nextName === "المجسمات", "O1 والتداخل 501/503 وحده", set.clashes);
const twice = clashLines(openingSetsOf(unlock, [{ ...row(237, "1", 2, "11:00", "12:20"), fwednesday: true }, { ...row(258, "1", 2, "11:00", "12:20"), fwednesday: true }], info)[0].clashes);
check(twice.length === 1 && twice[0].when.length === 1 && twice[0].when[0].days.join() === "fmonday,fwednesday", "O1 شعبتان في يومين: سطرٌ واحد", twice);
check(openingSetsOf([unlock[0], { ...unlock[0], courseIds: [258, 237] }], rows, info).length === 1, "O1 الصحيفتان بالمجموعة نفسها: بطاقةٌ واحدة");
check(openingSetsOf(unlock, rows.filter(item => item.AdCourseId === 237), info)[0].state === "unoffered", "O1 مقررٌ بلا شعبة: لا حكم");

/* كلُّ اثنين لهما بديل، والثلاثة معاً لا: 237 {أ،ب}، 258 {أ،ب}، 3 {أ،ب} بخانتي وقتٍ فقط. */
const two = [237, 258, 3].flatMap(course => [row(course, "1", 1, "08:00", "08:50"), row(course, "2", 1, "09:00", "09:50")]);
const trio = [{ nextCourseId: 334, nextCourseName: "المجسمات", courseIds: [237, 258, 3], blocked: [] }] as any;
const [locked] = openingSetsOf(trio, two, info);
check(locked.pairs.every(pair => pair.free) && locked.state === "stuck" && locked.free === 0, "O2 كلُّ زوجٍ له بديل ولا طريق للثلاثة", locked);
check(openingSetsOf([{ ...trio[0], blocked: [[237, 3]] }], two, info)[0].state === "some", "O2 زوجٌ بينهما سلسلة مسبقات لا يُعدّ");

const tight = rows.filter(item => (item.AdCourseId === 237 && item.SCode === "501") || (item.AdCourseId === 258 && item.SCode === "503"));
const level = [{ courseIds: [237, 258], blocked: [], level: 200, planLabel: "" }] as any;
const stuckOf = (list: any[], levels: any[] = []) => stuckItems(openingSetsOf(unlock, list, info), levels, list, info);
check(stuckOf(rows, level).length === 0, "O3 التداخلُ الذي له بديل لا يُعدّ في الشارة");
check(stuckOf(tight, level).length === 1 && stuckOf(tight, level)[0].kind === "opening", "O3 ما بلا طريق يُعدّ مرةً واحدة ولو كان الزوجُ في مستوى واحد", stuckOf(tight, level));
check(stuckItems([], level, tight, info)[0]?.kind === "level", "O3 وزوجُ المستوى بلا بديل يُعدّ وحده");

const saved = (id: number, list = rows, levels: any[] = []) => togetherSaveNote(id, { unlockGroups: unlock, levelGroups: levels }, list, info);
const clashing = rows.find(item => item.AdCourseId === 258 && item.SCode === "503")!, calm = rows.find(item => item.AdCourseId === 258 && item.SCode === "505")!;
check(saved(clashing.id)?.text === "«اللوحات» 503 تتداخل مع «الشفافيات» 501، ومعاً تفتحان «المجسمات» · 9 من 10 بلا تداخل" && saved(clashing.id)?.tone === "some", "O4 السطر بأسمائه", saved(clashing.id));
check(saved(clashing.id, tight)?.tone === "stuck", "O4 وبلا بديل يشتدّ لونه");
check(saved(calm.id) === null && saved(999) === null, "O4 شعبةٌ لا تداخل لها: صمت");
check(/وتُؤخذان معًا/.test(togetherSaveNote(clashing.id, { unlockGroups: [], levelGroups: level }, rows, info)?.text || ""), "O4 ومقررا المستوى الواحد كذلك");

const memory = new Map<string, string>();
const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value) };
const key = stuckOf(tight)[0].key;
check(key === openingKey(openingSetsOf(unlock, tight, info)[0]), "O5 مفتاحُ البطاقة مفتاحُ الشارة");
writeIgnored(store, 1, 2, key, true, [key]);
check(readIgnored(store, 1, 2).has(key) && !readIgnored(store, 1, 3).size, "O5 يُحفظ لهذا القسم والفصل وحدهما");
const moved = tight.map(item => (item.AdCourseId === 258 ? { ...item, fstarttime: "13:00" } : item));
check(stuckOf(moved)[0].key !== key, "O5 تغيّر الوقت يعيد التنبيه");
writeIgnored(store, 1, 2, "x", false, []);
check(!readIgnored(store, 1, 2).size && readIgnored({ getItem: () => "{" }, 1, 2).size === 0, "O5 ما حُلّ يُنسى، والتالف لا يكسر");

const typed = openingsWithCandidate(unlock, tight, { ...clashing, id: -1, fsunday: false, ftuesday: true }, clashing.id, info);
check(typed.length === 1 && typed[0].state === "clear", "O6 الوقتُ المكتوب يحلّ محلّ المحفوظ", typed);
check(openingsWithCandidate(unlock, rows, { ...clashing, AdCourseId: 3 }, null, info).length === 0, "O6 مقررٌ لا يفتح شيئاً: لا سطر");

const report = [
  { code: "0109237", crn: "1", section: "501", capacity: 30, enrolled: 30, waitlist: 0, campus: "", title: "", meets: [{ days: [1, 3], from: 720, to: 950 }] },
  { code: "0109237", crn: "2", section: "502", capacity: 30, enrolled: 30, waitlist: 0, campus: "", title: "" },
  { code: "0109258", crn: "3", section: "501", capacity: 25, enrolled: 5, waitlist: 0, campus: "", title: "", meets: [{ days: [3], from: 900, to: 960 }] },
  { code: "0109258", crn: "4", section: "502", capacity: 50, enrolled: 5, waitlist: 0, campus: "", title: "", meets: [{ days: [5], from: 900, to: 960 }] },
];
const ids = reportIds(report, [{ id: 237, code: "0109237" }, { id: 258, code: "258" }]);
const slots = reportSlotRows(report, code => ids.get(code));
check(slots.length === 3 && slots[0].fsunday && slots[0].ftuesday && !slots[0].fmonday && slots[0].fstarttime === "12:00", "O7 أيامُ الكشف وأوقاته، وما بلا وقتٍ لا يُعدّ", slots);
const fromReport = openingSetsOf(unlock, slots, info)[0];
check(fromReport.total === 2 && fromReport.free === 1, "O7 والحساب على مواعيد الكشف", fromReport);
check(seatHintOf(set, report)?.name === "الشفافيات" && seatHintOf(set, report)?.seats === 60 && seatHintOf(set, report.slice(0, 2)) === null, "O7 أقلُّها مقاعد، ولا يُقال شيء إن غاب أحدها");

const read = (file: string) => fs.readFileSync(file, "utf8");
const screen = read("src/components/OpeningSets.tsx"), schedules = read("src/components/Schedules.tsx");
check(!/fetch\(/.test(screen) && /if \(!count \|\| !onOpen\) return null/.test(screen), "O8 لا تكتب شيئاً، والشارة تختفي بلا خبر");
check(/<TogetherBadge /.test(read("src/components/ApprovalBar.tsx")) && /<OpeningLines /.test(read("src/components/SameSlotHint.tsx")) && /<OpeningSets /.test(read("src/components/TakenTogether.tsx")) && /<OpeningSets /.test(read("src/components/EnrollmentScale.tsx")) && (schedules.match(/<TogetherSaveNote /g) || []).length === 2, "O8 في الشريط و«موعد» والشاشة والكشف وبعد الحفظ");
check(!/#[0-9a-f]{3,6}\b/i.test(read("src/styles/opening-sets.css").replace(/var\([^)]*\)/g, "")), "O8 الألوان من رموز البرنامج وحدها");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
