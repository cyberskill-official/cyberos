// The update check (T-ENT01-04; spec REQ-UPD-01, REQ-UPD-03, REQ-CH-08, AC-UPD-01; ADR-018 point 7; ADR-009 point 5; migration
// update_check). While the switch of the organization owner is on, the daily job asks the private release feed for the newest release and
// stores the result. The Maintenance tab reads the stored result, so a slow feed never delays that tab. Nothing downloads or
// installs a release: that stays the operator's act.
//
// The feed is the private OCI registry repository that keeps the releases (REQ-DIST-04). Its address and the grant token are
// installation configuration (RELEASE_FEED, RELEASE_FEED_TOKEN), never values of this source (AC-DIST-06).
//
// What leaves the installation: GET requests for the list of the release tags, and the grant token, which goes only to the origin of the
// feed. The grant token tells the feed which grant asks. No request holds the installation id, a name, the release that runs here, a
// usage value or a record. As for each request, the feed sees the network address that asks.
//
// What the feed can do: nothing but name a release. Its answer is not signed, so it is read as follows.
// - A wrong answer (another status, no JSON, no release name) is a failure with a declared outcome.
// - A large answer is read up to PAGE_MAX_BYTES for a page and PAGES_MAX pages.
// - A slow answer ends at TIMEOUT_MS for the whole check.
// - A false answer: only a tag of the form YEAR.MONTH.BUILD counts, and not one of a later month than now. The stored name is
//   written again from its three numbers, so no text of the feed reaches the database, the log or the screen. A false name that passes
//   can show an update that does not exist. It installs nothing: the installer verifies the signature of each release (REQ-DIST-04).
//   A feed that hides a release cannot be found out here.
// - A redirect, a second page or a token address on another origin is refused, so the token does not go there.
// Security-sensitive (a credential and an outbound request): reviewed at high effort.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReleaseFeed } from "@/config/installation";
import { fromPostgres } from "@/domain/errors";

/** The failures of a check (DEC-248 clause 1; ADR-018 point 7), stored with `ok` in update_check_state.outcome, with their words for
 *  the screen. tests/api/cron_update_check.test.ts keeps the list and the column's check equal.
 *  - feed_unreachable: no connection, or no full answer in time;
 *  - feed_refused: the feed did not accept the grant token;
 *  - feed_invalid: each other answer that is not a list with a release, a large one included. */
export const CHECK_FAILURE_TEXT = {
  feed_unreachable: "the release feed did not answer",
  feed_refused: "the release feed did not accept the grant token of this installation",
  feed_invalid: "the answer of the release feed was not a list of releases",
} as const;
export type CheckFailure = keyof typeof CHECK_FAILURE_TEXT;
export type CheckAnswer = { newest: string; outcome: "ok" } | { newest: null; outcome: CheckFailure };

/** The longest time of one check, all its requests together. */
export const TIMEOUT_MS = 20_000;
/** The largest page of the tag list, and the largest token answer. */
export const PAGE_MAX_BYTES = 256 * 1024;
export const PAGES_MAX = 20;

/** A release name (REQ-VER-01): YEAR.MONTH.BUILD, or a candidate of it. */
export type ReleaseName = { year: number; month: number; build: number; candidate: number | null };
const NAME = /^([1-9][0-9]{3})\.([1-9]|1[0-2])\.([1-9][0-9]{0,5})(?:-candidate\.([1-9][0-9]{0,5}))?$/;
export function parseRelease(v: string): ReleaseName | null {
  const m = NAME.exec(v);
  return m ? { year: Number(m[1]), month: Number(m[2]), build: Number(m[3]), candidate: m[4] ? Number(m[4]) : null } : null;
}
export const releaseText = (r: ReleaseName): string => `${r.year}.${r.month}.${r.build}${r.candidate === null ? "" : `-candidate.${r.candidate}`}`;
/** Below zero when `a` is older than `b`. A candidate is older than the release of its name (REQ-VER-01). */
export const compareReleases = (a: ReleaseName, b: ReleaseName): number =>
  a.year - b.year || a.month - b.month || a.build - b.build || (a.candidate ?? Infinity) - (b.candidate ?? Infinity) || 0;

/** The newest release that a tag list names, or null. A candidate is no release. A name of a month that did not start yet is false,
 *  with one day of tolerance for a clock. */
export function newestRelease(tags: readonly unknown[], now: Date): string | null {
  const limit = new Date(now.getTime() + 86_400_000);
  const last = limit.getUTCFullYear() * 12 + limit.getUTCMonth() + 1;
  let best: ReleaseName | null = null;
  for (const t of tags) {
    const r = typeof t === "string" && t.length <= 40 ? parseRelease(t) : null;
    if (!r || r.candidate !== null || r.year * 12 + r.month > last) continue;
    if (!best || compareReleases(r, best) > 0) best = r;
  }
  return best && releaseText(best);
}

class CheckError extends Error { constructor(readonly failure: CheckFailure) { super(failure); this.name = "CheckError"; } }

/** The body as JSON, read only up to the size limit. */
async function boundedJson(res: Response): Promise<unknown> {
  const parts: Uint8Array[] = []; let size = 0;
  const large = async (cancel: () => Promise<unknown>) => { await cancel().catch(() => undefined); return new CheckError("feed_invalid"); };
  if (Number(res.headers.get("content-length")) > PAGE_MAX_BYTES) throw await large(async () => res.body?.cancel());
  if (res.body) {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); size += value.byteLength;
      if (size > PAGE_MAX_BYTES) throw await large(() => reader.cancel());
    }
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { throw new CheckError("feed_invalid"); }
}
const field = (v: unknown, k: string): unknown => (typeof v === "object" && v !== null ? (v as Record<string, unknown>)[k] : undefined);

export type CheckDeps = { fetch?: typeof fetch; now?: () => Date; timeoutMs?: number };

/** One check: the newest release that the feed names, or the reason of the failure. It throws for no answer of the feed. */
export async function askFeed(feed: ReleaseFeed, d: CheckDeps = {}): Promise<CheckAnswer> {
  const signal = AbortSignal.timeout(d.timeoutMs ?? TIMEOUT_MS);
  // a redirect is not followed: it is an answer of the feed that is not a list of releases, so `feed_invalid` and not `feed_unreachable`
  const send = (url: URL, authorization?: string) => (d.fetch ?? fetch)(url, { method: "GET", redirect: "manual", signal, cache: "no-store",
    headers: { accept: "application/json", ...(authorization ? { authorization } : {}) } });
  /** A URL that the feed names, only when it is on the feed's own origin. */
  const own = (raw: string, base: URL): URL => {
    let u: URL; try { u = new URL(raw, base); } catch { throw new CheckError("feed_invalid"); }
    if (u.origin !== feed.origin || u.username || u.password) throw new CheckError("feed_invalid");
    return u;
  };
  const refuse = async (res: Response) => { await res.body?.cancel().catch(() => undefined); return new CheckError([401, 403].includes(res.status) ? "feed_refused" : "feed_invalid"); };
  /** The registry's access token for the list, against the grant token (the challenge of the OCI distribution API). */
  const bearer = async (res: Response, base: URL): Promise<string> => {
    const challenge = res.headers.get("www-authenticate") ?? "";
    await res.body?.cancel().catch(() => undefined);
    const p = new Map([...challenge.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1].toLowerCase(), m[2]]));
    if (!/^\s*bearer\s/i.test(challenge) || !p.get("realm")) throw new CheckError("feed_refused");
    const url = own(p.get("realm")!, base);
    for (const k of ["service", "scope"]) if (p.get(k)) url.searchParams.set(k, p.get(k)!);
    const answer = await send(url, `Basic ${Buffer.from(`token:${feed.token}`).toString("base64")}`);
    if (!answer.ok) throw await refuse(answer);
    const body = await boundedJson(answer); const token = field(body, "token") ?? field(body, "access_token");
    if (typeof token !== "string" || !/^[\x21-\x7e]+$/.test(token)) throw new CheckError("feed_invalid");
    return `Bearer ${token}`;
  };
  try {
    const tags: unknown[] = []; let auth: string | undefined;
    let url: URL | null = new URL(`/v2/${feed.repository}/tags/list`, feed.origin);
    for (let page = 0; url; page++) {
      if (page >= PAGES_MAX) throw new CheckError("feed_invalid");
      let res = await send(url, auth);
      if (res.status === 401 && !auth) { auth = await bearer(res, url); res = await send(url, auth); }
      if (!res.ok) throw await refuse(res);
      const list = field(await boundedJson(res), "tags");
      if (list !== null && !Array.isArray(list)) throw new CheckError("feed_invalid");   // a registry gives null for an empty list
      for (const t of (list as unknown[] | null) ?? []) tags.push(t);
      const next = /<([^>]+)>\s*;\s*rel="?next"?/i.exec(res.headers.get("link") ?? "");
      url = next ? own(next[1], url) : null;
    }
    const newest = newestRelease(tags, (d.now ?? (() => new Date()))());
    return newest ? { newest, outcome: "ok" } : { newest: null, outcome: "feed_invalid" };
  } catch (e) {
    return { newest: null, outcome: e instanceof CheckError ? e.failure : "feed_unreachable" };
  }
}

/** Stores the result of a check. `off`: the owner turned the check off during the run, so nothing is stored. */
export async function recordCheck(db: SupabaseClient, a: CheckAnswer): Promise<"recorded" | "off"> {
  const { data, error } = await db.rpc("record_update_check", { p_newest: a.newest, p_outcome: a.outcome });
  if (error) throw fromPostgres(error);
  return field(data, "status") === "off" ? "off" : "recorded";
}

/** The switch and the stored result, as update_check_view gives them. */
export type UpdateCheckView = { state: "on" | "off"; newest_release: string | null; checked_at: string | null; tried_at: string | null; outcome: string | null };

/** What the Maintenance tab says of the newest release (DEC-248 clause 1), decided here only:
 *  - `no_result`: no check gave a newest release yet;
 *  - `update_available`: the newest release is newer than the release that runs here;
 *  - `up_to_date`: it is not newer;
 *  - `own_release_unknown`: this installation does not know its own release, so the screen compares nothing. */
export const UPDATE_STATES = ["no_result", "update_available", "up_to_date", "own_release_unknown"] as const;
export type UpdateState = (typeof UPDATE_STATES)[number];
/** The comparison is made at the time of the read, with the release that runs now: after an upgrade the stored result does not show
 *  an update that is installed already. */
export function updateState(v: Pick<UpdateCheckView, "newest_release">, running: string | null): UpdateState {
  const newest = v.newest_release === null ? null : parseRelease(v.newest_release);
  if (!newest) return "no_result";
  const own = running === null ? null : parseRelease(running);
  if (!own) return "own_release_unknown";
  return compareReleases(newest, own) > 0 ? "update_available" : "up_to_date";
}
/** The failure of the last try, or null when it was good or there was none. */
export const lastFailure = (v: Pick<UpdateCheckView, "outcome">): CheckFailure | null =>
  v.outcome !== null && Object.hasOwn(CHECK_FAILURE_TEXT, v.outcome) ? v.outcome as CheckFailure : null;
