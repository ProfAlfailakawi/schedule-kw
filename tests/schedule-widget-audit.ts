/**
 * ── ودجت الجدول: المفتاحُ والقراءةُ والدفع (بلا شبكةٍ ولا قاعدة) ─────────────
 *   القراءةُ خاليةٌ من الأسماء، وصاحبُ المفتاح يُعاد الحكمُ عليه، والدفعُ للمتغيّر وحده، وكتابةُ الجدول تحجز مهمةً واحدة.
 */
import express from "express";
import type { AddressInfo } from "net";
import { Repository } from "../src/db/repository";
import { invalidateSchedules } from "../src/db/referenceCache";
import { MAX_WIDGET_SECTIONS, registerScheduleWidgetRoutes, widgetReading } from "../src/server/scheduleWidget";
import { roleWriteDecision } from "../src/server/roleGuard";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};

const docs = new Map<string, any>();
const io = { gets: 0, writes: 0, lists: 0 };
const users = new Map<number, any>();
let assigns = new Map<number, Array<{ AdCollegeId: number; AdSectionId: number }>>();
let generation = 1;
let scheduleReads = 0;
let rows: any[] = [];
const sections = [{ AdSectionId: 100, AdCollegeId: 1, AdSectionName: "تقنيات التعليم" }, { AdSectionId: 200, AdCollegeId: 1, AdSectionName: "المناهج" }];
Object.assign(Repository as any, {
  getFeatureDoc: async (c: string, id: string) => (io.gets++, structuredClone(docs.get(`${c}/${id}`) ?? null)),
  listFeatureDocs: async (c: string) => (io.lists++, [...docs].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => structuredClone(v))),
  saveFeatureDoc: async (c: string, id: string, row: any) => { io.writes++; docs.set(`${c}/${id}`, structuredClone(row)); return row; },
  updateFeatureDoc: async (c: string, id: string, fn: any) => {
    const out = fn(structuredClone(docs.get(`${c}/${id}`) ?? null));
    if ("refuse" in out) return { ok: false, result: out.refuse };
    io.writes++; docs.set(`${c}/${id}`, out.next); return { ok: true, result: out.result, next: out.next };
  },
  deleteFeatureDoc: async (c: string, id: string) => (io.writes++, docs.delete(`${c}/${id}`)),
  getUserById: async (id: number) => users.get(id),
  getUserAssigns: async (id: number) => assigns.get(id) || [],
  getSecurityByUser: async () => [],
  identityGeneration: () => generation,
  isDemoRequest: () => false,
  currentDemoSessionId: () => "",
  getSections: async () => sections,
  getTerms: async () => [{ AdTermId: 5, AdTermName: "الفصل الأول" }],
  getCourses: async () => [{ AdCourseId: 11, CourseCode: "EDT 210", CourseName: "تصميم التعليم" }],
  getSchedulesByScope: async ({ sectionId }: any) => { scheduleReads++; return rows.filter(r => !sectionId || r.AdSectionId === sectionId); },
});

const row = (id: number, sectionId: number, start: string, extra: any = {}) => ({
  id, AdCourseId: 11, AdTermId: 5, AdCollegeId: 1, AdSectionId: sectionId, AdInstructorId: 9, AdInstructorName: "د. فلان",
  fstarttime: start, fendtime: "10:30", AdRoomCode: "B12", AdRoomHall: "", fsunday: true, ...extra,
});
rows = [row(1, 100, "9:00"), row(2, 200, "8:00", { fsunday: false, fmonday: true })];

const reading = widgetReading(rows as any, () => "EDT 210", () => "قسم", false);
check(reading.days.length === 5 && reading.days[0].length === 1 && reading.days[1].length === 1, "خمسةُ أيام، وكلُّ صفٍّ في يومه");
check(!/فلان|تصميم التعليم|Instructor|CourseName/.test(JSON.stringify(reading)), "لا اسمَ أستاذ ولا مقرر في القراءة");
check(reading.days[0][0].start === 540 && reading.days[0][0].end === 630, "الوقتُ دقائقُ اليوم");
check(widgetReading([], () => "", () => "", false).days.flat().length === 0, "أُلغي كلُّ شيء: أسبوعٌ خالٍ لا صمت");

for (const role of ["dean", "advisor", "departmentHead", "collegeRegistrar"]) {
  check(roleWriteDecision({ method: "POST", path: "/widget/enroll", authenticated: true, powerUser: false, role }).allowed, `صفةُ القراءة تأخذ مفتاحَ ودجتها: ${role}`);
}

users.set(7, { SystemUserId: 7, IsActive: true, Role: "departmentHead", Name: "x" });
assigns.set(7, [{ AdCollegeId: 1, AdSectionId: 100 }]);

const sent: string[] = [];
const booked: number[] = [];
let clock = Date.UTC(2026, 11, 6, 4);
const app = express();
app.use(express.json());
const widgets = registerScheduleWidgetRoutes(app, {
  requireAuth: (req: any, res, next) => {
    const who = Number(req.headers["x-user"] || 0);
    if (!who) { res.status(401).end(); return; }
    req.user = users.get(who); next();
  },
  trigger: { serviceAccount: () => "sa@x", audienceHosts: () => "h.example", verify: async token => { if (token !== "good") throw new Error("bad"); return { email: "sa@x", email_verified: true, aud: "https://h.example/api/widget/wake" }; } },
  now: () => clock,
  sendFcm: async token => { sent.push(`fcm:${token.slice(0, 4)}`); return { sent: true }; },
  send: async (kind, token) => { sent.push(`${kind}:${token.slice(0, 4)}`); return { ok: true, gone: false, status: 200 }; },
  book: async at => { booked.push(at); },
  env: {},
});
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const post = async (path: string, body: any, headers: Record<string, string> = {}) => {
  const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
};
const KEY = "a1".repeat(32), PUSH = "cd".repeat(32);
const bearer = { authorization: `Bearer ${KEY}` };

(async () => {
  check((await post("/api/widget/enroll", { key: KEY, deviceId: "D1" })).status === 401, "لا مفتاحَ بلا جلسة");
  check((await post("/api/widget/enroll", { key: KEY, deviceId: "D1", language: "ar" }, { "x-user": "7" })).status === 200, "التسجيلُ بالجلسة");
  check(![...docs.keys()].some(k => k.includes(KEY)), "المفتاحُ لا يُحفظ، بل بصمتُه");

  const first = await post("/api/widget/snapshot", { push: PUSH }, bearer);
  check(first.status === 200 && first.json.reading.days[0].length === 1 && first.json.reading.sections.length === 1, "القراءةُ أقسامُ صاحبها وحدها");
  check((await post("/api/widget/snapshot", { known: first.json.hash }, bearer)).json?.same === true, "لم يتغيّر: same");
  check((await post("/api/widget/snapshot", {}, { authorization: `Bearer ${"b2".repeat(32)}` })).status === 401, "مفتاحٌ مجهول: 401");

  await widgets.dispatch();
  check(sent.length === 0, "لا دفعَ لما يعرفه الجهاز");
  rows[0] = row(1, 100, "9:00", { AdRoomCode: "C3" });
  await widgets.dispatch();
  check(sent.length === 1 && sent[0] === "widgets:cdcd", "تغيّرت القاعة: دفعةٌ واحدة");
  await widgets.dispatch();
  check(sent.length === 1, "ولا تتكرر");

  invalidateSchedules(); invalidateSchedules();
  await new Promise(r => setTimeout(r, 30));
  invalidateSchedules();
  await new Promise(r => setTimeout(r, 30));
  check(booked.length === 1 && booked[0] === clock + 90_000, "كتاباتٌ متقاربة تحجز مهمةً واحدة بعد دقيقةٍ ونصف");
  clock += 2 * 60_000;
  await widgets.noteChange();
  check(booked.length === 2 && booked[1] === booked[0] + 15 * 60_000, "والتاليةُ بعد ربع ساعةٍ من سابقتها");

  check((await post("/api/widget/wake", {})).status === 401, "الإيقاظُ لـCloud Tasks وحدها");
  check((await post("/api/widget/wake", {}, { authorization: "Bearer good" })).status === 204, "الإيقاظُ الموثَّق: 204");

  const many = Array.from({ length: MAX_WIDGET_SECTIONS + 1 }, (_, i) => ({ AdSectionId: 300 + i, AdCollegeId: 3, AdSectionName: "ق" }));
  sections.push(...many);
  assigns.set(7, many.map(s => ({ AdCollegeId: 3, AdSectionId: s.AdSectionId }))); generation++;
  check((await post("/api/widget/snapshot", {}, bearer)).status === 204, "نطاقٌ أوسعُ من يوم شخص: لا شيء");

  users.set(7, { ...users.get(7), Role: "advisor" }); generation++;
  check((await post("/api/widget/snapshot", {}, bearer)).status === 401, "تغيّرت الصفة: المفتاحُ يُسحب");
  check(![...docs.keys()].some(k => k.startsWith("widgetKeys/")), "ولا يبقى له سجلّ");

  users.set(7, { ...users.get(7), Role: "departmentHead" }); assigns.set(7, [{ AdCollegeId: 1, AdSectionId: 100 }]); generation++;
  await post("/api/widget/enroll", { key: KEY, deviceId: "D1" }, { "x-user": "7" });
  users.set(8, { SystemUserId: 8, IsActive: true, Role: "departmentHead" });
  check((await post("/api/widget/enroll", { key: KEY, deviceId: "D2" }, { "x-user": "8" })).status === 403, "مفتاحُ شخصٍ لا يصير لغيره");
  users.set(7, { ...users.get(7), IsActive: false }); generation++;
  check((await post("/api/widget/snapshot", {}, bearer)).status === 401, "حسابٌ أُوقف: 401");
  check((await post("/api/widget/revoke", {}, bearer)).status === 200, "السحبُ يُجاب دائماً");

  // كلمةٌ تغيّرت، وجلساتٌ أُنهيت، وشاغلٌ جديد: المفتاحُ يموت.
  users.set(7, { ...users.get(7), IsActive: true, SystemUserPass: "h1" }); generation++;
  const enroll = (key: string) => post("/api/widget/enroll", { key, deviceId: "D1" }, { "x-user": "7" });
  const read = (key: string) => post("/api/widget/snapshot", {}, { authorization: `Bearer ${key}` });
  const K2 = "c3".repeat(32), K3 = "d4".repeat(32);
  await enroll(K2);
  check((await read(K2)).status === 200, "مفتاحٌ جديد يقرأ");
  users.set(7, { ...users.get(7), SystemUserPass: "h2" }); generation++;
  check((await read(K2)).status === 401, "غُيّرت كلمةُ السر: 401");
  await enroll(K3);
  await Repository.deleteSessionsForUser(7);
  check(![...docs.keys()].some(k => k.startsWith("widgetKeys/")) && (await read(K3)).status === 401, "أُنهيت الجلسات: تسقط المفاتيح");

  // أندرويد: رمزُ FCM يأتي مع القراءة، والتغيّرُ يُدفع إليه برسالةٍ بلا محتوى.
  users.set(7, { ...users.get(7), IsActive: true }); generation++;
  const K5 = "a7".repeat(32);
  await post("/api/widget/enroll", { key: K5, deviceId: "ANDROID1" }, { "x-user": "7" });
  await post("/api/widget/snapshot", { fcm: "f".repeat(90) }, { authorization: `Bearer ${K5}` });
  rows[0] = row(1, 100, "9:00", { AdRoomCode: "D4" });
  clock += 60 * 60_000;
  sent.length = 0;
  await widgets.dispatch();
  check(sent.includes("fcm:ffff"), "ودجت أندرويد تُنبَّه عبر FCM");

  // الكلفة: قراءةٌ متكررة لا تكتب، والمجهولُ لا يُقرأ مرتين ولا يُكتب عليه، وله سقفٌ لكل عنوان.
  const K4 = "e5".repeat(32);
  await enroll(K4); await read(K4);
  const before = { ...io };
  for (let i = 0; i < 5; i++) await read(K4);
  check(io.writes === before.writes && io.gets === before.gets && io.lists === before.lists, "خمسُ قراءاتٍ: لا قراءةَ وثيقةٍ ولا كتابة");
  const stranger = "f6".repeat(32), at = { ...io };
  await post("/api/widget/revoke", {}, { authorization: `Bearer ${stranger}` });
  await read(stranger);
  check(io.writes === at.writes && io.gets === at.gets + 1, "مفتاحٌ مجهول: قراءةٌ واحدة ولا كتابة");
  let last = 0;
  for (let i = 0; i < 70; i++) last = (await read(i.toString(16).padStart(64, "9"))).status;
  check(last === 429, "سقفُ المجهول لكل عنوان");
  check((await read(K4)).status === 200, "ومفتاحٌ معروف لا يُحجب به");

  server.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
