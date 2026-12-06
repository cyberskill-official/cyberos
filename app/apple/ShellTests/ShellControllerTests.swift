// T-APPS01-02 deciding evidence, controller part (AC-76: "leaving the foreground clears caches and keeps unsaved draft text; after
// sign-out every website data type is empty; the shell stores only the address"; ADR-011 point 7 "the data-clearing calls"). The real
// ShellController runs on a non-persistent WebKit store and its own preferences suite: a page of the installation's origin stores
// local and session storage (written by the test, not by the shell); the foreground path keeps it, "Sign out and forget" leaves no
// website data, no preference and no downloads folder.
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
}
