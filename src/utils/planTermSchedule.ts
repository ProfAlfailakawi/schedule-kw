/**
 * ── توزيعُ مقررات الصحيفة على ثمانية فصول (عرض «حسب الفصل») ─────────────────
 *
 * دالةٌ نقيّة: نموذجُ الصحيفة المعتمدة ← فصلٌ لكل مقرر، ومدقّقٌ يرفض أيَّ توزيعٍ يخالف قواعدها.
 *
 * القواعد (كما حُمّلت في الصحيفة من rule.prereq و rule.coreq):
 *   · المسبقُ «كلّها مطلوبة» في فصلٍ سابقٍ حتماً؛ و«أحدها يكفي» يكفي واحدٌ منها في فصلٍ سابق.
 *   · المتزامن (coreq) في الفصل نفسه أو قبله.
 *   · «اجتياز N وحدة»: لا يوضع المقرر قبل أن يبلغ مجموعُ الوحدات المتراكمة N.
 *
 * الحِمل: الصحيفةُ لا ترسم إلا مقرراتِ القسم؛ مقرراتُ الأقسام الأخرى والمتطلباتُ العامة (otherUnits)
 * تُفترض موزّعةً بالتساوي على الفصول الثمانية. فحِملُ الفصل = وحداتُ مقررات القسم فيه + otherUnits / 8،
 * والهدفُ ١٥–١٨ وحدة؛ وهو ما يُحسب به «اجتياز N وحدة» أيضاً.
 *
 * الاختياري: تُوضع كلُّ مقررات المجموعة في فصولها المعقولة (حسب مستواها ومسبقاتها) ليرى الطالب
 * أين يناسب كلٌّ منها، لكن لا يُحسب منها في الحِمل إلا حدُّ المجموعة الأدنى، موزّعاً على مقرراتها
 * بنسبة وحداتها. فمجموعةٌ من ثمانية مقررات حدُّها ١٨ وحدة تزيد الفصولَ ١٨ وحدةً لا ٢٤.
 *
 * المسارُ الحرج (⚑): مقررٌ إجباري لو تأخّر فصلاً — مع تأخير ما يعتمد عليه — لتأخّر آخرُ فصلٍ في التوزيع.
 */
import type { SheetModel } from "../types";
import { officialTermMap } from "../data/planTermMaps";
import { AR, countOf } from "./arabicCount";

export const TERMS = 8;
const LOAD_MAX = 18;

export interface TermSchedule {
  /** رمز المقرر الكامل ← الفصل ١..٨. */
  terms: Map<string, number>;
  source: "official" | "auto";
  /** مقرراتٌ إجبارية بلا فسحة (⚑). */
  critical: Set<string>;
  /** حِملُ كل فصل من مقررات القسم (الاختياري بحصّته من حدّ المجموعة). index 0 = الفصل الأول. */
  load: number[];
  /** عددُ المقررات المحسوبة في الفصل (الاختياري بحصّته من عدد ما يُختار). */
  count: number[];
  /** حصةُ الفصل من مقررات الأقسام الأخرى. */
  otherPerTerm: number;
  violations: string[];
  warnings: string[];
}

interface Node { code: string; credit: number; level: number; elective: boolean; weight: number; slot: number }

const units = (n: unknown) => Number(n) || 0;
const tail = (code: string) => code.slice(-3);

/** قيودُ كل مقرر كما في الصحيفة. */
function constraintsOf(model: SheetModel) {
  const alt = new Map<string, string[][]>();
  for (const [t, alts] of model.anyOf || []) alt.set(t, [...(alt.get(t) || []), alts]);
  const required = new Map<string, Set<string>>();
  for (const [s, t] of model.edges) {
    if (s === t) continue;
    if ((alt.get(t) || []).some(group => group.includes(s))) continue;
    (required.get(t) || required.set(t, new Set()).get(t)!).add(s);
  }
  const coreq = new Map<string, Set<string>>();
  for (const [c, partner] of model.coreq || []) if (c !== partner) (coreq.get(c) || coreq.set(c, new Set()).get(c)!).add(partner);
  return { alt, required, coreq, minUnits: model.minUnits || {} };
}

function nodesOf(model: SheetModel): Node[] {
  const out: Node[] = model.courses.map(c => ({ code: c.code, credit: units(c.credit), level: Number(c.level) || 0, elective: false, weight: units(c.credit), slot: 1 }));
  for (const group of model.groups) {
    const total = group.courses.reduce((sum, c) => sum + units(c.credit), 0);
    const need = Math.max(units(group.minUnits), group.pick * (group.courses.length ? Math.max(...group.courses.map(c => units(c.credit))) : 0));
    const share = total > 0 ? Math.min(1, need / total) : 0;
    for (const c of group.courses) {
      const level = /^\d{7}$/.test(c.code) ? Number(c.code[4]) * 100 : 0;
      out.push({ code: c.code, credit: units(c.credit), level, elective: true, weight: units(c.credit) * share, slot: share });
    }
  }
  return out;
}

/** المدقّق: كلُّ خرقٍ لقاعدةٍ في الصحيفة سطرٌ واحد. */
export function validateTermSchedule(model: SheetModel, terms: Map<string, number>): { violations: string[]; warnings: string[]; load: number[]; count: number[]; otherPerTerm: number } {
  const nodes = nodesOf(model), { alt, required, coreq, minUnits } = constraintsOf(model);
  const violations: string[] = [], warnings: string[] = [];
  const otherPerTerm = units(model.otherUnits) / TERMS;
  const load = new Array(TERMS).fill(0), count = new Array(TERMS).fill(0);
  for (const n of nodes) {
    const t = terms.get(n.code);
    if (!t || t < 1 || t > TERMS || !Number.isInteger(t)) { violations.push(`${tail(n.code)}: بلا فصلٍ صالح`); continue; }
    load[t - 1] += n.weight; count[t - 1] += n.slot;
  }
  const before = (t: number) => load.slice(0, t - 1).reduce((sum, x) => sum + x, 0) + otherPerTerm * (t - 1);
  for (const n of nodes) {
    const t = terms.get(n.code);
    if (!t) continue;
    for (const s of required.get(n.code) || []) {
      const ts = terms.get(s);
      if (!ts) violations.push(`${tail(n.code)}: مسبقُه ${tail(s)} غير موزّع`);
      else if (ts >= t) violations.push(`${tail(n.code)} (فصل ${t}): مسبقُه ${tail(s)} في الفصل ${ts}`);
    }
    for (const group of alt.get(n.code) || []) {
      if (!group.some(s => (terms.get(s) || 99) < t)) violations.push(`${tail(n.code)} (فصل ${t}): لا أحدَ من بدائله ${group.map(tail).join("/")} قبله`);
    }
    for (const p of coreq.get(n.code) || []) {
      const tp = terms.get(p);
      if (tp && tp > t) violations.push(`${tail(n.code)} (فصل ${t}): متزامنُه ${tail(p)} بعده في الفصل ${tp}`);
    }
    const need = units(minUnits[n.code]);
    if (need && before(t) + 1e-9 < need) violations.push(`${tail(n.code)} (فصل ${t}): يتطلب ${countOf(need, AR.unit)} والمتراكم ${Math.round(before(t))}`);
  }
  load.forEach((x, i) => { if (x + otherPerTerm > LOAD_MAX + 3) warnings.push(`الفصل ${i + 1}: حِملٌ ${countOf(Math.round(x + otherPerTerm), AR.unit)}`); });
  return { violations, warnings, load, count, otherPerTerm };
}

/** المقرراتُ الإجبارية بلا فسحة في التوزيع. */
function criticalOf(model: SheetModel, terms: Map<string, number>): Set<string> {
  const { required, coreq } = constraintsOf(model);
  const compulsory = new Set(model.courses.map(c => c.code));
  const last = Math.max(0, ...[...compulsory].map(c => terms.get(c) || 0));
  const latest = new Map<string, number>();
  const order = [...compulsory].sort((a, b) => (terms.get(b) || 0) - (terms.get(a) || 0));
  /* تراجعٌ متكرر حتى الثبات (الرسمُ بلا دورات، وعددُ المقررات صغير). */
  for (const c of order) latest.set(c, last);
  for (let pass = 0; pass < compulsory.size + 1; pass++) {
    let changed = false;
    for (const t of compulsory) {
      const lt = latest.get(t)!;
      for (const s of required.get(t) || []) if (compulsory.has(s) && latest.get(s)! > lt - 1) { latest.set(s, lt - 1); changed = true; }
      for (const p of coreq.get(t) || []) if (compulsory.has(p) && latest.get(p)! > lt) { latest.set(p, lt); changed = true; }
    }
    if (!changed) break;
  }
  return new Set([...compulsory].filter(c => terms.get(c) && latest.get(c) === terms.get(c)));
}

/**
 * الموزّع الآلي: جدولةٌ بالقوائم فصلاً فصلاً. يُقدَّم الأضيقُ فسحةً، ثم الأقربُ لسنة مستواه،
 * ولا يتجاوز الفصلُ سقفَ حِمله إلا لمقررٍ لا يحتمل التأخير. `fixed`: فصولٌ رسمية لا تُمسّ.
 */
function autoSchedule(model: SheetModel, fixed: Map<string, number>): Map<string, number> {
  const nodes = nodesOf(model), byCode = new Map(nodes.map(n => [n.code, n]));
  const { alt, required, coreq, minUnits } = constraintsOf(model);
  const terms = new Map(fixed);
  const otherPerTerm = units(model.otherUnits) / TERMS;
  const total = nodes.reduce((sum, n) => sum + n.weight, 0);
  const target = total / TERMS;
  const cap = Math.max(Math.ceil(target) + 1, LOAD_MAX - otherPerTerm);

  /* آخرُ فصلٍ ممكن لكل مقرر: من الفصل الثامن (أو الفصل الرسمي) رجوعاً عبر من يعتمد عليه. */
  const latest = new Map(nodes.map(n => [n.code, fixed.get(n.code) ?? TERMS]));
  for (let pass = 0; pass < nodes.length + 1; pass++) {
    let changed = false;
    for (const n of nodes) {
      const lt = latest.get(n.code)!;
      for (const s of required.get(n.code) || []) if (latest.has(s) && !fixed.has(s) && latest.get(s)! > lt - 1) { latest.set(s, lt - 1); changed = true; }
      for (const p of coreq.get(n.code) || []) if (latest.has(p) && !fixed.has(p) && latest.get(p)! > lt) { latest.set(p, lt); changed = true; }
    }
    if (!changed) break;
  }
  const yearStart = (n: Node) => (n.level >= 100 && n.level <= 400 ? 2 * (n.level / 100) - 1 : 1);
  const load = new Array(TERMS + 1).fill(0);
  for (const [code, t] of fixed) load[t] += byCode.get(code)?.weight || 0;
  const cumBefore = (t: number) => load.slice(1, t).reduce((sum, x) => sum + x, 0) + otherPerTerm * (t - 1);
  const ready = (n: Node, t: number) =>
    [...(required.get(n.code) || [])].every(s => !byCode.has(s) || (terms.get(s) ?? 99) < t)
    && (alt.get(n.code) || []).every(group => group.some(s => (terms.get(s) ?? 99) < t) || !group.some(s => byCode.has(s)))
    && [...(coreq.get(n.code) || [])].every(p => !byCode.has(p) || (terms.get(p) ?? 99) <= t)
    && cumBefore(t) + 1e-9 >= units(minUnits[n.code]);

  for (let t = 1; t <= TERMS; t++) {
    for (let guard = 0; guard < nodes.length; guard++) {
      const open = nodes.filter(n => !terms.has(n.code) && ready(n, t));
      if (!open.length) break;
      open.sort((a, b) => (latest.get(a.code)! - latest.get(b.code)!) || (yearStart(a) - yearStart(b)) || Number(a.elective) - Number(b.elective) || a.code.localeCompare(b.code));
      const pick = open.find(n => latest.get(n.code)! <= t || t === TERMS
        || (t >= yearStart(n) && load[t] + n.weight <= cap + 1e-9)
        /* أبكرُ من سنة مستواه حين يخفّ الفصل: فصلاً للاختياري ولمقررات السنة الرابعة (التدريبُ الميداني
           والحلقاتُ تبقى في سنتها)، وسنةً لإجباري ما دونها لأن سلاسلَه أطول. */
        || (t >= yearStart(n) - (n.elective || n.level >= 400 ? 1 : 2) && load[t] + n.weight <= target + 1e-9));
      if (!pick) break;
      terms.set(pick.code, t); load[t] += pick.weight;
    }
  }
  /* موازنة: فصلٌ فوق السقف ينقل مقرراً غيرَ رسميّ (الاختياريَّ أولاً) إلى أخفّ فصلٍ سابق
     تتحقق فيه قيودُه ويبقى ما يعتمد عليه بعده، ولا يسبق سنةَ مستواه بأكثر من سنة. */
  const dependents = (code: string) => nodes.filter(n => required.get(n.code)?.has(code) || (alt.get(n.code) || []).some(g => g.includes(code)) || coreq.get(n.code)?.has(code));
  for (let t = TERMS; t >= 2; t--) {
    for (let guard = 0; guard < nodes.length && load[t] > cap + 1e-9; guard++) {
      const movable = nodes.filter(n => terms.get(n.code) === t && !fixed.has(n.code))
        .sort((a, b) => Number(b.elective) - Number(a.elective) || b.weight - a.weight || a.code.localeCompare(b.code));
      let moved = false;
      for (const n of movable) {
        const after = Math.min(t, ...dependents(n.code).map(d => (coreq.get(d.code)?.has(n.code) ? (terms.get(d.code) ?? 99) + 1 : terms.get(d.code) ?? 99)));
        const options: number[] = [];
        for (let e = Math.max(1, yearStart(n) - 2); e < after; e++) {
          terms.delete(n.code);
          const ok = ready(n, e) && load[e] + n.weight <= cap + 1e-9;
          terms.set(n.code, t);
          if (ok) options.push(e);
        }
        if (!options.length) continue;
        const e = options.sort((a, b) => load[a] - load[b] || b - a)[0];
        terms.set(n.code, e); load[t] -= n.weight; load[e] += n.weight; moved = true; break;
      }
      if (!moved) break;
    }
  }
  return terms;
}

export function scheduleTerms(model: SheetModel, where?: { section: number; planId: string }): TermSchedule {
  const official = where ? officialTermMap(where.section, where.planId) : undefined;
  const fixed = new Map<string, number>(), warnings: string[] = [];
  if (official) {
    const all = nodesOf(model);
    for (const [term, list] of Object.entries(official.terms)) for (const suffix of list) {
      const hits = all.filter(n => tail(n.code) === suffix);
      if (!hits.length) warnings.push(`التوزيع الرسمي: ${suffix} ليس في الصحيفة`);
      for (const n of hits) if (!fixed.has(n.code)) fixed.set(n.code, Number(term));
    }
    for (const n of all) if (!fixed.has(n.code)) warnings.push(`التوزيع الرسمي لا يذكر ${tail(n.code)}: وُضع آلياً`);
  }
  const terms = autoSchedule(model, fixed);
  const check = validateTermSchedule(model, terms);
  return {
    terms, source: official ? "official" : "auto", critical: check.violations.length ? new Set() : criticalOf(model, terms),
    load: check.load, count: check.count, otherPerTerm: check.otherPerTerm,
    violations: check.violations, warnings: [...warnings, ...check.warnings],
  };
}
