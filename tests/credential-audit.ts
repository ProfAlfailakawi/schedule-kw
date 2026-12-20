import fs from "fs";
import path from "path";
import { readJsonSnapshot } from "../src/db/snapshot";
import { SystemUser } from "../src/types";

/**
 * تدقيقُ بيانات الدخول المخزَّنة: لا نسخةَ قابلةً للفك من أي كلمة سر (قرار الأمان 2026-12-20).
 * لكل مستخدمٍ في اللقطة الخاصة: حقلُ الخزنة القديمة فارغ، والبصمةُ scrypt لا نصّاً صريحاً ولا تجزئةً قديمة.
 * اللقطةُ خاصةٌ لا تُودَع، فبدونها يُعلَن التخطّي بالاسم ولا يُقرأ كنجاحٍ صامت.
 */
const ROOT = process.cwd();
const snapshotFile = path.join(ROOT, "database", fs.existsSync(path.join(ROOT, "database", "db.json")) ? "db.json" : "db.json.gz");

if (!fs.existsSync(snapshotFile)) {
  console.log("[SKIP] credential-audit: database/db.json(.gz) absent — private material, never committed.");
  console.log("[SKIP] not verified in this run: no stored user keeps a reversible copy of its password, and every hash is scrypt.");
  process.exit(0);
}

const db = readJsonSnapshot<{ users: SystemUser[] }>(snapshotFile);
const errors: string[] = [];
for (const user of db.users) {
  if (String(user.SystemUserPassVault || "").trim()) errors.push(`reversible password copy kept for user ${user.SystemUserId}`);
  const stored = String(user.SystemUserPass || "");
  if (stored && !stored.startsWith("scrypt$")) errors.push(`user ${user.SystemUserId}: hash is not scrypt`);
}

const admin = db.users.find(u => u.SystemUserId === 1);
if (!admin) errors.push("admin user not found");
else if (admin.SystemUserLogin !== "admin") errors.push("admin legacy login mismatch");

console.log(JSON.stringify({ usersAudited: db.users.length, adminLogin: admin?.SystemUserLogin, errors }, null, 2));
if (errors.length > 0) process.exit(1);
