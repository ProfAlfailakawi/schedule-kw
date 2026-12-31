/**
 * ── «افتح شعبة»: أيُّ شعبٍ جديدةٍ يحتاجها الفصل، ولماذا، وفي أي وقت ─────────────────
 *
 * يجمع كشفَ التسجيل (المقاعد والمسجلون) مع جدول الفصل ومجموعات الصحيفة، فيخرج بسطرٍ واحد لكل مقرر:
 *   • full   امتلأت شعبُه كلُّها؛ شعبةٌ واحدة، أو ما يسع قائمةَ الانتظار إن ذكرها الكشف.
 *   • clash  ما بقي فيه مقعدٌ من شعبه يتداخل كلُّه مع مقررٍ يُؤخذ معه، فلا طريق للطالب.
 *
 * لمقررات «تُؤخذ معاً» وحدها: أعضاءُ مجموعاتها، وما هو إجباريٌّ بلا مستوى.
 * الشعبةُ الممتلئة ليست بديلاً: تُستبعد قبل البحث عن طريق. والمجموعةُ المسدودة تُفتح لها شعبةٌ من
 * المقرر الذي يفكّ أكثرَ من غيره، لا من كل أطرافها. وما أُضيف إلى الجدول بعد الكشف يُطرح من العدد.
 * الوقتُ المقترح من أوقات القسم نفسه، ولا يتداخل مع ما يُؤخذ مع المقرر؛ والقاعةُ والأستاذ يفحصهما «موعد».
 * والإحصائيةُ سقفٌ لا سبب: تعدّ كلَّ من يحتاج المقرر لا من سيسجّله، فتمنع الزيادة ولا تفتح شعبةً وحدها.
 *   • من بقي بلا مقعد أقلُّ من نصف شعبة: لا شعبة، بل مقاعدُ في الموجودة (spare).
 *   • تعارضٌ ومقاعدُ المقرر تكفي من يحتاجه: يُنقل موعدُ أقلِّ شعبه طلبةً (move) ولا تُفتح شعبة.
 * الكشفُ يقول الأعداد لا الأسماء: لا يُحسب منه كم طالباً تعارض جدوله، ولا يُدّعى.
 * ملفٌّ خالص بلا React ولا شبكة؛ يُختبر في tests/section-advice-audit.ts.
 */
import { courseScales, digitsOf, needFor, sectionInReport, FILLING_SHARE, type DemandNeed, type EnrollRow } from "./enrollmentReport";
import { clashLines, type ClashLine, type StuckItem } from "./openingSets";
import { shortCourseName, type LevelGroup, type UnlockGroup } from "./planPeers";
import { reportIds } from "./reportCourses";
import { isPracticeRow, sectionCodeKey, type SlotDay, type SlotRow } from "./sameSlot";
import { blockedTest, courseOf, overlap, pairOf, type TogetherCourse, type TogetherCourseInfo, type TogetherMeeting, type TogetherSection } from "./takenTogether";

export type AdviceReason = "full" | "clash";
export interface AdviceSlot { days: SlotDay[]; from: number; to: number }
export interface AdviceFill { section: string; enrolled: number; capacity: number }
export interface AdvicePeer { id: number; name: string; /** المقررُ الذي يفتحانه معاً، أو فارغٌ لمستوى واحد. */ opens: string }
export interface SectionAdvice {
  key: string;
  courseId: number;
  code: string;
  name: string;
  open: number;
  reasons: AdviceReason[];
  /** من الكشف؛ أصفارٌ حين لا يذكره. */
  sections: number; fullSections: number; enrolled: number; seats: number; waitlist: number;
  /** كلُّ شعبةٍ في الكشف وكم امتلأت. */
  fills: AdviceFill[];
  peers: AdvicePeer[];
  /** صحيح: التداخلُ في كل الأوقات؛ خطأ: له بديلٌ لكنه ممتلئ. */
  allTimes: boolean;
  /** شعبُه المتداخلة مع قرنائه في الجدول، بأوقاتها. */
  clashes: ClashLine[];
  /** مفاتيحُ تنبيهات الشارة التي يجيب عنها هذا السطر، لزرّ «تجاهل». */
  alerts: string[];
  slots: AdviceSlot[];
  /** من يحتاجه في الإحصائية؛ null بلا إحصائية له. */
  need: number | null;
  /** من لا مقعد له منهم، أو المنتظرون إن كانوا أكثر. */
  left: number;
  /** حين يكفي نقلُ موعد: لا شعبةَ جديدة (open = 0). */
  move: AdviceMove | null;
}
/** شعبةٌ قائمة يكفي نقلُ موعدها. */
export interface AdviceMove { section: string; rowId: number; /** من فيها؛ null حين لا يذكرها الكشف. */ enrolled: number | null }
/** امتلأ، ومن بقي لا يملأ نصف شعبة. */
export interface AdviceSpare { code: string; name: string; /** بلا مقعد؛ صفرٌ حين تكفي المقاعد. */ left: number }
export interface AdviceWatch { code: string; name: string; left: number }
export interface AdviceReading {
  advice: SectionAdvice[];
  /** ممتلئةٌ لا تستحق شعبة. */
  spare: AdviceSpare[];
  /** مجموعُ الشعب المطلوبة. */
  total: number;
  /** لم تمتلئ بعد وقاربت. */
  watch: AdviceWatch[];
  /** مقرراتٌ كفاها ما أُضيف إلى الجدول بعد الكشف. */
  settled: string[];
}
interface Input {
  levelGroups: readonly LevelGroup[];
  unlockGroups: readonly UnlockGroup[];
  /** إجباريٌّ بلا مستوى: في التقرير، وبلا مجموعة. */
  unleveled?: readonly number[];
  rows: readonly SlotRow[];
  courses: ReadonlyArray<{ id: number; code: string; name: string }>;
  report: readonly EnrollRow[];
  /** الإحصائيةُ العامة للمسار المفتوح؛ فارغةٌ حين لم تُرفع. */
  needs?: readonly DemandNeed[];
  /** مجموعاتٌ تُجوهل تنبيهها على هذا الجهاز، بمعرّفاتها مرتبةً: «12,45». */
  skip?: ReadonlySet<string>;
  /** ما تعدّه شارةُ الشريط ولم يُتجاهل: لكلٍّ منها سطرٌ هنا. */
  stuck?: readonly StuckItem[];
}
interface Group { ids: number[]; blocked: (a: number, b: number) => boolean; opens: string }

const SLOTS_SHOWN = 3;
/** الشعبةُ تستحق الفتح حين يملأ الباقون نصفها فأكثر. */
export const WORTH_SHARE = 0.5;
/** كم شعبةً يملؤها هؤلاء، والكسرُ شعبةٌ إن بلغ النصف. */
export const sectionsWorth = (students: number, size: number) => (students > 0 && size > 0 ? Math.floor(students / size) + ((students % size) / size >= WORTH_SHARE ? 1 : 0) : 0);
/** شعبةٌ جديدة لم يُحدَّد وقتُها: لا تتداخل مع شيء. */
const ANY_TIME: TogetherSection = { key: "+", code: "+", meetings: [] };
const collide = (a: readonly TogetherMeeting[], b: readonly TogetherMeeting[]) => a.some(x => b.some(y => overlap(x, y)));

/** هل توجد شعبةٌ من كل مقرر بلا تداخل؟ */
function hasPath(group: Group, ids: readonly number[], sectionsOf: (id: number) => readonly TogetherSection[]): boolean {
  const order = [...ids].sort((a, b) => sectionsOf(a).length - sectionsOf(b).length);
  const walk = (at: number, chosen: Array<{ id: number; meetings: TogetherMeeting[] }>): boolean => {
    if (at === order.length) return true;
    const id = order[at];
    return sectionsOf(id).some(section => !chosen.some(held => !group.blocked(held.id, id) && collide(held.meetings, section.meetings))
      && walk(at + 1, [...chosen, { id, meetings: section.meetings }]));
  };
  return walk(0, []);
}

/** المجموعاتُ التي يجب أن يبقى فيها طريق: ما يفتح مقرراً كاملاً، وأزواجُ المستوى الواحد. */
function groupsOf(levels: readonly LevelGroup[], unlocks: readonly UnlockGroup[]): Group[] {
  const seen = new Set<string>(), out: Group[] = [];
  const add = (ids: number[], blocked: Group["blocked"], opens: string) => {
    const key = `${[...ids].sort((a, b) => a - b).join(",")}|${opens}`;
    if (ids.length < 2 || seen.has(key)) return;
    seen.add(key); out.push({ ids, blocked, opens });
  };
  const unique = (ids: readonly number[]) => [...new Set(ids.map(Number).filter(Boolean))];
  for (const group of unlocks) add(unique(group.courseIds), blockedTest(group.blocked), shortCourseName(group.nextCourseName));
  for (const group of levels) {
    const ids = unique(group.courseIds), blocked = blockedTest(group.blocked);
    ids.forEach((a, i) => ids.slice(i + 1).forEach(b => { if (!blocked(a, b)) add([a, b], blocked, ""); }));
  }
  return out;
}

/** قالبُ الشعبة: أيامُها ووقتُها إن كان لها وقتٌ واحد. */
const patternOf = (section: TogetherSection): AdviceSlot | null => {
  const [first] = section.meetings;
  if (!first || section.meetings.some(m => m.from !== first.from || m.to !== first.to)) return null;
  return { days: [...new Set(section.meetings.map(m => m.day))], from: first.from, to: first.to };
};
const slotKey = (slot: AdviceSlot) => `${[...slot.days].sort().join("+")}@${slot.from}-${slot.to}`;
const slotSection = (slot: AdviceSlot): TogetherSection => ({ key: "+", code: "+", meetings: slot.days.map(day => ({ rowId: 0, day, from: slot.from, to: slot.to })) });

/**
 * وقتٌ لمقررٍ بلا شعبة: من أوقات القسم، بساعات ما يُؤخذ معه، ويُبقي لكل مجموعةٍ طريقاً.
 * واقتراحُ مقررٍ يُحسب لمن بعده. ما لا وقتَ له لا يُذكر، فيختاره القسم في «موعد».
 */
export function slotsForMissing(missing: readonly number[], { levelGroups, unlockGroups, rows, info, proposed = [] }: { levelGroups: readonly LevelGroup[]; unlockGroups: readonly UnlockGroup[]; rows: readonly SlotRow[]; info: (id: number) => TogetherCourseInfo | undefined; /** ما اقتُرح من شعبٍ في الشاشة نفسها. */ proposed?: ReadonlyArray<Pick<SectionAdvice, "courseId" | "slots">> }): Map<number, AdviceSlot> {
  const out = new Map<number, AdviceSlot>(), held = new Map<number, TogetherSection[]>();
  if (!missing.length) return out;
  const sectionsOf = (id: number) => { const known = held.get(id) || courseOf(id, rows, info).sections; held.set(id, known); return known; };
  const orAny = (id: number) => { const list = sectionsOf(id); return list.length ? list : [ANY_TIME]; };
  const weekly = (slot: AdviceSlot) => slot.days.length * (slot.to - slot.from);
  const patterns = new Map<string, { slot: AdviceSlot; uses: number }>();
  for (const id of new Set(rows.map(row => Number(row.AdCourseId)))) for (const section of sectionsOf(id)) {
    const slot = patternOf(section);
    if (!slot) continue;
    const known = patterns.get(slotKey(slot)) || { slot, uses: 0 };
    known.uses += 1; patterns.set(slotKey(slot), known);
  }
  /* بعد عدّ الأوقات: الشعبةُ المقترحة ليست من أوقات القسم، وفيها المقاعدُ الخالية فتجنّبُها أولى. */
  const fresh = new Map(proposed.map(item => [item.courseId, item.slots.map(slotSection)] as const));
  for (const [id, sections] of fresh) if (sections.length) held.set(id, [...sectionsOf(id), ...sections]);
  const groups = groupsOf(levelGroups, unlockGroups);
  for (const id of missing) {
    const mine = groups.filter(group => group.ids.includes(id));
    const strong = mine.filter(group => group.opens);
    const peersIn = (list: Group[]) => [...new Set(list.flatMap(group => group.ids.filter(other => other !== id && !group.blocked(id, other))))];
    const near = (strong.length ? peersIn(strong) : peersIn(mine)).flatMap(sectionsOf).map(patternOf).find(Boolean);
    if (!near) continue;
    const peers = peersIn(mine);
    const [best] = [...patterns.values()].filter(({ slot }) => weekly(slot) === weekly(near)).flatMap(({ slot, uses }) => {
      const section = slotSection(slot);
      if (!mine.every(group => hasPath(group, group.ids, other => (other === id ? [section] : orAny(other))))) return [];
      const met = (list: readonly TogetherSection[]) => list.filter(at => collide(at.meetings, section.meetings)).length;
      return [{ slot, uses, section, fresh: peers.reduce((sum, other) => sum + met(fresh.get(other) || []), 0), hits: peers.reduce((sum, other) => sum + met(sectionsOf(other)), 0) }];
    }).sort((a, b) => a.fresh - b.fresh || a.hits - b.hits || b.uses - a.uses || a.slot.from - b.slot.from || slotKey(a.slot).localeCompare(slotKey(b.slot)));
    if (!best) continue;
    out.set(id, best.slot); held.set(id, [best.section]);
  }
  return out;
}

export function sectionAdvice({ levelGroups, unlockGroups, unleveled = [], rows, courses, report, needs = [], skip = new Set(), stuck: alerts = [] }: Input): AdviceReading {
  const byId = new Map(courses.map(course => [course.id, course]));
  const info = (id: number): TogetherCourseInfo | undefined => byId.get(id);
  const nameOf = (id: number) => shortCourseName(byId.get(id)?.name || byId.get(id)?.code || `مقرر ${id}`);
  const ids = reportIds(report, courses);
  const stored = report.length ? { at: "", file: "", rows: [...report] } : null;
  const offered = new Map<number, TogetherCourse>();
  const offer = (id: number) => { const held = offered.get(id) || courseOf(id, rows, info); offered.set(id, held); return held; };
  /* عددُ شعب الجدول كلها، وإن لم يُكتب وقتُها بعد. */
  const planned = new Map<number, Set<string>>();
  for (const row of rows) {
    if (isPracticeRow(row)) continue;
    const id = Number(row.AdCourseId), held = planned.get(id) || new Set<string>();
    held.add(sectionCodeKey(row.SCode) || `#${row.id}`); planned.set(id, held);
  }
  const fillsOf = (code: string): AdviceFill[] => report.filter(row => row.code === code && row.capacity).map(row => ({ section: row.section, enrolled: row.enrolled || 0, capacity: row.capacity || 0 }));
  const isFull = (id: number, section: TogetherSection) => {
    const row = sectionInReport(stored, byId.get(id)?.code || "", section.code)?.row;
    return Boolean(row?.capacity && (row.enrolled || 0) >= row.capacity);
  };

  const demandOf = (id: number) => needFor(digitsOf(byId.get(id)?.code), needs);

  const found = new Map<string, SectionAdvice>();
  const spare = new Map<number, AdviceSpare>();
  const watch: AdviceWatch[] = [], settled: string[] = [];
  const blank = (id: number): SectionAdvice => {
    const known = byId.get(id), scale = scales.find(item => ids.get(item.code) === id);
    return {
      key: `c${id}`, courseId: id, code: known?.code || scale?.code || "", name: nameOf(id), open: 0, reasons: [],
      sections: scale?.sections || 0, fullSections: scale?.fullSections || 0, enrolled: scale?.enrolled || 0, seats: scale?.seats || 0,
      waitlist: scale?.waitlist || 0, fills: scale ? fillsOf(scale.code) : [], peers: [], allTimes: false, clashes: [], alerts: [], slots: [], need: demandOf(id)?.students ?? null, left: 0, move: null,
    };
  };
  /* امتلاءُ الشعب كلها يكفي وحده لشعبة، ولو لم يُذكر انتظار. والإحصائيةُ تُنقص هذا العدد ولا تزيده. */
  const mine = new Set([...levelGroups, ...unlockGroups].flatMap(group => group.courseIds.map(Number)).concat(unleveled.map(Number)));
  const scales = courseScales(report, []).filter(scale => mine.has(ids.get(scale.code) || 0))
    .map(scale => (scale.sections && scale.fullSections === scale.sections ? { ...scale, open: Math.max(1, scale.open) } : scale));

  /* ── 1) المقاعد ── */
  for (const scale of scales) {
    const id = ids.get(scale.code)!, name = nameOf(id);
    if (!scale.open) {
      if (scale.seats && scale.enrolled / scale.seats >= FILLING_SHARE) watch.push({ code: scale.code, name, left: Math.max(0, scale.seats - scale.enrolled) });
      continue;
    }
    const added = Math.max(0, (planned.get(id)?.size || 0) - scale.sections);
    if (scale.open <= added) { settled.push(name); continue; }
    const base = blank(id), size = scale.seats / Math.max(1, scale.sections);
    const left = base.need === null ? scale.waitlist : Math.max(0, base.need - Math.max(scale.seats, scale.enrolled) - Math.round(added * size), scale.waitlist - Math.round(added * size));
    const open = base.need === null ? scale.open - added : Math.min(scale.open - added, sectionsWorth(left, size));
    if (!open) { spare.set(id, { code: base.code, name, left }); continue; }
    found.set(base.key, { ...base, open, left, reasons: ["full"] });
  }

  /* ── 2) الطريق بين ما يُؤخذ معاً، بالشعب التي فيها مقعد ── */
  const groups = groupsOf(levelGroups, unlockGroups).filter(group => !skip.has([...group.ids].sort((a, b) => a - b).join(",")) && group.ids.every(id => offer(id).sections.length));
  const seated = new Map<number, TogetherSection[]>();
  const sectionsOf = (id: number) => {
    let held = seated.get(id);
    if (!held) {
      const left = offer(id).sections.filter(section => !isFull(id, section));
      held = found.has(`c${id}`) || !left.length ? [...left, ANY_TIME] : left;
      seated.set(id, held);
    }
    return held;
  };
  const everySection = (id: number) => offer(id).sections;
  let stuck = groups.filter(group => !hasPath(group, group.ids, sectionsOf));
  while (stuck.length) {
    const tally = new Map<number, { solves: number; touches: number }>();
    for (const group of stuck) for (const id of group.ids) {
      const held = tally.get(id) || { solves: 0, touches: 0 };
      held.touches += 1;
      if (hasPath(group, group.ids, other => (other === id ? [ANY_TIME] : sectionsOf(other)))) held.solves += 1;
      tally.set(id, held);
    }
    const [pick] = [...tally].filter(([id]) => !sectionsOf(id).includes(ANY_TIME))
      .sort(([a, x], [b, y]) => y.solves - x.solves || y.touches - x.touches || sectionsOf(a).length - sectionsOf(b).length || nameOf(a).localeCompare(nameOf(b), "ar"));
    if (!pick) break;
    const id = pick[0], mine = stuck.filter(group => group.ids.includes(id));
    const advice = blank(id);
    const peers = new Map<number, AdvicePeer>();
    for (const group of mine) for (const other of group.ids) {
      if (other === id || group.blocked(id, other) || peers.has(other)) continue;
      /* الطرفُ الذي يسدّ الطريق وحده، لا كلُّ من في المجموعة. */
      const blocks = sectionsOf(id).every(a => sectionsOf(other).every(b => collide(a.meetings, b.meetings)));
      if (blocks) peers.set(other, { id: other, name: nameOf(other), opens: group.opens });
    }
    if (!peers.size) for (const group of mine) for (const other of group.ids) if (other !== id) peers.set(other, { id: other, name: nameOf(other), opens: group.opens });
    advice.open = 1; advice.reasons = ["clash"]; advice.peers = [...peers.values()];
    advice.allTimes = mine.some(group => !hasPath(group, group.ids, everySection));
    found.set(advice.key, advice);
    seated.set(id, [...sectionsOf(id), ANY_TIME]);
    stuck = stuck.filter(group => !hasPath(group, group.ids, sectionsOf));
  }

  /** مقاعدُ المقرر تكفي من يحتاجه: من الكشف، وإلا فشعبُ الجدول بسعة المقرر. بلا إحصائيةٍ لا حكم. */
  const seatedAll = (id: number) => {
    const demand = demandOf(id);
    if (!demand) return false;
    const scale = scales.find(item => ids.get(item.code) === id);
    const size = scale?.seats ? scale.seats / scale.sections : demand.cap;
    const seats = Math.max(scale?.seats || 0, (planned.get(id)?.size || 0) * size);
    return size > 0 && seats > 0 && !sectionsWorth(Math.max(demand.students - seats, scale?.waitlist || 0), size);
  };
  const fillOf = (id: number, code: string) => sectionInReport(stored, byId.get(id)?.code || "", code)?.row?.enrolled ?? null;
  const moveOf = (id: number): AdviceMove | null => {
    const [pick] = offer(id).sections.filter(section => section.meetings.some(at => at.rowId))
      .map(section => ({ section: section.code, rowId: section.meetings.find(at => at.rowId)!.rowId, enrolled: fillOf(id, section.code) }))
      .sort((a, b) => (a.enrolled || 0) - (b.enrolled || 0) || a.section.localeCompare(b.section, "en", { numeric: true }));
    return pick || null;
  };

  /* ── كلُّ تنبيهٍ في الشارة يجد سطرَه: في مقررٍ مذكورٍ منه، وإلا فبسطرٍ جديد ── */
  for (const alert of alerts) {
    const homes = [...found.values()].filter(item => alert.courseIds.includes(item.courseId));
    let home = homes.find(item => item.peers.some(peer => alert.courseIds.includes(peer.id))) || homes[0];
    if (!home) {
      home = { ...blank(alert.courseIds[0]), open: 1, reasons: ["clash"] };
      found.set(home.key, home);
    }
    home.alerts.push(alert.key);
    if (home.reasons.includes("clash") && home.peers.length) continue;
    const own = home, others = alert.courseIds.filter(id => id !== own.courseId);
    const shut = others.filter(id => !pairOf(offer(own.courseId), offer(id)).free);
    for (const id of shut.length ? shut : others) if (!own.peers.some(peer => peer.id === id)) own.peers.push({ id, name: nameOf(id), opens: alert.kind === "opening" ? alert.title : "" });
    own.allTimes = true;
  }
  for (const item of found.values()) item.clashes = clashLines(item.peers.flatMap(peer => pairOf(offer(item.courseId), offer(peer.id)).clashes));

  /* مقررٌ له سطرٌ لا يُقال عنه «لا يحتاج». */
  for (const item of found.values()) {
    spare.delete(item.courseId);
    if (!item.reasons.includes("full") && seatedAll(item.courseId)) { item.move = moveOf(item.courseId); if (item.move) item.open = 0; }
  }

  const rank = (item: SectionAdvice) => (item.reasons.includes("full") ? 0 : 1);
  const advice = [...found.values()].sort((a, b) => rank(a) - rank(b) || b.open - a.open || b.enrolled - a.enrolled || a.name.localeCompare(b.name, "ar"));

  /* ── 3) الوقت: من أوقات القسم، بلا تداخلٍ مع ما يُؤخذ مع المقرر ── */
  const patterns = new Map<string, { slot: AdviceSlot; uses: number }>();
  for (const id of planned.keys()) for (const section of offer(id).sections) {
    const slot = patternOf(section);
    if (!slot) continue;
    const held = patterns.get(slotKey(slot)) || { slot, uses: 0 };
    held.uses += 1; patterns.set(slotKey(slot), held);
  }
  for (const item of advice) {
    const id = item.courseId;
    if (!offer(id).sections.length) continue;
    const own = offer(id).sections, shape = own.map(patternOf).find(Boolean);
    if (!shape) continue;
    const weekly = (slot: AdviceSlot) => slot.days.length * (slot.to - slot.from);
    const mine = groups.filter(group => group.ids.includes(id));
    const peers = [...new Set(mine.flatMap(group => group.ids.filter(other => other !== id && !group.blocked(id, other))))];
    const options = [...patterns.values()].filter(({ slot }) => weekly(slot) === weekly(shape)).flatMap(({ slot, uses }) => {
      const section = slotSection(slot);
      if (!mine.every(group => hasPath(group, group.ids, other => (other === id ? [section] : sectionsOf(other))))) return [];
      return [{
        slot, uses, section,
        own: own.filter(held => collide(held.meetings, section.meetings)).length,
        hits: peers.reduce((sum, other) => sum + offer(other).sections.filter(held => collide(held.meetings, section.meetings)).length, 0),
      }];
    }).sort((a, b) => a.hits - b.hits || a.own - b.own || b.uses - a.uses || a.slot.from - b.slot.from || slotKey(a.slot).localeCompare(slotKey(b.slot)));
    const taken: TogetherSection[] = [];
    for (const option of options) {
      if (taken.length >= Math.min(item.move ? 1 : item.open, SLOTS_SHOWN)) break;
      if (taken.some(held => collide(held.meetings, option.section.meetings))) continue;
      taken.push(option.section); item.slots.push(option.slot);
    }
    /* ما اقتُرح لهذا المقرر يُحسب لمن بعده: لا يتداخل اقتراحان يُؤخذان معاً. */
    if (taken.length) seated.set(id, [...sectionsOf(id).filter(section => section !== ANY_TIME), ...taken]);
  }
  return { advice, spare: [...spare.values()].sort((a, b) => b.left - a.left || a.name.localeCompare(b.name, "ar")), total: advice.reduce((sum, item) => sum + item.open, 0), watch: watch.sort((a, b) => a.left - b.left), settled };
}
