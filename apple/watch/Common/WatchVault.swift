import Foundation
import Security

// MARK: - Where the watch keeps the newest snapshot
//
// One generic-password keychain item in an access group that the watch app and its widget extension both
// list in their entitlements (`keychain-access-groups`). That is how the complications read what the app
// received, without an App Group. `$(AppIdentifierPrefix)` groups are covered by the team's own prefix,
// which every automatic provisioning profile already carries: nothing has to be registered.
// The item stays on this watch (…ThisDeviceOnly) and is readable after the first unlock, so a complication
// can refresh while the watch is locked. The app writes; the widget extension only reads.

enum WatchVault {
    private static let service = "watch.snapshot"
    private static let account = "today"

    /// From Info.plist (`WatchKeychainGroup`, `$(AppIdentifierPrefix)` expanded at build time). Nil in unsigned builds.
    static var accessGroup: String? {
        guard let g = Bundle.main.object(forInfoDictionaryKey: "WatchKeychainGroup") as? String,
              !g.isEmpty, !g.contains("$(") else { return nil }
        return g
    }

    private static func query() -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: account]
        if let g = accessGroup { q[kSecAttrAccessGroup as String] = g }
        return q
    }

    static func read() -> WatchSnapshot? {
        var q = query()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return WatchSnapshot.decoded(data)
    }

    /// Replaces the kept snapshot. Returns false when the keychain refused it.
    @discardableResult
    static func write(_ snapshot: WatchSnapshot) -> Bool {
        guard let data = snapshot.encoded() else { return false }
        let update: [String: Any] = [kSecValueData as String: data]
        var status = SecItemUpdate(query() as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var add = query()
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            status = SecItemAdd(add as CFDictionary, nil)
        }
        return status == errSecSuccess
    }
}
