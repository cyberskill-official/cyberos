// unsaved-text: each write of each screen names the person whom the page shows (src/ui/announce.tsx PagePerson). The first test reads
// every file of src, so a new screen or a new write that gives no person fails here. The server side is tests/api/person_header.test.ts.
import { createElement, type ReactElement } from "react";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PERSON_HEADER } from "@/domain/channels";
import { useIntentSend, useApi } from "@/ui/announce";
import { Shell } from "@/ui/Shell";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const ROOT = join(__dirname, "..", "..", "src");
const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ f, text: readFileSync(join(ROOT, f), "utf8") }));
/** Each call and each element of a file, by name. */
function parts({ f, text }: { f: string; text: string }) {
  const s = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const renamed: string[] = []; const calls: Array<{ name: string; args: string[] }> = [], tags: Array<{ name: string; attributes: string }> = [];
  const walk = (n: ts.Node) => {
    if (ts.isCallExpression(n)) calls.push({ name: n.expression.getText(s), args: n.arguments.map((a) => a.getText(s)) });
    // api under another name, or the whole module, so that the check of the calls cannot miss it
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && /(^|\/)api["']$/.test(n.moduleSpecifier.getText(s)) && /\bapi\s+as\b|\*/.test(n.getText(s))) renamed.push("api under another name");
    if (ts.isVariableDeclaration(n) && /^((window|globalThis|self)\.)?(api|fetch)$/.test(n.initializer?.getText(s) ?? "")) renamed.push("api under another name");
    if (ts.isJsxOpeningLikeElement(n)) tags.push({ name: n.tagName.getText(s), attributes: n.attributes.getText(s) });
    n.forEachChild(walk);
  };
  walk(s); return { calls, tags, renamed };
}
// Each of these sends no write of a person to this application, or is the sender itself.
const OTHER: Record<string, string> = {
  "ui/api.ts fetch": "the one request function, which passes the headers on",
  "ui/announce.tsx api": "useApi, which names the person (the test below)",
  "ui/archive.ts api": "asks for a link to read a file; it changes nothing",
  "app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx fetch": "a file to the object store, with its own link",
  "ui/IndependentReviewForm.tsx fetch": "a file to the object store, with its own link",
};
/** The writes of the browser that do not go through the two senders. With `const api = useApi()`, api() is the second sender. */
const writes = (file: { f: string; text: string }) => file.f.startsWith("app/api/") ? [] : parts(file).calls.filter((c) =>
  (/^(window\.|globalThis\.)?fetch$/.test(c.name) && /method/.test(c.args[1] ?? "") && !/method: "GET"/.test(c.args[1] ?? ""))
  || (c.name === "api" && c.args.length > 1 && !(/const api = useApi\(\);/.test(file.text) && !/import \{[^}]*\bapi\b[^}]*\} from "@\/ui\/api"/.test(file.text))) || /sendBeacon$|XMLHttpRequest/.test(c.name)).map((c) => c.name).concat(parts(file).renamed).map((name) => `${file.f} ${name}`);

describe("each write names the person of its page", () => {
  it("every write goes through the two senders that name the person; each exception has its reason", () => {
    expect([...new Set(files.flatMap(writes))].sort()).toEqual(Object.keys(OTHER).sort());
    expect(files.filter((x) => x.f !== "ui/outcomes.ts" && parts(x).calls.some((c) => c.name === "intentSender")).map((x) => x.f)).toEqual(["ui/announce.tsx"]);
    // the check finds a write with no person, and api under another name
    for (const text of ['import { api as plain } from "@/ui/api"; plain("/u", {});', 'import * as a from "@/ui/api"; a.api("/u", {});', 'import { api } from "./api"; const send = api;', 'export { api as x } from "@/ui/api";'])
      expect(writes({ f: "app/x/X.tsx", text })).toEqual(["app/x/X.tsx api under another name"]);
    expect(writes({ f: "app/x/X.tsx", text: 'api("/api/v1/x", { a: 1 }); fetch("/api/v1/x", { method: "POST" }); api("/api/v1/x");' })).toEqual(["app/x/X.tsx api", "app/x/X.tsx fetch"]);
  });
  it("every screen has the frame of its person", () => {
    const shells = files.flatMap((x) => parts(x).tags.filter((t) => t.name === "Shell").map((t) => ({ f: x.f, ok: /\bframe=/.test(t.attributes) })));
    expect(shells.length).toBeGreaterThan(20); expect(shells.filter((x) => !x.ok)).toEqual([]);
    // a screen with the frame and no Shell: My work gives the person itself, and the two others have no control that writes but the sign-out
    const own = files.filter((x) => x.f !== "ui/Shell.tsx" && parts(x).tags.some((t) => t.name === "Frame")).map((x) => x.f).sort();
    expect(own).toEqual(["app/forbidden.tsx", "app/not-found.tsx", "app/page.tsx"]);
    const home = files.find((x) => x.f === "app/page.tsx")!.text;
    expect(home.match(/return \(<PagePerson key=\{actorId\} id=\{actorId\}>/g)).toHaveLength(2); expect(home.match(/\{frame\}/g)).toHaveLength(2);
    for (const [f, name] of [["cli", "ApprovePairing"], ["mcp", "ApproveMcpPairing"]])   // the approval of a pairing names the person in its body too
      expect(files.find((x) => x.f === `app/connect/${f}/page.tsx`)!.text).toMatch(new RegExp(`const person = await currentUserId\\(\\);[\\s\\S]*<${name} person=\\{person\\} `));
    expect(files.find((x) => x.f === "ui/load.ts")!.text).toContain("return { person: actorId, account:");
  });
});

describe("the two senders", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("below the Shell, they send the person in the header; with no person, they send none", () => {
    const ONE = "11111111-1111-4111-8111-111111111111";
    const sent: Array<string | undefined> = [];
    vi.stubGlobal("fetch", async (_: string, o: { headers: Record<string, string> }) => { sent.push(o.headers[PERSON_HEADER]); return new Response("{}"); });
    function Control() { const a = useIntentSend(), b = useApi(); void a({ url: "/u", body: {} }); void b("/u", {}); return null; }
    const page = (person?: string) => renderToStaticMarkup(createElement(() => Shell({ frame: { person, account: "a", owner: false }, children: createElement(Control) })));
    page(ONE); page();
    expect(sent).toEqual([ONE, ONE, undefined, undefined]);
  });
});
