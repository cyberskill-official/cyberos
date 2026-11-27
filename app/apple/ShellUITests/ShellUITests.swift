// T-APPS01-02 deciding evidence, UI part (AC-APP-02 address part; plan section 6 row APP-02): the address entry refuses an http
// address, an address with user information and an address that does not answer as an SDD installation, each with its sentence,
// and stays on the address entry. SHELL_UITEST_ORIGIN (an https origin of a running local application whose certificate the test
// machine trusts) adds the run against a local application: the address is accepted and the installation's sign-in page shows.
import XCTest

final class ShellUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-ShellUITestReset"]   // DEBUG builds only: start from the address entry
    }

    /// A fresh start on the address entry, the address typed and submitted; the refusal's sentence.
    private func enter(_ address: String) -> String {
        app.launch()
        let field = app.textFields["address"]
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.press(); field.typeText(address)
        app.buttons["continue"].press()
        let refusal = app.staticTexts["refusal"]
        XCTAssertTrue(refusal.waitForExistence(timeout: 30), address)
        return "\(refusal.label) \(refusal.value as? String ?? "")"   // the text is the label on iOS, the value on macOS
    }

    func testHTTPAndUserInformationAreRefusedWithTheirSentence() {
        XCTAssertTrue(enter("http://sdd.example.org").contains("Only an https address"))
        XCTAssertTrue(enter("https://user:pw@sdd.example.org").contains("user name or password"))
        XCTAssertTrue(app.textFields["address"].exists)   // still on the address entry
    }

    func testAnAddressThatCannotBeReachedIsRefused() {
        // nothing listens on this port of this machine: the probe cannot reach it
        XCTAssertTrue(enter("https://127.0.0.1:9").contains("cannot be reached"))
        XCTAssertTrue(app.textFields["address"].exists)
    }

    func testALocalApplicationIsAccepted() throws {
        guard let origin = ProcessInfo.processInfo.environment["SHELL_UITEST_ORIGIN"] else { throw XCTSkip("SHELL_UITEST_ORIGIN not set: no local https application to run against") }
        app.launch()
        let field = app.textFields["address"]
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.press(); field.typeText(origin)
        app.buttons["continue"].press()
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 30))
        XCTAssertTrue(app.webViews.links.matching(NSPredicate(format: "label BEGINSWITH 'Sign in with your'")).firstMatch.waitForExistence(timeout: 30))
    }
}

extension XCUIElement {
    func press() {
        #if os(macOS)
        click()
        #else
        tap()
        #endif
    }
}
