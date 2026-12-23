/**
 * ── «استيراد من ملف» في «الأساتذة» بأدوات الجدول ─────────────────────────────────
 * Excel أو PDF ← معاينةٌ لا تكتب شيئاً ← الخطأُ أحمرُ في مكانه وتصحيحُه بضغطة ← اعتمادٌ واحد لا يُفتح وفي الملف خطأ.
 * القراءةُ والقواعد في الخادم (rosterImportRoutes)؛ والاعتمادُ على دفعاتٍ ليُرى تقدّمُه ولا يضيع ما حُفظ.
 */
import React, { useRef, useState } from "react";
import { CircleCheck, Download, Loader2, Undo2, Upload, WandSparkles, X } from "lucide-react";
import type { AcademicRank } from "../types";
import { AR, countOf, oblique } from "../utils/arabicCount";
import { isRosterRowReady, isRosterRowWrong, readRosterMobile, type RosterPlanRow } from "../utils/rosterImport";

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
  const [plan, setPlan] = useState<RosterPlanRow[] | null>(null);
  /* من جاء هاتفُه خطأً تبقى خانتُه مفتوحةً وهو يكتب؛ ومن استُبعد يُعاد بضغطة. */
  const [phoneLines, setPhoneLines] = useState<number[]>([]);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [tab, setTab] = useState<Tab>("add");
  const [busy, setBusy] = useState<"" | "read" | "save">("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [outcome, setOutcome] = useState<{ done: number; failed: Failed[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const query = `collegeId=${collegeId}&sectionId=${sectionId}`;

  const pick = async (chosen: File) => {
    setBusy("read"); setError(""); setOutcome(null); setPlan(null); setExcluded([]);
    try {
      const response = await fetch(`${P}/preview?${query}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/octet-stream" }, body: await chosen.arrayBuffer() });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّرت قراءة الملف");
      const read = data.rows as RosterPlanRow[], next = [...read.filter(isRosterRowWrong), ...read.filter(row => !isRosterRowWrong(row))];
      setPlan(next); setPhoneLines(next.filter(row => row.needsMobile).map(row => row.line)); setWarning(String(data.warning || ""));
      setTab(TABS.find(entry => next.some(row => (entry.of as readonly string[]).includes(row.decision)))?.key || "add");
    } catch (e: any) { setError(e?.message || "تعذّرت قراءة الملف"); } finally { setBusy(""); }
  };
  /* الناقصُ يُحسب مما كُتب الآن: اختيارُ الدرجة أو كتابةُ الاسم يُكمل الصفَّ فوراً. */
  const edit = (change: (row: RosterPlanRow) => Partial<RosterPlanRow> | null) => setPlan(current => current && current.map(row => {
    const part = change(row);
    if (!part) return row;
    const next = { ...row, ...part };
    return { ...next, needsRank: row.needsRank && !next.rankId, needsName: next.decision === "new" && next.name.trim().length < 3 };
  }));
  const editRow = (line: number, change: Partial<RosterPlanRow>) => edit(row => (row.line === line ? change : null));
  /* الكلمةُ الخطأ نفسُها في صفوفٍ أخرى تُصلَح معها: «professor» مرةً واحدة. */
  const chooseRank = (from: RosterPlanRow, rankId: string) => edit(row => (row.line === from.line || (from.needsRank && row.needsRank && from.rankText && row.rankText === from.rankText) ? { rankId } : null));
  const phoneOf = (text: string): Partial<RosterPlanRow> => { const read = readRosterMobile(text); return { mobileText: text, mobile: read.mobile, needsMobile: !read.ok, mobileWhy: read.why, mobileFix: read.fix }; };
  const rows = plan && plan.map(row => (excluded.includes(row.line) ? { ...row, decision: "skip" as const, note: "استبعدته." } : row));
  const wrong = (rows || []).filter(isRosterRowWrong), fixable = wrong.filter(row => (row.needsRank && row.rankFix) || (row.needsMobile && row.mobileFix));
  const fixAll = () => { const lines = fixable.map(row => row.line); edit(row => (lines.includes(row.line) ? { ...(row.needsRank && row.rankFix ? { rankId: row.rankFix } : {}), ...(row.needsMobile && row.mobileFix ? phoneOf(row.mobileFix) : {}) } : null)); };
  const rankName = (id: string) => ranks.find(rank => rank.id === id)?.name || "";
  const wanting = wrong.filter(row => row.needsRank && !row.rankText);
  const ready = (rows || []).filter(isRosterRowReady);

  const approve = async () => {
    if (!ready.length || wrong.length || busy) return;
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
    setOutcome({ done, failed }); setPlan(null); setBusy("");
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
          <button key={entry.key} type="button" aria-pressed={tab === entry.key} data-bad={entry.key === "out" && rows.some(row => row.decision === "invalid") ? "" : undefined} onClick={() => setTab(entry.key)} data-guide-ignore="تصفية معاينة الاستيراد — لا يغيّر بياناً">{entry.label}<b>{entry.count}</b></button>)}
      </div>
      {tab === "add" && wrong.length ? <div className="roster-imp-alert" role="alert">
        <strong>خطأ في بيانات {countOf(wrong.length, oblique(AR.instructor))}</strong><span>صحّح الأحمر ليُفتح الاعتماد.</span>
        {fixable.length > 1 ? <button type="button" disabled={busy !== ""} onClick={fixAll} data-guide-ignore="يطبّق التصحيح المقترح على كل صفٍّ أحمر له مقترح؛ لا يحفظ شيئاً"><WandSparkles aria-hidden="true" />صحّح المقترح ({fixable.length})</button> : null}
      </div> : null}
      {tab === "add" && wanting.length > 1 ? <label className="roster-imp-all">
        <span>درجةٌ واحدة لمن بلا درجة ({wanting.length})</span>
        <select value="" disabled={busy !== ""} onChange={event => { const rankId = event.target.value; const lines = wanting.map(row => row.line); edit(row => (lines.includes(row.line) ? { rankId } : null)); }}>
          <option value="" disabled>اختر الدرجة</option>
          {ranks.map(rank => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
        </select>
      </label> : null}
      <ul className="roster-imp-list">
        {shown.map(row => {
          const editable = row.decision === "new", picksRank = ranks.length > 0 && (row.decision === "new" || (row.decision === "join" && (row.needsRank || Boolean(row.rankId))));
          const bad = isRosterRowWrong(row), out = excluded.includes(row.line), hasPhone = tab === "add" && phoneLines.includes(row.line);
          return <li key={row.line} data-state={bad || row.decision === "invalid" ? "bad" : tab === "add" ? "ok" : undefined}>
            {bad || out ? <button type="button" className="roster-imp-drop" disabled={busy !== ""} aria-label={out ? `أعد ${row.name || "الصف"}` : `استبعد ${row.name || "الصف"}`} title={out ? "أعده" : "استبعده"}
              onClick={() => setExcluded(current => (out ? current.filter(line => line !== row.line) : [...current, row.line]))} data-guide-ignore="يستبعد هذا الصفَّ من الاستيراد أو يعيده؛ لا يحفظ شيئاً">{out ? <Undo2 aria-hidden="true" /> : <X aria-hidden="true" />}</button> : null}
            {editable ? <input value={row.name} maxLength={120} disabled={busy !== ""} aria-label={`اسم صاحب الرقم ${row.civil}`} placeholder="اكتب الاسم *" aria-invalid={row.needsName || undefined} onChange={event => editRow(row.line, { name: event.target.value })} /> : <strong>{row.name || "بلا اسم"}</strong>}
            <small><bdi dir="ltr">{row.civil || "—"}</bdi>{row.mobile && !hasPhone ? <> · <bdi dir="ltr">{row.mobile}</bdi></> : null}</small>
            {picksRank && row.needsRank ? <p className="roster-imp-why"><span>{row.rankText ? <>«<bdi>{row.rankText.slice(0, 30)}</bdi>» ليست من درجات النظام.</> : "بلا درجة علمية."}</span>
              {row.rankFix ? <button type="button" disabled={busy !== ""} onClick={() => chooseRank(row, row.rankFix)} data-guide-ignore="يضع الدرجة المقترحة من درجات النظام؛ لا يحفظ شيئاً">اجعلها «{rankName(row.rankFix)}»</button> : null}</p> : null}
            {picksRank ? <select value={row.rankId} disabled={busy !== ""} aria-label={`درجة ${row.name}`} aria-invalid={row.needsRank || undefined} onChange={event => chooseRank(row, event.target.value)}>
              <option value="" disabled>اختر الدرجة *</option>
              {ranks.map(rank => <option key={rank.id} value={rank.id}>{rank.name}</option>)}
            </select> : null}
            {hasPhone && row.needsMobile ? <p className="roster-imp-why"><span>{row.mobileWhy}</span>
              {row.mobileFix ? <button type="button" disabled={busy !== ""} onClick={() => editRow(row.line, phoneOf(row.mobileFix))} data-guide-ignore="يضع الهاتف بثمانية أرقام إنجليزية كما ظهر في الملف؛ لا يحفظ شيئاً">اجعله <bdi dir="ltr">{row.mobileFix}</bdi></button> : null}</p> : null}
            {hasPhone ? <input value={row.mobileText} dir="ltr" inputMode="numeric" maxLength={30} disabled={busy !== ""} aria-label={`هاتف ${row.name}`} aria-invalid={row.needsMobile || undefined} placeholder="99887766"
              onChange={event => editRow(row.line, phoneOf(event.target.value))} /> : null}
            {row.note ? <small className="roster-imp-note">{row.note}</small> : null}
          </li>;
        })}
      </ul>
      <div className="cap-imp-actions">
        {ready.length ? <button type="button" className="btn btn-primary" disabled={busy !== "" || wrong.length > 0} onClick={() => void approve()} data-guide-ignore="يضيف المكتملين المعروضين إلى القسم مرةً واحدة">
          {busy === "save" ? `يحفظ ${progress} من ${ready.length}…` : `اعتمد ${countOf(ready.length, oblique(AR.instructor))}`}</button> : null}
        {!ready.length && !wrong.length ? <p className="cap-imp-none">لا جديد في الملف.</p> : null}
      </div>
    </div> : null}

    {outcome ? <div className="cap-imp-card" role="status">
      <div className="cap-imp-top"><span className="cap-imp-badge"><CircleCheck aria-hidden="true" /></span>
        <div className="cap-imp-copy"><strong>{outcome.done ? `حُفظ ${countOf(outcome.done, AR.instructor)}` : "لم يُحفظ أحد"}</strong>{outcome.failed.length ? <small>تعذّر {countOf(outcome.failed.length, AR.instructor)}</small> : null}</div></div>
      {outcome.failed.length ? <ul className="roster-imp-list">{outcome.failed.map(row => <li key={row.line} data-state="bad"><strong>{row.name || "بلا اسم"}</strong><small className="roster-imp-note">{row.note}</small></li>)}</ul> : null}
    </div> : null}
  </section>;
}
