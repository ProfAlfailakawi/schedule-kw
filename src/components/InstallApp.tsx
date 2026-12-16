import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Menu, Plus, Share, X } from "lucide-react";
import { safeStorage } from "../utils/safeStorage";
import { APP_STORE_URL, isAppleBrowser, isNativeApp } from "../utils/nativeApp";

const SEEN_KEY = "schedule-install-seen";
type InstallVariant = "dashboard" | "login";

let pendingInstallPrompt: any = null;
let appInstalled = false;
const promptListeners = new Set<(prompt: any) => void>();
const installedListeners = new Set<() => void>();

/**
 * Keep the browser's install event outside the component.
 *
 * Login and dashboard are different React screens. If the event belonged to
 * whichever component happened to be mounted first, logging in would discard
 * the only native install prompt and the dashboard icon would stop working.
 */
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event: any) => {
    event.preventDefault();
    pendingInstallPrompt = event;
    promptListeners.forEach(listener => listener(event));
  });
  window.addEventListener("appinstalled", () => {
    appInstalled = true;
    pendingInstallPrompt = null;
    installedListeners.forEach(listener => listener());
    promptListeners.forEach(listener => listener(null));
  });
}

export default function InstallApp({ variant = "dashboard" }: { variant?: InstallVariant }) {
  const [deferred, setDeferred] = useState<any>(pendingInstallPrompt);
  const [installed, setInstalled] = useState(appInstalled);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => Boolean(safeStorage.get(SEEN_KEY)));
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const isIos = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true
      /* داخل غلاف Capacitor (WKWebView) لا display-mode ولا navigator.standalone، والتطبيق مثبَّتٌ أصلاً: لا شريط «ثبّت». */
      || Boolean((window as any).Capacitor?.isNativePlatform?.()));

  useEffect(() => {
    const onPrompt = (prompt: any) => setDeferred(prompt);
    const onInstalled = () => setInstalled(true);
    promptListeners.add(onPrompt);
    installedListeners.add(onInstalled);
    return () => {
      promptListeners.delete(onPrompt);
      installedListeners.delete(onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  /* تبقى دعوة التطبيق الرسمي في لوحة التحكم، ويتيح زر الدخول الوصول إلى المتجر. */
  if (isStandalone || installed || isNativeApp() || (variant === "dashboard" && isAppleBrowser())) return null;

  const discover = () => {
    if (!seen) {
      safeStorage.set(SEEN_KEY, "1");
      setSeen(true);
    }
    setOpen(value => !value);
  };

  const install = async () => {
    const prompt = deferred || pendingInstallPrompt;
    if (!prompt) return;
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    pendingInstallPrompt = null;
    setDeferred(null);
    if (choice?.outcome === "accepted") setInstalled(true);
  };

  const panel = (
    <div
      ref={popRef}
      className={`install-pop ${variant === "login" ? "install-pop-login-modal" : ""}`}
      role="dialog"
      aria-modal={variant === "login" ? "true" : "false"}
      aria-label="تثبيت التطبيق"
      dir="rtl"
    >
      <header>
        <strong>ثبّت القرار الأكاديمي</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button>
      </header>
      {isAppleBrowser() ? (
        <a className="install-go" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
          <Download aria-hidden="true" /> حمّل التطبيق من App Store
        </a>
      ) : deferred ? (
        <>
          <p>أصبح التثبيت جاهزًا. أضف القرار الأكاديمي إلى جهازك ليعمل كتطبيق مستقل وتفتحه مباشرة من الشاشة الرئيسية.</p>
          <button type="button" className="install-go" onClick={install}>
            <Download aria-hidden="true" /> ثبّت الآن
          </button>
        </>
      ) : (
        <>
          <p>ثلاث خطوات سريعة فقط، ثم يظهر القرار الأكاديمي كتطبيق مستقل على جهازك.</p>
          <ol className="install-steps install-steps-grid">
            {isIos ? (
              <>
                <li><span className="install-step-icon"><Share aria-hidden="true" /></span><div><b>افتح المشاركة</b><small>من Safari.</small></div></li>
                <li><span className="install-step-icon"><Plus aria-hidden="true" /></span><div><b>أضف للشاشة</b><small>اختر «إضافة إلى الشاشة الرئيسية».</small></div></li>
                <li><span className="install-step-icon"><Check aria-hidden="true" /></span><div><b>أكّد</b><small>اضغط «إضافة».</small></div></li>
              </>
            ) : (
              <>
                <li><span className="install-step-icon"><Menu aria-hidden="true" /></span><div><b>افتح القائمة</b><small>من المتصفح.</small></div></li>
                <li><span className="install-step-icon"><Download aria-hidden="true" /></span><div><b>اختر التثبيت</b><small>«تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</small></div></li>
                <li><span className="install-step-icon"><Check aria-hidden="true" /></span><div><b>أكّد</b><small>سيظهر القرار الأكاديمي كتطبيق.</small></div></li>
              </>
            )}
          </ol>
        </>
      )}
    </div>
  );

  return (
    <div className={`install visual-minimal install-${variant}`} ref={rootRef}>
      <button
        type="button"
        className={`install-trigger ${open ? "active" : ""} ${!seen ? "discoverable" : ""}`}
        onClick={discover}
        aria-expanded={open}
        aria-label="تثبيت التطبيق على الجهاز"
        title="تثبيت التطبيق"
        data-guide-ignore="أداة متصفح مساعدة لتثبيت PWA وليست ميزة تشغيلية داخل القرار الأكاديمي"
      >
        <Download aria-hidden="true" />
        {variant === "login" ? <span>تحميل البرنامج</span> : null}
      </button>

      {open && variant === "login" && typeof document !== "undefined"
        ? createPortal(
            <div className="install-modal-backdrop" onPointerDown={event => {
              if (event.target === event.currentTarget) setOpen(false);
            }}>
              {panel}
            </div>,
            document.body,
          )
        : open ? panel : null}
    </div>
  );
}
