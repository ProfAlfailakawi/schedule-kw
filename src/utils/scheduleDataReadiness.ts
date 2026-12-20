/**
 * ── بياناتٌ ناقصة في الجدول — حقول المقرر اللازمة تمنع التوقيع ───────────
 *
 * قاعدة المالك (2026-09-27): «التوقيع لا يمنعه إلا تعارض ماديّ». فهذه القائمة
 * تُعرض وتُستكمل، ولا يتوقف عليها توقيعٌ ولا إرسال — باستثناء الحقول اللازمة
 * التي حددها المالك: سعة الشعبة، ونوع القاعة المناسب، وطبيعة التدريس.
 * المقرر الذي ينقصه أحدها يمنع التوقيع
 * لأن اقتراح الشعب وملاءمة القاعات وسقف التسجيل كلُّها تُبنى عليها. والصفوف تُقرأ بعد التطبيع
 * نفسه الذي تُعدّ به الموانع (`normalizeRow`)، فقاعةٌ مكتوبةٌ نصّاً تطابق
 * سجلّ المواقع ليست ناقصة.
 */
import { SCHEDULE_DAYS, timeToMinutes } from "./scheduleIntelligence";
import { isPendingRoom } from "./locationRegistry";
import { AR, countOf } from "./arabicCount";
import { sortByName } from "./sorting";

export interface DataGapItem { kind: string; id: string; label: string; fields: string[] }
export interface DataReadinessInput {
  rows: any[];
  courses: any[];
  instructorIds: Set<number>;
  rooms: any[];
  roomTypeOptions?: string[];
  normalizeRow?: (row: any) => any;
}

export const ROOM_TYPE_GAP_FIELD = "نوع القاعة المناسب";
export const TEACHING_MODE_GAP_FIELD = "طبيعة التدريس";
export const TEACHING_MODE_OPTIONS = ["theoretical", "applied", "practical", "field_training"] as const;

export function computeScheduleDataReadiness({ rows, courses, instructorIds, rooms: registryRooms, roomTypeOptions = ["تدريسية", "مختبر", "مختبر حاسوب"], normalizeRow }: DataReadinessInput) {
  const scheduleRows = normalizeRow ? rows.map(row => normalizeRow(row)) : rows;
  const courseById = new Map(courses.map(course => [Number(course.AdCourseId), course]));
  const roomById = new Map(registryRooms.map(room => [String(room.id), room]));
  const missing = new Map<string, DataGapItem>();
  const sectionsByCourse=new Map<number,Set<string>>();
  for(const row of scheduleRows){const id=Number(row.AdCourseId||0);if(!id)continue;const set=sectionsByCourse.get(id)||new Set<string>();set.add(String(row.SCode||row.id));sectionsByCourse.set(id,set);}
  const fitIssues:Array<{kind:"capacity"|"room-type";scheduleId:string;label:string;room:string;detail:string;courseName:string;preferredType?:string;actualType?:string;capacity?:number;requiredSeats?:number}> = [];
  let unknownRoomCapacity=0;
  for (const row of scheduleRows) {
    const courseId = Number(row.AdCourseId || 0), course = courseById.get(courseId);
    const label = `${course?.CourseCode || "موعد"} · ${course?.CourseName || row.AdCourseName || "مقرر"} · شعبة ${row.SCode || "—"}`;
    if (!courseId || !course) {
      missing.set(`course:${row.id}`, { kind: "course", id: String(courseId || row.id), label, fields: ["ربط المقرر برمز صحيح في المكتبة"] });
    }
    if (course) {
      const fields = [
        !(Number(course.CourseCredit) > 0) && "الوحدات",
        !(Number(course.CourseHours) > 0) && "الساعات",
        !(Number(course.MaxStudent) > 0) && "سعة الشعبة",
        !roomTypeOptions.includes(String(course.CourseRoomType || "").normalize("NFKC").trim()) && ROOM_TYPE_GAP_FIELD,
        !TEACHING_MODE_OPTIONS.includes(String(course.CourseTeachingMode || "").trim() as typeof TEACHING_MODE_OPTIONS[number]) && TEACHING_MODE_GAP_FIELD,
        !String(course.CourseCode || "").trim() && "رمز المقرر",
        !String(course.CourseName || "").trim() && "اسم المقرر",
      ].filter(Boolean) as string[];
      if (fields.length) missing.set(`course:${courseId}`, { kind: "course", id: String(courseId), label: `${course.CourseCode || "مقرر"} · ${course.CourseName || courseId}`, fields });
    }
    const rowFields: string[] = [];
    if (!String(row.SCode || "").trim()) rowFields.push("رمز الشعبة");
    if (!Number(row.AdInstructorId) || !instructorIds.has(Number(row.AdInstructorId))) rowFields.push("عضو هيئة التدريس");
    if (!SCHEDULE_DAYS.some(day => Boolean(row[day.key]))) rowFields.push("أيام المحاضرة");
    const start = timeToMinutes(String(row.fstarttime || "")), end = timeToMinutes(String(row.fendtime || ""));
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) rowFields.push("وقت بداية ونهاية صحيح");
    if (rowFields.length) missing.set(`schedule:${row.id}`, { kind: "schedule", id: String(row.id), label, fields: rowFields });
    const roomId = String(row.roomId || "");
    /* قاعدة الحفظ نفسها في الخادم: مبنى مطلوب، ثم قاعةٌ مثبّتة أو «بانتظار التثبيت» (حالةٌ مقصودة لا نقص). */
    const hasBuilding = Boolean(String(row.buildingId || "").trim());
    if (hasBuilding && isPendingRoom(row)) continue;
    if (!roomId) {
      missing.set(`location:${row.id}`, { kind: "location", id: String(row.id), label, fields: ["ربط الموعد بقاعة معتمدة"] });
    } else {
      const room = roomById.get(roomId);
      if (!room) missing.set(`room:${roomId}`, { kind: "room", id: roomId, label: `قاعة ${row.AdRoomHall || roomId}`, fields: ["تأكيد ربط القاعة في سجل المواقع"] });
      else if(course){
        const sectionCount=Math.max(1,sectionsByCourse.get(courseId)?.size||1);
        const estimatedSeats=Number(course.MaxStudent)>0?Math.ceil(Number(course.MaxStudent)/sectionCount):0;
        if(estimatedSeats>0&&Number(room.capacity)>0&&estimatedSeats>Number(room.capacity))fitIssues.push({kind:"capacity",scheduleId:String(row.id),label,room:`${row.AdRoomCode||room.buildingCode}/${row.AdRoomHall||room.canonicalCode}`,capacity:Number(room.capacity),requiredSeats:estimatedSeats,detail:`تقديريًا ${countOf(estimatedSeats,AR.seat)} مقابل سعة ${countOf(Number(room.capacity),AR.seat)}.`,courseName:String(course.CourseName||row.AdCourseName||"")});
        else if(estimatedSeats>0&&!Number(room.capacity))unknownRoomCapacity++;
        const requiredType=String(course.CourseRoomType||"").trim(),actualType=String(room.roomType||"").trim();
        if(requiredType&&actualType&&requiredType!==actualType)fitIssues.push({kind:"room-type",scheduleId:String(row.id),label,room:`${row.AdRoomCode||room.buildingCode}/${row.AdRoomHall||room.canonicalCode}`,preferredType:requiredType,actualType,detail:`المقرر يفضّل ${requiredType} والقاعة من نوع ${actualType}.`,courseName:String(course.CourseName||row.AdCourseName||"")});
      }
    }
  }
  const items = [...missing.values()];
  return { ready: items.length === 0, count: items.length, items, roomTypeOptions, roomFit:{count:fitIssues.length,unknownRoomCapacity,items:sortByName(fitIssues, item => item.courseName).slice(0,40)} };
}

/** تسمية حقل السعة كما تكتبها قائمة النواقص أعلاه — مصدرٌ واحد للخادم والواجهة. */
export const CAPACITY_GAP_FIELD = "سعة الشعبة";

/** المقرراتُ التي في الجدول وسعتُها غير مسجّلة — هي وحدها ما يمنع التوقيع من النواقص. */
export function capacityGapItems(items: DataGapItem[] | undefined | null): DataGapItem[] {
  return (items || []).filter(item => item.kind === "course" && item.fields.includes(CAPACITY_GAP_FIELD));
}

/** الحقول التي يجب استكمالها قبل التوقيع، من قائمة النواقص نفسها. */
export function requiredCourseFieldGapItems(items: DataGapItem[] | undefined | null): DataGapItem[] {
  return (items || []).filter(item => item.kind === "course" && item.fields.some(field =>
    field === CAPACITY_GAP_FIELD || field === ROOM_TYPE_GAP_FIELD || field === TEACHING_MODE_GAP_FIELD));
}
