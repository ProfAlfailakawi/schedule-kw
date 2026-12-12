/**
 * ── شكلُ بطاقة المحاضرة: فحصٌ على مصدر الواجهات (بلا جهازٍ ولا محاكي) ────────────────────────
 *   ١) كلُّ عدّادٍ في البطاقة يمرّ على IslandTimer، وهو يثبّت أرقامَ لاتينية (لا هنديةً بجوار الساعة اللاتينية).
 *   ٢) لا Text(timerInterval:) خارج IslandTimer.
 *   ٣) كلُّ مواضع الجزيرة موجودة: مضغوطةٌ يميناً ويساراً ومصغّرة وموسّعةٌ بأربع مناطق، وشاشةُ القفل والعرضُ الصغير.
 *   ٤) النصُّ الذي يحمل اسمَ مقرر أو أستاذاً لا يدخل الواجهة: الرمزُ والقاعةُ وحدهما، وكلاهما privacySensitive.
 * هذا فحصٌ على النص لا لقطة؛ لقطاتُ العرض الفعلي تحتاج جهازاً (انظر apple/LIVE_ACTIVITY.md).
 */
import fs from "node:fs";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};

const src = fs.readFileSync("apple/ios/App/ScheduleWidgets/ScheduleWidgets.swift", "utf8");
const from = src.indexOf("struct NextLectureLiveActivity");
const live = src.slice(from);

const timerStart = live.indexOf("struct IslandTimer: View");
const timerEnd = live.indexOf("\n}\n", timerStart);
const timer = live.slice(timerStart, timerEnd);
const outside = live.slice(0, timerStart) + live.slice(timerEnd);

check(timerStart > 0 && timerEnd > timerStart, "IslandTimer موجود");
check(/\.environment\(\\\.locale, Locale\(identifier: state\.english \? "en_US_POSIX" : "ar_KW@numbers=latn"\)\)/.test(timer), "IslandTimer يثبّت أرقاماً لاتينية بالعربية والإنجليزية");
check(/\.environment\(\\\.layoutDirection, \.leftToRight\)/.test(timer), "IslandTimer يُكتب من اليسار");
check(!/Text\(timerInterval:/.test(outside), "لا Text(timerInterval:) خارج IslandTimer");
check((live.match(/IslandTimer\(state: /g) ?? []).length >= 4, "العدّاد مستعملٌ في المضغوطة والموسّعة والقفل والعرض الصغير");

for (const region of ["compactLeading:", "compactTrailing:", "minimal:", "DynamicIslandExpandedRegion(.leading)", "DynamicIslandExpandedRegion(.trailing)", "DynamicIslandExpandedRegion(.center)", "DynamicIslandExpandedRegion(.bottom)"]) {
  check(live.includes(region), `موضعُ الجزيرة موجود: ${region}`);
}
check(/LectureSmall\(state: context\.state/.test(live) && /LockScreenLecture\(state: context\.state/.test(live) && live.includes(".liveSmallFamily()"), "شاشةُ القفل والعرضُ الصغير مسجَّلان");

check(!/courseName|instructor|termName/.test(live), "الواجهةُ لا تقرأ اسمَ مقرر ولا أستاذاً ولا فصلاً");
// كلُّ ظهورٍ للرمز أو القاعة تتبعه privacySensitive قبل السطر الثالث (يُخفى والجهاز مقفل إن اختار صاحبه ذلك).
const sensitive = (needle: string) => {
  const lines = live.split("\n");
  const hits = lines.map((l, i) => (l.includes(needle) && !l.includes("isEmpty") ? i : -1)).filter(i => i >= 0);
  return { count: hits.length, covered: hits.filter(i => lines.slice(i, i + 3).some(l => l.includes(".privacySensitive()"))).length };
};
const code = sensitive("Text(verbatim: state.courseCode)"), room = sensitive("Text(verbatim: state.room)");
check(code.count >= 3 && code.covered === code.count, `رمزُ المقرر privacySensitive في كل موضع (${code.covered}/${code.count})`);
check(room.count >= 2 && room.covered === room.count, `القاعةُ privacySensitive في كل موضع (${room.covered}/${room.count})`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
