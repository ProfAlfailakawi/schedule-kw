import Foundation
import AuthenticationServices

/// Pure, UI-free parts of the Safari → app login handoff, kept separate so
/// they can be unit-tested with a plain `swiftc` run (see apple/tests).
enum AppHandoffLogic {
    static let handlerName = "appHandoff"
    /// Apple/Google sign-in and linking in the sheet. Registered only on iOS 17.4+, where the sheet can
    /// finish on an https URL of our own domain (webcredentials), which no other app can claim. The page
    /// shows those buttons only when this handler exists, so older iOS never uses a custom-scheme callback
    /// for this flow.
    static let identityHandlerName = "appIdentityHandoff"
    static let identityCallbackPath = "/app-handoff/done"
    static let startBase = "https://schedule-kw.com/app-handoff/start"
    static let callbackScheme = "schedulekw"
    static let allowedHost = "schedule-kw.com"
    static let challengeLength = 43

    enum Outcome: Equatable {
        case code(String)
        case error(String)
    }

    /// Message body must be `{ challenge: <43 chars of A-Za-z0-9_-> }`; anything else is ignored.
    static func validChallenge(from body: Any) -> String? {
        guard let dict = body as? [String: Any], let value = dict["challenge"] as? String else { return nil }
        return isValidChallenge(value) ? value : nil
    }

    static func isValidChallenge(_ value: String) -> Bool {
        let scalars = Array(value.unicodeScalars)
        guard scalars.count == challengeLength else { return false }
        return scalars.allSatisfy { s in
            (s.value >= 0x41 && s.value <= 0x5A) || (s.value >= 0x61 && s.value <= 0x7A)
                || (s.value >= 0x30 && s.value <= 0x39) || s == "_" || s == "-"
        }
    }

    static func startURL(challenge: String, identity: Bool = false) -> URL? {
        guard isValidChallenge(challenge), var c = URLComponents(string: startBase) else { return nil }
        c.queryItems = [URLQueryItem(name: "challenge", value: challenge)] + (identity ? [URLQueryItem(name: "via", value: "identity")] : [])
        return c.url
    }

    /// The https callback the identity sheet must finish on: our host and exact path, nothing else.
    static func isIdentityCallback(_ url: URL?) -> Bool {
        guard let url, url.scheme == "https", url.host == allowedHost, url.path == identityCallbackPath else { return false }
        return true
    }

    /// The identity sheet's https callback carries its result in the fragment (`/app-handoff/done#code=…`),
    /// so the one-time code never reaches a server or an access log; only the fragment is read there.
    /// The older custom-scheme hand-off keeps its query string.
    static func callbackItems(_ url: URL) -> [URLQueryItem]? {
        if isIdentityCallback(url) {
            guard let fragment = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedFragment, !fragment.isEmpty else { return nil }
            var c = URLComponents()
            c.percentEncodedQuery = fragment
            return c.queryItems
        }
        return URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
    }

    /// error=… wins over code=… if both are present; no usable parameter is a failure.
    static func outcome(callbackURL: URL?, error: Error?) -> Outcome {
        if let error {
            if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
                return .error("cancelled")
            }
            return .error("failed")
        }
        guard let url = callbackURL, let items = callbackItems(url) else {
            return .error("failed")
        }
        if let err = items.first(where: { $0.name == "error" })?.value, !err.isEmpty { return .error(err) }
        if let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty { return .code(code) }
        return .error("failed")
    }

    /// JS for the page. Values are JSON-encoded, never concatenated raw.
    static func script(for outcome: Outcome) -> String {
        let detail: [String: String]
        switch outcome {
        case .code(let c): detail = ["code": c]
        case .error(let e): detail = ["error": e]
        }
        let data = (try? JSONSerialization.data(withJSONObject: detail, options: [.sortedKeys])) ?? Data("{\"error\":\"failed\"}".utf8)
        var json = String(decoding: data, as: UTF8.self)
        json = json.replacingOccurrences(of: "\u{2028}", with: "\\u2028").replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        return "window.dispatchEvent(new CustomEvent('app-handoff',{detail:\(json)}))"
    }
}
