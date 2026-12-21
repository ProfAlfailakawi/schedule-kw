/**
 * ── «ميزان المقرر» من كشف التسجيل المعتمد ──────────────────────────────────────
 *   E1 الترويسة تُعرف بأسمائها عربيةً وإنجليزية في أي صف، والمسجلون = السعة − المتبقي إن غاب عمودهم.
 *   E2 الميزان: المقاعد والمسجلون والممتلئة والتي تمتلئ والضعيفة، والإحصائيةُ تُطابق برقم المقرر.
 *   E3 «افتح»: ما زاد من الحاجة على المقاعد ÷ متوسط السعة، أو المنتظرون حين تمتلئ الشعب كلها.
 *   E4 الترتيب بالإلحاح، و«منذ آخر رفع»، والحفظ على الجهاز يحلّ محلّ السابق ويُبقيه للفرق.
 *   E6 الكشف الرسمي PDF (SWRSCHA) بأعمدته، وبلا أسماء الأساتذة؛ وما هو لغير المفتوح يُردّ.
 *   E7 أسماء الكشف الرسمي في Excel بأي ترتيب، والكسور والسالب، والشعبة المكررة مرةً واحدة.
 *   E8 كشف البنات بحاجة البنات وحدها، والكشف الناقص لا يُحسب ولا يُحفظ.
 *   E5 «موعد» يجد الشعبة بالرقم كما يكتبه الجدول؛ واللسان في «افحص جدول التسجيل».
 */
import fs from "node:fs";
import { courseScales, parseEnrollmentSheet, readEnrollment, scaleTotals, sectionInReport, writeEnrollment, needFor, needsOfTrack, rowsOfTrack } from "../src/utils/enrollmentReport";
import { enrollmentScopeProblem, parseEnrollmentPdf } from "../src/utils/enrollmentPdf";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 600)); }
};

const grid = [
  ["كشف الشعب المعتمد", "", "", "", ""],
  ["رقم المقرر", "الرقم المرجعي", "الشعبة", "السعة", "المسجلون", "اسم المقرر"],
  ["0109212", "2095", "1", "25", "25", "إنتاج الشفافيات"],
  ["0109212", "2096", "2", "25", "25", "إنتاج الشفافيات"],
  ["0109224", "2101", "1", "25", "22", "إنتاج اللوحات"],
  ["0109305", "2110", "1", "30", "5", "مقرر"],
  ["", "", "", "", ""],
];
const sheet = parseEnrollmentSheet(grid);
check(sheet.headerRow === 1 && sheet.rows.length === 4 && !sheet.missing.length, "E1 الترويسة في الصف الثاني، وأربعة صفوف", sheet);
const english = parseEnrollmentSheet([["CRN", "Subj", "Crse", "Sec", "Max", "Rem"], ["2095", "0109", "212", "01", "25", "3"]]);
check(english.rows[0]?.code === "0109212" && english.rows[0]?.enrolled === 22 && !english.missing.length, "E1 بالإنجليزية: المادة + الرقم، والمسجلون من المتبقي", english);
check(parseEnrollmentSheet([["a", "b"], ["1", "2"]]).headerRow === -1, "E1 بلا ترويسة: لا تخمين");
check(parseEnrollmentSheet([["رقم المقرر", "الشعبة", "الحد الأقصى"], ["٠١٠٩٢١٢", "١", "٢٥"]]).rows[0]?.code === "0109212", "E1 الأرقام الهندية تُقرأ");

const needs = [
  { code: "0109212", name: "إنتاج الشفافيات", students: 70, graduates: 6, cap: 25 },
  { code: "0109224", name: "إنتاج اللوحات", students: 20, graduates: 0, cap: 25 },
];
const scales = courseScales(sheet.rows, needs);
const t = scales.find(s => s.code === "0109212")!, l = scales.find(s => s.code === "0109224")!, w = scales.find(s => s.code === "0109305")!;
check(t.seats === 50 && t.enrolled === 50 && t.fullSections === 2 && t.need === 70, "E2 الشفافيات: 50 من 50، شعبتان ممتلئتان، والإحصائية 70", t);
check(t.open === 1 && t.verdict === "open", "E3 70 − 50 = 20 ÷ 25: افتح شعبة", t);
check(l.verdict === "filling" && l.open === 0, "E2 اللوحات 22/25 تمتلئ ولا تنقص", l);
check(w.verdict === "weak" && w.need === null, "E2 مقرر بخمسة من ثلاثين: ضعيف، ولا إحصائية له", w);
const wait = courseScales([{ code: "1", crn: "", section: "1", capacity: 20, enrolled: 20, waitlist: 9, campus: "", title: "" }], []);
check(wait[0].open === 1 && wait[0].verdict === "open", "E3 ممتلئة كلها ومنتظرون: افتح شعبة", wait);
check(scales.map(s => s.verdict).join() === "open,filling,weak", "E4 الترتيب بالإلحاح", scales.map(s => s.verdict));
const totals = scaleTotals(scales);
check(totals.full === 2 && totals.filling === 1 && totals.open === 1 && totals.weak === 1, "E4 العدّادات الأربعة", totals);
check(needFor("0109212", needs)?.students === 70 && needFor("9999212", needs)?.students === 70 && !needFor("123", []), "E2 الإحصائية برقمها ثم بخاناتها الثلاث الأخيرة إن تفرّدت");

const memory = new Map<string, string>();
const store = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); } };
writeEnrollment(store, 7, 20261, "a.xlsx", sheet.rows.slice(0, 1), "2026-12-01T00:00:00Z");
const second = writeEnrollment(store, 7, 20261, "b.xlsx", sheet.rows, "2026-12-02T00:00:00Z");
check(second.previous?.rows.length === 1 && readEnrollment(store, 7, 20261)?.file === "b.xlsx", "E4 الكشف الجديد يحلّ محلّ القديم ويُبقيه للفرق");
const delta = courseScales(second.rows, needs, second.previous!.rows).find(s => s.code === "0109212")!;
check(delta.delta === 25, "E4 منذ آخر رفع: +25", delta);
const hit = sectionInReport(second, "0109212", "02");
check(hit?.row?.crn === "2096" && hit.course.length === 2, "E5 موعد يجد الشعبة 02 = 2", hit);
check(sectionInReport(null, "0109212", "1") === null && sectionInReport(second, "", "1") === null, "E5 بلا كشف أو بلا رقم: لا سطر");

const transfer = fs.readFileSync("src/components/ScheduleTransfer.tsx", "utf8");
const checkAt = transfer.indexOf('{tab === "check" && canCheckRegistrarPdf');
const checkTab = transfer.slice(checkAt, transfer.indexOf(") : null}", checkAt));
check(checkTab.indexOf("<EnrollmentScale") >= 0 && checkTab.indexOf("<EnrollmentScale") < checkTab.indexOf("<RegistrarPdfCheck"), "E5 الميزان فوق فحص ملف الجدول في اللسان نفسه، بلا لسانٍ جديد");
check(/<EnrollmentLine /.test(fs.readFileSync("src/components/Schedules.tsx", "utf8")), "E5 وسطره داخل «موعد»");

/* صفحةٌ بإحداثيات الكشف الرسمي نفسها؛ الصفوف والأسماء مصنوعة. */
type Row = [code: string, crn: string, section: string, title: string, cap: string, enrolled: string, left: string, bundles?: string];
const at = (str: string, x: number, y: number, w: number) => ({ str, x, y, w });
const page = (rows: Row[], branch = "كليه التربيه الاساسيه بنات", department = "تكنولوجيا التعليم") => [
  at("SWRSCHA :", 143.9, 588.9, 53.6), at("جدول الفصل", 711.9, 553.5, 57.5),
  at("الفصل :", 736.5, 496.5, 28.4), at("الفصل الدراسي الثاني 2027-2026", 593.2, 496.5, 131.2),
  at("القسم :", 741.9, 478.5, 23.1), at("0109", 700, 478.5, 24.5), at(department, 628.1, 478.5, 55.8), at("الفرع :", 465.5, 478.5, 24.9), at("012", 431.6, 478.5, 18.3), at(branch, 333.3, 478.5, 89.6),
  at("رقم المقرر", 749, 440.2, 34.1), at("الرقم", 721.4, 452.2, 15.1), at("المرجعى", 714.5, 440.2, 28.1), at("الشعبة", 689.2, 440.2, 19.6), at("مسمى المقرر", 611.2, 440.2, 42.3),
  at("استجابة", 553.8, 453.8, 18.9), at("صوتية", 556.8, 443.2, 17.1), at("الوحدات", 484.3, 441.8, 23.7), at("الساعات", 455.2, 441.8, 23.8), at("الحد", 435.2, 453, 11.5), at("الأقصى", 431.5, 441.8, 22.1),
  at("مقاعد", 409, 453, 15.7), at("مسجلة", 407.8, 441.8, 18.3), at("مقاعد", 386.5, 453, 15.7), at("متبقية", 385.1, 441.8, 15.9), at("مقاعد", 364, 453, 15.7), at("محجوزة", 359.6, 441.8, 23.9),
  at("عدد", 340.8, 453, 10.8), at("الرزم", 339, 441.8, 15.5), at("المقاعد", 307.7, 453, 19.4), at("في الرزم", 304.5, 441.8, 25.7), at("الوقت", 198, 441.8, 18), at("الايام", 104, 441.8, 20), at("المدرس", 40.1, 441.8, 22.1),
  ...rows.flatMap(([code, crn, section, title, cap, enrolled, left, bundles], i) => {
    const y = 424.5 - i * 13.5;
    return [at(code, 744, y, 42.8), at(crn, 711.7, y, 30.6), at(section, 690.7, y, 18.3), at(title, 614.5, y, 71.1), at("Y", 561.7, y + 0.7, 6.7), at("A", 538.8, y, 6.7), at("3", 492, y, 6.1), at("4", 465, y, 6.1),
      at(cap, 435, y, 12.2), at(enrolled, 410.2, y, 12.2), at(left, 387.7, y, 12.2), at("1", 343.5, y, 6.1), ...(bundles ? [at(bundles, 311.2, y, 12.2)] : []), at("1350 - 1230", 181.5, y, 53.4), at(i ? "5 3 1" : "4 2", 106, y, 14), at("أستاذ مصنوع الاسم", 22.3, y, 73.7)];
  }),
];
const pdf = parseEnrollmentPdf([
  page([["0109105", "10484", "501", "الحاسوب التعليمى )1(", "50", "0", "50", "40"], ["0109212", "2071", "502", "ورشه انتاج", "30", "30", "0"], ["0109212", "2071", "502", "ورشه انتاج", "30", "30", "0"]]),
  page([["0109212", "2072", "503", "ورشه انتاج", "30", "27", "3"]]),
]);
check(pdf.rows.length === 3 && pdf.track === "girls" && pdf.department === "تكنولوجيا التعليم" && pdf.termLabel === "الفصل الدراسي الثاني 2027-2026" && !pdf.warnings.length, "E6 الكشف الرسمي: قسمه وفصله وفرعه، والشعبة المكررة مرةً واحدة", pdf);
check(pdf.rows[0].capacity === 50 && pdf.rows[0].enrolled === 0 && pdf.rows[0].crn === "10484" && pdf.rows[0].section === "501" && pdf.rows[0].title === "الحاسوب التعليمى (1)", "E6 السعة 50 لا «المقاعد في الرزم» 40، والاسم بقوسيه", pdf.rows[0]);
check(JSON.stringify(pdf.rows.map(row => row.meets)) === JSON.stringify([[{ days: [2, 4], from: 750, to: 830 }], [{ days: [1, 3, 5], from: 750, to: 830 }], [{ days: [2, 4], from: 750, to: 830 }]]), "E6 وقتُ الشعبة وأيامُها، والسطرُ المكرر لا يكرر موعدها", pdf.rows.map(row => row.meets));
check(!JSON.stringify(pdf).includes("مصنوع"), "E6 أسماء الأساتذة لا تُقرأ");
check(parseEnrollmentPdf([page([["0109105", "1", "501", "مقرر", "50", "10", "39"]])]).warnings.length === 1, "E6 ما لا يتّسق يُذكر ولا يُرفض به الملف");
const two = parseEnrollmentPdf([page([["0109105", "1", "501", "مقرر", "50", "10", "40"]]), page([["0109105", "2", "601", "مقرر", "50", "10", "40"]], "كليه التربيه الاساسيه بنين")]);
check(two.rows.length === 1 && two.warnings.length === 1, "E6 ملفٌ بفرعين: الأول وحده، والآخر يُذكر", two);
const refused = (run: () => unknown) => { try { run(); return ""; } catch (error: any) { return String(error.message); } };
check(/SWRSCHA/.test(refused(() => parseEnrollmentPdf([[at("SWRDASH", 1, 1, 9)]]))) && /صورة/.test(refused(() => parseEnrollmentPdf([[]]))), "E6 تقريرٌ آخر أو صورةٌ بلا نص يُردّ بسببه");
const open = { termName: "الفصل الثاني 2026/2027", department: "قسم تكنولوجيا التعليم", track: "girls" as const };
check(enrollmentScopeProblem(pdf, open) === "", "E6 المفتوح نفسه يُقبل", enrollmentScopeProblem(pdf, open));
check(/الفصل الأول/.test(enrollmentScopeProblem(pdf, { ...open, termName: "الفصل الأول 2026/2027" })) && /المناهج/.test(enrollmentScopeProblem(pdf, { ...open, department: "المناهج" })) && /البنين/.test(enrollmentScopeProblem(pdf, { ...open, track: "boys" })), "E6 فصلٌ أو قسمٌ أو فرعٌ آخر يُردّ");

const official = ["رقم المقرر", "الرقم المرجعي", "الشعبة", "مسمى المقرر", "الحد الأقصى", "مقاعد مسجلة", "مقاعد متبقية", "مقاعد محجوزة", "عدد الرزم", "المقاعد في الرزم"];
const values = ["0109105", "3722", "501", "أسس", "50", "20", "30", "0", "1", "40"];
for (const [name, order] of [["", (row: string[]) => row], [" معكوسةً", (row: string[]) => [...row].reverse()]] as const) {
  const read = parseEnrollmentSheet([order(official), order(values)]);
  check(!read.missing.length && read.rows[0]?.capacity === 50 && read.rows[0]?.enrolled === 20 && read.rows[0]?.title === "أسس", `E7 أسماء الكشف الرسمي${name}: 20 من 50`, read);
}
const odd = parseEnrollmentSheet([["رقم المقرر", "الشعبة", "السعة", "المتبقي"], ["0109105", "1", "25.0", "-3"], ["0109105.0", "2", "25", "3-"], ["0109105", "01", "25.0", "-3"]]);
check(odd.rows.length === 2 && odd.rows.every(row => row.code === "0109105" && row.capacity === 25 && row.enrolled === 28), "E7 «25.0» خمسةٌ وعشرون، والمتبقي −3 يعني 28 مسجلاً، والشعبة 1 = 01", odd);

const split = [{ code: "0109105", name: "", students: 40, graduates: 0, cap: 25, track: "girls" as const }, { code: "0109105", name: "", students: 60, graduates: 0, cap: 25, track: "boys" as const }];
const girls = parseEnrollmentSheet([["رقم المقرر", "الشعبة", "السعة", "المسجلون"], ["0109105", "1", "25", "20"], ["0109105", "2", "25", "20"]]).rows;
const mine = courseScales(girls, needsOfTrack(split, "girls"))[0];
check(mine.need === 40 && mine.open === 0, "E8 كشف البنات: الحاجة 40 لا 100، فلا «افتح»", mine);
check(needsOfTrack(split, "").length === 2, "E8 كليةٌ بلا مسار تبقى حاجتها كلها");
check(rowsOfTrack([{ ...girls[0], campus: "بنين" }, { ...girls[1], campus: "بنات" }, girls[0]], "girls").length === 2, "E8 عمود الحرم: شعب المسار المفتوح وحدها");
const short = parseEnrollmentSheet([["رقم المقرر", "الشعبة", "السعة"], ["0109105", "1", "25"]]);
const screen = fs.readFileSync("src/components/EnrollmentScale.tsx", "utf8");
check(short.missing.join() === "enrolled" && /if \(sheet\.missing\.length\) \{ setError\([^;]*; return; \}/.test(screen), "E8 الكشف الناقص يُردّ قبل الحساب والحفظ", short.missing);
writeEnrollment(store, 8, 20261, "old.xlsx", short.rows);
check(readEnrollment(store, 8, 20261) === null, "E8 نسخةٌ قديمة حُفظت بلا مسجلين لا تُعرض");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
