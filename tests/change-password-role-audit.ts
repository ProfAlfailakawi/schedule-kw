/**
 * ── تغييرُ كلمة السر لصفات الاطّلاع (العميد، المسجّل العام، المرشد) ─────────────────────
 *
 * كان حارسُ الأدوار يردّ ‎POST /api/auth/change-password‎ لصفات الاطّلاع بـ«حسابك للاطّلاع فقط»،
 * فالعميدُ أو المرشدُ المُنشأ بكلمةٍ أولى (MustChangePassword) يعلق: البوّابةُ لا تفتح له غيرَ
 * ‎/auth/*‎، والحارسُ يردّه عن التغيير نفسه. هنا تمرّ الطلباتُ بالحلقات نفسها وبترتيب server.ts
 * (بوابةُ كلمة السر ← حارسُ الأدوار ← حارسُ العضو) إلى المسار الحقيقي في authRoutes.ts:
 *
 *   P1  تغييرٌ طوعي بالكلمة الحالية يصل المسارَ وينجح؛ والكلمةُ الخاطئة يردّها المسارُ لا الحارس
 *   P2  حسابٌ مُعلَّمٌ بكلمةٍ أولى: لا يصل غيرَ ‎/auth/*‎، ويغيّرها بلا الحالية في جلسته الأولى، ثم تُرفع العلامة
 *   P3  وتبقى كتابةُ البيانات مردودةً بالصفة نفسها، وعضوُ الفريق لا يغيّر كلمةَ صاحب الكرسي
 *   P4  الحلقاتُ هنا بترتيبها في server.ts (تدقيقُ مصدر)
 */
import fs from "node:fs";
import express from "express";
import type { AddressInfo } from "node:net";
import { randomBytes } from "node:crypto";
import { Repository } from "../src/db/repository";
import { getCookies } from "../src/server/core/auth";
import { initialPasswordMark, passwordChangeGate } from "../src/server/accountPassword";
import { readOnlyRefusal, roleWriteDecision } from "../src/server/roleGuard";
import { seatMemberGuard } from "../src/server/seatsRoutes";
import { registerAuthRoutes } from "../src/server/routes/authRoutes";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); }
};

/* كلماتُ الاختبار تُولَّد عند التشغيل: لا كلمةَ حرفيةً في المستودع. */
const testPass = () => `T${randomBytes(9).toString("base64url")}9a`;
const FIRST = testPass(), CURRENT = testPass(), WRONG = testPass(), NEXT = testPass(), CHOSEN = testPass(), ANOTHER = testPass(), BY_MEMBER = testPass();
const users: Record<number, any> = {};
const addUser = (id: number, role: string, extra: Record<string, unknown> = {}) => {
  users[id] = { SystemUserId: id, SystemUserLogin: `u${id}`, Name: `مستخدم ${id}`, Role: role, IsActive: true, IsLocked: false, IsDeleted: false, IsAdminUser: false, MustChangePassword: false, ...extra };
};
(Repository as any).getUserById = async (id: number) => users[id];
(Repository as any).updateUser = async (id: number, patch: Record<string, unknown>) => { users[id] = { ...users[id], ...patch }; return users[id]; };
(Repository as any).createAuditLog = async (entry: unknown) => entry;

const app = express();
/* حدُّ الدخول (rateLimitLogin) لكل عنوان: لكل جلسةٍ هنا عنوانُها، فلا تحجب حالةٌ أختَها. */
app.set("trust proxy", true);
app.use(express.json());
app.use("/api", async (req: any, _res, next) => {
  const id = getCookies(req)["session_id"];
  const session = id ? await Repository.getSession(id) : undefined;
  if (session) req.user = { ...users[session.userId], ...(session.memberId ? { SeatActor: { kind: "member", memberId: session.memberId } } : {}) };
  next();
});
/* الحلقاتُ الثلاث بترتيبها في server.ts (P4 يتحقق من الترتيب). */
app.use("/api", passwordChangeGate as express.RequestHandler);
app.use("/api", (req: any, res, next) => {
  const verdict = roleWriteDecision({ method: req.method, path: req.path, authenticated: Boolean(req.user), powerUser: false, role: req.user?.Role });
  if (verdict.allowed) { next(); return; }
  res.status(403).json(readOnlyRefusal(req.user?.Role));
});
app.use("/api", seatMemberGuard as express.RequestHandler);
registerAuthRoutes(app as any);
const server = app.listen(0);
const origin = `http://localhost:${(server.address() as AddressInfo).port}`;

let ipSeq = 0;
async function session(userId: number, extra: { memberId?: string; initialPassMark?: string } = {}) {
  const id = `sess_${randomBytes(32).toString("hex")}`;
  const ip = `198.51.100.${++ipSeq}`;
  await Repository.createSession(id, userId, 600_000, extra);
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(origin + path, { method, headers: { cookie: `session_id=${id}`, "x-forwarded-for": ip, "content-type": "application/json", origin, "sec-fetch-site": "same-origin" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => null) as any };
  };
}
const guarded = (r: { status: number; json: any }) => r.status === 403 && r.json?.readOnly === true;

async function main() {
  let id = 100;
  for (const role of ["dean", "registrarHead", "advisor"]) {
    /* P1 تغييرٌ طوعي */
    const voluntary = ++id;
    addUser(voluntary, role, { SystemUserPass: Repository.hashPassword(CURRENT) });
    const call = await session(voluntary);
    const wrong = await call("POST", "/api/auth/change-password", { currentPassword: WRONG, newPassword: NEXT });
    check(!guarded(wrong) && wrong.status === 400, `P1 ${role}: كلمةٌ حاليةٌ خاطئة يردّها المسار (400) لا الحارس`, wrong);
    const ok = await call("POST", "/api/auth/change-password", { currentPassword: CURRENT, newPassword: NEXT });
    check(ok.status === 200 && ok.json?.ok === true, `P1 ${role}: التغييرُ الطوعي بالكلمة الحالية ينجح`, ok);
    check(Repository.verifyPassword(NEXT, users[voluntary].SystemUserPass), `P1 ${role}: الكلمةُ الجديدة هي المحفوظة`);

    /* P2 حسابٌ مُعلَّمٌ بكلمةٍ أولى */
    const flagged = ++id;
    const hash = Repository.hashPassword(FIRST);
    addUser(flagged, role, { SystemUserPass: hash, MustChangePassword: true });
    const first = await session(flagged, { initialPassMark: initialPasswordMark(hash) });
    const elsewhere = await first("GET", "/api/courses");
    check(elsewhere.status === 403 && elsewhere.json?.code === "password-change-required", `P2 ${role}: المُعلَّمُ لا يصل غيرَ ‎/auth/*‎`, elsewhere);
    const missing = await first("POST", "/api/auth/change-password", { newPassword: FIRST });
    check(!guarded(missing) && missing.status === 400, `P2 ${role}: الكلمةُ الأولى نفسها تُردّ من المسار`, missing);
    const changed = await first("POST", "/api/auth/change-password", { newPassword: CHOSEN });
    check(changed.status === 200 && changed.json?.ok === true, `P2 ${role}: يختار كلمتَه بلا الحالية في جلسته الأولى`, changed);
    check(users[flagged].MustChangePassword === false && Repository.verifyPassword(CHOSEN, users[flagged].SystemUserPass), `P2 ${role}: رُفعت العلامة وحُفظت الكلمة`);
    const late = await session(flagged);
    users[flagged].MustChangePassword = true;
    const noWaiver = await late("POST", "/api/auth/change-password", { newPassword: ANOTHER });
    check(!guarded(noWaiver) && noWaiver.status === 400 && noWaiver.json?.code === "current-password-required", `P2 ${role}: جلسةٌ بلا علامة الكلمة الأولى تُطالَب بالحالية`, noWaiver);
    users[flagged].MustChangePassword = false;

    /* P3 البياناتُ ما زالت مردودة، وعضوُ الفريق لا يغيّر */
    const data = await call("POST", "/api/courses", { name: "اختبار" });
    check(guarded(data), `P3 ${role}: كتابةُ البيانات ما زالت تُردّ`, data);
    const member = await session(voluntary, { memberId: "m1" });
    const byMember = await member("POST", "/api/auth/change-password", { currentPassword: NEXT, newPassword: BY_MEMBER });
    check(byMember.status === 403 && byMember.json?.code === "seat-member", `P3 ${role}: عضوُ الفريق لا يغيّر كلمةَ صاحب الكرسي`, byMember);
  }

  /* P4 الترتيبُ في server.ts كما هنا */
  const src = fs.readFileSync("server.ts", "utf8");
  const gate = src.indexOf('app.use("/api", passwordChangeGate'), guard = src.indexOf("roleWriteDecision({"), member = src.indexOf('app.use("/api", seatMemberGuard');
  check(gate > 0 && guard > gate && member > guard, "P4 server.ts: البوّابة ← حارسُ الأدوار ← حارسُ العضو", { gate, guard, member });

  server.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch(error => { console.error(error); process.exit(1); });
