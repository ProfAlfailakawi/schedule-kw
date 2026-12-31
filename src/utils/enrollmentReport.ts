/**
 * ── كشف التسجيل المعتمد: «ميزان المقرر» ─────────────────────────────────────────
 *
 * يُرفع كشفُ المسجلين (PDF أو Excel أو CSV) في «أدوات الجدول ← الملفات ← افحص جدول التسجيل»، في أي وقت
 * وبلا مراحل: كلُّ رفعٍ يحلّ محلّ ما قبله، ويبقى السابقُ لسهم «منذ آخر رفع» وحده.
 * لكل مقرر ميزانٌ واحد: المقاعدُ المطروحة (الإطار)، والمسجلون (التعبئة)، ومن يحتاجه في الإحصائية
 * المحفوظة لـ«تخطيط الشعب» (المنقّط). ملفٌّ خالص بلا React ولا شبكة.
 *
 * الكشفُ الرسمي PDF (SWRSCHA) يقرؤه src/utils/enrollmentPdf.ts. وفي Excel وCSV تُعرف الأعمدةُ من الترويسة
 * بأسمائها، وأولُها أسماءُ الكشف الرسمي («الحد الأقصى»، «مقاعد مسجلة»، «مقاعد متبقية»)، لا بمكانها:
 * ما لا يُعرف يُقال صراحةً ولا يُخمَّن، والكشفُ الناقصُ عموداً أساسياً لا يُحسب ولا يُحفظ.
 */

import { trackOf, type Track } from "./collegeTrack";
import type { ReportMeeting } from "./openingSets";

export type EnrollColumn = "code" | "subject" | "number" | "crn" | "section" | "capacity" | "enrolled" | "remaining" | "waitlist" | "campus" | "title";
export const ENROLL_COLUMNS: Record<EnrollColumn, readonly string[]> = {
  code: ["رمز المقرر", "رقم المقرر", "كود المقرر", "المقرر", "course code", "course", "course no", "course number"],
  subject: ["المادة", "رمز المادة", "subject", "subj"],
  number: ["رقم", "crse", "course num"],
  crn: ["الرقم المرجعي", "المرجعي", "رقم مرجعي", "crn", "reference"],
  section: ["الشعبة", "رقم الشعبة", "شعبة", "section", "sec", "seq"],
  capacity: ["السعة", "الحد الأقصى", "الطاقة", "الطاقة الاستيعابية", "المقاعد", "capacity", "max", "maximum", "cap", "limit", "seats"],
  enrolled: ["مقاعد مسجلة", "المقاعد المسجلة", "المسجلين", "المسجلون", "عدد المسجلين", "المسجل", "الفعلي", "enrolled", "enrollment", "actual", "act", "enrl"],
  remaining: ["مقاعد متبقية", "المقاعد المتبقية", "المتبقي", "الشاغر", "المتاح", "remaining", "rem", "available", "seats available"],
  waitlist: ["الانتظار", "قائمة الانتظار", "waitlist", "wait list", "wl"],
  campus: ["الحرم", "بنين/بنات", "النوع", "campus", "gender"],
  title: ["مسمى المقرر", "اسم المقرر", "عنوان المقرر", "title", "course title", "course name"],
};

/** أعمدةٌ في الكشف الرسمي تشبه المقروءة وليست منها: «المقاعد في الرزم» ليست السعة. */
const OTHER_COLUMNS = ["المقاعد في الرزم", "عدد الرزم", "مقاعد محجوزة"];

const clean = (value: unknown) => String(value ?? "")
  .replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
  .replace(/[\u200c-\u200f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const latin = (value: unknown) => String(value ?? "").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
export const digitsOf = (value: unknown) => latin(value).replace(/\.0+\s*$/, "").replace(/\D/g, "");
/** «25.0» خمسةٌ وعشرون، و«-3» (وتُكتب «3-») سالب، و«1,200» ألفٌ ومئتان. */
const numberOf = (value: unknown): number | null => {
  const text = latin(value).replace(/[\u200e\u200f\u202a-\u202e\s]/g, "").replace(/[−–]/g, "-").replace(/٫/g, ".").replace(/(\d)[,٬](?=\d{3})/g, "$1");
  const match = text.match(/(-?)(\d+(?:\.\d+)?)(-?)/);
  return match ? Math.round(Number(match[2])) * (match[1] || match[3] ? -1 : 1) : null;
};

export interface EnrollRow {
  code: string; crn: string; section: string; capacity: number | null; enrolled: number | null; waitlist: number; campus: string; title: string;
  /** مواعيدُ الشعبة كما في الكشف الرسمي؛ تغيب في Excel. */
  meets?: ReportMeeting[];
}
export interface EnrollSheet { rows: EnrollRow[]; found: EnrollColumn[]; missing: Array<"code" | "capacity" | "enrolled">; headerRow: number }

/** أيُّ عمودٍ هذا؟ بالاسم التام، أو (exact = false) بما يبدأ به. */
function columnOf(cell: unknown, exact: boolean): EnrollColumn | null {
  const text = clean(cell);
  if (!text || OTHER_COLUMNS.some(name => clean(name) === text)) return null;
  const entries = Object.entries(ENROLL_COLUMNS) as Array<[EnrollColumn, readonly string[]]>;
  for (const [key, names] of entries) if (names.some(name => clean(name) === text)) return key;
  if (!exact) for (const [key, names] of entries) if (names.some(name => clean(name).length >= 3 && text.startsWith(clean(name)))) return key;
  return null;
}

/** يقرأ شبكةَ الورقة الأولى (صفوفٌ من خلايا): الترويسةُ أولُ صفٍّ يُعرف فيه ثلاثةُ أعمدة على الأقل. */
export function parseEnrollmentSheet(grid: readonly (readonly unknown[])[]): EnrollSheet {
  let headerRow = -1, map = new Map<EnrollColumn, number>();
  for (let index = 0; index < Math.min(grid.length, 30); index++) {
    const found = new Map<EnrollColumn, number>();
    /* الاسمُ التام يسبق في الصف كله، ثم ما يبدأ به: ترتيبُ الأعمدة لا يغيّر القراءة. */
    for (const exact of [true, false]) (grid.at(index) || []).forEach((cell, col) => { const key = columnOf(cell, exact); if (key && !found.has(key) && ![...found.values()].includes(col)) found.set(key, col); });
    if (found.size >= 3) { headerRow = index; map = found; break; }
  }
  const has = (key: EnrollColumn) => map.has(key);
  const cell = (line: readonly unknown[], key: EnrollColumn) => (has(key) ? line.at(map.get(key)!) : undefined);
  const rows: EnrollRow[] = [];
  if (headerRow >= 0) {
    for (const line of grid.slice(headerRow + 1)) {
      const code = has("code") ? digitsOf(cell(line, "code")) : `${digitsOf(cell(line, "subject"))}${digitsOf(cell(line, "number"))}`;
      if (!code) continue;
      const capacity = numberOf(cell(line, "capacity"));
      const remaining = numberOf(cell(line, "remaining"));
      let enrolled = numberOf(cell(line, "enrolled"));
      if (enrolled == null && capacity != null && remaining != null) enrolled = Math.max(0, capacity - remaining);
      rows.push({
        code, crn: digitsOf(cell(line, "crn")), section: String(cell(line, "section") ?? "").trim(),
        capacity, enrolled, waitlist: Math.max(0, numberOf(cell(line, "waitlist")) || 0),
        campus: String(cell(line, "campus") ?? "").trim(), title: String(cell(line, "title") ?? "").trim(),
      });
    }
  }
  const missing: EnrollSheet["missing"] = [];
  if (!has("code") && !(has("subject") && has("number"))) missing.push("code");
  if (!has("capacity")) missing.push("capacity");
  if (!has("enrolled") && !(has("capacity") && has("remaining"))) missing.push("enrolled");
  return { rows: uniqueSections(rows), found: [...map.keys()], missing, headerRow };
}

/** الشعبةُ مرةً واحدة وإن تكررت في الكشف (سطرٌ لكل موعد): بمرجعيّها، وإلا فبرقم المقرر والشعبة والحرم. */
export function uniqueSections(rows: readonly EnrollRow[]): EnrollRow[] {
  const out = new Map<string, EnrollRow>();
  const meetsOf = (a?: ReportMeeting[], b?: ReportMeeting[]) => (a || b ? { meets: [...new Map([...(a || []), ...(b || [])].map(meet => [JSON.stringify(meet), meet])).values()] } : {});
  const most = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));
  rows.forEach((row, index) => {
    const section = digitsOf(row.section).replace(/^0+/, "") || row.section;
    const key = row.crn ? `${row.code}|crn${row.crn}` : section ? `${row.code}|${section}|${row.campus}` : `#${index}`;
    const held = out.get(key);
    out.set(key, held ? { ...held, capacity: most(held.capacity, row.capacity), enrolled: most(held.enrolled, row.enrolled), waitlist: Math.max(held.waitlist, row.waitlist), title: held.title || row.title, ...meetsOf(held.meets, row.meets) } : row);
  });
  return [...out.values()];
}

/** ما يحتاجه كل مقرر من الإحصائية: رقمُ التقرير بخاناته، والطلبةُ في كل حرم. */
export interface DemandNeed { code: string; name: string; students: number; graduates: number; cap: number; track?: Track }

/** سطورُ الحاجة من جواب /api/actual-demand. */
export const needsOfReading = (reading: any): DemandNeed[] => (Array.isArray(reading?.plan?.rows) ? reading.plan.rows : []).map((row: any) => ({ code: String(row.code || ""), name: String(row.name || ""), students: Number(row.students) || 0, graduates: Number(row.graduates) || 0, cap: Number(row.cap) || 0, track: row.track === "boys" || row.track === "girls" ? row.track : "" }));

/** حاجةُ المسار المفتوح وحده: الإحصائيةُ سطرٌ للبنين وسطرٌ للبنات، والكشفُ لأحدهما. بلا مسارٍ (كليةٌ لا تفصل) تبقى كلُّها. */
export const needsOfTrack = (needs: readonly DemandNeed[], track: Track): DemandNeed[] => needs.filter(need => !track || !need.track || need.track === track);
/** صفوفُ المسار المفتوح من كشفٍ فيه عمودُ الحرم؛ وصفٌّ لا يقول مسارَه يبقى. */
export const rowsOfTrack = (rows: readonly EnrollRow[], track: Track): EnrollRow[] => rows.filter(row => !track || !trackOf(row.campus) || trackOf(row.campus) === track);
export type ScaleVerdict = "open" | "full" | "filling" | "weak" | "ok";
export interface CourseScale {
  code: string; name: string;
  sections: number; seats: number; enrolled: number; waitlist: number;
  fullSections: number; fillingSections: number; weakSections: number;
  need: number | null; graduates: number;
  /** شعبٌ تُفتح: ما زاد من الحاجة على المقاعد، أو المنتظرون حين تمتلئ كلُّها. */
  open: number;
  verdict: ScaleVerdict;
  /** فرقُ المسجلين منذ آخر رفع؛ null بلا رفعٍ سابق. */
  delta: number | null;
}
export const FILLING_SHARE = 0.85;
export const WEAK_SHARE = 0.25;

/** رقمُ الكشف ورقمُ الإحصائية: متطابقان بخاناتهما، وإلا فبالخانات الثلاث الأخيرة إن لم يشترك فيها غيره. */
export function needFor(code: string, needs: readonly DemandNeed[]): DemandNeed | undefined {
  const exact = needs.filter(need => digitsOf(need.code) === code);
  if (exact.length) return { ...exact[0], students: exact.reduce((s, n) => s + n.students, 0), graduates: exact.reduce((s, n) => s + n.graduates, 0) };
  const tail = code.slice(-3);
  const near = needs.filter(need => digitsOf(need.code).slice(-3) === tail);
  const codes = new Set(near.map(need => digitsOf(need.code)));
  return codes.size === 1 ? { ...near[0], students: near.reduce((s, n) => s + n.students, 0), graduates: near.reduce((s, n) => s + n.graduates, 0) } : undefined;
}

export function courseScales(rows: readonly EnrollRow[], needs: readonly DemandNeed[], previous?: readonly EnrollRow[] | null): CourseScale[] {
  const byCode = new Map<string, EnrollRow[]>();
  for (const row of rows) byCode.set(row.code, [...(byCode.get(row.code) || []), row]);
  const before = new Map<string, number>();
  for (const row of previous || []) before.set(row.code, (before.get(row.code) || 0) + (row.enrolled || 0));
  const out: CourseScale[] = [];
  for (const [code, list] of byCode) {
    const seats = list.reduce((s, r) => s + (r.capacity || 0), 0);
    const enrolled = list.reduce((s, r) => s + (r.enrolled || 0), 0);
    const waitlist = list.reduce((s, r) => s + r.waitlist, 0);
    const share = (r: EnrollRow) => (r.capacity ? (r.enrolled || 0) / r.capacity : 0);
    const fullSections = list.filter(r => r.capacity && share(r) >= 1).length;
    const fillingSections = list.filter(r => r.capacity && share(r) >= FILLING_SHARE && share(r) < 1).length;
    const weakSections = list.filter(r => r.capacity && r.enrolled != null && share(r) < WEAK_SHARE).length;
    const demand = needFor(code, needs);
    const need = demand ? demand.students : null;
    const avgCap = list.length && seats ? seats / list.length : demand?.cap || 0;
    const shortBy = Math.max(need != null ? need - seats : 0, fullSections === list.length ? waitlist : 0);
    const open = shortBy > 0 && avgCap > 0 ? Math.ceil(shortBy / avgCap) : 0;
    const verdict: ScaleVerdict = open > 0 ? "open" : fullSections === list.length && seats > 0 ? "full" : fullSections + fillingSections > 0 ? "filling" : weakSections > 0 ? "weak" : "ok";
    out.push({
      code, name: list.find(r => r.title)?.title || demand?.name || "", sections: list.length, seats, enrolled, waitlist,
      fullSections, fillingSections, weakSections, need, graduates: demand?.graduates || 0, open, verdict,
      delta: previous ? enrolled - (before.get(code) || 0) : null,
    });
  }
  const rank: Record<ScaleVerdict, number> = { open: 0, full: 1, filling: 2, weak: 3, ok: 4 };
  return out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.graduates - a.graduates || b.open - a.open || a.code.localeCompare(b.code, "en", { numeric: true }));
}

export interface ScaleTotals { full: number; filling: number; open: number; weak: number; courses: number }
export function scaleTotals(scales: readonly CourseScale[]): ScaleTotals {
  return {
    full: scales.reduce((s, c) => s + c.fullSections, 0),
    filling: scales.reduce((s, c) => s + c.fillingSections, 0),
    open: scales.reduce((s, c) => s + c.open, 0),
    weak: scales.reduce((s, c) => s + c.weakSections, 0),
    courses: scales.length,
  };
}

/* ── الحفظ على هذا الجهاز: آخرُ كشفٍ وسابقُه لكل قسمٍ وفصل ─────────────────────── */
export interface StoredEnrollment { at: string; file: string; rows: EnrollRow[]; previous?: { at: string; rows: EnrollRow[] } | null }
export const enrollmentKey = (sectionId: number, termId: number) => `schedule:enrollment:${sectionId}:${termId}`;
export function readEnrollment(store: Pick<Storage, "getItem"> | null | undefined, sectionId: number, termId: number): StoredEnrollment | null {
  try {
    const raw = store?.getItem(enrollmentKey(sectionId, termId));
    const value = raw ? JSON.parse(raw) : null;
    /* نسخةٌ حُفظت قبلُ بلا أعمدة المقاعد (كلُّ صفوفها بلا مسجلين) لا تُعرض: حكمُها غير صحيح. */
    return value && Array.isArray(value.rows) && value.rows.some((row: EnrollRow) => row.enrolled != null) ? value as StoredEnrollment : null;
  } catch { return null; }
}
export function writeEnrollment(store: Pick<Storage, "getItem" | "setItem"> | null | undefined, sectionId: number, termId: number, file: string, rows: EnrollRow[], at = new Date().toISOString()): StoredEnrollment {
  const old = readEnrollment(store, sectionId, termId);
  const next: StoredEnrollment = { at, file, rows, previous: old ? { at: old.at, rows: old.rows } : null };
  try { store?.setItem(enrollmentKey(sectionId, termId), JSON.stringify(next)); } catch { /* الحفظ زينة: الشاشةُ تعرض ما قرأته */ }
  return next;
}

/** لـ«موعد»: الشعبة ومقررها في آخر كشف، برقم المقرر ورقم الشعبة كما يكتبهما الجدول. */
export function sectionInReport(stored: StoredEnrollment | null, courseCode: string, sectionCode: string): { row: EnrollRow | null; course: EnrollRow[] } | null {
  if (!stored) return null;
  const code = digitsOf(courseCode);
  if (!code) return null;
  let course = stored.rows.filter(row => row.code === code);
  if (!course.length) {
    const tail = code.slice(-3);
    const near = stored.rows.filter(row => row.code.slice(-3) === tail);
    if (new Set(near.map(row => row.code)).size === 1) course = near;
  }
  if (!course.length) return null;
  const key = digitsOf(sectionCode).replace(/^0+/, "");
  const row = key ? course.find(item => digitsOf(item.section).replace(/^0+/, "") === key) || null : null;
  return { row, course };
}
