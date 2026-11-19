// Evidence reporter for the Playwright smoke (T-QUAL01-04; plan §3.1a; ADR-007). At the end of a run it writes, next to
// the screenshots in sdd/records/evidence/e2e/<commit>/:
//   SHA256SUMS — one line per screenshot and per accessibility report beside it (T-QUAL01-06, AC-45: <state>.a11y.json, the scan
//                of that screen state with the focus and announcement checks made before it), and per walk-through count and
//                action inventory (T-UX01-02: *.steps.json, *.inventory.txt); `sha256sum -c SHA256SUMS` re-verifies them
//   run.json   — commit, dirty paths, mode, browser, time, every spec with its status and CSP and accessibility annotations, the
//                accessibility totals, SHA-256 of SHA256SUMS
// and appends one row to sdd/records/evidence/e2e/MANIFEST.md. Archived evidence is never edited: a re-run for the same
// commit goes to a new directory (E2E_EVIDENCE_DIR) and a new row.
import type { FullResult, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { E2E } from "./env";

type Row = { spec: string; title: string; status: string; durationMs: number; csp: string | null; a11y: string | null; error: string | null };

export default class EvidenceReporter implements Reporter {
  private rows: Row[] = []; private started = new Date(); private browser = "";

  onBegin(config: { projects: Array<{ use: { browserName?: string } }> }, _suite: Suite) {
    this.browser = config.projects.map((p) => p.use.browserName ?? "chromium").join(",");
    if (E2E.evidence && existsSync(join(E2E.evidenceDir, "run.json"))) {
      throw new Error(`${E2E.evidenceDir} already holds a run: archived evidence is never edited. Set E2E_EVIDENCE_DIR to a new directory or E2E_EVIDENCE=0.`);
    }
  }

  onTestEnd(test: TestCase, result: TestResult) {
    this.rows.push({ spec: relative(join(__dirname, ".."), test.location.file), title: test.title, status: result.status, durationMs: result.duration,
      csp: test.annotations.find((a) => a.type === "csp")?.description ?? null,
      a11y: test.annotations.find((a) => a.type === "a11y")?.description ?? null,
      error: result.error?.message?.split("\n")[0]?.slice(0, 300) ?? null });
  }

  onEnd(result: FullResult) {
    if (!E2E.evidence) return;
    mkdirSync(E2E.evidenceDir, { recursive: true });
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith(".png") || f.endsWith(".a11y.json") || f.endsWith(".steps.json") || f.endsWith(".inventory.txt")) files.push(p); } };
    walk(E2E.evidenceDir);
    const sums = files.map((f) => `${createHash("sha256").update(readFileSync(f)).digest("hex")}  ${relative(E2E.evidenceDir, f)}`).join("\n") + (files.length ? "\n" : "");
    writeFileSync(join(E2E.evidenceDir, "SHA256SUMS"), sums);
    const sumsDigest = createHash("sha256").update(sums).digest("hex");
    const passed = this.rows.filter((r) => r.status === "passed").length;
    const shots = files.filter((f) => f.endsWith(".png")).length;
    // the accessibility reports' totals (AC-45): clean when no state has a problem and every focus and announcement check passed
    type Report = { axe: { violations: unknown[] }; liveRegions: { unannounced: unknown[] }; focus: Array<{ ok: boolean }>; announcements: Array<{ inLiveRegion: boolean }> };
    const reports = files.filter((f) => f.endsWith(".a11y.json")).map((f) => JSON.parse(readFileSync(f, "utf8")) as Report);
    const a11y = { reports: reports.length, violations: reports.reduce((n, x) => n + x.axe.violations.length, 0), unannounced: reports.reduce((n, x) => n + x.liveRegions.unannounced.length, 0),
      focusChecks: reports.reduce((n, x) => n + x.focus.length, 0), focusFailures: reports.reduce((n, x) => n + x.focus.filter((c) => !c.ok).length, 0),
      announcements: reports.reduce((n, x) => n + x.announcements.length, 0), notAnnounced: reports.reduce((n, x) => n + x.announcements.filter((c) => !c.inLiveRegion).length, 0) };
    const run = {
      task: "T-QUAL01-04; accessibility reports T-QUAL01-06", commit: E2E.commit, dirty: E2E.dirty, mode: E2E.mode,
      target: E2E.mode === "local" ? "app production build (next build + next start) against the local Supabase stand-in on PGlite with the real migrations" : `app at ${E2E.baseURL} against the staging branch`,
      browser: this.browser, started: this.started.toISOString(), finished: new Date().toISOString(), status: result.status,
      specs: this.rows, screenshots: shots, a11y, sha256sums_sha256: sumsDigest,
    };
    writeFileSync(join(E2E.evidenceDir, "run.json"), JSON.stringify(run, null, 2) + "\n");
    const manifest = join(E2E.evidenceRoot, "MANIFEST.md");
    if (!existsSync(manifest)) {
      mkdirSync(E2E.evidenceRoot, { recursive: true });
      writeFileSync(manifest, "# Playwright smoke evidence (T-QUAL01-04; plan §3.1a; ADR-007)\n\n" +
        "One row per run, appended by app/e2e/support/evidence-reporter.ts; archived files are never edited. Re-verify a run with\n" +
        "`cd sdd/records/evidence/e2e/<dir> && sha256sum -c SHA256SUMS` and compare the digest of SHA256SUMS with the row.\n\n" +
        "| Finished (UTC) | Commit | Directory | Mode | Dirty | Specs passed | Screenshots | SHA-256 of SHA256SUMS | CSP |\n|---|---|---|---|---|---|---|---|---|\n");
    }
    const csp = [...new Set(this.rows.map((r) => r.csp).filter(Boolean))].join("; ") || "—";
    appendFileSync(manifest, `| ${run.finished.slice(0, 19)} | ${E2E.commit} | ${relative(E2E.evidenceRoot, E2E.evidenceDir)} | ${E2E.mode} | ${E2E.dirty.length ? "yes" : "no"} | ${passed}/${this.rows.length} | ${shots} | ${sumsDigest} | ${csp} |\n`);
    console.log(`evidence: ${shots} screenshots and ${reports.length} accessibility reports in ${relative(process.cwd(), E2E.evidenceDir)} (SHA256SUMS ${sumsDigest.slice(0, 12)}…)`);
  }
}
