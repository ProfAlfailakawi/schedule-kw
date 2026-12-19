/**
 * ── حدودُ التنبيهات على شاشة القفل (حارسُ المحظور) ───────────────────────────
 *
 * منذ ١٩ ديسمبر تُذكر في التنبيه التفاصيلُ المعتمدة (المقرر والوقت للأستاذ، والقسم وآخرُ أستاذٍ للقسم، والمقرر والعددُ
 * والفترة لطلب الشعبة، وأسماءُ الإداريين لمدير النظام). يبقى المحظورُ: بريدٌ وهاتفٌ ورقمٌ مدنيّ ونصٌّ حرّ كتبه
 * القسمُ أو المستخدم واسمُ تقريرٍ مراقَب، ولا اسمَ قسمٍ ولا مستخدمٍ في بطاقات الأستاذ، ولا قاعةَ للأستاذ أبداً،
 * ونؤكّد أن الرابط والوسم (thread-id) كما كانا، وأن التفصيلَ يظهر فعلاً.
 */
import { createECDH, randomBytes } from "crypto";
import { apnsPayload } from "../src/server/apnsPush";
import { b64u, decryptPushPayload, encryptPushPayload, type PushMessage } from "../src/server/webPush";
import {
  adminRepliesMessage, adminRequestsMessage, cardReminderMessage, cardTestMessage, proposalCommittedMessage, proposalSentMessage,
  sectionRequestMessage, taWindowMessage, teacherDigestDetail, GENERIC_BODY, messageMentionsRoom, roomTokensOf, teacherDigestMessage, teacherEventFor, adminTestMessage, type SectionRequestPushKind,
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
/* ما لا يخرج أبداً في أيّ تنبيه: بريدٌ وهاتفٌ ورقمٌ مدنيّ ونصٌّ حرّ واسمُ تقرير. */
const NEVER = [SECRETS[3], SECRETS[4], SECRETS[5], SECRETS[6], SECRETS[7], "طالب الاختبار الأول", "1234567890"];
/* ما لا يصل الأستاذَ: اسمُ القسم واسمُ مستخدمٍ آخر. */
const NOT_FOR_TEACHER = [SECRETS[1], SECRETS[2], "A1-قاعة-سرية"];

/* النصُّ كما يراه القفل: APNs وWeb Push بعد فكّ التشفير. */
function lockScreenTexts(message: PushMessage): string[] {
  const apns = JSON.parse(apnsPayload(message));
  const receiver = createECDH("prime256v1"); receiver.generateKeys();
  const auth = randomBytes(16);
  const sealed = encryptPushPayload(JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.tag }), { p256dh: b64u(receiver.getPublicKey()), auth: b64u(auth) });
  const web = JSON.parse(decryptPushPayload(sealed, b64u(receiver.getPrivateKey()), b64u(auth)).toString("utf8"));
  return [`${apns.aps.alert.title} ${apns.aps.alert.body || ""}`, `${web.title} ${web.body || ""}`];
}
const clean = (label: string, message: PushMessage | null, extra: string[] = []) => {
  if (!message) { check(false, `${label}: لا رسالة`); return; }
  const texts = lockScreenTexts(message);
  const leaked = [...NEVER, ...extra].filter(secret => texts.some(text => text.includes(secret)));
  check(leaked.length === 0 && !/@|\+\d{6,}|\d{7,}/.test(texts.join(" ")), `${label}: لا بريدَ ولا هاتفَ ولا رقماً مدنياً ولا نصَّ مستخدمٍ حرّاً على القفل (${texts[0]})`);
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
const teacherCases: Array<[string, PushMessage]> = [
  ["أستاذ: ثُبّت", teacherDigestMessage([fixed], tok)], ["أستاذ: بديل", teacherDigestMessage([alt], tok)], ["أستاذ: تعذّر", teacherDigestMessage([rej], tok)],
  ["أستاذ: ردّ", teacherDigestMessage([reply], tok)], ["أستاذ: ثلاثة", teacherDigestMessage([fixed, fixed, fixed], tok)], ["أستاذ: مختلط", teacherDigestMessage([fixed, alt, rej, reply], tok)],
  ["أستاذ: مقترح", proposalSentMessage(tok, "p-1", false)], ["أستاذ: مقترح معدّل", proposalSentMessage(tok, "p-1", true)], ["أستاذ: مقترح ثُبّت", proposalCommittedMessage(tok)],
  ["أستاذ: تدريب", taWindowMessage(tok, "2026-11-05T17:00:00Z")], ["أستاذ: تذكير", cardReminderMessage(tok, "2026-11-05T17:00:00Z")], ["أستاذ: تجربة", cardTestMessage(tok)],
];
for (const [label, message] of teacherCases) clean(label, message, NOT_FOR_TEACHER);
/* القسم والشعبة والموجز: تفصيلٌ معتمد، والمحظورُ غائب. */
const staffCases: Array<[string, PushMessage]> = [
  ["قسم: طلبات", adminRequestsMessage(3, SECRETS[1], undefined, SECRETS[2])], ["قسم: طلب", adminRequestsMessage(1, SECRETS[1])], ["قسم: ردود", adminRepliesMessage(2, SECRETS[1])],
  ["قسم: وافق", adminRepliesMessage(1, SECRETS[1], true, undefined, { instructor: SECRETS[2], course: SECRETS[0], days: ["fsunday"], start: "10:00" })], ["قسم: تجربة", adminTestMessage()],
];
for (const kind of ["sent", "approved-advising", "approved-registration", "registered", "declined"] as SectionRequestPushKind[])
  staffCases.push([`شعبة: ${kind}`, sectionRequestMessage(kind, { id: "1:abc", courseName: SECRETS[0], approved: 80, listed: 100, registered: 5, count: 100, period: "مسائية" })]);
staffCases.push(["موجز الصباح", briefMessage([{ place: SECRETS[1], blockers: 2, daysLeft: 3 }, { place: SECRETS[1], blockers: 0, daysLeft: 0 }], undefined, [SECRETS[7], SECRETS[7]])!]);
for (const [label, message] of staffCases) clean(label, message);

/* ٢) الرابط والوسم لم يتغيّرا */
check(teacherDigestMessage([fixed], tok).url === `/r/${tok}` && teacherDigestMessage([fixed], tok).tag === "card-decisions", "مسارُ الكرت ووسمُه كما كانا");
check(JSON.stringify([teacherDigestMessage([fixed, alt], tok)].map(m => [m.url, m.tag])) === JSON.stringify([teacherDigestDetail([fixed, alt], tok)].map(m => [m.url, m.tag])), "المرسَل والمفصَّل متطابقان في الرابط والوسم");
check(adminRequestsMessage(3, SECRETS[1]).tag === "inbox-requests" && adminRequestsMessage(3).url === "/FSchedule/InstructorRequests" && adminRepliesMessage(2).tag === "inbox-replies", "وسمُ القسم ورابطُه كما كانا");
check(sectionRequestMessage("sent", { id: "1:abc", courseName: "x" }).tag === "section-request-1:abc" && sectionRequestMessage("sent", { id: "1:abc", courseName: "x" }).url === "/FSchedule/StudentRegistration", "وسمُ طلب الشعبة (thread-id) ورابطُه كما كانا");
check(JSON.parse(apnsPayload(sectionRequestMessage("sent", { id: "9", courseName: "x" }))).aps["thread-id"] === "section-request-9", "thread-id في APNs من الوسم نفسه");

/* ٣) العناوينُ والأعدادُ باقية */
check(adminRequestsMessage(3).title === "📥 3 طلبات جديدة — جاهزة للتثبيت" && teacherDigestMessage([fixed, fixed, fixed], tok).title === "✅ ثُبّت 3 مواعيد", "الأعدادُ في العناوين باقية");
check(teacherDigestMessage([fixed, alt, rej, reply], tok).body === "✅ 1 · 🔁 1 · ❌ 1 · 💬 1", "وحصيلةُ الأنواع المختلطة");

/* ٤) التفصيلُ يظهر فعلاً (الأستاذ: مقرر ووقت، بلا قاعة ولا قسم) */
const teacherFixed = teacherDigestMessage([fixed], tok);
check(teacherFixed.body === `${SECRETS[0]} · الأحد 10:00` && teacherFixed.body === teacherDigestDetail([fixed], tok).body, "الأستاذ: «المقرر · الأحد 10:00» بدل النص العام");
check(teacherDigestMessage([alt], tok).body === `${SECRETS[0]} · الاثنين 11:00` && teacherDigestMessage([reply], tok).body === `${SECRETS[0]} · يقترح الخميس 12:00`, "الأستاذ: البديلُ والردُّ بمقرّرهما ووقتهما");
check(teacherDigestMessage([rej], tok).body === SECRETS[0], "الأستاذ: «تعذّر» بمقرّره، بلا نصّ ملاحظة القسم");
check(teacherDigestMessage([fixed, fixed, fixed], tok).body === `${SECRETS[0]} · الأحد 10:00 · +2`, "الأستاذ: دفعةٌ من نوعٍ واحد بأولها و«+٢»");
check(adminRequestsMessage(3, "قسم الرياضيات", undefined, "د. فلان").body === "قسم الرياضيات · آخرها د. فلان" && adminRequestsMessage(3).body === GENERIC_BODY, "القسم: «القسم · آخرها الأستاذ» وإلا النصُّ العامّ");
const agreed = adminRepliesMessage(1, "قسم الرياضيات", true, undefined, { instructor: "د. فلان", course: "تفاضل", days: ["fsunday"], start: "10:00" });
check(agreed.title === "🤝 د. فلان وافق على مقترحك — جاهز للتثبيت" && agreed.body === "تفاضل · الأحد 10:00 · قسم الرياضيات", "القسم: وافق الأستاذُ بمقرّره ووقته");
check(adminRepliesMessage(1, "", true).title === "🤝 أستاذ وافق على مقترحك — جاهز للتثبيت" && adminRepliesMessage(1, "", true).body === GENERIC_BODY, "القسم: بلا بياناتٍ يعود النصُّ العامّ");
const sent = sectionRequestMessage("sent", { id: "1:abc", courseName: "مقدمة في التربية", count: 100, period: "مسائية" });
check(sent.body === "مقدمة في التربية · 100 طالب · مسائية", "طلب الشعبة: المقرر والعددُ والفترة");
check(!/طالب الاختبار|\d{10}/.test(JSON.stringify([sent, ...["approved-advising", "approved-registration", "registered", "declined"].map(k => sectionRequestMessage(k as SectionRequestPushKind, { id: "1", courseName: "x", approved: 3, listed: 4, registered: 1 }))])), "طلب الشعبة: لا اسمَ طالبٍ ولا رقماً مدنياً أبداً");
check(briefMessage([{ place: "قسم الرياضيات", blockers: 2, daysLeft: 3 }])!.body === "قسم الرياضيات · مانعان · 3 أيام", "الموجز: اسمُ القسم وأعدادُه");

/* ٥) الحارسُ باقٍ: القاعةُ لا تصل الأستاذ */
{
  const roomy: any = { ...request, items: [{ ...request.items[0], before: { ...request.items[0].before, room: "A1-قاعة-سرية" }, reservedRoom: { label: "A1-قاعة-سرية" } }] };
  const event = teacherEventFor(roomy, 0)!;
  const message = teacherDigestMessage([event], tok);
  check(!lockScreenTexts(message).join(" ").includes("A1-قاعة-سرية") && !messageMentionsRoom(message, roomTokensOf(roomy.items[0])), "الأستاذ: لا قاعةَ ولا رمزَها في التنبيه (الحارسُ باقٍ)");
  const dirty: PushMessage = { ...message, body: `${message.body} · A1-قاعة-سرية` };
  check(messageMentionsRoom(dirty, roomTokensOf(roomy.items[0])), "الحارسُ يمسك نصّاً فيه قاعة");
}

/* ٦) المسؤول: حذف الحساب واستعادة كلمة السر (الغلافان الحقيقيان، والخطّافُ يلتقط ما سيُرسل) */
{
  const captured: PushMessage[] = [];
  const original = pushHooks.toAccounts;
  (pushHooks as any).toAccounts = async (_pick: unknown, message: PushMessage) => { captured.push(message); };
  try {
    await accountDeletionDeps().notifyAdmins({ id: "d1", userId: 7, name: SECRETS[2], role: "رئيس قسم", dueBy: "2026-12-30T00:00:00Z", requestedAt: "2026-12-12T00:00:00Z" } as any);
    await staffRecoveryDeps().notifyAdmins({ id: "e1", userId: 7, name: SECRETS[2], role: "رئيس قسم", at: "2026-12-12T00:00:00Z" } as any);
  } finally { (pushHooks as any).toAccounts = original; }
  check(captured.length === 2, "الغلافان أرسلا تنبيهَين");
  for (const [i, message] of captured.entries()) clean(i === 0 ? "مدير النظام: طلب حذف حساب" : "مدير النظام: استعادة كلمة سر", message);
  check(captured[0].title === "🗑 طلب حذف حساب" && captured[0].body === `${SECRETS[2]} · رئيس قسم`, "مدير النظام: «الاسم · الدور» لطلب الحذف");
  check(captured[1].title === "🔐 استُعيدت كلمة سر" && captured[1].body === `${SECRETS[2]} · رئيس قسم · 03:00` && !/كلمة السر الجديدة|\d{6,}/.test(captured[1].body), "مدير النظام: الاسمُ والدورُ والوقتُ لاستعادة كلمة السر، بلا رمز");
  check(captured[0].tag === "account-deletion:7" && captured[1].tag === "staff-recovery:7", "وسما الحدثين كما كانا");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
