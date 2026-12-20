#!/usr/bin/env node
/**
 * ── محوُ النسخ القابلة للفك من كلمات السر (SystemUserPassVault) ───────────────────
 *
 * الخادمُ لا يكتب هذا الحقل ولا يقرؤه (repository.encryptPasswordForVault تُرجع نصاً فارغاً). هذا السكربت يمحو
 * ما بقي منه في مخزن الإنتاج مرةً واحدة، دون أن يمسّ بصمة الدخول ولا أي حقلٍ آخر: يضبط الحقل وحده على "".
 *
 *   node scripts/purge-password-vaults.mjs            ← عدٌّ فقط (لا كتابة)
 *   node scripts/purge-password-vaults.mjs --apply    ← يمحو
 *
 * الهويةُ: رمزُ وصولٍ من gcloud للحساب الذي يملك صلاحية المشروع (GOOGLE_OAUTH_TOKEN إن وُضع). لا يطبع كلمةً ولا قيمةً مخزَّنة،
 * ولا يعرض إلا معرّفات الحسابات وعددَها. إعادةُ تشغيله آمنة: ما محي لا يظهر في الاستعلام ثانيةً.
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const apply = process.argv.includes("--apply");
const config = JSON.parse(fs.readFileSync(new URL("../firebase-applet-config.json", import.meta.url), "utf8"));
const project = process.env.FIREBASE_PROJECT_ID || config.projectId;
const database = process.env.FIREBASE_DATABASE_ID || config.firestoreDatabaseId;
if (!project || !database) { console.error("لا مشروع أو قاعدة بيانات في الإعداد."); process.exit(2); }
const token = process.env.GOOGLE_OAUTH_TOKEN
  || execFileSync("gcloud", ["auth", "print-access-token", ...(process.env.GCLOUD_ACCOUNT ? ["--account", process.env.GCLOUD_ACCOUNT] : [])], { encoding: "utf8" }).trim();
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/${database}/documents`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

const query = await fetch(`${base}:runQuery`, {
  method: "POST", headers,
  body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: "users" }],
    where: { fieldFilter: { field: { fieldPath: "SystemUserPassVault" }, op: "GREATER_THAN", value: { stringValue: "" } } },
    select: { fields: [{ fieldPath: "SystemUserId" }] },
  } }),
});
if (!query.ok) { console.error(`تعذّر الاستعلام: ${query.status}`); process.exit(1); }
const rows = (await query.json()).filter(row => row.document).map(row => row.document.name);
console.log(`حسابات تحمل نسخةً قابلةً للفك: ${rows.length}`);
if (!apply) { console.log("عدٌّ فقط. أضف --apply للمحو."); process.exit(0); }
let done = 0;
for (const name of rows) {
  const response = await fetch(`https://firestore.googleapis.com/v1/${name}?updateMask.fieldPaths=SystemUserPassVault`, {
    method: "PATCH", headers, body: JSON.stringify({ fields: { SystemUserPassVault: { stringValue: "" } } }),
  });
  if (response.ok) done += 1; else console.error(`فشل ${name.split("/").pop()}: ${response.status}`);
}
console.log(`مُحي: ${done} من ${rows.length}`);
process.exit(done === rows.length ? 0 : 1);
