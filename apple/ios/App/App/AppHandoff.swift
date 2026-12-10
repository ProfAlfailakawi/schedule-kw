import UIKit
import WebKit
import AuthenticationServices

/// Receives `webkit.messageHandlers.appHandoff.postMessage({challenge})` from the page,
/// runs the Safari-cookie-sharing ASWebAuthenticationSession and reports the result back
/// to the page as an `app-handoff` CustomEvent. The page itself exchanges the code.
/// Holds the web view weakly and is never referenced by it except through
/// WKUserContentController, so there is no retain cycle with the view controller.
final class AppHandoffHandler: NSObject, WKScriptMessageHandler, ASWebAuthenticationPresentationContextProviding {
    private weak var webView: WKWebView?
    private var session: ASWebAuthenticationSession?

    init(webView: WKWebView) {
        self.webView = webView
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let identity = message.name == AppHandoffLogic.identityHandlerName
        guard message.name == AppHandoffLogic.handlerName || identity,
              message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == "https",
              message.frameInfo.securityOrigin.host == AppHandoffLogic.allowedHost,
              let challenge = AppHandoffLogic.validChallenge(from: message.body),
              let url = AppHandoffLogic.startURL(challenge: challenge, identity: identity) else { return }
        DispatchQueue.main.async { [weak self] in self?.start(url, identity: identity) }
    }

    private func start(_ url: URL, identity: Bool = false) {
        guard session == nil else { return } // one session at a time
        let finish: (URL?, Error?) -> Void = { [weak self] callbackURL, error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.session = nil
                /* Identity results count only from our https callback, never from a custom scheme. */
                if identity, error == nil, !AppHandoffLogic.isIdentityCallback(callbackURL) { self.report(.error("failed")); return }
                self.report(AppHandoffLogic.outcome(callbackURL: callbackURL, error: error))
            }
        }
        let session: ASWebAuthenticationSession
        if identity {
            /* Apple/Google sign-in ends on https://schedule-kw.com/app-handoff/done, which only this app
               (webcredentials in its associated domains) can receive. Below iOS 17.4 the handler is not
               registered, so this branch is unreachable there; the guard keeps it so. */
            guard #available(iOS 17.4, *) else { report(.error("unavailable")); return }
            session = ASWebAuthenticationSession(url: url, callback: .https(host: AppHandoffLogic.allowedHost, path: AppHandoffLogic.identityCallbackPath), completionHandler: finish)
        } else {
            session = ASWebAuthenticationSession(url: url, callbackURLScheme: AppHandoffLogic.callbackScheme, completionHandler: finish)
        }
        session.prefersEphemeralWebBrowserSession = false // share Safari's cookies
        session.presentationContextProvider = self
        self.session = session
        if !session.start() {
            self.session = nil
            report(.error("failed"))
        }
    }

    private func report(_ outcome: AppHandoffLogic.Outcome) {
        webView?.evaluateJavaScript(AppHandoffLogic.script(for: outcome), completionHandler: nil)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return webView?.window ?? ASPresentationAnchor()
    }

    func cancel() {
        session?.cancel()
        session = nil
    }
}
