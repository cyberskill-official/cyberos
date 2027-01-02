// T-STATE02-02 deciding evidence, plan §6 row 93 (spec REQ-UI-03 (7), AC-93; revision v0.26.8, R2; REC-AUDIT-006 UI-2): every
// action of a screen that sends a request uses the intent form of the shared action hook, with one request id for each intent. A
// retry after a lost answer gets the first answer. A retried register or rotate of an identity gets the stored answer without the
// credential, and the screen says so and offers a rotation. The two actions that save a provider key (KeyActions.tsx and
// OrganizationKeyControl) send a new id for each save and keep no typed key after the send; the removal of a key uses the intent form.
//
// The test reads every module of the screens (.ts and .tsx under src/app, without the route handlers, and src/ui). It lists each
// call that sends a body outside the hook: api(), call() or d.call() with a second argument, a fetch() with a method that is not
// GET, and each request id that a module writes itself. Only the named exceptions pass (review round 1, H-2).
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { intentIds, intentSender, putStored } from "@/ui/outcomes";
import { areaVersion } from "@/ui/announce";
import { CREDENTIAL_LOST, credentialShown } from "@/app/admin/AdminActions";
import { approvalSettled, approveOnce, mcpApprovalBody } from "@/app/connect/ConnectActions";

const SRC = join(__dirname, "..", "..", "src");
const files = (dir: string): string[] => readdirSync(dir).sort().flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return p === join(SRC, "app", "api") ? [] : files(p);
  return /\.tsx?$/.test(n) && !routeHandler(relative(SRC, p)) ? [p] : [];
});
/** A route handler is server code, not a screen. It is a route.ts file under src/app, outside a folder whose name starts with
 *  "_". Next.js makes no route from such a folder, so a route.ts file there is a module like any other (review L-1). */
function routeHandler(rel: string): boolean {
  const parts = rel.split(/[\\/]/);
  return parts[0] === "app" && parts[parts.length - 1] === "route.ts" && !parts.some((x) => x.startsWith("_"));
}
const MODULES = [...files(join(SRC, "app")), ...files(join(SRC, "ui"))];
/** The hook and its parts, which make the id of each intent and send it. */
const HOOK = new Set(["ui/announce.tsx", "ui/outcomes.ts"]);

/** The text of the call whose "(" is at `open`, and whether it has a second argument (a comma at its own depth). */
function callAt(src: string, open: number): { text: string; second: boolean } {
  let depth = 0; let i = open; let second = false; let quote: string | null = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) { depth--; if (depth === 0) break; }
    else if (c === "," && depth === 1) second = true;
  }
  return { text: src.slice(open, i + 1), second };
}
/** Each place of a module that sends a request or writes a request id outside the hook, as "line: kind text":
 *  - api(), call() or d.call() with a second argument (a body);
 *  - fetch() with a second argument, with or without a receiver (window.fetch, globalThis.fetch), unless the method is a literal
 *    GET (review round 2, M-2);
 *  - an alias of api or fetch (`const send = api`), which a call could then use;
 *  - a form that posts (`<form method="post"`), which the browser sends without the hook;
 *  - each request id that a module writes (requestId, rid()). */
function outsideIntent(src: string): string[] {
  const found: string[] = [];
  const line = (at: number) => src.slice(0, at).split("\n").length;
  for (const m of src.matchAll(/(?<![\w$.])(function\s+)?(d\.call|api|call)\(|(?<![\w$])((?:[\w$]+\.)*fetch)\(/g)) {
    if (m[1]) continue;   // a definition, not a call
    const kind = m[2] ?? "fetch";
    const c = callAt(src, m.index! + m[0].length - 1);
    const text = c.text.replace(/\s+/g, " ");
    const write = kind === "fetch" ? c.second && !/\bmethod\s*:\s*"GET"/.test(c.text) : c.second;
    if (write) found.push(`${line(m.index!)}: ${kind} ${text}`);
  }
  for (const m of src.matchAll(/\b(?:const|let|var)\s+[\w$]+\s*=\s*(?:(?:window|globalThis|self)\.)?(api|fetch)\b(?!\s*\()/g))
    found.push(`${line(m.index!)}: alias ${m[0]}`);
  for (const m of src.matchAll(/<form\b[^>]*\bmethod=\{?["'`]post["'`]/gi)) found.push(`${line(m.index!)}: form ${m[0]}`);
  for (const m of src.matchAll(/\brequestId\b|\brid\(\)/g)) {
    const at = m.index!; const lineText = src.split("\n")[line(at) - 1];
    if (!/^\s*(\/\/|\*|\/\*\*)/.test(lineText)) found.push(`${line(at)}: id ${lineText.trim()}`);
  }
  return found;
}

/** The named exceptions, by module: each one is the only finding of its kind in its line.
 *  - The two saves of a provider key: the promise form with a new id for each save (the task's own exception; a code comment says
 *    why), so the hook keeps no typed key.
 *  - The PUT of the bytes to the storage bucket's signed upload address. It is outside REQ-UI-03 (7) by reading: uploads go
 *    directly to storage (spec.md:227, spec.md:325; ADR-011-application-shells.md:12). The application requests of an upload
 *    (stage, bind) use the hook. The upload address is the staged upload's own path (project, SHA-256, upload id). The PUT does
 *    not overwrite. A 409 means that the bytes are at the path. The bind measures them (putStored).
 *  - ui/api.ts, the transport that the hook sends through. */
const ALLOWED: Record<string, RegExp[]> = {
  "app/keys/KeyActions.tsx": [/: (api |id const save = \(\) => \{ const k = key; setKey\(""\); void run\(api)\("\/api\/v1\/keys", \{ profileId, key: k, requestId: rid\(\) \}\)/],
  "app/admin/AdminActions.tsx": [/: (api |id const save = \(\) => \{ const k = key; setKey\(""\); void run\(api)\(`\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, \{ key: k, requestId: rid\(\) \}\)/],
  "app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx": [/: fetch \(s\.data\.upload_url, \{ method: "PUT"/],
  "ui/IndependentReviewForm.tsx": [/: fetch \(s\.data\.upload_url, \{ method: "PUT"/],
  "ui/api.ts": [/: fetch \(url, \{ method, headers/],
  "ui/archive.ts": [/: api \(`\/api\/v1\/objects\/\$\{a\.sha256\}\/access`, \{ projectId \}\)/],   // the link of a file: a read that is a POST, with no request id
  // the sign-out form is a fallback for a browser without the script; with the script, onSubmit stops it and sends the POST
  // through the hook (T-STATE02-02 review round 3, L-1)
  "ui/SignOut.tsx": [/: form <form method="post"/],
};

/** The calls that can come back to the same body after a change: toggles, removals, PUT, DELETE and PATCH (T-STATE02-02 review
 *  round 4, M-1). Their version holds the page's read id. */
const STATEFUL = [
  "app/admin/AdminActions.tsx \"/api/v1/admin/users\"",
  "app/admin/AdminActions.tsx `/api/v1/attestations/${a.id}`",
  "app/admin/AdminActions.tsx `/api/v1/admin/identities/${identity.user_id}/answerable`",
  "app/admin/AdminActions.tsx \"/api/v1/admin/god/revocations\"",
  "app/admin/AdminActions.tsx \"/api/v1/admin/god/grants\"",
  "app/admin/AdminActions.tsx `/api/v1/admin/god/${isGod ? \"revocations\" : \"grants\"}`",
  "app/admin/AdminActions.tsx \"/api/v1/admin/separation\"",
  "app/admin/AdminActions.tsx `/api/v1/admin/modules/${id}`",
  "app/admin/AdminActions.tsx \"/api/v1/admin/update-check\"",
  "app/admin/AdminActions.tsx \"/api/v1/admin/entitlement/fetch\"",
  "app/admin/AdminActions.tsx \"/api/v1/admin/remote-mcp\"",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/approver`",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/members`",   // AddAgentAccount (REQ-AGT-02)
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/evidence-reviewer`",
  "app/admin/AdminActions.tsx `/api/v1/admin/projects/${projectId}/members/${m.user_id}`",
  "app/admin/AdminActions.tsx \"/api/v1/admin/maintenance\"",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/members/${m.user_id}`",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/members`",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/ai-pause`",
  "app/admin/AdminActions.tsx `/api/v1/projects/${projectId}/ai-pause`",
  "app/admin/AdminActions.tsx `/api/v1/admin/profiles/${profileId}/enablement`",
  "app/admin/AdminActions.tsx `/api/v1/admin/profiles/${profileId}/organization-key`",
  "app/admin/AdminActions.tsx `/api/v1/admin/profiles/${profileId}/member-keys`",
  "app/admin/AdminActions.tsx `/api/v1/admin/users/${userId}/admission`",
  "app/admin/AdminActions.tsx `/api/v1/admin/profiles/${profileId}/member-keys/${userId}`",
  "app/keys/KeyActions.tsx \"/api/v1/keys\"",
  "app/projects/[projectId]/AdapterSettings.tsx `/api/v1/projects/${projectId}/adapters`",
  "app/projects/[projectId]/ProfileSettings.tsx `/api/v1/projects/${projectId}/profiles`",
  "app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx `/api/v1/conversations/${conversationId}/context`",
  "app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx `/api/v1/conversations/${conversationId}/context/${x}`",
  "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx `/api/v1/assumptions/${id}`",
  "app/projects/[projectId]/packages/[packageId]/PackageActions.tsx `/api/v1/packages/${packageId}/authorization`",
  "app/projects/[projectId]/packages/[packageId]/PackageActions.tsx `/api/v1/packages/${packageId}/authorization`",
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx `/api/v1/findings/${finding}/resolutions`",
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx `/api/v1/reviews/${r.id}/findings/${f.seq}/resolutions`",
  "app/notes/NoteForms.tsx `/api/v1/notes/${note.id}`",
  "app/runners/RunnerList.tsx `/api/v1/runners/${r.id}/stop`",
  "app/runners/RunnerList.tsx `/api/v1/runners/${r.id}/stop/clearance`",
  "ui/NoticeSetting.tsx \"/api/v1/me/notices\"",
  "ui/OwnSettings.tsx \"/api/v1/account/keys\"",
  "ui/OwnSettings.tsx \"/api/v1/account/notices-off\"",
];

describe("each screen action that sends a request uses the intent form (AC-93)", () => {
  it("the modules of the screens are found, .ts modules too", () => {
    const rel = MODULES.map((f) => relative(SRC, f));
    expect(rel).toEqual(expect.arrayContaining(["app/admin/AdminActions.tsx", "app/keys/KeyActions.tsx", "ui/announce.tsx", "ui/api.ts", "ui/outcomes.ts"]));
    expect(rel.some((r) => r.startsWith("app/api/"))).toBe(false);
    // The pairing screens are scanned (T-STATE02-02, after the merge of T-CH01-02). No route handler is scanned.
    expect(rel).toContain("app/connect/ConnectActions.tsx");
    expect(rel.filter(routeHandler)).toEqual([]);
  });
  it("only a route handler is skipped: route.ts under src/app, outside a folder that starts with _ (review L-1)", () => {
    expect(routeHandler("app/connect/authorize/route.ts")).toBe(true);
    expect(routeHandler("app/auth/signout/route.ts")).toBe(true);
    expect(routeHandler("app/connect/_parts/route.ts")).toBe(false);   // no route comes from a folder that starts with _
    expect(routeHandler("app/_lib/route.ts")).toBe(false);
    expect(routeHandler("ui/route.ts")).toBe(false);                   // outside src/app
    expect(routeHandler("app/connect/ConnectActions.tsx")).toBe(false);
    expect(routeHandler("app/connect/routes.ts")).toBe(false);
  });
  it("no module sends a body or writes a request id outside the hook, except the named ones", () => {
    const found: string[] = []; const used = new Set<RegExp>();
    for (const f of MODULES) {
      const rel = relative(SRC, f);
      if (HOOK.has(rel)) continue;
      for (const x of outsideIntent(readFileSync(f, "utf8"))) {
        const ok = (ALLOWED[rel] ?? []).find((r) => r.test(x));
        if (ok) used.add(ok); else found.push(`${rel}:${x}`);
      }
    }
    expect(found).toEqual([]);
    expect(Object.values(ALLOWED).flat().filter((r) => !used.has(r))).toEqual([]);   // each exception still exists
  });
  it("the check finds each form of a call outside the hook (fixtures)", () => {
    const one = (src: string) => outsideIntent(src).length;
    expect(one("const r = await api(`/api/v1/x/${p}`, { a: 1, requestId: id });")).toBeGreaterThan(0);   // requestId: id
    expect(one("const requestId = rid; void call(\"/api/v1/x\", { requestId });")).toBeGreaterThan(0);   // the shorthand
    expect(one("void api(\"/api/v1/x\", { a: 1 });")).toBe(1);                                          // a POST with no id
    expect(one("export const f = () => fetch(u, { method: \"DELETE\" });")).toBe(1);                    // a .ts module's fetch
    expect(one("void d.call(`/api/v1/x`, {}, \"PATCH\");")).toBe(1);
    expect(one("const r = await api(`/api/v1/x`); const g = await fetch(u, { method: \"GET\" });")).toBe(0);   // reads pass
    expect(one("function api(url: string, body?: unknown) {}")).toBe(0);                                 // a definition passes
    expect(one("void run({ url: \"/api/v1/x\", body: { a: 1 } }, \"Done.\");")).toBe(0);                // the intent form passes
    // review round 2, M-2
    expect(one("const r = await window.fetch(u, { method: \"POST\", body });")).toBe(1);               // a receiver
    expect(one("const r = await globalThis.fetch(u, { body });")).toBe(1);                              // no method: not a literal GET
    expect(one("const r = await fetch(u, { method: m });")).toBe(1);                                    // a method that is not a literal
    expect(one("const r = await fetch(u, { cache: \"no-store\", method: \"GET\" });")).toBe(0);          // a read passes
    expect(one("const r = await fetch(u);")).toBe(0);
    expect(one("const post = api; void post(\"/api/v1/x\");")).toBeGreaterThan(0);                      // an alias of api
    expect(one("const f = window.fetch;")).toBe(1);                                                     // an alias of fetch
    expect(one("<form method=\"post\" action=\"/auth/signout\"><button>Go</button></form>")).toBe(1);   // a form that posts
    expect(one("<form method=\"get\" action=\"/search\"></form>")).toBe(0);
  });
  it("each key save has a code comment that says why, and its removal uses the intent form", () => {
    for (const rel of ["app/keys/KeyActions.tsx", "app/admin/AdminActions.tsx"]) {
      expect(readFileSync(join(SRC, rel), "utf8"), rel).toMatch(/\/\/ This save uses the promise form and a new request id for each save, by design \(spec REQ-UI-03 \(7\), AC-93\)\.[^\n]*\n[^\n]*\n\s*const save = \(\) => \{ const k = key; setKey\(""\);/);
    }
    expect(readFileSync(join(SRC, "app/keys/KeyActions.tsx"), "utf8")).toMatch(/run\(\{ url: "\/api\/v1\/keys", stateful: true, body: \{ profileId \}, method: "DELETE" \}/);
    expect(readFileSync(join(SRC, "app/admin/AdminActions.tsx"), "utf8")).toMatch(/run\(\{ url: `\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, key: `organization-key-remove:\$\{profileId\}`, stateful: true, body: \{\}, method: "DELETE" \}/);
  });
  it("every send of useAction has a default version (defaultVersion): the area's successes, and the page's read id for a stateful call; none for a keyed call that is not stateful (round 4, M-1; review of ee682482c, H-1)", () => {
    const hook = readFileSync(join(SRC, "ui/announce.tsx"), "utf8");
    expect(hook).toMatch(/const send = useCallback\(async \(\{ stateful, \.\.\.c \}: ActionCall\)[^\n]*\n\s*const r = await sendIntent\(\{ \.\.\.c, version: c\.version \?\? defaultVersion\(c, stateful, readId, changed\.n\) \}\)/);
    expect(hook).toMatch(/const readId = useContext\(PageReadContext\);/);
    expect(hook).toMatch(/if \(r\.ok\) \{ if \(opt\.leaves\) leave\(\); opt\.onOk\?\.\(r\); changed\.n \+= 1;/);
    expect(hook).toMatch(/const r: ApiResult & \{ reloadOnly\?: boolean \} = c instanceof Promise \? await c : await send\(c\);/);
    expect(hook).toMatch(/export function useIntentSend\(\)[\s\S]*intentSender\(intentIds\(rid\), api\)/);
    // the Shell and the home page give a new read id at each server read of the page
    expect(readFileSync(join(SRC, "ui/Shell.tsx"), "utf8")).toMatch(/<PageRead id=\{crypto\.randomUUID\(\)\}><PageStatus>\{children\}<\/PageStatus><\/PageRead>/);
    expect(readFileSync(join(SRC, "app/page.tsx"), "utf8")).toMatch(/return \(<PagePerson key=\{actorId\} id=\{actorId\}><PageRead id=\{crypto\.randomUUID\(\)\}>\{frame\}/);
    // no screen gives a hand-written version, except the propose step of discovery (one intent across the chain)
    const versions = MODULES.filter((f) => !HOOK.has(relative(SRC, f)))
      .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\burl: [^;]*?\bversion: ([\w.]+)/g)].map((m) => `${relative(SRC, f)} ${m[1]}`));
    expect(versions).toEqual(["app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx decided.current"]);
  });
});

describe("a retry after a lost answer gets the first answer (AC-93)", () => {
  /** A server that stores each answer under its request id and replays it, as the routes' request-id replay does. */
  const server = () => {
    const stored = new Map<string, { ok: boolean; status: number; data: unknown }>(); let made = 0; let lose = true;
    const fetcher = async (_url: string, body?: unknown) => {
      const id = (body as { requestId: string }).requestId;
      let r = stored.get(id);
      if (!r) { made += 1; r = { ok: true, status: 201, data: { item: `item-${made}` } }; stored.set(id, r); }
      if (lose) { lose = false; return { ok: false, status: 0, data: null }; }   // the first answer is lost on the way back
      return r;
    };
    return { fetcher, made: () => made };
  };
  it("the first answer is lost; the retry of the same intent gets it, and the server stored one item", async () => {
    const s = server(); let n = 0;
    const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    const call = { url: "/api/v1/projects/p/members", body: { userId: "u" } };
    expect((await send(call)).status).toBe(0);
    expect(await send(call)).toEqual({ ok: true, status: 201, data: { item: "item-1" } });
    expect(s.made()).toBe(1);
  });
  it("remove, save, remove: the second removal is a new intent, so the server does not replay the first removal (review M-2)", async () => {
    // the key area: the removal's answer is lost, but the server removed the key; a save then succeeds (the area's version goes
    // from 0 to 1); the next removal gives version 1, gets a new id, and removes the saved key
    const stored = new Map<string, unknown>(); let key = true; let lose = true;
    const fetcher = async (_url: string, body?: unknown) => {
      const id = (body as { requestId: string }).requestId;
      if (!stored.has(id)) { stored.set(id, { removed: key }); key = false; }
      if (lose) { lose = false; return { ok: false, status: 0, data: null }; }
      return { ok: true, status: 200, data: stored.get(id) };
    };
    let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), fetcher);
    const remove = (successes: number) => send({ url: "/api/v1/keys", body: { profileId: "p" }, method: "DELETE", version: areaVersion("read-1", successes) });
    expect((await remove(0)).status).toBe(0);   // removed on the server, the answer lost
    key = true;                                 // the save (the promise form) succeeds: the area's count is now 1
    expect(await remove(1)).toEqual({ ok: true, status: 200, data: { removed: true } });
    expect(key).toBe(false);                    // the saved key is removed, not a replay of the first removal
    expect(stored.size).toBe(2);
    expect((await remove(2)).data).toEqual({ removed: false });   // after its success the count is 2: a new intent again
  });
  it("cross-area: after another area changes the state and the page is read again, the same body is a new intent (round 2, M-1)", async () => {
    // AdmissionList admits a person; AdmissionEnd (another area) ends the admission; the page is read again (a new read id); the
    // same admit in the first area is a new intent, so the server admits again and does not replay the first admit
    const stored = new Map<string, unknown>(); let admitted = false; let lose = true;
    const fetcher = async (url: string, body?: unknown) => {
      const id = (body as { requestId: string }).requestId;
      if (!stored.has(id)) { const was = admitted; admitted = url.endsWith("/admit"); stored.set(id, { was }); }
      if (lose) { lose = false; return { ok: false, status: 0, data: null }; }
      return { ok: true, status: 200, data: stored.get(id) };
    };
    let n = 0; const ids = intentIds(() => `id-${++n}`); const send = intentSender(ids, fetcher);
    const admit = (readId: string) => send({ url: "/api/v1/admin/users/u/admit", body: {}, version: areaVersion(readId, 0) });
    expect((await admit("read-1")).status).toBe(0);                                      // admitted; the answer lost
    expect((await send({ url: "/api/v1/admin/users/u/end", body: {}, version: areaVersion("read-1", 0) })).ok).toBe(true);   // area 2 ends it
    expect(admitted).toBe(false);
    expect((await admit("read-2")).data).toEqual({ was: false });                        // a new intent: admitted again
    expect(admitted).toBe(true);
    expect(stored.size).toBe(3);
  });
  it("each useAction call is stateful or not; a stateful-shaped call without `stateful` fails; the list is pinned (round 4, M-1)", () => {
    // stateful-shaped: a PUT, a DELETE or a PATCH, or a body that sets a switch or a state (a boolean, a negation, or a key
    // that names a state); such a call can come back to the same body after a change
    const SHAPED = /method: "(PUT|DELETE|PATCH)"|body: \{[^}]*\b(paused|enabled|allowed|active|selected|required|on|state|status)\b\s*[:,}]/;
    // a create whose body names a state: a progress report adds a new row each time, so it keeps only the area's count
    const SHAPED_CREATES = ["app/projects/[projectId]/packages/[packageId]/PackageActions.tsx `/api/v1/packages/${packageId}/progress`"];
    const calls = MODULES.filter((f) => !HOOK.has(relative(SRC, f))).flatMap((f) => {
      const src = readFileSync(f, "utf8"); const rel = relative(SRC, f);
      return [...src.matchAll(/(?<![\w$])(?:[\w$]+\.)?(?:run|send)\(\s*\{\s*url: /g)].map((m) => {
        const text = callAt(src, m.index! + m[0].indexOf("(")).text.replace(/\s+/g, " ");
        return { at: `${rel} ${/url: ([^,]+),/.exec(text)![1]}`, stateful: /\bstateful: true\b/.test(text), shaped: SHAPED.test(text) };
      });
    });
    expect(calls.filter((c) => c.shaped && !c.stateful && !SHAPED_CREATES.includes(c.at)).map((c) => c.at)).toEqual([]);
    for (const at of SHAPED_CREATES) expect(calls.filter((c) => c.at === at).map((c) => [c.shaped, c.stateful]), at).toEqual([[true, false]]);
    expect(calls.filter((c) => c.stateful).map((c) => c.at).sort()).toEqual(STATEFUL.slice().sort());
    // the creates of the review keep only the area's count
    for (const create of ["/revisions/${rev.id}/overrides`", "/revisions/${rev.id}/contributions`", "/revisions/${rev.id}/reviews`", "/inference/requests`",
      "/packages/${packageId}/revisions`", "/projects/${projectId}/drafts`", "/projects/${projectId}/packages`", "/projects/${projectId}/conversations`",
      "/conversations/${conversationId}/questions`", "/conversations/${conversationId}/assumptions`", "/revisions/${revisionId}/handoffs`",
      "/projects/${projectId}/releases`", "/projects/${projectId}/lessons`", "/packages/${packageId}/progress`", "/submissions/${submissionId}/findings`", "\"/api/v1/admin/identities\"",
      "\"/api/v1/projects\"", "\"/api/v1/admin/profiles\"", "\"/api/v1/admin/recovery-imports\"", "/proposals/${x.id}/discard`"]) {
      const found = calls.filter((c) => c.at.endsWith(create));
      expect(found.length, create).toBeGreaterThan(0);
      expect(found.filter((c) => c.stateful), create).toEqual([]);
    }
    // the apply is sent by sendApply (Discovery.tsx) from its own call object, which has no `stateful` (review of 548784a10, M-1)
    expect(readFileSync(join(SRC, "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx"), "utf8"))
      .toMatch(/const call = \{ url: `\/api\/v1\/proposals\/\$\{proposalId\}\/apply`, key: `proposal-apply:\$\{proposalId\}`, body \};/);
  });
  it("a create keeps its id across another area's success: a register, an override record, an AI request (round 3 M-1, round 4 M-1)", async () => {
    const stored = new Map<string, unknown>(); let lose = true; let made = 0;
    const fetcher = async (_url: string, body?: unknown) => {
      const id = (body as { requestId: string }).requestId;
      if (!stored.has(id)) { made += 1; stored.set(id, { id: `r-${made}` }); if (lose) { lose = false; return { ok: false, status: 0, data: null }; } return { ok: true, status: 201, data: { id: `r-${made}`, credential: "cyos_svc_" + "a".repeat(40) } }; }
      return { ok: true, status: 201, data: stored.get(id) };   // the replay: no log keeps a credential (REQ-GOD-02)
    };
    let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), fetcher);
    // as useAction builds the version of a call that is not stateful: the read id is left out, so a new read changes nothing
    const create = (url: string, body: Record<string, unknown>, _readId: string) => send({ url, body, version: areaVersion(null, 0) });
    for (const [url, body] of [["/api/v1/admin/identities", { name: "job" }], ["/api/v1/revisions/r/overrides", { rule: "C-06-membership" }], ["/api/v1/inference/requests", { conversationId: "c" }]] as const) {
      lose = true; const before = made;
      expect((await create(url, body, "read-1")).status).toBe(0);          // made on the server; the answer lost
      const retry = await create(url, body, "read-2");                      // another area succeeded; the page was read again
      expect(made, url).toBe(before + 1);                                   // the server gave its first answer, nothing new
      if (url.endsWith("/identities")) expect(credentialShown(retry as { data?: { credential?: unknown } | null })).toBe(false);
    }
  });
  it("a lost apply does not refresh the page; after a refresh with a new read id the retry still sends the same id (round 3, H-1)", async () => {
    const d = readFileSync(join(SRC, "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx"), "utf8");
    expect(d).toMatch(/if \(!a\?\.ok\) \{ s\.fail\(refused\("Not applied", a\)\); if \(!c\.propose && !keep\) router\.refresh\(\); return; \}/);
    expect(d).toMatch(/else \{ s\.fail\(refused\("Not discarded", r\)\); if \(pageStateMoved\(r\)\) router\.refresh\(\); \}/);
    const ids: string[] = []; let lose = true;
    const fetcher = async (_url: string, body?: unknown) => { ids.push((body as { requestId: string }).requestId); if (lose) { lose = false; return { ok: false, status: 0, data: null }; } return { ok: true, status: 200, data: { version: 2 } }; };
    let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), fetcher);
    const apply = (readId: string, stateful: boolean) => send({ url: "/api/v1/proposals/p/apply", body: {}, version: areaVersion(stateful ? readId : null, 0) });
    expect((await apply("read-1", false)).status).toBe(0);
    expect((await apply("read-2", false)).ok).toBe(true);
    expect(ids[1]).toBe(ids[0]);
  });
  it("a retried storage PUT after a lost answer gets 409 and counts as stored; the forms then bind (round 2, M-3)", () => {
    expect(putStored({ ok: true, status: 200 })).toBe(true);
    expect(putStored({ ok: false, status: 409 })).toBe(true);    // the bytes are at the path; the bind measures them
    expect(putStored({ ok: false, status: 403 })).toBe(false);
    expect(putStored({ ok: false, status: 0 })).toBe(false);
    for (const rel of ["app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx", "ui/IndependentReviewForm.tsx"]) {
      const f = readFileSync(join(SRC, rel), "utf8");
      expect(f, rel).toMatch(/"x-upsert": "false" \}, body: file \}\);\s*if \(!putStored\(put\)\)/);
    }
  });
  it("a retried register or rotate gets the stored answer without the credential; the screen says so and offers a rotation", () => {
    expect(credentialShown({ data: { credential: "cyos_svc_" + "a".repeat(40) } })).toBe("cyos_svc_" + "a".repeat(40));
    expect(credentialShown({ data: {} })).toBe(false);   // the stored answer of a retried register or rotate
    expect(CREDENTIAL_LOST).toMatch(/sent the credential once\. That answer did not arrive\. Rotate the credential/);
  });
  it("the pairing approval and the revocation use the intent form; a 409 ends the approval's intent (T-CH01-02 screens)", async () => {
    const src = readFileSync(join(SRC, "app/connect/ConnectActions.tsx"), "utf8");
    expect(src).toMatch(/approveOnce\(sendIntent, \{ url: "\/connect\/authorize", body: \{ \.\.\.request, person, deviceLabel: label\.trim\(\) \}, settled: approvalSettled \}\)/);
    // the approval of a remote MCP client sends the checked request to the same route, with no name (T-CH01-05)
    expect(src).toMatch(/approveOnce\(sendIntent, \{ url: "\/connect\/authorize", body: \{ \.\.\.mcpApprovalBody\(request\), person \}, settled: approvalSettled \}\)/);
    const mcp = { clientId: "id", redirectUri: "https://client.example.test/cb", codeChallenge: "c", codeChallengeMethod: "S256" as const, state: "s", resource: null };
    expect(mcpApprovalBody({ ...mcp, label: "l", clientName: "n" })).toEqual(mcp);
    expect(src).toMatch(/sendIntent\(\{ url: `\/connect\/credentials\/\$\{credentialId\}`, body: \{\}, method: "DELETE", idIn: "query" \}\)/);
    // busy stays on across both sends of one click: it goes off only after approveOnce gives its answer
    expect(src).toMatch(/s\.begin\(\); setBusy\(true\);\n\s*const r = await approveOnce\(/);
    expect([approvalSettled({ ok: true, status: 200 }), approvalSettled({ ok: false, status: 409 }), approvalSettled({ ok: false, status: 0 }), approvalSettled({ ok: false, status: 403 })])
      .toEqual([true, true, false, false]);
    // A server like /connect/authorize. It has no same-id replay. A known id gets 409, and the route sends no code.
    const authorizeServer = (o: { lose: number; conflictAll?: boolean }) => {
      const pairings = new Set<string>(); const ids: string[] = []; let lose = o.lose;
      const fetcher = async (_url: string, body?: unknown) => {
        const id = (body as { requestId: string }).requestId; ids.push(id);
        const known = pairings.has(id) || !!o.conflictAll; pairings.add(id);
        if (lose > 0) { lose -= 1; return { ok: false, status: 0, data: null }; }
        return known ? { ok: false, status: 409, data: { error: "CONFLICT" } } : { ok: true, status: 200, data: { redirect: "http://127.0.0.1:1/cb" } };
      };
      return { fetcher, ids };
    };
    const call = { url: "/connect/authorize", body: { clientId: "cyberos-cli", deviceLabel: "laptop" }, settled: approvalSettled };
    // Click 1: the answer is lost. The intent keeps its id.
    // Click 2: the same id gets 409. The 409 ends the intent. A second send with a new id succeeds, in the same click.
    const a = authorizeServer({ lose: 1 }); let n = 0;
    const sendA = intentSender(intentIds(() => `id-${++n}`), a.fetcher);
    expect((await approveOnce(sendA, call)).status).toBe(0);
    expect((await approveOnce(sendA, call)).ok).toBe(true);
    expect(a.ids).toEqual(["id-1", "id-1", "id-2"]);
    // A second 409 goes to the person. There is no third send. The next click starts with a new id.
    const b = authorizeServer({ lose: 0, conflictAll: true }); let k = 0;
    const sendB = intentSender(intentIds(() => `id-${++k}`), b.fetcher);
    expect((await approveOnce(sendB, call)).status).toBe(409);
    expect(b.ids).toEqual(["id-1", "id-2"]);
    expect((await approveOnce(sendB, call)).status).toBe(409);
    expect(b.ids).toEqual(["id-1", "id-2", "id-3", "id-4"]);
    // The revocation sends the request id in the query.
    // A retry after a lost answer sends the same id. It gets the first answer.
    const urls: string[] = []; let lost = true;
    const revoke = async (url: string, body?: unknown, method?: string) => {
      urls.push(`${method} ${url}`); expect(body).toBeUndefined();
      if (lost) { lost = false; return { ok: false, status: 0, data: null }; }
      return { ok: true, status: 200, data: { status: "revoked" } };
    };
    let m = 0; const send = intentSender(intentIds(() => `rid-${++m}`), revoke);
    const del = { url: "/connect/credentials/c-1", body: {}, method: "DELETE", idIn: "query" as const };
    expect((await send(del)).status).toBe(0);
    expect((await send(del)).ok).toBe(true);
    expect(urls).toEqual(["DELETE /connect/credentials/c-1?requestId=rid-1", "DELETE /connect/credentials/c-1?requestId=rid-1"]);
  });
});
