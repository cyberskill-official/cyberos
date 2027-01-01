// T-APPS01-02 deciding evidence, controller part (AC-76: "leaving the foreground clears caches and keeps unsaved draft text; after
// sign-out every website data type is empty; the shell stores only the address"; ADR-011 point 7 "the data-clearing calls"). The real
// ShellController runs on a non-persistent WebKit store and its own preferences suite: a page of the installation's origin stores
// local and session storage (written by the test, not by the shell); the foreground path keeps it, "Sign out and forget" leaves no
// website data, no preference and no downloads folder.
import Network
import WebKit
import XCTest
@testable import CyberOSSDD

@MainActor
final class ShellControllerTests: XCTestCase {
    private let origin = "https://sdd.example.org"
    private var suite: UserDefaults!
    private var suiteName = ""

    override func setUp() async throws {
        suiteName = "shell-tests-\(UUID().uuidString)"
        suite = UserDefaults(suiteName: suiteName)
        suite.set(origin, forKey: Shell.originKey)
    }
    override func tearDown() async throws { suite.removePersistentDomain(forName: suiteName) }

    private func loaded(_ c: ShellController) async throws {
        c.webView.loadHTMLString("<!doctype html><title>installation</title>", baseURL: URL(string: origin + "/"))
        for _ in 0..<200 where c.webView.isLoading || c.webView.url == nil { try await Task.sleep(nanoseconds: 50_000_000) }
        _ = try await c.webView.evaluateJavaScript("localStorage.setItem('draft', 'unsaved'); sessionStorage.setItem('draft', 'unsaved'); 1")
    }
    private func records(_ store: WKWebsiteDataStore, _ types: Set<String>) async -> [WKWebsiteDataRecord] { await store.dataRecords(ofTypes: types) }

    func testLeavingTheForegroundKeepsStorageAndSignOutLeavesNoWebsiteData() async throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let c = ShellController(defaults: suite, dataStore: store)
        try await loaded(c)
        let storage: Set<String> = [WKWebsiteDataTypeLocalStorage]
        let seeded = await records(store, storage)
        XCTAssertFalse(seeded.isEmpty, "the page stored nothing: the test proves nothing")
        await c.leftForeground()
        let kept = await records(store, storage)
        XCTAssertFalse(kept.isEmpty, "leaving the foreground removed the unsaved draft text")
        let draft = try await c.webView.evaluateJavaScript("sessionStorage.getItem('draft')") as? String
        XCTAssertEqual(draft, "unsaved")
        await c.forget()
        let left = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
        XCTAssertEqual(left.map(\.displayName), [])
    }

    func testTheShellStoresOnlyTheAddressAndForgetRemovesIt() async throws {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        XCTAssertEqual(c.origin?.absoluteString, origin)
        XCTAssertEqual(Set(suite.persistentDomain(forName: suiteName)?.keys ?? [:].keys), [Shell.originKey])
        await c.forget()
        XCTAssertNil(c.origin)
        XCTAssertEqual(c.screen, .address)
        XCTAssertEqual(suite.persistentDomain(forName: suiteName)?.keys.count ?? 0, 0)
    }

    func testTheDownloadsFolderIsRemovedAtStartAndAtForget() async throws {
        suite.removeObject(forKey: Shell.originKey)   // the start without an address: nothing is loaded from the network
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        for path in [c.started, c.forget] as [() async -> Void] {
            let file = ShellController.downloads.appendingPathComponent(UUID().uuidString).appendingPathComponent("attachment.pdf")
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data("x".utf8).write(to: file)
            await path()
            XCTAssertFalse(FileManager.default.fileExists(atPath: ShellController.downloads.path))
        }
    }

    // REC-AUDIT-006 L-7 and R2-H1: the page posts /auth/signout and a load fails. A cancelled load (the sign-out post replaces the
    // page in flight) changes nothing.
    func testACancelledLoadKeepsTheSignOut() async throws {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        c.signOutEvent(.pagePosted)
        await c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorCancelled))
        XCTAssertEqual(c.signOut, .posted, "a replaced load is not a failure")
    }

    // R2-H1: the installation answered the post (the session ended there) and the load after it failed. Every website data type
    // goes at once and the unreachable screen shows, so the person does not need a second sign-out.
    func testAnAnsweredSignOutWhoseNextLoadFailsLeavesNoWebsiteData() async throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let c = ShellController(defaults: suite, dataStore: store)
        try await loaded(c)
        let seeded = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
        XCTAssertFalse(seeded.isEmpty, "the page stored nothing: the test proves nothing")
        c.signOutEvent(.pagePosted)
        c.signOutEvent(.serverAnswered)
        XCTAssertEqual(c.signOut, .answered)
        await c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotConnectToHost))
        let left = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
        XCTAssertEqual(left.map(\.displayName), [])
        XCTAssertEqual(c.screen, .unreachable)
        XCTAssertEqual(c.signOut, .idle)
        XCTAssertEqual(c.origin?.absoluteString, origin, "a page sign-out keeps the address")
    }

    // L-7: no answer to the post, so the session did not end. Nothing is removed, and the state is idle again, so the next load that
    // finishes does not remove every website data type. Any failure that is not a cancel does this.
    func testAnUnansweredSignOutWhoseLoadFailsKeepsWebsiteDataAndEndsTheSignOut() async throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let c = ShellController(defaults: suite, dataStore: store)
        try await loaded(c)
        for code in [NSURLErrorCannotConnectToHost, NSURLErrorBadServerResponse] {
            c.signOutEvent(.pagePosted)
            await c.failed(NSError(domain: NSURLErrorDomain, code: code))
            XCTAssertEqual(c.signOut, .idle, "code \(code)")
            let kept = await records(store, [WKWebsiteDataTypeLocalStorage])
            XCTAssertFalse(kept.isEmpty, "code \(code): the session did not end, so its data stays")
        }
        XCTAssertEqual(c.screen, .unreachable)
    }

    // Review round 3, M-1: a second post after the answer keeps the answered state, so a failed load after it still leaves no data.
    func testASecondPostAfterTheAnswerStillLeavesNoWebsiteDataWhenTheLoadFails() async throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let c = ShellController(defaults: suite, dataStore: store)
        try await loaded(c)
        c.signOutEvent(.pagePosted)
        c.signOutEvent(.serverAnswered)
        c.signOutEvent(.pagePosted)
        XCTAssertEqual(c.signOut, .answered)
        await c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorNetworkConnectionLost))
        let left = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
        XCTAssertEqual(left.map(\.displayName), [])
        XCTAssertEqual(c.screen, .unreachable)
    }

    // Review round 3, L-3: "Sign out and forget" when the installation cannot be reached. The address, the preferences and every
    // website data type go, and the address screen shows.
    func testAFailedSignOutAndForgetForgetsEverything() async throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let c = ShellController(defaults: suite, dataStore: store)
        try await loaded(c)
        c.signOutEvent(.forgetStarted)
        await c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotConnectToHost))
        XCTAssertNil(c.origin)
        XCTAssertEqual(c.screen, .address)
        XCTAssertEqual(c.signOut, .idle)
        XCTAssertEqual(suite.persistentDomain(forName: suiteName)?.keys.count ?? 0, 0)
        let left = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
        XCTAssertEqual(left.map(\.displayName), [])
    }

    // The page sends its sign-out by request and then goes to an address that names the result. The pages of these tests do the same
    // with a button, on a store that reaches no network. So the load of the address fails, and the clear comes at the failure.
    private func page(_ c: ShellController, session: Bool, control: String) async throws {
        let store = c.webView.configuration.websiteDataStore
        store.proxyConfigurations = [ProxyConfiguration(httpCONNECTProxy: .hostPort(host: "127.0.0.1", port: 9))]
        try await loaded(c)
        let cookie = HTTPCookie(properties: [.name: "sb-abcdefghijklmnopqrst-auth-token", .value: "made-up", .domain: "sdd.example.org", .path: "/"])!
        if session { await store.httpCookieStore.setCookie(cookie) }
        _ = try await c.webView.evaluateJavaScript("document.body.innerHTML = `\(control)`; 1")
    }
    private func press(_ c: ShellController) async throws {
        _ = try await c.webView.evaluateJavaScript("document.body.firstElementChild.click(); 1")
        for _ in 0..<100 where c.screen != .unreachable { try await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertEqual(c.screen, .unreachable, "the page went to the address")
    }
    private let removesTheSession = "document.cookie = 'sb-abcdefghijklmnopqrst-auth-token=; path=/; max-age=0';"

    func testASignOutThatThePageSendsByRequestLeavesNoWebsiteData() async throws {
        for value in ["done", "device", "unconfirmed"] {
            let store = WKWebsiteDataStore.nonPersistent()
            let c = ShellController(defaults: suite, dataStore: store)
            try await page(c, session: true, control: "<button onclick=\"\(removesTheSession) location.assign('/?signout=\(value)')\">Sign out</button>")
            try await press(c)
            let left = await records(store, WKWebsiteDataStore.allWebsiteDataTypes())
            XCTAssertEqual(left.map(\.displayName), [], value)
            XCTAssertEqual(c.signOut, .idle)
        }
    }

    func testTheAddressOfASignOutRemovesNothingWithALiveSessionOrFromALinkAndNeitherDoesASessionThatEnds() async throws {
        for (session, control) in [(true, "<button onclick=\"location.assign('/?signout=done')\">script, live session</button>"),
                                   (true, "<a href='/?signout=done'>link, live session</a>"), (false, "<a href='/?signout=done'>link, no session</a>"),
                                   (true, "<button onclick=\"\(removesTheSession) location.assign('/')\">session ends</button>"),
                                   (true, "<button onclick=\"\(removesTheSession) location.assign('/?signin=expired')\">session expires</button>")] {
            let store = WKWebsiteDataStore.nonPersistent()
            let c = ShellController(defaults: suite, dataStore: store)
            try await page(c, session: session, control: control)
            try await press(c)
            let kept = await records(store, [WKWebsiteDataTypeLocalStorage])
            XCTAssertFalse(kept.isEmpty, control)
        }
    }

    private func until(_ what: String, _ condition: () -> Bool) async throws {
        for _ in 0..<100 where !condition() { try await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertTrue(condition(), what)
    }

    /// The page of the sign-out loads here. After the clear the shell loads the same address one time, as a reload, and clears no more.
    func testAfterAFinishedSignOutTheSamePageLoadsAgainOneTime() async throws {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        try await page(c, session: false, control: "")
        let seen = Navigations(c); let address = origin + "/?signout=unconfirmed"
        c.signOutEvent(.pageSignedOut)
        c.webView.loadHTMLString("<!doctype html><title>signed out</title>", baseURL: URL(string: address))
        try await until("the load after the clear") { c.screen == .unreachable }   // the reload reaches no network
        XCTAssertEqual(seen.finished, 1); XCTAssertEqual(c.signOut, .idle)
        let loads = seen.asked.filter { $0.type == .reload || $0.url == origin + "/" }
        XCTAssertEqual(loads.map(\.url), [address]); XCTAssertEqual(loads.map(\.type), [.reload])
    }

    func testTheReturnOfASignInStartsANewSession() {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        c.webView.configuration.websiteDataStore.proxyConfigurations = [ProxyConfiguration(httpCONNECTProxy: .hostPort(host: "127.0.0.1", port: 9))]
        c.signOutEvent(.pageSignedOut)
        c.exchange(code: String(repeating: "c", count: 43), of: HandOver(), origin: URL(string: origin)!)
        XCTAssertEqual(c.signOut, .idle, "the first load of the new session must not remove it")
    }

    func testAFrameInThePageWithTheAddressOfASignOutIsNoSignOut() async throws {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        try await page(c, session: false, control: "<iframe></iframe>")
        let seen = Navigations(c); let address = origin + "/?signout=done"
        _ = try await c.webView.evaluateJavaScript("document.querySelector('iframe').contentWindow.location.assign('\(address)'); 1")
        try await until("the load of the frame") { seen.asked.contains { $0.url == address } }
        XCTAssertEqual(c.signOut, .idle)
    }
}

/// Gives each navigation to the shell, and keeps what the web view asked after the shell decided.
@MainActor
private final class Navigations: NSObject, WKNavigationDelegate {
    private let shell: ShellController
    private(set) var asked: [(url: String, type: WKNavigationType)] = []
    private(set) var finished = 0
    init(_ shell: ShellController) { self.shell = shell; super.init(); shell.webView.navigationDelegate = self }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        let policy = await shell.webView(webView, decidePolicyFor: action)
        asked.append((action.request.url?.absoluteString ?? "", action.navigationType))
        return policy
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { finished += 1; shell.webView(webView, didFinish: navigation) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        shell.webView(webView, didFailProvisionalNavigation: navigation, withError: error)
    }
}
