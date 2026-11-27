// Shared by the T-KEYS01-07 scans (tests/keys_scan.test.ts, tests/keys_export_denylist.test.ts; spec REQ-KEY-08, AC-KEY-03; plan §6
// row KEY-03; ADR-010 point 6): the synthetic keys (obviously fake, low entropy, each with characters that change under URL
// encoding), the key-encryption key the tests configure, and the search for a secret in every form a copy could carry it in.

export const KEY_ORG = "sk-ant-scan-" + "Q".repeat(40) + "+/=";
export const KEY_MEMBER = "sk-ant-scan-" + "M".repeat(40) + "+/=";
export const KEK_ENV = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 7).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };

/** base64 of `s` wherever it starts inside a larger encoded value: for each of the three byte alignments, the characters that
 *  depend on the bytes of `s` only (the first group mixes in the bytes before it, the last partial group the bytes after it). */
function base64Needles(s: Buffer): string[] {
  return [0, 1, 2].map((o) => {
    const e = Buffer.concat([Buffer.alloc(o), s]).toString("base64");
    return e.slice(o ? 4 : 0, Math.floor((o + s.length) / 3) * 4);
  }).filter((n) => n.length >= 16);
}

/** The forms of a secret a copy could carry: plain, base64 (standard and URL-safe, at every alignment), hex, URL-encoded, and a
 *  20-character part of it. Hex and URL-encoded match in either case. */
export function forms(secret: string): Array<{ form: string; needle: string; anyCase?: boolean }> {
  const b = Buffer.from(secret, "utf8");
  const b64 = base64Needles(b);
  return [
    { form: "plain", needle: secret },
    ...b64.map((needle) => ({ form: "base64", needle })),
    ...b64.map((needle) => ({ form: "base64url", needle: needle.replace(/\+/g, "-").replace(/\//g, "_") })),
    { form: "hex", needle: b.toString("hex"), anyCase: true },
    { form: "url-encoded", needle: encodeURIComponent(secret), anyCase: true },
    ...(secret.length >= 32 ? [{ form: "part", needle: secret.slice(12, 32) }] : []),
  ];
}

export type Output = readonly [label: string, content: string | Uint8Array];
/** Every (output, secret, form) found: "label: name as form". Empty when nothing is found. */
export function scan(outputs: readonly Output[], secrets: Record<string, string>): string[] {
  const hits: string[] = [];
  for (const [label, content] of outputs) {
    const text = typeof content === "string" ? content : Buffer.from(content).toString("latin1");
    const lower = text.toLowerCase();
    for (const [name, secret] of Object.entries(secrets))
      for (const f of forms(secret))
        if ((f.anyCase ? lower.includes(f.needle.toLowerCase()) : text.includes(f.needle)) && !hits.includes(`${label}: ${name} as ${f.form}`))
          hits.push(`${label}: ${name} as ${f.form}`);
  }
  return hits;
}
