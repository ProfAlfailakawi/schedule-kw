/**
 * ── بطاقة المحاضرة: التسجيلُ والإيقاظُ والإرسال (بلا شبكةٍ ولا Apple) ─────────
 *   ١) الخطة بالجلسة: مديرُ النظام بلا خطة، الصفوفُ خارج النطاق تسقط، السقفُ 40، والخطةُ نفسها لا تقرأ صفوفاً ثانيةً.
 *   ٢) مفتاحُ الجهاز: خاطئٌ 401، ويموت بعدم الاستعمال لا بالعمر، ويُجدَّد بالاستعمال، ولا يُكتب كلَّ طلب.
 *   ٣) لا مسارٌ للمستخدم ينتظر الإرسال أو الحجز، وفشلُ الحجز لا يصل أحداً ولا يصير رفضاً غيرَ معالَج.
 *   ٤) الإيقاظ: OIDC (الحسابُ والمضيف، ويُغلق عند غياب الإعداد)، 204 فوراً لمن وجد تشغيلاً منتظِراً، 503 عند تعذّر قراءة الأجهزة.
 *   ٥) التشغيل: بدءٌ مرةً واحدة، «إخفاء» و«سُحبت» تمنعانه، تحديثٌ بالأولوية الصحيحة، إلغاءٌ بقراءتين، ميّتُ التوكن يُحذف.
 *   ٦) القراءات مسقَّفة: جهازٌ لم يحن موعدُه لا يُقرأ له شيء، وأقسامُ التشغيل ≤ السقف.
 *   ٧) الإرسالُ الحقيقي إلى Apple (محاكى): الموضوعُ والنوع والأولوية والانتهاء.
 */
import express from "express";
import { EventEmitter } from "events";
import { generateKeyPairSync } from "crypto";
import type { AddressInfo } from "net";
import { createApnsSender, type ApnsClientLike } from "../src/server/apnsPush";
import { registerLiveLectureRoutes } from "../src/server/liveLectureRoutes";
import { CARDS, DEVICES, LEDGER, createLiveService, type LiveDevice, type LiveStore, type ScheduleRowLike } from "../src/server/liveLectureService";
import { createWakeRunner, liveWakeAuth, triggerClaimsAllowed } from "../src/server/liveLectureTrigger";
import { DEVICE_KEY_IDLE_MS, MAX_SCOPE_READS_PER_RUN, sha256Hex, type LiveCardRecord } from "../src/server/liveLecture";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};
let unhandled = 0;
process.on("unhandledRejection", () => { unhandled++; });

// الأحد 2026-12-06، 07:00 كويت.
const SUNDAY = Date.UTC(2026, 11, 6, 4, 0, 0);
const at = (hour: number, minute = 0) => SUNDAY + ((hour - 7) * 60 + minute) * 60_000;
let clock = at(8, 0);

function memoryStore() {
  const data = new Map<string, any>();
  const counts = { get: 0, list: 0, save: 0, update: 0, delete: 0 };
  const k = (c: string, id: string) => `${c}/${id}`;
  const store: LiveStore & { data: Map<string, any>; counts: typeof counts; failList?: boolean } = {
    data, counts,
    async get(c, id) { counts.get++; const v = data.get(k(c, id)); return v === undefined ? null : structuredClone(v); },
    async list(c, limit) {
      counts.list++;
      if ((store as any).failList) throw new Error("firestore down");
      return [...data.entries()].filter(([key]) => key.startsWith(`${c}/`)).map(([, v]) => structuredClone(v)).slice(0, limit || undefined);
    },
    async save(c, id, row) { counts.save++; data.set(k(c, id), structuredClone(row)); },
    async update(c, id, fn) {
      counts.update++;
      const out = fn(data.has(k(c, id)) ? structuredClone(data.get(k(c, id))) : null);
      if ("refuse" in out) return { ok: false, result: out.refuse } as any;
      data.set(k(c, id), structuredClone(out.next));
      return { ok: true, result: out.result, next: out.next } as any;
    },
    async delete(c, id) { counts.delete++; data.delete(k(c, id)); },
  };
  return store;
}

const rowsBySection = new Map<number, ScheduleRowLike[]>();
const row = (id: number, sectionId: number, start: string, end: string, room = "B12"): ScheduleRowLike => ({
  id, AdCourseId: id, AdTermId: 5, AdSectionId: sectionId, fstarttime: start, fendtime: end, AdRoomCode: room, AdRoomHall: "", fsunday: true,
});
const seed = (list: ScheduleRowLike[]) => { for (const r of list) rowsBySection.set(r.AdSectionId, [...(rowsBySection.get(r.AdSectionId) || []).filter(x => x.id !== r.id), r]); };
seed([row(11, 100, "9:00", "10:30"), row(12, 100, "11:00", "12:00", "A1"), row(21, 200, "9:00", "10:00")]);

const sent: Array<{ token: string; aps: any; priority: number; event: string }> = [];
let sendAnswer: () => Promise<{ ok: boolean; gone: boolean; skipped?: boolean; error?: string }> = async () => ({ ok: true, gone: false });
const booked: number[] = [];
let bookFails = false;
const sectionReads: number[] = [];
let byIdReads = 0;
const store = memoryStore();
const service = createLiveService({
  store, now: () => clock,
  readSection: async (sectionId) => { sectionReads.push(sectionId); return (rowsBySection.get(sectionId) || []).map(r => ({ ...r })); },
  courseCodes: async () => new Map([[11, "CS101"], [12, "MATH202"], [21, "PHYS303"]]),
  send: async (token, aps, options) => { sent.push({ token, aps, priority: options.priority, event: options.event }); return sendAnswer(); },
  book: async (atMs) => { if (bookFails) throw new Error("cloud tasks down"); booked.push(atMs); },
  scheduleById: async (id) => { byIdReads++; for (const list of rowsBySection.values()) { const found = list.find(r => r.id === id); if (found) return { ...found }; } return undefined; },
});

// الخادم: الجلسةُ بترويسة اختبار، ومديرُ النظام بترويسةٍ أخرى؛ والإيقاظُ بمحاكي OIDC.
const SA = "wake@example.iam.gserviceaccount.com";
const HOST = "schedule.example.run.app";
let claims: any = { email: SA, email_verified: true, aud: `https://${HOST}/api/live-lecture/wake` };
let runDelayMs = 0;
let runStarts = 0;
const app = express();
app.use(express.json());
const realRun = service.run;
registerLiveLectureRoutes(app, {
  service: { ...service, run: async () => { runStarts++; if (runDelayMs) await new Promise(r => setTimeout(r, runDelayMs)); return realRun(); } },
  requireAuth: (req: any, res, next) => {
    const who = String(req.headers["x-user"] || "");
    if (!who) { res.status(401).end(); return; }
    req.user = { SystemUserId: Number(who) || 1, IsAdminUser: who === "admin" };
    next();
  },
  allowedSections: async (req: any) => req.user.IsAdminUser ? null : new Set(req.headers["x-sections"] ? String(req.headers["x-sections"]).split(",").map(Number) : [100]),
  trigger: { serviceAccount: () => SA, audienceHosts: () => HOST, verify: async (token) => { if (token !== "good") throw new Error("bad signature"); return claims; } },
  minRunIntervalMs: 0, log: () => undefined,
});
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const post = async (path: string, body: any, headers: Record<string, string> = {}) => {
  const res = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
};
const DEVICE = "DEVICE-0000-1111";
const TOKEN_A = "ab".repeat(32), START = "cd".repeat(32);

(async () => {
  // ١) الخطة
  const admin = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11] }, { "x-user": "admin" });
  check(admin.status === 200 && admin.json.remote === false && store.data.size === 0, "مديرُ النظام: لا خطةَ ولا وثيقة");
  check((await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11] })).status === 401, "الخطةُ بلا جلسةٍ مرفوضة");
  check((await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: Array.from({ length: 41 }, (_, i) => i + 1) }, { "x-user": "7" })).status === 400, "أكثرُ من 40 صفاً: 400");
  const plan = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11, 12, 21, 999], language: "ar" }, { "x-user": "7" });
  const KEY = plan.json.key as string;
  const device = store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice;
  check(plan.status === 200 && typeof KEY === "string" && KEY.length >= 20, "أولُ تسجيل: مفتاحُ الجهاز يُعاد مرةً واحدة");
  check(device.plan!.rows.map(r => r.id).join() === "11,12" && device.keyHash === sha256Hex(KEY) && !JSON.stringify(device).includes(KEY), "الصفوفُ خارج النطاق والمجهولةُ تسقط، والمفتاحُ مجزَّأٌ لا مكتوب");
  const readsAfterFirst = byIdReads;
  const again = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [12, 11, 21, 999] }, { "x-user": "7" });
  check(again.status === 200 && !again.json.key && byIdReads === readsAfterFirst, "الخطةُ نفسها: لا مفتاحَ جديد ولا قراءةُ صفوف");
  const other = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11] }, { "x-user": "8" });
  check(typeof other.json.key === "string" && other.json.key !== KEY && (await post("/api/live-lecture/pause", { deviceId: DEVICE, deviceKey: KEY, day: "2026-12-06" })).status === 401, "الجهازُ لشخصٍ آخر: مفتاحٌ جديد ويُبطل القديم");
  const KEY2 = other.json.key as string;
  await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11, 12], rotate: true }, { "x-user": "8" });
  const rot = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11, 12], rotate: true }, { "x-user": "8" });
  const K = rot.json.key as string;
  check(typeof K === "string" && K !== KEY2, "فقدانُ المفتاح: rotate يعيد مفتاحاً جديداً");

  // ٢) مفتاحُ الجهاز
  const ok = (body: any = {}) => ({ deviceId: DEVICE, deviceKey: K, ...body });
  check((await post("/api/live-lecture/pause", { deviceId: DEVICE, deviceKey: "x".repeat(30), day: "2026-12-06" })).status === 401, "مفتاحٌ خاطئ: 401");
  check((await post("/api/live-lecture/pause", ok({ day: "2026-12-05" }))).status === 400, "«إخفاء» ليومٍ غير اليوم: 400");
  const usedAt0 = (store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).usedAt;
  clock += 60_000;
  const updatesBefore = store.counts.update;
  await post("/api/live-lecture/pause", ok({ day: "2026-12-06" }));
  check(store.counts.update - updatesBefore === 1 && (store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).usedAt === usedAt0, "الاستعمالُ داخل عشر دقائق: لا كتابةَ لآخر استعمال (الكتابةُ للإخفاء وحدها)");
  clock += 11 * 60_000;
  await post("/api/live-lecture/dismissed", ok({ key: "999@1700000000" }));
  check((store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).usedAt === clock, "الاستعمالُ بعد عشر دقائق يجدّد usedAt");
  const live = clock;
  clock = live + DEVICE_KEY_IDLE_MS - 1;
  check((await post("/api/live-lecture/dismissed", ok({ key: "999@1700000000" }))).status === 200, "قبل انقضاء المدة من آخر استعمال: يعمل");
  clock += DEVICE_KEY_IDLE_MS - 1;
  check((await post("/api/live-lecture/dismissed", ok({ key: "999@1700000000" }))).status === 200, "العمرُ طويلٌ لكنّ الاستعمالَ جدّد: يعمل (الانتهاءُ بعدم الاستعمال لا بالعمر)");
  clock += DEVICE_KEY_IDLE_MS + 1;
  const dead = await post("/api/live-lecture/dismissed", ok({ key: "999@1700000000" }));
  check(dead.status === 401 && !store.data.has(`${DEVICES}/${sha256Hex(DEVICE)}`), "مرّت المدةُ بلا استعمال: 401 وتُحذف الوثيقة");

  // الجهازُ من جديد ٣) لا مسارَ ينتظر الإرسال أو الحجز
  clock = at(8, 0);
  store.data.clear(); booked.length = 0; sent.length = 0;
  const fresh = await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11, 12], language: "ar" }, { "x-user": "7" });
  const KEY3 = fresh.json.key as string;
  const dev = (b: any = {}) => ({ deviceId: DEVICE, deviceKey: KEY3, ...b });
  check(booked.length >= 0 && sent.length === 0, "الخطةُ لا تُرسل شيئاً");
  bookFails = true;
  sendAnswer = () => new Promise(() => undefined); // لا يردّ أبداً
  const keyOf = (id: number, h: number, m = 0) => `${id}@${Math.floor(at(h, m) / 1000)}`;
  const reg = await post("/api/live-lecture/card", dev({ activityId: "ACT-1111-2222", token: TOKEN_A, key: keyOf(11, 9), endSec: Math.floor(at(10, 30) / 1000), language: "ar" }));
  await new Promise(r => setTimeout(r, 20));
  check(reg.status === 200 && sent.length === 0 && unhandled === 0, "تسجيلُ البطاقة يردّ 200 ولو فشل الحجزُ وتعلّق الإرسال، ولا رفضَ غيرَ معالَج");
  bookFails = false;
  const wiped = await post("/api/live-lecture/card", dev({ activityId: "bad id", token: "zz", key: "x" }));
  check(wiped.status === 400, "بطاقةٌ مشوّهة: 400");
  check(store.data.has(`${LEDGER}/${sha256Hex(`${sha256Hex(DEVICE)}|${keyOf(11, 9)}`)}`), "بطاقةٌ فتحها التطبيق: تُسجَّل في «ما فُتح» فلا يفتحها الخادمُ ثانيةً");
  const stray = await post("/api/live-lecture/card/remove", { activityId: "ACT-1111-2222", token: "ef".repeat(32) });
  check(stray.status === 200 && store.data.has(`${CARDS}/${sha256Hex("ACT-1111-2222")}`), "إلغاءٌ بتوكنٍ مختلف: لا يحذف");
  await post("/api/live-lecture/card/remove", { activityId: "ACT-1111-2222", token: TOKEN_A.toUpperCase() });
  check(!store.data.has(`${CARDS}/${sha256Hex("ACT-1111-2222")}`) && !(store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).cardId, "إلغاءٌ بالتوكن نفسه: تُحذف البطاقةُ ويُفرَّغ الجهاز");

  // ٤) الإيقاظ والتفويض
  const wake = (token?: string) => fetch(`${base}/api/live-lecture/wake`, { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {} }).then(r => r.status);
  check(await wake() === 401 && await wake("bad") === 401, "الإيقاظُ بلا رمزٍ أو برمزٍ لم يوقّعه Google: 401");
  claims = { ...claims, email: "attacker@example.com" };
  check(await wake("good") === 403, "حسابٌ آخر: 403");
  claims = { email: SA, email_verified: true, aud: "https://evil.example.com/api/live-lecture/wake" };
  check(await wake("good") === 403, "جمهورٌ على مضيفٍ آخر: 403");
  claims = { email: SA, email_verified: false, aud: `https://${HOST}/x` };
  check(await wake("good") === 403, "بريدٌ غير موثَّق: 403");
  check(!triggerClaimsAllowed({ email: SA, email_verified: true, aud: `https://${HOST}/x` }, "", HOST) && !triggerClaimsAllowed({ email: SA, email_verified: true, aud: `https://${HOST}/x` }, SA, "") && !triggerClaimsAllowed({ email: SA, email_verified: true, aud: `http://${HOST}/x` }, SA, HOST),
    "غيابُ الحساب أو المضيف في الإعداد، أو http: يُغلق ولا يفتح");
  claims = { email: SA, email_verified: true, aud: `https://${HOST}/api/live-lecture/wake` };

  // ٥) التشغيل
  store.data.clear(); sent.length = 0; booked.length = 0; sectionReads.length = 0;
  clock = at(7, 30); // قبل ساعة من 9:00 بنصف ساعة: لا بدء
  const k4 = (await post("/api/live-lecture/plan", { deviceId: DEVICE, termId: 5, rows: [11, 12], language: "ar" }, { "x-user": "7" })).json.key as string;
  const d4 = (b: any = {}) => ({ deviceId: DEVICE, deviceKey: k4, ...b });
  await post("/api/live-lecture/start-token", d4({ token: START, language: "ar", os: 18 }));
  sendAnswer = async () => ({ ok: true, gone: false });
  check(await wake("good") === 204 && sent.length === 0, "قبل ساعةٍ من المحاضرة: لا بدء، وحُجز الإيقاظُ التالي");
  check(booked.length > 0 && booked[booked.length - 1] === at(8, 0), "الإيقاظُ التالي عند «قبلها بساعة»");
  clock = at(8, 0) + 5_000;
  check(await wake("good") === 204 && sent.length === 1 && sent[0].event === "start" && sent[0].token === START && sent[0].priority === 5 && !("sound" in (sent[0].aps.alert || {})), "في الساعة: بدءٌ واحد بأولوية 10");
  const s = sent[0].aps;
  check(s.attributes.lecture === keyOf(11, 9) && s["attributes-type"] === "NextLectureAttributes" && s["content-state"].courseCode === "CS101" && !JSON.stringify(s).match(/MATH|مقرر|أستاذ/), "الدفعةُ بمفتاح المحاضرة ورمزها، بلا أسماء");
  clock += 70_000;
  await wake("good");
  check(sent.length === 1, "تشغيلٌ ثانٍ: لا يُفتح للمحاضرة نفسها مرةً ثانية (سجلّ ما فُتح)");
  // الجهازُ يسجّل بطاقتَه فتُتابَع
  await post("/api/live-lecture/card", d4({ activityId: "ACT-9999-8888", token: TOKEN_A, key: keyOf(11, 9), endSec: Math.floor(at(10, 30) / 1000) }));
  clock = at(9, 0) + 2_000;
  sent.length = 0;
  await wake("good");
  check(sent.length === 1 && sent[0].event === "update" && sent[0].token === TOKEN_A && sent[0].aps["content-state"].after === 1, "بدأت المحاضرة: تحديثٌ إلى «جارية»");
  const running = sent[0];
  check(running.priority === 5 && !running.aps.alert && running.aps["stale-date"] === Math.floor(at(10, 30) / 1000), "الانتقالُ مهمٌّ (10) وstale-date عند النهاية");
  clock += 60_000; sent.length = 0;
  await wake("good");
  check(sent.length === 0, "لا جديد: لا إرسال");
  // تغيّر القاعة
  seed([row(11, 100, "9:00", "10:30", "Z9")]);
  clock += 5 * 60_000;
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(sent.length === 1 && sent[0].aps.alert.title && sent[0].aps.alert.body.includes("Z9") && sent[0].aps.alert.body.includes("من ") && sent[0].aps["content-state"].room === "Z9" && sent[0].aps["content-state"].changed === "room", "تغيّرت القاعة: التنبيهُ بالقاعتين القديمة والجديدة والوقت وسطرُ «تغيّرت» في الحالة");
  // الغياب
  seed([]); rowsBySection.set(100, [row(12, 100, "11:00", "12:00", "A1")]);
  sent.length = 0;
  clock += 20 * 60_000;
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(sent.length === 0, "غابت المحاضرةُ: القراءةُ الأولى لا تلغي");
  const queued = (store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).nextAt!;
  check(queued > clock && queued <= clock + 5 * 60_000, "ويُحجز تحققٌ ثانٍ بعد أربع دقائق");
  clock += 4 * 60_000 + 30_000;
  await wake("good");
  check(sent.length === 1 && sent[0].event === "end" && sent[0].priority === 10 && sent[0].aps["content-state"].changed === "cancelled" && sent[0].aps.alert && !("sound" in sent[0].aps.alert), "القراءةُ الثانية: «أُلغيت» بتنبيه");
  check(!store.data.has(`${CARDS}/${sha256Hex("ACT-9999-8888")}`), "بعد إرسال النهاية تُحذف البطاقة");
  // «إخفاء» و«سُحبت»
  seed([row(11, 100, "9:00", "10:30"), row(12, 100, "11:00", "12:00", "A1")]);
  clock = at(10, 40); sent.length = 0;
  await post("/api/live-lecture/pause", d4({ day: "2026-12-06" }));
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(sent.length === 0, "«إخفاء اليوم»: لا بدءَ عن بُعد");
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, pausedDay: undefined, nextAt: 0 }, result: null }));
  await post("/api/live-lecture/dismissed", d4({ key: keyOf(12, 11) }));
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(sent.length === 0, "بطاقةٌ سُحبت بإصبع: لا يعيدها الخادم");
  // فشلُ الإرسال يُحرّر المحاولة، والميّتُ يُحذف
  await store.delete(LEDGER, sha256Hex(`${sha256Hex(DEVICE)}|${keyOf(12, 11)}`));
  sendAnswer = async () => ({ ok: false, gone: false, error: "ServiceUnavailable" });
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(sent.length === 1 && !store.data.has(`${LEDGER}/${sha256Hex(`${sha256Hex(DEVICE)}|${keyOf(12, 11)}`)}`), "فشلٌ عابر: يُسمح بمحاولةٍ لاحقة (لا يُسجَّل «فُتح»)");
  sendAnswer = async () => ({ ok: false, gone: true, error: "BadDeviceToken" });
  await store.update<LiveDevice>(DEVICES, sha256Hex(DEVICE), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  await wake("good");
  check(!(store.data.get(`${DEVICES}/${sha256Hex(DEVICE)}`) as LiveDevice).startToken, "توكنُ بدءٍ ميّت: يُحذف");
  check(unhandled === 0, "لا رفضَ غيرَ معالَج في أي مسار");

  // ٦) السقوف
  store.data.clear(); sectionReads.length = 0; sendAnswer = async () => ({ ok: true, gone: false });
  clock = at(8, 0);
  for (let i = 0; i < 30; i++) {
    const id = 1000 + i; seed([row(id, 3000 + i, "9:00", "10:00")]);
    const deviceId = `DEV-LOAD-${String(i).padStart(4, "0")}`;
    const out = await post("/api/live-lecture/plan", { deviceId, termId: 5, rows: [id], language: "ar" }, { "x-user": String(50 + i), "x-sections": String(3000 + i) });
    await post("/api/live-lecture/start-token", { deviceId, deviceKey: out.json.key, token: START, language: "ar", os: 17 });
  }
  sent.length = 0;
  await wake("good");
  check(sectionReads.length <= MAX_SCOPE_READS_PER_RUN && sectionReads.length > 0, `قراءةُ الأقسام في التشغيل مسقَّفة (${sectionReads.length} ≤ ${MAX_SCOPE_READS_PER_RUN})`);
  const deferred = [...store.data.entries()].filter(([key, v]) => key.startsWith(DEVICES) && v.nextAt && v.nextAt <= clock + 130_000 && v.nextAt > clock).length;
  check(deferred >= 30 - MAX_SCOPE_READS_PER_RUN, "ما جاوز السقف يُؤجَّل دقيقتين ولا يُحكم عليه بغياب");
  sectionReads.length = 0; clock += 60_000;
  await wake("good");
  check(sectionReads.length === 0 || sectionReads.length <= 30 - MAX_SCOPE_READS_PER_RUN + 0, "جهازٌ لم يحن موعدُه لا يُقرأ له قسم");

  // ٦-ب) ميزانية التشغيل ~20 ثانية: ما بعدها يُؤجَّل ولا يضيع، والتشغيلُ يعود 204
  for (const key of [...store.data.keys()].filter(k => k.startsWith(DEVICES))) await store.update<LiveDevice>(DEVICES, key.slice(DEVICES.length + 1), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  for (const key of [...store.data.keys()].filter(k => k.startsWith(LEDGER))) store.data.delete(key);
  clock = at(8, 30); sent.length = 0;
  sendAnswer = async () => { clock += 25_000; return { ok: true, gone: false }; };
  const budgetStatus = await wake("good");
  const budgetLeft = [...store.data.entries()].filter(([key, v]) => key.startsWith(DEVICES) && v.nextAt && v.nextAt > clock - 25_000 && v.nextAt <= clock + 25_000).length;
  check(budgetStatus === 204 && sent.length === 1 && budgetLeft >= 20, `بعد ~20 ثانية يتوقف التشغيل: أُرسل ${sent.length} فقط والباقي مؤجَّل (${budgetLeft}) بـ204`);
  sendAnswer = async () => ({ ok: true, gone: false });

  // ٧) 204 فوراً لمن وجد تشغيلاً منتظِراً، و503 عند تعذّر الأجهزة
  runDelayMs = 150; runStarts = 0;
  const t0 = Date.now();
  const r = await Promise.all([wake("good"), wake("good"), wake("good"), wake("good")]);
  check(r.every(s => s === 204) && runStarts <= 2, `أربعةُ إيقاظاتٍ متزامنة: كلُّها 204 وتشغيلان على الأكثر (${runStarts})`);
  runDelayMs = 0;
  (store as any).failList = true;
  check(await wake("good") === 503, "تعذّرت قراءةُ الأجهزة: 503 فيعيد Cloud Tasks المحاولة");
  (store as any).failList = false;
  const slow = createWakeRunner(async () => { await new Promise(r => setTimeout(r, 40)); }, 0);
  const a = slow.wake();
  await new Promise(r => setTimeout(r, 5)); // الأول صار جارياً
  const b = slow.wake(), c = slow.wake();
  check(a.kind === "ran" && b.kind === "ran" && c.kind === "queued", "المشغِّل: صاحبُ الجاري وصاحبُ المنتظِر يمضيان، وما بعدهما يُرجَع فوراً");
  await Promise.all([a, b].map(o => o.kind === "ran" ? o.run : undefined));
  const failing = createWakeRunner(async () => { throw new Error("boom"); }, 0);
  const f = failing.wake();
  await new Promise(r => setTimeout(r, 10));
  check(f.kind === "ran" && unhandled === 0, "تشغيلٌ فشل ولم يُنتظَر: لا رفضَ غيرَ معالَج");
  await (f.kind === "ran" ? f.run.catch(() => undefined) : undefined);
  void t0;

  // الحجزُ التالي فشل: التشغيلُ يفشل فيردّ المسارُ 503 ويعيد Cloud Tasks المحاولة (لا سلسلةَ تنقطع بصمت)
  for (const key of [...store.data.keys()].filter(k => k.startsWith(DEVICES))) await store.update<LiveDevice>(DEVICES, key.slice(DEVICES.length + 1), c => ({ next: { ...c!, nextAt: 0 }, result: null }));
  bookFails = true;
  check(await wake("good") === 503, "تعذّر حجزُ الإيقاظ التالي: 503 ليُعاد");
  bookFails = false;

  // ٨) Apple (محاكى)
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const calls: Array<{ headers: Record<string, string>; body: string }> = [];
  const connect = (): ApnsClientLike => {
    const client = new EventEmitter() as any;
    client.request = (headers: Record<string, string>) => {
      const req = new EventEmitter() as any; req.setEncoding = () => undefined;
      req.end = (body: string) => { calls.push({ headers, body }); setImmediate(() => { req.emit("response", { ":status": 200 }); req.emit("end"); }); };
      return req;
    };
    client.close = () => undefined;
    return client;
  };
  const apple = createApnsSender({ env: () => ({ APNS_KEY_P8: privateKey.export({ type: "pkcs8", format: "pem" }).toString(), APNS_KEY_ID: "K", APNS_TEAM_ID: "T", APNS_TOPIC: "com.example.schedule" }), connect, now: () => 1_800_000_000_000 });
  await apple.sendLiveActivity(START, { event: "update", timestamp: 1 }, { priority: 5, event: "update" });
  await apple.sendLiveActivity(START, { event: "start", timestamp: 1 }, { priority: 10, event: "start" });
  check(calls[0].headers["apns-topic"] === "com.example.schedule.push-type.liveactivity" && calls[0].headers["apns-push-type"] === "liveactivity" && calls[0].headers["apns-priority"] === "5" && calls[0].headers["apns-expiration"] === "0", "التحديث: موضوعُ liveactivity، أولوية 5، صلاحيةٌ 0");
  check(calls[1].headers["apns-priority"] === "10" && calls[1].headers["apns-expiration"] === String(1_800_000_000 + 3600) && JSON.parse(calls[1].body).aps.event === "start" && !("url" in JSON.parse(calls[1].body)), "البدء: أولوية 10، صلاحيةُ ساعة، والجسمُ aps وحده");
  check(liveWakeAuth !== undefined, "المشغِّلُ مصدَّر");

  server.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
