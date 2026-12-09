/**
 * ── «وضع الشاشة»: افتتاحية اليوم حيّةً على شاشة بهو القسم ───────────────────
 *
 * حسابٌ خالص: ساعة الكويت الحقيقية (أياً كانت منطقة جهاز العرض)، وشروق الشمس
 * وغروبها في الكويت لهذا اليوم، ولون السماء وموضع الشمس من الساعة. الرسم في
 * DayScreen.tsx؛ والأرقام من openingNumbers نفسها. لا اسم أستاذٍ ولا اسم قاعة.
 */
import { OPENING_DAWN, OPENING_DUSK, openingNightSky, openingSky } from "./dayOpeningScene";

/** مدينة الكويت: خط العرض والطول، وتوقيتها (UTC+3 طوال العام، بلا توقيتٍ صيفي). */
const KW_LAT = 29.3759, KW_LON = 47.9774, KW_UTC_OFFSET_MIN = 180;

export interface KuwaitNow { day: string; minute: number; second: number; weekday: number; date: Date }

/** الساعة الآن في الكويت، لا في منطقة الجهاز: شاشة البهو قد تكون مضبوطةً على غيرها. */
export function kuwaitNow(at: Date = new Date()): KuwaitNow {
  const shifted = new Date(at.getTime() + KW_UTC_OFFSET_MIN * 60_000);
  const y = shifted.getUTCFullYear(), mo = shifted.getUTCMonth() + 1, d = shifted.getUTCDate();
  return {
    day: `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    /* 0 = الأحد … 5 = الجمعة، 6 = السبت. */
    weekday: shifted.getUTCDay(),
    date: at,
  };
}

/** الجمعة والسبت عطلة الأسبوع في الكويت. */
export const kuwaitWeekend = (now: KuwaitNow): boolean => now.weekday === 5 || now.weekday === 6;

/**
 * شروق الشمس وغروبها في الكويت لهذا اليوم، بالدقائق من منتصف الليل بتوقيت الكويت
 * (معادلة NOAA المختصرة: دقيقةٌ أو اثنتان من الدقة، وهذا ما تحتاجه سماءٌ مرسومة).
 */
export function kuwaitSun(day: string): { sunrise: number; sunset: number } {
  const [y, m, d] = day.split("-").map(Number);
  const start = Date.UTC(y, 0, 1), now = Date.UTC(y, (m || 1) - 1, d || 1);
  const n = Math.round((now - start) / 86_400_000) + 1;
  const g = (2 * Math.PI / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const lat = KW_LAT * Math.PI / 180;
  const cosHa = Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosHa))) * 180 / Math.PI;
  const noon = 720 - 4 * KW_LON - eq + KW_UTC_OFFSET_MIN;
  return { sunrise: Math.round(noon - 4 * ha), sunset: Math.round(noon + 4 * ha) };
}

export type ScreenPhase = "night" | "dawn" | "day" | "dusk";

export interface ScreenSky {
  top: string; mid: string; phase: ScreenPhase;
  /** موضع الشمس على قوسها: 0 عند الشروق، 1 عند الغروب؛ null حين لا شمس. */
  sun: number | null;
  /** ظهور النجوم والقمر: 0 نهاراً، 1 في الليل التام. */
  night: number;
}

/** الشفق قبل الشروق وبعد الغروب، بالدقائق. */
const TWILIGHT = 45;

/**
 * السماء عند دقيقةٍ من يوم الكويت: الشروق→الغروب يُرسم بدرجات الافتتاحية نفسها
 * (الفجر→المساء)، وبعد الغروب يغمق إلى ليلٍ أزرق بنجومٍ وقمر، وقبل الشروق يعود.
 */
export function screenSky(minute: number, sun: { sunrise: number; sunset: number }): ScreenSky {
  const { sunrise, sunset } = sun;
  if (minute >= sunrise && minute <= sunset) {
    const t = (minute - sunrise) / Math.max(1, sunset - sunrise);
    const c = openingSky(OPENING_DAWN + t * (OPENING_DUSK - OPENING_DAWN));
    return { ...c, phase: "day", sun: t, night: 0 };
  }
  if (minute > sunset) {
    const k = Math.min(1, (minute - sunset) / TWILIGHT);
    return { ...openingNightSky(k), phase: k < 1 ? "dusk" : "night", sun: null, night: k };
  }
  /* قبل الشروق: الليل يرقّ نحو أول الفجر. */
  const k = Math.min(1, (sunrise - minute) / TWILIGHT);
  return { ...openingNightSky(k), phase: k < 1 ? "dawn" : "night", sun: null, night: k };
}

/** نجومٌ ثابتة المواضع (لا عشوائية بين رسمةٍ وأخرى): x وy بالنسبة المئوية، وحجمٌ وتأخير وميض. */
export function screenStars(count = 46): Array<{ x: number; y: number; r: number; delay: number }> {
  const out: Array<{ x: number; y: number; r: number; delay: number }> = [];
  let k = 17;
  for (let i = 0; i < count; i++) {
    k = (k * 53 + 29) % 1009;
    const x = (k * 7.31) % 100, y = ((k * 3.17) % 42) + 2;
    out.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: 1 + (k % 3) * 0.5, delay: (k % 9) * 0.7 });
  }
  return out;
}

/**
 * حماية الشاشة من الاحتراق: إزاحةٌ صغيرة بطيئة (بضع بكسلات) تدور مرةً كل ساعة،
 * فلا يبقى خطٌّ ثابتٌ في مكانه طوال اليوم. الإزاحة محسوبة من الدقيقة: لا مؤقّت إضافي.
 */
export function burnInDrift(minute: number, second = 0, amplitude = 6): { x: number; y: number } {
  const a = ((minute % 60) * 60 + second) / 3600 * 2 * Math.PI;
  return { x: Math.round(Math.cos(a) * amplitude * 10) / 10, y: Math.round(Math.sin(2 * a) * amplitude * 0.6 * 10) / 10 };
}

/** كل كم يُعاد جلب بيانات اليوم (مللي ثانية). */
export const SCREEN_REFRESH_MS = 60_000;
/** بعد كم يختفي المؤشر الساكن (مللي ثانية). */
export const SCREEN_CURSOR_IDLE_MS = 2_500;

// ── «سماء اليوم» في الرئيسية (شريط اليوم سماءً من الفجر إلى الليل) ─────────────────────────────────────
/**
 * ── سماء اليوم: النموذج (نقيّ بلا React) ─────────────────────────────────────
 *
 * توقيع SCHEDULE: شريطُ «اليوم» سماءٌ تتلوّن من الفجر (الثامنة) إلى الليل (الثامنة مساءً)،
 * وأعمدةُ الساعات أفقُ مدينةٍ عليها، والشمسُ تمشي فوقها في الساعة الحالية،
 * والتعارضُ (محاضرتان في القاعة نفسها في الوقت نفسه) شرارةُ اصطدامٍ على ساعته.
 *
 * لا يكتب شيئاً ولا يطلب شيئاً: قراءةٌ لصفوف «اليوم» التي في الشاشة أصلاً.
 */

export interface SkyRow {
  startTime: string;
  endTime: string;
  roomCode?: string | null;
  roomHall?: string | null;
}

export const SKY_FROM = 8;
export const SKY_TO = 20;
export const SKY_HOURS: readonly number[] = Array.from({ length: SKY_TO - SKY_FROM }, (_, k) => SKY_FROM + k);

const minutesOf = (value: string) => {
  const [h, m] = String(value || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const span = (row: SkyRow) => {
  const s = minutesOf(row.startTime);
  return [s, Math.max(s + 30, minutesOf(row.endTime))] as const;
};

/** عددُ المحاضرات التي تلمس كلَّ ساعةٍ من ساعات اليوم. */
export function skyLoad(rows: readonly SkyRow[]): number[] {
  return SKY_HOURS.map(hour => {
    const from = hour * 60, to = from + 60;
    return rows.filter(row => { const [s, e] = span(row); return s < to && e > from; }).length;
  });
}

/**
 * ساعاتُ الاصطدام: كلُّ ساعةٍ يتداخل فيها وقتا محاضرتين في القاعة نفسها (رمز المبنى + رقم القاعة).
 * المتعاقبتان (تنتهي الأولى حين تبدأ الثانية) لا تصطدمان. ما لا قاعة له لا يُحسب.
 */
export function skyCollisions(rows: readonly SkyRow[]): Set<number> {
  const byHall = new Map<string, Array<readonly [number, number]>>();
  for (const row of rows) {
    const code = String(row.roomCode || "").trim(), hall = String(row.roomHall || "").trim();
    if (!code || !hall) continue;
    const key = `${code}/${hall}`;
    const s = minutesOf(row.startTime);
    const e = Math.max(s + 1, minutesOf(row.endTime));
    if (!byHall.has(key)) byHall.set(key, []);
    byHall.get(key)!.push([s, e]);
  }
  const hours = new Set<number>();
  for (const spans of byHall.values()) {
    spans.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < spans.length; i += 1) {
      for (let j = i + 1; j < spans.length && spans[j][0] < spans[i][1]; j += 1) {
        const from = Math.max(spans[i][0], spans[j][0]);
        const to = Math.min(spans[i][1], spans[j][1]);
        for (const hour of SKY_HOURS) if (from < (hour + 1) * 60 && to > hour * 60) hours.add(hour);
      }
    }
  }
  return hours;
}

/** موضع لحظةٍ على الشريط 0..1 (0 = الثامنة صباحاً على حافّة البداية). */
export function skyPosition(nowMinutes: number): number {
  return Math.min(1, Math.max(0, (nowMinutes - SKY_FROM * 60) / ((SKY_TO - SKY_FROM) * 60)));
}

/** شروق الكويت وغروبها لليوم المعروض (`kuwaitSun` في dayScreen.ts)؛ القيمة الافتراضية يومٌ من ديسمبر. */
export interface SkySun { sunrise: number; sunset: number }
export const SKY_DEFAULT_SUN: SkySun = { sunrise: 6 * 60 + 33, sunset: 16 * 60 + 50 };

/**
 * ارتفاعُ الشمس 0..1 فوق الأفق: قوسٌ من شروق الكويت الحقيقي إلى غروبها (كما في افتتاحية اليوم ووضع الشاشة)،
 * يعلو قرب الظهر ويهبط عند الغروب. بعد الغروب يظهر القمر بدل الشمس.
 */
export function skySunHeight(nowMinutes: number, sun: SkySun = SKY_DEFAULT_SUN): number {
  if (nowMinutes <= sun.sunrise || nowMinutes >= sun.sunset) return 0;
  return Math.sin(Math.PI * (nowMinutes - sun.sunrise) / (sun.sunset - sun.sunrise));
}
export const skyIsNight = (nowMinutes: number, sun: SkySun = SKY_DEFAULT_SUN) => nowMinutes >= sun.sunset || nowMinutes < sun.sunrise;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * جملةُ السماء: سطرٌ واحد يقول شكلَ اليوم — أثقلُ ساعة، وعددُ ساعات الاصطدام إن وُجدت.
 * الأرقام لاتينية كبقية الواجهة.
 */
export function skySentence(rows: readonly SkyRow[]): string {
  if (!rows.length) return "سماءٌ صافية — لا محاضرات اليوم";
  const load = skyLoad(rows);
  const peak = Math.max(...load);
  const peakHour = SKY_HOURS[load.indexOf(peak)];
  const collisions = skyCollisions(rows).size;
  const head = `الذروة ${pad(peakHour)}:00`;
  if (collisions) return `${head} · ${collisions === 1 ? "اصطدامٌ في ساعةٍ واحدة" : collisions === 2 ? "اصطدامٌ في ساعتين" : `اصطدامٌ في ${collisions} ${collisions <= 10 ? "ساعات" : "ساعة"}`}`;
  return `${head} · لا اصطدام في القاعات`;
}
