/**
 * ── «حسابٌ واحد»: أسماءُ المزوّدَين ونتائجُ الربط والدخول، بالفصحى ───────────────
 *
 * يقرؤها الخادم (src/server/identityLinks.ts) والواجهة معاً، فلا تختلف رسالةٌ عن سببها.
 * النتيجةُ كلمةٌ قصيرة تعود في العنوان بعد الرجوع من أبل أو قوقل (‎?idp=…&provider=…‎)،
 * أو في ردّ الخادم، أو من ورقة التطبيق (error=…)؛ ولا تحمل شيئاً عن الحساب.
 */
export type IdentityProvider = "google" | "apple";
export const IDENTITY_PROVIDERS: IdentityProvider[] = ["apple", "google"];
export const PROVIDER_NAME: Record<IdentityProvider, string> = { apple: "أبل", google: "قوقل" };
export const isIdentityProvider = (value: unknown): value is IdentityProvider => value === "google" || value === "apple";

export type IdentityOutcome =
  | "signed-in" | "linked" | "unlinked" | "already-linked"
  | "not-linked" | "linked-elsewhere" | "provider-taken"
  | "inactive" | "locked" | "password-first" | "member"
  | "password-required" | "password-wrong" | "session-ended"
  | "cancelled" | "expired" | "failed" | "unavailable" | "demo" | "too-many" | "admin";

export const IDENTITY_OUTCOMES: IdentityOutcome[] = [
  "signed-in", "linked", "unlinked", "already-linked", "not-linked", "linked-elsewhere", "provider-taken",
  "inactive", "locked", "password-first", "member", "password-required", "password-wrong", "session-ended",
  "cancelled", "expired", "failed", "unavailable", "demo", "too-many", "admin",
];
export const isIdentityOutcome = (value: unknown): value is IdentityOutcome => IDENTITY_OUTCOMES.includes(value as IdentityOutcome);

/** نتائجُ تُقرأ نجاحاً (إشعارٌ أخضر)، وما عداها تنبيه. */
export const IDENTITY_SUCCESS: IdentityOutcome[] = ["signed-in", "linked", "unlinked", "already-linked"];

/** الرسالةُ التي يقرؤها صاحبُ الحساب. لا تقول إن كان الحسابُ الآخر موجوداً ولا لمن هو. */
export function identityMessage(outcome: IdentityOutcome, provider?: IdentityProvider | null): string {
  const name = provider ? PROVIDER_NAME[provider] : "أبل أو قوقل";
  switch (outcome) {
    case "signed-in": return `دخلتَ بحساب ${name}.`;
    case "linked": return `رُبط حساب ${name} بحسابك. صار بإمكانك الدخول به من صفحة الدخول.`;
    case "unlinked": return `أُلغي ربط حساب ${name}. لن يُدخَل به إلى حسابك بعد الآن.`;
    case "already-linked": return `حساب ${name} هذا مربوطٌ بحسابك من قبل.`;
    case "not-linked": return `حساب ${name} هذا غير مربوط بأي حساب في الجدول. ادخل بالاسم وكلمة السر، ثم اربطه من بطاقة حسابك.`;
    case "linked-elsewhere": return `حساب ${name} هذا مربوطٌ بحسابٍ آخر في الجدول، فلا يُربط بحسابين. ألغِ ربطه من ذلك الحساب أولاً.`;
    case "provider-taken": return `في حسابك حسابُ ${name} آخرُ مربوطٌ من قبل. ألغِ ربطه أولاً لتربط غيره.`;
    case "inactive": return "هذا الحساب غير فعال";
    case "locked": return "هذا الحساب مقفل";
    case "password-first": return `اختر كلمة سرٍّ جديدة أولاً بالدخول بالاسم وكلمة السر، ثم ادخل بحساب ${name}.`;
    case "member": return "الربط لصاحب الحساب نفسه. عضو الفريق يدخل برابطه الشخصي.";
    case "password-required": return `أكّد كلمة السر لتربط حساب ${name}.`;
    case "password-wrong": return "كلمة السر غير صحيحة.";
    case "session-ended": return "انتهت جلستك قبل إتمام الربط. ادخل من جديد ثم أعد الربط.";
    case "cancelled": return `أُلغي الدخول إلى ${name} قبل إتمامه. لم يتغيّر شيء.`;
    case "expired": return "انتهت مهلة الطلب. أعد المحاولة.";
    case "unavailable": return `الدخول بحساب ${name} غير متاح على هذا العنوان الآن.`;
    case "admin": return "ربط حساب أبل أو قوقل غير متاح لحسابات الإدارة.";
    case "demo": return "ربط حساب أبل أو قوقل غير متاح في البيئة التجريبية.";
    case "too-many": return "محاولات كثيرة جداً. حاول بعد دقيقة.";
    case "failed":
    default: return `تعذّر التحقق من حسابك لدى ${name}. أعد المحاولة، أو ادخل بالاسم وكلمة السر.`;
  }
}
