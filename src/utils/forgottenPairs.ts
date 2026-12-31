/**
 * ── «نزل أحدهما وبقي الآخر»: مقررٌ في الجدول، وما يُؤخذ معه بلا شعبة ─────────────────
 *
 * مثال المالك: نزلت «الشفافيات» ونُسيت «اللوحات» مع السرعة، ومعاً تفتحان «المجسمات».
 *   • opens  يفتحان معاً مقرراً تالياً: بطاقةٌ في أعلى الشاشة، وتُعدّ في شارة الشريط.
 *   • level  يجمعهما المستوى وحده: سطرٌ هادئ لا يُعدّ، فليس كلُّ مستوى يُطرح كاملاً كل فصل.
 *
 * يسكت عمّا أغلق القسمُ طرحه أو أجّله، وعمّا لم يصل إليه الطلبة، وعمّا ليس من مقررات الكلية المفتوحة.
 * والسجلّان بالرقم القصير نفسه مقررٌ واحد: طرحُ أحدهما طرحٌ للآخر. وشعبةٌ بلا وقتٍ بعدُ مُنزَّلة.
 * بلا قراءةٍ لحالة الطرح لا حكم: `offering = null` يُعيد المرشّحين وحدهم، ولا تُعرض.
 * ملفٌّ خالص بلا React ولا شبكة؛ يُختبر في tests/forgotten-pairs-audit.ts.
 */
import { offeringView } from "./courseOffering";
import { historyAcrossRecords, reachLocked } from "./courseReach";
import { shortCourseName, type LevelGroup, type UnlockGroup } from "./planPeers";
import type { OfferingSnapshot } from "./prepublishReach";
import { isPracticeRow, sectionCodeKey, type SlotRow } from "./sameSlot";
import { blockedTest, type TogetherCourseInfo } from "./takenTogether";

export interface ForgottenPeer { id: number; name: string; sections: number }
export interface ForgottenCourse {
  /** لزرّ «تجاهل»: يبقى متجاهَلاً ما بقي بلا شعبة. */
  key: string;
  courseId: number;
  code: string;
  name: string;
  kind: "opens" | "level";
  /** ما يُؤخذ معه وهو في الجدول. */
  peers: ForgottenPeer[];
  /** ما يُفتح بهما معاً؛ فارغٌ في المستوى. */
  opens: string[];
  level: number;
}
export const FORGOTTEN_PREFIX = "f:";

interface Input {
  unlockGroups: readonly UnlockGroup[];
  levelGroups: readonly LevelGroup[];
  rows: readonly SlotRow[];
  info: (id: number) => TogetherCourseInfo | undefined;
  offering: OfferingSnapshot | null;
}

export function forgottenCourses({ unlockGroups, levelGroups, rows, info, offering }: Input): ForgottenCourse[] {
  const planned = new Map<number, Set<string>>();
  for (const row of rows) {
    if (isPracticeRow(row)) continue;
    const id = Number(row.AdCourseId), held = planned.get(id) || new Set<string>();
    held.add(sectionCodeKey(row.SCode) || `#${row.id}`); planned.set(id, held);
  }
  if (!planned.size) return [];
  const catalogue = offering ? new Map(offering.courses.map(course => [Number(course.id), course] as const)) : null;
  const codeOf = (id: number) => catalogue?.get(id)?.code || info(id)?.code || "";
  const twins = historyAcrossRecords(new Set([...(catalogue?.keys() || []), ...planned.keys()]), codeOf);
  const sectionsOf = (id: number) => Math.max(0, ...[id, ...(codeOf(id) ? twins(id) : [])].map(twin => planned.get(twin)?.size || 0));
  const nameOf = (id: number) => shortCourseName(info(id)?.name || catalogue?.get(id)?.name || info(id)?.code || `مقرر ${id}`);
  const expected = (id: number) => !catalogue || (catalogue.has(id) && offeringView(offering!.doc, id).selectable && !reachLocked(offering!.reach?.courses?.[id]));

  const found = new Map<number, ForgottenCourse>();
  const scan = (kind: ForgottenCourse["kind"], group: { courseIds: readonly number[]; blocked: number[][] }, opens: string, level: number) => {
    const ids = [...new Set(group.courseIds.map(Number).filter(Boolean))], blocked = blockedTest(group.blocked);
    for (const id of ids) {
      if (sectionsOf(id) || !expected(id)) continue;
      const peers = ids.filter(other => other !== id && !blocked(id, other) && sectionsOf(other));
      const held = found.get(id);
      if (!peers.length || (held && held.kind !== kind)) continue;
      const item = held || { key: `${FORGOTTEN_PREFIX}${id}`, courseId: id, code: codeOf(id), name: nameOf(id), kind, peers: [], opens: [], level };
      for (const peer of peers) if (!item.peers.some(known => known.id === peer)) item.peers.push({ id: peer, name: nameOf(peer), sections: sectionsOf(peer) });
      if (opens && !item.opens.includes(opens)) item.opens.push(opens);
      found.set(id, item);
    }
  };
  for (const group of unlockGroups) scan("opens", group, shortCourseName(group.nextCourseName), 0);
  for (const group of levelGroups) scan("level", group, "", Number(group.level) || 0);
  return [...found.values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "opens" ? -1 : 1) || a.level - b.level || a.code.localeCompare(b.code, "en", { numeric: true }) || a.courseId - b.courseId);
}
