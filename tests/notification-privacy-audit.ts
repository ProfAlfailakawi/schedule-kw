/**
 * ── خصوصيةُ التنبيهات على شاشة القفل ─────────────────────────────────────────
 *
 * كلُّ تنبيهٍ عاديّ (غير Live Activity) يخرج من schedule-kw يحمل كلماتٍ وأعداداً فقط. نُدخل في كل بانٍ
 * اسمَ مقرر، واسمَ قسم، واسمَ مستخدم، وبريداً، وهاتفاً، ونصّاً حرّاً، ونؤكّد غيابَها من حمولة APNs
 * (aps.alert) ومن جسم Web Push المفكوك، وأن الرابط والوسم (thread-id) كما كانا.
 */
import { createECDH, randomBytes } from "crypto";
import { apnsPayload } from "../src/server/apnsPush";
import { b64u, decryptPushPayload, encryptPushPayload, type PushMessage } from "../src/server/webPush";
import {
  adminRepliesMessage, adminRequestsMessage, cardReminderMessage, cardTestMessage, proposalCommittedMessage, proposalSentMessage,
  sectionRequestMessage, taWindowMessage, teacherDigestDetail, teacherDigestMessage, teacherEventFor, adminTestMessage, type SectionRequestPushKind,
} from "../src/server/pushMessages";
import { briefMessage } from "../src/server/morningBriefPush";
import { pushHooks } from "../src/server/pushRoutes";
import { accountDeletionDeps } from "../src/server/accountDeletionWiring";
import { staffRecoveryDeps } from "../src/server/staffRecoveryWiring";

let passed = 0, failed = 0;
const check = (ok: unknown, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};

/* مدخلاتٌ حسّاسة يجب ألّا تظهر في أي تنبيه. */
const SECRETS = ["مبادئ المحاسبة السرية", "قسم التكنولوجيا الخاص", "أحمد الاختباري", "ahmad.secret@example.edu", "+96555512345", "٩٩٩٠٠١١", "ملاحظة حرة من المستخدم", "تقريري الخاص بالقاعات"];

/* النصُّ كما يراه القفل: APNs وWeb Push بعد فكّ التشفير. */
function lockScreenTexts(message: PushMessage): string[] {
  const apns = JSON.parse(apnsPayload(message));
  const receiver = createECDH("prime256v1"); receiver.generateKeys();
  const auth = randomBytes(16);
  const sealed = encryptPushPayload(JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.tag }), { p256dh: b64u(receiver.getPublicKey()), auth: b64u(auth) });
  const web = JSON.parse(decryptPushPayload(sealed, b64u(receiver.getPrivateKey()), b64u(auth)).toString("utf8"));
  return [`${apns.aps.alert.title} ${apns.aps.alert.body || ""}`, `${web.title} ${web.body || ""}`];
}
const clean = (label: string, message: PushMessage | null) => {
  if (!message) { check(false, `${label}: لا رسالة`); return; }
  const texts = lockScreenTexts(message);
  const leaked = SECRETS.filter(secret => texts.some(text => text.includes(secret)));
  check(leaked.length === 0 && !/@|\+\d{6,}|\d{7,}/.test(texts.join(" ")), `${label}: لا اسمَ ولا بريدَ ولا هاتفَ ولا نصَّ مستخدم على القفل (${texts[0]})`);
};

const request: any = {
  id: "req-priv", AdCollegeId: 1, AdSectionId: 2, AdTermId: 3, AdInstructorId: 9, linkId: "card-token-privprivpriv00", status: "in-review", timeline: [], createdAt: "", updatedAt: "",
  items: [
    { itemId: "a", rowId: 1, action: "change", before: { courseId: 5, courseName: SECRETS[0], days: "ح", time: "08:00" }, after: { courseId: 5, courseName: SECRETS[0] },
      slots: [{ day: "fsunday", start: "10:00", end: "11:15" }], decision: { state: "fixed", decidedAt: "2026-10-29T08:00:00Z", note: SECRETS[6] } },
    { itemId: "b", rowId: 2, action: "change", before: { courseId: 6, courseName: SECRETS[0] }, after: { courseId: 6, courseName: SECRETS[0] }, slots: [],
      decision: { state: "rejected", note: SECRETS[6], alternatives: [{ day: "fmonday", days: ["fmonday"], start: "11:00", end: "12:15" }], decidedAt: "2026-10-29T08:01:00Z" } },
    { itemId: "c", rowId: 3, action: "change", before: { courseId: 7, courseName: SECRETS[0] }, after: { courseId: 7, courseName: SECRETS[0] },
      decision: { state: "rejected", note: SECRETS[6], decidedAt: "2026-10-29T08:02:00Z" },
      thread: [{ from: "department", at: "2026-10-29T08:03:00Z", text: SECRETS[6], slots: [{ day: "fthursday", start: "12:00", end: "13:15" }] }] },
  ],
};
const fixed = teacherEventFor(request, 0)!, alt = teacherEventFor(request, 1)!, rej = teacherEventFor(request, 2)!, reply = teacherEventFor(request, 2, "reply")!;

/* ١) الأستاذ */
const tok = request.linkId;
const cases: Array<[string, PushMessage]> = [
  ["أستاذ: ثُبّت", teacherDigestMessage([fixed], tok)], ["أستاذ: بديل", teacherDigestMessage([alt], tok)], ["أستاذ: تعذّر", teacherDigestMessage([rej], tok)],
  ["أستاذ: ردّ", teacherDigestMessage([reply], tok)], ["أستاذ: ثلاثة", teacherDigestMessage([fixed, fixed, fixed], tok)], ["أستاذ: مختلط", teacherDigestMessage([fixed, alt, rej, reply], tok)],
  ["أستاذ: مقترح", proposalSentMessage(tok, "p-1", false)], ["أستاذ: مقترح معدّل", proposalSentMessage(tok, "p-1", true)], ["أستاذ: مقترح ثُبّت", proposalCommittedMessage(tok)],
  ["أستاذ: تدريب", taWindowMessage(tok, "2026-11-05T17:00:00Z")], ["أستاذ: تذكير", cardReminderMessage(tok, "2026-11-05T17:00:00Z")], ["أستاذ: تجربة", cardTestMessage(tok)],
  /* القسم: ما يُمرَّر اسمُ القسم صراحةً ويجب ألّا يخرج */
  ["قسم: طلبات", adminRequestsMessage(3, SECRETS[1])], ["قسم: طلب", adminRequestsMessage(1, SECRETS[1])], ["قسم: ردود", adminRepliesMessage(2, SECRETS[1])], ["قسم: وافق", adminRepliesMessage(1, SECRETS[1], true)], ["قسم: تجربة", adminTestMessage()],
];
for (const kind of ["sent", "approved-advising", "approved-registration", "registered", "declined"] as SectionRequestPushKind[])
  cases.push([`شعبة: ${kind}`, sectionRequestMessage(kind, { id: "1:abc", courseName: SECRETS[0], approved: 80, listed: 100, registered: 5, count: 100, period: SECRETS[6] })]);
cases.push(["موجز الصباح", briefMessage([{ place: SECRETS[1], blockers: 2, daysLeft: 3 }, { place: SECRETS[1], blockers: 0, daysLeft: 0 }], undefined, [SECRETS[7], SECRETS[7]])!]);
for (const [label, message] of cases) clean(label, message);

/* ٢) الرابط والوسم لم يتغيّرا */
check(teacherDigestMessage([fixed], tok).url === `/r/${tok}` && teacherDigestMessage([fixed], tok).tag === "card-decisions", "مسارُ الكرت ووسمُه كما كانا");
check(JSON.stringify([teacherDigestMessage([fixed, alt], tok)].map(m => [m.url, m.tag])) === JSON.stringify([teacherDigestDetail([fixed, alt], tok)].map(m => [m.url, m.tag])), "المرسَل والمفصَّل متطابقان في الرابط والوسم");
check(adminRequestsMessage(3, SECRETS[1]).tag === "inbox-requests" && adminRequestsMessage(3).url === "/FSchedule/InstructorRequests" && adminRepliesMessage(2).tag === "inbox-replies", "وسمُ القسم ورابطُه كما كانا");
check(sectionRequestMessage("sent", { id: "1:abc", courseName: "x" }).tag === "section-request-1:abc" && sectionRequestMessage("sent", { id: "1:abc", courseName: "x" }).url === "/FSchedule/StudentRegistration", "وسمُ طلب الشعبة (thread-id) ورابطُه كما كانا");
check(JSON.parse(apnsPayload(sectionRequestMessage("sent", { id: "9", courseName: "x" }))).aps["thread-id"] === "section-request-9", "thread-id في APNs من الوسم نفسه");

/* ٣) الأعدادُ باقية */
check(adminRequestsMessage(3).title === "📥 3 طلبات جديدة — جاهزة للتثبيت" && teacherDigestMessage([fixed, fixed, fixed], tok).title === "✅ ثُبّت 3 مواعيد", "الأعدادُ في العناوين باقية");
check(sectionRequestMessage("sent", { id: "1", courseName: "x", count: 100 }).body === "100 طالب" && teacherDigestMessage([fixed, alt, rej, reply], tok).body === "✅ 1 · 🔁 1 · ❌ 1 · 💬 1", "وأعدادُ الأجسام");

/* ٤) المنع من التكرار يُحسب من التفصيل الأصلي: قراران مختلفان لا يتطابق نصُّهما المفصَّل */
const second = { ...fixed, course: "مقرر آخر" };
check(teacherDigestMessage([fixed], tok).body === teacherDigestMessage([second], tok).body && teacherDigestDetail([fixed], tok).body !== teacherDigestDetail([second], tok).body, "النصُّ المرسَل واحد والمفصَّل مختلف (مفتاح منع التكرار يقرأ المفصَّل)");

/* ٥) المسؤول: حذف الحساب واستعادة كلمة السر (الغلافان الحقيقيان، والخطّافُ يلتقط ما سيُرسل) */
{
  const captured: PushMessage[] = [];
  const original = pushHooks.toAccounts;
  (pushHooks as any).toAccounts = async (_pick: unknown, message: PushMessage) => { captured.push(message); };
  try {
    await accountDeletionDeps().notifyAdmins({ id: "d1", userId: 7, name: SECRETS[2], role: "رئيس قسم", dueBy: "2026-12-30T00:00:00Z", requestedAt: "2026-12-12T00:00:00Z" } as any);
    await staffRecoveryDeps().notifyAdmins({ id: "e1", userId: 7, name: SECRETS[2], role: "رئيس قسم", at: "2026-12-12T00:00:00Z" } as any);
  } finally { (pushHooks as any).toAccounts = original; }
  check(captured.length === 2, "الغلافان أرسلا تنبيهَين");
  for (const [i, message] of captured.entries()) {
    clean(i === 0 ? "مدير النظام: طلب حذف حساب" : "مدير النظام: استعادة كلمة سر", message);
    check(!/رئيس قسم|2026|أحمد/.test(`${message.title} ${message.body}`), "ولا دورَ ولا تاريخَ");
  }
  check(captured[0].tag === "account-deletion:7" && captured[1].tag === "staff-recovery:7", "وسما الحدثين كما كانا");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
