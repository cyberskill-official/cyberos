// Endpoint restriction for the workstation connector (T-AIPORT01-02; architecture §7; spec REQ-AI-04, REQ-AI-09, REQ-AI-11).
// The runtime endpoint comes from the connector's own configuration only — never from a job, a prompt or an attachment — and
// must be a loopback address; the hostname "localhost" is pinned to 127.0.0.1 so name resolution cannot move it off the machine.
// The server URL must be HTTPS (encrypted authenticated transport); plain HTTP is allowed only to a loopback server (local
// development and the tests).

export class EndpointRefused extends Error {
  readonly reason = "endpoint_refused" as const;
}

const LOOPBACK_V4 = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
export function isLoopbackHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "::1" || h === "localhost") return true;
  const m = LOOPBACK_V4.exec(h);
  return !!m && m.slice(1).every((o) => Number(o) <= 255);
}

/** The runtime base URL (scheme, loopback host, port), with no path, query, credentials or fragment. */
export function runtimeOrigin(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new EndpointRefused(`runtime endpoint is not a URL: ${raw}`); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new EndpointRefused(`runtime endpoint scheme ${u.protocol} refused`);
  if (u.username || u.password) throw new EndpointRefused("runtime endpoint must not carry credentials");
  if (u.search || u.hash || (u.pathname && u.pathname !== "/")) throw new EndpointRefused("runtime endpoint must be an origin (no path, query or fragment)");
  if (!isLoopbackHost(u.hostname)) throw new EndpointRefused(`runtime endpoint ${u.hostname} is not a loopback address`);
  const host = u.hostname.toLowerCase() === "localhost" ? "127.0.0.1" : u.hostname;
  const port = u.port || (u.protocol === "https:" ? "443" : "80");
  return `${u.protocol}//${host}:${port}`;
}

/** The SDD server origin: HTTPS anywhere, HTTP only to a loopback server. */
export function serverOrigin(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new EndpointRefused(`server URL is not a URL: ${raw}`); }
  if (u.username || u.password) throw new EndpointRefused("server URL must not carry credentials");
  if (u.protocol === "https:") return u.origin;
  if (u.protocol === "http:" && isLoopbackHost(u.hostname)) return u.origin;
  throw new EndpointRefused("server URL must use https (http only to a loopback server)");
}

/** A runtime URL the connector may call: the configured origin plus one of the paths the route adapter allows. */
export function runtimeUrl(origin: string, path: string, allowedPaths: readonly string[]): string {
  if (!allowedPaths.includes(path)) throw new EndpointRefused(`runtime path ${path} is not allowed`);
  return origin + path;
}
