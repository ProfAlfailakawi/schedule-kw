/**
 * ── «منذ متى؟» في «تغييرات الجدول» ──────────────────────────────────────────
 *
 * التسجيلُ يُبلَّغ شفهياً والقسمُ يعدّل سريعاً — أحياناً في الساعة الأخيرة. فيختار
 * القارئ لحظةً، فيرى ما حُذف وأُضيف وعُدّل منذها (الحصيلةُ الصافية: ما أُعيد
 * يختفي، وما نُقل مرّتين يُرى من أوّل مكانه إلى آخره)، ويطبعه للتسجيل بالورقة
 * الرسمية نفسها («تقرير تغييرات الجدول») وفي ترويستها سطرُ الفترة وحده.
 *
 * عرضٌ وقراءةٌ فقط: لا يكتب شيئاً. والاختيارُ يُحفظ لكل مستخدمٍ على هذا الجهاز.
 */
import React, { useState } from "react";
import { AlertTriangle, CalendarClock, History, Printer } from "lucide-react";
import { PrintPortal } from "./ui";
import AuthorityPdfReport, { type AuthorityReport } from "./AuthorityPdfReport";
import { AUTHORITY_BASELINE_LABEL } from "../utils/approvalScope";
import { kuwaitDayInput, kuwaitMomentLabel, sincePrintLine, type ChangesSinceChoice } from "../utils/changesBaseline";
import type { SincePrint } from "../utils/changesSincePrint";
import { showPwaPrintHelp } from "../utils/pwaPrintHelp";
import { canExecCommandPrint, stampPrintEngine } from "../utils/printEngine";
import { clearPrintFit, fitPrintPages } from "../utils/printFit";

export interface SinceInfo { from: string; truncated: boolean; oldestAt: string | null }

/** يطبع ورقة «تقرير تغييرات الجدول» الموجودةَ في الصفحة بسمات المطبعة نفسها، ولا ترفعها إلا بعد الطباعة. */
function printAuthoritySheet() {
  if (showPwaPrintHelp()) return;
  const root = document.documentElement;
  const scope = document.getElementById("app-print-root") || document;
  const originalTitle = document.title;
  document.title = "SCHEDULE · تقرير تغييرات الجدول";
  root.dataset.printKind = "authority-pdf";
  const unstamp = stampPrintEngine(root);
  fitPrintPages(scope);
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener("afterprint", later);
    window.removeEventListener("pointerdown", done, true);
    window.removeEventListener("keydown", done, true);
    if (root.dataset.printKind === "authority-pdf") delete root.dataset.printKind;
    unstamp();
    clearPrintFit(scope);
    document.title = originalTitle;
  };
  /* Safari على iPhone قد يبعث afterprint والمعاينةُ لم تُرسم: تُرفع السماتُ عند عودة القارئ إلى الصفحة. */
  const later = () => {
    window.addEventListener("pointerdown", done, { capture: true, once: true });
    window.addEventListener("keydown", done, { capture: true, once: true });
  };
  window.addEventListener("afterprint", later, { once: true });
  let invoked = false;
  if (canExecCommandPrint() && typeof document.execCommand === "function") { try { invoked = document.execCommand("print"); } catch { invoked = false; } }
  if (!invoked) { try { window.print(); } catch { done(); } }
}

export default function ChangesSinceBar({
  choice, activeSource, authorityAvailable, since, sincePrint, termName, collegeName, sectionName, onChoose,
}: {
  choice: ChangesSinceChoice;
  /** مصدرُ الأساس كما ردّه الخادم: يحكم أيُّ الرقاقتين القديمتين نشطة. */
  activeSource?: string;
  authorityAvailable: boolean;
  since?: SinceInfo;
  sincePrint?: SincePrint;
  termName: string;
  collegeName: string;
  sectionName: string;
  onChoose: (next: ChangesSinceChoice) => void;
}) {
  const [cardOpen, setCardOpen] = useState(false);
  const today = kuwaitDayInput();
  const [day, setDay] = useState(choice.mode === "custom" && choice.day ? choice.day : today);
  const [time, setTime] = useState(choice.mode === "custom" && choice.time ? choice.time : "08:00");
  const timed = choice.mode === "today" || choice.mode === "hour" || choice.mode === "custom";
  const active = (mode: ChangesSinceChoice["mode"]) => {
    if (mode === "today" || mode === "hour" || mode === "custom") return choice.mode === mode;
    if (timed) return false;
    return mode === "authority" ? activeSource === "authority" : activeSource !== "authority";
  };
  /* خصائصُ الرقاقة؛ وسببُ تجاهل المرشد يُكتب نصّاً عند كل رقاقة (scripts/guide-audit.mjs). */
  const chipProps = (mode: ChangesSinceChoice["mode"], onClick?: () => void) => ({
    type: "button" as const,
    className: "changes-since-chip",
    "data-active": active(mode) || undefined,
    "aria-pressed": active(mode),
    onClick: onClick || (() => { setCardOpen(false); onChoose({ mode }); }),
  });
  const counts = sincePrint?.counts;
  /* سجلٌّ لا يصل إلى اللحظة المطلوبة: الورقةُ تقول من أين تبدأ فعلاً، لا ما طُلب. */
  const periodLine = since ? sincePrintLine(since.truncated && since.oldestAt ? since.oldestAt : since.from) : null;

  return (
    <section className="changes-since" aria-label="منذ متى؟">
      <div className="changes-since-head">
        <span className="changes-since-title"><History aria-hidden="true" /> منذ متى؟</span>
        <div className="changes-since-chips" role="group" aria-label="أساس المقارنة">
          <button {...chipProps("today")} data-guide-ignore="عرض التغييرات منذ بداية اليوم بتوقيت الكويت — عرضٌ لا فعل">اليوم</button>
          <button {...chipProps("hour")} data-guide-ignore="عرض التغييرات في الساعة الأخيرة — عرضٌ لا فعل">منذ ساعة</button>
          <button {...chipProps("round")} data-guide-ignore="المقارنة بما رآه التسجيل آخر مرّة — عرضٌ لا فعل">منذ آخر مراجعة</button>
          {authorityAvailable ? (
            <button {...chipProps("authority")} data-guide-ignore="المقارنة بوثيقة الهيئة المعتمدة — عرضٌ لا فعل">{AUTHORITY_BASELINE_LABEL}</button>
          ) : null}
          <button {...chipProps("custom", () => setCardOpen(open => !open))} aria-expanded={cardOpen} data-guide-ignore="يفتح بطاقة اختيار يومٍ ووقت — عرضٌ لا فعل">
            <CalendarClock aria-hidden="true" /> تاريخ آخر…
          </button>
        </div>
      </div>

      {cardOpen ? (
        <form
          className="changes-since-card"
          onSubmit={event => { event.preventDefault(); if (!day || !time) return; setCardOpen(false); onChoose({ mode: "custom", day, time }); }}
        >
          <label className="changes-since-field">
            <span>اليوم</span>
            <input type="date" dir="ltr" value={day} max={today} required onChange={event => setDay(event.target.value)} />
          </label>
          <label className="changes-since-field">
            <span>الوقت (بتوقيت الكويت)</span>
            <input type="time" dir="ltr" value={time} required onChange={event => setTime(event.target.value)} />
          </label>
          <button type="submit" className="changes-since-show" data-guide-ignore="يعرض التغييرات منذ اليوم والوقت المختارين — عرضٌ لا فعل">اعرض</button>
        </form>
      ) : null}

      {since ? (
        <div className="changes-since-line" data-since-line>
          <p>
            <strong>التغييرات منذ {kuwaitMomentLabel(since.from)}</strong>
            {counts ? (
              <span className="changes-since-counts">
                {" — "}<b>محذوف {counts.deleted}</b>{" · "}<b>مضاف {counts.added}</b>{" · "}<b>معدّل {counts.changed}</b>
              </span>
            ) : null}
          </p>
          {sincePrint ? (
            <button type="button" className="changes-since-print" onClick={printAuthoritySheet} data-guide-ignore="طباعة تقرير تغييرات الجدول لهذه الفترة — قراءةٌ لا تكتب شيئاً">
              <Printer aria-hidden="true" /> طباعة
            </button>
          ) : null}
        </div>
      ) : null}
      {/* إنذارٌ يبقى ما بقي الوضع، لا رسالةٌ تختفي وحدها (Notice): من يطبع يجب أن يراه. */}
      {since?.truncated ? (
        <p className="changes-since-warning" role="status">
          <AlertTriangle aria-hidden="true" />
          <span>سجلّ التعديلات المحفوظ لا يصل إلى هذا الوقت؛ أقدم نقطة متاحة: {since.oldestAt ? kuwaitMomentLabel(since.oldestAt) : "—"}. فالمعروض ما تغيّر منذ تلك النقطة.</span>
        </p>
      ) : null}

      {since && sincePrint ? (
        <PrintPortal className="authority-pdf-print-host">
          <AuthorityPdfReport
            report={{ draftId: "", name: "", sourceFileName: "", counts: sincePrint.counts, rows: sincePrint.rows as unknown as AuthorityReport["rows"] }}
            termName={termName}
            collegeName={collegeName}
            sectionName={sectionName}
            sectionCode={sincePrint.sectionCode}
            courseById={new Map(sincePrint.courses.map(course => [course.AdCourseId, course as any]))}
            departmentKeyBySection={new Map(Object.entries(sincePrint.departmentKeys).map(([id, key]) => [Number(id), key]))}
            instructorById={new Map(sincePrint.instructors.map(person => [person.AdInstructorId, person as any]))}
            visitingIds={new Set(sincePrint.visitingIds)}
            periodLine={periodLine}
          />
        </PrintPortal>
      ) : null}
    </section>
  );
}
