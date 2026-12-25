// ux01-evidence-nb2 NB-5 (REQ-UI-05 (1)): the toolkit export says "fingerprint" where an adapter wrote "digest", as the settings of the
// adapters do, and the override control names each gate by its plain name.
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { ProjectionsPanel } from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/ProjectionsPanel";
import { AdapterSettings } from "@/app/projects/[projectId]/AdapterSettings";
import { adapterWords, replacedTerms } from "@/ui/terms";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), "utf8");
const R = "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]";

describe("the words of an adapter on the screens", () => {
  const reasons = ["declared 0.0.1 is outside the supported range =1.0 and no matching template digest was declared", "declared template digest differs from the pinned template set"];
  const probe = { compatible: false, reasons, supportedRange: "=1.0", declaredVersion: "0.0.1", adapterVersion: "0.1.0" };
  it("an incompatible toolkit: the revision screen and the project settings give the same words, with no replaced term", () => {
    const words = reasons.map(adapterWords).join("; ");
    expect(words).toContain("no matching template fingerprint was declared"); expect(replacedTerms(words)).toEqual([]);
    const panel = renderToStaticMarkup(createElement(ProjectionsPanel, { revisionId: "r1", status: "approved", view: { adapters: [{ adapter: "speckit", enabled: true, generation: 1, probe }], projections: [] } }));
    expect(panel).toContain(`incompatible — ${words} (supported =1.0)`);
    const settings = renderToStaticMarkup(createElement(AdapterSettings, { projectId: "p1", view: { is_approver: true, history: [], migrations: [], shipped: [],
      adapters: [{ adapter: "speckit", enabled: true, generation: 1, declared: {}, probe, adapter_version: null }] } } as never));
    expect(settings).toContain(`Incompatible — ${words}.`);
  });
  it("a diagnostic of a refused projection goes through the same words", () => {
    expect(adapterWords("projection was made from a different revision digest")).toBe("projection was made from a different revision fingerprint");
    expect(read(`${R}/ProjectionsPanel.tsx`)).toContain("{d.code}: {adapterWords(d.message)}</li>");
  });
});

describe("the override control of a revision", () => {
  it("names each gate by its plain name with the number beside it, also in the detail", () => {
    const small = /<small>(At [^<]*an override stands in for the readiness condition[^<]*)<\/small>/.exec(read(`${R}/RevisionActions.tsx`))?.[1] ?? "";
    expect(small).toContain("At plan approval (Gate 1)"); expect(small).toContain("delivery acceptance (Gate 2)");
    expect(replacedTerms(small)).toEqual([]);
  });
});
