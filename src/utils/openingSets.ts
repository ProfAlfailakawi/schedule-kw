/**
 * ── «يُفتح بها»: مقرراتٌ تُؤخذ معًا فتفتح مقرراً تالياً، وهل يجد الطالب طريقه إليها كلها؟ ─────
 *
 * مثال المالك: «الشفافيات» و«اللوحات» معاً تفتحان «المجسمات والعرائس». المجموعاتُ من صحيفة القسم
 * (unlockGroupsOfPlans)، والصفوفُ من جدول الفصل أو من مواعيد كشف التسجيل نفسه.
 *
 * «الطريق» شعبةٌ من كل مقرر بلا تداخل بين أيٍّ منها. فالحال:
 *   • stuck   لا طريق: كلُّ التركيبات متداخلة. وحدها تُعدّ في شارة الشريط.
 *   • some    تداخلٌ له بديل.   • clear لا تداخل.   • unoffered مقررٌ منها بلا شعبةٍ في الفصل: لا حكم.
 * ملاحظةٌ لا تمنع حفظاً. ملفٌّ خالص بلا React ولا شبكة؛ يُختبر في tests/opening-sets-audit.ts.
 */
import { shortCourseName, type LevelGroup, type UnlockGroup } from "./planPeers";
import { sectionCodeKey, SLOT_DAYS, type SlotRow } from "./sameSlot";
import { blockedTest, clockOf, courseOf, overlap, pairOf, takenTogetherView, type TogetherClash, type TogetherCourse, type TogetherCourseInfo, type TogetherPair } from "./takenTogether";

export type OpeningState = "stuck" | "some" | "clear" | "unoffered";
export interface OpeningSet {
  key: string;
  nextId: number;
  nextName: string;
  courses: TogetherCourse[];
  pairs: TogetherPair[];
  clashes: TogetherClash[];
  /** تركيباتُ شعبةٍ من كل مقرر: كلها، والخالية من التداخل. */
  total: number;
  free: number;
  state: OpeningState;
}
type Info = (id: number) => TogetherCourseInfo | undefined;

/** فوق هذا العدد لا تُعدّ التركيبات واحدةً واحدة: يكفي أن يوجد طريق. */
const COUNT_LIMIT = 200_000;

function freePaths(courses: readonly TogetherCourse[], blocked: (a: number, b: number) => boolean, limit: number): number {
  /* الأقلُّ شعباً أولاً: يُقطع الفرعُ المتداخل باكراً. */
  const order = [...courses].sort((a, b) => a.sections.length - b.sections.length);
  let found = 0;
  const walk = (at: number, chosen: Array<{ id: number; section: TogetherCourse["sections"][number] }>) => {
    if (found >= limit) return;
    if (at === order.length) { found += 1; return; }
    const course = order[at];
    for (const section of course.sections) {
      const hit = chosen.some(held => !blocked(held.id, course.id) && held.section.meetings.some(x => section.meetings.some(y => overlap(x, y))));
      if (!hit) walk(at + 1, [...chosen, { id: course.id, section }]);
    }
  };
  walk(0, []);
  return found;
}

const RANK: Record<OpeningState, number> = { stuck: 0, some: 1, clear: 2, unoffered: 3 };

export function openingSetsOf(groups: readonly UnlockGroup[], rows: readonly SlotRow[], info: Info): OpeningSet[] {
  const seen = new Set<string>();
  const out: OpeningSet[] = [];
  for (const group of groups) {
    const ids = [...new Set(group.courseIds.map(Number).filter(Boolean))].sort((a, b) => a - b);
    const key = `${group.nextCourseId}|${ids.join(",")}`;
    if (ids.length < 2 || seen.has(key)) continue;
    seen.add(key);
    const blocked = blockedTest(group.blocked);
    const courses = ids.map(id => courseOf(id, rows, info)).sort((x, y) => x.code.localeCompare(y.code, "en", { numeric: true }) || x.id - y.id);
    const offered = courses.every(course => course.sections.length);
    const pairs = courses.flatMap((a, i) => courses.slice(i + 1).flatMap(b => (blocked(a.id, b.id) || !a.sections.length || !b.sections.length ? [] : [pairOf(a, b)])));
    const total = offered ? courses.reduce((product, course) => product * course.sections.length, 1) : 0;
    const free = total ? freePaths(courses, blocked, total > COUNT_LIMIT ? 1 : total) : 0;
    const state: OpeningState = !total ? "unoffered" : !free ? "stuck" : pairs.some(pair => pair.clashes.length) ? "some" : "clear";
    out.push({ key, nextId: Number(group.nextCourseId), nextName: shortCourseName(group.nextCourseName), courses, pairs, clashes: pairs.flatMap(pair => pair.clashes), total: total > COUNT_LIMIT ? 0 : total, free, state });
  }
  return out.map((set, index) => ({ set, index })).sort((x, y) => RANK[x.set.state] - RANK[y.set.state] || x.index - y.index).map(({ set }) => set);
}

/** «9 من 10 بلا تداخل»، بأقل الكلمات. */
export function openingLine(set: Pick<OpeningSet, "state" | "free" | "total">): string {
  if (set.state === "unoffered") return "مقررٌ منها غير مطروح";
  if (set.state === "stuck") return "كل التركيبات متداخلة";
  if (set.state === "clear") return "بلا تداخل";
  return set.total ? `${set.free} من ${set.total} بلا تداخل` : "تداخلٌ له بديل";
}

/** الشعبتان في سطرٍ واحد وإن تداخلتا في يومين. */
export interface ClashLine { a: number; b: number; aSection: string; bSection: string; aRowId: number; when: Array<{ days: string[]; from: number; to: number }> }
export function clashLines(clashes: readonly TogetherClash[]): ClashLine[] {
  const lines = new Map<string, ClashLine>();
  for (const clash of clashes) {
    const key = `${clash.a}.${clash.aKey}|${clash.b}.${clash.bKey}`;
    const line = lines.get(key) || { a: clash.a, b: clash.b, aSection: clash.aSection, bSection: clash.bSection, aRowId: clash.aRowId, when: [] };
    const same = line.when.find(item => item.from === clash.from && item.to === clash.to);
    if (!same) line.when.push({ days: [clash.day], from: clash.from, to: clash.to });
    else if (!same.days.includes(clash.day)) same.days.push(clash.day);
    lines.set(key, line);
  }
  return [...lines.values()];
}

/* ── ما بلا طريق ─────────────────────────────────────────────────────────── */

export interface StuckItem {
  /** يحمل أوقات الشعب: تغيّرُ أيٍّ منها يعيد تنبيهاً تُجوهل. */
  key: string;
  kind: "opening" | "level";
  courseIds: number[];
  /** المقررُ الذي لا يُفتح، أو المستوى. */
  title: string;
}

const timesOf = (courses: readonly TogetherCourse[]) => courses.flatMap(course => course.sections.map(section => `${course.id}.${section.code}@${section.meetings.map(m => `${m.day[1]}${m.day[2]}${m.from}-${m.to}`).sort().join("+")}`)).sort().join(";");
/** بصمةٌ قصيرة ثابتة. */
const stamp = (text: string) => { let hash = 5381; for (const ch of text) hash = ((hash * 33) ^ (ch.codePointAt(0) || 0)) >>> 0; return hash.toString(36); };
export const openingKey = (set: Pick<OpeningSet, "key" | "courses">) => `o:${set.key}:${stamp(timesOf(set.courses))}`;

/** كلُّ ما لا طريق فيه: مجموعةٌ تفتح مقرراً، ثم زوجُ مستوى واحد لا تجمعه مجموعةٌ مذكورة. */
export function stuckItems(openings: readonly OpeningSet[], levels: readonly LevelGroup[], rows: readonly SlotRow[], info: Info): StuckItem[] {
  const out: StuckItem[] = openings.filter(set => set.state === "stuck").map(set => ({ key: openingKey(set), kind: "opening", courseIds: set.courses.map(course => course.id), title: set.nextName }));
  const told = new Set<string>();
  const pairKey = (a: number, b: number) => `${Math.min(a, b)}|${Math.max(a, b)}`;
  for (const set of openings) if (set.state === "stuck") for (const pair of set.pairs) if (!pair.free) told.add(pairKey(pair.a, pair.b));
  for (const group of takenTogetherView(levels, [], rows, info).groups) {
    for (const pair of group.pairs) {
      if (pair.free || told.has(pairKey(pair.a, pair.b))) continue;
      told.add(pairKey(pair.a, pair.b));
      const courses = group.courses.filter(course => course.id === pair.a || course.id === pair.b);
      out.push({ key: `l:${pairKey(pair.a, pair.b)}:${stamp(timesOf(courses))}`, kind: "level", courseIds: [pair.a, pair.b], title: `المستوى ${group.level}` });
    }
  }
  return out;
}

/* ── بعد الحفظ ───────────────────────────────────────────────────────────── */

export interface SaveNote { tone: "stuck" | "some"; text: string }

/** سطرٌ واحد بعد حفظ موعد: مع أيِّ قرينٍ تداخلت شعبتُه، وماذا تفتحان. null = لا شيء يُقال. */
export function togetherSaveNote(savedId: number, facts: { unlockGroups: readonly UnlockGroup[]; levelGroups: readonly LevelGroup[] }, rows: readonly SlotRow[], info: Info): SaveNote | null {
  const saved = rows.find(row => Number(row.id) === Number(savedId));
  const courseId = Number(saved?.AdCourseId) || 0;
  if (!saved || !courseId) return null;
  const code = sectionCodeKey(saved.SCode) || `#${saved.id}`;
  const mine = (clash: TogetherClash) => (clash.a === courseId && clash.aKey === code) || (clash.b === courseId && clash.bKey === code);
  const nameOf = (id: number) => shortCourseName(info(id)?.name || info(id)?.code || "مقرر آخر");
  const line = (clash: TogetherClash) => {
    const own = clash.a === courseId && clash.aKey === code;
    const [me, mySection, other, otherSection] = own ? [clash.a, clash.aSection, clash.b, clash.bSection] : [clash.b, clash.bSection, clash.a, clash.aSection];
    return `«${nameOf(me)}» ${mySection} تتداخل مع «${nameOf(other)}» ${otherSection}`;
  };
  const sets = openingSetsOf(facts.unlockGroups.filter(group => group.courseIds.map(Number).includes(courseId)), rows, info);
  for (const set of sets) {
    const clash = set.clashes.find(mine);
    if (clash) return { tone: set.state === "stuck" ? "stuck" : "some", text: `${line(clash)}، ومعاً تفتحان «${set.nextName}» · ${openingLine(set)}` };
  }
  let first: SaveNote | null = null;
  for (const group of takenTogetherView(facts.levelGroups.filter(item => item.courseIds.map(Number).includes(courseId)), [], rows, info).groups) {
    for (const pair of group.pairs) {
      const clash = pair.clashes.find(mine);
      if (!clash) continue;
      const note: SaveNote = { tone: pair.free ? "some" : "stuck", text: `${line(clash)}، وتُؤخذان معًا · ${pair.free ? "لهما بديل" : "كل الشعب متداخلة"}` };
      if (note.tone === "stuck") return note;
      first = first || note;
    }
  }
  return first;
}

/** حالُ مجموعات مقرر الموعد لو حُفظ كما هو الآن: صفُّه القديم يُستبدل بالجاري.
    ومعرّفُه موجب: السالبُ صفُّ «وضع تجربة» فلا يُعدّ. */
export function openingsWithCandidate(groups: readonly UnlockGroup[], rows: readonly SlotRow[], candidate: SlotRow & { AdCourseId?: number }, excludeId: number | string | null | undefined, info: Info): OpeningSet[] {
  const courseId = Number(candidate.AdCourseId) || 0;
  const mine = groups.filter(group => group.courseIds.map(Number).includes(courseId));
  if (!courseId || !mine.length) return [];
  return openingSetsOf(mine, [...rows.filter(row => excludeId == null || String(row.id) !== String(excludeId)), { ...candidate, id: Number.MAX_SAFE_INTEGER }], info);
}

/* ── مواعيد كشف التسجيل ──────────────────────────────────────────────────── */

export interface ReportMeeting { days: number[]; from: number; to: number }
/** 1 = الأحد … 5 = الخميس كما يطبعها التسجيل. */
export function reportSlotRows(rows: ReadonlyArray<{ code: string; section: string; meets?: readonly ReportMeeting[] }>, idOf: (code: string) => number | undefined): SlotRow[] {
  let id = 0;
  return rows.flatMap(row => {
    const courseId = idOf(row.code);
    if (!courseId) return [];
    return (row.meets || []).map(meeting => {
      const flags: Partial<SlotRow> = {};
      for (const day of meeting.days) { const slot = SLOT_DAYS.at(day - 1); if (day >= 1 && slot) flags[slot.key] = true; }
      id += 1;
      return { id, AdCourseId: courseId, SCode: row.section, fstarttime: clockOf(meeting.from), fendtime: clockOf(meeting.to), ...flags } as SlotRow;
    });
  });
}

/* ── «تجاهل» على هذا الجهاز ─────────────────────────────────────────────── */

export const TOGETHER_IGNORED_EVENT = "schedule:together-ignored";
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const ignoredKey = (sectionId: number, termId: number) => `schedule:together-ignored:${sectionId}:${termId}`;
export function readIgnored(store: Pick<Store, "getItem"> | null | undefined, sectionId: number, termId: number): Set<string> {
  try { const list = JSON.parse(store?.getItem(ignoredKey(sectionId, termId)) || "[]"); return new Set(Array.isArray(list) ? list.map(String) : []); } catch { return new Set(); }
}
/** يحفظ مفاتيح ما يزال قائماً وحده: ما حُلّ لا يبقى له أثر. */
export function writeIgnored(store: Store | null | undefined, sectionId: number, termId: number, key: string, on: boolean, alive: readonly string[]): Set<string> {
  const next = readIgnored(store, sectionId, termId);
  if (on) next.add(key); else next.delete(key);
  const kept = [...next].filter(item => alive.includes(item));
  try { store?.setItem(ignoredKey(sectionId, termId), JSON.stringify(kept)); } catch { /* الجهاز يمنع الحفظ: يبقى التنبيه ظاهراً */ }
  return new Set(kept);
}
