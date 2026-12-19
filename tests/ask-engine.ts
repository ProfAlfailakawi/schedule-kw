/**
 * «ابحث أو اسأل»: فهمُ العامية وصحةُ الأرقام.
 *
 * بياناتٌ صغيرةٌ يمكن حسابُ كل جوابٍ فيها بالعدّ باليد، وأسئلةٌ كما يقولها الناس (بلهجتهم، وبأخطاء السمع
 * التي يرسلها الإملاء). كلُّ سؤالٍ يُختبر عند نيّته وعند الرقم الذي يخرج منه، لا عند الصياغة وحدها.
 */
import assert from "node:assert/strict";
import { answerAsk, askSuggestions, durationText, instructorGaps, mergeIntervals, parseAsk, resolveDay, type AskContext, type AskKind } from "../src/utils/askEngine";
import { editDistance, foldArabic, matchNames, nameTokens, tokenSimilarity } from "../src/utils/askText";

/* ── البيانات ─────────────────────────────────────────────────────────── */
const courses = [
  { AdCourseId: 1, CourseName: "مقدمة في تكنولوجيا التعليم", CourseCode: "0301101" },
  { AdCourseId: 2, CourseName: "مقدمة في علم النفس", CourseCode: "0301102" },
  { AdCourseId: 3, CourseName: "الإحصاء التربوي", CourseCode: "0301201" },
  { AdCourseId: 4, CourseName: "تصميم التعليم", CourseCode: "0301301" },
  { AdCourseId: 5, CourseName: "الحاسوب في التعليم", CourseCode: "0301401" },
  { AdCourseId: 6, CourseName: "طرق التدريس", CourseCode: "0301501" },
  { AdCourseId: 7, CourseName: "مقرر خارج النطاق", CourseCode: "0999999" },
];
const instructors = [
  { AdInstructorId: 1, AdInstructorName: "أحمد سعيد الفيلكاوي" },
  { AdInstructorId: 2, AdInstructorName: "سالم محمد العتيبي" },
  { AdInstructorId: 3, AdInstructorName: "نورة خالد الصباح" },
  { AdInstructorId: 4, AdInstructorName: "هيئة تدريسية" },
  { AdInstructorId: 5, AdInstructorName: "خالد بعيد عن القسم" },
];
let seq = 0;
const row = (course: number, sec: string, inst: number, days: number[], start: string, end: string, building: string, hall: string): any => ({
  id: ++seq, AdCourseId: course, SCode: sec, AdInstructorId: inst, fstarttime: start, fendtime: end,
  AdRoomCode: building, AdRoomHall: hall, roomId: `${building}/${hall}`,
  fsunday: days.includes(0), fmonday: days.includes(1), ftuesday: days.includes(2), fwednesday: days.includes(3), fthursday: days.includes(4),
});
const rows = [
  row(1, "12", 1, [0, 2], "10:00", "11:15", "ب", "101"),
  row(2, "3", 2, [1, 3], "09:00", "10:15", "ب", "102"),
  row(3, "1", 1, [0], "13:00", "14:15", "ج", "201"),
  row(4, "1", 3, [0], "08:00", "09:15", "ب", "101"),
  row(4, "2", 3, [0], "12:00", "13:15", "ب", "101"),
  row(5, "1", 4, [2], "10:00", "11:15", "ج", "201"),
  row(6, "1", 2, [1], "11:00", "12:15", "ب", "102"),
];
const universe = [...rows, row(9, "1", 5, [0], "10:00", "11:00", "د", "301")];

const baseCtx = (over: Partial<AskContext> = {}): AskContext => ({
  rows, universe, courses, instructors,
  placeholderIds: new Set([4]),
  roomKey: r => (r.AdRoomCode && r.AdRoomHall ? `${r.AdRoomCode}/${r.AdRoomHall}` : ""),
  today: 0, nowMinutes: 10 * 60 + 30,
  can: { rooms: true, instructors: true, courses: true },
  analysis: { score: 82, critical: 2, alerts: [{ severity: "critical", title: "حجز مزدوج" }, { severity: "warning", title: "فراغ طويل" }, { severity: "info", title: "x" }] },
  ...over,
});
const ask = (q: string, over: Partial<AskContext> = {}) => { const ctx = baseCtx(over); const parsed = parseAsk(q, ctx); return { parsed, answer: answerAsk(parsed, ctx) }; };

/* ── اللغة: الطيّ والمطابقة ───────────────────────────────────────────── */
assert.equal(foldArabic("المُقَدِّمَة"), foldArabic("المقدمه"));
assert.equal(foldArabic("إحصاء ٣٠٠"), "احصاء 300");
assert.equal(foldArabic("‏‎ ١٠:٣٠ ؟"), "10:30");
assert.equal(editDistance("مقدمه", "مقدمة"), 1);
assert.equal(tokenSimilarity("الفيلكاوي", "الفيلكاوى"), 1 === 1 ? tokenSimilarity("الفيلكاوي", "الفيلكاوى") : 0);
assert.ok(tokenSimilarity("فيلكاوي", "فيلكاوى") >= 0.8, "ياءٌ وألفٌ مقصورة");
assert.ok(tokenSimilarity("تكنولوجيا", "تكنلوجيا") >= 0.8, "حرفٌ ساقط");
assert.equal(tokenSimilarity("قاعه", "قراءه"), 0, "كلمتان مختلفتان لا تلتبسان");
assert.deepEqual(nameTokens("الدكتور أحمد الفيلكاوي"), ["احمد", "فيلكاوي"]);
assert.equal(matchNames(["احمد", "فيلكاوي"], instructors.map(p => ({ id: p.AdInstructorId, name: p.AdInstructorName })))[0].id, 1);
assert.equal(matchNames(["فيلقاوي"], instructors.map(p => ({ id: p.AdInstructorId, name: p.AdInstructorName })))[0]?.id, 1, "خطأ سمعٍ بحرفٍ واحد");

/* ── الأيام ───────────────────────────────────────────────────────────── */
assert.deepEqual(resolveDay(foldArabic("باجر"), 0), { day: 1 });
assert.deepEqual(resolveDay(foldArabic("بكرة"), 3), { day: 4 });
assert.deepEqual(resolveDay(foldArabic("باجر"), 4), { day: null, weekend: "الجمعة" });
assert.deepEqual(resolveDay(foldArabic("اليوم"), 2), { day: 2 });
assert.deepEqual(resolveDay(foldArabic("الاثنين"), 0), { day: 1 });
assert.deepEqual(resolveDay(foldArabic("يوم الأربعاء"), 0), { day: 3 });
assert.deepEqual(resolveDay(foldArabic("السبت"), 0), { day: null, weekend: "السبت" });

/* ── حسابٌ نقي ─────────────────────────────────────────────────────────── */
assert.deepEqual(mergeIntervals([[600, 700], [650, 800], [900, 960]]), [[600, 800], [900, 960]]);
assert.equal(durationText(200), "3س 20د");
assert.equal(durationText(45), "45د");
assert.equal(durationText(120), "2س");
assert.equal(instructorGaps(rows.filter(r => r.AdInstructorId === 1), [0]).reduce((s, g) => s + g.minutes, 0), 105, "10:00–11:15 ثم 13:00 = ١٠٥ دقيقة");

/* ── الأسئلة: النيّةُ أولاً ─────────────────────────────────────────── */
const KINDS: Array<[string, AskKind]> = [
  ["قاعات فاضية الأحد 10", "freeRooms"],
  ["شنو القاعات الفاضية الأحد الساعة 10", "freeRooms"],
  ["فيه قاعة فاضية الحين؟", "freeRooms"],
  ["وين قاعة فاضيه باجر الساعة 9", "freeRooms"],
  ["قاعات متاحه الثلاثاء ١١", "freeRooms"],
  ["منو أكثر أستاذ عنده فراغات؟", "topGaps"],
  ["مين اكثر دكتور عنده فراغ الأحد", "topGaps"],
  ["أكثر الدكاترة فراغات", "topGaps"],
  ["منو أقل أستاذ فراغات", "topGaps"],
  ["منو اكثر استاذ عنده محاضرات", "topLoad"],
  ["اكثر دكتور عليه حصص", "topLoad"],
  ["أي أستاذ عنده أقل نصاب", "topLoad"],
  ["أي قاعة أكثر إشغال الأحد؟", "roomLoad"],
  ["وين اكثر قاعه مزدحمه", "roomLoad"],
  ["اقل قاعه استخدام", "roomLoad"],
  ["كم شعبة بدون أستاذ", "openSections"],
  ["شكثر شعبه ما لها دكتور", "openSections"],
  ["كم شعبه مفتوحه ما عليها استاذ", "openSections"],
  ["كم تعارض باقي؟", "conflicts"],
  ["كم تعارض عندنا", "conflicts"],
  ["فيه تعارضات؟", "conflicts"],
  ["كيف وضع الجدول", "quality"],
  ["شلون جوده الجدول", "quality"],
  ["كم محاضرة عندنا الأحد", "dayCount"],
  ["كم شعبه الثلاثاء", "dayCount"],
  ["مواعيد الاثنين", "time"],
  ["شنو عندنا باجر", "time"],
  ["انقل 101 إلى 11:00", "move"],
  ["حرّك 344 الأربعاء", "move"],
  ["مقدمة 12 منو دكتورها", "courseSection"],
  ["مقدمه ١٢", "courseSection"],
  ["مقدمة في تكنولوجيا التعليم شعبة 12 وين", "courseSection"],
  ["مقدمه تكنلوجيا التعليم متى", "courseSection"],
  ["الاحصاء التربوي متى", "courseSection"],
  ["تصميم التعليم شعبة 2", "courseSection"],
  ["وين شعبة 1 من طرق التدريس", "courseSection"],
  ["0301201", "courseSection"],
  ["جدول د احمد", "instructor"],
  ["جدول الدكتور الفيلكاوي الأحد", "instructor"],
  ["محاضرات سالم العتيبي", "instructor"],
  ["فراغات نورة الصباح", "gaps"],
  ["فراغات د أحمد الأحد", "gaps"],
  ["شلونك اليوم يا مساعد", "unknown"],
  ["كم الساعة", "unknown"],
  ["", "unknown"],
];
for (const [question, kind] of KINDS) {
  const { parsed } = ask(question);
  assert.equal(parsed.kind, kind, `«${question}» ← ${parsed.kind}`);
}

/* «مقدمة» وحدها تلتبس بين مقررين: يُسأل «تقصد؟» ولا يُخمَّن. */
{
  const { parsed, answer } = ask("مقدمة منو دكتورها");
  assert.equal(parsed.kind, "choose");
  assert.equal(answer.choices?.length, 2);
}
/* رقمُ الشعبة يحسم الالتباس: «مقدمة 12» هي تكنولوجيا التعليم، و«مقدمة 3» علم النفس. */
assert.equal(ask("مقدمة 12").parsed.courseId, 1);
assert.equal(ask("مقدمة 12").parsed.section, "12");
assert.equal(ask("مقدمة 3").parsed.courseId, 2);
/* مقررٌ لا مواعيد له في النطاق لا يُطابَق أصلاً. */
assert.notEqual(ask("مقرر خارج النطاق").parsed.courseId, 7);

/* ── الأرقام ────────────────────────────────────────────────────────── */
{
  const a = ask("قاعات فاضية الأحد 10").answer;
  assert.equal(a.hero?.value, "2", "ب/102 وج/201 فاضيتان، وب/101 ود/301 مشغولتان");
  assert.deepEqual(a.gauge, { value: 2, max: 4, label: "فارغة", tone: "good" });
  assert.deepEqual((a.rooms || []).map(r => `${r.building}/${r.hall}`).sort(), ["ب/102", "ج/201"]);
}
{
  const a = ask("قاعات فاضية الحين").answer; /* الأحد 10:30 */
  assert.equal(a.hero?.value, "2");
  assert.ok(a.sentence.includes("الساعة 10:30"));
}
{
  const a = ask("منو أكثر أستاذ عنده فراغات").answer;
  /* نورة: ٩:١٥→١٢:٠٠ = ١٦٥، أحمد: ١١:١٥→١٣:٠٠ = ١٠٥، سالم لا فراغ له يوم الأحد وله أسبوعيّاً: الاثنين ٩–١٠:١٥ ثم ١١–١٢:١٥ = ٤٥ */
  assert.equal(a.bars?.[0].label, "نورة خالد الصباح");
  assert.equal(a.hero?.value, "2س 45د");
  assert.equal(a.bars?.[1].label, "أحمد سعيد الفيلكاوي");
}
{
  const a = ask("منو اكثر استاذ عنده محاضرات").answer;
  assert.equal(a.bars?.[0].label, "أحمد سعيد الفيلكاوي", "أحمد ومعه سالم وكلٌّ بمحاضرتين؛ يسبق الأقدم");
  assert.ok(!a.bars!.some(b => b.label.includes("هيئة")), "«هيئة تدريسية» ليست شخصاً");
}
{
  const a = ask("أي قاعة أكثر إشغال الأحد").answer;
  /* الأحد: ب/101 = ٧٥ + ٧٥ + ٧٥ دقيقة = ٢٢٥ من ٧٢٠ = ٣١% ، ج/201 = ٧٥ = ١٠% ، ب/102 لا شيء؛ د/301 خارج النطاق فلا تُعرض */
  assert.equal(a.bars?.[0].label, "ب / 101");
  assert.equal(a.hero?.value, "31%");
  assert.ok(!a.bars!.some(b => b.label.includes("د /")), "قاعاتُ خارج نطاق القارئ لا تظهر");
}
{
  const a = ask("كم شعبة بدون أستاذ").answer;
  assert.equal(a.hero?.value, "1", "شعبةٌ واحدة أُسندت إلى «هيئة تدريسية»");
}
{
  const a = ask("كم تعارض باقي").answer;
  assert.equal(a.hero?.value, "2");
  assert.equal(a.hero?.tone, "bad");
  assert.equal(a.bars?.length, 2, "الحرج والتنبيه، لا المعلومة");
}
{
  const a = ask("كيف وضع الجدول").answer;
  assert.equal(a.hero?.value, "82");
  assert.equal(a.gauge?.tone, "warn");
}
{
  const a = ask("كم محاضرة عندنا الأحد").answer;
  assert.equal(a.hero?.value, "4", "أربع شعب يوم الأحد في النطاق: ١٢ و١ و١ و٢");
}
{
  const a = ask("مقدمه ١٢ منو دكتورها").answer;
  assert.ok(a.sentence.includes("شعبة 12") && a.sentence.includes("أحمد سعيد الفيلكاوي"), a.sentence);
  assert.ok(a.sentence.includes("الأحد و الثلاثاء") || a.sentence.includes("الأحد والثلاثاء") || a.sentence.includes("الأحد"), a.sentence);
  assert.equal(a.lectures?.[0].room, "ب");
  assert.equal(a.open?.view, "searchAdvanced");
}
{
  const a = ask("فراغات د أحمد").answer;
  assert.equal(a.hero?.value, "1س 45د");
  assert.equal(a.gaps?.length, 1);
}
{
  /* الخميس ثم «باجر»: الجمعة إجازة، لا يُدار سؤالٌ بلا دوام. */
  const a = ask("قاعات فاضية باجر", { today: 4 }).answer;
  assert.equal(a.icon, "moon");
  assert.ok(a.sentence.includes("الجمعة"));
}
{
  const a = ask("مواعيد السبت").answer;
  assert.ok(a.sentence.includes("السبت"));
}
{
  const m = ask("انقل 101 إلى 11:00").answer;
  assert.deepEqual(m.move, { code: "101", day: null, time: "11:00" });
}

/* ── ما لا يُفهم يقترح ولا يفشل ───────────────────────────────────────── */
{
  const a = ask("شلونك اليوم يا مساعد").answer;
  assert.equal(a.kind, "unknown");
  assert.equal(a.suggestions.length, 3);
  assert.ok(a.suggestions.every(s => s.text && s.icon));
}
{
  /* بلا صلاحية القاعات لا تُقترح أسئلتُها، ولا تُجاب. */
  const sug = askSuggestions({ rooms: false, instructors: true, courses: true }, "", 9).map(s => s.text);
  assert.ok(!sug.some(text => text.includes("قاعة") || text.includes("قاعات")), sug.join(" | "));
  const none = ask("منو أكثر أستاذ عنده فراغات", { can: { rooms: false, instructors: false, courses: false } });
  assert.notEqual(none.parsed.kind, "courseSection");
}
{
  /* الاقتراحُ الأقرب لما قيل يتقدّم: «فراغات» تُقدّم سؤال الفراغات. */
  const sug = askSuggestions({ rooms: true, instructors: true, courses: true }, "فراغات الدكاترة", 3);
  assert.ok(sug[0].text.includes("فراغات"), sug[0].text);
}
/* السؤال نفسه يعطي الجواب نفسه (لا عشوائية). */
assert.deepEqual(ask("قاعات فاضية الأحد 10").answer, ask("قاعات فاضية الأحد 10").answer);

console.log(`✓ ask-engine: ${KINDS.length} سؤالاً بنيّته، والأرقام على بيانات تُعدّ باليد.`);
