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
