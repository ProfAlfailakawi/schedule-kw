/**
 * ── قرار حارس الأدوار، معزولاً عن الخادم ────────────────────────────────────
 *
 * الحارس نفسه سطرٌ واحد في ‎server.ts‎، لكنّ القرار الذي يتّخذه هو كل شيء:
 * إن أخطأ، فُتح للعميد بابُ تعديلٍ لا يظهر في أي شاشة. وملفُّ خادمٍ من اثني
 * عشر ألف سطر لا يُختبر بالنيّة؛ يُختبر بدالّةٍ تُستدعى وتُسأل.
 *
 * فالقرار هنا: دالّةٌ نقيّة، لا تعرف شيئاً عن express، تأخذ الطريقة والمسار
 * والصفة وتردّ بنعم أو لا وبالسبب. الخادم يستدعيها، والاختبار يستدعيها —
 * فلا يمكن أن يفترق ما يُختبر عمّا يُنفَّذ.
 */

import { canReviewSubmissions, isAdvisorRole, isReadOnlyRole, isViewerOnlyRole, roleDefinition } from "../utils/academicRoles";

/** مسارات دورة الاعتماد: البابُ الضيّق الذي يمرّ منه القارئ دون أن يمسّ جدولاً. */
/**
 * المسارات التي تكتبها صفاتُ «القراءة» لأن الكتابة فيها هي عملُها.
 *
 * صفةُ التسجيل `readOnly` لأنها لا تبني جدولاً — لا لأنها لا تفعل شيئاً. وهي
 * توقّع على دورة الاعتماد، وتعلّق على الخانات، وتقول الآن أين وصل كلُّ مقرّرٍ
 * طلبه طالب. هذه الثلاثةُ أقوالُها لا تعديلاتٌ على الجدول، ولذلك تُذكر هنا
 * بأعيانها ولا تُفتح الكتابةُ عليها كلّها.
 *
 * ويبقى حارسُ «صفةِ العرض الصرف» فوق هذا: العميدُ ووكيلُه وعميدُ التسجيل
 * يقرؤون ولا يكتبون، حتى في هذه المسارات.
 */
export const APPROVAL_WRITE_PREFIXES = ["/approvals", "/schedule-notes", "/student-registration"] as const;

/** ما ليس تعديلاً على بيانات: الدخول والخروج والنبض والحضور، و«المقروء» في
 *  جرس الإشعارات — تفضيلُ صاحب الحساب وحده، يكتبه العميدُ كما يكتبه غيره. */
export const SESSION_WRITE_PATHS = new Set([
  "/auth/logout", "/auth/heartbeat", "/auth/presence",
  "/auth/login", "/auth/demo", "/demo/reset", "/demo/role", "/telemetry/client",
  "/notifications/seen",
  // طلبُ حذف الحساب: حقُّ صاحبه أياً كانت صفتُه، ولا يمسّ بيانات الجدول (accountDeletion.ts).
  "/account/deletion-request",
  // A tab saying it closed (livePulse.ts) — presence, not data: a dean or a
  // department head leaves a board exactly like anyone else.
  "/schedules/pulse",
  // تنبيهاتُ الجوال (pushRoutes.ts): جهازُ صاحب الحساب وحده، لا بياناتُ الجدول.
  "/push/subscribe", "/push/subscribe-native", "/push/unsubscribe", "/push/test",
  // خطةُ بطاقة المحاضرة على القفل (liveLectureRoutes.ts): جهازُ صاحب الحساب وما رآه في لوحته، لا بياناتُ الجدول.
  "/live-lecture/plan",
  // مفتاحُ قراءة ودجت صاحب الحساب وسحبُه (scheduleWidget.ts): جهازُه وحده، لا بياناتُ الجدول.
  "/widget/enroll",
  // تغييرُ كلمة سرّ الحساب نفسه: العميدُ والمرشدُ ومن أُنشئ بكلمةٍ أولى يغيّرها كغيره. المسارُ
  // نفسه يتحقق من الكلمة الحالية أو الأولى (authRoutes.ts)، وعضوُ الفريق ممنوعٌ في seatsRoutes.
  "/auth/change-password",
]);

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * أبوابُ دخول صاحب الحساب إلى حسابه هو، لا بياناتُ الجدول: البصمةُ (تسجيلُ جهازٍ وإزالتُه، src/server/passkeys.ts)
 * وربطُ حساب أبل أو قوقل وإلغاؤه والرجوعُ منهما (src/server/identityLinks.ts). العميدُ والمرشدُ والتسجيلُ يدخلون
 * كغيرهم، فيربطون ويسجّلون كغيرهم؛ وكلُّ مسارٍ منها يحكم بنفسه من يفعل ماذا (جلسةٌ طازجة، عضوُ فريق، تجريبي).
 */
export const OWN_SIGN_IN_ROUTES: ReadonlyArray<{ method: "POST" | "DELETE"; path: RegExp }> = [
  { method: "POST", path: /^\/auth\/identity\/signin\/start$/ },
  { method: "POST", path: /^\/auth\/identity\/(?:google|apple)\/complete$/ },
  { method: "POST", path: /^\/auth\/identity\/link\/start$/ },
  { method: "POST", path: /^\/auth\/identity\/link\/confirm$/ },
  { method: "DELETE", path: /^\/auth\/identity\/links\/(?:google|apple)$/ },
  { method: "POST", path: /^\/passkeys\/register\/options$/ },
  { method: "POST", path: /^\/passkeys\/register\/verify$/ },
  { method: "DELETE", path: /^\/passkeys\/[0-9a-f]{16}$/ }, // passkeyRef: أولُ 16 حرفاً من sha256
];
export function isOwnSignInWritePath(method: string, pathname: string): boolean {
  const verb = method.toUpperCase();
  return OWN_SIGN_IN_ROUTES.some(route => route.method === verb && route.path.test(pathname));
}

/** ما يكتبه المرشد من رصيده وحده (src/utils/advisorSeats.ts). */
export const ADVISOR_SEAT_WRITES = new Set(["/advisor-seats/add", "/advisor-seats/undo", "/advisor-seats/exception"]);

/**
 * الصفحات العامة (بطاقة عضو الهيئة، رابط الطلب، التقويم، استمارة الطالب)
 * تُفتح برمزٍ في الرابط لا بحساب. من يفتحها وهو مسجّلُ الدخول بصفة اطّلاع —
 * رئيسُ قسمٍ هو أيضاً عضو هيئة تدريس يوقّع طلبه — يكتب فيها بصفته صاحبَ
 * الرابط لا بصفة حسابه. فصلاحيةُ الكتابة هناك يحكمها الرمز داخل المسار،
 * والحساب الملتصق بالطلب لا يغيّر شيئاً.
 */
export const PUBLIC_API_PREFIX = "/public/";

export function isPublicApiPath(pathname: string): boolean {
  return pathname.startsWith(PUBLIC_API_PREFIX);
}

export interface RoleGuardInput {
  method: string;
  /** المسار داخل ‎/api‎، مثل ‎/schedules/418‎ — لا المسار الكامل. */
  path: string;
  /** هل المستخدم موثَّق أصلاً؟ غير الموثَّق يردّه حارس المصادقة، لا هذا. */
  authenticated: boolean;
  /** حساب الإدارة الرئيسي فوق الأدوار: هو من يوزّعها. */
  powerUser: boolean;
  role: unknown;
}

export type RoleGuardVerdict =
  | { allowed: true; reason: "read" | "unauthenticated" | "public" | "session" | "power" | "writer" | "approval" }
  | { allowed: false; reason: "read-only-role" };

export function isApprovalWritePath(pathname: string): boolean {
  return APPROVAL_WRITE_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** مساراتُ «طلب شعبة»: ‎/section-requests‎ وما تحته. */
export const SECTION_REQUEST_PREFIX = "/section-requests";
export function isSectionRequestWritePath(pathname: string): boolean {
  return pathname === SECTION_REQUEST_PREFIX || pathname.startsWith(`${SECTION_REQUEST_PREFIX}/`);
}

/** صلاحية ضيقة لرئيس القسم: تصحيح مسوّدة صحيفته من شاشة المراجعة فقط. */
const DEPARTMENT_PLAN_REVIEW_WRITES = new Set([
  "/plan-review/rule", "/plan-review/group", "/plan-review/group/delete", "/plan-review/course-details",
]);

/**
 * الترتيب مقصود، وكل سطرٍ فيه يسبق ما بعده لسبب:
 *
 * القراءة أولاً لأنها الأغلب ولا شأن للأدوار بها. ثم غير الموثَّق، لأن ردّه
 * ليس من شأن هذا الحارس. ثم مسارات الجلسة، لأن منع الخروج عبثٌ صريح. ثم
 * الإدارة الرئيسية. ثم من يكتب أصلاً. وأخيراً البابُ الضيّق — ولا يُفتح إلا
 * لمن يشارك في الدورة، لا لمن جاء ليطّلع فحسب.
 */
export function roleWriteDecision(input: RoleGuardInput): RoleGuardVerdict {
  if (READ_METHODS.has(input.method.toUpperCase())) return { allowed: true, reason: "read" };
  if (!input.authenticated) return { allowed: true, reason: "unauthenticated" };
  if (isPublicApiPath(input.path)) return { allowed: true, reason: "public" };
  if (SESSION_WRITE_PATHS.has(input.path)) return { allowed: true, reason: "session" };
  if (isOwnSignInWritePath(input.method, input.path)) return { allowed: true, reason: "session" };
  if (input.powerUser) return { allowed: true, reason: "power" };
  if (!isReadOnlyRole(input.role)) return { allowed: true, reason: "writer" };
  // This POST only calculates free time. The endpoint separately checks
  // permission 14 and every participant against the head's department.
  if (input.method.toUpperCase() === "POST" && input.path === "/schedules/meeting-slots" && roleDefinition(input.role).id === "departmentHead") return { allowed: true, reason: "read" };
  // ختمُ الورقة المطبوعة (utils/reportStamp): سجلُّ ما طُبع، لا تعديلٌ على الجدول. يطبعه
  // رئيس القسم والتسجيل والعميد كما يطبعه غيرهم، والمسار نفسه يتحقق من الدخول والنطاق.
  if (input.method.toUpperCase() === "POST" && input.path === "/report-stamps") return { allowed: true, reason: "read" };
  if (roleDefinition(input.role).id === "departmentHead" && DEPARTMENT_PLAN_REVIEW_WRITES.has(input.path)) return { allowed: true, reason: "approval" };
  /* رصيد مقاعد المرشد (L3): بابٌ أضيق للمرشد وحده — إضافةُ مقعدٍ من رصيده وطلبُ استثناء. لا جدول ولا اعتماد. */
  if (isAdvisorRole(input.role) && input.method.toUpperCase() === "POST" && ADVISOR_SEAT_WRITES.has(input.path)) return { allowed: true, reason: "approval" };
  /* «طلب شعبة» (src/utils/sectionRequests.ts): المرشدُ يرسل ويسحب، والتسجيلُ يعتمد ويسجّل. بابٌ ضيّقٌ
     لا يمسّ جدولاً؛ والمسارُ نفسه يحكم أيَّ طرفٍ يفعل ماذا وفي أيّ نطاق. وصفةُ العرض الصرف تقرأ وحدها. */
  /* سياسةُ التنقّل بين المواقع يضبطها المسجّل العام، وصفتُه قراءةٌ لبيانات الجدول. */
  if (input.path === "/campus-travel-policy" && input.method.toUpperCase() === "PUT" && roleDefinition(input.role).id === "registrarHead") return { allowed: true, reason: "approval" };
  if (isSectionRequestWritePath(input.path) && !isViewerOnlyRole(input.role)) return { allowed: true, reason: "approval" };
  /* شطبُ بندٍ «نُفّذ» في طلب التعديل للتسجيل: عملُ التسجيل المراجع نفسه (صفته للاطّلاع على الجدول)،
     لا يمسّ جدولاً؛ والمسارُ يحكم الصفة والنطاق (scheduleImportRoutes). */
  /* المرشد يقرأ كشف التسجيل ولا يشارك في دورة الاعتماد: لا يمرّ من البابِ الضيّق. */
  if (isApprovalWritePath(input.path) && !isViewerOnlyRole(input.role) && !isAdvisorRole(input.role)) return { allowed: true, reason: "approval" };
  return { allowed: false, reason: "read-only-role" };
}

/** الرسالة كما يقرؤها صاحب الحساب: تقول الصفة، لا رمزاً. */
export function readOnlyRefusal(role: unknown) {
  const definition = roleDefinition(role);
  return {
    error: `حسابك بصفة «${definition.label}» للاطّلاع فقط. لا يمكن من هذا الحساب إضافة أو تعديل أو حذف.`,
    role: definition.id,
    readOnly: true,
  };
}
