/**
 * ── بطاقة المحاضرة: القراراتُ النقيّة ──────────────────────────────────────────
 *   ١) الوقت بتوقيت الكويت، والجمعة والسبت عطلة، والمفتاحُ يطابق ما يبنيه التطبيق.
 *   ٢) المحاضرةُ الجارية ثم الأقرب، ونافذةُ البدء ساعةٌ.
 *   ٣) لا اسمَ مقرر ولا أستاذ ولا فصل في الحالة ولا في نص التنبيه.
 *   ٤) قاموسُ aps: التواريخ منذ 2001، stale-date لا يكون ماضياً، البدءُ يحمل النوعَ والسمات، والنهايةُ تحمل dismissal-date.
 *   ٥) planDevice: تحديثٌ ولا تنبيهَ لما لم يتغيّر، تنبيهُ تغيّر القاعة مرةً، الإلغاءُ بقراءتين، بطاقةٌ لا يعرفها الخادم تُترك.
 *   ٦) nextBoundary، ومفتاحُ الجهاز يموت بعدم الاستعمال.
 *   ٧) يقارن عقدَ JSON الذي يفكّه اختبارُ Swift (apple/NativeTests/Fixtures/live-lecture-contract.json) بما يولّده الخادمُ الآن، فيفشل إن اختلفا.
 *      لا يكتبه إلا عند طلبٍ صريح: UPDATE_LIVE_CONTRACT=1 npm run test:live-lecture-logic (ثم يُراجَع الفرقُ ويُحفظ مع الطلب).
 */
import fs from "node:fs";
import path from "node:path";
import {
  APPLE_REFERENCE_MS, CANCELLED_LINGER_S, DEVICE_KEY_IDLE_MS, MISSING_CONFIRM_MS, focusLecture, hashOf, keyExpired, keyRowId, kuwaitDayKey, kuwaitWeekday,
  lectureKey, lecturesOf, liveAlerts, liveAps, liveStateOf, nextBoundary, pausedToday, planDevice, toReferenceSeconds, withinStartWindow,
  type LiveCardRecord, type LiveLecture,
} from "../src/server/liveLecture";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};

// الأحد 2026-12-06 بتوقيت الكويت. 07:00 كويت = 04:00 UTC.
const SUNDAY = Date.UTC(2026, 11, 6, 4, 0, 0);
const at = (hour: number, minute = 0) => SUNDAY + ((hour - 7) * 60 + minute) * 60_000;
const rows = [
  { id: 11, AdCourseId: 1, fstarttime: "9:00", fendtime: "10:30:00", AdRoomCode: "B12", AdRoomHall: "قاعة ٣", fsunday: true },
  { id: 12, AdCourseId: 2, fstarttime: "11:00", fendtime: "12:00", AdRoomCode: "A1", AdRoomHall: "", fsunday: true },
  { id: 13, AdCourseId: 3, fstarttime: "13:00", fendtime: "14:00", AdRoomCode: "C2", fmonday: true },
  { id: 14, AdCourseId: 4, fstarttime: "10:76", fendtime: "11:00", fsunday: true },
];
const codes: Record<number, string> = { 1: "CS101", 2: "MATH202", 3: "PHYS303", 4: "X" };
const lectures = lecturesOf(rows, id => codes[id] || "", at(8));

check(kuwaitWeekday(SUNDAY) === 0 && kuwaitDayKey(SUNDAY) === "2026-12-06", "الأحد 2026-12-06 بتوقيت الكويت");
check(kuwaitDayKey(Date.UTC(2026, 11, 5, 21, 30)) === "2026-12-06", "21:30 UTC السبتُ يومُ الكويت الأحد (لا يوم الخادم)");
check(lectures.length === 2 && lectures[0].id === 11 && lectures[1].id === 12, "محاضراتُ الأحد مرتّبةً؛ صفُّ الاثنين وصفُّ الدقيقة 76 خارجها");
check(lectures[0].code === "CS101" && lectures[0].room === "B12 · قاعة ٣" && lectures[1].room === "A1", "الرمزُ والقاعة كما تعرضهما اللوحة");
check(lectures[0].key === `11@${Math.floor(at(9) / 1000)}` && keyRowId(lectures[0].key) === 11 && lectureKey(11, at(9)) === lectures[0].key, "المفتاح <id>@<ثوانٍ يونكس> كما في BriefLecture.key");
check(lecturesOf(rows, () => "", Date.UTC(2026, 11, 10, 4)).length === 0, "الجمعةُ عطلة: لا محاضرات");

const f1 = focusLecture(lectures, at(8, 30))!, f2 = focusLecture(lectures, at(9, 30))!, f3 = focusLecture(lectures, at(10, 45))!;
check(!f1.running && f1.lecture.id === 11 && f2.running && f2.lecture.id === 11 && !f3.running && f3.lecture.id === 12 && focusLecture(lectures, at(12, 0)) === null,
  "الجاريةُ ثم الأقرب بعدها ثم لا شيء");
check(withinStartWindow(f1, at(8, 30)) && !withinStartWindow(focusLecture(lectures, at(7, 0))!, at(7, 0)) && withinStartWindow(focusLecture(lectures, at(8, 0))!, at(8, 0)), "تبدأ البطاقةُ قبل المحاضرة بساعةٍ بالضبط ولا قبلها");

const state = liveStateOf(lectures[0], lectures, false);
check(Object.keys(state).sort().join() === "after,courseCode,end,english,room,start" && state.after === 1, "الحالةُ: رمزٌ وقاعةٌ وزمنان وعددُ ما بعدها ولغة، لا غير");
check(!/مقرر|أستاذ|فصل|instructor|term|courseName/i.test(JSON.stringify(state)), "لا اسمَ مقرر ولا أستاذ ولا فصل في الحالة");
check(state.start === (at(9) - APPLE_REFERENCE_MS) / 1000 && toReferenceSeconds(APPLE_REFERENCE_MS) === 0, "التواريخُ ثوانٍ منذ 2001 (كما يفكّ JSONDecoder في Swift)");
const shortGap = [{ ...lectures[0], end: at(10, 40) }, lectures[1]];
check(liveStateOf(shortGap[1], shortGap, false).previousEnd === toReferenceSeconds(at(10, 40)),
  "الفاصل القصير يحمل نهاية الوقت المجدول للمحاضرة السابقة");
const longNext = { ...lectures[1], start: lectures[1].start + 60_000 };
check(liveStateOf(longNext, [lectures[0], longNext], false).previousEnd === undefined,
  "الفاصل الأطول من 30 دقيقة لا يحمل إشارة الانتقال");
check(liveStateOf(shortGap[0], shortGap, false).previousEnd === undefined, "المحاضرة الأولى بلا انتقال سابق");
for (const alert of [liveAlerts.start(false), liveAlerts.room(false), liveAlerts.cancelled(false), liveAlerts.start(true), liveAlerts.room(true), liveAlerts.cancelled(true)]) {
  check(!/CS101|MATH|B12|A1|قاعة ٣/.test(alert.title + alert.body), `نصُّ التنبيه بلا رمزٍ ولا قاعة: ${alert.title}`);
}

// تفصيلُ التنبيه (١٩ ديسمبر): الرمزُ والقاعةُ والوقتُ، بلا اسم مقرر ولا أستاذ، وغيابُ البيانات يُرجع النصَّ العامّ
{
  const info = { code: "ENG202", room: "B3", previousRoom: "A1", startMs: Date.UTC(2026, 11, 20, 7, 0) };
  const startA = liveAlerts.start(false, info), roomA = liveAlerts.room(false, info), cancelA = liveAlerts.cancelled(false, info);
  check(startA.title === "محاضرتك القادمة: ENG202" && startA.body === "10:00 · قاعة B3", "تنبيهُ البدء: الرمز · الوقت · القاعة");
  check(roomA.title === "تغيّرت قاعة ENG202" && roomA.body === "من A1 إلى B3 · 10:00", "تنبيهُ تغيّر القاعة: من وإلى والوقت");
  check(cancelA.title === "أُلغيت محاضرة ENG202" && cancelA.body === "10:00", "تنبيهُ الإلغاء: الرمز والوقت");
  check(liveAlerts.start(true, info).title === "Next lecture: ENG202" && liveAlerts.room(true, info).body === "From A1 to B3 · 10:00", "ونسخةُ الإنجليزية");
  check(liveAlerts.start(false).body === "تبدأ خلال ساعة." && liveAlerts.room(false).title === "تغيّرت قاعة المحاضرة" && liveAlerts.cancelled(false).body === "افتح التطبيق للتفاصيل.", "بلا بيانات: النصُّ العامّ القديم");
  check(![startA, roomA, cancelA].some(alert => /مقرر|أستاذ|د\./.test(alert.title + alert.body.replace("محاضرة", ""))), "ولا اسمَ مقرر ولا أستاذ");
}

// aps
const now = at(8, 5);
const start = liveAps("start", state, lectures[0].end, { now, running: false, alert: liveAlerts.start(false), lecture: lectures[0].key, inputPushToken: true });
check(start.event === "start" && start["attributes-type"] === "NextLectureAttributes" && (start.attributes as any).lecture === lectures[0].key && start["input-push-token"] === 1, "البدء: النوعُ والسماتُ وطلبُ توكن التحديث");
check(start["stale-date"] === Math.floor(at(9) / 1000) && start["relevance-score"] === 50, "قادمةٌ: stale-date عند بدايتها فتنقلب الواجهةُ إلى «جارية» ولو لم يُفتح التطبيق");
const run = liveAps("update", liveStateOf(lectures[0], lectures, false), lectures[0].end, { now: at(9, 5), running: true });
check(run["stale-date"] === Math.floor(at(10, 30) / 1000) && run["relevance-score"] === 100 && !("alert" in run) && !("input-push-token" in run), "جاريةٌ: stale-date عند نهايتها، والأولويةُ أعلى، وبلا تنبيه");
const late = liveAps("update", state, lectures[0].end, { now: at(9, 45), running: false });
check((late["stale-date"] as number) > Math.floor(at(9, 45) / 1000), "stale-date لا يكون ماضياً أبداً");
const end = liveAps("end", liveStateOf(lectures[0], lectures, false, "cancelled"), lectures[0].end, { now, running: true, dismissInS: CANCELLED_LINGER_S, alert: liveAlerts.cancelled(false) });
check(end["dismissal-date"] === Math.floor(now / 1000) + CANCELLED_LINGER_S && !("stale-date" in end) && !("sound" in (end.alert as any)), "النهاية: dismissal-date، ولا stale-date");

// planDevice
const card = (over: Partial<LiveCardRecord> = {}): LiveCardRecord => ({ id: "c", activityId: "a", token: "ab".repeat(32), key: lectures[0].key, deviceHash: "d", createdAt: 0, updatedAt: 0, managed: true, ...over });
const base = { english: false, canStart: true, alreadyStarted: () => false };
const first = planDevice({ ...base, lectures, now: at(8, 5), card: card() });
check(first.kind === "update" && first.priority === 5 && !first.alert, "أولُ إرسالٍ لبطاقةٍ مسجَّلة: صامتٌ بأولوية 5");
const settled = first.kind === "update" ? first.hash : "";
check(planDevice({ ...base, lectures, now: at(8, 20), card: card({ lastHash: settled, lastRoom: lectures[0].room }) }).kind === "none", "لا جديدَ: لا إرسال");
const phase = planDevice({ ...base, lectures, now: at(9, 0), card: card({ lastHash: settled, lastRoom: lectures[0].room }) });
check(phase.kind === "update" && phase.priority === 5 && !phase.alert && phase.running, "من «قادمة» إلى «جارية»: صامتٌ بأولوية 5");
const moved = lecturesOf([{ ...rows[0], AdRoomCode: "Z9" }, rows[1]], id => codes[id], at(8));
const room = planDevice({ ...base, lectures: moved, now: at(8, 20), card: card({ lastHash: settled, lastRoom: lectures[0].room }) });
check(room.kind === "update" && room.alert?.title.includes(lectures[0].code) && room.alert?.body.includes("Z9") && room.priority === 10 && room.after?.roomChangedAt === at(8, 20) && room.card.roomChangedAt === undefined && room.card.lastRoom === undefined && room.state.changed === "room", "تغيّرُ القاعة: تنبيهٌ بلا قيمة القاعة وسطرُ «تغيّرت»");
const again = planDevice({ ...base, lectures: moved, now: at(8, 22), card: card({ lastHash: hashOf(room.kind === "update" ? room.state : state, false), lastRoom: "Z9 · قاعة ٣", alertedRoomAt: at(8, 20), roomChangedAt: at(8, 20) }) });
check(again.kind === "none" || !("alert" in again && again.alert), "القاعةُ نفسُها بعد التنبيه: لا تنبيهَ ثانياً");

const gone = lecturesOf([rows[1]], id => codes[id], at(8));
const miss1 = planDevice({ ...base, lectures: gone, now: at(8, 30), card: card() });
check(miss1.kind === "none" && miss1.card?.missingSince === at(8, 30), "غابت المحاضرة: قراءةٌ أولى تسجّل ولا تلغي");
check(planDevice({ ...base, lectures: gone, now: at(8, 30) + 60_000, card: card({ missingSince: at(8, 30) }) }).kind === "none", "قراءةٌ ثانيةٌ بعد دقيقةٍ وحسب: لا إلغاء");
const miss2 = planDevice({ ...base, lectures: gone, now: at(8, 30) + MISSING_CONFIRM_MS, card: card({ missingSince: at(8, 30) }) });
check(miss2.kind === "end" && miss2.state.changed === "cancelled" && miss2.dismissInS === CANCELLED_LINGER_S && "alert" in miss2 && Boolean(miss2.alert?.title.includes("أُلغيت")), "قراءتان بينهما ثلاثُ دقائق: «أُلغيت» وتبقى عشر دقائق");
check(planDevice({ ...base, lectures: gone, now: at(8, 30) + MISSING_CONFIRM_MS, card: card({ missingSince: at(8, 30), managed: false }) }).kind === "none", "بطاقةٌ لا يعرف الخادمُ صفَّها: لا يلغيها");
const unmanagedEnd = planDevice({ ...base, lectures: [], now: at(10, 31), card: card({ managed: false, endMs: at(10, 30) }) });
check(unmanagedEnd.kind === "end" && unmanagedEnd.dismissInS === 0 && !unmanagedEnd.alert, "بطاقةٌ لا يعرفها الخادم تُنهى في وقتها بلا تنبيه");
check(planDevice({ ...base, lectures, now: at(10, 31), card: card() }).kind === "end", "انتهت المحاضرة: تُنهى البطاقة");
const timeMoved = lecturesOf([{ ...rows[0], fstarttime: "9:30" }, rows[1]], id => codes[id], at(8));
const mv = planDevice({ ...base, lectures: timeMoved, now: at(8, 30), card: card({ lastRoom: lectures[0].room }) });
check(mv.kind === "update" && mv.card.key === timeMoved[0].key, "تغيّر الموعد: تتبع البطاقةُ الصفَّ نفسه بموعده الجديد ولا تُلغى");

const s1 = planDevice({ ...base, lectures, now: at(8, 10), card: null });
check(s1.kind === "start" && s1.lecture.id === 11, "جهازٌ بلا بطاقة داخل الساعة: بدءٌ بأقرب محاضرة");
check(planDevice({ ...base, lectures, now: at(7, 30), card: null }).kind === "none", "قبل الساعة: لا بدء");
check(planDevice({ ...base, canStart: false, lectures, now: at(8, 10), card: null }).kind === "none", "موقوفٌ اليوم أو بلا توكن: لا بدء");
check(planDevice({ ...base, alreadyStarted: () => true, lectures, now: at(8, 10), card: null }).kind === "none", "ما فُتح له من قبل لا يُفتح ثانيةً");

// الحدود
const b = nextBoundary(lectures, at(7, 30));
check(b === at(8, 0), "أقربُ موضع: قبل المحاضرة بساعة");
check(nextBoundary(lectures, at(8, 0)) === at(8, 50), "ثم قبلها بعشر دقائق");
check(nextBoundary(lectures, at(10, 40)) === at(10, 50), "بعد الأولى: عشرُ دقائق قبل التالية");
check(nextBoundary([], at(12, 0)) === Date.UTC(2026, 11, 7, 2, 0), "بلا محاضرات: صباحُ الغد 05:00 بتوقيت الكويت");

// المفتاح
const t0 = Date.UTC(2026, 11, 6);
check(!keyExpired({ usedAt: t0 }, t0 + DEVICE_KEY_IDLE_MS) && keyExpired({ usedAt: t0 }, t0 + DEVICE_KEY_IDLE_MS + 1), "المفتاحُ يموت بعدم الاستعمال لا بالعمر");
check(pausedToday({ pausedDay: "2026-12-06" }, SUNDAY) && !pausedToday({ pausedDay: "2026-12-05" }, SUNDAY) && !pausedToday({}, SUNDAY), "«إخفاء» ليومه فقط");

// عقدٌ لاختبار Swift
const dir = path.join(process.cwd(), "apple/NativeTests/Fixtures");
const contract = {
  note: "يولّده tests/live-lecture-logic-audit.ts؛ يفكّه NativeTests/LiveLectureContractTests.swift بـ JSONDecoder الافتراضي كما يفكّ ActivityKit الدفعات.",
  start: JSON.parse(JSON.stringify(start)),
  update: JSON.parse(JSON.stringify(run)),
  updateRoom: JSON.parse(JSON.stringify(liveAps("update", liveStateOf(moved[0], moved, false, "room"), moved[0].end, { now: at(8, 20), running: false, alert: liveAlerts.room(false) }))),
  end: JSON.parse(JSON.stringify(end)),
  english: JSON.parse(JSON.stringify(liveAps("update", liveStateOf(lectures[1], lectures, true), lectures[1].end, { now: at(10, 40), running: false }))),
  expect: { courseCode: "CS101", room: "B12 · قاعة ٣", after: 1, startUnix: Math.floor(at(9) / 1000), endUnix: Math.floor(at(10, 30) / 1000), key: lectures[0].key },
};
const contractFile = path.join(dir, "live-lecture-contract.json");
const contractText = JSON.stringify(contract, null, 1) + "\n";
if (process.env.UPDATE_LIVE_CONTRACT === "1") {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(contractFile, contractText);
  console.log("• UPDATE_LIVE_CONTRACT=1: العقدُ أُعيد كتابتُه، راجع الفرق قبل الحفظ");
} else {
  // المقارنةُ لا الكتابة: لو أعاد الاختبارُ توليدَ ملفه لقرأ اختبارُ Swift ما كتبه الخادمُ للتوّ ولم يكشف انحرافاً أبداً.
  const committed = fs.existsSync(contractFile) ? fs.readFileSync(contractFile, "utf8") : "";
  check(committed === contractText, "عقدُ JSON المحفوظ يطابق ما يولّده الخادمُ الآن (وإلا: UPDATE_LIVE_CONTRACT=1 ثم راجع الفرق)");
}


console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
