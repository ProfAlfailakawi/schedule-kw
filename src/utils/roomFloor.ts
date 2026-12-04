/**
 * ── دورُ القاعة من رمزها: قارئٌ واحد لكل الشاشات ─────────────────────────────
 *
 * كان في البرنامج قارئان يختلفان (صفحة القاعة تقرأ F26 دوراً أول، ونبض القاعات
 * يقرأ F16 وF26 أرضياً). والاصطلاح في مباني الجامعة كما في سجل المواقع:
 *
 *  - G + رقم: الدور الأرضي (G09، G55B).
 *  - F + خانة الدور + رقم القاعة: F16 الدور الأول قاعة 6، وF26 الدور الثاني قاعة 6،
 *    وF3x الدور الثالث. وF0x (F00–F09) ورمزٌ بخانةٍ واحدة (F9) من الدور الأول.
 *  - S + رقم: الاصطلاح القديم للدور الثاني، وهو قائمٌ في سجل المواقع (مبانٍ تكتب S04…S36).
 *    أما T للدور الثالث فلا يوجد في السجل، فلا يُخمَّن له دور.
 *  - B + رقم: السرداب (B14، B17).
 *  - ثلاث خانات: خانة المئات هي الدور (101 الأول، 205 الثاني).
 *  - بشرطة: ما قبلها هو الدور (2-14 الدور الثاني).
 *  - وما عدا ذلك («L01» مختبر، «SS03»، «12»، الفارغ): «مرافق أخرى» — لا يُخمَّن له دور.
 */

export const FLOOR_ORDINALS = ["الأرضي", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع"] as const;
export const OTHER_FLOOR_RANK = 99;
export const BASEMENT_RANK = -1;
export const OTHER_FLOOR_LABEL = "مرافق أخرى";

export interface RoomFloor {
  /** -1 السرداب، 0 الأرضي، 1… الأدوار، و99 «مرافق أخرى» (تُرتَّب بعد الأدوار). */
  rank: number;
  /** «الدور الثاني»، «السرداب»، «مرافق أخرى». */
  label: string;
  /** «الثاني» — لعناوين طوابق المجسّم. */
  short: string;
  known: boolean;
}

const toLatinDigits = (text: string) => text
  .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
  .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

const floorAt = (rank: number): RoomFloor => {
  if (rank === BASEMENT_RANK) return { rank, label: "السرداب", short: "السرداب", known: true };
  const ordinal = FLOOR_ORDINALS[rank];
  return ordinal ? { rank, label: `الدور ${ordinal}`, short: ordinal, known: true } : OTHER;
};
const OTHER: RoomFloor = { rank: OTHER_FLOOR_RANK, label: OTHER_FLOOR_LABEL, short: OTHER_FLOOR_LABEL, known: false };

/** يقرأ الدور من رمز القاعة (انظر الاصطلاح أعلاه). */
export function parseRoomFloor(code: unknown): RoomFloor {
  const raw = toLatinDigits(String(code ?? "").normalize("NFKC")).trim().toUpperCase();
  if (!raw) return OTHER;
  const dashed = /^(\d{1,2})\s*[-–]\s*\d+[A-Z]?$/.exec(raw);
  if (dashed) return floorAt(Number(dashed[1]));
  const token = raw.replace(/\s+/g, "");
  if (/^GF?$/.test(token) || /^G\d{1,3}[A-Z]?$/.test(token)) return floorAt(0);
  if (/^B\d{1,3}[A-Z]?$/.test(token)) return floorAt(BASEMENT_RANK);
  const first = /^F(\d)(\d{1,2})?[A-Z]?$/.exec(token);
  if (first) {
    if (!first[2]) return floorAt(1);
    const digit = Number(first[1]);
    return floorAt(digit === 0 ? 1 : digit);
  }
  if (/^S\d{1,3}[A-Z]?$/.test(token)) return floorAt(2);
  const hundreds = /^(\d)\d{2}[A-Z]?$/.exec(token);
  if (hundreds) return floorAt(Number(hundreds[1]));
  return OTHER;
}

/** «م8» من «مبنى 8»، والرمز كما هو إن لم يكن «مبنى …». */
export function compactBuildingLabel(buildingLabel: string): string {
  const label = String(buildingLabel || "").trim();
  const m = /^مبنى\s+(.+)$/.exec(label);
  return m ? `م${m[1]}` : label;
}

/** «مبنى 8 · الدور الثاني · F26» — وما لا يُعرف يُترك (بلا «مرافق أخرى» في السطر). */
export function roomPlaceLabel(buildingLabel: string, code: string): string {
  const floor = parseRoomFloor(code);
  return [String(buildingLabel || "").trim(), floor.known ? floor.label : "", String(code || "").trim()].filter(Boolean).join(" · ");
}

/** «م8 · F26» حين يضيق المكان. */
export function roomPlaceCompact(buildingLabel: string, code: string): string {
  return [compactBuildingLabel(buildingLabel), String(code || "").trim()].filter(Boolean).join(" · ");
}
