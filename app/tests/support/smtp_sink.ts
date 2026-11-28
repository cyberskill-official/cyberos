// An in-process SMTP sink for the notice tests (T-DAY01-05; plan §6 rows DAY-04 and 78): node:net only, no dependency. It speaks
// enough ESMTP for nodemailer: EHLO, STARTTLS (or implicit TLS), AUTH PLAIN and LOGIN, MAIL, RCPT, DATA, RSET, NOOP, QUIT. Its
// certificate is self-signed for 127.0.0.1, made with the openssl CLI for the run (as tests/tls.test.ts does); a test trusts it by
// passing `ca` to sendNotice's test-only option, so certificate verification stays on. Switches, changeable between sends:
//   refuse   every MAIL FROM is refused (554 5.7.1): the provider refuses the message
//   invalid  RCPT TO of these addresses answers 550 5.1.1 (an address the provider says does not exist)
//   implicit implicit TLS from the first byte (port 465 mode); otherwise STARTTLS is offered and plain text before it
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TLSSocket } from "node:tls";

export type SinkMessage = { from: string; to: string[]; data: string; user: string | null; pass: string | null; tls: boolean };
export type Sink = { port: number; ca: string; messages: SinkMessage[]; refuse: boolean | string; invalid: Set<string>; close: () => Promise<void> };

let pair: { key: string; cert: string } | null = null;
/** A self-signed certificate and key for 127.0.0.1, made once per test file. */
export function sinkCertificate(): { key: string; cert: string } {
  if (pair) return pair;
  const dir = mkdtempSync(join(tmpdir(), "smtp-sink-"));
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", "k.pem", "-out", "c.pem",
      "-days", "2", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1"], { cwd: dir, stdio: "ignore" });
    pair = { key: readFileSync(join(dir, "k.pem"), "utf8"), cert: readFileSync(join(dir, "c.pem"), "utf8") };
    return pair;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const addr = (s: string) => /<([^>]*)>/.exec(s)?.[1].trim().toLowerCase() ?? "";

export async function startSink(o: { implicit?: boolean } = {}): Promise<Sink> {
  const { key, cert } = sinkCertificate();
  const open = new Set<Socket>();
  const sink: Sink = { port: 0, ca: cert, messages: [], refuse: false, invalid: new Set(), close: async () => {} };
  const session = (raw: Socket) => {
    open.add(raw); raw.on("close", () => open.delete(raw)); raw.on("error", () => {});
    let sock: Socket = raw, secure = false, buf = "", inData = false, login: "user" | "pass" | null = null;
    let msg: SinkMessage = { from: "", to: [], data: "", user: null, pass: null, tls: false };
    const say = (s: string) => sock.write(`${s}\r\n`);
    const attach = (s: Socket) => { sock = s; s.on("data", (d: Buffer) => { buf += d.toString("latin1"); pump(); }); s.on("error", () => {}); };
    const upgrade = () => {
      sock.removeAllListeners("data");
      const t = new TLSSocket(sock, { isServer: true, key, cert });
      secure = true; buf = ""; attach(t);
    };
    const line = (l: string) => {
      if (login) {
        const v = Buffer.from(l, "base64").toString("utf8");
        if (login === "user") { msg.user = v; login = "pass"; say("334 UGFzc3dvcmQ6"); } else { msg.pass = v; login = null; say("235 2.7.0 accepted"); }
        return;
      }
      const [verb, ...rest] = l.split(" "); const arg = rest.join(" ");
      switch (verb.toUpperCase()) {
        case "EHLO": case "HELO":
          sock.write(`250-sink\r\n${secure || o.implicit ? "" : "250-STARTTLS\r\n"}250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n`); return;
        case "STARTTLS": say("220 2.0.0 ready"); upgrade(); return;
        case "AUTH": {
          const [mech, initial] = arg.split(" ");
          if (mech.toUpperCase() === "PLAIN") {
            const [, u, p] = Buffer.from(initial ?? "", "base64").toString("utf8").split("\u0000");
            msg.user = u; msg.pass = p; say("235 2.7.0 accepted"); return;
          }
          login = "user"; say("334 VXNlcm5hbWU6"); return;
        }
        case "MAIL":
          if (sink.refuse) { say(typeof sink.refuse === "string" ? sink.refuse : "554 5.7.1 refused by the sink"); return; }   // a string: that reply
          msg = { ...msg, from: addr(arg), to: [], data: "" }; say("250 2.1.0 ok"); return;
        case "RCPT": {
          const to = addr(arg);
          if (sink.invalid.has(to)) { say("550 5.1.1 no such user"); return; }
          msg.to.push(to); say("250 2.1.5 ok"); return;
        }
        case "DATA": inData = true; say("354 end with <CRLF>.<CRLF>"); return;
        case "RSET": msg = { ...msg, from: "", to: [], data: "" }; say("250 ok"); return;
        case "NOOP": say("250 ok"); return;
        case "QUIT": say("221 bye"); sock.end(); return;
        default: say("502 5.5.2 not implemented");
      }
    };
    const pump = () => {
      for (;;) {
        if (inData) {
          const end = buf.indexOf("\r\n.\r\n");
          if (end < 0) return;
          msg.data = Buffer.from(buf.slice(0, end), "latin1").toString("utf8"); buf = buf.slice(end + 5); inData = false;
          sink.messages.push({ ...msg, to: [...msg.to], tls: secure }); say("250 2.0.0 queued");
          continue;
        }
        const i = buf.indexOf("\r\n");
        if (i < 0) return;
        const l = buf.slice(0, i); buf = buf.slice(i + 2);
        line(l);   // after STARTTLS the buffer is empty and the rest arrives on the TLS socket
      }
    };
    if (o.implicit) { secure = true; attach(new TLSSocket(raw, { isServer: true, key, cert })); } else attach(raw);
    say("220 sink ESMTP");
  };
  const server: Server = createServer(session);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  sink.port = (server.address() as { port: number }).port;
  sink.close = () => new Promise<void>((ok) => { for (const s of open) s.destroy(); server.close(() => ok()); });
  return sink;
}
