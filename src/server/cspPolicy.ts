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
import fs from "node:fs";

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


/* ── الفرض (2026-12-20): نفسُ السياسة، لكنها تُرسَل مفروضةً. الرجوعُ السريع: CSP_SCRIPT_MODE=report-only (متغيّر بيئة، بلا نشر). ── */
export function scriptMode(): "enforce" | "report-only" {
  return String(process.env.CSP_SCRIPT_MODE || "").trim().toLowerCase() === "report-only" ? "report-only" : "enforce";
}

/** نفسُ قيمة CSP الأساسية التي ترسلها الطبقةُ العامة (بلا script-src). */
export function baseCsp(): string {
  const frameAncestors = process.env.APPLET_ID ? "" : "; frame-ancestors 'none'";
  return `object-src 'none'; base-uri 'self'; form-action 'self'${frameAncestors}`;
}

/** يفكّ كياناتِ HTML الشائعة من قيمة سمة (البصمةُ تُحسب على القيمة بعد الفك، كما يراها المتصفح). */
function decodeAttr(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** بصماتُ معالجات الأحداث المضمَّنة (onclick=…) في صفحةٍ ثابتة؛ تحتاج 'unsafe-hashes'. */
export function inlineHandlerHashes(html: string): string[] {
  const out: string[] = [];
  const tag = /<[a-zA-Z][^<>]*?>/g;
  let m: RegExpExecArray | null;
  const attr = /\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  while ((m = tag.exec(html))) {
    let a: RegExpExecArray | null;
    attr.lastIndex = 0;
    while ((a = attr.exec(m[0]))) {
      const body = decodeAttr(a[1] ?? a[2] ?? "");
      out.push(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
    }
  }
  return [...new Set(out)];
}

/** توجيهاتُ script-src لصفحةٍ ثابتة: نفسُ الأصل + بصماتُ مضمَّنها (ومعالجاتها إن وُجدت) + بلا eval. */
export function staticPageScriptDirectives(html: string, extra = ""): string {
  const handlers = inlineHandlerHashes(html);
  return [
    `script-src 'self' ${inlineScriptHashes(html).join(" ")}${handlers.length ? ` 'unsafe-hashes' ${handlers.join(" ")}` : ""}${extra ? ` ${extra}` : ""}`.replace(/\s+/g, " "),
    "report-uri /api/csp-report",
  ].join("; ");
}

/** يضع سياسةَ الصفحة: مفروضةً (الافتراضي) أو بوضع التقرير فقط (CSP_SCRIPT_MODE=report-only). */
export function setScriptPolicy(res: { setHeader(name: string, value: string): unknown; removeHeader(name: string): unknown }, directives: string): void {
  if (scriptMode() === "enforce") {
    res.setHeader("Content-Security-Policy", `${baseCsp()}; ${directives}`);
    res.removeHeader("Content-Security-Policy-Report-Only");
  } else {
    res.setHeader("Content-Security-Policy", baseCsp());
    res.setHeader("Content-Security-Policy-Report-Only", directives);
  }
}

/** سياسةُ صفحةٍ تحمل سكربتاتٍ بـnonce من الخادم (مع بقيةِ الأساس وبلا default-src 'none' كي لا يتغيّر تحميلُ الموارد). */
export function nonceScriptDirectives(nonce: string): string {
  return `script-src 'self' 'nonce-${nonce}' blob:; report-uri /api/csp-report`;
}

/** توجيهاتُ صفحةٍ ثابتةٍ مخدومةٍ من ملف: تُحسب من محتواه وتُخزَّن حسب المسار وزمن التعديل (لا بيانات مستخدم فيها). */
const staticFileCache = new Map<string, { mtime: number; directives: string }>();
export function staticFileDirectives(file: string): string {
  const mtime = fs.statSync(file).mtimeMs;
  const hit = staticFileCache.get(file);
  if (hit && hit.mtime === mtime) return hit.directives;
  const directives = staticPageScriptDirectives(fs.readFileSync(file, "utf8"));
  staticFileCache.set(file, { mtime, directives });
  return directives;
}
