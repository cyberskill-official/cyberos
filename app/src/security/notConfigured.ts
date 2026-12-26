// The answer when a value of the installation is missing or malformed: 503, with the name of the variable and never its value
// (T-DIST01-01; state audit of 0e6c5f76d, L-1 and L-2). A browser that asks for a page gets a short page, and an API client gets
// JSON with a code and the two facts as fields. The middleware and the sign-in route use it, so both say the same.
import { NextResponse } from "next/server";
import type { InstallationConfigError } from "@/config/installation";

/** What is wrong, in words: "APP_ORIGIN is malformed". */
const fault = (e: InstallationConfigError) => `${e.variable} is ${e.reason === "missing" ? "not set" : "malformed"}`;

export function notConfigured(req: Request, e: InstallationConfigError, what: string): NextResponse {
  const page = !new URL(req.url).pathname.startsWith("/api/") && (req.headers.get("accept") ?? "").includes("text/html");
  if (!page) return NextResponse.json({ error: "CONFIGURATION", message: `${what} is not configured: ${e.message}`, variable: e.variable, reason: e.reason }, { status: 503 });
  // the variable is a name of the source, so the page holds no text of a request
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not configured</title></head>`
    + `<body><main><h1>Not configured</h1><p>${what[0].toUpperCase()}${what.slice(1)} is not configured yet: ${fault(e)}. Tell the person who runs this installation.</p>`
    + `<p><a href="/">Try again</a></p></main></body></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}
