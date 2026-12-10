/**
 * ── «حسابٌ واحد» وحارسُ الأدوار على خادمٍ حقيقي ───────────────────────────────────
 *
 * identity-links-audit.ts يختبر المسارات على خادمٍ صغير. هذا يمرّ بسلسلة server.ts كلّها
 * (المصادقة، بوابةُ كلمة السر، حارسُ الأدوار، حارسُ العضو، الصيانة) بصفاتٍ للاطّلاع: العميد والمسجّل
 * العام والمرشد. حارسُ الأدوار لا يردّهم عن أبواب دخولهم هم (ربطُ أبل وقوقل، تسجيلُ البصمة وإزالتُها):
 * ما يصل إليهم من ردٍّ هو ردُّ المسار نفسه (هنا: «غير متاح في التجريبي»)، لا «حسابك للاطّلاع فقط».
 * ويبقى الحارسُ يردّهم عن تعديل البيانات.
 *
 *   R1  POST link/start, link/confirm, :provider/complete, DELETE links/:provider: تصل المسار لا الحارس
 *   R2  POST /passkeys/register/options و/verify وDELETE /passkeys/:ref: كذلك
 *   R3  وكتابةُ بياناتٍ بالصفة نفسها تُردّ من الحارس كما كانت
 *   R4  POST /auth/change-password: تغييرُ كلمة سرّ الحساب نفسه يصل المسار (الحالةُ المُعلَّمة والناجحة في change-password-role-audit.ts)
 *
 * Port: PORT (default 3000). Skips itself if something else is on the port.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { waitForDemoSeed } from "./helpers/demoSeed";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ""); }
};
const PORT = process.env.PORT || "3000";
const BASE = `http://localhost:${PORT}`;
const up = async () => { try { return (await fetch(BASE + "/api/public/me/state")).ok; } catch { return false; } };
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function demoSession() {
  const login = await fetch(BASE + "/api/auth/demo", { method: "POST" });
  const cookie = ((login.headers as any).getSetCookie?.() as string[] || []).map(c => c.split(";")[0]).join("; ");
  await waitForDemoSeed(BASE, cookie);
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(BASE + url, { method, headers: { cookie, origin: BASE, "sec-fetch-site": "same-origin", ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => null) as any };
  };
  const as = async (role: string) => (await call("POST", "/api/demo/role", { role })).json?.user?.Role;
  return { call, as };
}
const guarded = (r: { status: number; json: any }) => r.status === 403 && r.json?.readOnly === true;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "schedule-identity-http-"));
let child: ReturnType<typeof spawn> | null = null;
try {
  if (await up()) {
    console.log("   (تخطّي: المنفذ مشغول بخادمٍ آخر)");
  } else {
    child = spawn("npx", ["tsx", "server.ts"], { env: { ...process.env, PORT, DATA_MODE: "demo", NODE_ENV: "development", SCHEDULE_PRIVATE_DIR: dir }, stdio: "ignore", detached: true });
    let ready = false;
    for (let i = 0; i < 120 && !ready; i += 1) { ready = await up(); if (!ready) await pause(1000); }
    if (!ready) throw new Error("الخادم لم يبدأ");
    const s = await demoSession();
    for (const role of ["dean", "registrarHead", "advisor"]) {
      const now = await s.as(role);
      check(now === role, `R0 الصفة الآن ${role}`, now);
      const writes: Array<[string, string, unknown]> = [
        ["POST", "/api/auth/identity/link/start", { provider: "google" }],
        ["POST", "/api/auth/identity/link/confirm", { code: "x".repeat(43), verifier: "y".repeat(43) }],
        ["POST", "/api/auth/identity/google/complete", { state: "z".repeat(43), id_token: "a.b.c" }],
        ["DELETE", "/api/auth/identity/links/google", undefined],
      ];
      for (const [method, url, body] of writes) {
        const r = await s.call(method, url, body);
        check(!guarded(r) && r.status !== 500, `R1 ${role}: ${method} ${url} يصل المسار (${r.status} ${r.json?.code ?? r.json?.redirect ?? ""})`, r);
      }
      for (const [method, url, body] of [["POST", "/api/passkeys/register/options", {}], ["POST", "/api/passkeys/register/verify", {}], ["DELETE", "/api/passkeys/0123456789abcdef", undefined]] as Array<[string, string, unknown]>) {
        const r = await s.call(method, url, body);
        check(!guarded(r), `R2 ${role}: ${method} ${url} يصل المسار (${r.status})`, r);
      }
      const change = await s.call("POST", "/api/auth/change-password", { currentPassword: "", newPassword: `T${Date.now().toString(36)}9a-new` });
      check(!guarded(change) && change.status !== 500, `R4 ${role}: تغييرُ كلمة السر يصل المسار (${change.status})`, change);
      const data = await s.call("POST", "/api/courses", { name: "اختبار" });
      check(guarded(data), `R3 ${role}: كتابةُ البيانات ما زالت تُردّ`, data);
    }
  }
} catch (error) {
  failed++; console.error(error);
} finally {
  if (child?.pid) { try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); } }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
