/**
 * صفحةُ وثيقة المتطلبات تُبنى داخل صورة Docker (npm run build)، وسياقُ البناء يستثني ما في .dockerignore.
 * فملفٌّ تستشهد به الوثيقة ويستثنيه .dockerignore يُسقط بناءَ الصفحة وحدها بتنبيهٍ لا يوقف النشر،
 * فيردّ الرابط 404 على الموقع الحي وCI أخضر (حدث 2026-12-16 مع مجلد google/).
 * هذا الفحص يطبّق قواعد .dockerignore على كل مسارٍ تذكره الوحدات ويُفشل إن استُثني منها شيء.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

let passed = 0, failed = 0;
const check = (ok: boolean, name: string) => { if (ok) { passed++; console.log(`✓ ${name}`); } else { failed++; console.log(`✗ ${name}`); } };

/** مطابقةُ Docker: مُثبَّتة على جذر السياق، * لا تعبر "/"، ** تعبرها، واسمٌ يطابق مجلداً يشمل ما تحته؛ والأخير يغلب، و! يرفع الاستثناء. */
export function dockerIgnored(file: string, rules: string[]): boolean {
  let ignored = false;
  for (const raw of rules) {
    const negate = raw.startsWith("!");
    const pattern = (negate ? raw.slice(1) : raw).replace(/^\/+/, "").replace(/\/+$/, "");
    const source = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*");
    if (new RegExp(`^${source}(/.*)?$`).test(file)) ignored = !negate;
  }
  return ignored;
}

const rules = fs.readFileSync(".dockerignore", "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
check(dockerIgnored("node_modules/x/y.js", rules) && dockerIgnored(".env.local", rules) && !dockerIgnored(".env.example", rules), "D1 مطابقة القواعد تفهم الأسماء والرموز والرفع");
check(dockerIgnored("google/android/app/google-services.json", rules) && !dockerIgnored("google/android/app/src/main/java/kw/edu/schedule/app/ScheduleLiveNotice.java", rules), "D2 إعداد Firebase الخاص مستثنى ومصدر التطبيق باقٍ");

const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean));
const cited = new Set<string>();
const walk = (value: unknown): void => {
  if (typeof value === "string") { if (tracked.has(value)) cited.add(value); }
  else if (Array.isArray(value)) value.forEach(walk);
  else if (value && typeof value === "object") Object.values(value).forEach(walk);
};
const dir = "docs/srs/modules";
for (const f of fs.readdirSync(dir).filter(n => n.endsWith(".json"))) walk(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
for (const f of ["front.json", "integration.json", "regulation.json", "tech.json"]) { const p = path.join("docs/srs", f); if (fs.existsSync(p)) walk(JSON.parse(fs.readFileSync(p, "utf8"))); }
const lost = [...cited].filter(f => dockerIgnored(f, rules));
check(cited.size > 500, `D3 قُرئت المسارات المستشهَد بها (${cited.size})`);
check(lost.length === 0, `D4 لا ملف تستشهد به الوثيقة يستثنيه .dockerignore${lost.length ? ": " + lost.slice(0, 5).join("، ") : ""}`);

console.log(`\nsrs docker context audit: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
