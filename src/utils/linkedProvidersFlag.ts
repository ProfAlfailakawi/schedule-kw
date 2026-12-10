/**
 * ── علامةُ «هذا الجهاز مربوطٌ بأبل أو قوقل» ──────────────────────────────────────
 *
 * قرارُ المالك: زرُّ «الدخول بحساب أبل/قوقل» على شاشة الدخول لا يظهر إلا إذا كان على هذا الجهاز
 * حسابٌ مربوطٌ بذلك المزوّد. فتُحفظ هنا قائمةٌ محلّية بأسماء المزوّدين وحدها: ["apple","google"].
 * لا معرّفَ حساب ولا بريد ولا رمز ولا معرّفَ مزوّد؛ الاسمُ وحده، وما سواه يُرمى عند القراءة والكتابة.
 *
 * تُحدَّث بعد كلِّ دخولٍ من قائمة الحسابات المربوطة في الخادم، وبعد الربط والدخولِ بالمزوّد،
 * ويُحذف المزوّدُ بعد إلغاء ربطه، وتُمحى العلامةُ كلُّها إذا فرغت وعند طلب حذف الحساب.
 */
import { IDENTITY_PROVIDERS, isIdentityProvider, type IdentityProvider } from "./linkedSignIn";

export const LINKED_PROVIDERS_KEY = "schedule.linkedProviders";

const store = (): Storage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

/** أسماءٌ معروفة وحدها، بلا تكرار، وبترتيبٍ ثابت (أبل ثم قوقل). */
const clean = (list: unknown): IdentityProvider[] =>
  Array.isArray(list) ? IDENTITY_PROVIDERS.filter(provider => list.some(item => item === provider && isIdentityProvider(item))) : [];

export function readLinkedProviders(): IdentityProvider[] {
  try {
    const raw = store()?.getItem(LINKED_PROVIDERS_KEY);
    return raw ? clean(JSON.parse(raw)) : [];
  } catch { return []; }
}

function writeLinkedProviders(list: unknown): void {
  const s = store();
  if (!s) return;
  const names = clean(list);
  try {
    if (names.length) s.setItem(LINKED_PROVIDERS_KEY, JSON.stringify(names));
    else s.removeItem(LINKED_PROVIDERS_KEY);
  } catch { /* وضعٌ خاص أو مساحةٌ ممتلئة: تبقى الأزرارُ مخفية، وهذا هو الآمن */ }
}

export const addLinkedProvider = (provider: IdentityProvider) => writeLinkedProviders([...readLinkedProviders(), provider]);
export const removeLinkedProvider = (provider: IdentityProvider) => writeLinkedProviders(readLinkedProviders().filter(name => name !== provider));
export const clearLinkedProviders = () => writeLinkedProviders([]);

/** بعد الدخول أو فتح نافذة الحسابات: العلامةُ = مزوّدو الحساب المربوطون الآن، أسماءً فقط. */
export const syncLinkedProviders = (links: ReadonlyArray<{ provider?: unknown }>) =>
  writeLinkedProviders(links.map(row => row?.provider));

/** ما يُعرض على شاشة الدخول: مزوّدٌ مفعَّلٌ في الخادم وموجودٌ في علامة هذا الجهاز معاً. */
export const visibleSignInProviders = (switches: Partial<Record<IdentityProvider, boolean>> | null, flag: readonly IdentityProvider[]): IdentityProvider[] =>
  IDENTITY_PROVIDERS.filter(provider => switches?.[provider] === true && flag.includes(provider));

/**
 * من يُعرض له ربطُ حساب أبل أو قوقل أصلاً (قرارُ المالك): لا التجريبي ولا عضوُ الفريق (الخادمُ يرفضهما)
 * ولا حسابُ مديرٍ (المديرُ الجذر أو حسابٌ إداري). فمن لا يحقّ له الربط لا يرى زرَّ القائمة ولا النافذةَ ولا صفوفَ المزوّدين،
 * ولا يُعرض له زرُّ «اربط» باهتاً أو معطّلاً أبداً.
 */
export type LinkingUser = { IsDemo?: boolean; IsRootAdmin?: boolean; IsAdminUser?: boolean; SeatActor?: { kind?: string } | null } | null | undefined;
export const linkingAllowedFor = (user: LinkingUser): boolean =>
  Boolean(user) && !user!.IsDemo && !user!.IsRootAdmin && !user!.IsAdminUser && !(user!.SeatActor && user!.SeatActor.kind !== "holder");
