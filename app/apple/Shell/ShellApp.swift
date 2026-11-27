// The application (T-APPS01-02; spec section 20 REQ-APP-01): the installation's web GUI in one web view. Its only screens of its own
// are the address entry and the "cannot reach the installation" state; the sign-in start opens the system's browser session.
import SwiftUI
import WebKit

@main
struct ShellApp: App {
    @StateObject private var shell = ShellController()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        #if os(macOS)
        // one window: the one web view cannot be shown in two (a WindowGroup would offer File > New Window)
        Window("SDD", id: "main") { root }
        .commands {
            CommandMenu("Installation") {
                Button("Sign out and forget this address") { shell.signOutAndForget() }.disabled(shell.origin == nil)
            }
        }
        #else
        WindowGroup { root }
        #endif
    }

    private var root: some View {
        RootView()
            .environmentObject(shell)
            .task { await shell.started() }
            .onChange(of: phase) { _, now in if now != .active { Task { await shell.leftForeground() } } }
    }
}

struct RootView: View {
    @EnvironmentObject private var shell: ShellController

    var body: some View {
        switch shell.screen {
        case .address: AddressView()
        case .unreachable: UnreachableView()
        case .web:
            #if os(iOS)
            NavigationStack {
                WebViewHost(webView: shell.webView).ignoresSafeArea(edges: .bottom)
                    .toolbar {
                        ToolbarItem(placement: .topBarTrailing) {
                            Menu { Button("Sign out and forget this address", role: .destructive) { shell.signOutAndForget() } }
                                label: { Image(systemName: "ellipsis.circle").accessibilityLabel("Installation") }
                        }
                    }
                    .navigationBarTitleDisplayMode(.inline)
            }
            #else
            WebViewHost(webView: shell.webView).frame(minWidth: 800, minHeight: 600)
            #endif
        }
    }
}

struct AddressView: View {
    @EnvironmentObject private var shell: ShellController
    @State private var text = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("SDD").font(.largeTitle).bold()
            Text("Enter the address of your organization's SDD installation.")
            TextField("https://sdd.example.org", text: $text)
                .textFieldStyle(.roundedBorder)
                .autocorrectionDisabled()
                #if os(iOS)
                .textInputAutocapitalization(.never).keyboardType(.URL)
                #endif
                .accessibilityIdentifier("address")
                .onSubmit { Task { await shell.submit(address: text) } }
            if let refusal = shell.addressRefusal {
                Text(refusal.sentence).foregroundStyle(.red).accessibilityIdentifier("refusal")
            }
            Button(shell.checking ? "Checking…" : "Continue") { Task { await shell.submit(address: text) } }
                .disabled(shell.checking || text.trimmingCharacters(in: .whitespaces).isEmpty)
                .accessibilityIdentifier("continue")
        }
        .padding(24)
        .frame(maxWidth: 520)
    }
}

struct UnreachableView: View {
    @EnvironmentObject private var shell: ShellController

    var body: some View {
        VStack(spacing: 12) {
            Text("The installation cannot be reached").font(.title2).bold().accessibilityIdentifier("unreachable")
            Text(shell.origin.flatMap(Address.originString) ?? "")
            Text("Check your connection. Nothing is shown here until the installation answers.")
            Button("Try again") { shell.retry() }.accessibilityIdentifier("retry")
            Button("Sign out and forget this address") { shell.signOutAndForget() }
        }
        .padding(24)
    }
}

#if os(macOS)
struct WebViewHost: NSViewRepresentable {
    let webView: WKWebView
    func makeNSView(context: Context) -> WKWebView { webView }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#else
struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#endif
