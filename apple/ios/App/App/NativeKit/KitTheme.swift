import SwiftUI
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

// MARK: - Theme: colours, type, radii, spacing, shadows — taken from the app's own identity

extension Color {
    /// "#RRGGBB" (or "RRGGBB").
    init(kitHex hex: String) {
        let (r, g, b) = KitColor.components(hex)
        self.init(.sRGB, red: r, green: g, blue: b, opacity: 1)
    }

    /// Follows light/dark without an asset catalog.
    static func kitDynamic(light: String, dark: String) -> Color {
        #if canImport(UIKit)
        return Color(UIColor { trait in
            let (r, g, b) = KitColor.components(trait.userInterfaceStyle == .dark ? dark : light)
            return UIColor(red: r, green: g, blue: b, alpha: 1)
        })
        #else
        return Color(NSColor(name: nil) { appearance in
            let isDark = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            let (r, g, b) = KitColor.components(isDark ? dark : light)
            return NSColor(srgbRed: r, green: g, blue: b, alpha: 1)
        })
        #endif
    }
}

enum KitColor {
    static func components(_ hex: String) -> (Double, Double, Double) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return (0, 0, 0) }
        return (Double((v >> 16) & 0xFF) / 255, Double((v >> 8) & 0xFF) / 255, Double(v & 0xFF) / 255)
    }
}

/// The person's choice: follow the device, or fixed light / dark.
enum KitThemeMode: String, CaseIterable, Identifiable {
    case auto, light, dark
    var id: String { rawValue }
    var title: String { self == .auto ? "تلقائي" : self == .light ? "نهاري" : "ليلي" }
    var colorScheme: ColorScheme? { self == .light ? .light : self == .dark ? .dark : nil }
    static func from(_ raw: String?) -> KitThemeMode { KitThemeMode(rawValue: raw ?? "") ?? .auto }
}

enum KitTheme {
    // Brand
    static var accent: Color { .kitDynamic(light: KitConfig.current.accentLight, dark: KitConfig.current.accentDark) }
    static var accentSoft: Color { accent.opacity(0.12) }
    /// The brand colour itself in both appearances: for fills that carry white text.
    static var brand: Color { Color(kitHex: KitConfig.current.accentLight) }
    // Surfaces
    static var background: Color { .kitDynamic(light: KitConfig.current.backgroundLight, dark: KitConfig.current.backgroundDark) }
    static var surface: Color { .kitDynamic(light: "#FFFFFF", dark: "#1E201D") }
    static var surfaceRaised: Color { .kitDynamic(light: "#F7F8F5", dark: "#262925") }
    static var separator: Color { .kitDynamic(light: "#E1E4DD", dark: "#33362F") }
    // Text
    static var textPrimary: Color { .kitDynamic(light: "#171C1A", dark: "#ECEFE9") }
    static var textSecondary: Color { .kitDynamic(light: "#5B635E", dark: "#A3ABA5") }
    // Meaning (never decorative)
    static var success: Color { .kitDynamic(light: "#2E7D5B", dark: "#58B88C") }
    static var warning: Color { .kitDynamic(light: "#A66A00", dark: "#E0A53C") }
    static var danger: Color { .kitDynamic(light: "#B3261E", dark: "#F0867F") }
    static var info: Color { .kitDynamic(light: "#2F5F8A", dark: "#7FB0DD") }

    // Metrics
    enum Space { static let xs: CGFloat = 4, s: CGFloat = 8, m: CGFloat = 12, l: CGFloat = 16, xl: CGFloat = 24 }
    enum Radius { static let s: CGFloat = 8, m: CGFloat = 14, l: CGFloat = 20 }

    // Type: system fonts only, so Dynamic Type and Arabic shaping come for free.
    static func title() -> Font { .system(.title2, design: .rounded).weight(.bold) }
    static func headline() -> Font { .system(.headline, design: .rounded) }
    static func number(_ style: Font.TextStyle = .title2) -> Font { .system(style, design: .rounded).weight(.bold).monospacedDigit() }
}

/// The same card everywhere: surface, quiet hairline, soft shadow.
struct KitCard: ViewModifier {
    var padding: CGFloat = KitTheme.Space.l
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(KitTheme.surface, in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous).strokeBorder(KitTheme.separator.opacity(0.7), lineWidth: 0.5))
            .shadow(color: .black.opacity(0.04), radius: 6, y: 2)
    }
}

extension View {
    func kitCard(padding: CGFloat = KitTheme.Space.l) -> some View { modifier(KitCard(padding: padding)) }
    /// The screen's own backdrop, edge to edge.
    func kitBackdrop() -> some View { background(KitTheme.background.ignoresSafeArea()) }
}

/// A small coloured label: status, tone, count.
struct KitChip: View {
    let text: String
    var tint: Color = KitTheme.accent
    var filled = false
    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 9).padding(.vertical, 3)
            .foregroundStyle(filled ? Color.white : tint)
            .background(Capsule().fill(filled ? tint : tint.opacity(0.14)))
            .lineLimit(2)
            .fixedSize(horizontal: false, vertical: true)
    }
}
