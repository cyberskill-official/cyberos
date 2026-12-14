// GET /api/v1/cron/entitlement — the daily entitlement fetch (spec §29 REQ-UPD-02, REQ-UPD-03, AC-ENT-03; ADR-018 point 6;
// T-ENT01-03), scheduled by app/vercel.json at a fixed time. Only the scheduler runs it: Vercel Cron sends
// `Authorization: Bearer <CRON_SECRET>`, anyone else is 401, and a service identity is 403 `[job:scheduler_only]` with or without
// a GOD act (the job is not one of god.ts GOD_JOB_ROUTES: the entitlement is outside a GOD act, REQ-ENT-04).
//
// While S's switch is off (entitlement_fetch_state, migration 0175), no request leaves. The run answers `skipped`.
// While the switch is on, the job sends `POST {endpoint}/v1/entitlement` with `{installation_id, serial}` and nothing else.
// The serial is the serial of the current file when that file names this installation. Else the serial is null.
// The endpoint's address is installation configuration: ENTITLEMENT_ENDPOINT, an https address, read through
// src/config/installation.ts. It is never a value in this source (AC-DIST-06). Without it, nothing leaves and the run answers
// `skipped`. The answer is 204 or `{"status":"unchanged"}`, and then nothing changes. Else the answer is the file itself.
// The job reads at most the file's size limit. It verifies the signature against the release's key. Then install_entitlement
// stores the file with its other checks (REQ-ENT-03). A failed request, a refused file or another failure changes nothing, and
// the current file stays. The run then answers `failed` with the reason. The log line names the outcome, the serials and the
// reason. It never holds the body (ADR-018 point 6).
// Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { entitlementEndpoint, InstallationConfigError } from "@/config/installation";
import { DomainError, fromPostgres } from "@/domain/errors";
import { routeRefusalMessage } from "@/domain/god";
import { ENTITLEMENT_FILE_MAX_BYTES, EntitlementFileError, installEntitlement, verifyEntitlementFile } from "@/security/entitlement";
import { jobGate } from "../../../_jobGate";
import { actorIsService, handle } from "../../../_lib";

export const dynamic = "force-dynamic";

/** The longest the request waits for the endpoint's answer. */
const TIMEOUT_MS = 30_000;

type Outcome = { outcome: "skipped" | "unchanged" | "installed" | "failed"; reason?: string; held_serial?: number | null; serial?: number };
const done = (o: Outcome) => {
  console.log(JSON.stringify({ job: "/api/v1/cron/entitlement", ...o }));   // the outcome only, never the answer's body
  return NextResponse.json(o, { headers: { "cache-control": "no-store" } });
};

/** The answer's body, read only up to `limit` + 1 bytes: null when it is longer than `limit` (L-1). */
async function boundedText(res: Response, limit: number): Promise<string | null> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) { await res.body?.cancel().catch(() => undefined); return null; }
  if (!res.body) return "";
  const reader = res.body.getReader(); const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done: end, value } = await reader.read();
    if (end) break;
    parts.push(value); size += value.byteLength;
    if (size > limit) { await reader.cancel().catch(() => undefined); return null; }
  }
  return Buffer.concat(parts).toString("utf8");
}

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);
  if (actorIsService()) throw new DomainError("FORBIDDEN", routeRefusalMessage("job:scheduler_only"));   // no GOD act runs this job
  const db = transitionClient();
  const { data: state, error: se } = await db.rpc("entitlement_fetch_state", {});
  if (se) throw fromPostgres(se);
  if (state !== "on") return done({ outcome: "skipped", reason: "the entitlement fetch is off" });
  let endpoint: URL | null;
  try { endpoint = entitlementEndpoint(); }
  catch (e) { if (e instanceof InstallationConfigError) return done({ outcome: "skipped", reason: "ENTITLEMENT_ENDPOINT is not an https address" }); throw e; }
  if (!endpoint) return done({ outcome: "skipped", reason: "ENTITLEMENT_ENDPOINT is not set" });
  const [{ data: id, error: ie }, { data: held, error: he }] = await Promise.all([db.rpc("installation_id", {}), db.rpc("current_entitlement", {})]);
  if (ie) throw fromPostgres(ie);
  if (he) throw fromPostgres(he);
  if (typeof id !== "string") return done({ outcome: "skipped", reason: "this installation has no installation id" });
  // the serial of the current file, only when that file names this installation: a file restored from another installation
  // (REQ-ENT-02) is not this installation's, so the request sends null for it
  const h = held as { serial?: unknown; installation_id?: unknown } | null;
  const heldSerial = h && h.installation_id === id && typeof h.serial === "number" ? h.serial : null;

  let text: string | null;
  try {
    const url = new URL("v1/entitlement", endpoint.href.endsWith("/") ? endpoint.href : `${endpoint.href}/`);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, redirect: "error",
      body: JSON.stringify({ installation_id: id, serial: heldSerial }), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 204) return done({ outcome: "unchanged", held_serial: heldSerial });
    if (!res.ok) return done({ outcome: "failed", reason: `the endpoint answered ${res.status}`, held_serial: heldSerial });
    text = await boundedText(res, ENTITLEMENT_FILE_MAX_BYTES);
  } catch (e) {
    return done({ outcome: "failed", reason: e instanceof Error && e.name === "TimeoutError" ? "the endpoint did not answer in time" : "the request failed", held_serial: heldSerial });
  }
  if (text === null) return done({ outcome: "failed", reason: "the answer is too large", held_serial: heldSerial });
  try { if ((JSON.parse(text) as { status?: unknown })?.status === "unchanged") return done({ outcome: "unchanged", held_serial: heldSerial }); }
  catch { /* not JSON: verifyEntitlementFile refuses it below */ }
  try {
    const r = await installEntitlement(db, verifyEntitlementFile(text), "fetch");
    return done({ outcome: "installed", held_serial: heldSerial, serial: r.serial });
  } catch (e) {
    if (e instanceof EntitlementFileError) return done({ outcome: "failed", reason: `entitlement:${e.refusal}`, held_serial: heldSerial });
    if (e instanceof DomainError && e.reason) return done({ outcome: "failed", reason: e.reason, held_serial: heldSerial });
    throw e;   // the database failing: 500, nothing installed
  }
});
