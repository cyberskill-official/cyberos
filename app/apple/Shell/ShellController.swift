// The one web view and everything the shell does around it (T-APPS01-01 sign-in start, T-APPS01-02; spec section 20; ADR-011).
// One WKWebView on the default website data store; no user script, no script message handler, no reading of page content, no
// change of the user agent. Decisions come from ShellRules.swift; this file only carries them out.
import AuthenticationServices
import SwiftUI
import WebKit
#if os(macOS)
import AppKit
#else
import UIKit
#endif

@MainActor
final class ShellController: NSObject, ObservableObject {
    enum Screen: Equatable { case address, web, unreachable }

    @Published private(set) var screen: Screen
    @Published private(set) var origin: URL?
    @Published var addressRefusal: AddressRefusal?
    @Published private(set) var checking = false
    /// The sign-in hand-over in flight (its verifier lives only here, in memory).
    private var handOver: HandOver?
    private var authSession: ASWebAuthenticationSession?
    /// The https origins the installation's last page answer declared (connect-src), for attachments (DEC-300).
    private var declared: Set<String> = []
    /// The sign-out in flight (ShellRules.swift, SignOut). It changes only through `signOutEvent`. Tests read it.
    private(set) var signOut: SignOut = .idle
    private let defaults: UserDefaults
    let webView: WKWebView

    init(defaults: UserDefaults = .standard, dataStore: WKWebsiteDataStore? = nil) {
        self.defaults = defaults
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = dataStore ?? .default()
        self.webView = WKWebView(frame: .zero, configuration: configuration)
        let stored = defaults.string(forKey: Shell.originKey).flatMap { try? Address.origin(from: $0) }
        self.origin = stored
        self.screen = stored == nil ? .address : .web
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-ShellUITestReset") { defaults.removeObject(forKey: Shell.originKey); origin = nil; screen = .address }
        #endif
    }

    // MARK: start, foreground, background

    /// At every start: caches go; with no session for the stored origin, local and session storage go too (ADR-011 point 5).
    func started() async {
        removeDownloads()
        guard let origin else { await clear(.startWithoutSession); return }
        await clear(await sessionIsThere(origin) ? .startOrBackground : .startWithoutSession)
        webView.load(URLRequest(url: origin))
    }

    private func sessionIsThere(_ origin: URL) async -> Bool {
        let cookies = await webView.configuration.websiteDataStore.httpCookieStore.allCookies()
        return Clearing.hasSession(cookieNames: cookies.map { ($0.name, $0.domain) }, origin: origin)
    }

    /// Leaving the foreground: caches and stored pages only, so unsaved draft text in session storage survives (REQ-J02-04).
    func leftForeground() async { await clear(.startOrBackground) }

    func clear(_ moment: ClearMoment) async {
        let store = webView.configuration.websiteDataStore
        let types = Clearing.types(at: moment, all: WKWebsiteDataStore.allWebsiteDataTypes())
        await store.removeData(ofTypes: types, modifiedSince: .distantPast)
    }

    // MARK: address (REQ-APP-02)

    func submit(address text: String) async {
        addressRefusal = nil
        let candidate: URL
        do { candidate = try Address.origin(from: text) } catch { addressRefusal = error as? AddressRefusal ?? .notAnAddress; return }
        checking = true
        defer { checking = false }
        do { try await Address.probe(candidate) } catch { addressRefusal = error as? AddressRefusal ?? .unreachable; return }
        defaults.set(Address.originString(candidate), forKey: Shell.originKey)
        origin = candidate
        screen = .web
        await clear(.startWithoutSession)
        webView.load(URLRequest(url: candidate))
    }

    /// "Sign out and forget this address": the installation's own sign-out when it can be reached, then every website data type
    /// and the address are removed (REQ-APP-02 address change, REQ-APP-05).
    func signOutAndForget() {
        guard let origin else { return }
        var request = URLRequest(url: origin.appendingPathComponent("auth/signout"))
        request.httpMethod = "POST"
        signOutEvent(.forgetStarted)
        screen = .web
        webView.load(request)
    }

    func forget() async {
        signOut = .idle
        webView.stopLoading()
        removeDownloads()
        await clear(.signOut)
        defaults.removeObject(forKey: Shell.originKey)
        origin = nil; declared = []
        webView.loadHTMLString("", baseURL: nil)
        screen = .address
    }

    func retry() {
        guard let origin else { screen = .address; return }
        screen = .web
        webView.load(URLRequest(url: origin))
    }

    /// The load after the clear of a sign-out. A reload is no second sign-out.
    private func loadAgain() { if let origin, SignedOutAddress.loadsAgain(webView.url, origin: origin) { webView.reload() } else { retry() } }

    // MARK: sign-in hand-over (REQ-APP-03; ADR-011 point 4)

    func startSignIn() {
        guard let origin, authSession == nil else { return }
        let h = HandOver()
        handOver = h
        let session = ASWebAuthenticationSession(url: h.startURL(origin: origin), callbackURLScheme: Shell.callbackScheme) { [weak self] url, _ in
            Task { @MainActor in self?.finishSignIn(callback: url) }
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false   // the system browser's own session, as REQ-APP-03 says
        authSession = session
        if !session.start() { authSession = nil; handOver = nil }
    }

    private func finishSignIn(callback: URL?) {
        defer { authSession = nil; handOver = nil }
        guard let origin, let h = handOver, let callback, let code = HandOver.code(fromCallback: callback) else { return }
        exchange(code: code, of: h, origin: origin)
    }

    /// A new session starts with this load. Internal so that a test can start it with a code of its own.
    func exchange(code: String, of h: HandOver, origin: URL) {
        signOutEvent(.signInReturned)
        webView.load(h.exchangeRequest(origin: origin, code: code))
    }

    private func openInSystemBrowser(_ url: URL) {
        #if os(macOS)
        NSWorkspace.shared.open(url)
        #else
        UIApplication.shared.open(url)
        #endif
    }

    private static let unreachableCodes: Set<Int> = [NSURLErrorNotConnectedToInternet, NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost,
        NSURLErrorTimedOut, NSURLErrorNetworkConnectionLost, NSURLErrorDNSLookupFailed, NSURLErrorSecureConnectionFailed,
        NSURLErrorServerCertificateUntrusted, NSURLErrorServerCertificateHasBadDate, NSURLErrorServerCertificateHasUnknownRoot,
        NSURLErrorInternationalRoamingOff, NSURLErrorDataNotAllowed]
}

// MARK: - Navigation policy (REQ-APP-04; ADR-011 point 3)

extension ShellController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, let origin else { return .cancel }
        let decision = Navigation.decide(url: url, mainFrame: action.targetFrame?.isMainFrame ?? true, newWindow: action.targetFrame == nil,
                                         origin: origin, declared: declared)
        switch decision {
        case .allow, .allowIfDownload:
            if url.path == "/auth/signout", action.request.httpMethod == "POST", Address.originString(url) == Address.originString(origin) { signOutEvent(.pagePosted) }
            // The page goes to the address by script. A link, a reload and a step back have another type and are no sign-out.
            if action.navigationType == .other, action.targetFrame?.isMainFrame == true, SignedOutAddress.isOne(url, origin: origin), await !sessionIsThere(origin) { signOutEvent(.pageSignedOut) }
            return action.shouldPerformDownload ? .download : .allow
        case .startSignIn: startSignIn(); return .cancel
        case .systemBrowser: openInSystemBrowser(url); return .cancel
        case .cancel: return .cancel
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard let url = response.response.url, let origin else { return .cancel }
        let own = Address.originString(url) == Address.originString(origin)
        if own, response.isForMainFrame, url.path == "/auth/signout" { signOutEvent(.serverAnswered) }   // an answer that is not a redirect
        if own, response.isForMainFrame, let http = response.response as? HTTPURLResponse,
           let csp = http.value(forHTTPHeaderField: "Content-Security-Policy") {
            declared = DeclaredOrigins.from(contentSecurityPolicy: csp)
        }
        if Navigation.isDownload(response: response.response, canShowMIMEType: response.canShowMIMEType) { return .download }
        guard response.isForMainFrame, !own else { return .allow }
        // a declared origin that is not a download goes to the system browser; a blob: or data: page is not shown at all
        if ["https", "http"].contains(url.scheme?.lowercased() ?? "") { openInSystemBrowser(url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    /// The installation answered the sign-out post with a redirect (the 303 to the start page): the session ended on the server.
    func webView(_ webView: WKWebView, didReceiveServerRedirectForProvisionalNavigation navigation: WKNavigation!) { signOutEvent(.serverAnswered) }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        switch signOutEvent(.loadFinished) {
        case .clearAndReload: Task { await clear(.signOut); loadAgain() }
        case .forget: Task { await forget() }
        case .none, .clearAndShowUnreachable: break
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { Task { await failed(error) } }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { Task { await failed(error) } }

    /// The one writer of `signOut` (DEC-248 clause 3); only `forget` also sets it, back to idle. The next state comes from
    /// SignOut.on. Tests call it to give the controller an event.
    @discardableResult
    func signOutEvent(_ event: SignOut.Event) -> SignOut.Effect {
        let (next, effect) = signOut.on(event)
        signOut = next
        return effect
    }

    /// A load failed. Internal so that a test can give it an error.
    func failed(_ error: Error) async {
        let e = error as NSError
        // A cancelled load is not a failure. Another load replaced it, for example the sign-out post. If the shell forgets here, it
        // stops the sign-out post before the installation ends the session.
        if e.domain == NSURLErrorDomain, e.code == NSURLErrorCancelled { return }
        switch signOutEvent(.loadFailed) {
        case .forget: await forget(); return   // The shell forgets the address also when it cannot reach the installation.
        case .clearAndShowUnreachable:
            // The installation answered the sign-out post, so the session ended there. The next load failed. The shell removes every
            // website data type now, so the person does not need to sign out again (REC-AUDIT-006 R2-H1).
            await clear(.signOut); screen = .unreachable; return
        // The sign-out post got no answer, so the session did not end. The shell removes nothing. The state is idle again. Thus the
        // next load that finishes does not remove every website data type (REC-AUDIT-006 L-7).
        case .none, .clearAndReload: break
        }
        if e.domain == NSURLErrorDomain, Self.unreachableCodes.contains(e.code) { screen = .unreachable }   // REQ-APP-06
    }
}

// MARK: - New windows, file inputs (REQ-APP-04, REQ-APP-05)

extension ShellController: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["https", "http"].contains(url.scheme?.lowercased() ?? "") { openInSystemBrowser(url) }
        return nil   // a new window is never a web view of the shell
    }

    #if os(macOS)
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        return await panel.begin() == .OK ? panel.urls : nil
    }
    #endif
}

// MARK: - Downloads to the system's save dialog (REQ-APP-05)

extension ShellController: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        #if os(macOS)
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        return await panel.begin() == .OK ? panel.url : nil
        #else
        // iOS has no save panel for a stream: the file lands in a temporary folder, then the system's export picker saves it
        // where the person chooses, and the temporary copy is removed (downloadDidFinish).
        let folder = ShellController.downloads.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(suggestedFilename)
        pendingExports[ObjectIdentifier(download)] = file
        return file
        #endif
    }

    #if os(iOS)
    func downloadDidFinish(_ download: WKDownload) {
        guard let file = pendingExports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        guard let presenter = topViewController() else { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()); return }
        exporting[ObjectIdentifier(picker)] = file
        presenter.present(picker, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let file = pendingExports.removeValue(forKey: ObjectIdentifier(download)) { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
    }
    #endif
}

#if os(iOS)
private var pendingExports: [ObjectIdentifier: URL] = [:]
private var exporting: [ObjectIdentifier: URL] = [:]

extension ShellController: UIDocumentPickerDelegate {
    nonisolated func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { Task { @MainActor in self.removeExport(controller) } }
    nonisolated func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { Task { @MainActor in self.removeExport(controller) } }

    private func removeExport(_ controller: UIDocumentPickerViewController) {
        if let file = exporting.removeValue(forKey: ObjectIdentifier(controller)) { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
    }

    fileprivate func topViewController() -> UIViewController? {
        var top = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
#endif

// MARK: - Downloads' temporary folder (REQ-APP-05)

extension ShellController {
    /// The one folder a download passes through on iOS before the export picker saves it; removed at every start and at
    /// "Sign out and forget", so a file whose picker never finished (no presenter, the application ended) does not remain.
    nonisolated static var downloads: URL { FileManager.default.temporaryDirectory.appendingPathComponent("downloads", isDirectory: true) }
    func removeDownloads() { try? FileManager.default.removeItem(at: Self.downloads) }
}

// MARK: - Where the system's web authentication session is shown

extension ShellController: ASWebAuthenticationPresentationContextProviding {
    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            #if os(macOS)
            return webView.window ?? NSApplication.shared.keyWindow ?? NSWindow()
            #else
            return webView.window ?? ASPresentationAnchor()
            #endif
        }
    }
}
