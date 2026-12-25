// T-AGT01-04, finding AGT-3 (spec REQ-INB-03, REQ-INB-04; DEC-248 clauses 4 and 5). The server can refuse a grant or a decline because
// the request changed after the page was read: it is stale, the rule names another person, or it is no longer this person's. The
// inbox then reads the page again, so the list shows the request as it is. The hook's own part, that a refusal reads the page again
// only when refreshAfter is true, has its test in owner_handover.test.ts.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
type Options = { refreshAfter?: (r: { status: number }) => boolean } | undefined;
const calls: { url: string; options: Options }[] = [];
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
vi.mock("@/ui/announce", async (orig) => ({ ...(await orig<object>()),
  useAction: () => ({ run: async (c: { url: string }, _ok: unknown, options: Options) => { calls.push({ url: c.url, options }); }, region: null, busy: false }) }));
import { RequestList } from "@/app/inbox/RequestList";
import type { ApprovalRequest } from "@/app/api/v1/requests/_inbox";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const request: ApprovalRequest = { id: "r1", kind: "spending", project_id: null, subject: {}, subject_sha256: "a".repeat(64), package_id: null, delivery_id: null,
  reason: "why", if_granted: "it goes on", if_declined: "it stops", raised_by: "agent1", raised_by_name: "Agent", raised_at: "2026-12-08T10:00:00Z",
  state: "pending", stale_code: null, closed_at: null, granter: "s1", grants: [], as_holder: false };
/** Presses the button of the list whose text is `text`, and gives what the list asked of the shared action hook. */
function press(text: string) {
  let tree: ReactNode = null;
  const Capture = () => { tree = RequestList({ requests: [request], list: "inbox", states: { sdd: "on" } }); return null; };
  renderToStaticMarkup(createElement(Capture));
  const find = (n: ReactNode): ReactElement<{ children?: ReactNode; onClick?: () => void }> | null => {
    if (Array.isArray(n)) { for (const x of n) { const y = find(x as ReactNode); if (y) return y; } return null; }
    if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(n)) return null;
    return n.type === "button" && n.props.children === text ? n : find(n.props.children);
  };
  calls.length = 0;
  find(tree)!.props.onClick!();
  return calls[0];
}

describe("a refusal that tells of a newer state of the request reads the page again (AGT-3)", () => {
  it.each([["Grant this request", "/api/v1/requests/r1/grant"], ["Decline this request", "/api/v1/requests/r1/decline"]])("%s", (text, url) => {
    const c = press(text);
    expect(c.url).toBe(url);
    // 412: stale. 403: the rule names another person now. 404: no longer this person's. Another refusal or a fault changes nothing.
    expect([412, 403, 404, 422, 429, 500].map((status) => c.options?.refreshAfter?.({ status }) ?? false)).toEqual([true, true, true, false, false, false]);
  });
});
