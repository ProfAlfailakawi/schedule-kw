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
