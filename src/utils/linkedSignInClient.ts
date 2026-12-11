/**
 * ── «حسابٌ واحد» من جهة الواجهة: الدخولُ والربطُ بحساب أبل أو قوقل ─────────────────
 *
 * المتصفح: الخادمُ يعطي رابطَ المزوّد فيُفتح في الصفحة نفسها، ثم يعود إليها بنتيجةٍ في العنوان (‎?idp=…‎).
 * التطبيق الرسمي (آيفون): ورقةُ Safari نفسُها التي تنقل الدخول (src/utils/nativeApp.ts)؛ قوقل لا تقبل الدخولَ
 * داخل غلاف الويب، والورقةُ متصفحُ النظام. غلافُ أندرويد لا ورقةَ فيه بعد، فلا تُعرض الأزرار هناك.
 * الحَكَمُ هو الخادم (src/server/identityLinks.ts).
 */
import { identityHandoffAvailable, isNativeApp, runIdentityHandoff } from "./nativeApp";
import { identityMessage, isIdentityOutcome, isIdentityProvider, type IdentityOutcome, type IdentityProvider } from "./linkedSignIn";

export type ProviderSwitches = Record<IdentityProvider, boolean>;
export type LinkedAccount = { provider: IdentityProvider; label: string; linkedAt: string; lastUsedAt: string | null };
export type LinkedAccounts = { available: boolean; reason?: "demo" | "member" | "admin"; providers: ProviderSwitches; links: LinkedAccount[] };

export class IdentityError extends Error {
  constructor(readonly outcome: IdentityOutcome, message: string) { super(message); }
}

/** غلافٌ أصليٌّ بلا ورقةٍ آمنة للدخول (أندرويد، أو iOS أقدم من 17.4، أو نسخةُ تطبيقٍ أقدم): لا يُعرض الدخولُ ولا الربطُ فيه. */
export const linkedSignInHere = (): boolean => !isNativeApp() || identityHandoffAvailable();

async function call(method: string, path: string, body?: unknown): Promise<any> {
  const res = await fetch(path, {
    method, credentials: "same-origin",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const outcome: IdentityOutcome = isIdentityOutcome(json?.code) ? json.code : res.status === 429 ? "too-many" : "failed";
    throw new IdentityError(outcome, String(json?.error || identityMessage(outcome)));
  }
  return json;
}

export async function fetchProviderSwitches(): Promise<ProviderSwitches> {
  try {
    const json = await call("GET", "/api/auth/identity/providers");
    return { apple: json?.apple === true, google: json?.google === true };
  } catch { return { apple: false, google: false }; }
}

export const fetchLinkedAccounts = (): Promise<LinkedAccounts> => call("GET", "/api/auth/identity/links");

/** الدخول. في المتصفح ينتقل إلى المزوّد ولا يعود؛ في التطبيق يعود بفشلٍ وحده (النجاحُ ينقل الصفحة). */
export async function signInWithProvider(provider: IdentityProvider): Promise<IdentityOutcome | null> {
  if (identityHandoffAvailable()) {
    const out = await runIdentityHandoff({
      prepare: async challenge => { await call("POST", "/api/auth/identity/signin/start", { provider, native: { challenge } }); return null; },
    });
    return out === "done" ? null : out;
  }
  const json = await call("POST", "/api/auth/identity/signin/start", { provider });
  window.location.assign(String(json.url));
  return null;
}

/** الربط. في المتصفح ينتقل إلى المزوّد ويعود إلى الصفحة بنتيجته؛ في التطبيق يُكمل هنا ويرجع النتيجة. */
export async function linkProvider(provider: IdentityProvider, password?: string): Promise<IdentityOutcome | null> {
  const extra = password ? { password } : {};
  if (identityHandoffAvailable()) {
    let refusal: IdentityError | null = null;
    let result: IdentityOutcome | null = null;
    const out = await runIdentityHandoff({
      prepare: async challenge => {
        try { await call("POST", "/api/auth/identity/link/start", { provider, ...extra, native: { challenge } }); return null; }
        catch (error) { refusal = error instanceof IdentityError ? error : new IdentityError("failed", identityMessage("failed", provider)); return "failed"; }
      },
      onCode: async (code, verifier) => {
        try { const json = await call("POST", "/api/auth/identity/link/confirm", { code, verifier }); result = isIdentityOutcome(json?.outcome) ? json.outcome : "linked"; }
        catch (error) { result = error instanceof IdentityError ? error.outcome : "failed"; }
        return "done";
      },
    });
    if (refusal) throw refusal;
    return out === "done" ? result : out;
  }
  const json = await call("POST", "/api/auth/identity/link/start", { provider, ...extra });
  window.location.assign(String(json.url));
  return null;
}

export const unlinkProvider = (provider: IdentityProvider): Promise<{ outcome: IdentityOutcome; message: string }> =>
  call("DELETE", `/api/auth/identity/links/${provider}`);

export type ReturnedOutcome = { outcome: IdentityOutcome; provider: IdentityProvider | null };
let returned: ReturnedOutcome | null | undefined;
/** نتيجةُ الرجوع من المزوّد في العنوان (‎?idp=…&provider=…‎): تُقرأ مرةً وتُمحى من العنوان، وتبقى هنا حتى يعرضها أحد. */
export function takeIdentityOutcome(): ReturnedOutcome | null {
  if (returned === undefined) returned = readReturnedOutcome();
  return returned;
}
export const clearIdentityOutcome = () => { returned = null; };
function readReturnedOutcome(): ReturnedOutcome | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const outcome = params.get("idp");
  if (!isIdentityOutcome(outcome)) return null;
  const provider = params.get("provider");
  params.delete("idp"); params.delete("provider");
  const rest = params.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
  return { outcome, provider: isIdentityProvider(provider) ? provider : null };
}

/** نتائجُ تخصّ الربط (تفتح نافذة الحسابات المربوطة بعد الدخول)، وما عداها يخصّ صفحة الدخول. */
export const LINK_OUTCOMES: IdentityOutcome[] = ["linked", "already-linked", "linked-elsewhere", "provider-taken"];
