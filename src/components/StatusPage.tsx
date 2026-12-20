import { Compass, Link2Off, LockKeyhole } from "lucide-react";
import "../styles/status-page.css";

export type StatusKind = "missing" | "denied" | "incomplete";

const COPY: Record<StatusKind, { title: string; line: string; Icon: typeof Compass }> = {
  missing: { title: "هذه الصفحة غير موجودة", line: "ربما تغيّر الرابط أو كُتب بشكل غير صحيح.", Icon: Compass },
  denied: { title: "لا صلاحية لك هنا", line: "هذه الشاشة ليست ضمن صلاحيات حسابك.", Icon: LockKeyhole },
  incomplete: { title: "الرابط غير مكتمل", line: "ينقصه القسم أو الفصل. افتحه من الشاشة التي نسخته منها.", Icon: Link2Off },
};

/** حالة هادئة بكلمات قليلة: عنوان، سطر، وزر واحد يعيد إلى الرئيسية. */
export default function StatusPage({ kind, onHome }: { kind: StatusKind; onHome?: () => void }) {
  const { title, line, Icon } = COPY[kind];
  return (
    <section className="status-page" role={kind === "denied" ? "alert" : "status"} data-kind={kind}>
      <div className="status-page-card">
        <span className="status-page-mark" aria-hidden="true"><Icon /></span>
        <h1>{title}</h1>
        <p>{line}</p>
        <button type="button" className="status-page-btn" data-guide-ignore="يعيد إلى الرئيسية من صفحة حالة (رابط ناقص أو غير موجود أو بلا صلاحية)؛ لا يغيّر بيانات" onClick={() => { if (onHome) onHome(); else window.location.assign("/"); }}>
          العودة إلى الرئيسية
        </button>
      </div>
    </section>
  );
}
