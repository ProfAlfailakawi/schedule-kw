/**
 * ── تسليمُ الدخول من Safari إلى التطبيق الرسمي ───────────────────────────────
 *  H1  بلا جلسة ← يعود إلى التطبيق بـerror=no-session؛ وChallenge فاسد ← bad-request.
 *  H2  بجلسة ← رمزٌ في schedulekw://handoff، والرمز يُبدَّل بجلسةٍ جديدة (كوكي HttpOnly) مرةً واحدة.
 *  H3  verifier خاطئ ← يُرفض ولا يُستهلك الرمز؛ وإعادة الاستعمال تُرفض؛ والمنتهي يُرفض.
 *  H4  من لم يغيّر كلمته الأولى لا تُسلَّم جلسته؛ وعضوُ الفريق تنتقل صفتُه (memberId).
 *  H6  ملفُّ الروابط العامة: JSON بلا إعادة توجيه، مساراتُه /k/* و/i/* والدعوة المعبّأة فقط، وشارةُ التطبيق في صفحة البطاقة.
 *  H5  الواجهة: الدعوة في Dashboard مرةً، وInstallApp تُخفى على أجهزة آبل، وSW لا يعترض المسار.
 */
import fs from "node:fs";
import express from "express";
import type { AddressInfo } from "node:net";
import { createHash, randomBytes } from "node:crypto";
import { Repository } from "../src/db/repository";
import { appBannerMeta, registerAppHandoffRoutes } from "../src/server/appHandoff";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); }
};
const verifier = () => randomBytes(32).toString("base64url");
const challengeOf = (v: string) => createHash("sha256").update(v).digest("base64url");

async function main() {
  /* حسابان في الذاكرة: 7 عاديٌّ، و8 عليه تغيير كلمته. */
  const accounts: Record<number, any> = { 7: { SystemUserId: 7, MustChangePassword: false }, 8: { SystemUserId: 8, MustChangePassword: true }, 9: { SystemUserId: 9, MustChangePassword: true } };
  (Repository as any).getUserById = async (id: number) => accounts[id];
  const app = express();
  registerAppHandoffRoutes(app);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = (path: string, cookie = "") => fetch(base + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  const location = (res: Response) => res.headers.get("location") || "";
  const codeOf = (res: Response) => new URL(location(res).replace("schedulekw://", "http://x/")).searchParams.get("code") || "";

  const v1 = verifier();
  let res = await get(`/app-handoff/start?challenge=${challengeOf(v1)}`);
  check(res.status === 302 && location(res) === "schedulekw://handoff?error=no-session", "H1 بلا جلسة ← no-session", location(res));
  res = await get("/app-handoff/start?challenge=bad", "session_id=sess_x");
  check(location(res) === "schedulekw://handoff?error=bad-request", "H1 challenge فاسد ← bad-request");

  await Repository.createSession("sess_owner", 7, 60_000);
  res = await get(`/app-handoff/start?challenge=${challengeOf(v1)}`, "session_id=sess_owner");
  const code = codeOf(res);
  check(/^[A-Za-z0-9_-]{43}$/.test(code) && location(res).startsWith("schedulekw://handoff?code="), "H2 جلسة ← رمزٌ في مخطط التطبيق", location(res));

  res = await get(`/app-handoff/redeem?code=${code}&verifier=${verifier()}`);
  check(location(res) === "/?handoff=expired", "H3 verifier خاطئ يُرفض", location(res));
  res = await get(`/app-handoff/redeem?code=${code}&verifier=${v1}`);
  const cookie = res.headers.get("set-cookie") || "";
  const sid = /session_id=(sess_[a-f0-9]+)/.exec(cookie)?.[1] || "";
  check(res.status === 302 && location(res) === "/" && /HttpOnly/.test(cookie) && !!sid, "H2 يُبدَّل بجلسةٍ جديدة HttpOnly", { cookie, loc: location(res) });
  check(sid !== "sess_owner" && (await Repository.getSession(sid))?.userId === 7, "H2 الجلسة الجديدة لنفس الحساب وبمعرّفٍ جديد");
  res = await get(`/app-handoff/redeem?code=${code}&verifier=${v1}`);
  check(location(res) === "/?handoff=expired" && !res.headers.get("set-cookie"), "H3 إعادة الاستعمال تُرفض");

  const v2 = verifier();
  res = await get(`/app-handoff/start?challenge=${challengeOf(v2)}`, "session_id=sess_owner");
  const old = codeOf(res);
  await Repository.updateFeatureDoc<any, string>("appHandoffs", old, row => ({ next: { ...row, expiresAt: Date.now() - 1 }, result: "x" }));
  res = await get(`/app-handoff/redeem?code=${old}&verifier=${v2}`);
  check(location(res) === "/?handoff=expired", "H3 المنتهي يُرفض");

  await Repository.createSession("sess_fresh", 8, 60_000);
  res = await get(`/app-handoff/start?challenge=${challengeOf(v1)}`, "session_id=sess_fresh");
  check(location(res) === "schedulekw://handoff?error=password-first", "H4 حسابٌ عليه تغيير كلمته ← password-first");
  accounts[8].MustChangePassword = false;
  res = await get(`/app-handoff/start?challenge=${challengeOf(v1)}`, "session_id=sess_fresh");
  check(location(res).startsWith("schedulekw://handoff?code="), "H4 بعد أن غيّرها (المجلسُ نفسُها بعلامتها القديمة) ← يُسلَّم");
  const v4 = verifier();
  res = await get(`/app-handoff/start?challenge=${challengeOf(v4)}`, "session_id=sess_owner");
  const orphan = codeOf(res);
  await Repository.deleteSession("sess_owner");
  res = await get(`/app-handoff/redeem?code=${orphan}&verifier=${v4}`);
  check(location(res) === "/?handoff=expired" && !res.headers.get("set-cookie"), "H4 سقوط الجلسة الأصلية يُبطل الرمز");
  await Repository.createSession("sess_owner", 7, 60_000);

  await Repository.createSession("sess_member", 9, 60_000, { memberId: "m-42" });
  const v3 = verifier();
  res = await get(`/app-handoff/start?challenge=${challengeOf(v3)}`, "session_id=sess_member");
  res = await get(`/app-handoff/redeem?code=${codeOf(res)}&verifier=${v3}`);
  const msid = /session_id=(sess_[a-f0-9]+)/.exec(res.headers.get("set-cookie") || "")?.[1] || "";
  check((await Repository.getSession(msid))?.memberId === "m-42", "H4 عضو الفريق تنتقل صفتُه");
  /* H6: ملفُّ apple-app-site-association */
  const aasaRes = await get("/.well-known/apple-app-site-association");
  const aasa: any = await aasaRes.json().catch(() => ({}));
  const appId = "55V8UB9X3H.com.dralfailakawi.schedule";
  check(aasaRes.status === 200 && (aasaRes.headers.get("content-type") || "").startsWith("application/json"), "H6 AASA: 200 وJSON بلا تحويل");
  check(aasa.applinks?.details?.[0]?.appIDs?.[0] === appId && aasa.webcredentials?.apps?.[0] === appId, "H6 AASA: المعرّف والبصمة", aasa);
  const comps: any[] = aasa.applinks?.details?.[0]?.components || [];
  check(comps.some(c => c["/"] === "/k/*") && comps.some(c => c["/"] === "/i/*") && comps.some(c => c["/"] === "/" && c["#"] === "invite*"), "H6 AASA: /k/* و/i/* والدعوة المعبّأة", comps);
  check(comps.length === 3, "H6 AASA: لا مسارات أخرى");
  const rootAasa = await get("/apple-app-site-association");
  check(rootAasa.status === 200 && (rootAasa.headers.get("content-type") || "").startsWith("application/json") && JSON.stringify(await rootAasa.json().catch(() => null)) === JSON.stringify(aasa), "H6 AASA: الملف نفسه في الجذر");
  /* H6: ملفُّ Android App Links */
  const alRes = await get("/.well-known/assetlinks.json");
  const al: any = await alRes.json().catch(() => null);
  check(alRes.status === 200 && (alRes.headers.get("content-type") || "").startsWith("application/json"), "H6 assetlinks: 200 وJSON بلا تحويل");
  check(Array.isArray(al) && al.length === 1 && al[0].relation?.[0] === "delegate_permission/common.handle_all_urls" && al[0].target?.namespace === "android_app" && al[0].target?.package_name === "kw.edu.schedule.app" && al[0].target?.sha256_cert_fingerprints?.length === 2 && al[0].target.sha256_cert_fingerprints.every((fp: string) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp)) && al[0].target.sha256_cert_fingerprints.includes("D6:BF:4E:60:75:A5:6D:54:97:25:6D:C1:7F:0D:01:0E:39:3C:CB:41:CE:39:A8:93:24:E4:C2:AA:C4:A8:9E:CA"), "H6 assetlinks: الحزمة وبصمتا مفتاح الرفع وتوقيع Google Play", al);
  const manifest = fs.readFileSync("google/android/app/src/main/AndroidManifest.xml", "utf8");
  check(/android:autoVerify="true"/.test(manifest) && /android:host="schedule-kw.com"/.test(manifest) && /android:pathPrefix="\/k\/"/.test(manifest) && /android:pathPrefix="\/i\/"/.test(manifest) && (manifest.match(/android:path(Prefix|Pattern)?=/g) || []).length === 2, "H6 Android: /k/ و/i/ فقط بتحقّق تلقائي");
  check(/apple-itunes-app" content="app-id=6834584330"/.test(fs.readFileSync("src/server/seatTeamPage.ts", "utf8")), "H6 شارة التطبيق في صفحة البطاقة");
  for (const f of ["index.html", "public/landing/index.html"]) {
    check(fs.readFileSync(f, "utf8").includes(appBannerMeta), `H6 شارة التطبيق في ${f}`);
  }
  server.close();

  const read = (f: string) => fs.readFileSync(f, "utf8");
  check(/<GetAppSheet\s*\/>/.test(read("src/components/Dashboard.tsx")), "H5 الدعوة في Dashboard");
  check(/isAppleBrowser\(\) \|\| isNativeApp\(\)\) return null/.test(read("src/components/InstallApp.tsx")), "H5 InstallApp تُخفى على آبل");
  check(/startsWith\("\/app-handoff\/"\)/.test(read("public/sw.js")), "H5 SW لا يعترض /app-handoff/");
  check(!/AppHandoffEntry/.test(read("src/components/Login.tsx")), "H5 لا زرّ «دخلتُ من Safari» في شاشة الدخول (يفتح الرابطُ التطبيقَ مباشرة)");

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
