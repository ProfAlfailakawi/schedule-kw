import Foundation

// MARK: - What the server sends (decoded leniently: a missing or odd field never blanks a screen)

extension KeyedDecodingContainer {
    /// A string, or a number read as one.
    func lenientString(_ key: Key) -> String? {
        if let s = try? decodeIfPresent(String.self, forKey: key) { return s }
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return String(i) }
        if let d = try? decodeIfPresent(Double.self, forKey: key) { return String(d) }
        return nil
    }
    func lenientInt(_ key: Key) -> Int? {
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return i }
        if let s = try? decodeIfPresent(String.self, forKey: key) { return Int(s) }
        if let d = try? decodeIfPresent(Double.self, forKey: key) { return Int(d) }
        return nil
    }
    func lenientBool(_ key: Key) -> Bool? {
        if let b = try? decodeIfPresent(Bool.self, forKey: key) { return b }
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return i != 0 }
        return nil
    }
}

// MARK: Who am I

struct ScheduleMe: Codable, Equatable {
    struct User: Codable, Equatable {
        var SystemUserId: Int?
        var Name: String?
        var IsAdminUser: Bool?
        var IsRootAdmin: Bool?
        var IsDemo: Bool?
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            SystemUserId = c.lenientInt(.SystemUserId); Name = c.lenientString(.Name)
            IsAdminUser = c.lenientBool(.IsAdminUser); IsRootAdmin = c.lenientBool(.IsRootAdmin); IsDemo = c.lenientBool(.IsDemo)
        }
    }
    struct Role: Codable, Equatable {
        var id: String?
        var label: String?
        var readOnly: Bool?
        var canReview: Bool?
        var canManageDeadline: Bool?
        var canExtendDeadline: Bool?
        var watchesInbox: Bool?
        var canAnnotate: Bool?
        var canSign: Bool?
        var viewerOnly: Bool?
        var advisorOnly: Bool?
        var signatureStage: String?
        var landing: String?
    }
    struct Scope: Codable, Equatable {
        var AdCollegeId: Int?
        var AdSectionId: Int?
        var AdSectionName: String?
        var AdCollegeName: String?
    }
    var user: User?
    var role: Role?
    var permissions: [Int]?
    var scopes: [Scope]?

    func can(_ form: Int) -> Bool { (permissions ?? []).contains(form) }
    var isPower: Bool { user?.IsAdminUser == true || user?.SystemUserId == 1 }
    var canManageSchedule: Bool { can(7) }
    /// The changes screen is for those who review, watch the inbox, annotate or sign (the web's `opensChangesScreen`).
    var opensChanges: Bool {
        let r = role
        return r?.canReview == true || r?.watchesInbox == true || r?.canAnnotate == true || (r?.signatureStage != nil && r?.signatureStage != "none")
    }
}

// MARK: Reference data

struct ScheduleTerm: Codable, Identifiable, Hashable {
    var AdTermId: Int
    var AdTermName: String?
    var AdTermStart: String?
    var AdTermWeeks: Int?
    var AdTermSubmissionDeadline: String?
    var AdTermClosed: Bool?
    var id: Int { AdTermId }
    var name: String { AdTermName ?? "فصل \(AdTermId)" }
    init(AdTermId: Int, AdTermName: String?, AdTermStart: String? = nil, AdTermWeeks: Int? = nil, AdTermSubmissionDeadline: String? = nil, AdTermClosed: Bool? = nil) {
        self.AdTermId = AdTermId; self.AdTermName = AdTermName; self.AdTermStart = AdTermStart
        self.AdTermWeeks = AdTermWeeks; self.AdTermSubmissionDeadline = AdTermSubmissionDeadline; self.AdTermClosed = AdTermClosed
    }
    private enum CodingKeys: String, CodingKey { case AdTermId, AdTermName, AdTermStart, AdTermWeeks, AdTermSubmissionDeadline, AdTermClosed }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        AdTermId = c.lenientInt(.AdTermId) ?? 0
        AdTermName = c.lenientString(.AdTermName); AdTermStart = c.lenientString(.AdTermStart)
        AdTermWeeks = c.lenientInt(.AdTermWeeks); AdTermSubmissionDeadline = c.lenientString(.AdTermSubmissionDeadline)
        AdTermClosed = c.lenientBool(.AdTermClosed)
    }
}

struct ScheduleCollege: Codable, Identifiable, Hashable {
    var AdCollegeId: Int
    var AdCollegeCode: String?
    var AdCollegeName: String?
    var id: Int { AdCollegeId }
    var name: String { AdCollegeName ?? "كلية \(AdCollegeId)" }
    init(AdCollegeId: Int, AdCollegeCode: String?, AdCollegeName: String?) {
        self.AdCollegeId = AdCollegeId; self.AdCollegeCode = AdCollegeCode; self.AdCollegeName = AdCollegeName
    }
    private enum CodingKeys: String, CodingKey { case AdCollegeId, AdCollegeCode, AdCollegeName }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        AdCollegeId = c.lenientInt(.AdCollegeId) ?? 0
        AdCollegeCode = c.lenientString(.AdCollegeCode); AdCollegeName = c.lenientString(.AdCollegeName)
    }
}

struct ScheduleSection: Codable, Identifiable, Hashable {
    var AdSectionId: Int
    var AdCollegeId: Int?
    var AdSectionCode: String?
    var AdSectionName: String?
    var id: Int { AdSectionId }
    var name: String { AdSectionName ?? "قسم \(AdSectionId)" }
    private enum CodingKeys: String, CodingKey { case AdSectionId, AdCollegeId, AdSectionCode, AdSectionName }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        AdSectionId = c.lenientInt(.AdSectionId) ?? 0; AdCollegeId = c.lenientInt(.AdCollegeId)
        AdSectionCode = c.lenientString(.AdSectionCode); AdSectionName = c.lenientString(.AdSectionName)
    }
}

struct ScheduleInstructor: Codable, Identifiable, Hashable {
    var AdInstructorId: Int
    var AdInstructorName: String?
    var AdInstructorLoad: Int?
    var id: Int { AdInstructorId }
    var name: String { AdInstructorName ?? "" }
    private enum CodingKeys: String, CodingKey { case AdInstructorId, AdInstructorName, AdInstructorLoad }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        AdInstructorId = c.lenientInt(.AdInstructorId) ?? 0
        AdInstructorName = c.lenientString(.AdInstructorName); AdInstructorLoad = c.lenientInt(.AdInstructorLoad)
    }
}

struct ScheduleCourse: Codable, Identifiable, Hashable {
    var AdCourseId: Int
    var CourseCode: String?
    var CourseName: String?
    var CourseCredit: Int?
    var MaxStudent: Int?
    var id: Int { AdCourseId }
    private enum CodingKeys: String, CodingKey { case AdCourseId, CourseCode, CourseName, CourseCredit, MaxStudent }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        AdCourseId = c.lenientInt(.AdCourseId) ?? 0
        CourseCode = c.lenientString(.CourseCode); CourseName = c.lenientString(.CourseName)
        CourseCredit = c.lenientInt(.CourseCredit); MaxStudent = c.lenientInt(.MaxStudent)
    }
}

// MARK: The timetable

/// One appointment (a row of the timetable).
struct ScheduleRow: Codable, Identifiable, Hashable {
    var id: Int
    var AdCollegeId: Int?
    var AdSectionId: Int?
    var AdTermId: Int?
    var AdCourseId: Int?
    var courseName: String?
    var sectionCode: String?
    var AdInstructorId: Int?
    var fsunday = false, fmonday = false, ftuesday = false, fwednesday = false, fthursday = false
    var start: String
    var end: String
    var roomCode: String?
    var roomHall: String?
    var roomId: String?
    var detail: String?

    private enum CodingKeys: String, CodingKey {
        case id, AdCollegeId, AdSectionId, AdTermId, AdCourseId, AdCourseName, CourseNameSnapshot, SCode, AdInstructorId
        case fsunday, fmonday, ftuesday, fwednesday, fthursday, fstarttime, fendtime, AdRoomCode, AdRoomHall, roomId, fdetail
        // Encoded names (the cache keeps what it decoded):
        case courseName, sectionCode, start, end, roomCode, roomHall, detail
    }

    init(id: Int, courseName: String? = nil, sectionCode: String? = nil, instructorId: Int? = nil,
         days: [Int], start: String, end: String, roomCode: String? = nil, roomHall: String? = nil) {
        self.id = id; self.courseName = courseName; self.sectionCode = sectionCode; self.AdInstructorId = instructorId
        self.start = start; self.end = end; self.roomCode = roomCode; self.roomHall = roomHall
        fsunday = days.contains(0); fmonday = days.contains(1); ftuesday = days.contains(2)
        fwednesday = days.contains(3); fthursday = days.contains(4)
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenientInt(.id) ?? 0
        AdCollegeId = c.lenientInt(.AdCollegeId); AdSectionId = c.lenientInt(.AdSectionId)
        AdTermId = c.lenientInt(.AdTermId); AdCourseId = c.lenientInt(.AdCourseId)
        courseName = c.lenientString(.courseName) ?? c.lenientString(.AdCourseName) ?? c.lenientString(.CourseNameSnapshot)
        sectionCode = c.lenientString(.sectionCode) ?? c.lenientString(.SCode)
        AdInstructorId = c.lenientInt(.AdInstructorId)
        fsunday = c.lenientBool(.fsunday) ?? false; fmonday = c.lenientBool(.fmonday) ?? false
        ftuesday = c.lenientBool(.ftuesday) ?? false; fwednesday = c.lenientBool(.fwednesday) ?? false
        fthursday = c.lenientBool(.fthursday) ?? false
        start = c.lenientString(.start) ?? c.lenientString(.fstarttime) ?? "00:00"
        end = c.lenientString(.end) ?? c.lenientString(.fendtime) ?? "00:00"
        roomCode = c.lenientString(.roomCode) ?? c.lenientString(.AdRoomCode)
        roomHall = c.lenientString(.roomHall) ?? c.lenientString(.AdRoomHall)
        roomId = c.lenientString(.roomId)
        detail = c.lenientString(.detail) ?? c.lenientString(.fdetail)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encodeIfPresent(AdCollegeId, forKey: .AdCollegeId); try c.encodeIfPresent(AdSectionId, forKey: .AdSectionId)
        try c.encodeIfPresent(AdTermId, forKey: .AdTermId); try c.encodeIfPresent(AdCourseId, forKey: .AdCourseId)
        try c.encodeIfPresent(courseName, forKey: .courseName); try c.encodeIfPresent(sectionCode, forKey: .sectionCode)
        try c.encodeIfPresent(AdInstructorId, forKey: .AdInstructorId)
        try c.encode(fsunday, forKey: .fsunday); try c.encode(fmonday, forKey: .fmonday); try c.encode(ftuesday, forKey: .ftuesday)
        try c.encode(fwednesday, forKey: .fwednesday); try c.encode(fthursday, forKey: .fthursday)
        try c.encode(start, forKey: .start); try c.encode(end, forKey: .end)
        try c.encodeIfPresent(roomCode, forKey: .roomCode); try c.encodeIfPresent(roomHall, forKey: .roomHall)
        try c.encodeIfPresent(roomId, forKey: .roomId); try c.encodeIfPresent(detail, forKey: .detail)
    }

    /// 0 = Sunday … 4 = Thursday.
    var days: [Int] { [fsunday, fmonday, ftuesday, fwednesday, fthursday].enumerated().compactMap { $1 ? $0 : nil } }
    var roomLabel: String {
        [roomCode, roomHall].compactMap { $0 }.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.joined(separator: " / ")
    }
    /// A key that names the physical room (the registry id when there is one).
    var roomKey: String { (roomId?.isEmpty == false ? roomId! : roomLabel) }
}

/// `GET /api/schedules/workspace`.
struct ScheduleWorkspace: Codable {
    struct Context: Codable, Equatable { var collegeId: Int?; var sectionId: Int?; var termId: Int? }
    var context: Context?
    var colleges: [ScheduleCollege]
    var sections: [ScheduleSection]
    var terms: [ScheduleTerm]
    var rows: [ScheduleRow]
    var instructors: [ScheduleInstructor]
    var courses: [ScheduleCourse]
    var visitingInstructorIds: [Int]?

    private enum CodingKeys: String, CodingKey { case context, colleges, sections, terms, rows, instructors, courses, visitingInstructorIds }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        context = try? c.decodeIfPresent(Context.self, forKey: .context)
        colleges = (try? c.decodeIfPresent([ScheduleCollege].self, forKey: .colleges)) ?? []
        sections = (try? c.decodeIfPresent([ScheduleSection].self, forKey: .sections)) ?? []
        terms = (try? c.decodeIfPresent([ScheduleTerm].self, forKey: .terms)) ?? []
        rows = (try? c.decodeIfPresent([ScheduleRow].self, forKey: .rows)) ?? []
        instructors = (try? c.decodeIfPresent([ScheduleInstructor].self, forKey: .instructors)) ?? []
        courses = (try? c.decodeIfPresent([ScheduleCourse].self, forKey: .courses)) ?? []
        visitingInstructorIds = try? c.decodeIfPresent([Int].self, forKey: .visitingInstructorIds)
    }
}

// MARK: The home screen

struct DashboardData: Codable {
    struct Metrics: Codable {
        var courses = 0, schedules = 0, terms = 0, instructors = 0
        init() {}
        private enum CodingKeys: String, CodingKey { case courses, schedules, terms, instructors }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            courses = c.lenientInt(.courses) ?? 0; schedules = c.lenientInt(.schedules) ?? 0
            terms = c.lenientInt(.terms) ?? 0; instructors = c.lenientInt(.instructors) ?? 0
        }
    }
    struct TermPoint: Codable, Hashable {
        var termId: Int?; var termName: String?; var schedules = 0; var rooms = 0; var instructors = 0
        private enum CodingKeys: String, CodingKey { case termId, termName, schedules, rooms, instructors }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            termId = c.lenientInt(.termId); termName = c.lenientString(.termName)
            schedules = c.lenientInt(.schedules) ?? 0; rooms = c.lenientInt(.rooms) ?? 0; instructors = c.lenientInt(.instructors) ?? 0
        }
    }
    struct Upcoming: Codable, Hashable { var termId: Int; var termName: String }
    struct Home: Codable {
        var termId: Int?
        var defaultTermId: Int?
        var defaultTermName: String?
        var explicit: Bool?
        var fallback: Bool?
        var empty: Bool?
        var awaitingApproval: Bool?
        var upcoming: Upcoming?
    }
    struct TodayRow: Codable, Identifiable, Hashable {
        var id: Int
        var instructorName: String?
        var courseCode: String?
        var courseName: String?
        var startTime: String
        var endTime: String
        var roomCode: String?
        var roomHall: String?
        var sectionName: String?
        var collegeName: String?
        var days: String?
        var roomLabel: String {
            [roomCode, roomHall].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " / ")
        }
        private enum CodingKeys: String, CodingKey { case id, instructorName, courseCode, courseName, startTime, endTime, roomCode, roomHall, sectionName, collegeName, days }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            id = c.lenientInt(.id) ?? 0
            instructorName = c.lenientString(.instructorName); courseCode = c.lenientString(.courseCode); courseName = c.lenientString(.courseName)
            startTime = c.lenientString(.startTime) ?? "00:00"; endTime = c.lenientString(.endTime) ?? "00:00"
            roomCode = c.lenientString(.roomCode); roomHall = c.lenientString(.roomHall)
            sectionName = c.lenientString(.sectionName); collegeName = c.lenientString(.collegeName); days = c.lenientString(.days)
        }
    }
    struct DayLoad: Codable, Hashable { var key: String?; var label: String; var count: Int }
    struct HourLoad: Codable, Hashable { var hour: String; var count: Int }
    struct RoomLoad: Codable, Hashable { var room: String; var count: Int }
    struct Workspace: Codable {
        var mode: String?
        var activeSchedules: Int?
        var uniqueRooms: Int?
        var uniqueInstructors: Int?
        var roomOccupancyPeak: Int?
        /// Rooms busy at the peak hour (the web's «قاعات مشغولة» signal).
        var peakOccupiedRooms: Int?
        var weekdayLoad: [DayLoad]?
        var busiestHours: [HourLoad]?
        var busiestRooms: [RoomLoad]?
        var linkedInstructorName: String?
        var personalToday: [TodayRow]?
    }

    var metrics: Metrics?
    var previous: TermPoint?
    var history: [TermPoint]?
    var latestTermId: Int?
    var latestTermName: String?
    var home: Home?
    var dayName: String?
    var weekend: Bool?
    var dashboardTotal: Int?
    var today: [TodayRow]?
    var workspace: Workspace?
}

/// `GET /api/intelligence/living` → the day's decisions.
struct LivingPulse: Codable {
    struct Item: Codable, Hashable, Identifiable {
        var title: String?
        var detail: String?
        var severity: String?
        var id: String { (title ?? "") + (detail ?? "") }
        var tone: Tone {
            switch (severity ?? "info").lowercased() {
            case "critical", "danger", "error", "high", "blocker": return .critical
            case "warning", "warn", "medium": return .warning
            default: return .info
            }
        }
    }
    enum Tone: String { case critical, warning, info }
    /// The schedule's health: the composite score and its three factors (0–100), as the web's «صحة الجدول» reads them.
    struct Health: Codable {
        var score: Int?; var descriptor: String?
        var quality: Double?; var resilience: Double?; var fairness: Double?
    }
    struct Pulse: Codable { var items: [Item]?; var health: Health?; var message: String? }
    var pulse: Pulse?
}

/// `GET /api/intelligence/overview` → only what the home's signals read (the average gap between an instructor's lectures).
struct IntelligenceOverview: Codable {
    struct Metrics: Codable { var avgInstructorGap: Double? }
    var metrics: Metrics?
}

// MARK: Approvals (changes)

struct ApprovalDeadline: Codable, Hashable {
    var effective: String?
    var termDeadline: String?
    var extensionUntil: String?
    var extensionReason: String?
    var past: Bool?
    var daysLeft: Int?
    var tone: String?
}

struct ApprovalInboxRow: Codable, Identifiable, Hashable {
    var collegeId: Int
    var sectionId: Int
    var collegeName: String?
    var sectionName: String?
    var status: String
    var statusLabel: String?
    var round: Int?
    var rowCount: Int?
    var blockingConflicts: Int?
    var openNotes: Int?
    var answeredNotes: Int?
    var pendingAdditions: Int?
    var deadline: ApprovalDeadline?
    var late: Bool?
    var suggestedExtensionUntil: String?
    var extensionRequest: ExtensionRequest?
    /// When the file last changed (the server's ISO time). Only the Lock Screen cards read it.
    var updatedAt: String?
    var id: String { "\(collegeId):\(sectionId)" }

    struct ExtensionRequest: Codable, Hashable {
        var by: String?
        var reason: String?
        var days: Int?
    }

    private enum CodingKeys: String, CodingKey {
        case collegeId, sectionId, collegeName, sectionName, status, statusLabel, round, rowCount, blockingConflicts
        case openNotes, answeredNotes, pendingAdditions, deadline, late, suggestedExtensionUntil, extensionRequest, updatedAt
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        collegeId = c.lenientInt(.collegeId) ?? 0; sectionId = c.lenientInt(.sectionId) ?? 0
        collegeName = c.lenientString(.collegeName); sectionName = c.lenientString(.sectionName)
        status = c.lenientString(.status) ?? "draft"; statusLabel = c.lenientString(.statusLabel)
        round = c.lenientInt(.round); rowCount = c.lenientInt(.rowCount)
        blockingConflicts = c.lenientInt(.blockingConflicts); openNotes = c.lenientInt(.openNotes)
        answeredNotes = c.lenientInt(.answeredNotes); pendingAdditions = c.lenientInt(.pendingAdditions)
        deadline = try? c.decodeIfPresent(ApprovalDeadline.self, forKey: .deadline)
        late = c.lenientBool(.late); suggestedExtensionUntil = c.lenientString(.suggestedExtensionUntil)
        extensionRequest = try? c.decodeIfPresent(ExtensionRequest.self, forKey: .extensionRequest)
        updatedAt = c.lenientString(.updatedAt)
    }
}

struct ApprovalInbox: Codable {
    struct Totals: Codable {
        var waiting = 0, returned = 0, accepted = 0, late = 0
        init() {}
        private enum CodingKeys: String, CodingKey { case waiting, returned, accepted, late }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            waiting = c.lenientInt(.waiting) ?? 0; returned = c.lenientInt(.returned) ?? 0
            accepted = c.lenientInt(.accepted) ?? 0; late = c.lenientInt(.late) ?? 0
        }
    }
    var termDeadline: String?
    var rows: [ApprovalInboxRow]
    var totals: Totals?
}

/// `GET /api/approvals?collegeId&sectionId&termId` — the one department's file.
struct ApprovalDetail: Codable {
    struct Signature: Codable, Hashable, Identifiable {
        var stage: String?
        var userName: String?
        var roleLabel: String?
        var at: String?
        var id: String { (stage ?? "") + (at ?? "") }
    }
    struct Round: Codable, Hashable, Identifiable {
        var number: Int
        var submittedAt: String?
        var submittedBy: String?
        var returnedAt: String?
        var returnedBy: String?
        var returnedNoteCount: Int?
        var acceptedAt: String?
        var acceptedBy: String?
        var amendment: Bool?
        var id: Int { number }
    }
    struct Approval: Codable {
        var status: String
        var currentRound: Int
        var signatures: [Signature]?
        var rounds: [Round]?
        var extensionUntil: String?
        var extensionReason: String?
    }
    var approval: Approval
    var deadline: ApprovalDeadline?
    var blockingConflicts: Int?
    var openRegistrarNotes: Int?
    var escalatedNotes: Int?
    var rowCount: Int?
    var lockReason: String?
    var statusLabel: String?
    var missingCapacity: Int?
    var missingRanks: Int?
    var regulationNotices: Int?
}

// MARK: Notifications, search

struct NotificationItem: Codable, Identifiable, Hashable {
    var id: String
    var tone: String?
    var title: String
    var detail: String?
    var view: String?
    var at: String?
    var termName: String?
    var collegeId: Int?
    var sectionId: Int?
    var termId: Int?
    /// A panel of the screen to open on («deadlines»), as the web's notification carries it.
    var panel: String?
    private enum CodingKeys: String, CodingKey { case id, tone, title, detail, view, at, termName, collegeId, sectionId, termId, panel }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenientString(.id) ?? UUID().uuidString
        tone = c.lenientString(.tone); title = c.lenientString(.title) ?? ""; detail = c.lenientString(.detail)
        view = c.lenientString(.view); at = c.lenientString(.at); termName = c.lenientString(.termName)
        collegeId = c.lenientInt(.collegeId); sectionId = c.lenientInt(.sectionId); termId = c.lenientInt(.termId)
        panel = c.lenientString(.panel)
    }
}

struct NotificationsData: Codable {
    var termName: String?
    var items: [NotificationItem]
    var seen: [String]?
    private enum CodingKeys: String, CodingKey { case termName, items, seen }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        termName = c.lenientString(.termName)
        items = (try? c.decodeIfPresent([NotificationItem].self, forKey: .items)) ?? []
        seen = try? c.decodeIfPresent([String].self, forKey: .seen)
    }
}

struct SearchHit: Codable, Identifiable, Hashable {
    var id: String
    var kind: String?
    var title: String
    var subtitle: String?
    var meta: String?
    private enum CodingKeys: String, CodingKey { case id, kind, title, subtitle, meta }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        kind = c.lenientString(.kind)
        id = (kind ?? "") + ":" + (c.lenientString(.id) ?? UUID().uuidString)
        title = c.lenientString(.title) ?? ""; subtitle = c.lenientString(.subtitle); meta = c.lenientString(.meta)
    }
}

struct SearchResults: Codable {
    var schedules: [SearchHit]
    var instructors: [SearchHit]
    var courses: [SearchHit]
    var rooms: [SearchHit]
    var isEmpty: Bool { schedules.isEmpty && instructors.isEmpty && courses.isEmpty && rooms.isEmpty }
    private enum CodingKeys: String, CodingKey { case schedules, instructors, courses, rooms }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        schedules = (try? c.decodeIfPresent([SearchHit].self, forKey: .schedules)) ?? []
        instructors = (try? c.decodeIfPresent([SearchHit].self, forKey: .instructors)) ?? []
        courses = (try? c.decodeIfPresent([SearchHit].self, forKey: .courses)) ?? []
        rooms = (try? c.decodeIfPresent([SearchHit].self, forKey: .rooms)) ?? []
    }
}

// MARK: Deleting (the «لو حذفت؟» map)

struct DeleteImpact: Codable {
    struct Blocker: Codable, Hashable { var code: String?; var message: String }
    struct Warning: Codable, Hashable { var code: String?; var message: String }
    var name: String?
    var blockers: [Blocker]
    var warnings: [Warning]
    var requiresConfirm: Bool
    var total: Int
    private enum CodingKeys: String, CodingKey { case name, blockers, warnings, requiresConfirm, total }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenientString(.name)
        blockers = (try? c.decodeIfPresent([Blocker].self, forKey: .blockers)) ?? []
        warnings = (try? c.decodeIfPresent([Warning].self, forKey: .warnings)) ?? []
        requiresConfirm = c.lenientBool(.requiresConfirm) ?? false
        total = c.lenientInt(.total) ?? 0
    }
}

/// A first password the server shows exactly once (a new college's dean accounts).
struct IssuedAccount: Codable, Hashable, Identifiable {
    var label: String?
    var login: String
    var status: String?
    var password: String?
    var id: String { login }
}

struct CollegeSaved: Decodable {
    var accounts: [IssuedAccount]
    private enum CodingKeys: String, CodingKey { case accounts }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        accounts = (try? c.decodeIfPresent([IssuedAccount].self, forKey: .accounts)) ?? []
    }
}
