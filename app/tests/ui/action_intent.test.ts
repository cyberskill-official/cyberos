// T-STATE02-02 deciding evidence, plan §6 row 93 (spec REQ-UI-03 (7), AC-93; revision v0.26.8, R2; REC-AUDIT-006 UI-2): every
// action of a screen that sends a request uses the intent form of the shared action hook, with one request id for each intent. A
// retry after a lost answer gets the first answer. A retried register or rotate of an identity gets the stored answer without the
// credential, and the screen says so and offers a rotation. The two actions that save a provider key (KeyActions.tsx and
// OrganizationKeyControl) send a new id for each save and keep no typed key after the send; the removal of a key uses the intent form.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { intentIds, intentSender } from "@/ui/outcomes";
import { CREDENTIAL_LOST, credentialShown } from "@/app/admin/AdminActions";

const SRC = join(__dirname, "..", "..", "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? (n === "api" ? [] : files(p)) : p.endsWith(".tsx") ? [p] : [];
});
/** Every client file of the screens (src/app without the routes, and src/ui). */
const CLIENT = [...files(join(SRC, "app")), ...files(join(SRC, "ui"))].filter((f) => /^"use client";/.test(readFileSync(f, "utf8")));
/** The named exceptions: the two saves of a provider key, each one line that makes a new id for each save. */
const KEY_SAVES: Record<string, RegExp> = {
  "app/keys/KeyActions.tsx": /const save = \(\) => \{ const k = key; setKey\(""\); void run\(api\("\/api\/v1\/keys", \{ profileId, key: k, requestId: rid\(\) \}\)/,
  "app/admin/AdminActions.tsx": /const save = \(\) => \{ const k = key; setKey\(""\); void run\(api\(`\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, \{ key: k, requestId: rid\(\) \}\)/,
};
/** The propose-and-apply chain of discovery keeps its own two intents (intentRequest, one id for each intent): the apply of a
 *  proposal must reuse the proposal of the same intent after a lost answer, so the propose intent ends only when the apply is
 *  answered. tests/ui/intent_send.test.ts and tests/ui/discovery_reapply.test.ts pin it. */
const CHAIN = { file: "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx",
  lines: /^\s*(proposeIntent|applyIntent)\.current = intentRequest\(|requestId: (proposeIntent|applyIntent)\.current\.id/ };
/** The places in a file that make a request id outside the intent form: a call of rid(), a request id typed into a body or an
 *  address, and the promise form of run(). */
const outsideIntent = (src: string) => src.split("\n").map((line, i) => ({ line, n: i + 1 }))
  .filter(({ line }) => /\brid\(\)|requestId: (?!id\b)|\?requestId=|\brun\(api\(|intentRequest\(/.test(line) && !/^\s*(\/\/|\*|\/\*\*)/.test(line));

describe("each screen action that sends a request uses the intent form (AC-93)", () => {
  it("the screens' client files are found", () => {
    expect(CLIENT.length).toBeGreaterThan(20);
    expect(CLIENT.map((f) => relative(SRC, f))).toEqual(expect.arrayContaining(["app/admin/AdminActions.tsx", "app/keys/KeyActions.tsx", "ui/announce.tsx"]));
  });
  it("no client file makes its own request id, except the two key saves and the discovery chain, which are named", () => {
    const found: string[] = [];
    for (const f of CLIENT) {
      const rel = relative(SRC, f);
      if (rel === "ui/announce.tsx") continue;   // the hook itself, which makes the id of each intent
      for (const { line, n } of outsideIntent(readFileSync(f, "utf8"))) if (!KEY_SAVES[rel]?.test(line) && !(rel === CHAIN.file && CHAIN.lines.test(line))) found.push(`${rel}:${n}: ${line.trim().slice(0, 120)}`);
    }
    expect(found).toEqual([]);
  });
  it("each key save is one line with a code comment that says why, and its removal uses the intent form", () => {
    for (const [rel, save] of Object.entries(KEY_SAVES)) {
      const src = readFileSync(join(SRC, rel), "utf8");
      expect(src, rel).toMatch(save);
      expect(src, rel).toMatch(/\/\/ The promise form with a new request id for each save, by design \(spec REQ-UI-03 \(7\), AC-93\)[^\n]*\n[^\n]*\n\s*const save = /);
      expect(src.match(/\brid\(\)/g), rel).toHaveLength(1);
    }
    expect(readFileSync(join(SRC, "app/keys/KeyActions.tsx"), "utf8")).toMatch(/run\(\{ url: "\/api\/v1\/keys", body: \{ profileId \}, method: "DELETE" \}/);
    expect(readFileSync(join(SRC, "app/admin/AdminActions.tsx"), "utf8")).toMatch(/run\(\{ url: `\/api\/v1\/admin\/profiles\/\$\{profileId\}\/organization-key`, body: \{\}, method: "DELETE" \}/);
  });
  it("useAction sends through useIntentSend, the intent form", () => {
    const src = readFileSync(join(SRC, "ui/announce.tsx"), "utf8");
    expect(src).toMatch(/export function useIntentSend\(\)[\s\S]*intentSender\(intentIds\(rid\), api\)/);
    expect(src).toMatch(/export function useAction[^\n]*\n[^\n]*\n[^\n]*const send = useIntentSend\(\);/);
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
  it("a retried register or rotate gets the stored answer without the credential; the screen says so and offers a rotation", () => {
    expect(credentialShown({ data: { credential: "cyos_svc_" + "a".repeat(40) } })).toBe("cyos_svc_" + "a".repeat(40));
    expect(credentialShown({ data: {} })).toBe(false);   // the stored answer of a retried register or rotate
    expect(CREDENTIAL_LOST).toMatch(/sent the credential once\. That answer did not arrive\. Rotate the credential/);
  });
});
