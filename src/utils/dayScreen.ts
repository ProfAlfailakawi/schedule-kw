/**
 * ── «وضع الشاشة»: افتتاحية اليوم حيّةً على شاشة بهو القسم ───────────────────
 *
 * حسابٌ خالص: ساعة الكويت الحقيقية (أياً كانت منطقة جهاز العرض)، وشروق الشمس
 * وغروبها في الكويت لهذا اليوم، ولون السماء وموضع الشمس من الساعة. الرسم في
 * DayScreen.tsx؛ والأرقام من openingNumbers نفسها. لا اسم أستاذٍ ولا اسم قاعة.
 */
import { OPENING_DAWN, OPENING_DUSK, openingNightSky, openingSky } from "./dayOpeningScene";
import { hallOverlaps, rowsByHall } from "./campusLive";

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
  // القاعدة نفسها التي يعدّ بها «الحرم الحي» تعارض القاعة (campusLive.ts)، موزّعةً على ساعات الشريط.
  const hours = new Set<number>();
  for (const lectures of rowsByHall(rows).values()) {
    for (const [from, to] of hallOverlaps(lectures)) {
      for (const hour of SKY_HOURS) if (from < (hour + 1) * 60 && to > hour * 60) hours.add(hour);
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
  const collisions = skyCollisions(rows).size;
  const clash = collisions === 1 ? "تعارض قاعةٍ في ساعةٍ واحدة" : collisions === 2 ? "تعارض قاعةٍ في ساعتين" : `تعارض قاعةٍ في ${collisions} ${collisions <= 10 ? "ساعات" : "ساعة"}`;
  // كل محاضرات اليوم خارج الشريط (08:00–20:00): لا ذروة تُقال.
  if (!peak) return "محاضرات اليوم خارج 08:00–20:00";
  const head = `الذروة ${pad(SKY_HOURS[load.indexOf(peak)])}:00`;
  if (collisions) return `${head} · ${clash}`;
  // القاعات التي يراها القارئ هي قاعات نطاقه (FR-DSH-024)، فلا يُطمأن إلى ما وراءه.
  return `${head} · لا تعارض في قاعات نطاقك`;
}

// ── سماء اليوم خارج النهار: الليل بعد الثامنة مساءً، وما قبل الفجر حتى الثامنة صباحاً ──────────────────────
/**
 * الشريط يرسم ساعات 08:00–20:00، وكانت سماؤه تنطفئ خارجهما: بعد الثامنة مساءً لا قمر ولا نجوم ولا ما يقول إن اليوم
 * انتهى، وقبل الثامنة صباحاً ألوانُ نهارٍ بلا شمس. فلليوم ثلاثة أوجه بدقيقة الكويت (0..1439):
 *  - «predawn» 00:00–07:59: الليل يرقّ نحو الفجر، والسطر يقود إلى أول محاضرة اليوم؛
 *  - «day»     08:00–19:59: الشريط كما كان (الشمس ثم الهلال في دقيقتهما)؛
 *  - «night»   20:00–23:59: اليوم انتهى، والسطر يقول أول محاضرة غداً أو «لا محاضرات غداً».
 */
export type SkyFace = "predawn" | "day" | "night";

export function skyFace(minute: number): SkyFace {
  const m = ((Math.floor(Number(minute) || 0) % 1440) + 1440) % 1440;
  return m < SKY_FROM * 60 ? "predawn" : m < SKY_TO * 60 ? "day" : "night";
}

/**
 * دقيقةُ الكويت ووجهُ السماء الآن، أياً كانت منطقة الجهاز: صفوف «اليوم» يومُ الكويت (dashboardRoutes)،
 * فجهازٌ مضبوطٌ على UTC يقرأ الثامنة مساءً في الكويت 17:00 ولا يجوز أن يرسم نهاراً.
 */
export function skyClock(at: Date = new Date()): { minute: number; day: string; weekday: number; face: SkyFace } {
  const now = kuwaitNow(at);
  return { minute: now.minute, day: now.day, weekday: now.weekday, face: skyFace(now.minute) };
}

/** كم قبل شروق الكويت يبدأ وهجُ الفجر (دقائق). */
const DAWN_LEAD = 120;

/** وهجُ الفجر 0..1 عند حافّة الثامنة صباحاً: صفرٌ إلا قبل الثامنة، يبدأ قبل الشروق الحقيقي بساعتين ويكتمل عنده. */
export function skyDawn(minute: number, sun: SkySun = SKY_DEFAULT_SUN): number {
  if (skyFace(minute) !== "predawn") return 0;
  const k = (minute - (sun.sunrise - DAWN_LEAD)) / DAWN_LEAD;
  return Math.round(Math.min(1, Math.max(0, k)) * 1000) / 1000;
}

/**
 * القمرُ أو الشمس خارج النهار وموضعه: x نسبةٌ مئوية من حافّة الثامنة صباحاً (اليمين)، وy ارتفاعٌ 0..1 على قوس الشمس.
 * الليل: هلالٌ عالٍ قرب حافّة الثامنة مساءً. قبل الثامنة صباحاً: هلالٌ يميل للغروب ما لم تشرق الشمس، ثم شمسٌ تطلع
 * عند حافّة الثامنة على ارتفاعها الحقيقي، فتتّصل بشمس النهار عند 08:00. النهار (null): الشمس في دقيقتها كما كانت.
 */
export function skyAfterHoursOrb(minute: number, sun: SkySun = SKY_DEFAULT_SUN): { kind: "sun" | "moon"; x: number; y: number } | null {
  const face = skyFace(minute);
  if (face === "day") return null;
  if (face === "night") return { kind: "moon", x: 90, y: 0 };
  if (skyIsNight(minute, sun)) return { kind: "moon", x: 92, y: 0 };
  return { kind: "sun", x: 3, y: Math.round(skySunHeight(minute, sun) * 1000) / 1000 };
}

/** محاضرةٌ كما يحتاجها سطر السماء: وقتها واسم مقررها (أو رمزه). */
export interface SkyLecture extends SkyRow { courseName?: string | null; courseCode?: string | null }
/** الغد كما يعيده /api/dashboard: أول محاضرةٍ في يوم الكويت التالي من نطاق القارئ، أو null (لا محاضرات، أو الجمعة والسبت). */
export interface SkyTomorrow { first: SkyLecture | null }

const clockText = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const lectureText = (row: SkyLecture) => {
  const name = String(row.courseName || row.courseCode || "").trim();
  const clock = clockText(minutesOf(row.startTime));
  return name ? `${clock} — ${name}` : clock;
};

/**
 * سطرُ السماء خارج النهار (نصٌّ حقيقي فوق الشريط، بأرقامٍ لاتينية كبقية الواجهة):
 *  - الليل: «انتهى اليوم · أول محاضرة غداً 08:00 — مبادئ الإحصاء»، أو «انتهى اليوم · لا محاضرات غداً».
 *    يومٌ بلا محاضرات يبدأ بـ«لا محاضرات اليوم»، وعطلة الأسبوع بـ«اليوم عطلة». وإن بقيت محاضرةٌ بعد الثامنة
 *    (دوامٌ شاملٌ أطول) لا يُقال «انتهى اليوم» بل «آخر محاضرة تنتهي 21:15». وبلا خبرٍ عن الغد (tomorrow غائب) لا يُدّعى شيء عنه.
 *  - قبل الفجر: «أول محاضرة اليوم 08:00 — مبادئ الإحصاء»، أو «لا محاضرات اليوم»، أو «اليوم عطلة».
 *  - النهار: سطرٌ فارغ (skySentence هي جملة النهار).
 */
export function skyAfterHours(
  face: SkyFace, minute: number, today: readonly SkyLecture[],
  context: { weekend?: boolean; tomorrow?: SkyTomorrow | null } = {},
): string {
  if (face === "day") return "";
  const rows = [...today].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime));
  if (face === "predawn") {
    if (context.weekend) return "اليوم عطلة";
    return rows.length ? `أول محاضرة اليوم ${lectureText(rows[0])}` : "لا محاضرات اليوم";
  }
  const lastEnd = rows.reduce((last, row) => Math.max(last, minutesOf(row.endTime)), -1);
  const head = context.weekend ? "اليوم عطلة"
    : !rows.length ? "لا محاضرات اليوم"
    : lastEnd > minute ? `آخر محاضرة تنتهي ${clockText(lastEnd)}`
    : "انتهى اليوم";
  if (!context.tomorrow) return head;
  const first = context.tomorrow.first;
  return `${head} · ${first ? `أول محاضرة غداً ${lectureText(first)}` : "لا محاضرات غداً"}`;
}

/** ساعةُ أول محاضرة اليوم على الشريط (08..19)، أو null: مبناها أولُ ما يضيء قبل الفجر. */
export function skyFirstHour(today: readonly SkyRow[]): number | null {
  if (!today.length) return null;
  const start = Math.min(...today.map(row => minutesOf(row.startTime)));
  const hour = Math.floor(start / 60);
  return hour >= SKY_FROM && hour < SKY_TO ? hour : null;
}
