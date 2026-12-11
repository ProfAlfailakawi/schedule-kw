import React, { useEffect, useState } from "react";
import { Notice } from "./ui";
import { AppleMark, GoogleMark } from "./ProviderMarks";
import { identityMessage, IDENTITY_SUCCESS, PROVIDER_NAME, type IdentityProvider } from "../utils/linkedSignIn";
import { clearIdentityOutcome, fetchProviderSwitches, IdentityError, LINK_OUTCOMES, linkedSignInHere, signInWithProvider, takeIdentityOutcome, type ProviderSwitches } from "../utils/linkedSignInClient";
import { readLinkedProviders, removeLinkedProvider, visibleSignInProviders } from "../utils/linkedProvidersFlag";

/**
 * ── «الدخول بحساب أبل» و«الدخول بحساب قوقل» على شاشة الدخول ─────────────────────
 *
 * زرّان هادئان تحت النموذج، لا يظهر أحدهما إلا حين يكون المزوّدُ مضبوطاً في الخادم وكان العنوانُ مقبولاً
 * وكان على هذا الجهاز حسابٌ مربوطٌ به (src/utils/linkedProvidersFlag.ts). فإن لم يبقَ زرٌّ لم يُعرض شيء.
 * يدخلان إلى حسابٍ رُبط من قبل وحده؛ هويةٌ غيرُ مربوطة تعود برسالةٍ واضحة ولا يُنشأ لها حساب.
 * ونتيجةُ الرجوع من المزوّد (‎?idp=…‎) تُعرض هنا إن لم تُفتح جلسة.
 */
export default function LinkedSignIn() {
  const [switches, setSwitches] = useState<ProviderSwitches | null>(null);
  const [busy, setBusy] = useState<IdentityProvider | null>(null);
  const [message, setMessage] = useState(() => {
    const back = takeIdentityOutcome();
    if (!back || LINK_OUTCOMES.includes(back.outcome)) return null;
    clearIdentityOutcome();
    /* هويةٌ لم تعد مربوطةً بحساب (أُلغي ربطها أو غُيّرت كلمة السر): يُنسى زرُّها على هذا الجهاز. */
    if (back.outcome === "not-linked" && back.provider) removeLinkedProvider(back.provider);
    return back.outcome === "signed-in" ? null : { text: identityMessage(back.outcome, back.provider), good: IDENTITY_SUCCESS.includes(back.outcome) };
  });

  const [flag, setFlag] = useState(readLinkedProviders);
  useEffect(() => {
    if (!linkedSignInHere() || !flag.length) return;
    let alive = true;
    void fetchProviderSwitches().then(next => { if (alive) setSwitches(next); });
    return () => { alive = false; };
  }, []);

  const go = async (provider: IdentityProvider) => {
    if (busy) return;
    setBusy(provider); setMessage(null);
    try {
      const failure = await signInWithProvider(provider);
      if (failure === "not-linked") { removeLinkedProvider(provider); setFlag(readLinkedProviders()); }
      if (failure && failure !== "cancelled") setMessage({ text: identityMessage(failure, provider), good: false });
    } catch (error) {
      if (error instanceof IdentityError && error.outcome === "not-linked") { removeLinkedProvider(provider); setFlag(readLinkedProviders()); }
      setMessage({ text: error instanceof IdentityError ? error.message : identityMessage("failed", provider), good: false });
    } finally { setBusy(null); }
  };

  const shown = visibleSignInProviders(switches, flag);
  if (!shown.length && !message) return null;
  return (
    <div className="linked-signin" data-guide-ignore="يدخل بحساب أبل أو قوقل المربوط بحسابك؛ لا يُنشئ حساباً ولا يغيّر بيانات">
      {shown.length ? <span className="linked-signin-or" aria-hidden="true">أو</span> : null}
      {shown.map(provider => (
        <button
          key={provider}
          type="button"
          className={`linked-signin-btn linked-signin-btn--${provider}`}
          onClick={() => { void go(provider); }}
          disabled={busy !== null}
          data-guide-ignore="يدخل بحساب أبل أو قوقل المربوط بحسابك؛ لا يُنشئ حساباً ولا يغيّر بيانات"
        >
          {busy === provider ? <span className="button-spinner" /> : provider === "apple" ? <AppleMark /> : <GoogleMark />}
          <span>الدخول بحساب {PROVIDER_NAME[provider]}</span>
        </button>
      ))}
      {message ? <Notice type={message.good ? "success" : undefined} inline>{message.text}</Notice> : null}
    </div>
  );
}
