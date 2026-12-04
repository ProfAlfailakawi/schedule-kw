/**
 * ── «مستكشف المباني» (امتدادٌ لنبض القاعات) ─────────────────────────────────
 *
 * المكان مبنىً مجسَّم: لمسُ المبنى يفتحه أدواراً، ولمسُ الدور يُريك قاعاته
 * مضاءةً بما يُدرَّس فيها الآن، ولمسُ القاعة بطاقةٌ بمقررها الجاري وحتى متى،
 * وسعتها، وجدول يومها. ويُفتح من الجدول على قاعة الشعبة نفسها.
 *
 * للقراءة وحدها: لا يكتب شيئاً. ويعيش حيث يعيش نبض القاعات (ورشة الجدول) فلا
 * يراه الأستاذ ولا الطالب. على الهاتف خفيف، ومع تقليل الحركة (أو بلا WebGL)
 * مخطّطٌ مسطّح للأدوار بالقراءة نفسها. يُحمَّل كسولاً، ويُفرغ الـGPU عند الإغلاق.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./buildingExplorer.css";
import { PULSE_DAYS, buildPulseModel, clockText, type PulseCourseInput, type PulseDay, type PulseModel, type PulseRegistryInput, type PulseRowInput } from "../../utils/hallPulse";
import { buildExplorer, explorerNow, explorerSky, locateRoom, type ExplorerBuilding, type ExplorerFloor, type ExplorerRoom } from "../../utils/buildingExplorer";
import { AR, countOf } from "../../utils/arabicCount";
import { OTHER_FLOOR_RANK } from "../../utils/roomFloor";
import type { ExplorerPick, ExplorerScene as ExplorerSceneType, ExplorerView } from "./explorerScene";

export interface ExplorerFocus { building: string; hall: string }

export interface BuildingExplorerProps {
  /** نموذج نبض القاعات إن كان مبنياً (من داخل النبض)… */
  model?: PulseModel | null;
  /** …وإلا يُبنى من صفوف الجدول وسجلّ المواقع (من الجدول). */
  collegeId?: number;
  sectionId?: number;
  termId?: number;
  rows?: readonly PulseRowInput[];
  courses?: readonly PulseCourseInput[];
  focus?: ExplorerFocus | null;
  phone?: boolean;
  onClose: () => void;
}

const prefersReduced = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const STATE_TEXT: Record<ExplorerRoom["state"], string> = { live: "محاضرة الآن", soon: "تبدأ خلال ربع ساعة", free: "فارغة" };

/** يقرأ سجلّ المواقع وإشغال الجهات الأخرى كما يقرؤهما نبض القاعات، ويبني النموذج. */
function useOwnModel(props: BuildingExplorerProps): { model: PulseModel | null; loading: boolean } {
  const given = props.model || null;
  const [registry, setRegistry] = useState<PulseRegistryInput | null>(null);
  const [load, setLoad] = useState<any>(null);
  const [loading, setLoading] = useState(!given);
  const { collegeId = 0, sectionId = 0, termId = 0 } = props;
  useEffect(() => {
    if (given || !collegeId || !termId) { setLoading(false); return; }
    const controller = new AbortController();
    const q = new URLSearchParams({ collegeId: String(collegeId), sectionId: String(sectionId || 0), termId: String(termId) });
    const get = (url: string) => fetch(url, { credentials: "include", signal: controller.signal }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    setLoading(true);
    get(`/api/location-registry?${q}`).then(reg => {
      if (controller.signal.aborted) return null;
      setRegistry(reg);
      const ids = (Array.isArray(reg?.rooms) ? reg.rooms : []).map((room: any) => String(room?.id || "")).filter(Boolean).slice(0, 400);
      const lq = new URLSearchParams(q);
      if (ids.length) lq.set("roomIds", ids.join(","));
      return get(`/api/reports/room-load?${lq}`);
    }).then(l => { if (!controller.signal.aborted) setLoad(l); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [given, collegeId, sectionId, termId]);
  const built = useMemo(() => {
    if (given) return given;
    if (loading || !props.rows) return null;
    return buildPulseModel({
      rows: props.rows, courses: props.courses || [], registry, roomLoad: load,
      dayStart: Number(load?.dayStart) || 8 * 60, dayEnd: Number(load?.dayEnd) || 20 * 60,
      includeUnusedRegistryHalls: Boolean(sectionId),
    });
  }, [given, loading, props.rows, props.courses, registry, load, sectionId]);
  return { model: built, loading: !given && loading };
}

export default function BuildingExplorer(props: BuildingExplorerProps) {
  const { model, loading } = useOwnModel(props);
  const dayStart = model?.dayStart ?? 8 * 60, dayEnd = model?.dayEnd ?? 20 * 60;
  const initial = useMemo(() => explorerNow(Date.now(), dayStart, dayEnd), [dayStart, dayEnd]);
  const [day, setDay] = useState<PulseDay>(initial.day);
  const [minute, setMinute] = useState(initial.minute);
  const [following, setFollowing] = useState(initial.live);
  const [view, setView] = useState<ExplorerView>({ building: null, floor: null, room: null });
  const reduced = useMemo(prefersReduced, []);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const flat = reduced || webgl === false;

  /* الساعة تمشي مع الوقت ما دام القارئ لم يحرّكها. */
  useEffect(() => {
    if (!following) return;
    const id = window.setInterval(() => { const now = explorerNow(Date.now(), dayStart, dayEnd); setDay(now.day); setMinute(now.minute); }, 30_000);
    return () => window.clearInterval(id);
  }, [following, dayStart, dayEnd]);

  const buildings = useMemo(() => (model ? buildExplorer(model, day, minute) : []), [model, day, minute]);
  const active = buildings.find(b => b.code === view.building) || null;
  const floor = active?.floors.find(f => f.rank === view.floor) || null;
  const room = floor?.rooms.find(r => r.key === view.room) || null;

  /* الفتح من الجدول: المبنى فالدور فالقاعة، مرةً واحدة حين يصل النموذج. */
  const focused = useRef(false);
  useEffect(() => {
    if (focused.current || !model || !buildings.length) return;
    focused.current = true;
    if (props.focus) {
      const at = locateRoom(buildings, model, props.focus.building, props.focus.hall);
      if (at) { setView({ building: at.building, floor: Number.isFinite(at.floor) ? at.floor : null, room: at.room || null }); return; }
    }
    if (buildings.length === 1) setView({ building: buildings[0].code, floor: null, room: null });
  }, [model, buildings, props.focus]);

  /* ── المشهد ── */
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ExplorerSceneType | null>(null);
  const onPick = useCallback((pick: ExplorerPick) => {
    if (pick.kind === "building") setView({ building: pick.building, floor: null, room: null });
    else if (pick.kind === "floor") setView({ building: pick.building, floor: pick.floor, room: null });
    else if (pick.kind === "room") setView({ building: pick.building, floor: pick.floor, room: pick.room });
    else setView(v => (v.room ? { ...v, room: null } : v));
  }, []);
  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    import("./explorerScene").then(mod => {
      if (cancelled || !hostRef.current || !labelsRef.current || !stageRef.current) return;
      if (!mod.explorerWebglAvailable()) { setWebgl(false); return; }
      try {
        sceneRef.current = new mod.ExplorerScene({ host: hostRef.current, frame: stageRef.current, labels: labelsRef.current, onPick, phone: props.phone });
        setWebgl(true);
      } catch { setWebgl(false); }
    }).catch(() => setWebgl(false));
    return () => { cancelled = true; sceneRef.current?.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);
  useEffect(() => { if (webgl) sceneRef.current?.setData(buildings); }, [webgl, buildings]);
  useEffect(() => { if (webgl) sceneRef.current?.setView(view); }, [webgl, view]);
  useEffect(() => { if (webgl) sceneRef.current?.setTime(minute); }, [webgl, minute]);

  /* السماء خلف كل شيء بلوحة الافتتاحية نفسها (وهي كل السماء في المخطّط المسطّح). */
  const sky = useMemo(() => explorerSky(minute), [minute]);
  const rgb = (c: readonly number[]) => `rgb(${c.join(" ")})`;
  const skyStyle = { ["--bx-top" as any]: rgb(sky.top), ["--bx-mid" as any]: rgb(sky.mid), ["--bx-haze" as any]: rgb(sky.horizon), ["--bx-night" as any]: sky.night.toFixed(3), ["--bx-day" as any]: ((minute - dayStart) / Math.max(1, dayEnd - dayStart)).toFixed(3) } as React.CSSProperties;

  /* Escape: رجوعٌ درجة، ومن الحرم إغلاق. */
  const back = useCallback(() => {
    setView(v => (v.room ? { ...v, room: null } : v.floor != null ? { ...v, floor: null } : v.building && buildings.length > 1 ? { building: null, floor: null, room: null } : v));
  }, [buildings.length]);
  const atTop = !view.building || (buildings.length <= 1 && view.floor == null && !view.room);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key !== "Escape") return; e.preventDefault(); if (atTop) props.onClose(); else back(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [atTop, back, props]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);

  const totalLive = buildings.reduce((s, b) => s + b.live, 0);
  const quiet = floor ? floor.live === 0 && floor.soon === 0 : false;
  const hint = !buildings.length ? "" : !active ? "المس مبنىً ليُفتح أدواراً" : !floor ? "المس دوراً لترى قاعاته" : room ? "" : quiet ? "هادئٌ في هذه الساعة · المس قاعةً لتعرف متى تبدأ" : "المس قاعةً لبطاقتها";
  const otherFloor = floor?.rank === OTHER_FLOOR_RANK ? floor : null;
  const pickDay = (d: PulseDay) => { setFollowing(false); setDay(d); };
  const goNow = () => { const now = explorerNow(Date.now(), dayStart, dayEnd); setDay(now.day); setMinute(now.minute); setFollowing(now.live); };

  return (
    <div className={`bx${flat ? " is-flat" : ""}${props.phone ? " is-phone" : ""}${sky.night > 0.5 ? " is-night" : ""}`} style={skyStyle} role="dialog" aria-modal="true" aria-label="مستكشف المباني">
      <div className="bx-sky" aria-hidden="true"><i className="bx-sun" /><i className="bx-moon" /></div>
      <div ref={hostRef} className="bx-gl" aria-hidden={flat ? true : undefined} />
      <div ref={labelsRef} className="bx-labels" aria-hidden="true" />
      <div className="bx-vignette" aria-hidden="true" />
      <header className="bx-top">
        <nav className="bx-crumbs" aria-label="موضعك في المستكشف">
          <button type="button" data-guide-ignore="يعود إلى كل المباني؛ عرضٌ للقراءة" onClick={() => setView({ building: null, floor: null, room: null })} aria-current={!active ? "page" : undefined}>المباني</button>
          {active ? <><span aria-hidden="true">‹</span><button type="button" data-guide-ignore="يعود إلى أدوار المبنى؛ عرضٌ للقراءة" onClick={() => setView({ building: active.code, floor: null, room: null })} aria-current={!floor ? "page" : undefined}>{props.phone ? active.compact : active.label}</button></> : null}
          {floor ? <><span aria-hidden="true">‹</span><button type="button" data-guide-ignore="يعود إلى قاعات الدور؛ عرضٌ للقراءة" onClick={() => setView(v => ({ ...v, room: null }))} aria-current={!room ? "page" : undefined}>{floor.label}</button></> : null}
        </nav>
        <button ref={closeRef} type="button" className="bx-close" data-guide-ignore="يغلق مستكشف المباني؛ لا يغيّر شيئاً" onClick={props.onClose} aria-label="إغلاق مستكشف المباني">×</button>
      </header>
      <div className="bx-clock" role="group" aria-label="اليوم والساعة">
        <div className="bx-days">
          {PULSE_DAYS.map(d => (
            <button key={d.key} type="button" data-guide-ignore="يختار يوماً للعرض؛ قراءةٌ فقط" className={d.key === day ? "is-on" : ""} aria-pressed={d.key === day} onClick={() => pickDay(d.key)}>{props.phone ? d.short : d.label}</button>
          ))}
        </div>
        <label className="bx-time">
          <span className="bx-visually-hidden">الساعة</span>
          <input type="range" style={{ ["--bx-fill" as any]: `${(((minute - dayStart) / Math.max(1, dayEnd - 5 - dayStart)) * 100).toFixed(1)}%` }} min={dayStart} max={dayEnd - 5} step={5} value={minute} onChange={e => { setFollowing(false); setMinute(Number(e.target.value)); }} aria-valuetext={clockText(minute)} />
          <b dir="ltr">{clockText(minute)}</b>
        </label>
        <button type="button" className={`bx-now${following ? " is-on" : ""}`} data-guide-ignore="يعيد الساعة إلى الآن؛ قراءةٌ فقط" onClick={goNow}>الآن</button>
      </div>

      <div ref={stageRef} className="bx-stage">
        {flat && model ? <FlatPlan buildings={buildings} view={view} setView={setView} /> : null}
        {loading || (!flat && webgl === null) ? <div className="bx-boot" role="status"><span className="bx-boot-dot" aria-hidden="true" />يجهّز المباني…</div> : null}
        {!loading && model && !buildings.length ? <p className="bx-empty" role="status">لا قاعات مسجّلة في هذا النطاق بعد.</p> : null}
        {otherFloor && !room ? (
          <p className="bx-note" role="note">
            <b>مرافق أخرى</b>
            <span>{countOf(otherFloor.rooms.length, AR.room)} لا يدلّ رمزها على دور (مختبراتٌ ومرافق)، فجُمعت في جناحٍ فوق المبنى{otherFloor.live ? "" : " — لا محاضرة فيها في هذه الساعة"}.</span>
          </p>
        ) : null}
        {hint && !flat ? <p className="bx-hint" aria-live="polite">{hint}</p> : null}
      </div>

      {!flat && active ? (
        <div className="bx-strip" role="group" aria-label={floor ? `قاعات ${floor.label}` : `أدوار ${active.label}`}>
          {!floor
            ? [...active.floors].reverse().map(f => (
              <button key={f.rank} type="button" data-guide-ignore="يفتح الدور في المستكشف؛ قراءةٌ فقط" onClick={() => setView({ building: active.code, floor: f.rank, room: null })}>
                <b>{f.label}</b><small>{f.live ? `مضاء: ${countOf(f.live, AR.room)}` : "هادئ"}</small>
              </button>
            ))
            : floor.rooms.map(r => (
              <button key={r.key} type="button" data-guide-ignore="يفتح بطاقة القاعة؛ قراءةٌ فقط" className={`is-${r.state}${r.key === view.room ? " is-on" : ""}`} aria-pressed={r.key === view.room}
                onClick={() => setView(v => ({ ...v, room: r.key }))} aria-label={`${r.label}، ${STATE_TEXT[r.state]}، ${r.hint}`}>
                <b dir="ltr">{r.code}</b><small>{r.hint}</small>
              </button>
            ))}
        </div>
      ) : null}

      <footer className="bx-legend" aria-label="مفتاح الألوان">
        <span><i className="is-live" aria-hidden="true" />محاضرة الآن</span>
        <span><i className="is-soon" aria-hidden="true" />تبدأ خلال ربع ساعة</span>
        <span><i className="is-free" aria-hidden="true" />فارغة</span>
        <span className={`bx-legend-count${totalLive ? " is-lit" : ""}`}><i aria-hidden="true" />{totalLive ? `مضاءٌ الآن: ${countOf(totalLive, AR.room)}` : "لا محاضرة في هذه الساعة"}</span>
      </footer>

      {room && active && floor ? <RoomCard room={room} floor={floor} dayStart={dayStart} dayEnd={dayEnd} minute={minute} onClose={() => setView(v => ({ ...v, room: null }))} /> : null}
    </div>
  );
}

function RoomCard({ room, minute, dayStart, dayEnd, onClose }: { room: ExplorerRoom; floor: ExplorerFloor; minute: number; dayStart: number; dayEnd: number; onClose: () => void }) {
  const span = Math.max(1, dayEnd - dayStart);
  const pct = (m: number) => `${((Math.max(dayStart, Math.min(dayEnd, m)) - dayStart) / span) * 100}%`;
  const cur = room.current;
  return (
    <aside className={`bx-card is-${room.state}`} aria-label={`بطاقة ${room.label}`}>
      <header>
        <div>
          <small>{room.label}</small>
          <h3 dir="ltr">{room.code}</h3>
        </div>
        <button type="button" data-guide-ignore="يغلق بطاقة القاعة؛ لا يغيّر شيئاً" onClick={onClose} aria-label="إغلاق البطاقة">×</button>
      </header>
      <p className="bx-card-state"><i aria-hidden="true" />{STATE_TEXT[room.state]} · {room.hint}</p>
      {cur ? (
        <div className="bx-card-now">
          <b>{cur.title}</b>
          <span>{cur.section ? <>شعبة <bdi>{cur.section}</bdi> · </> : null}<span dir="ltr">{clockText(cur.from)}–{clockText(cur.to)}</span></span>
          <small>{room.state === "live" ? `حتى ${clockText(cur.to)}` : `تبدأ ${clockText(cur.from)}`}</small>
          {room.state === "live" ? <i className="bx-card-progress" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.min(100, ((minute - cur.from) / Math.max(1, cur.to - cur.from)) * 100)).toFixed(0)}%` }} /></i> : null}
        </div>
      ) : null}
      <dl className="bx-card-facts">
        <div><dt>السعة</dt><dd>{room.capacity ? countOf(room.capacity, AR.seat) : "غير مسجّلة"}</dd></div>
        <div><dt>اليوم</dt><dd>{room.timeline.length ? countOf(room.timeline.length, AR.lecture) : "بلا محاضرات"}</dd></div>
      </dl>
      <div className="bx-tl" role="img" aria-label={room.timeline.length ? `جدول اليوم: ${room.timeline.map(s => `${s.title} ${clockText(s.from)}–${clockText(s.to)}`).join("، ")}` : "لا محاضرات اليوم"}>
        <div className="bx-tl-track" dir="ltr">
          {room.timeline.map((s, i) => <i key={i} className={s.mine ? "" : "is-other"} style={{ insetInlineStart: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})` }} />)}
          <b className="bx-tl-now" style={{ insetInlineStart: pct(minute) }} />
        </div>
        <div className="bx-tl-ticks" dir="ltr"><span>{clockText(dayStart)}</span><span>{clockText(Math.round((dayStart + dayEnd) / 120) * 60)}</span><span>{clockText(dayEnd)}</span></div>
      </div>
      {room.timeline.length ? (
        <ol className="bx-card-list">
          {room.timeline.map((s, i) => (
            <li key={i} className={minute >= s.from && minute < s.to ? "is-now" : minute >= s.to ? "is-past" : ""}>
              <span dir="ltr">{clockText(s.from)}–{clockText(s.to)}</span><b>{s.title}</b>{s.section ? <small>شعبة <bdi>{s.section}</bdi></small> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </aside>
  );
}

/** البديل المسطّح (تقليل الحركة أو بلا WebGL): المباني، ثم الأدوار من الأعلى إلى الأرض، ثم القاعات بلاطاتٍ بالألوان نفسها. */
function FlatPlan({ buildings, view, setView }: { buildings: ExplorerBuilding[]; view: ExplorerView; setView: (v: ExplorerView) => void }) {
  const active = buildings.find(b => b.code === view.building) || null;
  if (!active) {
    return (
      <div className="bx-flat bx-flat-campus">
        {buildings.map(b => (
          <button key={b.code} type="button" className="bx-flat-building" data-guide-ignore="يفتح المبنى في المخطط؛ قراءةٌ فقط" onClick={() => setView({ building: b.code, floor: null, room: null })}>
            <span className="bx-flat-tower" aria-hidden="true">{[...b.floors].reverse().map(f => <i key={f.rank} style={{ ["--lit" as any]: f.rooms.length ? f.live / f.rooms.length : 0 }} />)}</span>
            <b>{b.label}</b><small>{b.live ? `مضاءٌ الآن: ${countOf(b.live, AR.room)}` : "هادئ الآن"}</small>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="bx-flat">
      {[...active.floors].reverse().map(f => {
        const open = view.floor == null || view.floor === f.rank;
        return (
          <section key={f.rank} className={`bx-flat-floor${view.floor === f.rank ? " is-on" : ""}`} aria-label={f.label}>
            <button type="button" className="bx-flat-floor-head" data-guide-ignore="يفتح الدور في المخطط؛ قراءةٌ فقط" aria-expanded={view.floor === f.rank} onClick={() => setView({ building: active.code, floor: view.floor === f.rank ? null : f.rank, room: null })}>
              <b>{f.label}</b><small>{f.live ? `مضاء: ${countOf(f.live, AR.room)}` : "هادئ"}</small>
            </button>
            {open ? (
              <div className="bx-flat-rooms">
                {f.rooms.map(r => (
                  <button key={r.key} type="button" data-guide-ignore="يفتح بطاقة القاعة؛ قراءةٌ فقط" className={`bx-flat-room is-${r.state}${view.room === r.key ? " is-on" : ""}`} aria-pressed={view.room === r.key}
                    onClick={() => setView({ building: active.code, floor: f.rank, room: r.key })} aria-label={`${r.label}، ${STATE_TEXT[r.state]}، ${r.hint}`}>
                    <b dir="ltr">{r.code}</b><small>{r.hint}</small>
                  </button>
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
