// CSP guard for the Playwright smoke (T-SEC01-02 part 3; AC-38; used by T-QUAL01-04): every J-01…J-05 screen is
// rendered under the ENFORCED Content-Security-Policy of src/security/headers.ts, and the smoke fails on any reported
// violation. Typed structurally (a subset of Playwright's Page), so this file needs no Playwright dependency until
// T-QUAL01-04 adds it. Usage in a spec:
//   const csp = await installCspGuard(page);  …navigate and act…;  await csp.assertNone();

export type CspViolation = { source: "event" | "console"; directive: string; blocked: string; url: string; sample?: string };

/** The part of Playwright's Page the guard uses. */
export interface GuardedPage {
  addInitScript(script: string): Promise<unknown>;
  on(event: "console", listener: (msg: { type(): string; text(): string }) => void): unknown;
  evaluate<R>(fn: () => R): Promise<R>;
  url(): string;
}

const INIT = `(() => {
  const list = (window.__cspViolations = window.__cspViolations || []);
  document.addEventListener("securitypolicyviolation", (e) => {
    list.push({ source: "event", directive: e.effectiveDirective || e.violatedDirective, blocked: String(e.blockedURI || ""),
                url: String(e.documentURI || location.href), sample: String(e.sample || "") });
  }, true);
})();`;

export async function installCspGuard(page: GuardedPage) {
  const fromConsole: CspViolation[] = [];
  await page.addInitScript(INIT);
  page.on("console", (msg) => {
    const t = msg.text();
    if (/Content[- ]Security[- ]Policy/i.test(t)) fromConsole.push({ source: "console", directive: /directive[:\s]+"?([a-z-]+)/i.exec(t)?.[1] ?? "?", blocked: t, url: page.url() });
  });
  const violations = async (): Promise<CspViolation[]> => {
    const inPage = await page.evaluate(() => ((window as unknown as { __cspViolations?: CspViolation[] }).__cspViolations ?? []).slice());
    return [...inPage, ...fromConsole];
  };
  return {
    violations,
    /** Throws listing every violation seen so far (call after each screen, or once at the end of a journey). */
    assertNone: async () => {
      const v = await violations();
      if (v.length) throw new Error(`CSP violations (${v.length}):\n` + v.map((x) => `  [${x.directive}] ${x.blocked} on ${x.url}${x.sample ? ` — ${x.sample}` : ""}`).join("\n"));
    },
  };
}
