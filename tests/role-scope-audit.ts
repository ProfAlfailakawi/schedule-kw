/**
 * ── «فقط بيانات القسم، وحسب المستخدم» ──────────────────────────────────────
 *
 * فتح المالكُ حسابَ قسم «الدراسات الإسلامية» (رئيس لجنة، ثلاثة عشر صفَّ نطاقٍ:
 * القسمُ نفسه في ثلاث عشرة كليةً وفرعاً) فرأى في «تغييرات الجدول» لوحةَ رئيس
 * التسجيل: «لم يُحدَّد آخر موعد…» و«سلّم 0 من 13 قسماً». هذا التدقيق يمسك:
 *
 *   A   لوحةُ «مواعيد التسليم» لمن يملك الموعد أو يراقبه وحده، بقرارٍ واحد
 *       (inboxAudience) تسأله الشاشتان اللتان تركّبانها.
 *   B   القسمُ المتعدّد المواقع يُقرأ «قسمك في 13 موقعاً»: سطورٌ بأسماء الكليات،
 *       بلا أزرار التسجيل ولا إشاراته.
 */
import fs from "fs";
import path from "path";
import { departmentNameKey, inboxAudience, multiSiteDepartment, multiSiteHeadline } from "../src/utils/inboxAudience";
import { ACADEMIC_ROLES } from "../src/utils/academicRoles";
import { createDemoSandboxState, DEMO_SWITCH_ACCOUNTS, demoActiveRoleKey } from "../src/db/demoSandbox";
import { visibleFilterOptions } from "../src/components/InstructorInbox";
import { readServerSource } from "./helpers/serverSource.mjs";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`); }
};
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

/* ── A: من يرى لوحة «مواعيد التسليم» ──────────────────────────────────────── */
{
  const panel = (role: string, powerAdmin = false) => inboxAudience(role, { powerAdmin }).deadlinesPanel;
  check(panel("registrarHead") === "edit", "A رئيس التسجيل يحرّر المواعيد");
  check(panel("committeeChair", true) === "edit", "A الإدارة الرئيسية تحرّر المواعيد");
  check(panel("registrarStaff") === "read" && panel("registrarDean") === "read", "A موظف التسجيل وعميده يقرآن اللوحة");
  check(panel("dean") === "read" && panel("viceDean") === "read", "A العميدان يقرآن الشريط في ميزان الأقسام");
  check(panel("committeeChair") === null, "A رئيس اللجنة لا يرى لوحة التسجيل");
  check(panel("departmentHead") === null, "A رئيس القسم لا يرى لوحة التسجيل");
  check(panel("standard") === null, "A المستخدم العادي لا يرى لوحة التسجيل");
  check(panel(undefined as any) === null, "A حسابٌ بلا صفةٍ مكتوبة (يسقط إلى رئيس لجنة) لا يرى اللوحة");
  // كل صفةٍ معرّفة لها جواب — لا صفةَ جديدة تمرّ بلا قرار.
  for (const role of ACADEMIC_ROLES) {
    const audience = inboxAudience(role.id);
    check(["edit", "read", null].includes(audience.deadlinesPanel as any), `A «${role.label}» لها قرارٌ صريح في اللوحة`);
    /* رئيسُ تسجيل الكلية يمدّد ولا يضع الموعد (docs/SEATS.md): أزرارُ التمديد له واللوحةُ قراءة. */
    const extendsOnly = role.id === "collegeRegistrar";
    check(audience.extendActions === (audience.deadlinesPanel === "edit" || extendsOnly), `A «${role.label}»: أزرار التمديد مع التحرير، أو للمدّد وحده`);
  }

  const changes = read("src/components/ScheduleChanges.tsx");
  const mount = changes.slice(changes.indexOf("<SubmissionDeadlines") - 400, changes.indexOf("<SubmissionDeadlines"));
  /* الشرطُ قد يُسمّى مرّةً (deadlinesShown) فيقرؤه زرُّ «تمديد» أيضاً. */
  const shownRule = (changes.match(/const deadlinesShown = ([^;]+);/) || [])[1] || "";
  check(/audience\.deadlinesPanel\s*\?\s*\(\s*$/.test(mount.trim().split("\n").slice(-1)[0] + "") || /&& audience\.deadlinesPanel \? \(/.test(mount)
    || (/\{deadlinesShown \? \(/.test(mount) && /audience\.deadlinesPanel/.test(shownRule)),
    "A «تغييرات الجدول» تركّب اللوحة بشرط inboxAudience");
  check(!/canEdit=\{role\.canManageDeadline\}/.test(changes) && !/canExtend=\{role\.canManageDeadline\}/.test(changes),
    "A لا شرطَ ثانٍ للتحرير يُقرأ من الصفة مباشرةً في «تغييرات الجدول»");
  check(/audience\.extendActions && onExtend/.test(changes), "A أزرار «تمديد/استثناء/نظر الطلب» من القرار الواحد");
  check(/\{role\.signatureStage && !isRegistrar \? null : <DeadlineStrip deadline=\{report\.deadline\} \/>\}/.test(changes),
    "A القسم يرى سطر موعده مرّةً («موعدكم» في شريط الاعتماد) لا شريطاً ثانياً فوق تقريره");

  const reports = read("src/components/Reports.tsx");
  const at = reports.indexOf("<SubmissionDeadlines");
  check(at > 0 && /inboxAudience\(roleId, \{ powerAdmin: isPowerAdmin \}\)\.deadlinesPanel/.test(reports.slice(at - 500, at)),
    "A ميزان الأقسام يركّب الشريط بشرط inboxAudience");

  // لا موضعَ ثالث يركّب اللوحة.
  const mounts = fs.readdirSync(path.join(process.cwd(), "src/components"))
    .filter(file => file.endsWith(".tsx") && file !== "SubmissionDeadlines.tsx")
    .filter(file => read(`src/components/${file}`).includes("<SubmissionDeadlines"));
  check(JSON.stringify(mounts.sort()) === JSON.stringify(["Reports.tsx", "ScheduleChanges.tsx"]),
    `A اللوحة تُركَّب في موضعين معروفين فقط (${mounts.join("، ")})`);
}

/* ── B: قسمٌ واحد في مواقع عدّة ───────────────────────────────────────────── */
{
  const islamic = Array.from({ length: 13 }, (_, i) => ({
    AdCollegeId: i + 1, AdSectionId: 100 + i,
    AdSectionName: i % 3 === 0 ? "قسم الدراسات الإسلامية" : i % 3 === 1 ? "الدراسات الاسلامية" : "الدراسات الإسلاميّة",
    AdCollegeName: `كلية ${i + 1}`,
  }));
  const dept = multiSiteDepartment(islamic);
  check(Boolean(dept) && dept!.sites === 13, "B ثلاثة عشر صفّاً بالقسم نفسه (بكتاباتٍ مختلفة) = قسمٌ واحد في 13 موقعاً");
  check(dept ? multiSiteHeadline(dept) === "قسمك في 13 موقعاً" : false, "B العنوان «قسمك في 13 موقعاً»");
  check(multiSiteHeadline({ name: "x", sites: 2 }) === "قسمك في موقعين", "B المثنّى مجروراً: «قسمك في موقعين»");
  check(departmentNameKey("قسم الدراسات الإسلامية") === departmentNameKey("الدراسات الاسلاميه"), "B الاسم يُطبَّع (قسم، همزة، تاء مربوطة)");
  check(multiSiteDepartment([islamic[0]]) === null, "B موقعٌ واحد ليس «مواقع»");
  check(multiSiteDepartment([islamic[0], { ...islamic[1], AdCollegeId: 1 }]) === null, "B صفّان في كليةٍ واحدة ليسا مواقع");
  check(multiSiteDepartment([islamic[0], { ...islamic[1], AdSectionName: "اللغة العربية" }]) === null, "B قسمان مختلفان ليسا قسماً متعدّد المواقع");
  check(multiSiteDepartment([islamic[0], { AdCollegeId: 2, AdSectionId: 0 }]) === null, "B صفُّ «الكلية كلها» ليس قسماً");
  check(multiSiteDepartment([islamic[0], { ...islamic[1], AdCollegeWide: true }]) === null, "B صفٌّ مبسوطٌ من الكلية كلها ليس قسماً");

  const chair = inboxAudience("committeeChair", { scopes: islamic });
  check(chair.rowLabel === "college" && chair.multiSite?.sites === 13, "B رئيس اللجنة المتعدّد المواقع: السطور بأسماء الكليات");
  check(!chair.registrarSignals && !chair.extendActions && chair.deadlinesPanel === null && chair.department,
    "B ولا إشاراتِ تسجيل ولا أزرار تمديد ولا لوحة مواعيد");
  const head = inboxAudience("departmentHead", { scopes: islamic });
  check(head.rowLabel === "college" && head.deadlinesPanel === null, "B رئيس القسم المتعدّد المواقع كذلك");
  const reg = inboxAudience("registrarStaff", { scopes: islamic });
  check(reg.rowLabel === "section" && reg.multiSite === null, "B موظف التسجيل بالنطاق نفسه يبقى وارداً بأسماء الأقسام");

  const changes = read("src/components/ScheduleChanges.tsx");
  check(/audience\.rowLabel === "college"/.test(changes), "B سطر الوارد يُسمّى بالكلية حين يقول القرار ذلك");
  check(/audience\.registrarSignals && row\.answeredNotes/.test(changes), "B «ردودٌ تنتظر قرارك» للتسجيل وحده");
  check(/audience\.extendActions && row\.extensionRequest/.test(changes), "B طلب التمديد يُعرض في السطر لمن يقرّر فيه وحده");
  check(/!audience\.multiSite \? \[\{/.test(changes), "B لا منتقيَ قسمٍ يكرّر الاسم نفسه ثلاث عشرة مرّة");
}

/* ── C: الخادم — ما يصل كلَّ صفةٍ من كل مسار ──────────────────────────────────
 *
 * التدقيقُ الحيّ (scripts/role-scope-live-audit.mjs) يطرق كل مسار قراءةٍ بكل
 * صفة على خادمٍ تجريبيٍّ معزول. وهذه الفحوصُ البنيوية تُمسك ما أصلحه فلا يعود:
 */
{
  const server = readServerSource();
  const route = (head: string) => {
    const at = server.indexOf(head);
    if (at < 0) return "";
    const next = server.indexOf("\napp.", at + head.length);
    return server.slice(at, next < 0 ? undefined : next);
  };

  const rules = route('app.get("/api/degree-rules"');
  check(/const sections=filterByScope\(req,allSections as any\[\]\);/.test(rules), "C قواعد التخرّج: أقسام النطاق وحدها (كان يُعاد كلُّ قسمٍ في الجامعة)");
  const rulesPut = route('app.put("/api/degree-rules/:sectionId"');
  check(/isScopeAllowed\(req,Number\(\(target as any\)\.AdCollegeId\),sectionId\)/.test(rulesPut), "C تعديل قاعدة قسمٍ خارج النطاق مرفوض");

  const affiliation = route('app.get("/api/instructors/:id/affiliation"');
  check(affiliation.includes("scopes.filter(scope => inScope(scope.collegeId, scope.sectionId))")
    && affiliation.includes(".filter(entry => inScope(entry.collegeId, entry.sectionId))"), "C أين يدرّس الأستاذ: داخل نطاق القارئ وحده");
  const affiliations = route('app.get("/api/instructor-affiliations"');
  check(/if \(!req\.user\?\.IsAdminUser && !isScopeAllowed\(req, collegeId, sectionId\)\) return;/.test(affiliations), "C خريطة انتساب الأساتذة: الجامعة للإدارة، والنطاق لغيرها");
  const delegates = route('app.get("/api/delegates"');
  check(delegates.includes("isScopeAllowed(req, Number(sec.AdCollegeId), Number(sec.AdSectionId))") && delegates.includes("allowedFamilies.has(familyOf("), "C منتدبو أدلّة أقسام النطاق وحدها — وعائلاتها عبر الكليات (القسم واحد)");

  const changes = route('app.get("/api/reports/schedule-changes"');
  check(/readsFinalSchedulesOnly\(req\) && approval\.status !== "accepted"/.test(changes), "C العميدان لا يقرآن تقرير تغييرات جدولٍ لم يُعتمد");
  const balance = route('app.get("/api/reports/department-balance"');
  check(/if \(readsFinalSchedulesOnly\(req\)\) \{[\s\S]*?finalRowsOnly\(rows, termId\)/.test(balance), "C ميزان الأقسام للعميدين من النهائي وحده");

  const instructors = route('app.get("/api/instructors"');
  check(instructors.includes("instructorsForScope(req, list, civilQuery)") && !/\bsend\(sortArabicNamed/.test(instructors.replace(/await send\(/g, "")),
    "C دليل الأساتذة يمرّ كلُّه بقاعدة الرقم المدني الواحدة");
  const circle = server.slice(server.indexOf("async function instructorCircleFor"), server.indexOf("function maskCivilTail"));
  check(circle.includes("getInstructorsByScope(Number(row.AdSectionId), 0)") && circle.includes("getDepartmentDelegates("),
    "C حلقةُ القسم: من درّس فيه (كل الفصول) ومن ضمّه دليله");
  check(/if \(granted\.map\(Number\)\.includes\(3\)\) return null;/.test(circle) && circle.includes("isReadOnlyRole(req.user.Role)"),
    "C الإدارة وصاحب شاشة الأساتذة يرونه كاملاً، وصفات الاطّلاع لا ترى الرقم أصلاً");
  check(server.includes('return `${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;'), "C من سوى الحلقة: آخر أربعة أرقام وحدها، وبلا هاتف");

  const owner = route('app.get("/api/rooms/owner"');
  check(owner.includes("isScopeAllowed(req, askCollege, askSection)"), "C «لمن هذه القاعة؟» يُسأل من قسمٍ في النطاق");
  const nature = route('app.get("/api/courses/nature"');
  check(nature.includes("isScopeAllowed(req, Number(natureSection.AdCollegeId), sectionId)") && !nature.includes("req.scopes?.some"),
    "C طبيعة المقررات بالحَكَم الواحد لا بمطابقةٍ ثانية");
  const lookups = route('app.get("/api/intelligence/lookups"');
  check(lookups.includes("scopeSectionIdsFor(req)") && !lookups.includes("(req.scopes||[]).map"), "C قوائم مركز الذكاء من أقسام الحَكَم الواحد");

  /* «الكلية» بلا قسم: isScopeAllowed بقسمٍ صفر يقول «له شيءٌ في هذه الكلية» فقط،
     فكلُّ مسارٍ يقبل الكلية وحدها يُصفّي ما يقرؤه بـfilterByScope. */
  const exportRoute = route('app.get("/api/schedules/export"');
  check(/const scopedCourses = filterByScope\(req, courses\.filter/.test(exportRoute), "C-college التصدير بالكلية لا يحمل دليلَ مقرّرات أقسامٍ أخرى");
  const outside = route('app.get("/api/schedules/outside-clashes"');
  check(outside.includes("filterByScope(req,scopeRaw)"), "C-college تداخلاتُ الخارج لأقسام القارئ وحدها");
  const staffInbox = route('app.get("/api/schedules/staff-inbox"');
  check(staffInbox.includes("const notes = filterByScope(req, notesRaw as any[]);"), "C-college رسائلُ الأساتذة لأقسام القارئ وحدها");
  const rhythm = route('app.get("/api/intelligence/department-start-rhythm"');
  check(rhythm.includes("const history=filterByScope(req,historyRaw);") && rhythm.includes("rhythmReader"), "C-college إيقاعُ البدء من أقسام القارئ، ومفتاحُ الذاكرة يحمل القارئ");
  const drift = route('app.get("/api/intelligence/settled-drift"');
  check(drift.includes("then(rows => filterByScope(req, rows))") && drift.includes("if (!sectionId && !req.user?.IsAdminUser) return null;") && drift.includes("driftReader"),
    "C-college انحرافُ المعتمد وعادةُ القسم من أقسام القارئ وحدها");

  /* ── C-inventory: كل مسارٍ تحت /api إمّا يسأل حارسَ النطاق، أو مراجَعٌ باسمه ──
     مسارٌ جديد بلا حارسٍ ولا سطرٍ هنا يُسقط هذا الفحص: يُراجَع قبل أن يُدمج. */
  const GUARDS = ["isScopeAllowed", "filterByScope", "readScopedTermRows", "readSchedulesForRequest", "readLiveSchedulesForRequest",
    "scopeSectionIdsFor", "expandScopeSections", "approvalScopeFromBody", "scheduleConflicts", "readScheduleForException",
    "notificationItemsForTerm", "approvalBadgeForTerm", "owningSectionsInScopeFor", "requirePowerAdmin", "requireRootAdmin",
    "requirePermission(11)", "requirePermission(12)", "requirePermission(15)", "requireAnyPermission([11, 15])", "isPowerUser",
    /* بطاقة الأستاذ لعائلة القسم: حارسٌ مركزيّ يستدعي isScopeAllowed لكل موقع. */
    "staffLinkFamilyAllowed"];
  const REVIEWED: Record<string, string> = {
    "POST /api/csp-report": "تقريرُ المتصفح عن مخالفة سياسة المحتوى: لا يقرأ بياناتٍ ولا يكتبها، يترك سطراً موجزاً في السجل بحدّ معدّل وبلا جلسة",
    "DELETE /api/reports/saved/:id": "يحذف استعلاماً محفوظاً: صاحبُه أو مدير النظام وحدهما (فحص المالك في المعالج نفسه)، ولا صفوف جدولٍ فيه.",
    "POST /api/schedules/apply-proposal": "يمرّ من معالجَي الحفظ نفسيهما (createScheduleHandler/updateScheduleHandler: isScopeAllowed + قفل + تعارض)، وللنقل يسأل applyProposalCore النطاقَ صراحةً",
    "POST /api/schedules/special-section": "شعبةٌ نظري وعملي: النموذج 7، وحارسُ النطاق (isScopeAllowed) في createSpecialSection بـcore/specialSection قبل أي حفظ",
    "POST /api/schedules/lab-course/:courseId/forget": "رفعُ علامة العملي عن المقرر: النموذج 7، وحارسُ النطاق (isScopeAllowed) على كلية المقرر وقسمه في forgetLabCourse قبل أي حفظ",
    "GET /api/version": "رقم الإصدار — لا بيانات",
    "GET /api/university-day": "الدوام الشامل للبرنامج كله — لا بيانات",
    "GET /api/campus-travel-policy": "سياسة عامة لكل الكليات: للمسجّل العام ومدير النظام (canSetTravelPolicy)",
    "PUT /api/campus-travel-policy": "سياسة عامة لكل الكليات: للمسجّل العام ومدير النظام (canSetTravelPolicy)",
    "GET /api/journey": "أعدادٌ مجمّعة عامّة عمداً (تُعرض قبل الدخول)، بلا أسماء",
    "GET /api/colleges": "أسماء كليات النطاق (تصفية بصفوف النطاق)",
    "POST /api/colleges": "دليلٌ جامعي، شاشة الكليات (٢)",
    "GET /api/terms": "الفصول جامعية",
    "POST /api/terms": "دليلٌ جامعي، شاشة الفصول (٥)",
    "PUT /api/terms/:id": "دليلٌ جامعي، شاشة الفصول (٥)",
    "PUT /api/instructors/:id": "دليل الأساتذة جامعي، شاشة الأساتذة (٣)",
    "DELETE /api/instructors/:id": "دليل الأساتذة جامعي، شاشة الأساتذة (٣)",
    "POST /api/department-rooms": "مرفوضٌ دائماً (٤٠٣)",
    "GET /api/schedules/meeting-participants": "أرقام المنتدبين والهيئة التدريسية المستبعدين من «متى نلتقي» — أرقامٌ فقط بلا مقرّرٍ ولا قاعة",
    "POST /api/schedules/meeting-slots": "نوافذ فراغٍ لأساتذةٍ يختارهم القارئ — بلا مقرّرٍ ولا قاعة",
    "GET /api/roles": "تعريفات الصفات — لا بيانات",
    "GET /api/section-roster/ranks": "الدرجات العلمية المعرَّفة (اسمٌ وحدّا نصاب) لنموذج «أستاذ جديد» — إعدادٌ جامعي واحد بلا بيانات أشخاص ولا أقسام، بإذن ٧",
    "POST /api/schedules/registrar-check": "فحصُ ملف التسجيل: حارسُ النطاق (isScopeAllowed) في registrarCheckScope المشتركة بين طرق الفحص الثلاثة، قبل أي قراءة",
    "POST /api/schedules/registrar-requests": "حفظُ طلب التعديل: النموذج 7، وحارسُ النطاق في registrarCheckScope قبل أي قراءة أو كتابة",
    "POST /api/schedules/registrar-requests/verify": "التحقق الذاتي من البنود المشطوبة: النموذج 7، وحارسُ النطاق في registrarCheckScope",
    "GET /api/schedules/registrar-requests/:id/live": "التقرير على جدولنا الآن: قراءةٌ محضة؛ صلاحيةُ القراءة وحارسُ النطاق (isScopeAllowed) على كلية التقرير وقسمه في savedRequestRows قبل أي قراءة",
    "POST /api/schedules/registrar-numbering": "مطابقة ترقيم التسجيل بعد الفحص: النموذج 7، وحارسُ النطاق في registrarCheckScope قبل أي قراءة أو كتابة",
    "POST /api/schedules/pulse": "لسانٌ يُعلن رحيله عن النبضة: يحذف مدخلاً في الذاكرة يملكه الحساب نفسه — بلا بيانات (السؤالُ نفسه GET خلف isScopeAllowed)",
  };
  const routeHead = /\napp\.(get|post|put|delete|patch)\("([^"]+)"/g;
  const heads = [...server.matchAll(routeHead)];
  const unguarded: string[] = [];
  heads.forEach((match, i) => {
    const path_ = match[2];
    if (!path_.startsWith("/api/") || path_.startsWith("/api/public/") || path_.startsWith("/api/auth/") || path_.startsWith("/api/demo/")) return;
    let body = server.slice(match.index!, heads[i + 1]?.index ?? server.length);
    /* مسارٌ يسجَّل بمعالجٍ مسمّى (إضافةُ الموعد وتعديلُه): الحارسُ في جسم المعالج لا في سطر التسجيل. */
    const named = body.match(/,\s*(\w+Handler)\);/)?.[1];
    if (named) {
      const at = server.indexOf(`const ${named} = async`);
      body += at > -1 ? server.slice(at, server.indexOf("\napp.", at)) : "";
    }
    const key = `${match[1].toUpperCase()} ${path_}`;
    if (GUARDS.some(guard => body.includes(guard)) || REVIEWED[key]) return;
    unguarded.push(key);
  });
  check(unguarded.length === 0, `C-inventory كل مسارٍ يسأل حارس النطاق أو مراجَعٌ باسمه${unguarded.length ? ` — بلا حارس: ${unguarded.join("، ")}` : ""}`);
  const stale = Object.keys(REVIEWED).filter(key => !heads.some(match => `${match[1].toUpperCase()} ${match[2]}` === key));
  check(stale.length === 0, `C-inventory لا سطرَ مراجعةٍ لمسارٍ لم يعد موجوداً${stale.length ? ` (${stale.join("، ")})` : ""}`);
}

/* ── B-demo: الصندوقُ كليةٌ واحدة وقسمٌ واحد — لا حسابَ متعدّد المواقع ──────── */
{
  const state = createDemoSandboxState();
  check(state.colleges.length === 1 && state.sections.length === 3, "B-demo كليةٌ واحدة وثلاثة أقسام افتراضية لعرض استعارة القاعات");
  check(DEMO_SWITCH_ACCOUNTS.every(account => account.SystemUserId !== 18) && demoActiveRoleKey(16, "committeeChair") === "committeeChair",
    "B-demo الشريط يبدّل بين الصفات وحدها");
  check(state.collegeUserAssign.filter(row => row.SystemUserId !== 1 && row.AdSectionId > 0).every(row => row.AdCollegeId === 1 && row.AdSectionId === 1),
    "B-demo حسابات الأقسام محصورة بالقسم الأصلي رغم أقسام عرض الاستعارة");
}

/* ── D: «إخفاء الفارغ» — أيقونةٌ أو عدّادٌ أو مرشّحٌ لا يحمل شيئاً لا يُعرض ──────
 * قال المالك: «إذا ما في شي أو بيانات لمثل هذه الأيقونات… ماله داعي تظهر».
 * هذه أبرزُ المواضع التي كانت ترسم الصفر أو الفراغ، ممسوكةً فلا تعود. */
{
  // المرشّحات: خيارٌ بلا عنصرٍ لا يُعرض؛ ومجموعةٌ بلا اختيارٍ حقيقي لا تُعرض.
  const opts = [{ value: "all", label: "الكل" }, { value: "a", label: "أ", count: 3 }, { value: "b", label: "ب", count: 0 }, { value: "c", label: "ج", count: 2 }];
  check(JSON.stringify(visibleFilterOptions(opts, "all").map(o => o.value)) === JSON.stringify(["all", "a", "c"]), "D المرشّح الصفريّ لا يُعرض");
  check(visibleFilterOptions(opts, "b").some(o => o.value === "b"), "D إلا المختارَ الآن — لا يختفي ما تحت يد القارئ");
  check(visibleFilterOptions([{ value: "all", label: "الكل" }, { value: "a", label: "أ", count: 4 }, { value: "b", label: "ب", count: 0 }], "all").length === 0,
    "D مجموعةٌ بخيارٍ واحدٍ لا اختيارَ فيها لا تُعرض");

  const changes = read("src/components/ScheduleChanges.tsx");
  check(/\.filter\(\(\[value, , count\]\) => value === "all" \|\| count > 0 \|\| statusFilter === value\)/.test(changes), "D الوارد: شرائح الحالة الصفرية لا تُعرض");
  check(!/\["blocking", "فيه موانع", 0\]/.test(changes) && /\["blocking", "فيه موانع", signalCounts\.blocking\]/.test(changes), "D الوارد: إشارات الانتباه تُعدّ من السطور لا صفراً مكتوباً");
  check(/more=\{statusChips\.length > 1 \|\| signalChips\.length \? \(/.test(changes), "D الوارد: لا «المزيد» حين لا شريحةَ فيه غير «الكل»");
  check(/if \(!\(canAnnotate && annotatable\) && !notes\.length && !canTry\) return null;/.test(changes), "D تقرير التغييرات: لا كتلةَ فارغةً تحت موعدٍ بلا زرٍّ ولا ملاحظة (ولا «جرّب بديلاً»)");
  /* المالك 2026-11-14: التغييرات تدمج «مراجعة الاعتماد» نفسها، ومفاتيحُها من approvalSpreadKeys التي تُسقط الصفري. */
  {
    const { approvalSpreadKeys } = await import("../src/utils/approvalScore");
    const keys = approvalSpreadKeys({ high: 0, medium: 2, low: 0, clean: 5, total: 7 } as any);
    const review = read("src/components/ScheduleReview.tsx");
    check(/<ScheduleReview\s+inline/.test(changes) && /spreadKeys\.map\(key =>/.test(review) && !/spread\.high \?/.test(changes)
      && keys.map(key => key.tone).join(",") === "medium,clean", "D مراجعة الاعتماد: مفتاحُ الشريحة الصفرية لا يُكتب");
  }
  const review = read("src/components/ScheduleReview.tsx");
  check(/<div className="spread-keys">\s*\{spreadKeys\.map/.test(review) && /print-spread-keys">\{spreadKeys\.map/.test(review)
  && /return keys\.filter\(key => key\.count > 0\)/.test(read("src/utils/approvalScore.ts")), "D نافذة المراجعة ونسختها المطبوعة كذلك");

  const dashboard = read("src/components/Dashboard.tsx");
  check(!dashboard.includes("delta-flat") && /if\(!change\)return null;/.test(dashboard), "D لوحة البداية: لا «=» بجانب رقمٍ لم يتغيّر");
  check(/criticalCount\?\{key:"conflicts"/.test(dashboard) && /ws\?\.peakOccupiedRooms\?\{key:"rooms"/.test(dashboard), "D لوحة البداية: لا لوحةَ «تعارضات حرجة 0»");
  check(/\{data\.metrics\.courses\?<article>/.test(dashboard) && /\{day\.count\?num\(day\.count\):""\}/.test(dashboard), "D لوحة البداية: أرقام النطاق والأسبوع بلا أصفار");

  const deadlines = read("src/components/SubmissionDeadlines.tsx");
  check(/SEGMENTS\.filter\(segment => progress\[segment\]\)\.map/.test(deadlines) && !deadlines.includes("data-zero"), "D مواعيد التسليم: لا بند «0» في مفتاح الميزان");
  const cases = read("src/components/StudentCasesTable.tsx");
  check(/\{counts\.graduate \? <SecondaryButton/.test(cases) && !/disabled=\{!counts\.graduate\}/.test(cases), "D سجلّ الحالات: لا زرَّ طباعةٍ معطّلٌ لنوعٍ بلا حالات");
  const registration = read("src/components/StudentRegistration.tsx");
  check(!registration.includes("<StatCard") && /aria-label="تصفية حسب الحالة"/.test(registration), "D كشف التسجيل: لوحات الأعداد بلا أصفار");
  const publish = read("src/components/SchedulePublish.tsx");
  check(/\{!dead \? <div className="share-row-actions"/.test(publish) && /\{link\.views \? /.test(publish), "D الروابط: لا أزرارَ معطّلة لرابطٍ منتهٍ، ولا «0 فتحة»");
  const inbox = read("src/components/InstructorInbox.tsx");
  check(/<CardPulse/.test(inbox) && /count \|\| active === stage \?/.test(read("src/components/inbox/CardPulse.tsx")) && !/disabled=\{!count/.test(read("src/components/inbox/CardPulse.tsx")) && !/disabled=\{option\.count === 0/.test(inbox), "D وارد الأساتذة: لا لوحة صفرية ولا شريحة معطّلة بصفر");
  const intel = read("src/components/IntelligenceWorkspace.tsx");
  check(/\{overview\.metrics\.criticalConflicts \? <button/.test(intel) && /\{metricBadge\(item\.metric\)\}/.test(intel), "D مركز الذكاء: بطاقات الصفر لا تُعرض");
  const barter = read("src/components/HallBarterBoard.tsx");
  check(/\{board\.opportunities\.length \? <b><i>/.test(barter), "D استعارة القاعات: لا «0 نوافذ» في الملخّص");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
