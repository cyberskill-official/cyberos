// GET /api/v1/cron/entitlement — the daily entitlement fetch (spec §29 REQ-UPD-02, REQ-UPD-03, AC-ENT-03; ADR-018 point 6;
// T-ENT01-03), scheduled by app/vercel.json at a fixed time. Only the scheduler runs it: Vercel Cron sends
// `Authorization: Bearer <CRON_SECRET>`, anyone else is 401, and a service identity is 403 `[job:scheduler_only]` with or without
// a GOD act (the job is not one of god.ts GOD_JOB_ROUTES: the entitlement is outside a GOD act, REQ-ENT-04).
//
// While S's switch is off (entitlement_fetch_state, migration 0174) no request leaves: the run answers `skipped`. While it is on,
// the job sends `POST {endpoint}/v1/entitlement` with `{installation_id, serial}` only (the serial of the file this installation
// holds, null when none), and nothing else. The endpoint's address is installation configuration (ENTITLEMENT_ENDPOINT, an https
// address), never a value in this source (AC-DIST-06); without it the run answers `skipped` and nothing leaves. The answer is 204
// or `{"status":"unchanged"}` (nothing changes), or the file itself: its signature is verified against the release's key before
// install_entitlement stores it with its other checks (REQ-ENT-03). A failed request, a refused file or any other failure changes
// nothing and the held file stays; the run answers `failed` with the reason. The log line names the outcome, the serials and the
// reason, never the body (ADR-018 point 6).
// Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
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

/** The configured endpoint as an https address with no user, query or fragment; null when unset or of another form. */
function endpointOf(raw: string | undefined): URL | null {
  if (!raw || raw.trim() === "") return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && !u.username && !u.password && !u.search && !u.hash ? u : null;
  } catch { return null; }
}

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);
  if (actorIsService()) throw new DomainError("FORBIDDEN", routeRefusalMessage("job:scheduler_only"));   // no GOD act runs this job
  const db = transitionClient();
  const { data: state, error: se } = await db.rpc("entitlement_fetch_state", {});
  if (se) throw fromPostgres(se);
  if (state !== "on") return done({ outcome: "skipped", reason: "the entitlement fetch is off" });
  const configured = process.env.ENTITLEMENT_ENDPOINT;
  const endpoint = endpointOf(configured);
  if (!endpoint) return done({ outcome: "skipped", reason: configured ? "ENTITLEMENT_ENDPOINT is not an https address" : "ENTITLEMENT_ENDPOINT is not set" });
  const [{ data: id, error: ie }, { data: held, error: he }] = await Promise.all([db.rpc("installation_id", {}), db.rpc("current_entitlement", {})]);
  if (ie) throw fromPostgres(ie);
  if (he) throw fromPostgres(he);
  if (typeof id !== "string") return done({ outcome: "skipped", reason: "this installation has no installation id" });
  const heldSerial = held && typeof (held as { serial?: unknown }).serial === "number" ? (held as { serial: number }).serial : null;

  let text: string;
  try {
    const url = new URL("v1/entitlement", endpoint.href.endsWith("/") ? endpoint.href : `${endpoint.href}/`);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, redirect: "error",
      body: JSON.stringify({ installation_id: id, serial: heldSerial }), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 204) return done({ outcome: "unchanged", held_serial: heldSerial });
    if (!res.ok) return done({ outcome: "failed", reason: `the endpoint answered ${res.status}`, held_serial: heldSerial });
    text = await res.text();
  } catch (e) {
    return done({ outcome: "failed", reason: e instanceof Error && e.name === "TimeoutError" ? "the endpoint did not answer in time" : "the request failed", held_serial: heldSerial });
  }
  if (Buffer.byteLength(text, "utf8") > ENTITLEMENT_FILE_MAX_BYTES) return done({ outcome: "failed", reason: "the answer is too large", held_serial: heldSerial });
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
