// CSP guard for the Playwright smoke (T-SEC01-02 part 3; AC-38; used by T-QUAL01-04): every J-01…J-05 screen is
// rendered under the ENFORCED Content-Security-Policy of src/security/headers.ts, and the smoke fails on any reported
// violation. This file is the one implementation of the guard: the smoke fixtures (e2e/fixtures.ts) install it on every
// page of a test's browser context, and csp-guard.selftest.spec.ts proves it reports a seeded violation. Typed
// structurally (a subset of Playwright's Page and BrowserContext). Usage in a spec of its own:
//   const csp = await installCspGuard(page);  …navigate and act…;  await csp.assertNone();

export type CspViolation = { source: "event" | "console"; directive: string; blocked: string; url: string; sample?: string };

/** The part of Playwright's Page the guard uses. */
export interface GuardedPage {
  addInitScript(script: string): Promise<unknown>;
  on(event: "console", listener: (msg: { type(): string; text(): string }) => void): unknown;
  evaluate<R>(fn: () => R): Promise<R>;
  url(): string;
}
/** The part of Playwright's BrowserContext the guard uses (the init script then runs in every page of the context). */
export interface GuardedContext {
  addInitScript(script: string): Promise<unknown>;
}

/** Runs before any page script: records every `securitypolicyviolation` event of the document. */
export const CSP_GUARD_INIT = `(() => {
  const list = (window.__cspViolations = window.__cspViolations || []);
  document.addEventListener("securitypolicyviolation", (e) => {
    list.push({ source: "event", directive: e.effectiveDirective || e.violatedDirective, blocked: String(e.blockedURI || ""),
                url: String(e.documentURI || location.href), sample: String(e.sample || "") });
  }, true);
})();`;

/** A console message that reports a CSP violation (Chromium: "Refused to … because it violates … Content Security Policy …"). */
export function isCspConsoleReport(text: string): boolean {
  return /Content[- ]Security[- ]Policy/i.test(text) || /Refused to (load|execute|apply|connect|frame)/i.test(text);
}
export function consoleViolation(text: string, url: string): CspViolation {
  return { source: "console", directive: /directive[:\s]+"?([a-z-]+)/i.exec(text)?.[1] ?? "?", blocked: text, url };
}

/** Violations the init script recorded in this page so far (none when the page is closed or never navigated). */
export async function pageViolations(page: Pick<GuardedPage, "evaluate">): Promise<CspViolation[]> {
  return page.evaluate(() => ((window as unknown as { __cspViolations?: CspViolation[] }).__cspViolations ?? []).slice()).catch(() => []);
}

/** Install the guard for every page of a browser context (the smoke fixtures' path); read with pageViolations(). */
export async function installCspGuardOnContext(context: GuardedContext): Promise<void> {
  await context.addInitScript(CSP_GUARD_INIT);
}

export function formatViolations(v: CspViolation[]): string {
  return `CSP violations (${v.length}):\n` + v.map((x) => `  [${x.directive}] ${x.blocked} on ${x.url}${x.sample ? ` — ${x.sample}` : ""}`).join("\n");
}

export async function installCspGuard(page: GuardedPage) {
  const fromConsole: CspViolation[] = [];
  await page.addInitScript(CSP_GUARD_INIT);
  page.on("console", (msg) => {
    const t = msg.text();
    if (isCspConsoleReport(t)) fromConsole.push(consoleViolation(t, page.url()));
  });
  const violations = async (): Promise<CspViolation[]> => [...await pageViolations(page), ...fromConsole];
  return {
    violations,
    /** Throws listing every violation seen so far (call after each screen, or once at the end of a journey). */
    assertNone: async () => {
      const v = await violations();
      if (v.length) throw new Error(formatViolations(v));
    },
  };
}
