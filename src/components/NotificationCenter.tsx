import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePageAwake } from "../utils/pageAwake";
import { onLiveSignal } from "../utils/livePulse";
import { createPortal } from "react-dom";
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, ChevronLeft, Clock3, X, Zap } from "lucide-react";
import type { CenterNotification, NotificationTone } from "../utils/notificationCenter";
import { NOTIFY_FOCUS_KEY, writeNotifyFocus } from "../utils/notifyFocus";
import { AR, countOf, nounFor, oblique } from "../utils/arabicCount";
import { SEEN_LIMIT, seenKey } from "../utils/notificationSeen";
import { followOpenDialogs } from "../utils/dialogLayer";
import { listenForPushOpen, pushActiveHere } from "../utils/pushClient";
import PushCard from "./PushCard";
import ScheduleLiveSettings from "./ScheduleLiveSettings";

/**
 * ── مركز الإشعارات ──────────────────────────────────────────────────────────
 *
 * جرسٌ واحد لكل صاحب صفة: الرقمُ عليه هو ما بقي عليه هو، لا كلُّ ما جرى. وما
 * ينتظر غيرَه وما تمّ يُقرآن تحته، في مجموعتين هادئتين.
 */

interface Props {
  userKey: string;
  onNavigate: (view: string) => void;
}

const GROUPS: Array<{ id: string; label: string; tones: NotificationTone[] }> = [
  { id: "mine", label: "مطلوبٌ منك", tones: ["alert", "action"] },
  { id: "others", label: "بانتظار غيرك", tones: ["waiting"] },
  { id: "done", label: "تمّ", tones: ["done"] },
];

const ICON: Record<NotificationTone, React.ReactNode> = {
  alert: <AlertTriangle aria-hidden="true" />,
  action: <Zap aria-hidden="true" />,
  waiting: <Clock3 aria-hidden="true" />,
  done: <CheckCircle2 aria-hidden="true" />,
};

const when = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "الآن";
  if (minutes < 60) return minutes === 1 ? "قبل دقيقة" : minutes === 2 ? "قبل دقيقتين" : `قبل ${countOf(minutes, oblique(AR.minute))}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "قبل ساعة" : hours === 2 ? "قبل ساعتين" : `قبل ${countOf(hours, oblique(AR.hour))}`;
  return date.toLocaleDateString("ar-KW-u-nu-latn", { day: "numeric", month: "long" });
};

/* الإشعارُ يعرف قسمه: يُترك النطاقُ للشاشة التي يُفتح عليها، فتفتح عليه مباشرة
   (src/utils/notifyFocus.ts — الكاتب والقارئ في ملفٍّ واحد). */
export { NOTIFY_FOCUS_KEY };
const focusOn = (item: CenterNotification) => writeNotifyFocus(item);

export default function NotificationCenter({ userKey, onNavigate }: Props) {
  const [items, setItems] = useState<CenterNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(`notify-seen:${userKey}`) || "[]")); } catch { return new Set(); }
  });
  const panelRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  /* ── ما وصل الآن ─────────────────────────────────────────────────────────
     أوّلُ قراءةٍ تُعرّف «ما كان»، وكلُّ قراءةٍ بعدها تسأل: ما المطلوبُ منّي
     الذي لم يكن قبل لحظة؟ فيطفو سطرُه تحت الجرس ولو كانت الشاشةُ في عملٍ آخر. */
  const known = useRef<Set<string> | null>(null);
  const synced = useRef(false);
  const seenRef = useRef(seen);
  seenRef.current = seen;
  /* «المقروء» يُحفظ على الخادم أيضاً (src/utils/notificationSeen.ts). فشلُ الإرسال
     لا يُسقط شيئاً: العلامة محفوظةٌ على هذا الجهاز، ويُرسل ما فات منها عند
     فتح الصفحة التالي (أوّل قراءةٍ أدناه). */
  const sendSeen = useCallback((ids: string[]) => {
    if (!ids.length) return;
    fetch("/api/notifications/seen", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).catch(() => undefined);
  }, []);
  const [toast, setToast] = useState<CenterNotification | null>(null);
  const [toastMore, setToastMore] = useState(0);

  const load = useCallback(() => {
    fetch("/api/notifications", { credentials: "include" })
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!data || !Array.isArray(data.items)) return;
        const next: CenterNotification[] = data.items;
        const urgent = next.filter(item => item.tone === "action" || item.tone === "alert");
        if (known.current) {
          const arrived = urgent.filter(item => !known.current!.has(item.id));
          if (arrived.length) {
            setToast(arrived[0]);
            setToastMore(arrived.length - 1);
            /* طلباتُ الأساتذة يحملها تنبيهُ الجوال إن فُعّل هنا (PushCard): لا تنبيهَ ثانٍ من اللسان. */
            const desk = pushActiveHere(userKey) ? arrived.filter(item => !item.id.startsWith("request:")) : arrived;
            try {
              if (desk.length && document.hidden && "Notification" in window && Notification.permission === "granted") {
                new Notification("القرار الأكاديمي", { body: desk[0].title, tag: desk[0].id });
              }
            } catch { /* المتصفّح يمنع — يكفي الجرس */ }
          }
        }
        known.current = new Set(next.map(item => item.id));
        setItems(next);
        /* ما قُرئ على جهازٍ آخر يصل هنا مقروءاً. وفي أوّل قراءة، ما قُرئ على
           هذا الجهاز قبل أن يحفظه الخادم يُرسل إليه مرّةً واحدة. */
        const fromServer = new Set<string>(Array.isArray(data.seen) ? data.seen.map(String) : []);
        if (!synced.current) {
          synced.current = true;
          let stored: unknown = [];
          try { stored = JSON.parse(localStorage.getItem(`notify-seen:${userKey}`) || "[]"); } catch { stored = []; }
          const here = new Set((Array.isArray(stored) ? stored : []).map(String));
          sendSeen(next.map(item => seenKey(item)).filter(key => here.has(key) && !fromServer.has(key)));
        }
        if (fromServer.size) setSeen(previous => {
          const merged = new Set([...previous, ...fromServer]);
          if (merged.size === previous.size) return previous;
          try { localStorage.setItem(`notify-seen:${userKey}`, JSON.stringify([...merged].slice(-SEEN_LIMIT))); } catch { /* تفضيلٌ لا أكثر */ }
          return merged;
        });
      })
      .catch(() => undefined);
  }, [userKey, sendSeen]);

  /* الجرسُ ينام مع اللسان (pageAwake.ts): لسانٌ منسيٌّ في الخلفية كان يسأل كل
     دقيقة ويُبقي خيطاً مفتوحاً طوال الليل، وكلُّ سؤالٍ يقرأ الفصل. يبقى مستيقظاً
     دقيقةً بعد الإخفاء (فيصل تنبيهُ سطح المكتب لما يجري حينها)، ثم ينام، ويسأل
     فورَ عودة اللسان. */
  const pageAwake = usePageAwake();
  useEffect(() => {
    if (!pageAwake) return;
    load();
    /* احتياطٌ بطيء لما لا تُعلن عنه نبضة — موعدٌ يمرّ، رادارٌ يتجدّد وحده. كانت
       القراءةُ كل دقيقة لأنها كانت الطريقَ الوحيد إن انقطع الخيط، وكلُّ قراءةٍ
       تقرأ الفصل؛ والنبضةُ اليوم لا تنقطع بانقطاع خيط. */
    const timer = window.setInterval(load, 5 * 60_000);
    window.addEventListener("focus", load);
    /* النبضةُ الحيّة (utils/livePulse.ts): سؤالٌ قصيرٌ كل ثوانٍ بدل خيطٍ مفتوحٍ
       طوال اليوم. الخادم يقول «تغيّر شيء» فيُسأل الجرس — طلبُ أستاذ، إرجاعٌ،
       اعتماد — والقراءةُ نفسها كما كانت. */
    let pending = 0;
    const soon = () => { window.clearTimeout(pending); pending = window.setTimeout(load, 700); };
    const stopPulse = onLiveSignal(["notify", "schedules"], soon);
    return () => {
      window.clearInterval(timer); window.clearTimeout(pending);
      window.removeEventListener("focus", load);
      stopPulse();
    };
  }, [load, pageAwake]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 9000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /* الجرسُ يتنحّى لكل نافذةٍ مفتوحة فوق الصفحة (03-shell.css). حيث يعرف المحرّكُ
     :has() لا يعمل هذا شيئاً؛ وحيث لا يعرفه يكتب العلامةَ على <html> بنفسه. */
  useEffect(() => followOpenDialogs(), []);

  /* لُمس تنبيهُ الجوال واللسانُ مفتوح: يفتح عاملُ التنبيهات اللسانَ ويطلب الصفحة،
     فتُفتح هنا بلا إعادة تحميل (App يقرأ المسار من popstate). */
  useEffect(() => listenForPushOpen(path => {
    setOpen(false);
    if (window.location.pathname + window.location.search === path) return;
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }), []);

  /* عنوانُ النافذة يحمل العدد: من فتح النظامَ في لسانٍ جانبيٍّ يراه دون أن يعود إليه. */
  const mineCount = items.filter(item => item.tone === "alert" || item.tone === "action").length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
    const unread = items.filter(item => (item.tone === "alert" || item.tone === "action") && !seen.has(seenKey(item))).length;
    document.title = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
  }, [items, seen]);

  useEffect(() => {
    if (!open) return;
    load();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); bellRef.current?.focus(); } };
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !bellRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open, load]);

  /* المقروءُ ما ضُغط عليه وحده، أو ما قُرئ كلُّه بالزرّ الصامت أعلى اللوحة:
     فتحُ الجرس وحده لا يُسقط علامةَ «جديد» عن شيءٍ لم يُنظر فيه. */
  /* «المقروء» يُحفظ بمفتاح الفصل (seenKey): إشعارُ الفصل الماضي لا يُخفي إشعار
     هذا الفصل ذي المعرّف نفسه. الضغطة ترسل ما لم يُقرأ بعد وحده، و«قراءة الكل»
     ترسل القائمة كلها فتبقى إشعاراتها الحاضرة أحدثَ ما حُفظ. */
  const markRead = useCallback((keys: string[], refresh = false) => {
    const unseen = keys.filter(key => !seenRef.current.has(key));
    setSeen(previous => {
      const next = new Set([...previous, ...keys]);
      if (next.size === previous.size) return previous;
      try { localStorage.setItem(`notify-seen:${userKey}`, JSON.stringify([...next].slice(-SEEN_LIMIT))); } catch { /* تفضيلٌ لا أكثر */ }
      return next;
    });
    sendSeen(refresh ? keys : unseen);
  }, [userKey, sendSeen]);

  const mine = mineCount;
  const fresh = items.filter(item => !seen.has(seenKey(item))).length;
  /* رقمُ الجرس هو المطلوبُ منك الذي لم تقرأه بعد: يقلّ مع كل إشعارٍ تضغطه ويختفي بـ«قراءة الكل»،
     ويعود إن جدّ أمرٌ جديد. */
  const unreadMine = items.filter(item => (item.tone === "alert" || item.tone === "action") && !seen.has(seenKey(item))).length;
  const groups = useMemo(() => GROUPS
    .map(group => ({ ...group, rows: items.filter(item => group.tones.includes(item.tone)) }))
    .filter(group => group.rows.length), [items]);

  /* على سطح الصفحة لا داخلها: لوحةٌ تُرسم داخل الغلاف تختفي خلف بطاقاتٍ
     لها طبقاتُها الخاصة — كما وقع خلف مرشّحات «الجدول الدراسي». */
  if (typeof document === "undefined") return null;
  return createPortal((
    <>
      <button
        ref={bellRef}
        type="button"
        className="notify-bell no-print"
        data-fresh={fresh > 0 ? "true" : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadMine ? `الإشعارات — ${unreadMine} غير مقروء` : "الإشعارات"}
        title="الإشعارات"
        data-guide-ignore="مركز الإشعارات يعرض ما بقي ولا يعدّل البيانات"
        onClick={() => {
          setOpen(value => !value);
          setToast(null);
          /* الإذنُ يُطلب من مفتاح «فعّل التنبيهات على جوالك» داخل اللوحة وحده، لا عند فتحها. */
        }}
      >
        <Bell aria-hidden="true" />
        {unreadMine ? <b className="notify-count">{unreadMine > 99 ? "99+" : unreadMine}</b> : fresh ? <i className="notify-dot" aria-hidden="true" /> : null}
      </button>
      {/* لوحةُ الجرس وحدها من الحوارات لا تُعلن aria-modal: لو أعلنت لتنحّى الجرسُ
          الذي يفتحها ويغلقها (src/utils/dialogLayer.ts). */}
      {open ? (
        <div ref={panelRef} className="notify-panel no-print" role="dialog" aria-label="مركز الإشعارات">
          <header>
            <div>
              <strong>الإشعارات</strong>
              <small>{mine ? `${countOf(mine, AR.matter)} ${nounFor(mine, AR.waitsYouVerb)}` : "لا شيء مطلوبٌ منك الآن"}</small>
            </div>
            <span className="notify-actions">
              {fresh ? (
                <button type="button" className="notify-read-all" aria-label="تعليم الكل كمقروء" title="تعليم الكل كمقروء" data-guide-ignore="تعليم الإشعارات كمقروءة تفضيلٌ لصاحب الحساب على أجهزته كلها ولا يعدّل البيانات" onClick={() => markRead(items.map(item => seenKey(item)), true)}><CheckCheck aria-hidden="true" /></button>
              ) : null}
              <button type="button" aria-label="إغلاق" data-guide-ignore="إغلاق لوحة الإشعارات لا يعدّل البيانات" onClick={() => setOpen(false)}><X aria-hidden="true" /></button>
            </span>
          </header>
          <PushCard userKey={userKey} />
          <ScheduleLiveSettings />
          {groups.length ? groups.map(group => (
            <section key={group.id} aria-label={group.label}>
              <h3>{group.label} <span>{group.rows.length}</span></h3>
              <ul>
                {group.rows.map(item => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="notify-item"
                      data-guide-ignore="فتح الشاشة التي يخصّها الإشعار — تنقّلٌ لا يعدّل البيانات"
                      data-tone={item.tone}
                      data-read={seen.has(seenKey(item)) ? "true" : undefined}
                      onClick={() => { markRead([seenKey(item)]); if (item.view) { focusOn(item); setOpen(false); onNavigate(item.view); } }}
                    >
                      <span className="notify-icon">{ICON[item.tone]}</span>
                      <span className="notify-text">
                        <strong>{item.title}{!seen.has(seenKey(item)) ? <em>جديد</em> : null}</strong>
                        {item.detail ? <small>{item.detail}</small> : null}
                        {item.at ? <time dateTime={item.at}>{when(item.at)}</time> : null}
                      </span>
                      {item.view ? <ChevronLeft className="notify-go" aria-hidden="true" /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )) : (
            <p className="notify-empty"><CheckCircle2 aria-hidden="true" /> كل شيءٍ على ما يرام — لا إشعارات.</p>
          )}
        </div>
      ) : null}
      {toast && !open ? (
        <div className="notify-toast no-print" role="status" aria-live="polite" data-tone={toast.tone}>
          <button
            type="button"
            className="notify-toast-body"
            data-guide-ignore="فتح الشاشة التي يخصّها الإشعار الجديد — تنقّلٌ لا يعدّل البيانات"
            onClick={() => { const view = toast.view; markRead([seenKey(toast)]); focusOn(toast); setToast(null); if (view) onNavigate(view); else setOpen(true); }}
          >
            <span className="notify-icon">{ICON[toast.tone]}</span>
            <span className="notify-text">
              <small className="notify-toast-kicker">وصل الآن{toastMore ? ` · و${toastMore} غيره` : ""}</small>
              <strong>{toast.title}</strong>
              {toast.detail ? <small>{toast.detail}</small> : null}
            </span>
          </button>
          <button type="button" className="notify-toast-close" aria-label="إخفاء" data-guide-ignore="إخفاء الإشعار العائم" onClick={() => setToast(null)}><X aria-hidden="true" /></button>
        </div>
      ) : null}
    </>
  ), document.body);
}
