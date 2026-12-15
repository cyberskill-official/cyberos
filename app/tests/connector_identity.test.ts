// T-GOD02-05 deciding evidence, workstation side (app/connector; ADR-016 point 1a; revision v0.26.2, DEC-367, DEC-368): the
// connector stores a service credential in place of a device token; its configuration names one request; `queue` proposes one
// queue_inference act for it through the outbound server client, directed with the person's token and session id or unattended;
// the worker reads the material text only when its SHA-256 is the claim's, holds it for that job only and drops it after; the
// connector listens on nothing. Each case has a control. Security-sensitive (key handling): reviewed at high effort.
import { describe, it, expect } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SERVICE_CREDENTIAL_RE, deviceAccount, memoryStore } from "../connector/credentials.ts";
import { parseConfig } from "../connector/config.ts";
import { ActRefused, DeviceRefused, QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE, queueAct, queueLogLines, serverClient, type ActProposal, type Claimed, type ServerClient } from "../connector/server.ts";
import { claimMaterial, runJob } from "../connector/worker.ts";
import { JobRefused } from "../connector/runtime.ts";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const CREDENTIAL = `cyos_svc_${"Ab9_-".repeat(8)}xyz`;   // 43 characters of base64url after the prefix
const REQUEST = { conversation: randomUUID(), profile: randomUUID(), operation: "discovery.propose", promptVersion: "gen-draft-v1" };
const RT = { kind: "lmstudio" as const, origin: "http://127.0.0.1:1234", model: "m" };

describe("the protected store keeps a service credential in place of a device token", () => {
  it("a credential of the server's shape is stored under the device account; a malformed one is refused (control)", async () => {
    expect(SERVICE_CREDENTIAL_RE.test(CREDENTIAL)).toBe(true);
    const store = memoryStore(); const account = deviceAccount("https://sdd.example.test", "agent box");
    await store.set(account, CREDENTIAL);
    expect(await store.get(account)).toBe(CREDENTIAL);
    await expect(store.set(account, "cyos_svc_short")).rejects.toThrow(/not a device token or a service credential/);
    await expect(store.set(account, `${CREDENTIAL} `)).rejects.toThrow();
    await store.set(account, `cyb_${"a".repeat(24)}`);                       // a device token still stores (control)
  });
});

describe("the configuration names one request, checked; none is named unless given", () => {
  const base = { server: "https://sdd.example.test", runtime: { kind: "lmstudio", model: "m" } };
  it("parses the request; a request with a bad id or a long name is refused", () => {
    expect(parseConfig({ ...base, request: REQUEST }).request).toEqual(REQUEST);
    expect(parseConfig(base).request).toBeUndefined();
    expect(() => parseConfig({ ...base, request: { ...REQUEST, conversation: "not-an-id" } })).toThrow(/request.conversation must be an id/);
    expect(() => parseConfig({ ...base, request: { ...REQUEST, operation: "two words" } })).toThrow(/request.operation must be a short name/);
    expect(() => parseConfig({ ...base, request: { ...REQUEST, promptVersion: undefined } })).toThrow(/request.promptVersion/);
  });
});

describe("queue: one queue_inference act for the configured request, through the outbound client", () => {
  const fake = (o: { refuse?: boolean; needsAttestation?: boolean } = {}) => {
    const seen: { digest?: unknown[]; proposal?: ActProposal } = {};
    const server = { subjectDigest: async (...a: unknown[]) => { seen.digest = a; return { subject_sha256: "d".repeat(64), ...(o.needsAttestation !== undefined ? { needs_attestation: o.needsAttestation } : {}) }; },
      proposeAct: async (p: ActProposal) => { seen.proposal = p; if (o.refuse) throw new DeviceRefused("server refused the device (403 [god:direction_missing] needs a token)"); return { status: "proposed" as const, act_id: "a1", statement_sha256: "s" }; } } as unknown as ServerClient;
    return { server, seen };
  };
  it("directed: the digest of the inputs, the membership code, the token and session in the body; the request id is the inputs' and the proposal's", async () => {
    const { server, seen } = fake(); const id = randomUUID();
    expect(await queueAct(server, REQUEST, id, { token: "cyos_dir_secret", sessionId: "session-1" })).toMatchObject({ status: "proposed" });
    const args = { p_profile: REQUEST.profile, p_operation: REQUEST.operation, p_prompt_version: REQUEST.promptVersion, p_queue_request_id: id };
    expect(seen.digest).toEqual(["conversations", REQUEST.conversation, "queue_inference", args]);
    expect(seen.proposal).toEqual({ operation: "queue_inference", ruleCodes: [...QUEUE_RULE_CODES], subjectKind: "conversations", subjectId: REQUEST.conversation,
      subjectSha256: "d".repeat(64), args, directionToken: "cyos_dir_secret", sessionId: "session-1", requestId: id });
    expect(QUEUE_RULE_CODES).toEqual(["C-06-membership"]);
  });
  it("the server says the job needs an attested workstation: the act also names inference:identity_unattested; false names it not (control)", async () => {
    const yes = fake({ needsAttestation: true });
    expect((await queueAct(yes.server, REQUEST, randomUUID())).ruleCodes).toEqual([...QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE]);
    expect(yes.seen.proposal?.ruleCodes).toEqual(["C-06-membership", "inference:identity_unattested"]);
    const no = fake({ needsAttestation: false });
    await queueAct(no.server, REQUEST, randomUUID());
    expect(no.seen.proposal?.ruleCodes).toEqual([...QUEUE_RULE_CODES]);
  });
  it("the queue command's log: an applied act and a proposed act, each with the claim line when the job needs an attested workstation", () => {
    // T-GOD03-05: the act names the claim filter's code, so this connector may claim the job
    const wait = "The job needs an attested workstation. No attestation covers this identity. The act names inference:identity_unattested, so this connector may claim the job. The job then runs with no attestation.";
    const codes = [...QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE];
    expect(queueLogLines({ status: "applied", act_id: "a1", result: { status: "queued", job_id: "j1" }, ruleCodes: codes }))
      .toEqual(["GOD act a1 applied: job j1 queued", wait]);
    expect(queueLogLines({ status: "proposed", act_id: "a2", statement_sha256: "s", ruleCodes: codes }))
      .toEqual(["GOD act a2 proposed; it waits for the approval of the person directing this session (statement s)", `When the act is applied: ${wait}`]);
    expect(queueLogLines({ status: "applied", act_id: "a3", result: { status: "queued", job_id: "j3" }, ruleCodes: [...QUEUE_RULE_CODES] }))
      .toEqual(["GOD act a3 applied: job j3 queued"]);                       // control: no claim line
  });
  it("unattended: no token and no session are sent (control); a refusal is the act's, with the server's words", async () => {
    const { server, seen } = fake();
    await queueAct(server, REQUEST, randomUUID());
    expect(seen.proposal).not.toHaveProperty("directionToken");
    expect(seen.proposal).not.toHaveProperty("sessionId");
    await expect(queueAct(fake({ refuse: true }).server, REQUEST, randomUUID())).rejects.toThrow(ActRefused);
  });
  it("the client sends the credential as the bearer: the digest by GET with the inputs in the query, the act by POST with the token in the body only", async () => {
    const calls: Array<{ url: string; method: string; auth: string | null; body: unknown }> = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), auth: new Headers(init.headers).get("authorization"), body: init.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(url.includes("/subjects/") ? { subject_sha256: "e".repeat(64) } : { status: "applied", act_id: "a2", result: { status: "queued", job_id: "j" } }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = serverClient("https://sdd.example.test", async () => CREDENTIAL, fetchFn);
    const r = await queueAct(client, REQUEST, randomUUID(), { token: "cyos_dir_secret", sessionId: "s" });
    expect(r).toMatchObject({ status: "applied", result: { job_id: "j" } });
    expect(calls.map((c) => [c.method, new URL(c.url).pathname])).toEqual([["GET", `/api/v1/god/subjects/conversations/${REQUEST.conversation}`], ["POST", "/api/v1/god/acts"]]);
    expect(calls.every((c) => c.auth === `Bearer ${CREDENTIAL}`)).toBe(true);
    expect(new URL(calls[0].url).searchParams.get("operation")).toBe("queue_inference");
    expect(calls.some((c) => c.url.includes("cyos_dir_secret"))).toBe(false);   // never in a URL
    expect(calls[1].body).toMatchObject({ directionToken: "cyos_dir_secret", sessionId: "s", subjectSha256: "e".repeat(64) });
  });
});

describe("the worker reads the material text only when its digest is the claim's (DEC-368)", () => {
  const text = JSON.stringify({ selected_context: [], source_draft: { intent: "v1" } });
  it("a matching digest: the text is parsed; a device's material passes as it came (control)", () => {
    expect(claimMaterial({ material_text: text, material_sha256: sha(text) })).toEqual(JSON.parse(text));
    expect(claimMaterial({ material: { source_draft: null } })).toEqual({ source_draft: null });
  });
  it("another digest, a digest with no text, or a text that is no JSON is refused invalid_request", () => {
    const refused = (j: Parameters<typeof claimMaterial>[0]) => { try { claimMaterial(j); } catch (e) { return e instanceof JobRefused ? e.reason : "other"; } return "accepted"; };
    expect(refused({ material_text: text, material_sha256: sha(text + " ") })).toBe("invalid_request");
    expect(refused({ material_sha256: sha(text) })).toBe("invalid_request");
    expect(refused({ material_text: "not json", material_sha256: sha("not json") })).toBe("invalid_request");
  });
  it("runJob: a mismatched text ends the job invalid_request, nothing proposed, and the text is dropped after the job", async () => {
    const failed: string[] = []; let results = 0;
    const server = { renew: async () => {}, result: async () => { results++; throw new Error("not reached"); },
      fail: async (_j: string, _c: string, reason: string) => { failed.push(reason); return { status: "failed" as const }; } } as unknown as ServerClient;
    const job: Claimed = { status: "claimed", job_id: "j1", claim_id: "c1", lease_seconds: 60, expires_in_seconds: 600, request: {}, request_sha256: "x",
      material_text: text, material_sha256: sha("another text") };
    const o = await runJob(job, { server, runtime: RT, fetchFn: fetch, renewEveryMs: 60_000, sleep: async () => {} });
    expect(o).toMatchObject({ kind: "failed", reason: "invalid_request" });
    expect(failed).toEqual(["invalid_request"]); expect(results).toBe(0);
    expect(job).not.toHaveProperty("material_text");                           // held for that job only
  });
});

describe("the connector listens on nothing (ADR-016 point 1a)", () => {
  const LISTENER = /\bcreateServer\s*\(|\.listen\s*\(|\bdgram\b|\bcreateSocket\s*\(|\bWebSocketServer\b|\bnet\.Server\b/;
  it("no source file of app/connector opens a server, a listening socket or a datagram socket; the scan finds one in a sample (control)", () => {
    const dir = join(__dirname, "..", "connector");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    expect(files).toContain("cli.ts");
    for (const f of files) expect(readFileSync(join(dir, f), "utf8").replace(/\/\/.*$/gm, ""), f).not.toMatch(LISTENER);
    expect(`import { createServer } from "node:http"; createServer(() => {}).listen(8080);`).toMatch(LISTENER);
  });
});
