/**
 * ── «ميزان المقرر» من كشف التسجيل المعتمد ──────────────────────────────────────
 *   E1 الترويسة تُعرف بأسمائها عربيةً وإنجليزية في أي صف، والمسجلون = السعة − المتبقي إن غاب عمودهم.
 *   E2 الميزان: المقاعد والمسجلون والممتلئة والتي تمتلئ والضعيفة، والإحصائيةُ تُطابق برقم المقرر.
 *   E3 «افتح»: ما زاد من الحاجة على المقاعد ÷ متوسط السعة، أو المنتظرون حين تمتلئ الشعب كلها.
 *   E4 الترتيب بالإلحاح، و«منذ آخر رفع»، والحفظ على الجهاز يحلّ محلّ السابق ويُبقيه للفرق.
 *   E5 «موعد» يجد الشعبة بالرقم كما يكتبه الجدول؛ واللسان في «افحص جدول التسجيل».
 */
import fs from "node:fs";
import { courseScales, parseEnrollmentSheet, readEnrollment, scaleTotals, sectionInReport, writeEnrollment, needFor } from "../src/utils/enrollmentReport";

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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
