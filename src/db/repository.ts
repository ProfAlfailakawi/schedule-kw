import { cleanRoomTypeScopes } from "../utils/roomTypeForSection";
import { departmentFamily } from "../utils/sectionLabel";
import { clearVersionLists, readVersionList } from "./versionListCache";
import { VERSION_META_FIELDS, newestVersions, normalizeVersionMeta } from "../utils/scheduleVersionList";
import type { TmScenarioRecord } from "../utils/timeMachine";
import type { ReportStampRecord } from "../utils/reportStamp";
import type { ActivityTrailEntry } from "../utils/activityTrail";
import { allocateRequestReservations, retainRequestReservations, assertRequestReservationWrite, RequestReservationConflict, withReservedRooms, holdRequestReservation, releaseRequestHolds, liveReservations,
  type RequestReservation, type RequestReservationProposal, type RequestScheduleOperation } from "../utils/instructorRequestReservations";
import { reservationRows } from "../utils/instructorRequestReservations";
import { approvedBarterReservation, borrowerOutsideApprovedWindow, hallBarterWindows, scheduleViolatesApprovedBarterWindow, scheduleOccupiesApprovedBarterWindow, approvedBarterWindowMatchesSchedule, type ApprovedHallWindow } from "../utils/hallBarterWindow";
import { clockRangesOverlap } from "../utils/scheduleTime";
import { findConflicts, isBlockingConflict } from "../utils/scheduleIntelligence";
import { planUndoSteps } from "../utils/inboxUndo";
import { TEACHING_LOAD_DOC_ID, loadLimitOf, loadTermContext, normalizeTeachingLoadConfig, withLoadPolicies } from "../utils/teachingLoad";
import { normalizeArabicText } from "../utils/arabicText";
import fs from "fs";
import { chooseStudentCaseSecret, STUDENT_CASE_SECRET_CONFLICT_MESSAGE, type StudentCaseSecretChoice } from "../server/studentCaseSecret";
import { AsyncLocalStorage } from "async_hooks";
import { setCacheVersionCheck, onReferenceInvalidated, clearReferenceCacheQuietly, clearScheduleCacheQuietly, cachedReference, cachedSchedules, invalidateReference, invalidateSchedules, INSTRUCTOR_IDS_PREFIX, REFERENCE_KEYS } from "./referenceCache";
import path from "path";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import type { Firestore, QueryDocumentSnapshot, Transaction, WriteBatch } from "firebase-admin/firestore";
import { gzipSync, gunzipSync } from "zlib";
import { assertExplicitProductionTarget } from "../server/firestoreTarget";
import {
  gateHoldsFor, holdsLease, isOpenVaultStatus, isTerminalVaultStatus, leaseWriteFields, nextOpAction, opRetryOutcome, opTotalUnits, opTouchedData, pickRestorePointEvictions, planLeaseTake,
  planLockTake, planLockVerify, planResetQueue, planUndoQueue, createOpenVaultFlag, VaultJobConflict,
  type VaultLeaseFields, type VaultLockDoc, type VaultLockKind, type VaultOpKind, type VaultOpPhase, type VaultOpStatus,
} from "../server/vaultJobPlanner";
import { IDENTITY_GENERATION_IO_TIMEOUT_MS, withTimeout } from "../server/identityGeneration";
import { defaultPrivateDirectory, isCloudRunRuntime, materializePackagedSnapshotOnce, packagedSnapshotPath, readJsonSnapshot } from "./snapshot";
import {
  ScheduleApproval,
  SystemUser,
  FormName,
  FormSecurity,
  AdCollegeUserAssign,
  AdTerm,
  TermStudentPhases,
  StudentProfile,
  CurriculumRuleSet,
  PublishedPlanSheet,
  RegistrationOutcomeShard,
  RegistrationRun,
  StudentRegistrationReport,
  RegistrationTicket,
  AdCollege,
  AdSection,
  AdInstructor,
  AdCourse,
  CurriculumPlan,
  CurriculumPlanCourse,
  CurriculumDegreeRule,
  CourseTransition,
  FSchedule,
  AdRoom,
  AuditLogEntry,
  AdCampaign,
  AdLead,
  LandingInquiry,
  PartnerLink,
  AdCreative,
  AdStatsDay,
  AudienceDay,
  ScheduleVersion,
  ScheduleDraft,
  ScheduleOpenDecision,
  ClientTelemetryEntry,
  ScheduleComment,
  SchedulePublication,
  ScheduleConstraint,
  AdDegreeRule,
  ScheduleDecisionMemory,
  CampusMobilityProfile,
  ScheduleShareLink, ShareLinkInstructorMark,
  InstructorRequest,
  InstructorRequestUndoStep,
  StudyProposal,
  VisitingRoster,
  DepartmentDelegateDirectory,
  TeachingLoadConfig,
  DepartmentRoomDirectory,
  StudentNeed,
  StudentCourseState,
  StudentCaseDecision,
  HallBarterRequest,
  ScheduleWeekException,
  MasterBuilding,
  MasterRoom,
  LocationReviewCase,
  LocationMigrationLog,
  LocationMigrationRun,
} from "../types";
import { DEFAULT_TRAVEL_MINUTES, SAME_BUILDING_MINUTES } from "../utils/campusTravel";
import { sortByName, byArabic } from "../utils/sorting";
import { createDemoSandboxState } from "./demoSandbox";
import { DEMO_LINK_TOKEN_PREFIX, isDemoLinkToken } from "../utils/demoLinkToken";
import { applyStudentCaseDecision, studentCaseRefusal, type StudentCaseSide } from "../utils/studentCaseDecision";
import { caseRefFromId, mergeStudentResubmission } from "../utils/studentNeedMerge";
import { cleanSeenIds, mergeSeenIds, seenUnchanged } from "../utils/notificationSeen";
import { currentTermId, termChronology } from "../utils/termSequence";
import { kuwaitDayOfIso, recordLinkOpen } from "../utils/linkOpens";
import type { LinkMode } from "../utils/linkMode";
import { unchangedScheduleFingerprint } from "../utils/instructorRequestConfirmation";
import { foreignWrites, type BeaconCount } from "./beaconEcho";
import { collectPages, type PushSubscriptionRecord } from "../server/webPush";

// Runtime state must not live inside the replaceable application release. A number of
// deployment/upload tools synchronize an archive by deleting destination files that are
// absent from the upload. Keep a legacy source path only for the one-time safe migration.
const LEGACY_DB_DIR = path.join(process.cwd(), "database");
let DB_DIR = LEGACY_DB_DIR;
let DB_FILE = path.join(DB_DIR, "db.json");
let DB_BACKUP_FILE = path.join(DB_DIR, "db.json.backup");

function copyPrivateFileOnce(source: string, destination: string) {
  if (!fs.existsSync(source) || fs.existsSync(destination)) return;
  fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(destination, 0o600);
}

function configurePrivateDatabasePaths(mode: "demo" | "firestore") {
  const configured = process.env.SCHEDULE_PRIVATE_DIR?.trim();
  const privateDir = path.resolve(configured || defaultPrivateDirectory());
  const relativeToRelease = path.relative(path.resolve(process.cwd()), privateDir);
  const isInsideRelease = relativeToRelease === "" || (!relativeToRelease.startsWith(`..${path.sep}`) && relativeToRelease !== "..");
  if (process.env.NODE_ENV === "production" && isInsideRelease) {
    throw new Error("SCHEDULE_PRIVATE_DIR must be outside the application release directory in production");
  }


  fs.mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  const privateDbFile = path.join(privateDir, "db.json");
  if (mode === "demo") materializePackagedSnapshotOnce(privateDbFile);

  DB_DIR = privateDir;
  DB_FILE = privateDbFile;
  DB_BACKUP_FILE = path.join(privateDir, "db.json.backup");
  if (mode === "demo") copyPrivateFileOnce(DB_FILE, DB_BACKUP_FILE);
}

function restoreDatabaseBackupIfNeeded() {
  if (fs.existsSync(DB_FILE) || !fs.existsSync(DB_BACKUP_FILE)) return;
  const backup = fs.readFileSync(DB_BACKUP_FILE, "utf8");
  JSON.parse(backup);
  fs.copyFileSync(DB_BACKUP_FILE, DB_FILE, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(DB_FILE, 0o600);
  console.warn("Local database was missing and has been restored from the protected backup.");
}

/**
 * لا نسخةَ قابلةً للفك من كلمة السر: كانت هذه الدالةُ تشفّر الكلمة (AES-GCM) بجانب بصمتها لشاشةٍ قديمة تعرضها،
 * ولا شيء يقرؤها اليوم. تُرجع الآن نصاً فارغاً دائماً فلا يُكتب شيءٌ جديد أبداً، وما كُتب سابقاً يُمحى بسكربت
 * scripts/purge-password-vaults.mjs. تبقى الدالةُ بهذا الاسم لتبقى الاستدعاءاتُ القديمة صالحةً بلا تغيير.
 */
function encryptPasswordForVault(_password: string): string {
  return "";
}

// Compatibility hash used only to read the legacy synthetic database created by the first build; see the scrypt note below.
// New and migrated passwords use scrypt; production never stores plaintext passwords.
function simpleHash(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    hash = ((hash << 5) - hash + password.charCodeAt(i)) | 0;
  }
  return "hash_" + Math.abs(hash).toString(16);
}

/** A term's calendar, normalised — or nothing at all, which is also an answer. */
function termCalendarFields(dates?: { start?: string; weeks?: number; closed?: boolean }): Partial<AdTerm> {
  const out: Partial<AdTerm> = {};
  const start = String(dates?.start || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && !Number.isNaN(Date.parse(start))) out.AdTermStart = start;
  const weeks = Number(dates?.weeks || 0);
  if (Number.isInteger(weeks) && weeks >= 1 && weeks <= 30) out.AdTermWeeks = weeks;
  /* Only a real boolean is stored. "Not stated" has its own meaning — see
     isTermClosed() — and must not collapse into false, which would silently
     re-open every historical term. */
  if (typeof dates?.closed === "boolean") out.AdTermClosed = dates.closed;
  return out;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (typeof stored !== "string" || stored.length === 0) return false;
  if (stored.startsWith("scrypt$")) {
    const [, saltHex, digestHex] = stored.split("$");
    if (!saltHex || !digestHex) return false;
    const expected = Buffer.from(digestHex, "hex");
    const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
  /* The legacy `simpleHash` (a 32-bit non-cryptographic fold) is no longer an
     acceptable login credential: it is offline-recoverable in milliseconds and
     collides massively. Any record still in that form must go through a password
     reset — it is never authenticated. Migration (import-legacy-json) already
     rewrites these to scrypt; this only guards a database that skipped it. */
  if (stored.startsWith("hash_")) {
    console.warn("Login blocked: account still has a legacy non-scrypt password hash and must be reset.");
  }
  return false;
}

interface DBState {
  users: SystemUser[];
  formNames: FormName[];
  formSecurity: FormSecurity[];
  collegeUserAssign: AdCollegeUserAssign[];
  terms: AdTerm[];
  colleges: AdCollege[];
  sections: AdSection[];
  instructors: AdInstructor[];
  courses: AdCourse[];
  curriculumPlans?: CurriculumPlan[];
  curriculumPlanCourses?: CurriculumPlanCourse[];
  courseTransitions?: CourseTransition[];
  schedules: FSchedule[];
  rooms: AdRoom[];
  auditLogs?: AuditLogEntry[];
  scheduleVersions?: ScheduleVersion[];
  reportStamps?: ReportStampRecord[];
  scheduleDrafts?: ScheduleDraft[];
  scheduleOpenDecisions?: ScheduleOpenDecision[];
  clientTelemetry?: ClientTelemetryEntry[];
  adCampaigns?: AdCampaign[];
  adLeads?: AdLead[];
  /** طلباتُ الاستعراض من صفحة الهبوط (FR-ENG-027). */
  landingInquiries?: LandingInquiry[];
  adCreatives?: AdCreative[];
  adStats?: AdStatsDay[];
  audienceDaily?: AudienceDay[];
  /** روابط «ملف الشراكة» الخاصة بالشركات (تُدار من شاشة الإعلانات). */
  partnerLinks?: PartnerLink[];
  /** الشركات التي استهلكت تجربتها المجانية (اسمٌ مُطبَّع ← رقم حملتها). سجلٌّ دائم لا يمحوه تعديلٌ ولا حذف. */
  adTrialCompanies?: Array<{ name: string; campaignId: string }>;
  /** سرُّ توقيع الكوبونات الفريدة (يُولَّد مرة). */
  adCouponSecret?: string;
  /** كوبوناتٌ فريدة استُعملت: (حملة، كوبون) مرةً واحدة. */
  adCouponUses?: Array<{ campaignId: string; code: string; day: string; at: string }>;
  scheduleComments?: ScheduleComment[];
  instructorRequests?: InstructorRequest[];
  /** Monotonic reset generation for each college/section/term schedule scope. */
  instructorRequestGenerations?: Record<string, { generation: number; startedAt: string }>;
  instructorRequestReservationLedgers?: Record<string, RequestReservation[]>;
  studyProposals?: StudyProposal[];
  studentNeeds?: StudentNeed[];
  studentProfiles?: StudentProfile[];
  curriculumRuleSets?: CurriculumRuleSet[];
  curriculumRuleDrafts?: CurriculumRuleSet[];
  publishedPlanSheets?: PublishedPlanSheet[];
  registrationTickets?: RegistrationTicket[];
  registrationRuns?: RegistrationRun[];
  registrationOutcomes?: RegistrationOutcomeShard[];
  schedulePublications?: SchedulePublication[];
  scheduleConstraints?: ScheduleConstraint[];
  degreeRules?: AdDegreeRule[];
  visitingRosters?: VisitingRoster[];
  departmentDelegates?: DepartmentDelegateDirectory[];
  teachingLoadConfig?: TeachingLoadConfig[];
  /** وثائقُ الميزات الصغيرة (FEATURE_COLLECTIONS): مجموعةٌ ← معرّف ← وثيقة. */
  featureDocs?: Record<string, Record<string, any>>;
  departmentRooms?: DepartmentRoomDirectory[];
  scheduleDecisionMemories?: ScheduleDecisionMemory[];
  campusMobilityProfiles?: CampusMobilityProfile[];
  scheduleShareLinks?: ScheduleShareLink[];
  scheduleApprovals?: ScheduleApproval[];
  hallBarterRequests?: HallBarterRequest[];
  scheduleWeekExceptions?: ScheduleWeekException[];
  departmentFaculty?: DepartmentDelegateDirectory[];
  /** «المقروء» في جرس الإشعارات لكل مستخدم (src/utils/notificationSeen.ts). */
  notificationSeen?: Array<{ userId: number; ids: string[]; updatedAt: string }>;
  /** اشتراكاتُ تنبيهات الجوال (src/server/webPush.ts): سجلٌّ لكل جهاز. */
  pushSubscriptions?: PushSubscriptionRecord[];
  locationBuildings?: MasterBuilding[];
  locationRooms?: MasterRoom[];
  locationRoomTypes?: string[];
  locationRoomTypeScopes?: Record<string, number[]>;
  locationReviewCases?: LocationReviewCase[];
  locationMigrationLogs?: LocationMigrationLog[];
  locationMigrationRuns?: LocationMigrationRun[];
  /** دليلُ البيئة التجريبية وحدها: الأرقامُ الوهمية التي تُقترح على الصفحات العامة. */
  demoGuide?: DemoGuide;
  /** آلة الزمن: سيناريوهاتٌ افتراضية فوق الجدول الحيّ (src/utils/timeMachine.ts). */
  timeMachineScenarios?: TmScenarioRecord[];
  /** «👣 الأثر»: من فعل ماذا، للقراءة فقط (src/utils/activityTrail.ts). الأحدثُ أولاً. */
  activityTrail?: ActivityTrailEntry[];
}

/** ما تقترحه الصفحاتُ العامة على زائر البيئة التجريبية ليجرّب. كلُّه وهمي. */
export interface DemoGuide {
  /** رقمٌ مدنيٌّ وهمي لطالبٍ جديد لم يرسل شيئاً — لتجربة الاستبيان. */
  freshStudentCivil: string;
  /** حالاتٌ مبذورة تُفتح في «حالة طلبي» برقمَيها. */
  cases: Array<{ label: string; civil: string; caseRef: string }>;
}

interface LegacySnapshot extends DBState {
  legacyArchive?: Record<string, Record<string, unknown>[]>;
  migrationMeta?: Record<string, unknown>;
}

let baseDb: DBState = {
  users: [], formNames: [], formSecurity: [], collegeUserAssign: [], terms: [], colleges: [], sections: [], instructors: [],
  courses: [], curriculumPlans: [], curriculumPlanCourses: [], courseTransitions: [], schedules: [], rooms: [], auditLogs: [], scheduleVersions: [], scheduleDrafts: [], scheduleOpenDecisions: [],
  clientTelemetry: [], scheduleComments: [], instructorRequests: [], instructorRequestGenerations: {}, studyProposals: [], studentNeeds: [], schedulePublications: [], scheduleConstraints: [], degreeRules: [], visitingRosters: [], departmentDelegates: [], departmentRooms: [],
  scheduleDecisionMemories: [], campusMobilityProfiles: [], scheduleShareLinks: [], scheduleApprovals: [], hallBarterRequests: [], scheduleWeekExceptions: [], studentProfiles: [], curriculumRuleSets: [], curriculumRuleDrafts: [], publishedPlanSheets: [], registrationTickets: [], registrationRuns: [], registrationOutcomes: [],
  locationBuildings: [], locationRooms: [], locationRoomTypes: [], locationReviewCases: [], locationMigrationLogs: [], locationMigrationRuns: []
};

type DemoSandboxRecord = { state: DBState; expiresAt: number };
const readMemo = new AsyncLocalStorage<Map<string, Promise<unknown>>>();
const demoSandboxContext = new AsyncLocalStorage<{ sessionId: string; state: DBState }>();
/* القسمُ اختار «نظري + عملي» لمقررٍ عادي في «موعد» ولم تُحفظ الشعبةُ بعد: تُقرأ علامتُه في هذا الطلب وحده، ولا يُكتب
   شيءٌ على المقرر قبل أن يصحّ الحفظ (createSpecialSection). */
const assumedLabCourse = new AsyncLocalStorage<number>();
const withAssumedLab = (course: AdCourse, courseId: number): AdCourse =>
  Number(course.AdCourseId) === courseId && course.CourseSpecialNature !== true ? { ...course, CourseSpecialNature: true } : course;
const demoSandboxes = new Map<string, DemoSandboxRecord>();
function currentDb(): DBState { return demoSandboxContext.getStore()?.state || baseDb; }
function replaceCurrentDb(next: DBState): void { const context = demoSandboxContext.getStore(); if (context) context.state = next; else baseDb = next; }
const db = new Proxy({} as DBState, {
  get: (_target, prop) => (currentDb() as any)[prop],
  set: (_target, prop, value) => { (currentDb() as any)[prop] = value; return true; },
  ownKeys: () => Reflect.ownKeys(currentDb()),
  getOwnPropertyDescriptor: (_target, prop) => ({ configurable: true, enumerable: true, value: (currentDb() as any)[prop] }),
});

// Shared process caches are excellent for production, but a demo cache would
// become a covert bridge between visitors. Demo requests always read their own state.
/**
 * ── النصابُ الفعّال عند القراءة ─────────────────────────────────────────────
 *
 * كلُّ من يقرأ عضواً من هنا يجد عليه `LoadPolicy` إن فُعّلت «الدرجات العلمية» وضُبط له نصاب (استثناؤه
 * الساري في الفصل المحسوب، وإلا درجتُه)، فيقيس كلُّ حسابٍ للنصاب (`loadLimitOf`) على الرقم نفسه: الحلقات،
 * والاعتماد، والتخطيط، وآلة الزمن. نسخٌ لا تمسّ المخزَّن ولا `AdInstructorLoad`، ولا تُكتب أبداً.
 *
 * الفصلُ مهمّ: استثناءٌ ينتهي بفصلٍ لا يسري على ما بعده، ويبقى لما قبله. فمن يحسب لفصلٍ بعينه (طلبُ أستاذ،
 * مقترح، تخطيط، اعتماد) يمرّر `loadTermId`؛ وبلا فصلٍ يُحسب للفصل الجاري (القوائم العامة).
 */
async function withManagedLoad<T extends AdInstructor>(people: T[], loadTermId = 0): Promise<T[]> {
  const config = await Repository.getTeachingLoadConfig();
  if (!config.enabled || !people.length) return people;
  const terms = await Repository.getTerms();
  return withLoadPolicies(people, config, loadTermContext(terms as any, Number(loadTermId) || currentTermId(terms as any)));
}

function scopedCachedReference<T>(key: string, loader: () => Promise<T>): Promise<T> {
  return demoSandboxContext.getStore() ? loader() : cachedReference(key, loader);
}
function scopedCachedSchedules<T>(key: string, loader: () => Promise<T>, fresh = false): Promise<T> {
  return demoSandboxContext.getStore() || fresh ? loader() : cachedSchedules(key, loader);
}

/**
 * ── الأسماء من السجلّ المحفوظ ───────────────────────────────────────────────
 *
 * Resolving the people behind a list of ids used to read one Firestore
 * document per id, on every call and uncached — for a department's full
 * history that is dozens to hundreds of round trips each time the board
 * switched term or college. The whole register is already held in memory
 * (getInstructors, invalidated on every instructor write), so the names come
 * from there. Any id the register does not hold is still read by id, exactly
 * as before, so the answer is unchanged.
 */
async function firestoreInstructorsByIds(ids: number[]): Promise<AdInstructor[]> {
  if (!ids.length) return [];
  const register = await Repository.getInstructors();
  const byId = new Map(register.map(person => [Number(person.AdInstructorId), person]));
  const found: AdInstructor[] = [];
  const missing: number[] = [];
  for (const id of ids) {
    const person = byId.get(id);
    if (person) found.push(person);
    else missing.push(id);
  }
  if (missing.length) {
    const docs = await Promise.all(missing.map(id => firestoreDb!.collection("instructors").doc(`instructor_${id}`).get()));
    for (const doc of docs) if (doc.exists) found.push(doc.data() as AdInstructor);
  }
  return found.sort((a, b) => byArabic(a.AdInstructorName, b.AdInstructorName));
}

/**
 * ── من درّس في القسم يوماً: الأرقام وحدها ──────────────────────────────────
 *
 * The department's all-time instructor list was built by reading every
 * schedule row its courses ever had — a decade of full rows, hydrated — only
 * to keep one field. This reads the same course universe and the same rows as
 * getSchedulesByScope({ sectionId }) but asks Firestore for AdInstructorId
 * alone, so far less travels and nothing is hydrated.
 */
async function firestoreDepartmentInstructorIdsAllTime(sectionId: number): Promise<number[]> {
  const [sectionDoc, courseSnap] = await Promise.all([
    firestoreDb!.collection("sections").doc(`section_${sectionId}`).get(),
    firestoreDb!.collection("courses").where("AdSectionId", "==", sectionId).get(),
  ]);
  if (!sectionDoc.exists) return [];
  const courseIds = [...new Set(courseSnap.docs.map(doc => Number((doc.data() as AdCourse).AdCourseId)).filter(Boolean))];
  if (!courseIds.length) return [];
  const snapshots = await Promise.all(
    chunks(courseIds).map(batch => firestoreDb!.collection("schedules").where("AdCourseId", "in", batch).select("AdInstructorId").get())
  );
  const ids = new Set<number>();
  for (const snap of snapshots) for (const doc of snap.docs) {
    const id = Number(doc.get("AdInstructorId") || 0);
    if (id) ids.add(id);
  }
  return [...ids];
}

let firestoreDb: Firestore | null = null;


/**
 * الترتيبُ هنا لا في قاعدة البيانات. `orderBy` على حقلٍ مفهرس يجلب وثائقَ المجموعة واحدةً
 * واحدة، وأقلُّ ما تُحاسَب به الواحدةُ وحدةٌ كاملة: كتالوجُ المقررات (4,854) كلّف 4,963 وحدة
 * بالترتيب و305 بلا ترتيب (قيس 2026-12-24). ووثيقةٌ بلا الحقل تُترك كما كان `orderBy` يتركها.
 */
export function inIdOrder<T>(rows: T[], field: keyof T): T[] {
  return rows.filter(row => row[field] !== undefined).sort((a, b) => Number(a[field]) - Number(b[field]));
}

function hydrateCourses(rows: AdCourse[], sections: AdSection[]): AdCourse[] {
  const sectionById = new Map(sections.map(section => [section.AdSectionId, section]));
  return rows.map(course => {
    const section = sectionById.get(course.AdSectionId);
    return section ? { ...course, AdCollegeId: section.AdCollegeId } : { ...course };
  });
}

function hydrateSchedules(rows: FSchedule[], courses: AdCourse[], sections: AdSection[]): FSchedule[] {
  const hydratedCourses = hydrateCourses(courses, sections);
  const courseById = new Map(hydratedCourses.map(course => [course.AdCourseId, course]));
  return rows.map(schedule => {
    const course = courseById.get(schedule.AdCourseId);
    if (!course) return { ...schedule };
    return {
      ...schedule,
      // These three fields are convenience fields in Firestore only. In SQL Server they are
      // derived through FSchedule -> AdCourse -> AdSection. Re-hydrating them on every read
      // preserves the relational semantics if a course moves to another section/college or is renamed.
      AdSectionId: course.AdSectionId,
      AdCollegeId: course.AdCollegeId,
      // Historical schedule rows own their visible academic identity. A later
      // catalogue rename must never rewrite an old term while it is being read.
      AdCourseName: schedule.CourseNameSnapshot || schedule.AdCourseName || course.CourseName,
      CourseCodeSnapshot: schedule.CourseCodeSnapshot || undefined,
      CourseNameSnapshot: schedule.CourseNameSnapshot || schedule.AdCourseName || undefined
    };
  });
}

const RELATION_CACHE_MS = 5 * 60 * 1000;
let scheduleRelationCache: { expiresAt: number; courses: AdCourse[]; sections: AdSection[] } | null = null;
function invalidateScheduleRelationCache() { scheduleRelationCache = null; }
async function getCachedScheduleRelations(): Promise<{ courses: AdCourse[]; sections: AdSection[] }> {
  if (!firestoreDb || demoSandboxContext.getStore()) return { courses: db.courses, sections: db.sections };
  if (scheduleRelationCache && scheduleRelationCache.expiresAt > Date.now()) return scheduleRelationCache;
  const [courseSnap, sectionSnap] = await Promise.all([
    firestoreDb.collection("courses").get(),
    firestoreDb.collection("sections").get(),
  ]);
  const value = {
    expiresAt: Date.now() + RELATION_CACHE_MS,
    courses: courseSnap.docs.map(doc => doc.data() as AdCourse),
    sections: sectionSnap.docs.map(doc => doc.data() as AdSection),
  };
  scheduleRelationCache = value;
  return value;
}
function chunks<T>(values: T[], size = 30): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size));
  return out;
}
async function getFirestoreSchedulesForCourseIds(courseIds: number[], termId = 0): Promise<FSchedule[]> {
  if (!firestoreDb || demoSandboxContext.getStore() || !courseIds.length) return [];
  const uniqueIds = [...new Set(courseIds.filter(Boolean))];
  /**
   * ── لماذا لم يعد ثلاثون هو الحدّ ────────────────────────────────────────
   *
   * The branch below reads EVERY schedule row in the term — every college,
   * every department in the university — and then keeps the handful that
   * belong to the courses asked for. At a threshold of thirty courses that
   * fired for essentially every real department: a department with sixty
   * courses paid for the whole university's term to see its own sixty.
   *
   * The reasoning it was written on ("a current-term universe is usually
   * smaller than a many-course historical scan") is sound only when there is
   * no termId — an unbounded historical scan really is worse. With a term in
   * hand the comparison inverts, and the arithmetic is not close:
   *
   *     chunked   ceil(N/30) queries, run in parallel, so ONE round trip of
   *               latency, and only the matching documents are read.
   *     whole-term one query, but every document in the term is read.
   *
   * For one department that is a hundred documents against many thousands.
   * The chunked path also has the composite index it needs — AdCourseId +
   * AdTermId, declared in firestore.indexes.json — so it is indexed, not a
   * scan. The only thing chunking costs is concurrent queries, which is why a
   * ceiling remains: past six hundred courses the fan-out is wide enough that
   * one sweep of the term is the calmer read. No real department reaches it;
   * a university-wide maintenance pass does.
   */
  if (termId && uniqueIds.length > 600) {
    const snap = await firestoreDb.collection("schedules").where("AdTermId", "==", termId).get();
    const allowed = new Set(uniqueIds);
    return snap.docs.map(doc => doc.data() as FSchedule).filter(row => allowed.has(Number(row.AdCourseId)));
  }
  /**
   * The term is asked for at the database, not sorted out afterwards.
   *
   * This query used to fetch every row those courses had ever had — thirty-one
   * terms of history — and then discard all but one term in JavaScript. Opening
   * this week's timetable paid for a decade of it. Adding the term to the query
   * needs the composite index declared in firestore.indexes.json
   * (AdCourseId + AdTermId); without a term the historical read is still
   * available, deliberately, for maintenance jobs that want everything.
   */
  const snapshots = await Promise.all(
    chunks(uniqueIds).map(batch => {
      const base = firestoreDb!.collection("schedules").where("AdCourseId", "in", batch);
      return (termId ? base.where("AdTermId", "==", termId) : base).get();
    })
  );
  const rows = new Map<number, FSchedule>();
  for (const snap of snapshots) for (const doc of snap.docs) {
    const row = doc.data() as FSchedule;
    if (!termId || Number(row.AdTermId) === termId) rows.set(row.id, row);
  }
  return [...rows.values()];
}
async function hydrateFirestoreScheduleRows(rows: FSchedule[], preferredCourses?: AdCourse[], preferredSections?: AdSection[]): Promise<FSchedule[]> {
  if (!rows.length) return [];
  if (preferredCourses?.length && preferredSections?.length) return hydrateSchedules(rows, preferredCourses, preferredSections);
  if (!firestoreDb || demoSandboxContext.getStore()) return hydrateSchedules(rows, preferredCourses || db.courses, preferredSections || db.sections);

  // Conflict/room lookups normally touch only a handful of courses. Resolve just
  // those relations instead of loading the entire academic catalogue on the first
  // keystroke. Large result sets fall back to the short-lived relation cache.
  const courseIds = [...new Set(rows.map(item => Number(item.AdCourseId || 0)).filter(Boolean))];
  if (!preferredCourses?.length && courseIds.length && courseIds.length <= 60) {
    const courseSnaps = await Promise.all(
      chunks(courseIds).map(batch => firestoreDb!.collection("courses").where("AdCourseId", "in", batch).get())
    );
    const courses = courseSnaps.flatMap(snap => snap.docs.map(doc => doc.data() as AdCourse));
    const sectionIds = [...new Set(courses.map(course => Number(course.AdSectionId || 0)).filter(Boolean))];
    const sectionSnaps = sectionIds.length ? await Promise.all(
      chunks(sectionIds).map(batch => firestoreDb!.collection("sections").where("AdSectionId", "in", batch).get())
    ) : [];
    const sections = sectionSnaps.flatMap(snap => snap.docs.map(doc => doc.data() as AdSection));
    return hydrateSchedules(rows, courses, sections);
  }

  const relations = await getCachedScheduleRelations();
  return hydrateSchedules(
    rows,
    preferredCourses?.length ? preferredCourses : relations.courses,
    preferredSections?.length ? preferredSections : relations.sections
  );
}

/** صفوفُ الفصل كلها كما هي داخل معاملة (قراءةٌ مقفلة)، مع تعبئة الكلية والقسم من المقرر — لحارس الكتابة. */
async function termWeekInTransaction(tx: Transaction, termId: number): Promise<FSchedule[]> {
  const snap = await tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)]));
  return hydrateFirestoreScheduleRows(snap.docs.map(doc => doc.data() as FSchedule));
}

const FIRESTORE_COUNTER_DOC = "_meta/counters";

type CounterKey = "users" | "formSecurity" | "userScopes" | "terms" | "colleges" | "sections" | "instructors" | "courses" | "schedules";

interface StoredSession {
  sessionId: string;
  userId: number;
  createdAt: number;
  expiresAt: number;
  /** عضوُ فريق الكرسي الذي فتح هذه الجلسة برابطه (docs/SEATS.md)؛ غائبٌ لجلسة الشاغل. */
  memberId?: string;
  /** جلسةٌ فُتحت بالكلمة الأولى لحسابٍ عليه تغييرُها: أثرُ تلك الكلمة (initialPasswordMark)، لا هي. */
  initialPassMark?: string;
}
const demoSessions = new Map<string, StoredSession>();

/**
 * ── صندوقٌ انتهى ولم يعد صاحبه يُكنس ────────────────────────────────────────
 * كان الصندوقُ المنتهي يُحذف فقط حين يعود صاحبُه بالجلسة نفسها — والزائرُ الذي
 * أغلق المتصفح لا يعود، فبقيت صناديقُهم (ربع ميغابايت لكلٍّ منها قبل التعبئة)
 * في ذاكرة النسخة ما عاشت. فكلُّ صندوقٍ جديد يكنس المنتهيَ قبله، مرّةً في
 * الدقيقة على الأكثر حتى لا يكلّف الدخولُ مروراً كاملاً كلَّ مرة.
 */
let lastDemoSweepAt = 0;
function sweepExpiredDemoSandboxes(now = Date.now(), force = false): number {
  if (!force && now - lastDemoSweepAt < 60_000) return 0;
  lastDemoSweepAt = now;
  let removed = 0;
  for (const [sessionId, record] of demoSandboxes) {
    if (record.expiresAt <= now) { demoSandboxes.delete(sessionId); removed += 1; }
  }
  for (const [sessionId, session] of demoSessions) {
    if (session.expiresAt <= now) demoSessions.delete(sessionId);
  }
  return removed;
}

/**
 * ── المعرّفات تُحجز على دفعات، لا واحداً واحداً ──────────────────────────────
 *
 * Every create in the system reserved its id through a transaction on one
 * document. That document is the correct answer to the race it was written for
 * — two instances must never mint the same id — but it is also a queue: a single
 * Firestore document sustains roughly one write per second, and every course,
 * instructor and schedule row in a bulk import was standing in it. Under a real
 * import that is contention, aborts and retries, all to hand out numbers.
 *
 * A block is taken instead, and handed out from memory. The transaction still
 * decides who owns which range, so the guarantee is untouched; it just runs once
 * per thirty-two ids instead of once per id.
 *
 * The accepted cost is gaps: ids left in a block when a process stops are never
 * used. Nothing reads these numbers as a sequence — they are identity, not
 * order, and the code already tolerated waste (a create refused after its id was
 * reserved). Counters are seeded once, at the initial migration, so a restart
 * never re-issues a number a live instance is still holding.
 */
const ID_BLOCK_SIZE = 32;
const idBlocks = new Map<CounterKey, { next: number; remaining: number }>();

async function reserveFirestoreIds(key: CounterKey, count = 1): Promise<number> {
  if (!firestoreDb || demoSandboxContext.getStore()) throw new Error("Firestore غير مهيأ");
  if (!Number.isInteger(count) || count < 1) throw new Error("عدد المعرفات المطلوب غير صالح");

  /* Taking from the block is synchronous, so it cannot interleave: whoever runs
     first gets the range, and no two callers can read the same `next`. */
  const takeFromBlock = (): number | null => {
    const block = idBlocks.get(key);
    if (!block || block.remaining < count) return null;
    const firstReserved = block.next;
    block.next += count;
    block.remaining -= count;
    return firstReserved;
  };

  const fromBlock = takeFromBlock();
  if (fromBlock !== null) return fromBlock;

  // Refilling is serialised per counter so a burst of creates fetches one new
  // block between them rather than one each.
  return withSerialLock(`ids:${key}`, async () => {
    const refilled = takeFromBlock();
    if (refilled !== null) return refilled;

    const blockSize = Math.max(ID_BLOCK_SIZE, count);
    const counterRef = firestoreDb!.doc(FIRESTORE_COUNTER_DOC);
    const firstReserved = await firestoreDb!.runTransaction(async transaction => {
      const snapshot = await transaction.get(counterRef);
      const current = Number(snapshot.data()?.[key] ?? 0);
      transaction.set(counterRef, { [key]: current + blockSize }, { merge: true });
      return current + 1;
    });
    idBlocks.set(key, { next: firstReserved + count, remaining: blockSize - count });
    return firstReserved;
  });
}

function maxId<T>(rows: T[], pick: (row: T) => number): number {
  return rows.length ? Math.max(...rows.map(pick)) : 0;
}

/**
 * ── سلّة المحذوفات ──────────────────────────────────────────────────────────
 *
 * A deleted college, department, term, instructor or course leaves the system
 * completely: the audit trail records that someone deleted «مقرر #418», which
 * answers who and when and nothing about what. If the deletion was a mistake,
 * the record has to be retyped from memory.
 *
 * The document is copied here first, in full, so it can be read back and
 * restored. Deliberately *not* a soft delete: marking rows `IsDeleted` would
 * oblige every read in the system — lists, pickers, reports, the schedule
 * hierarchy, the location registry — to remember to filter, and one that forgot
 * would show a deleted department as live. This changes no read path at all.
 *
 * Referential safety is not what this is for; that is already handled, and
 * better, by refusing the delete while anything still points at the record.
 * This is for the other case: a delete that was allowed, and regretted.
 *
 * The copy must never block the deletion the operator asked for — a failure
 * here is logged and the delete proceeds.
 */
async function archiveBeforeDelete(collection: string, docId: string): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  try {
    const snapshot = await firestoreDb.collection(collection).doc(docId).get();
    if (!snapshot.exists) return;
    await firestoreDb.collection("deletedRecords").doc(`${collection}__${docId}`).set({
      collection,
      docId,
      deletedAt: new Date().toISOString(),
      payload: snapshot.data(),
    });
  } catch (error) {
    console.error(`Archive before delete failed for ${collection}/${docId}:`, error);
  }
}

/**
 * A course code is unique inside its department, so that pair is the claim's
 * address. Firestore document ids may not contain "/" and are compared byte for
 * byte, so the code is encoded rather than interpolated — historical codes carry
 * whitespace and punctuation and must keep mapping to themselves.
 */
function courseCodeClaimId(sectionId: number, code: string): string {
  return `section_${sectionId}__${encodeURIComponent(String(code).trim()).replace(/%/g, "_")}`;
}

/**
 * ── اقرأ ثم اكتب: واحدة تلو الأخرى ──────────────────────────────────────────
 *
 * Some operations read a set of records, decide from what they read, and then
 * write — and the decision is only sound if nothing changed in between. Two of
 * them interleaving on the same subject each act on the same stale reading:
 * `replaceScheduleScope` (a double-clicked publish, a restore racing an undo)
 * duplicates or orphans rows, and a hall-barter approval lets two overlapping
 * reservations both pass a "is this room free?" check that was true for each of
 * them separately and false for the pair.
 *
 * The rule is one line: same key, one at a time. Different keys — another
 * department, another term — stay fully parallel. The chain never rejects: each
 * turn waits for the previous to settle, success or failure, before it starts.
 */
const serialChains = new Map<string, Promise<unknown>>();
export async function withSerialLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = serialChains.get(key) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(task);
  // Keep the map from growing without bound: drop the entry once this is the
  // tail of the chain and it has settled.
  serialChains.set(key, run);
  void run.catch(() => undefined).finally(() => {
    if (serialChains.get(key) === run) serialChains.delete(key);
  });
  return run;
}

async function syncFirestoreCounters(fsDb: Firestore, state: DBState) {
  await fsDb.doc(FIRESTORE_COUNTER_DOC).set({
    users: maxId(state.users, row => row.SystemUserId),
    formSecurity: maxId(state.formSecurity, row => row.legacyId ?? 0),
    userScopes: maxId(state.collegeUserAssign, row => row.legacyId ?? 0),
    terms: maxId(state.terms, row => row.AdTermId),
    colleges: maxId(state.colleges, row => row.AdCollegeId),
    sections: maxId(state.sections, row => row.AdSectionId),
    instructors: maxId(state.instructors, row => row.AdInstructorId),
    courses: maxId(state.courses, row => row.AdCourseId),
    schedules: maxId(state.schedules, row => row.id)
  }, { merge: true });
}

// Seed Firestore from the exact local legacy snapshot during the fresh test phase.
// The server awaits this function before accepting login requests.
function loadLocalSnapshot(): LegacySnapshot {
  const source = fs.existsSync(DB_FILE) ? DB_FILE : packagedSnapshotPath();
  if (!source) throw new Error("ملف البيانات المحلية غير موجود (db.json أو db.json.gz)");
  const parsed = readJsonSnapshot<Partial<DBState>>(source);
  const required: (keyof DBState)[] = ["users", "formNames", "formSecurity", "collegeUserAssign", "terms", "colleges", "sections", "instructors", "courses", "schedules", "rooms"];
  for (const key of required) {
    if (!Array.isArray(parsed[key])) throw new Error(`ملف البيانات المحلية ناقص: ${String(key)}`);
  }
  return parsed as LegacySnapshot;
}

async function seedFirestoreFromLocalSnapshotIfNeeded(fsDb: Firestore) {
  const usersSnapshot = await fsDb.collection("users").limit(1).get();
  if (!usersSnapshot.empty) return;

  const initial = loadLocalSnapshot();
  console.log(`Firestore is empty. Importing exact legacy snapshot (${initial.schedules.length} schedule rows)...`);

  const writeBatches = async <T>(rows: T[], writer: (batch: WriteBatch, row: T) => void) => {
    for (let offset = 0; offset < rows.length; offset += 400) {
      const batch = fsDb.batch();
      rows.slice(offset, offset + 400).forEach(row => writer(batch, row));
      await batch.commit();
    }
  };

  await writeBatches(initial.users, (batch, u) => batch.set(fsDb.collection("users").doc(`user_${u.SystemUserId}`), u));
  await writeBatches(initial.formNames, (batch, f) => batch.set(fsDb.collection("formNames").doc(`form_${f.FormNameId}`), f));
  await writeBatches(initial.formSecurity, (batch, item) => {
    if (item.legacyId == null) throw new Error("سجل الصلاحية بلا Legacy Id");
    batch.set(fsDb.collection("formSecurity").doc(`permission_${item.legacyId}`), item);
  });
  await writeBatches(initial.collegeUserAssign, (batch, item) => {
    if (item.legacyId == null) throw new Error("سجل نطاق المستخدم بلا Legacy Id");
    batch.set(fsDb.collection("userScopes").doc(`scope_${item.legacyId}`), item);
  });
  await writeBatches(initial.terms, (batch, t) => batch.set(fsDb.collection("terms").doc(`term_${t.AdTermId}`), t));
  await writeBatches(initial.colleges, (batch, c) => batch.set(fsDb.collection("colleges").doc(`college_${c.AdCollegeId}`), c));
  await writeBatches(initial.sections, (batch, sec) => batch.set(fsDb.collection("sections").doc(`section_${sec.AdSectionId}`), sec));
  await writeBatches(initial.instructors, (batch, i) => batch.set(fsDb.collection("instructors").doc(`instructor_${i.AdInstructorId}`), i));
  await writeBatches(initial.courses, (batch, c) => batch.set(fsDb.collection("courses").doc(`course_${c.AdCourseId}`), c));
  await writeBatches(initial.schedules, (batch, row) => batch.set(fsDb.collection("schedules").doc(`schedule_${row.id}`), row));
  await writeBatches(initial.rooms, (batch, room) => batch.set(fsDb.collection("rooms").doc(`room_${room.AdRoomId}`), room));

  // Preserve every historical/non-active table and raw source row set as an archive.
  // These documents are not used by the app, but they ensure the 2015 SQL backup is not discarded.
  for (const [tableName, rows] of Object.entries(initial.legacyArchive || {})) {
    const safeTableId = tableName.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120) || "unknown_table";
    const tableRef = fsDb.collection("legacyArchive").doc(safeTableId);
    for (let offset = 0; offset < rows.length; offset += 400) {
      const batch = fsDb.batch();
      rows.slice(offset, offset + 400).forEach((row, index) => {
        const absoluteIndex = offset + index + 1;
        batch.set(tableRef.collection("rows").doc(`row_${String(absoluteIndex).padStart(9, "0")}`), row);
      });
      await batch.commit();
    }
    await tableRef.set({ originalTableName: tableName, rowCount: rows.length }, { merge: false });
  }

  await syncFirestoreCounters(fsDb, initial);

  // Do not accept the first login until the initial Firestore copy is demonstrably complete.
  const expectedCounts: Array<[string, number]> = [
    ["users", initial.users.length],
    ["formNames", initial.formNames.length],
    ["formSecurity", initial.formSecurity.length],
    ["userScopes", initial.collegeUserAssign.length],
    ["terms", initial.terms.length],
    ["colleges", initial.colleges.length],
    ["sections", initial.sections.length],
    ["instructors", initial.instructors.length],
    ["courses", initial.courses.length],
    ["schedules", initial.schedules.length],
    ["rooms", initial.rooms.length]
  ];
  for (const [collectionName, expected] of expectedCounts) {
    const actual = (await fsDb.collection(collectionName).count().get()).data().count;
    if (actual !== expected) {
      throw new Error(`فشل التحقق من نقل ${collectionName}: المتوقع ${expected} والموجود ${actual}`);
    }
  }
  for (const [tableName, rows] of Object.entries(initial.legacyArchive || {})) {
    const safeTableId = tableName.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120) || "unknown_table";
    const actual = (await fsDb.collection("legacyArchive").doc(safeTableId).collection("rows").count().get()).data().count;
    if (actual !== rows.length) {
      throw new Error(`فشل التحقق من أرشيف ${tableName}: المتوقع ${rows.length} والموجود ${actual}`);
    }
  }
  await fsDb.doc("_meta/legacyImport").set({
    sourceBackupSha256: String(initial.migrationMeta?.sourceBackupSha256 || ""),
    verifiedAt: new Date().toISOString(),
    activeCounts: Object.fromEntries(expectedCounts),
    archiveTableCount: Object.keys(initial.legacyArchive || {}).length
  }, { merge: false });
  console.log("Legacy Firestore import completed and row counts verified successfully.");
}

/**
 * Which database is actually answering.
 *
 * The mode is decided at startup from environment and connection results, and
 * it is the one fact nobody should have to take on trust: a workspace tool that
 * syncs this project has more than once restored a "helpful" fallback to the
 * packaged demo snapshot, which is indistinguishable from the real thing on
 * screen. Reporting the live answer lets the interface say so out loud instead
 * of quietly showing invented rows.
 */
let runningMode: "demo" | "firestore" | "unknown" = "unknown";
export function activeDataMode() {
  return { mode: runningMode, real: runningMode === "firestore" };
}

export async function initDatabase() {
  /**
   * Real data is the default, and the only silent one.
   *
   * The previous default was the packaged demo snapshot, which meant a missing
   * or mistyped DATA_MODE started the application on invented rows — and, if no
   * local file existed, minted a fresh database with a default administrator.
   * An application that looks healthy while showing the wrong schedule is worse
   * than one that refuses to start, so demo is now something you must ask for
   * out loud, and asking for it is announced in the log every time.
   */
  const requested = (process.env.DATA_MODE || "").trim().toLowerCase();
  if (requested && requested !== "demo" && requested !== "firestore") {
    throw new Error(`DATA_MODE غير مدعوم: ${requested} — القيم المقبولة: firestore أو demo.`);
  }
  const requestedMode: "demo" | "firestore" = requested === "demo" ? "demo" : "firestore";
  // Cloud Run instances are replaceable and their writable filesystem is ephemeral,
  // so a local JSON database there is not storage at all.
  const mode: "demo" | "firestore" = requestedMode;
  if (isCloudRunRuntime() && mode === "demo") console.log("Cloud Run demo service: using isolated in-memory sandboxes; no Firestore business data is opened.");
  if (mode === "demo") {
    console.warn("=".repeat(72));
    console.warn("DATA_MODE=demo — بيانات تجريبية، ليست بيانات الجامعة الحقيقية.");
    console.warn("للتشغيل على البيانات الحقيقية: احذف DATA_MODE أو اضبطه على firestore.");
    console.warn("=".repeat(72));
  }
  configurePrivateDatabasePaths(mode);
  if (mode === "demo") restoreDatabaseBackupIfNeeded();
  runningMode = mode;
  console.log(`Initializing database in mode: ${mode}`);

  if (mode === "firestore") {
    try {
      if (isCloudRunRuntime()) {
        assertExplicitProductionTarget({ projectId: process.env.FIREBASE_PROJECT_ID, databaseId: process.env.FIREBASE_DATABASE_ID });
      }
      if (getApps().length === 0) {
        if (process.env.FIRESTORE_EMULATOR_HOST) {
          console.log(`Connecting to Firestore Emulator at ${process.env.FIRESTORE_EMULATOR_HOST}`);
        }
        if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
          try {
            const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
            initializeApp({
              credential: cert(serviceAccount),
              projectId: process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id
            });
          } catch (e) {
            console.error("Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON format.");
            // We intentionally do not exit here so the container can start
            // and the user can see the error in logs instead of failing the deployment loop.
            throw new Error("Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON format.");
          }
        } else if (process.env.FIREBASE_PROJECT_ID) {
          initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
        } else {
          initializeApp();
        }
      }
      if (process.env.FIREBASE_DATABASE_ID) {
        const app = getApps().length > 0 ? getApps()[0] : undefined;
        firestoreDb = getFirestore(app, process.env.FIREBASE_DATABASE_ID);
      } else {
        firestoreDb = getFirestore();
      }
      firestoreDb.settings({ ignoreUndefinedProperties: true });
      // getFirestore() only creates a client; force one real read now so a wrong
      // project/database/credential cannot masquerade as a successful connection.
      const projectId = String(getApps()[0]?.options?.projectId || process.env.FIREBASE_PROJECT_ID || "(default)");
      const databaseId = String(process.env.FIREBASE_DATABASE_ID || "(default)");
      const usersProbe = await firestoreDb.collection("users").limit(1).get();
      if (usersProbe.empty) {
        console.warn(`Firestore target ${projectId}/${databaseId} has no users data.`);
        if (isCloudRunRuntime() && process.env.AUTO_IMPORT_LEGACY_DATA === "false") {
          throw new Error(`Refusing to start against an empty Firestore database ${projectId}/${databaseId}; implicit production bootstrap is disabled.`);
        }
      } else {
        console.log(`Firebase/Firestore verified successfully: project=${projectId}, database=${databaseId}`);
      }

      // A production deployment with imports disabled must never seed a database
      // simply because it is empty: an incorrect project/database setting would
      // otherwise look healthy while writing a packaged legacy snapshot there.
      if (process.env.AUTO_IMPORT_LEGACY_DATA !== "false") {
        await seedFirestoreFromLocalSnapshotIfNeeded(firestoreDb);
      }
      return;
    } catch (e) {
      firestoreDb = null;
      const message = e instanceof Error ? e.message : String(e);
      /*
       * ── NOTE TO ANY AUTOMATED EDITOR ──────────────────────────────────────
       * Do not add a fallback to the packaged snapshot here, in any
       * environment. It has been added and removed from this file repeatedly.
       * Every time, the result is an application that looks healthy while
       * showing a schedule that is not the university's, and people make real
       * decisions from invented rows.
       *
       * The server does not crash when this throws: it starts, serves the
       * interface, and answers /api with 503 and this message. If the dev
       * server will not start, that is a different bug — fix it there.
       * ──────────────────────────────────────────────────────────────────────
       */
      throw new Error(
        `تعذر الاتصال بقاعدة البيانات الحقيقية (Firestore): ${message}\n` +
        `لم يتم تشغيل البرنامج على بيانات بديلة. تحقق من FIREBASE_PROJECT_ID و FIREBASE_DATABASE_ID وصلاحية الاعتماد.`
      );
    }
  }

  // Reaching here means no Firestore client is serving, whatever was requested.
  runningMode = "demo";
  // Local snapshot mode: uses persistent private state outside the replaceable release.
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const content = fs.readFileSync(DB_FILE, "utf-8");
      baseDb = JSON.parse(content);
      if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
      if (!Array.isArray(db.scheduleVersions)) db.scheduleVersions = [];
      if (!Array.isArray(db.scheduleDrafts)) db.scheduleDrafts = [];
      if (!Array.isArray(db.scheduleOpenDecisions)) db.scheduleOpenDecisions = [];
      if (!Array.isArray(db.clientTelemetry)) db.clientTelemetry = [];
      if (!Array.isArray(db.scheduleComments)) db.scheduleComments = [];
      if (!Array.isArray(db.instructorRequests)) db.instructorRequests = [];
      if (!Array.isArray(db.studyProposals)) db.studyProposals = [];
      if (!Array.isArray(db.schedulePublications)) db.schedulePublications = [];
      if (!Array.isArray(db.scheduleConstraints)) db.scheduleConstraints = [];
      if (!Array.isArray(db.degreeRules)) db.degreeRules = [];
      if (!Array.isArray(db.visitingRosters)) db.visitingRosters = [];
      if (!Array.isArray(db.departmentDelegates)) db.departmentDelegates = [];
      if (!Array.isArray(db.teachingLoadConfig)) db.teachingLoadConfig = [];
      if (!Array.isArray(db.departmentFaculty)) db.departmentFaculty = [];
      if (!Array.isArray(db.departmentRooms)) db.departmentRooms = [];
      if (!Array.isArray(db.scheduleDecisionMemories)) db.scheduleDecisionMemories = [];
      if (!Array.isArray(db.campusMobilityProfiles)) db.campusMobilityProfiles = [];
      if (!Array.isArray(db.scheduleShareLinks)) db.scheduleShareLinks = [];
      if (!Array.isArray(db.scheduleApprovals)) db.scheduleApprovals = [];
      if (!Array.isArray(db.curriculumPlans)) db.curriculumPlans = [];
      if (!Array.isArray(db.curriculumPlanCourses)) db.curriculumPlanCourses = [];
      if (!Array.isArray(db.courseTransitions)) db.courseTransitions = [];
    } catch (e) {
      throw new Error(`تعذر قراءة ملف البيانات المحلية؛ تم إيقاف التشغيل لحماية البيانات: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else {
    /* A missing database file in production must NOT silently boot with the
       well-known admin/admin123 credentials — that would stand up a fully
       privileged account anyone can guess. Refuse to start instead; production
       runs on Firestore (this local-file path is a development convenience), so
       reaching here in production means a misconfiguration worth failing loudly.
       An operator can seed a real admin explicitly, or set an initial password
       via DEFAULT_ADMIN_PASSWORD. */
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "قاعدة البيانات المحلية مفقودة في بيئة الإنتاج. تم إيقاف التشغيل لمنع إنشاء حساب مدير افتراضي معروف. " +
        "استخدم Firestore أو هيّئ حساب المدير بشكل صريح."
      );
    }
    // Development only: initialize a fresh state with a default admin user.
    const initialAdminPassword = process.env.DEFAULT_ADMIN_PASSWORD?.trim() || "admin123";
    db.users = [{
      SystemUserId: 1,
      Name: "مدير النظام",
      SystemUserLogin: "admin",
      SystemUserPass: hashPassword(initialAdminPassword),
      SystemUserPassVault: "",
      IsAdminUser: true,
      IsActive: true,
      IsLocked: false,
      IsDeleted: false
    }];
    saveDatabase();
    console.warn(
      process.env.DEFAULT_ADMIN_PASSWORD
        ? "Local database was missing. Initialized a fresh development database with the admin account from DEFAULT_ADMIN_PASSWORD. Change it after first login."
        : "Local database was missing. Initialized a fresh DEVELOPMENT database with default credentials (admin/admin123). Never use this in production; change the password after first login."
    );
  }
}

export function saveDatabase() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true, mode: 0o700 });
  }
  if (demoSandboxContext.getStore()) return;
  const serialized = JSON.stringify(currentDb(), null, 2);
  const temporaryFile = path.join(DB_DIR, `.db-${process.pid}-${Date.now()}.tmp`);
  const backupTemporaryFile = path.join(DB_DIR, `.db-backup-${process.pid}-${Date.now()}.tmp`);

  // Preserve the last known-good snapshot and replace the live file atomically. A crash
  // can no longer leave a partially written JSON database behind.
  if (fs.existsSync(DB_FILE)) {
    fs.copyFileSync(DB_FILE, backupTemporaryFile, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(backupTemporaryFile, 0o600);
    fs.renameSync(backupTemporaryFile, DB_BACKUP_FILE);
  }
  const descriptor = fs.openSync(temporaryFile, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, serialized, "utf-8");
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  fs.renameSync(temporaryFile, DB_FILE);
  fs.chmodSync(DB_FILE, 0o600);
}

/** Mark saved radar results stale when an input used by the simulation changes. */
async function markRegistrationRunsStale(termId?: number): Promise<void> {
  const at = new Date().toISOString();
  try {
    /* A demo visitor's edits live in their sandbox only: they must never mark the real radar runs stale. */
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snapshot = await firestoreDb.collection("registrationRuns").get();
      const matches = snapshot.docs.filter(doc => {
        const run = doc.data() as RegistrationRun;
        return !run.stale && (!termId || Number(run.termId) === Number(termId));
      });
      await Promise.all(matches.map(doc => doc.ref.set({ stale: true, staleAt: at }, { merge: true })));
      return;
    }
    if (!Array.isArray(db.registrationRuns)) db.registrationRuns = [];
    let changed = false;
    db.registrationRuns = db.registrationRuns.map(run => {
      if (run.stale || (termId && Number(run.termId) !== Number(termId))) return run;
      changed = true;
      return { ...run, stale: true, staleAt: at };
    });
    if (changed) saveDatabase();
  } catch (error) {
    console.error("[simulation] could not mark saved radar stale:", error instanceof Error ? error.message : error);
  }
}

const identityListeners = new Set<() => void>();
/** Fired whenever an account, its permissions or its scopes change. */
/** عدّادٌ يزيد مع كل تغيير هوية: قراءةٌ بدأت قبله لا تُحفظ في ذاكرة الهويات بعده (core/auth.ts). */
type SessionsEndedListener = (userId: number, memberId: string | null | undefined) => Promise<unknown>;
const sessionsEndedListeners: SessionsEndedListener[] = [];
/* تعذّرُ مستمعٍ لا يُفشل تغييرَ الكلمة ولا إنهاءَ العضوية: من يعتمد على هذا له حارسٌ ثانٍ. */
async function sessionsEnded(userId: number, memberId: string | null | undefined): Promise<void> {
  if (demoSandboxContext.getStore()) return;
  for (const listener of sessionsEndedListeners) await listener(userId, memberId).catch(error => console.warn("[Sessions] listener failed:", String(error?.message || error)));
}

let identityGeneration = 0;
const IDENTITY_GENERATION_DOC = "_meta/identityGeneration";
/**
 * يمسح محلياً فوراً، ويعيد وعداً بنشر الزيادة في العدّاد المشترك بمهلةٍ قصيرة (~1.5 ثانية): المسارُ بعد الكتابة
 * ينتظره فلا يعود الردّ قبل أن تُحاوَل الزيادةُ (المعالجُ المخنوق بعد الردّ قد لا يُكملها)، وفشلُه أو انقضاءُ مهلته
 * يُسجَّل ولا يُفشل طلبَ المستخدم أبداً. من لا يهمّه الانتظار يتجاهل الوعد.
 */
function announceIdentityChange(): Promise<void> {
  identityGeneration += 1;
  for (const listener of identityListeners) listener();
  return publishSharedIdentityChange();
}
async function publishSharedIdentityChange(): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  try { await withTimeout(bumpSharedIdentityGeneration(), IDENTITY_GENERATION_IO_TIMEOUT_MS, "identity-generation-bump"); }
  catch (error) { console.error("[identity-generation] the shared bump did not finish in time:", error instanceof Error ? error.message : error); }
}
/** تغييرٌ كتبته نسخةٌ أخرى: نمسح محلياً ونرفع الجيل المحلي دون أن نزيد العدّاد المشترك ثانيةً. */
function noteForeignIdentityChange() { identityGeneration += 1; for (const listener of identityListeners) listener(); }
/**
 * عدّادٌ مشترك بين نُسخ Cloud Run يزيده كل تغيير هوية بعد كتابته؛ تقرؤه كل نسخة كل ~10 ثوانٍ كحدٍّ أقصى
 * (src/server/identityGeneration.ts). لا أثر في الوضع التجريبي ولا في الملف المحلي.
 * فشلُ الزيادة يُعاد مرةً بعد ثانية ثم يُسجَّل: التقادم يعود إلى مدة الذاكرة (دقيقتان) لا أكثر.
 */
async function bumpSharedIdentityGeneration(): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  const db = firestoreDb;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await db.doc(IDENTITY_GENERATION_DOC).set({ generation: FieldValue.increment(1), changedAt: Date.now() }, { merge: true });
      return;
    } catch (error) {
      if (attempt === 1) console.error("[identity-generation] could not publish the change to other instances:", error instanceof Error ? error.message : error);
      else await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}
async function readSharedIdentityGeneration(): Promise<number | null> {
  if (!firestoreDb || demoSandboxContext.getStore()) return null;
  const snap = await firestoreDb.doc(IDENTITY_GENERATION_DOC).get();
  return Number(snap.get("generation") || 0);
}
/**
 * التبليغُ بعد الكتابة لا قبلها: كان يسبقها، فطلبٌ من صاحب الحساب يقرأ في أثناء الكتابة يعيد الهويةَ
 * القديمة إلى الذاكرة دقيقتين بعد أن «مُسحت». والكتابةُ التي تفشل تُبلّغ أيضاً — المسحُ لا يضرّ.
 */
async function afterIdentityWrite<T>(write: () => Promise<T>): Promise<T> {
  try { return await write(); }
  finally { await announceIdentityChange(); }
}

const registrationFactsChanged = (before?: StudentProfile, after?: StudentProfile | null) => JSON.stringify(before ? [before.AdCollegeId, before.AdSectionId, before.curriculumPlanId, before.passedCourseIds, before.wishes] : null)
  !== JSON.stringify(after ? [after.AdCollegeId, after.AdSectionId, after.curriculumPlanId, after.passedCourseIds, after.wishes] : null);

/**
 * Raised when a write was based on a revision that is no longer current.
 *
 * It carries the row as it actually stands, so the screen above can show the
 * reader what changed and who has to decide — rather than a bare failure.
 */
/** تغيّر عددُ صفوف النطاق عمّا قرّرت عليه العملية: لا يُكتب شيء. */
export class ScopeChangedError extends Error {
  constructor(public readonly count: number) { super("تغيّر الجدول أثناء العملية"); this.name = "ScopeChangedError"; }
}

export class ScheduleRevisionConflict extends Error {
  constructor(public current: FSchedule) {
    super("تغيّر هذا الموعد أثناء عملك.");
    this.name = "ScheduleRevisionConflict";
  }
}

/**
 * حارسُ الكتابة: يُستدعى داخل المعاملة (Firestore) أو تحت قفل الفصل (التجريبي) على صفوف الفصل كما هي الآن،
 * فيرفع خطأً إن كان الصفّ الجديد يتعارض في القاعة أو الأستاذ أو يتجاوز سقف ساعات الشعبة. `current` هو الصفّ
 * المخزَّن قبل التعديل (لتمييز ما كان قائماً عمّا استجدّ).
 */
export type ScheduleWriteGuard = (week: FSchedule[], next: FSchedule, current?: FSchedule) => Promise<void> | void;

/** المقترحُ الدراسي تغيّر بين قراءته وكتابته: لا تُكتب نسخةٌ فوق أخرى لم تُرَ. */
export class StudyProposalRevisionConflict extends Error {
  constructor(public current: StudyProposal) {
    super("تغيّر هذا المقترح أثناء عملك.");
    this.name = "StudyProposalRevisionConflict";
  }
}

/** التثبيتُ نُفّذ من قبل: الضغطةُ الثانية لا تُنشئ ولا تُسند مرةً أخرى. */
export class StudyProposalAlreadyCommitted extends Error {
  constructor(public current: StudyProposal) {
    super("ثُبّت هذا المقترح من قبل.");
    this.name = "StudyProposalAlreadyCommitted";
  }
}

/**
 * The same record, asked for twice.
 *
 * A "read the list, check for a duplicate, then write" guard is not a guard when
 * two identical requests arrive together — a double-clicked button, or a network
 * layer retrying a request that actually succeeded. Both pass the check and both
 * insert. Uniqueness is claimed inside a transaction instead, so the second
 * request is refused by the database rather than by a stale read.
 */
export class DuplicateResourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateResourceError";
  }
}



export interface SystemBackupDocument {
  path: string;
  data: unknown;
}

export interface SystemBackupPayload {
  format: "schedule-system-backup/1";
  backupId: string;
  createdAt: string;
  storage: "firestore" | "local-json";
  source: { app: "SCHEDULE"; rootAdminId: number };
  summary: { documentCount: number; collectionCounts: Record<string, number> };
  integrity: { algorithm: "sha256"; sha256: string };
  documents?: SystemBackupDocument[];
  state?: Record<string, unknown>;
}

export interface SystemRestorePointSummary {
  id: string;
  createdAt: string;
  action: string;
  byUserId: number;
  documentCount: number;
  collectionCounts: Record<string, number>;
  consumedAt?: string;
  exportJobId?: string;
}

export type SystemExportJobStatus = "queued" | "running" | "finalizing" | "ready" | "failed";

export interface SystemExportJobSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: SystemExportJobStatus;
  purpose?: "manual" | "safety";
  totalUnits: number;
  completedUnits: number;
  documentCount: number;
  collectionCounts: Record<string, number>;
  current?: string;
  filename?: string;
  sha256?: string;
  sizeBytes?: number;
  error?: string;
}

interface SystemExportQueueUnit {
  path: string;
  cursor?: string;
  retryCount?: number;
  lastError?: string;
}

interface SystemExportJobRecord extends SystemExportJobSummary {
  rootAdminId: number;
  byUserId: number;
  queue: SystemExportQueueUnit[];
  nextIndex: number;
  dataChunkSeq: number;
  dataGroupSeq: number;
  fileChunkCount: number;
}

/* abandoned: أُلغيت المهمة بيد المدير (وأُعيد النظام إلى نقطة أمانها إن كانت مسّت شيئاً)، أو بتراجعٍ كامل. */
export type SystemImportJobStatus = "running" | "ready" | "failed" | "abandoned";
export type SystemImportJobPhase = "safety" | "apply" | "finalizing";

export interface SystemImportJobSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: SystemImportJobStatus;
  phase: SystemImportJobPhase;
  totalUnits: number;
  completedUnits: number;
  documentCount: number;
  collectionCounts: Record<string, number>;
  current?: string;
  error?: string;
  restorePointId?: string;
}

interface SystemImportJobRecord extends SystemImportJobSummary, VaultLeaseFields {
  rootAdminId: number;
  byUserId: number;
  queue: string[];
  nextIndex: number;
  safetyExportJobId: string;
  safetyUnits: number;
  retryCount?: number;
}

/* التصفير والتراجع الكامل مهمّتان متدرجتان على شكل الاستيراد (src/server/vaultJobPlanner.ts). */
export type SystemOpJobSummary = {
  id: string;
  kind: VaultOpKind;
  createdAt: string;
  updatedAt: string;
  status: VaultOpStatus;
  phase: VaultOpPhase;
  totalUnits: number;
  completedUnits: number;
  current?: string;
  error?: string;
  /** نقطةُ الأمان التي حُفظت قبل أول كتابة. */
  restorePointId?: string;
  /** في التراجع: النقطة التي يُعاد إليها النظام. */
  targetRestorePointId?: string;
  targetAction?: string;
};

interface SystemOpJobRecord extends SystemOpJobSummary, VaultLeaseFields {
  /** قائمةُ مرحلة العودة إلى نقطة الأمان بعد الإلغاء (مجموعةٌ في الخطوة، تُستأنف). */
  rollbackQueue?: string[];
  rollbackIndex?: number;
  rootAdminId: number;
  byUserId: number;
  queue: string[];
  nextIndex: number;
  safetyExportJobId: string;
  safetyUnits: number;
  retryCount?: number;
}

const SYSTEM_BACKUP_FORMAT = "schedule-system-backup/1" as const;
const SYSTEM_RESTORE_COLLECTION = "_systemRestorePoints";
const SYSTEM_EXPORT_JOB_COLLECTION = "_systemExportJobs";
const SYSTEM_IMPORT_JOB_COLLECTION = "_systemImportJobs";
const SYSTEM_OP_JOB_COLLECTION = "_systemOpJobs";
/** وثيقةُ قفلٍ واحدة (‎current‎): تمسكها مهمةُ الخزنة المفتوحة (استيراد أو تصفير أو تراجع) حتى حالتها النهائية. */
const SYSTEM_VAULT_LOCK_COLLECTION = "_systemVaultLock";
// Sessions are deliberately not portable: the document id is a live bearer
// credential. Everything durable is included; live login tokens stay on the
// server and survive a restore so the root administrator cannot lock himself out.
// Operational diagnostics are deliberately not part of a business backup: they
// expire automatically, contain no scheduling source-of-truth, and restoring an
// old copy of them would make the experience-health reading lie about "recent" use.
const SYSTEM_EXPORT_EXCLUDED_COLLECTIONS = new Set([SYSTEM_RESTORE_COLLECTION, SYSTEM_EXPORT_JOB_COLLECTION, SYSTEM_IMPORT_JOB_COLLECTION, SYSTEM_OP_JOB_COLLECTION, SYSTEM_VAULT_LOCK_COLLECTION, "sessions", "clientTelemetry", "systemSecrets",
  /* «_meta» (عدّادات المعرّفات وجيلُ الهويات ومنارةُ الجداول) حالةُ تشغيلٍ حيّةٌ مشتركةٌ بين النسخ لا بياناتُ عمل:
     مسحُها أو استعادةُ قديمها في منتصف عمليةٍ طويلة يُصدر معرّفاتٍ مكرّرة ويُعيد جيلاً رآه غيرُنا؛ فالعدّاداتُ
     تُضبط في الإتمام وحده (finalizeResetCounters / raiseCountersToData). */
  "_meta"]);
const LOCAL_RESTORE_DIR = () => path.join(DB_DIR, "system-restore-points");
const LOCAL_EXPORT_DIR = () => path.join(DB_DIR, "system-export-jobs");
const LOCAL_IMPORT_DIR = () => path.join(DB_DIR, "system-import-jobs");
const LOCAL_OP_DIR = () => path.join(DB_DIR, "system-op-jobs");

function backupEncode(value: any): any {
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Timestamp) return { __scheduleType: "timestamp", millis: value.toMillis() };
  if (value instanceof Date) return { __scheduleType: "date", value: value.toISOString() };
  if (Buffer.isBuffer(value)) return { __scheduleType: "bytes", base64: value.toString("base64") };
  if (Array.isArray(value)) return value.map(backupEncode);
  // Firestore Bytes exposes toBase64(), GeoPoint exposes latitude/longitude,
  // and DocumentReference exposes path. Preserve those uncommon values too so
  // this really is a system backup rather than a best-effort export.
  if (typeof value.toBase64 === "function") return { __scheduleType: "bytes", base64: value.toBase64() };
  if (typeof value.path === "string" && value.firestore) return { __scheduleType: "reference", path: value.path };
  if (typeof value.latitude === "number" && typeof value.longitude === "number") {
    return { __scheduleType: "geopoint", latitude: value.latitude, longitude: value.longitude };
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, backupEncode(item)]));
}

function backupDecode(value: any): any {
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(backupDecode);
  if (value.__scheduleType === "timestamp") return Timestamp.fromMillis(Number(value.millis) || 0);
  if (value.__scheduleType === "date") return new Date(String(value.value || ""));
  if (value.__scheduleType === "bytes") return Buffer.from(String(value.base64 || ""), "base64");
  if (value.__scheduleType === "reference" && firestoreDb && !demoSandboxContext.getStore()) return firestoreDb.doc(String(value.path || ""));
  // GeoPoint is not used by the application today. Keep its semantic shape on
  // import without adding a new runtime dependency; Firestore accepts plain
  // objects and no current reader relies on instanceof GeoPoint.
  if (value.__scheduleType === "geopoint") return { latitude: Number(value.latitude), longitude: Number(value.longitude) };
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, backupDecode(item)]));
}

function systemBackupCollectionCounts(documents: SystemBackupDocument[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of documents) {
    const collection = String(item.path || "").split("/")[0] || "unknown";
    counts[collection] = (counts[collection] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function localStateCounts(state: Record<string, unknown>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(state)) {
    if (Array.isArray(value)) counts[key] = value.length;
    else if (value && typeof value === "object") counts[key] = Object.keys(value as object).length;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function systemBackupDigest(payload: Pick<SystemBackupPayload, "storage" | "documents" | "state">): string {
  const body = payload.storage === "firestore" ? payload.documents || [] : payload.state || {};
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

async function runWithConcurrency<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  if (!items.length) return;
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      await work(items[index]);
    }
  });
  await Promise.all(workers);
}

async function collectFirestoreCollection(ref: FirebaseFirestore.CollectionReference, output: SystemBackupDocument[]) {
  const snapshot = await ref.get();
  /*
   * A full backup used to inspect every document and every possible nested
   * collection strictly one-after-another. On a production database that turns
   * thousands of small Firestore round trips into minutes and makes the export
   * button look frozen. We still walk every document/subcollection, but use a
   * bounded pool so completeness is unchanged while network latency overlaps.
   */
  await runWithConcurrency(snapshot.docs, 10, async (doc) => {
    output.push({ path: doc.ref.path, data: backupEncode(doc.data()) });
    const nested = await doc.ref.listCollections();
    await runWithConcurrency(nested, 4, async (child) => {
      await collectFirestoreCollection(child, output);
    });
  });
}

async function collectSystemDocuments(): Promise<SystemBackupDocument[]> {
  if (!firestoreDb || demoSandboxContext.getStore()) return [];
  const output: SystemBackupDocument[] = [];
  const collections = (await firestoreDb.listCollections())
    .filter(collection => !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(collection.id));
  await runWithConcurrency(collections, 4, async (collection) => {
    await collectFirestoreCollection(collection, output);
  });
  return output.sort((a, b) => a.path.localeCompare(b.path));
}


/* -------------------------------------------------------------------------
 * Resumable full-system export jobs
 * -------------------------------------------------------------------------
 *
 * A browser download is the wrong lifetime for a full Firestore walk. Cloud Run
 * can end an HTTP request long before a large academic archive has been read,
 * and a closed tab should not throw away twelve minutes of work. The vault now
 * advances a durable job in short, bounded steps. Each successful page is
 * checkpointed under an internal collection excluded from the backup itself.
 * Reopening the vault sees the same job and resumes from its last cursor.
 *
 * Current application data is flat except the immutable legacy SQL archive
 * (`legacyArchive/{table}/rows`). Top-level collections are discovered at run
 * time, so future top-level data is included automatically; the one real nested
 * durable structure is queued explicitly without asking Firestore
 * `listCollections()` once for every document (the source of the old multi-
 * minute export).
 */
const SYSTEM_EXPORT_PAGE_SIZE = 250;
const SYSTEM_EXPORT_STEP_BUDGET_MS = 6500;
const SYSTEM_EXPORT_RAW_GROUP_TARGET = 460 * 1024;
const SYSTEM_EXPORT_STORED_PIECE = 580 * 1024;

function exportJobSummary(row: SystemExportJobRecord): SystemExportJobSummary {
  const { rootAdminId: _root, byUserId: _by, queue: _queue, nextIndex: _next, dataChunkSeq: _dcs, dataGroupSeq: _dgs, fileChunkCount: _fcc, ...summary } = row;
  return summary;
}

function firestoreBytesToBuffer(value: any): Buffer {
  if (!value) return Buffer.alloc(0);
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (value && typeof value.toBuffer === "function") return Buffer.from(value.toBuffer());
  if (value && typeof value.toUint8Array === "function") return Buffer.from(value.toUint8Array());
  if (typeof value === "string") return Buffer.from(value, "base64");
  if (typeof value === "object" && Array.isArray(value.data)) return Buffer.from(value.data);
  if (typeof value === "object" && value.buffer && value.buffer instanceof ArrayBuffer) return Buffer.from(value.buffer, value.byteOffset || 0, value.byteLength || value.buffer.byteLength);
  throw new Error("تعذر قراءة جزء النسخة المؤقت");
}

function splitBuffer(value: Buffer, maxBytes = SYSTEM_EXPORT_STORED_PIECE): Buffer[] {
  const parts: Buffer[] = [];
  for (let offset = 0; offset < value.length; offset += maxBytes) parts.push(value.subarray(offset, Math.min(value.length, offset + maxBytes)));
  return parts.length ? parts : [Buffer.alloc(0)];
}

function groupBackupDocuments(documents: SystemBackupDocument[]): SystemBackupDocument[][] {
  const groups: SystemBackupDocument[][] = [];
  let current: SystemBackupDocument[] = [];
  let bytes = 0;
  for (const item of documents) {
    const size = Buffer.byteLength(JSON.stringify(item), "utf8") + 1;
    if (current.length && bytes + size > SYSTEM_EXPORT_RAW_GROUP_TARGET) {
      groups.push(current);
      current = [];
      bytes = 0;
    }
    current.push(item);
    bytes += size;
  }
  if (current.length) groups.push(current);
  return groups;
}

async function persistExportDocumentGroups(
  root: FirebaseFirestore.DocumentReference,
  documents: SystemBackupDocument[],
  row: SystemExportJobRecord,
): Promise<SystemExportJobRecord> {
  for (const group of groupBackupDocuments(documents)) {
    const groupId = row.dataGroupSeq + 1;
    const raw = Buffer.from(group.map(item => JSON.stringify(item)).join("\n"), "utf8");
    const compressed = gzipSync(raw, { level: 1 });
    const pieces = splitBuffer(compressed);
    const batch = firestoreDb!.batch();
    pieces.forEach((piece, index) => {
      row.dataChunkSeq += 1;
      batch.set(root.collection("dataChunks").doc(`c_${String(row.dataChunkSeq).padStart(9, "0")}`), {
        group: groupId,
        part: index,
        parts: pieces.length,
        payload: piece,
      });
    });
    await batch.commit();
    row.dataGroupSeq = groupId;
  }
  return row;
}

async function readExportDocuments(root: FirebaseFirestore.DocumentReference): Promise<SystemBackupDocument[]> {
  const snap = await root.collection("dataChunks").get();
  const chunks = snap.docs.sort((a, b) => a.id.localeCompare(b.id));
  const grouped = new Map<number, Array<{ part: number; payload: Buffer }>>();
  for (const doc of chunks) {
    const data = doc.data() as any;
    const group = Number(data.group || 0);
    const list = grouped.get(group) || [];
    list.push({ part: Number(data.part || 0), payload: firestoreBytesToBuffer(data.payload) });
    grouped.set(group, list);
  }
  const unique = new Map<string, SystemBackupDocument>();
  for (const groupId of [...grouped.keys()].sort((a, b) => a - b)) {
    const pieces = (grouped.get(groupId) || []).sort((a, b) => a.part - b.part).map(item => item.payload);
    const text = gunzipSync(Buffer.concat(pieces)).toString("utf8");
    for (const line of text.split("\n")) {
      if (!line) continue;
      const item = JSON.parse(line) as SystemBackupDocument;
      // A retried page can have been checkpointed twice if an instance died
      // between writing its data chunk and updating its cursor. Path identity
      // makes finalization idempotent and guarantees one document in the file.
      unique.set(item.path, item);
    }
  }
  return [...unique.values()].sort((a, b) => a.path.localeCompare(b.path));
}

async function writeFinalExportFile(root: FirebaseFirestore.DocumentReference, payload: SystemBackupPayload): Promise<{ chunkCount: number; sizeBytes: number }> {
  const compressed = gzipSync(Buffer.from(JSON.stringify(payload), "utf8"), { level: 6 });
  const pieces = splitBuffer(compressed);
  const existing = await root.collection("fileChunks").get();
  for (let offset = 0; offset < Math.max(existing.docs.length, pieces.length); offset += 300) {
    const batch = firestoreDb!.batch();
    existing.docs.slice(offset, offset + 300).forEach(doc => batch.delete(doc.ref));
    pieces.slice(offset, offset + 300).forEach((piece, index) => {
      const absolute = offset + index + 1;
      batch.set(root.collection("fileChunks").doc(`f_${String(absolute).padStart(6, "0")}`), { payload: piece });
    });
    await batch.commit();
  }
  return { chunkCount: pieces.length, sizeBytes: compressed.length };
}

async function finalizeFirestoreExportJob(root: FirebaseFirestore.DocumentReference, row: SystemExportJobRecord): Promise<SystemExportJobRecord> {
  row.status = "finalizing";
  row.current = "أتحقق من البصمة وأبني الملف النهائي";
  row.updatedAt = new Date().toISOString();
  await root.set(row, { merge: true });

  const documents = await readExportDocuments(root);
  const counts = systemBackupCollectionCounts(documents);
  const backup: SystemBackupPayload = {
    format: SYSTEM_BACKUP_FORMAT,
    backupId: row.id,
    createdAt: row.createdAt,
    storage: "firestore",
    source: { app: "SCHEDULE", rootAdminId: row.rootAdminId },
    summary: { documentCount: documents.length, collectionCounts: counts },
    integrity: { algorithm: "sha256", sha256: systemBackupDigest({ storage: "firestore", documents }) },
    documents,
  };
  validateSystemBackupPayload(backup, row.rootAdminId);
  const file = await writeFinalExportFile(root, backup);
  const stamp = row.createdAt.replace(/[:.]/g, "-").replace("T", "_").replace("Z", "");
  row = {
    ...row,
    status: "ready",
    current: undefined,
    updatedAt: new Date().toISOString(),
    completedUnits: row.queue.length,
    totalUnits: row.queue.length,
    documentCount: documents.length,
    collectionCounts: counts,
    filename: `schedule-full-backup_${stamp}.json.gz`,
    sha256: backup.integrity.sha256,
    sizeBytes: file.sizeBytes,
    fileChunkCount: file.chunkCount,
    error: undefined,
  };
  await root.set(row, { merge: false });
  // Once the portable gzip exists, the staging chunks have no value. Removing
  // them keeps the vault from becoming a second copy of the university DB.
  try { await deleteFirestoreTree(root.collection("dataChunks")); } catch {}
  return row;
}

function localExportMetaPath(id: string) { return path.join(LOCAL_EXPORT_DIR(), `${id}.json`); }
function localExportFilePath(id: string) { return path.join(LOCAL_EXPORT_DIR(), `${id}.json.gz`); }

function readLocalExportJob(id: string): SystemExportJobRecord | null {
  try { return JSON.parse(fs.readFileSync(localExportMetaPath(id), "utf8")) as SystemExportJobRecord; } catch { return null; }
}

function writeLocalExportJob(row: SystemExportJobRecord) {
  fs.mkdirSync(LOCAL_EXPORT_DIR(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(localExportMetaPath(row.id), JSON.stringify(row), { mode: 0o600 });
}

async function latestSystemExportJob(rootAdminId = 1): Promise<SystemExportJobSummary | null> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    // Safety exports created by an import are deliberately invisible in the
    // manual export card. Fetch a small recent window and choose the newest
    // manual job without requiring a compound Firestore index.
    const snap = await firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).orderBy("createdAt", "desc").limit(12).get();
    const row = snap.docs.map(doc => doc.data() as SystemExportJobRecord)
      .find(item => Number(item.rootAdminId) === rootAdminId && (item.purpose || "manual") === "manual");
    return row ? exportJobSummary(row) : null;
  }
  if (!fs.existsSync(LOCAL_EXPORT_DIR())) return null;
  const rows = fs.readdirSync(LOCAL_EXPORT_DIR()).filter(name => name.endsWith(".json") && !name.endsWith(".json.gz"))
    .map(name => readLocalExportJob(name.replace(/\.json$/, ""))).filter(Boolean) as SystemExportJobRecord[];
  const row = rows.filter(item => item.rootAdminId === rootAdminId && (item.purpose || "manual") === "manual").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return row ? exportJobSummary(row) : null;
}

async function startSystemExportJob(byUserId: number, rootAdminId = 1, forceNew = false, purpose: "manual" | "safety" = "manual"): Promise<SystemExportJobSummary> {
  const latest = !forceNew && purpose === "manual" ? await latestSystemExportJob(rootAdminId) : null;
  // A failed job still contains a valid checkpoint. Returning it here lets the
  // new code continue from 47/48 instead of discarding twelve minutes of work.
  if (latest && ["queued", "running", "finalizing", "failed"].includes(latest.status)) return latest;
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  if (!firestoreDb || demoSandboxContext.getStore()) {
    const backup = await makeSystemBackup(rootAdminId);
    const compressed = gzipSync(Buffer.from(JSON.stringify(backup), "utf8"), { level: 6 });
    fs.mkdirSync(LOCAL_EXPORT_DIR(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(localExportFilePath(id), compressed, { mode: 0o600 });
    const row: SystemExportJobRecord = {
      id, createdAt, updatedAt: new Date().toISOString(), status: "ready",
      totalUnits: 1, completedUnits: 1, documentCount: backup.summary.documentCount,
      collectionCounts: backup.summary.collectionCounts, filename: `schedule-full-backup_${createdAt.replace(/[:.]/g, "-").replace("T", "_").replace("Z", "")}.json.gz`,
      sha256: backup.integrity.sha256, sizeBytes: compressed.length,
      rootAdminId, byUserId, purpose, queue: [], nextIndex: 0, dataChunkSeq: 0, dataGroupSeq: 0, fileChunkCount: 1,
    };
    writeLocalExportJob(row);
    return exportJobSummary(row);
  }

  const paths = (await firestoreDb.listCollections())
    .filter(collection => !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(collection.id))
    .map(collection => collection.path)
    .sort((a, b) => a.localeCompare(b));
  // Discover the only nested durable structure up front so the total number of
  // stages is stable from the first progress frame instead of jumping midway.
  if (paths.includes("legacyArchive")) {
    const archiveTables = await firestoreDb.collection("legacyArchive").get();
    for (const table of archiveTables.docs) paths.push(`${table.ref.path}/rows`);
    paths.sort((a, b) => a.localeCompare(b));
  }
  const row: SystemExportJobRecord = {
    id, createdAt, updatedAt: createdAt, status: "running",
    totalUnits: paths.length, completedUnits: 0, documentCount: 0, collectionCounts: {},
    current: paths[0] || "تهيئة النسخة",
    rootAdminId, byUserId, purpose, queue: paths.map(path => ({ path })), nextIndex: 0,
    dataChunkSeq: 0, dataGroupSeq: 0, fileChunkCount: 0,
  };
  const root = firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).doc(id);
  await root.set(row, { merge: false });
  // Keep only a few finished export files. Running jobs are never discarded.
  try {
    const [older, restoreRefs] = await Promise.all([
      firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).orderBy("createdAt", "desc").get(),
      firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).orderBy("createdAt", "desc").limit(12).get(),
    ]);
    const protectedExportIds = new Set(restoreRefs.docs.map(doc => String((doc.data() as any).exportJobId || "")).filter(Boolean));
    // Failed exports are checkpoints too; never garbage-collect them until the
    // user has successfully resumed/replaced them. Only completed portable
    // files participate in retention.
    const finished = older.docs.filter(doc => String(doc.data().status) === "ready" && !protectedExportIds.has(doc.id));
    for (const doc of finished.slice(4)) await deleteFirestoreTree(doc.ref);
  } catch {}
  return exportJobSummary(row);
}

async function getSystemExportJob(id: string, rootAdminId = 1): Promise<SystemExportJobSummary> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const doc = await firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).doc(id).get();
    if (!doc.exists) throw new Error("مهمة التصدير غير موجودة");
    const row = doc.data() as SystemExportJobRecord;
    if (Number(row.rootAdminId) !== rootAdminId) throw new Error("مهمة التصدير لا تخص هذا الحساب");
    return exportJobSummary(row);
  }
  const row = readLocalExportJob(id);
  if (!row || row.rootAdminId !== rootAdminId) throw new Error("مهمة التصدير غير موجودة");
  return exportJobSummary(row);
}


function isTransientBackupError(error: any): boolean {
  const message = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "").toLowerCase();
  return ["deadline", "unavailable", "aborted", "resource-exhausted", "internal", "econnreset", "etimedout", "socket", "network", "503", "504", "429"]
    .some(token => message.includes(token) || code.includes(token));
}

async function sleepMs(ms: number) { await new Promise(resolve => setTimeout(resolve, ms)); }

async function advanceSystemExportJob(id: string, rootAdminId = 1): Promise<SystemExportJobSummary> {
  if (!firestoreDb || demoSandboxContext.getStore()) return getSystemExportJob(id, rootAdminId);
  const root = firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).doc(id);
  const doc = await root.get();
  if (!doc.exists) throw new Error("مهمة التصدير غير موجودة");
  let row = doc.data() as SystemExportJobRecord;
  if (Number(row.rootAdminId) !== rootAdminId) throw new Error("مهمة التصدير لا تخص هذا الحساب");
  if (row.status === "ready") return exportJobSummary(row);

  // `failed` is a pause, not a graveyard. The 47/48 production failure proved
  // that a single transient Firestore/Cloud Run hiccup must never throw away
  // a fully checkpointed export. Re-enter the exact same cursor and continue.
  if (row.status === "failed") {
    row.status = "running";
    row.error = undefined;
    row.updatedAt = new Date().toISOString();
    await root.set(row, { merge: false });
  }

  const deadline = Date.now() + SYSTEM_EXPORT_STEP_BUDGET_MS;
  try {
    while (row.nextIndex < row.queue.length && Date.now() < deadline) {
      const unit = row.queue[row.nextIndex];
      row.status = "running";
      row.current = unit.path;
      row.updatedAt = new Date().toISOString();
      const collection = firestoreDb.collection(unit.path);
      let query: FirebaseFirestore.Query = collection.orderBy(FieldPath.documentId()).limit(SYSTEM_EXPORT_PAGE_SIZE);
      if (unit.cursor) query = query.startAfter(unit.cursor);

      let snap: FirebaseFirestore.QuerySnapshot | null = null;
      let lastError: any = null;
      // Retry a page locally first. This catches short Firestore hiccups without
      // even making the browser notice; the cursor is committed only on success.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try { snap = await query.get(); lastError = null; break; }
        catch (error: any) {
          lastError = error;
          if (!isTransientBackupError(error) || attempt === 3) break;
          await sleepMs(180 * (2 ** attempt));
        }
      }
      if (!snap) throw lastError || new Error("تعذر قراءة دفعة التصدير");

      const encoded: SystemBackupDocument[] = [];
      for (const item of snap.docs) {
        try {
          encoded.push({ path: item.ref.path, data: backupEncode(item.data()) } as SystemBackupDocument);
        } catch (encodeError: any) {
          console.error(`Skipping document ${item.ref.path} due to encode error:`, encodeError);
        }
      }
      if (encoded.length) {
        row = await persistExportDocumentGroups(root, encoded, row);
        row.documentCount += encoded.length;
        const top = unit.path.split("/")[0] || "unknown";
        row.collectionCounts[top] = (row.collectionCounts[top] || 0) + encoded.length;
      }

      unit.retryCount = 0;
      unit.lastError = undefined;
      if (snap.size < SYSTEM_EXPORT_PAGE_SIZE) {
        row.completedUnits += 1;
        row.nextIndex += 1;
      } else {
        unit.cursor = snap.docs[snap.docs.length - 1].id;
        row.queue[row.nextIndex] = unit;
      }
      row.current = row.queue[row.nextIndex]?.path;
      row.updatedAt = new Date().toISOString();
      row.error = undefined;
      await root.set(row, { merge: false });
    }
    if (row.nextIndex >= row.queue.length) row = await finalizeFirestoreExportJob(root, row);
    return exportJobSummary(row);
  } catch (error: any) {
    const unit = row.queue[row.nextIndex];
    const retryCount = Number(unit?.retryCount || 0) + 1;
    if (unit) {
      unit.retryCount = retryCount;
      unit.lastError = String(error?.message || error || "تعذر إكمال التصدير").slice(0, 500);
      row.queue[row.nextIndex] = unit;
    }
    // Transient failures stay resumable automatically. Only repeated/permanent
    // failures become visibly "failed", and even those can be resumed manually
    // from the same cursor after deployment or connectivity recovery.
    row.status = isTransientBackupError(error) && retryCount < 8 ? "running" : "failed";
    row.error = String(error?.message || error || "تعذر إكمال التصدير").slice(0, 900);
    row.current = unit?.path || row.current;
    row.updatedAt = new Date().toISOString();
    await root.set(row, { merge: false });
    return exportJobSummary(row);
  }
}
async function readSystemExportFile(id: string, rootAdminId = 1): Promise<{ summary: SystemExportJobSummary; chunks: Buffer[] }> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const root = firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).doc(id);
    const doc = await root.get();
    if (!doc.exists) throw new Error("مهمة التصدير غير موجودة");
    const row = doc.data() as SystemExportJobRecord;
    if (Number(row.rootAdminId) !== rootAdminId) throw new Error("مهمة التصدير لا تخص هذا الحساب");
    if (row.status !== "ready" || !row.fileChunkCount) throw new Error("ملف النسخة لم يجهز بعد");
    const snap = await root.collection("fileChunks").get();
    const chunks = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).slice(0, row.fileChunkCount)
      .map(item => firestoreBytesToBuffer((item.data() as any).payload));
    if (chunks.length !== row.fileChunkCount) throw new Error("ملف النسخة غير مكتمل؛ أعد إنشاء التصدير");
    return { summary: exportJobSummary(row), chunks };
  }
  const row = readLocalExportJob(id);
  if (!row || row.rootAdminId !== rootAdminId || row.status !== "ready") throw new Error("ملف النسخة غير جاهز");
  return { summary: exportJobSummary(row), chunks: [fs.readFileSync(localExportFilePath(id))] };
}


function importJobSummary(row: SystemImportJobRecord): SystemImportJobSummary {
  const { rootAdminId: _root, byUserId: _by, queue: _queue, nextIndex: _next, safetyExportJobId: _safety, safetyUnits: _su, retryCount: _retry, version: _version, leaseOwner: _lo, leaseUntil: _lu, ...summary } = row;
  return summary;
}

function localImportMetaPath(id: string) { return path.join(LOCAL_IMPORT_DIR(), `${id}.json`); }
function localImportSourcePath(id: string) { return path.join(LOCAL_IMPORT_DIR(), `${id}.source.json.gz`); }
function readLocalImportJob(id: string): SystemImportJobRecord | null {
  try { return JSON.parse(fs.readFileSync(localImportMetaPath(id), "utf8")) as SystemImportJobRecord; } catch { return null; }
}
function writeLocalImportJob(row: SystemImportJobRecord) {
  fs.mkdirSync(LOCAL_IMPORT_DIR(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(localImportMetaPath(row.id), JSON.stringify(row), { mode: 0o600 });
}

async function persistImportBackup(root: FirebaseFirestore.DocumentReference, backup: SystemBackupPayload): Promise<void> {
  const documents = backup.documents || [];
  const byCollection = new Map<string, SystemBackupDocument[]>();
  for (const item of documents) {
    const top = item.path.split("/")[0] || "unknown";
    if (SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(top)) continue;
    const list = byCollection.get(top) || [];
    list.push(item);
    byCollection.set(top, list);
  }
  let seq = 0;
  let pending: Array<{ ref: FirebaseFirestore.DocumentReference; data: any }> = [];
  const flush = async () => {
    if (!pending.length) return;
    const batch = firestoreDb!.batch();
    pending.forEach(item => batch.set(item.ref, item.data, { merge: false }));
    await batch.commit();
    pending = [];
  };
  for (const collectionName of [...byCollection.keys()].sort((a, b) => a.localeCompare(b))) {
    let groupSeq = 0;
    for (const group of groupBackupDocuments(byCollection.get(collectionName) || [])) {
      groupSeq += 1;
      const raw = Buffer.from(group.map(item => JSON.stringify(item)).join("\n"), "utf8");
      const compressed = gzipSync(raw, { level: 1 });
      const pieces = splitBuffer(compressed);
      for (let part = 0; part < pieces.length; part += 1) {
        seq += 1;
        pending.push({
          ref: root.collection("payloadChunks").doc(`p_${String(seq).padStart(9, "0")}`),
          data: { collection: collectionName, group: groupSeq, part, parts: pieces.length, payload: pieces[part] },
        });
        if (pending.length >= 250) await flush();
      }
    }
  }
  await flush();
}

async function readImportCollection(root: FirebaseFirestore.DocumentReference, collectionName: string): Promise<SystemBackupDocument[]> {
  const snap = await root.collection("payloadChunks").where("collection", "==", collectionName).get();
  if (!snap.docs.length) return [];
  const grouped = new Map<number, Array<{ part: number; payload: Buffer }>>();
  for (const doc of snap.docs) {
    const data = doc.data() as any;
    const group = Number(data.group || 0);
    const list = grouped.get(group) || [];
    list.push({ part: Number(data.part || 0), payload: firestoreBytesToBuffer(data.payload) });
    grouped.set(group, list);
  }
  const output: SystemBackupDocument[] = [];
  for (const groupId of [...grouped.keys()].sort((a, b) => a - b)) {
    const pieces = (grouped.get(groupId) || []).sort((a, b) => a.part - b.part).map(item => item.payload);
    const text = gunzipSync(Buffer.concat(pieces)).toString("utf8");
    for (const line of text.split("\n")) if (line) output.push(JSON.parse(line) as SystemBackupDocument);
  }
  return output.sort((a, b) => a.path.localeCompare(b.path));
}

async function latestSystemImportJob(rootAdminId = 1): Promise<SystemImportJobSummary | null> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const snap = await firestoreDb.collection(SYSTEM_IMPORT_JOB_COLLECTION).orderBy("createdAt", "desc").limit(1).get();
    if (!snap.docs.length) return null;
    const row = snap.docs[0].data() as SystemImportJobRecord;
    return Number(row.rootAdminId) === rootAdminId ? importJobSummary(row) : null;
  }
  if (!fs.existsSync(LOCAL_IMPORT_DIR())) return null;
  const rows = fs.readdirSync(LOCAL_IMPORT_DIR()).filter(name => name.endsWith(".json") && !name.includes("source"))
    .map(name => readLocalImportJob(name.replace(/\.json$/, ""))).filter(Boolean) as SystemImportJobRecord[];
  const row = rows.filter(item => item.rootAdminId === rootAdminId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return row ? importJobSummary(row) : null;
}

/** البدءُ ذرّي كالتصفير: القفلُ أولاً في معاملة، وأيُّ فشلٍ بعده (ملفٌّ فاسد، رفعٌ فاشل) يحرّره. */
async function startSystemImportJob(input: unknown, byUserId: number, rootAdminId = 1): Promise<SystemImportJobSummary> {
  const id = randomUUID();
  await takeVaultLock(id, "import");
  try { return await createSystemImportJob(id, input, byUserId, rootAdminId); }
  catch (error) { await releaseVaultLock(id); throw error; }
}

async function createSystemImportJob(id: string, input: unknown, byUserId: number, rootAdminId: number): Promise<SystemImportJobSummary> {
  const existingJob = await latestSystemImportJob(rootAdminId);
  if (existingJob && ["running", "failed"].includes(existingJob.status)) {
    throw new VaultJobConflict(`يوجد استيراد غير مكتمل عند ${existingJob.completedUnits}/${existingJob.totalUnits}. أكمله من نفس المهمة قبل بدء ملف آخر.`, "locked");
  }
  const openOp = await latestSystemOpJob(rootAdminId);
  if (openOp && isOpenVaultStatus(openOp.status)) {
    throw new VaultJobConflict(`يوجد ${openOp.kind === "reset" ? "تصفير" : "تراجع"} غير مكتمل عند ${openOp.completedUnits}/${openOp.totalUnits}. أكمله أو ألغه قبل بدء استيراد.`, "locked");
  }
  const backup = validateSystemBackupPayload(input, rootAdminId);
  const createdAt = new Date().toISOString();
  const importedCollections = Object.keys(backup.summary.collectionCounts || {}).filter(name => !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(name));

  if (!firestoreDb || demoSandboxContext.getStore()) {
    const safety = await startSystemExportJob(byUserId, rootAdminId, true, "safety");
    fs.mkdirSync(LOCAL_IMPORT_DIR(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(localImportSourcePath(id), gzipSync(Buffer.from(JSON.stringify(backup), "utf8"), { level: 1 }), { mode: 0o600 });
    const row: SystemImportJobRecord = {
      id, createdAt, updatedAt: createdAt, status: "running", phase: "safety",
      totalUnits: safety.totalUnits + importedCollections.length + 1, completedUnits: 0,
      documentCount: backup.summary.documentCount, collectionCounts: backup.summary.collectionCounts,
      current: "أحفظ نقطة أمان قبل الاستيراد", rootAdminId, byUserId, version: 0,
      queue: importedCollections.sort((a, b) => a.localeCompare(b)), nextIndex: 0,
      safetyExportJobId: safety.id, safetyUnits: safety.totalUnits,
    };
    writeLocalImportJob(row);
    return importJobSummary(row);
  }

  const existing = (await firestoreDb.listCollections())
    .map(collection => collection.id)
    .filter(name => !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(name));
  const queue = [...new Set([...existing, ...importedCollections])].sort((a, b) => a.localeCompare(b));
  const root = firestoreDb.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(id);
  // Stage the validated payload before publishing a resumable parent job. Only
  // after staging succeeds do we start the safety export, so a failed upload
  // cannot leave either a half-source job or an orphan safety scan behind.
  try {
    await persistImportBackup(root, backup);
    const safety = await startSystemExportJob(byUserId, rootAdminId, true, "safety");
    const row: SystemImportJobRecord = {
      id, createdAt, updatedAt: createdAt, status: "running", phase: "safety",
      totalUnits: safety.totalUnits + queue.length + 1, completedUnits: 0,
      documentCount: backup.summary.documentCount, collectionCounts: backup.summary.collectionCounts,
      current: "أحفظ نقطة أمان قبل الاستيراد", rootAdminId, byUserId, version: 0,
      queue, nextIndex: 0, safetyExportJobId: safety.id, safetyUnits: safety.totalUnits,
    };
    await root.set(row, { merge: false });
    return importJobSummary(row);
  } catch (error) {
    try { await deleteFirestoreTree(root); } catch {}
    throw error;
  }
}

async function getSystemImportJob(id: string, rootAdminId = 1): Promise<SystemImportJobSummary> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const doc = await firestoreDb.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(id).get();
    if (!doc.exists) throw new Error("مهمة الاستيراد غير موجودة");
    const row = doc.data() as SystemImportJobRecord;
    if (Number(row.rootAdminId) !== rootAdminId) throw new Error("مهمة الاستيراد لا تخص هذا الحساب");
    return importJobSummary(row);
  }
  const row = readLocalImportJob(id);
  if (!row || row.rootAdminId !== rootAdminId) throw new Error("مهمة الاستيراد غير موجودة");
  return importJobSummary(row);
}

async function applyImportedCollection(collectionName: string, desired: SystemBackupDocument[], rootAdminId: number): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  if (SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(collectionName)) return;

  // Identity collections stay reconciled in-place so the root administrator's
  // account and permissions are never removed between two writes.
  if (collectionName === "users") {
    const rootUserPath = `users/user_${rootAdminId}`;
    if (!desired.some(item => item.path === rootUserPath)) throw new Error("النسخة لا تحتوي مسار حساب الإدارة الرئيسي");
    await reconcileTopLevelCollection("users", desired, new Set([rootUserPath]));
    return;
  }
  if (collectionName === "formSecurity") {
    const protectedPaths = new Set(desired.filter(item => Number((item.data as any)?.SystemUserId) === rootAdminId).map(item => item.path));
    await reconcileTopLevelCollection("formSecurity", desired, protectedPaths);
    return;
  }
  if (collectionName === "formNames") {
    await reconcileTopLevelCollection("formNames", desired);
    return;
  }

  /*
   * Large academic collections are replaced as a collection, not reconciled
   * document-by-document. The previous algorithm called listCollections() on
   * every existing document after writing it. With 18k legacyArchive rows and
   * 15k schedules that meant tens of thousands of sequential Firestore network
   * calls and is the root cause of imports appearing frozen.
   *
   * recursiveDelete(collection) is exact (nested stale data is removed too),
   * then the desired documents are written in 350-write batches. The import
   * job owns a safety export before reaching this phase, and the step is
   * idempotent: retrying simply clears the partially replaced collection and
   * writes it again from the staged source.
   */
  const ref = firestoreDb.collection(collectionName);
  const existing = await ref.limit(1).get();
  if (!existing.empty) await deleteFirestoreTree(ref);
  if (desired.length) await writeFirestoreDocuments(desired);
}

/**
 * خطوةُ استيراد: بالإيجار والإصدار نفسهما كالتصفير (acquireJobLease / commitJobRow)؛ خطوةٌ جاريةٌ أخرى ⇒ ‎busy‎ بلا كتابة.
 */
async function advanceSystemImportJob(id: string, rootAdminId = 1): Promise<SystemImportJobSummary & { busy?: boolean }> {
  const owner = randomUUID();
  const taken = await acquireJobLease<SystemImportJobRecord>(importJobStore, id, rootAdminId, owner);
  if (!taken.acquired) return taken.busy ? { ...importJobSummary(taken.row), busy: true } : importJobSummary(taken.row);
  const row = taken.row;
  try {
    return await runImportStep(row, owner, id, rootAdminId);
  } catch (error) {
    if (error instanceof VaultJobConflict && error.code === "lost") {
      const current = opJobIsLocal() ? readLocalImportJob(id) : (await firestoreDb!.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(id).get()).data() as SystemImportJobRecord | undefined;
      return { ...importJobSummary(current || row), busy: true };
    }
    throw error;
  } finally {
    await releaseJobLease(importJobStore, row, owner);
  }
}

async function runImportStep(row: SystemImportJobRecord, owner: string, id: string, rootAdminId: number): Promise<SystemImportJobSummary> {
  const commit = () => commitJobRow(importJobStore, row, owner);
  if (!firestoreDb || demoSandboxContext.getStore()) {
    try {
      if (!row.restorePointId) {
        const restore = await createSystemRestorePointFromExport("قبل الاستيراد الكامل", row.byUserId, row.safetyExportJobId, rootAdminId);
        row.restorePointId = restore.id;
      }
      const backup = validateSystemBackupPayload(JSON.parse(gunzipSync(fs.readFileSync(localImportSourcePath(id))).toString("utf8")), rootAdminId);
      await replaceSystemFromBackup(backup, rootAdminId);
      Object.assign(row, { status: "ready", phase: "finalizing", completedUnits: row.totalUnits, current: undefined, error: undefined, updatedAt: new Date().toISOString() });
      await commit();
      await releaseVaultLock(row.id);
      return importJobSummary(row);
    } catch (error: any) {
      if (error instanceof VaultJobConflict) throw error;
      row.status = "failed"; row.error = String(error?.message || error).slice(0, 900); row.updatedAt = new Date().toISOString(); await commit();
      return importJobSummary(row);
    }
  }

  const root = firestoreDb.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(id);
  if (row.status === "failed") { row.status = "running"; row.error = undefined; }

  try {
    if (row.phase === "safety") {
      let safety = await getSystemExportJob(row.safetyExportJobId, rootAdminId);
      if (safety.status !== "ready") safety = await advanceSystemExportJob(row.safetyExportJobId, rootAdminId);
      row.safetyUnits = Math.max(1, safety.totalUnits || row.safetyUnits || 1);
      row.totalUnits = row.safetyUnits + row.queue.length + 1;
      row.completedUnits = Math.min(row.safetyUnits, safety.completedUnits || 0);
      row.current = safety.status === "ready" ? "أثبت نقطة الأمان" : `نقطة الأمان · ${safety.current || "أجمع البيانات الحالية"}`;
      row.updatedAt = new Date().toISOString();
      if (safety.status === "failed") {
        /* فشلُ تصدير الأمان: «failed» لا «running» للأبد، فيتوقف العميلُ عن الاستطلاع ويعرض السبب. */
        row.status = "failed";
        row.error = String(safety.error || "تعذر حفظ نقطة الأمان").slice(0, 900);
        await commit();
        return importJobSummary(row);
      }
      if (safety.status !== "ready") {
        row.error = undefined;
        await commit();
        return importJobSummary(row);
      }
      if (!row.restorePointId) {
        const restore = await createSystemRestorePointFromExport("قبل الاستيراد الكامل", row.byUserId, row.safetyExportJobId, rootAdminId);
        row.restorePointId = restore.id;
      }
      row.phase = "apply";
      row.completedUnits = row.safetyUnits;
      row.current = row.queue[0] ? `أستعيد ${row.queue[0]}` : "أراجع النتيجة";
      row.error = undefined;
      await commit();
    }

    if (row.phase === "apply" && row.nextIndex < row.queue.length) {
      const collectionName = row.queue[row.nextIndex];
      row.current = `أستعيد ${collectionName}`;
      row.updatedAt = new Date().toISOString();
      await commit();
      const desired = await readImportCollection(root, collectionName);
      await applyImportedCollection(collectionName, desired, rootAdminId);
      row.nextIndex += 1;
      row.retryCount = 0;
      row.completedUnits = row.safetyUnits + row.nextIndex;
      row.current = row.queue[row.nextIndex] ? `أستعيد ${row.queue[row.nextIndex]}` : "أراجع الفهارس وأحدث الذاكرة";
      row.updatedAt = new Date().toISOString();
      row.error = undefined;
      if (row.nextIndex >= row.queue.length) row.phase = "finalizing";
      await commit();
      if (row.phase !== "finalizing") return importJobSummary(row);
    }

    if (row.phase === "finalizing") {
      /* «_meta» لا تُستعاد: العدّاداتُ تُرفع إلى أعلى معرّفٍ في البيانات المستوردة (لا تُخفض أبداً). */
      await raiseCountersToData();
      await refreshSystemCachesAfterMutation();
      row.status = "ready";
      row.completedUnits = row.totalUnits;
      row.current = undefined;
      row.error = undefined;
      row.updatedAt = new Date().toISOString();
      await commit();
      await releaseVaultLock(row.id);
      // Staged source chunks are no longer needed after a verified complete
      // import. The safety export remains because the restore point references it.
      try { await deleteFirestoreTree(root.collection("payloadChunks")); } catch {}
      return importJobSummary(row);
    }
    return importJobSummary(row);
  } catch (error: any) {
    if (error instanceof VaultJobConflict) throw error;
    row.retryCount = Number(row.retryCount || 0) + 1;
    row.error = String(error?.message || error || "تعذر متابعة الاستيراد").slice(0, 900);
    row.status = isTransientBackupError(error) && row.retryCount < 8 ? "running" : "failed";
    row.updatedAt = new Date().toISOString();
    await commit();
    return importJobSummary(row);
  }
}

/**
 * ── إلغاءُ استيرادٍ لم يكتمل: العودةُ إلى نقطة أمانه ─────────────────────────────
 *
 * كانت مهمةٌ متوقّفة تسدّ الخزنة: لا يبدأ ملفٌّ آخر ما دامت «failed»، ولا بابَ لإلغائها، وما
 * استُبدل من مجموعاتها يبقى مستبدلاً. الآن: مهمةٌ لم تتجاوز نقطةَ الأمان تُلغى فقط (لم يُمسّ شيء)؛
 * ومهمةٌ بدأت الاستبدال يُعاد النظامُ فيها كاملاً من نقطة الأمان التي حفظتها قبل أول كتابة، ثم تُعلَّم
 * «abandoned» فتنفتح الخزنة لملفٍّ جديد. والمرحلةُ المرفوعة تُحذف.
 */
async function abandonSystemImportJob(id: string, rootAdminId = 1): Promise<SystemImportJobSummary & { rolledBack: boolean }> {
  const local = !firestoreDb || Boolean(demoSandboxContext.getStore());
  const root = local ? null : firestoreDb!.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(id);
  /* الإلغاءُ يأخذ إيجارَ المهمة كالخطوة: لا يُلغى استيرادٌ وخطوةٌ منه ما زالت تكتب. */
  const owner = randomUUID();
  const taken = await acquireJobLease<SystemImportJobRecord>(importJobStore, id, rootAdminId, owner);
  let row = taken.row;
  if (row.status === "ready") throw new VaultJobConflict("اكتمل هذا الاستيراد؛ للعودة عنه استعمل «تراجع كامل».", "state");
  if (row.status === "abandoned") return { ...importJobSummary(row), rolledBack: false };
  if (!taken.acquired) throw new VaultJobConflict("خطوةٌ من هذا الاستيراد جارية الآن؛ انتظر انتهاءها (حتى دقيقة) ثم أعد محاولة الإلغاء.", "busy");
  try {
    /* محلياً يُستبدل النظامُ في خطوةٍ واحدة؛ وفي Firestore تبدأ الكتابةُ مع مرحلة apply.
       (استبدالُ نقطة الأمان هنا ما زال طلباً واحداً؛ التدرّجُ للتصفير والتراجع فقط — انظر SRS 17-ops.) */
    const touched = Boolean(row.restorePointId) && (local || row.phase !== "safety");
    if (touched) {
      const original = await loadSystemRestorePoint(String(row.restorePointId), rootAdminId);
      await replaceSystemFromBackup(original, rootAdminId);
      await raiseCountersToData();
      await markRestorePointConsumed(String(row.restorePointId));
    }
    Object.assign(row, { status: "abandoned", current: touched ? "أُلغي الاستيراد وعاد النظام إلى نقطة الأمان" : "أُلغي الاستيراد قبل أي تغيير", error: undefined, updatedAt: new Date().toISOString() });
    await commitJobRow(importJobStore, row, owner);
    await releaseVaultLock(row.id);
    if (root) {
      try { await deleteFirestoreTree(root.collection("payloadChunks")); } catch {}
    } else {
      try { fs.unlinkSync(localImportSourcePath(id)); } catch {}
    }
    return { ...importJobSummary(row), rolledBack: touched };
  } catch (error) {
    if (error instanceof VaultJobConflict && error.code === "lost") throw new VaultJobConflict("تغيّر الاستيراد أثناء الإلغاء؛ أعد فتح الخزنة وحاول مجدداً.", "busy");
    throw error;
  } finally {
    await releaseJobLease(importJobStore, row, owner);
  }
}

/** يُعلِّم مهمةَ استيرادٍ معلّقة «ملغاة» بلا استعادة — بعد تراجعٍ كاملٍ أعاد النظام بنفسه. */
async function markOpenImportJobAbandoned(rootAdminId: number, note: string): Promise<void> {
  const latest = await latestSystemImportJob(rootAdminId);
  if (!latest || !["running", "failed"].includes(latest.status)) return;
  const patch = { status: "abandoned" as const, current: note, error: undefined, updatedAt: new Date().toISOString() };
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const ref = firestoreDb.collection(SYSTEM_IMPORT_JOB_COLLECTION).doc(latest.id);
    await ref.set({ ...patch, error: null }, { merge: true });
    try { await deleteFirestoreTree(ref.collection("payloadChunks")); } catch {}
    return;
  }
  const row = readLocalImportJob(latest.id);
  if (row) writeLocalImportJob({ ...row, ...patch });
}

/*
 * ── التصفير والتراجع الكامل: مهمّتان متدرجتان على شكل الاستيراد ─────────────────
 *
 * كان كلٌّ منهما طلباً واحداً: نقطةُ أمان كاملة ثم استبدالُ النظام كله، فتجاوز مهلةَ الطلب على القاعدة
 * الحقيقية (~36 ألف وثيقة). الآن: بدء ← خطوات (مجموعةٌ واحدة في الخطوة) بتقدّم محفوظ ← إتمام، وتُحفظ
 * نقطةُ أمان أولاً (مهمةُ تصدير «safety» كما في الاستيراد) فيعيدها الإلغاءُ عند الفشل. القرارات الصرفة
 * (القائمة، الخطوة التالية، التقدّم، إعادة المحاولة) في src/server/vaultJobPlanner.ts.
 * في الوضع المحلي والتجريبي تُنفَّذ الخطوةُ الواحدة كل شيء (نقطة الأمان ثم الاستبدال) كما في الاستيراد المحلي.
 */
const OP_LABEL: Record<VaultOpKind, string> = { reset: "قبل تصفير النظام", undo: "قبل التراجع — نقطة إعادة" };

type OpJobResult = SystemOpJobSummary & { busy?: boolean };

function opJobSummary(row: SystemOpJobRecord): SystemOpJobSummary {
  const {
    rootAdminId: _root, byUserId: _by, queue: _queue, nextIndex: _next, safetyExportJobId: _safety, safetyUnits: _su, retryCount: _retry,
    version: _version, leaseOwner: _lo, leaseUntil: _lu, rollbackQueue: _rq, rollbackIndex: _ri, ...summary
  } = row;
  return summary;
}
function localOpJobPath(id: string) { return path.join(LOCAL_OP_DIR(), `${id}.json`); }
function readLocalOpJob(id: string): SystemOpJobRecord | null {
  try { return JSON.parse(fs.readFileSync(localOpJobPath(id), "utf8")) as SystemOpJobRecord; } catch { return null; }
}
function writeLocalOpJob(row: SystemOpJobRecord) {
  fs.mkdirSync(LOCAL_OP_DIR(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(localOpJobPath(row.id), JSON.stringify(row), { mode: 0o600 });
}
const opJobIsLocal = () => !firestoreDb || Boolean(demoSandboxContext.getStore());

/* ══ الإيجار والإصدار وقفلُ الخزنة (القرارات الصرفة في vaultJobPlanner.ts) ════════════════════════
 * خطوةٌ واحدة فقط تعمل على المهمة في كل لحظة؛ وكل كتابةٍ على وثيقتها مشروطةٌ بالإيجار والإصدار؛ ومهمةٌ مفتوحة واحدة
 * فقط في الخزنة كلها (استيراد أو تصفير أو تراجع) بوثيقة قفلٍ تُؤخذ في معاملة. */
interface LeasedJobStore {
  collection: string;
  notFound: string;
  readLocal: (id: string) => (VaultLeaseFields & { id: string; rootAdminId: number; status: string }) | null;
  writeLocal: (row: any) => void;
  lockKind: (row: any) => VaultLockKind;
}
const opJobStore: LeasedJobStore = {
  collection: SYSTEM_OP_JOB_COLLECTION, notFound: "مهمة النظام غير موجودة",
  readLocal: readLocalOpJob, writeLocal: writeLocalOpJob, lockKind: row => (row.kind === "undo" ? "undo" : "reset"),
};
const importJobStore: LeasedJobStore = {
  collection: SYSTEM_IMPORT_JOB_COLLECTION, notFound: "مهمة الاستيراد غير موجودة",
  readLocal: readLocalImportJob, writeLocal: writeLocalImportJob, lockKind: () => "import",
};

const localVaultLockPath = () => path.join(DB_DIR, "system-vault-lock.json");
function readLocalVaultLock(): VaultLockDoc | null {
  try { return JSON.parse(fs.readFileSync(localVaultLockPath(), "utf8")) as VaultLockDoc; } catch { return null; }
}
const vaultLockRef = () => firestoreDb!.collection(SYSTEM_VAULT_LOCK_COLLECTION).doc("current");
const vaultHolderCollection = (kind: VaultLockKind) => (kind === "import" ? SYSTEM_IMPORT_JOB_COLLECTION : SYSTEM_OP_JOB_COLLECTION);
function localHolderStatus(lock: VaultLockDoc): string | null {
  const row = lock.kind === "import" ? readLocalImportJob(lock.jobId) : readLocalOpJob(lock.jobId);
  return row ? String(row.status) : null;
}

/** علَمُ «توجد مهمةٌ مفتوحة» لبوابة الصيانة: قراءةٌ واحدة كل ≤5 ثوانٍ لكل نسخة، ولا قراءةَ في التجريبي والمحلي. */
const openVaultFlag = createOpenVaultFlag({
  read: async () => {
    if (opJobIsLocal()) return false;
    const snap = await vaultLockRef().get();
    if (!snap.exists) return false;
    const lock = snap.data() as VaultLockDoc;
    const holder = await firestoreDb!.collection(vaultHolderCollection(lock.kind)).doc(lock.jobId).get();
    return gateHoldsFor(holder.exists ? (holder.data() as any) : null, Date.now());
  },
});
async function hasOpenVaultJob(): Promise<boolean> {
  if (opJobIsLocal()) return false;
  return openVaultFlag.get();
}

const lockRefusal = (lock: VaultLockDoc | null) =>
  `توجد عملية نسخٍ احتياطي مفتوحة (${lock?.kind === "import" ? "استيراد" : lock?.kind === "reset" ? "تصفير" : "تراجع"}). أكملها أو ألغها قبل بدء عملية أخرى.`;

/** يأخذ قفلَ الخزنة لمهمةٍ جديدة؛ أو يرفض بوضوح إن كانت أخرى مفتوحة (معاملةٌ تعيد قراءة القفل والمهمة المُمسِكة). */
async function takeVaultLock(jobId: string, kind: VaultLockKind): Promise<void> {
  const doc: VaultLockDoc = { jobId, kind, takenAt: new Date().toISOString() };
  if (opJobIsLocal()) {
    const lock = readLocalVaultLock();
    if (planLockTake(lock, lock && lock.jobId !== jobId ? localHolderStatus(lock) : null, jobId) === "refuse") throw new VaultJobConflict(lockRefusal(lock), "locked");
    fs.mkdirSync(path.dirname(localVaultLockPath()), { recursive: true, mode: 0o700 });
    fs.writeFileSync(localVaultLockPath(), JSON.stringify(doc), { mode: 0o600 });
    return;
  }
  const ref = vaultLockRef();
  await firestoreDb!.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const lock = snap.exists ? snap.data() as VaultLockDoc : null;
    let holderStatus: string | null = null;
    if (lock && lock.jobId !== jobId) {
      const holder = await tx.get(firestoreDb!.collection(vaultHolderCollection(lock.kind)).doc(lock.jobId));
      holderStatus = holder.exists ? String((holder.data() as any)?.status) : null;
    }
    if (planLockTake(lock, holderStatus, jobId) === "refuse") throw new VaultJobConflict(lockRefusal(lock), "locked");
    tx.set(ref, doc, { merge: false });
  });
  openVaultFlag.set(true);
}

/** يحرّر القفل إن كان لهذه المهمة (يُستدعى عند كل حالةٍ نهائية؛ فشلُه لا يضرّ: القفلُ اليتيم يُستعاد عند البدء التالي). */
async function releaseVaultLock(jobId: string): Promise<void> {
  try {
    if (opJobIsLocal()) {
      const lock = readLocalVaultLock();
      if (lock?.jobId === jobId) fs.unlinkSync(localVaultLockPath());
      return;
    }
    const ref = vaultLockRef();
    await firestoreDb!.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (snap.exists && (snap.data() as VaultLockDoc).jobId === jobId) tx.delete(ref);
    });
    openVaultFlag.set(false);
  } catch (error) {
    console.error("[vault-lock] could not release the lock:", error instanceof Error ? error.message : error);
  }
}

type LeaseTake<R> = { row: R; acquired: boolean; busy: boolean };

/**
 * يأخذ إيجارَ الخطوة في معاملةٍ تعيد قراءة الوثيقة؛ ويتحقق أن المهمة هي المُمسِكة بقفل الخزنة (غيابُ القفل لمهمةٍ سبقت
 * هذا الإصدار يُتبنّى). مهمةٌ منتهية تعود كما هي بلا إيجار. إيجارٌ حيٌّ لخطوةٍ أخرى ⇒ ‎busy‎.
 */
async function acquireJobLease<R extends VaultLeaseFields & { id: string; rootAdminId: number; status: string }>(
  store: LeasedJobStore, id: string, rootAdminId: number, owner: string,
): Promise<LeaseTake<R>> {
  const now = Date.now();
  const notMine = new VaultJobConflict("هذه المهمة ليست عملية الخزنة المفتوحة حالياً؛ افتح الخزنة من جديد.", "locked");
  if (opJobIsLocal()) {
    const row = store.readLocal(id) as R | null;
    if (!row || Number(row.rootAdminId) !== rootAdminId) throw new Error(store.notFound);
    if (isTerminalVaultStatus(row.status)) return { row, acquired: false, busy: false };
    const lock = readLocalVaultLock();
    const verdict = planLockVerify(lock, id);
    if (verdict === "refuse") throw notMine;
    const plan = planLeaseTake(row, owner, now);
    if (!plan.ok) return { row, acquired: false, busy: true };
    Object.assign(row, plan.next);
    store.writeLocal(row);
    if (verdict === "adopt") {
      fs.mkdirSync(path.dirname(localVaultLockPath()), { recursive: true, mode: 0o700 });
      fs.writeFileSync(localVaultLockPath(), JSON.stringify({ jobId: id, kind: store.lockKind(row), takenAt: new Date().toISOString() }), { mode: 0o600 });
    }
    return { row, acquired: true, busy: false };
  }
  const ref = firestoreDb!.collection(store.collection).doc(id);
  const result = await firestoreDb!.runTransaction(async tx => {
    const [snap, lockSnap] = await Promise.all([tx.get(ref), tx.get(vaultLockRef())]);
    const row = snap.exists ? snap.data() as R : null;
    if (!row || Number(row.rootAdminId) !== rootAdminId) throw new Error(store.notFound);
    if (isTerminalVaultStatus(row.status)) return { row, acquired: false, busy: false } as LeaseTake<R>;
    const verdict = planLockVerify(lockSnap.exists ? lockSnap.data() as VaultLockDoc : null, id);
    if (verdict === "refuse") throw notMine;
    const plan = planLeaseTake(row, owner, now);
    if (!plan.ok) return { row, acquired: false, busy: true } as LeaseTake<R>;
    if (verdict === "adopt") tx.set(vaultLockRef(), { jobId: id, kind: store.lockKind(row), takenAt: new Date().toISOString() } satisfies VaultLockDoc, { merge: false });
    tx.set(ref, { ...row, ...plan.next }, { merge: false });
    return { row: { ...row, ...plan.next }, acquired: true, busy: false } as LeaseTake<R>;
  });
  return result;
}

/** كتابةٌ مشروطة: لا تنجح إلا إن كانت وثيقةُ المهمة ما زالت بإيجارنا وبالإصدار الذي قرأناه، وإلا ‎VaultJobConflict("lost")‎. */
async function commitJobRow<R extends VaultLeaseFields & { id: string }>(store: LeasedJobStore, row: R, owner: string, release = false): Promise<void> {
  const lost = () => new VaultJobConflict("تغيّرت حالة المهمة من خطوةٍ أخرى؛ أعد فتح الخزنة.", "lost");
  if (opJobIsLocal()) {
    const stored = store.readLocal(row.id);
    if (!stored || !holdsLease(stored, owner, Number(row.version || 0))) throw lost();
    Object.assign(row, leaseWriteFields(stored, owner, Date.now(), release));
    store.writeLocal(row);
    return;
  }
  const ref = firestoreDb!.collection(store.collection).doc(row.id);
  let fields = { version: 0, leaseOwner: null as string | null, leaseUntil: 0 };
  await firestoreDb!.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const stored = snap.exists ? snap.data() as VaultLeaseFields : null;
    if (!stored || !holdsLease(stored, owner, Number(row.version || 0))) throw lost();
    fields = leaseWriteFields(stored, owner, Date.now(), release);
    tx.set(ref, { ...row, ...fields }, { merge: false });
  });
  Object.assign(row, fields);
}

/** يحرّر إيجارَ الخطوة إن كنا ما زلنا نملكه (تحريرٌ بعد الخطوة، ناجحةً كانت أو فاشلة). */
async function releaseJobLease<R extends VaultLeaseFields & { id: string }>(store: LeasedJobStore, row: R, owner: string): Promise<void> {
  if (row.leaseOwner !== owner) return;
  try { await commitJobRow(store, row, owner, true); }
  catch (error) { if (!(error instanceof VaultJobConflict)) console.error("[vault-lease] could not release the lease:", error instanceof Error ? error.message : error); }
}

async function readOpJobRecord(id: string, rootAdminId: number): Promise<SystemOpJobRecord> {
  let row: SystemOpJobRecord | null;
  if (opJobIsLocal()) row = readLocalOpJob(id);
  else {
    const snap = await firestoreDb!.collection(SYSTEM_OP_JOB_COLLECTION).doc(id).get();
    row = snap.exists ? snap.data() as SystemOpJobRecord : null;
  }
  if (!row || Number(row.rootAdminId) !== rootAdminId) throw new Error("مهمة النظام غير موجودة");
  return row;
}
/** إنشاءُ وثيقة مهمةٍ جديدة فقط (لم تُنشر بعدُ لأي خطوة)؛ كل ما بعدها يمرّ بـ commitJobRow. */
async function writeOpJobRecord(row: SystemOpJobRecord) {
  if (opJobIsLocal()) writeLocalOpJob(row);
  else await firestoreDb!.collection(SYSTEM_OP_JOB_COLLECTION).doc(row.id).set(row, { merge: false });
}

async function latestSystemOpJob(rootAdminId = 1): Promise<SystemOpJobSummary | null> {
  if (!opJobIsLocal()) {
    const snap = await firestoreDb!.collection(SYSTEM_OP_JOB_COLLECTION).orderBy("createdAt", "desc").limit(1).get();
    if (!snap.docs.length) return null;
    const row = snap.docs[0].data() as SystemOpJobRecord;
    return Number(row.rootAdminId) === rootAdminId ? opJobSummary(row) : null;
  }
  if (!fs.existsSync(LOCAL_OP_DIR())) return null;
  const rows = fs.readdirSync(LOCAL_OP_DIR()).filter(name => name.endsWith(".json"))
    .map(name => readLocalOpJob(name.replace(/\.json$/, ""))).filter(Boolean) as SystemOpJobRecord[];
  const row = rows.filter(item => item.rootAdminId === rootAdminId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return row ? opJobSummary(row) : null;
}

/** مهمةٌ مفتوحة (استيراد أو تصفير أو تراجع) تسدّ الخزنة: لا تبدأ عمليةٌ أخرى فوقها. */
async function assertNoOpenVaultJob(rootAdminId: number) {
  const [op, imp] = await Promise.all([latestSystemOpJob(rootAdminId), latestSystemImportJob(rootAdminId)]);
  if (op && isOpenVaultStatus(op.status)) {
    throw new VaultJobConflict(`يوجد ${op.kind === "reset" ? "تصفير" : "تراجع"} غير مكتمل عند ${op.completedUnits}/${op.totalUnits}. أكمله أو ألغه قبل بدء عملية أخرى.`, "locked");
  }
  if (imp && isOpenVaultStatus(imp.status)) {
    throw new VaultJobConflict(`يوجد استيراد غير مكتمل عند ${imp.completedUnits}/${imp.totalUnits}. أكمله أو ألغه قبل بدء عملية أخرى.`, "locked");
  }
}

/** البدءُ ذرّي: القفلُ يُؤخذ أولاً في معاملة، فلا يمرّ بدآن متزامنان؛ وأيُّ فشلٍ بعده يحرّره. */
async function startSystemOpJob(kind: VaultOpKind, byUserId: number, rootAdminId = 1): Promise<SystemOpJobSummary> {
  const id = randomUUID();
  await takeVaultLock(id, kind);
  try {
    await assertNoOpenVaultJob(rootAdminId);
    return await createSystemOpJobRow(id, kind, byUserId, rootAdminId);
  } catch (error) {
    await releaseVaultLock(id);
    throw error;
  }
}

async function createSystemOpJobRow(id: string, kind: VaultOpKind, byUserId: number, rootAdminId: number): Promise<SystemOpJobSummary> {
  let target: SystemRestorePointSummary | undefined;
  if (kind === "undo") {
    target = (await listSystemRestorePoints()).find(point => !point.consumedAt);
    if (!target) throw new Error("لا توجد نقطة تراجع متاحة");
  }
  const createdAt = new Date().toISOString();
  const base = {
    id, kind, createdAt, updatedAt: createdAt, status: "running" as const, phase: "safety" as const,
    completedUnits: 0, current: "أحفظ نقطة أمان قبل البدء", rootAdminId, byUserId, nextIndex: 0, version: 0,
    targetRestorePointId: target?.id, targetAction: target?.action,
  };
  if (opJobIsLocal()) {
    const row: SystemOpJobRecord = { ...base, totalUnits: opTotalUnits(1, 1), queue: [], safetyExportJobId: "", safetyUnits: 1 };
    writeLocalOpJob(row);
    return opJobSummary(row);
  }
  const existing = (await firestoreDb!.listCollections()).map(collection => collection.id);
  const queue = kind === "reset"
    ? planResetQueue(existing, SYSTEM_EXPORT_EXCLUDED_COLLECTIONS)
    : planUndoQueue(existing, Object.keys(target?.collectionCounts || {}), SYSTEM_EXPORT_EXCLUDED_COLLECTIONS);
  const safety = await startSystemExportJob(byUserId, rootAdminId, true, "safety");
  const row: SystemOpJobRecord = { ...base, totalUnits: opTotalUnits(safety.totalUnits, queue.length), queue, safetyExportJobId: safety.id, safetyUnits: safety.totalUnits };
  await writeOpJobRecord(row);
  return opJobSummary(row);
}

async function getSystemOpJob(id: string, rootAdminId = 1): Promise<SystemOpJobSummary> {
  return opJobSummary(await readOpJobRecord(id, rootAdminId));
}

/* نسخةُ التراجع المحمَّلة تُحفظ بين الخطوات: نقطةُ التراجع ثابتةٌ لا تتغير، وفكُّ ضغطها في كل خطوةٍ هدرٌ. */
let opBackupCache: { id: string; backup: SystemBackupPayload } | null = null;
async function loadOpTargetBackup(id: string, rootAdminId: number): Promise<SystemBackupPayload> {
  if (opBackupCache?.id === id) return opBackupCache.backup;
  const backup = await loadSystemRestorePoint(id, rootAdminId);
  opBackupCache = { id, backup };
  return backup;
}

/** ما يبقى من مجموعة هوية عند التصفير: وثائقُ الحساب الرئيسي (وما تحتها) وحدها. */
async function applyResetCollection(name: string, rootAdminId: number): Promise<void> {
  /* مهمةٌ بدأت قبل أن يُستثنى «_meta» قد تحمله في قائمتها: لا يُمسّ أبداً. */
  if (SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(name)) return;
  if (name !== "users" && name !== "formSecurity") {
    await deleteFirestoreTree(firestoreDb!.collection(name));
    return;
  }
  const all: SystemBackupDocument[] = [];
  await collectFirestoreCollection(firestoreDb!.collection(name), all);
  const rootUserPath = `users/user_${rootAdminId}`;
  const keptTop = new Set(all.filter(item => item.path.split("/").length === 2 && (name === "users"
    ? item.path === rootUserPath
    : Number((item.data as any)?.SystemUserId) === rootAdminId)).map(item => item.path));
  if (name === "users" && !keptTop.size) throw new Error("حساب الإدارة الرئيسي غير موجود");
  const kept = all.filter(item => [...keptTop].some(top => item.path === top || item.path.startsWith(`${top}/`)));
  await reconcileTopLevelCollection(name, kept, keptTop);
}

/** العدّاداتُ تُضبط هنا وحدها (لا في منتصف المهمة): بعد التصفير لا يبقى غيرُ الحساب الرئيسي وصلاحياته. */
async function finalizeResetCounters(rootAdminId: number): Promise<void> {
  const snap = await firestoreDb!.collection("formSecurity").get();
  const maxPermission = snap.docs
    .filter(doc => Number((doc.data() as any)?.SystemUserId) === rootAdminId)
    .reduce((max, doc) => Math.max(max, Number((doc.data() as any)?.legacyId || 0)), 0);
  await firestoreDb!.doc(FIRESTORE_COUNTER_DOC).set({ users: rootAdminId, formSecurity: maxPermission, userScopes: 0, terms: 0, colleges: 0, sections: 0, instructors: 0, courses: 0, schedules: 0 }, { merge: false });
}

/**
 * بعد استيرادٍ أو تراجعٍ أو عودةٍ إلى نقطة أمان: «_meta» لا تُستعاد، فالعدّادُ الحيُّ قد يقلّ عن أعلى معرّفٍ في البيانات
 * المستعادة (نسخةٌ من بيئةٍ أخرى مثلاً) فيُصدر معرّفاً مكرّراً. نرفع كل عدّادٍ إلى أعلى معرّفٍ موجود، ولا نخفضه أبداً.
 */
const COUNTER_SOURCES: Array<[CounterKey, string, string]> = [
  ["users", "users", "SystemUserId"], ["formSecurity", "formSecurity", "legacyId"], ["userScopes", "userScopes", "legacyId"],
  ["terms", "terms", "AdTermId"], ["colleges", "colleges", "AdCollegeId"], ["sections", "sections", "AdSectionId"],
  ["instructors", "instructors", "AdInstructorId"], ["courses", "courses", "AdCourseId"], ["schedules", "schedules", "id"],
];
async function raiseCountersToData(): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  const found: Partial<Record<CounterKey, number>> = {};
  for (const [key, collection, field] of COUNTER_SOURCES) {
    try {
      const snap = await firestoreDb.collection(collection).orderBy(field, "desc").limit(1).get();
      const value = snap.docs.length ? Number(snap.docs[0].get(field) || 0) : 0;
      if (Number.isFinite(value) && value > 0) found[key] = value;
    } catch (error) { console.error(`[vault] could not read the highest ${collection}.${field}:`, error instanceof Error ? error.message : error); }
  }
  const ref = firestoreDb.doc(FIRESTORE_COUNTER_DOC);
  await firestoreDb.runTransaction(async tx => {
    const current = (await tx.get(ref)).data() || {};
    const next: Record<string, number> = {};
    for (const [key, value] of Object.entries(found)) if (Number(value) > Number(current[key] || 0)) next[key] = Number(value);
    if (Object.keys(next).length) tx.set(ref, next, { merge: true });
  });
}

async function finishOpJob(row: SystemOpJobRecord, rootAdminId: number): Promise<void> {
  if (row.kind === "undo" && row.targetRestorePointId) {
    await markRestorePointConsumed(row.targetRestorePointId);
    /* استيرادٌ متوقّف قبل هذا التراجع لا يبقى معلّقاً يُستكمل فوق ما أُعيد: يُعلَّم ملغى. */
    await markOpenImportJobAbandoned(rootAdminId, "أُلغي بالتراجع الكامل");
  }
  opBackupCache = null;
  await refreshSystemCachesAfterMutation();
}

async function advanceLocalOpJob(row: SystemOpJobRecord, owner: string, rootAdminId: number): Promise<OpJobResult> {
  let restore: SystemRestorePointSummary | null = null;
  const settle = async (patch: Partial<SystemOpJobRecord>) => {
    Object.assign(row, patch, { updatedAt: new Date().toISOString() });
    await commitJobRow(opJobStore, row, owner);
  };
  try {
    const target = row.kind === "undo" ? await loadSystemRestorePoint(String(row.targetRestorePointId), rootAdminId) : null;
    restore = await saveSystemRestorePoint(OP_LABEL[row.kind], row.byUserId, rootAdminId, row.targetRestorePointId ? [row.targetRestorePointId] : []);
    row.restorePointId = restore.id;
    if (target) await replaceSystemFromBackup(target, rootAdminId);
    else await resetSystemKeepingRoot(rootAdminId);
    await finishOpJob(row, rootAdminId);
    await settle({ status: "ready", phase: "finalizing", completedUnits: row.totalUnits, current: undefined, error: undefined });
    await releaseVaultLock(row.id);
    return opJobSummary(row);
  } catch (error: any) {
    if (error instanceof VaultJobConflict) throw error;
    const message = String(error?.message || error).slice(0, 900);
    if (restore) {
      /* المحلي استبدالٌ في خطوةٍ واحدة: فشلُه يعيد الحالة السابقة فوراً ثم تُعلَّم المهمة ملغاة. */
      try {
        await replaceSystemFromBackup(await loadSystemRestorePoint(restore.id, rootAdminId), rootAdminId);
        await markRestorePointConsumed(restore.id);
      } catch (rollbackError: any) {
        await settle({ status: "failed", error: `تعذرت العملية وتعذر التراجع التلقائي: ${String(rollbackError?.message || rollbackError)}`.slice(0, 900) });
        return opJobSummary(row);
      }
      await settle({ status: "abandoned", current: "تعذرت العملية فأعاد النظام حالته السابقة تلقائياً", error: message });
      await releaseVaultLock(row.id);
    } else await settle({ status: "failed", error: message });
    return opJobSummary(row);
  }
}

/**
 * خطوةٌ واحدة من مهمةٍ: تأخذ الإيجارَ أولاً (معاملة)؛ فإن كانت خطوةٌ أخرى جاريةً تعود بالملخّص مع ‎busy‎ دون أن تمسّ شيئاً.
 * كل كتابةٍ على وثيقة المهمة داخلها مشروطةٌ بالإيجار والإصدار، فإن أخذ الإلغاءُ المهمةَ منها (انقضى إيجارها) تتوقف بلا كتابة.
 */
async function advanceSystemOpJob(id: string, rootAdminId = 1): Promise<OpJobResult> {
  const owner = randomUUID();
  const taken = await acquireJobLease<SystemOpJobRecord>(opJobStore, id, rootAdminId, owner);
  if (!taken.acquired) return taken.busy ? { ...opJobSummary(taken.row), busy: true } : opJobSummary(taken.row);
  const row = taken.row;
  try {
    return await runOpStep(row, owner, rootAdminId);
  } catch (error) {
    if (error instanceof VaultJobConflict && error.code === "lost") return { ...opJobSummary(await readOpJobRecord(id, rootAdminId)), busy: true };
    throw error;
  } finally {
    await releaseJobLease(opJobStore, row, owner);
  }
}

async function runOpStep(row: SystemOpJobRecord, owner: string, rootAdminId: number): Promise<OpJobResult> {
  const cursor = () => ({ status: row.status, phase: row.phase, nextIndex: row.nextIndex, queueLength: row.queue.length, rollbackIndex: row.rollbackIndex, rollbackLength: row.rollbackQueue?.length || 0 });
  if (nextOpAction(cursor()) === "done") return opJobSummary(row);
  if (opJobIsLocal()) return advanceLocalOpJob(row, owner, rootAdminId);
  if (row.status === "failed") { row.status = "running"; row.error = undefined; }
  const touch = () => { row.updatedAt = new Date().toISOString(); };
  const commit = () => commitJobRow(opJobStore, row, owner);
  const verb = row.kind === "reset" ? "أمسح" : "أستعيد";

  try {
    const action = nextOpAction(cursor());
    if (action === "safety") {
      let safety = await getSystemExportJob(row.safetyExportJobId, rootAdminId);
      if (safety.status !== "ready") safety = await advanceSystemExportJob(row.safetyExportJobId, rootAdminId);
      row.safetyUnits = Math.max(1, safety.totalUnits || row.safetyUnits || 1);
      row.totalUnits = opTotalUnits(row.safetyUnits, row.queue.length);
      row.completedUnits = Math.min(row.safetyUnits, safety.completedUnits || 0);
      row.current = safety.status === "ready" ? "أثبت نقطة الأمان" : `نقطة الأمان · ${safety.current || "أجمع البيانات الحالية"}`;
      touch();
      if (safety.status === "failed") {
        /* فشلُ تصدير الأمان نهائيٌّ لهذه المحاولة: «failed» فيتوقف العميلُ عن الاستطلاع ويعرض السبب ويقدر على الاستكمال أو الإلغاء. */
        row.status = "failed";
        row.error = String(safety.error || "تعذر حفظ نقطة الأمان").slice(0, 900);
        await commit();
        return opJobSummary(row);
      }
      if (safety.status !== "ready") {
        row.error = undefined;
        await commit();
        return opJobSummary(row);
      }
      if (!row.restorePointId) {
        row.restorePointId = (await createSystemRestorePointFromExport(OP_LABEL[row.kind], row.byUserId, row.safetyExportJobId, rootAdminId, row.targetRestorePointId ? [row.targetRestorePointId] : [])).id;
      }
      row.phase = "apply";
      row.completedUnits = row.safetyUnits;
      row.current = row.queue[0] ? `${verb} ${row.queue[0]}` : "أراجع النتيجة";
      row.error = undefined;
      await commit();
      /* خطوةٌ قصيرة بنقطة الأمان وحدها؛ التطبيقُ يبدأ في الطلب التالي. */
      return opJobSummary(row);
    }

    if (action === "apply") {
      const name = row.queue[row.nextIndex];
      row.current = `${verb} ${name}`;
      touch();
      await commit();
      if (row.kind === "reset") await applyResetCollection(name, rootAdminId);
      else {
        const backup = await loadOpTargetBackup(String(row.targetRestorePointId), rootAdminId);
        if (backup.storage !== "firestore") throw new Error("لا يمكن استعادة نسخة محلية إلى بيئة Firestore");
        await applyImportedCollection(name, (backup.documents || []).filter(item => item.path.split("/")[0] === name), rootAdminId);
      }
      /* الهويةُ تغيّرت: لا تنتظر النسخُ الأخرى الإتمام لتسمع بها (والردّ ينتظر محاولةَ النشر). */
      if (name === "users" || name === "formSecurity" || name === "formNames") await announceIdentityChange();
      row.nextIndex += 1;
      row.retryCount = 0;
      row.completedUnits = row.safetyUnits + row.nextIndex;
      row.current = row.queue[row.nextIndex] ? `${verb} ${row.queue[row.nextIndex]}` : "أراجع الفهارس وأحدّث الذاكرة";
      row.error = undefined;
      touch();
      if (row.nextIndex >= row.queue.length) row.phase = "finalizing";
      await commit();
      return opJobSummary(row);
    }

    if (action === "rollback") {
      /* العودةُ إلى نقطة أمان المهمة بعد الإلغاء: مجموعةٌ في الخطوة بتقدّمٍ محفوظ، بآلة التراجع نفسها. */
      const queue = row.rollbackQueue || [];
      const index = Number(row.rollbackIndex || 0);
      const name = queue[index];
      row.current = `أعيد ${name}`;
      touch();
      await commit();
      const original = await loadOpTargetBackup(String(row.restorePointId), rootAdminId);
      if (original.storage !== "firestore") throw new Error("لا يمكن استعادة نسخة محلية إلى بيئة Firestore");
      await applyImportedCollection(name, (original.documents || []).filter(item => item.path.split("/")[0] === name), rootAdminId);
      if (name === "users" || name === "formSecurity" || name === "formNames") await announceIdentityChange();
      row.rollbackIndex = index + 1;
      row.retryCount = 0;
      row.completedUnits = row.rollbackIndex;
      row.current = queue[row.rollbackIndex] ? `أعيد ${queue[row.rollbackIndex]}` : "أراجع الفهارس وأحدّث الذاكرة";
      row.error = undefined;
      touch();
      await commit();
      return opJobSummary(row);
    }

    if (action === "rollback-finalize") {
      await raiseCountersToData();
      await markRestorePointConsumed(String(row.restorePointId));
      opBackupCache = null;
      await refreshSystemCachesAfterMutation();
      row.status = "abandoned";
      row.completedUnits = row.totalUnits;
      row.current = "أُلغيت العملية وعاد النظام إلى نقطة الأمان";
      row.error = undefined;
      touch();
      await commit();
      await releaseVaultLock(row.id);
      return opJobSummary(row);
    }

    if (row.kind === "reset") await finalizeResetCounters(rootAdminId);
    else await raiseCountersToData();
    await finishOpJob(row, rootAdminId);
    row.status = "ready";
    row.phase = "finalizing";
    row.completedUnits = row.totalUnits;
    row.current = undefined;
    row.error = undefined;
    touch();
    await commit();
    await releaseVaultLock(row.id);
    return opJobSummary(row);
  } catch (error: any) {
    if (error instanceof VaultJobConflict) throw error;
    const outcome = opRetryOutcome(Number(row.retryCount || 0), isTransientBackupError(error));
    row.retryCount = outcome.retryCount;
    row.error = String(error?.message || error || "تعذر متابعة العملية").slice(0, 900);
    row.status = outcome.status;
    touch();
    await commit();
    return opJobSummary(row);
  }
}

/**
 * إلغاءُ تصفيرٍ أو تراجعٍ لم يكتمل: العودةُ إلى نقطة أمانه (كما يفعل إلغاءُ الاستيراد). يأخذ إيجارَ المهمة كالخطوة؛
 * فإن كانت خطوةٌ جاريةً يرفض برسالةٍ واضحة (409) ويعيد المحاولةَ العميل. مهمةٌ لم تتجاوز نقطةَ الأمان تُلغى بلا تغيير؛
 * وإلا تبدأ مرحلةُ «rollback» في المهمة نفسها (مجموعةٌ في الخطوة، تُستأنف، ويُعرض تقدّمها) وتنتهي «abandoned» بعد استهلاك
 * نقطة الأمان. (المحلي استبدالٌ واحد صغير في طلبٍ واحد.)
 */
async function abandonSystemOpJob(id: string, rootAdminId = 1): Promise<OpJobResult & { rolledBack: boolean; rollingBack?: boolean }> {
  const owner = randomUUID();
  const taken = await acquireJobLease<SystemOpJobRecord>(opJobStore, id, rootAdminId, owner);
  const row = taken.row;
  if (row.status === "ready") throw new VaultJobConflict("اكتملت هذه العملية؛ للعودة عنها استعمل «تراجع كامل».", "state");
  if (row.status === "abandoned") return { ...opJobSummary(row), rolledBack: false };
  if (!taken.acquired) throw new VaultJobConflict("خطوةٌ من هذه العملية جارية الآن؛ انتظر انتهاءها (حتى دقيقة) ثم أعد محاولة الإلغاء.", "busy");
  try {
    const touch = () => { row.updatedAt = new Date().toISOString(); };
    if (row.phase === "rollback") return { ...opJobSummary(row), rolledBack: false, rollingBack: true };
    const touched = opTouchedData(row, opJobIsLocal());
    if (touched && !opJobIsLocal()) {
      const original = await loadOpTargetBackup(String(row.restorePointId), rootAdminId);
      const existing = (await firestoreDb!.listCollections()).map(collection => collection.id);
      const queue = planUndoQueue(existing, Object.keys(original.summary?.collectionCounts || {}), SYSTEM_EXPORT_EXCLUDED_COLLECTIONS);
      Object.assign(row, {
        phase: "rollback" as const, status: "running" as const, rollbackQueue: queue, rollbackIndex: 0, retryCount: 0,
        totalUnits: queue.length + 1, completedUnits: 0, error: undefined,
        current: queue[0] ? `أعيد ${queue[0]}` : "أراجع النتيجة",
      });
      touch();
      await commitJobRow(opJobStore, row, owner);
      return { ...opJobSummary(row), rolledBack: false, rollingBack: true };
    }
    if (touched) {
      const original = await loadSystemRestorePoint(String(row.restorePointId), rootAdminId);
      await replaceSystemFromBackup(original, rootAdminId);
      await markRestorePointConsumed(String(row.restorePointId));
    }
    opBackupCache = null;
    Object.assign(row, { status: "abandoned" as const, current: touched ? "أُلغيت العملية وعاد النظام إلى نقطة الأمان" : "أُلغيت العملية قبل أي تغيير", error: undefined });
    touch();
    await commitJobRow(opJobStore, row, owner);
    await releaseVaultLock(row.id);
    return { ...opJobSummary(row), rolledBack: touched };
  } catch (error) {
    if (error instanceof VaultJobConflict && error.code === "lost") throw new VaultJobConflict("تغيّرت العملية أثناء الإلغاء؛ أعد فتح الخزنة وحاول مجدداً.", "busy");
    throw error;
  } finally {
    await releaseJobLease(opJobStore, row, owner);
  }
}

function validateFirestoreDocumentPath(documentPath: string): boolean {
  const parts = documentPath.split("/").filter(Boolean);
  /* نسخٌ قديمة صُدّرت وفيها «_meta»: تبقى مقبولة للقراءة، ويُتجاهَل مسارُها عند التطبيق. */
  return parts.length >= 2 && parts.length % 2 === 0 && (parts[0] === "_meta" || !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(parts[0]));
}

function validateSystemBackupPayload(input: unknown, rootAdminId = 1): SystemBackupPayload {
  if (!input || typeof input !== "object") throw new Error("ملف النسخة الاحتياطية غير صالح");
  const backup = input as SystemBackupPayload;
  if (backup.format !== SYSTEM_BACKUP_FORMAT) throw new Error("صيغة النسخة الاحتياطية غير مدعومة");
  if (backup.source?.app !== "SCHEDULE") throw new Error("هذه النسخة لا تخص نظام القرار الأكاديمي");
  if (!backup.backupId || !backup.createdAt || Number.isNaN(Date.parse(backup.createdAt))) throw new Error("بيانات تعريف النسخة غير مكتملة");
  if (backup.storage !== "firestore" && backup.storage !== "local-json") throw new Error("نوع التخزين في النسخة غير معروف");
  const calculated = systemBackupDigest(backup);
  if (!backup.integrity?.sha256 || calculated !== backup.integrity.sha256) throw new Error("فشل فحص سلامة النسخة الاحتياطية (SHA-256)");
  if (backup.storage === "firestore") {
    if (!Array.isArray(backup.documents)) throw new Error("النسخة لا تحتوي مستندات Firestore");
    const seen = new Set<string>();
    let rootFound = false;
    for (const item of backup.documents) {
      if (!item || typeof item.path !== "string" || !validateFirestoreDocumentPath(item.path)) throw new Error(`مسار غير صالح داخل النسخة: ${String((item as any)?.path || "")}`);
      if (seen.has(item.path)) throw new Error(`المسار مكرر داخل النسخة: ${item.path}`);
      seen.add(item.path);
      if (item.path.split("/")[0] === "users" && Number((item.data as any)?.SystemUserId) === rootAdminId) rootFound = true;
    }
    if (!rootFound) throw new Error("النسخة لا تحتوي حساب الإدارة الرئيسي؛ تم إيقاف الاستيراد لحمايتك من فقدان الوصول");
    const counts = systemBackupCollectionCounts(backup.documents);
    if (Number(backup.summary?.documentCount) !== backup.documents.length || JSON.stringify(backup.summary?.collectionCounts || {}) !== JSON.stringify(counts)) {
      throw new Error("فهرس النسخة لا يطابق محتواها؛ أوقف الاستيراد");
    }
  } else {
    if (!backup.state || typeof backup.state !== "object") throw new Error("النسخة المحلية لا تحتوي حالة النظام");
    const users = (backup.state as any).users;
    if (!Array.isArray(users) || !users.some((user: any) => Number(user.SystemUserId) === rootAdminId)) throw new Error("النسخة لا تحتوي حساب الإدارة الرئيسي");
    const counts = localStateCounts(backup.state);
    const documentCount = Object.values(counts).reduce((a, b) => a + b, 0);
    if (Number(backup.summary?.documentCount) !== documentCount || JSON.stringify(backup.summary?.collectionCounts || {}) !== JSON.stringify(counts)) {
      throw new Error("فهرس النسخة لا يطابق محتواها؛ أوقف الاستيراد");
    }
  }
  return backup;
}

async function deleteFirestoreTree(ref: FirebaseFirestore.CollectionReference | FirebaseFirestore.DocumentReference): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  const recursiveDelete = (firestoreDb as any).recursiveDelete;
  if (typeof recursiveDelete === "function") {
    await recursiveDelete.call(firestoreDb, ref);
    return;
  }
  if (typeof (ref as any).listDocuments === "function") {
    const collection = ref as FirebaseFirestore.CollectionReference;
    const snap = await collection.get();
    for (const doc of snap.docs) await deleteFirestoreTree(doc.ref);
    return;
  }
  const doc = ref as FirebaseFirestore.DocumentReference;
  const nested = await doc.listCollections();
  for (const collection of nested) await deleteFirestoreTree(collection);
  await doc.delete();
}

async function clearPortableFirestoreData(preserveTopCollections = new Set<string>()): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  const collections = await firestoreDb.listCollections();
  for (const collection of collections) {
    if (SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(collection.id) || preserveTopCollections.has(collection.id)) continue;
    await deleteFirestoreTree(collection);
  }
}

async function writeFirestoreDocuments(documents: SystemBackupDocument[]): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) throw new Error("Firestore غير مهيأ");
  const ordered = [...documents].sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
  for (let offset = 0; offset < ordered.length; offset += 350) {
    const batch = firestoreDb.batch();
    ordered.slice(offset, offset + 350).forEach(item => batch.set(firestoreDb!.doc(item.path), backupDecode(item.data), { merge: false }));
    await batch.commit();
  }
}

async function pruneFirestoreDocumentToDesired(
  ref: FirebaseFirestore.DocumentReference,
  desiredPaths: Set<string>,
  protectedPaths: Set<string>,
): Promise<void> {
  // Identity collections are normally flat, but a full-system backup must stay
  // exact even if a future feature adds a subcollection under a user/form. Walk
  // those descendants as well so stale nested documents cannot survive import.
  const nested = await ref.listCollections();
  for (const collection of nested) {
    const snap = await collection.get();
    for (const doc of snap.docs) {
      const wantedHere = desiredPaths.has(doc.ref.path);
      const wantedBelow = [...desiredPaths].some(path => path.startsWith(`${doc.ref.path}/`));
      if (wantedHere || wantedBelow || protectedPaths.has(doc.ref.path)) {
        await pruneFirestoreDocumentToDesired(doc.ref, desiredPaths, protectedPaths);
      } else {
        await deleteFirestoreTree(doc.ref);
      }
    }
  }
  if (!desiredPaths.has(ref.path) && !protectedPaths.has(ref.path)) await ref.delete();
}

async function reconcileTopLevelCollection(collectionName: string, desired: SystemBackupDocument[], protectedPaths = new Set<string>()): Promise<void> {
  if (!firestoreDb || demoSandboxContext.getStore()) return;
  const desiredPaths = new Set(desired.map(item => item.path));
  // Write the protected/root records first. During a failed import the main
  // administrator therefore always keeps a valid account and a route back to
  // the vault, even if later collections fail halfway through.
  const protectedRows = desired.filter(item => protectedPaths.has(item.path));
  const normalRows = desired.filter(item => !protectedPaths.has(item.path));
  await writeFirestoreDocuments([...protectedRows, ...normalRows]);
  const existing = await firestoreDb.collection(collectionName).get();
  for (const doc of existing.docs) await pruneFirestoreDocumentToDesired(doc.ref, desiredPaths, protectedPaths);
}

function refreshSystemCachesAfterMutation(): Promise<void> {
  invalidateReference();
  invalidateSchedules();
  invalidateScheduleRelationCache();
  clearVersionLists();
  /* ذاكرةُ كتل المعرّفات في هذه النسخة قد تخالف عدّاداتٍ ضُبطت في الإتمام: تُعاد قراءتها. */
  idBlocks.clear();
  return announceIdentityChange();
}

async function makeSystemBackup(rootAdminId: number): Promise<SystemBackupPayload> {
  const createdAt = new Date().toISOString();
  const backupId = randomUUID();
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const documents = await collectSystemDocuments();
    const collectionCounts = systemBackupCollectionCounts(documents);
    const partial = { storage: "firestore" as const, documents };
    return {
      format: SYSTEM_BACKUP_FORMAT,
      backupId,
      createdAt,
      storage: "firestore",
      source: { app: "SCHEDULE", rootAdminId },
      summary: { documentCount: documents.length, collectionCounts },
      integrity: { algorithm: "sha256", sha256: systemBackupDigest(partial) },
      documents,
    };
  }
  const state = JSON.parse(JSON.stringify(db)) as Record<string, unknown>;
  delete state.clientTelemetry;
  const collectionCounts = localStateCounts(state);
  const partial = { storage: "local-json" as const, state };
  return {
    format: SYSTEM_BACKUP_FORMAT,
    backupId,
    createdAt,
    storage: "local-json",
    source: { app: "SCHEDULE", rootAdminId },
    summary: { documentCount: Object.values(collectionCounts).reduce((a, b) => a + b, 0), collectionCounts },
    integrity: { algorithm: "sha256", sha256: systemBackupDigest(partial) },
    state,
  };
}

async function createSystemRestorePointFromExport(
  action: string,
  byUserId: number,
  exportJobId: string,
  rootAdminId = 1,
  protectIds: string[] = [],
): Promise<SystemRestorePointSummary> {
  /* خطوتان متتاليتان على نقطة الأمان نفسها لا تصنعان نقطتين: من حُفظت لهذا التصدير تُعاد كما هي. */
  const already = (await listSystemRestorePoints()).find(point => point.exportJobId === exportJobId);
  if (already) return already;
  const file = await readSystemExportFile(exportJobId, rootAdminId);
  const meta: SystemRestorePointSummary = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    action,
    byUserId,
    documentCount: file.summary.documentCount,
    collectionCounts: file.summary.collectionCounts,
    exportJobId,
  };
  if (firestoreDb && !demoSandboxContext.getStore()) {
    await firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).doc(meta.id).set(meta, { merge: false });
    // Reference-based safety points obey the same retention rule as ordinary
    // restore points. The referenced safety export is protected while the point
    // exists; once the old point is removed a later export cleanup may reclaim
    // the orphan file safely.
    await pruneRestorePoints([meta.id, ...protectIds]);
  } else {
    fs.mkdirSync(LOCAL_RESTORE_DIR(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(LOCAL_RESTORE_DIR(), `${meta.id}.json`), JSON.stringify({ meta, exportJobId }), { mode: 0o600 });
    await pruneRestorePoints([meta.id, ...protectIds]);
  }
  return meta;
}

/**
 * الاحتفاظُ بثماني نقاط: لا تُطرد نقطةُ الأمان الجديدة ولا هدفُ التراجع الجاري (كان يُطرد كل ما بعد الأحدث ثمانية فقد
 * يُحذف الهدف إن استُهلكت سبعٌ أحدثُ منه)، وتُطرد المستهلكةُ قبل غيرها (القرارُ في vaultJobPlanner).
 */
async function pruneRestorePoints(protectIds: string[]): Promise<void> {
  try {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).orderBy("createdAt", "desc").get();
      const refs = new Map(snap.docs.map(doc => [doc.id, doc.ref]));
      const drop = pickRestorePointEvictions(snap.docs.map(doc => doc.data() as SystemRestorePointSummary), 8, protectIds);
      for (const id of drop) { const ref = refs.get(id); if (ref) await deleteFirestoreTree(ref); }
      return;
    }
    if (!fs.existsSync(LOCAL_RESTORE_DIR())) return;
    const rows: SystemRestorePointSummary[] = [];
    for (const name of fs.readdirSync(LOCAL_RESTORE_DIR()).filter(item => item.endsWith(".json"))) {
      try { const meta = JSON.parse(fs.readFileSync(path.join(LOCAL_RESTORE_DIR(), name), "utf8")).meta; if (meta?.id) rows.push(meta); } catch {}
    }
    for (const id of pickRestorePointEvictions(rows, 8, protectIds)) { try { fs.unlinkSync(path.join(LOCAL_RESTORE_DIR(), `${id}.json`)); } catch {} }
  } catch {}
}

async function saveSystemRestorePoint(action: string, byUserId: number, rootAdminId = 1, protectIds: string[] = []): Promise<SystemRestorePointSummary> {
  const snapshot = await makeSystemBackup(rootAdminId);
  const meta: SystemRestorePointSummary = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    action,
    byUserId,
    documentCount: snapshot.summary.documentCount,
    collectionCounts: snapshot.summary.collectionCounts,
  };
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const root = firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).doc(meta.id);
    await root.set({ ...meta, backupFormat: snapshot.format, backupStorage: snapshot.storage, integrity: snapshot.integrity }, { merge: false });
    const documents = snapshot.documents || [];
    for (let offset = 0; offset < documents.length; offset += 300) {
      const batch = firestoreDb.batch();
      documents.slice(offset, offset + 300).forEach((item, index) => {
        const absolute = offset + index + 1;
        batch.set(root.collection("documents").doc(`d_${String(absolute).padStart(9, "0")}`), item);
      });
      await batch.commit();
    }
    // Keep a small, useful safety history rather than allowing safety copies to
    // become a second database with no retention policy.
    await pruneRestorePoints([meta.id, ...protectIds]);
  } else {
    fs.mkdirSync(LOCAL_RESTORE_DIR(), { recursive: true, mode: 0o700 });
    const file = path.join(LOCAL_RESTORE_DIR(), `${meta.id}.json`);
    fs.writeFileSync(file, JSON.stringify({ meta, snapshot }), { mode: 0o600 });
    await pruneRestorePoints([meta.id, ...protectIds]);
  }
  return meta;
}

async function listSystemRestorePoints(): Promise<SystemRestorePointSummary[]> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const snap = await firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).orderBy("createdAt", "desc").limit(8).get();
    return snap.docs.map(doc => doc.data() as SystemRestorePointSummary);
  }
  if (!fs.existsSync(LOCAL_RESTORE_DIR())) return [];
  const rows: SystemRestorePointSummary[] = [];
  for (const name of fs.readdirSync(LOCAL_RESTORE_DIR()).filter(name => name.endsWith(".json"))) {
    try { rows.push(JSON.parse(fs.readFileSync(path.join(LOCAL_RESTORE_DIR(), name), "utf8")).meta); } catch {}
  }
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
}

async function loadSystemRestorePoint(id: string, rootAdminId = 1): Promise<SystemBackupPayload> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const root = firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).doc(id);
    const metaDoc = await root.get();
    if (!metaDoc.exists) throw new Error("نقطة التراجع غير موجودة");
    const meta = metaDoc.data() as any;
    if (meta.exportJobId) {
      const file = await readSystemExportFile(String(meta.exportJobId), rootAdminId);
      const parsed = JSON.parse(gunzipSync(Buffer.concat(file.chunks)).toString("utf8"));
      return validateSystemBackupPayload(parsed, rootAdminId);
    }
    const docs = await root.collection("documents").get();
    const documents = docs.docs.sort((a, b) => a.id.localeCompare(b.id)).map(doc => doc.data() as SystemBackupDocument);
    const backup: SystemBackupPayload = {
      format: SYSTEM_BACKUP_FORMAT,
      backupId: id,
      createdAt: String(meta.createdAt || new Date().toISOString()),
      storage: "firestore",
      source: { app: "SCHEDULE", rootAdminId },
      summary: { documentCount: documents.length, collectionCounts: systemBackupCollectionCounts(documents) },
      integrity: meta.integrity || { algorithm: "sha256", sha256: systemBackupDigest({ storage: "firestore", documents }) },
      documents,
    };
    return validateSystemBackupPayload(backup, rootAdminId);
  }
  const file = path.join(LOCAL_RESTORE_DIR(), `${id}.json`);
  if (!fs.existsSync(file)) throw new Error("نقطة التراجع غير موجودة");
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  if (parsed.exportJobId || parsed.meta?.exportJobId) {
    const exportId = String(parsed.exportJobId || parsed.meta.exportJobId);
    const exported = await readSystemExportFile(exportId, rootAdminId);
    return validateSystemBackupPayload(JSON.parse(gunzipSync(Buffer.concat(exported.chunks)).toString("utf8")), rootAdminId);
  }
  return validateSystemBackupPayload(parsed.snapshot, rootAdminId);
}

async function markRestorePointConsumed(id: string) {
  const consumedAt = new Date().toISOString();
  if (firestoreDb && !demoSandboxContext.getStore()) {
    await firestoreDb.collection(SYSTEM_RESTORE_COLLECTION).doc(id).set({ consumedAt }, { merge: true });
    return;
  }
  const file = path.join(LOCAL_RESTORE_DIR(), `${id}.json`);
  if (!fs.existsSync(file)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    parsed.meta = { ...parsed.meta, consumedAt };
    fs.writeFileSync(file, JSON.stringify(parsed), { mode: 0o600 });
  } catch {}
}

async function replaceSystemFromBackup(input: SystemBackupPayload, rootAdminId = 1): Promise<SystemBackupPayload> {
  const backup = validateSystemBackupPayload(input, rootAdminId);
  if (firestoreDb && !demoSandboxContext.getStore()) {
    if (backup.storage !== "firestore") throw new Error("لا يمكن استيراد نسخة محلية إلى بيئة Firestore");
    const documents = backup.documents || [];
    const identityCollections = new Set(["users", "formSecurity", "formNames"]);
    const ordinary = documents.filter(item => !identityCollections.has(item.path.split("/")[0]) && !SYSTEM_EXPORT_EXCLUDED_COLLECTIONS.has(item.path.split("/")[0]));
    await clearPortableFirestoreData(identityCollections);
    await writeFirestoreDocuments(ordinary);

    const rootUserPath = `users/user_${rootAdminId}`;
    const importedUserPaths = new Set(documents.filter(item => item.path.startsWith("users/")).map(item => item.path));
    if (!importedUserPaths.has(rootUserPath)) throw new Error("مسار حساب الإدارة الرئيسي غير موجود في النسخة");
    await reconcileTopLevelCollection("users", documents.filter(item => item.path.startsWith("users/")), new Set([rootUserPath]));

    const rootPermissionPaths = new Set(documents.filter(item => item.path.startsWith("formSecurity/") && Number((item.data as any)?.SystemUserId) === rootAdminId).map(item => item.path));
    await reconcileTopLevelCollection("formSecurity", documents.filter(item => item.path.startsWith("formSecurity/")), rootPermissionPaths);
    await reconcileTopLevelCollection("formNames", documents.filter(item => item.path.startsWith("formNames/")));
  } else {
    if (backup.storage !== "local-json") throw new Error("لا يمكن استيراد نسخة Firestore إلى وضع البيانات المحلي");
    replaceCurrentDb(JSON.parse(JSON.stringify(backup.state || {})) as DBState);
    saveDatabase();
  }
  await refreshSystemCachesAfterMutation();
  return backup;
}

async function resetSystemKeepingRoot(rootAdminId: number): Promise<void> {
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const current = await collectSystemDocuments();
    const rootUserPath = `users/user_${rootAdminId}`;
    const rootUsers = current.filter(item => item.path === rootUserPath);
    if (!rootUsers.length) throw new Error("حساب الإدارة الرئيسي غير موجود");
    const formNames = current.filter(item => item.path.startsWith("formNames/"));
    const rootPermissions = current.filter(item => item.path.startsWith("formSecurity/") && Number((item.data as any)?.SystemUserId) === rootAdminId);
    const identityCollections = new Set(["users", "formSecurity", "formNames"]);
    await clearPortableFirestoreData(identityCollections);
    await reconcileTopLevelCollection("users", rootUsers, new Set([rootUserPath]));
    await reconcileTopLevelCollection("formSecurity", rootPermissions, new Set(rootPermissions.map(item => item.path)));
    await reconcileTopLevelCollection("formNames", formNames);
    const maxPermission = rootPermissions.reduce((max, item) => Math.max(max, Number((item.data as any)?.legacyId || 0)), 0);
    await firestoreDb.doc(FIRESTORE_COUNTER_DOC).set({ users: rootAdminId, formSecurity: maxPermission, userScopes: 0, terms: 0, colleges: 0, sections: 0, instructors: 0, courses: 0, schedules: 0 }, { merge: false });
  } else {
    const root = db.users.find(user => user.SystemUserId === rootAdminId);
    if (!root) throw new Error("حساب الإدارة الرئيسي غير موجود");
    const formNames = [...db.formNames];
    const formSecurity = db.formSecurity.filter(item => item.SystemUserId === rootAdminId);
    replaceCurrentDb({
      users: [root], formNames, formSecurity, collegeUserAssign: [], terms: [], colleges: [], sections: [], instructors: [], courses: [], schedules: [], rooms: [],
      auditLogs: [], scheduleVersions: [], scheduleDrafts: [], scheduleOpenDecisions: [], clientTelemetry: [], scheduleComments: [], instructorRequests: [], instructorRequestGenerations: {}, studyProposals: [], studentNeeds: [], schedulePublications: [], scheduleConstraints: [], degreeRules: [], visitingRosters: [], departmentDelegates: [], departmentRooms: [], scheduleDecisionMemories: [], campusMobilityProfiles: [], scheduleShareLinks: [], hallBarterRequests: [], scheduleWeekExceptions: []
    });
    saveDatabase();
  }
  await refreshSystemCachesAfterMutation();
}

const STUDENT_CASE_SECRET_DOC = "systemSecrets/student-case-identity-v1";
let studentCaseSecretCache = "";
/* ذاكرةُ الملف المحلي منفصلةٌ عن ذاكرة السرّ المشترك: طلبٌ من صندوق العرض يقرأ
   ملفاً محلياً، ولا يجوز أن يلتصق سرُّه بالذاكرة فتقرأه النسخة الحقيقية بعده. */
let localStudentCaseSecretCache = "";
/**
 * Stable key material for student-case fingerprints and field-level identity
 * encryption. Cloud Run can serve two consecutive requests from two different
 * instances, so a per-process random secret makes a case written by instance A
 * unreadable to instance B. The STORED secret (Firestore, or the 0600 local key
 * beside the private database) always wins; STUDENT_CASE_SECRET only seeds it
 * when nothing is stored yet, and is refused loudly if it differs. CALENDAR_SECRET
 * is never read here (see src/server/studentCaseSecret.ts).
 */
async function getOrCreateStudentCaseSecret(): Promise<string> {
  /* القاعدة في src/server/studentCaseSecret.ts: المحفوظ هو الحَكَم، و
     CALENDAR_SECRET لا يُقرأ هنا. */
  const configured = String(process.env.STUDENT_CASE_SECRET || "").trim();
  const generate = () => randomBytes(32).toString("hex");
  const warnConflict = (choice: StudentCaseSecretChoice) => {
    if (choice.conflict) console.error(`[student-case-secret] ${STUDENT_CASE_SECRET_CONFLICT_MESSAGE}`);
  };

  if (firestoreDb && !demoSandboxContext.getStore()) {
    if (studentCaseSecretCache) return studentCaseSecretCache;
    const ref = firestoreDb.doc(STUDENT_CASE_SECRET_DOC);
    const choice = await firestoreDb.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const picked = chooseStudentCaseSecret({ configured, stored: snap.data()?.secret, generate });
      if (picked.persist) {
        tx.set(ref, { secret: picked.secret, createdAt: new Date().toISOString(), purpose: "student-case-identity-v1", source: configured ? "env" : "generated" });
      }
      return picked;
    });
    warnConflict(choice);
    studentCaseSecretCache = choice.secret;
    return choice.secret;
  }

  if (localStudentCaseSecretCache) return localStudentCaseSecretCache;
  const file = path.join(DB_DIR, "student-case-identity.key");
  const readStored = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : "");
  let choice = chooseStudentCaseSecret({ configured, stored: readStored(), generate });
  if (choice.persist) {
    fs.mkdirSync(DB_DIR, { recursive: true, mode: 0o700 });
    try { fs.writeFileSync(file, `${choice.secret}\n`, { mode: 0o600, flag: "wx" }); }
    catch (error: any) {
      if (error?.code !== "EEXIST") throw error;
      /* سبقنا غيرُنا إلى الكتابة: ما كُتب هو الحَكَم. */
      choice = chooseStudentCaseSecret({ configured, stored: readStored(), generate });
    }
  }
  warnConflict(choice);
  localStudentCaseSecretCache = choice.secret;
  return localStudentCaseSecretCache;
}

/** الأحدث أولاً، ويحتمل ملاحظةً بلا تاريخ — من ترحيلٍ أو نسخةٍ احتياطية. */
const byNewestComment = (a: ScheduleComment, b: ScheduleComment) =>
  String(b.createdAt || "").localeCompare(String(a.createdAt || ""));

/**
 * ── الفهرس يُبنى، والعمل لا يقف ──────────────────────────────────────────
 *
 * الترتيب عند قاعدة البيانات يحتاج فهرساً مركّباً. وبين لحظة النشر ولحظة
 * اكتمال بناء الفهرس نافذةٌ تردّ فيها Firestore خطأً صريحاً — وفي تلك
 * النافذة يسقط صندوق الوارد وتسقط بوّابة الإرسال معه، أي تقف الدورة كلها،
 * لا الترتيبُ وحده.
 *
 * وثمنُ الاحتياط رخيص: تُعاد القراءة بلا ترتيب ويُرتَّب في الذاكرة. أبطأ،
 * وصحيح، ومؤقّت — يزول أثره من تلقاء نفسه ساعةَ يكتمل الفهرس.
 */
const readCommentsOrdered = async (
  build: (collection: FirebaseFirestore.CollectionReference) => FirebaseFirestore.Query,
  limit: number,
): Promise<ScheduleComment[]> => {
  const collection = firestoreDb!.collection("scheduleComments");
  try {
    const snap = await build(collection).orderBy("createdAt", "desc").limit(limit).get();
    return snap.docs.map(doc => doc.data() as ScheduleComment);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/FAILED_PRECONDITION|requires an index/i.test(message)) throw error;
    console.warn("[comments] الفهرس المركّب غير جاهز بعد؛ تُقرأ الملاحظات وتُرتَّب في الذاكرة.");
    const snap = await build(collection).limit(limit).get();
    return snap.docs.map(doc => doc.data() as ScheduleComment).sort(byNewestComment);
  }
};


/**
 * رقمُ الحالة من معرّف السجلّ.
 *
 * اشتقاقٌ واحدٌ يقرؤه كلُّ من يعرض الرقم — الطالبُ عند الإرسال، وصفحةُ حالته،
 * وكشفُ التسجيل. ولو اشتقّه كلٌّ بطريقته لاختلفوا يوماً، ولوقف الطالبُ أمام
 * الموظّف برقمٍ لا يجده في كشفه.
 */
export const caseRefOf = caseRefFromId;

/** رقمُ الحالة كما يُعرض: الثابتُ المحفوظ، أو المشتقُّ للسجلّات التي سبقته. */
export const caseRefFor = (need: { id: string; caseRef?: string }): string =>
  String(need.caseRef || caseRefOf(need.id));

/**
 * Every studentNeeds document where `field == value`, read page by page.
 *
 * The term read used to stop silently at 5000 documents — one busy term across
 * a college and the newest requests simply vanished from every sheet and count,
 * with nothing on screen to say so. Paging on the document id needs only the
 * automatic single-field index, so no composite index is involved.
 */
const STUDENT_NEEDS_PAGE = 1000;
const localRunLeases = new Map<number, { until: number; holder: string }>();
async function readStudentNeedsWhere(field: "AdTermId" | "AdCollegeId", value: number): Promise<StudentNeed[]> {
  if (!firestoreDb) return [];
  const out: StudentNeed[] = [];
  let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  for (;;) {
    let query: FirebaseFirestore.Query = firestoreDb.collection("studentNeeds")
      .where(field, "==", value).orderBy(FieldPath.documentId()).limit(STUDENT_NEEDS_PAGE);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    for (const doc of snap.docs) out.push(doc.data() as StudentNeed);
    if (snap.size < STUDENT_NEEDS_PAGE) break;
    last = snap.docs[snap.docs.length - 1];
  }
  return out;
}

/** اعتمادُ مسوّدةٍ رُفض: ليست قيد المراجعة، أو تغيّرت بعد أن رآها المعتمِد. */
export class RuleDraftConflict extends Error {
  constructor(message: string) { super(message); this.name = "RuleDraftConflict"; }
}

/** A course-state write refused by its guard, read inside the write itself. */
export class StudentCourseStateConflict extends Error {
  constructor(message: string) { super(message); this.name = "StudentCourseStateConflict"; }
}

/**
 * ── وثيقةُ الاعتماد كُتبت فوقها ─────────────────────────────────────────────
 *
 * كلُّ قرارٍ في الدورة يقرأ الوثيقة ثم يكتبها كاملة. والطابورُ في الذاكرة يحمي
 * خادماً واحداً، وCloud Run يشغّل أكثر من واحد: موظّفان يقبل أحدهما ويُرجع
 * الآخر في اللحظة نفسها على خادمين، فيكتب الثاني فوق الأول بلا أن يعرف أحد.
 *
 * فللوثيقة رقمُ مراجعة، والحفظُ يُرفض إن لم يكن الرقمُ المقروءُ هو الرقمَ
 * المحفوظ. والخاسر يُعاد مرّةً واحدة على ما صار، ثم يُقال له.
 */
export class ApprovalRevisionConflict extends Error {
  constructor(public current?: ScheduleApproval) {
    super("سبق قرارٌ آخر على هذا الجدول في اللحظة نفسها.");
    this.name = "ApprovalRevisionConflict";
  }
}

/** نوعُ طلب الطالب لمفتاح الدمج: كلُّ نوعٍ سجلٌّ مستقلّ في الفصل والقسم نفسيهما. */
export const studentNeedKind = (need: { requestType?: string; details?: string }): string =>
  need.requestType === "graduate" ? "graduate"
    : need.requestType === "course-conflict" ? "conflict"
      : /^من «مساري» بعد التسجيل/.test(String(need.details || "")) ? "after-registration"
        : "course";

const localApplyLeases = new Map<string, { until: number; holder: string }>();
const instructorRequestSavedListeners = new Set<(info: { id: string; kind: string; at: string }) => void>();
function announceInstructorRequestSaved(row: InstructorRequest) {
  const last = (row.timeline || [])[(row.timeline || []).length - 1];
  const info = { id: row.id, kind: String(last?.kind || "saved"), at: String(row.updatedAt || new Date().toISOString()) };
  for (const listener of instructorRequestSavedListeners) {
    try { listener(info); } catch { /* مستمعٌ معطوب لا يُفسد الحفظ */ }
  }
}

/** مجموعاتُ الميزات المسمّاة — لا تُكتب مجموعةٌ لم تُسمَّ هنا. */
export type FeatureCollection =
  /* سقفُ وحدات الطالب في «مساري»: الجامعيُّ وحده يُقرأ؛ وثائقُ الأقسام القديمة باقيةٌ لا تُقرأ ولا تُكتب. */
  | "universityStudentSettings" | "regulationExceptions" | "sectionStudentSettings" | "campusTravelPolicy" | "courseOfferingStates" | "courseInterest" | "advisorSeatLedgers" | "advisorSeatRequests" | "taPhases" | "linkModeLog" | "importNameFills" | "pushCooldowns" | "savedReports"
  /* الكراسي (docs/SEATS.md): سجلُّ كل حساب — شاغله وفريقه وتاريخه — وروابطُ أعضاء الفرق. */
  | "seatLedgers" | "seatMemberLinks"
  /* إعادةُ تعيين كلمة السر: أثرُ الكلمة المؤقتة ودخولُها الواحد، لا الكلمة (src/server/accountPassword.ts). */
  | "passwordResets"
  /* تأخيرُ محاولات الدخول الفاشلة (src/server/loginThrottle.ts): مفاتيحُ مجزَّأة بلا اسمٍ ولا عنوان. */
  | "loginThrottle"
  /* تسليمُ الجلسة من المتصفح إلى التطبيق الرسمي (src/server/appHandoff.ts): رمزٌ لمرةٍ واحدة ودقيقتين، بلا كلمة سر. */
  | "appHandoffs"
  /* «الدخول بالبصمة» (src/server/passkeys.ts): مفتاحٌ عامّ لكل جهاز `<userId>.<credentialId>` بلا أيّ سرّ، وتحدٍّ لمرةٍ واحدةٍ وخمس دقائق. */
  | "passkeys" | "passkeyChallenges" | "passkeyState"
  /* «حسابٌ واحد» (src/server/identityLinks.ts): هويةُ أبل أو قوقل المربوطة `<provider>.<sha256>` ← حساب، وحالةُ ربط الحساب `u<id>`،
     وتدفّقاتٌ لمرةٍ واحدةٍ وعشر دقائق. لا رمزَ من المزوّد ولا بريدَ كاملاً. */
  | "identityLinks" | "identityState" | "identityFlows"
  /* «نسيت كلمة السر؟» للموظفين (src/server/staffRecovery.ts): حارسٌ على بصمة الاسم، وتذكرةٌ لمرةٍ واحدة، وأثرٌ لمدير النظام. */
  | "staffRecovery"
  /* طلبُ حذف الحساب من التطبيق (src/server/accountDeletion.ts): وثيقةٌ لكل حساب `u<id>`، بلا كلمة سر. */
  | "accountDeletionRequests"
  /* طلبُ شعبة (src/utils/sectionRequests.ts): وثيقةٌ لكل طلب، معرّفُها يبدأ بفصله `${termId}:`. */
  | "sectionRequests"
  /* حارسُ الزملاء (src/server/scheduleHolds.ts): حجزٌ واحد لكل جالس يعيش دقيقتين. ومقياسُ إدخال
     المواعيد (src/server/appointmentMetrics.ts): وثيقةٌ لكل شهر «YYYY-MM»، أعدادٌ بلا أسماء. */
  | "scheduleHolds" | "appointmentMetrics"
  /* الدوام الشامل (src/server/core/universityDay.ts): وثيقةٌ واحدة للبرنامج كله. */
  | "universityDay"
  /* الطلب الفعلي (src/server/actualDemand.ts): تقرير التسجيل لكل فصل × عائلة قسم، وربطُ ما لم يُطابَق لكل عائلة. */
  | "actualDemandReports" | "actualDemandLinks"
  /* طلبُ التعديل للتسجيل (src/utils/registrarRequest.ts): وثيقةٌ لكل فحصٍ محفوظ، معرّفُها `${termId}:${collegeId}:${sectionId}:`. */
  | "registrarRequests"
  /* صفوفُ ملف التسجيل المقروءة لكل فحصٍ محفوظ (بالمعرّف نفسه): بها يُعاد حسابُ التقرير على الجدول الآن. */
  | "registrarRequestRows"
  /* سجلّ أرقام الشعب (src/utils/registrarNumbering.ts): أكبرُ رقمٍ استُعمل لكل مقرر، وثيقةٌ لكل `${termId}:${collegeId}:${sectionId}`. */
  | "sectionNumbers"
  /* بطاقةُ المحاضرة على شاشة القفل (src/server/liveLectureRoutes.ts): جهازٌ بمفتاحه وخطته، وبطاقتُه المعروضة، وسجلُّ ما فُتح له.
     لا اسمَ مقرر ولا أستاذ: رقمُ الصفّ ومعرّفُ قسمه فقط. */
  | "liveLectureDevices" | "liveLectureCards" | "liveLectureLedger"
  /* مفاتيحُ قراءة الودجت (src/server/scheduleWidget.ts): بصمةُ المفتاح وصاحبُه، بلا اسمٍ ولا جدول. */
  | "widgetKeys";
/** «👣 الأثر»: ما يُقرأ من كل سطر (لا مفاتيحُ القراءة نفسها)، وحدُّ السجلّ المحلّي والتجريبي. */
const ACTIVITY_TRAIL_FIELDS = ["id", "at", "term", "u", "tu", "m", "dk", "who", "seat", "role", "kind", "area", "target", "detail", "before", "after", "c", "s", "t", "row"];
const ACTIVITY_TRAIL_LOCAL_LIMIT = 5000;
/** معرّفُ وثيقة Firestore لا يحمل «/». */
const featureDocId = (id: string) => String(id || "").replace(/\//g, "_").slice(0, 300);

/* This process's name on the change beacon (beaconEcho.ts). Random per start,
   not per revision: two copies of one revision are still two writers. */
const BEACON_WRITER = `w${randomUUID().replace(/-/g, "").slice(0, 12)}`;
/* ما رأيناه آخر مرة من المنارة: كتابات الجداول وكتابات المراجع، الكل ونصيبُنا. */
let beaconSeen: { rows: BeaconCount; catalog: BeaconCount } | null = null;
async function checkCacheVersion(): Promise<boolean> {
  if (!firestoreDb) return false;
  const snapshot = await demoSandboxContext.exit(() => firestoreDb!.doc("_meta/schedulesChanged").get());
  const count = (total: string, mine: string): BeaconCount => ({
    serial: Number(snapshot.get(total) || 0), mine: Number(snapshot.get(`${mine}.${BEACON_WRITER}`) || 0),
  });
  const next = { rows: count("serial", "writers"), catalog: count("catalog", "catalogWriters") };
  if (beaconSeen && foreignWrites(beaconSeen.catalog, next.catalog) > 0) clearReferenceCacheQuietly();
  else if (beaconSeen && foreignWrites(beaconSeen.rows, next.rows) > 0) clearScheduleCacheQuietly();
  beaconSeen = next;
  return true;
}
let catalogMarkQueued = false;
/** أخبر النسخ الأخرى أن مرجعاً تغيّر (فصل، كلية، قسم، أستاذ، مقرر). */
function markCatalogChanged(): void {
  if (!firestoreDb || demoSandboxContext.getStore() || catalogMarkQueued) return;
  catalogMarkQueued = true;
  queueMicrotask(() => {
    catalogMarkQueued = false;
    void firestoreDb!.doc("_meta/schedulesChanged").set({
      catalog: FieldValue.increment(1),
      catalogWriters: { [BEACON_WRITER]: FieldValue.increment(1) },
    }, { merge: true }).catch(() => undefined);
  });
}

/* A writers map this long is mostly processes long gone; it is cleared, and
   the only cost is one needless refresh on whichever instances are alive. */
const BEACON_WRITERS_LIMIT = 64;

onReferenceInvalidated(markCatalogChanged);
setCacheVersionCheck(checkCacheVersion);

export const Repository = {
  getStudentCaseSecret: async (): Promise<string> => getOrCreateStudentCaseSecret(),
  /** السرّ المشترك بين نسخ الخادم، مقروءاً خارج صندوق العرض دائماً: مفتاحُ
   *  التقويم مادةٌ للخادم كله لا لجلسة عرضٍ بعينها. */
  getSharedServerSecret: async (): Promise<string> => demoSandboxContext.exit(() => getOrCreateStudentCaseSecret()),
  /** Lets the server drop any cached identity the moment accounts change. */
  onIdentityChanged: (listener: () => void) => { identityListeners.add(listener); },

  // Demo sandbox helpers. A demo request sees only its own in-memory clone.
  isDemoMode: (): boolean => runningMode === "demo",
  currentDemoSessionId: (): string => demoSandboxContext.getStore()?.sessionId || "",
  /** Runs `fn` as the real university, whichever sandbox the caller is in —
   *  for work a batch owes to everyone, like the change beacon after a window
   *  that a demo visitor happened to open. */
  outsideDemoSandbox: <T>(fn: () => T): T => demoSandboxContext.exit(fn),
  isDemoRequest: (): boolean => Boolean(demoSandboxContext.getStore()),
  createDemoSandbox: (sessionId: string, ttlMs: number): void => {
    sweepExpiredDemoSandboxes();
    demoSandboxes.set(sessionId, { state: createDemoSandboxState() as DBState, expiresAt: Date.now() + ttlMs });
  },
  /** صندوقُ «مساري» التجريبي: حالةٌ فارغةٌ تُملأ بما يمرَّر، لا نسخةٌ من بيانات حقيقية ولا من صندوق الصفات. */
  createShowcaseSandbox: (sessionId: string, ttlMs: number, seed: Partial<DBState>): void => {
    sweepExpiredDemoSandboxes();
    const empty = Object.fromEntries(Object.entries(baseDb).filter(([, value]) => Array.isArray(value)).map(([key]) => [key, []]));
    demoSandboxes.set(sessionId, { state: { ...empty, ...structuredClone(seed) } as DBState, expiresAt: Date.now() + ttlMs });
  },
  dropDemoSandbox: (sessionId: string): void => { demoSandboxes.delete(sessionId); },
  /** عددُ الصناديق في الذاكرة الآن (للاختبار والمراقبة). */
  demoSandboxCount: (): number => demoSandboxes.size,
  sweepExpiredDemoSandboxes: (now = Date.now()): number => sweepExpiredDemoSandboxes(now, true),
  resetDemoSandbox: (sessionId: string, ttlMs: number): boolean => {
    if (!sessionId.startsWith("demo_")) return false;
    demoSandboxes.set(sessionId, { state: createDemoSandboxState() as DBState, expiresAt: Date.now() + ttlMs });
    return true;
  },
  withDemoSandbox: async <T>(sessionId: string, fn: () => T | Promise<T>): Promise<T> => {
    const record = demoSandboxes.get(sessionId);
    if (!record || record.expiresAt <= Date.now()) {
      demoSandboxes.delete(sessionId);
      throw new Error("DEMO_SESSION_EXPIRED");
    }
    return await demoSandboxContext.run({ sessionId, state: record.state }, fn);
  },
  /** دليلُ الصندوق الحاضر — ولا شيء خارج الصندوق أبداً. */
  getDemoGuide: (): DemoGuide | undefined => demoSandboxContext.getStore() ? db.demoGuide : undefined,
  setDemoGuide: (guide: DemoGuide): void => { if (demoSandboxContext.getStore()) db.demoGuide = guide; },
  /** الصندوقُ الحيّ الذي يملك هذا الرمز التجريبي، أو "". */
  demoSandboxForLinkToken: (token: string): string => {
    if (!isDemoLinkToken(token)) return "";
    const now = Date.now();
    for (const [sessionId, record] of demoSandboxes) {
      if (record.expiresAt <= now) continue;
      if ((record.state.scheduleShareLinks || []).some(link => link.id === token)) return sessionId;
      /* رابطُ عضو فريق الكرسي (docs/SEATS.md) يُنشأ داخل الصندوق كذلك. */
      const seatLinks = ((record.state.featureDocs || {}) as Record<string, Record<string, unknown>>).seatMemberLinks || {};
      if (Object.prototype.hasOwnProperty.call(seatLinks, token)) return sessionId;
    }
    return "";
  },
  runDemoSandbox: (sessionId: string, fn: () => void): boolean => {
    const record = demoSandboxes.get(sessionId);
    if (!record || record.expiresAt <= Date.now()) { demoSandboxes.delete(sessionId); return false; }
    demoSandboxContext.run({ sessionId, state: record.state }, fn);
    return true;
  },

  // Password helpers
  simpleHash,
  hashPassword,
  verifyPassword,
  encryptPasswordForVault,

  // Sessions: Firestore-backed in production so login survives multi-instance/server restarts.
  createSession: async (sessionId: string, userId: number, ttlMs: number, extra: { memberId?: string; initialPassMark?: string } = {}): Promise<void> => {
    const now = Date.now();
    const session: StoredSession = { sessionId, userId, createdAt: now, expiresAt: now + ttlMs, ...(extra.memberId ? { memberId: extra.memberId } : {}), ...(extra.initialPassMark ? { initialPassMark: extra.initialPassMark } : {}) };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      // `expiresAt` stays a number because the code compares it as one. The
      // Timestamp twin exists purely so Firestore's own TTL policy can sweep
      // abandoned sessions away — previously a closed browser left a document
      // that lived for the life of the deployment.
      await firestoreDb.collection("sessions").doc(sessionId).set({
        ...session,
        expiresAtTtl: Timestamp.fromMillis(session.expiresAt),
      });
      return;
    }
    demoSessions.set(sessionId, session);
  },

  getSession: async (sessionId: string): Promise<StoredSession | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("sessions").doc(sessionId);
      const snapshot = await ref.get();
      if (!snapshot.exists) return undefined;
      const session = snapshot.data() as StoredSession;
      if (session.expiresAt <= Date.now()) {
        await ref.delete();
        return undefined;
      }
      return session;
    }
    const session = demoSessions.get(sessionId);
    if (!session) return undefined;
    if (session.expiresAt <= Date.now()) {
      demoSessions.delete(sessionId);
      demoSandboxes.delete(sessionId);
      return undefined;
    }
    return session;
  },

  refreshSession: async (sessionId: string, ttlMs: number): Promise<void> => {
    const expiresAt = Date.now() + ttlMs;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("sessions").doc(sessionId);
      await ref.set({ expiresAt, expiresAtTtl: Timestamp.fromMillis(expiresAt) }, { merge: true });
      return;
    }
    const session = demoSessions.get(sessionId);
    if (session) demoSessions.set(sessionId, { ...session, expiresAt });
    const sandbox = demoSandboxes.get(sessionId);
    if (sandbox) demoSandboxes.set(sessionId, { ...sandbox, expiresAt });
  },

  deleteSession: async (sessionId: string): Promise<void> => {
    announceIdentityChange();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("sessions").doc(sessionId).delete();
      return;
    }
    demoSessions.delete(sessionId);
    demoSandboxes.delete(sessionId);
  },

  /**
   * يُخرج كلَّ جلسةٍ مفتوحة على حساب — أو جلساتِ عضوٍ واحدٍ من فريقه — دفعةً واحدة.
   * التسليمُ وإنهاءُ العضوية يعنيان أن الجهاز الذي كان مفتوحاً لا يكمل، لا أن ينتظر خمس عشرة دقيقة.
   * و`memberId = null`: جلساتُ الحساب نفسه وحدها (رئيس الفريق)، وتبقى جلساتُ الأعضاء بروابطهم.
   */
  /** من يريد أن يعرف بإنهاء الجلسات (مفاتيحُ الودجت تسقط معها). `memberId` كما في deleteSessionsForUser. */
  onSessionsEnded: (listener: SessionsEndedListener): void => { sessionsEndedListeners.push(listener); },

  deleteSessionsForUser: async (userId: number, memberId?: string | null): Promise<number> => {
    const matches = (session: StoredSession) => Number(session.userId) === Number(userId)
      && (memberId === undefined || (memberId === null ? !session.memberId : session.memberId === memberId));
    let removed = 0;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("sessions").where("userId", "==", Number(userId)).get();
      for (const doc of snap.docs) {
        if (!matches(doc.data() as StoredSession)) continue;
        await doc.ref.delete();
        removed += 1;
      }
    } else {
      const current = demoSandboxContext.getStore()?.sessionId;
      for (const [id, session] of demoSessions) {
        /* في البيئة التجريبية جلسةُ الزائر هي صندوقُه: لا تُحذف من تحته، فيبقى يجرّب. */
        if (id === current || !matches(session)) continue;
        demoSessions.delete(id);
        removed += 1;
      }
    }
    announceIdentityChange();
    await sessionsEnded(userId, memberId);
    return removed;
  },

  /** بعد تغيير كلمة السر: تُغلق جلساتُ الحساب بكلمته إلا الحاضرة؛ وجلساتُ الأعضاء بروابطهم تبقى. */
  deleteOtherSessionsForUser: async (userId: number, keepSessionId: string | undefined): Promise<number> => {
    let removed = 0;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("sessions").where("userId", "==", Number(userId)).get();
      for (const doc of snap.docs) {
        if (doc.id === keepSessionId || (doc.data() as StoredSession).memberId) continue;
        await doc.ref.delete();
        removed += 1;
      }
    }
    announceIdentityChange();
    await sessionsEnded(userId, null);
    return removed;
  },

  /** يبلّغ ذاكرةَ الهويات أن شيئاً فيها تغيّر (شاغلُ كرسي، فريقُه، نائبُه)، فتُقرأ من جديد. */
  notifyIdentityChanged: (): Promise<void> => announceIdentityChange(),
  /** رقمُ الجيل الحالي لذاكرة الهويات (يُقرأ قبل قراءة الهوية ويُقارن قبل حفظها). */
  identityGeneration: (): number => identityGeneration,
  /** العدّاد المشترك بين النسخ (‎null‎ في التجريبي والمحلي)، وتغييرٌ جاء من نسخةٍ أخرى. */
  readSharedIdentityGeneration: (): Promise<number | null> => readSharedIdentityGeneration(),
  noteForeignIdentityChange: (): void => noteForeignIdentityChange(),

  // Audit log: additive operational history. It is intentionally separate from legacy tables.
  createAuditLog: async (entry: Omit<AuditLogEntry, "id" | "timestamp">): Promise<AuditLogEntry> => {
    const row: AuditLogEntry = { ...entry, id: randomUUID(), timestamp: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("auditLogs").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift(row);
    if (db.auditLogs.length > 2000) db.auditLogs.length = 2000;
    saveDatabase();
    return row;
  },

  /**
   * السجلُّ صفحةً صفحة: الأحدث أولاً، والمؤشّرُ (`before` طابعُ آخر سطرٍ قُرئ و`beforeId` رقمُه) يفصل
   * بين أسطرٍ تشاركت الطابعَ نفسه عند حدّ الصفحة — فلا يسقط منها شيء من الصفحات التالية ولا من تصديرها.
   * الترتيبُ بالطابع ثم بالرقم تنازلياً في Firestore وفي الملف المحلي، و`from`/`to` نطاقُ تاريخ.
   */
  getAuditLogs: async (limit = 250, range: { before?: string; beforeId?: string; from?: string; to?: string } = {}): Promise<AuditLogEntry[]> => {
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 250));
    const iso = (value?: string) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : "");
    const before = iso(range.before), from = iso(range.from), to = iso(range.to);
    const beforeId = String(range.beforeId || "");
    if (firestoreDb && !demoSandboxContext.getStore()) {
      let query: FirebaseFirestore.Query = firestoreDb.collection("auditLogs");
      if (from) query = query.where("timestamp", ">=", from);
      if (to) query = query.where("timestamp", "<=", to);
      if (before && !beforeId) query = query.where("timestamp", "<", before);
      query = query.orderBy("timestamp", "desc").orderBy(FieldPath.documentId(), "desc");
      if (before && beforeId) query = query.startAfter(before, beforeId);
      const snap = await query.limit(safeLimit).get();
      return snap.docs.map(doc => doc.data() as AuditLogEntry);
    }
    const older = (row: AuditLogEntry) => {
      const stamp = String(row.timestamp);
      return stamp < before || (Boolean(beforeId) && stamp === before && String(row.id) < beforeId);
    };
    return [...(db.auditLogs || [])]
      .filter(row => (!from || String(row.timestamp) >= from) && (!to || String(row.timestamp) <= to) && (!before || older(row)))
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)) || (String(b.id) < String(a.id) ? -1 : String(b.id) > String(a.id) ? 1 : 0))
      .slice(0, safeLimit);
  },

  /* ── «👣 الأثر» (src/utils/activityTrail.ts) ─────────────────────────────────
   * إضافةٌ فقط: لا تعديلَ ولا حذفَ لسطرٍ كُتب — لا هنا ولا في أي مسار. والقراءةُ سؤالٌ مفهرسٌ
   * لكل مفتاح (فريقٌ في فصل، شخصٌ في فصل، الفصلُ كله لمدير النظام)، مرتّبٌ بـ`at` ومحدود،
   * بحقولٍ مسمّاة (`select`)، ثم يُجمع ويُرتّب في الذاكرة. */
  appendActivityTrail: async (entry: ActivityTrailEntry): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("activityTrail").doc(entry.id).set(entry);
      return;
    }
    if (!Array.isArray(db.activityTrail)) db.activityTrail = [];
    db.activityTrail.unshift(entry);
    if (db.activityTrail.length > ACTIVITY_TRAIL_LOCAL_LIMIT) db.activityTrail.length = ACTIVITY_TRAIL_LOCAL_LIMIT;
    saveDatabase();
  },

  listActivityTrail: async (keys: Array<{ field: "team" | "person" | "term"; value: string | number }>, perKey: number): Promise<ActivityTrailEntry[]> => {
    const limit = Math.max(1, Math.min(200, Math.round(Number(perKey) || 40)));
    const wanted = keys.slice(0, 120);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const fire = firestoreDb;
      const ask = (key: { field: string; value: string | number }) => {
        if (key.field === "team") return fire.collection("activityTrail").where("team", "==", String(key.value)).orderBy("at", "desc").limit(limit).select(...ACTIVITY_TRAIL_FIELDS).get();
        if (key.field === "person") return fire.collection("activityTrail").where("person", "==", String(key.value)).orderBy("at", "desc").limit(limit).select(...ACTIVITY_TRAIL_FIELDS).get();
        return fire.collection("activityTrail").where("term", "==", Number(key.value)).orderBy("at", "desc").limit(limit).select(...ACTIVITY_TRAIL_FIELDS).get();
      };
      const snaps = await Promise.all(wanted.map(ask));
      const byId = new Map<string, ActivityTrailEntry>();
      for (const snap of snaps) for (const doc of snap.docs) byId.set(doc.id, doc.data() as ActivityTrailEntry);
      return [...byId.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    }
    const rows = db.activityTrail || [];
    const byId = new Map<string, ActivityTrailEntry>();
    for (const key of wanted) {
      rows.filter(row => key.field === "term" ? Number(row.term) === Number(key.value) : String((row as any)[key.field]) === String(key.value))
        .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit)
        .forEach(row => byId.set(row.id, row));
    }
    return [...byId.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  },

  /** آخرُ حركةٍ على موعدٍ واحد: بصمةُ «آخر تعديل» على الجدول. */
  latestActivityTrailForRow: async (rowId: number): Promise<ActivityTrailEntry | null> => {
    const id = Number(rowId);
    if (!Number.isFinite(id) || id <= 0) return null;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("activityTrail").where("row", "==", id).orderBy("at", "desc").limit(1).select(...ACTIVITY_TRAIL_FIELDS).get();
      return snap.empty ? null : (snap.docs[0].data() as ActivityTrailEntry);
    }
    return (db.activityTrail || []).filter(row => Number(row.row) === id).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null;
  },

  // Users
  getUsers: async (): Promise<SystemUser[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snapshot = await firestoreDb.collection("users").orderBy("SystemUserId", "asc").get();
      return snapshot.docs.map(doc => doc.data() as SystemUser);
    }
    return db.users;
  },

  getUserById: async (id: number): Promise<SystemUser | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("users").doc(`user_${id}`).get();
      return doc.exists ? (doc.data() as SystemUser) : undefined;
    }
    return db.users.find(u => u.SystemUserId === id);
  },

  getUserByLogin: async (login: string): Promise<SystemUser | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      // Find exact matches first
      const snap = await firestoreDb.collection("users").where("SystemUserLogin", "==", login).get();
      if (!snap.empty) {
        return snap.docs[0].data() as SystemUser;
      }
      // Case-insensitive check fallback
      const allSnap = await firestoreDb.collection("users").get();
      return allSnap.docs
        .map(d => d.data() as SystemUser)
        .find(u => u.SystemUserLogin.toLowerCase() === login.toLowerCase());
    }
    return db.users.find(u => u.SystemUserLogin.toLowerCase() === login.toLowerCase());
  },

  createUser: async (user: Omit<SystemUser, "SystemUserId">): Promise<SystemUser> => afterIdentityWrite(async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("users");
      const newUser = { ...user, IsDeleted: user.IsDeleted ?? false, SystemUserId: nextId };
      await firestoreDb.collection("users").doc(`user_${nextId}`).set(newUser);
      return newUser;
    }
    const nextId = db.users.length > 0 ? Math.max(...db.users.map(u => u.SystemUserId)) + 1 : 1;
    const newUser = { ...user, IsDeleted: user.IsDeleted ?? false, SystemUserId: nextId };
    db.users.push(newUser);
    saveDatabase();
    return newUser;
  }),

  updateUser: async (id: number, fields: Partial<SystemUser>): Promise<SystemUser> => afterIdentityWrite(async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("users").doc(`user_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("المستخدم غير موجود");
      const updated = { ...(doc.data() as SystemUser), ...fields };
      await docRef.set(updated);
      return updated;
    }
    const idx = db.users.findIndex(u => u.SystemUserId === id);
    if (idx === -1) throw new Error("المستخدم غير موجود");
    db.users[idx] = { ...db.users[idx], ...fields };
    saveDatabase();
    return db.users[idx];
  }),

  /**
   * إعادةُ التعيين تكتب الكلمة وسجلَّها معاً في معاملةٍ واحدة: لو كُتبا منفصلين لاقترنت في إعادتين
   * متزامنتين كلمةُ إحداهما بسجلّ الأخرى، فتسقط عنها قاعدةُ الدخول الواحد.
   */
  applyPasswordReset: async (id: number, fields: Partial<SystemUser>, record: { userId: number }, recordId: string): Promise<void> => afterIdentityWrite(async () => {
    const key = featureDocId(recordId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const userRef = firestoreDb.collection("users").doc(`user_${id}`);
      const recordRef = firestoreDb.collection("passwordResets").doc(key);
      await firestoreDb.runTransaction(async tx => {
        const doc = await tx.get(userRef);
        if (!doc.exists) throw new Error("المستخدم غير موجود");
        tx.set(userRef, { ...(doc.data() as SystemUser), ...fields });
        tx.set(recordRef, record as any, { merge: false });
      });
      return;
    }
    const idx = db.users.findIndex(u => u.SystemUserId === id);
    if (idx === -1) throw new Error("المستخدم غير موجود");
    db.users[idx] = { ...db.users[idx], ...fields };
    const all = db.featureDocs || {};
    db.featureDocs = { ...all, passwordResets: { ...(all.passwordResets || {}), [key]: record } };
    saveDatabase();
  }),

  /**
   * A deleted account takes its keys with it.
   *
   * Legacy SQL had no cascade from FormSecurity or AdCollegeUserAssign to
   * SystemUser, and the real database still carries the orphan rows that proves
   * it. Reproducing that faithfully turned out to be dangerous rather than
   * merely untidy: `createUser` numbers a new account `max(id) + 1`, so
   * deleting the newest user and creating another hands the new person the old
   * one's permissions and the old one's departments — silently, on their first
   * login, with nothing on any screen to suggest it.
   *
   * The grants are therefore removed in the same operation as the account, and
   * the identity caches are told once at the end so no instance keeps serving
   * the departed session. Rows belonging to accounts deleted before today are
   * untouched: this closes the door, it does not rewrite history.
   */
  deleteUser: async (id: number): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const [permissions, scopes] = await Promise.all([
        firestoreDb.collection("formSecurity").where("SystemUserId", "==", id).get(),
        firestoreDb.collection("userScopes").where("SystemUserId", "==", id).get(),
      ]);
      const batch = firestoreDb.batch();
      permissions.docs.forEach(doc => batch.delete(doc.ref));
      scopes.docs.forEach(doc => batch.delete(doc.ref));
      batch.delete(firestoreDb.collection("users").doc(`user_${id}`));
      await batch.commit();
      await announceIdentityChange();
      return;
    }
    db.users = db.users.filter(u => u.SystemUserId !== id);
    db.formSecurity = db.formSecurity.filter(row => row.SystemUserId !== id);
    db.collegeUserAssign = db.collegeUserAssign.filter(row => row.SystemUserId !== id);
    saveDatabase();
    announceIdentityChange();
  },

  // FormSecurity
  getFormSecurity: async (): Promise<FormSecurity[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("formSecurity").get();
      return snap.docs.map(doc => doc.data() as FormSecurity).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
    }
    return [...db.formSecurity].sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
  },

  getSecurityByUser: async (userId: number): Promise<FormSecurity[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("formSecurity").where("SystemUserId", "==", userId).get();
      return snap.docs.map(doc => doc.data() as FormSecurity).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
    }
    return db.formSecurity.filter(fs => fs.SystemUserId === userId).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
  },

  createSecurity: async (userId: number, formId: number): Promise<FormSecurity> => afterIdentityWrite(async () => {
    invalidateReference(REFERENCE_KEYS.formNames);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const legacyId = await reserveFirestoreIds("formSecurity");
      const row: FormSecurity = { legacyId, SystemUserId: userId, FormNameId: formId };
      await firestoreDb.collection("formSecurity").doc(`permission_${legacyId}`).set(row);
      return row;
    }
    const legacyId = maxId(db.formSecurity, row => row.legacyId ?? 0) + 1;
    const row: FormSecurity = { legacyId, SystemUserId: userId, FormNameId: formId };
    db.formSecurity.push(row); saveDatabase(); return row;
  }),

  updateSecurity: async (legacyId: number, userId: number, formId: number): Promise<FormSecurity> => afterIdentityWrite(async () => {
    invalidateReference(REFERENCE_KEYS.formNames);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("formSecurity").doc(`permission_${legacyId}`);
      const snap = await ref.get(); if (!snap.exists) throw new Error("الصلاحية غير موجودة");
      const row: FormSecurity = { legacyId, SystemUserId: userId, FormNameId: formId };
      await ref.set(row); return row;
    }
    const idx = db.formSecurity.findIndex(row => row.legacyId === legacyId);
    if (idx < 0) throw new Error("الصلاحية غير موجودة");
    db.formSecurity[idx] = { legacyId, SystemUserId: userId, FormNameId: formId };
    saveDatabase(); return db.formSecurity[idx];
  }),

  deleteSecurity: async (legacyId: number): Promise<void> => afterIdentityWrite(async () => {
    invalidateReference(REFERENCE_KEYS.formNames);
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("formSecurity").doc(`permission_${legacyId}`).delete(); return; }
    db.formSecurity = db.formSecurity.filter(row => row.legacyId !== legacyId); saveDatabase();
  }),

  // يستبدل مجموعةَ صلاحيات الحساب في كتابةٍ واحدة: يبقى ما بقي بمعرّفه، ويُحذف ما لم يُختر
  // (ومعه الصفوفُ بلا legacyId والمكرّرة)، ويأخذ الجديدُ معرّفاً جديداً. لا حالةَ نصفية عند الفشل.
  saveSecurityByUser: async (userId: number, formIds: number[]): Promise<{ added: number[]; removed: number[] }> => afterIdentityWrite(async () => {
    invalidateReference(REFERENCE_KEYS.formNames);
    const wanted = new Set(formIds.map(Number).filter(id => Number.isInteger(id) && id > 0));
    const plan = <T extends { row: FormSecurity }>(items: T[]) => {
      const kept = new Set<number>(), drop: T[] = [];
      for (const item of items) {
        if (wanted.has(item.row.FormNameId) && !kept.has(item.row.FormNameId)) kept.add(item.row.FormNameId);
        else drop.push(item);
      }
      const add = [...wanted].filter(id => !kept.has(id));
      const removed = [...new Set(drop.map(item => item.row.FormNameId).filter(id => !wanted.has(id)))];
      return { drop, add, removed };
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("formSecurity").where("SystemUserId", "==", userId).get();
      const items = snap.docs.map(doc => ({ ref: doc.ref, row: doc.data() as FormSecurity }))
        .sort((a, b) => (a.row.legacyId ?? Number.MAX_SAFE_INTEGER) - (b.row.legacyId ?? Number.MAX_SAFE_INTEGER));
      const { drop, add, removed } = plan(items);
      if (!drop.length && !add.length) return { added: [], removed: [] };
      const first = add.length ? await reserveFirestoreIds("formSecurity", add.length) : 0;
      const batch = firestoreDb.batch();
      for (const item of drop) batch.delete(item.ref);
      add.forEach((formId, i) => {
        const legacyId = first + i;
        batch.set(firestoreDb!.collection("formSecurity").doc(`permission_${legacyId}`), { legacyId, SystemUserId: userId, FormNameId: formId } as FormSecurity);
      });
      await batch.commit();
      return { added: add, removed };
    }
    const items = db.formSecurity.filter(row => row.SystemUserId === userId).map(row => ({ row }))
      .sort((a, b) => (a.row.legacyId ?? Number.MAX_SAFE_INTEGER) - (b.row.legacyId ?? Number.MAX_SAFE_INTEGER));
    const { drop, add, removed } = plan(items);
    if (!drop.length && !add.length) return { added: [], removed: [] };
    const dropped = new Set(drop.map(item => item.row));
    let next = maxId(db.formSecurity, row => row.legacyId ?? 0);
    db.formSecurity = [...db.formSecurity.filter(row => !dropped.has(row)), ...add.map(formId => ({ legacyId: ++next, SystemUserId: userId, FormNameId: formId }))];
    saveDatabase();
    return { added: add, removed };
  }),

  // FormNames
  getFormNames: async (): Promise<FormName[]> => scopedCachedReference(REFERENCE_KEYS.formNames, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("formNames").orderBy("FormNameId", "asc").get();
      return snap.docs.map(doc => doc.data() as FormName);
    }
    return db.formNames;
  }),

  // AdCollegeUserAssign
  getCollegeUserAssigns: async (): Promise<AdCollegeUserAssign[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("userScopes").get();
      return snap.docs.map(doc => doc.data() as AdCollegeUserAssign).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
    }
    return [...db.collegeUserAssign].sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
  },

  getUserAssigns: async (userId: number): Promise<AdCollegeUserAssign[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("userScopes").where("SystemUserId", "==", userId).get();
      return snap.docs.map(doc => doc.data() as AdCollegeUserAssign).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
    }
    return db.collegeUserAssign.filter(c => c.SystemUserId === userId).sort((a,b)=>(a.legacyId ?? 0)-(b.legacyId ?? 0));
  },

  createUserAssign: async (userId:number, collegeId:number, sectionId:number): Promise<AdCollegeUserAssign> => afterIdentityWrite(async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const legacyId = await reserveFirestoreIds("userScopes");
      const row: AdCollegeUserAssign = { legacyId, SystemUserId:userId, AdCollegeId:collegeId, AdSectionId:sectionId };
      await firestoreDb.collection("userScopes").doc(`scope_${legacyId}`).set(row); return row;
    }
    const legacyId = maxId(db.collegeUserAssign, row => row.legacyId ?? 0) + 1;
    const row: AdCollegeUserAssign = { legacyId, SystemUserId:userId, AdCollegeId:collegeId, AdSectionId:sectionId };
    db.collegeUserAssign.push(row); saveDatabase(); return row;
  }),

  updateUserAssign: async (legacyId:number, userId:number, collegeId:number, sectionId:number): Promise<AdCollegeUserAssign> => afterIdentityWrite(async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref=firestoreDb.collection("userScopes").doc(`scope_${legacyId}`); const snap=await ref.get();
      if(!snap.exists) throw new Error("صلاحية الكلية والقسم العلمي غير موجودة");
      const row:AdCollegeUserAssign={legacyId,SystemUserId:userId,AdCollegeId:collegeId,AdSectionId:sectionId}; await ref.set(row); return row;
    }
    const idx=db.collegeUserAssign.findIndex(row=>row.legacyId===legacyId); if(idx<0) throw new Error("صلاحية الكلية والقسم العلمي غير موجودة");
    db.collegeUserAssign[idx]={legacyId,SystemUserId:userId,AdCollegeId:collegeId,AdSectionId:sectionId}; saveDatabase(); return db.collegeUserAssign[idx];
  }),

  deleteUserAssign: async (legacyId:number): Promise<void> => afterIdentityWrite(async () => {
    if (firestoreDb && !demoSandboxContext.getStore()){await firestoreDb.collection("userScopes").doc(`scope_${legacyId}`).delete();return;}
    db.collegeUserAssign=db.collegeUserAssign.filter(row=>row.legacyId!==legacyId); saveDatabase();
  }),

  saveUserAssigns: async (userId: number, assigns: { AdCollegeId: number; AdSectionId: number }[]): Promise<void> => afterIdentityWrite(async () => {
    const existing = await Repository.getUserAssigns(userId);
    const targetCounts = new Map<string, number>();
    for (const a of assigns) { const k=`${a.AdCollegeId}:${a.AdSectionId}`; targetCounts.set(k,(targetCounts.get(k)||0)+1); }
    const used = new Map<string, number>();
    for (const row of existing) {
      const k=`${row.AdCollegeId}:${row.AdSectionId}`; const n=(used.get(k)||0)+1; used.set(k,n);
      if(n>(targetCounts.get(k)||0) && row.legacyId!=null) await Repository.deleteUserAssign(row.legacyId);
    }
    const existingCounts = new Map<string, number>();
    for (const row of existing) { const k=`${row.AdCollegeId}:${row.AdSectionId}`; existingCounts.set(k,(existingCounts.get(k)||0)+1); }
    for (const a of assigns) {
      const k=`${a.AdCollegeId}:${a.AdSectionId}`; const remaining=existingCounts.get(k)||0;
      if(remaining>0) existingCounts.set(k,remaining-1); else await Repository.createUserAssign(userId,a.AdCollegeId,a.AdSectionId);
    }
  }),

  // Terms
  getTerms: async (): Promise<AdTerm[]> => scopedCachedReference(REFERENCE_KEYS.terms, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("terms").orderBy("AdTermId", "asc").get();
      return snap.docs.map(doc => doc.data() as AdTerm);
    }
    return db.terms;
  }),

  getTermById: async (id: number): Promise<AdTerm | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("terms").doc(`term_${id}`).get();
      return doc.exists ? (doc.data() as AdTerm) : undefined;
    }
    return db.terms.find(t => t.AdTermId === id);
  },

  /* `dates` is optional so every existing name-only caller stays valid, and so
     a term created without a calendar is still a term. Undefined fields are
     stripped rather than written: Firestore rejects an explicit undefined. */
  createTerm: async (name: string, dates?: { start?: string; weeks?: number; closed?: boolean }): Promise<AdTerm> => {
    invalidateReference(REFERENCE_KEYS.terms);
    const calendar = termCalendarFields(dates);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("terms");
      const newTerm = { AdTermId: nextId, AdTermName: name, ...calendar };
      await firestoreDb.collection("terms").doc(`term_${nextId}`).set(newTerm);
      return newTerm;
    }
    const nextId = db.terms.length > 0 ? Math.max(...db.terms.map(t => t.AdTermId)) + 1 : 1;
    const newTerm = { AdTermId: nextId, AdTermName: name, ...calendar };
    db.terms.push(newTerm);
    saveDatabase();
    return newTerm;
  },

  /**
   * إنشاءُ فصلٍ بالاسم إن لم يوجد — للمهمة التلقائية (src/server/autoTerms.ts).
   * في Firestore يُحجز الاسم أولاً بوثيقة ‎create()‎ (تفشل إن سبقت نسخةٌ أخرى)،
   * فلا يولد فصلان بالاسم نفسه من نسختين تقلعان معاً. يعيد null إن وُجد.
   */
  createTermIfAbsent: async (name: string, dates: { start: string; weeks: number }): Promise<AdTerm | null> => {
    const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, "");
    /* الاسمُ وحده لا يكفي: «الفصل الدراسي الثاني 2026/2027» المُدخل يدوياً هو
       الفصلُ نفسه. فيُطابَق الموسمُ والسنتان أيضاً (termChronology). */
    const hasYears = (v: unknown) => /\d{4}\s*\/\s*\d{4}/.test(String(v ?? ""));
    const rank = termChronology({ AdTermName: name });
    const exists = (await Repository.getTerms()).some(term => norm(term.AdTermName) === norm(name)
      || (hasYears(term.AdTermName) && hasYears(name) && termChronology(term) === rank));
    if (exists) return null;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const claim = firestoreDb.collection("autoTermClaims").doc(createHash("sha256").update(norm(name)).digest("hex").slice(0, 32));
      try {
        await claim.create({ name, at: new Date().toISOString() });
      } catch {
        return null;
      }
      /* إن فشل الإنشاء بعد الحجز يُفكّ الحجز، وإلا بقي الفصل محجوزاً لا يُنشأ أبداً. */
      try { return await Repository.createTerm(name, dates); }
      catch (error) { await claim.delete().catch(() => undefined); throw error; }
    }
    return Repository.createTerm(name, dates);
  },

  /**
   * موعد تسليم الجداول للفصل.
   *
   * دالّةٌ مستقلّة لحقلٍ واحد، لأن من يضعه — رئيس التسجيل — لا يعدّل اسم
   * الفصل ولا تقويمه، وإجبارُه على تمرير الاسم ليغيّر تاريخاً كان سيجعل نسيانَ
   * تمريره إعادةَ تسميةٍ لا يقصدها أحد. وتاريخٌ فارغ يرفع الموعد بدل أن يكتب
   * قيمةً مستحيلة: رفعُ القيد قرارٌ واردٌ كوضعه.
   */
  setTermSubmissionDeadline: async (id: number, deadline: string | undefined): Promise<AdTerm> => {
    invalidateReference(REFERENCE_KEYS.terms);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("terms").doc(`term_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("الفصل الدراسي غير موجود");
      const updated = { ...(doc.data() as AdTerm) };
      if (deadline) updated.AdTermSubmissionDeadline = deadline;
      else delete updated.AdTermSubmissionDeadline;
      await docRef.set(updated);
      return updated;
    }
    const index = db.terms.findIndex(row => row.AdTermId === id);
    if (index === -1) throw new Error("الفصل الدراسي غير موجود");
    if (deadline) db.terms[index].AdTermSubmissionDeadline = deadline;
    else delete db.terms[index].AdTermSubmissionDeadline;
    saveDatabase();
    return db.terms[index];
  },

  /**
   * تواريخ رحلة الطلبة للفصل (الرغبات، الجولات، الإغلاق).
   *
   * دالّةٌ مستقلّة لحقلٍ واحد لنفس سبب موعد التسليم: من يضعها رئيسُ التسجيل لا
   * محرّرُ الفصل. وقيمةٌ فارغة ترفعها بدل أن تكتب كائناً فارغاً.
   */
  setTermStudentPhases: async (id: number, phases: TermStudentPhases | undefined): Promise<AdTerm> => {
    invalidateReference(REFERENCE_KEYS.terms);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("terms").doc(`term_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("الفصل الدراسي غير موجود");
      const updated = { ...(doc.data() as AdTerm) };
      if (phases) updated.AdTermStudentPhases = phases;
      else delete updated.AdTermStudentPhases;
      await docRef.set(updated);
      return updated;
    }
    const index = db.terms.findIndex(row => row.AdTermId === id);
    if (index === -1) throw new Error("الفصل الدراسي غير موجود");
    if (phases) db.terms[index].AdTermStudentPhases = phases;
    else delete db.terms[index].AdTermStudentPhases;
    saveDatabase();
    return db.terms[index];
  },

  updateTerm: async (id: number, name: string, dates?: { start?: string; weeks?: number; closed?: boolean }): Promise<AdTerm> => {
    invalidateReference(REFERENCE_KEYS.terms);
    const calendar = termCalendarFields(dates);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("terms").doc(`term_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("الفصل الدراسي غير موجود");
      /**
       * ── ما لا تعرفه هذه الدالّة تحفظه ولا تمحوه ─────────────────────────
       *
       * الكتابة هنا استبدالٌ كامل للوثيقة، لا دمج. وكانت الوثيقة لا تحمل غير
       * الاسم والتقويم، فلم يكن للاستبدال ضحية. أمّا الآن فعليها موعد تسليم
       * الجداول — وتصحيحُ حرفٍ في اسم الفصل كان سيمحوه بصمت، فيسقط القيد عن
       * كل الأقسام ولا يظهر ذلك في أي شاشة.
       *
       * فما لا يذكره هذا النداء صراحةً يُنقل كما هو.
       */
      const previous = doc.data() as AdTerm;
      const updated: AdTerm = { ...previous, AdTermId: id, AdTermName: name, ...calendar };
      if (previous.AdTermClosed === true && calendar.AdTermClosed === false) updated.AdTermReopenedAt = new Date().toISOString();
      if (!calendar.AdTermStart) delete updated.AdTermStart;
      if (!calendar.AdTermWeeks) delete updated.AdTermWeeks;
      await docRef.set(updated);
      return updated;
    }
    const idx = db.terms.findIndex(t => t.AdTermId === id);
    if (idx === -1) throw new Error("الفصل الدراسي غير موجود");
    db.terms[idx].AdTermName = name;
    if (db.terms[idx].AdTermClosed === true && calendar.AdTermClosed === false) db.terms[idx].AdTermReopenedAt = new Date().toISOString();
    Object.assign(db.terms[idx], calendar);
    if (!calendar.AdTermStart) delete db.terms[idx].AdTermStart;
    if (!calendar.AdTermWeeks) delete db.terms[idx].AdTermWeeks;
    saveDatabase();
    return db.terms[idx];
  },

  deleteTerm: async (id: number): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.terms);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("terms").doc(`term_${id}`).get();
      await archiveBeforeDelete("terms", `term_${id}`);
      await firestoreDb.collection("terms").doc(`term_${id}`).delete();
      /* حجزُ الاسم في autoTermClaims يُفكّ مع الفصل (createTermIfAbsent): فلا يتصرّف الحذف هنا
         غير تصرّفه في ملف البيانات — الفصلُ الواجب وجوده يُعاد إنشاؤه، وغيرُه لا يُمسّ. */
      const name = doc.exists ? String((doc.data() as AdTerm).AdTermName || "") : "";
      if (name) await firestoreDb.collection("autoTermClaims").doc(createHash("sha256").update(name.replace(/\s+/g, "")).digest("hex").slice(0, 32)).delete().catch(() => undefined);
      return;
    }
    db.terms = db.terms.filter(t => t.AdTermId !== id);
    saveDatabase();
  },

  // Colleges
  getColleges: async (): Promise<AdCollege[]> => scopedCachedReference(REFERENCE_KEYS.colleges, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("colleges").orderBy("AdCollegeId", "asc").get();
      return snap.docs.map(doc => doc.data() as AdCollege);
    }
    return db.colleges;
  }),

  getCollegeById: async (id: number): Promise<AdCollege | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("colleges").doc(`college_${id}`).get();
      return doc.exists ? (doc.data() as AdCollege) : undefined;
    }
    return db.colleges.find(c => c.AdCollegeId === id);
  },

  createCollege: async (code: string, name: string): Promise<AdCollege> => {
    invalidateReference(REFERENCE_KEYS.colleges);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("colleges");
      const newColl = { AdCollegeId: nextId, AdCollegeCode: code, AdCollegeName: name };
      await firestoreDb.collection("colleges").doc(`college_${nextId}`).set(newColl);
      return newColl;
    }
    const nextId = db.colleges.length > 0 ? Math.max(...db.colleges.map(c => c.AdCollegeId)) + 1 : 1;
    const newColl = { AdCollegeId: nextId, AdCollegeCode: code, AdCollegeName: name };
    db.colleges.push(newColl);
    saveDatabase();
    return newColl;
  },

  updateCollege: async (id: number, code: string, name: string): Promise<AdCollege> => {
    invalidateReference(REFERENCE_KEYS.colleges);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("colleges").doc(`college_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("الكلية غير موجودة");
      const updated = { AdCollegeId: id, AdCollegeCode: code, AdCollegeName: name };
      await docRef.set(updated);
      return updated;
    }
    const idx = db.colleges.findIndex(c => c.AdCollegeId === id);
    if (idx === -1) throw new Error("الكلية غير موجودة");
    db.colleges[idx].AdCollegeCode = code;
    db.colleges[idx].AdCollegeName = name;
    saveDatabase();
    return db.colleges[idx];
  },

  deleteCollege: async (id: number): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.colleges);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await archiveBeforeDelete("colleges", `college_${id}`);
      await firestoreDb.collection("colleges").doc(`college_${id}`).delete();
      return;
    }
    db.colleges = db.colleges.filter(c => c.AdCollegeId !== id);
    saveDatabase();
  },

  // Sections
  getSections: async (): Promise<AdSection[]> => scopedCachedReference(REFERENCE_KEYS.sections, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("sections").get();
      return inIdOrder(snap.docs.map(doc => doc.data() as AdSection), "AdSectionId");
    }
    return db.sections;
  }),

  getSectionById: async (id: number): Promise<AdSection | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("sections").doc(`section_${id}`).get();
      return doc.exists ? (doc.data() as AdSection) : undefined;
    }
    return db.sections.find(s => s.AdSectionId === id);
  },

  getSectionsByCollege: async (collegeId: number): Promise<AdSection[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("sections").where("AdCollegeId", "==", collegeId).get();
      return snap.docs.map(doc => doc.data() as AdSection);
    }
    return db.sections.filter(s => s.AdCollegeId === collegeId);
  },

  createSection: async (collegeId: number, code: string, name: string): Promise<AdSection> => {
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("sections");
      const newSec = { AdSectionId: nextId, AdCollegeId: collegeId, AdSectionCode: code, AdSectionName: name };
      await firestoreDb.collection("sections").doc(`section_${nextId}`).set(newSec);
      invalidateScheduleRelationCache();
      return newSec;
    }
    const nextId = db.sections.length > 0 ? Math.max(...db.sections.map(s => s.AdSectionId)) + 1 : 1;
    const newSec = { AdSectionId: nextId, AdCollegeId: collegeId, AdSectionCode: code, AdSectionName: name };
    db.sections.push(newSec);
    saveDatabase();
    return newSec;
  },

  /**
   * قسمٌ من ترويسة ملف: طلبان متزامنان للرمز نفسه في الكلية لا يُنشئان قسمين. يُحجز
   * الرمز في المعاملة التي تكتب القسم، كما يُحجز رمز المقرر، ويُعاد القسم القائم.
   */
  createSectionOnce: async (collegeId: number, code: string, name: string): Promise<{ section: AdSection; created: boolean }> => {
    name = normalizeArabicText(name);
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* قسم أقدم من الحجز لا سند له: يُعرف بالقراءة، والحجز يحسم ما بعدها. */
      const legacy = (await Repository.getSectionsByCollege(collegeId)).find(s => String(s.AdSectionCode) === code);
      if (legacy) return { section: legacy, created: false };
      const nextId = await reserveFirestoreIds("sections");
      const newSec = { AdSectionId: nextId, AdCollegeId: collegeId, AdSectionCode: code, AdSectionName: name };
      const claimRef = firestoreDb.collection("sectionCodeClaims").doc(`${collegeId}_${encodeURIComponent(code)}`);
      const sectionRef = firestoreDb.collection("sections").doc(`section_${nextId}`);
      const result = await firestoreDb.runTransaction(async transaction => {
        const claim = await transaction.get(claimRef);
        const ownerId = Number(claim.data()?.AdSectionId || 0);
        const owner = ownerId ? await transaction.get(firestoreDb!.collection("sections").doc(`section_${ownerId}`)) : null;
        const ownerData = owner?.exists ? owner.data() as AdSection : null;
        if (ownerData && Number(ownerData.AdCollegeId) === collegeId && ownerData.AdSectionCode === code) return { section: ownerData, created: false };
        transaction.set(claimRef, { AdCollegeId: collegeId, AdSectionCode: code, AdSectionId: nextId });
        transaction.set(sectionRef, newSec);
        return { section: newSec, created: true };
      });
      invalidateScheduleRelationCache();
      return result;
    }
    const existing = db.sections.find(s => s.AdCollegeId === collegeId && s.AdSectionCode === code);
    if (existing) return { section: existing, created: false };
    return { section: await Repository.createSection(collegeId, code, name), created: true };
  },

  updateSection: async (id: number, collegeId: number, code: string, name: string): Promise<AdSection> => {
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("sections").doc(`section_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("القسم غير موجود");
      const updated = { ...doc.data(), AdSectionId: id, AdCollegeId: collegeId, AdSectionCode: code, AdSectionName: name } as AdSection;
      await docRef.set(updated);
      invalidateScheduleRelationCache();
      await markRegistrationRunsStale();
      return updated;
    }
    const idx = db.sections.findIndex(s => s.AdSectionId === id);
    if (idx === -1) throw new Error("القسم غير موجود");
    db.sections[idx] = { ...db.sections[idx], AdSectionId: id, AdCollegeId: collegeId, AdSectionCode: code, AdSectionName: name };
    saveDatabase();
    return db.sections[idx];
  },

  setSectionScheduleDayWindow: async (id: number, startTime: string, endTime: string): Promise<AdSection> => {
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("sections").doc(`section_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("القسم غير موجود");
      const updated = { ...doc.data(), scheduleDayStartTime: startTime, scheduleDayEndTime: endTime } as AdSection;
      await docRef.set(updated);
      invalidateScheduleRelationCache();
      return updated;
    }
    const section = db.sections.find(row => Number(row.AdSectionId) === Number(id));
    if (!section) throw new Error("القسم غير موجود");
    section.scheduleDayStartTime = startTime;
    section.scheduleDayEndTime = endTime;
    saveDatabase();
    return section;
  },

  /**
   * دوامُ عدة أقسام في كتابةٍ واحدة: كلُّها أو لا شيء. كان كلُّ قسمٍ يُكتب وحده بالتوازي، فتعثّرُ واحدٍ
   * يترك الكلية نصفها على الدوام الجديد ونصفها على القديم والشاشةُ تقول «تعذّر».
   */
  setSectionScheduleDayWindows: async (ids: number[], startTime: string, endTime: string): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const refs = ids.map(id => firestoreDb!.collection("sections").doc(`section_${id}`));
      await firestoreDb.runTransaction(async tx => {
        const docs = await Promise.all(refs.map(ref => tx.get(ref)));
        if (docs.some(doc => !doc.exists)) throw new Error("القسم غير موجود");
        docs.forEach((doc, index) => tx.set(refs[index], { ...doc.data(), scheduleDayStartTime: startTime, scheduleDayEndTime: endTime }));
      });
      invalidateScheduleRelationCache();
      return;
    }
    const rows = ids.map(id => db.sections.find(row => Number(row.AdSectionId) === Number(id)));
    if (rows.some(row => !row)) throw new Error("القسم غير موجود");
    for (const section of rows) { section!.scheduleDayStartTime = startTime; section!.scheduleDayEndTime = endTime; }
    saveDatabase();
  },

  deleteSection: async (id: number): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.sections);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await archiveBeforeDelete("sections", `section_${id}`);
      await firestoreDb.collection("sections").doc(`section_${id}`).delete();
      invalidateScheduleRelationCache();
      return;
    }
    db.sections = db.sections.filter(s => s.AdSectionId !== id);
    saveDatabase();
  },

  // Instructors
  /** `loadTermId`: الفصلُ الذي يُحسب فيه النصاب الفعّال (انتهاءُ الاستثناء)؛ بلا فصلٍ = الفصل الجاري. */
  getInstructors: async (loadTermId = 0): Promise<AdInstructor[]> => withManagedLoad(await scopedCachedReference(REFERENCE_KEYS.instructors, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructors").orderBy("AdInstructorId", "asc").get();
      return sortByName(snap.docs.map(doc => doc.data() as AdInstructor), person => person.AdInstructorName);
    }
    return sortByName(db.instructors, person => person.AdInstructorName);
  }), loadTermId),

  /**
   * Resolve only the people referenced by the open department/term.
   *
   * In Firestore this deliberately reads the small set of instructor documents
   * by id.  It must not hydrate the university-wide register merely to display
   * the people teaching in one department.
   */
  getInstructorsByScheduleScope: async (filters: { collegeId?: number; sectionId?: number; termId?: number }): Promise<AdInstructor[]> => {
    const sectionId = Number(filters.sectionId || 0);
    const firestoreLive = Boolean(firestoreDb && !demoSandboxContext.getStore());
    if (firestoreLive && sectionId && !Number(filters.collegeId || 0) && !Number(filters.termId || 0)) {
      const allTimeIds = await scopedCachedSchedules(
        `${INSTRUCTOR_IDS_PREFIX}${sectionId}`,
        () => firestoreDepartmentInstructorIdsAllTime(sectionId),
      );
      return withManagedLoad(await firestoreInstructorsByIds(allTimeIds), Number(filters.termId || 0));
    }
    const rows = await Repository.getSchedulesByScope(filters);
    const ids = [...new Set(rows.map(row => Number(row.AdInstructorId)).filter(Boolean))];
    if (!ids.length) return [];
    if (firestoreLive) return withManagedLoad(await firestoreInstructorsByIds(ids), Number(filters.termId || 0));
    const wanted = new Set(ids);
    return withManagedLoad(sortByName(db.instructors.filter(person => wanted.has(Number(person.AdInstructorId))), person => person.AdInstructorName), Number(filters.termId || 0));
  },

  getInstructorsByScope: async (sectionId: number, termId = 0): Promise<AdInstructor[]> =>
    Repository.getInstructorsByScheduleScope({ sectionId, termId }),

  /** النصابُ الفعّال لقائمةٍ جُمعت من غير هنا (روستر المنتدبين…) في فصلٍ بعينه. */
  withLoadForTerm: async <T extends AdInstructor>(people: T[], loadTermId: number): Promise<T[]> => withManagedLoad(people, loadTermId),

  getInstructorById: async (id: number, loadTermId = 0): Promise<AdInstructor | undefined> => {
    let person: AdInstructor | undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("instructors").doc(`instructor_${id}`).get();
      person = doc.exists ? (doc.data() as AdInstructor) : undefined;
    } else person = db.instructors.find(i => i.AdInstructorId === id);
    return person ? (await withManagedLoad([person], loadTermId))[0] : undefined;
  },

  getInstructorByCivil: async (civil: string): Promise<AdInstructor | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructors").where("AdInstructorCivil", "==", civil).get();
      return snap.empty ? undefined : (snap.docs[0].data() as AdInstructor);
    }
    return db.instructors.find(i => i.AdInstructorCivil === civil);
  },

  createInstructor: async (civil: string, name: string, mobile: string, category?: "ta" | null): Promise<AdInstructor> => {
    invalidateReference(REFERENCE_KEYS.instructors);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("instructors");
      const newIns: AdInstructor = { AdInstructorId: nextId, AdInstructorCivil: civil, AdInstructorName: name, AdInstructorMobile: mobile, ...(category === "ta" ? { AdInstructorCategory: "ta" as const } : {}) };
      await firestoreDb.collection("instructors").doc(`instructor_${nextId}`).set(newIns);
      return newIns;
    }
    const nextId = db.instructors.length > 0 ? Math.max(...db.instructors.map(i => i.AdInstructorId)) + 1 : 1;
    const newIns: AdInstructor = { AdInstructorId: nextId, AdInstructorCivil: civil, AdInstructorName: name, AdInstructorMobile: mobile, ...(category === "ta" ? { AdInstructorCategory: "ta" as const } : {}) };
    db.instructors.push(newIns);
    saveDatabase();
    return newIns;
  },

  updateInstructor: async (id: number, civil: string, name: string, mobile: string, status?: "retired" | "sabbatical" | null, load?: number | null, category?: "ta" | null): Promise<AdInstructor> => {
    invalidateReference(REFERENCE_KEYS.instructors);
    // Only a real status is stored; anything else clears the field so the record
    // stays clean and an active teacher carries no status at all (Note 2).
    const statusField = status === "retired" || status === "sabbatical" ? { AdInstructorStatus: status } : {};
    /* والنصابُ كذلك: رقمٌ موجبٌ يُحفظ، وأيُّ شيءٍ آخر يمحوه — فأستاذٌ رُفع
       نصابُه يعود بلا نصاب، لا بنصابٍ صفر. والفرقُ ليس شكلياً: الصفرُ قيدٌ
       يمنع كلَّ شيء، والغيابُ قيدٌ صامت. */
    const loadValue = Math.round(Number(load));
    const loadField = Number.isFinite(loadValue) && loadValue > 0 ? { AdInstructorLoad: loadValue } : {};
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("instructors").doc(`instructor_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("الأستاذ غير موجود");
      const previous = doc.data() as AdInstructor;
      const nextCategory = category === undefined ? previous.AdInstructorCategory : category;
      const updated: AdInstructor = { AdInstructorId: id, AdInstructorCivil: civil, AdInstructorName: name, AdInstructorMobile: mobile, ...statusField, ...loadField, ...(nextCategory === "ta" ? { AdInstructorCategory: "ta" as const } : {}) };
      await docRef.set(updated);
      return updated;
    }
    const idx = db.instructors.findIndex(i => i.AdInstructorId === id);
    if (idx === -1) throw new Error("الأستاذ غير موجود");
    const nextCategory = category === undefined ? db.instructors[idx].AdInstructorCategory : category;
    db.instructors[idx] = { AdInstructorId: id, AdInstructorCivil: civil, AdInstructorName: name, AdInstructorMobile: mobile, ...statusField, ...loadField, ...(nextCategory === "ta" ? { AdInstructorCategory: "ta" as const } : {}) };
    saveDatabase();
    return db.instructors[idx];
  },

  deleteInstructor: async (id: number): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.instructors);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await archiveBeforeDelete("instructors", `instructor_${id}`);
      await firestoreDb.collection("instructors").doc(`instructor_${id}`).delete();
      return;
    }
    db.instructors = db.instructors.filter(i => i.AdInstructorId !== id);
    saveDatabase();
  },

  // Courses
  /** يشغّل `work` والمقررُ مقروءٌ فيه بعلامة «نظري + عملي» — قراءةً لا كتابة. */
  withLabCourse: <T>(courseId: number, work: () => Promise<T>): Promise<T> => assumedLabCourse.run(Number(courseId), work),

  /**
   * علامةُ «نظري + عملي» كما اختارها القسمُ من «موعد»: تُحفظ مع أول شعبةٍ له، وتُمحى بالتراجع عنها. `CourseLabFromSection`
   * يقول إنها من القسم لا من بيانات المقرر؛ ومن يحفظ المقررَ من بياناته تصير العلامةُ له (updateCourse لا يحمل هذا الحقل).
   */
  setCourseLabMark: async (id: number, on: boolean): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("courses").doc(`course_${id}`).update(on
        ? { CourseSpecialNature: true, CourseLabFromSection: true }
        : { CourseSpecialNature: FieldValue.delete(), CourseLabFromSection: FieldValue.delete() });
    } else {
      db.courses = db.courses.map(course => {
        if (Number(course.AdCourseId) !== id) return course;
        const { CourseSpecialNature: _mark, CourseLabFromSection: _from, ...plain } = course;
        return on ? { ...plain, CourseSpecialNature: true, CourseLabFromSection: true } : plain;
      });
      saveDatabase();
    }
    invalidateReference(REFERENCE_KEYS.courses);
    invalidateScheduleRelationCache();
    readMemo.getStore()?.delete(`course:${id}`);
    await markRegistrationRunsStale();
  },

  getCourses: async (): Promise<AdCourse[]> => {
    const lab = assumedLabCourse.getStore(), list = await Repository.getCoursesStored();
    return lab ? list.map(course => withAssumedLab(course, lab)) : list;
  },

  getCoursesStored: async (): Promise<AdCourse[]> => scopedCachedReference(REFERENCE_KEYS.courses, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const [courseSnap, sectionSnap] = await Promise.all([
        firestoreDb.collection("courses").get(),
        firestoreDb.collection("sections").get()
      ]);
      return sortByName(hydrateCourses(
        inIdOrder(courseSnap.docs.map(doc => doc.data() as AdCourse), "AdCourseId"),
        sectionSnap.docs.map(doc => doc.data() as AdSection)
      ), course => course.CourseName);
    }
    return sortByName(hydrateCourses(db.courses, db.sections), course => course.CourseName);
  }),

  getCourseById: async (id: number): Promise<AdCourse | undefined> => {
    const lab = assumedLabCourse.getStore(), course = await Repository.getCourseByIdStored(id);
    return lab && course ? withAssumedLab(course, lab) : course;
  },

  getCourseByIdStored: async (id: number): Promise<AdCourse | undefined> => {
    const memo = readMemo.getStore();
    if (!memo) return Repository.getCourseByIdUncached(id);
    const key = `course:${id}`;
    if (!memo.has(key)) memo.set(key, Repository.getCourseByIdUncached(id));
    return memo.get(key) as Promise<AdCourse | undefined>;
  },

  getCourseByIdUncached: async (id: number): Promise<AdCourse | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("courses").doc(`course_${id}`).get();
      if (!doc.exists) return undefined;
      const course = doc.data() as AdCourse;
      const sectionDoc = await firestoreDb.collection("sections").doc(`section_${course.AdSectionId}`).get();
      return hydrateCourses([course], sectionDoc.exists ? [sectionDoc.data() as AdSection] : [])[0];
    }
    const course = db.courses.find(c => c.AdCourseId === id);
    return course ? hydrateCourses([course], db.sections)[0] : undefined;
  },

  getCoursesBySection: async (sectionId: number): Promise<AdCourse[]> => scopedCachedReference(`courses:${sectionId}`, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* بعض السجلات القديمة خزّنت رقم القسم كنص، بينما السجلات الجديدة
         تخزّنه كرقم. Firestore يفرّق بين 12 و"12" في الاستعلام؛ لذلك كان
         يظهر مقرر واحد جديد وتختفي بقية مقررات القسم القديمة. نقرأ الشكلين
         ثم نوحّدهما بالمعرّف، كي تتطابق قائمة الإضافة مع كتالوج القسم كله. */
      const [numericSnap, textSnap, sectionDoc] = await Promise.all([
        firestoreDb.collection("courses").where("AdSectionId", "==", sectionId).get(),
        firestoreDb.collection("courses").where("AdSectionId", "==", String(sectionId)).get(),
        firestoreDb.collection("sections").doc(`section_${sectionId}`).get()
      ]);
      const courses = new Map<number, AdCourse>();
      [...numericSnap.docs, ...textSnap.docs].forEach(doc => {
        const course = doc.data() as AdCourse;
        if (Number(course.AdSectionId) === Number(sectionId)) courses.set(Number(course.AdCourseId), course);
      });
      return sortByName(hydrateCourses(
        [...courses.values()],
        sectionDoc.exists ? [sectionDoc.data() as AdSection] : []
      ), course => course.CourseName);
    }
    return sortByName(hydrateCourses(db.courses.filter(c => Number(c.AdSectionId) === Number(sectionId)), db.sections), course => course.CourseName);
  }),

  createCourse: async (
    collegeId: number,
    sectionId: number,
    code: string,
    name: string,
    credit: number,
    hours: number,
    maxStudent: number,
    /** false: كتالوجٌ فحسب — لا يُربط بالصحيفة الفعالة (التطبيق المرجعي يربط ما يشاء صراحةً). */
    attachToActive = true,
    courseRoomType = "",
    courseTeachingMode?: AdCourse["CourseTeachingMode"] | null,
    courseCompanionRoomType = "",
    courseSpecialNature = false
  ): Promise<AdCourse> => {
    /* اسمٌ منسوخٌ من PDF يُحفظ حروفاً عادية لا «أشكال عرض» — لكل طريق كتابة. */
    name = normalizeArabicText(name);
    invalidateReference(REFERENCE_KEYS.courses);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("courses");
      const newCourse: AdCourse = {
        AdCourseId: nextId,
        AdCollegeId: collegeId,
        AdSectionId: sectionId,
        CourseCode: code,
        CourseName: name,
        CourseCredit: credit,
        CourseHours: hours,
        MaxStudent: maxStudent,
        ...(courseRoomType.trim() ? { CourseRoomType: courseRoomType.trim() } : {}),
        ...(courseTeachingMode ? { CourseTeachingMode: courseTeachingMode } : {}),
        ...(courseCompanionRoomType ? { CourseCompanionRoomType: courseCompanionRoomType } : {}),
        ...(courseSpecialNature ? { CourseSpecialNature: true } : {})
      };
      /* The course code is unique within its department, and that uniqueness is
         claimed in the same transaction that writes the record. Two identical
         submissions therefore cannot both land: the second one finds the claim
         and is refused. (A reserved id may go unused when that happens — ids are
         a counter, not a sequence anyone reads.) */
      const claimRef = firestoreDb.collection("courseCodeClaims").doc(courseCodeClaimId(sectionId, code));
      const courseRef = firestoreDb.collection("courses").doc(`course_${nextId}`);
      await firestoreDb.runTransaction(async transaction => {
        const claim = await transaction.get(claimRef);
        if (claim.exists) {
          /* A claim only blocks while the course it names still holds that code.
             Deleting a course, or editing its code away, leaves the old claim
             behind; re-using that code afterwards is legitimate and must not be
             refused. So the claim is verified against the record before it is
             believed, and a stale one is simply taken over. This keeps the
             delete and update paths free of claim bookkeeping. */
          const ownerId = Number(claim.data()?.AdCourseId || 0);
          const owner = ownerId ? await transaction.get(firestoreDb!.collection("courses").doc(`course_${ownerId}`)) : null;
          const ownerData = owner?.exists ? owner.data() as AdCourse : null;
          const stillOwned = Boolean(ownerData && ownerData.CourseCode === code && Number(ownerData.AdSectionId) === sectionId);
          if (stillOwned) throw new DuplicateResourceError("تم تسجيل رمز المقرر الدراسي هذا من قبل");
        }
        transaction.set(claimRef, { AdSectionId: sectionId, CourseCode: code, AdCourseId: nextId });
        transaction.set(courseRef, newCourse);
      });
      invalidateScheduleRelationCache();
      if (attachToActive) await Repository.attachCourseToActiveCurriculum(newCourse);
      await markRegistrationRunsStale();
      return newCourse;
    }
    if (db.courses.some(course => course.AdSectionId === sectionId && course.CourseCode === code)) {
      throw new DuplicateResourceError("تم تسجيل رمز المقرر الدراسي هذا من قبل");
    }
    const nextId = db.courses.length > 0 ? Math.max(...db.courses.map(c => c.AdCourseId)) + 1 : 1;
    const newCourse = {
      AdCourseId: nextId,
      AdCollegeId: collegeId,
      AdSectionId: sectionId,
      CourseCode: code,
      CourseName: name,
      CourseCredit: credit,
      CourseHours: hours,
      MaxStudent: maxStudent,
      ...(courseRoomType.trim() ? { CourseRoomType: courseRoomType.trim() } : {}),
      ...(courseTeachingMode ? { CourseTeachingMode: courseTeachingMode } : {}),
        ...(courseCompanionRoomType ? { CourseCompanionRoomType: courseCompanionRoomType } : {}),
        ...(courseSpecialNature ? { CourseSpecialNature: true } : {})
    };
    db.courses.push(newCourse);
    saveDatabase();
    if (attachToActive) await Repository.attachCourseToActiveCurriculum(newCourse);
    await markRegistrationRunsStale();
    return newCourse;
  },

  updateCourse: async (
    id: number,
    collegeId: number,
    sectionId: number,
    code: string,
    name: string,
    credit: number,
    hours: number,
    maxStudent: number,
    courseRoomType?: string,
    courseTeachingMode?: AdCourse["CourseTeachingMode"],
    courseCompanionRoomType?: string,
    /** undefined يُبقي ما هو قائم: المسارات التي لا تعرف هذا الحقل (الصحائف، المطابقة) لا تمحوه. */
    courseSpecialNature?: boolean
  ): Promise<AdCourse> => {
    /* اسمٌ منسوخٌ من PDF يُحفظ حروفاً عادية لا «أشكال عرض» — لكل طريق كتابة. */
    name = normalizeArabicText(name);
    invalidateReference(REFERENCE_KEYS.courses);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("courses").doc(`course_${id}`);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("المقرر غير موجود");
      const updated: AdCourse = {
        AdCourseId: id,
        AdCollegeId: collegeId,
        AdSectionId: sectionId,
        CourseCode: code,
        CourseName: name,
        CourseCredit: credit,
        CourseHours: hours,
        MaxStudent: maxStudent,
        ...((courseRoomType===undefined?String(doc.data()?.CourseRoomType||""):courseRoomType).trim() ? { CourseRoomType: (courseRoomType===undefined?String(doc.data()?.CourseRoomType||""):courseRoomType).trim() } : {}),
        ...((courseTeachingMode===undefined?doc.data()?.CourseTeachingMode:courseTeachingMode) ? { CourseTeachingMode: courseTeachingMode===undefined?doc.data()?.CourseTeachingMode:courseTeachingMode } : {}),
        CourseCompanionRoomType: courseCompanionRoomType === undefined ? String(doc.data()?.CourseCompanionRoomType || "") : courseCompanionRoomType,
        ...((courseSpecialNature === undefined ? Boolean(doc.data()?.CourseSpecialNature) : courseSpecialNature) ? { CourseSpecialNature: true } : {})
      };
      await docRef.set(updated);
      invalidateScheduleRelationCache();
      await markRegistrationRunsStale();
      return updated;
    }
    const idx = db.courses.findIndex(c => c.AdCourseId === id);
    if (idx === -1) throw new Error("المقرر غير موجود");
    const previousRoomType=String(db.courses[idx].CourseRoomType||"");
    db.courses[idx] = {
      AdCourseId: id,
      AdCollegeId: collegeId,
      AdSectionId: sectionId,
      CourseCode: code,
      CourseName: name,
      CourseCredit: credit,
      CourseHours: hours,
      MaxStudent: maxStudent,
      ...((courseRoomType===undefined?previousRoomType:courseRoomType).trim() ? { CourseRoomType: (courseRoomType===undefined?previousRoomType:courseRoomType).trim() } : {}),
      ...((courseTeachingMode===undefined?db.courses[idx].CourseTeachingMode:courseTeachingMode) ? { CourseTeachingMode: courseTeachingMode===undefined?db.courses[idx].CourseTeachingMode:courseTeachingMode } : {}),
      CourseCompanionRoomType: courseCompanionRoomType === undefined ? String(db.courses[idx].CourseCompanionRoomType || "") : courseCompanionRoomType,
      ...((courseSpecialNature === undefined ? Boolean(db.courses[idx].CourseSpecialNature) : courseSpecialNature) ? { CourseSpecialNature: true } : {})
    };
    saveDatabase();
    await markRegistrationRunsStale();
    return db.courses[idx];
  },

  deleteCourse: async (id: number): Promise<void> => {
    invalidateReference(REFERENCE_KEYS.courses);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await archiveBeforeDelete("courses", `course_${id}`);
      await firestoreDb.collection("courses").doc(`course_${id}`).delete();
      invalidateScheduleRelationCache();
      await markRegistrationRunsStale();
      return;
    }
    db.courses = db.courses.filter(c => c.AdCourseId !== id);
    saveDatabase();
    await markRegistrationRunsStale();
  },

  /**
   * ── دمجُ مقررٍ كُتب بإملاءين (G5) — كلُّه أو لا شيء ─────────────────────────
   * يُعاد ربطُ كل مواعيد المكرّر (كل الفصول) وروابط صحائفه بالمقرر الباقي، ويأخذ الباقي
   * الاسمَ الذي اختاره المسؤول، ويُؤرشف المكرّر ثم يُحذف — في معاملة واحدة (أو حفظٍ واحد في التجربة).
   * لا يُستدعى إلا بعد معاينةٍ وتأكيد، والتحقق من الاستعمال (طلبة/قواعد) قبله في المسار.
   */
  mergeCourses: async (keeperId: number, mergeIds: number[], canonicalName: string, by = ""): Promise<{ keeper: AdCourse; schedules: number; links: number }> => {
    const ids = [...new Set(mergeIds.map(Number).filter(id => id && id !== Number(keeperId)))];
    if (!ids.length) throw new Error("لا مقررات للدمج.");
    if (ids.length > 9) throw new Error("ادمج تسعة مقررات على الأكثر في المرة الواحدة.");
    const name = normalizeArabicText(canonicalName);
    invalidateReference(REFERENCE_KEYS.courses); invalidateSchedules();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const now = new Date().toISOString();
      const result = await firestoreDb.runTransaction(async tx => {
        const keeperRef = firestoreDb!.collection("courses").doc(`course_${keeperId}`);
        const dupRefs = ids.map(id => firestoreDb!.collection("courses").doc(`course_${id}`));
        const [keeperDoc, dupDocs, scheduleSnap, linkSnap] = await Promise.all([tx.get(keeperRef), Promise.all(dupRefs.map(ref => tx.get(ref))),
          tx.get(firestoreDb!.collection("schedules").where("AdCourseId", "in", ids)),
          tx.get(firestoreDb!.collection("curriculumPlanCourses").where("AdCourseId", "in", ids))]);
        if (!keeperDoc.exists || dupDocs.some(doc => !doc.exists)) throw new Error("تغيّرت المقررات أثناء الدمج؛ أعد الفحص.");
        const keeper = { ...(keeperDoc.data() as AdCourse), CourseName: name };
        if (dupDocs.some(doc => Number((doc.data() as AdCourse).AdSectionId) !== Number(keeper.AdSectionId))) throw new Error("الدمج داخل القسم الواحد فقط.");
        scheduleSnap.docs.forEach(doc => { const row = doc.data() as FSchedule; tx.set(doc.ref, { ...row, AdCourseId: keeperId, rev: Number(row.rev || 0) + 1 }); });
        linkSnap.docs.forEach(doc => {
          const link = doc.data() as CurriculumPlanCourse;
          const id = `${link.planId}_${keeperId}`;
          tx.set(firestoreDb!.collection("curriculumPlanCourses").doc(id), { ...link, id, AdCourseId: keeperId });
          tx.delete(doc.ref);
        });
        tx.set(keeperRef, keeper);
        dupDocs.forEach((doc, index) => {
          tx.set(firestoreDb!.collection("deletedRecords").doc(`courses__course_${ids[index]}`), { collection: "courses", docId: `course_${ids[index]}`, deletedAt: now, reason: `دمج إملاء في ${keeperId}${by ? ` · ${by}` : ""}`, payload: doc.data() });
          tx.delete(dupRefs[index]);
        });
        return { keeper, schedules: scheduleSnap.size, links: linkSnap.size };
      });
      invalidateReference(REFERENCE_KEYS.courses); invalidateSchedules();
      invalidateScheduleRelationCache();
      await markRegistrationRunsStale();
      return result;
    }
    const keeperAt = db.courses.findIndex(course => Number(course.AdCourseId) === Number(keeperId));
    if (keeperAt < 0 || ids.some(id => !db.courses.some(course => Number(course.AdCourseId) === id))) throw new Error("تغيّرت المقررات أثناء الدمج؛ أعد الفحص.");
    if (ids.some(id => Number(db.courses.find(course => Number(course.AdCourseId) === id)!.AdSectionId) !== Number(db.courses[keeperAt].AdSectionId))) throw new Error("الدمج داخل القسم الواحد فقط.");
    const merging = new Set(ids);
    let schedules = 0, links = 0;
    db.schedules = db.schedules.map(row => merging.has(Number(row.AdCourseId)) ? (schedules++, { ...row, AdCourseId: keeperId, rev: Number(row.rev || 0) + 1 }) : row);
    if (!Array.isArray(db.curriculumPlanCourses)) db.curriculumPlanCourses = [];
    const kept = new Map<string, CurriculumPlanCourse>();
    for (const link of db.curriculumPlanCourses) {
      if (merging.has(Number(link.AdCourseId))) { links++; const id = `${link.planId}_${keeperId}`; if (!kept.has(id)) kept.set(id, { ...link, id, AdCourseId: keeperId }); }
      else kept.set(link.id, link);
    }
    db.curriculumPlanCourses = [...kept.values()];
    db.courses[keeperAt] = { ...db.courses[keeperAt], CourseName: name };
    const keeper = db.courses[keeperAt];
    db.courses = db.courses.filter(course => !merging.has(Number(course.AdCourseId)));
    saveDatabase();
    await markRegistrationRunsStale();
    return { keeper, schedules, links };
  },

  // Curriculum plans -------------------------------------------------------
  getCurriculumPlans: async (sectionId: number): Promise<CurriculumPlan[]> => {
    const sid = Number(sectionId || 0);
    if (!sid) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("curriculumPlans").where("AdSectionId", "==", sid).get();
      return snap.docs.map(doc => doc.data() as CurriculumPlan)
        .sort((a,b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    }
    if (!Array.isArray(db.curriculumPlans)) db.curriculumPlans = [];
    return db.curriculumPlans.filter(row => Number(row.AdSectionId) === sid)
      .sort((a,b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  },

  /** كلُّ صحائف الأقسام بقراءةٍ واحدة — للقراءة وحدها (شارات وحالة المراجعة)، بدل نداءٍ لكل قسم. */
  getAllCurriculumPlans: async (): Promise<CurriculumPlan[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("curriculumPlans").get()).docs.map(doc => doc.data() as CurriculumPlan);
    }
    if (!Array.isArray(db.curriculumPlans)) db.curriculumPlans = [];
    return [...db.curriculumPlans];
  },
  /** كلُّ روابط الصحائف بالمقررات بقراءةٍ واحدة — للقراءة وحدها. */
  getAllCurriculumPlanCourses: async (): Promise<CurriculumPlanCourse[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("curriculumPlanCourses").get()).docs.map(doc => doc.data() as CurriculumPlanCourse);
    }
    if (!Array.isArray(db.curriculumPlanCourses)) db.curriculumPlanCourses = [];
    return [...db.curriculumPlanCourses];
  },

  getCurriculumPlanCourses: async (sectionId: number): Promise<CurriculumPlanCourse[]> => {
  const sid = Number(sectionId || 0);
  if (!sid) return [];
  if (firestoreDb && !demoSandboxContext.getStore()) {
    const [numericSnap, textSnap] = await Promise.all([
      firestoreDb.collection("curriculumPlanCourses").where("AdSectionId", "==", sid).get(),
      firestoreDb.collection("curriculumPlanCourses").where("AdSectionId", "==", String(sid)).get(),
    ]);
    const rows = new Map<string, CurriculumPlanCourse>();
    [...numericSnap.docs, ...textSnap.docs].forEach(doc => {
      const row = doc.data() as CurriculumPlanCourse;
      if (Number(row.AdSectionId) === sid) rows.set(String(row.id || doc.id), row);
    });
    return [...rows.values()];
  }
  if (!Array.isArray(db.curriculumPlanCourses)) db.curriculumPlanCourses = [];
  return db.curriculumPlanCourses.filter(row => Number(row.AdSectionId) === sid);
},

  getCourseTransitions: async (sectionId: number): Promise<CourseTransition[]> => {
    const sid = Number(sectionId || 0);
    if (!sid) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("courseTransitions").where("AdSectionId", "==", sid).get();
      return snap.docs.map(doc => doc.data() as CourseTransition)
        .sort((a,b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    }
    if (!Array.isArray(db.courseTransitions)) db.courseTransitions = [];
    return db.courseTransitions.filter(row => Number(row.AdSectionId) === sid)
      .sort((a,b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  },

  /**
   * Before the first explicit curriculum exists, the catalogue itself is the
   * transition plan. The first new plan materializes that exact catalogue as a
   * historical/transition version and starts the new version EMPTY — important
   * for departments where most of the new curriculum is genuinely new.
   */
  createCurriculumPlan: async (input: { collegeId:number; sectionId:number; name:string; code?:string; by?:string }): Promise<CurriculumPlan> => {
    const collegeId=Number(input.collegeId), sectionId=Number(input.sectionId);
    const now=new Date().toISOString();
    /* صحائفُ المسارات لا تُحسب في الثنائية الرئيسية: لا تُزاح ولا تمنع إنشاء «السابقة». */
    const existing=(await Repository.getCurriculumPlans(sectionId)).filter(row=>!row.track);
    const courses=await Repository.getCoursesBySection(sectionId);
    /* The department's saved graduation rule is, by definition, the rule its
       current students were admitted under. It travels with them into «الصحيفة
       السابقة»; the new plan starts without one and asks for its own. */
    const sectionRule=(await Repository.getDegreeRules()).find(row=>Number(row.AdSectionId)===sectionId);
    const legacyRule:CurriculumDegreeRule|undefined=sectionRule?{
      degreeUnits:Number(sectionRule.degreeUnits),fieldTrainingRequired:Number(sectionRule.fieldTrainingRequired),
      graduateRegularPassed:Number(sectionRule.graduateRegularPassed),graduateSummerPassed:Number(sectionRule.graduateSummerPassed),
      updatedAt:String(sectionRule.updatedAt||now),updatedBy:String(sectionRule.updatedBy||"")||undefined,
    }:undefined;
    const newPlan:CurriculumPlan={
      id: randomUUID(), AdCollegeId:collegeId, AdSectionId:sectionId,
      name:String(input.name||"").trim(), code:String(input.code||"").trim()||undefined,
      status:"active", createdAt:now, createdBy:String(input.by||"")||undefined, activatedAt:now,
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const batch=firestoreDb.batch();
      if (!existing.length) {
        const legacy:CurriculumPlan={
          id:randomUUID(),AdCollegeId:collegeId,AdSectionId:sectionId,
          name:"الصحيفة السابقة",code:"LEGACY",status:"transition",createdAt:now,createdBy:String(input.by||"")||undefined,
          ...(legacyRule?{degreeRule:legacyRule}:{}),
        };
        batch.set(firestoreDb.collection("curriculumPlans").doc(legacy.id),legacy);
        for(const course of courses){
          const row:CurriculumPlanCourse={id:`${legacy.id}_${course.AdCourseId}`,planId:legacy.id,AdCollegeId:collegeId,AdSectionId:sectionId,AdCourseId:course.AdCourseId,createdAt:now,createdBy:String(input.by||"")||undefined};
          batch.set(firestoreDb.collection("curriculumPlanCourses").doc(row.id),row);
        }
      } else {
        for(const plan of existing.filter(row=>row.status==="active")) batch.set(firestoreDb.collection("curriculumPlans").doc(plan.id),{status:"transition"},{merge:true});
      }
      batch.set(firestoreDb.collection("curriculumPlans").doc(newPlan.id),newPlan);
      await batch.commit();
      await markRegistrationRunsStale();
      return newPlan;
    }
    if (!Array.isArray(db.curriculumPlans)) db.curriculumPlans=[];
    if (!Array.isArray(db.curriculumPlanCourses)) db.curriculumPlanCourses=[];
    if (!existing.length) {
      const legacy:CurriculumPlan={id:randomUUID(),AdCollegeId:collegeId,AdSectionId:sectionId,name:"الصحيفة السابقة",code:"LEGACY",status:"transition",createdAt:now,createdBy:String(input.by||"")||undefined,...(legacyRule?{degreeRule:legacyRule}:{})};
      db.curriculumPlans.push(legacy);
      db.curriculumPlanCourses.push(...courses.map(course=>({id:`${legacy.id}_${course.AdCourseId}`,planId:legacy.id,AdCollegeId:collegeId,AdSectionId:sectionId,AdCourseId:course.AdCourseId,createdAt:now,createdBy:String(input.by||"")||undefined})));
    } else {
      db.curriculumPlans=db.curriculumPlans.map(plan=>Number(plan.AdSectionId)===sectionId&&plan.status==="active"&&!plan.track?{...plan,status:"transition"}:plan);
    }
    db.curriculumPlans.push(newPlan); saveDatabase(); await markRegistrationRunsStale(); return newPlan;
  },

  /** Rename a plan or set its graduation rule. Status never changes here. */
  /** صحيفةُ مسار (برنامج بتخصصٍ مزدوج) جديدةً أو سابقة: لا تُزيح شيئاً ولا تلتقط الكتالوج. */
  createTrackPlan: async (input: { collegeId:number; sectionId:number; name:string; track:string; status:"active"|"transition"; by?:string }): Promise<CurriculumPlan> => {
    const now=new Date().toISOString();
    const plan:CurriculumPlan={
      id: randomUUID(), AdCollegeId:Number(input.collegeId), AdSectionId:Number(input.sectionId),
      name:String(input.name||"").trim(), track:String(input.track||"").trim(), status:input.status,
      createdAt:now, createdBy:String(input.by||"")||undefined, ...(input.status==="active"?{activatedAt:now}:{}),
    };
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("curriculumPlans").doc(plan.id).set(plan); await markRegistrationRunsStale(); return plan; }
    if (!Array.isArray(db.curriculumPlans)) db.curriculumPlans=[];
    db.curriculumPlans.push(plan); saveDatabase(); await markRegistrationRunsStale();
    return plan;
  },

  updateCurriculumPlan: async (planId:string, sectionId:number, patch:{ name?:string; degreeRule?:CurriculumDegreeRule }): Promise<CurriculumPlan> => {
    const plans=await Repository.getCurriculumPlans(sectionId),plan=plans.find(row=>row.id===planId);
    if(!plan)throw new Error("الصحيفة غير موجودة");
    if(plan.status==="archived")throw new Error("الصحيفة المؤرشفة محفوظة للتاريخ ولا تُعدّل");
    const updated:CurriculumPlan={...plan};
    if(patch.name!==undefined)updated.name=patch.name;
    if(patch.degreeRule)updated.degreeRule=patch.degreeRule;
    if(!updated.code)delete updated.code;
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlans").doc(planId).set(updated);await markRegistrationRunsStale();return updated;}
    if(!Array.isArray(db.curriculumPlans))db.curriculumPlans=[];
    const at=db.curriculumPlans.findIndex(row=>row.id===planId);if(at<0)throw new Error("الصحيفة غير موجودة");
    db.curriculumPlans[at]=updated;saveDatabase();await markRegistrationRunsStale();return updated;
  },

  addCourseToCurriculumPlan: async (planId:string, course:AdCourse, by=""): Promise<CurriculumPlanCourse> => {
    const plans=await Repository.getCurriculumPlans(Number(course.AdSectionId));
    const plan=plans.find(row=>row.id===planId);
    if(!plan||plan.status==="archived") throw new Error("الصحيفة غير متاحة للتعديل");
    const row:CurriculumPlanCourse={id:`${planId}_${course.AdCourseId}`,planId,AdCollegeId:Number(course.AdCollegeId),AdSectionId:Number(course.AdSectionId),AdCourseId:Number(course.AdCourseId),createdAt:new Date().toISOString(),createdBy:by||undefined};
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlanCourses").doc(row.id).set(row);await markRegistrationRunsStale();return row;}
    if(!Array.isArray(db.curriculumPlanCourses))db.curriculumPlanCourses=[];
    const at=db.curriculumPlanCourses.findIndex(item=>item.id===row.id); if(at>=0)db.curriculumPlanCourses[at]=row;else db.curriculumPlanCourses.push(row);saveDatabase();await markRegistrationRunsStale();return row;
  },

  removeCourseFromCurriculumPlan: async (planId:string, courseId:number): Promise<void> => {
    const id=`${planId}_${Number(courseId)}`;
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlanCourses").doc(id).delete();await markRegistrationRunsStale();return;}
    if(!Array.isArray(db.curriculumPlanCourses))db.curriculumPlanCourses=[];
    db.curriculumPlanCourses=db.curriculumPlanCourses.filter(row=>row.id!==id);saveDatabase();await markRegistrationRunsStale();
  },

  attachCourseToActiveCurriculum: async (course:AdCourse, by=""): Promise<void> => {
    const plans=await Repository.getCurriculumPlans(Number(course.AdSectionId));
    const active=plans.find(row=>row.status==="active"&&!row.track);
    if(active) await Repository.addCourseToCurriculumPlan(active.id,course,by);
  },

  saveCourseTransition: async (entry:Omit<CourseTransition,"id"|"createdAt">): Promise<CourseTransition> => {
    const row:CourseTransition={...entry,id:randomUUID(),createdAt:new Date().toISOString()};
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("courseTransitions").doc(row.id).set(row);return row;}
    if(!Array.isArray(db.courseTransitions))db.courseTransitions=[];db.courseTransitions.push(row);saveDatabase();return row;
  },


  getCourseTransitionById: async (id:string): Promise<CourseTransition | undefined> => {
    const key=String(id||""); if(!key)return undefined;
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const doc=await firestoreDb.collection("courseTransitions").doc(key).get();
      return doc.exists ? doc.data() as CourseTransition : undefined;
    }
    if(!Array.isArray(db.courseTransitions))db.courseTransitions=[];
    return db.courseTransitions.find(row=>row.id===key);
  },

  deleteCourseTransition: async (id:string): Promise<void> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("courseTransitions").doc(id).delete();return;}
    if(!Array.isArray(db.courseTransitions))db.courseTransitions=[];db.courseTransitions=db.courseTransitions.filter(row=>row.id!==id);saveDatabase();
  },

  archiveCurriculumPlan: async (planId:string, sectionId:number, by=""): Promise<CurriculumPlan> => {
    const plans=await Repository.getCurriculumPlans(sectionId),plan=plans.find(row=>row.id===planId);
    if(!plan)throw new Error("الصحيفة غير موجودة");
    if(plan.status==="active")throw new Error("لا يمكن أرشفة الصحيفة الحالية. أنشئ صحيفة أحدث أولاً.");
    const updated={...plan,status:"archived" as const,archivedAt:new Date().toISOString(),archivedBy:by||undefined};
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlans").doc(planId).set(updated);await markRegistrationRunsStale();return updated;}
    if(!Array.isArray(db.curriculumPlans))db.curriculumPlans=[];const at=db.curriculumPlans.findIndex(row=>row.id===planId);if(at<0)throw new Error("الصحيفة غير موجودة");db.curriculumPlans[at]=updated;saveDatabase();await markRegistrationRunsStale();return updated;
  },

  /** تعديل حالة الخطة أو سنة صحيفتها (تدوير الصحيفة عند رفع أحدث منها). */
  patchCurriculumPlan: async (planId:string, sectionId:number, patch:{status?:"active"|"transition"|"archived";sheetYear?:number;name?:string}): Promise<CurriculumPlan> => {
    const plans=await Repository.getCurriculumPlans(sectionId),plan=plans.find(row=>row.id===planId);
    if(!plan)throw new Error("الصحيفة غير موجودة");
    const updated:CurriculumPlan={...plan,...(patch.status?{status:patch.status}:{}),...(patch.sheetYear?{sheetYear:patch.sheetYear}:{}),...(patch.name?{name:String(patch.name).trim().slice(0,80)}:{})};
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlans").doc(planId).set(updated);if(patch.status)await markRegistrationRunsStale();return updated;}
    if(!Array.isArray(db.curriculumPlans))db.curriculumPlans=[];const at=db.curriculumPlans.findIndex(row=>row.id===planId);if(at<0)throw new Error("الصحيفة غير موجودة");db.curriculumPlans[at]=updated;saveDatabase();if(patch.status)await markRegistrationRunsStale();return updated;
  },

  /** يعيد صحيفةً مؤرشفة إلى «السابقة» (التراجع عن إنهائها). */
  restoreCurriculumPlan: async (planId:string, sectionId:number): Promise<CurriculumPlan> => {
    const plans=await Repository.getCurriculumPlans(sectionId),plan=plans.find(row=>row.id===planId);
    if(!plan)throw new Error("الصحيفة غير موجودة");
    if(plan.status!=="archived")return plan;
    const {archivedAt:_archivedAt,archivedBy:_archivedBy,...rest}=plan;
    const updated:CurriculumPlan={...rest,status:"transition"};
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("curriculumPlans").doc(planId).set(updated);await markRegistrationRunsStale();return updated;}
    if(!Array.isArray(db.curriculumPlans))db.curriculumPlans=[];const at=db.curriculumPlans.findIndex(row=>row.id===planId);if(at<0)throw new Error("الصحيفة غير موجودة");db.curriculumPlans[at]=updated;saveDatabase();await markRegistrationRunsStale();return updated;
  },

  getOperationalCourseIds: async (sectionId:number): Promise<Set<number>> => {
  const courses=await Repository.getCoursesBySection(sectionId);
  const plans=await Repository.getCurriculumPlans(sectionId);
  // Compatibility contract: before setup, every current catalogue course is
  // active in the transition stage exactly as it is today.
  if(!plans.length)return new Set(courses.map(row=>Number(row.AdCourseId)));
  const livePlanIds=new Set(plans.filter(row=>row.status!=="archived").map(row=>row.id));
  const memberships=await Repository.getCurriculumPlanCourses(sectionId);
  const planIdsByCourse=new Map<number,string[]>();
  for(const row of memberships){
    const courseId=Number(row.AdCourseId);
    if(!courseId)continue;
    const planIds=planIdsByCourse.get(courseId)||[];
    if(!planIds.includes(row.planId))planIds.push(row.planId);
    planIdsByCourse.set(courseId,planIds);
  }
  /* A real catalogue can predate curriculum metadata, and legacy/imported
     rows may therefore have no membership document at all. Absence of
     metadata must never make a department course disappear from the
     professor card or schedule pickers. Explicit archival is different:
     once a course has memberships and every membership belongs to an
     archived plan, it is intentionally no longer operational. */
  return new Set(courses
    .filter(course=>{
      const planIds=planIdsByCourse.get(Number(course.AdCourseId))||[];
      return !planIds.length||planIds.some(planId=>livePlanIds.has(planId));
    })
    .map(course=>Number(course.AdCourseId)));
},

  getOperationalCoursesBySection: async (sectionId:number): Promise<AdCourse[]> => {
    const [courses,ids]=await Promise.all([Repository.getCoursesBySection(sectionId),Repository.getOperationalCourseIds(sectionId)]);
    return courses.filter(row=>ids.has(Number(row.AdCourseId)));
  },

  // Schedules
  // Scoped reads are the normal path for the operational workspace.  The legacy
  // getSchedules() method is retained for maintenance/export jobs, but interactive
  // screens should not pull ten years of timetable rows just to display one term.
  /**
   * `fresh`: read the stored rows now, past the in-process cache, and leave the
   * cache as it was. For every read that decides what a write erases or what a
   * safety-net snapshot holds (captureScopeVersion, scopeOverwriteRefusal,
   * replaceScheduleScope): those must see the timetable as it IS, never as a
   * screen saw it a moment ago.
   */
  getSchedulesByScope: async (filters: { collegeId?: number; sectionId?: number; termId?: number } = {}, options: { fresh?: boolean } = {}): Promise<FSchedule[]> => {
    const fresh = Boolean(options.fresh);
    const collegeId = Number(filters.collegeId || 0);
    const sectionId = Number(filters.sectionId || 0);
    const termId = Number(filters.termId || 0);
    /**
     * ── قسمٌ واحد، قراءةٌ واحدة ─────────────────────────────────────────────
     *
     * A department's rows are the same whether the caller also named its
     * college: the college only decides whether the answer is those rows or
     * none. Cached under two keys, the workspace read (college + department)
     * and the instructor read (department alone) fetched the same term twice
     * on every switch. The rows are now read once, under the department key,
     * and the college is checked against the section document afterwards —
     * read fresh, as before, so a section another instance just moved to a
     * different college is never served under its old one.
     */
    if (sectionId && collegeId && firestoreDb && !demoSandboxContext.getStore()) {
      const [rows, sectionDoc] = await Promise.all([
        Repository.getSchedulesByScope({ sectionId, termId }, { fresh }),
        firestoreDb.collection("sections").doc(`section_${sectionId}`).get(),
      ]);
      if (!sectionDoc.exists) return [];
      return Number((sectionDoc.data() as AdSection).AdCollegeId) === collegeId ? rows : [];
    }
    return scopedCachedSchedules(`${collegeId}:${sectionId}:${termId}`, async () => {
      if (firestoreDb && !demoSandboxContext.getStore()) {
        // The legacy SQL relationship is FSchedule -> AdCourse -> AdSection. Older
        // imported schedule rows therefore cannot be trusted to contain denormalized
        // AdCollegeId/AdSectionId fields. Resolve the academic hierarchy first, then
        // fetch only schedule rows belonging to that course universe/current term.
        if (sectionId) {
          const [sectionDoc, courseSnap] = await Promise.all([
            firestoreDb.collection("sections").doc(`section_${sectionId}`).get(),
            Repository.getCoursesBySection(sectionId)
          ]);
          if (!sectionDoc.exists) return [];
          const section = sectionDoc.data() as AdSection;
          if (collegeId && Number(section.AdCollegeId) !== collegeId) return [];
          const courses = courseSnap;
          const rows = await getFirestoreSchedulesForCourseIds(courses.map(course => course.AdCourseId), termId);
          return hydrateSchedules(rows, courses, [section]).sort((a,b)=>a.id-b.id);
        }

        if (collegeId) {
          const sectionSnap = await firestoreDb.collection("sections").where("AdCollegeId", "==", collegeId).get();
          const sections = sectionSnap.docs.map(doc => doc.data() as AdSection);
          if (!sections.length) return [];
          const sectionIds = sections.map(section => section.AdSectionId);
          const courseSnaps = await Promise.all(
            chunks(sectionIds).map(batch => firestoreDb!.collection("courses").where("AdSectionId", "in", batch).get())
          );
          const courseMap = new Map<number, AdCourse>();
          for (const snap of courseSnaps) for (const doc of snap.docs) {
            const course = doc.data() as AdCourse;
            courseMap.set(course.AdCourseId, course);
          }
          const courses = [...courseMap.values()];
          const rows = await getFirestoreSchedulesForCourseIds(courses.map(course => course.AdCourseId), termId);
          return hydrateSchedules(rows, courses, sections).sort((a,b)=>a.id-b.id);
        }

        if (termId) {
          const snap = await firestoreDb.collection("schedules").where("AdTermId", "==", termId).get();
          const rows = snap.docs.map(doc => doc.data() as FSchedule);
          return (await hydrateFirestoreScheduleRows(rows)).sort((a,b)=>a.id-b.id);
        }

        // Deliberately retain the all-history path only for explicit maintenance jobs.
        // Interactive API routes resolve the latest term before calling this method.
        return Repository.getSchedules();
      }
      return hydrateSchedules(db.schedules, db.courses, db.sections)
        .filter(row => (!collegeId || row.AdCollegeId === collegeId) && (!sectionId || row.AdSectionId === sectionId) && (!termId || row.AdTermId === termId))
        .sort((a,b)=>a.id-b.id);
    }, fresh);
  },

  getScheduleConflictCandidates: async (row: Partial<FSchedule>): Promise<FSchedule[]> => {
    const termId = Number(row.AdTermId || 0);
    const instructorId = Number(row.AdInstructorId || 0);
    const courseId = Number(row.AdCourseId || 0);
    const roomCode = String(row.AdRoomCode || "").trim();
    if (!termId) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const collection = firestoreDb.collection("schedules");
      const queries: Promise<any>[] = [];
      // Single-field indexed lookups keep live validation responsive; hydrate the
      // resulting handful of rows through Course -> Section before scope checks.
      if (instructorId) queries.push(collection.where("AdInstructorId", "==", instructorId).get());
      if (roomCode) queries.push(collection.where("AdRoomCode", "==", roomCode).get());
      if (courseId) queries.push(collection.where("AdCourseId", "==", courseId).get());
      if (!queries.length) return [];
      const snapshots = await Promise.all(queries);
      const unique = new Map<number, FSchedule>();
      for (const snap of snapshots) for (const doc of snap.docs) {
        const item = doc.data() as FSchedule;
        if (Number(item.AdTermId) === termId) unique.set(item.id, item);
      }
      return (await hydrateFirestoreScheduleRows([...unique.values()])).sort((a,b)=>a.id-b.id);
    }
    return hydrateSchedules(db.schedules, db.courses, db.sections)
      .filter(item => item.AdTermId === termId && (
        (instructorId && item.AdInstructorId === instructorId) ||
        (roomCode && String(item.AdRoomCode || "").trim() === roomCode) ||
        (courseId && item.AdCourseId === courseId)
      ))
      .sort((a,b)=>a.id-b.id);
  },

  /**
   * Everything a set of courses has ever been, across every term on record.
   *
   * The regulation says how a course *should* be split into meetings; ten years
   * of this department's own timetables say how it *is* taught, including the
   * single-day three, four and five hour blocks that the articles never spell
   * out. Reading the history lets the product expect what the department
   * actually does and reserve its warnings for genuine departures.
   */
  getScheduleHistoryForCourses: async (courseIds: number[]): Promise<FSchedule[]> => {
    const ids = [...new Set(courseIds.map(Number).filter(Boolean))];
    if (!ids.length) return [];
    return scopedCachedReference(`history:${ids.slice(0, 60).join(",")}`, async () => {
      if (firestoreDb && !demoSandboxContext.getStore()) {
        const snapshots = await Promise.all(
          chunks(ids).map(batch => firestoreDb!.collection("schedules").where("AdCourseId", "in", batch).get())
        );
        const rows = new Map<number, FSchedule>();
        for (const snap of snapshots) for (const doc of snap.docs) {
          const row = doc.data() as FSchedule;
          rows.set(row.id, row);
        }
        return [...rows.values()];
      }
      const wanted = new Set(ids);
      return db.schedules.filter(row => wanted.has(Number(row.AdCourseId)));
    });
  },

  getSchedulesByRoom: async (roomCode: string, roomHall = ""): Promise<FSchedule[]> => {
    const code = String(roomCode || "").trim();
    const hall = String(roomHall || "").trim();
    if (!code) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("schedules").where("AdRoomCode", "==", code).get();
      const rows = snap.docs.map(doc => doc.data() as FSchedule)
        .filter(row => !hall || String(row.AdRoomHall || "").trim() === hall);
      return (await hydrateFirestoreScheduleRows(rows)).sort((a,b)=>a.id-b.id);
    }
    return hydrateSchedules(db.schedules, db.courses, db.sections)
      .filter(row => String(row.AdRoomCode || "").trim() === code && (!hall || String(row.AdRoomHall || "").trim() === hall))
      .sort((a,b)=>a.id-b.id);
  },

  countSchedules: async (): Promise<number> => scopedCachedReference(REFERENCE_KEYS.scheduleCount, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const aggregate = await firestoreDb.collection("schedules").count().get();
      return Number(aggregate.data().count || 0);
    }
    return db.schedules.length;
  }),

  hasSchedulesForCourse: async (courseId: number): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("schedules").where("AdCourseId", "==", courseId).limit(1).get();
      return !snap.empty;
    }
    return db.schedules.some(row => row.AdCourseId === courseId);
  },

  hasSchedulesForTerm: async (termId: number): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("schedules").where("AdTermId", "==", termId).limit(1).get();
      return !snap.empty;
    }
    return db.schedules.some(row => row.AdTermId === termId);
  },

  /* ── أين درّس هذا الأستاذ فعلاً، في كل الفصول ────────────────────────────
     نسبة الفصل الأحدث وحدها تترك أغلب السجل بلا قسم: من لم يُسند إليه شيء هذا
     الفصل يظهر بلا انتماء وكأنه غريب عن الجامعة. والتاريخ كله لا يُمسح لأجل
     قائمة — يُسأل عن شخص واحد باستعلام مفهرس على معرّفه، وتُقرأ الأقسام من
     مقرراته لا من حقول مكرّرة قد تغيب في الصفوف القديمة. */
  getInstructorTeachingScopes: async (instructorId: number): Promise<Array<{ collegeId: number; sectionId: number; rows: number; termIds: number[] }>> => {
    const id = Number(instructorId || 0);
    if (!id) return [];
    const rows: Array<{ AdCourseId?: unknown; AdTermId?: unknown }> = firestoreDb && !demoSandboxContext.getStore()
      ? (await firestoreDb.collection("schedules").where("AdInstructorId", "==", id).get()).docs.map(doc => doc.data() as any)
      : (db.schedules || []).filter(row => Number(row.AdInstructorId) === id) as any[];
    if (!rows.length) return [];
    const [courses, sections] = await Promise.all([Repository.getCourses(), Repository.getSections()]);
    const courseById = new Map(courses.map(course => [Number(course.AdCourseId), course]));
    const collegeOf = new Map(sections.map(section => [Number(section.AdSectionId), Number(section.AdCollegeId)]));
    const scopes = new Map<string, { collegeId: number; sectionId: number; rows: number; termIds: Set<number> }>();
    for (const row of rows) {
      const course = courseById.get(Number(row.AdCourseId || 0));
      const sectionId = Number(course?.AdSectionId || 0);
      if (!sectionId) continue;
      const collegeId = Number(course?.AdCollegeId || collegeOf.get(sectionId) || 0);
      const key = `${collegeId}:${sectionId}`;
      const entry = scopes.get(key) || { collegeId, sectionId, rows: 0, termIds: new Set<number>() };
      entry.rows += 1;
      const termId = Number(row.AdTermId || 0);
      if (termId) entry.termIds.add(termId);
      scopes.set(key, entry);
    }
    return [...scopes.values()]
      .map(entry => ({ collegeId: entry.collegeId, sectionId: entry.sectionId, rows: entry.rows, termIds: [...entry.termIds].sort((a, b) => b - a) }))
      .sort((a, b) => b.rows - a.rows);
  },

  /* كم موعداً لهذا الأستاذ/المقرر في كل فصل — لخريطة «لو حذفت؟» (قراءةٌ فقط، استعلامٌ مفهرس على المعرّف). */
  countSchedulesByTerm: async (field: "AdInstructorId" | "AdCourseId", id: number): Promise<Map<number, number>> => {
    const counts = new Map<number, number>();
    const rows: Array<{ AdTermId?: unknown }> = firestoreDb && !demoSandboxContext.getStore()
      ? (await firestoreDb.collection("schedules").where(field, "==", id).select("AdTermId").get()).docs.map(doc => doc.data() as { AdTermId?: unknown })
      : (db.schedules || []).filter(row => Number((row as any)[field]) === Number(id)) as Array<{ AdTermId?: unknown }>;
    for (const row of rows) counts.set(Number(row.AdTermId), (counts.get(Number(row.AdTermId)) || 0) + 1);
    return counts;
  },

  hasSchedulesForInstructor: async (instructorId: number): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("schedules").where("AdInstructorId", "==", instructorId).limit(1).get();
      return !snap.empty;
    }
    return db.schedules.some(row => row.AdInstructorId === instructorId);
  },

  getSchedules: async (): Promise<FSchedule[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const [scheduleSnap, courseSnap, sectionSnap] = await Promise.all([
        firestoreDb.collection("schedules").orderBy("id", "asc").get(),
        firestoreDb.collection("courses").get(),
        firestoreDb.collection("sections").get()
      ]);
      return hydrateSchedules(
        scheduleSnap.docs.map(doc => doc.data() as FSchedule),
        courseSnap.docs.map(doc => doc.data() as AdCourse),
        sectionSnap.docs.map(doc => doc.data() as AdSection)
      );
    }
    return hydrateSchedules(db.schedules, db.courses, db.sections);
  },

  getScheduleById: async (id: number): Promise<FSchedule | undefined> => {
    const memo = readMemo.getStore();
    if (!memo) return Repository.getScheduleByIdUncached(id);
    const key = `schedule:${id}`;
    if (!memo.has(key)) memo.set(key, Repository.getScheduleByIdUncached(id));
    return memo.get(key) as Promise<FSchedule | undefined>;
  },

  /**
   * قراءاتٌ مذكَّرة لطلبٍ واحد: داخل `withReadMemo` تُقرأ كلُّ وثيقةٍ (صفّ أو مقرر) مرةً واحدة ولو سألها عشرُ دوال في الفحص نفسه.
   * الذاكرةُ تعيش بعمر الطلب فقط، ولا تُستعمل في مسارٍ يكتب (الفحصُ قراءةٌ صِرف) — فلا حاجةَ لإبطالها.
   */
  withReadMemo: <T>(task: () => Promise<T>): Promise<T> => readMemo.run(new Map<string, Promise<unknown>>(), task),

  getScheduleByIdUncached: async (id: number): Promise<FSchedule | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("schedules").doc(`schedule_${id}`).get();
      if (!doc.exists) return undefined;
      const schedule = doc.data() as FSchedule;
      const courseDoc = await firestoreDb.collection("courses").doc(`course_${schedule.AdCourseId}`).get();
      if (!courseDoc.exists) return { ...schedule };
      const course = courseDoc.data() as AdCourse;
      const sectionDoc = await firestoreDb.collection("sections").doc(`section_${course.AdSectionId}`).get();
      return hydrateSchedules([schedule], [course], sectionDoc.exists ? [sectionDoc.data() as AdSection] : [])[0];
    }
    const schedule = db.schedules.find(row => row.id === id);
    return schedule ? hydrateSchedules([schedule], db.courses, db.sections)[0] : undefined;
  },

  createSchedule: async (schedule: Omit<FSchedule, "id">, reservationOwner: string | string[] = "", guard?: ScheduleWriteGuard): Promise<FSchedule> => {
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const nextId = await reserveFirestoreIds("schedules");
      const newSched = { ...schedule, id: nextId, rev: 1 };
      await firestoreDb.runTransaction(async tx => {
        const ref = firestoreDb!.collection("instructorRequestReservations").doc(String(schedule.AdTermId));
        const [ledger, barterSnapshot] = await Promise.all([tx.get(ref), tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [Number(schedule.AdTermId), String(schedule.AdTermId)]))]);
        const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        if (scheduleViolatesApprovedBarterWindow(newSched, windows)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
        assertRequestReservationWrite(newSched, ledger.data()?.entries || [], reservationOwner);
        /* إعادةُ فحص القاعة والأستاذ وسقف الساعات داخل المعاملة نفسها: كل كاتبٍ للفصل يقرأ سجلَّ الحجوزات ويكتب فيه
           (serial)، فالمعاملتان المتزامنتان تتسلسلان ولا تمرّ الثانيةُ على قراءةٍ قديمة. */
        if (guard) await guard(await termWeekInTransaction(tx, Number(schedule.AdTermId)), newSched);
        tx.set(firestoreDb!.collection("schedules").doc(`schedule_${nextId}`), newSched);
        tx.set(ref, { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 });
      });
      invalidateSchedules(); // بعد الالتزام أيضاً: قراءةٌ وقعت أثناء الكتابة لا تبقى «أحدث» ما في الذاكرة.
      await markRegistrationRunsStale(Number(schedule.AdTermId));
      return newSched;
    }
    return withSerialLock(`request-reservations:${Number(schedule.AdTermId)}`, async () => {
      const nextId = db.schedules.length > 0 ? Math.max(...db.schedules.map(s => s.id)) + 1 : 1;
      const newSched = { ...schedule, id: nextId, rev: 1 };
      const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === Number(schedule.AdTermId)));
      if (scheduleViolatesApprovedBarterWindow(newSched, windows)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
      assertRequestReservationWrite(newSched, db.instructorRequestReservationLedgers?.[String(schedule.AdTermId)] || [], reservationOwner);
      /* الفحصُ والكتابةُ تحت قفل الفصل نفسه: لا يتخلّل بينهما كاتبٌ آخر. */
      if (guard) await guard(hydrateSchedules(db.schedules.filter(row => Number(row.AdTermId) === Number(schedule.AdTermId)), db.courses, db.sections), newSched);
      db.schedules.push(newSched); saveDatabase();
      invalidateSchedules(); // القراءةُ التي وقعت أثناء انتظار القفل لا تبقى «أحدث» ما في الذاكرة.
      await markRegistrationRunsStale(Number(schedule.AdTermId)); return newSched;
    });
  },

  /**
   * `expectedRev` is the revision the editor was looking at.
   *
   * Passing it turns the write into a comparison: if the row has moved on since
   * that number, nothing is written and the current row comes back inside a
   * ScheduleRevisionConflict. Omitting it keeps the old unconditional behaviour,
   * which is what the internal callers (undo replay, imports, repairs) want —
   * they are restoring a known state rather than editing a seen one.
   *
   * The read and the write happen inside one Firestore transaction, so the
   * comparison cannot be overtaken between them.
   */
  updateSchedule: async (id: number, fields: Partial<FSchedule>, expectedRev?: number, reservationOwner: string | string[] = "", guard?: ScheduleWriteGuard): Promise<FSchedule> => {
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docRef = firestoreDb.collection("schedules").doc(`schedule_${id}`);
      const updated = await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(docRef);
        if (!doc.exists) throw new Error("الجدول غير موجود");
        const current = doc.data() as FSchedule;
        if (expectedRev !== undefined && Number(current.rev || 0) !== expectedRev)
          throw new ScheduleRevisionConflict(current);
        const updated = { ...current, ...fields, rev: Number(current.rev || 0) + 1 };
        const ledgerRef = firestoreDb!.collection("instructorRequestReservations").doc(String(updated.AdTermId));
        const [ledger, barterSnapshot] = await Promise.all([transaction.get(ledgerRef), transaction.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [Number(updated.AdTermId), String(updated.AdTermId)]))]);
        const windows = hallBarterWindows(barterSnapshot.docs.map(item => item.data() as HallBarterRequest));
        if (scheduleViolatesApprovedBarterWindow(updated, windows)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
        const sourceLedgerRef = Number(current.AdTermId) !== Number(updated.AdTermId)
          ? firestoreDb!.collection("instructorRequestReservations").doc(String(current.AdTermId)) : null;
        const sourceLedger = sourceLedgerRef ? await transaction.get(sourceLedgerRef) : null;
        if (sourceLedger) assertRequestReservationWrite(current, (sourceLedger.data()?.entries || []).filter((entry: RequestReservation) => entry.offeringRowIds.includes(id)), reservationOwner);
        assertRequestReservationWrite(updated, ledger.data()?.entries || [], reservationOwner);
        /* إعادةُ فحص القاعة والأستاذ والسقف داخل المعاملة (انظر createSchedule). */
        if (guard) await guard(await termWeekInTransaction(transaction, Number(updated.AdTermId)), updated, current);
        transaction.set(docRef, updated);
        if (sourceLedgerRef && sourceLedger) transaction.set(sourceLedgerRef, { entries: sourceLedger.data()?.entries || [], serial: Number(sourceLedger.data()?.serial || 0) + 1 });
        transaction.set(ledgerRef, { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 });
        return updated;
      });
      invalidateSchedules();
      await markRegistrationRunsStale(Number(updated.AdTermId));
      return updated;
    }
    const idx = db.schedules.findIndex(s => s.id === id);
    if (idx === -1) throw new Error("الجدول غير موجود");
    if (expectedRev !== undefined && Number(db.schedules[idx].rev || 0) !== expectedRev)
      throw new ScheduleRevisionConflict(db.schedules[idx]);
    return withSerialLock(`request-reservations:${Number(fields.AdTermId || db.schedules[idx].AdTermId)}`, async () => {
      const current = db.schedules.find(s => s.id === id); if (!current) throw new Error("الجدول غير موجود");
      if (expectedRev !== undefined && Number(current.rev || 0) !== expectedRev) throw new ScheduleRevisionConflict(current);
      const next = { ...current, ...fields, rev: Number(current.rev || 0) + 1 };
      const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === Number(next.AdTermId)));
      if (scheduleViolatesApprovedBarterWindow(next, windows)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
      assertRequestReservationWrite(current, (db.instructorRequestReservationLedgers?.[String(current.AdTermId)] || []).filter(entry => entry.offeringRowIds.includes(id)), reservationOwner);
      assertRequestReservationWrite(next, db.instructorRequestReservationLedgers?.[String(next.AdTermId)] || [], reservationOwner);
      if (guard) await guard(hydrateSchedules(db.schedules.filter(row => Number(row.AdTermId) === Number(next.AdTermId)), db.courses, db.sections), next, current);
      const at = db.schedules.findIndex(s => s.id === id); db.schedules[at] = next;
      saveDatabase(); invalidateSchedules(); await markRegistrationRunsStale(Number(next.AdTermId)); return next;
    });
  },

  /**
   * All-or-none placement write.
   *
   * A group drag used to land as N separate PUTs — a network hiccup after the
   * third left the timetable half-moved with no record of which half. Here the
   * whole party is validated first, then written as ONE Firestore batch (or
   * one snapshot save in demo mode): either every card lands or none do.
   */
  moveSchedulesBatch: async (
    moves: Array<{ id: number; fields: Partial<FSchedule>; expectedRev?: number }>,
    /** حارسُ الكتابة (انظر ScheduleWriteGuard): يُستدعى لكل صفٍّ منقول على الأسبوع كما سيصير بعد النقل كلِّه. */
    guard?: ScheduleWriteGuard,
  ): Promise<FSchedule[]> => {
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const refs = moves.map(m => firestoreDb!.collection("schedules").doc(`schedule_${m.id}`));
      // A WriteBatch cannot carry a precondition, so the party moves inside a
      // transaction instead: every revision is compared against the same read
      // that the write is committed with, and the all-or-none promise is kept.
      const updated = await firestoreDb.runTransaction(async transaction => {
        const docs = await transaction.getAll(...refs);
        const updated: FSchedule[] = [];
        docs.forEach((doc, index) => {
          if (!doc.exists) throw new Error("الجدول غير موجود");
          const current = doc.data() as FSchedule;
          const expected = moves[index].expectedRev;
          if (expected !== undefined && Number(current.rev || 0) !== expected)
            throw new ScheduleRevisionConflict(current);
          updated.push({ ...current, ...moves[index].fields, rev: Number(current.rev || 0) + 1 });
        });
        const termIds = [...new Set([...updated.map(row => Number(row.AdTermId)), ...docs.map(doc => Number(doc.data()!.AdTermId))])];
        const [ledgers, barterSnaps] = await Promise.all([Promise.all(termIds.map(termId => transaction.get(firestoreDb!.collection("instructorRequestReservations").doc(String(termId))))),
          Promise.all(termIds.map(termId => transaction.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)]))))]);
        const windowsByTerm = new Map(termIds.map((termId, index) => [termId, hallBarterWindows(barterSnaps[index].docs.map(doc => doc.data() as HallBarterRequest))]));
        docs.forEach(doc => {
          const current = doc.data() as FSchedule;
          assertRequestReservationWrite(current, (ledgers[termIds.indexOf(Number(current.AdTermId))].data()?.entries || []).filter((entry: RequestReservation) => entry.offeringRowIds.includes(Number(current.id))));
        });
        updated.forEach(row => {
          if (scheduleViolatesApprovedBarterWindow(row, windowsByTerm.get(Number(row.AdTermId)) || [])) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
          assertRequestReservationWrite(row, ledgers[termIds.indexOf(Number(row.AdTermId))].data()?.entries || []);
        });
        if (guard) {
          const finalById = new Map(updated.map(row => [Number(row.id), row] as const));
          const currentById = new Map(docs.map(doc => [Number(doc.data()!.id), doc.data() as FSchedule] as const));
          for (const termId of termIds) {
            const week = (await termWeekInTransaction(transaction, termId)).map(row => finalById.get(Number(row.id)) || row);
            for (const row of updated.filter(item => Number(item.AdTermId) === termId)) await guard(week, row, currentById.get(Number(row.id)));
          }
        }
        updated.forEach((next, index) => transaction.set(refs[index], next));
        ledgers.forEach((ledger, at) => transaction.set(firestoreDb!.collection("instructorRequestReservations").doc(String(termIds[at])),
          { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 }));
        return updated;
      });
      invalidateSchedules();
      await Promise.all([...new Set(updated.map(row => Number(row.AdTermId)))].map(id => markRegistrationRunsStale(id)));
      return updated;
    }
    // Demo mode: verify everything — existence AND revision — before touching
    // anything, then one save. With a guard the check and the write share the term lock (as create/update do).
    const demoTerm = Number(db.schedules.find(row => row.id === moves[0]?.id)?.AdTermId || 0);
    return withSerialLock(`request-reservations:${demoTerm}`, async () => {
    for (const move of moves) {
      const idx = db.schedules.findIndex(s => s.id === move.id);
      if (idx === -1) throw new Error("الجدول غير موجود");
      if (move.expectedRev !== undefined && Number(db.schedules[idx].rev || 0) !== move.expectedRev)
        throw new ScheduleRevisionConflict(db.schedules[idx]);
    }
    for (const move of moves) {
      const current = db.schedules.find(row => row.id === move.id)!;
      const next = { ...current, ...move.fields };
      const windows = hallBarterWindows((db.hallBarterRequests || []).filter(item => Number(item.AdTermId) === Number(next.AdTermId)));
      if (scheduleViolatesApprovedBarterWindow(next, windows)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
      assertRequestReservationWrite(current, (db.instructorRequestReservationLedgers?.[String(current.AdTermId)] || []).filter(entry => entry.offeringRowIds.includes(Number(current.id))));
      assertRequestReservationWrite(next, db.instructorRequestReservationLedgers?.[String(move.fields.AdTermId || current.AdTermId)] || []);
    }
    if (guard) {
      const finalById = new Map(moves.map(move => { const current = db.schedules.find(row => row.id === move.id)!; return [move.id, hydrateSchedules([{ ...current, ...move.fields, rev: Number(current.rev || 0) + 1 } as FSchedule], db.courses, db.sections)[0]] as const; }));
      const termIds = [...new Set([...finalById.values()].map(row => Number(row.AdTermId)))];
      for (const termId of termIds) {
        const week = hydrateSchedules(db.schedules.filter(row => Number(row.AdTermId) === termId), db.courses, db.sections).map(row => finalById.get(Number(row.id)) || row);
        for (const row of [...finalById.values()].filter(item => Number(item.AdTermId) === termId)) await guard(week, row, db.schedules.find(item => item.id === row.id));
      }
    }
    const updated: FSchedule[] = [];
    for (const move of moves) {
      const idx = db.schedules.findIndex(s => s.id === move.id);
      db.schedules[idx] = { ...db.schedules[idx], ...move.fields, rev: Number(db.schedules[idx].rev || 0) + 1 };
      updated.push(db.schedules[idx]);
    }
    saveDatabase(); invalidateSchedules();
    await Promise.all([...new Set(updated.map(row => Number(row.AdTermId)))].map(id => markRegistrationRunsStale(id)));
    return updated;
    });
  },

  /**
   * ── تغييرٌ مركّب واحد: كلُّه أو لا شيء (G3) ─────────────────────────────────
   * إسناد/تبديل/استبدال شعبة «هيئة تدريسية» مع حفظ الموعد الجديد. الصفوف القانونية
   * تأتي من الفحص الجافّ لمساري الحفظ والتعديل (السياسة المركزية نفسها)، ثم يُعاد
   * هنا داخل المعاملة: المراجعات، وسجلّ حجوزات الطلبات، ونوافذ الاستعارة، وتعارضٌ
   * ماديّ على الأسبوع النهائي — ويُكتب الجميع معاً أو لا يُكتب شيء.
   */
  commitScheduleChangeSet: async (termId: number,
    operations: Array<{ kind: "create"; body: Omit<FSchedule, "id"> } | { kind: "update"; rowId: number; original: FSchedule; body: Partial<FSchedule> } | { kind: "delete"; rowId: number; original: FSchedule }>,
    normalize: (row: FSchedule) => FSchedule, placeholders: Set<number>,
    validateFinalWeek?: (rows: FSchedule[], week: FSchedule[]) => Promise<void>,
    /** طلباتٌ أكّد القسمُ تجاوزَ حجزها (overrideRequestHolds) — حجوز بقية الأساتذة تبقى حارسة. */
    reservationOwner: string | string[] = ""): Promise<{ rows: FSchedule[]; deletedIds: number[] }> => {
    const count = operations.filter(op => op.kind === "create").length;
    const firstId = firestoreDb && !demoSandboxContext.getStore() && count ? await reserveFirestoreIds("schedules", count) : 0;
    const compute = async (week: FSchedule[], entries: RequestReservation[], startId: number, windows: ApprovedHallWindow[]) => {
      const changed = new Set<number>();
      const written: FSchedule[] = [];
      let nextId = startId;
      for (const op of operations) {
        if (op.kind === "create") {
          const row = { ...op.body, id: nextId++, rev: 1 } as FSchedule;
          assertRequestReservationWrite(row, entries, reservationOwner);
          written.push(row);
          continue;
        }
        const live = week.find(row => Number(row.id) === op.rowId);
        if (!live || Number(live.rev || 0) !== Number(op.original.rev || 0)) throw new ScheduleRevisionConflict(live || op.original);
        changed.add(op.rowId);
        assertRequestReservationWrite(live, entries.filter(entry => entry.offeringRowIds.includes(op.rowId)), reservationOwner);
        if (op.kind === "update") {
          const row = { ...live, ...op.body, id: live.id, rev: Number(live.rev || 0) + 1 } as FSchedule;
          assertRequestReservationWrite(row, entries, reservationOwner);
          written.push(row);
        }
      }
      const finalWeek = [...week.filter(row => !changed.has(Number(row.id))), ...written];
      if (written.some(row => scheduleViolatesApprovedBarterWindow(row, windows)))
        throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
      const clashes = findConflicts(written.map(normalize), finalWeek.map(normalize), { placeholderInstructorIds: placeholders }).filter(isBlockingConflict);
      if (clashes.length) throw new RequestReservationConflict("تغيّر الجدول وظهر تعارض أثناء الحفظ. حدّث الجدول وأعد المحاولة.");
      if (validateFinalWeek) await validateFinalWeek(written, finalWeek);
      return { rows: written, finalWeek };
    };
    const deletedIds = operations.filter(op => op.kind === "delete").map(op => (op as any).rowId as number);
    let rows: FSchedule[];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      rows = await firestoreDb.runTransaction(async tx => {
        const [ledger, schedules, barterSnapshot] = await Promise.all([tx.get(ledgerRef),
          tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])),
          tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)]))]);
        const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        const planned = await compute(schedules.docs.map(doc => doc.data() as FSchedule), ledger.data()?.entries || [], firstId, windows);
        deletedIds.forEach(id => tx.delete(firestoreDb!.collection("schedules").doc(`schedule_${id}`)));
        planned.rows.forEach(row => tx.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`), row));
        tx.set(ledgerRef, { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 });
        return planned.rows;
      }, { maxAttempts: 20 });
    } else {
      rows = await withSerialLock(`request-reservations:${termId}`, async () => {
        const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === termId));
        const planned = await compute(db.schedules.filter(row => Number(row.AdTermId) === termId),
          db.instructorRequestReservationLedgers?.[String(termId)] || [], Math.max(0, ...db.schedules.map(row => Number(row.id))) + 1, windows);
        db.schedules = [...db.schedules.filter(row => Number(row.AdTermId) !== termId), ...planned.finalWeek];
        saveDatabase();
        return planned.rows;
      });
    }
    invalidateSchedules(); invalidateReference(REFERENCE_KEYS.scheduleCount);
    await markRegistrationRunsStale(termId);
    return { rows, deletedIds };
  },

  /** `expectedRev`: الإصدارُ الذي رآه صاحبُ الحذف؛ إن تغيّر الصفّ منذئذٍ لا يُحذف ويُرفع ScheduleRevisionConflict. */
  deleteSchedule: async (id: number, reservationOwner: string | string[] = "", expectedRev?: number): Promise<void> => {
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const old = await firestoreDb.collection("schedules").doc(`schedule_${id}`).get();
      const termId = old.exists ? Number((old.data() as FSchedule).AdTermId) : undefined;
      await firestoreDb.runTransaction(async tx => {
        const ref = firestoreDb!.collection("schedules").doc(`schedule_${id}`);
        const live = await tx.get(ref);
        if (!live.exists) return;
        if (expectedRev !== undefined && Number((live.data() as FSchedule).rev || 0) !== expectedRev) throw new ScheduleRevisionConflict(live.data() as FSchedule);
        const ledgerRef = firestoreDb!.collection("instructorRequestReservations").doc(String(live.data()!.AdTermId));
        const ledger = await tx.get(ledgerRef);
        // Deleting an unrelated booking is safe; claiming a section is a reviewable decision.
        const offeringHolds = (ledger.data()?.entries || []).filter((entry: RequestReservation) => entry.offeringRowIds.includes(id));
        assertRequestReservationWrite(live.data() as FSchedule, offeringHolds, reservationOwner);
        tx.delete(ref);
        tx.set(ledgerRef, { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 });
      });
      invalidateSchedules();
      await markRegistrationRunsStale(termId);
      return;
    }
    const old = db.schedules.find(s => s.id === id);
    if (old && expectedRev !== undefined && Number(old.rev || 0) !== expectedRev) throw new ScheduleRevisionConflict(old);
    if (old) assertRequestReservationWrite(old, (db.instructorRequestReservationLedgers?.[String(old.AdTermId)] || []).filter(entry => entry.offeringRowIds.includes(id)), reservationOwner);
    db.schedules = db.schedules.filter(s => s.id !== id);
    saveDatabase(); invalidateSchedules();
    await markRegistrationRunsStale(old ? Number(old.AdTermId) : undefined);
  },

  // Copy Schedule (atomic transaction / batch write)
  copySchedule: async (collegeId: number, sectionId: number, fromTermId: number, toTermId: number): Promise<number> => {
    invalidateSchedules();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      // FSchedule has no Section/College FK in legacy SQL. Resolve those values through
      // the current Course -> Section relationship before filtering/copying.
      const [source, target] = await Promise.all([
        Repository.getSchedulesByScope({ collegeId, sectionId, termId: fromTermId }, { fresh: true }),
        Repository.getSchedulesByScope({ collegeId, sectionId, termId: toTermId }, { fresh: true })
      ]);
      if (target.length) return -1;
      if (source.length === 0) return 0;

      // Keep the legacy transfer all-or-nothing. A single Firestore batch supports 500 writes.
      if (source.length > 499) throw new Error("تعذر نسخ الجدول دفعة واحدة");
      const firstId = await reserveFirestoreIds("schedules", source.length);
      await firestoreDb.runTransaction(async batch => {
      const ledgerRef = firestoreDb!.collection("instructorRequestReservations").doc(String(toTermId));
      const [ledger, barterSnapshot] = await Promise.all([batch.get(ledgerRef), batch.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [Number(toTermId), String(toTermId)]))]);
      const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
      source.forEach(row => { const next = { ...row, id: undefined, AdTermId: toTermId }; if (scheduleViolatesApprovedBarterWindow(next, windows)) throw new RequestReservationConflict("يتعذر نسخ موعد إلى نافذة استعارة قاعة معتمدة."); assertRequestReservationWrite(next, ledger.data()?.entries || []); });
      source.forEach((row, index) => {
        const nextId = firstId + index;
        batch.set(firestoreDb!.collection("schedules").doc(`schedule_${nextId}`), {
          ...row,
          id: nextId,
          AdTermId: toTermId
        });
      });
      batch.set(ledgerRef, { entries: ledger.data()?.entries || [], serial: Number(ledger.data()?.serial || 0) + 1 });
      });
      invalidateSchedules();
      await markRegistrationRunsStale(toTermId);
      return source.length;
    }

    const hydrated = hydrateSchedules(db.schedules, db.courses, db.sections);
    const targetExists = hydrated.some(row => row.AdSectionId === sectionId && row.AdTermId === toTermId);
    if (targetExists) return -1;

    const source = hydrated.filter(
      row => row.AdCollegeId === collegeId && row.AdSectionId === sectionId && row.AdTermId === fromTermId
    );
    if (source.length === 0) return 0;

    const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === Number(toTermId)));
    source.forEach(row => { const next = { ...row, id: undefined, AdTermId: toTermId }; if (scheduleViolatesApprovedBarterWindow(next, windows)) throw new RequestReservationConflict("يتعذر نسخ موعد إلى نافذة استعارة قاعة معتمدة."); assertRequestReservationWrite(next, db.instructorRequestReservationLedgers?.[String(toTermId)] || []); });
    let nextId = db.schedules.length > 0 ? Math.max(...db.schedules.map(row => row.id)) + 1 : 1;
    for (const row of source) db.schedules.push({ ...row, id: nextId++, AdTermId: toTermId });
    saveDatabase();
    await markRegistrationRunsStale(toTermId);
    return source.length;
  },

  // Smart workspace: additive versions, drafts, comments and publication state.
  createScheduleVersion: async (entry: Omit<ScheduleVersion, "id" | "createdAt" | "scopeKey">): Promise<ScheduleVersion> => {
    const row: ScheduleVersion = {
      ...entry,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      scopeKey: `${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`,
      // Stored beside the rows so the history list can say "٤١ موعداً" without
      // reading the snapshot it counted.
      rowCount: entry.rows.length,
      rows: entry.rows.map(item => ({ ...item }))
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleVersions").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleVersions)) db.scheduleVersions = [];
    db.scheduleVersions.unshift(row);
    if (db.scheduleVersions.length > 500) db.scheduleVersions.length = 500;
    saveDatabase();
    return row;
  },

  getScheduleVersions: async (collegeId: number, sectionId: number, termId: number, limit = 60): Promise<ScheduleVersion[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 60));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /**
       * Light, and sorted here — never by the database.
       *
       * Every version document embeds a complete copy of the department's term.
       * The list used to ask Firestore for `orderBy("createdAt", "desc")`; the
       * production database (Enterprise edition) found no index to sort with,
       * sorted the matching documents in memory and failed for a department
       * with many versions: «RESOURCE_EXHAUSTED … 128.29 MiB when the limit is
       * 128.00 MiB» — a 500 under «قراءة القرار» and under «مسح الجدول».
       *
       * Now the query filters by scope and selects the metadata fields only;
       * there is no orderBy, so nothing is sorted in Firestore's memory and no
       * composite index has to exist. Ordering and the limit happen in Node on
       * a few hundred one-line records (see utils/scheduleVersionList).
       *
       * `select` trims what travels, not what is billed: Enterprise charges the
       * whole document. So the light records are remembered and each call asks
       * only for what is new, checked against the live count (versionListCache).
       */
      const scope = firestoreDb.collection("scheduleVersions").where("scopeKey", "==", scopeKey);
      const light = async (query: typeof scope) =>
        (await query.select(...VERSION_META_FIELDS).get()).docs.map(doc => normalizeVersionMeta(doc.data(), doc.id));
      return newestVersions(await readVersionList(scopeKey, {
        all: () => light(scope),
        since: createdAt => light(scope.where("createdAt", ">", createdAt)),
        count: async () => Number((await scope.count().get()).data().count || 0),
      }), safeLimit);
    }
    return newestVersions((db.scheduleVersions || []).filter(row => row?.scopeKey === scopeKey).map(row => normalizeVersionMeta(row)), safeLimit);
  },

  /**
   * The last few publications **with their snapshots attached**.
   *
   * The list read above strips `rows` on purpose — a version embeds a complete
   * copy of the term, and sixty of them is megabytes to draw sixty labels. One
   * question needs the snapshots: what happened to a single appointment over
   * time. It is answered from a deliberately short tail, because a lecture's
   * story is told by its recent publications and not by every one since 2016.
   *
   * Two steps, for the same reason as the list: the newest ids are chosen from
   * the light records, then exactly those documents are fetched by id. A query
   * never holds the heavy documents for a sort.
   */
  getScheduleVersionsWithRows: async (
    collegeId: number, sectionId: number, termId: number, limit = 12,
  ): Promise<ScheduleVersion[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    const safeLimit = Math.max(1, Math.min(24, Number(limit) || 12));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const newest = await Repository.getScheduleVersions(collegeId, sectionId, termId, safeLimit);
      if (!newest.length) return [];
      const collection = firestoreDb.collection("scheduleVersions");
      const docs = await firestoreDb.getAll(...newest.map(version => collection.doc(version.id)));
      return newestVersions(docs.filter(doc => doc.exists).map(doc => normalizeVersionMeta(doc.data(), doc.id)), safeLimit);
    }
    return newestVersions((db.scheduleVersions || []).filter(row => row?.scopeKey === scopeKey).map(row => normalizeVersionMeta(row)), safeLimit);
  },

  /**
   * The scope as it stood right after the change a version protects. Written
   * once the change has succeeded, so a later restore can tell «nothing else
   * happened since» from «these edits would be erased».
   */
  setScheduleVersionBase: async (id: string, base: { baseFingerprint: string; baseSignatures: Record<string, string> }): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleVersions").doc(id).set(base, { merge: true });
      return;
    }
    const row = (db.scheduleVersions || []).find(item => item.id === id);
    if (!row) return;
    Object.assign(row, base);
    saveDatabase();
  },

  getScheduleVersionById: async (id: string): Promise<ScheduleVersion | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleVersions").doc(id).get();
      return doc.exists ? doc.data() as ScheduleVersion : undefined;
    }
    return (db.scheduleVersions || []).find(row => row.id === id);
  },

  createOpenDecision: async (entry: Omit<ScheduleOpenDecision, "id" | "createdAt" | "updatedAt" | "scopeKey" | "status"> & { status?: ScheduleOpenDecision["status"] }): Promise<ScheduleOpenDecision> => {
    const now = new Date().toISOString();
    const row: ScheduleOpenDecision = {
      ...entry,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      scopeKey: `${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`,
      status: entry.status || "open",
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleOpenDecisions").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleOpenDecisions)) db.scheduleOpenDecisions = [];
    db.scheduleOpenDecisions.unshift(row);
    if (db.scheduleOpenDecisions.length > 2500) db.scheduleOpenDecisions.length = 2500;
    saveDatabase();
    return row;
  },

  getOpenDecisions: async (collegeId: number, sectionId: number, termId: number, limit = 100): Promise<ScheduleOpenDecision[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    const safeLimit = Math.max(1, Math.min(250, Number(limit) || 100));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleOpenDecisions").where("scopeKey", "==", scopeKey).limit(safeLimit).get();
      return snap.docs.map(doc => doc.data() as ScheduleOpenDecision).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    }
    return (db.scheduleOpenDecisions || []).filter(row => row.scopeKey === scopeKey).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,safeLimit);
  },

  updateOpenDecision: async (id: string, fields: Partial<Pick<ScheduleOpenDecision, "title" | "detail" | "owner" | "dueAt" | "priority" | "status">>): Promise<ScheduleOpenDecision> => {
    const updatedAt = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleOpenDecisions").doc(id);
      const doc = await ref.get();
      if (!doc.exists) throw new Error("القرار غير موجود");
      await ref.update({ ...fields, updatedAt });
      return { ...(doc.data() as ScheduleOpenDecision), ...fields, updatedAt };
    }
    if (!Array.isArray(db.scheduleOpenDecisions)) db.scheduleOpenDecisions = [];
    const index = db.scheduleOpenDecisions.findIndex(row => row.id === id);
    if (index < 0) throw new Error("القرار غير موجود");
    db.scheduleOpenDecisions[index] = { ...db.scheduleOpenDecisions[index], ...fields, updatedAt };
    saveDatabase();
    return db.scheduleOpenDecisions[index];
  },


  /* ── الإعلانات والجمهور ─────────────────────────────────────────────────────
   * مجموعاتٌ خاصة بالإدارة: الحملات والصور والعدّادات اليومية ونبض الزوار.
   * العدّاداتُ تُكتب دفعاتٍ مجمَّعة (انظر server/adsStore) لا مرةً لكل ظهور. */
  listAdCampaigns: async (): Promise<AdCampaign[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("adCampaigns").limit(500).get();
      return snap.docs.map(doc => doc.data() as AdCampaign);
    }
    return [...(db.adCampaigns || [])];
  },
  /** طلباتُ الحملات من ملف الشراكة (بيانات تواصلٍ للإدارة وحدها). الأحدث أولاً. */
  listAdLeads: async (): Promise<AdLead[]> => {
    const rows = firestoreDb && !demoSandboxContext.getStore()
      ? (await firestoreDb.collection("adLeads").orderBy("createdAt", "desc").limit(300).get()).docs.map(doc => doc.data() as AdLead)
      : [...(db.adLeads || [])];
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },
  createAdLead: async (entry: Omit<AdLead, "id" | "createdAt" | "status">): Promise<AdLead> => {
    const row: AdLead = { ...entry, id: randomUUID(), createdAt: new Date().toISOString(), status: "new" };
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("adLeads").doc(row.id).set(row); return row; }
    db.adLeads = [row, ...(db.adLeads || [])];
    saveDatabase();
    return row;
  },
  /* طلباتُ الاستعراض من صفحة الهبوط: تُكتب وتُقرأ خارج صندوق العرض التجريبي دائماً،
     فطلبُ زائرٍ يحمل جلسةً تجريبية لا يضيع في صندوقه، ولا يرى صندوقٌ تجريبيٌّ بياناتِ أحد. */
  listLandingInquiries: async (limit = 100): Promise<LandingInquiry[]> => demoSandboxContext.exit(async () => {
    const rows = firestoreDb
      ? (await firestoreDb.collection("landingInquiries").orderBy("createdAt", "desc").limit(limit).get()).docs.map(doc => doc.data() as LandingInquiry)
      : [...(db.landingInquiries || [])];
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
  }),
  createLandingInquiry: async (entry: Omit<LandingInquiry, "id" | "createdAt" | "status">): Promise<LandingInquiry> => demoSandboxContext.exit(async () => {
    const row: LandingInquiry = { ...entry, id: randomUUID(), createdAt: new Date().toISOString(), status: "new" };
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("landingInquiries").doc(row.id).set(row); return row; }
    db.landingInquiries = [row, ...(db.landingInquiries || [])].slice(0, 2000);
    saveDatabase();
    return row;
  }),
  /** يضع الطلب «تم التواصل» بتحديث حقلين وحدهما. false إن لم يوجد. */
  markAdLeadContacted: async (id: string, at: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("adLeads").doc(id);
      const snap = await ref.get();
      if (!snap.exists) return false;
      await ref.update({ status: "contacted", contactedAt: at });
      return true;
    }
    const row = (db.adLeads || []).find(item => item.id === id);
    if (!row) return false;
    row.status = "contacted"; row.contactedAt = at;
    saveDatabase();
    return true;
  },
  saveAdCampaign: async (row: AdCampaign): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("adCampaigns").doc(row.id).set(row); return; }
    db.adCampaigns = [...(db.adCampaigns || []).filter(item => item.id !== row.id), row];
    saveDatabase();
  },
  /** حجزٌ ذرّي لإرسالٍ بريدي: يكتب حقل mailLog وحده (لا يمسح تعديلاً متزامناً)، ويعيد false إن سبق إرسالُ المفتاح نفسه. force يتجاوز التحقق (إرسالٌ يدوي صريح). */
  claimAdMail: async (id: string, kind: "weekly" | "renewal", key: string, patch: { weekly?: string; renewal?: string }, force = false): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("adCampaigns").doc(id);
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return false;
        const log = ((snap.data() as AdCampaign).mailLog || {}) as { weekly?: string; renewal?: string };
        if (!force && log[kind] === key) return false;
        tx.update(ref, { mailLog: { ...log, ...patch } });
        return true;
      });
    }
    const row = (db.adCampaigns || []).find(item => item.id === id);
    if (!row) return false;
    if (!force && row.mailLog?.[kind] === key) return false;
    row.mailLog = { ...(row.mailLog || {}), ...patch };
    saveDatabase();
    return true;
  },
  /** يسجّل تبليغَ الشركة عن استعمال الكود في يوم (إدخالٌ لكل يوم، حدٌّ ٢٠٠)، بمعاملةٍ تكتب redemptions وحده. */
  reportAdRedemption: async (id: string, day: string, count: number): Promise<boolean> => {
    const apply = (list: AdCampaign["redemptions"]) => [...(list || []).filter(r => r.day !== day), { day, count, at: new Date().toISOString() }].sort((a, b) => a.day.localeCompare(b.day)).slice(-400);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("adCampaigns").doc(id);
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return false;
        tx.update(ref, { redemptions: apply((snap.data() as AdCampaign).redemptions) });
        return true;
      });
    }
    const row = (db.adCampaigns || []).find(item => item.id === id);
    if (!row) return false;
    row.redemptions = apply(row.redemptions);
    saveDatabase();
    return true;
  },
  deleteAdCampaign: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const creatives = await firestoreDb.collection("adCreatives").where("campaignId", "==", id).get();
      const batch = firestoreDb.batch();
      creatives.docs.forEach(doc => batch.delete(doc.ref));
      batch.delete(firestoreDb.collection("adCampaigns").doc(id));
      await batch.commit();
      return;
    }
    db.adCampaigns = (db.adCampaigns || []).filter(item => item.id !== id);
    db.adCreatives = (db.adCreatives || []).filter(item => item.campaignId !== id);
    saveDatabase();
  },
  getAdCreative: async (id: string): Promise<AdCreative | null> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("adCreatives").doc(id).get();
      return doc.exists ? (doc.data() as AdCreative) : null;
    }
    return (db.adCreatives || []).find(item => item.id === id) || null;
  },
  /** رؤوسُ الصور بلا بياناتها: القوائم لا تحمل مئات الكيلوبايتات. */
  listAdCreativeHeads: async (campaignId?: string): Promise<Array<Omit<AdCreative, "data">>> => {
    const strip = (row: AdCreative): Omit<AdCreative, "data"> => { const { data: _data, ...head } = row; return head; };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const query = campaignId ? firestoreDb.collection("adCreatives").where("campaignId", "==", campaignId) : firestoreDb.collection("adCreatives");
      const snap = await query.limit(1000).get();
      return snap.docs.map(doc => strip(doc.data() as AdCreative));
    }
    return (db.adCreatives || []).filter(item => !campaignId || item.campaignId === campaignId).map(strip);
  },
  saveAdCreative: async (row: AdCreative): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("adCreatives").doc(row.id).set(row); return; }
    db.adCreatives = [...(db.adCreatives || []).filter(item => item.id !== row.id), row];
    saveDatabase();
  },
  deleteAdCreative: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("adCreatives").doc(id).delete(); return; }
    db.adCreatives = (db.adCreatives || []).filter(item => item.id !== id);
    saveDatabase();
  },
  /** يضيف فروقاتٍ إلى عدّادات الأيام دفعةً واحدة (increment ذرّي في Firestore). */
  addAdStats: async (deltas: Array<Omit<AdStatsDay, "id">>): Promise<void> => {
    if (!deltas.length) return;
    const idOf = (row: Omit<AdStatsDay, "id">) => `${row.campaignId}_${row.creativeId}_${row.day}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      for (let i = 0; i < deltas.length; i += 400) {
        const batch = firestoreDb.batch();
        for (const row of deltas.slice(i, i + 400)) {
          batch.set(firestoreDb.collection("adStats").doc(idOf(row)), {
            id: idOf(row), campaignId: row.campaignId, creativeId: row.creativeId, day: row.day,
            impressions: FieldValue.increment(row.impressions), uniques: FieldValue.increment(row.uniques),
            clicks: FieldValue.increment(row.clicks), filteredClicks: FieldValue.increment(row.filteredClicks),
            ...(row.reach ? { reach: FieldValue.increment(row.reach) } : {}),
          }, { merge: true });
        }
        await batch.commit();
      }
      return;
    }
    const list = db.adStats || (db.adStats = []);
    for (const row of deltas) {
      const id = idOf(row);
      const found = list.find(item => item.id === id);
      if (found) { found.impressions += row.impressions; found.uniques += row.uniques; found.clicks += row.clicks; found.filteredClicks += row.filteredClicks; if (row.reach) found.reach = (found.reach || 0) + row.reach; }
      else list.push({ ...row, id });
    }
    saveDatabase();
  },
  listAdStats: async (campaignId?: string): Promise<AdStatsDay[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const query = campaignId ? firestoreDb.collection("adStats").where("campaignId", "==", campaignId) : firestoreDb.collection("adStats");
      const snap = await query.limit(20000).get();
      return snap.docs.map(doc => doc.data() as AdStatsDay);
    }
    return (db.adStats || []).filter(item => !campaignId || item.campaignId === campaignId);
  },
  addAudienceDay: async (day: string, delta: Omit<AudienceDay, "id" | "day">): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const inc = (map: Record<string, number>) => Object.fromEntries(Object.entries(map).map(([key, value]) => [key, FieldValue.increment(value)]));
      await firestoreDb.collection("audienceDaily").doc(day).set({
        id: day, day, visits: inc(delta.visits), hours: inc(delta.hours),
        returning: FieldValue.increment(delta.returning), fresh: FieldValue.increment(delta.fresh),
        mobile: FieldValue.increment(delta.mobile), desktop: FieldValue.increment(delta.desktop), installed: FieldValue.increment(delta.installed),
      }, { merge: true });
      return;
    }
    const list = db.audienceDaily || (db.audienceDaily = []);
    let row = list.find(item => item.id === day);
    if (!row) { row = { id: day, day, visits: {}, returning: 0, fresh: 0, mobile: 0, desktop: 0, installed: 0, hours: {} }; list.push(row); }
    for (const [key, value] of Object.entries(delta.visits)) row.visits[key] = (row.visits[key] || 0) + value;
    for (const [key, value] of Object.entries(delta.hours)) row.hours[key] = (row.hours[key] || 0) + value;
    row.returning += delta.returning; row.fresh += delta.fresh; row.mobile += delta.mobile; row.desktop += delta.desktop; row.installed += delta.installed;
    saveDatabase();
  },
  listAudienceDays: async (limit = 400): Promise<AudienceDay[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("audienceDaily").orderBy("day", "desc").limit(limit).get();
      return snap.docs.map(doc => doc.data() as AudienceDay).sort((a, b) => a.day.localeCompare(b.day));
    }
    return [...(db.audienceDaily || [])].sort((a, b) => a.day.localeCompare(b.day)).slice(-limit);
  },
  getTrialCompanies: async (): Promise<Array<{ name: string; campaignId: string }>> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("adSettings").doc("trials").get();
      const map = ((doc.data() as any)?.items || {}) as Record<string, { name: string; campaignId: string }>;
      return Object.values(map).filter(item => item && item.name);
    }
    return [...(db.adTrialCompanies || [])];
  },
  /** يسجّل أن شركةً استهلكت تجربتها. لا يُستبدل تسجيلٌ قائم (الأول يبقى). */
  addTrialCompany: async (name: string, campaignId: string): Promise<void> => {
    if (!name) return;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* مفتاح الحقل مشفَّر: اسم الشركة قد يحمل نقطةً أو رموزاً لا تصلح اسم حقلٍ في Firestore. */
      const key = Buffer.from(name, "utf8").toString("base64url");
      const ref = firestoreDb.collection("adSettings").doc("trials");
      await firestoreDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        const items = ((doc.data() as any)?.items || {}) as Record<string, unknown>;
        if (!items[key]) tx.set(ref, { items: { ...items, [key]: { name, campaignId } } }, { merge: true });
      });
      return;
    }
    const list = db.adTrialCompanies || (db.adTrialCompanies = []);
    if (!list.some(item => item.name === name)) { list.push({ name, campaignId }); saveDatabase(); }
  },
  /** سرُّ توقيع الكوبونات الفريدة: يُولَّد عند أول طلب ويبقى (تغييره يُبطل ما صدر). */
  getAdCouponSecret: async (): Promise<string> => {
    const fresh = () => randomBytes(32).toString("base64url");
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("adSettings").doc("couponSecret");
      return firestoreDb.runTransaction(async tx => {
        const doc = await tx.get(ref);
        const have = String((doc.data() as any)?.secret || "");
        if (have) return have;
        const secret = fresh();
        tx.set(ref, { secret, createdAt: new Date().toISOString() });
        return secret;
      });
    }
    if (!db.adCouponSecret) { db.adCouponSecret = fresh(); saveDatabase(); }
    return db.adCouponSecret;
  },
  /** يسجّل استعمال كوبون. true إن كان أول استعمال، false إن سبق (الاستعمال مرةً واحدة، ذرّياً). */
  redeemAdCoupon: async (campaignId: string, code: string, day: string): Promise<boolean> => {
    const row = { campaignId, code, day, at: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      try { await firestoreDb.collection("adCouponUses").doc(`${campaignId}_${code}`).create(row); return true; }
      catch (error: any) { if (error?.code === 6 || /already exists/i.test(String(error?.message))) return false; throw error; }
    }
    const list = db.adCouponUses || (db.adCouponUses = []);
    if (list.some(item => item.campaignId === campaignId && item.code === code)) return false;
    list.push(row);
    saveDatabase();
    return true;
  },
  hasAdCouponUse: async (campaignId: string, code: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) return (await firestoreDb.collection("adCouponUses").doc(`${campaignId}_${code}`).get()).exists;
    return (db.adCouponUses || []).some(item => item.campaignId === campaignId && item.code === code);
  },
  /** كم كوبوناً فريداً استُعمل في هذه الحملة، وفي أي أيام (بلا الأكواد). */
  listAdCouponUseDays: async (campaignId: string): Promise<string[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) return (await firestoreDb.collection("adCouponUses").where("campaignId", "==", campaignId).limit(5000).get()).docs.map(d => String((d.data() as any).day));
    return (db.adCouponUses || []).filter(item => item.campaignId === campaignId).map(item => item.day);
  },
  /** روابط ملف الشراكة الخاصة بالشركات، الأحدث أولاً. */
  listPartnerLinks: async (): Promise<PartnerLink[]> => {
    const rows = firestoreDb && !demoSandboxContext.getStore()
      ? (await firestoreDb.collection("partnerLinks").limit(500).get()).docs.map(doc => doc.data() as PartnerLink)
      : [...(db.partnerLinks || [])];
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },
  createPartnerLink: async (entry: { company: string; token: string; expiresAt?: string; category?: string; seasons?: string[] }): Promise<PartnerLink> => {
    const row: PartnerLink = { id: randomUUID(), company: entry.company, ...(entry.category ? { category: entry.category } : {}), ...(entry.seasons?.length ? { seasons: entry.seasons } : {}), token: entry.token, createdAt: new Date().toISOString(), ...(entry.expiresAt ? { expiresAt: entry.expiresAt } : {}), opens: 0, openDays: {} };
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("partnerLinks").doc(row.id).set(row); return row; }
    db.partnerLinks = [row, ...(db.partnerLinks || [])];
    saveDatabase();
    return row;
  },
  /** يوقف رابطاً بعينه دون غيره. false إن لم يوجد. */
  revokePartnerLink: async (id: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("partnerLinks").doc(id);
      const snap = await ref.get();
      if (!snap.exists) return false;
      await ref.update({ revoked: true });
      return true;
    }
    const row = (db.partnerLinks || []).find(item => item.id === id);
    if (!row) return false;
    row.revoked = true;
    saveDatabase();
    return true;
  },
  /** يسجّل فتحةً: العدّاد، وأول فتح وآخره، وفتحات اليوم (بتوقيت الكويت). */
  recordPartnerOpen: async (id: string, day: string, atIso: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("partnerLinks").doc(id);
      await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return;
        const row = snap.data() as PartnerLink;
        tx.update(ref, { opens: FieldValue.increment(1), lastOpenAt: atIso, ...(row.firstOpenAt ? {} : { firstOpenAt: atIso }), [`openDays.${day}`]: FieldValue.increment(1) });
      });
      return;
    }
    const row = (db.partnerLinks || []).find(item => item.id === id);
    if (!row) return;
    row.opens = (row.opens || 0) + 1;
    row.lastOpenAt = atIso;
    if (!row.firstOpenAt) row.firstOpenAt = atIso;
    row.openDays = { ...(row.openDays || {}), [day]: ((row.openDays || {})[day] || 0) + 1 };
    saveDatabase();
  },

  createClientTelemetry: async (entries: Array<Omit<ClientTelemetryEntry, "id" | "timestamp"> & { timestamp?: string }>): Promise<number> => {
    const rows: ClientTelemetryEntry[] = entries.slice(0, 30).map(entry => ({
      ...entry,
      id: randomUUID(),
      timestamp: entry.timestamp || new Date().toISOString(),
      breadcrumbs: Array.isArray(entry.breadcrumbs) ? entry.breadcrumbs.slice(-12) : undefined,
      // Experience telemetry is evidence for debugging, not a permanent user
      // history. Firestore removes it after thirty days; the UI only reads 14.
      expiresAtTtl: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    }));
    if (!rows.length) return 0;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const batch = firestoreDb.batch();
      rows.forEach(row => batch.set(firestoreDb!.collection("clientTelemetry").doc(row.id), row));
      await batch.commit();
      return rows.length;
    }
    if (!Array.isArray(db.clientTelemetry)) db.clientTelemetry = [];
    db.clientTelemetry.unshift(...rows);
    if (db.clientTelemetry.length > 4000) db.clientTelemetry.length = 4000;
    saveDatabase();
    return rows.length;
  },

  getClientTelemetry: async (collegeId: number, sectionId: number, limit = 800): Promise<ClientTelemetryEntry[]> => {
    const safeLimit = Math.max(1, Math.min(1500, Number(limit) || 800));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("clientTelemetry").where("AdSectionId", "==", sectionId).orderBy("timestamp", "desc").limit(safeLimit).get();
      return snap.docs.map(doc => doc.data() as ClientTelemetryEntry)
        .filter(row => !collegeId || Number(row.AdCollegeId) === collegeId)
        .sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
    }
    return (db.clientTelemetry || []).filter(row => (!collegeId || Number(row.AdCollegeId) === collegeId) && Number(row.AdSectionId) === sectionId)
      .sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).slice(0,safeLimit);
  },

  createScheduleDraft: async (entry: Omit<ScheduleDraft, "id" | "createdAt" | "updatedAt" | "scopeKey" | "status"> & { status?: ScheduleDraft["status"] }): Promise<ScheduleDraft> => {
    const now = new Date().toISOString();
    const row: ScheduleDraft = {
      ...entry,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      scopeKey: `${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`,
      status: entry.status || "draft",
      rows: entry.rows.map(item => ({ ...item }))
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleDrafts").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleDrafts)) db.scheduleDrafts = [];
    db.scheduleDrafts.unshift(row);
    if (db.scheduleDrafts.length > 250) db.scheduleDrafts.length = 250;
    saveDatabase();
    return row;
  },

  updateScheduleDraft: async (id: string, fields: Partial<Pick<ScheduleDraft, "name" | "status" | "rows" | "publishedAt">>): Promise<ScheduleDraft> => {
    const updatedAt = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleDrafts").doc(id);
      const doc = await ref.get();
      if (!doc.exists) throw new Error("المسودة غير موجودة");
      const current = doc.data() as ScheduleDraft;
      const next: ScheduleDraft = { ...current, ...fields, updatedAt, rows: fields.rows ? fields.rows.map(item=>({...item})) : current.rows };
      await ref.set(next);
      return next;
    }
    if (!Array.isArray(db.scheduleDrafts)) db.scheduleDrafts = [];
    const index = db.scheduleDrafts.findIndex(row => row.id === id);
    if (index < 0) throw new Error("المسودة غير موجودة");
    db.scheduleDrafts[index] = { ...db.scheduleDrafts[index], ...fields, updatedAt, rows: fields.rows ? fields.rows.map(item=>({...item})) : db.scheduleDrafts[index].rows };
    saveDatabase();
    return db.scheduleDrafts[index];
  },

  getScheduleDrafts: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleDraft[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleDrafts").where("scopeKey", "==", scopeKey).limit(100).get();
      return snap.docs.map(doc=>doc.data() as ScheduleDraft).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    }
    return (db.scheduleDrafts || []).filter(row=>row.scopeKey===scopeKey).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  },

  /**
   * ختمُ الورقة المطبوعة (utils/reportStamp): سجلٌّ لكل رمز، مفتاحُه الرمز نفسه.
   * الرمزُ مشتقٌّ من مضمون الورقة، فطباعةٌ ثانية للمضمون نفسه تكتب السجلَّ نفسه.
   */
  getReportStamp: async (code: string): Promise<ReportStampRecord | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("reportStamps").doc(code).get();
      return doc.exists ? (doc.data() as ReportStampRecord) : undefined;
    }
    return (db.reportStamps || []).find(item => item.code === code);
  },
  saveReportStamp: async (record: ReportStampRecord): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("reportStamps").doc(record.code).set(record);
      return;
    }
    const list = db.reportStamps || (db.reportStamps = []);
    const index = list.findIndex(item => item.code === record.code);
    if (index >= 0) list[index] = record; else list.unshift(record);
    if (list.length > 2000) list.length = 2000;
    saveDatabase();
  },
  getScheduleDraftById: async (id: string): Promise<ScheduleDraft | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleDrafts").doc(id).get();
      return doc.exists ? doc.data() as ScheduleDraft : undefined;
    }
    return (db.scheduleDrafts || []).find(row => row.id === id);
  },

  // --- Inter-college passive hall barter ------------------------------------

  createHallBarterRequest: async (entry: Omit<HallBarterRequest, "id" | "createdAt" | "updatedAt" | "status">): Promise<HallBarterRequest> => {
    const now = new Date().toISOString();
    const row: HallBarterRequest = { ...entry, id: randomUUID(), createdAt: now, updatedAt: now, status: "pending" };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("hallBarterRequests").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.hallBarterRequests)) db.hallBarterRequests = [];
    db.hallBarterRequests.unshift(row);
    if (db.hallBarterRequests.length > 4000) db.hallBarterRequests.length = 4000;
    saveDatabase();
    return row;
  },

  getHallBarterRequestById: async (id: string): Promise<HallBarterRequest | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("hallBarterRequests").doc(id).get();
      return doc.exists ? doc.data() as HallBarterRequest : undefined;
    }
    return (db.hallBarterRequests || []).find(row => row.id === id);
  },

  getHallBarterRequests: async (termId: number): Promise<HallBarterRequest[]> => {
    const keep = (row: HallBarterRequest) => !termId || Number(row.AdTermId) === Number(termId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const query = termId
        ? firestoreDb.collection("hallBarterRequests").where("AdTermId", "==", termId)
        : firestoreDb.collection("hallBarterRequests");
      const snap = await query.limit(1000).get();
      return snap.docs.map(doc => doc.data() as HallBarterRequest).filter(keep)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.hallBarterRequests || []).filter(keep).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  updateHallBarterRequest: async (id: string, fields: Partial<Pick<HallBarterRequest, "status" | "respondedAt" | "responderUserId" | "responderName" | "cancelReason">>, expectedStatus: HallBarterRequest["status"]): Promise<HallBarterRequest> => {
    const updatedAt = new Date().toISOString();
    const conflictForApproval = (current: HallBarterRequest, all: HallBarterRequest[], reservations: RequestReservation[], schedules: FSchedule[]) => {
      const target = { ...current, status: "approved" } as ApprovedHallWindow;
      const sameRoom = (other: HallBarterRequest) => approvedBarterWindowMatchesSchedule({ roomId: other.roomId, AdRoomCode: other.roomCode, AdRoomHall: other.roomHall } as Partial<FSchedule>, target);
      if (fields.status === "approved" && reservations.some(entry => approvedBarterWindowMatchesSchedule({ roomId: entry.room?.roomId, AdRoomCode: entry.room?.room, AdRoomHall: entry.room?.hall, companionRoomId: entry.room?.companionRoomId } as Partial<FSchedule>, target)
        && (entry.collegeId !== Number(current.requesterCollegeId) || entry.sectionId !== Number(current.requesterSectionId))
        && entry.slots.some(slot => slot.day === current.day && clockRangesOverlap(slot.start, slot.end, current.startTime, current.endTime))))
        return "توجد رغبة أستاذ حجزت القاعة في هذه النافذة؛ لا يمكن اعتماد الاستعارة الآن.";
      if (fields.status === "approved" && all.some(other => other.id !== current.id && other.status === "approved" && sameRoom(other)
        && other.day === current.day && clockRangesOverlap(other.startTime, other.endTime, current.startTime, current.endTime)))
        return "تم اعتماد استعارة أخرى متداخلة لهذه القاعة. اختر نافذة مختلفة.";
      if (fields.status === "approved" && schedules.some(row => scheduleOccupiesApprovedBarterWindow(row, target)))
        return "القاعة أصبحت مشغولة في هذه النافذة؛ لم تتم الموافقة حتى لا ينشأ تضارب.";
      if (fields.status === "cancelled" && current.status === "approved" && schedules.some(row => scheduleOccupiesApprovedBarterWindow(row, target)
        && Number(row.AdCollegeId) === Number(current.requesterCollegeId) && Number(row.AdSectionId) === Number(current.requesterSectionId)))
        return "لا يمكن إلغاء الاستعارة لأن جدول القسم يستخدم القاعة فعلياً في هذه النافذة. انقل الموعد أولاً.";
      return "";
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("hallBarterRequests").doc(id);
      const doc = await ref.get();
      if (!doc.exists) throw new Error("طلب استعارة القاعة غير موجود");
      const termId = Number((doc.data() as HallBarterRequest).AdTermId);
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      return firestoreDb.runTransaction(async tx => {
        const [stored, ledger, barterDocs, scheduleDocs] = await Promise.all([
          tx.get(ref), tx.get(ledgerRef),
          tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)])),
          tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])),
        ]);
        if (!stored.exists) throw new Error("طلب استعارة القاعة غير موجود");
        const current = stored.data() as HallBarterRequest;
        if (expectedStatus && current.status !== expectedStatus) throw new RequestReservationConflict("تغيّرت حالة طلب الاستعارة. حدّث البيانات قبل اتخاذ القرار.");
        if ((fields.status === "approved" || fields.status === "rejected") && current.status !== "pending") throw new RequestReservationConflict("تمت معالجة هذا الطلب مسبقاً.");
        const all = barterDocs.docs.map(item => item.data() as HallBarterRequest);
        const reservations: RequestReservation[] = ledger.data()?.entries || [];
        const schedules = scheduleDocs.docs.map(item => item.data() as FSchedule);
        const conflict = conflictForApproval(current, all, reservations, schedules);
        if (conflict) throw new RequestReservationConflict(conflict);
        const next = { ...current, ...fields,
          ...(current.status === "approved" && fields.status === "cancelled" ? { revokedApprovedWindow: true } : {}),
          updatedAt } as HallBarterRequest;
        tx.set(ref, next);
        tx.set(ledgerRef, { entries: reservations, serial: Number(ledger.data()?.serial || 0) + 1 });
        return next;
      }, { maxAttempts: 40 });
    }
    const preview = (db.hallBarterRequests || []).find(row => row.id === id);
    if (!preview) throw new Error("طلب استعارة القاعة غير موجود");
    return withSerialLock(`request-reservations:${Number(preview.AdTermId)}`, async () => {
      if (!Array.isArray(db.hallBarterRequests)) db.hallBarterRequests = [];
      const index = db.hallBarterRequests.findIndex(row => row.id === id);
      if (index < 0) throw new Error("طلب استعارة القاعة غير موجود");
      const current = db.hallBarterRequests[index];
      if (expectedStatus && current.status !== expectedStatus) throw new RequestReservationConflict("تغيّرت حالة طلب الاستعارة. حدّث البيانات قبل اتخاذ القرار.");
      if ((fields.status === "approved" || fields.status === "rejected") && current.status !== "pending") throw new RequestReservationConflict("تمت معالجة هذا الطلب مسبقاً.");
      const all = db.hallBarterRequests.filter(row => Number(row.AdTermId) === Number(current.AdTermId));
      const reservations = db.instructorRequestReservationLedgers?.[String(current.AdTermId)] || [];
      const schedules = db.schedules.filter(row => Number(row.AdTermId) === Number(current.AdTermId));
      const conflict = conflictForApproval(current, all, reservations, schedules);
      if (conflict) throw new RequestReservationConflict(conflict);
      db.hallBarterRequests[index] = { ...current, ...fields,
        ...(current.status === "approved" && fields.status === "cancelled" ? { revokedApprovedWindow: true } : {}),
        updatedAt };
      const ledgers = db.instructorRequestReservationLedgers ||= {};
      // Touch the shared per-term ledger so a concurrent claim and approval serialize.
      ledgers[String(current.AdTermId)] = reservations;
      saveDatabase();
      return db.hallBarterRequests[index];
    });
  },

  // --- Week exceptions (dated facts over an appointment) ---------------------

  createScheduleWeekException: async (entry: Omit<ScheduleWeekException, "id" | "createdAt">): Promise<ScheduleWeekException> => {
    const row: ScheduleWeekException = { ...entry, id: randomUUID(), createdAt: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleWeekExceptions").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleWeekExceptions)) db.scheduleWeekExceptions = [];
    db.scheduleWeekExceptions.unshift(row);
    if (db.scheduleWeekExceptions.length > 8000) db.scheduleWeekExceptions.length = 8000;
    saveDatabase();
    return row;
  },

  getScheduleWeekExceptions: async (termId: number, scheduleId?: number): Promise<ScheduleWeekException[]> => {
    const keep = (row: ScheduleWeekException) =>
      (!termId || Number(row.AdTermId) === Number(termId)) &&
      (scheduleId === undefined || Number(row.scheduleId) === Number(scheduleId));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const query = scheduleId !== undefined
        ? firestoreDb.collection("scheduleWeekExceptions").where("scheduleId", "==", Number(scheduleId))
        : termId
          ? firestoreDb.collection("scheduleWeekExceptions").where("AdTermId", "==", Number(termId))
          : firestoreDb.collection("scheduleWeekExceptions");
      const snap = await query.limit(2000).get();
      return snap.docs.map(doc => doc.data() as ScheduleWeekException).filter(keep)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    }
    return (db.scheduleWeekExceptions || []).filter(keep)
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  },

  getScheduleWeekExceptionById: async (id: string): Promise<ScheduleWeekException | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleWeekExceptions").doc(id).get();
      return doc.exists ? doc.data() as ScheduleWeekException : undefined;
    }
    return (db.scheduleWeekExceptions || []).find(row => row.id === id);
  },

  deleteScheduleWeekException: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleWeekExceptions").doc(id).delete();
      return;
    }
    if (!Array.isArray(db.scheduleWeekExceptions)) return;
    db.scheduleWeekExceptions = db.scheduleWeekExceptions.filter(row => row.id !== id);
    saveDatabase();
  },

  // --- Read-only share links -------------------------------------------------

  createShareLink: async (entry: Omit<ScheduleShareLink, "id" | "scopeKey" | "createdAt" | "views">): Promise<ScheduleShareLink> => {
    const row: ScheduleShareLink = {
      ...entry,
      /* رمزُ الصندوق التجريبي يعلن نفسه (src/utils/demoLinkToken.ts). */
      id: `${demoSandboxContext.getStore() ? DEMO_LINK_TOKEN_PREFIX : ""}${randomBytes(24).toString("base64url")}`,
      scopeKey: `${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`,
      createdAt: new Date().toISOString(),
      views: 0
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleShareLinks").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleShareLinks)) db.scheduleShareLinks = [];
    db.scheduleShareLinks.unshift(row);
    if (db.scheduleShareLinks.length > 500) db.scheduleShareLinks.length = 500;
    saveDatabase();
    return row;
  },

  getShareLinks: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleShareLink[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* الروابطُ الشخصية رابطٌ لكل أستاذ في القسم؛ خمسون كانت تُسقط بعضها. */
      const snap = await firestoreDb.collection("scheduleShareLinks").where("scopeKey", "==", scopeKey).limit(300).get();
      return snap.docs.map(doc => doc.data() as ScheduleShareLink).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.scheduleShareLinks || []).filter(row => row.scopeKey === scopeKey).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /* ══════════════════════════════════════════════════════════════════════
     طلباتُ الأساتذة على مسوّداتهم
     ══════════════════════════════════════════════════════════════════════

     سجلٌّ لكل أستاذٍ في فصلٍ واحد، ولا يُنشأ إلا حين يُرسَل إليه رابط. وهو
     ليس مخزناً موازياً للجدول: التثبيتُ منه يمرّ بمسار الحفظ نفسه، فما يظهر
     في الجدول وفي تقرير التغييرات يأتي من هناك لا من هنا.                   */

  /** جيلُ الجدول الحالي في نطاقٍ واحد. البياناتُ القديمة بلا جيلٍ تُعدّ من الجيل صفر. */
  getInstructorRequestGeneration: async (collegeId: number, sectionId: number, termId: number): Promise<{ generation: number; startedAt: string }> => {
    const key = `${Number(collegeId)}:${Number(sectionId)}:${Number(termId)}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequestGenerations").doc(key.replace(/:/g, "_"));
      const doc = await ref.get();
      if (doc.exists) {
        const value = doc.data() as { generation?: number; startedAt?: string };
        return { generation: Math.max(0, Number(value.generation || 0)), startedAt: String(value.startedAt || "") };
      }
      /* تهيئةٌ للبيانات السابقة: مسحٌ وقع قبل إضافة عدّاد الأجيال يظلّ حدّاً
         فاصلاً. نقرأ علامة المسح الأخيرة مرةً واحدة ونثبت جيلها في وثيقة النطاق. */
      const priorWipe = (await Repository.getScheduleVersions(collegeId, sectionId, termId, 100))
        .find(version => version.label === "قبل مسح الجدول بالكامل");
      const initial = priorWipe
        ? { generation: 1, startedAt: new Date(Date.parse(priorWipe.createdAt) + 1).toISOString() }
        : { generation: 0, startedAt: "" };
      return firestoreDb.runTransaction(async transaction => {
        const current = await transaction.get(ref);
        if (current.exists) {
          const value = current.data() as { generation?: number; startedAt?: string };
          return { generation: Math.max(0, Number(value.generation || 0)), startedAt: String(value.startedAt || "") };
        }
        transaction.set(ref, initial);
        return initial;
      });
    }
    const generations = db.instructorRequestGenerations ||= {};
    if (!generations[key]) {
      const priorWipe = (db.scheduleVersions || [])
        .filter(version => version.scopeKey === key && version.label === "قبل مسح الجدول بالكامل")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      generations[key] = priorWipe
        ? { generation: 1, startedAt: new Date(Date.parse(priorWipe.createdAt) + 1).toISOString() }
        : { generation: 0, startedAt: "" };
    }
    const value = generations[key];
    return { generation: Math.max(0, Number(value?.generation || 0)), startedAt: String(value?.startedAt || "") };
  },

  /** بدءُ جيلٍ جديد بعد نجاح مسح الجدول. لا تمسح السجلاتَ السابقة ولا تغيّر محتواها. */
  advanceInstructorRequestGeneration: async (collegeId: number, sectionId: number, termId: number, at = new Date().toISOString()): Promise<{ generation: number; startedAt: string }> => {
    const key = `${Number(collegeId)}:${Number(sectionId)}:${Number(termId)}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequestGenerations").doc(key.replace(/:/g, "_"));
      return firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        const previous = doc.exists ? doc.data() as { generation?: number } : undefined;
        const next = { generation: Math.max(0, Number(previous?.generation || 0)) + 1, startedAt: at };
        transaction.set(ref, next);
        return next;
      });
    }
    const generations = db.instructorRequestGenerations ||= {};
    const next = { generation: Math.max(0, Number(generations[key]?.generation || 0)) + 1, startedAt: at };
    generations[key] = next;
    saveDatabase();
    return next;
  },

  isInstructorRequestInCurrentGeneration: async (request: InstructorRequest): Promise<boolean> => {
    const current = await Repository.getInstructorRequestGeneration(Number(request.AdCollegeId), Number(request.AdSectionId), Number(request.AdTermId));
    return Number(request.scheduleGeneration || 0) === current.generation;
  },

  createInstructorRequest: async (entry: Omit<InstructorRequest, "id" | "createdAt" | "updatedAt">): Promise<InstructorRequest> => {
    const now = new Date().toISOString();
    const current = await Repository.getInstructorRequestGeneration(Number(entry.AdCollegeId), Number(entry.AdSectionId), Number(entry.AdTermId));
    const row: InstructorRequest = { ...entry, scheduleGeneration: current.generation, id: randomUUID(), createdAt: now, updatedAt: now };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("instructorRequests").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.instructorRequests)) db.instructorRequests = [];
    db.instructorRequests.unshift(row);
    saveDatabase();
    return row;
  },

  /** Canonical rows come from the ordinary save handlers' dry-run. The final
   * physical check, all schedule rows, the decision and released holds commit
   * together. No compensation window, even if the process dies mid-request. */
  commitInstructorRequestPlan: async (request: InstructorRequest, operations: RequestScheduleOperation[],
    buildRequest: (scheduleIds: Map<number, number>, written: FSchedule[]) => InstructorRequest,
    normalize: (row: FSchedule) => FSchedule, placeholders: Set<number>,
    validateFinalWeek?: (rows: FSchedule[], week: FSchedule[]) => Promise<void>): Promise<{ request: InstructorRequest; rows: FSchedule[] }> => {
    const termId = Number(request.AdTermId);
    const [loadPerson, loadCourses] = await Promise.all([Repository.getInstructorById(Number(request.AdInstructorId), termId), Repository.getCourses()]);
    const courseMap = new Map(loadCourses.map(course => [Number(course.AdCourseId), course]));
    const adding = operations.some(op => request.items[op.itemIndex]?.action === "add");
    const count = operations.filter(op => op.kind === "create").length;
    const firstId = firestoreDb && !demoSandboxContext.getStore() && count ? await reserveFirestoreIds("schedules", count) : 0;
      const compute = async (week: FSchedule[], current: InstructorRequest, entries: RequestReservation[], startId: number, windows: ApprovedHallWindow[]) => {
      if (Number(current.requestRevision || 0) !== Number(request.requestRevision || 0))
        throw new RequestReservationConflict("تغيّر الطلب أثناء الاعتماد. حدّث الوارد قبل الموافقة.");
      const changed = new Set<number>();
      const written: FSchedule[] = [];
      const ids = new Map<number, number>();
      let nextId = startId;
      for (const op of operations) {
        if (op.kind === "create") {
          const row = { ...op.body, id: nextId++, rev: 1 } as FSchedule;
          assertRequestReservationWrite(row, entries, request.id);
          written.push(row); if (!ids.has(op.itemIndex)) ids.set(op.itemIndex, row.id);
        } else {
          const live = week.find(row => Number(row.id) === op.rowId);
          if (!live || Number(live.rev || 0) !== Number(op.original.rev || 0)) throw new ScheduleRevisionConflict(live || op.original);
          changed.add(op.rowId);
          if (op.kind === "update") {
            const row = { ...live, ...op.body, id: live.id, rev: Number(live.rev || 0) + 1 } as FSchedule;
            assertRequestReservationWrite(row, entries, request.id); written.push(row);
          } else assertRequestReservationWrite(live, entries.filter(entry => entry.offeringRowIds.includes(op.rowId)), request.id);
          if (!ids.has(op.itemIndex)) ids.set(op.itemIndex, op.rowId);
        }
      }
      const finalWeek = [...week.filter(row => !changed.has(Number(row.id))), ...written];
      if (written.some(row => scheduleViolatesApprovedBarterWindow(row, windows)))
        throw new RequestReservationConflict("تغيّرت أهلية القاعة بسبب استعارة معتمدة. اختر قاعة أو موعداً صالحاً ثم أعد الاعتماد.");
      const clashes = findConflicts(written.map(normalize), finalWeek.map(normalize), { placeholderInstructorIds: placeholders }).filter(isBlockingConflict);
      if (clashes.length) throw new RequestReservationConflict("تغيّر الجدول وظهر تعارض أثناء الاعتماد. حدّث الوارد وراجع الموعد.");
      if (validateFinalWeek) await validateFinalWeek(written, finalWeek);
      const next = { ...buildRequest(ids, written), requestRevision: Number(current.requestRevision || 0) + 1, updatedAt: new Date().toISOString() };
      const remaining = retainRequestReservations(entries, next);
      /* تجاوز النصاب معلومةٌ للمراجع، لا مانعٌ من اعتماد موعدٍ اختاره القسم.
         فحص تعارض الأوقات والجدول النهائي أعلاه يبقى ملزماً. */
      return { request: next, rows: written, entries: remaining, finalWeek };
    };
    let result: { request: InstructorRequest; rows: FSchedule[] };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const requestRef = firestoreDb.collection("instructorRequests").doc(request.id);
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      result = await firestoreDb.runTransaction(async tx => {
        const [stored, ledger, schedules, barterSnapshot] = await Promise.all([tx.get(requestRef), tx.get(ledgerRef),
          tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])),
          tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)]))]);
        if (!stored.exists) throw new RequestReservationConflict();
        const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        const planned = await compute(schedules.docs.map(doc => doc.data() as FSchedule), stored.data() as InstructorRequest, ledger.data()?.entries || [], firstId, windows);
        operations.filter(op => op.kind === "delete").forEach(op => tx.delete(firestoreDb!.collection("schedules").doc(`schedule_${(op as any).rowId}`)));
        planned.rows.forEach(row => tx.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`), row));
        tx.set(requestRef, planned.request);
        tx.set(ledgerRef, { entries: planned.entries, serial: Number(ledger.data()?.serial || 0) + 1 });
        return { request: planned.request, rows: planned.rows };
      }, { maxAttempts: 40 });
    } else {
      result = await withSerialLock(`request-reservations:${termId}`, async () => {
        const at = (db.instructorRequests || []).findIndex(row => row.id === request.id);
        if (at < 0) throw new RequestReservationConflict();
        const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === termId));
        const planned = await compute(db.schedules.filter(row => Number(row.AdTermId) === termId), db.instructorRequests![at],
          db.instructorRequestReservationLedgers?.[String(termId)] || [], Math.max(0, ...db.schedules.map(row => Number(row.id))) + 1, windows);
        db.schedules = [...db.schedules.filter(row => Number(row.AdTermId) !== termId), ...planned.finalWeek];
        db.instructorRequests![at] = planned.request;
        (db.instructorRequestReservationLedgers ||= {})[String(termId)] = planned.entries;
        saveDatabase();
        return { request: planned.request, rows: planned.rows };
      });
    }
    invalidateSchedules(); invalidateReference(REFERENCE_KEYS.scheduleCount);
    await markRegistrationRunsStale(termId);
    announceInstructorRequestSaved(result.request);
    return result;
  },

  /**
   * «تراجع» عن تثبيتٍ صدر من الوارد: يعكس ما كتبه التثبيتُ لبندٍ واحد (صفٌّ يُستردّ، أو يُزال، أو يُعاد)
   * ويفتح البندَ ويعيد حجزَه، كلُّ ذلك في معاملةٍ واحدة كالتثبيت نفسه. يُرفض (بلا كتابة) إن تغيّر أيُّ صفٍّ
   * بعد التثبيت، أو ظهر تعارضٌ في الأسبوع النهائي، أو لم يعد الحجزُ ممكناً (RequestReservationConflict).
   * `plan` يفحصه المسارُ قبل النداء ويُعاد فحصُه هنا على الأسبوع الحيّ داخل المعاملة.
   */
  undoInstructorRequestFix: async (request: InstructorRequest, steps: InstructorRequestUndoStep[],
    buildRequest: (written: FSchedule[]) => InstructorRequest,
    proposalsFor: (next: InstructorRequest, entries: RequestReservation[]) => RequestReservationProposal[],
    normalize: (row: FSchedule) => FSchedule, placeholders: Set<number>,
    validateFinalWeek?: (rows: FSchedule[], week: FSchedule[]) => Promise<void>): Promise<{ request: InstructorRequest; rows: FSchedule[]; removed: number[] }> => {
    const termId = Number(request.AdTermId);
    const compute = async (week: FSchedule[], current: InstructorRequest, entries: RequestReservation[], windows: ApprovedHallWindow[]) => {
      if (Number(current.requestRevision || 0) !== Number(request.requestRevision || 0))
        throw new RequestReservationConflict("تغيّر الطلب أثناء التراجع. حدّث الوارد ثم أعد المحاولة.");
      const plan = planUndoSteps(steps, week);
      if (plan.ok === false) throw new ScheduleRevisionConflict(week.find(row => Number(row.id) === plan.rowId) || ({ id: plan.rowId } as FSchedule));
      const written: FSchedule[] = [];
      for (const { step, live } of plan.restore) {
        const row = { ...step.before!, id: live.id, rev: Number(live.rev || 0) + 1 } as FSchedule;
        assertRequestReservationWrite(row, entries, request.id); written.push(row);
      }
      for (const step of plan.readd) {
        const row = { ...step.before!, rev: Number(step.before!.rev || 0) + 1 } as FSchedule;
        assertRequestReservationWrite(row, entries, request.id); written.push(row);
      }
      const gone = new Set([...plan.remove.map(entry => Number(entry.step.rowId)), ...plan.restore.map(entry => Number(entry.step.rowId))]);
      const finalWeek = [...week.filter(row => !gone.has(Number(row.id))), ...written];
      if (written.some(row => scheduleViolatesApprovedBarterWindow(row, windows)))
        throw new RequestReservationConflict("تغيّرت أهلية القاعة بسبب استعارة معتمدة؛ لا يمكن إعادة الموعد إلى ما كان.");
      const clashes = findConflicts(written.map(normalize), finalWeek.map(normalize), { placeholderInstructorIds: placeholders }).filter(isBlockingConflict);
      if (clashes.length) throw new RequestReservationConflict("إعادةُ الموعد إلى ما كان تُحدث الآن تعارضاً في الجدول؛ لا يُتراجع عن التثبيت.");
      if (validateFinalWeek) await validateFinalWeek(written, finalWeek);
      let next: InstructorRequest = { ...buildRequest(written), requestRevision: Number(current.requestRevision || 0) + 1, updatedAt: new Date().toISOString() };
      /* حجزُ البند يعود على الأسبوع بعد التراجع؛ فإن أخذه غيرُه رُفض التراجعُ كلُّه قبل أن يُكتب شيء. وأختامُ الشعب
         المختارة تُقرأ من صفوفها بعد استردادها لا من اللقطة القديمة. */
      const proposals = proposalsFor(next, entries).map(proposal => proposal.offeringRowIds.length ? { ...proposal,
        offeringRows: proposal.offeringRowIds.map(id => {
          const row = finalWeek.find(item => Number(item.id) === id);
          return { id, rev: Number(row?.rev || 0), instructorId: Number(row?.AdInstructorId || 0) };
        }) } : proposal);
      const allocated = allocateRequestReservations(entries, next, proposals, finalWeek);
      next = withReservedRooms(next, allocated);
      return { request: next, rows: written, entries: allocated, finalWeek, removed: plan.remove.map(entry => Number(entry.step.rowId)) };
    };
    let result: { request: InstructorRequest; rows: FSchedule[]; removed: number[] };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const requestRef = firestoreDb.collection("instructorRequests").doc(request.id);
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      result = await firestoreDb.runTransaction(async tx => {
        const [stored, ledger, schedules, barterSnapshot] = await Promise.all([tx.get(requestRef), tx.get(ledgerRef),
          tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])),
          tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)]))]);
        if (!stored.exists) throw new RequestReservationConflict();
        const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        const planned = await compute(schedules.docs.map(doc => doc.data() as FSchedule), stored.data() as InstructorRequest, liveReservations(ledger.data()?.entries || []), windows);
        planned.removed.forEach(rowId => tx.delete(firestoreDb!.collection("schedules").doc(`schedule_${rowId}`)));
        planned.rows.forEach(row => tx.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`), row));
        tx.set(requestRef, planned.request);
        tx.set(ledgerRef, { entries: planned.entries, serial: Number(ledger.data()?.serial || 0) + 1 });
        return { request: planned.request, rows: planned.rows, removed: planned.removed };
      }, { maxAttempts: 40 });
    } else {
      result = await withSerialLock(`request-reservations:${termId}`, async () => {
        const at = (db.instructorRequests || []).findIndex(row => row.id === request.id);
        if (at < 0) throw new RequestReservationConflict();
        const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === termId));
        const planned = await compute(db.schedules.filter(row => Number(row.AdTermId) === termId), db.instructorRequests![at],
          liveReservations(db.instructorRequestReservationLedgers?.[String(termId)] || []), windows);
        db.schedules = [...db.schedules.filter(row => Number(row.AdTermId) !== termId), ...planned.finalWeek];
        db.instructorRequests![at] = planned.request;
        (db.instructorRequestReservationLedgers ||= {})[String(termId)] = planned.entries;
        saveDatabase();
        return { request: planned.request, rows: planned.rows, removed: planned.removed };
      });
    }
    invalidateSchedules(); invalidateReference(REFERENCE_KEYS.scheduleCount);
    await markRegistrationRunsStale(termId);
    announceInstructorRequestSaved(result.request);
    return result;
  },

  getInstructorRequestReservations: async (termId: number): Promise<RequestReservation[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequestReservations").doc(String(termId)).get();
      return snap.exists ? liveReservations(snap.data()?.entries || []) : [];
    }
    return liveReservations(db.instructorRequestReservationLedgers?.[String(termId)] || []);
  },

  /**
   * حجزُ التحرير المؤقّت (C3): أوّلُ من يختار الوقتَ يأخذه داخل معاملة الدفتر نفسها،
   * ويسقط وحده بعد `ttlMs` إن لم يُرسَل. `proposal = null` يُسقط حجوزَ الطلب المؤقّتة،
   * أو حجزَ بندٍ واحد حين يُعطى مفتاحُه (`releaseItemId`: إلغاءُ إضافةٍ أو تعديل).
   */
  holdInstructorRequestSlot: async (request: InstructorRequest, proposal: RequestReservationProposal | null, ttlMs: number, releaseItemId?: string, maxHolds?: number): Promise<{ heldUntil: string } | null> => {
    const termId = Number(request.AdTermId);
    const heldUntil = new Date(Date.now() + ttlMs).toISOString();
    const apply = (entries: RequestReservation[], rows: FSchedule[]) => proposal
      ? holdRequestReservation(entries, request, proposal, rows, heldUntil, maxHolds)
      : releaseRequestHolds(entries, request.id, releaseItemId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      await firestoreDb.runTransaction(async tx => {
        const [ledger, week] = await Promise.all([tx.get(ledgerRef),
          proposal ? tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])) : Promise.resolve(null)]);
        const entries = apply(ledger.data()?.entries || [], (week?.docs || []).map(doc => doc.data() as FSchedule));
        tx.set(ledgerRef, { entries, serial: Number(ledger.data()?.serial || 0) + 1 });
      }, { maxAttempts: 40 });
    } else {
      await withSerialLock(`request-reservations:${termId}`, async () => {
        const ledgers = db.instructorRequestReservationLedgers ||= {};
        ledgers[String(termId)] = apply(ledgers[String(termId)] || [], db.schedules.filter(item => Number(item.AdTermId) === termId));
        saveDatabase();
      });
    }
    return proposal ? { heldUntil } : null;
  },

  saveInstructorRequest: async (row: InstructorRequest, proposals?: RequestReservationProposal[], unchangedConfirmationGuard?: { scheduleFingerprint: string }): Promise<InstructorRequest> => {
    const now = new Date().toISOString();
    const termId = Number(row.AdTermId);
    let next: InstructorRequest = { ...row, updatedAt: now, requestRevision: Number(row.requestRevision || 0) + 1 };
    const checkRevision = (current?: InstructorRequest) => {
      if (current && Number(current.requestRevision || 0) !== Number(row.requestRevision || 0))
        throw new RequestReservationConflict("تغيّر الطلب بعد فتحه. حدّث الصفحة؛ مسودتك تبقى محفوظة على جهازك.");
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const requestRef = firestoreDb.collection("instructorRequests").doc(row.id);
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      await firestoreDb.runTransaction(async tx => {
        const [stored, ledger, barterSnapshot, guardedWeek] = await Promise.all([tx.get(requestRef), tx.get(ledgerRef),
          proposals ? tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)])) : Promise.resolve(null),
          unchangedConfirmationGuard ? tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])) : Promise.resolve(null)]);
        checkRevision(stored.exists ? stored.data() as InstructorRequest : undefined);
        if (unchangedConfirmationGuard) {
          const rawRows = (guardedWeek?.docs || []).map(doc => doc.data() as FSchedule);
          const instructorRows = rawRows.filter(schedule => Number(schedule.AdInstructorId) === Number(next.AdInstructorId));
          // Match getSchedulesByScope's relational hydration for legacy rows
          // whose college/section fields exist only through course → section.
          // These reads stay in this transaction so relationship moves also
          // invalidate the confirmation snapshot before it is persisted.
          const courseIds = [...new Set(instructorRows.map(schedule => Number(schedule.AdCourseId)).filter(Boolean))];
          const courseDocs = await Promise.all(courseIds.map(id => tx.get(firestoreDb!.collection("courses").doc(`course_${id}`))));
          const courses = courseDocs.filter(doc => doc.exists).map(doc => doc.data() as AdCourse);
          const sectionIds = [...new Set(courses.map(course => Number(course.AdSectionId)).filter(Boolean))];
          const sectionDocs = await Promise.all(sectionIds.map(id => tx.get(firestoreDb!.collection("sections").doc(`section_${id}`))));
          const sections = sectionDocs.filter(doc => doc.exists).map(doc => doc.data() as AdSection);
          const normalizedRows = hydrateSchedules(instructorRows, courses, sections);
          if (unchangedScheduleFingerprint(normalizedRows, Number(next.AdInstructorId)) !== unchangedConfirmationGuard.scheduleFingerprint)
            throw new RequestReservationConflict("تغيّر جدولك بعد فتح التأكيد. راجع الجدول الجديد ثم أعد التوقيع؛ بقيت مسودتك محفوظة.");
        }
        let entries: RequestReservation[] = ledger.data()?.entries || [];
        if (proposals) {
          // Read the live official week INSIDE the same transaction as the claim.
          const [week, _barter] = await Promise.all([guardedWeek || tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])), Promise.resolve(barterSnapshot)]);
          const rows = week.docs.map(doc => doc.data() as FSchedule);
          const approved = (_barter?.docs || []).map(doc => doc.data() as HallBarterRequest).filter(item => item.status === "approved");
          const eligibleProposals = proposals.map(proposal => ({ ...proposal, rooms: proposal.rooms.filter(room => {
            const roomWindows = approved.filter(item => String(item.roomId || "") === String(room.roomId || ""));
            return !proposal.slots.some(slot => approvedBarterReservation(roomWindows, slot.day, slot.start, slot.end, proposal.collegeId, proposal.sectionId)
              || borrowerOutsideApprovedWindow(roomWindows, slot.day, slot.start, slot.end, proposal.collegeId, proposal.sectionId));
          }) }));
          entries = allocateRequestReservations(entries, next, eligibleProposals, rows);
        } else entries = retainRequestReservations(entries, next);
        /* القاعةُ المحجوزة تُكتب على البند نفسه (C1). */
        if (proposals) next = withReservedRooms(next, entries);
        tx.set(requestRef, next);
        tx.set(ledgerRef, { entries, serial: Number(ledger.data()?.serial || 0) + 1 });
      }, { maxAttempts: 40 });
    } else {
      await withSerialLock(`request-reservations:${termId}`, async () => {
        if (!Array.isArray(db.instructorRequests)) db.instructorRequests = [];
        const at = db.instructorRequests.findIndex(item => item.id === next.id);
        checkRevision(at >= 0 ? db.instructorRequests[at] : undefined);
        const ledgers = db.instructorRequestReservationLedgers ||= {};
        const entries = ledgers[String(termId)] || [];
        const week = db.schedules.filter(item => Number(item.AdTermId) === termId);
        if (unchangedConfirmationGuard && unchangedScheduleFingerprint(
          hydrateSchedules(week.filter(item => Number(item.AdInstructorId) === Number(next.AdInstructorId)), db.courses, db.sections),
          Number(next.AdInstructorId),
        ) !== unchangedConfirmationGuard.scheduleFingerprint)
          throw new RequestReservationConflict("تغيّر جدولك بعد فتح التأكيد. راجع الجدول الجديد ثم أعد التوقيع؛ بقيت مسودتك محفوظة.");
        const approved = (db.hallBarterRequests || []).filter(item => Number(item.AdTermId) === termId && item.status === "approved");
        const eligibleProposals = proposals?.map(proposal => ({ ...proposal, rooms: proposal.rooms.filter(room => {
          const roomWindows = approved.filter(item => String(item.roomId || "") === String(room.roomId || ""));
          return !proposal.slots.some(slot => approvedBarterReservation(roomWindows, slot.day, slot.start, slot.end, proposal.collegeId, proposal.sectionId)
            || borrowerOutsideApprovedWindow(roomWindows, slot.day, slot.start, slot.end, proposal.collegeId, proposal.sectionId));
        }) }));
        const allocated = proposals ? allocateRequestReservations(entries, next, eligibleProposals!, week) : retainRequestReservations(entries, next);
        ledgers[String(termId)] = allocated;
        if (proposals) next = withReservedRooms(next, allocated);
        if (at >= 0) db.instructorRequests[at] = next; else db.instructorRequests.unshift(next);
        saveDatabase();
      });
    }
    announceInstructorRequestSaved(next);
    return next;
  },

  /**
   * يُخبَر المستمعُ كلَّما حُفظ طلبُ أستاذ: معرّفُه وآخرُ ما سُجّل في خطّه الزمني، لا غير.
   * يقوم عليه بثُّ الكرت الحيّ، فلا يحتاج الأستاذ إلى إعادة التحميل ليرى ردَّ القسم.
   * ويبلغ هذه النسخةَ وحدها؛ والنسخُ الأخرى تلحق بإعادة الجلب عند العودة وبالنبض البطيء في الصفحة.
   */
  onInstructorRequestSaved: (listener: (info: { id: string; kind: string; at: string }) => void): (() => void) => {
    instructorRequestSavedListeners.add(listener);
    return () => { instructorRequestSavedListeners.delete(listener); };
  },

  /**
   * يسجّل فتحاً جديداً لبطاقة الأستاذ بتحديث حقول العدّ وحدها، لا بإعادة حفظ الطلب كله:
   * ردٌّ من القسم أو إرسالٌ من الأستاذ يصل بين القراءة والكتابة لا يجوز أن يُمحى بفتحٍ عابر.
   * في Firestore داخل معاملة (القراءة والقرار والتحديث معاً) فلا يضيع عدٌّ عند فتحين متزامنين.
   */
  recordInstructorRequestOpen: async (id: string, nowIso: string): Promise<{ fields: NonNullable<ReturnType<typeof recordLinkOpen>>; first: boolean } | null> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const row = snap.data() as InstructorRequest;
        const rec = recordLinkOpen(row, nowIso);
        if (!rec) return null;
        const first = !row.linkOpenedAt;
        tx.update(ref, {
          ...(first ? { linkOpenedAt: rec.linkOpenedAt, timeline: FieldValue.arrayUnion({ kind: "link-opened", at: nowIso }) } : {}),
          [`linkOpenDays.${kuwaitDayOfIso(nowIso)}`]: FieldValue.increment(1),
          linkLastOpenAt: nowIso,
        });
        return { fields: rec, first };
      });
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return null;
    const rec = recordLinkOpen(row, nowIso);
    if (!rec) return null;
    const first = !row.linkOpenedAt;
    Object.assign(row, rec);
    if (first) row.timeline = [...(row.timeline || []), { kind: "link-opened", at: nowIso }];
    saveDatabase();
    return { fields: rec, first };
  },

  /**
   * صفةُ رابط الطلب وحدها (E1) — حقلٌ واحد، لا إعادةُ حفظ الطلب كله: طلبٌ ينتظر قرارَ القسم
   * قد يصله قرارٌ أو ردٌّ بين قراءة النشر وكتابته، فلا يُمحى. ولا يُرفع رقمُ مراجعته: بنودُه لم
   * تتغيّر، فلا يُردّ إرسالُ الأستاذ بـ«تغيّر الطلب». ويُبثّ الحفظُ فيُعيد الكرتُ الحيّ رسمَ صفته.
   */
  /* نطاقُ الملاحظات يُكتب وحده كالصفة: قرارٌ يصل بين القراءة والكتابة لا يُمحى. */
  setInstructorRequestNotedRows: async (id: string, notedRowIds: number[]): Promise<boolean> => {
    const at = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        tx.update(ref, { notedRowIds, updatedAt: at });
        return { ...(snap.data() as InstructorRequest), notedRowIds, updatedAt: at };
      });
      if (saved) announceInstructorRequestSaved(saved);
      return Boolean(saved);
    }
    const row = await Repository.getInstructorRequest(id);
    if (!row) return false;
    await Repository.saveInstructorRequest({ ...row, notedRowIds, updatedAt: at } as InstructorRequest);
    return true;
  },

  /** مقرراتُ البطاقة وحدها (utils/offeredCourses) — حقلٌ واحد يُكتب، فلا يُمحى قرارٌ أو ردٌّ وصل بين القراءة والكتابة. null = بلا قيد. */
  setInstructorRequestOfferedCourses: async (id: string, offeredCourseIds: number[] | null): Promise<boolean> => {
    const at = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        tx.update(ref, { offeredCourseIds, updatedAt: at });
        return { ...(snap.data() as InstructorRequest), offeredCourseIds, updatedAt: at };
      });
      if (saved) announceInstructorRequestSaved(saved);
      return Boolean(saved);
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return false;
    row.offeredCourseIds = offeredCourseIds;
    row.updatedAt = at;
    saveDatabase();
    announceInstructorRequestSaved(row);
    return true;
  },

  /** «ذكّر من لم يرد»: لحظةُ التذكير تُلحق بطلبه (حقلٌ واحد). */
  noteInstructorRequestReminded: async (id: string, at: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const remindedAt = [...((snap.data() as InstructorRequest).remindedAt || []), at].slice(-20);
        tx.update(ref, { remindedAt });
        return { ...(snap.data() as InstructorRequest), remindedAt };
      });
      return Boolean(saved);
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return false;
    row.remindedAt = [...(row.remindedAt || []), at].slice(-20);
    saveDatabase();
    return true;
  },

  /** «أبلغ الأستاذ» بالقرار: لحظةُ الإبلاغ وحدها (حقلٌ واحد، بلا رفع ختم الطلب: بنودُه لم تتغيّر). */
  setInstructorRequestDecisionNotified: async (id: string, at: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        tx.update(ref, { decisionNotifiedAt: at });
        return true;
      });
      return Boolean(saved);
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return false;
    row.decisionNotifiedAt = at;
    saveDatabase();
    return true;
  },

  /**
   * حدثٌ في سجلّ الطلب وحده (المقترحُ الدراسي: أُرسل، وافق، سُحب…): حقلُ السجلّ لا الطلبُ كلُّه، ولا يُرفع ختمُه.
   * كان كلُّ حدثٍ يحفظ الطلبَ كاملاً فيرفع ختمَه، فيُردّ إرسالُ أستاذٍ يكتب في تلك اللحظة بـ«تغيّر الطلب بعد فتحه».
   */
  appendInstructorRequestTimeline: async (id: string, event: { kind: string; at: string; by?: string; detail?: string }): Promise<boolean> => {
    const clean = Object.fromEntries(Object.entries(event).filter(([, value]) => value !== undefined)) as any;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const timeline = [...(((snap.data() as InstructorRequest).timeline) || []), clean].slice(-300);
        tx.update(ref, { timeline, updatedAt: event.at });
        return { ...(snap.data() as InstructorRequest), timeline, updatedAt: event.at };
      });
      if (saved) announceInstructorRequestSaved(saved);
      return Boolean(saved);
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return false;
    row.timeline = [...(row.timeline || []), clean].slice(-300);
    row.updatedAt = event.at;
    saveDatabase();
    announceInstructorRequestSaved(row);
    return true;
  },

  setInstructorRequestLinkMode: async (id: string, mode: LinkMode): Promise<boolean> => {
    const at = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("instructorRequests").doc(id);
      const saved = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        tx.update(ref, { linkMode: mode, updatedAt: at });
        return { ...(snap.data() as InstructorRequest), linkMode: mode, updatedAt: at };
      });
      if (saved) announceInstructorRequestSaved(saved);
      return Boolean(saved);
    }
    const row = (db.instructorRequests || []).find(item => item.id === id);
    if (!row) return false;
    row.linkMode = mode;
    row.updatedAt = at;
    saveDatabase();
    announceInstructorRequestSaved(row);
    return true;
  },

  getInstructorRequest: async (id: string): Promise<InstructorRequest | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("instructorRequests").doc(id).get();
      return doc.exists ? (doc.data() as InstructorRequest) : undefined;
    }
    return (db.instructorRequests || []).find(row => row.id === id);
  },

  /**
   * طلباتُ أستاذٍ واحدٍ في كل الفصول — لذاكرة الفصول في بطاقته. استعلامٌ بمعرّفه وحده،
   * فيقرأ بضعةَ مستنداتٍ هي له، لا فصلاً كاملاً من الطلبات (وهو ما يستنزف حصّةَ القراءات
   * المجانية حين يفتح أربعمئة أستاذٍ بطاقاتهم في أسبوعٍ واحد).
   */
  getInstructorRequestsByInstructor: async (instructorId: number): Promise<InstructorRequest[]> => {
    const id = Number(instructorId);
    if (!Number.isFinite(id) || id <= 0) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequests").where("AdInstructorId", "==", id).limit(40).get();
      return snap.docs.map(doc => doc.data() as InstructorRequest);
    }
    return (db.instructorRequests || []).filter(row => Number(row.AdInstructorId) === id);
  },

  /**
   * الطلباتُ التي وقّعها صاحبُ هذه البصمة (بصمةُ رقمه المدني) — للتحقّق من توقيعاته.
   * المفتاحُ رقمُه المدنيّ كما في التوقيع نفسه؛ والرمزُ المطبوع اختياريٌّ يُطابَق بعد القراءة.
   * البصمةُ نفسُها لا تُرجَع إلى أحد: تُقارَن هنا وتُحذف من كل جواب.
   */
  getInstructorRequestsBySignatureFingerprint: async (fingerprint: string): Promise<InstructorRequest[]> => {
    const wanted = String(fingerprint || "");
    if (!/^[0-9a-f]{32}$/.test(wanted)) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequests").where("signature.fingerprint", "==", wanted).limit(50).get();
      return snap.docs.map(doc => doc.data() as InstructorRequest);
    }
    return (db.instructorRequests || []).filter(row => row.signature?.fingerprint === wanted);
  },

  /* البابُ الذي يفتحه الأستاذ: الرابطُ هو المفتاح، ولا شيء غيره يَصله. */
  getInstructorRequestByLink: async (linkId: string): Promise<InstructorRequest | undefined> => {
    /* الرابطُ الواحد قد يحمل جولاتٍ متعاقبة (تُعاد استعمالُه بدل أن يموت): الجاريةُ تسبق المستبدَلة، والأحدثُ أولاً. */
    const current = (rows: InstructorRequest[]) => [...rows].sort((a, b) =>
      Number(a.status === "superseded") - Number(b.status === "superseded") || String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequests").where("linkId", "==", linkId).limit(20).get();
      return snap.empty ? undefined : current(snap.docs.map(doc => doc.data() as InstructorRequest));
    }
    return current((db.instructorRequests || []).filter(row => row.linkId === linkId));
  },

  /* وارد القسم أو الكلية: sectionId=0 يعني كل أقسام الكلية في الفصل نفسه. */
  /** طلباتُ أستاذٍ واحد في فصل: قراءةٌ بمعرّفه لا مسحٌ لطلبات الفصل كلّه (ملاحظة المالك 9: «بطاقتي» بطيئة).
   *  مساواتان فقط، فلا تحتاج فهرساً مركّباً. */
  getInstructorRequestsForInstructor: async (termId: number, instructorId: number): Promise<InstructorRequest[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequests").where("AdInstructorId", "==", Number(instructorId)).where("AdTermId", "==", Number(termId)).limit(200).get();
      return snap.docs.map(doc => doc.data() as InstructorRequest).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.instructorRequests || [])
      .filter(row => Number(row.AdTermId) === Number(termId) && Number(row.AdInstructorId) === Number(instructorId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getInstructorRequests: async (collegeId: number, sectionId: number, termId: number): Promise<InstructorRequest[]> => {
    const inScope = (row: InstructorRequest) =>
      Number(row.AdTermId) === termId &&
      (!collegeId || Number(row.AdCollegeId) === collegeId) &&
      (!sectionId || Number(row.AdSectionId) === sectionId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("instructorRequests").where("AdTermId", "==", termId).limit(2000).get();
      return snap.docs.map(doc => doc.data() as InstructorRequest)
        .filter(inScope)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.instructorRequests || [])
      .filter(inScope)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /** إقفال جولات رغبات الأستاذ التي بُنيت على جدولٍ مُسح لاستبداله.
   * تبقى الطلبات كسجلّ محفوظ، لكن لا تبقى قابلةً للتقديم أو تُعرض كأنها تخصّ الجدول الجديد.
   * وروابطُها لا تُوقف (لا يموت رابطٌ إلا بحذف القسم له أو بانتهاء صلاحيته). */
  supersedeInstructorRequestsForScope: async (collegeId: number, sectionId: number, termId: number, at = new Date().toISOString()): Promise<number> => {
    const requests = (await Repository.getInstructorRequests(collegeId, sectionId, termId))
      .filter(row => row.status !== "superseded");
    let count = 0;
    for (const row of requests) {
      await Repository.saveInstructorRequest({
        ...row,
        status: "superseded",
        timeline: [...(row.timeline || []), { kind: "schedule-replaced", at, by: "القسم", detail: "استُبدل جدول القسم، وأُغلقت جولة الرغبات السابقة." }],
      });
      /* الرابطُ لا يُوقف: يبقى مقروءاً، وصفحةُ الأستاذ تقول «أُغلقت هذه الجولة بعد استبدال الجدول» (حدُّ الجيل في
         resolveRequestLink) بدل «غير موجود». الجولةُ المغلقة لا تقبل تقديماً أياً كان رابطُها. */
      count++;
    }
    return count;
  },


  /* ══════════════════════════════════════════════════════════════════════
     المقترحات الدراسية
     ══════════════════════════════════════════════════════════════════════

     مسودةٌ يعدّها القسم لأستاذٍ في فصلٍ واحد، مستقلةٌ عن جدول المواعيد: لا
     صفَّ فيه ولا حجزَ حتى التثبيت. كلُّ كتابةٍ تقارن `rev` بما قرأته، فلا
     تُمحى موافقةٌ ولا نسخةٌ لم يرَها الكاتب (الأستاذ والقسم يكتبان معاً).   */

  createStudyProposal: async (entry: Omit<StudyProposal, "id" | "createdAt" | "updatedAt" | "rev">): Promise<StudyProposal> => {
    const now = new Date().toISOString();
    const row: StudyProposal = { ...entry, id: randomUUID(), createdAt: now, updatedAt: now, rev: 1 };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("studyProposals").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.studyProposals)) db.studyProposals = [];
    db.studyProposals.unshift(row);
    saveDatabase();
    return row;
  },

  getStudyProposal: async (id: string): Promise<StudyProposal | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("studyProposals").doc(String(id)).get();
      return doc.exists ? (doc.data() as StudyProposal) : undefined;
    }
    return (db.studyProposals || []).find(row => row.id === id);
  },

  getStudyProposalsByTerm: async (termId: number): Promise<StudyProposal[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("studyProposals").where("AdTermId", "==", termId).limit(2000).get();
      return snap.docs.map(doc => doc.data() as StudyProposal).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.studyProposals || []).filter(row => Number(row.AdTermId) === termId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getStudyProposalsByRequest: async (requestId: string): Promise<StudyProposal[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("studyProposals").where("requestId", "==", requestId).limit(200).get();
      return snap.docs.map(doc => doc.data() as StudyProposal).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.studyProposals || []).filter(row => row.requestId === requestId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /** يكتب `next` إن كان `expectedRev` ما زال هو الحالي، وإلا يرمي StudyProposalRevisionConflict. */
  saveStudyProposal: async (next: StudyProposal, expectedRev: number): Promise<StudyProposal> => {
    const written: StudyProposal = { ...next, rev: expectedRev + 1, updatedAt: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("studyProposals").doc(next.id);
      return await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        if (!doc.exists) throw new Error("المقترح غير موجود");
        const current = doc.data() as StudyProposal;
        if (Number(current.rev || 0) !== expectedRev) throw new StudyProposalRevisionConflict(current);
        transaction.set(ref, written);
        return written;
      });
    }
    if (!Array.isArray(db.studyProposals)) db.studyProposals = [];
    const at = db.studyProposals.findIndex(item => item.id === next.id);
    if (at < 0) throw new Error("المقترح غير موجود");
    if (Number(db.studyProposals[at].rev || 0) !== expectedRev) throw new StudyProposalRevisionConflict(db.studyProposals[at]);
    db.studyProposals[at] = written;
    saveDatabase();
    return written;
  },

  /**
   * تثبيتُ المقترح: كلُّ التغييرات المترابطة وحالةُ المقترح نفسه في معاملةٍ
   * واحدة. إما أن يهبط الجميع أو لا يهبط شيء؛ ولا تُنشأ شعبةٌ مرتين لأن
   * المعاملة تقرأ المقترحَ فتجد `commit` إن سبقتها ضغطةٌ أخرى.
   *
   * `build` يستلم الصفوف الجديدة (بمعرّفاتها الحقيقية بالترتيب نفسه الذي
   * أُعطيت به) ويعيد وثيقة المقترح النهائية بنتيجة التثبيت.
   */
  commitStudyProposal: async (plan: {
    proposalId: string;
    expectedRev: number;
    /** الفصل ودالّةُ حارسٍ تُشغَّل على صفوفه المقروءة داخل المعاملة نفسها (فتدخل في مجموعة القراءة). */
    termId?: number;
    guard?: (termRows: FSchedule[]) => void;
    /**
     * طلبُ الأستاذ الذي جاء منه المقترح بعد التثبيت (utils/proposalSettlesRequest): يُكتب في المعاملة نفسها،
     * وتُفكّ حجوزُ ما ثُبّت منه — أو null حين لا بندَ معلّقاً عالجه المقترح.
     */
    settleRequest?: (request: InstructorRequest, written?: { created: FSchedule[]; updated: FSchedule[] }) => InstructorRequest | null;
    creates: Array<Omit<FSchedule, "id">>;
    updates: Array<{ id: number; fields: Partial<FSchedule>; expectedRev: number }>;
    deletes: Array<{ id: number; expectedRev: number }>;
    build: (created: FSchedule[]) => StudyProposal;
    /** العملية العكسية: تراجعٌ عن تثبيتٍ سابق. `creates` صفوفٌ محذوفة تعود بمعرّفاتها. */
    reverse?: boolean;
  }): Promise<{ proposal: StudyProposal; created: FSchedule[]; updated: FSchedule[] }> => {
    const reverse = Boolean(plan.reverse);
    const blockedByState = (current: StudyProposal) => {
      if (reverse && !current.commit) throw new StudyProposalRevisionConflict(current);
      if (!reverse && (current.commit || current.status === "committed")) throw new StudyProposalAlreadyCommitted(current);
    };
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    /* الطلبُ الذي ثُبّتت بنودُه مع المقترح: يُبلَّغ البثُّ الحيّ بعد نجاح المعاملة وحدها. */
    const settledRequests: InstructorRequest[] = [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const firstId = plan.creates.length && !reverse ? await reserveFirestoreIds("schedules", plan.creates.length) : 0;
      const proposalRef = firestoreDb.collection("studyProposals").doc(plan.proposalId);
      const updateRefs = plan.updates.map(u => firestoreDb!.collection("schedules").doc(`schedule_${u.id}`));
      const deleteRefs = plan.deletes.map(d => firestoreDb!.collection("schedules").doc(`schedule_${d.id}`));
      const result = await firestoreDb.runTransaction(async transaction => {
        settledRequests.length = 0;
        const proposalDoc = await transaction.get(proposalRef);
        if (!proposalDoc.exists) throw new Error("المقترح غير موجود");
        const current = proposalDoc.data() as StudyProposal;
        blockedByState(current);
        if (Number(current.rev || 0) !== plan.expectedRev) throw new StudyProposalRevisionConflict(current);
        if (plan.guard && plan.termId !== undefined) {
          const termSnap = await transaction.get(firestoreDb!.collection("schedules").where("AdTermId", "==", plan.termId));
          plan.guard(termSnap.docs.map(doc => doc.data() as FSchedule));
        }
        if (reverse && plan.creates.length) {
          const taken = await transaction.getAll(...plan.creates.map(row => firestoreDb!.collection("schedules").doc(`schedule_${(row as FSchedule).id}`)));
          const used = taken.find(doc => doc.exists);
          if (used) throw new ScheduleRevisionConflict(used.data() as FSchedule);
        }
        const refs = [...updateRefs, ...deleteRefs];
        const docs = refs.length ? await transaction.getAll(...refs) : [];
        const updated: FSchedule[] = [];
        docs.forEach((doc, index) => {
          if (!doc.exists) throw new Error("الجدول غير موجود");
          const row = doc.data() as FSchedule;
          const expected = index < plan.updates.length ? plan.updates[index].expectedRev : plan.deletes[index - plan.updates.length].expectedRev;
          if (Number(row.rev || 0) !== expected) throw new ScheduleRevisionConflict(row);
          if (index < plan.updates.length) updated.push({ ...row, ...plan.updates[index].fields, rev: Number(row.rev || 0) + 1 });
        });
        const created: FSchedule[] = plan.creates.map((row, index) => (reverse ? { ...(row as FSchedule), rev: Number((row as FSchedule).rev || 0) + 1 } : { ...row, id: firstId + index, rev: 1 }));
        const termId = Number(plan.termId || current.AdTermId);
        const ledgerRef = firestoreDb!.collection("instructorRequestReservations").doc(String(termId));
        const requestRef = plan.settleRequest && current.requestId ? firestoreDb!.collection("instructorRequests").doc(current.requestId) : null;
        const [ledger, barterSnapshot, requestDoc] = await Promise.all([transaction.get(ledgerRef), transaction.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)])),
          requestRef ? transaction.get(requestRef) : Promise.resolve(null)]);
        let entries: RequestReservation[] = ledger.data()?.entries || [];
        const approved = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        [...created, ...updated].forEach(row => {
          if (scheduleViolatesApprovedBarterWindow(row, approved)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
          assertRequestReservationWrite(row, entries, current.requestId);
        });
        for (const item of plan.deletes) {
          const row = docs.find(doc => Number(doc.data()?.id) === item.id)?.data() as FSchedule;
          if (row) assertRequestReservationWrite(row, entries.filter(entry => entry.offeringRowIds.includes(item.id)), current.requestId);
        }
        /* بنودُ الطلب التي عالجها المقترح تُثبَّت هنا معه، ويُفكّ حجزُها في الدفتر نفسه: كلُّه أو لا شيء. */
        const settledRequest = requestDoc?.exists ? plan.settleRequest!(requestDoc.data() as InstructorRequest, { created, updated }) : null;
        if (settledRequest && requestRef) {
          const nextRequest = { ...settledRequest, requestRevision: Number((requestDoc!.data() as InstructorRequest).requestRevision || 0) + 1, updatedAt: new Date().toISOString() };
          entries = retainRequestReservations(entries, nextRequest);
          transaction.set(requestRef, nextRequest);
          settledRequests.push(nextRequest);
        }
        transaction.set(ledgerRef, { entries, serial: Number(ledger.data()?.serial || 0) + 1 });
        updated.forEach((row, index) => transaction.set(updateRefs[index], row));
        deleteRefs.forEach(ref => transaction.delete(ref));
        created.forEach(row => transaction.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`), row));
        const next = { ...plan.build(created), rev: plan.expectedRev + 1, updatedAt: new Date().toISOString() };
        transaction.set(proposalRef, next);
        return { proposal: next, created, updated };
      });
      invalidateSchedules();
      if (plan.termId !== undefined) await markRegistrationRunsStale(plan.termId);
      settledRequests.forEach(announceInstructorRequestSaved);
      return result;
    }
    /* Demo / local: the check and the apply run with no await between them, so
       nothing can interleave. Everything is verified before anything is touched. */
    if (!Array.isArray(db.studyProposals)) db.studyProposals = [];
    const at = db.studyProposals.findIndex(item => item.id === plan.proposalId);
    if (at < 0) throw new Error("المقترح غير موجود");
    const current = db.studyProposals[at];
    blockedByState(current);
    if (Number(current.rev || 0) !== plan.expectedRev) throw new StudyProposalRevisionConflict(current);
    if (plan.guard && plan.termId !== undefined) plan.guard(db.schedules.filter(r => Number(r.AdTermId) === plan.termId));
    for (const item of [...plan.updates, ...plan.deletes]) {
      const row = db.schedules.find(r => r.id === item.id);
      if (!row) throw new Error("الجدول غير موجود");
      if (Number(row.rev || 0) !== item.expectedRev) throw new ScheduleRevisionConflict(row);
    }
    if (reverse) {
      const used = db.schedules.find(row => plan.creates.some(item => Number((item as FSchedule).id) === Number(row.id)));
      if (used) throw new ScheduleRevisionConflict(used);
    }
    const held = db.instructorRequestReservationLedgers?.[String(plan.termId || current.AdTermId)] || [];
    const approved = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === Number(plan.termId || current.AdTermId)));
    plan.creates.forEach(row => { if (scheduleViolatesApprovedBarterWindow(row, approved)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت."); assertRequestReservationWrite(row, held, current.requestId); });
    plan.updates.forEach(item => { const row = { ...db.schedules.find(row => row.id === item.id), ...item.fields } as FSchedule; if (scheduleViolatesApprovedBarterWindow(row, approved)) throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت."); assertRequestReservationWrite(row, held, current.requestId); });
    plan.deletes.forEach(item => { const row = db.schedules.find(row => row.id === item.id); if (row) assertRequestReservationWrite(row, held.filter(entry => entry.offeringRowIds.includes(item.id)), current.requestId); });
    const updated: FSchedule[] = [];
    for (const item of plan.updates) {
      const idx = db.schedules.findIndex(r => r.id === item.id);
      db.schedules[idx] = { ...db.schedules[idx], ...item.fields, rev: Number(db.schedules[idx].rev || 0) + 1 };
      updated.push(db.schedules[idx]);
    }
    const deleteIds = new Set(plan.deletes.map(d => d.id));
    if (deleteIds.size) db.schedules = db.schedules.filter(r => !deleteIds.has(r.id));
    let nextId = db.schedules.length > 0 ? Math.max(...db.schedules.map(r => r.id)) + 1 : 1;
    const created: FSchedule[] = plan.creates.map(row => (reverse ? { ...(row as FSchedule), rev: Number((row as FSchedule).rev || 0) + 1 } : { ...row, id: nextId++, rev: 1 }));
    db.schedules.push(...created);
    const next = { ...plan.build(created), rev: plan.expectedRev + 1, updatedAt: new Date().toISOString() };
    db.studyProposals[at] = next;
    /* بنودُ الطلب التي عالجها المقترح، وفكُّ حجزها — في الخطوة نفسها بلا انتظارٍ بينهما. */
    const requestAt = plan.settleRequest && current.requestId ? (db.instructorRequests || []).findIndex(row => row.id === current.requestId) : -1;
    const settledRequest = requestAt >= 0 ? plan.settleRequest!(db.instructorRequests![requestAt], { created, updated }) : null;
    if (settledRequest) {
      const nextRequest = { ...settledRequest, requestRevision: Number(db.instructorRequests![requestAt].requestRevision || 0) + 1, updatedAt: new Date().toISOString() };
      db.instructorRequests![requestAt] = nextRequest;
      const ledgerKey = String(plan.termId || current.AdTermId);
      (db.instructorRequestReservationLedgers ||= {})[ledgerKey] = retainRequestReservations(held, nextRequest);
      settledRequests.push(nextRequest);
    }
    saveDatabase();
    if (plan.termId !== undefined) await markRegistrationRunsStale(plan.termId);
    settledRequests.forEach(announceInstructorRequestSaved);
    return { proposal: next, created, updated };
  },

  /* ══════════════════════════════════════════════════════════════════════
     سجلّ الاعتماد
     ══════════════════════════════════════════════════════════════════════

     وثيقةٌ واحدة لكل قسمٍ في فصلٍ واحد، مفتاحها scopeKey نفسه الذي تُحفظ به
     النسخ منذ سنوات. ولا تُنشأ إلا عند أول توقيع: «قيد الإعداد» هي الحالة
     الضمنية لكل قسمٍ لم يبدأ الدورة، فلا يُكتب لها صفٌّ في قاعدة البيانات —
     لأن كتابة سجلٍّ لكل قسمٍ في كل فصلٍ ليقول «لم يبدأ بعد» هي ضجيجٌ يُخزَّن،
     لا معلومة.                                                              */

  getScheduleApproval: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleApproval | undefined> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleApprovals").doc(scopeKey.replace(/:/g, "_")).get();
      return doc.exists ? (doc.data() as ScheduleApproval) : undefined;
    }
    return (db.scheduleApprovals || []).find(row => row.scopeKey === scopeKey);
  },

  /**
   * سجلّات الاعتماد لفصلٍ كامل، بكلية أو بغيرها.
   *
   * هذه هي القراءة التي يقوم عليها ميزان الأقسام عند العميد وصندوق الوارد عند
   * التسجيل: حالةُ كل قسمٍ دفعةً واحدة، لا استعلامٌ لكل قسمٍ على حدة — فكليةٌ
   * فيها عشرون قسماً كانت ستكلّف عشرين رحلةً إلى قاعدة البيانات في كل فتحة
   * شاشة.
   */
  getScheduleApprovalsForTerm: async (termId: number, collegeId?: number): Promise<ScheduleApproval[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      let query = firestoreDb.collection("scheduleApprovals").where("AdTermId", "==", Number(termId));
      if (collegeId) query = query.where("AdCollegeId", "==", Number(collegeId));
      const snap = await query.get();
      return snap.docs.map(doc => doc.data() as ScheduleApproval);
    }
    return (db.scheduleApprovals || []).filter(row =>
      Number(row.AdTermId) === Number(termId) && (!collegeId || Number(row.AdCollegeId) === Number(collegeId)));
  },

  /**
   * حفظٌ كامل للسجلّ، لا دمجٌ جزئي.
   *
   * كل مُعدِّلٍ لهذا السجلّ يقرؤه أولاً ثم يكتبه كاملاً، لأن حالاته مترابطة:
   * التوقيع يغيّر الحالة والتواقيع معاً، والإرجاع يغيّر الحالة والجولة
   * والتواقيع في نفس اللحظة. ودمجُ حقلٍ حقلاً كان سيسمح بحالةٍ نصفُها من
   * قرارٍ ونصفُها من قرارٍ آخر.
   */
  saveScheduleApproval: async (approval: ScheduleApproval): Promise<ScheduleApproval> => {
    /* المراجعةُ المقروءة هي ما يُشترط. وثيقةٌ قديمة بلا رقمٍ تُقرأ صفراً، وقسمٌ
       لم يُكتب له سجلٌّ بعد صفرٌ كذلك — فلا ينكسر شيءٌ مما كُتب قبل هذا. */
    const expected = Math.max(0, Number(approval.revision || 0));
    const row: ScheduleApproval = { ...approval, revision: expected + 1, updatedAt: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleApprovals").doc(row.scopeKey.replace(/:/g, "_"));
      return await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        const stored = doc.exists ? (doc.data() as ScheduleApproval) : undefined;
        if (Math.max(0, Number(stored?.revision || 0)) !== expected) throw new ApprovalRevisionConflict(stored);
        transaction.set(ref, row);
        return row;
      });
    }
    if (!Array.isArray(db.scheduleApprovals)) db.scheduleApprovals = [];
    const index = db.scheduleApprovals.findIndex(item => item.scopeKey === row.scopeKey);
    const stored = index === -1 ? undefined : db.scheduleApprovals[index];
    if (Math.max(0, Number(stored?.revision || 0)) !== expected) throw new ApprovalRevisionConflict(stored);
    if (index === -1) db.scheduleApprovals.push(row); else db.scheduleApprovals[index] = row;
    saveDatabase();
    return row;
  },

  /**
   * علامةُ «تعديلٌ ينتظر جولته» فوق آخر مراجعة (مراجعة 6). ليست حفظاً مشروطاً:
   * تقرأ الأحدث وتضيف العلامة وترفع المراجعة، فكلُّ من قرأ قبلها يخسر سباقه
   * ويعيد القراءة فيراها — فلا يمحوها حفظٌ كاملٌ قديم. لا تُنشئ وثيقةً غائبة:
   * قسمٌ بلا وثيقة لم يُعتمد، فلا جولة تُنتظر له.
   */
  markScheduleApprovalAmendmentPending: async (collegeId: number, sectionId: number, termId: number, marker: NonNullable<ScheduleApproval["amendmentPending"]>): Promise<boolean> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleApprovals").doc(scopeKey.replace(/:/g, "_"));
      return await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        if (!doc.exists) return false;
        const stored = doc.data() as ScheduleApproval;
        transaction.set(ref, { ...stored, amendmentPending: marker, revision: Math.max(0, Number(stored.revision || 0)) + 1, updatedAt: new Date().toISOString() });
        return true;
      });
    }
    const index = (db.scheduleApprovals || []).findIndex(item => item.scopeKey === scopeKey);
    if (index === -1) return false;
    const stored = db.scheduleApprovals![index];
    db.scheduleApprovals![index] = { ...stored, amendmentPending: marker, revision: Math.max(0, Number(stored.revision || 0)) + 1, updatedAt: new Date().toISOString() };
    saveDatabase();
    return true;
  },

  getShareLink: async (id: string): Promise<ScheduleShareLink | undefined> => {
    /* رمزٌ تجريبي لا يُبحث عنه في البيانات الحقيقية أبداً. */
    if (isDemoLinkToken(id) && !demoSandboxContext.getStore()) return undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleShareLinks").doc(id).get();
      return doc.exists ? doc.data() as ScheduleShareLink : undefined;
    }
    return (db.scheduleShareLinks || []).find(row => row.id === id);
  },

  /**
   * روابطُ أستاذٍ واحد التي تحمل رقمَه (الشخصيةُ وروابطُ الطلب): يسأل عنها اشتراكُ تقويمه
   * الثابت «هل بقيت له بطاقةٌ حيّة؟» (liveCardLinkFor). استعلامٌ واحد على حقلٍ واحد؛ والرقمُ
   * يُطابَق عدداً ونصاً كما في بقية الاستعلامات القديمة.
   */
  getShareLinksByInstructor: async (instructorId: number): Promise<ScheduleShareLink[]> => {
    const id = Number(instructorId || 0);
    if (!id) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleShareLinks").where("AdInstructorId", "in", [id, String(id)]).limit(500).get();
      return snap.docs.map(doc => doc.data() as ScheduleShareLink);
    }
    return (db.scheduleShareLinks || []).filter(row => Number(row.AdInstructorId || 0) === id);
  },

  /** Read a card's request links in one Firestore RPC instead of one round-trip per request. */
  getShareLinksByIds: async (ids: string[]): Promise<ScheduleShareLink[]> => {
    const unique = [...new Set(ids.map(String).filter(Boolean))].filter(id => !isDemoLinkToken(id) || demoSandboxContext.getStore());
    if (!unique.length) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const docs = await firestoreDb.getAll(...unique.map(id => firestoreDb!.collection("scheduleShareLinks").doc(id)));
      return docs.filter(doc => doc.exists).map(doc => doc.data() as ScheduleShareLink);
    }
    const byId = new Map((db.scheduleShareLinks || []).map(row => [row.id, row]));
    return unique.map(id => byId.get(id)).filter((row): row is ScheduleShareLink => Boolean(row));
  },

  revokeShareLink: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleShareLinks").doc(id).set({ revoked: true }, { merge: true });
      return;
    }
    const row = (db.scheduleShareLinks || []).find(item => item.id === id);
    if (!row) throw new Error("الرابط غير موجود");
    row.revoked = true;
    saveDatabase();
  },

  /** يمدّ صلاحيةَ رابطٍ حيّ ولا يقصّرها أبداً: إعادةُ الإرسال تُبقي الرابطَ الذي في يد الأستاذ وتؤخّر انتهاءه. */
  extendShareLinkExpiry: async (id: string, expiresAt: string): Promise<void> => {
    const later = (current?: string) => !current || Date.parse(expiresAt) > Date.parse(current);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleShareLinks").doc(id);
      await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        if (doc.exists && later((doc.data() as ScheduleShareLink).expiresAt)) transaction.set(ref, { expiresAt }, { merge: true });
      });
      return;
    }
    const row = (db.scheduleShareLinks || []).find(item => item.id === id);
    if (!row || !later(row.expiresAt)) return;
    row.expiresAt = expiresAt;
    saveDatabase();
  },

  /** الرابطُ الشخصيُّ يرث موعدَ الطلبات من بطاقة القسم؛ فإذا حلّت بطاقةٌ محلّ أخرى تبعها موعدُه. */
  setShareLinkRequestsCloseAt: async (id: string, requestsCloseAt: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleShareLinks").doc(id).set({ requestsCloseAt }, { merge: true });
      return;
    }
    const row = (db.scheduleShareLinks || []).find(item => item.id === id);
    if (!row) return;
    row.requestsCloseAt = requestsCloseAt;
    saveDatabase();
  },

  /** يسجّل إرسالاً أو زيارةً لأستاذٍ على رابط (دمجٌ لا استبدال). */
  markShareLinkInstructor: async (id: string, instructorId: number, patch: ShareLinkInstructorMark): Promise<void> => {
    const key = String(Number(instructorId) || 0);
    if (key === "0") return;
    const clean = Object.fromEntries(Object.entries(patch).filter(([, value]) => typeof value === "string" && value)) as ShareLinkInstructorMark;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleShareLinks").doc(id).set({ marks: { [key]: clean } }, { merge: true });
      return;
    }
    const row = (db.scheduleShareLinks || []).find(item => item.id === id);
    if (!row) return;
    row.marks = { ...(row.marks || {}), [key]: { ...(row.marks?.[key] || {}), ...clean } };
    saveDatabase();
  },

  // Read counters are best-effort telemetry; a failed write must never block a reader.
  touchShareLink: async (id: string): Promise<void> => {
    const lastViewedAt = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleShareLinks").doc(id)
        .set({ lastViewedAt, views: FieldValue.increment(1) }, { merge: true });
      return;
    }
    const row = (db.scheduleShareLinks || []).find(item => item.id === id);
    if (!row) return;
    row.views = Number(row.views || 0) + 1;
    row.lastViewedAt = lastViewedAt;
    saveDatabase();
  },

  createScheduleComment: async (entry: Omit<ScheduleComment, "id" | "createdAt" | "resolved"> & { resolved?: boolean }): Promise<ScheduleComment> => {
    const row: ScheduleComment = { ...entry, id: randomUUID(), createdAt: new Date().toISOString(), resolved: Boolean(entry.resolved) };
    /* Firestore refuses `undefined` outright — not as a null, as an error — so a
       note with no date («أحتاج تعديلاً» without one) failed the whole write and
       the instructor was told the system was broken. An absent field is absent,
       not undefined. */
    for (const key of Object.keys(row) as Array<keyof ScheduleComment>)
      if (row[key] === undefined) delete row[key];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleComments").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleComments)) db.scheduleComments = [];
    db.scheduleComments.unshift(row);
    if (db.scheduleComments.length > 2000) db.scheduleComments.length = 2000;
    saveDatabase();
    return row;
  },

  getScheduleComments: async (scheduleId: number): Promise<ScheduleComment[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleComments").where("scheduleId", "==", scheduleId).limit(100).get();
      return snap.docs.map(doc=>doc.data() as ScheduleComment).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    }
    return (db.scheduleComments || []).filter(row=>row.scheduleId===scheduleId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  },

  /**
   * Everything the instructors of one department have said, still unanswered.
   *
   * Deliberately scoped and deliberately unresolved-only: this is a tray, and a
   * tray that also shows what has been dealt with stops being read.
   */
  /**
   * ملاحظات نطاقٍ كامل — قسمٌ في فصل.
   *
   * القراءة القائمة كانت بالموعد الواحد، لأن الملاحظة كانت تأتي من بطاقة
   * أستاذٍ عن موعدٍ بعينه. أمّا مراجعة التسجيل فتقرأ القسم كله دفعةً واحدة:
   * صندوقُ الوارد يعرض «٥ خانات في ٤ صفوف» قبل أن يفتح الموظّف صفّاً واحداً،
   * وقراءةُ ذلك موعداً موعداً كانت ستكلّف رحلةً لكل صفٍّ في الجدول.
   */
  getScheduleCommentsByScope: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleComment[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /**
       * الترتيب عند قاعدة البيانات، لا بعد القصّ.
       *
       * القصُّ بحدٍّ أعلى ثم الترتيب في الذاكرة يعني أن أيَّ ألفٍ تصل هي التي
       * تُرتَّب — بترتيب المفاتيح لا بترتيب الزمن. وعلى هذه القائمة يُبنى عدُّ
       * الملاحظات الذي يمنع الإرسال ويسمح به، فقصٌّ عشوائيٌّ فيها يعني قراراً
       * عشوائياً. فليكن الترتيب أولاً، ثم يقع الحدّ على الأحدث.
       */
      return readCommentsOrdered(collection => collection
        .where("AdCollegeId", "==", Number(collegeId))
        .where("AdSectionId", "==", Number(sectionId))
        .where("AdTermId", "==", Number(termId)), 2000);
    }
    return (db.scheduleComments || [])
      .filter(row => Number(row.AdCollegeId) === Number(collegeId) && Number(row.AdSectionId) === Number(sectionId) && Number(row.AdTermId) === Number(termId))
      .sort(byNewestComment);
  },

  /**
   * ملاحظات الفصل كله، لكل الأقسام.
   *
   * صندوق وارد التسجيل يعرض عدّاد الملاحظات لكل قسمٍ في الكلية قبل أن يُفتح
   * قسمٌ واحد. وقراءتُه قسماً قسماً تعني رحلةً لكل قسم في كل فتحةِ شاشة، وهي
   * شاشةٌ تُفتح عشرين مرّةً في اليوم. فيُقرأ الفصل مرّةً ويُوزَّع في الذاكرة.
   */
  getScheduleCommentsForTerm: async (termId: number): Promise<ScheduleComment[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return readCommentsOrdered(collection => collection.where("AdTermId", "==", Number(termId)), 5000);
    }
    return (db.scheduleComments || [])
      .filter(row => Number(row.AdTermId) === Number(termId))
      .sort(byNewestComment);
  },

  getScheduleCommentById: async (id: string): Promise<ScheduleComment | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("scheduleComments").doc(id).get();
      return doc.exists ? (doc.data() as ScheduleComment) : undefined;
    }
    return (db.scheduleComments || []).find(row => row.id === id);
  },

  /**
   * ── المسح فعلٌ مقصود، لا غيابُ قيمة ───────────────────────────────────────
   *
   * كانت هذه الدالّة تُسقط كل حقلٍ قيمتُه `undefined` قبل الكتابة — وهو صوابٌ
   * لنداءٍ يريد أن يترك حقلاً كما هو، وخطأٌ تامٌّ لنداءٍ يريد أن يمحوه. والنداء
   * الذي يمحو موجودٌ فعلاً: إصرارُ التسجيل على ملاحظةٍ ردّ عليها القسم يمحو
   * الردّ لتعود الخانة برتقاليةً تنتظر. فكان الردّ يبقى، وتبقى الخانة رماديةً
   * إلى الأبد، ويُعدّ الإصرارُ قبولاً في كل عدٍّ بعده.
   *
   * فصار المحوُ يُطلب صراحةً بقائمة أسماء، ويبقى `undefined` معناه «لا تمسّ».
   * والفرق بين النيّتين لا يُستنتج من شكل القيمة؛ يُقال.
   */
  updateScheduleComment: async (
    id: string,
    fields: Partial<ScheduleComment>,
    clearFields: Array<keyof ScheduleComment> = [],
  ): Promise<ScheduleComment | undefined> => {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) if (value !== undefined) clean[key] = value;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleComments").doc(id);
      const doc = await ref.get();
      if (!doc.exists) return undefined;
      const updated = { ...(doc.data() as ScheduleComment), ...clean } as ScheduleComment;
      for (const key of clearFields) delete updated[key];
      /* كتابةٌ كاملة لا دمج: الدمج لا يحذف مفتاحاً، والحذف هو المقصود هنا. */
      await ref.set(updated);
      return updated;
    }
    if (!Array.isArray(db.scheduleComments)) db.scheduleComments = [];
    const index = db.scheduleComments.findIndex(row => row.id === id);
    if (index === -1) return undefined;
    const merged = { ...db.scheduleComments[index], ...clean } as ScheduleComment;
    for (const key of clearFields) delete merged[key];
    db.scheduleComments[index] = merged;
    saveDatabase();
    return db.scheduleComments[index];
  },

  deleteScheduleComment: async (id: string): Promise<boolean> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleComments").doc(id);
      const doc = await ref.get();
      if (!doc.exists) return false;
      await ref.delete();
      return true;
    }
    if (!Array.isArray(db.scheduleComments)) db.scheduleComments = [];
    const before = db.scheduleComments.length;
    db.scheduleComments = db.scheduleComments.filter(row => row.id !== id);
    if (db.scheduleComments.length === before) return false;
    saveDatabase();
    return true;
  },

  getStaffInbox: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleComment[]> => {
    const keep = (row: ScheduleComment) =>
      row.source === "staff-card" && !row.resolved &&
      Number(row.AdCollegeId) === collegeId && Number(row.AdTermId) === termId &&
      (!sectionId || Number(row.AdSectionId) === sectionId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleComments")
        .where("source", "==", "staff-card").where("AdTermId", "==", termId).limit(300).get();
      return snap.docs.map(doc => doc.data() as ScheduleComment).filter(keep)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return (db.scheduleComments || []).filter(keep).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /** How many notes one instructor has left today — the daily cap's counter. */
  countStaffNotesToday: async (instructorId: number): Promise<number> => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const mine = (row: ScheduleComment) =>
      row.source === "staff-card" && Number(row.fromInstructorId) === instructorId && row.createdAt >= since;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleComments")
        .where("fromInstructorId", "==", instructorId).limit(60).get();
      return snap.docs.map(doc => doc.data() as ScheduleComment).filter(mine).length;
    }
    return (db.scheduleComments || []).filter(mine).length;
  },

  /**
   * ── ما يحتاجه الطالب ──────────────────────────────────────────────────────
   *
   * One record per student hand (fingerprint + term + survey department). The
   * name and civil ID are stored only as field-level ciphertexts (see server.ts
   * sealStudentIdentity) because the authorised department needs them to act
   * on the case; the fingerprint is the duplicate key.
   *
   * Writing the same hand again UPDATES that record in place, inside one
   * transaction: same id, same case number, the first submission date kept,
   * and every decision the committee or registrar already made kept — a course
   * the student removed after a decision stays visible, flagged
   * `droppedByStudent` (rule: src/utils/studentNeedMerge.ts). It used to delete
   * and recreate, discarding those decisions, in two non-atomic steps.
   */
  /* في «مساري» (byKind) «اليد الواحدة» يدٌ لكل نوع طلب: كان طلبُ التعارض يمحو طلبَ فتح المقرّر قبله،
     وجوابُ «بعد التسجيل» يمحو حالةَ الخريج وقرارَ لجنتها (studentNeedKind). */
  saveStudentNeed: async (entry: Omit<StudentNeed, "id" | "createdAt">, options: { byKind?: boolean } = {}): Promise<StudentNeed> => {
    const now = new Date().toISOString();
    const sameHand = (item: StudentNeed) => {
      const itemSurveySection = Number(item.surveySectionId || item.AdSectionId || 0);
      const entrySurveySection = Number(entry.surveySectionId || entry.AdSectionId || 0);
      return item.fingerprint === entry.fingerprint && Number(item.AdTermId) === Number(entry.AdTermId)
        && itemSurveySection === entrySurveySection
        /* «مساري» وحده يفصل بالنوع؛ الاستبيان القديم يبقى حالةً واحدة برقمٍ واحد (تحقّقُ رقم الحالة فيه يفترض ذلك). */
        && (!options.byKind || studentNeedKind(item) === studentNeedKind(entry));
    };

    if (firestoreDb && !demoSandboxContext.getStore()) {
      const collection = firestoreDb.collection("studentNeeds");
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(collection.where("fingerprint", "==", entry.fingerprint).limit(500));
        const prior = snap.docs.map(doc => doc.data() as StudentNeed).filter(sameHand);
        const { row, removeIds } = mergeStudentResubmission(prior, entry, now, randomUUID());
        for (const id of removeIds) transaction.delete(collection.doc(id));
        transaction.set(collection.doc(row.id), row);
        return row;
      });
    }
    if (!Array.isArray(db.studentNeeds)) db.studentNeeds = [];
    const prior = db.studentNeeds.filter(sameHand);
    const { row, removeIds } = mergeStudentResubmission(prior, entry, now, randomUUID());
    const at = db.studentNeeds.findIndex(item => item.id === row.id);
    if (removeIds.length) db.studentNeeds = db.studentNeeds.filter(item => !removeIds.includes(item.id));
    const index = db.studentNeeds.findIndex(item => item.id === row.id);
    if (at >= 0 && index >= 0) db.studentNeeds[index] = row;
    else {
      db.studentNeeds.unshift(row);
      if (db.studentNeeds.length > 20000) db.studentNeeds.length = 20000;
    }
    saveDatabase();
    return row;
  },

  /**
   * يكتب حالةَ مقرّرٍ واحدٍ في طلب طالب.
   *
   * كتابةٌ موضعيةٌ عن قصد: `saveStudentNeed` تكتب طلبَ الطالب كلَّه (وتُبقي
   * القرارات)، وهذه تكتب قولاً واحداً عن مقرّرٍ واحد.
   *
   * وأحدثُ قولٍ في المقرّر هو قولُه: الحالةُ تُستبدل ولا تُكدَّس، فلا يقرأ
   * أحدٌ سجلاًّ يقول «سُجّل» و«رُدّ» معاً.
   */
  /**
   * `guard` يُسأل عن حالة المقرّر الحاليّة **داخل** المعاملة نفسها التي تكتب:
   * قرارُ اللجنة وقرارُ التسجيل على المقرّر نفسه في اللحظة نفسها لا يمرّ
   * أحدُهما على حالةٍ قديمة قرأها قبل أن يغيّرها الآخر. يُرجع سبب الرفض أو
   * null، والرفضُ يُرمى `StudentCourseStateConflict` بلا كتابة.
   */
  setStudentCourseState: async (needId: string, next: StudentCourseState,
    guard?: (current: StudentCourseState | undefined) => string | null): Promise<StudentNeed | undefined> => {
    const check = (current: StudentNeed) => {
      if (!guard) return;
      const existing = (current.courseStates || []).find(state => Number(state.courseId) === Number(next.courseId));
      const refusal = guard(existing);
      if (refusal) throw new StudentCourseStateConflict(refusal);
    };
    /* القرارُ الجديد يحلّ محلّ القديم — إلا رابطَ الشعبة التي فُتحت لهذا الطلب (scheduleId/sectionCode):
       يبقى حتى يُكتب صراحةً (ولو undefined لمحوه)، فلا يضيع بـ«سُجّل» أو «لم توافق اللجنة» بعد الفتح،
       ولا تبقى الشعبةُ في الجدول بلا أثرٍ يدلّ عليها. والحقولُ الفارغة لا تُكتب. */
    const merge = (current: StudentNeed): StudentNeed => {
      const existing: any = (current.courseStates || []).find(state => Number(state.courseId) === Number(next.courseId));
      const keep = existing?.scheduleId && !("scheduleId" in next) ? { scheduleId: existing.scheduleId, sectionCode: existing.sectionCode } : {};
      const written = Object.fromEntries(Object.entries({ ...keep, ...next }).filter(([, value]) => value !== undefined)) as unknown as StudentCourseState;
      return {
        ...current,
        courseStates: [
          ...(current.courseStates || []).filter(state => Number(state.courseId) !== Number(next.courseId)),
          written,
        ],
      };
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* ── قراران في لحظةٍ واحدة ──────────────────────────────────────────
       *
       * قراءةٌ ثم كتابةٌ ليستا عمليةً واحدة: موظّفان يقرّران في طالبٍ واحدٍ
       * معاً — أو موظّفٌ واحدٌ ينقر مقرّراً ثانياً قبل أن يعود الأول — فكلٌّ
       * يقرأ الوثيقةَ نفسَها ثم يكتبها كاملةً، فيمحو الثاني قرارَ الأول بلا
       * أن يقول شيئاً لأحد. والشاشةُ تسمح به: تُعطّل المقرّرَ المشغولَ وحدَه.
       *
       * والمعاملةُ تجعلهما عمليةً واحدة: من يخسر السباقَ يُعاد قراءتُه
       * ودمجُه، فيبقى القراران.
       */
      const ref = firestoreDb.collection("studentNeeds").doc(needId);
      return await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        if (!doc.exists) return undefined;
        check(doc.data() as StudentNeed);
        const merged = merge(doc.data() as StudentNeed);
        transaction.set(ref, merged);
        return merged;
      });
    }
    if (!Array.isArray(db.studentNeeds)) db.studentNeeds = [];
    const at = db.studentNeeds.findIndex(row => row.id === needId);
    if (at < 0) return undefined;
    check(db.studentNeeds[at]);
    db.studentNeeds[at] = merge(db.studentNeeds[at]);
    saveDatabase();
    return db.studentNeeds[at];
  },

  /**
   * قرارُ جهةٍ واحدةٍ في الحالة كلها (طلبُ الخريج بلا مقرّرات).
   *
   * النمطُ نفسُه الذي يكتب به `setStudentCourseState`: القاعدةُ تُسأل داخل
   * المعاملة على الحالة كما هي لحظتَها (`studentCaseRefusal`)، فقرارا اللجنة
   * والتسجيل في اللحظة نفسها لا يمرّ أحدهما على حالةٍ قديمة. `next === null`
   * يسحب قرارَ تلك الجهة.
   */
  setStudentCaseDecision: async (needId: string, side: StudentCaseSide, next: StudentCaseDecision | null,
    guard?: (current: StudentNeed) => string | null): Promise<StudentNeed | undefined> => {
    const merge = (current: StudentNeed): StudentNeed => {
      /* ختمُ ما رآه الكاتب (src/utils/staleWrite.ts) يُسأل أولاً، داخل المعاملة نفسها. */
      const stale = guard?.(current);
      if (stale) throw new StudentCourseStateConflict(stale);
      const refusal = studentCaseRefusal(current.caseState, side, next);
      if (refusal) throw new StudentCourseStateConflict(refusal);
      return { ...current, caseState: applyStudentCaseDecision(current.caseState, side, next) };
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("studentNeeds").doc(needId);
      return await firestoreDb.runTransaction(async transaction => {
        const doc = await transaction.get(ref);
        if (!doc.exists) return undefined;
        const merged = merge(doc.data() as StudentNeed);
        transaction.set(ref, merged);
        return merged;
      });
    }
    if (!Array.isArray(db.studentNeeds)) db.studentNeeds = [];
    const at = db.studentNeeds.findIndex(row => row.id === needId);
    if (at < 0) return undefined;
    db.studentNeeds[at] = merge(db.studentNeeds[at]);
    saveDatabase();
    return db.studentNeeds[at];
  },

  /** سجلٌّ واحدٌ بمعرّفه. يحتاجه مسارُ الحالة ليتحقّق من نطاقه قبل الكتابة. */
  getStudentNeedById: async (needId: string): Promise<StudentNeed | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("studentNeeds").doc(needId).get();
      return doc.exists ? (doc.data() as StudentNeed) : undefined;
    }
    return (db.studentNeeds || []).find(row => row.id === needId);
  },

  /** Every answer for one board. The only read the coordinator's side needs. */
  /**
   * Every answer this section has ever collected, all terms.
   *
   * The per-term read above is what a reading of *this* term needs. This one is
   * what learning a sequence needs: the same fingerprinted hand appearing in two
   * terms is what makes «what follows what» knowable at all. Single-field
   * query, so no composite index is involved.
   */
  getStudentNeedHistory: async (collegeId: number, sectionId: number): Promise<StudentNeed[]> => {
    const mine = (item: StudentNeed) => {
      if (Number(item.AdCollegeId) !== collegeId) return false;
      if (!sectionId) return true;
      return Number(item.surveySectionId || item.AdSectionId || 0) === sectionId;
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      // `surveySectionId` was added after the first deployed surveys. Read by
      // college and filter in memory so old records are not made invisible by a
      // field they could never have carried.
      return (await readStudentNeedsWhere("AdCollegeId", collegeId)).filter(mine);
    }
    return (db.studentNeeds || []).filter(mine);
  },

  /**
   * ── يدٌ واحدة، لا فصلٌ كامل ────────────────────────────────────────────────
   *
   * فحصُ الهوية والإرسال وصفحةُ الحالة كانت تسأل «هل لهذا الطالب طلبٌ؟» بقراءة
   * **كل طلبات الكلية في الفصل** ثم البحث فيها بالذاكرة. على ألفٍ يعمل، وعلى
   * خمسةٍ وعشرين ألف طالبٍ يقرأ كلُّ إرسالٍ آلافَ الوثائق أربع مرات، فتنتهي
   * الحصةُ اليومية قبل أن يمرّ الصباح.
   *
   * البصمةُ حقلٌ واحدٌ له فهرسُ الحقل المفرد التلقائي، فالسؤالُ بها يقرأ ما
   * يخصّ الطالب وحده — وهو ما تفعله `saveStudentNeed` أصلاً. والتصفيةُ بالكلية
   * والفصل في الذاكرة على ما رجع (عشراتٌ لا آلاف)، كي لا يلزم فهرسٌ مركّب.
   */
  getStudentNeedsByFingerprint: async (fingerprint: string, collegeId: number, termId: number): Promise<StudentNeed[]> => {
    /* كليةٌ = 0: كلُّ الكليات (طلبٌ في مقرراتِ قسمٍ من كليةٍ أخرى يُحفظ باسم كليّة المقرر). */
    const mine = (item: StudentNeed) => item.fingerprint === fingerprint
      && (!Number(collegeId) || Number(item.AdCollegeId) === Number(collegeId)) && Number(item.AdTermId) === Number(termId);
    if (!fingerprint) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* كلُّ ما بصمته هذه — صفحةً صفحة — ثم الفصلُ والكلية في الذاكرة: حدٌّ بلا ترقيمٍ
         يُسقط سجلَّ الفصل المطلوب لمن تراكمت له سجلاتٌ في فصولٍ وكلياتٍ كثيرة. */
      const out: StudentNeed[] = [];
      let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      for (;;) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("studentNeeds")
          .where("fingerprint", "==", fingerprint).orderBy(FieldPath.documentId()).limit(STUDENT_NEEDS_PAGE);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        for (const doc of snap.docs) { const item = doc.data() as StudentNeed; if (mine(item)) out.push(item); }
        if (snap.size < STUDENT_NEEDS_PAGE) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out;
    }
    return (db.studentNeeds || []).filter(mine);
  },

  /**
   * «مساري» يقرأ حالات صاحب الجلسة عبر الفصول، كي تبقى متابعة الحالة القديمة
   * متاحة بعد انتهاء نافذة الاستبيان. القراءة بالبصمة وحدها ثم ترقيم كل الصفحات؛
   * لا يُكشف سجلّ طالب آخر ولا يُسقط تاريخٌ قديم بسبب حدٍّ صامت.
   */
  getStudentNeedHistoryByFingerprint: async (fingerprint: string): Promise<StudentNeed[]> => {
    if (!fingerprint) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const out: StudentNeed[] = [];
      let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      for (;;) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("studentNeeds")
          .where("fingerprint", "==", fingerprint).orderBy(FieldPath.documentId()).limit(STUDENT_NEEDS_PAGE);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        for (const doc of snap.docs) out.push(doc.data() as StudentNeed);
        if (snap.size < STUDENT_NEEDS_PAGE) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out;
    }
    return (db.studentNeeds || []).filter(item => item.fingerprint === fingerprint);
  },

  /**
   * ── قواعدُ الصحيفة: مسوّدةٌ تُراجَع، ونسخةٌ معتمدة تُقرأ ─────────────────────
   *
   * وثيقتان لكل صحيفة بالمفتاح نفسه (planId): `curriculumRuleDrafts` يعدّلها القسم
   * ويراجعها، و`curriculumRuleSets` هي المعتمدة التي يقرؤها المحرّكُ وبابُ
   * الطالب. لا يكتب أحدٌ في المعتمدة إلا `approveRuleDraft`، في معاملةٍ واحدة،
   * وبشرط ألا تكون المسوّدةُ تغيّرت بين ما رآه المعتمِد وما اعتمده.
   */
  getRuleDraft: async (planId: string): Promise<CurriculumRuleSet | undefined> => {
    if (!planId) return undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("curriculumRuleDrafts").doc(planId).get();
      return doc.exists ? (doc.data() as CurriculumRuleSet) : undefined;
    }
    return (db.curriculumRuleDrafts || []).find(row => row.id === planId);
  },
  getRuleSet: async (planId: string): Promise<CurriculumRuleSet | undefined> => {
    if (!planId) return undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("curriculumRuleSets").doc(planId).get();
      return doc.exists ? (doc.data() as CurriculumRuleSet) : undefined;
    }
    return (db.curriculumRuleSets || []).find(row => row.id === planId);
  },
  /** كلُّ المسوّدات: عددُها بعددِ الصحائف (عشراتٌ) فتُقرأ كلُّها وتُصفّى في الذاكرة. */
  /**
   * ── رادارُ التسجيل ───────────────────────────────────────────────────────────
   * كلُّ ملفّات الطلبة (بلا أسماء) لتُغذّي المحرّك. ترقيمٌ صفحةً صفحة؛ وسقفٌ يحمي الذاكرة.
   */
  listStudentProfiles: async (limit = 60000): Promise<StudentProfile[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const out: StudentProfile[] = [];
      let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      while (out.length < limit) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("studentProfiles").orderBy(FieldPath.documentId()).limit(1000);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        for (const doc of snap.docs) out.push(doc.data() as StudentProfile);
        if (snap.size < 1000) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out.slice(0, limit);
    }
    return [...(db.studentProfiles || [])].slice(0, limit);
  },
  /**
   * ملفاتُ من فعّل تنبيهات «مساري» (`pushOn`): استعلامٌ بالمساواة على حقلٍ مفرد يكفيه الفهرسُ التلقائي، صفحةً بعد صفحة
   * (`after` = بصمةُ آخر ملفٍّ في الصفحة السابقة) فيقرأ المُرسِلُ المجدولُ دفعةً محدودة لا الجامعةَ كلَّها.
   */
  listPushStudentProfiles: async (after = "", limit = 200): Promise<StudentProfile[]> => {
    const size = Math.max(1, Math.min(500, Math.floor(limit) || 200));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      let query: FirebaseFirestore.Query = firestoreDb.collection("studentProfiles").where("pushOn", "==", true).orderBy(FieldPath.documentId()).limit(size);
      if (after) query = query.startAfter(after);
      return (await query.get()).docs.map(doc => doc.data() as StudentProfile);
    }
    return (db.studentProfiles || []).filter(profile => profile.pushOn === true && String(profile.id) > after)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, size);
  },
  /**
   * ملفاتُ قسمٍ واحد، بالحقول التي يقرؤها عدّادُ الرغبات وحدها (القسم والكلية والرغبات): استعلامٌ
   * بالمساواة على حقلٍ واحد يكفيه الفهرسُ التلقائي، ولا تُقرأ ملفاتُ الأقسام الأخرى في الكلية.
   */
  getStudentProfilesBySection: async (sectionId: number, limit = 60000): Promise<StudentProfile[]> => {
    if (!Number.isInteger(sectionId) || sectionId <= 0) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const out: StudentProfile[] = [];
      let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      while (out.length < limit) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("studentProfiles")
          .where("AdSectionId", "==", sectionId).orderBy(FieldPath.documentId()).select("AdSectionId", "AdCollegeId", "wishes").limit(1000);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        for (const doc of snap.docs) out.push(doc.data() as StudentProfile);
        if (snap.size < 1000) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out.slice(0, limit);
    }
    return (db.studentProfiles || []).filter(profile => Number(profile.AdSectionId) === sectionId).slice(0, limit);
  },
  /**
   * Profiles for one college's demand analysis. The query scopes the Firestore
   * scan before pagination; section and term are filtered by the pure merge
   * helper so this uses the ordinary college index without a new composite
   * index or an all-university profile read on each department screen.
   */
  getStudentProfilesByCollege: async (collegeId: number, limit = 60000): Promise<StudentProfile[]> => {
    if (!Number.isInteger(collegeId) || collegeId <= 0) return [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const out: StudentProfile[] = [];
      let last: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      while (out.length < limit) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("studentProfiles")
          .where("AdCollegeId", "==", collegeId).orderBy(FieldPath.documentId()).limit(1000);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        for (const doc of snap.docs) out.push(doc.data() as StudentProfile);
        if (snap.size < 1000) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out.slice(0, limit);
    }
    return (db.studentProfiles || []).filter(profile => Number(profile.AdCollegeId) === collegeId).slice(0, limit);
  },
  /**
   * قفلٌ في قاعدة البيانات لتحديثٍ واحد لكل فصل: مديران على نسختين من الخادم لا يشغّلان
   * معاً (وإلا كتب كلٌّ فوق تذاكر الآخر وتركا الملخّصَ يشير إلى تحديثٍ كُنست تذاكرُه).
   * ينتهي وحدَه بعد `ttlMs` إن مات الخادمُ في منتصف العمل.
   */
  acquireRegistrationRunLease: async (termId: number, holder: string, ttlMs = 15 * 60_000): Promise<boolean> => {
    const now = Date.now();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("registrationRunLocks").doc(String(termId));
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        const until = snap.exists ? Number((snap.data() as any).until) || 0 : 0;
        if (until > now) return false;
        transaction.set(ref, { until: now + ttlMs, holder });
        return true;
      });
    }
    const held = localRunLeases.get(termId);
    if (held && held.until > now) return false;
    localRunLeases.set(termId, { until: now + ttlMs, holder });
    return true;
  },
  releaseRegistrationRunLease: async (termId: number, holder: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("registrationRunLocks").doc(String(termId));
      await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        if (snap.exists && (snap.data() as any).holder === holder) transaction.delete(ref);
      });
      return;
    }
    if (localRunLeases.get(termId)?.holder === holder) localRunLeases.delete(termId);
  },
  /**
   * قفلُ تثبيت رغبات الأساتذة في الجدول، لكل فصل، في قاعدة البيانات: تثبيتان متزامنان على
   * نسختين من الخادم (أو منطقتين) يفحص كلٌّ منهما أسبوعاً لا يرى ما يكتبه الآخر، فقد يحجزان
   * القاعةَ أو الأستاذَ نفسَه. قفلُ الذاكرة لا يرى إلا نسختَه. ينتهي وحدَه إن مات الخادم.
   */
  acquireScheduleApplyLease: async (key: string, holder: string, ttlMs = 2 * 60_000): Promise<boolean> => {
    const now = Date.now();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleApplyLocks").doc(key.replace(/[^\w-]/g, "_"));
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        const until = snap.exists ? Number((snap.data() as any).until) || 0 : 0;
        if (until > now) return false;
        transaction.set(ref, { until: now + ttlMs, holder });
        return true;
      });
    }
    const held = localApplyLeases.get(key);
    if (held && held.until > now) return false;
    localApplyLeases.set(key, { until: now + ttlMs, holder });
    return true;
  },
  /** يمدّ أجلَ القفل ما دام صاحبُه يعمل (تثبيتٌ طويل لا يفقد قفله في منتصفه). */
  renewScheduleApplyLease: async (key: string, holder: string, ttlMs = 2 * 60_000): Promise<boolean> => {
    const now = Date.now();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleApplyLocks").doc(key.replace(/[^\w-]/g, "_"));
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        if (!snap.exists || (snap.data() as any).holder !== holder) return false;
        transaction.set(ref, { until: now + ttlMs, holder });
        return true;
      });
    }
    const held = localApplyLeases.get(key);
    if (!held || held.holder !== holder) return false;
    localApplyLeases.set(key, { until: now + ttlMs, holder });
    return true;
  },
  releaseScheduleApplyLease: async (key: string, holder: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleApplyLocks").doc(key.replace(/[^\w-]/g, "_"));
      await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        if (snap.exists && (snap.data() as any).holder === holder) transaction.delete(ref);
      });
      return;
    }
    if (localApplyLeases.get(key)?.holder === holder) localApplyLeases.delete(key);
  },

  /* ── آلة الزمن: سيناريوهاتٌ محفوظة واعتمادٌ ذرّي ───────────────────────── */
  getTimeMachineScenarios: async (termId: number, collegeId: number, sectionId: number): Promise<TmScenarioRecord[]> => {
    const mine = (row: TmScenarioRecord) => Number(row.termId) === Number(termId) && Number(row.collegeId) === Number(collegeId) && Number(row.sectionId) === Number(sectionId);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("timeMachineScenarios").where("termId", "==", Number(termId)).get();
      return snap.docs.map(doc => doc.data() as TmScenarioRecord).filter(mine).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return (db.timeMachineScenarios || []).filter(mine).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  getTimeMachineScenario: async (id: string): Promise<TmScenarioRecord | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("timeMachineScenarios").doc(String(id)).get();
      return doc.exists ? doc.data() as TmScenarioRecord : undefined;
    }
    return (db.timeMachineScenarios || []).find(row => row.id === id);
  },
  /** حفظٌ بختم إصدار: `expectedRevision` يمنع الكتابة فوق نسخة زميلٍ أحدث. */
  saveTimeMachineScenario: async (row: TmScenarioRecord, expectedRevision?: number): Promise<TmScenarioRecord> => {
    const next = { ...row, revision: Number(row.revision || 0) + 1, updatedAt: new Date().toISOString() };
    const stale = (current?: TmScenarioRecord) => expectedRevision !== undefined && Number(current?.revision || 0) !== Number(expectedRevision);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("timeMachineScenarios").doc(row.id);
      await firestoreDb.runTransaction(async tx => {
        const current = await tx.get(ref);
        if (stale(current.exists ? current.data() as TmScenarioRecord : undefined)) throw new RequestReservationConflict("تغيّر السيناريو من جهازٍ آخر. أعد فتحه.");
        tx.set(ref, next);
      });
      return next;
    }
    const list = db.timeMachineScenarios ||= [];
    const at = list.findIndex(item => item.id === row.id);
    if (stale(at >= 0 ? list[at] : undefined)) throw new RequestReservationConflict("تغيّر السيناريو من جهازٍ آخر. أعد فتحه.");
    if (at >= 0) list[at] = next; else list.unshift(next);
    saveDatabase();
    return next;
  },
  deleteTimeMachineScenario: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("timeMachineScenarios").doc(String(id)).delete(); return; }
    db.timeMachineScenarios = (db.timeMachineScenarios || []).filter(row => row.id !== id);
    saveDatabase();
  },

  /**
   * اعتمادُ سيناريو (أو استعادةُ نقطته) كلُّه أو لا شيء.
   *
   * الأجسامُ وصلت من فحص معالجَي الحفظ الجافّ (المسار المركزي). وهنا، داخل معاملةٍ
   * واحدة، يُعاد قراءةُ الفصل الحيّ: إصدارُ كل صفّ، وحجوزُ الطلبات، ونوافذُ الاستعارة،
   * والتعارضُ الماديّ على الأسبوع النهائي — ثم تُكتب الصفوف ووثيقةُ السيناريو معاً.
   * أيُّ اختلافٍ يرمي ولا يُكتب شيء.
   */
  commitTimeMachinePlan: async (termId: number, scenarioId: string, expectedScenarioRevision: number,
    operations: Array<
      | { kind: "update"; rowId: number; body: Partial<FSchedule>; expectedRev: number }
      | { kind: "create"; body: Partial<FSchedule>; fixedId?: number }
      | { kind: "delete"; rowId: number; expectedRev: number }>,
    finalize: (result: { rows: FSchedule[]; before: FSchedule[]; createdIds: number[]; deletedIds: number[] }, current: TmScenarioRecord) => TmScenarioRecord,
    normalize: (row: FSchedule) => FSchedule, placeholders: Set<number>,
    validateFinalWeek?: (rows: FSchedule[], week: FSchedule[], baseline?: FSchedule[]) => Promise<void>,
    /** استعادة: الأسبوعُ كما كان قبل الاعتماد (بلا ما وُلد أو تعدّل بعده)، فلا يُحسب ما كان قائماً فيه جديداً (A6). */
    restoreBaseline?: (week: FSchedule[], touched: ReadonlySet<number>) => FSchedule[]): Promise<{ scenario: TmScenarioRecord; rows: FSchedule[]; deletedIds: number[] }> => {
    const needIds = operations.filter(op => op.kind === "create" && !op.fixedId).length;
    const firstId = firestoreDb && !demoSandboxContext.getStore() && needIds ? await reserveFirestoreIds("schedules", needIds) : 0;
    const compute = async (week: FSchedule[], current: TmScenarioRecord | undefined, entries: RequestReservation[], startId: number, windows: ApprovedHallWindow[]) => {
      if (!current || Number(current.revision || 0) !== Number(expectedScenarioRevision))
        throw new RequestReservationConflict("تغيّر السيناريو أثناء الاعتماد. أعد فتحه.");
      const byId = new Map(week.map(row => [Number(row.id), row]));
      const written: FSchedule[] = [], before: FSchedule[] = [], createdIds: number[] = [], deletedIds: number[] = [];
      const changed = new Set<number>();
      let nextId = startId;
      for (const op of operations) {
        if (op.kind === "create") {
          const id = op.fixedId || nextId++;
          if (byId.has(id)) throw new ScheduleRevisionConflict(byId.get(id)!);
          const row = { ...op.body, id, rev: 1 } as FSchedule;
          assertRequestReservationWrite(row, entries);
          written.push(row); createdIds.push(id);
          continue;
        }
        const live = byId.get(op.rowId);
        if (!live || Number(live.rev || 0) !== Number(op.expectedRev)) throw new ScheduleRevisionConflict(live || ({ id: op.rowId } as FSchedule));
        changed.add(op.rowId); before.push(live);
        if (op.kind === "update") {
          const row = { ...live, ...op.body, id: live.id, rev: Number(live.rev || 0) + 1 } as FSchedule;
          assertRequestReservationWrite(live, entries.filter(entry => entry.offeringRowIds.includes(op.rowId)));
          assertRequestReservationWrite(row, entries.filter(entry => !entry.offeringRowIds.includes(op.rowId)));
          written.push(row);
        } else {
          assertRequestReservationWrite(live, entries.filter(entry => entry.offeringRowIds.includes(op.rowId)));
          deletedIds.push(op.rowId);
        }
      }
      const finalWeek = [...week.filter(row => !changed.has(Number(row.id))), ...written];
      if (written.some(row => scheduleViolatesApprovedBarterWindow(row, windows)))
        throw new RequestReservationConflict("القاعة محجوزة ضمن نافذة استعارة معتمدة لهذا اليوم والوقت.");
      /* لا تعارضَ جديداً: ما يحمله الصفُّ المكتوب من موانع لا يزيد على ما حمله قبل الكتابة. */
      const blockingOf = (rows: FSchedule[], universe: FSchedule[]) => rows.length
        ? findConflicts(rows.map(normalize), universe.map(normalize), { placeholderInstructorIds: placeholders }).filter(isBlockingConflict).length : 0;
      const baselineWeek = restoreBaseline ? restoreBaseline(finalWeek, new Set(written.map(row => Number(row.id)))) : undefined;
      if (baselineWeek
        ? blockingOf(written, finalWeek) > blockingOf(written, baselineWeek)
        : blockingOf(written, finalWeek) > blockingOf(before.filter(row => !deletedIds.includes(Number(row.id))), week))
        throw new RequestReservationConflict("تغيّر الجدول الحيّ وظهر تعارضٌ أثناء الاعتماد. أعد فحص السيناريو.");
      if (validateFinalWeek) await validateFinalWeek(written, finalWeek, baselineWeek);
      const scenario = finalize({ rows: written, before, createdIds, deletedIds }, current);
      return { scenario: { ...scenario, revision: Number(current.revision || 0) + 1, updatedAt: new Date().toISOString() }, rows: written, deletedIds, finalWeek };
    };
    let result: { scenario: TmScenarioRecord; rows: FSchedule[]; deletedIds: number[] };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const scenarioRef = firestoreDb.collection("timeMachineScenarios").doc(scenarioId);
      const ledgerRef = firestoreDb.collection("instructorRequestReservations").doc(String(termId));
      result = await firestoreDb.runTransaction(async tx => {
        const [stored, ledger, schedules, barterSnapshot] = await Promise.all([tx.get(scenarioRef), tx.get(ledgerRef),
          tx.get(firestoreDb!.collection("schedules").where("AdTermId", "in", [termId, String(termId)])),
          tx.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [termId, String(termId)]))]);
        const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
        const planned = await compute(schedules.docs.map(doc => doc.data() as FSchedule), stored.exists ? stored.data() as TmScenarioRecord : undefined,
          ledger.data()?.entries || [], firstId, windows);
        planned.deletedIds.forEach(id => tx.delete(firestoreDb!.collection("schedules").doc(`schedule_${id}`)));
        planned.rows.forEach(row => tx.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`), row));
        tx.set(scenarioRef, planned.scenario);
        return { scenario: planned.scenario, rows: planned.rows, deletedIds: planned.deletedIds };
      }, { maxAttempts: 20 });
    } else {
      result = await withSerialLock(`request-reservations:${termId}`, async () => {
        const list = db.timeMachineScenarios ||= [];
        const at = list.findIndex(row => row.id === scenarioId);
        const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === termId));
        const planned = await compute(db.schedules.filter(row => Number(row.AdTermId) === termId), at >= 0 ? list[at] : undefined,
          db.instructorRequestReservationLedgers?.[String(termId)] || [], Math.max(0, ...db.schedules.map(row => Number(row.id))) + 1, windows);
        db.schedules = [...db.schedules.filter(row => Number(row.AdTermId) !== termId), ...planned.finalWeek];
        list[at] = planned.scenario;
        saveDatabase();
        return { scenario: planned.scenario, rows: planned.rows, deletedIds: planned.deletedIds };
      });
    }
    invalidateSchedules(); invalidateReference(REFERENCE_KEYS.scheduleCount);
    await markRegistrationRunsStale(termId);
    return result;
  },
  getRegistrationRun: async (termId: number): Promise<RegistrationRun | undefined> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("registrationRuns").doc(String(termId)).get();
      return doc.exists ? (doc.data() as RegistrationRun) : undefined;
    }
    return (db.registrationRuns || []).find(row => row.id === String(termId));
  },
  /** يُقدِّم الرادار المحفوظ حين يتغيّر مُدخَلٌ لا تراه أختامُه الزمنية (كالسقف الجامعي لوحدات الطالب). */
  markRegistrationRunsStale: (termId?: number): Promise<void> => markRegistrationRunsStale(termId),
  getRegistrationTicket: async (termId: number, fingerprint: string): Promise<RegistrationTicket | undefined> => {
    if (!fingerprint) return undefined;
    const id = `${termId}_${fingerprint}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("registrationTickets").doc(id).get();
      return doc.exists ? (doc.data() as RegistrationTicket) : undefined;
    }
    return (db.registrationTickets || []).find(row => row.id === id);
  },
  /**
   * يحفظ نتيجةَ تحديث: التذاكرُ دُفعاتٍ (٤٠٠ في الدفعة)، ثم الملخّصُ آخراً — فالباب لا يقرأ
   * إلا ما اكتمل: تذكرةٌ لا يطابق `runId` ملخّصَها تُهمل. ولا تُحذف تذاكرُ الرادار السابقة
   * (تُهمل ولا تُقرأ؛ ويحذفها مطهّرُ الملفات حين يحذف ملفَّ صاحبها).
   */
  saveRegistrationRun: async (run: RegistrationRun, tickets: RegistrationTicket[]): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      for (let i = 0; i < tickets.length; i += 400) {
        const batch = firestoreDb.batch();
        for (const ticket of tickets.slice(i, i + 400)) batch.set(firestoreDb.collection("registrationTickets").doc(ticket.id), ticket);
        await batch.commit();
      }
      await firestoreDb.collection("registrationRuns").doc(run.id).set(run);
      /* كنسُ تذاكر الرادار السابقة لهذا الفصل (طلبةٌ حُذفت ملفّاتهم أو خرجوا من الحساب). */
      let after: FirebaseFirestore.QueryDocumentSnapshot | null = null;
      for (;;) {
        let query: FirebaseFirestore.Query = firestoreDb.collection("registrationTickets").where("termId", "==", run.termId).orderBy(FieldPath.documentId()).limit(400);
        if (after) query = query.startAfter(after);
        const page = await query.get();
        const old = page.docs.filter(doc => (doc.data() as RegistrationTicket).runId !== run.runId);
        if (old.length) { const batch = firestoreDb.batch(); old.forEach(doc => batch.delete(doc.ref)); await batch.commit(); }
        if (page.size < 400) break;
        after = page.docs[page.docs.length - 1];
      }
      return;
    }
    if (!Array.isArray(db.registrationTickets)) db.registrationTickets = [];
    if (!Array.isArray(db.registrationRuns)) db.registrationRuns = [];
    db.registrationTickets = db.registrationTickets.filter(row => row.termId !== run.termId).concat(tickets);
    db.registrationRuns = db.registrationRuns.filter(row => row.id !== run.id).concat(run);
    saveDatabase();
  },
  /**
   * ── «هل سجلت؟»: عدّاداتٌ مشاظِرة ─────────────────────────────────────────────
   * كلُّ جوابٍ يطرح قديمَه ويضيف جديدَه في شظيةٍ يحدّدها اسمُ الطالب المجزّأ (٦٤ شظية)،
   * فلا تتزاحم آلافُ الكتابات على وثيقةٍ واحدة يومَ التسجيل. القراءةُ تجمع الشظايا.
   */
  /**
   * يكتب جوابَ الطالب وعدّاداتِه **معاً** (معاملةٌ واحدة على وثيقتي الملف والشظية): إن ماتت
   * العمليةُ في المنتصف لا يبقى جوابٌ بلا عدٍّ، ولا يُحسب القديمُ مرتين عند إعادة المحاولة.
   * `mutate` يُرجع الملفَّ الجديد (وفيه `registration` الجديد) أو undefined لترك الحال.
   */
  recordRegistrationAnswers: async (fingerprint: string, termId: number, mutate: (current: StudentProfile | undefined) => StudentProfile | undefined): Promise<StudentProfile | undefined> => {
    if (!fingerprint) throw new Error("بصمة الطالب مطلوبة");
    const OUTCOME_SHARDS = 64;
    let h = 2166136261; for (let i = 0; i < fingerprint.length; i++) { h ^= fingerprint.charCodeAt(i); h = Math.imul(h, 16777619); }
    const shard = (h >>> 0) % OUTCOME_SHARDS, id = `${termId}_${shard}`;
    const deltaOf = (before: StudentRegistrationReport["answers"] | undefined, after: StudentRegistrationReport["answers"] | undefined) => {
      const delta = new Map<number, { registered: number; stuck: number; full: number; prereq: number; conflict: number; other: number }>();
      const bump = (answers: StudentRegistrationReport["answers"] | undefined, sign: 1 | -1) => {
        for (const answer of answers || []) {
          const row = delta.get(answer.courseId) || { registered: 0, stuck: 0, full: 0, prereq: 0, conflict: 0, other: 0 };
          if (answer.state === "registered") row.registered += sign; else { row.stuck += sign; row[answer.reason || "other"] += sign; }
          delta.set(answer.courseId, row);
        }
      };
      bump(before, -1); bump(after, 1);
      return { delta, students: (after && after.length ? 1 : 0) - (before && before.length ? 1 : 0) };
    };
    const termAnswers = (profile: StudentProfile | undefined) => (profile?.registration && profile.registration.termId === termId ? profile.registration.answers : undefined);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const profileRef = firestoreDb.collection("studentProfiles").doc(fingerprint);
      const shardRef = firestoreDb.collection("registrationOutcomes").doc(id);
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(profileRef);
        const current = snap.exists ? (snap.data() as StudentProfile) : undefined;
        const next = mutate(current);
        if (!next) return current;
        const { delta, students } = deltaOf(termAnswers(current), termAnswers(next));
        const byCourse: Record<string, any> = {};
        for (const [courseId, row] of delta) byCourse[String(courseId)] = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, FieldValue.increment(v)]));
        transaction.set(profileRef, { ...next, id: fingerprint, fingerprint });
        transaction.set(shardRef, { id, termId, shard, students: FieldValue.increment(students), byCourse, updatedAt: new Date().toISOString() }, { merge: true });
        return next;
      });
    }
    if (!Array.isArray(db.studentProfiles)) db.studentProfiles = [];
    const index = db.studentProfiles.findIndex(row => row.id === fingerprint);
    const current = index >= 0 ? db.studentProfiles[index] : undefined;
    const next = mutate(current);
    if (!next) return current;
    const { delta, students } = deltaOf(termAnswers(current), termAnswers(next));
    if (!Array.isArray(db.registrationOutcomes)) db.registrationOutcomes = [];
    let doc = db.registrationOutcomes.find(row => row.id === id);
    if (!doc) { doc = { id, termId, shard, students: 0, byCourse: {} }; db.registrationOutcomes.push(doc); }
    doc.students += students;
    doc.updatedAt = new Date().toISOString();
    for (const [courseId, row] of delta) {
      const target = doc.byCourse[String(courseId)] || (doc.byCourse[String(courseId)] = { registered: 0, stuck: 0, full: 0, prereq: 0, conflict: 0, other: 0 });
      for (const key of Object.keys(row) as Array<keyof typeof row>) target[key] += row[key];
    }
    const row = { ...next, id: fingerprint, fingerprint };
    if (index >= 0) db.studentProfiles[index] = row; else db.studentProfiles.push(row);
    saveDatabase();
    return row;
  },
  getRegistrationOutcome: async (termId: number): Promise<RegistrationOutcomeShard[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("registrationOutcomes").where("termId", "==", termId).get()).docs.map(doc => doc.data() as RegistrationOutcomeShard);
    }
    return (db.registrationOutcomes || []).filter(row => row.termId === termId);
  },
  listRuleDrafts: async (): Promise<CurriculumRuleSet[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("curriculumRuleDrafts").get()).docs.map(doc => doc.data() as CurriculumRuleSet);
    }
    return [...(db.curriculumRuleDrafts || [])];
  },
  /**
   * ── الصحائف المنشورة للعامة ─────────────────────────────────────────────
   * وثيقةٌ لكل صحيفة بمفتاح planId: لقطةٌ نهائية يرسمها الخادم بلا حساب. لا يكتبها إلا رئيس لجنة الجدول
   * (أو إدارة النظام) بالنشر، ولا يمسحها مسحُ الخطة بعد الاعتماد.
   */
  getPublishedSheet: async (planId: string): Promise<PublishedPlanSheet | undefined> => {
    if (!planId) return undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("publishedPlanSheets").doc(planId).get();
      return doc.exists ? (doc.data() as PublishedPlanSheet) : undefined;
    }
    return (db.publishedPlanSheets || []).find(row => row.id === planId);
  },
  listPublishedSheets: async (): Promise<PublishedPlanSheet[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("publishedPlanSheets").get()).docs.map(doc => doc.data() as PublishedPlanSheet);
    }
    return [...(db.publishedPlanSheets || [])];
  },
  savePublishedSheet: async (sheet: PublishedPlanSheet): Promise<void> => {
    if (!sheet.id) throw new Error("معرّف الصحيفة مطلوب");
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("publishedPlanSheets").doc(sheet.id).set(sheet);
      return;
    }
    if (!Array.isArray(db.publishedPlanSheets)) db.publishedPlanSheets = [];
    const index = db.publishedPlanSheets.findIndex(row => row.id === sheet.id);
    if (index >= 0) db.publishedPlanSheets[index] = sheet; else db.publishedPlanSheets.push(sheet);
    saveDatabase();
  },
  deletePublishedSheet: async (planId: string): Promise<boolean> => {
    if (!planId) return false;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("publishedPlanSheets").doc(planId);
      const existed = (await ref.get()).exists;
      if (existed) await ref.delete();
      return existed;
    }
    const before = (db.publishedPlanSheets || []).length;
    db.publishedPlanSheets = (db.publishedPlanSheets || []).filter(row => row.id !== planId);
    if (db.publishedPlanSheets.length !== before) saveDatabase();
    return db.publishedPlanSheets.length !== before;
  },
  listRuleSets: async (): Promise<CurriculumRuleSet[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await firestoreDb.collection("curriculumRuleSets").get()).docs.map(doc => doc.data() as CurriculumRuleSet);
    }
    return [...(db.curriculumRuleSets || [])];
  },
  /** قراءةٌ ثم كتابةٌ في معاملةٍ واحدة. `mutate` يرجع المسوّدةَ الجديدة أو undefined لترك الحال. */
  updateRuleDraft: async (planId: string, mutate: (current: CurriculumRuleSet | undefined) => CurriculumRuleSet | undefined): Promise<CurriculumRuleSet | undefined> => {
    if (!planId) throw new Error("معرّف الصحيفة مطلوب");
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("curriculumRuleDrafts").doc(planId);
      return await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        const current = snap.exists ? (snap.data() as CurriculumRuleSet) : undefined;
        const next = mutate(current);
        if (!next) return current;
        transaction.set(ref, { ...next, id: planId, planId });
        return next;
      });
    }
    if (!Array.isArray(db.curriculumRuleDrafts)) db.curriculumRuleDrafts = [];
    const index = db.curriculumRuleDrafts.findIndex(row => row.id === planId);
    const current = index >= 0 ? db.curriculumRuleDrafts[index] : undefined;
    const next = mutate(current);
    if (!next) return current;
    const row = { ...next, id: planId, planId };
    if (index >= 0) db.curriculumRuleDrafts[index] = row; else db.curriculumRuleDrafts.push(row);
    saveDatabase();
    return row;
  },
  /**
   * الاعتماد: المسوّدةُ تصير النسخةَ المعتمدة (الإصدار +١) في معاملةٍ واحدة.
   * يرمي `RuleDraftConflict` إن لم تكن المسوّدةُ قيد المراجعة أو تغيّرت بعد أن رآها
   * المعتمِد (`expectedUpdatedAt`).
   */
  approveRuleDraft: async (planId: string, expectedUpdatedAt: string, by: string): Promise<CurriculumRuleSet> => {
    const at = new Date().toISOString();
    const promote = (draft: CurriculumRuleSet | undefined, live: CurriculumRuleSet | undefined) => {
      if (!draft || draft.status !== "review") throw new RuleDraftConflict("لا مسوّدةَ قيد المراجعة لهذه الصحيفة.");
      if (draft.updatedAt !== expectedUpdatedAt) throw new RuleDraftConflict("تغيّرت المسوّدةُ بعد أن راجعتَها — حدّث الصفحة وراجع التغيير.");
      const version = (live?.version || 0) + 1;
      const approved: CurriculumRuleSet = { ...draft, status: undefined, version, approvedAt: at, approvedBy: by, basedOnVersion: undefined };
      return { approved, draft: { ...draft, status: "approved" as const, version, approvedAt: at, approvedBy: by } };
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const draftRef = firestoreDb.collection("curriculumRuleDrafts").doc(planId), liveRef = firestoreDb.collection("curriculumRuleSets").doc(planId);
      const approved = await firestoreDb.runTransaction(async transaction => {
        const [draftSnap, liveSnap] = await Promise.all([transaction.get(draftRef), transaction.get(liveRef)]);
        const { approved, draft } = promote(draftSnap.exists ? (draftSnap.data() as CurriculumRuleSet) : undefined, liveSnap.exists ? (liveSnap.data() as CurriculumRuleSet) : undefined);
        transaction.set(liveRef, approved); transaction.set(draftRef, draft);
        return approved;
      });
      await markRegistrationRunsStale();
      return approved;
    }
    if (!Array.isArray(db.curriculumRuleDrafts)) db.curriculumRuleDrafts = [];
    if (!Array.isArray(db.curriculumRuleSets)) db.curriculumRuleSets = [];
    const draftIndex = db.curriculumRuleDrafts.findIndex(row => row.id === planId);
    const liveIndex = db.curriculumRuleSets.findIndex(row => row.id === planId);
    const { approved, draft } = promote(draftIndex >= 0 ? db.curriculumRuleDrafts[draftIndex] : undefined, liveIndex >= 0 ? db.curriculumRuleSets[liveIndex] : undefined);
    db.curriculumRuleDrafts[draftIndex] = draft;
    if (liveIndex >= 0) db.curriculumRuleSets[liveIndex] = approved; else db.curriculumRuleSets.push(approved);
    saveDatabase();
    await markRegistrationRunsStale();
    return approved;
  },

  /**
   * ── ملفُّ الطالب (بصمته مفتاحُه) ───────────────────────────────────────────
   *
   * قراءةٌ بالمفتاح مباشرة: وثيقةٌ واحدة، لا استعلام. والكتابةُ كلُّها تمرّ
   * بـ`updateStudentProfile` — دالّةٌ تقرأ الحالةَ وتكتبها في معاملةٍ واحدة، لأن
   * عدّاد المحاولات الخاطئة وتحديثَ الملف من جهازين في اللحظة نفسها لا يجوز
   * أن يكتب أحدُهما فوق الآخر.
   */
  getStudentProfile: async (fingerprint: string): Promise<StudentProfile | undefined> => {
    if (!fingerprint) return undefined;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("studentProfiles").doc(fingerprint).get();
      return doc.exists ? (doc.data() as StudentProfile) : undefined;
    }
    return (db.studentProfiles || []).find(row => row.id === fingerprint);
  },

  /**
   * يقرأ الملفَّ ويُجري عليه `mutate` ويكتبه في معاملةٍ واحدة.
   * `mutate` يُرجع الملفَّ الجديد، أو null لحذفه، أو undefined لترك الحال كما هي.
   */
  updateStudentProfile: async (
    fingerprint: string,
    mutate: (current: StudentProfile | undefined) => StudentProfile | null | undefined,
  ): Promise<StudentProfile | undefined> => {
    if (!fingerprint) throw new Error("بصمة الطالب مطلوبة");
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("studentProfiles").doc(fingerprint);
      const result = await firestoreDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        const current = snap.exists ? (snap.data() as StudentProfile) : undefined;
        const next = mutate(current);
        if (next === undefined) return { profile: current, changed: false };
        if (next === null) { if (snap.exists) transaction.delete(ref); return { profile: undefined, changed: registrationFactsChanged(current, null) }; }
        transaction.set(ref, { ...next, id: fingerprint, fingerprint });
        return { profile: next, changed: registrationFactsChanged(current, next) };
      });
      if (result.changed) await markRegistrationRunsStale();
      return result.profile;
    }
    if (!Array.isArray(db.studentProfiles)) db.studentProfiles = [];
    const index = db.studentProfiles.findIndex(row => row.id === fingerprint);
    const current = index >= 0 ? db.studentProfiles[index] : undefined;
    const next = mutate(current);
    if (next === undefined) return current;
    if (next === null) {
      if (index >= 0) { db.studentProfiles.splice(index, 1); saveDatabase(); if (registrationFactsChanged(current, null)) await markRegistrationRunsStale(); }
      return undefined;
    }
    const row = { ...next, id: fingerprint, fingerprint };
    if (index >= 0) db.studentProfiles[index] = row; else db.studentProfiles.push(row);
    saveDatabase();
    if (registrationFactsChanged(current, row)) await markRegistrationRunsStale();
    return row;
  },

  /**
   * يحذف الملفاتِ التي انتهى عمرُها (deleteAt). دفعةٌ محدودة في المرّة:
   * الحذفُ يُحسب من الحصة اليومية المجانية، والباقي يُحذف في الدورة التالية.
   * يرجع ما حُذف.
   */
  purgeExpiredStudentProfiles: async (nowISO: string, limit = 400): Promise<number> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("studentProfiles").where("deleteAt", "<=", nowISO).limit(limit).get();
      if (snap.empty) return 0;
      const batch = firestoreDb.batch();
      snap.docs.forEach(doc => batch.delete(doc.ref));
      await batch.commit();
      return snap.size;
    }
    const before = (db.studentProfiles || []).length;
    const keep: StudentProfile[] = [];
    let removed = 0;
    for (const row of db.studentProfiles || []) {
      if (String(row.deleteAt) <= nowISO && removed < limit) removed += 1; else keep.push(row);
    }
    if (removed) { db.studentProfiles = keep; saveDatabase(); }
    return before - keep.length;
  },

  /** كلُّ طلبات الطلبة في فصلٍ واحد، لكل الكليات: يحتاجها مركزُ الإشعارات ليعدّ لكل قسم. */
  getStudentNeedsForTerm: async (termId: number): Promise<StudentNeed[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return await readStudentNeedsWhere("AdTermId", termId);
    }
    return (db.studentNeeds || []).filter(item => Number(item.AdTermId) === termId);
  },

  getStudentNeeds: async (collegeId: number, sectionId: number, termId: number): Promise<StudentNeed[]> => {
    const mine = (item: StudentNeed) => {
      if (Number(item.AdCollegeId) !== collegeId || Number(item.AdTermId) !== termId) return false;
      if (!sectionId) return true;
      return Number(item.surveySectionId || item.AdSectionId || 0) === sectionId;
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      return (await readStudentNeedsWhere("AdTermId", termId)).filter(mine);
    }
    return (db.studentNeeds || []).filter(mine);
  },

  setScheduleCommentResolved: async (id: string, resolved: boolean): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref=firestoreDb.collection("scheduleComments").doc(id); const doc=await ref.get();
      if (!doc.exists) throw new Error("التعليق غير موجود");
      await ref.set({ ...(doc.data() as ScheduleComment), resolved }, { merge: false });
      return;
    }
    if (!Array.isArray(db.scheduleComments)) db.scheduleComments=[];
    const row=db.scheduleComments.find(item=>item.id===id); if(!row) throw new Error("التعليق غير موجود");
    row.resolved=resolved; saveDatabase();
  },

  /** The seconded staff a department is using this term. */
  /**
   * The live channel, across every instance.
   *
   * A server-sent event only reaches the clients connected to the instance that
   * performed the write — so the moment Cloud Run runs a second copy, half the
   * university stops seeing their colleagues' changes and nothing looks broken.
   * One tiny document fixes it: each write stamps it, and every instance keeps
   * a listener on it, so a change made anywhere is announced everywhere.
   *
   * It is a beacon, not a payload: it carries a counter and a time, never a
   * schedule row, so no permission decision depends on it. In demo mode there
   * is only ever one process, and this quietly does nothing.
   *
   * Each write is also counted under its writer (`writers.<id>`), so the
   * instance that wrote can tell its own echo from a colleague's change —
   * see beaconEcho.ts for why that used to cost every edit a second read.
   */
  markSchedulesChanged: async (): Promise<void> => {
    if (!firestoreDb || demoSandboxContext.getStore()) return;
    try {
      await firestoreDb.doc("_meta/schedulesChanged").set({
        changedAt: Date.now(),
        serial: FieldValue.increment(1),
        writers: { [BEACON_WRITER]: FieldValue.increment(1) },
      }, { merge: true });
    } catch {
      // The in-process broadcast still fires; a missed beacon costs a live
      // refresh on other instances, never correctness.
    }
  },

  watchSchedulesChanged: (onChange: () => void): (() => void) => {
    if (!firestoreDb || demoSandboxContext.getStore()) return () => undefined;
    const beacon = firestoreDb.doc("_meta/schedulesChanged");
    let last: BeaconCount | null = null;
    const stop = beacon.onSnapshot(
      snapshot => {
        const next: BeaconCount = {
          serial: Number(snapshot.get("serial") || 0),
          mine: Number(snapshot.get(`writers.${BEACON_WRITER}`) || 0),
        };
        // The first callback is the document's current state, not news.
        if (!last) {
          last = next;
          const writers = snapshot.get("writers");
          if (writers && typeof writers === "object" && Object.keys(writers).length > BEACON_WRITERS_LIMIT) {
            void beacon.update({ writers: FieldValue.delete() }).catch(() => undefined);
          }
          return;
        }
        const foreign = foreignWrites(last, next);
        last = next;
        // Only somebody else's write is news. Our own already cleared our own
        // cache and told our own screens, 350 ms before the beacon came back.
        if (foreign > 0) onChange();
      },
      error => console.error("Schedule change listener stopped:", error?.message || error),
    );
    return stop;
  },

  getVisitingRosterMember: async (collegeId: number, sectionId: number, termId: number): Promise<number[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("visitingRosters").where("scopeKey", "==", scopeKey).limit(1).get();
      return snap.empty ? [] : ((snap.docs[0].data() as VisitingRoster).instructorIds || []);
    }
    return (db.visitingRosters || []).find(row => row.scopeKey === scopeKey)?.instructorIds || [];
  },

  saveVisitingRosterMember: async (collegeId: number, sectionId: number, termId: number, instructorIds: number[]): Promise<number[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    const unique = [...new Set(instructorIds.map(Number).filter(Boolean))];
    const row: VisitingRoster = {
      id: scopeKey, scopeKey, collegeId, sectionId, termId,
      instructorIds: unique, updatedAt: new Date().toISOString()
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("visitingRosters").doc(scopeKey.replace(/:/g, "_")).set(row, { merge: false });
      return unique;
    }
    db.visitingRosters = [...(db.visitingRosters || []).filter(item => item.scopeKey !== scopeKey), row];
    saveDatabase();
    return unique;
  },

  getVisitingRosterHistoryMember: async (collegeId: number, sectionId: number): Promise<VisitingRoster[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("visitingRosters")
        .where("collegeId", "==", collegeId)
        .where("sectionId", "==", sectionId)
        .get();
      return snap.docs.map(doc => doc.data() as VisitingRoster)
        .filter(row => Number(row.termId) && Array.isArray(row.instructorIds));
    }
    return (db.visitingRosters || [])
      .filter(row => Number(row.collegeId) === collegeId && Number(row.sectionId) === sectionId && Number(row.termId))
      .map(row => ({ ...row, instructorIds: (row.instructorIds || []).map(Number).filter(Boolean) }));
  },

  /** Department-owned visiting-instructor directory; independent of terms. */
  getDepartmentDelegatesMember: async (collegeId: number, sectionId: number): Promise<number[]> => {
    const scopeKey = `${collegeId}:${sectionId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("departmentDelegates").doc(scopeKey.replace(/:/g, "_")).get();
      if (doc.exists) return (((doc.data() as DepartmentDelegateDirectory).instructorIds || []).map(Number).filter(Boolean));
      // Backwards compatibility: before the permanent directory existed, the
      // only record of a department's delegates was its term rosters. Seed the
      // first view from every historical roster; the first edit/save then
      // creates the explicit directory (including an intentionally empty one).
      const rosterSnap = await firestoreDb.collection("visitingRosters")
        .where("collegeId", "==", collegeId).where("sectionId", "==", sectionId).get();
      const legacy = new Set<number>();
      rosterSnap.docs.forEach(item => ((item.data() as VisitingRoster).instructorIds || []).forEach(id => { const n=Number(id); if(n) legacy.add(n); }));
      return [...legacy];
    }
    const explicit = (db.departmentDelegates || []).find(row => row.scopeKey === scopeKey);
    if (explicit) return (explicit.instructorIds || []).map(Number).filter(Boolean);
    const legacy = new Set<number>();
    (db.visitingRosters || []).filter(row => Number(row.collegeId)===collegeId && Number(row.sectionId)===sectionId)
      .forEach(row => (row.instructorIds || []).forEach(id => { const n=Number(id); if(n) legacy.add(n); }));
    return [...legacy];
  },

  /* ── الانضمام للدليل ذرّيّ، لا قراءة-فتعديل-فكتابة ─────────────────────────
   * إضافتان سريعتان متزامنتان لنفس القسم كانتا تقرآن الدليل نفسه ثم تكتب كل
   * منهما مصفوفتها الكاملة، فتمحو الأخيرةُ عضوَ الأولى بصمت. الضمّ هنا اتحادُ
   * مصفوفةٍ على الخادم نفسه — لا يمحو أحدٌ أحداً، وإعادة ضمّ عضوٍ موجود لا
   * تفعل شيئاً. أما الاستبدال الكامل فيبقى لشاشة إدارة الدليل وحدها، حيث
   * القائمة الكاملة هي القرار المقصود. */
  addDepartmentDelegateMember: async (collegeId: number, sectionId: number, instructorId: number): Promise<void> => {
    const scopeKey = `${collegeId}:${sectionId}`;
    const id = Number(instructorId);
    if (!Number.isFinite(id) || id <= 0) return;
    /* ── أول سجل صريح يرث ما كان يُقرأ قبله ──────────────────────────────────
     * قبل وجود الدليل الدائم، كان مندوبو القسم يُقرأون من كشوف الفصول
     * التاريخية. وهذه القراءة تتوقف عند أول سجل صريح. فضمُّ عضوٍ إلى قسمٍ لا
     * سجل صريح له كان يُنشئ السجل بعضوٍ واحد — فيختفي كل من وُرث من الكشوف
     * دفعةً واحدة وبلا أثر.
     * فحين لا سجل، يُبذَر الضمّ بما كانت القراءة تعطيه. والاتحاد يبقى ذرّياً
     * وجمعياً: سباقٌ بين طلبين يضيف كلٌّ بذرته وعضوه، والنتيجة تجمعهما.
     * ودليلٌ صريح فارغ قرارٌ مقصود من شاشة الإدارة، فلا يُبذَر فوقه شيء. */
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("departmentDelegates").doc(scopeKey.replace(/:/g, "_"));
      const doc = await ref.get();
      const seed = doc.exists ? [] : await Repository.getDepartmentDelegatesMember(collegeId, sectionId);
      await ref.set({
        id: scopeKey, scopeKey, collegeId, sectionId,
        instructorIds: FieldValue.arrayUnion(...[...new Set([...seed.map(Number).filter(Boolean), id])]),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return;
    }
    const existing = (db.departmentDelegates || []).find(item => item.scopeKey === scopeKey);
    const seed = existing ? (existing.instructorIds || []) : await Repository.getDepartmentDelegatesMember(collegeId, sectionId);
    const unique = [...new Set([...seed, id].map(Number).filter(Boolean))];
    const row: DepartmentDelegateDirectory = { id: scopeKey, scopeKey, collegeId, sectionId, instructorIds: unique, updatedAt: new Date().toISOString() };
    db.departmentDelegates = [...(db.departmentDelegates || []).filter(item => item.scopeKey !== scopeKey), row];
    saveDatabase();
  },

  /* ── أعضاء هيئة تدريس القسم المسجَّلون يدوياً ────────────────────────────────
   * دليلٌ مستقلٌّ عن دليل المنتدبين: من يضيفه المنسّق زميلاً في قسمه من قائمة
   * الأستاذ ليس منتدباً، فلا يدخل قائمة المنتدبين ولا يُوسم بها. وهو يُقرأ
   * عضويةً في القسم قبل أول جدول يُنشر. */
  getDepartmentFaculty: async (collegeId: number, sectionId: number): Promise<number[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const lists = await Promise.all(members.map(async m => {
      const scopeKey = `${m.collegeId}:${m.sectionId}`;
      if (firestoreDb && !demoSandboxContext.getStore()) {
        const doc = await firestoreDb.collection("departmentFaculty").doc(scopeKey.replace(/:/g, "_")).get();
        return doc.exists ? (((doc.data() as DepartmentDelegateDirectory).instructorIds || []).map(Number)) : [];
      }
      return ((db.departmentFaculty || []).find(row => row.scopeKey === scopeKey)?.instructorIds || []).map(Number);
    }));
    return [...new Set(lists.flat().filter(id => Number.isFinite(id) && id > 0))];
  },

  addDepartmentFaculty: async (collegeId: number, sectionId: number, instructorId: number): Promise<void> => {
    const id = Number(instructorId);
    if (!Number.isFinite(id) || id <= 0) return;
    const scopeKey = `${collegeId}:${sectionId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("departmentFaculty").doc(scopeKey.replace(/:/g, "_")).set({
        id: scopeKey, scopeKey, collegeId, sectionId,
        instructorIds: FieldValue.arrayUnion(id),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return;
    }
    const existing = (db.departmentFaculty || []).find(item => item.scopeKey === scopeKey);
    const row: DepartmentDelegateDirectory = {
      id: scopeKey, scopeKey, collegeId, sectionId,
      instructorIds: [...new Set([...(existing?.instructorIds || []), id].map(Number))],
      updatedAt: new Date().toISOString(),
    };
    db.departmentFaculty = [...(db.departmentFaculty || []).filter(item => item.scopeKey !== scopeKey), row];
    saveDatabase();
  },

  saveDepartmentDelegatesMember: async (collegeId: number, sectionId: number, instructorIds: number[]): Promise<number[]> => {
    const scopeKey = `${collegeId}:${sectionId}`;
    const unique = [...new Set(instructorIds.map(Number).filter(Boolean))];
    const row: DepartmentDelegateDirectory = { id: scopeKey, scopeKey, collegeId, sectionId, instructorIds: unique, updatedAt: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("departmentDelegates").doc(scopeKey.replace(/:/g, "_")).set(row, { merge: false });
      return unique;
    }
    db.departmentDelegates = [...(db.departmentDelegates || []).filter(item => item.scopeKey !== scopeKey), row];
    saveDatabase();
    return unique;
  },

  /* ── وثائقُ الميزات (حالة طرح المقرر، رصيد مقاعد المرشد، مرحلة التدريب…) ────
   * مخزنٌ واحدٌ بمجموعاتٍ مسمّاة، وكتابةٌ ذرّية (`updateFeatureDoc`): في Firestore
   * داخل runTransaction، وفي الذاكرة/الديمو بلا await بين القراءة والكتابة —
   * فلا يتجاوز مرشدان متزامنان السقف، ولا يحجز مدرّبان الشعبة نفسها. */
  getFeatureDoc: async <T = any>(collection: FeatureCollection, id: string): Promise<T | null> => {
    const key = featureDocId(id);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection(collection).doc(key).get();
      return doc.exists ? (doc.data() as T) : null;
    }
    return ((db.featureDocs || {})[collection] || {})[key] ?? null;
  },
  /** `limit` (اختياري) يسقّف عددَ ما يُقرأ من Firestore: القراءةُ تُحسب بعدد الوثائق. */
  listFeatureDocs: async <T = any>(collection: FeatureCollection, prefix = "", limit = 0): Promise<T[]> => {
    const wanted = featureDocId(prefix);
    const cap = Math.max(0, Math.floor(Number(limit) || 0));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await (cap ? firestoreDb.collection(collection).limit(cap) : firestoreDb.collection(collection)).get();
      return snap.docs.filter(doc => !wanted || doc.id.startsWith(wanted)).map(doc => doc.data() as T);
    }
    const rows = Object.entries((db.featureDocs || {})[collection] || {})
      .filter(([id]) => !wanted || id.startsWith(wanted)).map(([, row]) => row as T);
    return cap ? rows.slice(0, cap) : rows;
  },
  saveFeatureDoc: async <T = any>(collection: FeatureCollection, id: string, row: T): Promise<T> => {
    const key = featureDocId(id);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection(collection).doc(key).set(row as any, { merge: false });
      return row;
    }
    const all = db.featureDocs || {};
    db.featureDocs = { ...all, [collection]: { ...(all[collection] || {}), [key]: row } };
    saveDatabase();
    return row;
  },
  /** يقرأ ويكتب ذرّياً. `fn` تُرجع الوثيقة الجديدة، أو `{ refuse }` فلا يُكتب شيء. */
  updateFeatureDoc: async <T = any, R = unknown>(collection: FeatureCollection, id: string,
    fn: (current: T | null) => { next: T; result: R } | { refuse: R }): Promise<{ ok: true; result: R; next: T } | { ok: false; result: R }> => {
    const key = featureDocId(id);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection(collection).doc(key);
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const out = fn(snap.exists ? (snap.data() as T) : null);
        if ("refuse" in out) return { ok: false as const, result: out.refuse };
        tx.set(ref, out.next as any, { merge: false });
        return { ok: true as const, result: out.result, next: out.next };
      });
    }
    const all = db.featureDocs || {};
    const out = fn(((all[collection] || {})[key] ?? null) as T | null);
    if ("refuse" in out) return { ok: false, result: out.refuse };
    db.featureDocs = { ...all, [collection]: { ...(all[collection] || {}), [key]: out.next } };
    saveDatabase();
    return { ok: true, result: out.result, next: out.next };
  },
  /**
   * يحذف وثيقة. و`when` إن مُرّرت تُسأل عن الوثيقة الحاضرة داخل الكتابة الذرّية نفسها: لا يُحذف
   * إلا ما زال يستحق الحذف — فحجزٌ جُدّد في اللحظة التي قرّر فيها قارئٌ أنه انتهى لا يضيع.
   * يُرجع: هل حُذف شيء (بلا `when` في Firestore لا يُعرف، فيُرجع true).
   */
  deleteFeatureDoc: async <T = any>(collection: FeatureCollection, id: string, when?: (current: T) => boolean): Promise<boolean> => {
    const key = featureDocId(id);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection(collection).doc(key);
      if (!when) { await ref.delete(); return true; }
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists || !when(snap.data() as T)) return false;
        tx.delete(ref);
        return true;
      });
    }
    const all = db.featureDocs || {};
    const rows = all[collection] || {};
    if (!Object.prototype.hasOwnProperty.call(rows, key)) return false;
    if (when && !when(rows[key] as T)) return false;
    const { [key]: _gone, ...rest } = rows;
    db.featureDocs = { ...all, [collection]: rest };
    saveDatabase();
    return true;
  },

  /* ── النصاب التدريسي: وثيقةٌ واحدة (`main`) ─────────────────────────────────
   * معطَّلةٌ حتى يفعّلها المسؤول؛ وقراءةُ ما لم يُكتب بعدُ ترجع إعداداً فارغاً معطَّلاً، لا خطأً. */
  /* تُقرأ مع كل قراءةٍ لعضو (النصابُ الفعّال)، فتُحفظ في الذاكرة القصيرة نفسها وتسقط مع كل حفظ. */
  getTeachingLoadConfig: async (): Promise<TeachingLoadConfig> => scopedCachedReference(REFERENCE_KEYS.teachingLoad, async () => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("teachingLoadConfig").doc(TEACHING_LOAD_DOC_ID).get();
      return normalizeTeachingLoadConfig(doc.exists ? doc.data() : null);
    }
    return normalizeTeachingLoadConfig((db.teachingLoadConfig || [])[0]);
  }),

  saveTeachingLoadConfig: async (config: unknown, updatedBy?: string): Promise<TeachingLoadConfig> => {
    const row = { ...normalizeTeachingLoadConfig(config), updatedAt: new Date().toISOString(), ...(updatedBy ? { updatedBy } : {}) };
    invalidateReference(REFERENCE_KEYS.teachingLoad);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("teachingLoadConfig").doc(TEACHING_LOAD_DOC_ID).set(row, { merge: false });
      return row;
    }
    db.teachingLoadConfig = [row];
    saveDatabase();
    return row;
  },

  /* إسنادُ عضوٍ واحد ذرّياً: قسمان يحفظان معاً لا يمحو أحدهما تعديل الآخر. `null` تحذف الإسناد. */
  setTeachingLoadAssignment: async (instructorId: number, entry: Record<string, unknown> | null, updatedBy?: string): Promise<TeachingLoadConfig> => {
    const key = String(instructorId);
    const apply = (current: unknown) => {
      const config = normalizeTeachingLoadConfig(current);
      const assignments: Record<string, any> = { ...config.assignments };
      if (entry) assignments[key] = entry; else delete assignments[key];
      return { ...config, assignments, updatedAt: new Date().toISOString(), ...(updatedBy ? { updatedBy } : {}) } as TeachingLoadConfig;
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("teachingLoadConfig").doc(TEACHING_LOAD_DOC_ID);
      const row = await firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const next = apply(snap.exists ? snap.data() : null);
        tx.set(ref, next, { merge: false });
        return next;
      });
      invalidateReference(REFERENCE_KEYS.teachingLoad);
      return row;
    }
    const row = apply((db.teachingLoadConfig || [])[0]);
    db.teachingLoadConfig = [row];
    invalidateReference(REFERENCE_KEYS.teachingLoad);
    saveDatabase();
    return row;
  },

  /* ── منتدبو القسم للعائلة كلها (departmentFamily في sectionLabel) ─────────
   *
   * «القسم واحد ومنتدبوه واحد في كل كلياته». بلا ترحيل بيانات: كلُّ عضوٍ يحتفظ
   * بوثيقته، والقراءةُ اتحادُ وثائق العائلة. والكتابةُ فرقٌ على هذا الاتحاد:
   * المضافُ يُكتب في وثيقة القسم المفتوح وحده، والمحذوفُ يُزال من كل عضوٍ يحمله
   * — وإلا أعاده الاتحادُ من وثيقة أخت. وعضوٌ لا يحمل المحذوف لا تُمسّ وثيقته.
   * هذه الأسماء هي ما يستعمله الخادم كلُّه؛ و…Member للوثيقة الواحدة. */
  familyOf: async (collegeId: number, sectionId: number) => departmentFamily(await Repository.getSections(), collegeId, sectionId),

  getVisitingRoster: async (collegeId: number, sectionId: number, termId: number): Promise<number[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const lists = await Promise.all(members.map(m => Repository.getVisitingRosterMember(m.collegeId, m.sectionId, termId)));
    return [...new Set(lists.flat().map(Number).filter(Boolean))];
  },

  saveVisitingRoster: async (collegeId: number, sectionId: number, termId: number, instructorIds: number[]): Promise<number[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const lists = await Promise.all(members.map(m => Repository.getVisitingRosterMember(m.collegeId, m.sectionId, termId)));
    const wanted = new Set(instructorIds.map(Number).filter(Boolean));
    const removed = new Set(lists.flat().map(Number).filter(id => !wanted.has(id)));
    const familyNow = new Set(lists.flat().map(Number));
    await Promise.all(members.map(async (m, index) => {
      const own = lists[index].map(Number);
      const next = index === 0
        ? [...own.filter(id => !removed.has(id)), ...[...wanted].filter(id => !familyNow.has(id))]
        : own.filter(id => !removed.has(id));
      if (index === 0 || next.length !== own.length) await Repository.saveVisitingRosterMember(m.collegeId, m.sectionId, termId, next);
    }));
    return Repository.getVisitingRoster(collegeId, sectionId, termId);
  },

  /** تاريخ العائلة: لكل فصلٍ صفٌّ واحد باسم القسم المفتوح، اتحادُ أعضائه. */
  getVisitingRosterHistory: async (collegeId: number, sectionId: number): Promise<VisitingRoster[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const rows = (await Promise.all(members.map(m => Repository.getVisitingRosterHistoryMember(m.collegeId, m.sectionId)))).flat();
    const byTerm = new Map<number, VisitingRoster>();
    for (const row of rows) {
      const termId = Number(row.termId);
      const prior = byTerm.get(termId);
      const ids = [...new Set([...(prior?.instructorIds || []), ...(row.instructorIds || [])].map(Number).filter(Boolean))];
      byTerm.set(termId, { ...(prior || row), id: `${collegeId}:${sectionId}:${termId}`, scopeKey: `${collegeId}:${sectionId}:${termId}`, collegeId, sectionId, termId, instructorIds: ids });
    }
    return [...byTerm.values()];
  },

  getDepartmentDelegates: async (collegeId: number, sectionId: number): Promise<number[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const lists = await Promise.all(members.map(m => Repository.getDepartmentDelegatesMember(m.collegeId, m.sectionId)));
    return [...new Set(lists.flat().map(Number).filter(Boolean))];
  },

  addDepartmentDelegate: async (collegeId: number, sectionId: number, instructorId: number): Promise<void> => {
    if ((await Repository.getDepartmentDelegates(collegeId, sectionId)).includes(Number(instructorId))) return;
    await Repository.addDepartmentDelegateMember(collegeId, sectionId, instructorId);
  },

  saveDepartmentDelegates: async (collegeId: number, sectionId: number, instructorIds: number[]): Promise<number[]> => {
    const members = await Repository.familyOf(collegeId, sectionId);
    const lists = await Promise.all(members.map(m => Repository.getDepartmentDelegatesMember(m.collegeId, m.sectionId)));
    const wanted = new Set(instructorIds.map(Number).filter(Boolean));
    const familyNow = new Set(lists.flat().map(Number));
    const removed = new Set([...familyNow].filter(id => !wanted.has(id)));
    await Promise.all(members.map(async (m, index) => {
      const own = lists[index].map(Number);
      const next = index === 0
        ? [...own.filter(id => !removed.has(id)), ...[...wanted].filter(id => !familyNow.has(id))]
        : own.filter(id => !removed.has(id));
      if (index === 0 || next.length !== own.length) await Repository.saveDepartmentDelegatesMember(m.collegeId, m.sectionId, next);
    }));
    return Repository.getDepartmentDelegates(collegeId, sectionId);
  },

  /** Rooms deliberately retained in the department directory for future scheduling. */
  getPinnedDepartmentRooms: async (collegeId: number, sectionId: number): Promise<Array<{ building: string; hall: string }>> => {
    const scopeKey = `${collegeId}:${sectionId}`;
    let pinned: Array<{ building: string; hall: string }> = [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("departmentRooms").doc(scopeKey.replace(/:/g, "_")).get();
      if (doc.exists) pinned = ((doc.data() as DepartmentRoomDirectory).rooms || []);
    } else {
      pinned = (db.departmentRooms || []).find(row => row.scopeKey === scopeKey)?.rooms || [];
    }
    const byKey = new Map<string, { building: string; hall: string }>();
    for (const item of pinned) {
      const clean = { building: String(item?.building || "").trim().slice(0, 50), hall: String(item?.hall || "").trim().slice(0, 50) };
      if (!clean.building || !clean.hall) continue;
      const key = `${clean.building.toLocaleLowerCase()}:${clean.hall.toLocaleLowerCase()}`;
      if (!byKey.has(key)) byKey.set(key, clean);
    }
    return [...byKey.values()];
  },

  /** Complete room history for a department, plus rooms explicitly pinned by it. */
  getDepartmentRooms: async (collegeId: number, sectionId: number): Promise<Array<{ building: string; hall: string }>> => {
    const [pinned, historical] = await Promise.all([
      Repository.getPinnedDepartmentRooms(collegeId, sectionId),
      Repository.getSchedulesByScope({ collegeId, sectionId }),
    ]);
    const byKey = new Map<string, { building: string; hall: string }>();
    for (const item of [...historical.map(row => ({ building: String(row.AdRoomCode || "").trim(), hall: String(row.AdRoomHall || "").trim() })), ...pinned]) {
      if (!item.building || !item.hall) continue;
      const key = `${item.building.toLocaleLowerCase()}:${item.hall.toLocaleLowerCase()}`;
      if (!byKey.has(key)) byKey.set(key, item);
    }
    return [...byKey.values()];
  },

  pinDepartmentRoom: async (collegeId: number, sectionId: number, building: string, hall: string): Promise<Array<{ building: string; hall: string }>> => {
    const scopeKey = `${collegeId}:${sectionId}`;
    const clean = { building: String(building || "").trim().slice(0, 50), hall: String(hall || "").trim().slice(0, 50) };
    if (!clean.building || !clean.hall) return Repository.getDepartmentRooms(collegeId, sectionId);
    let pinned: Array<{ building: string; hall: string }> = [];
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("departmentRooms").doc(scopeKey.replace(/:/g, "_"));
      const doc = await ref.get();
      if (doc.exists) pinned = ((doc.data() as DepartmentRoomDirectory).rooms || []);
      const key = `${clean.building.toLocaleLowerCase()}:${clean.hall.toLocaleLowerCase()}`;
      if (!pinned.some(item => `${String(item.building).toLocaleLowerCase()}:${String(item.hall).toLocaleLowerCase()}` === key)) pinned.push(clean);
      const row: DepartmentRoomDirectory = { id: scopeKey, scopeKey, collegeId, sectionId, rooms: pinned, updatedAt: new Date().toISOString() };
      await ref.set(row, { merge: false });
    } else {
      const current = (db.departmentRooms || []).find(row => row.scopeKey === scopeKey)?.rooms || [];
      pinned = [...current];
      const key = `${clean.building.toLocaleLowerCase()}:${clean.hall.toLocaleLowerCase()}`;
      if (!pinned.some(item => `${String(item.building).toLocaleLowerCase()}:${String(item.hall).toLocaleLowerCase()}` === key)) pinned.push(clean);
      const row: DepartmentRoomDirectory = { id: scopeKey, scopeKey, collegeId, sectionId, rooms: pinned, updatedAt: new Date().toISOString() };
      db.departmentRooms = [...(db.departmentRooms || []).filter(item => item.scopeKey !== scopeKey), row];
      saveDatabase();
    }
    return Repository.getDepartmentRooms(collegeId, sectionId);
  },

  // Every instructor who is a delegate in any roster, so the staff screen can
  // mark them with a «منتدب» badge (Note 1).
  /* ── لمن هذا المنتدب؟ ──────────────────────────────────────────────────
     «منتدب» وسمٌ بلا نسب: لا يقول من القسم الذي أدرجه، فيبقى أمام الإدارة
     اسمٌ معلّق. الانتساب مسجَّل فعلاً في دليل كل قسم وفي روستر كل فصل، لكنه
     لم يكن يُقرأ إلا قسماً قسماً. تُقرأ القائمتان مرة واحدة هنا فيُعرف لكل
     شخص من ضمّه ومن أين. */
  /**
   * الأقسام التي لها دليلُ منتدبين محفوظ — ولو فارغاً عمداً (حين يُزال آخرُ منتدب). `getDelegateAffiliations`
   * يُسقط الصفوف الفارغة، فلا يُفرَّق بها بين «دليلٌ فارغ» و«لا دليل»، والفرقُ هو ما يحكم زرعَ الدليل القديم.
   */
  getExplicitDirectoryScopes: async (): Promise<Array<{ collegeId: number; sectionId: number }>> => {
    const scopes: Array<{ collegeId: number; sectionId: number }> = [];
    const push = (collegeId: unknown, sectionId: unknown) => {
      const college = Number(collegeId || 0), section = Number(sectionId || 0);
      if (college && section) scopes.push({ collegeId: college, sectionId: section });
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const directories = await firestoreDb.collection("departmentDelegates").get();
      directories.docs.forEach(doc => {
        const row = doc.data() as DepartmentDelegateDirectory;
        const [college, section] = String((row as any).scopeKey || doc.id).split(/[:_]/);
        push((row as any).collegeId ?? college, (row as any).sectionId ?? section);
      });
      return scopes;
    }
    (db.departmentDelegates || []).forEach(row => {
      const [college, section] = String(row.scopeKey || "").split(":");
      push((row as any).collegeId ?? college, (row as any).sectionId ?? section);
    });
    return scopes;
  },

  getDelegateAffiliations: async (): Promise<Array<{ collegeId: number; sectionId: number; instructorIds: number[]; kind: "directory" | "roster"; termId?: number }>> => {
    const rows: Array<{ collegeId: number; sectionId: number; instructorIds: number[]; kind: "directory" | "roster"; termId?: number }> = [];
    const push = (collegeId: unknown, sectionId: unknown, ids: unknown, kind: "directory" | "roster", termId?: unknown) => {
      const college = Number(collegeId || 0), section = Number(sectionId || 0);
      const instructorIds = (Array.isArray(ids) ? ids : []).map(Number).filter(id => Number.isFinite(id) && id > 0);
      if (college && section && instructorIds.length) rows.push({ collegeId: college, sectionId: section, instructorIds, kind, termId: Number(termId || 0) || undefined });
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const [rosters, directories] = await Promise.all([
        firestoreDb.collection("visitingRosters").get(), firestoreDb.collection("departmentDelegates").get(),
      ]);
      rosters.docs.forEach(doc => { const row = doc.data() as VisitingRoster; push(row.collegeId, row.sectionId, row.instructorIds, "roster", (row as any).termId); });
      directories.docs.forEach(doc => {
        const row = doc.data() as DepartmentDelegateDirectory;
        const [college, section] = String((row as any).scopeKey || doc.id).split(/[:_]/);
        push((row as any).collegeId ?? college, (row as any).sectionId ?? section, row.instructorIds, "directory");
      });
      return rows;
    }
    (db.visitingRosters || []).forEach(row => push(row.collegeId, row.sectionId, row.instructorIds, "roster", (row as any).termId));
    (db.departmentDelegates || []).forEach(row => {
      const [college, section] = String(row.scopeKey || "").split(":");
      push((row as any).collegeId ?? college, (row as any).sectionId ?? section, row.instructorIds, "directory");
    });
    return rows;
  },

  /* من هو منتدبٌ الآن = في دليل منتدبي قسمٍ. رواستر الفصول الماضية تبقى تاريخاً
     بعد التحويل إلى معيّن، فلا تُحسب هنا وإلا بقيت الشارة على من حُوِّل. */
  getAllDelegateInstructorIds: async (): Promise<number[]> => {
    const set = new Set<number>();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const directories = await firestoreDb.collection("departmentDelegates").get();
      directories.docs.forEach(doc => ((doc.data() as DepartmentDelegateDirectory).instructorIds || []).forEach(id => set.add(Number(id))));
    } else {
      (db.departmentDelegates || []).forEach(row => (row.instructorIds || []).forEach(id => set.add(Number(id))));
    }
    return [...set];
  },

  getDegreeRules: async (): Promise<AdDegreeRule[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("degreeRules").limit(500).get();
      return snap.docs.map(doc => doc.data() as AdDegreeRule);
    }
    return db.degreeRules || [];
  },

  saveDegreeRule: async (rule: AdDegreeRule): Promise<AdDegreeRule> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("degreeRules").doc(String(rule.AdSectionId)).set(rule);
      return rule;
    }
    if (!Array.isArray(db.degreeRules)) db.degreeRules = [];
    const at = db.degreeRules.findIndex(row => Number(row.AdSectionId) === Number(rule.AdSectionId));
    if (at >= 0) db.degreeRules[at] = rule; else db.degreeRules.push(rule);
    saveDatabase();
    return rule;
  },

  getScheduleConstraints: async (collegeId: number, sectionId: number, termId: number): Promise<ScheduleConstraint[]> => {
    const scopeKey = `${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("scheduleConstraints").where("scopeKey", "==", scopeKey).limit(100).get();
      return snap.docs.map(doc=>doc.data() as ScheduleConstraint).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
    }
    return (db.scheduleConstraints || []).filter(row=>row.scopeKey===scopeKey).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
  },

  createScheduleConstraint: async (entry: Omit<ScheduleConstraint, "id" | "scopeKey" | "createdAt" | "updatedAt">): Promise<ScheduleConstraint> => {
    const now = new Date().toISOString();
    const row: ScheduleConstraint = {
      ...entry, id: randomUUID(), createdAt: now, updatedAt: now,
      scopeKey: `${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleConstraints").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleConstraints)) db.scheduleConstraints = [];
    db.scheduleConstraints.unshift(row);
    if (db.scheduleConstraints.length > 1000) db.scheduleConstraints.length = 1000;
    saveDatabase();
    return row;
  },

  updateScheduleConstraint: async (id: string, fields: Partial<Pick<ScheduleConstraint, "label" | "enabled" | "time" | "maxMinutes" | "buildingId" | "roomId" | "roomCode" | "roomHall" | "day">>): Promise<ScheduleConstraint> => {
    const updatedAt = new Date().toISOString();
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("scheduleConstraints").doc(id);
      const doc = await ref.get();
      if (!doc.exists) throw new Error("القاعدة غير موجودة");
      const next = { ...(doc.data() as ScheduleConstraint), ...fields, updatedAt } as ScheduleConstraint;
      await ref.set(next);
      return next;
    }
    if (!Array.isArray(db.scheduleConstraints)) db.scheduleConstraints = [];
    const index = db.scheduleConstraints.findIndex(row=>row.id===id);
    if (index < 0) throw new Error("القاعدة غير موجودة");
    db.scheduleConstraints[index] = { ...db.scheduleConstraints[index], ...fields, updatedAt };
    saveDatabase();
    return db.scheduleConstraints[index];
  },

  deleteScheduleConstraint: async (id: string): Promise<void> => {
    if (firestoreDb && !demoSandboxContext.getStore()) { await firestoreDb.collection("scheduleConstraints").doc(id).delete(); return; }
    if (!Array.isArray(db.scheduleConstraints)) db.scheduleConstraints = [];
    db.scheduleConstraints = db.scheduleConstraints.filter(row=>row.id!==id);
    saveDatabase();
  },

  /* «المقروء» في الجرس محفوظٌ للمستخدم نفسه على الخادم، فيتطابق على كل أجهزته.
     تفضيلٌ لا بيانات جدول: لا يغيّر ما يُعرض، بل علامة «جديد» وحدها. */
  getNotificationSeen: async (userId: number): Promise<string[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("notificationSeen").doc(String(userId)).get();
      return cleanSeenIds(doc.exists ? doc.data()?.ids : []);
    }
    return cleanSeenIds((db.notificationSeen || []).find(row => row.userId === userId)?.ids);
  },

  addNotificationSeen: async (userId: number, ids: unknown): Promise<string[]> => {
    const added = cleanSeenIds(ids);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const ref = firestoreDb.collection("notificationSeen").doc(String(userId));
      return firestoreDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const stored = cleanSeenIds(snap.exists ? snap.data()?.ids : []);
        const merged = mergeSeenIds(stored, added);
        if (!seenUnchanged(stored, merged)) tx.set(ref, { userId, ids: merged, updatedAt: new Date().toISOString() });
        return merged;
      });
    }
    if (!Array.isArray(db.notificationSeen)) db.notificationSeen = [];
    let row = db.notificationSeen.find(item => item.userId === userId);
    if (!row) { row = { userId, ids: [], updatedAt: "" }; db.notificationSeen.push(row); }
    const stored = cleanSeenIds(row.ids);
    const merged = mergeSeenIds(stored, added);
    if (!seenUnchanged(stored, merged)) { row.ids = merged; row.updatedAt = new Date().toISOString(); saveDatabase(); }
    return merged;
  },

  /* ── تنبيهاتُ الجوال (Web Push): سجلٌّ لكل جهاز ──────────────────────────────
   * المعرّفُ بصمةُ رابط الاشتراك، فالجهازُ الواحد سجلٌّ واحد: اشتراكُه من جديد
   * (حسابٌ آخر على الهاتف نفسه، أو كرتٌ آخر) يستبدل صاحبَه ولا يتكرّر. في Firestore
   * مجموعةُ pushSubscriptions باستعلام حقلٍ واحد (فهرسٌ تلقائي)؛ وفي العرض ذاكرةُ
   * الصندوق نفسه، فلا يبلغ تنبيهٌ تجريبيٌّ جهازاً خارج صندوقه. */
  getPushSubscription: async (id: string): Promise<PushSubscriptionRecord | null> => {
    const key = String(id || "");
    if (!/^[0-9a-f]{64}$/.test(key)) return null;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("pushSubscriptions").doc(key).get();
      return doc.exists ? (doc.data() as PushSubscriptionRecord) : null;
    }
    return (db.pushSubscriptions || []).find(row => row.id === key) || null;
  },

  listPushSubscriptions: async (filter: { userId?: number; cardToken?: string; instructorId?: number; ownerKind?: "user" | "card"; session?: string }): Promise<PushSubscriptionRecord[]> => {
    const matches = (row: PushSubscriptionRecord) =>
      (filter.userId == null || Number(row.userId) === Number(filter.userId))
      && (filter.cardToken == null || row.cardToken === filter.cardToken)
      && (filter.instructorId == null || Number(row.instructorId) === Number(filter.instructorId))
      && (filter.ownerKind == null || row.ownerKind === filter.ownerKind)
      && (filter.session == null || row.session === filter.session);
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const collection = firestoreDb.collection("pushSubscriptions");
      const base = filter.cardToken != null ? collection.where("cardToken", "==", filter.cardToken)
        : filter.userId != null ? collection.where("userId", "==", Number(filter.userId))
        : filter.session != null ? collection.where("session", "==", filter.session)
        : filter.instructorId != null ? collection.where("instructorId", "==", Number(filter.instructorId))
        : filter.ownerKind != null ? collection.where("ownerKind", "==", filter.ownerKind)
        : collection;
      /* صفحةً بعد صفحة بترتيب المعرّف: لا مشتركَ يسقط بعد الخمسمئة الأولى. */
      const docs = await collectPages<QueryDocumentSnapshot>(async (after, size) => {
        let query = base.orderBy(FieldPath.documentId()).limit(size);
        if (after) query = query.startAfter(after);
        return (await query.get()).docs;
      });
      return docs.map(doc => doc.data() as PushSubscriptionRecord).filter(matches);
    }
    return (db.pushSubscriptions || []).filter(matches).map(row => ({ ...row }));
  },

  savePushSubscription: async (record: PushSubscriptionRecord): Promise<PushSubscriptionRecord> => {
    const row: PushSubscriptionRecord = Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as PushSubscriptionRecord;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("pushSubscriptions").doc(row.id).set(row, { merge: false });
      return row;
    }
    const rest = (db.pushSubscriptions || []).filter(item => item.id !== row.id);
    /* سقفٌ للصندوق: زائرُ عرضٍ لا يملأ الذاكرة باشتراكاتٍ وهمية. */
    db.pushSubscriptions = [...rest, row].slice(-1000);
    saveDatabase();
    return row;
  },

  deletePushSubscription: async (id: string): Promise<boolean> => {
    const key = String(id || "");
    if (!/^[0-9a-f]{64}$/.test(key)) return false;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("pushSubscriptions").doc(key).delete();
      return true;
    }
    const before = db.pushSubscriptions || [];
    const after = before.filter(row => row.id !== key);
    if (after.length === before.length) return false;
    db.pushSubscriptions = after;
    saveDatabase();
    return true;
  },

  createScheduleDecisionMemory: async (entry: Omit<ScheduleDecisionMemory, "id" | "createdAt">): Promise<ScheduleDecisionMemory> => {
    const row: ScheduleDecisionMemory = { ...entry, id: randomUUID(), createdAt: new Date().toISOString() };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("scheduleDecisionMemories").doc(row.id).set(row);
      return row;
    }
    if (!Array.isArray(db.scheduleDecisionMemories)) db.scheduleDecisionMemories = [];
    db.scheduleDecisionMemories.unshift(row);
    if (db.scheduleDecisionMemories.length > 2500) db.scheduleDecisionMemories.length = 2500;
    saveDatabase();
    return row;
  },

  getScheduleDecisionMemories: async (collegeId:number, sectionId:number, limit=250): Promise<ScheduleDecisionMemory[]> => {
    const safeLimit=Math.max(1,Math.min(500,Number(limit)||250));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap=await firestoreDb.collection("scheduleDecisionMemories").where("AdCollegeId","==",collegeId).where("AdSectionId","==",sectionId).limit(500).get();
      return snap.docs.map(doc=>doc.data() as ScheduleDecisionMemory).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,safeLimit);
    }
    return (db.scheduleDecisionMemories||[]).filter(row=>row.AdCollegeId===collegeId&&row.AdSectionId===sectionId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,safeLimit);
  },

  getSchedulePublication: async (collegeId:number, sectionId:number, termId:number): Promise<SchedulePublication | undefined> => {
    const scopeKey=`${collegeId}:${sectionId}:${termId}`;
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc=await firestoreDb.collection("schedulePublications").doc(scopeKey).get();
      return doc.exists ? doc.data() as SchedulePublication : undefined;
    }
    return (db.schedulePublications || []).find(row=>row.scopeKey===scopeKey);
  },

  upsertSchedulePublication: async (entry: Omit<SchedulePublication,"id"|"scopeKey"|"publishedAt">): Promise<SchedulePublication> => {
    const scopeKey=`${entry.AdCollegeId}:${entry.AdSectionId}:${entry.AdTermId}`;
    const row:SchedulePublication={...entry,id:scopeKey,scopeKey,publishedAt:new Date().toISOString()};
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("schedulePublications").doc(scopeKey).set(row);
      return row;
    }
    if(!Array.isArray(db.schedulePublications))db.schedulePublications=[];
    const index=db.schedulePublications.findIndex(item=>item.scopeKey===scopeKey);
    if(index>=0)db.schedulePublications[index]=row;else db.schedulePublications.unshift(row);
    saveDatabase(); return row;
  },

  replaceScheduleScope: async (collegeId:number, sectionId:number, termId:number, rows:FSchedule[], options: { expectCurrentCount?: number } = {}): Promise<FSchedule[]> => {
    /* The widest write in the system — publishing a draft, restoring a version,
       undoing a safety net — and the only one that used to change nothing as far
       as anyone else could tell. Every other write path invalidates, which is
       what wakes the live feed; this one rewrote the whole timetable in silence
       while colleagues kept looking at the old one.

       The read (current scope) and the delete+write batch are a read-modify-write
       against a scope the course catalogue resolves — not a set of denormalised
       fields one transaction query could lock — so isolation is enforced by
       serialising this operation per scope (withScopeLock). The batch commit is
       already atomic; the lock stops two interleaving replacements on the same
       scope from both reading the same `current` and duplicating or orphaning
       rows. Unrelated scopes stay fully parallel. */
    return withSerialLock(`scope:${collegeId}:${sectionId}:${termId}`, async () => {
    invalidateSchedules();
    invalidateReference(REFERENCE_KEYS.scheduleCount);
    const normalizedInput = rows.map(row => ({ ...row, AdCollegeId: collegeId, AdSectionId: sectionId, AdTermId: termId }));
    if (firestoreDb && !demoSandboxContext.getStore()) {
      /* ── ما يُحذف يُقرأ من المخزَّن، لا من الذاكرة ─────────────────────────
         This read used to go through the row cache right after clearing it, so
         it filled the cache again with the rows it was about to delete — and
         nothing cleared it after the commit. For five minutes every read on this
         instance saw the timetable from BEFORE the publish or the undo: the next
         safety-net snapshot captured that old state under a new name, and the
         «N changes will be erased» sheet counted against it. Read fresh here,
         and clear once more after the write (below). */
      const current = await Repository.getSchedulesByScope({ collegeId, sectionId, termId }, { fresh: true });
      /* شرطٌ يُفحص داخل القفل نفسه، على ما قُرئ للحذف: مسحٌ أو إرجاعٌ قرّر على عددٍ بعينه لا يكتب فوق ما تغيّر. */
      if (options.expectCurrentCount !== undefined && current.length !== options.expectCurrentCount) throw new ScopeChangedError(current.length);
      const currentIds = new Set(current.map(row=>row.id));
      const needsId = normalizedInput.filter(row=>!Number.isInteger(row.id)||row.id<=0||!currentIds.has(row.id));
      const firstNewId = needsId.length ? await reserveFirestoreIds("schedules", needsId.length) : 0;
      let cursor=0;
      const normalized = normalizedInput.map(row=>currentIds.has(row.id)&&row.id>0 ? row : ({...row,id:firstNewId+cursor++}));
      if (current.length + normalized.length > 480) throw new Error("حجم الجدول كبير جداً للاستبدال الآمن دفعة واحدة");
      await firestoreDb.runTransaction(async batch => {
      const ledgerRef = firestoreDb!.collection("instructorRequestReservations").doc(String(termId));
      const [ledger, barterSnapshot] = await Promise.all([batch.get(ledgerRef), batch.get(firestoreDb!.collection("hallBarterRequests").where("AdTermId", "in", [Number(termId), String(termId)]))]);
      const entries: RequestReservation[] = ledger.data()?.entries || [];
      const windows = hallBarterWindows(barterSnapshot.docs.map(doc => doc.data() as HallBarterRequest));
      current.forEach(row => assertRequestReservationWrite(row, entries.filter(entry => entry.offeringRowIds.includes(Number(row.id)))));
      normalized.forEach(row => { if (scheduleViolatesApprovedBarterWindow(row, windows)) throw new RequestReservationConflict("يتعذر نشر صف داخل نافذة استعارة قاعة معتمدة."); assertRequestReservationWrite(row, entries); });
      current.forEach(row=>batch.delete(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`)));
      normalized.forEach(row=>batch.set(firestoreDb!.collection("schedules").doc(`schedule_${row.id}`),row));
      batch.set(ledgerRef, { entries, serial: Number(ledger.data()?.serial || 0) + 1 });
      });
      invalidateSchedules();
      await markRegistrationRunsStale(termId);
      return normalized;
    }
    const hydrated=hydrateSchedules(db.schedules,db.courses,db.sections);
    const current=hydrated.filter(row=>row.AdCollegeId===collegeId&&row.AdSectionId===sectionId&&row.AdTermId===termId);
    if (options.expectCurrentCount !== undefined && current.length !== options.expectCurrentCount) throw new ScopeChangedError(current.length);
    const currentIds=new Set(current.map(row=>row.id));
    let nextId=db.schedules.length?Math.max(...db.schedules.map(row=>row.id))+1:1;
    const normalized=normalizedInput.map(row=>currentIds.has(row.id)&&row.id>0?row:{...row,id:nextId++});
    const held = db.instructorRequestReservationLedgers?.[String(termId)] || [];
    const windows = hallBarterWindows((db.hallBarterRequests || []).filter(row => Number(row.AdTermId) === Number(termId)));
    current.forEach(row => assertRequestReservationWrite(row, held.filter(entry => entry.offeringRowIds.includes(Number(row.id)))));
    normalized.forEach(row => { if (scheduleViolatesApprovedBarterWindow(row, windows)) throw new RequestReservationConflict("يتعذر نشر صف داخل نافذة استعارة قاعة معتمدة."); assertRequestReservationWrite(row, held); });
    const idsToRemove=new Set(current.map(row=>row.id));
    db.schedules=db.schedules.filter(row=>!idsToRemove.has(row.id));
    db.schedules.push(...normalized.map(row=>({...row})));
    saveDatabase();
    invalidateSchedules();
    await markRegistrationRunsStale(termId);
    return normalized;
    });
  },

  // Campus mobility (additive metadata; does not mutate legacy college/room schemas)
  getCampusMobilityProfile: async (collegeId: number): Promise<CampusMobilityProfile> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const doc = await firestoreDb.collection("campusMobilityProfiles").doc(`college_${collegeId}`).get();
      if (doc.exists) return doc.data() as CampusMobilityProfile;
    } else {
      const found = (db.campusMobilityProfiles || []).find(row => row.AdCollegeId === collegeId);
      if (found) return found;
    }
    return { AdCollegeId: collegeId, defaultTravelMinutes: DEFAULT_TRAVEL_MINUTES, sameBuildingMinutes: SAME_BUILDING_MINUTES, pairs: [] };
  },

  upsertCampusMobilityProfile: async (profile: CampusMobilityProfile): Promise<CampusMobilityProfile> => {
    const normalized: CampusMobilityProfile = {
      AdCollegeId: Number(profile.AdCollegeId),
      defaultTravelMinutes: Math.max(1, Math.min(120, Number(profile.defaultTravelMinutes) || DEFAULT_TRAVEL_MINUTES)),
      sameBuildingMinutes: Math.max(0, Math.min(30, Number(profile.sameBuildingMinutes) || SAME_BUILDING_MINUTES)),
      pairs: Array.isArray(profile.pairs) ? profile.pairs.map(pair => ({
        fromBuilding: String(pair.fromBuilding || "").trim().slice(0, 40),
        toBuilding: String(pair.toBuilding || "").trim().slice(0, 40),
        minutes: Math.max(1, Math.min(120, Number(pair.minutes) || 1)),
      })).filter(pair => pair.fromBuilding && pair.toBuilding && pair.fromBuilding !== pair.toBuilding).slice(0, 120) : [],
      updatedAt: profile.updatedAt || new Date().toISOString(),
      updatedBy: String(profile.updatedBy || "").slice(0, 120),
    };
    if (firestoreDb && !demoSandboxContext.getStore()) {
      await firestoreDb.collection("campusMobilityProfiles").doc(`college_${normalized.AdCollegeId}`).set(normalized);
      return normalized;
    }
    if (!Array.isArray(db.campusMobilityProfiles)) db.campusMobilityProfiles = [];
    const index = db.campusMobilityProfiles.findIndex(row => row.AdCollegeId === normalized.AdCollegeId);
    if (index >= 0) db.campusMobilityProfiles[index] = normalized;
    else db.campusMobilityProfiles.push(normalized);
    saveDatabase();
    return normalized;
  },

  // Canonical building/room registry -------------------------------------------------
  getLocationRoomTypes: async (): Promise<string[]> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const doc=await firestoreDb.collection("adSettings").doc("locationRoomTypes").get();
      return Array.isArray(doc.data()?.types)?doc.data()!.types.map((value:unknown)=>String(value||"").normalize("NFKC").trim()).filter(Boolean):[];
    }
    return [...(db.locationRoomTypes||[])];
  },
  setLocationRoomTypes: async (types:string[]): Promise<void> => {
    const normalized=[...new Set(types.map(value=>String(value||"").normalize("NFKC").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
    if(firestoreDb&&!demoSandboxContext.getStore()){
      await firestoreDb.collection("adSettings").doc("locationRoomTypes").set({types:normalized,updatedAt:new Date().toISOString()});
      return;
    }
    db.locationRoomTypes=normalized;saveDatabase();
  },
  /* أقسامُ كل نوعٍ خاص. مستندٌ مستقل لأن حفظ الأنواع يكتب مستندها كاملاً؛ وغيابُه = كل الأنواع عامة. */
  getLocationRoomTypeScopes: async (): Promise<Record<string, number[]>> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const doc=await firestoreDb.collection("adSettings").doc("locationRoomTypeScopes").get();
      const entries=Array.isArray(doc.data()?.entries)?doc.data()!.entries:[];
      return cleanRoomTypeScopes(Object.fromEntries(entries.map((entry:any)=>[String(entry?.type||""),entry?.sectionIds])));
    }
    return cleanRoomTypeScopes(db.locationRoomTypeScopes);
  },
  setLocationRoomTypeScopes: async (scopes:Record<string,number[]>): Promise<void> => {
    const clean=cleanRoomTypeScopes(scopes);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      await firestoreDb.collection("adSettings").doc("locationRoomTypeScopes").set({entries:Object.entries(clean).map(([type,sectionIds])=>({type,sectionIds})),updatedAt:new Date().toISOString()});
      return;
    }
    db.locationRoomTypeScopes=clean;saveDatabase();
  },
  /* نوعُ القاعة لنسخٍ محدّدة من المقرر دفعةً واحدة (مزامنةُ نسخ القسم الواحد بين الأحرام). */
  setCourseRoomTypeForIds: async (ids:number[],type:string): Promise<number> => {
    const wanted=new Set(ids.map(Number).filter(Boolean));
    if(!wanted.size)return 0;
    invalidateReference(REFERENCE_KEYS.courses);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const list=[...wanted];let count=0;
      for(let i=0;i<list.length;i+=400){
        const batch=firestoreDb.batch();
        for(const id of list.slice(i,i+400)){batch.set(firestoreDb.collection("courses").doc(`course_${id}`),{CourseRoomType:type},{merge:true});count++;}
        await batch.commit();
      }
      await markRegistrationRunsStale();
      return count;
    }
    let count=0;
    db.courses=(db.courses||[]).map(course=>{
      if(!wanted.has(Number(course.AdCourseId))||String(course.CourseRoomType||"").normalize("NFKC").trim()===type)return course;
      count++;return {...course,CourseRoomType:type};
    });
    if(count){saveDatabase();await markRegistrationRunsStale();}
    return count;
  },
  /** Propagate mandatory companion type to matching department course copies. */
  setCourseCompanionRoomTypeForIds: async (ids:number[],type:string): Promise<number> => {
    const wanted=new Set(ids.map(Number).filter(Boolean)); if(!wanted.size)return 0;
    invalidateReference(REFERENCE_KEYS.courses);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const list=[...wanted];
      for(let i=0;i<list.length;i+=400){
        const batch=firestoreDb.batch();
        for(const id of list.slice(i,i+400))batch.set(firestoreDb.collection("courses").doc(`course_${id}`),{CourseCompanionRoomType:type},{merge:true});
        await batch.commit();
      }
      await markRegistrationRunsStale();
      return list.length;
    }
    let count=0;
    db.courses=(db.courses||[]).map(course=>{
      if(!wanted.has(Number(course.AdCourseId))||String(course.CourseCompanionRoomType||"")===type)return course;
      count++;return {...course,CourseCompanionRoomType:type};
    });
    if(count){saveDatabase();await markRegistrationRunsStale();}
    return count;
  },
  /* طبيعةُ التدريس لنسخ المقرر نفسها في حُرُم القسم، وبالقسم والرمز نفسيهما. */
  setCourseTeachingModeForIds: async (ids:number[],mode:AdCourse["CourseTeachingMode"] | ""): Promise<number> => {
    const wanted=new Set(ids.map(Number).filter(Boolean));
    if(!wanted.size)return 0;
    invalidateReference(REFERENCE_KEYS.courses);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const list=[...wanted];let count=0;
      for(let i=0;i<list.length;i+=400){
        const batch=firestoreDb.batch();
        for(const id of list.slice(i,i+400)){
          batch.set(firestoreDb.collection("courses").doc(`course_${id}`),
            mode?{CourseTeachingMode:mode}:{CourseTeachingMode:FieldValue.delete()},{merge:true});
          count++;
        }
        await batch.commit();
      }
      await markRegistrationRunsStale();
      return count;
    }
    let count=0;
    db.courses=(db.courses||[]).map(course=>{
      if(!wanted.has(Number(course.AdCourseId))||String(course.CourseTeachingMode||"")===mode)return course;
      count++;
      const updated={...course};
      if(mode)updated.CourseTeachingMode=mode;
      else delete updated.CourseTeachingMode;
      return updated;
    });
    if(count){saveDatabase();await markRegistrationRunsStale();}
    return count;
  },

  /** سعةُ مقرراتٍ محدّدة بأرقامها دفعةً واحدة (الحدّ الأعلى لعدد الطلبة في الشعبة). */
  setCourseCapacityForIds: async (ids:number[],capacity:number): Promise<number> => {
    const wanted=new Set(ids.map(Number).filter(Boolean));
    if(!wanted.size)return 0;
    invalidateReference(REFERENCE_KEYS.courses);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const list=[...wanted];let count=0;
      for(let i=0;i<list.length;i+=400){
        const batch=firestoreDb.batch();
        for(const id of list.slice(i,i+400)){
          batch.set(firestoreDb.collection("courses").doc(`course_${id}`),{MaxStudent:capacity},{merge:true});
          count++;
        }
        await batch.commit();
      }
      await markRegistrationRunsStale();
      return count;
    }
    let count=0;
    db.courses=(db.courses||[]).map(course=>{
      if(!wanted.has(Number(course.AdCourseId))||Number(course.MaxStudent)===capacity)return course;
      count++;
      return {...course,MaxStudent:capacity};
    });
    if(count){saveDatabase();await markRegistrationRunsStale();}
    return count;
  },

  renameCourseRoomType: async (oldName:string,newName:string): Promise<number> => {
    invalidateReference(REFERENCE_KEYS.courses);
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const [primary,companion]=await Promise.all([
        firestoreDb.collection("courses").where("CourseRoomType","==",oldName).get(),
        firestoreDb.collection("courses").where("CourseCompanionRoomType","==",oldName).get()
      ]);
      const patches=new Map<string,{ref:any;patch:Record<string,string>}>();
      for(const doc of primary.docs)patches.set(doc.id,{ref:doc.ref,patch:{CourseRoomType:newName}});
      for(const doc of companion.docs){
        const current=patches.get(doc.id);
        if(current)current.patch.CourseCompanionRoomType=newName;
        else patches.set(doc.id,{ref:doc.ref,patch:{CourseCompanionRoomType:newName}});
      }
      const updates=[...patches.values()];
      for(let i=0;i<updates.length;i+=400){
        const batch=firestoreDb.batch();
        for(const item of updates.slice(i,i+400))batch.set(item.ref,item.patch,{merge:true});
        await batch.commit();
      }
      if(updates.length)await markRegistrationRunsStale();
      return updates.length;
    }
    let count=0;
    db.courses=(db.courses||[]).map(course=>{
      const primary=String(course.CourseRoomType||"").normalize("NFKC").trim()===oldName;
      const companion=String(course.CourseCompanionRoomType||"").normalize("NFKC").trim()===oldName;
      if(!primary&&!companion)return course;
      count++;return {...course,...(primary?{CourseRoomType:newName}:{}),...(companion?{CourseCompanionRoomType:newName}:{})};
    });
    if(count){saveDatabase();await markRegistrationRunsStale();}
    return count;
  },
  getLocationBuildings: async (): Promise<MasterBuilding[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap=await firestoreDb.collection("locationBuildings").get();
      return snap.docs.map(doc=>doc.data() as MasterBuilding).sort((a,b)=>a.officialCode.localeCompare(b.officialCode));
    }
    return [...(db.locationBuildings||[])];
  },
  getLocationRooms: async (): Promise<MasterRoom[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap=await firestoreDb.collection("locationRooms").get();
      return snap.docs.map(doc=>doc.data() as MasterRoom).sort((a,b)=>`${a.buildingCode}/${a.canonicalCode}`.localeCompare(`${b.buildingCode}/${b.canonicalCode}`));
    }
    return [...(db.locationRooms||[])];
  },
  upsertLocationBuildings: async (rows: MasterBuilding[]): Promise<void> => {
    if(!rows.length)return;
    if(firestoreDb&&!demoSandboxContext.getStore()){
      for(let i=0;i<rows.length;i+=400){const batch=firestoreDb.batch();rows.slice(i,i+400).forEach(row=>batch.set(firestoreDb!.collection("locationBuildings").doc(row.id),row,{merge:true}));await batch.commit();}
      return;
    }
    const map=new Map((db.locationBuildings||[]).map(x=>[x.id,x]));rows.forEach(x=>map.set(x.id,{...map.get(x.id),...x}));db.locationBuildings=[...map.values()];saveDatabase();
  },
  upsertLocationRooms: async (rows: MasterRoom[]): Promise<void> => {
    if(!rows.length)return;
    if(firestoreDb&&!demoSandboxContext.getStore()){
      for(let i=0;i<rows.length;i+=400){const batch=firestoreDb.batch();rows.slice(i,i+400).forEach(row=>batch.set(firestoreDb!.collection("locationRooms").doc(row.id),row,{merge:true}));await batch.commit();}
      await markRegistrationRunsStale();
      return;
    }
    const map=new Map((db.locationRooms||[]).map(x=>[x.id,x]));rows.forEach(x=>map.set(x.id,{...map.get(x.id),...x}));db.locationRooms=[...map.values()];saveDatabase();await markRegistrationRunsStale();
  },
  archiveLocationBuilding: async (building: MasterBuilding, rooms: MasterRoom[]): Promise<void> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){
      if(rooms.length>499)throw new Error("المبنى يحتوي على عدد قاعات يتجاوز حد الحذف الآمن.");
      const batch=firestoreDb.batch();
      batch.set(firestoreDb.collection("locationBuildings").doc(building.id),building,{merge:true});
      rooms.forEach(room=>batch.set(firestoreDb!.collection("locationRooms").doc(room.id),room,{merge:true}));
      await batch.commit();
      await markRegistrationRunsStale();
      return;
    }
    const buildingMap=new Map((db.locationBuildings||[]).map(row=>[row.id,row]));
    buildingMap.set(building.id,{...buildingMap.get(building.id),...building});db.locationBuildings=[...buildingMap.values()];
    const roomMap=new Map((db.locationRooms||[]).map(row=>[row.id,row]));rooms.forEach(room=>roomMap.set(room.id,{...roomMap.get(room.id),...room}));db.locationRooms=[...roomMap.values()];
    saveDatabase();await markRegistrationRunsStale();
  },
  getLocationReviewCases: async (): Promise<LocationReviewCase[]> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){const snap=await firestoreDb.collection("locationReviewCases").get();return snap.docs.map(d=>d.data() as LocationReviewCase);}
    return [...(db.locationReviewCases||[])];
  },
  upsertLocationReviewCases: async (rows: LocationReviewCase[]): Promise<void> => {
    if(!rows.length)return;
    if(firestoreDb&&!demoSandboxContext.getStore()){
      for(let i=0;i<rows.length;i+=400){const batch=firestoreDb.batch();rows.slice(i,i+400).forEach(row=>batch.set(firestoreDb!.collection("locationReviewCases").doc(row.id),row,{merge:true}));await batch.commit();}return;
    }
    const map=new Map((db.locationReviewCases||[]).map(x=>[x.id,x]));rows.forEach(x=>map.set(x.id,{...map.get(x.id),...x}));db.locationReviewCases=[...map.values()];saveDatabase();
  },
  appendLocationMigrationLogs: async (rows: LocationMigrationLog[]): Promise<void> => {
    if(!rows.length)return;
    if(firestoreDb&&!demoSandboxContext.getStore()){
      for(let i=0;i<rows.length;i+=400){const batch=firestoreDb.batch();rows.slice(i,i+400).forEach(row=>batch.set(firestoreDb!.collection("locationMigrationLogs").doc(row.id),row));await batch.commit();}return;
    }
    db.locationMigrationLogs=[...(db.locationMigrationLogs||[]),...rows];saveDatabase();
  },
  getLocationMigrationLogs: async (migrationId?:string): Promise<LocationMigrationLog[]> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){
      let q:any=firestoreDb.collection("locationMigrationLogs");if(migrationId)q=q.where("migrationId","==",migrationId);const snap=await q.get();return snap.docs.map((d:any)=>d.data() as LocationMigrationLog);
    }
    return (db.locationMigrationLogs||[]).filter(x=>!migrationId||x.migrationId===migrationId);
  },
  saveLocationMigrationRun: async (row: LocationMigrationRun): Promise<void> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){await firestoreDb.collection("locationMigrationRuns").doc(row.id).set(row,{merge:true});return;}
    const list=db.locationMigrationRuns||[],i=list.findIndex(x=>x.id===row.id);if(i>=0)list[i]={...list[i],...row};else list.push(row);db.locationMigrationRuns=list;saveDatabase();
  },
  getLocationMigrationRuns: async (): Promise<LocationMigrationRun[]> => {
    if(firestoreDb&&!demoSandboxContext.getStore()){const snap=await firestoreDb.collection("locationMigrationRuns").get();return snap.docs.map(d=>d.data() as LocationMigrationRun).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
    return [...(db.locationMigrationRuns||[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  },
  applyLocationSchedulePatches: async (patches: Array<{id:number;fields:Partial<FSchedule>}>): Promise<void> => {
    if(!patches.length)return;invalidateSchedules();
    if(firestoreDb&&!demoSandboxContext.getStore()){
      const rows=await Repository.getSchedules();const terms=new Set(rows.filter(row=>patches.some(p=>p.id===row.id)).map(row=>Number(row.AdTermId)));
      for(let i=0;i<patches.length;i+=400){const batch=firestoreDb.batch();patches.slice(i,i+400).forEach(p=>batch.set(firestoreDb!.collection("schedules").doc(`schedule_${p.id}`),p.fields,{merge:true}));await batch.commit();}
      invalidateSchedules();
      await Promise.all([...terms].map(id=>markRegistrationRunsStale(id)));return;
    }
    const byId=new Map(patches.map(p=>[p.id,p.fields]));const terms=new Set(db.schedules.filter(row=>byId.has(row.id)).map(row=>Number(row.AdTermId)));db.schedules=db.schedules.map(row=>byId.has(row.id)?{...row,...byId.get(row.id)}:row);saveDatabase();await Promise.all([...terms].map(id=>markRegistrationRunsStale(id)));
  },

  // Rooms
  getRooms: async (): Promise<AdRoom[]> => {
    if (firestoreDb && !demoSandboxContext.getStore()) {
      const snap = await firestoreDb.collection("rooms").orderBy("AdRoomId", "asc").get();
      return snap.docs.map(doc => doc.data() as AdRoom);
    }
    return db.rooms;
  },

  // Root-administrator system safety ---------------------------------------
  // These four operations deliberately live beside the repository rather than
  // in the UI. A browser button is not a security boundary; the server repeats
  // every validation and every destructive operation creates a rollback point
  // before changing a single durable row.
  exportSystemBackup: async (rootAdminId = 1): Promise<SystemBackupPayload> =>
    makeSystemBackup(rootAdminId),

  clearSystemExportJobs: async (rootAdminId = 1): Promise<void> => {
    if (!firestoreDb || demoSandboxContext.getStore()) return;
    const snap = await firestoreDb.collection(SYSTEM_EXPORT_JOB_COLLECTION).where("rootAdminId", "==", rootAdminId).get();
    const batch = firestoreDb.batch();
    snap.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  },

  startSystemExportJob: async (byUserId: number, rootAdminId = 1, forceNew = false, purpose: "manual" | "safety" = "manual"): Promise<SystemExportJobSummary> =>
    startSystemExportJob(byUserId, rootAdminId, forceNew, purpose),

  getLatestSystemExportJob: async (rootAdminId = 1): Promise<SystemExportJobSummary | null> =>
    latestSystemExportJob(rootAdminId),

  getSystemExportJob: async (id: string, rootAdminId = 1): Promise<SystemExportJobSummary> =>
    getSystemExportJob(id, rootAdminId),

  advanceSystemExportJob: async (id: string, rootAdminId = 1): Promise<SystemExportJobSummary> =>
    advanceSystemExportJob(id, rootAdminId),

  readSystemExportFile: async (id: string, rootAdminId = 1): Promise<{ summary: SystemExportJobSummary; chunks: Buffer[] }> =>
    readSystemExportFile(id, rootAdminId),

  getLatestSystemImportJob: async (rootAdminId = 1): Promise<SystemImportJobSummary | null> =>
    latestSystemImportJob(rootAdminId),

  startSystemImportJob: async (input: unknown, byUserId: number, rootAdminId = 1): Promise<SystemImportJobSummary> =>
    startSystemImportJob(input, byUserId, rootAdminId),

  getSystemImportJob: async (id: string, rootAdminId = 1): Promise<SystemImportJobSummary> =>
    getSystemImportJob(id, rootAdminId),

  advanceSystemImportJob: async (id: string, rootAdminId = 1): Promise<SystemImportJobSummary & { busy?: boolean }> =>
    advanceSystemImportJob(id, rootAdminId),

  validateSystemBackup: async (input: unknown, rootAdminId = 1): Promise<SystemBackupPayload> =>
    validateSystemBackupPayload(input, rootAdminId),

  createSystemRestorePoint: async (action: string, byUserId: number, rootAdminId = 1): Promise<SystemRestorePointSummary> =>
    saveSystemRestorePoint(action, byUserId, rootAdminId),

  getSystemRestorePoints: async (): Promise<SystemRestorePointSummary[]> =>
    listSystemRestorePoints(),

  /* الاستيرادُ دفعةً واحدة (importSystemBackup) أُزيل: لم يعد يناديه مسار، وحلّ محلّه الاستيرادُ المتدرّج
     وإلغاؤه بالعودة إلى نقطة الأمان (abandonSystemImportJob). */
  abandonSystemImportJob: async (id: string, rootAdminId = 1): Promise<SystemImportJobSummary & { rolledBack: boolean }> =>
    abandonSystemImportJob(id, rootAdminId),

  /* التصفير والتراجع الكامل مهمّتان متدرجتان على شكل الاستيراد (startSystemOpJob …)؛ كانا طلباً واحداً
     يتجاوز مهلة الطلب على القاعدة الكبيرة. التراجعُ يعمل رجوعاً وإعادة: نقطةُ أمانه تصير هدفَ التراجع التالي. */
  /** هل توجد مهمةُ خزنةٍ مفتوحة؟ (بوابةُ الصيانة؛ مخبَّأةٌ ≤5 ثوانٍ؛ دائماً false في التجريبي والملف المحلي) */
  hasOpenVaultJob: (): Promise<boolean> => hasOpenVaultJob(),
  getLatestSystemOpJob: async (rootAdminId = 1): Promise<SystemOpJobSummary | null> =>
    latestSystemOpJob(rootAdminId),

  startSystemOpJob: async (kind: VaultOpKind, byUserId: number, rootAdminId = 1): Promise<SystemOpJobSummary> =>
    startSystemOpJob(kind, byUserId, rootAdminId),

  getSystemOpJob: async (id: string, rootAdminId = 1): Promise<SystemOpJobSummary> =>
    getSystemOpJob(id, rootAdminId),

  advanceSystemOpJob: async (id: string, rootAdminId = 1): Promise<SystemOpJobSummary & { busy?: boolean }> =>
    advanceSystemOpJob(id, rootAdminId),

  abandonSystemOpJob: async (id: string, rootAdminId = 1): Promise<SystemOpJobSummary & { rolledBack: boolean; rollingBack?: boolean }> =>
    abandonSystemOpJob(id, rootAdminId),
};
