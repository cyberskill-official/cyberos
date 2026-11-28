// The one sending function against the in-process SMTP sink (T-DAY01-05; ADR-012 point 5; plan §6 row DAY-04): STARTTLS required on
// 587, implicit TLS on 465, the certificate verified (an untrusted one is never sent to), and each provider answer as one outcome code.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OUTCOMES, noticeMessage, sendNotice, type MailSettings } from "@/domain/notices";
import { startSink, type Sink } from "./support/smtp_sink";

const PASSWORD = "pppppppp";
const settings = (port: 465 | 587): MailSettings => ({ host: "127.0.0.1", port, user: "notices", password: PASSWORD, from: "sdd@example.test" });
const msg = (to = "member.synthetic@example.test") => noticeMessage(to, { organization: "Example Organization", count: 2, origin: "https://sdd.example.test" });

let starttls: Sink, implicit: Sink;
beforeAll(async () => { starttls = await startSink(); implicit = await startSink({ implicit: true }); });
afterAll(async () => { await starttls.close(); await implicit.close(); });

describe("sendNotice over TLS", () => {
  it("587: STARTTLS, signs in, sends the template to the one recipient", async () => {
    expect(await sendNotice(msg(), settings(587), { port: starttls.port, ca: starttls.ca })).toBe("sent");
    const m = starttls.messages.at(-1)!;
    expect(m).toMatchObject({ from: "sdd@example.test", to: ["member.synthetic@example.test"], user: "notices", pass: PASSWORD, tls: true });
    expect(m.data).toContain("Subject: 2 waiting for you in Example Organization");
    expect(m.data).toContain("https://sdd.example.test/");
  });
  it("465: implicit TLS", async () => {
    expect(await sendNotice(msg(), settings(465), { port: implicit.port, ca: implicit.ca })).toBe("sent");
    expect(implicit.messages.at(-1)!.tls).toBe(true);
  });
  it("a certificate the client does not trust is never sent to (verification stays on)", async () => {
    const before = starttls.messages.length;
    expect(await sendNotice(msg(), settings(587), { port: starttls.port })).toBe("smtp_unreachable");
    expect(await sendNotice(msg(), settings(465), { port: implicit.port })).toBe("smtp_unreachable");
    expect(starttls.messages.length).toBe(before);
  });
  it("no source file turns certificate verification off", () => {
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
    for (const f of [...files("src"), "installer/notices.mjs"].filter((f) => { try { return statSync(f).isFile(); } catch { return false; } }))
      expect(readFileSync(f, "utf8"), f).not.toMatch(/rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/);
  });
});

describe("each answer is one outcome code", () => {
  it("refused by the provider: smtp_refused", async () => {
    starttls.refuse = true;
    try { expect(await sendNotice(msg(), settings(587), { port: starttls.port, ca: starttls.ca })).toBe("smtp_refused"); }
    finally { starttls.refuse = false; }
  });
  it("an address the provider says does not exist (550 5.1.1): address_invalid", async () => {
    starttls.invalid.add("gone.synthetic@example.test");
    expect(await sendNotice(msg("gone.synthetic@example.test"), settings(587), { port: starttls.port, ca: starttls.ca })).toBe("address_invalid");
  });
  it("nothing listening: smtp_unreachable", async () => {
    const s = await startSink(); const port = s.port; await s.close();
    expect(await sendNotice(msg(), settings(587), { port, ca: s.ca })).toBe("smtp_unreachable");
  });
  it("the codes are declared once", () => {
    expect(OUTCOMES).toEqual(["sent", "smtp_refused", "smtp_unreachable", "smtp_timeout", "address_invalid"]);
  });
});
