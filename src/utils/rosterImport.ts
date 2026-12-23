/**
 * ── استيراد أساتذة القسم دفعةً واحدة من Excel أو PDF (FR-ACD-046) ─────────────────
 *
 * قراءةٌ ومطابقةٌ بلا كتابة: الملفُّ ← صفوف (اسم · رقم مدني · درجة · هاتف) ← قرارٌ لكل صف.
 *   • الأعمدةُ تُعرف من ترويستها لا من ترتيبها، والأرقامُ العربية تُقبل.
 *   • في PDF يُرسي كلَّ صفٍّ رقمُه المدني (12 رقماً)، والاسمُ والدرجةُ من عموديهما؛ والاسمُ المكسور على سطرين يُجمع.
 *   • ما لا يُقرأ يُقال ولا يُخمَّن: درجةٌ ليست من درجات النظام بنصّها، وهاتفٌ ليس ثمانية أرقامٍ إنجليزية، يُصلَحان قبل الاعتماد، ورقمٌ مدني لا يصحّ يُردّ بسببه.
 *   • الموجودُ في النظام لا يُكرَّر ولا يُستبدل اسمُه ولا هاتفُه ولا درجتُه؛ يُكمَل الناقص وحده.
 * يُختبر في tests/roster-import-audit.ts.
 */
import { linesOf, type DemandTextItem } from "./actualDemand";
import { normalizeCivilId, validateCivilId } from "./civilId";
import { toEnglishDigits } from "./digits";
import { foldInstructorText } from "./instructorIdentity";
import { digitsOnly } from "./digits";

export const ROSTER_IMPORT_MAX_BYTES = 4 * 1024 * 1024;
export const ROSTER_IMPORT_MAX_ROWS = 300;
/** ما يُحفظ في الطلب الواحد؛ والواجهةُ ترسل الملفَّ الأطول على دفعات. */
export const ROSTER_IMPORT_MAX_APPLY = 50;
export const ROSTER_TEMPLATE_HEADERS = ["الاسم", "الرقم المدني", "الدرجة العلمية", "الهاتف (8 أرقام، اختياري)"] as const;

export interface RosterFileRow { line: number; name: string; civil: string; rank: string; mobile: string }
export type RosterParse = { ok: true; rows: RosterFileRow[] } | { ok: false; error: string };

type Field = "name" | "civil" | "rank" | "mobile";
/* الأخصُّ أولاً: «رقم الهاتف» هاتفٌ لا رقمٌ مدني، و«المسمى الوظيفي» درجةٌ لا اسم. */
const LABELS: ReadonlyArray<readonly [Field, RegExp]> = [
  ["mobile", /هاتف|جوال|نقال|موبايل|تلفون|mobile|phone/],
  ["civil", /مدني|civil/],
  ["rank", /درجه|رتبه|لقب|مسمي|rank/],
  ["name", /^(ال)?اسم( |$)|^اسماء |^(ال)?(استاذ|عضو)( |$)|^name$|^full name$/],
];
const fieldOf = (label: unknown): Field | null => {
  const text = foldInstructorText(String(label ?? ""));
  if (!text || text.length > 40) return null;
  return LABELS.find(([, shape]) => shape.test(text))?.[0] ?? null;
};
const tidy = (value: unknown) => String(value ?? "").normalize("NFKC").replace(/[\u200c-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim();

const NO_HEADER = "لم أجد عمودَي «الاسم» و«الرقم المدني». نزّل النموذج واملأه، أو أضف سطر العناوين.";
const NO_ROWS = "لا أسماء تحت سطر العناوين.";
const TOO_MANY = `الملف أطول من ${ROSTER_IMPORT_MAX_ROWS} اسم. قسّمه.`;

export function parseRosterMatrix(matrix: readonly (readonly unknown[])[]): RosterParse {
  const at = matrix.slice(0, 25).findIndex(row => {
    const fields = (row || []).map(fieldOf);
    return fields.includes("name") && fields.includes("civil");
  });
  if (at < 0) return { ok: false, error: NO_HEADER };
  const column: Partial<Record<Field, number>> = {};
  matrix[at].forEach((label, index) => { const field = fieldOf(label); if (field && column[field] === undefined) column[field] = index; });
  const cell = (row: readonly unknown[], field: Field) => (column[field] === undefined ? "" : tidy(row[column[field]!]));
  const rows: RosterFileRow[] = [];
  matrix.slice(at + 1).forEach((row, index) => {
    const entry = { line: at + index + 2, name: cell(row, "name").slice(0, 120), civil: normalizeCivilId(cell(row, "civil")), rank: cell(row, "rank"), mobile: cell(row, "mobile") };
    if (entry.name || entry.civil) rows.push(entry);
  });
  if (!rows.length) return { ok: false, error: NO_ROWS };
  return rows.length > ROSTER_IMPORT_MAX_ROWS ? { ok: false, error: TOO_MANY } : { ok: true, rows };
}

/* ── PDF ── */
interface Cell { text: string; from: number; to: number; y: number }
const ARABIC = /[\u0600-\u06ff\ufb50-\ufdff\ufe70-\ufeff]/;
const isNumber = (text: string) => /^[+\d\s\-/]+$/.test(toEnglishDigits(text));
const CELL_GAP = 5;

/** كلماتُ السطر المتجاورة خليةٌ واحدة؛ والرقمُ لا يلتصق بالاسم المجاور له. */
function cellsOf(line: readonly DemandTextItem[]): Cell[] {
  const groups: DemandTextItem[][] = [];
  for (const item of line) {
    const last = groups[groups.length - 1], previous = last?.[last.length - 1];
    if (previous && item.x - (previous.x + previous.w) <= CELL_GAP && isNumber(previous.str) === isNumber(item.str)) last.push(item);
    else groups.push([item]);
  }
  return groups.map(group => {
    const ordered = group.some(item => ARABIC.test(item.str)) ? [...group].reverse() : group;
    return { text: tidy(ordered.map(item => item.str).join(" ")), from: group[0].x, to: Math.max(...group.map(item => item.x + item.w)), y: group[0].y };
  });
}
interface Column { field: Field | null; from: number; to: number }
/** عمودُ كل خلية من فراغات الجدول نفسها: الخلايا المتراكبة أفقياً عمودٌ واحد مهما اختلفت محاذاتُه عن عنوانه.
 *  وإن التصق عمودان فالأقربُ عنواناً بحافّتيه أو وسطه. */
function columnFinder(columns: readonly Column[], cells: readonly Cell[]): (cell: Cell) => Field | null {
  const strips: Array<{ from: number; to: number }> = [];
  for (const { from, to } of [...columns, ...cells].map(({ from, to }) => ({ from, to })).sort((a, b) => a.from - b.from)) {
    const last = strips[strips.length - 1];
    if (last && from < last.to) last.to = Math.max(last.to, to); else strips.push({ from, to });
  }
  return cell => {
    const strip = strips.find(entry => cell.from >= entry.from && cell.to <= entry.to)!;
    const inside = columns.filter(column => column.from >= strip.from && column.to <= strip.to);
    const away = (column: Column) => Math.min(Math.abs(cell.to - column.to), Math.abs(cell.from - column.from), Math.abs((cell.from + cell.to) - (column.from + column.to)) / 2);
    return inside.length ? inside.reduce((best, column) => (away(column) < away(best) ? column : best)).field : null;
  };
}

export function parseRosterPdf(pages: readonly (readonly DemandTextItem[])[]): RosterParse {
  if (!pages.some(page => page.length)) return { ok: false, error: "ملف PDF صورةٌ ممسوحة بلا نص. ارفع ملف Excel، أو PDF محفوظاً من البرنامج نفسه." };
  const rows: RosterFileRow[] = [];
  let columns: Column[] | null = null;
  for (const page of pages) {
    const lines = linesOf(page).map(cellsOf);
    let headerY = Infinity;
    for (const line of lines) {
      const fields = line.map(cell => fieldOf(cell.text));
      if (!fields.includes("name") || !fields.includes("civil")) continue;
      columns = line.map((cell, index) => ({ field: fields[index], from: cell.from, to: cell.to }));
      headerY = line[0].y;
      break;
    }
    if (!columns) continue;
    const below = lines.flat().filter(cell => cell.y < headerY - 3);
    const long = below.filter(cell => isNumber(cell.text) && normalizeCivilId(cell.text).length >= 10);
    if (!long.length) continue;
    /* ما تحت آخر صفٍّ (تذييلٌ أو توقيع) لا يرسم الأعمدة. */
    const cells = below.filter(cell => cell.y > Math.min(...long.map(entry => entry.y)) - 24);
    const fieldAt = columnFinder(columns, cells);
    const civils = long.filter(cell => fieldAt(cell) === "civil").sort((a, b) => b.y - a.y);
    const gaps = civils.slice(1).map((cell, index) => civils[index].y - cell.y).sort((a, b) => a - b);
    const reach = Math.min(gaps.length ? gaps[Math.floor(gaps.length / 2)] / 2 : 12, 24);
    for (const [index, anchor] of civils.entries()) {
      const top = index ? Math.min(anchor.y + reach, (civils[index - 1].y + anchor.y) / 2) : anchor.y + reach;
      const bottom = index < civils.length - 1 ? Math.max(anchor.y - reach, (civils[index + 1].y + anchor.y) / 2) : anchor.y - reach;
      const band = cells.filter(cell => cell !== anchor && cell.y <= top && cell.y > bottom);
      const text = (field: Field) => tidy(band.filter(cell => fieldAt(cell) === field && (field === "mobile") === isNumber(cell.text)).sort((a, b) => b.y - a.y || b.from - a.from).map(cell => cell.text).join(" "));
      rows.push({ line: rows.length + 1, name: text("name").slice(0, 120), civil: normalizeCivilId(anchor.text), rank: text("rank"), mobile: text("mobile") });
    }
  }
  if (!columns) return { ok: false, error: NO_HEADER };
  if (!rows.length) return { ok: false, error: NO_ROWS };
  return rows.length > ROSTER_IMPORT_MAX_ROWS ? { ok: false, error: TOO_MANY } : { ok: true, rows };
}

/* ── القرار ── */
export interface RosterRank { id: string; name: string }
/** الدرجةُ كما هي في النظام حرفاً بحرف (قرار المالك 2026-12-23)؛ وما عداها خطأٌ يُصلَح ولا يُفسَّر. */
export function matchRank(text: string, ranks: readonly RosterRank[]): string {
  const wanted = tidy(text), same = wanted ? ranks.filter(rank => tidy(rank.name) === wanted) : [];
  return same.length === 1 ? same[0].id : "";
}
const ENGLISH_RANKS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(assoc|associate) prof(essor)?$/, "أستاذ مشارك"], [/^(asst|assist|assistant) prof(essor)?$/, "أستاذ مساعد"], [/^(full )?prof(essor)?$/, "أستاذ"],
  [/^(assistant|asst) lecturer$/, "مدرس مساعد"], [/^lecturer$/, "محاضر"], [/^instructor$/, "مدرس"], [/^(teaching assistant|ta)$/, "معيد"], [/^trainer$/, "مدرب"],
];
/** ما يُرجَّح أن كاتبه قصده («professor» ← «أستاذ»، «استاذ» ← «أستاذ»): يُعرض ليُضغط، ولا يُطبَّق وحده. */
export function suggestRank(text: string, ranks: readonly RosterRank[]): string {
  const latin = tidy(text).toLowerCase().replace(/[^a-z]+/g, " ").trim();
  const fold = (value: string) => foldInstructorText(value).replace(/(^| )(ال)?دكتور(ه)?(?= |$)/g, " ").replace(/(^| )ال(?=استاذ|مدرب|محاضر|مدرس|معيد|مساعد|مشارك)/g, "$1").replace(/\s+/g, " ").trim();
  const wanted = fold(ENGLISH_RANKS.find(([shape]) => shape.test(latin))?.[1] ?? text);
  const near = wanted ? ranks.filter(rank => fold(rank.name) === wanted) : [];
  return near.length === 1 ? near[0].id : "";
}

const MOBILE = /^[569][0-9]{7}$/;
/** الهاتفُ ثمانيةُ أرقامٍ إنجليزية لا غير (قرار المالك 2026-12-23)؛ والفارغُ مقبول. `fix` الرقمُ الصحيح إن كان ظاهراً فيما كُتب. */
export function readRosterMobile(raw: unknown): { ok: boolean; mobile: string; why: string; fix: string } {
  const text = tidy(raw);
  if (!text || MOBILE.test(text)) return { ok: true, mobile: text, why: "", fix: "" };
  const digits = digitsOnly(text), local = digits.replace(/^(00)?965(?=[0-9]{8}$)/, "");
  const why = /[٠-٩۰-۹]/.test(text) ? "الهاتف مكتوب في الملف بأرقام عربية؛ المطلوب إنجليزية."
    : /[^0-9]/.test(text) || (local !== digits && MOBILE.test(local)) ? "الهاتف 8 أرقام فقط، بلا رموز ولا مفتاح."
    : digits.length !== 8 ? `الهاتف 8 أرقام؛ المكتوب ${digits.length}.` : "الهاتف يبدأ بـ5 أو 6 أو 9.";
  return { ok: false, mobile: "", why, fix: MOBILE.test(local) ? local : "" };
}

export type RosterDecision =
  | "new"      // يُنشأ ويُضمّ
  | "join"     // مسجّلٌ في النظام: يُضمّ إلى القسم
  | "phone"    // عضوٌ بلا هاتف، وفي الملف هاتفُه
  | "same"     // عضوٌ ولا جديد
  | "skip"     // لا يُضاف من هنا (منتدب، سطرٌ مكرر…)
  | "invalid"; // رقمٌ مدني لا يصحّ
export interface RosterPlanRow {
  line: number; decision: RosterDecision; civil: string; name: string; mobile: string; rankId: string; rankText: string;
  needsRank: boolean; needsName: boolean; note: string; personId: number | null;
  /** الدرجةُ المرجَّحة لما كُتب خطأً، تُطبَّق بضغطة. */
  rankFix: string;
  /** هاتفٌ مكتوبٌ خطأً: نصُّه وسببُه وتصحيحُه إن ظهر؛ ولا يُحفظ الصفُّ حتى يصحّ أو يُمحى. */
  needsMobile: boolean; mobileText: string; mobileWhy: string; mobileFix: string;
}
export interface RosterPlanContext {
  people: ReadonlyArray<{ AdInstructorId: number; AdInstructorName?: string; AdInstructorCivil?: string; AdInstructorMobile?: string }>;
  members: ReadonlySet<number>;
  delegates: ReadonlySet<number>;
  ranks: readonly RosterRank[];
  ranked: (id: number) => boolean;
  isPlaceholder: (name: string) => boolean;
}
export function planRosterImport(rows: ReadonlyArray<RosterFileRow & { rankId?: string }>, context: RosterPlanContext): RosterPlanRow[] {
  const byCivil = new Map(context.people.map(person => [normalizeCivilId(person.AdInstructorCivil), person] as const).filter(([civil]) => civil));
  const seen = new Set<string>();
  return rows.map(row => {
    const civil = normalizeCivilId(row.civil), phone = readRosterMobile(row.mobile);
    const rankId = row.rankId && context.ranks.some(rank => rank.id === row.rankId) ? row.rankId : matchRank(row.rank, context.ranks);
    const base: RosterPlanRow = { line: row.line, decision: "invalid", civil, name: tidy(row.name).slice(0, 120), mobile: phone.mobile, rankId, rankText: row.rank, needsRank: false, needsName: false, note: "", personId: null,
      rankFix: rankId ? "" : suggestRank(row.rank, context.ranks), needsMobile: false, mobileText: "", mobileWhy: "", mobileFix: "" };
    const wrongPhone = phone.ok ? {} : { needsMobile: true, mobileText: tidy(row.mobile).slice(0, 30), mobileWhy: phone.why, mobileFix: phone.fix };
    const valid = validateCivilId(civil);
    if (!valid.isValid) return { ...base, note: !civil ? "بلا رقم مدني." : civil.length !== 12 ? "الرقم المدني 12 رقمًا بالضبط." : "الرقم المدني غير صحيح؛ راجع أرقامه." };
    if (seen.has(civil)) return { ...base, decision: "skip", note: "مكرر في الملف." };
    seen.add(civil);
    const person = byCivil.get(civil);
    if (!person) {
      if (base.name && context.isPlaceholder(base.name)) return { ...base, decision: "skip", note: "سجلٌّ افتراضي وليس أستاذًا." };
      return { ...base, ...wrongPhone, decision: "new", needsRank: context.ranks.length > 0 && !rankId, needsName: base.name.length < 3 };
    }
    const id = Number(person.AdInstructorId), registered = String(person.AdInstructorName || "").trim();
    const known = { ...base, personId: id, name: registered };
    /* المسجَّلُ بهاتفٍ لا يُنظر إلى هاتف الملف له؛ ومن لا هاتفَ له يُكمَل، والمكتوبُ خطأً يُصلَح أولاً. */
    const lacksPhone = !String(person.AdInstructorMobile || "").trim(), fillsPhone = lacksPhone && Boolean(phone.mobile || !phone.ok);
    if (!fillsPhone) known.mobile = "";
    const phoneIssue = lacksPhone ? wrongPhone : {};
    if (context.members.has(id)) return { ...known, ...phoneIssue, decision: fillsPhone ? "phone" : "same", rankId: "", note: fillsPhone ? "في القسم، ويُضاف هاتفه." : "في القسم." };
    if (context.delegates.has(id)) return { ...known, decision: "skip", note: "منتدب في قسمك؛ بياناته من «المنتدبون»." };
    const ranked = context.ranked(id);
    return { ...known, ...phoneIssue, decision: "join", rankId: ranked ? "" : rankId, needsRank: !ranked && context.ranks.length > 0 && !rankId, note: "مسجّل في النظام؛ يُضمّ إلى القسم." };
  });
}
type RowNeeds = Pick<RosterPlanRow, "decision" | "needsRank" | "needsName" | "needsMobile" | "mobile">;
const writes = (row: RowNeeds) => row.decision === "new" || row.decision === "join" || row.decision === "phone";
/** صفٌّ فيه خطأٌ يُصلَح قبل الاعتماد. */
export const isRosterRowWrong = (row: RowNeeds) => writes(row) && (row.needsRank || row.needsName || row.needsMobile);
/** ما يُكتب عند الاعتماد: صحيحٌ وله أثر (ومن مُحي هاتفُه المكتوبُ خطأً ولم يكن له غيره فلا أثر له). */
export const isRosterRowReady = (row: RowNeeds) => writes(row) && !isRosterRowWrong(row) && (row.decision !== "phone" || Boolean(row.mobile));
