/**
 * ── «منذ متى؟» على الورقة الرسمية ───────────────────────────────────────────
 *
 * «تقرير تغييرات الجدول» المطبوع (AuthorityPdfReport) يقرأ صفوفاً بشكلٍ واحد:
 * حالُ الصف، والخاناتُ التي تغيّرت بأسمائها الخام، والرقمُ المرجعي، والصفّ
 * «كان» و«صار». وفرقُ «منذ متى؟» (diffSchedules) يحمل ذلك كلَّه بشكلٍ آخر،
 * فيُترجَم هنا مرّةً واحدة — والورقةُ نفسها لا تُمسّ.
 *
 * ولا يخرج من هنا رقمٌ مدني: الأساتذةُ يُرسلون باسمٍ ومعرّفٍ فقط.
 */
import type { DiffEntry, DiffFieldKey } from "./scheduleDiff";
import { sincePrintLine } from "./changesBaseline";

export type SincePrintEntry = {
  status: "added" | "deleted" | "changed";
  changedFields: string[];
  referenceNumber: string;
  sectionRenumbered?: boolean;
  source: Record<string, unknown> | null;
  current: Record<string, unknown> | null;
};

export type SincePrint = {
  counts: { added: number; deleted: number; changed: number; unchanged: number };
  rows: SincePrintEntry[];
  courses: Array<{ AdCourseId: number; AdSectionId?: number; CourseCode?: string; CourseName?: string; CourseCredit?: unknown; CourseHours?: unknown; MaxStudent?: unknown }>;
  instructors: Array<{ AdInstructorId: number; AdInstructorName: string }>;
  visitingIds: number[];
  sectionCode: string;
  /** مفتاحُ القسم ذو الخانات الأربع لكل قسمٍ تملكه مقرراتُ الورقة (رقم المقرر السباعي). */
  departmentKeys: Record<string, string>;
};

const RAW_FIELDS: Record<DiffFieldKey, string[]> = {
  course: ["AdCourseId"],
  sectionCode: ["SCode"],
  days: ["fsunday", "fmonday", "ftuesday", "fwednesday", "fthursday"],
  time: ["fstarttime", "fendtime"],
  room: ["AdRoomCode", "AdRoomHall"],
  instructor: ["AdInstructorId"],
};

const same = (a: unknown, b: unknown) => String(a ?? "").trim() === String(b ?? "").trim();

/** الخاناتُ الخام التي تغيّرت: القاعةُ تُفصل إلى مبناها ورقمها، فلا تُلوَّن خانةٌ لم تتحرّك. */
export function rawChangedFields(entry: Pick<DiffEntry, "changes">, source: any, current: any): string[] {
  const out: string[] = [];
  for (const change of entry.changes) {
    const fields = RAW_FIELDS[change.field] || [];
    const moved = change.field === "room" ? fields.filter(field => !same(source?.[field], current?.[field])) : fields;
    out.push(...(moved.length ? moved : fields));
  }
  return [...new Set(out)];
}

export function sinceAuthorityRows(entries: readonly DiffEntry[], context: {
  courses: any[];
  instructors: any[];
  visitingIds: number[];
  sectionCode: string;
  departmentKeyOf: (sectionId: number) => string;
  unchanged?: number;
}): SincePrint {
  const rows: SincePrintEntry[] = entries.map(entry => {
    const status = entry.kind === "removed" ? "deleted" : entry.kind;
    const source = entry.kind === "added" ? null : entry.kind === "removed" ? (entry.row as any) : ((entry.before as any) || null);
    const current = entry.kind === "removed" ? null : (entry.row as any);
    const changedFields = entry.kind === "changed" ? rawChangedFields(entry, source, current) : [];
    return {
      status,
      changedFields,
      referenceNumber: String(source?.referenceNumber || (entry.row as any)?.referenceNumber || ""),
      /* رقمُ الشعبة هنا تعديلٌ من القسم، لا ترقيمُ استيراد: تُلوَّن خانتُه. */
      sectionRenumbered: changedFields.includes("SCode") || undefined,
      source,
      current,
    };
  });
  const courseIds = new Set<number>(), instructorIds = new Set<number>(), sectionIds = new Set<number>();
  for (const row of rows) for (const side of [row.source, row.current]) {
    if (!side) continue;
    courseIds.add(Number(side.AdCourseId));
    instructorIds.add(Number(side.AdInstructorId));
    if (Number(side.AdSectionId)) sectionIds.add(Number(side.AdSectionId));
  }
  const courses = context.courses.filter(course => courseIds.has(Number(course.AdCourseId)));
  for (const course of courses) if (Number(course.AdSectionId)) sectionIds.add(Number(course.AdSectionId));
  return {
    counts: {
      added: rows.filter(row => row.status === "added").length,
      deleted: rows.filter(row => row.status === "deleted").length,
      changed: rows.filter(row => row.status === "changed").length,
      unchanged: Number(context.unchanged || 0),
    },
    rows,
    courses: courses.map(course => ({
      AdCourseId: Number(course.AdCourseId), AdSectionId: Number(course.AdSectionId) || undefined,
      CourseCode: course.CourseCode, CourseName: course.CourseName,
      CourseCredit: course.CourseCredit, CourseHours: course.CourseHours, MaxStudent: course.MaxStudent,
    })),
    instructors: context.instructors.filter(person => instructorIds.has(Number(person.AdInstructorId))).map(person => ({
      AdInstructorId: Number(person.AdInstructorId), AdInstructorName: String(person.AdInstructorName || ""),
    })),
    visitingIds: context.visitingIds.filter(id => instructorIds.has(Number(id))),
    sectionCode: context.sectionCode,
    departmentKeys: Object.fromEntries([...sectionIds].map(id => [String(id), context.departmentKeyOf(id)])),
  };
}

/**
 * ما تأخذه الورقة الرسمية (AuthorityPdfReport) من حصيلة «منذ متى؟» — مرّةً واحدة
 * لموضعَي الطباعة: شاشة «تغييرات الجدول» و«الاستعلامات والتقارير».
 * وسطرُ الفترة يقول من أين تبدأ الحصيلة فعلاً: أقدمُ نقطةٍ متاحة إن لم يصل السجلّ.
 */
export function sinceSheetProps(sincePrint: SincePrint, since: { from: string; truncated: boolean; oldestAt: string | null }) {
  return {
    report: { draftId: "", name: "", sourceFileName: "", counts: sincePrint.counts, rows: sincePrint.rows },
    sectionCode: sincePrint.sectionCode,
    courseById: new Map<number, any>(sincePrint.courses.map(course => [course.AdCourseId, course])),
    departmentKeyBySection: new Map<number, string>(Object.entries(sincePrint.departmentKeys).map(([id, key]) => [Number(id), key])),
    instructorById: new Map<number, any>(sincePrint.instructors.map(person => [person.AdInstructorId, person])),
    visitingIds: new Set<number>(sincePrint.visitingIds),
    periodLine: sincePrintLine(since.truncated && since.oldestAt ? since.oldestAt : since.from),
  };
}
export type SinceSheet = ReturnType<typeof sinceSheetProps>;
