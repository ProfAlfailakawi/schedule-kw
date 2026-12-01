/**
 * ── عرض «حسب الفصل» في الصحيفة العامة: المدقّق والتوزيع الرسمي وثباتُ العرض الافتراضي ──
 *
 *   T1  كلُّ صحيفةٍ منشورة (لقطةٌ من الصفحات العامة) توزَّع على ثمانية فصول بلا خرقٍ لمسبقٍ أو متزامنٍ أو حدّ وحدات.
 *   T2  المدقّقُ يرفض توزيعاً خاطئاً، والصفحةُ حينها لا تحمل المفتاح أبداً.
 *   T3  قسم دراسات المعلومات (26) يأخذ توزيعه الرسمي، و105 يوضع آلياً.
 *   T4  العرضُ الافتراضي «حسب المستوى» لم يتغيّر حرفاً: الكتلةُ الجديدة تُلحق قبل </body> فقط.
 */
import fs from "fs";
import path from "path";
import { buildPlanSheet } from "../src/server/planSheetPage";
import { scheduleTerms, validateTermSchedule, TERMS } from "../src/utils/planTermSchedule";
import type { SheetModel } from "../src/types";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); }
};
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const template = read("public/plans/_template/sheet.html");
const termView = read("public/plans/_template/term-view.html");
const rows: Array<{ section: number; plan: string; model: SheetModel }> = JSON.parse(read("tests/fixtures/plans/published-sheets.json"));

/* T1 */
for (const row of rows) {
  const plan = scheduleTerms(row.model, { section: row.section, planId: row.plan });
  const all = [...row.model.courses, ...row.model.groups.flatMap(g => g.courses)];
  check(plan.violations.length === 0 && all.every(c => (plan.terms.get(c.code) || 0) >= 1 && (plan.terms.get(c.code) || 0) <= TERMS),
    `T1 s${row.section} ${row.model.planLabel}: ${plan.source === "official" ? "رسمي" : "مقترح"} بلا خرق`, plan.violations);
}

/* T2 */
{
  const model: SheetModel = {
    title: "قسم تجريبي", planLabel: "2026", url: "https://schedule-kw.com/plans/s9/p1/", notes: [],
    courses: [{ code: "0109105", name: "أ", credit: 3, level: 100 }, { code: "0109221", name: "ب", credit: 3, level: 200 }, { code: "0109331", name: "ج", credit: 3, level: 300 }],
    groups: [], edges: [["0109105", "0109221"]], coreq: [["0109331", "0109221"]], minUnits: { "0109331": 6 },
  };
  const bad = validateTermSchedule(model, new Map([["0109105", 2], ["0109221", 2], ["0109331", 1]]));
  check(bad.violations.some(v => v.startsWith("221")) && bad.violations.some(v => /متزامن/.test(v)) && bad.violations.some(v => /يتطلب 6/.test(v)), "T2 المدقّق يرصد المسبق والمتزامن وحدّ الوحدات", bad.violations);
  const good = scheduleTerms(model);
  check(good.violations.length === 0 && good.terms.get("0109105")! < good.terms.get("0109221")!, "T2 الموزّع الآلي يحترم المسبق");
  const cyclic = { ...model, edges: [["0109105", "0109221"], ["0109221", "0109105"]] as Array<[string, string]> };
  const html = buildPlanSheet(cyclic, { template, termView });
  check(scheduleTerms(cyclic).violations.length > 0 && !html.includes('id="tvdata"') && !html.includes("tvseg"), "T2 توزيعٌ مستحيل: لا مفتاح «حسب الفصل» في الصفحة");
}

/* T3 */
{
  const row = rows.find(r => r.section === 26 && /2026/.test(r.model.planLabel))!;
  const plan = scheduleTerms(row.model, { section: 26, planId: row.plan });
  const term = (suffix: string) => [...plan.terms].find(([code]) => code.endsWith(suffix))?.[1];
  check(plan.source === "official" && term("112") === 1 && term("344") === 4 && term("334") === 4 && term("452") === 7 && term("454") === 8, "T3 دراسات المعلومات: التوزيع الرسمي معتمد");
  check(!!term("105") && plan.warnings.some(w => w.includes("105")), "T3 المقرر 105 الغائب عن خريطتهم يوضع آلياً ويُذكر");
  check(plan.violations.length === 0, "T3 التوزيع الرسمي لا يخالف مسبقاً في بياناتنا", plan.violations);
  const html = buildPlanSheet(row.model, { template, termView });
  check(html.includes('"src":"official"'), "T3 الصفحة تحمل مصدر التوزيع (فيُخفى «توزيع مقترح»)");
}

/* T4 */
for (const row of rows) {
  const plain = buildPlanSheet(row.model, { template });
  const withTerm = buildPlanSheet(row.model, { template, termView });
  const cut = withTerm.indexOf('<script type="application/json" id="tvdata">'), end = plain.lastIndexOf("</body>");
  check(cut > 0 && withTerm.slice(0, cut) === plain.slice(0, end) && withTerm.endsWith(plain.slice(end)), `T4 s${row.section} ${row.model.planLabel}: العرض الافتراضي حرفياً كما هو`);
}
check(!termView.includes("{{") && /html\.term/.test(termView) && /prefers-reduced-motion/.test(termView) && termView.includes("#term"), "T4 القالب: قواعده محصورة في html.term، ويحترم تقليل الحركة، والحالة في #term");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
