/**
 * ── التطبيق الرسمي: التعرّف عليه، ودعوةُ تحميله، وتسليمُ الدخول إليه ───────────
 *
 * المتصفح (Safari على آيفون وآيباد وماك) يدعو مرةً واحدةً إلى التطبيق الرسمي؛ والتطبيق
 * نفسه يأخذ دخولَ المتصفح بلمسةٍ واحدة عبر ‎/app-handoff/*‎ (src/server/appHandoff.ts) فلا يكتب أحدٌ شيئاً.
 * ما يلزم من جهة التطبيق مكتوبٌ في docs/NATIVE-APP-HANDOFF.md.
 */
import { safeStorage } from "./safeStorage";

export const APP_STORE_URL = "https://apps.apple.com/kw/app/id6834584330";
const OFFER_KEY = "schedule-app-offer-until";
const DAY = 86_400_000;

const w = (): any => (typeof window === "undefined" ? {} : window);

type WindowsHandoffWindow = {
  __scheduleWindowsShell?: unknown;
  chrome?: { webview?: { postMessage: (message: string) => void } };
};

function windowsHandoffAvailable(): boolean {
  const win = w() as WindowsHandoffWindow;
  return win.__scheduleWindowsShell === true && typeof win.chrome?.webview?.postMessage === "function";
}

/** داخل غلاف Capacitor (التطبيق الرسمي) لا في المتصفح. */
export const isNativeApp = (): boolean => Boolean(w().Capacitor?.isNativePlatform?.()) || Boolean(w().webkit?.messageHandlers?.appHandoff);

/** متصفحٌ على جهاز آبل يُنزَّل عليه التطبيق: آيفون، آيباد (حتى بهيئة ماك)، أو Safari على الماك. */
export function isAppleBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  if (/macintosh/i.test(ua)) return (navigator.maxTouchPoints || 0) > 1 || (/safari/i.test(ua) && !/chrome|chromium|edg|firefox|opr/i.test(ua));
  return false;
}

export const isStandalonePwa = (): boolean =>
  typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);

/** هل يُعرض على هذا المتصفح أن يحمّل التطبيق؟ (مرةً، ثم هدوءٌ طويل). */
export function appOfferDue(now = Date.now()): boolean {
  if (!isAppleBrowser() || isNativeApp() || isStandalonePwa()) return false;
  const until = Number(safeStorage.get(OFFER_KEY) || 0);
  return !(until > now);
}
/** «لاحقاً»: أسبوع. «حمّل»: ثلاثة أشهر (إن حمّله فلن نزعجه، وإن لم يفعل نذكّره بلطف). */
export const snoozeAppOffer = (days: number) => safeStorage.set(OFFER_KEY, String(Date.now() + days * DAY));
export const APP_OFFER_LATER_DAYS = 7;
export const APP_OFFER_DOWNLOADED_DAYS = 90;

/* ── التسليم: التطبيق ينفّذ ASWebAuthenticationSession ويردّ الرمز ──────────── */

export const nativeHandoffAvailable = (): boolean =>
  typeof w().webkit?.messageHandlers?.appHandoff?.postMessage === "function" || windowsHandoffAvailable();
/**
 * ورقةُ الدخول بحساب أبل أو قوقل في التطبيق: تنتهي على عنوان https في نطاقنا لا يلتقطه غيرُ التطبيق الرسمي
 * (iOS 17.4 فأحدث). نسخُ التطبيق الأقدم أو iOS الأقدم لا تسجّل هذا المعالج، فلا تظهر الأزرارُ فيها.
 */
export const identityHandoffAvailable = (): boolean => typeof w().webkit?.messageHandlers?.appIdentityHandoff?.postMessage === "function";

export type HandoffFailure = "no-session" | "password-first" | "cancelled" | "failed";
/** ما تعيده الورقةُ في الدخول أو الربط بحساب أبل أو قوقل (src/server/identityLinks.ts). */
export type IdentityHandoffFailure = "cancelled" | "failed" | "password-first" | "not-linked" | "inactive" | "locked" | "expired" | "unavailable" | "linked-elsewhere" | "provider-taken" | "session-ended";
const IDENTITY_FAILURES: IdentityHandoffFailure[] = ["cancelled", "password-first", "not-linked", "inactive", "locked", "expired", "unavailable", "linked-elsewhere", "provider-taken", "session-ended"];

const b64url = (bytes: ArrayBuffer | Uint8Array) => {
  let text = ""; new Uint8Array(bytes as ArrayBuffer).forEach(byte => { text += String.fromCharCode(byte); });
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export type IdentityHandoffOptions = {
  /** قبل فتح الورقة: يسجّل في الخادم ما تفعله الورقةُ لهذا التحدّي (دخولٌ أو ربطٌ بحساب أبل أو قوقل). يرجع فشلاً أو null. */
  prepare?: (challenge: string) => Promise<IdentityHandoffFailure | null>;
  /** بدل تبديل الرمز بجلسة: الربطُ يُؤكَّد من هنا بالرمز والـverifier. */
  onCode?: (code: string, verifier: string) => Promise<IdentityHandoffFailure | "done">;
};

/** يطلب من التطبيق نقل دخول Safari إليه، ثم يبدّل الرمزَ بجلسةٍ في هذا الغلاف. لا يعود إلا بفشل. */
export async function runNativeHandoff(): Promise<HandoffFailure> {
  const out = await runHandoff({});
  return out === "no-session" || out === "password-first" || out === "cancelled" ? out : "failed";
}

/** الدخولُ أو الربطُ بحساب أبل أو قوقل في ورقة التطبيق: الخادمُ يعرف النيّةَ من التحدّي، والرمزُ يعود إلى هنا وحده. */
export const runIdentityHandoff = async (options: IdentityHandoffOptions): Promise<IdentityHandoffFailure | "done"> => {
  const out = await runHandoff(options);
  return out === "done" || IDENTITY_FAILURES.includes(out as IdentityHandoffFailure) ? (out as IdentityHandoffFailure | "done") : "failed";
};

async function runHandoff(options: IdentityHandoffOptions): Promise<string> {
  const identity = Boolean(options.prepare);
  if (!(identity ? identityHandoffAvailable() : nativeHandoffAvailable()) || !crypto?.subtle) return identity ? "unavailable" : "failed";
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  if (options.prepare) {
    const refused = await options.prepare(challenge).catch(() => "failed" as const);
    if (refused) return refused;
  }
  return new Promise<string>(resolve => {
    const done = (value: string) => { window.removeEventListener("app-handoff", onResult); window.clearTimeout(timer); resolve(value); };
    const onResult = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      if (detail.code && /^[A-Za-z0-9_-]{43}$/.test(String(detail.code))) {
        if (options.onCode) { void options.onCode(String(detail.code), verifier).then(done, () => done("failed")); return; }
        window.location.assign(`/app-handoff/redeem?code=${encodeURIComponent(detail.code)}&verifier=${encodeURIComponent(verifier)}`);
        return;
      }
      done(typeof detail.error === "string" && detail.error ? detail.error : "failed");
    };
    const timer = window.setTimeout(() => done("failed"), 180_000);
    window.addEventListener("app-handoff", onResult);
    try {
      if (identity) {
        w().webkit.messageHandlers.appIdentityHandoff.postMessage({ challenge });
      } else if (windowsHandoffAvailable()) {
        (w() as WindowsHandoffWindow).chrome!.webview!.postMessage(JSON.stringify({ type: "schedule-app-handoff", challenge }));
      } else {
        w().webkit.messageHandlers.appHandoff.postMessage({ challenge });
      }
    } catch { done("failed"); }
  });
}
