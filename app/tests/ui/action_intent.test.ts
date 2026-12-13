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
import { intentIds, intentSender } from "@/ui/outcomes";
import { CREDENTIAL_LOST, credentialShown } from "@/app/admin/AdminActions";

const SRC = join(__dirname, "..", "..", "src");
const files = (dir: string): string[] => readdirSync(dir).sort().flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return p === join(SRC, "app", "api") || p === join(SRC, "app", "auth") ? [] : files(p);
  return /\.tsx?$/.test(n) ? [p] : [];
});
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
/** Each place of a module that sends a body or writes a request id outside the hook, as "line: kind text". */
function outsideIntent(src: string): string[] {
  const found: string[] = [];
  const line = (at: number) => src.slice(0, at).split("\n").length;
  for (const m of src.matchAll(/(?<![\w$.])(function\s+)?(d\.call|api|call|fetch)\(/g)) {
    if (m[1]) continue;   // a definition, not a call
    const c = callAt(src, m.index! + m[0].length - 1);
    const text = c.text.replace(/\s+/g, " ");
    if (m[2] === "fetch" ? /\bmethod\b(?!\s*:\s*"GET")/.test(c.text) : c.second) found.push(`${line(m.index!)}: ${m[2]} ${text}`);
  }
  for (const m of src.matchAll(/\brequestId\b|\brid\(\)/g)) {
    const at = m.index!; const lineText = src.split("\n")[line(at) - 1];
    if (!/^\s*(\/\/|\*|\/\*\*)/.test(lineText)) found.push(`${line(at)}: id ${lineText.trim()}`);
  }
  return found;
}

/** The named exceptions, by module: each one is the only finding of its kind in its line.
 *  - The two saves of a provider key: the promise form with a new id for each save (the task's own exception; a code comment says
 *    why), so the hook keeps no typed key.
 *  - The upload of the bytes to the storage bucket's signed address (a PUT to storage, not to a route of the application).
 *  - ui/api.ts, the transport that the hook sends through. */
const ALLOWED: Record<string, RegExp[]> = {
  "app/keys/KeyActions.tsx": [/: (api |id const save = \(\) => \{ const k = key; setKey\(""\); void run\(api)\("\/api\/v1\/keys", \{ profileId, key: k, requestId: rid\(\) \}\)/],
  "app/admin/AdminActions.tsx": [/: (api |id const save = \(\) => \{ const k = key; setKey\(""\); void run\(api)\(`\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, \{ key: k, requestId: rid\(\) \}\)/],
  "app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx": [/: fetch \(s\.data\.upload_url, \{ method: "PUT"/],
  "ui/IndependentReviewForm.tsx": [/: fetch \(s\.data\.upload_url, \{ method: "PUT"/],
  "ui/api.ts": [/: fetch \(url, \{ method, headers/],
};

describe("each screen action that sends a request uses the intent form (AC-93)", () => {
  it("the modules of the screens are found, .ts modules too", () => {
    const rel = MODULES.map((f) => relative(SRC, f));
    expect(rel).toEqual(expect.arrayContaining(["app/admin/AdminActions.tsx", "app/keys/KeyActions.tsx", "ui/announce.tsx", "ui/api.ts", "ui/outcomes.ts"]));
    expect(rel.some((r) => r.startsWith("app/api/"))).toBe(false);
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
  });
  it("each key save has a code comment that says why, and its removal uses the intent form with the area's version", () => {
    for (const rel of ["app/keys/KeyActions.tsx", "app/admin/AdminActions.tsx"]) {
      expect(readFileSync(join(SRC, rel), "utf8"), rel).toMatch(/\/\/ This save uses the promise form and a new request id for each save, by design \(spec REQ-UI-03 \(7\), AC-93\)\.[^\n]*\n[^\n]*\n\s*const save = \(\) => \{ const k = key; setKey\(""\);/);
    }
    expect(readFileSync(join(SRC, "app/keys/KeyActions.tsx"), "utf8")).toMatch(/run\(\{ url: "\/api\/v1\/keys", body: \{ profileId \}, method: "DELETE", version: changes\(\) \}/);
    expect(readFileSync(join(SRC, "app/admin/AdminActions.tsx"), "utf8")).toMatch(/run\(\{ url: `\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, body: \{\}, method: "DELETE", version: changes\(\) \}/);
  });
  it("the actions that come back to the same body after another change give the area's version (review M-2)", () => {
    const admin = readFileSync(join(SRC, "app/admin/AdminActions.tsx"), "utf8");
    for (const url of ["/ai-pause`, body: { paused: false }", "/ai-pause`, body: { paused: true, reason }", "\"/api/v1/admin/maintenance\", body: { active: on, reason: reason.trim() || null }",
      "/enablement`, body: { enabled: on, conditionsSha256: on && confirmed ? conditionsSha256 : null }", "/member-keys`, body: { allowed: on, statementSha256: on && confirmed ? statementSha256 : null }"])
      expect(admin, url).toContain(`${url}, version: changes() }`);
    const hook = readFileSync(join(SRC, "ui/announce.tsx"), "utf8");
    expect(hook).toMatch(/if \(r\.ok\) \{ if \(opt\.leaves\) leave\(\); opt\.onOk\?\.\(r\); changed\.n \+= 1;/);
    expect(hook).toMatch(/export function useIntentSend\(\)[\s\S]*intentSender\(intentIds\(rid\), api\)/);
    expect(hook).toMatch(/export function useAction[^\n]*\n[^\n]*\n[^\n]*const send = useIntentSend\(\);/);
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
    const remove = (version: number) => send({ url: "/api/v1/keys", body: { profileId: "p" }, method: "DELETE", version });
    expect((await remove(0)).status).toBe(0);   // removed on the server, the answer lost
    key = true;                                 // the save (the promise form) succeeds: the area's version is now 1
    expect(await remove(1)).toEqual({ ok: true, status: 200, data: { removed: true } });
    expect(key).toBe(false);                    // the saved key is removed, not a replay of the first removal
    expect(stored.size).toBe(2);
    expect((await remove(1)).data).toEqual({ removed: false });   // the same version after its success is new again
  });
  it("a retried register or rotate gets the stored answer without the credential; the screen says so and offers a rotation", () => {
    expect(credentialShown({ data: { credential: "cyos_svc_" + "a".repeat(40) } })).toBe("cyos_svc_" + "a".repeat(40));
    expect(credentialShown({ data: {} })).toBe(false);   // the stored answer of a retried register or rotate
    expect(CREDENTIAL_LOST).toMatch(/sent the credential once\. That answer did not arrive\. Rotate the credential/);
  });
});
