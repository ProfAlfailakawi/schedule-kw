#if canImport(SwiftUI)
import SwiftUI
import XCTest
import ImageIO
import UniformTypeIdentifiers
@testable import MomentsLogic

// الجدول's screenshot gallery (charter 4.7). The kit's catalog is not edited for one app: this file holds the app's own states and
// the same picture frame, and writes PNGs only when LIVE_GALLERY_DIR names a folder (never committed). The cards are drawn by
// the same `JadwalFace.summary` and `JadwalMomentFace` the widget uses. See apple/LiveActivityKit/GALLERY.md and apple/LIVE_ACTIVITY.md.

let jadwalGalleryNow = Date(timeIntervalSince1970: 1_800_000_000)

struct JadwalGalleryEntry {
    var id: String
    var kind: JadwalKind
    var stale = false
    var make: (Bool) -> JadwalMomentState
}

enum JadwalGalleryCatalog {
    private static let now = jadwalGalleryNow
    private static func state(_ en: Bool, _ edit: (inout JadwalMomentState) -> Void) -> JadwalMomentState {
        var s = JadwalMomentState(english: en, event: "g", readAt: now)
        edit(&s)
        return s
    }
    private static func ago(_ days: Double) -> Date { now.addingTimeInterval(-days * 86_400) }

    static let entries: [JadwalGalleryEntry] = [
        JadwalGalleryEntry(id: "deadline-comfortable", kind: .deadline) { en in state(en) { $0.days = 6; $0.hasDays = true } },
        JadwalGalleryEntry(id: "deadline-near", kind: .deadline) { en in state(en) { $0.days = 2; $0.hasDays = true } },
        JadwalGalleryEntry(id: "deadline-tomorrow-plus1", kind: .deadline) { en in state(en) { $0.days = 1; $0.hasDays = true; $0.others = 1 } },
        JadwalGalleryEntry(id: "deadline-today", kind: .deadline) { en in state(en) { $0.days = 0; $0.hasDays = true } },
        JadwalGalleryEntry(id: "deadline-past", kind: .deadline) { en in state(en) { $0.days = -1; $0.hasDays = true } },
        JadwalGalleryEntry(id: "deadline-stale", kind: .deadline, stale: true) { en in state(en) { $0.days = 2; $0.hasDays = true } },
        JadwalGalleryEntry(id: "path-at-head", kind: .path) { en in state(en) { $0.station = 1 } },
        JadwalGalleryEntry(id: "path-at-registrar-plus2", kind: .path) { en in state(en) { $0.station = 2; $0.others = 2 } },
        JadwalGalleryEntry(id: "path-returned", kind: .path) { en in state(en) { $0.station = 0; $0.outcome = "back" } },
        JadwalGalleryEntry(id: "path-approved", kind: .path) { en in state(en) { $0.station = 3; $0.outcome = "done"; $0.isFinal = true } },
        JadwalGalleryEntry(id: "path-stale", kind: .path, stale: true) { en in state(en) { $0.station = 1 } },
        JadwalGalleryEntry(id: "inbox-sign-calm", kind: .inbox) { en in state(en) { $0.variant = "sign"; $0.count = 1; $0.since = now.addingTimeInterval(-3600) } },
        JadwalGalleryEntry(id: "inbox-review-warm", kind: .inbox) { en in state(en) { $0.variant = "review"; $0.count = 4; $0.since = ago(1.5) } },
        JadwalGalleryEntry(id: "inbox-review-hot", kind: .inbox) { en in state(en) { $0.variant = "review"; $0.count = 9; $0.since = ago(4) } },
        JadwalGalleryEntry(id: "inbox-stale", kind: .inbox, stale: true) { en in state(en) { $0.variant = "review"; $0.count = 9; $0.since = ago(4) } },
        JadwalGalleryEntry(id: "extension-warm", kind: .extensionRequests) { en in state(en) { $0.count = 3; $0.since = ago(1.2) } },
        JadwalGalleryEntry(id: "delivery-near", kind: .delivery) { en in state(en) { $0.variant = "act"; $0.count = 7; $0.total = 12; $0.late = 0; $0.days = 2; $0.hasDays = true } },
        JadwalGalleryEntry(id: "delivery-past-late", kind: .delivery) { en in state(en) { $0.variant = "act"; $0.count = 9; $0.total = 12; $0.late = 3; $0.days = -1; $0.hasDays = true } },
        JadwalGalleryEntry(id: "delivery-stale", kind: .delivery, stale: true) { en in state(en) { $0.variant = "follow"; $0.count = 7; $0.total = 12; $0.days = 2; $0.hasDays = true } },
    ]

    static func summary(_ e: JadwalGalleryEntry, english: Bool) -> LivePatternSummary {
        JadwalFace.summary(e.make(english), kind: e.kind, now: now, stale: e.stale)
    }

    /// The bare card of one state on one surface. Lock Screen, expanded and stand carry the row of actions the widget carries.
    @MainActor
    static func card(_ e: JadwalGalleryEntry, surface: LiveSurface, english: Bool) -> AnyView {
        let s = summary(e, english: english)
        let theme = JadwalTheme.theme(e.kind)
        switch surface {
        case .compact:
            return AnyView(HStack(spacing: 0) {
                LiveCompactLeading(summary: s, theme: theme)
                Spacer(minLength: 70)
                LiveCompactTrailing(summary: s, theme: theme)
            }.padding(.horizontal, 14))
        case .minimal:
            return AnyView(LiveMinimal(summary: s, theme: theme))
        case .lockScreen, .expanded, .stand, .alwaysOn:
            return AnyView(JadwalMomentFace(summary: s, kind: e.kind, surface: surface, english: english) { HideChip(english: english) })
        case .small:
            return AnyView(JadwalMomentFace(summary: s, kind: e.kind, surface: surface, english: english))
        }
    }
}

/// What the widget's «أخفِ» button looks like (the real one is a Button(intent:), which only the system draws).
struct HideChip: View {
    let english: Bool
    var body: some View {
        Label(JadwalWords.hide(english), systemImage: "eye.slash").font(.caption2.weight(.bold)).padding(.horizontal, 8).frame(minHeight: 24)
            .foregroundStyle(JadwalPalette.gold).background(.white.opacity(0.12), in: Capsule())
    }
}

enum JadwalGalleryChrome {
    static let accessibilitySizes: [(name: String, size: DynamicTypeSize)] = [("ax1", .accessibility1), ("ax3", .accessibility3)]
    static let accessibilitySurfaces: [LiveSurface] = [.lockScreen, .expanded, .small, .stand]

    @MainActor
    static func framed(_ card: AnyView, surface: LiveSurface, english: Bool, scheme: ColorScheme, typeSize: DynamicTypeSize = .large) -> AnyView {
        let size = surface.designSize
        let height = [.lockScreen, .expanded, .alwaysOn].contains(surface) ? 160 : size.height
        // The Lock Screen's and the stand's ground is the card's own deep green in either appearance (the widget sets it as the tint).
        let ground: Color = surface == .small ? Color(white: 0.09)
            : (surface == .lockScreen || surface == .stand ? JadwalPalette.deep : (surface.forcesDark ? .black : Color(white: 0.13)))
        return AnyView(card.frame(width: size.width, height: height).background(ground)
            .liveCardLanguage(english: english)
            .environment(\.colorScheme, surface.forcesDark ? .dark : scheme)
            .environment(\.dynamicTypeSize, typeSize))
    }
}

enum JadwalGalleryRenderer {
    @MainActor
    static func png(_ view: some View, scale: CGFloat = 2) -> Data? {
        let renderer = ImageRenderer(content: view)
        renderer.scale = scale
        guard let image = renderer.cgImage else { return nil }
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, image, nil)
        return CGImageDestinationFinalize(dest) ? data as Data : nil
    }

    /// `<state>/<surface>-<light|dark>-<ar|en>.png` (+ `-ax1|ax3`), and `index.html`. Returns the PNG count.
    @MainActor
    static func writeAll(to dir: URL) throws -> Int {
        let fm = FileManager.default
        var count = 0
        var html = "<!doctype html><meta charset=utf-8><title>Jadwal Live Activity gallery</title><style>body{font:13px system-ui;margin:16px;background:#888}h2{margin:24px 0 4px}table{border-collapse:collapse}td,th{padding:4px;vertical-align:top}img{display:block;max-width:420px}</style><h1>Jadwal Live Activity gallery</h1>"
        for entry in JadwalGalleryCatalog.entries {
            let folder = dir.appendingPathComponent(entry.id)
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
            html += "<h2>\(entry.id)</h2><table><tr><th>surface</th><th>light ar</th><th>light en</th><th>dark ar</th><th>dark en</th></tr>"
            for surface in LiveSurface.allCases {
                html += "<tr><th>\(surface.rawValue)</th>"
                for scheme in [ColorScheme.light, .dark] {
                    for english in [false, true] {
                        let name = "\(surface.rawValue)-\(scheme == .dark ? "dark" : "light")-\(english ? "en" : "ar").png"
                        let view = JadwalGalleryChrome.framed(JadwalGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: scheme)
                        guard let data = png(view) else { throw CocoaError(.fileWriteUnknown) }
                        try data.write(to: folder.appendingPathComponent(name))
                        html += "<td><img src=\"\(entry.id)/\(name)\"></td>"
                        count += 1
                    }
                }
                html += "</tr>"
            }
            for (name, size) in JadwalGalleryChrome.accessibilitySizes {
                for surface in JadwalGalleryChrome.accessibilitySurfaces {
                    html += "<tr><th>\(surface.rawValue) \(name)</th>"
                    for english in [false, true] {
                        let file = "\(surface.rawValue)-light-\(english ? "en" : "ar")-\(name).png"
                        let view = JadwalGalleryChrome.framed(JadwalGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: .light, typeSize: size)
                        guard let data = png(view) else { throw CocoaError(.fileWriteUnknown) }
                        try data.write(to: folder.appendingPathComponent(file))
                        html += "<td><img src=\"\(entry.id)/\(file)\"></td>"
                        count += 1
                    }
                    html += "</tr>"
                }
            }
            html += "</table>"
        }
        try html.write(to: dir.appendingPathComponent("index.html"), atomically: true, encoding: .utf8)
        return count
    }
}

final class JadwalLiveGalleryTests: XCTestCase {
    @MainActor
    func testWriteTheJadwalGallery() throws {
        guard let path = ProcessInfo.processInfo.environment["LIVE_GALLERY_DIR"], !path.isEmpty else {
            throw XCTSkip("Set LIVE_GALLERY_DIR to a scratch folder to write the gallery.")
        }
        let n = try JadwalGalleryRenderer.writeAll(to: URL(fileURLWithPath: path, isDirectory: true))
        let perEntry = LiveSurface.allCases.count * 4 + JadwalGalleryChrome.accessibilitySizes.count * JadwalGalleryChrome.accessibilitySurfaces.count * 2
        XCTAssertEqual(n, JadwalGalleryCatalog.entries.count * perEntry)
    }

    /// Every state renders on every surface in both languages, each picture a real PNG that is not blank, and the two languages differ.
    @MainActor
    func testEveryStateRendersOnEverySurfaceInBothLanguages() throws {
        XCTAssertEqual(Set(JadwalGalleryCatalog.entries.map(\.id)).count, JadwalGalleryCatalog.entries.count)
        for entry in JadwalGalleryCatalog.entries {
            for surface in LiveSurface.allCases {
                var seen: [Bool: Data] = [:]
                for english in [false, true] {
                    let view = JadwalGalleryChrome.framed(JadwalGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: .light)
                    let data = try XCTUnwrap(JadwalGalleryRenderer.png(view, scale: 1), "\(entry.id) \(surface) \(english)")
                    XCTAssertEqual(Array(data.prefix(4)), [0x89, 0x50, 0x4E, 0x47])
                    XCTAssertGreaterThan(Self.distinctColours(data), 2, "blank: \(entry.id) \(surface) english=\(english)")
                    seen[english] = data
                }
                if surface == .lockScreen { XCTAssertNotEqual(seen[true], seen[false], "\(entry.id): Arabic and English look the same") }
            }
        }
    }

    /// The catalog covers every kind, and no state reads 0:00 or carries a name, amount or address.
    func testCatalogCoversEveryKindAndShowsNothingPrivate() {
        XCTAssertEqual(Set(JadwalGalleryCatalog.entries.map(\.kind)), Set(JadwalKind.allCases))
        for entry in JadwalGalleryCatalog.entries {
            for english in [false, true] {
                let summary = JadwalGalleryCatalog.summary(entry, english: english)
                XCTAssertFalse(JadwalFace.hasClock(summary), entry.id)
                if entry.stale { XCTAssertTrue(summary.isOld, entry.id) }
                let words = [summary.hero, summary.title ?? "", summary.footnote ?? "", summary.chip ?? ""].joined(separator: " | ")
                for secret in ["KD", "د.ك", "KWD", "@"] { XCTAssertFalse(words.contains(secret), "\(entry.id): \(secret)") }
            }
        }
    }

    private static func distinctColours(_ png: Data) -> Int {
        guard let src = CGImageSourceCreateWithData(png as CFData, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil),
              let bytes = img.dataProvider?.data as Data? else { return 0 }
        var seen = Set<UInt32>()
        let step = max(4, (bytes.count / 4000) * 4)
        var i = 0
        while i + 3 < bytes.count {
            seen.insert(UInt32(bytes[i]) << 16 | UInt32(bytes[i + 1]) << 8 | UInt32(bytes[i + 2]))
            i += step
            if seen.count > 8 { break }
        }
        return seen.count
    }
}
#endif
