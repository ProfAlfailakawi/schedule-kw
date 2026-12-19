/**
 * ── النموذجُ يفهم، والجدولُ يحسب ────────────────────────────────────────────────
 *
 * حين تعجز قواعدُ العامية عن سؤالٍ غريب، يُسأل نموذجٌ لغويٌّ سؤالاً واحداً فقط: «ما نيّةُ هذه الجملة؟».
 * جوابُه رقعةُ حقولٍ صغيرة (النيّة واليوم والساعة ومعرّفُ المقرر أو الأستاذ) تُفحص حقلاً حقلاً
 * ثم تمرّ على دوال الجدول نفسها: ما يقوله النموذجُ لا يصير رقماً في الجواب، ولا يُكتب شيءٌ بسببه.
 *
 * التكلفة صفر قصداً:
 *   - لا يعمل إلا بمفتاح `GEMINI_ASK_API_KEY` (قرارُ المالك في ٢٠ ديسمبر ٢٠٢٦: يحمل قيمةَ المفتاح الحالي نفسها).
 *   - سقفٌ يوميٌّ للخادم (٦٠) ولكل مستخدم (١٠)، فإن بلغه السؤالُ رجع إلى الاقتراحات.
 *   - ذاكرةُ جوابٍ ليوم الكويت: الجملةُ المكررة (بعد توحيد الحروف) لا تُرسل ثانيةً ولا تُحسب من السقف.
 *   - يُرسل نصُّ السؤال وأسماءُ المقررات والأساتذة الذين في نطاق القارئ فقط: لا أرقامَ مدنية ولا طلبة.
 */
import type { AskContext, AskKind, AskParsed } from "../../utils/askEngine";
import { requestGeminiScheduleLayer } from "./gemini";
import { foldArabic } from "../../utils/askText";

const KINDS: AskKind[] = ["freeRooms", "room", "instructor", "time", "gaps", "topGaps", "topLoad", "roomLoad", "openSections", "conflicts", "quality", "courseSection", "dayCount"];
const DAILY_SERVER_CAP = Math.max(0, Number(process.env.ASK_GEMINI_DAILY_CAP || 60));
const DAILY_USER_CAP = Math.max(0, Number(process.env.ASK_GEMINI_USER_CAP || 10));

const kuwaitDay = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const usage = { day: kuwaitDay(), total: 0, perUser: new Map<number, number>() };

function spend(userId: number): boolean {
  const today = kuwaitDay();
  if (usage.day !== today) { usage.day = today; usage.total = 0; usage.perUser.clear(); }
  if (usage.total >= DAILY_SERVER_CAP || (usage.perUser.get(userId) || 0) >= DAILY_USER_CAP) return false;
  usage.total += 1;
  usage.perUser.set(userId, (usage.perUser.get(userId) || 0) + 1);
  return true;
}

/** هل الطبقةُ مفعّلة؟ (مفتاحٌ مجانيٌّ مضبوط وسقفٌ أكبر من صفر.) */
export const askGeminiEnabled = () => Boolean(String(process.env.GEMINI_ASK_API_KEY || "").trim()) && DAILY_SERVER_CAP > 0 && DAILY_USER_CAP > 0;

const clean = <T>(value: unknown, allowed: readonly T[]): T | null => (allowed.includes(value as T) ? (value as T) : null);

/** رقعةُ النموذج إلى نيّةٍ صالحة، أو null. كلُّ حقلٍ يُتحقّق منه مقابل ما في النطاق فعلاً. */
export function parsedFromModel(json: any, heard: string, ctx: AskContext): AskParsed | null {
  const kind = clean<AskKind>(json?.kind, KINDS);
  if (!kind) return null;
  const day = Number.isInteger(json?.day) && json.day >= 0 && json.day <= 4 ? Number(json.day) : null;
  const time = /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(json?.time || "")) ? String(json.time).padStart(5, "0") : null;
  const courseId = Number(json?.courseId) || 0;
  const instructorId = Number(json?.instructorId) || 0;
  const courseOk = courseId && ctx.rows.some(row => Number(row.AdCourseId) === courseId);
  const instructorOk = instructorId && ctx.universe.some(row => Number(row.AdInstructorId) === instructorId) && !ctx.placeholderIds.has(instructorId);
  if (kind === "courseSection" && !courseOk) return null;
  if ((kind === "instructor" || kind === "gaps") && !instructorOk) return null;
  const room = typeof json?.room === "string" && /^[^\s]{1,6}-\d{1,4}$/.test(json.room.trim()) ? json.room.trim() : null;
  if (kind === "room" && !room) return null;
  const section = json?.section != null && /^\d{1,3}$/.test(String(json.section)) ? String(Number(json.section)) : undefined;
  const superlative = json?.superlative === "least" ? "least" : json?.superlative === "most" ? "most" : undefined;
  return { kind, heard, day, time, courseId: courseOk ? courseId : undefined, instructorId: instructorOk ? instructorId : undefined, section, room, superlative };
}

/** جوابُ النموذج الخام لجملةٍ مكررة؛ يُعاد فحصه على نطاق القارئ الحالي في كل مرة. */
const remembered = { day: kuwaitDay(), byQuestion: new Map<string, unknown>() };

export async function askGemini(heard: string, ctx: AskContext, userId: number): Promise<AskParsed | null> {
  if (!askGeminiEnabled() || heard.length < 3 || heard.length > 300) return null;
  const today = kuwaitDay();
  if (remembered.day !== today) { remembered.day = today; remembered.byQuestion.clear(); }
  const memoKey = foldArabic(heard);
  if (memoKey && remembered.byQuestion.has(memoKey)) return parsedFromModel(remembered.byQuestion.get(memoKey), heard, ctx);
  if (!spend(userId)) return null;
  const inScope = new Set(ctx.rows.map(row => Number(row.AdCourseId)));
  const people = new Set(ctx.rows.map(row => Number(row.AdInstructorId)));
  const courses = ctx.courses.filter(course => inScope.has(Number(course.AdCourseId))).slice(0, 250).map(course => ({ id: course.AdCourseId, name: course.CourseName, code: course.CourseCode }));
  const instructors = ctx.instructors.filter(p => people.has(Number(p.AdInstructorId)) && !ctx.placeholderIds.has(Number(p.AdInstructorId))).slice(0, 250).map(p => ({ id: p.AdInstructorId, name: p.AdInstructorName }));
  const result = await requestGeminiScheduleLayer([{ text: JSON.stringify({
    task: "The user spoke or typed a short question in Kuwaiti/Gulf Arabic about a university timetable; speech-to-text may have misspelled names. Classify it. Answer with ONE JSON object only. Never invent ids: use only ids from the lists, else null.",
    question: heard,
    kinds: {
      freeRooms: "which rooms are free (day, time optional)", room: "what is in one named room, room like ب-101", instructor: "one instructor's lectures",
      gaps: "one instructor's idle gaps", topGaps: "which instructors have the most/least idle gaps", topLoad: "which instructors have the most/least lectures",
      roomLoad: "which rooms are the most/least occupied", openSections: "how many sections have no instructor", conflicts: "how many conflicts", quality: "overall timetable quality",
      courseSection: "details of one course or one section of it (courseId, section number)", time: "what lectures exist on a day or at a time", dayCount: "how many lectures on a day",
    },
    today: ctx.today, daysIndex: "0=Sunday ... 4=Thursday; null if not a school day or not said",
    courses, instructors,
    output: { kind: "one of kinds", day: "0-4 or null", time: "HH:MM 24h or null", courseId: "id or null", section: "number or null", instructorId: "id or null", room: "string or null", superlative: "most|least|null" },
  }) }], { json: true, key: String(process.env.GEMINI_ASK_API_KEY || ""), budgetMs: 9_000 });
  if (!result || (result as any).failed) return null;
  const parsed = parsedFromModel((result as any).json, heard, ctx);
  if (parsed && memoKey && remembered.byQuestion.size < 500) remembered.byQuestion.set(memoKey, (result as any).json);
  return parsed;
}
