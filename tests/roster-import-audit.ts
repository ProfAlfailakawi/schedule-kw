/**
 * ── استيراد أساتذة القسم من Excel وPDF، وتعديل الهاتف من بطاقة العضو (FR-ACD-046) ──
 *   R1 قراءة Excel: ترويسةٌ متسامحة وأرقامٌ عربية، وما ليس كشفاً يُردّ بسببه.
 *   R2 قراءة PDF بالأعمدة: الاسمُ المكسور على سطرين يُجمع، والعمودُ الغريب لا يدخل الاسم، والممسوحُ يُقال.
 *   R3 القرار: جديد وموجود وعضو ومنتدب ومكرر ورقمٌ لا يصحّ؛ والدرجةُ بنصّ النظام حرفاً والهاتفُ ثمانيةُ أرقامٍ إنجليزية، وإلا فخطأٌ يمنع الاعتماد ومعه تصحيحُه (المالك 2026-12-23).
 *   R4 على خادمٍ حيّ ببيانات التجربة: الصلاحية والنطاق، المعاينةُ لا تكتب، الاعتماد، إعادتُه لا تكرّر، والهاتف.
 *   R5 الواجهة: زرٌّ واحد للاستيراد، والهاتفُ من البطاقة.
 */
import fs from "node:fs";
import * as XLSX from "xlsx";
import { generateSyntheticCivilId } from "../src/utils/civilId";
import { isRosterRowReady, isRosterRowWrong, matchRank, parseRosterMatrix, parseRosterPdf, planRosterImport, readRosterMobile, ROSTER_IMPORT_MAX_ROWS, suggestRank } from "../src/utils/rosterImport";
import { repairArabicItems } from "../src/server/rosterPdfExtract";
import { buildRosterTemplate, readRosterFile } from "../src/server/rosterImportRoutes";
import { waitForDemoSeed } from "./helpers/demoSeed";
import { startDemoServer, type LiveServer } from "./helpers/liveServer";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 900) : ""); }
};
const xlsx = (rows: unknown[][], type: "xlsx" | "biff8" = "xlsx") => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "S1");
  return XLSX.write(book, { type: "buffer", bookType: type }) as Buffer;
};
const civils = Array.from({ length: 12 }, () => { let id = ""; do id = generateSyntheticCivilId(); while (!/^[23]/.test(id)); return id; });
const eastern = (text: string) => text.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const HEAD = ["الاسم", "الرقم المدني", "الدرجة العلمية", "الهاتف"];

async function reading() {
  const plain = parseRosterMatrix([["كشف القسم"], [], ["م", "اسم الأستاذ", "رقم الهاتف", "الرقم المدنى", "المسمى الوظيفي"], [1, " د. سالم  التجريبي ", "٩٩٩٩١١١١", eastern(civils[0]), "أستاذ"], ["", "", "", "", ""], [2, "منى التجريبية", 66662222, Number(civils[1]), "أستاذ مساعد"]]);
  check(plain.ok && plain.rows.length === 2 && plain.rows[0].name === "د. سالم التجريبي" && plain.rows[0].civil === civils[0] && plain.rows[1].civil === civils[1] && plain.rows[1].mobile === "66662222" && plain.rows[1].line === 6, "R1 ترويسةٌ تحت عنوان، وأرقامٌ عربية ورقمية، وأعمدةٌ بأي ترتيب", plain);
  check(!parseRosterMatrix([["المقرر", "الشعبة"], ["x", 1]]).ok && !parseRosterMatrix([HEAD]).ok, "R1 بلا ترويسةٍ أو بلا أسماء: خطأٌ صريح");
  check(!parseRosterMatrix([HEAD, ...Array.from({ length: ROSTER_IMPORT_MAX_ROWS + 1 }, () => ["اسم", civils[0]])]).ok, "R1 فوق الحدّ يُرفض");
  for (const type of ["xlsx", "biff8"] as const) {
    const read = await readRosterFile(xlsx([HEAD, ["سالم التجريبي", civils[0], "أستاذ", "99991111"]], type));
    check(read.ok && read.rows[0].civil === civils[0], `R1 ملف ${type}`, read);
  }
  const empty = await readRosterFile(buildRosterTemplate([{ name: "أستاذ" }]));
  check(!empty.ok && /لا أسماء/.test((empty as any).error), "R1 النموذجُ تُقرأ ترويستُه وهو فارغ", empty);
  const zip = XLSX.CFB.read(buildRosterTemplate([{ name: "أستاذ" }, { name: "أستاذ مساعد" }]), { type: "buffer" });
  const sheet = Buffer.from(XLSX.CFB.find(zip, "/xl/worksheets/sheet1.xml")!.content as any).toString("utf8");
  check(/<dataValidations count="3">/.test(sheet) && /type="list"[^>]*sqref="C2:C301"><formula1>'الدرجات'!\$A\$2:\$A\$3</.test(sheet) && /sqref="D2:D301"><formula1>50000000<\/formula1><formula2>99999999</.test(sheet)
    && sheet.indexOf("<dataValidations") > sheet.indexOf("sheetData") && sheet.indexOf("<dataValidations") < (sheet.indexOf("<pageMargins") + 1 || Infinity), "R1 النموذجُ نفسه يمنع الخطأ: الدرجةُ قائمة، والهاتفُ ثمانية أرقام", sheet.slice(-1400));
  check(!(await readRosterFile(Buffer.from("نصٌّ عادي"))).ok && !(await readRosterFile(Buffer.from("%PDF-1.4 broken"))).ok, "R1 ما ليس Excel ولا PDF، وPDF التالف: يُردّان");

  /* صفحةٌ من اليمين إلى اليسار: م · الاسم · الرقم المدني · القسم · الدرجة · الهاتف */
  const at = (str: string, right: number, y: number, w: number) => ({ str, x: right - w, y, w });
  const page = [
    at("م", 560, 700, 6), at("الاسم", 530, 700, 24), at("الرقم", 400, 700, 24), at("المدني", 373, 700, 26), at("القسم", 300, 700, 26), at("الدرجة العلمية", 230, 700, 60), at("الهاتف", 110, 700, 28),
    at("1", 560, 670, 5), at("سالم", 530, 670, 22), at("التجريبي", 505, 670, 36), at(civils[0], 400, 670, 66), at("الجيولوجيا", 300, 670, 44), at("أستاذ مساعد", 230, 670, 50), at("99991111", 110, 670, 44),
    at("2", 560, 630, 5), at("منى عبدالرحمن", 530, 636, 70), at("التجريبية", 530, 624, 40), at(eastern(civils[1]), 400, 630, 66), at("الجيولوجيا", 300, 630, 44), at("أستاذ", 230, 630, 24),
    at("صفحة 1", 300, 40, 30),
  ];
  const pdf = parseRosterPdf([page]);
  check(pdf.ok && pdf.rows.length === 2 && pdf.rows[0].name === "سالم التجريبي" && pdf.rows[0].rank === "أستاذ مساعد" && pdf.rows[0].mobile === "99991111", "R2 الصفُّ بأعمدته، والقسمُ ليس من الاسم", pdf);
  check(pdf.ok && pdf.rows[1].name === "منى عبدالرحمن التجريبية" && pdf.rows[1].civil === civils[1] && pdf.rows[1].mobile === "", "R2 الاسمُ على سطرين يُجمع", pdf);
  /* أشكالُ الرسم من اليسار إلى اليمين كما تكتبها المتصفحات: «لا» شكلٌ واحد بحرفين. */
  const fixed = repairArabicItems(["د. صالح االسم", "صالح", "123", "املدني"], ["م", "س", "لا", "ا", " ", "ح", "لا", "ص", ".", "د", "ح", "ل", "ا", "ص", "1", "2", "3", "ي", "ن", "د", "لم", "ا"]);
  check(fixed.texts.join("|") === "د. صلاح الاسم|صالح|123|المدني" && !fixed.uncertain, "R2 «صلاح» لا تصير «صالح»، و«صالح» تبقى", fixed);
  check(repairArabicItems(["1 صالح"], ["1", "ح", "لا", "ص"]).uncertain && repairArabicItems(["غير مطابق"], ["لا"]).uncertain, "R2 وما لم يُحسم يُنبَّه إليه");
  const printed = await readRosterFile(fs.readFileSync("tests/fixtures/roster-print.pdf"));
  check(printed.ok && !printed.warning && printed.rows.length === 4 && printed.rows[0].name === "د. صلاح فهد التجريبي" && printed.rows[1].name === "د. صالح عبدالرحمن عبداللطيف التجريبي الطويل الاسم" && printed.rows[1].rank === "أستاذ مساعد" && printed.rows[3].mobile === "", "R2 ملفٌ مطبوعٌ من المتصفح يُقرأ بأسمائه", printed);
  const scan = parseRosterPdf([[]]);
  check(!scan.ok && /ممسوحة/.test((scan as any).error), "R2 الصورةُ الممسوحة تُقال");
}

function deciding() {
  const ranks = [{ id: "p", name: "أستاذ" }, { id: "a", name: "أستاذ مساعد" }, { id: "t", name: "مدرب أ" }];
  check(matchRank("أستاذ", ranks) === "p" && matchRank(" أستاذ  مساعد ", ranks) === "a", "R3 الدرجةُ بنصّ النظام تُقبل");
  check(["professor", "Professor", "استاذ", "الأستاذ", "الأستاذ الدكتور", "أستاذ مشارك", "شيءٌ من عنده", ""].every(text => matchRank(text, ranks) === ""), "R3 وما عداها لا يُقبل: إنجليزيةٌ أو بلا همزةٍ أو من عنده");
  check(suggestRank("professor", ranks) === "p" && suggestRank("Assistant Prof.", ranks) === "a" && suggestRank("استاذ", ranks) === "p" && suggestRank("Associate Professor", ranks) === "" && suggestRank("شيءٌ من عنده", ranks) === "", "R3 والمقترحُ لما يُعرف قصدُه وحده، وليس درجةً غيرَ معرّفة");
  const phone = (text: unknown) => { const read = readRosterMobile(text); return `${read.ok}/${read.mobile}/${read.fix}`; };
  check(phone("99887766") === "true/99887766/" && phone(66554433) === "true/66554433/" && phone("") === "true//", "R3 الهاتفُ ثمانيةُ أرقامٍ إنجليزية، أو فارغ");
  check(phone("٩٩٨٨٧٧٦٦") === "false//99887766" && phone("+965 9988 7766") === "false//99887766" && phone("0096599887766") === "false//99887766" && phone("9988-7766") === "false//99887766", "R3 الأرقامُ العربية والمفتاحُ والرموز: خطأٌ ومعه تصحيحُه");
  check(["9988776", "998877665", "22334455", "abc", "966512345678"].every(text => phone(text) === "false//"), "R3 والناقصُ والزائدُ وما ليس جوالاً: خطأٌ بلا تخمين");
  const people = [
    { AdInstructorId: 1, AdInstructorName: "عضوٌ بلا هاتف", AdInstructorCivil: civils[2], AdInstructorMobile: "" },
    { AdInstructorId: 2, AdInstructorName: "عضوٌ بهاتف", AdInstructorCivil: civils[3], AdInstructorMobile: "99990000" },
    { AdInstructorId: 3, AdInstructorName: "من قسمٍ آخر", AdInstructorCivil: civils[4], AdInstructorMobile: "99990001" },
    { AdInstructorId: 4, AdInstructorName: "منتدب", AdInstructorCivil: civils[5] },
  ];
  const row = (name: string, civil: string, rank = "", mobile = "") => ({ line: 1, name, civil, rank, mobile });
  const plan = planRosterImport([
    row("جديد مكتمل", civils[0], "أستاذ", "99991111"), row("جديد مكتمل", civils[0], "أستاذ"), row("جديد بلا درجة", civils[1], "شيءٌ آخر"),
    row("س", civils[2], "", "66660000"), row("س", civils[3], "", "66660000"), row("اسمٌ مختلف", civils[4], "أستاذ", "66660000"), row("س", civils[5]),
    row("رقمٌ قصير", "123"), row("هاتفٌ خطأ", civils[6], "أستاذ", "123"), row("", civils[7], "أستاذ"),
    row("كتبها بالإنجليزي", civils[10], "professor", "٩٩٨٨٧٧٦٦"),
  ], { people, members: new Set([1, 2]), delegates: new Set([4]), ranks, ranked: () => false, isPlaceholder: () => false });
  check(plan.map(r => r.decision).join() === "new,skip,new,phone,same,join,skip,invalid,new,new,new", "R3 قرارُ كل صف", plan.map(r => r.decision));
  check(isRosterRowReady(plan[0]) && plan[2].needsRank && !isRosterRowReady(plan[2]) && plan[9].needsName && !isRosterRowReady(plan[9]), "R3 بلا درجةٍ أو اسمٍ لا يُحفظ");
  check(plan[5].name === "من قسمٍ آخر" && plan[5].mobile === "" && plan[4].mobile === "", "R3 اسمُ المسجَّل وهاتفُه لا يُستبدلان", plan[5]);
  check(plan[8].mobile === "" && plan[8].needsMobile && plan[8].mobileText === "123" && /8 أرقام/.test(plan[8].mobileWhy) && isRosterRowWrong(plan[8]) && !isRosterRowReady(plan[8]), "R3 هاتفٌ لا يصحّ يمنع حفظ صاحبه ويُقال سببُه", plan[8]);
  check(plan[10].needsRank && plan[10].rankText === "professor" && plan[10].rankFix === "p" && plan[10].mobileFix === "99887766" && !isRosterRowReady(plan[10]), "R3 «professor» وأرقامٌ عربية: لا يُحفظ، والتصحيحان جاهزان", plan[10]);
  const lacking = planRosterImport([row("س", civils[2], "", "123"), row("س", civils[3], "", "123")], { people, members: new Set([1, 2]), delegates: new Set<number>(), ranks, ranked: () => false, isPlaceholder: () => false });
  check(lacking[0].decision === "phone" && isRosterRowWrong(lacking[0]) && lacking[1].decision === "same" && !isRosterRowWrong(lacking[1]), "R3 عضوٌ بلا هاتفٍ وهاتفُ ملفه خطأ يُصلَح، ومن له هاتفٌ لا يُسأل", lacking);
}

async function live() {
  const server: LiveServer = await startDemoServer("roster-import");
  try {
    const login = await fetch(`${server.base}/api/auth/demo`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const cookie = String(login.headers.get("set-cookie") || "").split(";")[0];
    await waitForDemoSeed(server.base, cookie);
    const call = async (method: string, path: string, body?: unknown, as = cookie) => {
      const raw = Buffer.isBuffer(body);
      const res = await fetch(server.base + path, { method, headers: { cookie: as, "content-type": raw ? "application/octet-stream" : "application/json" }, body: body === undefined ? undefined : raw ? new Uint8Array(body as Buffer) : JSON.stringify(body) });
      return { status: res.status, json: await res.json().catch(() => ({})) as any };
    };
    await call("POST", "/api/demo/role", { role: "admin" });
    if (!(await call("GET", "/api/section-roster/ranks")).json.ranks?.length)
      await call("PUT", "/api/admin/teaching-load", { enabled: true, ranks: [{ id: "r-prof", name: "أستاذ", minHours: 9, maxHours: 12, overtimeHours: 3 }], assignments: {} });
    const rank = (await call("GET", "/api/section-roster/ranks")).json.ranks[0];
    const S = "collegeId=1&sectionId=1", P = "/api/section-roster/import";
    const people = async () => (await call("GET", `/api/section-roster?${S}&termId=1`)).json.people as any[];

    const before = (await people()).length;
    const file = xlsx([HEAD, ["سالم الاستيراد", civils[8], rank.name, "99991111"], ["منى الاستيراد", civils[9], "درجة غير معروفة", ""], ["رقمٌ خطأ", "123456789012", rank.name, ""]]);
    check((await call("POST", `${P}/preview?${S}`, file, "")).status === 401, "R4 بلا جلسة 401");
    check((await call("POST", `${P}/preview`, file)).status === 400, "R4 بلا قسم 400");
    const preview = await call("POST", `${P}/preview?${S}`, file);
    check(preview.status === 200 && preview.json.rows.map((r: any) => r.decision).join() === "new,new,invalid" && preview.json.rows[1].needsRank, "R4 المعاينة", preview.json);
    check((await people()).length === before, "R4 المعاينةُ لا تكتب");

    const partial = await call("POST", `${P}/apply?${S}`, { rows: preview.json.rows });
    check(partial.status === 200 && partial.json.counts.added === 1 && partial.json.results.filter((r: any) => !r.done).length === 2, "R4 المكتملُ وحده يُحفظ، والباقي بسببه", partial.json);
    const rest = await call("POST", `${P}/apply?${S}`, { rows: [{ ...preview.json.rows[1], rankId: rank.id }] });
    const after = await people();
    const salem = after.find(p => p.name === "سالم الاستيراد");
    check(rest.json.counts?.added === 1 && after.length === before + 2 && salem?.rankName === rank.name, "R4 يظهران في القسم بدرجتهما", rest.json);
    const again = await call("POST", `${P}/apply?${S}`, { rows: preview.json.rows.slice(0, 1) });
    check(again.json.counts?.added === 0 && again.json.results[0].done && (await people()).length === before + 2, "R4 إعادةُ الاعتماد لا تكرّر", again.json);
    check((await call("POST", `${P}/apply?${S}`, { rows: Array.from({ length: 51 }, () => ({})) })).status === 400 && (await call("POST", `${P}/apply?${S}`, { rows: [null, { civil: {}, name: [] }] })).json.counts?.added === 0, "R4 دفعةٌ زائدة تُردّ، وصفوفٌ فاسدة لا تكتب");

    const forced = await call("POST", `${P}/apply?${S}`, { rows: [{ line: 1, name: "هاتفٌ خطأ", civil: civils[11], rankId: rank.id, mobile: "٩٩٨٨٧٧٦٦" }, { line: 2, name: "درجةٌ من عنده", civil: civils[10], rankId: "professor", mobile: "" }] });
    check(forced.json.counts?.added === 0 && forced.json.results.every((r: any) => !r.done && r.note) && (await people()).length === before + 2, "R4 والخادمُ يردّ الخطأ ولو أُرسل من غير الشاشة", forced.json);

    const contact = () => call("GET", `/api/section-roster/${salem.id}/contact?${S}`);
    const put = (mobile: string) => call("PUT", `/api/section-roster/${salem.id}`, { collegeId: 1, sectionId: 1, termId: 1, mobile });
    check((await contact()).json.mobile === "99991111" && !JSON.stringify(after).includes("99991111"), "R4 هاتفُ الملف محفوظ، والقائمةُ بلا هواتف");
    check((await put("123")).status === 400 && (await contact()).json.mobile === "99991111", "R4 هاتفٌ لا يصحّ يُردّ ولا يمسّ المحفوظ");
    check((await put("٦٦٦٦٣٣٣٣")).status === 200 && (await contact()).json.mobile === "66663333", "R4 يُعدَّل، وبالأرقام العربية");
    const kept = (await people()).find(p => p.id === salem.id);
    check(kept?.name === "سالم الاستيراد" && kept?.rankName === rank.name, "R4 والاسمُ والدرجة كما هما", kept);
    check((await put("")).status === 200 && (await contact()).json.mobile === "", "R4 والفارغُ يمحوه");
    check((await call("GET", `/api/section-roster/999999/contact?${S}`)).status === 404, "R4 مَن ليس في القسم لا يُقرأ هاتفُه");

    await call("POST", "/api/demo/role", { role: "registrarStaff" });
    const outsider = await contact(), outsiderImport = await call("POST", `${P}/preview?${S}`, file);
    check(outsider.status === 403 && outsiderImport.status === 403, "R4 صفةٌ بلا إذن الجدول: لا هاتفَ ولا استيراد", [outsider.status, outsiderImport.status]);
  } finally { await server.stop(); }
}

function screen() {
  const roster = fs.readFileSync("src/components/DepartmentRoster.tsx", "utf8"), panel = fs.readFileSync("src/components/RosterImportPanel.tsx", "utf8");
  check((roster.match(/<RosterImportPanel/g) || []).length === 1 && /openPhone\(person\)/.test(roster) && /mobile: phoning\.mobile/.test(roster), "R5 الاستيرادُ والهاتفُ في «الأساتذة»");
  check(/\.xlsx,\.xls,\.pdf/.test(panel) && /isRosterRowReady/.test(panel), "R5 Excel وPDF، ولا يُرسل إلا المكتمل");
  check(/if \(!ready\.length \|\| wrong\.length \|\| busy\) return;/.test(panel) && /disabled=\{busy !== "" \|\| wrong\.length > 0\}/.test(panel) && /aria-invalid=\{row\.needsRank \|\| undefined\}/.test(panel) && /aria-invalid=\{row\.needsMobile \|\| undefined\}/.test(panel), "R5 الخطأُ أحمرُ في خانته، والاعتمادُ مقفلٌ حتى يُصلَح");
}

(async () => { await reading(); deciding(); screen(); if (!process.env.NO_LIVE) await live(); })()
  .catch(error => { failed++; console.error(error); })
  .finally(() => { console.log(`\nRoster import audit: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); });
