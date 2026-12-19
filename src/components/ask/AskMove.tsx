/**
 * ── أمرُ نقلٍ بالكلام: معاينةٌ ثم تأكيدٌ باليد ─────────────────────────────────────
 *
 * «انقل 101 إلى 11:00» لا يكتب شيئاً. تُعرض صورةُ ما قبل وما بعد وجودةُ الجدول في الحالتين وما يعترض،
 * ولا يُنفَّذ إلا بضغطةٍ ثانيةٍ على «اعتمد النقل»، عبر الباب نفسه الذي يمرّ منه السحبُ بالفأرة
 * (/api/schedules/move-batch) فتحميه قواعدُ التعارض نفسها.
 */
import React, { useEffect, useState } from "react";
import { ArrowLeft, Check, ShieldAlert } from "lucide-react";
import { readSharedScope } from "../../utils/sharedScope";

type Preview = {
  course: string; code: string; section: string; instructor: string; room: string;
  before: { days: string; start: string; end: string; score?: number };
  after: { days: string; start: string; end: string; score?: number };
};
type State = { phase: "loading" } | { phase: "ready"; preview: Preview; move: any; canApply: boolean; blocked: string }
  | { phase: "note"; text: string } | { phase: "done" } | { phase: "failed"; text: string };

async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data?.error || "تعذّر التنفيذ"));
  return data;
}

export default function AskMove({ q, userId }: { q: string; userId: number }) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setState({ phase: "loading" });
    const scope = readSharedScope(userId);
    if (!scope.collegeId || !scope.sectionId || !scope.termId) {
      setState({ phase: "note", text: "افتح الجدول واختر القسم والفصل مرة، ثم أعد أمر النقل." });
      return;
    }
    post("/api/intelligence/nl-schedule", { collegeId: scope.collegeId, sectionId: scope.sectionId, termId: scope.termId, q })
      .then(data => {
        if (!live) return;
        if (!data.ok || !data.preview || !data.move) setState({ phase: "note", text: String(data.hint || "ما قدرت أجهّز المعاينة.") });
        else setState({ phase: "ready", preview: data.preview, move: data.move, canApply: Boolean(data.canApply), blocked: String(data.blockedReason || "") });
      })
      .catch(error => live && setState({ phase: "failed", text: String(error?.message || "تعذّر التجهيز") }));
    return () => { live = false; };
  }, [q, userId]);

  if (state.phase === "loading") return <div className="ask-move ask-move-wait"><span className="ask-dots" aria-hidden="true"><i /><i /><i /></span>أجهّز المعاينة…</div>;
  if (state.phase === "note" || state.phase === "failed") return <p className="ask-move-note" role="status">{state.text}</p>;
  if (state.phase === "done") return <div className="ask-move ask-move-done" role="status"><Check aria-hidden />تم النقل. افتح الجدول وتأكد.</div>;

  const { preview, move, canApply, blocked } = state;
  const scoreUp = (preview.after.score ?? 0) >= (preview.before.score ?? 0);
  const apply = async () => {
    setBusy(true);
    try { await post("/api/schedules/move-batch", { strict: false, moves: [move] }); setState({ phase: "done" }); }
    catch (error: any) { setState({ phase: "failed", text: String(error?.message || "تعذّر النقل") }); }
    finally { setBusy(false); }
  };
  return (
    <div className="ask-move">
      <header><strong>{preview.course}</strong><small>{preview.code} · شعبة {preview.section}{preview.instructor ? ` · ${preview.instructor}` : ""}</small></header>
      <div className="ask-move-pair">
        <div className="before"><small>قبل</small><b>{preview.before.days}</b><time dir="ltr">{preview.before.start}–{preview.before.end}</time></div>
        <ArrowLeft aria-hidden />
        <div className="after"><small>بعد</small><b>{preview.after.days}</b><time dir="ltr">{preview.after.start}–{preview.after.end}</time></div>
      </div>
      {typeof preview.before.score === "number" && typeof preview.after.score === "number" ? (
        <p className={`ask-move-score ${scoreUp ? "up" : "down"}`}>جودة الجدول <b>{preview.before.score}</b> ← <b>{preview.after.score}</b></p>
      ) : null}
      {!canApply ? <p className="ask-move-block"><ShieldAlert aria-hidden />{blocked || "في النقل ما يمنعه."}</p> : null}
      <button data-guide-ignore="جزء من نافذة ابحث أو اسأل؛ تشرحها جولة البحث الشامل" type="button" className="ask-open" disabled={!canApply || busy} onClick={apply}>
        <span>{busy ? "جارٍ النقل…" : "اعتمد النقل"}</span><Check aria-hidden />
      </button>
    </div>
  );
}
