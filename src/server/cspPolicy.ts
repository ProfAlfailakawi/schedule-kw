/**
 * ── سياسةُ CSP لقشرة التطبيق: «تقرير فقط» أولاً (2026-12-20) ──────────────────────────
 *
 * قشرةُ التطبيق كانت بلا `script-src`، فأيُّ سكربتٍ يحقنه نصٌّ مُعاد طباعته (هناك مواضعُ `dangerouslySetInnerHTML`) يعمل.
 * سياسةٌ تُفرَض دفعةً واحدةً قد تعني شاشةً بيضاء، فلا تُكتب أعمى: تُرسَل هنا بوضع التقرير فقط
 * (`Content-Security-Policy-Report-Only`) — لا تمنع شيئاً، وكلُّ مخالفةٍ يراها المتصفحُ تصل `/api/csp-report` وتُكتب في السجل
 * سطراً واحداً بلا قيمٍ شخصية. تُفرَض بعد رصدٍ نظيفٍ لكل الصفات.
 *
 * السكربتاتُ المضمَّنة في `index.html` تُسمح ببصمتها (sha256) تُحسب من الملف الذي يُقدَّم فعلاً، فلا بصمةٌ تُكتب باليد فتنكسر عند أول تعديل.
 */
import { createHash } from "node:crypto";

/** بصماتُ السكربتات المضمَّنة (بلا src) في صفحة HTML، بصيغة CSP. */
export function inlineScriptHashes(html: string): string[] {
  const out: string[] = [];
  const lower = html.toLowerCase();
  let at = 0;
  for (;;) {
    const open = lower.indexOf("<script", at);
    if (open < 0) break;
    const openEnd = lower.indexOf(">", open);
    if (openEnd < 0) break;
    /* نهايةُ الوسم: «</script» ثم أي مسافات ثم «>» (يقبل «</script >» أيضاً). */
    let close = lower.indexOf("</script", openEnd);
    if (close < 0) break;
    const attrs = html.slice(open + 7, openEnd);
    const body = html.slice(openEnd + 1, close);
    at = close + 8;
    if (/\bsrc\s*=/.test(attrs) || !body.trim()) continue;
    out.push(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return [...new Set(out)];
}

/** السياسةُ المقترحة للقشرة: نفسُ الأصل + بصماتُ المضمَّن + wasm (القراءة الضوئية) + blob (العاملات). */
export function shellReportOnlyPolicy(hashes: string[], reportPath = "/api/csp-report"): string {
  return [
    `script-src 'self' ${hashes.join(" ")} 'wasm-unsafe-eval' blob:`.replace(/\s+/g, " "),
    "object-src 'none'",
    "base-uri 'self'",
    `report-uri ${reportPath}`,
  ].join("; ");
}

/** يختصر تقرير المخالفة إلى ما يلزم للتشخيص: بلا استعلام ولا جزء من العنوان، وبأطوالٍ محدودة. */
export function summarizeCspReport(body: any): string {
  const report = body?.["csp-report"] || body?.body || body || {};
  const clean = (value: unknown, max = 160) => {
    const text = String(value ?? "").slice(0, 2000);
    const cut = [text.indexOf("?"), text.indexOf("#")].filter(i => i >= 0);
    return (cut.length ? text.slice(0, Math.min(...cut)) : text).replace(/[\r\n\t]+/g, " ").slice(0, max);
  };
  return [
    `directive=${clean(report["effective-directive"] || report["violated-directive"] || report.effectiveDirective, 60)}`,
    `blocked=${clean(report["blocked-uri"] || report.blockedURL || report.blockedUri)}`,
    `page=${clean(report["document-uri"] || report.documentURL || report.documentUri)}`,
    `source=${clean(report["source-file"] || report.sourceFile)}:${Number(report["line-number"] ?? report.lineNumber) || 0}`,
    `sample=${String(report["script-sample"] || report.sample || "").replace(/\s+/g, " ").slice(0, 60)}`,
  ].join(" ");
}
