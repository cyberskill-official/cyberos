// T-APPS01-02 deciding evidence, unit part (AC-APP-02 address part, AC-76; plan section 6 rows APP-02 and 76; ADR-011 point 7):
// address rules, the health probe's shape, the declared origins, the navigation policy, the verifier and its challenge, the
// callback and the exchange request, and what is cleared when.
import XCTest
@testable import CyberOSSDD

final class AddressTests: XCTestCase {
    func testOnlyHTTPSWithAHostAndNoUserInformationIsKeptReducedToItsOrigin() throws {
        XCTAssertEqual(try Address.origin(from: "https://sdd.example.org"), URL(string: "https://sdd.example.org"))
        XCTAssertEqual(try Address.origin(from: "  HTTPS://SDD.Example.org/projects/x?y=1#z "), URL(string: "https://sdd.example.org"))
        XCTAssertEqual(try Address.origin(from: "https://sdd.example.org:8443/a"), URL(string: "https://sdd.example.org:8443"))
        XCTAssertEqual(try Address.origin(from: "https://sdd.example.org:443"), URL(string: "https://sdd.example.org"))
    }

    func testRefusals() {
        let cases: [(String, AddressRefusal)] = [
            ("http://sdd.example.org", .notHTTPS), ("HTTP://sdd.example.org", .notHTTPS), ("ftp://sdd.example.org", .notHTTPS),
            ("https://user@sdd.example.org", .userInformation), ("https://user:pw@sdd.example.org", .userInformation),
            ("https://:pw@sdd.example.org", .userInformation), ("https://@sdd.example.org", .userInformation),
            ("", .notAnAddress), ("sdd.example.org", .notAnAddress), ("https://", .notAnAddress), ("not a url", .notAnAddress),
        ]
        for (text, refusal) in cases {
            XCTAssertThrowsError(try Address.origin(from: text), text) { XCTAssertEqual($0 as? AddressRefusal, refusal, text) }
        }
        for r in [AddressRefusal.notAnAddress, .notHTTPS, .userInformation, .notAnInstallation, .unreachable] { XCTAssertFalse(r.sentence.isEmpty) }
    }

    private let origin = URL(string: "https://sdd.example.org")!
    private func answer(_ json: String, status: Int = 200, type: String = "application/json", url: String = "https://sdd.example.org/api/v1/health") -> (Data, URLResponse) {
        (Data(json.utf8), HTTPURLResponse(url: URL(string: url)!, statusCode: status, httpVersion: nil, headerFields: ["Content-Type": type])!)
    }

    func testTheProbeShapeIsRequired() {
        let ok = #"{"status":"ok","checks":{"app":"ok","database":"ok","auth":"ok"},"at":"2026-11-27T00:00:00.000Z"}"#
        let failing = #"{"status":"fail","checks":{"app":"ok","database":"fail"},"at":"2026-11-27T00:00:00.000Z"}"#
        var (d, r) = answer(ok); XCTAssertTrue(Address.isHealthProbe(data: d, response: r, origin: origin))
        (d, r) = answer(failing, status: 503); XCTAssertTrue(Address.isHealthProbe(data: d, response: r, origin: origin))   // an installation, just unwell
        (d, r) = answer(ok, type: "application/json; charset=utf-8"); XCTAssertTrue(Address.isHealthProbe(data: d, response: r, origin: origin))
        for (json, status, type, url) in [
            (ok, 404, "application/json", "https://sdd.example.org/api/v1/health"),
            (ok, 200, "text/html", "https://sdd.example.org/api/v1/health"),
            (ok, 200, "application/json", "https://elsewhere.example.org/api/v1/health"),   // redirected away
            (#"{"status":"ok"}"#, 200, "application/json", "https://sdd.example.org/api/v1/health"),
            (#"{"status":"up","checks":{"app":"ok"},"at":"x"}"#, 200, "application/json", "https://sdd.example.org/api/v1/health"),
            (#"{"status":"ok","checks":{"app":"fail"},"at":"x"}"#, 200, "application/json", "https://sdd.example.org/api/v1/health"),
            (#"{"status":"ok","checks":{"app":"ok"}}"#, 200, "application/json", "https://sdd.example.org/api/v1/health"),
            ("<html>", 200, "application/json", "https://sdd.example.org/api/v1/health"),
        ] {
            (d, r) = answer(json, status: status, type: type, url: url)
            XCTAssertFalse(Address.isHealthProbe(data: d, response: r, origin: origin), "\(status) \(type) \(url) \(json)")
        }
    }
}

final class NavigationTests: XCTestCase {
    private let origin = URL(string: "https://sdd.example.org")!
    private let declared: Set<String> = ["https://abcdefghijklmnopqrst.supabase.co"]
    private func decide(_ url: String, mainFrame: Bool = true, newWindow: Bool = false) -> NavigationDecision {
        Navigation.decide(url: URL(string: url)!, mainFrame: mainFrame, newWindow: newWindow, origin: origin, declared: declared)
    }

    func testTheInstallationLoadsInTheWebViewAndSignInStartsTheHandOver() {
        XCTAssertEqual(decide("https://sdd.example.org/"), .allow)
        XCTAssertEqual(decide("https://sdd.example.org/projects/x"), .allow)
        XCTAssertEqual(decide("https://SDD.example.org:443/auth/shell/exchange"), .allow)
        XCTAssertEqual(decide("https://sdd.example.org/auth/signin"), .startSignIn)
    }

    func testADeclaredOriginLoadsOnlyAsADownloadAndAnyOtherHostOpensTheSystemBrowser() {
        XCTAssertEqual(decide("https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/x?token=t"), .allowIfDownload)
        XCTAssertEqual(decide("https://accounts.google.com/o/oauth2/auth"), .systemBrowser)
        XCTAssertEqual(decide("https://www.example.com/"), .systemBrowser)
        XCTAssertEqual(decide("http://sdd.example.org/"), .systemBrowser)   // not the stored origin: another scheme
        XCTAssertEqual(decide("https://sdd.example.org:8443/"), .systemBrowser)
        XCTAssertEqual(decide("https://sdd.example.org/", newWindow: true), .systemBrowser)   // a new window is never a web view
        XCTAssertEqual(decide("https://www.example.com/x.js", mainFrame: false), .allow)   // a frame load: the page's own policy holds it
        XCTAssertEqual(decide("mailto:a@example.org"), .cancel)
        XCTAssertEqual(decide("about:blank"), .allow)
        XCTAssertEqual(decide("about:srcdoc"), .cancel)
        XCTAssertEqual(decide("blob:https://sdd.example.org/0000"), .allowIfDownload)
        XCTAssertEqual(decide("data:text/html,x"), .allowIfDownload)
        XCTAssertEqual(decide("blob:https://sdd.example.org/0000", newWindow: true), .cancel)
        XCTAssertEqual(decide("cyberos-sdd://signed-in?code=x"), .cancel)
    }

    func testDownloads() {
        let attachment = HTTPURLResponse(url: URL(string: "https://x.example/a")!, statusCode: 200, httpVersion: nil, headerFields: ["Content-Disposition": "attachment; filename=\"a.pdf\""])!
        let page = HTTPURLResponse(url: URL(string: "https://x.example/a")!, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": "text/html"])!
        XCTAssertTrue(Navigation.isDownload(response: attachment, canShowMIMEType: true))
        XCTAssertTrue(Navigation.isDownload(response: page, canShowMIMEType: false))
        XCTAssertFalse(Navigation.isDownload(response: page, canShowMIMEType: true))
    }

    func testDeclaredOriginsAreTheHTTPSOriginsOfConnectSrc() {
        let csp = "default-src 'self'; script-src 'self' 'nonce-abc'; connect-src 'self' https://abcdefghijklmnopqrst.supabase.co ws: http://plain.example; frame-ancestors 'none'"
        XCTAssertEqual(DeclaredOrigins.from(contentSecurityPolicy: csp), ["https://abcdefghijklmnopqrst.supabase.co"])
        XCTAssertEqual(DeclaredOrigins.from(contentSecurityPolicy: "default-src 'self'"), [])
    }
}

final class HandOverTests: XCTestCase {
    private let origin = URL(string: "https://sdd.example.org")!

    func testTheChallengeIsTheBase64URLOfTheSHA256OfTheVerifier() {
        // RFC 7636 appendix B
        XCTAssertEqual(HandOver(verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk").challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
    }

    func testAVerifierIs32RandomBytesAndNeverRepeats() {
        let a = HandOver(), b = HandOver()
        XCTAssertEqual(a.verifier.count, 43); XCTAssertNotEqual(a.verifier, b.verifier)
        XCTAssertNil(a.verifier.first { !($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") })
    }

    func testTheStartTheCallbackAndTheExchange() throws {
        let h = HandOver(verifier: "v" + String(repeating: "A", count: 42))
        XCTAssertEqual(h.startURL(origin: origin).absoluteString, "https://sdd.example.org/auth/shell/start?challenge=\(h.challenge)")
        let code = String(repeating: "c", count: 43)
        XCTAssertEqual(HandOver.code(fromCallback: URL(string: "cyberos-sdd://signed-in?code=\(code)")!), code)
        for bad in ["cyberos-sdd://signed-in?code=short", "cyberos-sdd://elsewhere?code=\(code)", "https://signed-in?code=\(code)", "cyberos-sdd://signed-in"] {
            XCTAssertNil(HandOver.code(fromCallback: URL(string: bad)!), bad)
        }
        let request = h.exchangeRequest(origin: origin, code: code)
        XCTAssertEqual(request.url?.absoluteString, "https://sdd.example.org/auth/shell/exchange")
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/x-www-form-urlencoded")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Origin"), "https://sdd.example.org")
        XCTAssertEqual(String(data: request.httpBody!, encoding: .utf8), "code=\(code)&verifier=\(h.verifier)")
    }
}

final class ClearingTests: XCTestCase {
    private let all: Set<String> = ["WKWebsiteDataTypeDiskCache", "WKWebsiteDataTypeMemoryCache", "WKWebsiteDataTypeFetchCache",
        "WKWebsiteDataTypeOfflineWebApplicationCache", "WKWebsiteDataTypeLocalStorage", "WKWebsiteDataTypeSessionStorage",
        "WKWebsiteDataTypeCookies", "WKWebsiteDataTypeIndexedDBDatabases", "WKWebsiteDataTypeServiceWorkerRegistrations"]

    func testLeavingTheForegroundClearsCachesAndKeepsUnsavedDraftText() {
        let t = Clearing.types(at: .startOrBackground, all: all)
        XCTAssertTrue(t.contains("WKWebsiteDataTypeDiskCache")); XCTAssertTrue(t.contains("WKWebsiteDataTypeMemoryCache"))
        XCTAssertTrue(t.contains("WKWebsiteDataTypeFetchCache"))
        XCTAssertFalse(t.contains("WKWebsiteDataTypeSessionStorage")); XCTAssertFalse(t.contains("WKWebsiteDataTypeLocalStorage"))
        XCTAssertFalse(t.contains("WKWebsiteDataTypeCookies"))
    }

    func testAStartWithoutASessionAlsoClearsStorageAndSignOutClearsEverything() {
        let t = Clearing.types(at: .startWithoutSession, all: all)
        XCTAssertTrue(t.isSuperset(of: Clearing.caches.union(Clearing.storage))); XCTAssertFalse(t.contains("WKWebsiteDataTypeCookies"))
        XCTAssertEqual(Clearing.types(at: .signOut, all: all), all)
    }

    func testTheClearedTypesAreRealWebKitTypes() {
        let real = WKWebsiteDataStoreTypes.all
        XCTAssertTrue(Clearing.caches.isSubset(of: real), "\(Clearing.caches.subtracting(real))")
        XCTAssertTrue(Clearing.storage.isSubset(of: real), "\(Clearing.storage.subtracting(real))")
    }

    func testASessionIsTheInstallationsSessionCookieOnItsHost() {
        let origin = URL(string: "https://sdd.example.org")!
        XCTAssertTrue(Clearing.hasSession(cookieNames: [("sb-abcdefghijklmnopqrst-auth-token", "sdd.example.org")], origin: origin))
        XCTAssertTrue(Clearing.hasSession(cookieNames: [("sb-abcdefghijklmnopqrst-auth-token.0", ".sdd.example.org")], origin: origin))
        XCTAssertFalse(Clearing.hasSession(cookieNames: [("cyberos-last-use", "sdd.example.org")], origin: origin))
        XCTAssertFalse(Clearing.hasSession(cookieNames: [("sb-abcdefghijklmnopqrst-auth-token", "other.example.org")], origin: origin))
    }
}

import WebKit
enum WKWebsiteDataStoreTypes { static var all: Set<String> { WKWebsiteDataStore.allWebsiteDataTypes() } }

// REC-AUDIT-006 R2-L6: every transition of the sign-out state (4 states x 7 events).
final class SignOutTests: XCTestCase {
    func testEveryTransition() {
        typealias T = (SignOut, SignOut.Event, SignOut, SignOut.Effect)
        let table: [T] = [
            (.idle, .pageSignedOut, .answered, .none), (.idle, .signInReturned, .idle, .none),
            (.idle, .pagePosted, .posted, .none), (.idle, .forgetStarted, .forgetting, .none), (.idle, .serverAnswered, .idle, .none),
            (.idle, .loadFinished, .idle, .none), (.idle, .loadFailed, .idle, .none),
            (.posted, .pageSignedOut, .answered, .none), (.posted, .signInReturned, .idle, .none),
            (.posted, .pagePosted, .posted, .none), (.posted, .forgetStarted, .forgetting, .none), (.posted, .serverAnswered, .answered, .none),
            (.posted, .loadFinished, .idle, .clearAndReload), (.posted, .loadFailed, .idle, .none),
            (.answered, .pageSignedOut, .answered, .none), (.answered, .signInReturned, .idle, .none),
            (.answered, .pagePosted, .answered, .none), (.answered, .forgetStarted, .forgetting, .none),
            (.answered, .serverAnswered, .answered, .none), (.answered, .loadFinished, .idle, .clearAndReload),
            (.answered, .loadFailed, .idle, .clearAndShowUnreachable),
            (.forgetting, .pageSignedOut, .forgetting, .none), (.forgetting, .signInReturned, .forgetting, .none),
            (.forgetting, .pagePosted, .forgetting, .none), (.forgetting, .forgetStarted, .forgetting, .none),
            (.forgetting, .serverAnswered, .forgetting, .none), (.forgetting, .loadFinished, .idle, .forget),
            (.forgetting, .loadFailed, .idle, .forget),
        ]
        XCTAssertEqual(table.count, 4 * SignOut.Event.allCases.count, "every state and event has one row")
        for (from, event, to, effect) in table {
            let (next, got) = from.on(event)
            XCTAssertEqual(next, to, "\(from) + \(event)")
            XCTAssertEqual(got, effect, "\(from) + \(event)")
        }
    }

    func testTheAddressesOfASignOut() {
        let origin = URL(string: "https://sdd.example.org")!
        func isOne(_ s: String) -> Bool { SignedOutAddress.isOne(URL(string: s)!, origin: origin) }
        for value in ["done", "device", "unconfirmed"] { XCTAssertTrue(isOne("https://sdd.example.org/?signout=\(value)"), value) }
        for other in ["/", "/?signout", "/?signout=", "/?signout=other", "/?signin=expired", "/?signin=ended", "/?signout=done&x=1", "/notes?signout=done", "/#signout=done"] {
            XCTAssertFalse(isOne("https://sdd.example.org\(other)"), other)
        }
        XCTAssertFalse(isOne("https://other.example.org/?signout=done")); XCTAssertFalse(isOne("http://sdd.example.org/?signout=done"))
    }

    func testThePageAfterTheClearOfASignOut() {
        let origin = URL(string: "https://sdd.example.org")!
        for same in ["/?signout=unconfirmed", "/?signout=done", "/"] { XCTAssertTrue(SignedOutAddress.loadsAgain(URL(string: "https://sdd.example.org\(same)"), origin: origin), same) }
        for home in ["https://sdd.example.org/auth/signout", "https://other.example.org/?signout=done", "about:blank"] { XCTAssertFalse(SignedOutAddress.loadsAgain(URL(string: home), origin: origin), home) }
        XCTAssertFalse(SignedOutAddress.loadsAgain(nil, origin: origin))
    }
}
