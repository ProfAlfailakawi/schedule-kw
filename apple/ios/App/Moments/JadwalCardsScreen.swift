import SwiftUI

// MARK: - «بطاقات الموافقات والمواعيد»: which cards (the calm charter's one settings page for this app)
//
// Reached from «المزيد» (and the iPad sidebar), next to the lecture card's own switch, which stays where it is: it is not repeated
// here. The kit's model and strings drive the page, but it is this app's own: the kit's page also draws an alerts section, quiet
// hours and «إشعار عادي عند تعطيل البطاقة», none of which exists for these cards (they make no sound, and the ordinary
// notifications keep their own settings), so those sections are not drawn here. The kit is not edited.

/// Remembers each card switch as the page last saw it, so an edit to one switch cannot undo a «stop» answered meanwhile.
private final class CardSwitchMemory {
    var on: [String: Bool]
    init(_ on: [String: Bool]) { self.on = on }
}

struct JadwalCardsScreen: View {
    let english: Bool
    @ObservedObject private var moments = JadwalMoments.shared

    var body: some View {
        if let audience = moments.audience {
            JadwalCardsPage(english: english, audience: audience)
        } else {
            Text(verbatim: JadwalWords.pick(english, "لا بطاقات لصفتك.", "There are no cards for your role."))
                .foregroundStyle(.secondary).padding()
        }
    }
}

private struct JadwalCardsPage: View {
    @StateObject private var model: LiveControlCenterModel
    private let english: Bool

    init(english: Bool, audience: JadwalAudience) {
        self.english = english
        let book = JadwalCalm.book
        let memory = CardSwitchMemory(Dictionary(uniqueKeysWithValues: JadwalKind.allCases.map { ($0.rawValue, book.settings.cardAllowed(kind: $0.rawValue)) }))
        var strings: LiveControlStrings = english ? .english : .arabic
        strings.title = JadwalCardWords.settingsRowTitle(english: english)
        strings.cardsFooter = JadwalCardWords.cardsFooter(english: english)
        _model = StateObject(wrappedValue: LiveControlCenterModel(
            kinds: audience.kinds.map {
                LiveControlKind(kind: $0.rawValue, title: JadwalCardWords.title($0, english: english, audience: audience),
                                detail: JadwalCardWords.detail($0, english: english, audience: audience), symbol: nil, hasAlert: false)
            },
            settings: book.settings, english: english, strings: strings,
            onChange: { edited in
                // The rules (a «stop» stands unless that card's own switch goes off to on) live in the tested book.
                memory.on = book.saveEdit(edited, seen: memory.on)
                JadwalMoments.shared.settingsChanged()
            }))
    }

    var body: some View {
        let strings = model.strings
        Form {
            Section {
                ForEach(model.kinds) { kind in
                    Toggle(isOn: model.cardBinding(kind.kind)) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: kind.title)
                            if let detail = kind.detail { Text(verbatim: detail).font(.footnote).foregroundStyle(.secondary) }
                        }
                    }
                }
            } header: { Text(verbatim: strings.cardsHeader) } footer: { Text(verbatim: strings.cardsFooter) }
        }
        .navigationTitle(Text(verbatim: strings.title))
        .environment(\.layoutDirection, english ? .leftToRight : .rightToLeft)
        .environment(\.locale, Locale(identifier: english ? "en_US" : "ar_KW@numbers=latn"))
    }
}

/// The row in «المزيد»: opens the page in a sheet, so the tab rail and the Duo layout are not touched.
struct JadwalCardsRow: View {
    @ObservedObject private var moments = JadwalMoments.shared
    @State private var open = false
    var body: some View {
        if LiveSupport.available, moments.audience != nil {
            let en = LiveLecture.shared.english
            Button { open = true } label: {
                HStack(spacing: 12) {
                    IconTile(symbol: "rectangle.stack.badge.person.crop")
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: JadwalCardWords.settingsRowTitle(english: en)).foregroundStyle(.primary)
                        Text(verbatim: JadwalCardWords.settingsRowDetail(english: en)).font(.footnote).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                }
            }
            .task(id: open) { if open { await JadwalMoments.shared.askIfPending() } }
            .sheet(isPresented: $open) {
                NavigationStack {
                    JadwalCardsScreen(english: en)
                        .toolbar { ToolbarItem(placement: .confirmationAction) { Button(JadwalWords.pick(en, "تم", "Done")) { open = false } } }
                }
            }
        }
    }
}
