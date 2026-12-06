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

    // REC-AUDIT-006 L-7: the page posts /auth/signout and the load fails. The shell shows the unreachable screen and clears the
    // sign-out flag, so the next load that finishes does not remove every website data type. A cancelled load (the sign-out post
    // replaces the page in flight) keeps the flag.
    func testAFailedSignOutLoadClearsTheSignOutFlag() async throws {
        let c = ShellController(defaults: suite, dataStore: .nonPersistent())
        c.pageSignOutStarted()
        c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorCancelled))
        XCTAssertTrue(c.signingOut, "a replaced load is not a failure")
        c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotConnectToHost))
        XCTAssertFalse(c.signingOut, "the next finished load would clear every website data type")
        XCTAssertEqual(c.screen, .unreachable)
        XCTAssertEqual(c.origin?.absoluteString, origin, "a page sign-out keeps the address")
        c.pageSignOutStarted()
        c.failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorBadServerResponse))
        XCTAssertFalse(c.signingOut, "any failure that is not a cancel ends the sign-out")
    }
}
