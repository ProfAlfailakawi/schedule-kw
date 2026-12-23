/**
 * عناصرُ نص «كشف الأساتذة» PDF بإحداثياتها، والأسماءُ بحروفها الصحيحة (rosterImport.parseRosterPdf).
 *
 * الطابعاتُ والمتصفحاتُ تكتب «لا» و«لم» شكلاً واحداً مدموجاً بحرفين، وقارئُ PDF يعكس السطر العربي حرفاً حرفاً،
 * فتنقلب الحروفُ داخل الشكل: «الاسم» ← «االسم»، و«صلاح» ← «صالح» — واسمٌ صحيحٌ لغير صاحبه لا يكشفه أحد.
 * فيُعاد بناءُ كل عنصرٍ من أشكاله الخام (قائمةُ الرسم) بعكس الأشكال لا الحروف. وما لا يتطابق يبقى كما قُرئ ويُنبَّه إليه.
 */
import type { DemandTextItem } from "../utils/actualDemand";

export const ROSTER_PDF_MAX_PAGES = 30;
const LETTER = /[\u0620-\u064a\ufb50-\ufdff\ufe70-\ufefc]/;
const PRESENTATION = /[\ufb50-\ufdff\ufe70-\ufefc]/;
const LEFT_TO_RIGHT = /[0-9A-Za-z\u0660-\u0669\u06f0-\u06f9]/;
const reversed = (parts: readonly string[]) => [...parts].reverse().join("");
const bare = (text: string) => text.replace(/\s+/g, "");

/** يُعيد نصوصَ العناصر بحروفها الصحيحة، و`uncertain` إن بقي شكلٌ مدموج لم يُحسم. */
export function repairArabicItems(items: readonly string[], glyphs: readonly string[]): { texts: string[]; uncertain: boolean } {
  const stream = glyphs.map(bare).filter(Boolean);
  let at = 0, aligned = true, uncertain = false;
  const texts = items.map(text => {
    const wanted = bare(text);
    if (!aligned || !wanted) return text;
    const taken: string[] = [];
    let length = 0;
    while (length < wanted.length && at < stream.length) { taken.push(stream[at]); length += stream[at].length; at++; }
    const drawn = taken.join("");
    if (length !== wanted.length || [...drawn].sort().join("") !== [...wanted].sort().join("")) { aligned = false; return text; }
    if (!LETTER.test(drawn)) return text;
    const flipped = wanted === reversed([...drawn]), untouched = wanted === drawn && PRESENTATION.test(drawn);
    if (LEFT_TO_RIGHT.test(drawn) || (!flipped && !untouched)) { uncertain ||= taken.some(glyph => glyph.length > 1 && LETTER.test(glyph)); return text; }
    /* المسافاتُ في مواضعها: لا تقع داخل شكلٍ مدموج. وعنصرٌ لم يُعكس أصلاً تُعكس مسافاتُه معه. */
    const letters = [...reversed(taken)];
    const spaced = [...(untouched ? reversed([...text]) : text)];
    return spaced.map(char => (/\s/.test(char) ? char : letters.shift() ?? "")).join("");
  });
  return { texts, uncertain: uncertain || (!aligned && stream.some(glyph => glyph.length > 1 && LETTER.test(glyph))) };
}

export async function extractRosterItems(input: Buffer): Promise<{ pages: DemandTextItem[][]; uncertain: boolean }> {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(input), disableWorker: true, useSystemFonts: false, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (doc.numPages > ROSTER_PDF_MAX_PAGES) throw new RangeError("pages");
    const pages: DemandTextItem[][] = [];
    let uncertain = false;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const items = ((await page.getTextContent({ disableNormalization: true })).items as any[]).filter(item => typeof item.str === "string" && item.str.trim());
      const drawing = await page.getOperatorList();
      const glyphs: string[] = [];
      drawing.fnArray.forEach((fn: number, index: number) => {
        if (fn !== pdfjs.OPS.showText) return;
        for (const glyph of drawing.argsArray[index][0] || []) if (glyph && typeof glyph === "object" && typeof glyph.unicode === "string") glyphs.push(glyph.unicode);
      });
      const repaired = repairArabicItems(items.map(item => String(item.str)), glyphs);
      uncertain ||= repaired.uncertain;
      pages.push(items.map((item, index) => ({ str: repaired.texts[index], x: Number(item.transform[4]), y: Number(item.transform[5]), w: Number(item.width) || 0 })));
      page.cleanup();
    }
    return { pages, uncertain };
  } finally { void task.destroy?.(); }
}
