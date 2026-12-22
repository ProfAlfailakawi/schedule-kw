/**
 * ── كشف التسجيل الرسمي PDF: «جدول الفصل» (SWRSCHA) لـ«ميزان المقرر» ─────────────────
 *
 * قواعدُ القراءة هي قواعدُ تقرير الطلب الفعلي نفسُها (parseDemandReport في src/utils/actualDemand.ts):
 *   • النوعُ يُتحقق منه أولاً (SWRSCHA)، وما سواه يُردّ بسببه.
 *   • القراءةُ بالأعمدة لا بالترتيب: لكل رقمٍ عمودُه من ترويسة الصفحة نفسها، ولا يُخمَّن مكانٌ لرقم.
 *   • التقريرُ لقسمٍ واحد؛ وإن حمل الملفُّ غيره أُخذ الأول وذُكر الباقي.
 *   • ما لم يتّسق حسابياً (المسجلة + المتبقية ≠ الحد الأقصى) يُذكر ولا يُرفض به الملف.
 * والفصلُ والقسمُ والفرع (بنين/بنات) تُطابَق بالمفتوح قبل الحفظ (enrollmentScopeProblem).
 *
 * الملفُّ يُقرأ في المتصفح ولا يُرسل: pdfjs تُحمَّل عند اختيار ملف PDF وحده، وبلا عاملٍ مستقل ولا أكواد.
 * أسماءُ الأساتذة في الكشف لا تُقرأ ولا تُحفظ. يُختبر في tests/enrollment-scale-audit.ts.
 */
import { demandDepartmentMatches, demandName, demandTermMatches, linesOf, type DemandTextItem } from "./actualDemand";
import { trackOf, TRACK_LABEL, type Track } from "./collegeTrack";
import { AR, countOf } from "./arabicCount";
import type { ReportMeeting } from "./openingSets";
import { uniqueSections, type EnrollRow } from "./enrollmentReport";

export const ENROLL_PDF_MAX_BYTES = 4 * 1024 * 1024;
export const ENROLL_PDF_MAX_PAGES = 60;
export class EnrollmentPdfError extends Error {}

export interface EnrollmentPdf {
  /** «الفصل الدراسي الثاني 2027-2026» كما طُبع. */
  termLabel: string;
  department: string;
  branch: string;
  track: Track;
  rows: EnrollRow[];
  warnings: string[];
}

/* الأعمدةُ المجاورة تُعرف أيضاً، كي لا يقع رقمُها في عمودٍ مقروء. */
type Column = "time" | "days" | "code" | "crn" | "section" | "units" | "hours" | "capacity" | "enrolled" | "remaining" | "reserved" | "bundles";
const LABELS: ReadonlyArray<readonly [Column, RegExp]> = [
  ["time", /^الوقت$/], ["days", /^ال[أا]يام$/], ["code", /^رقم المقرر$/], ["crn", /^المرجع[ىي]$/], ["section", /^الشعب[ةه]$/], ["units", /^الوحدات$/], ["hours", /^الساعات$/],
  ["capacity", /^ال[أا]قص[ىي]$/], ["enrolled", /^مسجل[ةه]$/], ["remaining", /^متبقي[ةه]$/], ["reserved", /^محجوز[ةه]$/], ["bundles", /^الرزم$/],
];
const NEEDED: readonly Column[] = ["code", "section", "capacity", "enrolled", "remaining"];
const COLUMN_REACH = 11;
const center = (item: DemandTextItem) => item.x + (item.w || 0) / 2;

interface PageColumns { numbers: Array<{ column: Column; x: number }>; nameFrom: number; nameTo: number }

/** أعمدةُ الصفحة من ترويستها؛ null = صفحةٌ بلا جدول. */
function columnsOf(lines: DemandTextItem[][]): PageColumns | null {
  const anchor = lines.flat().find(item => /^رقم المقرر$/.test(item.str));
  if (!anchor) return null;
  const header = lines.flat().filter(item => Math.abs(item.y - anchor.y) <= 16);
  const numbers = LABELS.flatMap(([column, label]) => {
    const item = header.find(cell => label.test(cell.str));
    return item ? [{ column, x: center(item) }] : [];
  });
  if (!NEEDED.every(column => numbers.some(item => item.column === column))) return null;
  const voice = header.find(item => /^صوتي[ةه]$/.test(item.str)), section = header.find(item => /^الشعب[ةه]$/.test(item.str))!;
  return { numbers, nameFrom: voice ? voice.x + voice.w : numbers.find(item => item.column === "units")?.x || 0, nameTo: section.x };
}

/** «1350 - 1230» و«4 2»: وقتُ الشعبة وأيامُها من عموديهما؛ ما لا يُقرأ كاملاً لا يُذكر. */
function meetingOf(line: readonly DemandTextItem[], columns: PageColumns): { meets?: ReportMeeting[] } {
  const under = (column: Column, shape: RegExp, reach: number) => {
    const at = columns.numbers.find(item => item.column === column);
    return at ? line.filter(item => shape.test(item.str) && Math.abs(center(item) - at.x) <= reach).map(item => item.str).join(" ") : "";
  };
  const clock = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(2));
  const times = (under("time", /^[\d\s-]+$/, 34).match(/\d{4}/g) || []).map(clock);
  const days = [...new Set((under("days", /^[1-5](\s*[1-5])*$/, 24).match(/[1-5]/g) || []).map(Number))].sort();
  const from = Math.min(...times), to = Math.max(...times);
  return times.length === 2 && days.length && to > from ? { meets: [{ days, from, to }] } : {};
}

export function parseEnrollmentPdf(pages: readonly (readonly DemandTextItem[])[]): EnrollmentPdf {
  if (!pages.some(page => page.length)) throw new EnrollmentPdfError("الملف صورةٌ بلا نص. ارفع الكشف كما نزّلته من التسجيل.");
  if (!pages.flat().some(item => /SWRSCHA/i.test(item.str))) throw new EnrollmentPdfError("هذا ليس كشف «جدول الفصل» من التسجيل (SWRSCHA).");
  const out: EnrollmentPdf = { termLabel: "", department: "", branch: "", track: "", rows: [], warnings: [] };
  let columns: PageColumns | null = null, unread = 0, uneven = 0;
  const others = new Set<string>();
  for (const page of pages) {
    const lines = linesOf(page);
    columns = columnsOf(lines) || columns;
    let foreign = false;
    for (const line of lines) {
      const text = [...line].reverse().map(item => item.str).join(" ");
      if (!out.termLabel) out.termLabel = line.find(item => /^الفصل الدراسي/.test(item.str))?.str || "";
      const scope = text.match(/القسم\s*:?\s*(?:\d{4}\s+)?(.*?)\s*الفرع\s*:?\s*(?:\d{3}\s+)?(.*)$/);
      if (scope) {
        const [, department, branch] = scope;
        if (!out.department) { out.department = department; out.branch = branch; out.track = trackOf(branch); }
        foreign = department !== out.department || branch !== out.branch;
        if (foreign) others.add(`${department} · ${branch}`);
        continue;
      }
      const code = line.find(item => /^\d{7}$/.test(item.str) && columns?.numbers.some(col => col.column === "code" && Math.abs(center(item) - col.x) <= COLUMN_REACH));
      if (!code || !columns || foreign) continue;
      const cells: Partial<Record<Column, string>> = {};
      for (const item of line) {
        if (!/^-?\d+$/.test(item.str)) continue;
        const near = columns.numbers.reduce((best, col) => (Math.abs(center(item) - col.x) < Math.abs(center(item) - best.x) ? col : best));
        if (Math.abs(center(item) - near.x) <= COLUMN_REACH) cells[near.column] = item.str;
      }
      if (!cells.section || cells.capacity == null || cells.enrolled == null) { unread += 1; continue; }
      const capacity = Number(cells.capacity), enrolled = Number(cells.enrolled);
      if (cells.remaining != null && enrolled <= capacity && capacity - enrolled !== Number(cells.remaining)) uneven += 1;
      const { nameFrom, nameTo } = columns;
      const title = demandName([...line].reverse().filter(item => center(item) > nameFrom && center(item) < nameTo).map(item => item.str).join(" "));
      out.rows.push({ code: code.str, crn: cells.crn || "", section: cells.section, capacity, enrolled, waitlist: 0, campus: "", title, ...meetingOf(line, columns) });
    }
  }
  if (!out.rows.length) throw new EnrollmentPdfError("لم أجد في الملف شعباً بأعمدة الحد الأقصى والمقاعد المسجلة والمتبقية.");
  out.rows = uniqueSections(out.rows);
  if (unread) out.warnings.push(`${countOf(unread, AR.section)} لم تُقرأ أرقامها، فلم تُحسب.`);
  if (uneven) out.warnings.push(`${countOf(uneven, AR.section)} لا يتّسق فيها المسجّل والمتبقي مع الحد الأقصى.`);
  if (others.size) out.warnings.push(`في الملف أيضاً: ${[...others].join("، ")}. قُرئ الأول وحده.`);
  return out;
}

/** هل الكشفُ لغير المفتوح؟ جملةُ الرفض، أو "" إن طابق. ما لا يُقرأ لا يُحكم به. */
export function enrollmentScopeProblem(report: Pick<EnrollmentPdf, "termLabel" | "department" | "track">, open: { termName: string; department: string; track: Track }): string {
  if (demandTermMatches(report.termLabel, open.termName) === false) return `هذا الكشف لـ«${report.termLabel}»، والمفتوح «${open.termName}». لم يُحفظ.`;
  if (report.department && open.department && !demandDepartmentMatches(report.department, open.department)) return `هذا الكشف لقسم «${report.department}»، والمفتوح «${open.department}». لم يُحفظ.`;
  if (report.track && open.track && report.track !== open.track) return `هذا كشف ال${TRACK_LABEL[report.track]}، والمفتوح ال${TRACK_LABEL[open.track]}. لم يُحفظ.`;
  return "";
}

/** عناصرُ نص الملف بإحداثياتها، في المتصفح نفسه. */
export async function extractEnrollmentItems(data: ArrayBuffer): Promise<DemandTextItem[][]> {
  if (data.byteLength > ENROLL_PDF_MAX_BYTES) throw new EnrollmentPdfError("الملف أكبر من المسموح (4 ميغابايت).");
  const [pdfjs, worker]: any[] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.mjs")]);
  if (worker) (globalThis as any).pdfjsWorker = worker;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: false, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (doc.numPages > ENROLL_PDF_MAX_PAGES) throw new EnrollmentPdfError("ملفٌ أطول من كشف قسم.");
    const pages: DemandTextItem[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push((content.items as any[])
        .filter(item => typeof item.str === "string" && item.str.trim())
        .map(item => ({ str: String(item.str), x: Number(item.transform[4]), y: Number(item.transform[5]), w: Number(item.width) || 0 })));
    }
    return pages;
  } finally { void task.destroy?.(); }
}
