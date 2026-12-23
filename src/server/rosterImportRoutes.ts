/**
 * ── استيراد أساتذة القسم من Excel أو PDF (FR-ACD-046) ─────────────────────────────
 * بإذن شاشة الجدول (7) وفي نطاق صاحب الطلب، كـ«أستاذ جديد» تماماً وبقواعده:
 *   GET  …/import/template  نموذج .xlsx بأعمدته ودرجات النصاب.
 *   POST …/import/preview   الملفُّ خاماً؛ يُقرأ ولا يُكتب شيء ولا يُحفظ الملف.
 *   POST …/import/apply     الصفوفُ المعتمدة: يُعاد الحكم على كل صفٍّ على حاله الآن ثم يُكتب، ولكلٍّ نتيجتُه.
 * وإعادةُ الاعتماد آمنة: من أُضيف صار عضواً فلا يُنشأ ثانيةً.
 */
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import * as XLSX from "xlsx";
import { Repository } from "../db/repository";
import { AR, countOf } from "../utils/arabicCount";
import { isFacultyPlaceholder } from "../utils/placeholderInstructor";
import {
  isRosterRowReady, parseRosterMatrix, parseRosterPdf, planRosterImport, ROSTER_IMPORT_MAX_APPLY, ROSTER_IMPORT_MAX_BYTES, ROSTER_IMPORT_MAX_ROWS, ROSTER_TEMPLATE_HEADERS,
  type RosterParse, type RosterPlanContext,
} from "../utils/rosterImport";
import { isTraineeRankName } from "../utils/traineeRank";
import { type AuthenticatedRequest, requirePermission } from "./core/auth";
import { documentReadingGate } from "./core/http";
import { isScopeAllowed } from "./core/scope";
import { readVisitingStatus } from "./core/visiting";
import { extractRosterItems } from "./rosterPdfExtract";

export async function readRosterFile(buffer: Buffer): Promise<RosterParse & { warning?: string }> {
  if (buffer.subarray(0, 1024).includes("%PDF-")) {
    try {
      const { pages, uncertain } = await extractRosterItems(buffer);
      return { ...parseRosterPdf(pages), ...(uncertain ? { warning: "حروف «لا» قد تنقلب في هذا الملف (صلاح ← صالح): راجع الأسماء، أو ارفع ملف Excel." } : {}) };
    } catch (error) { return { ok: false, error: error instanceof RangeError ? "ملف PDF أطول من كشف أساتذة قسم." : "تعذّرت قراءة ملف PDF. تأكد أنه غير تالف ولا محمي بكلمة مرور." }; }
  }
  const isBook = (buffer[0] === 0x50 && buffer[1] === 0x4b) || (buffer[0] === 0xd0 && buffer[1] === 0xcf);
  if (!isBook) return { ok: false, error: "ارفع ملف Excel أو PDF." };
  try {
    const book = XLSX.read(buffer, { type: "buffer", sheetRows: ROSTER_IMPORT_MAX_ROWS + 60, cellFormula: false, cellHTML: false });
    let first: RosterParse | null = null;
    for (const name of book.SheetNames.slice(0, 10)) {
      const parsed = parseRosterMatrix(XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: true, defval: "", blankrows: true }));
      if (parsed.ok) return parsed;
      first ??= parsed;
    }
    return first || { ok: false, error: "الملف بلا ورقة." };
  } catch { return { ok: false, error: "تعذّرت قراءة الملف. تأكد أنه غير تالف ولا محمي بكلمة مرور." }; }
}

const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/**
 * الخطأُ يُمنع في Excel نفسه: الدرجةُ قائمةٌ من درجات النظام، والهاتفُ والرقمُ المدني بعدد أرقامهما.
 * مكتبةُ xlsx لا تكتب «التحقق من البيانات»، فيُضاف إلى ورقة النموذج بعد بنائها. واللصقُ يتجاوزه في Excel، فالخادمُ هو الحَكم.
 */
function withTemplateRules(book: Buffer, ranks: number): Buffer {
  const last = ROSTER_IMPORT_MAX_ROWS + 1;
  const rule = (kind: string, column: string, body: string, title: string, message: string) =>
    `<dataValidation ${kind} errorStyle="stop" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(message)}" promptTitle="${xml(title)}" prompt="${xml(message)}" sqref="${column}2:${column}${last}">${body}</dataValidation>`;
  const between = (low: string, high: string) => `<formula1>${low}</formula1><formula2>${high}</formula2>`;
  const rules = [
    rule('type="whole" operator="between"', "B", between("200000000000", "399999999999"), "الرقم المدني", "12 رقمًا."),
    ...(ranks ? [rule('type="list"', "C", `<formula1>'الدرجات'!$A$2:$A$${ranks + 1}</formula1>`, "الدرجة العلمية", "اختر من القائمة.")] : []),
    rule('type="whole" operator="between"', "D", between("50000000", "99999999"), "الهاتف", "8 أرقام بالإنجليزية، مثل 99887766."),
  ];
  const zip = XLSX.CFB.read(book, { type: "buffer" }), sheet = XLSX.CFB.find(zip, "/xl/worksheets/sheet1.xml");
  if (!sheet) return book;
  const text = Buffer.from(sheet.content as any).toString("utf8"), end = text.includes("</sheetData>") ? "</sheetData>" : "<sheetData/>";
  const next = Buffer.from(text.replace(end, `${end}<dataValidations count="${rules.length}">${rules.join("")}</dataValidations>`), "utf8");
  sheet.content = next as any;
  sheet.size = next.length;
  return Buffer.from(XLSX.CFB.write(zip, { type: "buffer", fileType: "zip", compression: true } as any) as any);
}

export function buildRosterTemplate(ranks: ReadonlyArray<{ name: string }>): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([[...ROSTER_TEMPLATE_HEADERS]]);
  sheet["!cols"] = [{ wch: 34 }, { wch: 18 }, { wch: 20 }, { wch: 18 }];
  const help = XLSX.utils.aoa_to_sheet([["الدرجات العلمية كما تُكتب في العمود"], ...ranks.map(rank => [rank.name])]);
  help["!cols"] = [{ wch: 44 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "الأساتذة");
  XLSX.utils.book_append_sheet(book, help, "الدرجات");
  book.Workbook = { Views: [{ RTL: true }] };
  return withTemplateRules(XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer, ranks.length);
}

export function registerRosterImportRoutes(app: Express, membersOf: (collegeId: number, sectionId: number) => Promise<Set<number>>): void {
  const limiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: "طلباتٌ كثيرة في وقتٍ قصير. انتظر قليلاً ثم أعد المحاولة." } });
  const tooLarge = (error: any, _req: Request, res: Response, next: NextFunction) => {
    if (error?.type === "entity.too.large" || error?.status === 413) { res.status(413).json({ error: `الملف أكبر من ${ROSTER_IMPORT_MAX_BYTES / 1024 / 1024} ميغابايت.` }); return; }
    next(error);
  };
  /* النطاقُ من عنوان الطلب قبل أن يُقرأ جسمُه: لا يُفتح ملفٌ لمن لا قسمَ له. */
  const scope = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const collegeId = Number(req.query.collegeId || 0), sectionId = Number(req.query.sectionId || 0);
    if (!collegeId || !sectionId) { res.status(400).json({ error: "اختر الكلية والقسم." }); return; }
    if (!isScopeAllowed(req, collegeId, sectionId)) { res.status(403).json({ error: "هذا القسم خارج نطاقك." }); return; }
    res.locals.rosterScope = { collegeId, sectionId };
    next();
  };
  const contextOf = async (collegeId: number, sectionId: number): Promise<RosterPlanContext> => {
    const [members, visiting, people, config] = await Promise.all([membersOf(collegeId, sectionId), readVisitingStatus(collegeId, sectionId), Repository.getInstructors(), Repository.getTeachingLoadConfig()]);
    return {
      people, members, delegates: new Set([...visiting.instructorIds].map(Number)), ranks: config.ranks,
      ranked: id => Boolean((config.assignments[String(id)] as any)?.rankId),
      isPlaceholder: name => isFacultyPlaceholder({ AdInstructorId: 1, AdInstructorName: name }),
    };
  };

  app.get("/api/section-roster/import/template", requirePermission(7), async (_req: AuthenticatedRequest, res: Response) => {
    const config = await Repository.getTeachingLoadConfig();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=instructors-template.xlsx; filename*=UTF-8''${encodeURIComponent("نموذج-الأساتذة.xlsx")}`);
    res.setHeader("Cache-Control", "no-store");
    res.send(buildRosterTemplate(config.ranks));
  });

  app.post("/api/section-roster/import/preview", limiter, requirePermission(7), scope, documentReadingGate, express.raw({ type: () => true, limit: ROSTER_IMPORT_MAX_BYTES }), tooLarge, async (req: AuthenticatedRequest, res: Response) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) { res.status(400).json({ error: "لم يصل ملف." }); return; }
    const parsed = await readRosterFile(req.body);
    if ("error" in parsed) { res.status(400).json({ error: parsed.error }); return; }
    const { collegeId, sectionId } = res.locals.rosterScope;
    res.setHeader("Cache-Control", "no-store");
    res.json({ rows: planRosterImport(parsed.rows, await contextOf(collegeId, sectionId)), warning: parsed.warning || "" });
  });

  app.post("/api/section-roster/import/apply", limiter, requirePermission(7), scope, async (req: AuthenticatedRequest, res: Response) => {
    const sent = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!sent.length || sent.length > ROSTER_IMPORT_MAX_APPLY) { res.status(400).json({ error: sent.length ? `الدفعة الواحدة حتى ${ROSTER_IMPORT_MAX_APPLY} اسم.` : "لا أحد للإضافة." }); return; }
    const { collegeId, sectionId } = res.locals.rosterScope;
    const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");
    const context = await contextOf(collegeId, sectionId);
    const plan = planRosterImport(sent.map((row: any) => ({ line: Number(row?.line) || 0, name: text(row?.name), civil: text(row?.civil), rank: "", mobile: text(row?.mobile), rankId: text(row?.rankId) })), context);
    const by = String(req.user?.Name || "");
    const results: Array<{ line: number; name: string; done: boolean; note: string }> = [];
    let added = 0, joined = 0, phones = 0;
    for (const row of plan) {
      if (!isRosterRowReady(row)) {
        results.push({ line: row.line, name: row.name, done: row.decision === "same", note: row.needsRank ? "بلا درجة علمية." : row.needsName ? "بلا اسم." : row.needsMobile ? row.mobileWhy : row.note });
        continue;
      }
      try {
        let id = row.personId;
        if (row.decision === "new") {
          /* أُضيف بين القراءة والكتابة (طلبٌ آخر): لا يُنشأ سجلٌّ ثانٍ بالرقم نفسه. */
          if (await Repository.getInstructorByCivil(row.civil)) { results.push({ line: row.line, name: row.name, done: false, note: "سُجّل للتو؛ أعد رفع الملف." }); continue; }
          const rank = context.ranks.find(entry => entry.id === row.rankId);
          id = Number((await Repository.createInstructor(row.civil, row.name, row.mobile, isTraineeRankName(rank?.name) ? "ta" : null)).AdInstructorId);
        } else if (row.mobile) {
          const person: any = await Repository.getInstructorById(id!);
          if (!person) throw new Error("missing");
          await Repository.updateInstructor(id!, person.AdInstructorCivil, person.AdInstructorName, row.mobile, person.AdInstructorStatus ?? null, person.AdInstructorLoad ?? null, person.AdInstructorCategory ?? null);
        }
        if (row.decision !== "phone") {
          await Repository.addDepartmentFaculty(collegeId, sectionId, id!);
          if (row.rankId) await Repository.setTeachingLoadAssignment(id!, { rankId: row.rankId }, by);
        }
        if (row.decision === "new") added++; else if (row.decision === "join") joined++; else phones++;
        results.push({ line: row.line, name: row.name, done: true, note: "" });
      } catch { results.push({ line: row.line, name: row.name, done: false, note: "تعذّر حفظه؛ أعد المحاولة." }); }
    }
    res.locals.auditChanges = `استيراد أساتذة القسم من ملف: أُضيف ${countOf(added, AR.instructor)}، وضُمّ ${countOf(joined, AR.instructor)}، وأُكمل هاتف ${countOf(phones, AR.instructor)}`;
    res.json({ results, counts: { added, joined, phones } });
  });
}
