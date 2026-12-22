/** مقرراتُ الدليل وأرقامُ كشف التسجيل: أيُّ رقمٍ في الكشف لأيِّ مقرر، وأقلُّها مقاعد. خالص. */
import { sectionInReport, type EnrollRow } from "./enrollmentReport";
import { shortCourseName } from "./planPeers";
import type { TogetherCourse } from "./takenTogether";

const rowsOf = (rows: readonly EnrollRow[], code: string): EnrollRow[] =>
  (code ? sectionInReport({ at: "", file: "", rows: [...rows] }, code, "")?.course || [] : []);

/** رقمُ المقرر في الكشف ← معرّفُه في الدليل، لما ورد في القائمة وحدها. */
export function reportIds(rows: readonly EnrollRow[], courses: ReadonlyArray<{ id: number; code: string }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const course of courses) for (const row of rowsOf(rows, course.code)) if (!out.has(row.code)) out.set(row.code, course.id);
  return out;
}

/** أقلُّ مقررات المجموعة مقاعدَ في الكشف: عنقُ الزجاجة. null = الكشف لا يذكرها كلها. */
export function seatHintOf(set: { courses: readonly Pick<TogetherCourse, "code" | "name">[] }, rows: readonly EnrollRow[]): { name: string; seats: number } | null {
  if (!rows.length) return null;
  const all = set.courses.map(course => {
    const mine = rowsOf(rows, course.code);
    return { name: shortCourseName(course.name || course.code), seats: mine.length ? mine.reduce((sum, row) => sum + (row.capacity || 0), 0) : -1 };
  });
  return all.some(item => item.seats < 0) ? null : all.reduce((least, item) => (item.seats < least.seats ? item : least));
}
