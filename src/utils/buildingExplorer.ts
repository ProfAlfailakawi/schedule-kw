/**
 * ── مستكشف المباني: النموذج (نقيّ بلا React ولا three.js) ───────────────────
 *
 * من نموذج نبض القاعات نفسه (PulseModel) يبني: مبانٍ ← أدوار (بالقارئ المشترك
 * roomFloor.ts: الأرضي في الأسفل ثم الأول والثاني) ← قاعات، ولكل قاعةٍ حالُها
 * في لحظةٍ من يوم:
 *  - live  محاضرةٌ الآن (ضوءٌ ذهبيٌّ دافئ) ومتى تفرغ؛
 *  - soon  تبدأ محاضرتها خلال 15 دقيقة (نبضٌ خفيف)؛
 *  - free  فارغة (خافتة) ومتى تبدأ التالية إن وُجدت.
 * وإشغال الجهات الأخرى (room-load) يُضيء القاعة بلا اسم مقرر: «جهة أخرى».
 *
 * للقراءة وحدها: لا يكتب شيئاً ولا يطلب شيئاً.
 */
import { PULSE_DAYS, clockText, type PulseDay, type PulseHall, type PulseModel } from "./hallPulse";
import { compactBuildingLabel, parseRoomFloor, roomPlaceCompact, roomPlaceLabel } from "./roomFloor";
import { OPENING_DAWN, OPENING_DUSK, openingNightSky, openingSky } from "./dayOpeningScene";

export const EXPLORER_SOON_MINUTES = 15;

export type ExplorerRoomState = "live" | "soon" | "free";

export interface ExplorerSlot { from: number; to: number; title: string; section: string; mine: boolean }

export interface ExplorerRoom {
  key: string;
  code: string;
  capacity: number | null;
  lab: boolean;
  state: ExplorerRoomState;
  /** «تفرغ 10:50»، «تبدأ 11:00»، «فارغة بقية اليوم». */
  hint: string;
  /** المحاضرة الجارية (أو التي تبدأ قريباً في soon). */
  current: ExplorerSlot | null;
  next: ExplorerSlot | null;
  /** جدول اليوم للقاعة مرتّباً. */
  timeline: ExplorerSlot[];
  label: string;
  compact: string;
}

export interface ExplorerFloor { rank: number; label: string; short: string; rooms: ExplorerRoom[]; live: number; soon: number }

export interface ExplorerBuilding { code: string; label: string; compact: string; floors: ExplorerFloor[]; live: number; rooms: number }

const OTHER_PARTY = "جهة أخرى";

/** يوم الجامعة ودقيقتها الآن بتوقيت الكويت؛ الجمعة والسبت (أو ما بعد الدوام) يُعرض لهما الأحد العاشرة صباحاً. */
export function explorerNow(nowMs: number, dayStart = 8 * 60, dayEnd = 20 * 60): { day: PulseDay; minute: number; live: boolean } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuwait", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(nowMs));
  const get = (type: string) => parts.find(p => p.type === type)?.value || "";
  const index = ["Sun", "Mon", "Tue", "Wed", "Thu"].indexOf(get("weekday"));
  const minute = Number(get("hour")) * 60 + Number(get("minute"));
  if (index < 0) return { day: "fsunday", minute: 10 * 60, live: false };
  return { day: PULSE_DAYS[index].key, minute: Math.max(dayStart, Math.min(dayEnd - 1, minute)), live: minute >= dayStart && minute < dayEnd };
}

function slotsOf(model: PulseModel, hall: PulseHall, day: PulseDay): ExplorerSlot[] {
  const own = model.sessions
    .filter(s => s.hallKey === hall.key && s.days.includes(day))
    .map(s => ({ from: s.start, to: s.end, title: s.courseName, section: s.sectionCode, mine: true }));
  const foreign = (model.foreignBusy.get(hall.key) || [])
    .filter(w => w.day === day)
    .map(w => ({ from: w.from, to: w.to, title: OTHER_PARTY, section: "", mine: false }));
  return [...own, ...foreign].sort((a, b) => a.from - b.from || a.to - b.to);
}

export function explorerRoom(model: PulseModel, hall: PulseHall, day: PulseDay, minute: number): ExplorerRoom {
  const timeline = slotsOf(model, hall, day);
  const current = timeline.find(s => minute >= s.from && minute < s.to) || null;
  const next = timeline.find(s => s.from > minute) || null;
  let state: ExplorerRoomState = "free", hint = "فارغة بقية اليوم";
  if (current) {
    /* محاضرتان متلاصقتان: تفرغ حين تنتهي السلسلة كلها. */
    let until = current.to;
    for (const s of timeline) if (s.from <= until && s.to > until) until = s.to;
    state = "live"; hint = `تفرغ ${clockText(until)}`;
  } else if (next && next.from - minute <= EXPLORER_SOON_MINUTES) {
    state = "soon"; hint = `تبدأ ${clockText(next.from)}`;
  } else if (next) {
    hint = `تبدأ ${clockText(next.from)}`;
  }
  return {
    key: hall.key, code: hall.code, capacity: hall.capacity, lab: hall.lab, state, hint,
    current: current || (state === "soon" ? next : null), next, timeline,
    label: roomPlaceLabel(hall.buildingLabel, hall.code), compact: roomPlaceCompact(hall.buildingLabel, hall.code),
  };
}

/** المباني بأدوارها (الأرضي أولاً) وقاعاتها في لحظةٍ من يوم. */
export function buildExplorer(model: PulseModel, day: PulseDay, minute: number): ExplorerBuilding[] {
  const byBuilding = new Map<string, PulseHall[]>();
  for (const hall of model.halls) {
    const code = hall.buildingCode || "—";
    (byBuilding.get(code) || byBuilding.set(code, []).get(code)!).push(hall);
  }
  return [...byBuilding.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))
    .map(([code, halls]) => {
      const floors = new Map<number, ExplorerFloor>();
      for (const hall of halls) {
        const f = parseRoomFloor(hall.code);
        const floor = floors.get(f.rank) || floors.set(f.rank, { rank: f.rank, label: f.label, short: f.short, rooms: [], live: 0, soon: 0 }).get(f.rank)!;
        const room = explorerRoom(model, hall, day, minute);
        floor.rooms.push(room);
        if (room.state === "live") floor.live++;
        if (room.state === "soon") floor.soon++;
      }
      const list = [...floors.values()].sort((a, b) => a.rank - b.rank);
      list.forEach(f => f.rooms.sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true })));
      const label = halls[0].buildingLabel;
      return { code, label, compact: compactBuildingLabel(label), floors: list, live: list.reduce((n, f) => n + f.live, 0), rooms: halls.length };
    });
}

/** يجد مبنى القاعة ودورها من رمزَي الجدول (AdRoomCode/AdRoomHall) — للفتح من الجدول. */
export function locateRoom(buildings: readonly ExplorerBuilding[], model: PulseModel, building: string, hall: string): { building: string; floor: number; room: string } | null {
  const norm = (v: string) => String(v || "").replace(/\s+/g, "").toUpperCase();
  const match = model.halls.find(h => norm(h.buildingCode) === norm(building) && norm(h.code) === norm(hall))
    || model.halls.find(h => norm(h.code) === norm(hall) && (!building || norm(h.buildingLabel).endsWith(norm(building))));
  if (!match) {
    const b = buildings.find(x => norm(x.code) === norm(building));
    return b ? { building: b.code, floor: Number.NaN, room: "" } : null;
  }
  return { building: match.buildingCode || "—", floor: parseRoomFloor(match.code).rank, room: match.key };
}

/* ── سماء المستكشف: لوحة افتتاحية اليوم نفسها، تتبع ساعة العرض ─────────────── */

export type Rgb = [number, number, number];
export interface ExplorerSky {
  /** أعلى السماء ووسطها من لوحة الافتتاحية (فجرٌ ← نهار ← غسقٌ برقوقيّ ← ليل). */
  top: Rgb; mid: Rgb;
  /** ضباب الأفق: نعناعيٌّ نهاراً، دافئٌ عند الفجر والغسق، أزرق عميق ليلاً. */
  horizon: Rgb;
  /** 0 نهار … 1 ليل (نجومٌ وهلال). */
  night: number;
  /** دفء الأفق عند الشروق والغروب 0…1. */
  warm: number;
  /** موضع الشمس في قوسها 0 (شروق) … 1 (غروب). */
  arc: number;
}

const DAY_HAZE: Rgb = [0x4a, 0x8f, 0x86], WARM_HAZE: Rgb = [0xea, 0x92, 0x5c], NIGHT_HAZE: Rgb = [0x1c, 0x34, 0x4a];
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const parseRgb = (rgb: string): Rgb => { const [r, g, b] = rgb.slice(4, -1).split(" ").map(Number); return [r, g, b]; };
const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * k)) as Rgb;

/** سماء دقيقةٍ من اليوم: الغسق البرقوقيّ يكتمل قرابة 17:30 ثم يحلّ الليل. */
export function explorerSky(minute: number): ExplorerSky {
  const night = Math.max(smooth(17 * 60 + 15, 18 * 60 + 45, minute), 1 - smooth(5 * 60, 6 * 60 + 15, minute));
  /* لوحة الافتتاحية تمتدّ إلى 21:00 وتمرّ بين أخضر الظهيرة وبرقوق الغسق برماديّ؛ هنا يكتمل الغسق
     قبل الليل، ويمرّ العصر بأزرق الفجر نفسه فلا تبهت السماء. */
  const noon = 13 * 60, late = 15 * 60 + 30, dusk = 17 * 60 + 15;
  const at = (m: number) => { const o = openingSky(m); return { top: parseRgb(o.top), mid: parseRgb(o.mid) }; };
  const blue = at(OPENING_DAWN), plum = at(OPENING_DUSK);
  let top: Rgb, mid: Rgb;
  if (night > 0) { const o = openingNightSky(night); top = parseRgb(o.top); mid = parseRgb(o.mid); }
  else if (minute <= noon) ({ top, mid } = at(minute));
  else if (minute <= late) { const k = smooth(noon, late, minute), from = at(noon); top = mixRgb(from.top, blue.top, k); mid = mixRgb(from.mid, blue.mid, k); }
  else { const k = smooth(late, dusk, minute); top = mixRgb(blue.top, plum.top, k); mid = mixRgb(blue.mid, plum.mid, k); }
  const warm = Math.max(smooth(14 * 60 + 30, 17 * 60 + 15, minute), (1 - smooth(7 * 60, 10 * 60, minute)) * 0.7) * (1 - night);
  const afterglow = smooth(16 * 60 + 30, 17 * 60 + 30, minute) * (1 - smooth(18 * 60 + 10, 19 * 60, minute)) * 0.85;
  return {
    top, mid,
    /* وهجُ ما بعد الغروب يبقى على الأفق قليلاً بعد أن تزرقّ السماء. */
    horizon: mixRgb(mixRgb(DAY_HAZE, WARM_HAZE, Math.max(warm, afterglow)), NIGHT_HAZE, night * night),
    night, warm, arc: Math.max(0, Math.min(1, (minute - 6 * 60) / (12 * 60))),
  };
}
