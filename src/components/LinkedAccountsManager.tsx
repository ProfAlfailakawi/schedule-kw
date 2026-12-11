import React, { useCallback, useEffect, useState } from "react";
import { Link2 } from "lucide-react";
import { CatalogFormDrawer, Notice } from "./ui";
import { AppleMark, GoogleMark } from "./ProviderMarks";
import { identityMessage, IDENTITY_SUCCESS, PROVIDER_NAME, type IdentityOutcome, type IdentityProvider } from "../utils/linkedSignIn";
import { addLinkedProvider, removeLinkedProvider, syncLinkedProviders } from "../utils/linkedProvidersFlag";
import { clearIdentityOutcome, fetchLinkedAccounts, IdentityError, linkedSignInHere, linkProvider, takeIdentityOutcome, unlinkProvider, type LinkedAccounts } from "../utils/linkedSignInClient";

/**
 * ── «حسابٌ واحد» في حسابي: ربطُ حساب أبل أو قوقل وإلغاؤه ──────────────────────────
 *
 * الربطُ يجعل حسابَ أبل أو قوقل باباً آخر إلى الحساب نفسه (الدورُ والصلاحياتُ كما هي). الخادمُ يطلب كلمةَ
 * السر ممن مضى على دخوله وقتٌ، ولا يربط هويةً مربوطةً بحسابٍ آخر، والإلغاءُ بتأكيد. المكانُ بجوار البصمة.
 */
const dateText = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("ar-KW-u-nu-latn", { year: "numeric", month: "short", day: "numeric" });
};
const PROVIDERS: IdentityProvider[] = ["apple", "google"];

export default function LinkedAccountsManager({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<LinkedAccounts | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<IdentityProvider | null>(null);
  const [needPassword, setNeedPassword] = useState<IdentityProvider | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(() => {
    const back = takeIdentityOutcome();
    if (!back) return null;
    clearIdentityOutcome();
    return { text: identityMessage(back.outcome, back.provider), good: IDENTITY_SUCCESS.includes(back.outcome) };
  });

  const load = useCallback(async () => {
    try {
      const next = await fetchLinkedAccounts();
      /* علامةُ الجهاز (أسماءُ المزوّدين فقط) تتبع ما في الحساب الآن: تُظهر زرَّ الدخول أو تخفيه. */
      if (next.available) syncLinkedProviders(next.links);
      setData(next);
    }
    catch (error) { setMessage({ text: error instanceof IdentityError ? error.message : "تعذّر تحميل الحسابات المربوطة.", good: false }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const show = (outcome: IdentityOutcome, provider: IdentityProvider) => setMessage({ text: identityMessage(outcome, provider), good: IDENTITY_SUCCESS.includes(outcome) });

  const link = async (provider: IdentityProvider) => {
    if (busy) return;
    /* لا زرَّ «اربط» معطّلاً: يبقى قابلاً للضغط، ويطلب كلمةَ السر بجملةٍ واضحة إن كانت فارغة. */
    if (needPassword === provider && !password) { setMessage({ text: identityMessage("password-required", provider), good: false }); return; }
    setBusy(true); setMessage(null);
    try {
      const outcome = await linkProvider(provider, needPassword === provider ? password : undefined);
      if (outcome === "linked" || outcome === "already-linked") addLinkedProvider(provider);
      if (outcome && outcome !== "cancelled") show(outcome, provider);
      if (outcome) { setPassword(""); setNeedPassword(null); await load(); }
    } catch (error) {
      const failure = error instanceof IdentityError ? error : null;
      if (failure?.outcome === "password-required" || failure?.outcome === "password-wrong") setNeedPassword(provider);
      setMessage({ text: failure?.message || identityMessage("failed", provider), good: false });
    } finally { setBusy(false); }
  };
  const unlink = async (provider: IdentityProvider) => {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      await unlinkProvider(provider);
      removeLinkedProvider(provider);
      setConfirming(null);
      show("unlinked", provider);
      await load();
    } catch (error) { setMessage({ text: error instanceof IdentityError ? error.message : "تعذّر إلغاء الربط. أعد المحاولة.", good: false }); }
    finally { setBusy(false); }
  };

  const here = linkedSignInHere();
  const linked = (provider: IdentityProvider) => data?.links.find(row => row.provider === provider);
  const rows = PROVIDERS.filter(provider => linked(provider) || data?.providers[provider]);
  return (
    <CatalogFormDrawer label="حسابات الدخول المربوطة" onClose={onClose}>
      <div className="passkey-manager linked-accounts" dir="rtl">
        <h2><Link2 aria-hidden="true" /> الدخول بحساب أبل أو قوقل</h2>
        <p>اربط حساب أبل أو قوقل بحسابك هنا، فتدخل به من صفحة الدخول دون كتابة كلمة السر. حسابُك ودورُه وصلاحياته لا تتغيّر، وكلمةُ السر تبقى طريقةً للدخول. لا يُربط حسابُ أبل أو قوقل الواحد بحسابين.</p>
        {message ? <Notice type={message.good ? "success" : undefined} inline>{message.text}</Notice> : null}
        {data && !data.available ? (
          <Notice type="info" inline>{data.reason === "member" ? identityMessage("member") : data.reason === "demo" ? identityMessage("demo") : data.reason === "admin" ? identityMessage("admin") : "الربط غير متاح على هذا العنوان."}</Notice>
        ) : null}
        {data?.available && !rows.length ? <Notice type="info" inline>الدخول بحساب أبل أو قوقل لم يُفعَّل في هذا النظام بعد.</Notice> : null}
        {data?.available && rows.length ? (
          <ul className="passkey-list linked-accounts-list" aria-label="حسابات أبل وقوقل">
            {rows.map(provider => {
              const row = linked(provider);
              const name = PROVIDER_NAME[provider];
              return (
                <li key={provider}>
                  <span className="linked-accounts-name">
                    {provider === "apple" ? <AppleMark /> : <GoogleMark />}
                    <span className="passkey-list-name"><b>حساب {name}</b>
                      <small>{row ? `مربوط: ${row.label} · منذ ${dateText(row.linkedAt)}${row.lastUsedAt ? ` · آخر دخول ${dateText(row.lastUsedAt)}` : ""}` : "غير مربوط"}</small></span>
                  </span>
                  {row ? (
                    confirming === provider ? (
                      <span className="passkey-list-confirm">
                        <button type="button" className="passkey-danger" onClick={() => { void unlink(provider); }} disabled={busy} aria-label={`تأكيد إلغاء ربط حساب ${name}`} data-guide-ignore="يلغي ربط حساب أبل أو قوقل بعد تأكيدك؛ لا يمسّ بيانات الجدول">تأكيد إلغاء الربط</button>
                        <button type="button" className="passkey-plain" onClick={() => setConfirming(null)} disabled={busy} data-guide-ignore="يلغي الطلب ولا يغيّر شيئاً">تراجع</button>
                      </span>
                    ) : (
                      <button type="button" className="passkey-plain" onClick={() => setConfirming(provider)} disabled={busy} aria-label={`إلغاء ربط حساب ${name}`} data-guide-ignore="يطلب تأكيد إلغاء الربط؛ لا يغيّر شيئاً قبل التأكيد">إلغاء الربط</button>
                    )
                  ) : here && data.providers[provider] ? (
                    <button type="button" className="passkey-primary" onClick={() => { void link(provider); }} aria-busy={busy || undefined} data-guide-ignore="يفتح صفحة أبل أو قوقل لربط حسابك بها؛ لا يمسّ بيانات الجدول">
                      {busy ? <span className="button-spinner" /> : <>اربط حساب {name}</>}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {needPassword && data?.available ? (
          <label className="linked-accounts-password">
            <span>كلمة السر (للتأكيد)</span>
            <input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
          </label>
        ) : null}
        {data?.available && !here ? <Notice type="info" inline>الربط والدخول بحساب أبل أو قوقل متاحان من المتصفح ومن تطبيق آيفون (iOS 17.4 فأحدث). هنا ادخل بالاسم وكلمة السر أو بالبصمة.</Notice> : null}
        <p className="linked-accounts-note">تغييرُ كلمة السر أو إعادةُ تعيينها، وقفلُ الحساب أو إيقافُه، تُلغي الربطَ كما تُلغي البصمة، فتربط من جديد.</p>
        <div className="passkey-manager-foot">
          <button type="button" className="passkey-plain" onClick={onClose} data-guide-ignore="يغلق النافذة ولا يغيّر شيئاً">إغلاق</button>
        </div>
      </div>
    </CatalogFormDrawer>
  );
}
