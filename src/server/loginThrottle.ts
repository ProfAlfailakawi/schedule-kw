/**
 * ── تأخيرٌ متدرّج دائم لمحاولات الدخول الفاشلة ───────────────────────────────────
 *
 * كان الحدُّ بعنوان الشبكة وفي ذاكرة النسخة: خمسُ محاولاتٍ في الدقيقة لكل عنوان، ويتصفّر عند كل إعادة
 * تشغيل أو نسخةٍ ثانية — فيحجب الموظفين خلف شبكة الجامعة الواحدة، ولا يوقف من يوزّع المحاولات.
 *
 * الآن: السجلُّ في مخزن الميزات (يبقى بين النسخ وإعادات التشغيل)، بمفتاحين مجزَّأين (لا اسمَ دخولٍ ولا عنوانَ في المخزن):
 *  • الزوج (اسم الدخول + العنوان): خمسُ محاولاتٍ مجاناً ثم تأخيرٌ يتضاعف من ثانيتين إلى 15 دقيقة.
 *  • العنوان وحده: ثلاثون محاولةً فاشلةً (حسابات مختلفة) ثم التأخيرُ نفسه، فيوقف من يخمّن أسماءً كثيرة.
 *
 * لا قفلَ للحساب نفسه: مهاجمٌ من عنوانه لا يحجب المالكَ من عنوان المالك، فلا يُقفل المدير خارج نظامه.
 * وكلُّ تأخيرٍ ينقضي وحده (≤ 15 دقيقة) ويُصفَّر بنجاح الدخول أو بمرور نصف ساعة بلا فشل؛ والدخولُ بالبصمة
 * وبحساب أبل أو قوقل المربوط لا يمرّ من هنا أصلاً، فهو طريقُ الاسترداد الدائم، ومعه إعادة التعيين من مدير النظام.
 */
import { AR, countOf } from "../utils/arabicCount";
import { createHash } from "node:crypto";

export const PAIR_FREE_FAILURES = 5;
export const IP_FREE_FAILURES = 30;
export const FIRST_DELAY_MS = 2_000;
export const MAX_DELAY_MS = 15 * 60_000;
export const QUIET_RESET_MS = 30 * 60_000;

export interface ThrottleRecord { count: number; last: number; until: number }

/** التأخيرُ بعد `count` فشلاً: صفرٌ حتى الحدّ المجاني، ثم يتضاعف حتى السقف. */
export function delayAfter(count: number, free: number): number {
  const over = count - free;
  if (over <= 0) return 0;
  return Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** Math.min(over - 1, 20));
}

/** السجلُّ بعد فشلٍ جديد. صمتٌ طويل يصفّر العدّ. */
export function recordFailure(current: ThrottleRecord | null, now: number, free: number): ThrottleRecord {
  const base = current && now - current.last <= QUIET_RESET_MS ? current.count : 0;
  const count = base + 1;
  return { count, last: now, until: now + delayAfter(count, free) };
}

/** كم بقي من التأخير (0 = مسموح). */
export function remainingMs(record: ThrottleRecord | null | undefined, now: number): number {
  if (!record) return 0;
  return Math.max(0, Number(record.until || 0) - now);
}

const digest = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 40);
export const pairKey = (login: string, ip: string) => `pair_${digest(`${String(login).trim().toLowerCase()}|${ip}`)}`;
export const ipKey = (ip: string) => `ip_${digest(ip)}`;

export function retryMessage(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const wait = seconds >= 90 ? countOf(Math.ceil(seconds / 60), AR.minute) : countOf(seconds, AR.second);
  return `محاولات دخول فاشلة كثيرة. انتظر ${wait} ثم أعد المحاولة، أو ادخل بالبصمة أو بحساب أبل أو قوقل المربوط، أو اطلب إعادة التعيين من مدير النظام.`;
}

/** الواجهةُ التي يحتاجها الحارس من المخزن (Repository يطابقها)، فيُختبر بمخزنٍ في الذاكرة. */
export interface ThrottleStore {
  getFeatureDoc<T>(collection: "loginThrottle", id: string): Promise<T | null>;
  updateFeatureDoc<T, R>(collection: "loginThrottle", id: string,
    fn: (current: T | null) => { next: T; result: R } | { refuse: R }): Promise<unknown>;
  deleteFeatureDoc<T>(collection: "loginThrottle", id: string, when?: (current: T) => boolean): Promise<boolean>;
}

/** أطولُ تأخيرٍ سارٍ على هذا الطلب (0 = يُسمح). القراءةُ وحدها، ولا تزيد العدّ. */
export async function loginBlockedMs(store: ThrottleStore, login: string, ip: string, now = Date.now()): Promise<number> {
  try {
    const [pair, byIp] = await Promise.all([
      store.getFeatureDoc<ThrottleRecord>("loginThrottle", pairKey(login, ip)),
      store.getFeatureDoc<ThrottleRecord>("loginThrottle", ipKey(ip)),
    ]);
    return Math.max(remainingMs(pair, now), remainingMs(byIp, now));
  } catch {
    /* تعذّرُ قراءة المخزن لا يمنع أحداً من الدخول: الحارسُ يفتح عند العطل (لا قفلَ بسبب عطلٍ عندنا). */
    return 0;
  }
}

export async function loginFailed(store: ThrottleStore, login: string, ip: string, now = Date.now()): Promise<void> {
  const bump = (free: number) => (current: ThrottleRecord | null) => { const next = recordFailure(current, now, free); return { next, result: true }; };
  try {
    await Promise.all([
      store.updateFeatureDoc<ThrottleRecord, boolean>("loginThrottle", pairKey(login, ip), bump(PAIR_FREE_FAILURES)),
      store.updateFeatureDoc<ThrottleRecord, boolean>("loginThrottle", ipKey(ip), bump(IP_FREE_FAILURES)),
    ]);
  } catch { /* سجلُّ المحاولة لا يُسقط ردَّ الدخول */ }
}

/** دخولٌ ناجح: يُصفَّر عدُّ الزوج (وعدُّ العنوان يبقى حتى ينقضي: نجاحُ حسابٍ لا يمحو تخميناً على غيره). */
export async function loginSucceeded(store: ThrottleStore, login: string, ip: string): Promise<void> {
  try { await store.deleteFeatureDoc("loginThrottle", pairKey(login, ip)); } catch { /* لا يُسقط الدخول */ }
}
