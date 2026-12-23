/**
 * ── «استيراد من ملف» في «الأساتذة» بأدوات الجدول ─────────────────────────────────
 * Excel أو PDF ← معاينةٌ لا تكتب شيئاً ← إكمالُ الناقص (درجةٌ أو اسم) ← اعتمادٌ واحد.
 * القراءةُ والقواعد في الخادم (rosterImportRoutes)؛ والاعتمادُ على دفعاتٍ ليُرى تقدّمُه ولا يضيع ما حُفظ.
 */
import React, { useRef, useState } from "react";
import { CircleCheck, Download, Loader2, Upload } from "lucide-react";
import type { AcademicRank } from "../types";
import { AR, countOf } from "../utils/arabicCount";
import { isRosterRowReady, type RosterPlanRow } from "../utils/rosterImport";

const P = "/api/section-roster/import";
const CHUNK = 20;
const TABS = [
  { key: "add", label: "يُضاف", of: ["new", "join", "phone"] },
  { key: "same", label: "في القسم", of: ["same"] },
  { key: "out", label: "لا يُضاف", of: ["skip", "invalid"] },
] as const;
type Tab = (typeof TABS)[number]["key"];
interface Failed { line: number; name: string; note: string }

export default function RosterImportPanel({ collegeId, sectionId, ranks, onSaved, onClose }: {
  collegeId: number; sectionId: number; ranks: AcademicRank[]; onSaved: () => void; onClose: () => void;
}) {
  const [rows, setRows] = useState<RosterPlanRow[] | null>(null);
  const [tab, setTab] = useState<Tab>("add");
  const [busy, setBusy] = useState<"" | "read" | "save">("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [outcome, setOutcome] = useState<{ done: number; failed: Failed[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const query = `collegeId=${collegeId}&sectionId=${sectionId}`;

  const pick = async (chosen: File) => {
    setBusy("read"); setError(""); setOutcome(null); setRows(null);
    try {
      const response = await fetch(`${P}/preview?${query}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/octet-stream" }, body: await chosen.arrayBuffer() });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّرت قراءة الملف");
      const next = data.rows as RosterPlanRow[];
      setRows(next); setWarning(String(data.warning || ""));
      setTab(TABS.find(entry => next.some(row => (entry.of as readonly string[]).includes(row.decision)))?.key || "add");
    } catch (e: any) { setError(e?.message || "تعذّرت قراءة الملف"); } finally { setBusy(""); }
  };
  /* الناقصُ يُحسب مما كُتب الآن: اختيارُ الدرجة أو كتابةُ الاسم يُكمل الصفَّ فوراً. */
  const edit = (line: number, change: Partial<RosterPlanRow>) => setRows(current => current && current.map(row => {
    if (row.line !== line) return row;
    const next = { ...row, ...change };
    return { ...next, needsRank: row.needsRank && !next.rankId, needsName: next.decision === "new" && next.name.trim().length < 3 };
  }));
  const wanting = (rows || []).filter(row => row.needsRank);
  const ready = (rows || []).filter(isRosterRowReady);
  const missing = (rows || []).filter(row => row.needsRank || row.needsName).length;

  const approve = async () => {
    if (!ready.length || busy) return;
    setBusy("save"); setError(""); setProgress(0);
    const failed: Failed[] = [];
    let done = 0;
    for (let at = 0; at < ready.length; at += CHUNK) {
      const chunk = ready.slice(at, at + CHUNK);
      try {
        const response = await fetch(`${P}/apply?${query}`, {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rows: chunk.map(({ line, civil, name, mobile, rankId }) => ({ line, civil, name, mobile, rankId })) }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "تعذّر حفظه.");
        for (const result of data.results) { if (result.done) done++; else failed.push(result); }
      } catch (e: any) { failed.push(...chunk.map(row => ({ line: row.line, name: row.name, note: e?.message || "تعذّر حفظه." }))); }
      setProgress(Math.min(at + CHUNK, ready.length));
    }
    setOutcome({ done, failed }); setRows(null); setBusy("");
    onSaved();
  };

  const shown = (rows || []).filter(row => (TABS.find(entry => entry.key === tab)!.of as readonly string[]).includes(row.decision));
  return <section className="cap-imp" aria-label="استيراد الأساتذة من ملف">
    <input ref={file} type="file" hidden accept=".xlsx,.xls,.pdf,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      data-guide-ignore="اختيار ملف الأساتذة (Excel أو PDF) لمعاينته قبل أي حفظ"
      onChange={event => { const chosen = event.target.files?.[0]; if (chosen) void pick(chosen); event.target.value = ""; }} />
    <div className="cap-imp-bar">
      <button type="button" className={`cap-imp-btn${rows ? "" : " is-main"}`} disabled={busy !== ""} onClick={() => file.current?.click()} data-guide-ignore="يختار ملف الأساتذة ويعرض معاينته؛ لا يحفظ شيئاً">
        {busy === "read" ? <Loader2 className="spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}<span>{busy === "read" ? "يقرأ الملف…" : rows ? "ملف آخر" : "اختر Excel أو PDF"}</span>
      </button>
      {rows ? null : <a className="cap-imp-btn" href={`${P}/template`} download data-guide-ignore="تنزيل نموذج Excel بأعمدة الاسم والرقم المدني والدرجة والهاتف"><Download aria-hidden="true" /><span>نزّل النموذج</span></a>}
      <button type="button" className="cap-imp-btn" disabled={busy === "save"} onClick={onClose} data-guide-ignore="يغلق الاستيراد دون حفظ ما لم يُعتمد">إغلاق</button>
    </div>
    {error ? <p className="cap-imp-error" role="alert">{error}</p> : null}

    {rows ? <div className="cap-imp-card">
      {warning ? <p className="cap-imp-error" role="alert">{warning}</p> : null}
      <div className="cap-gaps-chips cap-imp-tabs" role="group" aria-label="نتيجة المعاينة">
        {TABS.map(entry => ({ ...entry, count: rows.filter(row => (entry.of as readonly string[]).includes(row.decision)).length })).filter(entry => entry.count).map(entry =>
          <button key={entry.key} type="button" aria-pressed={tab === entry.key} onClick={() => setTab(entry.key)} data-guide-ignore="تصفية معاينة الاستيراد — لا يغيّر بياناً">{entry.label}<b>{entry.count}</b></button>)}
      </div>
      {tab === "add" && wanting.length > 1 ? <label className="roster-imp-all">
        <span>درجةٌ واحدة لمن بلا درجة ({wanting.length})</span>
        <select value="" disabled={busy !== ""} onChange={event => { const rankId = event.target.value; wanting.forEach(row => edit(row.line, { rankId })); }}>
          <option value="" disabled>اختر الدرجة</option>
          {ranks.map(rank => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
        </select>
      </label> : null}
      <ul className="roster-imp-list">
        {shown.map(row => {
          const editable = row.decision === "new", picksRank = ranks.length > 0 && (row.decision === "new" || (row.decision === "join" && (row.needsRank || Boolean(row.rankId))));
          return <li key={row.line} data-state={row.decision === "invalid" ? "bad" : row.needsRank || row.needsName ? "wait" : tab === "add" ? "ok" : undefined}>
            {editable ? <input value={row.name} maxLength={120} disabled={busy !== ""} aria-label={`اسم صاحب الرقم ${row.civil}`} placeholder="اكتب الاسم *" onChange={event => edit(row.line, { name: event.target.value })} /> : <strong>{row.name || "بلا اسم"}</strong>}
            <small><bdi dir="ltr">{row.civil || "—"}</bdi>{row.mobile ? <> · <bdi dir="ltr">{row.mobile}</bdi></> : null}</small>
            {picksRank ? <select value={row.rankId} disabled={busy !== ""} aria-label={`درجة ${row.name}`} onChange={event => edit(row.line, { rankId: event.target.value })}>
              <option value="" disabled>{row.rankText ? `«${row.rankText.slice(0, 30)}» ليست في النصاب؛ اختر *` : "اختر الدرجة *"}</option>
              {ranks.map(rank => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
            </select> : null}
            {row.note ? <small className="roster-imp-note">{row.note}</small> : null}
          </li>;
        })}
      </ul>
      <div className="cap-imp-actions">
        {ready.length ? <button type="button" className="btn btn-primary" disabled={busy !== ""} onClick={() => void approve()} data-guide-ignore="يضيف المكتملين المعروضين إلى القسم مرةً واحدة">
          {busy === "save" ? `يحفظ ${progress} من ${ready.length}…` : `اعتمد ${countOf(ready.length, AR.instructor)}`}</button> : null}
        {missing ? <p className="cap-imp-none">{countOf(missing, AR.instructor)} بانتظار الدرجة أو الاسم؛ لا يُحفظ حتى يكتمل.</p> : !ready.length ? <p className="cap-imp-none">لا جديد في الملف.</p> : null}
      </div>
    </div> : null}

    {outcome ? <div className="cap-imp-card" role="status">
      <div className="cap-imp-top"><span className="cap-imp-badge"><CircleCheck aria-hidden="true" /></span>
        <div className="cap-imp-copy"><strong>{outcome.done ? `حُفظ ${countOf(outcome.done, AR.instructor)}` : "لم يُحفظ أحد"}</strong>{outcome.failed.length ? <small>تعذّر {countOf(outcome.failed.length, AR.instructor)}</small> : null}</div></div>
      {outcome.failed.length ? <ul className="roster-imp-list">{outcome.failed.map(row => <li key={row.line} data-state="bad"><strong>{row.name || "بلا اسم"}</strong><small className="roster-imp-note">{row.note}</small></li>)}</ul> : null}
    </div> : null}
  </section>;
}
