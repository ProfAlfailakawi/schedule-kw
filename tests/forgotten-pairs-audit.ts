/**
 * ── «نزل أحدهما وبقي الآخر» ─────────────────────────────────────────────────
 *   F1 نزل أحدهما ومعاً يفتحان مقرراً: يُذكر الآخر وما يفتحانه. ونزلا معاً، أو لم ينزل أيٌّ منهما: صمت.
 *   F2 ما أُغلق طرحه أو أُجّل، وما لم يصل إليه الطلبة، وما ليس من مقررات الكلية: صمت. و«افتحه للطرح» يعيده.
 *   F3 المستوى وحده سطرٌ هادئ (level)، ومن له الصلتان يُذكر بالأقوى مرةً واحدة. وسلسلةُ المسبقات ليست قرابة.
 *   F4 سجلّان بالرقم القصير نفسه مقررٌ واحد؛ وشعبةٌ بلا وقتٍ مُنزَّلة؛ وصفُّ «وضع تجربة» ليس تنزيلاً.
 *   F5 الوقتُ من أوقات القسم، بساعات القرين، ولا يتعارض معه ولا مع اقتراحٍ قبله.
 *   F6 «تجاهل» في المفاتيح نفسها، والشارةُ تعدّ الأقوى وحده.
 */
import fs from "node:fs";
import { forgottenCourses } from "../src/utils/forgottenPairs";
import { slotsForMissing } from "../src/utils/sectionAdvice";
import { readIgnored, writeIgnored } from "../src/utils/openingSets";
import type { OfferingSnapshot } from "../src/utils/prepublishReach";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 700)); }
};
const courses = [
  { id: 1, code: "0109212", name: "تصميم وإنتاج الشفافيات" }, { id: 2, code: "0109224", name: "تصميم وإنتاج اللوحات" },
  { id: 3, code: "0109230", name: "التصوير" }, { id: 4, code: "0109305", name: "تصميم وإنتاج المجسمات" }, { id: 5, code: "0209224", name: "اللوحات" },
];
const info = (id: number) => courses.find(course => course.id === id);
let serial = 0;
const row = (course: number, days: string, start: string, end: string, more: object = {}) => ({
  id: ++serial, AdCourseId: course, SCode: String(500 + serial), fstarttime: start, fendtime: end,
  fsunday: days.includes("s"), fmonday: days.includes("m"), ftuesday: days.includes("t"), fwednesday: days.includes("w"), fthursday: days.includes("h"), ...more,
});
type Reach = NonNullable<OfferingSnapshot["reach"]>;
const offering = (states: Record<number, string> = {}, locked: number[] = [], ids = [1, 2, 3, 4]): OfferingSnapshot => ({
  doc: { id: "1:1:1", collegeId: 1, sectionId: 1, termId: 1, display: "fade", courses: Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { courseId: Number(id), state }])) } as unknown as OfferingSnapshot["doc"],
  reach: { courses: Object.fromEntries(locked.map(id => [id, { state: "locked" }])) as unknown as Reach["courses"], sheets: [] },
  courses: courses.filter(course => ids.includes(course.id)),
});
const opens = [{ nextCourseId: 4, nextCourseName: "تصميم وإنتاج المجسمات", courseIds: [1, 2], blocked: [] as number[][] }];
const level = [{ courseIds: [1, 2, 3], blocked: [] as number[][], level: 200, planLabel: "" }];
const base = { unlockGroups: opens, levelGroups: [], info, offering: offering() };
const one = [row(1, "mw", "08:00", "09:20")], both = [...one, row(2, "mw", "11:00", "12:20")];

const [hit, ...rest] = forgottenCourses({ ...base, rows: one });
check(hit && !rest.length && hit.courseId === 2 && hit.kind === "opens" && hit.name === "اللوحات" && hit.opens.join() === "المجسمات" && hit.peers[0].name === "الشفافيات" && hit.peers[0].sections === 1, "F1 نزلت الشفافيات: تُذكر اللوحات وما تفتحانه", hit);
check(!forgottenCourses({ ...base, rows: both }).length && !forgottenCourses({ ...base, rows: [] }).length && !forgottenCourses({ ...base, rows: [row(3, "s", "08:00", "09:20")] }).length, "F1 نزلا معاً، أو لم ينزل أيٌّ منهما: صمت");

for (const state of ["closed", "future"]) check(!forgottenCourses({ ...base, rows: one, offering: offering({ 2: state }) }).length, `F2 حالة الطرح ${state}: صمت`);
check(!forgottenCourses({ ...base, rows: one, offering: offering({}, [2]) }).length, "F2 لم يصل إليه الطلبة: صمت");
check(!forgottenCourses({ ...base, rows: one, offering: offering({}, [], [1, 3, 4]) }).length, "F2 ليس من مقررات الكلية المفتوحة: صمت");
check(forgottenCourses({ ...base, rows: one, offering: null }).length === 1, "F2 بلا حالة الطرح: مرشّحٌ فقط، تُطلب له الحالة");

const mixed = forgottenCourses({ ...base, levelGroups: level, rows: one });
check(mixed.map(item => `${item.courseId}:${item.kind}`).join() === "2:opens,3:level" && mixed[1].level === 200, "F3 الأقوى أولاً ومرةً واحدة، والمستوى بعده", mixed);
check(!forgottenCourses({ ...base, unlockGroups: [], levelGroups: [{ ...level[0], courseIds: [1, 2], blocked: [[1, 2]] }], rows: one }).length, "F3 أحدهما مسبقٌ للآخر: لا يُؤخذان معاً");

check(!forgottenCourses({ ...base, rows: [...one, row(5, "mw", "11:00", "12:20")], offering: offering({}, [], [1, 2, 3, 4, 5]) }).length, "F4 نزل على سجلّه الآخر بالرقم 224: ليس منسياً");
check(!forgottenCourses({ ...base, rows: [...one, row(2, "", "", "")] }).length, "F4 شعبةٌ بلا وقتٍ بعدُ مُنزَّلة");

check(!forgottenCourses({ ...base, rows: [{ ...one[0], id: -1 }] }).length, "F4 صفُّ «وضع تجربة» ليس تنزيلاً");

const wide = [...one, row(3, "mw", "11:00", "12:20"), row(3, "st", "10:00", "11:00")];
const slot = slotsForMissing([2], { levelGroups: [], unlockGroups: opens, rows: wide, info }).get(2);
check(slot && slot.from === 660 && slot.days.join() === "fmonday,fwednesday", "F5 الاثنين والأربعاء 11:00: بساعات القرين وبلا تعارض", slot);
check(!slotsForMissing([2], { levelGroups: [], unlockGroups: opens, rows: one, info }).size, "F5 لا وقت يناسب: يُترك للقسم");
const twoLeft = slotsForMissing([2, 3], { levelGroups: level, unlockGroups: [], rows: [...one, row(4, "mw", "11:00", "12:20"), row(4, "mw", "12:30", "13:50")], info });
check(twoLeft.size === 2 && twoLeft.get(2)!.from !== twoLeft.get(3)!.from, "F5 اقتراحان يُؤخذان معاً لا يتداخلان", [...twoLeft]);

const apart = slotsForMissing([2], { levelGroups: [], unlockGroups: opens, rows: [...one, row(3, "mw", "11:00", "12:20"), row(3, "mw", "12:30", "13:50")], info, proposed: [{ courseId: 1, slots: [{ days: ["fmonday", "fwednesday"], from: 660, to: 740 }] }] }).get(2);
check(apart?.from === 750, "F5 لا يُقترح له وقتُ شعبةٍ جديدة من قرينه", apart);

const crowded = [...one, row(1, "mw", "09:30", "10:50"), row(3, "mw", "12:30", "13:50")];
const steered = slotsForMissing([2], { levelGroups: [], unlockGroups: opens, rows: crowded, info, proposed: [{ courseId: 1, slots: [{ days: ["fmonday", "fwednesday"], from: 750, to: 830 }] }] }).get(2);
check(steered && steered.from !== 750, "F5 ولو كان كلُّ وقتٍ آخر يتعارض مع شعبةٍ قائمة منه", steered);

const memory = new Map<string, string>(), store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value) };
writeIgnored(store, 1, 1, hit.key, true, [hit.key]);
check(readIgnored(store, 1, 1).has(hit.key), "F6 «تجاهل» يُحفظ على الجهاز");
const read = (file: string) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const badge = read("src/components/OpeningSets.tsx"), screen = read("src/components/TakenTogether.tsx");
check(/seek = useMemo\(\(\) => \(\{ unlockGroups: facts\.unlockGroups, levelGroups: \[\]/.test(badge), "F6 الشارة لا تعدّ المستوى وحده");
check(/suspect && offering \?/.test(badge) && /rows && offering \? forgottenCourses/.test(screen), "F6 لا تنبيه قبل قراءة حالة الطرح");

console.log(`\n${passed} نجح، ${failed} فشل`);
if (failed) process.exit(1);
