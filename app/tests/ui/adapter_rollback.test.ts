// REC-AUDIT-005 db-source-adapters-1#0 (REQ-ADP-06, keep rollback available): the Roll back control read the newest migration row
// of any step, while the server rolls back from the newest applied or rolled-back row (adapterMigration.ts, rollback_adapter_migration).
// A dry-run recorded after an apply hid the control although the rollback was still allowed. The control now reads the same row.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { AdapterSettings, type AdaptersView } from "@/app/projects/[projectId]/AdapterSettings";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const row = (step: string, from: string, to: string, at: string) => ({ id: `${step}-${at}`, adapter: "speckit", step, from_version: from, to_version: to, report_sha256: "a".repeat(64), report: {}, by: "approver", at });
const view = (migrations: AdaptersView["migrations"]): AdaptersView => ({ is_approver: true, history: [], migrations,
  adapters: [{ adapter: "speckit", enabled: true, generation: 2, declared: {}, probe: null, adapter_version: "0.2.0" }],
  shipped: [{ name: "speckit", adapterVersion: "0.1.0", pins: { toolkit: "t1" } }, { name: "speckit", adapterVersion: "0.2.0", pins: { toolkit: "t2" } }] });
const html = (migrations: AdaptersView["migrations"]) => renderToStaticMarkup(createElement(AdapterSettings, { projectId: "p", view: view(migrations) }));

describe("Roll back stays offered while the server would roll back (db-source-adapters-1#0)", () => {
  it("an apply followed by a newer dry-run still offers the rollback, to the applied row's from-version", () => {
    // newest first, as project_adapters lists them
    const h = html([row("dry_run", "0.2.0", "0.1.0", "3"), row("applied", "0.1.0", "0.2.0", "2"), row("dry_run", "0.1.0", "0.2.0", "1")]);
    expect(h).toContain(">Roll back to 0.1.0</button>");
    expect(h).toContain("Last migration step: dry_run 0.2.0 → 0.1.0");   // the last step line still shows the newest row
  });
  it("a newest rolled-back row offers no rollback, whatever dry-run follows", () => {
    expect(html([row("dry_run", "0.2.0", "0.1.0", "4"), row("rolled_back", "0.2.0", "0.1.0", "3"), row("applied", "0.1.0", "0.2.0", "2")])).not.toContain("Roll back to");
  });
});
