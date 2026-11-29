/**
 * ── أساسُ «ما تحرّك» حين لا تحمل الجولةُ السابقة نسخة ─────────────────────
 *
 * المرساةُ لحظةُ آخِرِ نظرةٍ للتسجيل: إرجاعُ هذه الجولة أو قبولُها، وإلا
 * إرجاعُ الجولة السابقة أو قبولُها. **والإرسالُ ليس نظرة**: لو كان مرساةً
 * لرأى التسجيلُ في أول مراجعةٍ «تعديلاً واحداً منذ الإرسال» بدل الجدول كلِّه.
 *
 * واللقطةُ تحفظ ما كان قبل التعديل وتُنشأ لحظتَه. فأقدمُ لقطةٍ بعد المرساة
 * هي الحالُ قبل أوّلِ تعديلٍ في الجولة — أي ما رآه التسجيل آخرَ مرّة بعينه —
 * فتظهر التعديلاتُ المتتابعة كلُّها، لا آخرُها وحده. ونسخةُ الجولة نفسِها
 * تُستثنى، وإلا قُورنت الجولةُ بنفسها.
 *
 * وحين نظر التسجيلُ ولا لقطةَ بعده فلم يُعدَّل شيء: الجدولُ الحيُّ هو الأساس،
 * و«ما تحرّك» فارغ — لا «كلُّ موعدٍ مضاف» كما كان يُعرض لجدولٍ مقبولٍ لم يُمسّ.
 * وحين لم ينظر التسجيلُ قطّ ولا لقطة: أولُ مراجعةٍ حقاً.
 */
export interface BaselineRound {
  number: number;
  reviewedVersionId?: string;
  returnedAt?: string;
  acceptedAt?: string;
}

export interface BaselineCapture {
  id: string;
  createdAt: string;
}

export type BaselineChoice =
  | { kind: "capture"; versionId: string }
  | { kind: "reviewed" }
  | { kind: "none" };

export function chooseCaptureBaseline(rounds: BaselineRound[], round: number, historyNewestFirst: BaselineCapture[]): BaselineChoice {
  const currentRound = rounds.find(item => item.number === round);
  const previousRound = rounds
    .filter(item => item.number < round)
    .sort((a, b) => b.number - a.number)[0];
  const lastLookAt = currentRound?.returnedAt || currentRound?.acceptedAt
    || previousRound?.returnedAt || previousRound?.acceptedAt;
  const candidates = historyNewestFirst.filter(item => item.id !== currentRound?.reviewedVersionId
    && (!lastLookAt || String(item.createdAt) >= String(lastLookAt)));
  const oldest = candidates[candidates.length - 1];
  if (oldest) return { kind: "capture", versionId: oldest.id };
  if (lastLookAt) return { kind: "reviewed" };
  return { kind: "none" };
}

/**
 * ── «منذ متى؟»: الأساسُ كما كان الجدولُ في لحظةٍ يختارها القارئ ─────────────
 *
 * اللقطةُ تحفظ الحالَ قبل التعديل وتُنشأ لحظتَه. فالجدولُ كما كان عند `since`
 * هو ما حفظته أقدمُ لقطةٍ أُنشئت بعدها: الحالُ قبل أوّلِ تعديلٍ وقع بعد تلك
 * اللحظة. وإن لم تُنشأ بعدها لقطةٌ فلم يُعدَّل شيءٌ منذئذ، والجدولُ الحيُّ هو
 * الأساس (كـ«reviewed»).
 *
 * والقائمةُ مقصوصةٌ بسقف (`cap`): فإن امتلأت وكانت أقدمُ لقطةٍ فيها بعد `since`
 * فالسجلُّ المحفوظ لا يصل إلى ذلك الوقت. يُقارَن حينئذٍ من أقدمِ نقطةٍ متاحة،
 * ويُقال ذلك صراحةً (`truncated`) بدل أن يُعرض نصفُ الحصيلة كأنها كلُّها.
 */
export type SinceChoice =
  | { kind: "capture"; versionId: string; capturedAt: string; truncated: boolean }
  | { kind: "live"; truncated: false };

const instant = (value: unknown): number => {
  const time = new Date(String(value ?? "")).getTime();
  return Number.isFinite(time) ? time : Number.NaN;
};

/** القائمةُ امتلأت وكلُّها بعد بداية الفترة: بدايةُ الفترة أقدمُ مما بين أيدينا. */
export function historyMissesSince(sinceIso: string, historyNewestFirst: readonly BaselineCapture[], cap: number): boolean {
  const oldest = historyNewestFirst[historyNewestFirst.length - 1];
  return historyNewestFirst.length >= cap && Boolean(oldest) && instant(oldest.createdAt) >= instant(sinceIso);
}

export function chooseSinceBaseline(sinceIso: string, historyNewestFirst: readonly BaselineCapture[], cap: number): SinceChoice {
  const since = instant(sinceIso);
  const after = historyNewestFirst.filter(item => instant(item.createdAt) >= since);
  const oldest = after[after.length - 1];
  if (!oldest) return { kind: "live", truncated: false };
  return { kind: "capture", versionId: oldest.id, capturedAt: String(oldest.createdAt), truncated: historyMissesSince(sinceIso, historyNewestFirst, cap) };
}

/** بدايةُ اليوم بتوقيت الكويت (UTC+3، بلا توقيتٍ صيفي) — لا منتصفُ ليل UTC. */
export const KUWAIT_OFFSET_MS = 3 * 3600_000;
export function kuwaitStartOfDay(now: Date = new Date()): Date {
  const kuwait = new Date(now.getTime() + KUWAIT_OFFSET_MS);
  return new Date(Date.UTC(kuwait.getUTCFullYear(), kuwait.getUTCMonth(), kuwait.getUTCDate()) - KUWAIT_OFFSET_MS);
}

/** يومٌ ووقتٌ بتوقيت الكويت («2026-11-29» و«10:00») لحظةً مطلقة؛ وغيرُ الصالح `null`. */
export function kuwaitInstant(day: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const parsed = new Date(`${day}T${time}:00+03:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const SINCE_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const SINCE_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** «الأحد 29 نوفمبر · 10:00» بتوقيت الكويت، بأرقامٍ لاتينية وأسماءٍ عربية. */
export function kuwaitMomentLabel(iso: string | Date): string {
  const time = instant(iso instanceof Date ? iso.toISOString() : iso);
  if (!Number.isFinite(time)) return "—";
  const k = new Date(time + KUWAIT_OFFSET_MS);
  const hh = String(k.getUTCHours()).padStart(2, "0"), mm = String(k.getUTCMinutes()).padStart(2, "0");
  return `${SINCE_DAYS[k.getUTCDay()]} ${k.getUTCDate()} ${SINCE_MONTHS[k.getUTCMonth()]} · ${hh}:${mm}`;
}

/** سطرُ الفترة في ترويسة الورقة المطبوعة — في وضع «منذ متى؟» وحده. */
export function sincePrintLine(sinceIso: string | null | undefined): string | null {
  return sinceIso ? `التغييرات منذ: ${kuwaitMomentLabel(sinceIso)}` : null;
}

/* ── أوضاعُ «منذ متى؟» في الشاشة ─────────────────────────────────────────── */
export type ChangesSinceMode = "auto" | "round" | "authority" | "today" | "hour" | "custom";
export interface ChangesSinceChoice { mode: ChangesSinceMode; day?: string; time?: string }

/** لحظةُ البداية لوضعٍ زمني، أو `null` لوضعَي «آخر مراجعة» و«وثيقة الهيئة». */
export function sinceIsoFor(choice: ChangesSinceChoice, now: Date = new Date()): string | null {
  if (choice.mode === "today") return kuwaitStartOfDay(now).toISOString();
  if (choice.mode === "hour") return new Date(now.getTime() - 3600_000).toISOString();
  if (choice.mode === "custom") return kuwaitInstant(String(choice.day || ""), String(choice.time || ""))?.toISOString() || null;
  return null;
}

/** يومُ الكويت اليوم بصيغة حقل التاريخ («2026-11-29»). */
export function kuwaitDayInput(now: Date = new Date()): string {
  return new Date(now.getTime() + KUWAIT_OFFSET_MS).toISOString().slice(0, 10);
}

const SINCE_MODES: readonly ChangesSinceMode[] = ["auto", "round", "authority", "today", "hour", "custom"];
/** ما حُفظ على هذا الجهاز، بعد التحقق منه: وضعٌ مجهول أو تاريخٌ تالف يعود «تلقائياً». */
export function parseSinceChoice(raw: string | null | undefined): ChangesSinceChoice {
  try {
    const value = JSON.parse(String(raw || "null"));
    if (!value || !SINCE_MODES.includes(value.mode)) return { mode: "auto" };
    if (value.mode === "custom" && !kuwaitInstant(String(value.day || ""), String(value.time || ""))) return { mode: "auto" };
    return value.mode === "custom" ? { mode: "custom", day: value.day, time: value.time } : { mode: value.mode };
  } catch { return { mode: "auto" }; }
}
