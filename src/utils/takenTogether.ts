/**
 * ── شاشة «تُؤخذ معًا»: كل مجموعات المستوى في صحائف القسم، وأين تتداخل شعبُها ─────────
 *
 * المجموعاتُ نفسُها التي تقرؤها شارةُ «في الوقت نفسه» داخل «موعد» (levelGroupsOfPlans عبر
 * /api/schedules/coreq-pairs)، والصفوفُ صفوفُ الفصل المفتوح. ملفٌّ خالص بلا React ولا شبكة.
 *
 *   • تداخل: شعبةٌ من مقرر وشعبةٌ من قرينه في يومٍ واحد ووقتٍ متداخل. زوجٌ بينهما سلسلةُ مسبقات لا يُعدّ.
 *   • «باقٍ توزيع»: للزوج تركيبةُ شعبتين واحدةٌ على الأقل بلا تداخل، فالطالب يجد طريقه.
 * صفوفُ «وضع تجربة» لا تُعدّ، وصفٌّ بلا وقتٍ يُقرأ لا يُرسم.
 */
import type { LevelGroup } from "./planPeers";
import { isPracticeRow, sectionCodeKey, SLOT_DAYS, slotMinutes, type SlotDay, type SlotRow } from "./sameSlot";

export interface TogetherCourseInfo { code: string; name: string }
export interface TogetherMeeting { rowId: number; day: SlotDay; from: number; to: number }
export interface TogetherSection { key: string; code: string; meetings: TogetherMeeting[] }
export interface TogetherCourse { id: number; code: string; name: string; sections: TogetherSection[] }
export interface TogetherClash {
  a: number; b: number;
  aSection: string; bSection: string;
  /** مفتاحا الشعبتين (01 = 1). */
  aKey: string; bKey: string;
  aRowId: number; bRowId: number;
  day: SlotDay; from: number; to: number;
}
export interface TogetherPair { a: number; b: number; clashes: TogetherClash[]; free: boolean }
export interface TogetherGroup {
  key: string;
  level: number;
  planLabel: string;
  courses: TogetherCourse[];
  pairs: TogetherPair[];
  clashCount: number;
}
export interface TogetherView { groups: TogetherGroup[]; unleveled: TogetherCourse[]; clashCount: number; courseCount: number }

const meets = (row: SlotRow): TogetherMeeting[] => {
  const from = slotMinutes(row.fstarttime), to = slotMinutes(row.fendtime);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];
  return SLOT_DAYS.filter(day => row[day.key]).map(day => ({ rowId: Number(row.id) || 0, day: day.key, from, to }));
};

export function courseOf(id: number, rows: readonly SlotRow[], info: (id: number) => TogetherCourseInfo | undefined): TogetherCourse {
  const sections = new Map<string, TogetherSection>();
  for (const row of rows) {
    if (Number(row.AdCourseId) !== id || isPracticeRow(row)) continue;
    const code = sectionCodeKey(row.SCode) || `#${row.id}`;
    const held = sections.get(code) || { key: code, code: String(row.SCode ?? "").trim() || code, meetings: [] };
    held.meetings.push(...meets(row));
    sections.set(code, held);
  }
  const known = info(id);
  return { id, code: known?.code || "", name: known?.name || "", sections: [...sections.values()].filter(section => section.meetings.length) };
}

export const overlap = (x: TogetherMeeting, y: TogetherMeeting) => x.day === y.day && x.from < y.to && y.from < x.to;

export function pairOf(a: TogetherCourse, b: TogetherCourse): TogetherPair {
  const clashes: TogetherClash[] = [];
  let free = false;
  for (const sa of a.sections) for (const sb of b.sections) {
    let hit = false;
    for (const x of sa.meetings) for (const y of sb.meetings) {
      if (!overlap(x, y)) continue;
      hit = true;
      clashes.push({ a: a.id, b: b.id, aSection: sa.code, bSection: sb.code, aKey: sa.key, bKey: sb.key, aRowId: x.rowId, bRowId: y.rowId, day: x.day, from: Math.max(x.from, y.from), to: Math.min(x.to, y.to) });
    }
    if (!hit) free = true;
  }
  return { a: a.id, b: b.id, clashes, free };
}

export const blockedTest = (blocked: ReadonlyArray<readonly number[]> = []) => {
  const keys = new Set(blocked.map(pair => `${Math.min(pair[0], pair[1])}|${Math.max(pair[0], pair[1])}`));
  return (a: number, b: number) => keys.has(`${Math.min(a, b)}|${Math.max(a, b)}`);
};

export function takenTogetherView(
  groups: readonly LevelGroup[],
  unleveled: readonly number[],
  rows: readonly SlotRow[],
  info: (id: number) => TogetherCourseInfo | undefined,
): TogetherView {
  const byCode = (x: TogetherCourse, y: TogetherCourse) => x.code.localeCompare(y.code, "en", { numeric: true }) || x.id - y.id;
  const built = groups.map((group, index) => {
    const isChained = blockedTest(group.blocked);
    const courses = [...new Set(group.courseIds.map(Number).filter(Boolean))].map(id => courseOf(id, rows, info)).sort(byCode);
    const pairs: TogetherPair[] = [];
    for (let i = 0; i < courses.length; i++) for (let j = i + 1; j < courses.length; j++) {
      const a = courses.at(i)!, b = courses.at(j)!;
      if (isChained(a.id, b.id) || !a.sections.length || !b.sections.length) continue;
      pairs.push(pairOf(a, b));
    }
    const clashCount = pairs.reduce((sum, pair) => sum + pair.clashes.length, 0);
    return { key: `${group.planLabel || ""}|${group.level || 0}|${index}`, level: Number(group.level) || 0, planLabel: String(group.planLabel || ""), courses, pairs, clashCount };
  }).sort((x, y) => x.planLabel.localeCompare(y.planLabel) || x.level - y.level);
  const lonely = [...new Set(unleveled.map(Number).filter(Boolean))].map(id => courseOf(id, rows, info)).sort(byCode);
  const ids = new Set(built.flatMap(group => group.courses.map(course => course.id)));
  return { groups: built, unleveled: lonely, clashCount: built.reduce((sum, group) => sum + group.clashCount, 0), courseCount: ids.size };
}

/** «10:00» من الدقائق. */
export const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
