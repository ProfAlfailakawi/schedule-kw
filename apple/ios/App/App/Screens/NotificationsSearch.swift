import SwiftUI
#if os(iOS)
import Speech
import AVFoundation
#endif

// MARK: - مركز الإشعارات (native)

struct NativeNotificationsSheet: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var session = ScheduleNative.session
    @StateObject private var data = KitResource<NotificationsData>()
    @State private var locallySeen: Set<String> = []
    /// Set by a host that is not a sheet (the Mac shows this screen in its detail column): how to leave it.
    var close: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismissSheet
    private func dismiss() { if let close { close() } else { dismissSheet() } }

    var body: some View {
        NavigationStack {
            Group {
                if session.expired, data.value == nil {
                    NativeSessionNotice { dismiss(); model.openWebBell() }
                } else {
                    KitResourceView(resource: data, retry: { Task { await load(force: true) } }) { d in content(d) }
                }
            }
            .navigationTitle("الإشعارات")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { markAll() } label: { Label("تعليم الكل مقروءاً", systemImage: "checkmark.circle") }
                        Button { dismiss(); model.openWebBell() } label: { Label("افتح مركز الإشعارات في الويب", systemImage: "safari") }
                    } label: { Image(systemName: "ellipsis.circle") }
                }
            }
            .kitBackdrop()
        }
        .task(id: session.identity ?? "-") { await load() }
    }

    private func load(force: Bool = false) async {
        await data.load(key: "notifications", store: ScheduleNative.store, force: force) { try await ScheduleNative.service.notifications() }
    }

    private func seenSet(_ d: NotificationsData) -> Set<String> { Set(d.seen ?? []).union(locallySeen) }

    @ViewBuilder
    private func content(_ d: NotificationsData) -> some View {
        let seen = seenSet(d)
        let groups = NotificationLogic.groups(d.items)
        if groups.isEmpty {
            KitEmptyView(symbol: "checkmark.circle", title: "لا إشعارات", message: "كل شيءٍ على ما يرام — لا إشعارات.")
        } else {
            List {
                // The web panel's header: what waits for this person, then the term it reads.
                Section {
                    HStack(spacing: 10) {
                        Image(systemName: groups.first?.id == "mine" ? "bolt.circle.fill" : "checkmark.circle.fill")
                            .font(.title3)
                            .foregroundStyle(groups.first?.id == "mine" ? KitTheme.warning : KitTheme.success)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(NotificationLogic.mineSummary(d.items)).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                            if let term = d.termName, !term.isEmpty { Text(term).font(.caption).foregroundStyle(KitTheme.textSecondary) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .listRowBackground(KitTheme.surface)
                }
                ForEach(groups) { group in
                    Section {
                        ForEach(group.items) { item in
                            Button { open(item, d) } label: { NotificationRow(item: item, unread: !NotificationLogic.isSeen(item, seen: seen)) }
                                .buttonStyle(.plain)
                                .listRowBackground(KitTheme.surface)
                        }
                    } header: {
                        HStack(spacing: 6) {
                            Text(group.label)
                            Text("\(group.items.count)").monospacedDigit()
                                .padding(.horizontal, 7).padding(.vertical, 1)
                                .background(Capsule().fill(KitTheme.textSecondary.opacity(0.15)))
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .refreshable { await load(force: true) }
        }
    }

    private func markAll() {
        guard let d = data.value else { return }
        KitHaptics.success()
        // Only what has not been sent yet: a second tap on «mark all» sends nothing.
        let keys = d.items.map(NotificationLogic.seenKey).filter { !locallySeen.contains($0) }
        guard !keys.isEmpty else { return }
        locallySeen.formUnion(keys)
        Task { await ScheduleNative.service.markSeen(keys) }
    }

    private func open(_ item: NotificationItem, _ d: NotificationsData) {
        KitHaptics.select()
        let key = NotificationLogic.seenKey(item)
        // A double tap on the same row sends one write.
        if locallySeen.insert(key).inserted { Task { await ScheduleNative.service.markSeen([key]) } }
        guard let view = item.view, !view.isEmpty else { return }
        let target = model.resolve(view)
        dismiss()
        if target.tab != nil || target.menu != nil {
            // As the web bell does: the screen opens on the notification's own department and term.
            model.prepareWeb(WebHandoff.notifyFocus(item))
            model.open(view)
        } else { model.openWebBell() }
    }
}

struct NotificationRow: View {
    let item: NotificationItem
    let unread: Bool

    private var tint: Color {
        switch item.tone { case "alert": return KitTheme.danger; case "action": return KitTheme.warning; case "waiting": return KitTheme.info; default: return KitTheme.success }
    }
    private var symbol: String {
        switch item.tone { case "alert": return "exclamationmark.triangle.fill"; case "action": return "bolt.circle.fill"; case "waiting": return "hourglass.circle.fill"; default: return "checkmark.circle.fill" }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol).font(.title3).foregroundStyle(tint)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.title).font(.subheadline.weight(unread ? .bold : .regular)).foregroundStyle(KitTheme.textPrimary)
                        .multilineTextAlignment(.leading)
                    if unread { Circle().fill(KitTheme.brand).frame(width: 7, height: 7).accessibilityHidden(true) }
                }
                if let d = item.detail, !d.isEmpty { Text(d).font(.caption).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.leading) }
                HStack(spacing: 6) {
                    let label = NotificationLogic.toneLabel(item.tone)
                    if !label.isEmpty { KitChip(text: label, tint: tint) }
                    // «قبل ٥ دقائق» refreshes itself while the sheet is open.
                    TimelineView(.periodic(from: .now, by: 60)) { context in
                        let when = NotificationLogic.relativeTime(item.at, now: context.date)
                        if !when.isEmpty { Text(when).font(.caption2.monospacedDigit()).foregroundStyle(KitTheme.textSecondary) }
                    }
                }
            }
            Spacer(minLength: 0)
            if let view = item.view, !view.isEmpty {
                Image(systemName: "chevron.forward").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    .accessibilityHidden(true)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityValue(unread ? "جديد" : "")
    }
}

// MARK: - البحث الشامل (native)

struct NativeSearchSheet: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var session = ScheduleNative.session
    @State private var query = ""
    @State private var results: SearchResults?
    @State private var searching = false
    @State private var failure: KitError?
    @State private var answer: NativeAsk?
    @State private var asking = false
    @State private var askNote = ""
    #if os(iOS)
    @StateObject private var voice = NativeAskVoice()
    #endif
    /// Set by a host that is not a sheet (the Mac shows this screen in its detail column): how to leave it.
    var close: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismissSheet
    private func dismiss() { if let close { close() } else { dismissSheet() } }

    var body: some View {
        NavigationStack {
            Group {
                if let answer {
                    NativeAskCard(answer: answer, onAsk: { ask($0) }, onOpen: { dismiss(); model.search(for: answer.heard) }, onWeb: { dismiss(); model.openWebSearch() })
                } else if asking {
                    KitSkeletonList(rows: 2)
                } else if !SearchLogic.isSearchable(query) {
                    KitEmptyView(symbol: "magnifyingglass", title: "ابحث في المقررات والأساتذة والقاعات والمواعيد",
                                 message: "اكتب حرفين على الأقل.")
                } else if let failure, results == nil {
                    KitErrorView(error: failure) { Task { await run(query) } }
                } else if let results {
                    if results.isEmpty && !searching {
                        KitEmptyView(symbol: "questionmark.circle", title: "لا نتائج لـ «\(query)»", message: "جرّب كلمة أقصر أو اسماً آخر.")
                    } else { list(results) }
                } else {
                    KitSkeletonList(rows: 3)
                }
            }
            .navigationTitle("بحث شامل")
            .navigationBarTitleDisplayModeInline()
            .kitSearchable(text: $query, always: true, prompt: "ابحث أو اسأل…")
            .onSubmit(of: .search) { ask(query) }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } }
                #if os(iOS)
                ToolbarItem(placement: .primaryAction) {
                    Button { toggleVoice() } label: { Image(systemName: voice.listening ? "stop.circle.fill" : "mic.circle.fill").foregroundStyle(voice.listening ? KitTheme.danger : KitTheme.accent) }
                        .accessibilityLabel(voice.listening ? "أوقف الاستماع" : "اسأل بصوتك")
                }
                #endif
                ToolbarItem(placement: .primaryAction) {
                    Button { dismiss(); model.openWebSearch() } label: { Image(systemName: "safari") }
                        .accessibilityLabel("افتح البحث في الويب (الأسئلة بالعربية والمفضلة)")
                }
            }
            .kitBackdrop()
        }
        .task(id: query) {
            if let a = answer, a.heard != query { answer = nil }
            guard SearchLogic.isSearchable(query) else { results = nil; failure = nil; return }
            try? await Task.sleep(nanoseconds: 300_000_000)   // wait for the typing to pause
            guard !Task.isCancelled else { return }
            await run(query)
        }
    }

    /// السؤال: النصُّ وحده يُرسل؛ لا صوتَ يُحفظ ولا يُرفع.
    private func ask(_ text: String) {
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2 else { return }
        query = q; asking = true; askNote = ""
        Task {
            defer { asking = false }
            do {
                let a = try await ScheduleNative.service.ask(q)
                if a.kind == "unknown", a.suggestions.isEmpty { answer = nil } else { answer = a; KitHaptics.select() }
            } catch { answer = nil }
        }
    }

    #if os(iOS)
    private func toggleVoice() {
        if voice.listening { voice.stop(); return }
        answer = nil; query = ""
        voice.start { text, final in
            query = text
            if final, !text.isEmpty { ask(text) }
        }
    }
    #endif

    private func run(_ q: String) async {
        searching = true; defer { searching = false }
        do { let r = try await ScheduleNative.service.search(q); if q == query { results = r; failure = nil } }
        catch let e as KitError where e != .cancelled { if q == query { failure = e } }
        catch {}
    }

    private func list(_ r: SearchResults) -> some View {
        List {
            group("المواعيد", "calendar", r.schedules)
            group("المقررات", "books.vertical", r.courses)
            group("الأساتذة", "person.2", r.instructors)
            group("القاعات", "building.2", r.rooms)
        }
        .scrollContentBackground(.hidden)
    }

    @ViewBuilder
    private func group(_ title: String, _ symbol: String, _ hits: [SearchHit]) -> some View {
        if !hits.isEmpty {
            Section {
                ForEach(hits) { hit in
                    Button { open(hit) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: symbol).foregroundStyle(KitTheme.accent).frame(width: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(hit.title).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary).multilineTextAlignment(.leading)
                                if let s = hit.subtitle, !s.isEmpty { Text(s).font(.caption).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.leading) }
                                if let m = hit.meta, !m.isEmpty { Text(m).font(.caption2).foregroundStyle(KitTheme.textSecondary) }
                            }
                            Spacer(minLength: 0)
                        }
                    }
                    .listRowBackground(KitTheme.surface)
                }
            } header: { Text(title) }
        }
    }

    /// A hit opens the web timetable with that text already in its quick search (or the web search, for roles without one).
    private func open(_ hit: SearchHit) {
        KitHaptics.select()
        let destination = SearchLogic.destination(kind: hit.kind)
        let target = model.resolve(destination)
        dismiss()
        if target.tab != nil || target.menu != nil {
            model.prepareWeb(WebHandoff.timetableSearch(hit.title))
            model.open(destination)
        } else { model.search(for: hit.title) }
    }
}


// MARK: - «ابحث أو اسأل» (native): النموذج والبطاقة والميكروفون

/// جوابُ POST /api/ask كما يرسله الخادم. كل حقلٍ متسامحٌ: غيابه لا يُسقط البطاقة.
struct NativeAsk: Decodable, Equatable {
    struct Hero: Decodable, Equatable { var value = "", unit = "", label = "", tone = "plain" }
    struct Room: Decodable, Equatable, Hashable { var building = "", hall = "" }
    struct Bar: Decodable, Equatable { var label = "", display = ""; var value = 0.0 }
    struct Gauge: Decodable, Equatable { var value = 0.0, max = 100.0; var label = "", tone = "plain" }
    struct Lecture: Decodable, Equatable { var name = "", section = "", instructor = "", start = "", end = "", room = "", hall = ""; var days: [String] = [] }
    struct Choice: Decodable, Equatable { var label = "", ask = "" }
    struct Suggestion: Decodable, Equatable { var text = "", icon = "sparkles" }
    var kind = "unknown", heard = "", understood = "", icon = "sparkles", sentence = ""
    var hero: Hero?, gauge: Gauge?
    var rooms: [Room] = [], bars: [Bar] = [], lectures: [Lecture] = [], choices: [Choice] = [], suggestions: [Suggestion] = []
    var hasMove = false

    private enum CodingKeys: String, CodingKey { case kind, heard, understood, icon, sentence, hero, gauge, rooms, bars, lectures, choices, suggestions, move }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        kind = c.lenientString(.kind) ?? "unknown"; heard = c.lenientString(.heard) ?? ""; understood = c.lenientString(.understood) ?? ""
        icon = c.lenientString(.icon) ?? "sparkles"; sentence = c.lenientString(.sentence) ?? ""
        hero = try? c.decodeIfPresent(Hero.self, forKey: .hero); gauge = try? c.decodeIfPresent(Gauge.self, forKey: .gauge)
        rooms = (try? c.decodeIfPresent([Room].self, forKey: .rooms)) ?? []
        bars = (try? c.decodeIfPresent([Bar].self, forKey: .bars)) ?? []
        lectures = (try? c.decodeIfPresent([Lecture].self, forKey: .lectures)) ?? []
        choices = (try? c.decodeIfPresent([Choice].self, forKey: .choices)) ?? []
        suggestions = (try? c.decodeIfPresent([Suggestion].self, forKey: .suggestions)) ?? []
        hasMove = c.contains(.move) && ((try? c.decodeNil(forKey: .move)) == false)
    }
}

extension ScheduleService {
    func ask(_ q: String) async throws -> NativeAsk { try await api.send("POST", "/api/ask", json: ["q": q]) }
}

private func askSymbol(_ icon: String) -> String {
    switch icon {
    case "door": return "door.left.hand.open"
    case "users": return "person.2.fill"
    case "bars": return "chart.bar.fill"
    case "alert": return "exclamationmark.triangle.fill"
    case "clock": return "clock.fill"
    case "book": return "book.fill"
    case "gauge": return "gauge.with.dots.needle.67percent"
    case "calendar": return "calendar"
    case "swap": return "arrow.left.arrow.right"
    case "moon": return "moon.stars.fill"
    case "question": return "questionmark.circle.fill"
    default: return "sparkles"
    }
}

private func askTone(_ tone: String) -> Color {
    switch tone { case "good": return KitTheme.success; case "warn": return KitTheme.warning; case "bad": return KitTheme.danger; default: return KitTheme.accent }
}

/// الجوابُ يُرسم: رمزٌ، ورقمٌ كبير، وجملةٌ واحدة، ثم الشكلُ الذي يناسب السؤال.
struct NativeAskCard: View {
    let answer: NativeAsk
    var onAsk: (String) -> Void
    var onOpen: () -> Void
    var onWeb: () -> Void

    var body: some View {
        let tone = askTone(answer.hero?.tone ?? answer.gauge?.tone ?? "plain")
        ScrollView {
            VStack(alignment: .leading, spacing: KitTheme.Space.l) {
                HStack(alignment: .center, spacing: KitTheme.Space.m) {
                    Image(systemName: askSymbol(answer.icon)).font(.title2).foregroundStyle(tone)
                        .frame(width: 52, height: 52).background(tone.opacity(0.14), in: RoundedRectangle(cornerRadius: 16))
                    VStack(alignment: .leading, spacing: 2) {
                        if !answer.understood.isEmpty { Text(answer.understood).font(.caption.weight(.semibold)).foregroundStyle(KitTheme.textSecondary) }
                        Text(answer.sentence).font(.headline).foregroundStyle(KitTheme.textPrimary).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                    if let g = answer.gauge { ring(g) }
                    else if let h = answer.hero, !h.value.isEmpty {
                        VStack(spacing: 0) {
                            Text(h.value).font(.system(size: 40, weight: .bold, design: .rounded)).foregroundStyle(tone).minimumScaleFactor(0.6).lineLimit(1)
                            if !h.unit.isEmpty { Text(h.unit).font(.caption.weight(.semibold)).foregroundStyle(KitTheme.textSecondary) }
                        }
                    }
                }
                if !answer.rooms.isEmpty { rooms }
                if !answer.bars.isEmpty { bars(tone) }
                ForEach(Array(answer.lectures.prefix(12).enumerated()), id: \.offset) { _, l in lecture(l, tone) }
                if !answer.choices.isEmpty {
                    VStack(spacing: 8) { ForEach(answer.choices, id: \.ask) { c in
                        Button { onAsk(c.ask) } label: { HStack { Image(systemName: "book.fill"); Text(c.label).fontWeight(.semibold); Spacer(); Image(systemName: "chevron.left") }
                            .padding(12).background(KitTheme.surface, in: RoundedRectangle(cornerRadius: 14)) }.buttonStyle(.plain)
                    } }
                }
                if answer.hasMove {
                    Button(action: onWeb) { Label("أكمل النقل من الشاشة (معاينةٌ ثم تأكيد)", systemImage: "arrow.left.arrow.right") }.buttonStyle(.borderedProminent)
                } else if answer.kind != "unknown", answer.kind != "choose" {
                    Button(action: onOpen) { Label("افتح الشاشة", systemImage: "arrow.left") }.buttonStyle(.borderedProminent).tint(KitTheme.accent)
                }
                if !answer.suggestions.isEmpty {
                    VStack(alignment: .leading, spacing: 8) { ForEach(answer.suggestions, id: \.text) { s in
                        Button { onAsk(s.text) } label: { Label(s.text, systemImage: askSymbol(s.icon)).font(.subheadline) }.buttonStyle(.bordered)
                    } }
                }
            }
            .padding(KitTheme.Space.l)
        }
        .accessibilityElement(children: .contain)
    }

    private func ring(_ g: NativeAsk.Gauge) -> some View {
        let ratio = g.max > 0 ? min(1, max(0, g.value / g.max)) : 0
        let tone = askTone(g.tone)
        return ZStack {
            Circle().stroke(tone.opacity(0.18), lineWidth: 9)
            Circle().trim(from: 0, to: ratio).stroke(tone, style: StrokeStyle(lineWidth: 9, lineCap: .round)).rotationEffect(.degrees(-90))
            VStack(spacing: 0) { Text("\(Int((ratio * 100).rounded()))%").font(.title3.weight(.bold)).foregroundStyle(tone); Text(g.label).font(.caption2).foregroundStyle(KitTheme.textSecondary) }
        }.frame(width: 84, height: 84)
    }

    private var rooms: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 78), spacing: 8)], spacing: 8) {
            ForEach(Array(answer.rooms.prefix(18)), id: \.self) { r in
                VStack(spacing: 1) { Image(systemName: "door.left.hand.open").font(.caption).foregroundStyle(KitTheme.accent)
                    Text(r.building).font(.subheadline.weight(.bold)); Text(r.hall).font(.caption).foregroundStyle(KitTheme.textSecondary) }
                    .frame(maxWidth: .infinity).padding(.vertical, 8).background(KitTheme.surface, in: RoundedRectangle(cornerRadius: 12))
            }
        }
    }

    private func bars(_ tone: Color) -> some View {
        VStack(spacing: 12) {
            ForEach(Array(answer.bars.enumerated()), id: \.offset) { i, b in
                HStack(spacing: 10) {
                    Text("\(i + 1)").font(.caption.weight(.bold)).frame(width: 26, height: 26).background(i == 0 ? KitTheme.warning.opacity(0.2) : KitTheme.surfaceRaised, in: Circle())
                    VStack(alignment: .leading, spacing: 4) {
                        Text(b.label).font(.subheadline.weight(.semibold)).lineLimit(1)
                        GeometryReader { g in ZStack(alignment: .leading) {
                            Capsule().fill(KitTheme.surfaceRaised); Capsule().fill(i == 0 ? KitTheme.warning : tone).frame(width: g.size.width * CGFloat(min(1, max(0.03, b.value))) )
                        } }.frame(height: 8)
                    }
                    Text(b.display).font(.subheadline.weight(.bold)).monospacedDigit()
                }
            }
        }
    }

    private func lecture(_ l: NativeAsk.Lecture, _ tone: Color) -> some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(spacing: 0) { Text(l.start).font(.subheadline.weight(.bold)).monospacedDigit(); Text(l.end).font(.caption).foregroundStyle(KitTheme.textSecondary).monospacedDigit() }.frame(width: 56)
            VStack(alignment: .leading, spacing: 3) {
                Text(l.section.isEmpty ? l.name : "\(l.name) · شعبة \(l.section)").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                HStack(spacing: 10) {
                    if !l.instructor.isEmpty { Label(l.instructor, systemImage: "person.fill") }
                    if !l.room.isEmpty { Label(l.hall.isEmpty ? l.room : "\(l.room)/\(l.hall)", systemImage: "door.left.hand.open") }
                }.font(.caption).foregroundStyle(KitTheme.textSecondary)
                if !l.days.isEmpty { Text(l.days.joined(separator: " · ")).font(.caption2).foregroundStyle(tone) }
            }
            Spacer(minLength: 0)
        }
        .padding(12).background(KitTheme.surface, in: RoundedRectangle(cornerRadius: 14))
        .overlay(alignment: .leading) { Capsule().fill(tone).frame(width: 3).padding(.vertical, 10) }
    }
}

#if os(iOS)
/// الإملاء داخل التطبيق: SFSpeechRecognizer + AVAudioEngine. الصوتُ يبقى في الذاكرة ويُفرَّغ إلى نصّ، ولا يُكتب في ملفٍّ ولا يُرفع.
@MainActor final class NativeAskVoice: ObservableObject {
    @Published var listening = false
    @Published var problem = ""
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var silence: Timer?
    private lazy var recognizer: SFSpeechRecognizer? = {
        let supported = Set(SFSpeechRecognizer.supportedLocales().map { $0.identifier.replacingOccurrences(of: "_", with: "-") })
        for id in ["ar-KW", "ar-SA", "ar-AE", "ar-EG", "ar"] where supported.contains(id) { return SFSpeechRecognizer(locale: Locale(identifier: id)) }
        return SFSpeechRecognizer(locale: Locale(identifier: "ar-SA"))
    }()

    func start(_ onText: @escaping (String, Bool) -> Void) {
        problem = ""
        SFSpeechRecognizer.requestAuthorization { status in
            Task { @MainActor in
                guard status == .authorized else { self.problem = "اسمح بالتعرّف على الكلام من إعدادات الجهاز."; return }
                AVAudioSession.sharedInstance().requestRecordPermission { granted in
                    Task { @MainActor in
                        guard granted else { self.problem = "اسمح بالميكروفون من إعدادات الجهاز."; return }
                        self.begin(onText)
                    }
                }
            }
        }
    }

    private func begin(_ onText: @escaping (String, Bool) -> Void) {
        guard let recognizer, recognizer.isAvailable else { problem = "التعرّف على الكلام غير متاح الآن."; return }
        stop()
        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.record, mode: .measurement, options: .duckOthers)
            try audio.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
            req.contextualStrings = ["فاضية", "قاعات", "فراغات", "شعبة", "مقدمة", "دكتور", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "باجر"]
            request = req
            let input = engine.inputNode
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { [weak req] buffer, _ in req?.append(buffer) }
            engine.prepare(); try engine.start()
            listening = true
            task = recognizer.recognitionTask(with: req) { [weak self] result, error in
                Task { @MainActor in
                    guard let self else { return }
                    if let result {
                        let text = result.bestTranscription.formattedString
                        onText(text, false)
                        self.rearm { if self.listening { self.stop(); onText(text, true) } }
                        if result.isFinal, self.listening { self.stop(); onText(text, true) }
                    } else if error != nil, self.listening { self.stop() }
                }
            }
        } catch { problem = "تعذّر تشغيل الميكروفون."; stop() }
    }

    /// يُنهي الاستماع حين يسكت القارئ ثانيةً وربعاً.
    private func rearm(_ fire: @escaping () -> Void) {
        silence?.invalidate()
        silence = Timer.scheduledTimer(withTimeInterval: 1.25, repeats: false) { _ in Task { @MainActor in fire() } }
    }

    func stop() {
        silence?.invalidate(); silence = nil
        if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
        listening = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
#endif
