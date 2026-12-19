/**
 * ── «ابحث أو اسأل»: فهمُ السؤال وحسابُ جوابه ─────────────────────────────────
 *
 * سؤالٌ بالعامية، مكتوباً أو مسموعاً، يصير نيّةً محدّدة (parseAsk) ثم جواباً يُحسب من الجدول
 * نفسه (answerAsk). لا نموذجَ هنا: الجملةُ نفسها تعطي الجوابَ نفسه، بلا شبكة. وحين تعجز القواعد
 * يُسأل نموذجٌ لغويٌّ عن «النيّة» وحدها (askGemini في الخادم)، ثم يمرّ ما يقوله من هذه الدوال
 * نفسها: النموذجُ يفهم الجملة، والأرقامُ تأتي من الجدول.
 *
 * الجوابُ شكلٌ يُرسم لا فقرةٌ تُقرأ: جملةٌ واحدة، ورقمٌ كبير، وأعمدةٌ أو بطاقات. والدوالُّ نقيّة،
 * فتُختبر على بيانات صغيرة (tests/ask-engine.ts).
 */
import { AR, countOf } from "./arabicCount";
import type { FSchedule } from "../types";
import { DAY_FLAGS, DAY_LABELS, parseNaturalQuery } from "./naturalQuery";
import { FILLER_TOKENS, foldArabic, matchNames, nameTokens, tokensOf, type NameCandidate } from "./askText";

export type AskKind =
  | "freeRooms" | "room" | "instructor" | "time" | "gaps"
  | "topGaps" | "topLoad" | "roomLoad" | "openSections" | "conflicts" | "quality"
  | "courseSection" | "dayCount" | "move" | "choose" | "unknown";

export type AskTone = "good" | "warn" | "bad" | "plain";

/** أسماءُ الرموز التي ترسمها الواجهتان (الويب بـlucide، والآيفون بـSF Symbols). */
export type AskIcon = "door" | "users" | "bars" | "alert" | "clock" | "book" | "gauge" | "calendar" | "sparkles" | "swap" | "question" | "moon";

export interface AskParsed {
  kind: AskKind;
  heard: string;
  day: number | null;
  /** يوم الجمعة/السبت: لا دوام. */
  weekend?: "الجمعة" | "السبت";
  time: string | null;
  superlative?: "most" | "least";
  instructorId?: number;
  courseId?: number;
  section?: string;
  room?: string | null;
  code?: string | null;
  name?: string | null;
  /** مقرراتٌ متشابهة: السؤالُ يحتاج اختياراً. */
  choices?: Array<{ label: string; ask: string }>;
}

export interface AskContext {
  /** صفوفُ نطاق القارئ في الفصل. */
  rows: FSchedule[];
  /** كلُّ صفوف الفصل: للقاعات الفاضية وفراغات الأستاذ (وقتٌ ومكانٌ بلا مقرر). */
  universe: FSchedule[];
  courses: Array<{ AdCourseId: number; CourseName?: string; CourseCode?: string }>;
  instructors: Array<{ AdInstructorId: number; AdInstructorName?: string }>;
  placeholderIds: ReadonlySet<number>;
  /** مفتاحُ القاعة الموثَّقة، كما في كل شاشة (verifiedRoomKey). */
  roomKey: (row: FSchedule) => string;
  /** اليومُ بتوقيت الكويت (0 = الأحد … 6 = السبت) ودقيقةُ اليوم. */
  today: number;
  nowMinutes: number;
  /** ما تسمح به الصلاحيات. */
  can: { rooms: boolean; instructors: boolean; courses: boolean };
  /** نتيجةُ محرّك التحليل، تُحسب في الخادم حين يُسأل عنها. */
  analysis?: { score: number; critical: number; alerts: Array<{ severity: string; title: string }> };
}

export interface AskLecture {
  id: number | string;
  code: string; name: string; section: string; instructor: string;
  days: string[]; start: string; end: string; room: string; hall: string;
}

export interface AskAnswer {
  ok: boolean;
  kind: AskKind;
  heard: string;
  /** ما فهمه السؤال في ثلاث كلمات: «قاعات فاضية · الثلاثاء · 10:00». */
  understood: string;
  icon: AskIcon;
  sentence: string;
  hero?: { value: string; unit?: string; label?: string; tone?: AskTone };
  rooms?: Array<{ building: string; hall: string }>;
  bars?: Array<{ label: string; value: number; display: string; hint?: string }>;
  lectures?: AskLecture[];
  gauge?: { value: number; max: number; label: string; tone: AskTone };
  gaps?: Array<{ day: string; from: string; to: string; minutes: number }>;
  choices?: Array<{ label: string; ask: string }>;
  open?: { view: "schedules" | "searchRoom" | "searchRoomTime" | "searchInstructor" | "searchAdvanced"; prefill?: Record<string, string | number> };
  /** معاينةُ نقلٍ: تُحسب عند `/api/intelligence/nl-move`، فلا يُكتب شيءٌ بجملة. */
  move?: { code: string; day: number | null; time: string | null };
  suggestions: Array<{ text: string; icon: AskIcon }>;
  source: "rules" | "gemini";
}

/* ───────────────────────── مفرداتُ العامية ───────────────────────── */

const has = (text: string, pattern: RegExp) => pattern.test(text);
const TOMORROW = /(^| )(باجر|بكره|بكرا|غدا|غدآ|بكرة)( |$)/;
const TODAY = /(^| )(اليوم|اليوم هذا)( |$)/;
const NOW = /(^| )(الحين|الان|حاليا|هسه|هسا|توه|الان)( |$)/;
const WHO = /(^| )(منو|مين|من|اي|ايش|اي واحد|اي وحده)( |$)/;
const MOST = /(اكثر|اعلي|اعلى|الاكثر|اكبر|الاعلي|اغلب|اطول)/;
const LEAST = /(اقل|ادني|الاقل|اصغر|اقصر)/;
const INSTRUCTOR_WORD = /(استاذ|دكتور|دكاتره|اساتذه|مدرس|مدرسين|عضو هيئه|هيئه تدريس|دكتوره)/;
const GAP_WORD = /(فراغ|فراغات|فجوه|فجوات|وقت فاضي|وقت فاضيه|وقت فارغ|ثقوب)/;
const LOAD_WORD = /(محاضرات|محاضره|حصص|شعب|نصاب|عبء|عبئ|ساعات|ضغط|مشغول|مشغوله|حمل)/;
const ROOM_WORD = /(قاعه|قاعات|غرفه|غرف|مدرج|معمل|مختبر)/;
const BUSY_WORD = /(اشغال|مشغوله|مشغول|ازدحام|زحمه|مزدحمه|مزدحم|استخدام|ضغط|حجز|محجوزه)/;
const FREE_WORD = /(فاضي|فاضيه|فارغ|فارغه|متاح|متاحه|شاغر|شاغره|مو مشغول|مب مشغول|ما عليها)/;
const SECTION_WORD = /(شعبه|شعب|سكشن|مجموعه)/;
const NO_INSTRUCTOR = /(بدون استاذ|بدون دكتور|بدون مدرس|ما لها استاذ|ما لها دكتور|ما عليها استاذ|ما عليها دكتور|ما اسند|مو مسند|غير مسند|بلا استاذ|بلا دكتور|بلا مدرس|من غير استاذ|من غير دكتور|ما فيها استاذ|ما فيها دكتور|ما فيه دكتور|ما فيه استاذ|مافيها دكتور|مافيه دكتور|هيئه تدريسيه|مفتوحه)/;
const CONFLICT_WORD = /(تعارض|تعارضات|تضارب|حجز مزدوج|موانع|مانع|مشاكل|مشكله|اخطاء|مخالفات)/;
const QUALITY_WORD = /(جوده|تقييم|درجه الجدول|درجه الجدول|حاله الجدول|وضع الجدول|صحه الجدول|كيف الجدول|الجدول عامل|شلون الجدول|شلون وضع)/;
const COUNT_WORD = /(^| )(كم|شكثر|كام|قد ايش|عدد|اجمالي|مجموع)( |$)/;
const LECTURE_WORD = /(محاضره|محاضرات|حصه|حصص|شعبه|شعب|موعد|مواعيد)/;
const WHERE_WORD = /(^| )(وين|فين|اين|مكان|وينها|وينه)( |$)/;
const WHEN_WORD = /(^| )(متى|وقت|متي|ايش وقت|شنو وقت|اي وقت)( |$)/;
const WHO_TEACHES = /(منو دكتور|مين دكتور|منو استاذ|مين استاذ|منو يدرس|مين يدرس|منو مدرس|مين مدرس|دكتور|استاذ|يدرس|مدرس)/;

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const toMinutes = (value: unknown) => { const [h, m] = String(value || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const DAY_START = 8 * 60;
const DAY_END = 20 * 60;
const DAY_SPAN = DAY_END - DAY_START;

export const dayOfRow = (row: FSchedule, index: number) => Boolean((row as any)[DAY_FLAGS[index]]);
const rowDays = (row: FSchedule) => DAY_FLAGS.map((_, i) => (dayOfRow(row, i) ? DAY_LABELS[i] : "")).filter(Boolean);

/** «3س 20د»: مدّةٌ تُقرأ بنظرة. */
export function durationText(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60), m = total % 60;
  if (!h) return `${m}د`;
  return m ? `${h}س ${m}د` : `${h}س`;
}

const num = (value: number) => value.toLocaleString("en-US");
const superlativeOf = (which: string | undefined, what: string) => [which === "least" ? "الأقل" : "الأكثر", what].join(" ");
const CONFLICT = { one: "تعارض", two: "تعارضان", few: "تعارضات", many: "تعارضاً" };
const dayPhrase = (day: number | null) => (day !== null ? `يوم ${DAY_LABELS[day]}` : "في الأسبوع");

/* ───────────────────────── الفهم ───────────────────────── */

/** رقمٌ في الجملة ليس ساعةً ولا رمز قاعة: يصلح رقمَ شعبةٍ إن سبقه اسمُ مقرر. */
function sectionNumber(folded: string): string | undefined {
  const explicit = folded.match(/(?:شعبه|سكشن|مجموعه)\s*(\d{1,3})\b/) || folded.match(/\b(\d{1,3})\s*(?:شعبه|سكشن)\b/);
  if (explicit) return String(Number(explicit[1]));
  if (/(الساعه|ساعه)\s*\d/.test(folded) || /\d\s*:\s*\d/.test(folded) || /\d\s*(ص|م|صباحا|مساء|عصرا)(?= |$)/.test(folded)) return undefined;
  const bare = folded.match(/\b(\d{1,3})\b/);
  return bare ? String(Number(bare[1])) : undefined;
}

/** اليومُ المقصود: اسمُه، أو «باجر»، أو «اليوم». الجمعةُ والسبتُ يُقالان صراحةً: لا دوام. */
export function resolveDay(folded: string, today: number): { day: number | null; weekend?: "الجمعة" | "السبت" } {
  const named: Array<[RegExp, number]> = [
    [/(^| )(ال)?احد( |$)/, 0], [/(^| )(ال)?(اثنين|اتنين)( |$)/, 1], [/(^| )(ال)?ثلاثاء( |$)/, 2],
    [/(^| )(ال)?اربعاء( |$)/, 3], [/(^| )(ال)?خميس( |$)/, 4], [/(^| )(ال)?جمعه( |$)/, 5], [/(^| )(ال)?سبت( |$)/, 6],
  ];
  let index: number | null = null;
  for (const [pattern, value] of named) if (pattern.test(folded)) { index = value; break; }
  if (index === null && has(folded, TOMORROW)) index = (today + 1) % 7;
  if (index === null && (has(folded, TODAY) || has(folded, NOW))) index = today;
  if (index === 5) return { day: null, weekend: "الجمعة" };
  if (index === 6) return { day: null, weekend: "السبت" };
  return { day: index };
}

function pickByName(matches: ReturnType<typeof matchNames>): number | null {
  if (!matches.length) return null;
  const [top, second] = matches;
  if (!second || top.score >= second.score * 1.25 || (top.covered > second.covered && top.score > second.score)) return top.id;
  return null;
}

/** المقرراتُ التي لها مواعيدُ في النطاق وحدها: لا فائدة من مطابقة كتالوجٍ لا يظهر في جدول القارئ. */
function scopedCourses(ctx: AskContext): NameCandidate[] {
  const seen = new Set<number>();
  for (const row of ctx.rows) seen.add(Number(row.AdCourseId));
  const out: NameCandidate[] = [];
  for (const course of ctx.courses) {
    if (!seen.has(Number(course.AdCourseId))) continue;
    out.push({ id: Number(course.AdCourseId), name: String(course.CourseName || "") });
  }
  return out;
}

function scopedInstructors(ctx: AskContext): NameCandidate[] {
  const seen = new Set<number>();
  for (const row of ctx.universe) seen.add(Number(row.AdInstructorId));
  const out: NameCandidate[] = [];
  for (const person of ctx.instructors) {
    if (!seen.has(Number(person.AdInstructorId)) || ctx.placeholderIds.has(Number(person.AdInstructorId))) continue;
    out.push({ id: Number(person.AdInstructorId), name: String(person.AdInstructorName || "") });
  }
  return out;
}

/** هل في الجملة اسمُ مقرر (مع رقم شعبةٍ يحسم الالتباس)؟ */
function findCourse(folded: string, queryTokens: string[], ctx: AskContext, section?: string): { courseId?: number; choices?: AskParsed["choices"] } {
  const candidates = scopedCourses(ctx);
  const byName = matchNames(queryTokens, candidates);
  /* رمزُ المقرر: رقمٌ مطابقٌ تماماً، ما لم يُكتب «شعبة» قبله. */
  const codeWord = folded.match(/\b(\d{3,7})\b/);
  if (codeWord && !/(شعبه|سكشن)\s*\d/.test(folded)) {
    const hit = ctx.courses.find(course => String(course.CourseCode || "").trim() === codeWord[1] && candidates.some(c => c.id === Number(course.AdCourseId)));
    if (hit) return { courseId: Number(hit.AdCourseId) };
  }
  if (!byName.length) return {};
  /* الاسمُ المشترك («مقدمة…») يضمّ مقرراتٍ كثيرة: رقمُ الشعبة يختار التي لها تلك الشعبة. */
  let pool = byName.filter(match => match.score >= byName[0].score * 0.6);
  if (section) {
    const withSection = pool.filter(match => ctx.rows.some(row => Number(row.AdCourseId) === match.id && String(Number(row.SCode)) === section));
    if (withSection.length) pool = withSection;
  }
  if (pool.length === 1) return { courseId: pool[0].id };
  const top = pool[0];
  if (top.score >= pool[1].score * 1.25 && top.covered >= 2) return { courseId: top.id };
  return { choices: pool.slice(0, 4).map(match => ({ label: match.name, ask: `${match.name}${section ? ` شعبة ${section}` : ""}` })) };
}

export function parseAsk(input: string, ctx: AskContext): AskParsed {
  const heard = String(input || "").replace(/\s+/g, " ").trim();
  const folded = foldArabic(heard);
  const base: AskParsed = { kind: "unknown", heard, day: null, time: null };
  if (folded.length < 2) return base;

  const dayInfo = resolveDay(folded, ctx.today);
  const natural = parseNaturalQuery(heard);
  let time = natural.time;
  if (has(folded, NOW) && !time) time = clock(ctx.nowMinutes);
  const withDay = { ...base, day: dayInfo.day ?? natural.day ?? null, weekend: dayInfo.weekend, time };
  if (dayInfo.weekend) withDay.day = null;
  const superlative: AskParsed["superlative"] = has(folded, LEAST) && !has(folded, MOST) ? "least" : has(folded, MOST) ? "most" : undefined;

  /* 1) تعديل: أمرٌ لا سؤال — يُحوَّل إلى معاينةٍ عند نقطة النقل الموجودة. */
  if (natural.intent === "move" && natural.code) return { ...withDay, kind: "move", code: natural.code };

  /* 2) أرقامُ الجدول الكلية. */
  if (has(folded, CONFLICT_WORD) && (COUNT_WORD.test(folded) || has(folded, /(في|عندنا|عندي|فيه|باقي|موجود)/))) return { ...withDay, kind: "conflicts" };
  if (has(folded, QUALITY_WORD)) return { ...withDay, kind: "quality" };
  if (has(folded, COUNT_WORD) && has(folded, SECTION_WORD) && has(folded, NO_INSTRUCTOR)) return { ...withDay, kind: "openSections" };
  if (has(folded, NO_INSTRUCTOR) && has(folded, SECTION_WORD)) return { ...withDay, kind: "openSections" };

  /* 3) ترتيبٌ: «منو أكثر أستاذ…»، «أي قاعة أكثر…». */
  if (superlative && has(folded, INSTRUCTOR_WORD) && has(folded, GAP_WORD)) return { ...withDay, kind: "topGaps", superlative };
  if (superlative && has(folded, INSTRUCTOR_WORD) && has(folded, LOAD_WORD)) return { ...withDay, kind: "topLoad", superlative };
  if (superlative && has(folded, ROOM_WORD) && (has(folded, BUSY_WORD) || has(folded, FREE_WORD) || has(folded, LOAD_WORD))) {
    return { ...withDay, kind: "roomLoad", superlative: has(folded, FREE_WORD) && !has(folded, BUSY_WORD) ? "least" : superlative };
  }
  if (!superlative && has(folded, ROOM_WORD) && has(folded, BUSY_WORD)) return { ...withDay, kind: "roomLoad", superlative: "most" };
  if (superlative && has(folded, INSTRUCTOR_WORD)) return { ...withDay, kind: "topLoad", superlative };

  /* 4) قاعاتٌ فاضية. */
  if (has(folded, ROOM_WORD) && has(folded, FREE_WORD) && !natural.room) return { ...withDay, kind: "freeRooms" };
  if (natural.intent === "freeRooms") return { ...withDay, kind: "freeRooms" };

  /* 5) مقرر (باسمه ورقم شعبته): «مقدمة 12 منو دكتورها؟»، «وين شعبة 3 من الإحصاء؟». */
  const queryTokens = tokensOf(heard).filter(token => !/^\d+$/.test(token));
  const section = sectionNumber(folded);
  const contentTokens = queryTokens.filter(token => !FILLER_TOKENS.has(token));
  const instructorMatches = ctx.can.instructors ? matchNames(contentTokens, scopedInstructors(ctx), 4) : [];
  const courseHit = ctx.can.courses ? findCourse(folded, contentTokens, ctx, section) : {};
  const instructorId = instructorMatches.length ? pickByName(instructorMatches) : null;

  /* اسمُ الأستاذ أقوى من اسم المقرر حين يغطّي أكثر كلمات الجملة. */
  const courseScore = courseHit.courseId ? (matchNames(contentTokens, scopedCourses(ctx)).find(m => m.id === courseHit.courseId)?.score || 0) : 0;
  const instructorScore = instructorId ? (instructorMatches.find(m => m.id === instructorId)?.score || 0) : 0;
  if (courseHit.courseId && courseScore >= instructorScore) return { ...withDay, kind: "courseSection", courseId: courseHit.courseId, section };
  if (courseHit.choices?.length && !instructorId) return { ...withDay, kind: "choose", section, choices: courseHit.choices };
  /* «أحمد» وحده يطابق أكثر من أستاذ: يُسأل بدل أن يُخمَّن. */
  if (!instructorId && instructorMatches.length > 1 && instructorMatches[0].covered === instructorMatches[1].covered && !courseHit.courseId) {
    const asked = has(folded, GAP_WORD) ? "فراغات" : "جدول";
    return { ...withDay, kind: "choose", choices: instructorMatches.slice(0, 4).map(match => ({ label: match.name, ask: `${asked} ${match.name}` })) };
  }

  /* 6) أستاذٌ بعينه: جدولُه أو فراغاتُه. */
  if (instructorId) {
    if (has(folded, GAP_WORD)) return { ...withDay, kind: "gaps", instructorId };
    return { ...withDay, kind: "instructor", instructorId };
  }

  /* 7) قاعةٌ بعينها. */
  if (natural.room) return { ...withDay, kind: "room", room: natural.room };

  /* 8) كم محاضرةً؟ ومن غير اسمٍ: مواعيدُ يومٍ أو ساعة. */
  if (has(folded, COUNT_WORD) && has(folded, LECTURE_WORD)) return { ...withDay, kind: "dayCount" };
  /* «اليوم» و«باجر» وحدهما حشوٌ في كلامٍ لا يسأل عن الجدول («شلونك اليوم»): يلزم معهما سؤال. */
  const namedDay = natural.day !== null && natural.day !== undefined;
  const asksTimetable = namedDay || Boolean(natural.time) || /(شنو|ايش|وش|عندنا|عندي|مواعيد|جدول|محاضر|حصص|حصه|فيه|مين|منو|كم)/.test(folded);
  if ((withDay.day !== null || withDay.weekend || time) && asksTimetable) {
    if (has(folded, GAP_WORD) && has(folded, INSTRUCTOR_WORD)) return { ...withDay, kind: "topGaps", superlative: "most" };
    return { ...withDay, kind: "time" };
  }
  return { ...withDay, kind: "unknown" };
}

/* ───────────────────────── الاقتراحات ───────────────────────── */

const CATALOG: Array<{ text: string; icon: AskIcon; needs: "rooms" | "instructors" | "courses" | "any"; words: string }> = [
  { text: "قاعات فارغة غداً 10", icon: "door", needs: "rooms", words: "قاعه قاعات فاضي فاضيه متاح باجر" },
  { text: "من أكثر أستاذ لديه فراغات؟", icon: "clock", needs: "instructors", words: "اكثر استاذ دكتور فراغ فراغات منو" },
  { text: "أي قاعة أكثر إشغال الأحد؟", icon: "bars", needs: "rooms", words: "قاعه اشغال اكثر ازدحام الاحد" },
  { text: "كم شعبة بدون أستاذ؟", icon: "users", needs: "courses", words: "كم شعبه بدون استاذ دكتور" },
  { text: "كم تعارض باقي؟", icon: "alert", needs: "any", words: "كم تعارض تعارضات مشاكل باقي" },
  { text: "كيف وضع الجدول؟", icon: "gauge", needs: "any", words: "جوده وضع الجدول تقييم حاله" },
  { text: "من أكثر أستاذ لديه محاضرات؟", icon: "users", needs: "instructors", words: "اكثر استاذ محاضرات حصص نصاب منو" },
  { text: "كم محاضرة عندنا الثلاثاء؟", icon: "calendar", needs: "any", words: "كم محاضره محاضرات الثلاثاء الاحد الاثنين" },
  { text: "قاعات فارغة الآن", icon: "door", needs: "rooms", words: "قاعه فاضيه الحين الان" },
];

export function askSuggestions(can: AskContext["can"], heard = "", limit = 3): AskAnswer["suggestions"] {
  const allowed = CATALOG.filter(item => item.needs === "any" || can[item.needs]);
  const query = new Set(tokensOf(heard));
  const scored = allowed.map((item, index) => ({ item, index, score: tokensOf(item.words).filter(word => query.has(word)).length }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map(({ item }) => ({ text: item.text, icon: item.icon }));
}

/* ───────────────────────── الجواب ───────────────────────── */

const lectureOf = (row: FSchedule, ctx: AskContext, courseById: Map<number, any>, instructorById: Map<number, any>): AskLecture => ({
  id: (row as any).id,
  code: String(courseById.get(Number(row.AdCourseId))?.CourseCode || ""),
  name: String((row as any).AdCourseName || courseById.get(Number(row.AdCourseId))?.CourseName || ""),
  section: String(row.SCode ?? ""),
  instructor: String(instructorById.get(Number(row.AdInstructorId))?.AdInstructorName || ""),
  days: rowDays(row), start: String(row.fstarttime || ""), end: String(row.fendtime || ""),
  room: String(row.AdRoomCode || ""), hall: String(row.AdRoomHall || ""),
});

const sortByTime = (a: FSchedule, b: FSchedule) => toMinutes(a.fstarttime) - toMinutes(b.fstarttime);
const onDay = (row: FSchedule, day: number | null) => day === null || dayOfRow(row, day);
const atTime = (row: FSchedule, time: string | null) => !time || (toMinutes(row.fstarttime) <= toMinutes(time) && toMinutes(row.fendtime) > toMinutes(time));

/** يدمج فتراتٍ متداخلة: شعبتان في الوقت نفسه لأستاذٍ واحد أو قاعةٍ واحدة تُحسبان مرةً. */
export function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = intervals.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e); else out.push([s, e]);
  }
  return out;
}

export function instructorGaps(rows: FSchedule[], dayIndexes: number[]): Array<{ day: string; from: string; to: string; minutes: number }> {
  const gaps: Array<{ day: string; from: string; to: string; minutes: number }> = [];
  for (const day of dayIndexes) {
    const merged = mergeIntervals(rows.filter(row => dayOfRow(row, day)).map(row => [toMinutes(row.fstarttime), toMinutes(row.fendtime)]));
    for (let i = 1; i < merged.length; i++) {
      const gap = merged[i][0] - merged[i - 1][1];
      if (gap >= 30) gaps.push({ day: DAY_LABELS[day], from: clock(merged[i - 1][1]), to: clock(merged[i][0]), minutes: gap });
    }
  }
  return gaps;
}

const understoodOf = (head: string, parsed: AskParsed, extra: string[] = []) =>
  [head, parsed.weekend || (parsed.day !== null ? DAY_LABELS[parsed.day] : ""), parsed.time || "", ...extra].filter(Boolean).join(" · ");

function weekendAnswer(parsed: AskParsed, ctx: AskContext): AskAnswer {
  return {
    ok: true, kind: parsed.kind, heard: parsed.heard, understood: understoodOf("إجازة", parsed), icon: "moon",
    sentence: `${parsed.weekend} إجازة، ما في دوام ولا محاضرات.`,
    hero: { value: "—", label: parsed.weekend, tone: "plain" },
    suggestions: askSuggestions(ctx.can, ""), source: "rules",
  };
}

export function answerAsk(parsed: AskParsed, ctx: AskContext): AskAnswer {
  const courseById = new Map(ctx.courses.map(c => [Number(c.AdCourseId), c]));
  const instructorById = new Map(ctx.instructors.map(p => [Number(p.AdInstructorId), p]));
  const lecture = (row: FSchedule) => lectureOf(row, ctx, courseById, instructorById);
  const suggestions = (text = "") => askSuggestions(ctx.can, text);
  const dayList = parsed.day === null ? [0, 1, 2, 3, 4] : [parsed.day];
  const when = [parsed.day !== null ? `يوم ${DAY_LABELS[parsed.day]}` : "", parsed.time ? `الساعة ${parsed.time}` : ""].filter(Boolean).join(" ");
  const answer = (fields: Omit<AskAnswer, "ok" | "heard" | "kind" | "suggestions" | "source"> & Partial<Pick<AskAnswer, "suggestions">>): AskAnswer =>
    ({ ok: true, kind: parsed.kind, heard: parsed.heard, suggestions: suggestions(parsed.heard), source: "rules", ...fields });

  if (parsed.weekend && ["freeRooms", "time", "room", "instructor", "dayCount", "topGaps", "roomLoad", "topLoad"].includes(parsed.kind)) return weekendAnswer(parsed, ctx);

  switch (parsed.kind) {
    case "freeRooms": {
      const known = new Map<string, { building: string; hall: string }>();
      for (const row of ctx.universe) { const key = ctx.roomKey(row); if (key) known.set(key, { building: String(row.AdRoomCode || ""), hall: String(row.AdRoomHall || "") }); }
      const busy = new Set(ctx.universe.filter(row => onDay(row, parsed.day) && atTime(row, parsed.time)).map(row => ctx.roomKey(row)).filter(Boolean));
      const free = [...known.entries()].filter(([key]) => !busy.has(key)).map(([, room]) => room);
      const total = known.size;
      return answer({
        understood: understoodOf("قاعات فارغة", parsed), icon: "door",
        sentence: total ? `القاعات الفارغة ${num(free.length)} من أصل ${num(total)}${when ? `، ${when}` : ""}.` : "ما عندي قاعات موثّقة أعرض حالتها.",
        hero: { value: num(free.length), unit: "قاعة", label: `من ${num(total)}`, tone: free.length ? "good" : "bad" },
        gauge: total ? { value: free.length, max: total, label: "فارغة", tone: free.length ? "good" : "bad" } : undefined,
        rooms: free.slice(0, 24), open: { view: "searchRoomTime" },
      });
    }
    case "room": {
      const matched = ctx.universe.filter(row => String(row.AdRoomCode || "").includes(parsed.room || "") || `${row.AdRoomCode || ""}-${row.AdRoomHall || ""}` === parsed.room)
        .filter(row => onDay(row, parsed.day) && atTime(row, parsed.time)).sort(sortByTime);
      return answer({
        understood: understoodOf(`قاعة ${parsed.room}`, parsed), icon: "door",
        sentence: matched.length ? `في القاعة ${parsed.room} ${countOf(matched.length, AR.lecture)}${when ? `، ${when}` : ""}.` : `القاعة ${parsed.room} فارغة${when ? `، ${when}` : ""}.`,
        hero: { value: num(matched.length), unit: "محاضرة", tone: matched.length ? "plain" : "good" },
        lectures: matched.slice(0, 12).map(lecture), open: { view: "searchRoom", prefill: { mode: "searchRoom", building: String(parsed.room || "").split("-")[0] } },
      });
    }
    case "instructor": {
      const person = instructorById.get(Number(parsed.instructorId));
      const mine = ctx.rows.filter(row => Number(row.AdInstructorId) === parsed.instructorId).filter(row => onDay(row, parsed.day) && atTime(row, parsed.time)).sort(sortByTime);
      const name = String(person?.AdInstructorName || "");
      return answer({
        understood: understoodOf(name, parsed), icon: "calendar",
        sentence: mine.length ? `${name}: ${num(mine.length)} ${mine.length === 1 ? "محاضرة" : "محاضرات"}${when ? ` ${when}` : " في الأسبوع"}.` : `${name} ما عنده محاضرات${when ? ` ${when}` : ""}.`,
        hero: { value: num(mine.length), unit: "محاضرة", tone: mine.length ? "plain" : "good" },
        lectures: mine.slice(0, 12).map(lecture), open: { view: "searchInstructor", prefill: { mode: "searchInstructor", instructorId: Number(parsed.instructorId) } },
      });
    }
    case "gaps": {
      const person = instructorById.get(Number(parsed.instructorId));
      const own = ctx.universe.filter(row => Number(row.AdInstructorId) === parsed.instructorId);
      const gaps = instructorGaps(own, dayList);
      const total = gaps.reduce((sum, gap) => sum + gap.minutes, 0);
      const name = String(person?.AdInstructorName || "");
      return answer({
        understood: understoodOf(`فراغات ${name}`, parsed), icon: "clock",
        sentence: gaps.length ? `${name} عنده ${num(gaps.length)} ${gaps.length === 1 ? "فراغ" : "فراغات"}، مجموعها ${durationText(total)}.` : `${name} ما عنده فراغات بين محاضراته.`,
        hero: { value: durationText(total), label: "مجموع الفراغات", tone: total > 240 ? "warn" : "plain" },
        gaps: gaps.slice(0, 20), open: { view: "searchInstructor", prefill: { mode: "searchInstructor", instructorId: Number(parsed.instructorId) } },
      });
    }
    case "topGaps": {
      const byInstructor = new Map<number, FSchedule[]>();
      for (const row of ctx.universe) {
        const id = Number(row.AdInstructorId);
        if (!id || ctx.placeholderIds.has(id)) continue;
        (byInstructor.get(id) || byInstructor.set(id, []).get(id)!).push(row);
      }
      const inScope = new Set(ctx.rows.map(row => Number(row.AdInstructorId)));
      const ranked = [...byInstructor.entries()].filter(([id]) => inScope.has(id)).map(([id, own]) => ({ id, minutes: instructorGaps(own, dayList).reduce((s, g) => s + g.minutes, 0) }))
        .filter(item => item.minutes > 0).sort((a, b) => parsed.superlative === "least" ? a.minutes - b.minutes : b.minutes - a.minutes).slice(0, 6);
      if (!ranked.length) return answer({ understood: understoodOf("فراغات الأساتذة", parsed), icon: "clock", sentence: "ما لقيت فراغات تستحق الذكر.", hero: { value: "0", label: "فراغ", tone: "good" } });
      const top = ranked[0];
      const topName = String(instructorById.get(top.id)?.AdInstructorName || "");
      const max = Math.max(...ranked.map(item => item.minutes));
      return answer({
        understood: understoodOf(parsed.superlative === "least" ? "أقل فراغات" : "أكثر فراغات", parsed), icon: "clock",
        sentence: `${topName} هو ${superlativeOf(parsed.superlative, "فراغاً")}، ${durationText(top.minutes)}، ${dayPhrase(parsed.day)}.`,
        hero: { value: durationText(top.minutes), label: topName, tone: "warn" },
        bars: ranked.map(item => ({ label: String(instructorById.get(item.id)?.AdInstructorName || ""), value: item.minutes / max, display: durationText(item.minutes) })),
        open: { view: "searchInstructor", prefill: { mode: "searchInstructor", instructorId: top.id } },
      });
    }
    case "topLoad": {
      const counts = new Map<number, number>();
      for (const row of ctx.rows.filter(r => onDay(r, parsed.day))) {
        const id = Number(row.AdInstructorId);
        if (!id || ctx.placeholderIds.has(id)) continue;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
      const ranked = [...counts.entries()].sort((a, b) => parsed.superlative === "least" ? a[1] - b[1] : b[1] - a[1]).slice(0, 6);
      if (!ranked.length) return answer({ understood: understoodOf("أحمال الأساتذة", parsed), icon: "users", sentence: "ما لقيت محاضرات أحسب منها.", hero: { value: "0", tone: "plain" } });
      const max = Math.max(...ranked.map(item => item[1]));
      const topName = String(instructorById.get(ranked[0][0])?.AdInstructorName || "");
      return answer({
        understood: understoodOf(parsed.superlative === "least" ? "أقل محاضرات" : "أكثر محاضرات", parsed), icon: "users",
        sentence: `${topName} هو ${superlativeOf(parsed.superlative, "محاضرات")}، ${countOf(ranked[0][1], AR.lecture)}، ${dayPhrase(parsed.day)}.`,
        hero: { value: num(ranked[0][1]), unit: "محاضرة", label: topName, tone: "plain" },
        bars: ranked.map(([id, count]) => ({ label: String(instructorById.get(id)?.AdInstructorName || ""), value: count / max, display: num(count) })),
        open: { view: "searchInstructor", prefill: { mode: "searchInstructor", instructorId: ranked[0][0] } },
      });
    }
    case "roomLoad": {
      const inScope = new Set(ctx.rows.map(row => ctx.roomKey(row)).filter(Boolean));
      const byRoom = new Map<string, { building: string; hall: string; slots: Map<number, Array<[number, number]>> }>();
      for (const row of ctx.universe) {
        const key = ctx.roomKey(row);
        if (!key || !inScope.has(key)) continue;
        const entry = byRoom.get(key) || byRoom.set(key, { building: String(row.AdRoomCode || ""), hall: String(row.AdRoomHall || ""), slots: new Map() }).get(key)!;
        for (const day of dayList) if (dayOfRow(row, day)) (entry.slots.get(day) || entry.slots.set(day, []).get(day)!).push([toMinutes(row.fstarttime), toMinutes(row.fendtime)]);
      }
      const capacity = DAY_SPAN * dayList.length;
      const ranked = [...byRoom.values()].map(room => {
        let used = 0;
        for (const list of room.slots.values()) used += mergeIntervals(list).reduce((s, [a, b]) => s + Math.max(0, Math.min(b, DAY_END) - Math.max(a, DAY_START)), 0);
        return { label: `${room.building} / ${room.hall}`, pct: Math.round((used / capacity) * 100) };
      }).sort((a, b) => parsed.superlative === "least" ? a.pct - b.pct : b.pct - a.pct).slice(0, 6);
      if (!ranked.length) return answer({ understood: understoodOf("إشغال القاعات", parsed), icon: "bars", sentence: "ما لقيت قاعات موثّقة أحسب إشغالها.", hero: { value: "0", tone: "plain" } });
      return answer({
        understood: understoodOf(parsed.superlative === "least" ? "أقل قاعة إشغالاً" : "أكثر قاعة إشغالاً", parsed), icon: "bars",
        sentence: `${ranked[0].label} هي ${superlativeOf(parsed.superlative, "إشغالاً")}، ${num(ranked[0].pct)}%${parsed.day !== null ? `، ${dayPhrase(parsed.day)}` : ""}.`,
        hero: { value: `${num(ranked[0].pct)}%`, label: ranked[0].label, tone: ranked[0].pct >= 85 ? "bad" : ranked[0].pct >= 60 ? "warn" : "good" },
        bars: ranked.map(item => ({ label: item.label, value: Math.max(0.02, item.pct / 100), display: `${num(item.pct)}%` })),
        open: { view: "searchRoomTime" },
      });
    }
    case "openSections": {
      const open = ctx.rows.filter(row => !Number(row.AdInstructorId) || ctx.placeholderIds.has(Number(row.AdInstructorId)));
      const sections = new Map<string, FSchedule>();
      for (const row of open) sections.set(`${row.AdCourseId}:${row.SCode}`, row);
      const list = [...sections.values()];
      return answer({
        understood: "شعب بدون أستاذ", icon: "users",
        sentence: list.length ? `${num(list.length)} ${list.length === 1 ? "شعبة" : "شعبة"} بدون أستاذ مسند.` : "كل الشعب لها أساتذة مسندون.",
        hero: { value: num(list.length), unit: "شعبة", tone: list.length ? "warn" : "good" },
        lectures: list.slice(0, 8).map(lecture), open: { view: "schedules" },
      });
    }
    case "conflicts": {
      const critical = ctx.analysis?.critical ?? 0;
      return answer({
        understood: "التعارضات", icon: "alert",
        sentence: critical ? `${num(critical)} ${critical === 1 ? "تعارض يمنع" : "تعارضات تمنع"} الاعتماد.` : "ما في تعارضات تمنع الاعتماد.",
        hero: { value: num(critical), unit: critical === 1 ? "تعارض" : "تعارضات", tone: critical ? "bad" : "good" },
        bars: (ctx.analysis?.alerts || []).filter(a => a.severity !== "info").slice(0, 4).map(a => ({ label: a.title, value: a.severity === "critical" ? 1 : 0.55, display: a.severity === "critical" ? "حرج" : "تنبيه" })),
        open: { view: "schedules" },
      });
    }
    case "quality": {
      const score = ctx.analysis?.score ?? 0;
      const tone: AskTone = score >= 85 ? "good" : score >= 65 ? "warn" : "bad";
      return answer({
        understood: "جودة الجدول", icon: "gauge",
        sentence: `جودة الجدول ${num(score)} من 100${(ctx.analysis?.critical || 0) ? `، وفيها ${countOf(ctx.analysis!.critical, CONFLICT)} تمنع الاعتماد` : ""}.`,
        hero: { value: num(score), unit: "/ 100", tone }, gauge: { value: score, max: 100, label: "الجودة", tone },
        bars: (ctx.analysis?.alerts || []).filter(a => a.severity !== "info").slice(0, 4).map(a => ({ label: a.title, value: a.severity === "critical" ? 1 : 0.55, display: a.severity === "critical" ? "حرج" : "تنبيه" })),
        open: { view: "schedules" },
      });
    }
    case "courseSection": {
      const course = courseById.get(Number(parsed.courseId));
      const all = ctx.rows.filter(row => Number(row.AdCourseId) === parsed.courseId);
      const pick = parsed.section ? all.filter(row => String(Number(row.SCode)) === parsed.section) : all;
      const name = String(course?.CourseName || "");
      if (!pick.length) {
        return answer({
          understood: name, icon: "book",
          sentence: parsed.section ? `ما لقيت شعبة ${parsed.section} من «${name}».` : `ما لقيت مواعيد لـ«${name}».`,
          hero: { value: "0", tone: "plain" }, open: { view: "searchAdvanced", prefill: { mode: "searchAdvanced", courseId: Number(parsed.courseId) } },
        });
      }
      const first = pick[0];
      const person = String(instructorById.get(Number(first.AdInstructorId))?.AdInstructorName || "");
      const single = pick.length === 1 || new Set(pick.map(r => r.SCode)).size === 1;
      const detail = single
        ? [person ? `مع ${person}` : "", `${rowDays(first).join(" و")} ${first.fstarttime}–${first.fendtime}`, first.AdRoomCode ? `قاعة ${first.AdRoomCode}/${first.AdRoomHall}` : ""].filter(Boolean).join("، ")
        : "";
      return answer({
        understood: `${name}${parsed.section ? ` · شعبة ${parsed.section}` : ""}`, icon: "book",
        sentence: single ? `شعبة ${first.SCode} من «${name}»: ${detail}.` : `«${name}» لها ${countOf(new Set(pick.map(r => r.SCode)).size, AR.section)}.`,
        hero: { value: String(single ? first.SCode : new Set(pick.map(r => r.SCode)).size), unit: single ? "شعبة" : "شعب", label: name, tone: "plain" },
        lectures: pick.sort(sortByTime).slice(0, 10).map(lecture),
        open: { view: "searchAdvanced", prefill: { mode: "searchAdvanced", courseId: Number(parsed.courseId) } },
      });
    }
    case "dayCount":
    case "time": {
      const matched = ctx.rows.filter(row => onDay(row, parsed.day) && atTime(row, parsed.time)).sort(sortByTime);
      const sections = new Set(matched.map(row => `${row.AdCourseId}:${row.SCode}`));
      return answer({
        understood: understoodOf("المحاضرات", parsed), icon: "calendar",
        sentence: matched.length ? `${num(sections.size)} ${sections.size === 1 ? "شعبة" : "شعبة"}${when ? ` ${when}` : " هذا الأسبوع"}.` : `ما في محاضرات${when ? ` ${when}` : ""}.`,
        hero: { value: num(sections.size), unit: "شعبة", tone: matched.length ? "plain" : "good" },
        lectures: matched.slice(0, 12).map(lecture), open: { view: "schedules" },
      });
    }
    case "move":
      return answer({
        understood: `نقل ${parsed.code}${parsed.day !== null ? ` · ${DAY_LABELS[parsed.day]}` : ""}${parsed.time ? ` · ${parsed.time}` : ""}`, icon: "swap",
        sentence: `أجهّز لك معاينة نقل ${parsed.code}. لن يتغيّر شيء قبل أن تؤكد.`,
        hero: { value: String(parsed.code), label: "معاينة فقط", tone: "plain" },
        move: { code: String(parsed.code), day: parsed.day, time: parsed.time },
      });
    case "choose":
      return answer({
        understood: "أكثر من مقرر", icon: "question", sentence: "هل تقصد واحداً من هذه؟",
        choices: parsed.choices, hero: { value: "؟", tone: "plain" },
      });
    default:
      return answer({
        understood: "", icon: "question",
        sentence: "ما فهمت السؤال بالضبط. جرّب واحداً من هذه:",
        hero: { value: "؟", tone: "plain" }, suggestions: askSuggestions(ctx.can, parsed.heard, 3),
      });
  }
}

/** كلماتُ الاسم الدالّة في جملةٍ: للاختبار ولطلب النموذج. */
export const contentWordsOf = (text: string) => nameTokens(text);
