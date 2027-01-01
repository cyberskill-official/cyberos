// The shell's rules, free of any view (T-APPS01-02; spec section 20 REQ-APP-02 to REQ-APP-05; ADR-011 points 2 to 5).
// Everything here is decided from values, so ShellTests checks it without a window, a web view or a network.
import CryptoKit
import Foundation

enum Shell {
    /// The callback scheme of the sign-in hand-over; the server redirects to it only (ADR-011 point 4).
    static let callbackScheme = "cyberos-sdd"
    /// The one value the shell stores (REQ-APP-05): the installation's origin, in the application's preferences.
    static let originKey = "installationOrigin"
}

// MARK: - Address (REQ-APP-02; ADR-011 point 2)

enum AddressRefusal: Error, Equatable {
    case notAnAddress, notHTTPS, userInformation, notAnInstallation, unreachable

    /// The sentence saying why, shown under the address field.
    var sentence: String {
        switch self {
        case .notAnAddress: return "That is not a web address. Enter the address of your SDD installation, for example https://sdd.example.org."
        case .notHTTPS: return "Only an https address is accepted, so that nothing travels unencrypted."
        case .userInformation: return "An address with a user name or password in it is not accepted. Enter the address without them."
        case .notAnInstallation: return "That address does not answer as an SDD installation."
        case .unreachable: return "The installation cannot be reached. Check the address and your connection, then try again."
        }
    }
}

enum Address {
    /// The entered text reduced to an origin: https, a host, no user information; scheme, host and port only.
    static func origin(from text: String) throws -> URL {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let parts = URLComponents(string: trimmed), let scheme = parts.scheme?.lowercased() else {
            throw AddressRefusal.notAnAddress
        }
        guard scheme == "https" else { throw AddressRefusal.notHTTPS }
        // the authority (between "//" and the next "/", "?" or "#") holds no "@", so not even an empty user name passes
        let afterScheme = trimmed.range(of: "//").map { trimmed[$0.upperBound...] } ?? Substring(trimmed)
        let authority = afterScheme.prefix { !"/?#".contains($0) }
        guard parts.user == nil, parts.password == nil, !authority.contains("@") else { throw AddressRefusal.userInformation }
        guard let host = parts.host?.lowercased(), !host.isEmpty else { throw AddressRefusal.notAnAddress }
        var out = URLComponents()
        out.scheme = "https"; out.host = host; out.port = parts.port == 443 ? nil : parts.port
        guard let url = out.url else { throw AddressRefusal.notAnAddress }
        return url
    }

    /// `scheme://host[:port]` of a URL, the form origins are compared in.
    static func originString(_ url: URL) -> String? {
        guard let scheme = url.scheme?.lowercased(), let host = url.host?.lowercased() else { return nil }
        let defaultPort = scheme == "https" ? 443 : scheme == "http" ? 80 : nil
        if let port = url.port, port != defaultPort { return "\(scheme)://\(host):\(port)" }
        return "\(scheme)://\(host)"
    }

    /// Does this answer of `<origin>/api/v1/health` have the probe's shape? `{status: ok|fail, checks: {app: ok, ...}, at: <time>}`,
    /// 200 or 503, JSON, answered by the origin asked (not a redirect elsewhere).
    static func isHealthProbe(data: Data, response: URLResponse, origin: URL) -> Bool {
        guard let http = response as? HTTPURLResponse, [200, 503].contains(http.statusCode),
              let answered = http.url, originString(answered) == originString(origin),
              (http.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased().hasPrefix("application/json"),
              let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let status = body["status"] as? String, ["ok", "fail"].contains(status),
              let checks = body["checks"] as? [String: Any], checks["app"] as? String == "ok",
              checks.values.allSatisfy({ ["ok", "fail"].contains($0 as? String ?? "") }),
              body["at"] is String else { return false }
        return true
    }

    /// The probe of REQ-APP-02: refused unless the address answers as an SDD installation.
    static func probe(_ origin: URL, session: URLSession = URLSession(configuration: .ephemeral)) async throws {
        var request = URLRequest(url: origin.appendingPathComponent("api/v1/health"), cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 15)
        request.httpShouldHandleCookies = false
        let data: Data, response: URLResponse
        do { (data, response) = try await session.data(for: request) } catch { throw AddressRefusal.unreachable }
        guard isHealthProbe(data: data, response: response, origin: origin) else { throw AddressRefusal.notAnInstallation }
    }
}

// MARK: - Declared origins (REQ-APP-04; ADR-011 point 3; DEC-300)

enum DeclaredOrigins {
    /// The https origins in the `connect-src` of a Content-Security-Policy header ('self' and other keywords left out).
    static func from(contentSecurityPolicy csp: String) -> Set<String> {
        guard let directive = csp.split(separator: ";").map({ $0.trimmingCharacters(in: .whitespaces) })
            .first(where: { $0.lowercased().hasPrefix("connect-src ") }) else { return [] }
        return Set(directive.split(separator: " ").dropFirst().compactMap { token -> String? in
            guard let url = URL(string: String(token)), url.scheme?.lowercased() == "https", url.host != nil else { return nil }
            return Address.originString(url)
        })
    }
}

// MARK: - Navigation (REQ-APP-04; ADR-011 point 3)

enum NavigationDecision: Equatable {
    /// Load in the web view.
    case allow
    /// Load only to see the response: kept as a download if it is one, otherwise sent to the system browser.
    case allowIfDownload
    /// Not loaded: opened in the system browser.
    case systemBrowser
    /// Not loaded: starts the sign-in hand-over (ADR-011 point 4).
    case startSignIn
    /// Not loaded, nothing opened (a scheme the shell does not hand on).
    case cancel
}

enum Navigation {
    /// The decision for a navigation action. Subresources and fetches are not navigations: the page's own policy holds them.
    static func decide(url: URL, mainFrame: Bool, newWindow: Bool, origin: URL, declared: Set<String>) -> NavigationDecision {
        guard let target = Address.originString(url) else {
            // about:blank is the empty page; a blob: or data: main-frame load is only ever kept as a download (the GUI's zip and export
            // downloads); everything else without an origin is not loaded (ADR-011 point 3)
            if newWindow { return .cancel }
            if !mainFrame { return .allow }
            switch url.scheme?.lowercased() {
            case "about": return url.absoluteString == "about:blank" ? .allow : .cancel
            case "blob", "data": return .allowIfDownload
            default: return .cancel
            }
        }
        guard ["https", "http"].contains(url.scheme?.lowercased() ?? "") else { return .cancel }
        let own = target == Address.originString(origin)
        if newWindow { return .systemBrowser }
        if !mainFrame { return .allow }
        if own { return url.path == "/auth/signin" ? .startSignIn : .allow }
        if declared.contains(target) { return .allowIfDownload }
        return .systemBrowser
    }

    /// Is this response a download rather than a page? An attachment disposition, or a type the web view cannot show.
    static func isDownload(response: URLResponse, canShowMIMEType: Bool) -> Bool {
        if let http = response as? HTTPURLResponse,
           (http.value(forHTTPHeaderField: "Content-Disposition") ?? "").lowercased().hasPrefix("attachment") { return true }
        return !canShowMIMEType
    }
}

// MARK: - Sign-in hand-over (REQ-APP-03; ADR-011 point 4)

struct HandOver: Equatable {
    /// 32 random bytes, base64url; only this shell holds it.
    let verifier: String

    init(verifier: String) { self.verifier = verifier }
    init() {
        var bytes = [UInt8](repeating: 0, count: 32)
        var generator = SystemRandomNumberGenerator()
        for i in bytes.indices { bytes[i] = generator.next() }
        self.verifier = Data(bytes).base64URL
    }

    /// base64url of the SHA-256 of the verifier, sent to the start.
    var challenge: String { Data(SHA256.hash(data: Data(verifier.utf8))).base64URL }

    func startURL(origin: URL) -> URL {
        var parts = URLComponents(url: origin.appendingPathComponent("auth/shell/start"), resolvingAgainstBaseURL: false)!
        parts.queryItems = [URLQueryItem(name: "challenge", value: challenge)]
        return parts.url!
    }

    /// The code from `cyberos-sdd://signed-in?code=…`, else nil.
    static func code(fromCallback url: URL) -> String? {
        guard url.scheme == Shell.callbackScheme, url.host == "signed-in",
              let code = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value,
              code.count == 43, code.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }) else { return nil }
        return code
    }

    /// The exchange the web view loads: a form POST of the code and the verifier to `<origin>/auth/shell/exchange`.
    func exchangeRequest(origin: URL, code: String) -> URLRequest {
        var request = URLRequest(url: origin.appendingPathComponent("auth/shell/exchange"))
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        // the installation's own origin: without it WebKit sends `Origin: null`, which the server lets through only with
        // `Sec-Fetch-Site: none` (crossSite in app/src/domain/shellHandover.ts)
        request.setValue(Address.originString(origin), forHTTPHeaderField: "Origin")
        request.httpBody = Data("code=\(code)&verifier=\(verifier)".utf8)   // both base64url: nothing to escape
        return request
    }
}

extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

// MARK: - What is cleared, and when (REQ-APP-05; ADR-011 point 5)

enum ClearMoment: Equatable {
    /// Every start and every time the application leaves the foreground: caches and stored pages only.
    case startOrBackground
    /// A start with no session: also local and session storage (no unsaved draft can be waiting for a save).
    case startWithoutSession
    /// A completed sign-out, an address change, "Sign out and forget this address": every website data type, cookies included.
    case signOut
}

enum Clearing {
    /// The disk, memory and fetch caches. ADR-011 point 5 also names offline web application caches: WebKit no longer has that
    /// type (WKWebsiteDataStore.allWebsiteDataTypes() of the iOS 27.2 and macOS 27.2 SDKs does not list it), so there is nothing to remove.
    static let caches: Set<String> = ["WKWebsiteDataTypeDiskCache", "WKWebsiteDataTypeMemoryCache", "WKWebsiteDataTypeFetchCache"]
    static let storage: Set<String> = ["WKWebsiteDataTypeLocalStorage", "WKWebsiteDataTypeSessionStorage"]

    /// The website data types removed at a moment; `.signOut` means all of them (the store's own list, `all`).
    static func types(at moment: ClearMoment, all: Set<String>) -> Set<String> {
        switch moment {
        case .startOrBackground: return caches
        case .startWithoutSession: return caches.union(storage)
        case .signOut: return all
        }
    }

    /// Does the cookie store hold a session for the origin's host? The installation's session cookie is `sb-<ref>-auth-token`.
    static func hasSession(cookieNames: [(name: String, domain: String)], origin: URL) -> Bool {
        guard let host = origin.host?.lowercased() else { return false }
        return cookieNames.contains { c in
            let d = c.domain.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "."))
            return (d == host || host.hasSuffix("." + d)) && c.name.hasPrefix("sb-") && c.name.contains("-auth-token")
        }
    }
}

// MARK: - Sign-out of the web view (REQ-APP-05; AC-APP-03; AC-76; REC-AUDIT-006 R2-H1, R2-L6)

/// The addresses where the sign-out control of the page goes after the answer (signOutAddress in app/src/ui/signOutText.ts). The control
/// sends the sign-out by request, so the web view gives no navigation for the request itself. Only these three addresses are a signal.
/// The home address alone is none, because a session that ends leads there too.
enum SignedOutAddress {
    static let values: Set<String> = ["done", "device", "unconfirmed"]
    static func isOne(_ url: URL, origin: URL) -> Bool {
        guard Address.originString(url) == Address.originString(origin), url.path == "/",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems, items.count == 1 else { return false }
        return items[0].name == "signout" && values.contains(items[0].value ?? "")
    }
    /// After the clear: does the shell load the page that shows again? Its address holds the result that the person reads. Else it loads
    /// the home address: a reload of an answer to the sign-out post, which has the address of the post, would send the post again.
    static func loadsAgain(_ shown: URL?, origin: URL) -> Bool {
        guard let shown, Address.originString(shown) == Address.originString(origin) else { return false }
        return shown.path != "/auth/signout"
    }
}

/// The one state of a sign-out in the web view, declared once (DEC-248 clause 1). The controller keeps one value and changes it
/// only through `on(_:)`; it then carries out the effect.
enum SignOut: Equatable {
    /// No sign-out is in flight.
    case idle
    /// The page posted /auth/signout to its own origin. The installation did not answer yet, so the session can still be live.
    case posted
    /// The installation answered (a redirect or a response for /auth/signout, or the page went to a `SignedOutAddress` with no session
    /// cookie). The session ended on this device.
    case answered
    /// "Sign out and forget this address": every website data type and the address go, whether the installation answers or not.
    case forgetting

    enum Event: CaseIterable { case pagePosted, pageSignedOut, signInReturned, forgetStarted, serverAnswered, loadFinished, loadFailed }

    enum Effect: Equatable {
        case none
        /// Remove every website data type, then load the same page again (it shows sign-in and the result of the sign-out).
        case clearAndReload
        /// Remove every website data type, then show the unreachable screen. The session ended on the server, so local data must
        /// not stay, and the person must not need a second sign-out.
        case clearAndShowUnreachable
        /// Remove every website data type and the address.
        case forget
    }

    /// The next state and the effect. `loadFailed` is a failure that is not a cancel: a cancelled load was replaced by another.
    func on(_ event: Event) -> (SignOut, Effect) {
        switch (self, event) {
        case (_, .forgetStarted): return (.forgetting, .none)
        case (.forgetting, .pagePosted), (.forgetting, .serverAnswered): return (.forgetting, .none)
        case (.forgetting, .pageSignedOut), (.forgetting, .signInReturned): return (.forgetting, .none)
        case (_, .pageSignedOut): return (.answered, .none)
        // a new session starts: a load that finishes now must not remove it
        case (_, .signInReturned): return (.idle, .none)
        // The session already ended on the server. A second post does not bring back a live session. So the state stays
        // answered, and a later failed load still removes the data (REC-AUDIT-006 review round 3, M-1).
        case (.answered, .pagePosted): return (.answered, .none)
        case (_, .pagePosted): return (.posted, .none)
        case (.posted, .serverAnswered): return (.answered, .none)
        case (_, .serverAnswered): return (self, .none)
        case (.idle, .loadFinished), (.idle, .loadFailed): return (.idle, .none)
        case (.posted, .loadFinished), (.answered, .loadFinished): return (.idle, .clearAndReload)
        case (.forgetting, .loadFinished), (.forgetting, .loadFailed): return (.idle, .forget)
        case (.answered, .loadFailed): return (.idle, .clearAndShowUnreachable)
        // no answer: the session did not end, so nothing is removed, and a later load does not remove everything either
        case (.posted, .loadFailed): return (.idle, .none)
        }
    }
}
