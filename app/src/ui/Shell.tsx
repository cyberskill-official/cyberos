import Link from "next/link";
import type { ReactNode } from "react";
export function Shell({ crumbs, children }: { crumbs: Array<{ href?: string; label: string }>; children: ReactNode }) {
  return (
    <main>
      <nav aria-label="Breadcrumb" style={{ fontSize: ".9rem", marginBottom: "1rem" }}>
        <Link href="/">Projects</Link>{crumbs.map((c, i) => <span key={i}> › {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}</span>)}
        <span style={{ float: "right" }}><Link href="/auth/signout">Sign out</Link></span>
      </nav>
      {children}
    </main>
  );
}
export const Gate = ({ state }: { state: "signed-out" | "FORBIDDEN" | "NOT_FOUND" | "ERROR" }) => (
  <main>{state === "signed-out" ? <p>Sign in to continue. <a href="/auth/signin">Sign in with your CyberSkill Google account</a></p>
    : state === "FORBIDDEN" ? <p>You are not a current member of this project.</p> : state === "NOT_FOUND" ? <p>Not found.</p> : <p>Something went wrong.</p>}</main>
);
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ border: "1px solid #d1d5db", borderRadius: 8, padding: "1rem", marginBottom: "1rem" }}><h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>{title}</h2>{children}</section>
);
export const sha = (s?: string | null) => (s ? <code title={s}>{s.slice(0, 12)}…</code> : <em>none</em>);
